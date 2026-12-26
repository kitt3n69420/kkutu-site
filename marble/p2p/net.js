// =============================================
// P2P 연결 — Trystero(Nostr 공개 릴레이로 서로 찾은 뒤 WebRTC로 직접 연결)
// =============================================
// 서버가 없으므로 "누가 접속해 있나"도 브라우저끼리 직접 주고받는다.
//  - 'pres' : 접속 정보(닉네임·방·준비 상태)  — client.js가 사용
//  - 'game' : 게임 메시지 { t: 종류, d: 내용 } — PeerGame이 사용
//  - 'chat' : 정해진 채팅 말 번호 — client.js가 사용 (예전 버전은 이 종류를 모르면 그냥 버림)
// 릴레이는 처음 서로 찾을 때만 쓰이고, 게임 메시지는 WebRTC 데이터 채널로 직접 오간다.
(function (root) {
    'use strict';

    const APP_ID = 'kkutu-marble-p2p';
    const LOBBY_ID = 'lobby-v1';

    /**
     * @param {object} o
     * @param {string} [o.channel]          같은 채널끼리만 만남 (테스트용 분리 등)
     * @param {(peer:string)=>void} [o.onPeerJoin]
     * @param {(peer:string)=>void} [o.onPeerLeave]
     * @param {(data:any, peer:string)=>void} [o.onPresence]
     * @param {(type:string, data:any, peer:string)=>void} [o.onGame]
     * @param {(data:any, peer:string)=>void} [o.onChat]
     * @param {(err:any)=>void} [o.onError]
     */
    function connect(o) {
        const T = root.Trystero;
        if (!T || typeof T.joinRoom !== 'function') throw new Error('Trystero를 불러오지 못했습니다.');

        // identity 'none': 탭마다 따로 (기본값 'local'은 같은 브라우저의 탭끼리 같은 사용자로 묶임)
        const roomId = o.channel ? `${LOBBY_ID}-${o.channel}` : LOBBY_ID;
        const room = T.joinRoom({ appId: APP_ID, identity: 'none' }, roomId);
        const pres = room.makeAction('pres');
        const game = room.makeAction('game');
        const chat = room.makeAction('chat');
        const connected = new Set();
        const warn = (e) => { if (e && e.kind !== 'disconnected') console.warn('[net] 전송 실패', e); };

        const api = {
            selfId: null,
            ready: null,
            connected,
            /** 접속 정보 — target이 없으면 모두에게 */
            sendPresence(data, target) {
                if (target && !connected.has(target)) return;
                pres.send(data, target ? { target } : undefined).catch(warn);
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
            leave() { connected.clear(); return room.leave().catch(() => {}); }
        };

        room.onPeerJoin(ctx => {
            connected.add(ctx.peerId);
            if (o.onPeerJoin) o.onPeerJoin(ctx.peerId);
        });
        room.onPeerLeave(ctx => {
            connected.delete(ctx.peerId);
            if (o.onPeerLeave) o.onPeerLeave(ctx.peerId);
        });
        pres.onMessage((data, ctx) => { if (o.onPresence) o.onPresence(data, ctx.peerId); });
        game.onMessage((data, ctx) => {
            if (!data || typeof data !== 'object' || typeof data.t !== 'string' || data.t.length > 12) return;
            if (o.onGame) o.onGame(data.t, data.d, ctx.peerId);
        });
        chat.onMessage((data, ctx) => { if (o.onChat) o.onChat(data, ctx.peerId); });
        if (typeof room.onError === 'function') room.onError(err => { if (o.onError) o.onError(err); });

        api.ready = room.getSelf().then(s => { api.selfId = s.peerId; return s.peerId; });
        return api;
    }

    root.KkutuNet = { connect, APP_ID, LOBBY_ID };
})(typeof window !== 'undefined' ? window : globalThis);
