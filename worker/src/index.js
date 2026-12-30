// 끄투 서버 조회용 프록시 (Cloudflare Worker)
// 인원수: GET https://<워커 주소>/?url=<서버의 인원수 API 주소>
//   기존 Vercel의 /api/proxy 를 대체함
// 업데이트 로그: GET https://<워커 주소>/bulletin?url=<서버의 kkutu_bulletin.html 주소>
//   2시간 캐시하고, 받아온 내용을 KV(BULLETINS)에 저장해 둬서 서버가 꺼져도 마지막 내용을 보여줌
//   &auto=1: 업데이트 로그가 있는지 모르는 서버를 확인할 때. 아무 주소에나 200으로
//   같은 페이지를 내주는 서버는 그 페이지를 업데이트 로그로 치지 않음
// 끄투마블 입장권: POST https://<워커 주소>/marble/ticket  (아래 "끄투마블 입장권" 참고)
// 끄투 생방송: GET https://<워커 주소>/lives  (아래 "끄투 생방송" 참고)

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
// 끄투 생방송
//   GET /lives  →  { checkedAt, sources, failed, lives: [{ platform, id, title, channel, channelImage,
//                    thumbnail, viewers, startedAt, category, url }] }  (시청자 많은 순)
//   - 치지직: 끄투 카테고리 + "끄투" 검색. SOOP·씨미: "끄투" 검색.
//     킥: 한국어 방송 목록에서 끄투 방송만 고름 (검색 API가 없음).
//     유튜브: "끄투|끄투코리아|끄투리오|끄투온라인" 라이브 검색 (YOUTUBE_API_KEY가 있을 때만). 아래 LIVE_KEYWORDS 참고
//   - 치지직·SOOP·씨미·킥은 공식 API에 검색이 없거나 키가 필요해서 각 사이트가 쓰는 비공식 주소를 씀.
//     주소가 바뀌어 못 받아오면 그 플랫폼만 failed에 넣고 나머지는 그대로 보여줌
//   - 받아온 목록은 10분만 씀: 마지막으로 받아온 지 10분이 넘은 뒤 처음 온 요청이 그때 새로 받아옴.
//     KV(LIVES)에 받아온 시각과 함께 저장해서, 데이터센터가 달라도 10분 안에는 다시 받아오지 않음
//     (유튜브 검색은 하루 100회 제한이 있음)
// secret (선택): npx wrangler secret put YOUTUBE_API_KEY   ← Google Cloud의 YouTube Data API v3 키
// ─────────────────────────────────────────────────────────────
const LIVES_KV_KEY = 'lives';
const LIVES_CACHE_MS = 10 * 60 * 1000;
// 모든 플랫폼을 못 받아왔을 때는 저장하지 않고 1분 뒤에 다시 시도
const LIVES_RETRY_SECONDS = 60;
// 검색어. 요청 횟수를 늘리지 않도록 플랫폼마다 검색은 한 번만 함
// - 유튜브: 한 번의 검색에 OR(|)로 모두 넣음 (공식 문서에 있는 문법)
// - 치지직·SOOP: 한 검색에 여러 검색어를 넣으면 OR이 아니라 결과 대부분이 빠짐 (2026-12-30 확인).
//   대신 짧은 검색어가 긴 말 속도 찾아 주므로("발로"로 "발로란트" 제목도 나옴)
//   "끄투" 하나로 끄투코리아·끄투리오·끄투온라인이 든 제목까지 찾음
// - 씨미: 낱말 앞부분으로도 찾아 주고("랭"으로 "랭겜") 방송 태그도 검색됨 (2026-12-30 확인). 그래서 "끄투" 하나로 충분함
const LIVE_KEYWORDS = ['끄투', '끄투코리아', '끄투리오', '끄투온라인'];
const LIVE_KEYWORD = LIVE_KEYWORDS[0];
// 검색 결과 중 끄투 방송만 남김 (채널 이름에만 "끄투"가 들어간 다른 게임 방송 등을 뺌)
const LIVE_MATCH = /끄투|kkutu/i;

// stale-while-revalidate 없이 캐시: 시간이 지나면 옛 목록을 대신 내주지 않고 그 요청이 새로 받아옴
function livesJson(body, cacheSeconds) {
    const res = json(body, 200, 0);
    res.headers.set('Cache-Control', `public, max-age=${cacheSeconds}`);
    return res;
}

// browserAgent: false면 브라우저 User-Agent를 붙이지 않음
// (킥은 브라우저가 아닌 곳에서 브라우저 User-Agent를 보내면 403으로 막음. 안 붙이면 받아 줌, 2026-12-30 확인)
async function fetchLiveJson(url, { browserAgent = true } = {}) {
    const headers = { 'Accept': 'application/json' };
    if (browserAgent) headers['User-Agent'] = USER_AGENT;
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

function liveMatches(...texts) {
    return LIVE_MATCH.test(texts.flat().filter(Boolean).join(' '));
}

// 치지직·SOOP의 "2026-12-30 18:34:08"(한국 시간) → ISO 문자열
function kstToIso(text) {
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(String(text || '').trim());
    return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+09:00` : null;
}

// 유튜브 검색 결과의 제목은 HTML 문자 참조(&amp; &#39; 등)로 옴
function decodeEntities(text) {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    return String(text || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
        if (e[0] === '#') {
            const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
            return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
        }
        return named[e.toLowerCase()] ?? m;
    });
}

function chzzkLive(live, channel) {
    if (!live || !channel || !channel.channelId || live.adult || live.blindType) return null;
    return {
        platform: 'chzzk',
        id: String(live.liveId),
        title: live.liveTitle || '',
        channel: channel.channelName || '',
        channelImage: channel.channelImageUrl || null,
        // 썸네일 주소의 {type} 자리에 크기를 넣어야 함
        thumbnail: live.liveImageUrl ? live.liveImageUrl.replace('{type}', '480') : (live.defaultThumbnailImageUrl || null),
        viewers: Number(live.concurrentUserCount) || 0,
        startedAt: kstToIso(live.openDate),
        category: live.liveCategoryValue || '',
        url: `https://chzzk.naver.com/live/${encodeURIComponent(channel.channelId)}`,
    };
}

async function fetchChzzkLives() {
    const keyword = encodeURIComponent(LIVE_KEYWORD);
    const [category, search] = await Promise.allSettled([
        fetchLiveJson('https://api.chzzk.naver.com/service/v2/categories/GAME/kkutu/lives?size=50'),
        fetchLiveJson(`https://api.chzzk.naver.com/service/v1/search/lives?keyword=${keyword}&offset=0&size=50`),
    ]);
    if (category.status === 'rejected' && search.status === 'rejected') throw category.reason;

    const lives = new Map(); // 같은 방송이 카테고리와 검색 양쪽에 나오면 한 번만
    const add = item => { if (item && !lives.has(item.url)) lives.set(item.url, item); };
    if (category.status === 'fulfilled') {
        // 끄투 카테고리 방송은 제목에 "끄투"가 없어도 넣음
        ((category.value.content || {}).data || []).forEach(live => add(chzzkLive(live, live.channel)));
    }
    if (search.status === 'fulfilled') {
        ((search.value.content || {}).data || []).forEach(({ live, channel }) => {
            if (live && liveMatches(live.liveTitle, live.tags, live.liveCategory, live.liveCategoryValue)) add(chzzkLive(live, channel));
        });
    }
    return [...lives.values()];
}

async function fetchSoopLives() {
    const keyword = encodeURIComponent(LIVE_KEYWORD);
    const data = await fetchLiveJson(`https://sch.sooplive.co.kr/api.php?m=liveSearch&v=1.0&szOrder=&c=UTF-8&szKeyword=${keyword}&nPageNo=1&nListCnt=60&tab=LIVE`);
    if (String(data.RESULT) !== '1' || !Array.isArray(data.REAL_BROAD)) throw new Error('unexpected response');
    return data.REAL_BROAD
        // 비밀번호 방송과 19세 방송은 뺌
        .filter(b => b.user_id && b.broad_no && b.is_password !== 'Y' && Number(b.broad_grade) < 19)
        .filter(b => liveMatches(b.broad_title, b.hash_tags, b.category_tags, b.broad_cate_name))
        .map(b => ({
            platform: 'soop',
            id: String(b.broad_no),
            title: b.broad_title || '',
            channel: b.user_nick || b.station_name || b.user_id,
            channelImage: null,
            thumbnail: b.broad_img || null,
            viewers: Number(b.total_view_cnt) || 0,
            startedAt: kstToIso(b.broad_start),
            category: b.broad_cate_name || '',
            url: `https://play.sooplive.co.kr/${encodeURIComponent(b.user_id)}/${encodeURIComponent(b.broad_no)}`,
        }));
}

// 씨미: 방송 검색. 결과는 sections 안에 방송이 바로 들어 있음 ([{ type: 'LIVE', items: [방송, ...] }])
async function fetchCimeLives() {
    const keyword = encodeURIComponent(LIVE_KEYWORD);
    const data = await fetchLiveJson(`https://ci.me/api/app/search?query=${keyword}&filter=LIVE`);
    if (!data || data.code !== 200 || !data.data || !Array.isArray(data.data.sections)) throw new Error('unexpected response');

    const lives = new Map();
    data.data.sections
        .filter(section => section.type === 'LIVE' && Array.isArray(section.items))
        .forEach(section => section.items.forEach(l => {
            // 19세 방송과 구독자 전용 같은 시청 제한 방송(viewAccess)은 뺌
            if (!l || !l.id || !l.channel || !l.channel.slug || l.isAdult || l.viewAccess) return;
            const tags = (Array.isArray(l.tags) ? l.tags : []).map(t => t && (t.displayName || t.name));
            if (!liveMatches(l.title, tags, l.category && l.category.name) || lives.has(l.id)) return;
            lives.set(l.id, {
                platform: 'cime',
                id: String(l.id),
                title: l.title || '',
                channel: l.channel.name || l.channel.slug,
                channelImage: l.channel.imageUrl || null,
                thumbnail: l.imageUrl || null,
                viewers: Number(l.curViewerCnt) || 0,
                startedAt: l.openedAt || null,
                category: (l.category && l.category.name) || '',
                url: `https://ci.me/@${encodeURIComponent(l.channel.slug)}/live`,
            });
        }));
    return [...lives.values()];
}

// 킥 썸네일은 여러 크기가 srcset으로 옴. 카드 크기에 맞는 480px 폭을 고르고, 없으면 기본(720p)
function kickThumbnail(thumb) {
    if (!thumb) return null;
    const small = String(thumb.srcset || '').split(',').map(s => s.trim().split(/\s+/)).find(([, w]) => w === '480w');
    return (small && small[0]) || thumb.src || null;
}

// 킥: 검색이 채널·카테고리 이름만 찾아서, 한국어 방송 목록(시청자 많은 순)을 받아 끄투 방송만 고름.
// 한 번에 100개까지 받을 수 있는데, 한국어 방송은 2026-12-30 기준 30개 남짓이라 한 번이면 다 들어옴
async function fetchKickLives() {
    const data = await fetchLiveJson('https://web.kick.com/api/v1/livestreams?limit=100&sort=viewer_count_desc&language=ko', { browserAgent: false });
    const list = data && data.data && data.data.livestreams;
    if (!Array.isArray(list)) throw new Error('unexpected response');
    return list
        // 성인 방송은 뺌
        .filter(s => s && s.id && s.channel && s.channel.slug && !s.is_mature)
        .filter(s => liveMatches(s.title, s.tags, s.category && s.category.name))
        .map(s => ({
            platform: 'kick',
            id: String(s.id),
            title: s.title || '',
            channel: s.channel.username || s.channel.slug,
            channelImage: s.channel.profile_pic || null,
            thumbnail: kickThumbnail(s.thumbnail),
            // 스트리머가 시청자 수를 숨겼으면 보여주지 않음
            viewers: s.show_view_count === false ? null : Number(s.viewer_count) || 0,
            startedAt: s.start_time || null,
            category: (s.category && s.category.name) || '',
            url: `https://kick.com/${encodeURIComponent(s.channel.slug)}`,
        }));
}

async function fetchYoutubeLives(key) {
    const search = await fetchLiveJson('https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams({
        part: 'snippet', type: 'video', eventType: 'live', q: LIVE_KEYWORDS.join('|'),
        regionCode: 'KR', relevanceLanguage: 'ko', safeSearch: 'moderate', maxResults: '25', key,
    }));
    // 제목으로만 거름 (설명에는 "끄투, 롤, 배그 방송합니다" 같은 소개 문구가 흔해서 다른 게임 방송이 섞임)
    const items = (search.items || []).filter(it => it.id && it.id.videoId && it.snippet
        && liveMatches(decodeEntities(it.snippet.title)));
    if (items.length === 0) return [];

    // 시청자 수와 시작 시각 (videos.list는 검색과 다른 할당량을 씀). 못 받아오면 그것만 빼고 보여줌
    const details = new Map();
    try {
        const videos = await fetchLiveJson('https://www.googleapis.com/youtube/v3/videos?' + new URLSearchParams({
            part: 'liveStreamingDetails', id: items.map(it => it.id.videoId).join(','), key,
        }));
        (videos.items || []).forEach(v => details.set(v.id, v.liveStreamingDetails || {}));
    } catch { /* 없이 진행 */ }

    return items.map(it => {
        const id = it.id.videoId;
        const detail = details.get(id) || {};
        const thumbs = it.snippet.thumbnails || {};
        return {
            platform: 'youtube',
            id,
            title: decodeEntities(it.snippet.title),
            channel: decodeEntities(it.snippet.channelTitle),
            channelImage: null,
            thumbnail: (thumbs.medium || thumbs.high || thumbs.default || {}).url || null,
            viewers: detail.concurrentViewers != null ? Number(detail.concurrentViewers) || 0 : null,
            startedAt: detail.actualStartTime || it.snippet.publishedAt || null,
            category: '',
            url: `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`,
        };
    });
}

async function handleLives(env, ctx) {
    const kv = env.LIVES;
    const now = Date.now();

    let saved = null;
    if (kv) {
        try { saved = await kv.get(LIVES_KV_KEY, 'json'); } catch { saved = null; }
    }
    // 10분 안에 받아온 게 있으면 그대로 내주고, 남은 시간만큼만 캐시
    if (saved && saved.checkedAt && now - saved.checkedAt >= 0 && now - saved.checkedAt < LIVES_CACHE_MS) {
        return livesJson(saved, Math.max(1, Math.ceil((LIVES_CACHE_MS - (now - saved.checkedAt)) / 1000)));
    }

    const tasks = [
        ['chzzk', fetchChzzkLives()],
        ['soop', fetchSoopLives()],
        ['cime', fetchCimeLives()],
        ['kick', fetchKickLives()],
    ];
    if (env.YOUTUBE_API_KEY) tasks.push(['youtube', fetchYoutubeLives(env.YOUTUBE_API_KEY)]);
    const results = await Promise.allSettled(tasks.map(([, task]) => task));

    const lives = [];
    const failed = [];
    results.forEach((r, i) => {
        if (r.status === 'fulfilled') lives.push(...r.value);
        else failed.push(tasks[i][0]);
    });
    lives.sort((a, b) => (b.viewers || 0) - (a.viewers || 0));
    const body = { checkedAt: now, sources: tasks.map(([name]) => name), failed, lives };

    if (failed.length === tasks.length) return livesJson(body, LIVES_RETRY_SECONDS);
    if (kv) ctx.waitUntil(kv.put(LIVES_KV_KEY, JSON.stringify(body)).catch(() => {}));
    return livesJson(body, LIVES_CACHE_MS / 1000);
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
        if (new URL(request.url).pathname === '/lives') return handleLives(env, ctx);

        const { target, error } = parseTarget(request);
        if (error) return error;

        const { pathname, searchParams } = new URL(request.url);
        if (pathname === '/bulletin') return handleBulletin(target, searchParams.get('auto') === '1', env, ctx);
        return handleCount(target);
    },
};
