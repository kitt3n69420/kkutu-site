// =============================================
// P2P 연결 — Trystero(Nostr 공개 릴레이로 서로 찾은 뒤 WebRTC로 직접 연결)
// =============================================
// 게임 서버는 없으므로 "누가 접속해 있나"도 브라우저끼리 직접 주고받는다.
//  - 'auth' : 입장권 확인 인사 { v, tk: 입장권, s: 신원 키 서명 } — 여기서만 사용
//  - 'pres' : 접속 정보(닉네임·방·준비 상태)  — client.js가 사용
//  - 'game' : 게임 메시지 { t: 종류, d: 내용 } — PeerGame이 사용
//  - 'chat' : 정해진 채팅 말 번호 — client.js가 사용
// 릴레이는 처음 서로 찾을 때만 쓰이고, 게임 메시지는 WebRTC 데이터 채널로 직접 오간다.
//
// 입장 (p2p/auth.js)
//  - 방 비밀번호(roomKey)는 Worker가 입장권과 함께 준다. 모르면 연결 신호를 풀 수 없어
//    WebRTC 연결 자체가 안 된다.
//  - 연결되면 서로 입장권과 "보내는 사람·받는 사람 ID"에 대한 신원 키 서명을 보낸다.
//    확인이 끝난 상대만 connected에 들어가고, 그 전에는 어떤 메시지도 받지도 보내지도 않는다.
(function (root) {
    'use strict';

    const APP_ID = 'kkutu-marble-p2p';
    const LOBBY_ID = 'lobby-v2';      // v2: 입장권 도입 (입장권 없는 예전 클라이언트와 분리)
    const HELLO_RETRY_MS = 3000;
    const HELLO_TRIES = 5;

    /**
     * @param {object} o
     * @param {object} o.admission         KkutuAuth.admit() 결과
     * @param {string} [o.channel]          같은 채널끼리만 만남 (테스트용 분리)
     * @param {(peer:string)=>void} [o.onPeerJoin]   입장권 확인이 끝난 상대만
     * @param {(peer:string)=>void} [o.onPeerLeave]
     * @param {(data:any, peer:string)=>void} [o.onPresence]
     * @param {(type:string, data:any, peer:string)=>void} [o.onGame]
     * @param {(data:any, peer:string)=>void} [o.onChat]
     * @param {(err:any)=>void} [o.onError]
     */
    function connect(o) {
        const T = root.Trystero;
        if (!T || typeof T.joinRoom !== 'function') throw new Error('Trystero를 불러오지 못했습니다.');
        const adm = o.admission;
        if (!adm || typeof adm.roomKey !== 'string' || typeof adm.sign !== 'function') throw new Error('입장권이 없습니다.');

        // identity 'none': 탭마다 따로 (기본값 'local'은 같은 브라우저의 탭끼리 같은 사용자로 묶임)
        const roomId = `${LOBBY_ID}-${adm.net}` + (o.channel ? `-${o.channel}` : '');
        const room = T.joinRoom({ appId: APP_ID, identity: 'none', password: adm.roomKey }, roomId);
        const auth = room.makeAction('auth');
        const pres = room.makeAction('pres');
        const game = room.makeAction('game');
        const chat = room.makeAction('chat');
        const linked = new Set();       // WebRTC로 연결된 상대 (확인 전 포함)
        const connected = new Set();    // 입장권 확인이 끝난 상대
        const identity = new Map();     // peer → 신원 ID (입장권 공개키에서)
        const warn = (e) => { if (e && e.kind !== 'disconnected') console.warn('[net] 전송 실패', e); };
        const helloText = (from, to) => `kkutu-marble-hello|1|${adm.net}|${roomId}|${from}|${to}`;

        const api = {
            selfId: null,
            ready: null,
            connected,
            /** 접속 정보 — target이 없으면 모두에게 */
            sendPresence(data, target) {
                if (target && !connected.has(target)) return;
                const list = target ? [target] : [...connected];
                if (!list.length) return;
                pres.send(data, { target: list }).catch(warn);
            },
            /** 게임 메시지 — targets 중 직접 연결된 사람에게만 (나머지는 PeerGame이 다른 사람을 거쳐 받음) */
            sendGame(type, data, targets) {
                const list = (targets || [...connected]).filter(p => connected.has(p));
                if (!list.length) return;
                game.send({ t: type, d: data }, { target: list }).catch(warn);
            },
            /** 채팅 — 직접 연결된 모두에게 (받는 쪽이 같은 방인지 봄) */
            sendChat(data) {
                const list = [...connected];
                if (!list.length) return;
                chat.send(data, { target: list }).catch(warn);
            },
            /** 게임 커밋에 붙일 증명: 내 입장권 + 신원 키 서명 */
            async prove(text) {
                return { tk: adm.ticket(), s: await adm.sign(text) };
            },
            /**
             * 다른 사람(또는 나)의 커밋 증명 확인 → 신원 ID / null
             * 직접 연결된 상대라면 인사 때 확인한 신원과 같아야 한다.
             */
            async verifyProof(peer, text, proof) {
                if (!proof || typeof proof !== 'object') return null;
                const info = await adm.checkTicket(proof.tk, true);
                if (!info) return null;
                if (peer === api.selfId) { if (info.kid !== adm.kid) return null; }
                else if (identity.has(peer) && identity.get(peer) !== info.kid) return null;
                return (await adm.verify(info.key, text, proof.s)) ? info.kid : null;
            },
            leave() { connected.clear(); linked.clear(); return room.leave().catch(() => {}); }
        };

        async function sendHello(peer, tries) {
            const self = await api.ready;
            if (!linked.has(peer)) return;
            try {
                const s = await adm.sign(helloText(self, peer));
                auth.send({ v: 1, tk: adm.ticket(), s }, { target: peer }).catch(warn);
            } catch (e) { warn(e); }
            // 상대가 아직 듣고 있지 않았을 수 있으니, 상대를 확인할 때까지 몇 번 더 보낸다
            if (tries > 1) setTimeout(() => { if (linked.has(peer) && !connected.has(peer)) sendHello(peer, tries - 1); }, HELLO_RETRY_MS);
        }

        async function onHello(data, peer) {
            if (connected.has(peer) || !data || typeof data !== 'object' || data.v !== 1 || typeof data.s !== 'string') return;
            linked.add(peer);
            const self = await api.ready;
            const info = await adm.checkTicket(data.tk);
            if (!info || !(await adm.verify(info.key, helloText(peer, self), data.s))) return;
            if (connected.has(peer) || !linked.has(peer)) return;
            identity.set(peer, info.kid);
            connected.add(peer);
            // 내 인사가 먼저 갔다가 버려졌을 수 있으니 한 번 더 (상대가 이미 확인했으면 무시됨)
            sendHello(peer, 1);
            if (o.onPeerJoin) o.onPeerJoin(peer);
        }

        room.onPeerJoin(ctx => {
            linked.add(ctx.peerId);
            sendHello(ctx.peerId, HELLO_TRIES);
        });
        room.onPeerLeave(ctx => {
            const peer = ctx.peerId;
            linked.delete(peer);
            identity.delete(peer);
            const was = connected.delete(peer);
            if (was && o.onPeerLeave) o.onPeerLeave(peer);
        });
        auth.onMessage((data, ctx) => { onHello(data, ctx.peerId).catch(warn); });
        // 입장권을 확인하지 않은 상대의 메시지는 버린다
        pres.onMessage((data, ctx) => { if (connected.has(ctx.peerId) && o.onPresence) o.onPresence(data, ctx.peerId); });
        game.onMessage((data, ctx) => {
            if (!connected.has(ctx.peerId)) return;
            if (!data || typeof data !== 'object' || typeof data.t !== 'string' || data.t.length > 12) return;
            if (o.onGame) o.onGame(data.t, data.d, ctx.peerId);
        });
        chat.onMessage((data, ctx) => { if (connected.has(ctx.peerId) && o.onChat) o.onChat(data, ctx.peerId); });
        if (typeof room.onError === 'function') room.onError(err => { if (o.onError) o.onError(err); });

        api.ready = room.getSelf().then(s => { api.selfId = s.peerId; return s.peerId; });
        return api;
    }

    root.KkutuNet = { connect, APP_ID, LOBBY_ID };
})(typeof window !== 'undefined' ? window : globalThis);
