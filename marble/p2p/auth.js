// =====================================================================
// 끄투마블 입장권 — 공식 사이트(kkutu.site)에서 연 페이지만 P2P 네트워크에 들어오게
//
//   1) 탭마다 신원 키(ECDSA P-256, 개인키는 꺼낼 수 없음)를 만든다.
//   2) Cloudflare Turnstile(사람 확인) 토큰과 공개키를 Worker(/marble/ticket)에 보낸다.
//   3) Worker는 Origin과 Turnstile hostname이 kkutu.site인지 확인하고
//      입장권(서명된 {공개키, 만료})과 방 비밀번호를 준다.
//   4) net.js: 연결된 상대끼리 입장권 + "너에게 보내는 인사"(신원 키 서명)를 주고받고,
//      확인되기 전에는 서로의 메시지를 받지 않는다.
//      peerGame.js: 게임 키도 신원 키로 서명해서, 입장권 없는 사람을 중계로 끼워 넣지 못한다.
//
// 이것이 보장하는 것은 "공식 사이트에서 연 브라우저"까지다. 그 브라우저 안에서 코드를
// 고치는 것은 막을 수 없으므로, 게임 규칙은 peerGame.js가 모두의 서명과 계산으로 지킨다.
//
// 개발: localhost / 127.0.0.1에서 열면 Turnstile 없이 개발용 입장권(net: 'dev')을 받는다.
//       개발용은 방 비밀번호와 입장권 종류가 달라서 공식 네트워크와 섞이지 않는다.
// =====================================================================
(function (root) {
    'use strict';

    const WORKER_URL = 'https://kkutu-count.kitt3n6974.workers.dev/marble/ticket';
    // Cloudflare 대시보드 > Turnstile에서 만든 위젯의 사이트 키 (호스트 이름: kkutu.site)
    const TURNSTILE_SITEKEY = '0x4AAAAAAHC7S4OR5XGUvyJi';
    const TURNSTILE_ACTION = 'marble';
    // Worker의 MARBLE_TICKET_KEY와 짝인 공개키 (tools/marble-keygen.js가 채움)
    const TICKET_PUBLIC_KEY = { kty: 'EC', crv: 'P-256', x: '-XGMEjTsQZA4oYRP6Pkdv10B3DBT3_2TSyR2Qc4MCDI', y: 'rPS-eEN9q2Y7G61hQPaxWpt-g1JhGVPl1Gfqh--UzgE' };

    const CLOCK_SKEW_MS = 10 * 60 * 1000;      // 컴퓨터 시계가 조금 틀려도 받아 줌
    const REFRESH_BEFORE_MS = 30 * 60 * 1000;  // 만료 30분 전에 새로 받음
    const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
    const SIGN = { name: 'ECDSA', hash: 'SHA-256' };
    const isCoord = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s);
    const enc = new TextEncoder();
    const subtle = () => root.crypto.subtle;

    function isDevHost() {
        return /^(localhost|127\.0\.0\.1)$/.test(root.location ? root.location.hostname : '');
    }

    function toB64(buf) {
        const b = new Uint8Array(buf);
        let s = '';
        for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
        return btoa(s);
    }

    function fromB64(s) {
        try {
            const bin = atob(s);
            const out = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
            return out;
        } catch (e) { return null; }
    }

    async function sha256Hex(text) {
        const d = await subtle().digest('SHA-256', enc.encode(text));
        return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
    }

    /** 서명 확인 (ECDSA P-256 SHA-256, base64 서명) */
    async function verify(key, text, sigB64) {
        const sig = typeof sigB64 === 'string' && sigB64.length <= 200 ? fromB64(sigB64) : null;
        if (!sig) return false;
        try { return await subtle().verify(SIGN, key, sig, enc.encode(text)); } catch (e) { return false; }
    }

    let issuerKeyP = null;
    function issuerKey() {
        if (!issuerKeyP) {
            issuerKeyP = subtle().importKey('jwk', { ...TICKET_PUBLIC_KEY, ext: true }, ALG, false, ['verify']);
            issuerKeyP.catch(() => { issuerKeyP = null; });
        }
        return issuerKeyP;
    }

    // 입장권 확인 결과 (서명 확인은 비싸므로 한 번만) — 키: 입장권 전체
    const checked = new Map();

    /**
     * 입장권 확인 → { kid, key, net, exp } (올바르지 않으면 null)
     * @param {string} net  이 종류(prod/dev)의 입장권만 받음
     * @param {boolean} [ignoreExpiry]  게임 커밋 확인용 (게임 시작 때 유효했으면 됨 — 늦게 들어온 관전자가 확인할 때)
     */
    async function checkTicket(tk, net, ignoreExpiry) {
        if (!tk || typeof tk !== 'object' || typeof tk.p !== 'string' || typeof tk.s !== 'string' || tk.p.length > 1000 || tk.s.length > 200) return null;
        const cacheKey = tk.s + '|' + tk.p;
        let pr = checked.get(cacheKey);
        if (!pr) {
            pr = (async () => {
                let info;
                try { info = JSON.parse(tk.p); } catch (e) { return null; }
                if (!info || info.v !== 1 || typeof info.net !== 'string' || !isCoord(info.x) || !isCoord(info.y) || !Number.isFinite(info.exp)) return null;
                if (!(await verify(await issuerKey(), tk.p, tk.s))) return null;
                let key;
                try { key = await subtle().importKey('jwk', { kty: 'EC', crv: 'P-256', x: info.x, y: info.y, ext: true }, ALG, false, ['verify']); } catch (e) { return null; }
                const kid = (await sha256Hex(`${info.x}.${info.y}`)).slice(0, 32);
                return { kid, key, net: info.net, exp: info.exp * 1000 };
            })().catch(() => null);
            checked.set(cacheKey, pr);
            if (checked.size > 500) checked.delete(checked.keys().next().value);
        }
        const r = await pr;
        if (!r || r.net !== net) return null;
        if (!ignoreExpiry && r.exp + CLOCK_SKEW_MS < Date.now()) return null;
        return r;
    }

    // ── Turnstile ──────────────────────────────────────────────────
    function waitForTurnstile(ms) {
        return new Promise((resolve, reject) => {
            const t0 = Date.now();
            (function poll() {
                if (root.turnstile && typeof root.turnstile.render === 'function') return resolve(root.turnstile);
                if (Date.now() - t0 > ms) return reject(new AdmitError('사람 확인(Turnstile)을 불러오지 못했습니다. 광고 차단 기능을 끄고 새로고침해 주세요.', true));
                setTimeout(poll, 200);
            })();
        });
    }

    class AdmitError extends Error {
        constructor(msg, retry) { super(msg); this.retry = !!retry; }
    }

    function makeChallenge(container) {
        let widgetId = null;
        let waiting = null;
        const settle = (fn, v) => { const w = waiting; waiting = null; if (w) w[fn](v); };
        return {
            async token() {
                const ts = await waitForTurnstile(20000);
                const p = new Promise((resolve, reject) => { waiting = { resolve, reject }; });
                if (widgetId === null) {
                    widgetId = ts.render(container, {
                        sitekey: TURNSTILE_SITEKEY,
                        action: TURNSTILE_ACTION,
                        appearance: 'interaction-only',
                        callback: (t) => settle('resolve', t),
                        'error-callback': () => { settle('reject', new AdmitError('네트워크 연결이 불안정합니다. 잠시 뒤 다시 시도합니다.', true)); return true; },
                        'timeout-callback': () => settle('reject', new AdmitError('사람 확인 시간이 지났습니다. 다시 시도합니다.', true)),
                        'expired-callback': () => {}
                    });
                } else {
                    ts.reset(widgetId);
                }
                return p;
            }
        };
    }

    // ── 입장 ───────────────────────────────────────────────────────
    /**
     * 입장권을 받는다. 일시적인 오류는 스스로 다시 시도하고, 되돌릴 수 없는 오류만 던진다.
     * @param {object} o
     * @param {HTMLElement} [o.container]  Turnstile을 그릴 곳 (확인이 필요할 때만 보임)
     * @param {(msg:string)=>void} [o.onStatus]   입장하는 동안의 진행 상황
     * @param {(msg:string)=>void} [o.onProblem]  입장한 뒤 새로고침이 필요한 문제
     * @returns {Promise<{net, roomKey, kid, ticket():object, sign(text):Promise<string>, checkTicket(tk, ignoreExpiry?), verify(key, text, sig)}>}
     */
    async function admit(o = {}) {
        let admitted = false;
        const status = (msg) => { if (!admitted && o.onStatus) o.onStatus(msg); };
        const problem = (msg) => { if (o.onProblem) o.onProblem(msg); };
        const net = isDevHost() ? 'dev' : 'prod';
        if (!TICKET_PUBLIC_KEY.x || !TICKET_PUBLIC_KEY.y) throw new AdmitError('입장권 공개키가 설정되지 않았습니다. (tools/marble-keygen.js)');
        if (net === 'prod' && !TURNSTILE_SITEKEY) throw new AdmitError('사람 확인(Turnstile) 사이트 키가 설정되지 않았습니다.');
        if (!root.crypto || !root.crypto.subtle) throw new AdmitError('이 브라우저에서는 보안 연결을 쓸 수 없습니다. (https 주소로 열어 주세요)');

        const pair = await subtle().generateKey(ALG, false, ['sign', 'verify']);
        const pub = await subtle().exportKey('jwk', pair.publicKey);
        const kid = (await sha256Hex(`${pub.x}.${pub.y}`)).slice(0, 32);
        const challenge = net === 'prod' ? makeChallenge(o.container || document.body) : null;

        async function fetchOnce() {
            let token = null;
            if (challenge) {
                status('네트워크에 연결 중...');
                token = await challenge.token();
            }
            status('끄투마블 들어가는 중...');
            let res, data = null;
            try {
                // text/plain: 사전 요청(preflight) 없이 바로 보냄
                res = await fetch(WORKER_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain' },
                    body: JSON.stringify({ token, x: pub.x, y: pub.y }),
                    cache: 'no-store'
                });
                data = await res.json().catch(() => null);
            } catch (e) {
                throw new AdmitError('입장 서버에 연결하지 못했습니다. 다시 시도합니다.', true);
            }
            if (res.status === 403 && data && data.error === 'origin not allowed') {
                throw new AdmitError('끄투마블은 kkutu.site에서만 플레이할 수 있습니다.');
            }
            if (!res.ok || !data || !data.ticket || typeof data.roomKey !== 'string') {
                throw new AdmitError(res.status === 429 ? '입장 요청이 너무 많습니다. 잠시 뒤 다시 시도합니다.' : '입장권을 받지 못했습니다. 다시 시도합니다.', true);
            }
            const info = await checkTicket(data.ticket, net);
            if (!info || info.kid !== kid) throw new AdmitError('받은 입장권이 올바르지 않습니다. 새로고침해 주세요.');
            return { ticket: data.ticket, roomKey: data.roomKey, exp: info.exp };
        }

        async function fetchWithRetry() {
            for (let delay = 3000; ; delay = Math.min(delay * 2, 60000)) {
                try {
                    return await fetchOnce();
                } catch (e) {
                    if (!(e instanceof AdmitError) || !e.retry) throw e;
                    status(e.message);
                    await new Promise(r => setTimeout(r, delay));
                }
            }
        }

        let cur = await fetchWithRetry();
        const roomKey = cur.roomKey;
        admitted = true;

        // 만료되기 전에 새 입장권 (이미 연결된 상대는 그대로, 새로 만나는 상대에게 새 것을 보여 줌)
        const scheduleRefresh = () => {
            const wait = Math.max(60000, cur.exp - Date.now() - REFRESH_BEFORE_MS);
            setTimeout(async () => {
                try {
                    const next = await fetchWithRetry();
                    if (next.roomKey !== roomKey) problem('입장 정보가 바뀌었습니다. 새로고침해 주세요.');
                    cur = next;
                } catch (e) {
                    problem(e.message);
                }
                scheduleRefresh();
            }, Math.min(wait, 2147483647));
        };
        scheduleRefresh();

        return {
            net,
            roomKey,
            kid,
            ticket: () => cur.ticket,
            sign: async (text) => toB64(await subtle().sign(SIGN, pair.privateKey, enc.encode(text))),
            checkTicket: (tk, ignoreExpiry) => checkTicket(tk, net, ignoreExpiry),
            verify
        };
    }

    root.KkutuAuth = { admit, AdmitError };
})(typeof window !== 'undefined' ? window : globalThis);
