// 끄투 서버 조회용 프록시 (Cloudflare Worker)
// 인원수: GET https://<워커 주소>/?url=<서버의 인원수 API 주소>
//   기존 Vercel의 /api/proxy 를 대체함
// 업데이트 로그: GET https://<워커 주소>/bulletin?url=<서버의 kkutu_bulletin.html 주소>
//   2시간 캐시하고, 받아온 내용을 KV(BULLETINS)에 저장해 둬서 서버가 꺼져도 마지막 내용을 보여줌
//   &auto=1: 업데이트 로그가 있는지 모르는 서버를 확인할 때. 아무 주소에나 200으로
//   같은 페이지를 내주는 서버는 그 페이지를 업데이트 로그로 치지 않음
// 끄투마블 입장권: POST https://<워커 주소>/marble/ticket  (아래 "끄투마블 입장권" 참고)

// 인원수 API 경로만 허용 (아무 URL이나 대신 요청해주는 열린 프록시가 되지 않도록)
const ALLOWED_PATHS = new Set(['/servers', '/o/servers', '/api/online']);

// 업데이트 로그는 끄투 기본 공지 파일 경로만 허용
const BULLETIN_PATH = '/kkutu_bulletin.html';

// 서버에서 제대로 받아온 업데이트 로그는 2시간 캐시
const BULLETIN_CACHE_SECONDS = 2 * 60 * 60;
// 서버가 꺼져서 저장본을 내주거나 아무것도 없을 때는 서버가 돌아오면 빨리 반영되도록 10분만 캐시
const BULLETIN_FALLBACK_CACHE_SECONDS = 10 * 60;
// 내용이 그대로여도 "마지막으로 확인한 시각"을 이 간격마다 KV에 갱신 (KV 쓰기 횟수 절약)
const BULLETIN_TOUCH_MS = 12 * 60 * 60 * 1000;
const BULLETIN_MAX_CHARS = 2 * 1024 * 1024;
const STYLESHEET_MAX_CHARS = 300 * 1024;
const MAX_INLINED_STYLESHEETS = 5;

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    // 캐시된 응답이 얼마나 오래됐는지(Age) 사이트에서 읽을 수 있게 함
    'Access-Control-Expose-Headers': 'Age',
};

// cacheSeconds > 0 이면 Workers Caching(wrangler.toml의 [cache])과 브라우저가 그 시간만큼 캐시함
// stale-if-error=0: 갱신하다 오류가 나도 만료된 옛 응답을 대신 내주지 않게 함
function json(body, status, cacheSeconds, staleIfError = 0) {
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status,
        headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': cacheSeconds > 0
                ? `public, max-age=${cacheSeconds}, stale-while-revalidate=${cacheSeconds}, stale-if-error=${staleIfError}`
                : 'no-store',
        },
    });
}

function parseTarget(request) {
    const raw = new URL(request.url).searchParams.get('url');
    if (!raw) return { error: json({ error: 'Missing url parameter' }, 400, 0) };
    try {
        const target = new URL(raw);
        if (!['http:', 'https:'].includes(target.protocol)) {
            return { error: json({ error: 'URL not allowed' }, 403, 0) };
        }
        return { target };
    } catch {
        return { error: json({ error: 'Invalid url' }, 400, 0) };
    }
}

async function handleCount(target) {
    if (!ALLOWED_PATHS.has(target.pathname)) {
        return json({ error: 'URL not allowed' }, 403, 0);
    }

    try {
        const res = await fetch(target.href, {
            headers: {
                'Accept': 'application/json',
                'User-Agent': USER_AGENT,
            },
            // 브라우저 쪽 타임아웃(5초)보다 먼저 끊어서 에러 응답이라도 돌려줌
            signal: AbortSignal.timeout(4000),
        });
        // 실패도 200으로 돌려줌. 502 같은 오류 코드를 주면 캐시가 이를 원본 오류로 보고,
        // 만료된 옛 성공 응답(예: 서버가 켜져 있던 며칠 전의 "0명")을 대신 계속 내줌.
        // 사이트는 본문에 인원 목록이 없으면(error만 있으면) 알 수 없음으로 처리함
        if (!res.ok) return json({ error: `Failed to fetch: ${res.status}` }, 200, 60);

        const text = await res.text();
        JSON.parse(text); // JSON이 아니면(HTML 페이지 등) catch로 넘어감
        return json(text, 200, 60);
    } catch {
        // 죽은 서버 때문에 방문자마다 4초씩 기다리지 않도록 실패도 캐시
        // (stale-while-revalidate 덕분에 만료 후에도 다음 방문자는 기다리지 않고 바로 받음)
        return json({ error: 'Error fetching the URL' }, 200, 60);
    }
}

// 인라인으로 옮긴 CSS 안의 상대 주소(url(), @import)를 CSS 파일 기준 절대 주소로 바꿈.
// 사이트에서는 업데이트 로그 페이지 주소를 기준으로 상대 주소를 풀기 때문
function absolutizeCss(css, cssUrl) {
    const toAbsolute = (u) => {
        const t = u.trim();
        if (!t || t.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(t)) return null;
        try { return new URL(t, cssUrl).href; } catch { return null; }
    };
    return css
        .replace(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi, (m, q, u) => {
            const abs = toAbsolute(u);
            return abs ? `url(${q}${abs}${q})` : m;
        })
        .replace(/@import\s+(['"])([^'"]+)\1/gi, (m, q, u) => {
            const abs = toAbsolute(u);
            return abs ? `@import ${q}${abs}${q}` : m;
        });
}

// 같은 서버에 있는 CSS 파일(<link rel="stylesheet">)을 <style>로 넣어 둠.
// 서버가 꺼진 뒤 저장본을 보여줄 때도 모양이 유지되도록
async function inlineStylesheets(response, pageUrl) {
    const origin = new URL(pageUrl).origin;
    let inlined = 0;
    const rewriter = new HTMLRewriter()
        // Cloudflare가 원래 서버 페이지에 끼워 넣는 방문 통계 스크립트. 사이트에서 보여줄 때는 오류만 내므로 뺌
        .on('script[src*="cloudflareinsights.com"]', {
            element(el) { el.remove(); },
        })
        .on('link[href]', {
            async element(el) {
                const rel = (el.getAttribute('rel') || '').toLowerCase().split(/\s+/);
                if (!rel.includes('stylesheet') || inlined >= MAX_INLINED_STYLESHEETS) return;
                let cssUrl;
                try { cssUrl = new URL(el.getAttribute('href'), pageUrl); } catch { return; }
                if (cssUrl.origin !== origin) return;
                inlined++;
                try {
                    const res = await fetch(cssUrl.href, {
                        headers: { 'Accept': 'text/css,*/*;q=0.1', 'User-Agent': USER_AGENT },
                        signal: AbortSignal.timeout(4000),
                    });
                    if (!res.ok) return;
                    const css = await res.text();
                    if (css.length > STYLESHEET_MAX_CHARS) return;
                    const media = el.getAttribute('media');
                    const mediaAttr = media ? ` media="${media.replace(/[&"<>]/g, c => `&#${c.charCodeAt(0)};`)}"` : '';
                    const body = absolutizeCss(css, cssUrl.href).replace(/<\/style/gi, '<\\/style');
                    el.replace(`<style${mediaAttr}>${body}</style>`, { html: true });
                } catch {
                    // CSS를 못 가져오면 <link>를 그대로 둠
                }
            },
        });
    return rewriter.transform(response).text();
}

// 없는 주소를 요청해도 200 HTML 페이지를 내주는지 확인 (메인 페이지를 내주는 SPA 등).
// 그런 서버는 /kkutu_bulletin.html이 200이어도 진짜 업데이트 로그 파일인지 알 수 없음
async function answersAnyPath(pageUrl) {
    const probe = new URL(`/kkutu_bulletin_${crypto.randomUUID().slice(0, 8)}.html`, pageUrl);
    try {
        const res = await fetch(probe.href, {
            headers: { 'Accept': 'text/html', 'User-Agent': USER_AGENT },
            signal: AbortSignal.timeout(5000),
        });
        if (res.body) res.body.cancel();
        // 없는 주소를 메인 페이지 등으로 리다이렉트하는 건 흔한 404 처리라서 괜찮음
        return res.ok
            && new URL(res.url || probe.href).pathname === probe.pathname
            && (res.headers.get('Content-Type') || '').includes('text/html');
    } catch {
        // 확인이 안 되면 업데이트 로그는 받아졌으니 그대로 믿음
        return false;
    }
}

// 서버에서 업데이트 로그를 받아옴. 실패하면 예외를 던짐
async function fetchBulletin(target, auto) {
    const res = await fetch(target.href, {
        headers: { 'Accept': 'text/html', 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    // 리다이렉트로 메인 페이지 등 다른 곳에 도착했으면 업데이트 로그가 아님
    const finalUrl = new URL(res.url || target.href);
    if (finalUrl.pathname !== BULLETIN_PATH) throw new Error(`Redirected to ${finalUrl.pathname}`);
    const type = res.headers.get('Content-Type') || '';
    if (!type.includes('text/html')) throw new Error(`Not HTML: ${type}`);
    const length = Number(res.headers.get('Content-Length'));
    if (length > BULLETIN_MAX_CHARS * 4) throw new Error('Too large');
    if (auto && await answersAnyPath(finalUrl.href)) {
        if (res.body) res.body.cancel();
        const error = new Error('Server answers any path');
        error.notBulletin = true; // 저장본도 내주지 않음
        throw error;
    }

    const html = await inlineStylesheets(res, finalUrl.href);
    if (!html.trim()) throw new Error('Empty');
    if (html.length > BULLETIN_MAX_CHARS) throw new Error('Too large');
    return { html, url: finalUrl.href };
}

async function handleBulletin(target, auto, env, ctx) {
    if (target.pathname !== BULLETIN_PATH) {
        return json({ error: 'URL not allowed' }, 403, 0);
    }

    const kv = env.BULLETINS;
    const key = target.href;
    const readSaved = async () => {
        if (!kv) return null;
        try { return await kv.get(key, 'json'); } catch { return null; }
    };

    let fresh;
    try {
        fresh = await fetchBulletin(target, auto);
    } catch (e) {
        // 서버가 꺼졌거나 업데이트 로그를 못 받아오면 마지막으로 저장해 둔 내용을 내줌
        const saved = e && e.notBulletin ? null : await readSaved();
        if (saved && saved.html) {
            return json({
                html: saved.html,
                url: saved.url,
                checkedAt: saved.savedAt,
                backup: true,
            }, 200, BULLETIN_FALLBACK_CACHE_SECONDS);
        }
        return json({ error: `Failed to fetch bulletin: ${e && e.message || e}` }, 200, BULLETIN_FALLBACK_CACHE_SECONDS);
    }

    const now = Date.now();
    if (kv) {
        // KV 쓰기는 하루 횟수 제한이 있으므로 내용이 바뀌었거나 저장한 지 오래됐을 때만 씀
        ctx.waitUntil((async () => {
            const saved = await readSaved();
            if (saved && saved.html === fresh.html && saved.url === fresh.url
                && now - (saved.savedAt || 0) < BULLETIN_TOUCH_MS) return;
            await kv.put(key, JSON.stringify({ html: fresh.html, url: fresh.url, savedAt: now }));
        })().catch(() => {}));
    }

    // 2시간 동안은 워커를 거치지 않고 캐시에서 바로 응답. 그 뒤 갱신이 실패해도
    // 하루 동안은 캐시에 남은 내용을 대신 내줘도 됨(업데이트 로그라 조금 묵어도 괜찮음)
    return json({
        html: fresh.html,
        url: fresh.url,
        checkedAt: now,
        backup: false,
    }, 200, BULLETIN_CACHE_SECONDS, 24 * 60 * 60);
}

// ─────────────────────────────────────────────────────────────
// 끄투마블 입장권
// 공식 사이트(kkutu.site)에서 연 페이지만 끄투마블 P2P 네트워크에 들어올 수 있게 함
//   POST /marble/ticket   본문(text/plain, JSON): { token: Turnstile 토큰, x, y: 브라우저 신원 공개키(P-256) }
//   응답: { net, roomKey, ticket: { p, s }, exp }
//     ticket.p = JSON 문자열 { v, net, x, y, iat, exp, n },  ticket.s = 그 문자열의 서명 (ECDSA P-256, base64)
//     roomKey  = Trystero 방 비밀번호 (모르면 연결 신호를 풀 수 없어 서로 연결 자체가 안 됨)
//   - Origin 헤더가 https://kkutu.site 이고 Turnstile 확인 결과의 hostname도 kkutu.site여야 함
//   - localhost / 127.0.0.1은 개발용(net: 'dev'): Turnstile 없이 주지만, 방 비밀번호와 입장권 종류가 달라
//     공식 네트워크에는 들어갈 수 없음
// secret (wrangler secret put):
//   MARBLE_TICKET_KEY  입장권 서명 개인키 JWK (tools/marble-keygen.js로 만듦, 공개키는 marble/p2p/auth.js에)
//   TURNSTILE_SECRET   Cloudflare Turnstile 위젯의 비밀 키
// ─────────────────────────────────────────────────────────────
const MARBLE_ORIGINS = new Set(['https://kkutu.site']);
const MARBLE_HOSTNAME = 'kkutu.site';
const MARBLE_DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
const MARBLE_TICKET_SECONDS = 12 * 60 * 60;
// 올리면 방 비밀번호가 바뀌어 그 전 클라이언트와 네트워크가 갈림 (비밀번호가 새어 나갔을 때 등)
const MARBLE_ROOM_VERSION = 1;
const MARBLE_TURNSTILE_ACTION = 'marble';
const B64URL_COORD = /^[A-Za-z0-9_-]{43}$/;
const ECDSA_P256 = { name: 'ECDSA', namedCurve: 'P-256' };

function marbleNetOf(origin) {
    if (MARBLE_ORIGINS.has(origin)) return 'prod';
    if (MARBLE_DEV_ORIGIN.test(origin)) return 'dev';
    return null;
}

function toBase64(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
}

function toHex(buf) {
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

let marbleKeyPromise = null;
function marbleTicketKey(env) {
    if (!marbleKeyPromise) {
        marbleKeyPromise = (async () => {
            const jwk = JSON.parse(env.MARBLE_TICKET_KEY);
            const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d }, ECDSA_P256, false, ['sign']);
            return { key, d: jwk.d };
        })();
        marbleKeyPromise.catch(() => { marbleKeyPromise = null; });
    }
    return marbleKeyPromise;
}

async function marbleRoomKey(d, net) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`kkutu-marble-room|${net}|v${MARBLE_ROOM_VERSION}|${d}`));
    return toHex(digest);
}

async function verifyTurnstile(env, token, ip) {
    const form = new FormData();
    form.append('secret', env.TURNSTILE_SECRET);
    form.append('response', token);
    if (ip) form.append('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(5000),
    });
    return res.json();
}

async function handleMarbleTicket(request, env) {
    const origin = request.headers.get('Origin') || '';
    const net = marbleNetOf(origin);
    const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Vary': 'Origin',
    };
    if (net) {
        headers['Access-Control-Allow-Origin'] = origin;
        headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
        headers['Access-Control-Allow-Headers'] = 'Content-Type';
        headers['Access-Control-Max-Age'] = '86400';
    }
    const reply = (body, status) => new Response(JSON.stringify(body), { status, headers });
    if (!net) return reply({ error: 'origin not allowed' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
    if (!env.MARBLE_TICKET_KEY || (net === 'prod' && !env.TURNSTILE_SECRET)) return reply({ error: 'not configured' }, 503);

    const ip = request.headers.get('CF-Connecting-IP') || '';
    if (env.MARBLE_RATE) {
        const { success } = await env.MARBLE_RATE.limit({ key: ip || 'unknown' });
        if (!success) return reply({ error: 'too many requests' }, 429);
    }

    let body;
    try {
        const text = await request.text();
        if (text.length > 8192) throw new Error('too large');
        body = JSON.parse(text);
    } catch {
        return reply({ error: 'bad request' }, 400);
    }
    if (!body || !B64URL_COORD.test(body.x) || !B64URL_COORD.test(body.y)) return reply({ error: 'bad key' }, 400);
    try {
        // 곡선 위의 올바른 점인지 (가져오기가 실패하면 아님)
        await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: body.x, y: body.y }, ECDSA_P256, true, ['verify']);
    } catch {
        return reply({ error: 'bad key' }, 400);
    }

    if (net === 'prod') {
        if (typeof body.token !== 'string' || !body.token || body.token.length > 4096) return reply({ error: 'missing token' }, 400);
        let out;
        try {
            out = await verifyTurnstile(env, body.token, ip);
        } catch {
            return reply({ error: 'challenge check failed' }, 502);
        }
        if (!out || !out.success || out.hostname !== MARBLE_HOSTNAME || out.action !== MARBLE_TURNSTILE_ACTION) {
            return reply({ error: 'challenge failed' }, 403);
        }
    }

    let signer;
    try {
        signer = await marbleTicketKey(env);
    } catch {
        return reply({ error: 'not configured' }, 503);
    }
    const now = Math.floor(Date.now() / 1000);
    const exp = now + MARBLE_TICKET_SECONDS;
    const nonce = toHex(crypto.getRandomValues(new Uint8Array(8)));
    const payload = JSON.stringify({ v: 1, net, x: body.x, y: body.y, iat: now, exp, n: nonce });
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer.key, new TextEncoder().encode(payload));
    return reply({ net, roomKey: await marbleRoomKey(signer.d, net), ticket: { p: payload, s: toBase64(sig) }, exp }, 200);
}

export default {
    async fetch(request, env, ctx) {
        if (new URL(request.url).pathname === '/marble/ticket') return handleMarbleTicket(request, env);
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }
        if (request.method !== 'GET' && request.method !== 'HEAD') {
            return json({ error: 'Method not allowed' }, 405, 0);
        }

        const { target, error } = parseTarget(request);
        if (error) return error;

        const { pathname, searchParams } = new URL(request.url);
        if (pathname === '/bulletin') return handleBulletin(target, searchParams.get('auto') === '1', env, ctx);
        return handleCount(target);
    },
};
