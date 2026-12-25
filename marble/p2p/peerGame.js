// =====================================================================
// P2P 게임 진행 엔진 (서버 없음, "모두가 검증")
//
// 모든 참가자가 같은 gameLogic.js를 같은 순서로 실행한다. 서로 주고받는 것은
//   1) 선택(decision): 주사위 굴리기/구매/턴 넘기기 등 — 본인이 ECDSA로 서명
//   2) 난수 공개값(reveal): 해시 체인 commit-reveal (fair.js 참고)
// 뿐이고, 결과(돈/위치 등)는 각자 직접 계산한다. 그래서 누가 개발자도구로 자기
// 화면의 상태를 바꿔도 다른 사람의 게임에는 영향이 없고, 단계마다 상태 해시를
// 비교해서 어긋나면 다수 쪽 기록으로 다시 맞춘다.
//
// 흐름
//   prep(방장) → commit(각자: 공개키 + 해시체인 머리) → go(방장: 커밋 목록 확정)
//   → reveal 0번으로 시드 결정 → 순서 섞기/보드 생성 → 게임 진행
//
// 연결 끊김
//   조정자(로스터 순서상 첫 번째로 살아있는 플레이어)가 dq로 그 사람의 기록을
//   모으고 drop으로 "여기까지만 유효"를 확정해서 알린다. 게임 흐름이 그 지점을
//   넘어서 그 사람의 선택/공개값이 필요해지는 순간(모두에게 같은 지점) 기권 처리.
// =====================================================================
(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.PeerGameLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const DEFAULT_TIMEOUTS = { roll: 90000, end: 60000, draft: 60000, prompt: 60000 };
    const DEFAULT_TUNE = {
        needDelay: 1000,      // 이만큼 기다려도 안 오면 다른 사람에게 대신 달라고 요청
        needRepeat: 3000,
        stallGrace: 45000,    // 선택 제한시간 + 이만큼 지나도 안 오면 연결 끊김으로 처리
        revealStall: 20000,   // 난수 공개값은 자동이라 이만큼이면 끊김으로 처리
        lostGrace: 4000,      // 연결이 끊긴 뒤 다시 붙을 때까지 기다리는 시간
        dqWait: 2500,         // 끊긴 사람의 기록을 모을 때 답을 기다리는 시간
        commitWait: 20000     // 시작할 때 모두의 커밋을 기다리는 시간
    };
    const MAX_VS = 2000;
    const GONE = Symbol('gone');
    const TIMEOUT = Symbol('timeout');

    const START_MONEYS = [50000, 75000, 100000, 150000, 200000];
    const RULE_FLAGS = ['draft', 'landBuyout', 'lineMonopoly', 'publicGoods', 'beggarKing', 'serverShuffle', 'slightlyRandom'];
    const MAX_PLAYERS = 8;

    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const dead = () => new Promise(() => {});
    const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
    const isHex64 = (s) => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
    const isB64url = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s);
    const validJwk = (j) => j && j.kty === 'EC' && j.crv === 'P-256' && isB64url(j.x) && isB64url(j.y);
    const decText = (gid, p, d, kind, vs) => `${gid}|${p}|${d}|${kind}|${vs}`;

    function clampInt(v, lo, hi, def) {
        const n = Number(v);
        if (!Number.isFinite(n)) return def;
        const i = Math.floor(n);
        return i < lo ? lo : (i > hi ? hi : i);
    }

    /** 방장이 보낸 룰을 그대로 믿지 않고 허용된 값만 남긴다 */
    function sanitizeRules(r) {
        r = (r && typeof r === 'object') ? r : {};
        const out = {
            gameMode: ['solo', 'double', 'team'].includes(r.gameMode) ? r.gameMode : 'solo',
            startMoney: START_MONEYS.includes(Number(r.startMoney)) ? Number(r.startMoney) : 100000
        };
        RULE_FLAGS.forEach(k => { out[k] = r[k] === true; });
        // 도메인 분배와 라인 독점은 동시에 켤 수 없다 (분배가 우선)
        if (out.draft && out.lineMonopoly) out.lineMonopoly = false;
        return out;
    }

    /** 시작 가능 여부 — 불가능하면 이유 문자열 */
    function checkStart(rules, playerCount) {
        const mode = sanitizeRules(rules).gameMode;
        if (playerCount < 2) return '최소 2명의 플레이어가 필요합니다.';
        if (playerCount > MAX_PLAYERS) return `플레이어는 최대 ${MAX_PLAYERS}명입니다.`;
        if (mode === 'double' || mode === 'team') {
            const label = mode === 'double' ? '더블' : '팀전';
            if (playerCount < 4) return `${label} 모드는 최소 4명이 필요합니다.`;
            if (playerCount % 2 !== 0) return `${label} 모드는 플레이어 수가 짝수여야 합니다.`;
        }
        return null;
    }

    /**
     * 시드에서 순서 섞기 + 게임 생성 (모두에게 같은 결과)
     * double: players[i].socketIds = [peerA, peerB] (원래 서버 버전의 소켓 ID 자리에 peer ID)
     */
    function setupGame(logic, roster, rules, seed, ui, randomProvider) {
        const order = new logic.SeededRandom(`${seed}:order`).shuffle(roster.slice());
        const rule = rules.draft ? 'draft' : 'instant';
        const opts = { seed, randomProvider };
        const playerOfPeer = new Map();
        let game;
        if (rules.gameMode === 'double') {
            const n = order.length / 2;
            const names = [], pairs = [];
            for (let t = 0; t < n; t++) {
                const m0 = order[t], m1 = order[t + n];
                names.push(`${m0.name} & ${m1.name}`);
                pairs.push([m0.peer, m1.peer]);
                playerOfPeer.set(m0.peer, t);
                playerOfPeer.set(m1.peer, t);
            }
            game = new logic.KkutuMarbleGame(ui, n, rules.startMoney, rule, names, rules, 'double', null, opts);
            game.players.forEach((p, i) => { p.socketIds = pairs[i].slice(); p.activeDoubleIndex = 0; });
        } else if (rules.gameMode === 'team') {
            const n = order.length / 2;
            const ta = order.map((c, i) => ({ teamId: i % n, teamMemberIndex: Math.floor(i / n) }));
            game = new logic.KkutuMarbleGame(ui, order.length, rules.startMoney, rule, order.map(c => c.name), rules, 'team', ta, opts);
            order.forEach((c, i) => playerOfPeer.set(c.peer, i));
        } else {
            game = new logic.KkutuMarbleGame(ui, order.length, rules.startMoney, rule, order.map(c => c.name), rules, 'solo', null, opts);
            order.forEach((c, i) => playerOfPeer.set(c.peer, i));
        }
        return { game, playerOfPeer };
    }

    /** 게임 결과에 영향을 주는 상태만 모아 직렬화 (상태 해시 비교용) */
    function stateSnapshot(game) {
        const ix = (c) => game.board.indexOf(c);
        return JSON.stringify({
            p: game.players.map(p => [p.money, p.position, p.inJail, p.jailTurns, p.isSpaceTraveling, p.isBankrupt,
                p.skipNextWildcard, p.inventory.freePass, p.inventory.goldenCard, p.inventory.molcomMaster,
                p.transportOwnerBonus, p.isSurrendered, p.activeDoubleIndex, p.socketIds, p.properties.map(ix)]),
            b: game.board.map(c => [c.name, c.owner ? c.owner.id : -1, c.tollMultiplier === undefined ? null : c.tollMultiplier,
                c.channels ? [c.channels.potato, c.channels.naengi, c.channels.darae] : null, c.powerOutage ? 1 : 0]),
            g: [game.fundAmount, game.fundTax, game.globalDoubleToll, game.hotTimeTurns, game.hotTimeAnchor, game.hotTimeFirstTransition,
                game.currentPlayerIndex, game.randomEventCount, game.gameEnded, game.awaitingEndTurn, game.draftIndex, game.draftDirection, game.draftTurnsUsed],
            d: [game.deck.undrawnCount, game.deck.cards.map(c => c.name)]
        });
    }

    // =================================================================
    // 게임 로직에 넘기는 ui 객체
    //   - 화면 표시는 view(KkutuUI)에 전달 (빨리감기 중이거나 view가 없으면 생략)
    //   - 선택이 필요한 프롬프트는 PeerGame.decide()로: 주인은 직접 고르고 서명해서
    //     보내고, 나머지는 그 선택이 도착할 때까지 기다린다.
    //   - 옛 판(epoch가 바뀐 뒤)의 흐름은 영원히 멈춘다 (dead promise)
    // =================================================================
    class FlowUI {
        constructor(pg, epoch) {
            this.pg = pg;
            this.epoch = epoch;
            this._moving = false;
        }
        get live() { return this.pg.epoch === this.epoch && !this.pg.destroyed; }
        get view() { return (this.live && !this.pg.fast) ? this.pg.view : null; }
        get game() { return this.pg.game; }
        get audio() { return this.view ? this.pg.audio : null; }
        _current() { return this.game.players[this.game.currentPlayerIndex]; }
        _decide(player, kind, spec, opts) { return this.pg.decide(this.epoch, player, kind, spec, opts); }

        // ── 표시 ──
        log(msg) {
            if (!this.live) return dead();
            this.pg._gameLog(msg);
            return Promise.resolve();
        }
        updateStatus() { const v = this.view; if (v) v.updateStatus(); }
        updateBoard() { const v = this.view; if (v) v.updateBoard(); }
        updateTokens() { this._moving = false; const v = this.view; if (v) v.updateTokens(); }
        animateMoney(player, amount, type) { const v = this.view; if (v) v.animateMoney(player, amount, type); }
        playSFX(name) { const a = this.audio; if (a) a.playSFX(name); }
        playVoice(name) { const a = this.audio; if (a) a.playVoice(name); }
        playVoiceSequence(names) { const a = this.audio; if (a) a.playVoiceSequence(names); return Promise.resolve(); }
        playBGM(name) { const a = this.audio; if (a) a.playBGM(name); }
        stopBGM() { const a = this.audio; if (a) a.stopBGM(); }
        hideControls() { const v = this.view; if (v) v.hideControls(); }
        showWinner(name, color, note) {
            if (!this.live) return;
            this.pg._winner = { name, color, note };
            const v = this.view;
            if (v) v.showWinner(name, color, note);
        }
        showDiceAnimation(d1, d2) {
            if (!this.live) return dead();
            const v = this.view;
            if (!v) return Promise.resolve();
            const a = this.pg.audio;
            if (a) a.playSFX('diceroll');
            return Promise.all([v.showDiceAnimation(d1, d2), sleep(1500)]).then(() => {
                if (!this.live || !this.pg.audio) return;
                const sum = d1 + d2;
                if (d1 === d2) this.pg.audio.playVoiceSequence(['double', String(sum)]);
                else this.pg.audio.playVoice(String(sum));
            });
        }
        // 게임 로직이 player.position을 한 칸씩 바꾸고 wait()를 부르므로,
        // wait() 때마다 말 위치를 다시 그리면 그대로 이동 애니메이션이 된다.
        showMove() { this._moving = true; }
        wait(ms) {
            if (!this.live) return dead();
            const v = this.view;
            if (!v) return Promise.resolve();
            if (this._moving) {
                v.updateTokens();
                if (this.pg.audio && this.pg.audio.playMove) this.pg.audio.playMove();
            }
            return sleep(ms);
        }
        showWildcard(playerId, playerName, cardName, desc) {
            if (!this.live) return dead();
            this.pg._gameLog(`${playerName}님이 와일드카드 '${cardName}'을(를) 뽑았습니다! — ${desc}`);
            const v = this.view;
            if (!v) return Promise.resolve();
            // 카드 모달은 뽑은 사람에게만 (다른 사람은 로그로 확인)
            if (!this.pg.isMyPlayer(playerId)) return sleep(2000);
            return this._localModal(v, v.showWildcard(playerName, cardName, desc));
        }
        alert(msg) {
            if (!this.live) return dead();
            const v = this.view;
            if (!v || !this.pg.controls(this._current())) return Promise.resolve(true);
            return this._localModal(v, v.alert(msg)).then(() => true);
        }
        /**
         * 내 화면에만 뜨는 안내 창: [확인]을 누르거나 잠시 뒤 저절로 닫힘.
         * 게임 결과와 무관하고(선택이 아님) 내 화면만 잠깐 기다리므로 다른 사람과 어긋나지 않는다.
         */
        _localModal(v, shown) {
            let closed = false;
            const done = Promise.resolve(shown).then(() => { closed = true; });
            return Promise.race([done, sleep(this.pg.bot ? 1500 : 8000)]).then(() => {
                if (!closed && v.modalOverlay) v.modalOverlay.style.display = 'none';
                if (!this.live) return dead();
            });
        }

        // ── 턴 단계: 구동기(PeerGame._drive)가 처리 ──
        enableRollDice() { this.pg._setPhase(this.epoch, { kind: 'roll' }); }
        enableEndTurn() { this.pg._setPhase(this.epoch, { kind: 'end' }); }
        enableDraftMode(cb) { this.pg._setPhase(this.epoch, { kind: 'draft', cb }); }

        // ── 선택 프롬프트 ──
        promptItemUse(player, amount, isToll) {
            if (!this.live) return dead();
            const allowed = ['none'];
            if (isToll && player.inventory.freePass > 0) allowed.push('freePass');
            if (player.inventory.goldenCard > 0) allowed.push('goldenCard');
            if (allowed.length === 1) return Promise.resolve('none');
            return this._decide(player, 'item', {
                ask: v => v.promptItemUse(player, amount, isToll),
                bot: r => pick(r, allowed),
                sanitize: x => allowed.includes(x) ? x : 'none',
                def: 'none'
            });
        }

        promptSelect(title, message, options, boardMode = false) {
            if (!this.live) return dead();
            const vals = options.map(o => String(o.value));
            if (vals.length === 0) return Promise.resolve('');
            return this._decide(this._current(), 'select', {
                ask: v => v.promptSelect(title, message, options, boardMode).then(x => String(x)),
                bot: r => pick(r, vals),
                sanitize: x => { const i = vals.indexOf(String(x)); return options[i >= 0 ? i : 0].value; },
                def: options[0].value,
                tdef: vals[0]
            });
        }

        enableHackingSelection(servers, resolve) {
            if (!this.live) return;
            const valid = servers.map(c => this.game.board.indexOf(c));
            this._decide(this._current(), 'hack', {
                ask: v => new Promise(r => {
                    if (v.showSelectionGuide) v.showSelectionGuide('해킹', '파괴할 상대 서버를 클릭하세요.');
                    v.enableHackingSelection(servers, r);
                }),
                bot: r => pick(r, valid),
                sanitize: x => valid.includes(x) ? x : 'skip',
                def: 'skip'
            }).then(resolve);
        }

        confirm(msg) {
            if (!this.live) return dead();
            return this._decide(this._current(), 'confirm', {
                ask: v => v.confirm(msg),
                bot: r => r() < 0.5,
                sanitize: x => x === true,
                def: false
            });
        }

        promptOddEvenPrediction() {
            if (!this.live) return dead();
            const vals = ['odd', 'even'];
            return this._decide(this._current(), 'oddeven', {
                ask: v => v.promptOddEvenPrediction(),
                bot: r => pick(r, vals),
                sanitize: x => vals.includes(x) ? x : 'even',
                def: 'even'
            });
        }

        promptSelectServerToBuild(player, servers) {
            if (!this.live) return dead();
            const n = servers.length;
            return this._decide(player, 'buildsel', {
                ask: v => v.promptSelectServerToBuild(player, servers),
                bot: r => (r() < 0.8 ? Math.floor(r() * n) : 'cancel'),
                sanitize: x => (Number.isInteger(x) && x >= 0 && x < n) ? x : 'cancel',
                def: 'cancel'
            });
        }

        showModal(title, bodyHtml, buttons) {
            if (!this.live) return dead();
            const vals = buttons.map(b => b.value);
            return this._decide(this._current(), 'modal', {
                ask: v => v.showModal(title, bodyHtml, buttons),
                bot: r => pick(r, vals),
                sanitize: x => vals.includes(x) ? x : vals[0],
                def: vals[0]
            });
        }

        promptTollOrBuyout(player, cell, toll, buyoutCost, allowBuyout = true) {
            if (!this.live) return dead();
            const vals = allowBuyout ? ['toll', 'buyout'] : ['toll'];
            return this._decide(player, 'toll', {
                ask: v => v.promptTollOrBuyout(player, cell, toll, buyoutCost, allowBuyout),
                bot: r => pick(r, vals),
                sanitize: x => vals.includes(x) ? x : 'toll',
                def: 'toll'
            });
        }

        promptPurchase(player, cell, isOwned) {
            if (!this.live) return dead();
            const isServer = cell instanceof this.pg.logic.ServerCell;
            const none = { buy: false, darae: 0, naengi: 0, potato: 0 };
            return this._decide(player, 'purchase', {
                ask: v => v.promptPurchase(player, cell, isOwned),
                bot: r => {
                    if (r() < 0.25) return none;
                    if (!isServer) return { buy: true, darae: 0, naengi: 0, potato: 0 };
                    return { buy: true, darae: Math.floor(r() * 2), naengi: Math.floor(r() * 2), potato: Math.floor(r() * 2) };
                },
                sanitize: x => (x && typeof x === 'object' && x.buy === true)
                    ? { buy: true, darae: clampInt(x.darae, 0, 3, 0), naengi: clampInt(x.naengi, 0, 3, 0), potato: clampInt(x.potato, 0, 2, 0) }
                    : { ...none },
                def: none
            });
        }

        promptTeammateSupport(teammate, player, remaining, maxSend) {
            if (!this.live) return dead();
            return this._decide(teammate, 'support', {
                ask: v => v.promptTeammateSupport(player.name, remaining, maxSend),
                bot: r => (r() < 0.5 ? maxSend : 0),
                sanitize: x => clampInt(x, 0, maxSend, 0),
                def: 0
            });
        }

        // 자산 처분: 선/네트워크에는 칸 객체 대신 보드 위치로 보낸다
        _encodeAsset(res) {
            if (!res || typeof res !== 'object') return { action: 'surrender' };
            if (res.action === 'surrender') return { action: 'surrender' };
            return { action: res.action, cellIndex: this.game.board.indexOf(res.cell), channelType: res.channelType };
        }
        _cheapestSale(player) {
            const props = player.properties.slice().sort((a, b) => a.getTotalValue() - b.getTotalValue());
            return props.length ? { action: 'sell_domain', cellIndex: this.game.board.indexOf(props[0]) } : { action: 'surrender' };
        }
        _botAsset(player, r, allowTransfer) {
            const props = player.properties;
            if (!props.length) return { action: 'surrender' };
            const cell = pick(r, props);
            const idx = this.game.board.indexOf(cell);
            if (cell.channels && r() < 0.5) {
                const types = ['potato', 'naengi', 'darae'].filter(t => cell.channels[t] > 0);
                if (types.length) return { action: 'sell_channel', cellIndex: idx, channelType: pick(r, types) };
            }
            if (allowTransfer && r() < 0.3) return { action: 'transfer_domain', cellIndex: idx };
            return { action: 'sell_domain', cellIndex: idx };
        }
        _decodeAsset(player, x, actions, fallback) {
            if (!x || typeof x !== 'object' || !actions.includes(x.action)) return fallback();
            if (x.action === 'surrender') return { action: 'surrender' };
            const board = this.game.board;
            if (!Number.isInteger(x.cellIndex) || x.cellIndex < 0 || x.cellIndex >= board.length) return fallback();
            const cell = board[x.cellIndex];
            if (!player.properties.includes(cell)) return fallback();
            if (x.action === 'sell_channel') {
                if (!['potato', 'naengi', 'darae'].includes(x.channelType)) return fallback();
                // 없는 채널을 팔겠다는 요청을 계속 보내 진행을 막는 것 방지
                if (!(cell instanceof this.pg.logic.ServerCell) || !(cell.channels[x.channelType] > 0)) return fallback();
                return { action: 'sell_channel', cell, channelType: x.channelType };
            }
            return { action: x.action, cell };
        }

        promptDebtAction(player, debt, creditor = null) {
            if (!this.live) return dead();
            const surrender = () => ({ action: 'surrender' });
            const beggarKing = !!this.game.rules.beggarKing;
            return this._decide(player, 'debt', {
                ask: v => v.promptDebtAction(player, debt, creditor, beggarKing).then(res => this._encodeAsset(res)),
                bot: r => (!beggarKing && r() < 0.05) ? { action: 'surrender' } : this._botAsset(player, r, !!creditor),
                sanitize: x => this._decodeAsset(player, x, ['surrender', 'sell_channel', 'sell_domain', 'transfer_domain'], surrender),
                def: surrender(),
                tdef: () => this._cheapestSale(player)   // 시간 초과는 가장 싼 땅부터 자동 매각
            });
        }

        promptSellAction(player, debt) {
            if (!this.live) return dead();
            // 기권 선택지가 없는 루프라 잘못된 값이면 첫 번째 땅을 자동 매각 (무한 루프 방지)
            const auto = () => player.properties.length
                ? { action: 'sell_domain', cell: player.properties[0] }
                : { action: 'skip' };
            return this._decide(player, 'sell', {
                ask: v => v.promptSellAction(player, debt).then(res => this._encodeAsset(res)),
                bot: r => this._botAsset(player, r, false),
                sanitize: x => this._decodeAsset(player, x, ['sell_channel', 'sell_domain'], auto),
                def: auto(),
                tdef: () => this._cheapestSale(player)
            });
        }

        enableSpaceTravelSelection(cb) {
            if (!this.live) return dead();
            return this._decide(this._current(), 'space', {
                ask: v => new Promise(r => {
                    if (v.showSelectionGuide) v.showSelectionGuide('끄투 서버 목록', '이동할 칸을 클릭하세요.');
                    v.enableSpaceTravelSelection(r);
                }),
                bot: r => Math.floor(r() * 40),
                sanitize: x => (Number.isInteger(x) && x >= 0 && x < 40) ? x : null,
                def: null
            }).then(v => cb(v));
        }
    }

    // =================================================================
    class PeerGame {
        /**
         * @param {object} o
         * @param {object} o.logic   gameLogic.js 내보내기 (KkutuMarbleGame 등)
         * @param {object} o.fair    fair.js
         * @param {{send(type:string, data:object, targets:string[]):void}} o.net
         * @param {string} o.self    내 peer ID
         * @param {object} o.prep    { gid, host, roster:[{peer,name}], rules }
         * @param {string[]} [o.members]  게임 메시지를 받을 다른 참가자(관전자 포함)
         * @param {object} [o.view]  KkutuUI (없으면 화면 없이 계산만)
         * @param {object} [o.audio] audioManager
         * @param {boolean} [o.bot]  자동 플레이 (테스트용)
         * @param {(type:string, data:any)=>void} [o.onEvent]
         */
        constructor(o) {
            this.logic = o.logic;
            this.fair = o.fair;
            this.net = o.net;
            this.self = o.self;
            this.view = o.view || null;
            this.audio = o.audio || null;
            this.fast = !!o.fast;
            this.bot = !!o.bot;
            this.botDelay = o.botDelay || 0;
            this.botRng = o.botRng || Math.random;
            this.timeouts = { ...DEFAULT_TIMEOUTS, ...(o.timeouts || {}) };
            this.tune = { ...DEFAULT_TUNE, ...(o.tune || {}) };
            this.onEvent = o.onEvent || (() => {});
            this.onHashHook = o.onHashHook || null;   // 테스트용: (단계 번호, 상태 해시)

            const prep = o.prep;
            this.prep = { gid: prep.gid, host: prep.host, roster: prep.roster.map(r => ({ peer: r.peer, name: r.name })), rules: sanitizeRules(prep.rules) };
            this.gid = prep.gid;
            this.host = prep.host;
            this.rules = this.prep.rules;
            this.roster = this.prep.roster;
            this.rosterSet = new Set(this.roster.map(r => r.peer));
            this.nameOf = new Map(this.roster.map(r => [r.peer, r.name]));
            this.isPlayer = this.rosterSet.has(this.self);

            this.members = new Set((o.members || []).filter(p => p !== this.self));
            this.connected = new Set(o.connected || this.members);

            // 암호 재료
            this.keys = null;
            this.chain = null;
            this.commits = new Map();
            this.pubKeys = new Map();
            this.verifiers = new Map();
            this.goDone = false;
            this.goSent = false;
            this.early = [];

            // 네트워크로 받은 기록 (판을 다시 계산해도 유지)
            this.decs = new Map(this.roster.map(r => [r.peer, new Map()]));
            this.drops = new Map();
            this.frozen = new Set();
            this.dropping = new Set();
            this.dqCollect = new Map();
            this.lostAt = new Map();
            this.myRevealed = new Set();
            this.waiters = new Map();
            // 중계 힌트: author → 그 사람의 메시지를 직접 못 받는 것 같은 peer들
            // (need로 대신 받아 간 적이 있으면 이후 새 항목은 바로 전달)
            this.relayTo = new Map();
            this.peerHashes = new Map();
            this.myHashes = new Map();
            this.hashWarned = false;
            this.syncFrom = null;

            // 게임 흐름 상태 (판을 다시 계산하면 초기화)
            this.epoch = 0;
            this.game = null;
            this.ui = null;
            this.playerOfPeer = new Map();
            this.gone = new Set();
            this.decIdx = new Map();
            this.phaseNo = 0;
            this._pending = null;
            this._phaseWaiter = null;
            this._winner = null;
            this.logLines = [];
            this.logBuffer = [];

            this.started = false;
            this.ended = false;
            this.destroyed = false;
            this.ticker = null;
        }

        // ─────────────────────────────────────────────────────────
        // 시작
        // ─────────────────────────────────────────────────────────
        async begin() {
            this.ticker = setInterval(() => this._tick(), 500);
            if (this.ticker.unref) this.ticker.unref();
            if (this.isPlayer) {
                this.keys = await this.fair.generateSigningKeys();
                this.chain = new this.fair.HashChain();
                const c = { pub: this.keys.publicJwk, head: this.chain.head() };
                this.commits.set(this.self, c);
                this._send('commit', { gid: this.gid, p: this.self, pub: c.pub, head: c.head });
            }
            if (this.self === this.host) {
                this._maybeGo();
                setTimeout(() => {
                    if (!this.goSent && !this.destroyed) {
                        this._send('abort', { gid: this.gid, reason: '응답하지 않는 플레이어가 있어 시작을 취소했습니다.' });
                        this._abort('응답하지 않는 플레이어가 있어 시작을 취소했습니다.');
                    }
                }, this.tune.commitWait);
            } else {
                setTimeout(() => {
                    if (!this.goDone && !this.destroyed && !this.syncFrom) this._abort('게임 시작 정보를 받지 못했습니다.');
                }, this.tune.commitWait + 5000);
            }
        }

        /** 늦게 들어온 관전자: client.js가 받은 syncr로 PeerGame을 만든 뒤 호출 */
        adoptSync(data, from) {
            this.syncFrom = from;
            if (!this.ticker) {
                this.ticker = setInterval(() => this._tick(), 500);
                if (this.ticker.unref) this.ticker.unref();
            }
            return this._onSyncr(data, from);
        }

        /** 상태가 어긋난 참가자: 다수 쪽 기록을 받아 다시 계산 */
        requestSync(target) {
            this.syncFrom = target;
            if (!this.ticker) {
                this.ticker = setInterval(() => this._tick(), 500);
                if (this.ticker.unref) this.ticker.unref();
            }
            this._send('sync', { gid: this.gid }, [target]);
        }

        _maybeGo() {
            if (this.goSent || this.destroyed) return;
            if (!this.roster.every(r => this.commits.has(r.peer))) return;
            this.goSent = true;
            const commits = {};
            this.roster.forEach(r => { commits[r.peer] = this.commits.get(r.peer); });
            this._send('go', { gid: this.gid, commits });
            this._applyGo(commits).then(ok => { if (ok) this._rebuild(); });
        }

        async _applyGo(commits) {
            if (this.goDone) return true;
            for (const r of this.roster) {
                const c = commits && commits[r.peer];
                if (!c || !isHex64(c.head) || !validJwk(c.pub)) { this._abort('시작 정보가 올바르지 않습니다.'); return false; }
                const direct = this.commits.get(r.peer);
                if (direct && (direct.head !== c.head || direct.pub.x !== c.pub.x || direct.pub.y !== c.pub.y)) {
                    this._abort('플레이어들의 시작 정보가 서로 다릅니다.');
                    return false;
                }
            }
            for (const r of this.roster) {
                const c = commits[r.peer];
                try {
                    this.pubKeys.set(r.peer, await this.fair.importPublicKey(c.pub));
                } catch (e) {
                    this._abort('공개키를 읽을 수 없습니다.');
                    return false;
                }
                this.commits.set(r.peer, { pub: c.pub, head: c.head });
                this.verifiers.set(r.peer, new this.fair.RevealVerifier(c.head));
            }
            this.goDone = true;
            const early = this.early;
            this.early = [];
            for (const [t, d, f] of early) this.handle(t, d, f);
            return true;
        }

        _abort(reason) {
            if (this.destroyed) return;
            this.destroy();
            this.onEvent('aborted', reason);
        }

        destroy() {
            this.destroyed = true;
            this.epoch++;
            if (this.ticker) clearInterval(this.ticker);
            this.ticker = null;
            this.waiters.clear();
            if (this.view && this.view.cancelInteraction) this.view.cancelInteraction();
        }

        /** 스스로 나가기 */
        leave() {
            if (this.destroyed) return;
            this._send('bye', { gid: this.gid });
            this.destroy();
        }

        // ─────────────────────────────────────────────────────────
        // 참가자 연결 상태 (client.js가 알려줌)
        // ─────────────────────────────────────────────────────────
        addMember(peer) {
            if (peer === this.self) return;
            this.members.add(peer);
            this.connected.add(peer);
        }
        removeMember(peer) {
            this.members.delete(peer);
            this.connected.delete(peer);
        }
        setConnected(peer, on) {
            if (on) this.connected.add(peer); else this.connected.delete(peer);
        }

        // ─────────────────────────────────────────────────────────
        // 조회
        // ─────────────────────────────────────────────────────────
        myPlayer() {
            if (!this.game || !this.playerOfPeer.has(this.self)) return null;
            return this.game.players[this.playerOfPeer.get(this.self)] || null;
        }
        isMyPlayer(playerId) { return this.playerOfPeer.get(this.self) === playerId; }
        controls(player) { return !!player && this.controllerOf(player) === this.self; }

        /** 이 플레이어(더블 모드는 팀)의 지금 선택권자 peer — 모두 나갔으면 null */
        controllerOf(player) {
            if (player.socketIds) {
                const i = player.activeDoubleIndex;
                const a = player.socketIds[i], b = player.socketIds[1 - i];
                if (a && !this.gone.has(a)) return a;
                if (b && !this.gone.has(b)) return b;
                return null;
            }
            for (const [peer, idx] of this.playerOfPeer) {
                if (idx === player.id) return this.gone.has(peer) ? null : peer;
            }
            return null;
        }

        /** 게임 흐름상 "나간 사람"으로 확정 (모두에게 같은 시점) */
        _markGone(peer) {
            if (this.gone.has(peer)) return;
            this.gone.add(peer);
            if (!this.game) return;
            for (const p of this.game.players) {
                if (!p.socketIds) continue;
                const i = p.socketIds.indexOf(peer);
                if (i === -1) continue;
                p.socketIds[i] = null;
                if (p.socketIds[p.activeDoubleIndex] === null && p.socketIds[1 - p.activeDoubleIndex] !== null) {
                    p.activeDoubleIndex = 1 - p.activeDoubleIndex;
                }
                if (!p.isBankrupt && p.socketIds.some(s => s !== null)) {
                    this.ui.log(`${this.nameOf.get(peer)}님의 연결이 끊겼습니다. 팀원이 계속 진행합니다.`);
                }
            }
        }

        // ─────────────────────────────────────────────────────────
        // 게임 구동
        // ─────────────────────────────────────────────────────────
        _rebuild() {
            if (this.destroyed) return;
            this.epoch++;
            const epoch = this.epoch;
            this.waiters.clear();
            this._pending = null;
            this._phaseWaiter = null;
            this.gone = new Set();
            this.decIdx = new Map();
            this.phaseNo = 0;
            this.myHashes.clear();
            this.game = null;
            this.ended = false;
            this._winner = null;
            this.logLines = [];
            this.logBuffer = [];
            if (this.view && this.started) {
                // 다시 계산할 때는 빨리감기로 따라잡는다
                if (this.view.cancelInteraction) this.view.cancelInteraction();
                this.fast = true;
            }
            this._run(epoch).catch(err => {
                console.error('[PeerGame] 오류', err);
                this.onEvent('warning', '게임 진행 중 오류가 발생했습니다: ' + (err && err.message));
            });
        }

        async _run(epoch) {
            const ui = new FlowUI(this, epoch);
            this.ui = ui;
            const seed = await this._eventSeed(epoch, 0);
            if (epoch !== this.epoch) return;
            const { game, playerOfPeer } = setupGame(this.logic, this.roster, this.rules, seed, ui,
                (eventNo) => this._eventRandom(epoch, eventNo + 1));
            this.game = game;
            this.playerOfPeer = playerOfPeer;
            game.onGameEnd = (winner, reason) => this._onGameEnd(epoch, winner, reason);
            if (this.view) {
                this.view.game = game;
                if (this.view.startGame) this.view.startGame();
            }
            const first = !this.started;
            this.started = true;
            if (first) this.onEvent('started', { game, me: this.myPlayer() });
            await this._drive(epoch);
        }

        async _drive(epoch) {
            const game = this.game;
            await game.start();
            while (epoch === this.epoch && !game.gameEnded) {
                const ph = await this._nextPhase(epoch);
                if (epoch !== this.epoch || game.gameEnded || !ph) return;
                this.phaseNo++;
                this._sendHash();

                if (ph.kind !== 'draft') {
                    const r = this._surrenderGone();
                    if (r === 'current') { game.nextTurn(); continue; }
                    if (r === 'other' && game.checkSurvivalWin()) return;
                }

                const v = await this._phaseDecision(epoch, ph);
                if (epoch !== this.epoch || game.gameEnded) return;

                if (ph.kind === 'draft') {
                    const val = (v === GONE) ? 'skip' : v;
                    if (val === 'skip') this.ui.log(`${game.players[game.currentPlayerIndex].name}님이 선택을 패스했습니다.`);
                    await ph.cb(val);
                } else if (v === GONE) {
                    this._pending = ph;            // 다음 바퀴에서 기권 처리
                } else if (v === 'build') {
                    await game.openBuildManager();
                    if (epoch !== this.epoch) return;
                    if (!game.gameEnded) this._pending = ph;   // 같은 단계로 돌아감
                } else if (ph.kind === 'roll') {
                    await game.handleDiceRoll();
                } else {
                    game.nextTurn();
                }
            }
        }

        _phaseDecision(epoch, ph) {
            const game = this.game;
            const owner = game.players[game.currentPlayerIndex];
            if (this.view && !this.fast && !this.controls(owner) && this.view.disableControls) this.view.disableControls();
            if (ph.kind === 'roll' || ph.kind === 'end') {
                const allowed = ph.kind === 'roll' ? ['roll', 'build'] : ['end', 'build'];
                const ServerCell = this.logic.ServerCell;
                const buildable = owner.properties.some(p => p instanceof ServerCell && !p.isFull());
                return this.decide(epoch, owner, 'phase:' + ph.kind, {
                    ask: v => new Promise(r => {
                        v.onCommand = (c) => { if (allowed.includes(c)) { v.onCommand = null; r(c); } };
                        if (ph.kind === 'roll') v.enableRollDice(); else v.enableEndTurn();
                    }),
                    bot: r => (buildable && r() < 0.15) ? 'build' : allowed[0],
                    sanitize: x => allowed.includes(x) ? x : allowed[0],
                    def: allowed[0]
                }, { phase: true, timeout: this.timeouts[ph.kind] });
            }
            // 분배 대상은 서버 칸만 (관광지·이동수단 등 특수 칸 제외)
            const ServerCellCls = this.logic.ServerCell;
            const free = [];
            game.board.forEach((c, i) => { if (c instanceof ServerCellCls && !c.owner) free.push(i); });
            return this.decide(epoch, owner, 'phase:draft', {
                ask: v => new Promise(r => {
                    v.onCommand = (c) => { if (c === 'skip') { v.onCommand = null; r('skip'); } };
                    v.enableDraftMode(idx => { v.onCommand = null; r(idx); });
                }),
                bot: r => (r() < 0.1 || !free.length) ? 'skip' : pick(r, free),
                sanitize: x => free.includes(x) ? x : 'skip',
                def: 'skip'
            }, { phase: true, timeout: this.timeouts.draft });
        }

        _setPhase(epoch, ph) {
            if (epoch !== this.epoch) return;
            const w = this._phaseWaiter;
            if (w) { this._phaseWaiter = null; w(ph); }
            else this._pending = ph;
        }

        _nextPhase(epoch) {
            if (this._pending) { const p = this._pending; this._pending = null; return Promise.resolve(p); }
            if (this.game.gameEnded) return Promise.resolve(null);
            return new Promise(resolve => { this._phaseWaiter = resolve; });
        }

        /** 나간 사람 기권 처리 (모두에게 같은 시점: 턴 단계 경계) */
        _surrenderGone() {
            const game = this.game;
            let cur = false, other = false;
            const gainers = new Set();   // 땅을 넘겨받은 팀원 (독점 완성 여부를 나중에 한꺼번에 확인)
            for (const p of game.players) {
                if (p.isBankrupt || this.controllerOf(p) !== null) continue;
                this.ui.log(`${p.name}님의 연결이 끊겨 기권 처리되었습니다.`);
                if (game.gameMode === 'team') {
                    const mate = game.players.find(q => q !== p && q.teamId === p.teamId && !q.isBankrupt);
                    if (mate) {
                        for (const prop of p.properties.slice()) {
                            prop.owner = mate;
                            prop.tollMultiplier = 1.0;
                            mate.properties.push(prop);
                            this.ui.log(`[팀 자산 이전] '${prop.name}'을(를) ${mate.name}님에게 이전했습니다.`);
                        }
                        p.properties = [];
                        gainers.add(mate);
                        if (p.money > 0) {
                            mate.money += p.money;
                            this.ui.log(`[팀 자산 이전] ${p.money}핑을 ${mate.name}님에게 이전했습니다.`);
                            p.money = 0;
                        }
                    }
                }
                p.isSurrendered = true;
                p.bankrupt(game);
                if (p === game.players[game.currentPlayerIndex]) cur = true; else other = true;
            }
            if (cur || other) { this.ui.updateBoard(); this.ui.updateTokens(); this.ui.updateStatus(); }
            // 팀 자산 이전으로 독점이 완성되면 그 즉시 승리
            for (const m of gainers) if (!game.gameEnded) game.checkAndDeclareMonopolyWin(m);
            return cur ? 'current' : (other ? 'other' : 'none');
        }

        _onGameEnd(epoch, winner, reason) {
            if (epoch !== this.epoch || this.ended) return;
            this.ended = true;
            const w = this._phaseWaiter;
            this._phaseWaiter = null;
            if (w) w(null);
            this.phaseNo++;          // 종료 상태는 새 번호로 비교 (마지막 단계 해시와 섞이지 않게)
            this._sendHash();
            if (this.fast) this._catchUp();
            this.onEvent('ended', { winner: this._winner, reason });
            // 늦게 도착하는 사람에게 기록을 줄 수 있게 잠시 더 응답
            setTimeout(() => { if (this.ticker && this.ended) { clearInterval(this.ticker); this.ticker = null; } }, 60000);
        }

        /** 빨리감기(다시 계산/늦은 관전) 끝 — 화면을 지금 상태로 */
        _catchUp() {
            if (!this.fast) return;
            this.fast = false;
            const v = this.view;
            if (!v || !this.game) return;
            v.game = this.game;
            v.updateBoard();
            v.updateTokens();
            v.updateStatus();
            for (const m of this.logBuffer) v.log(m);
            this.logBuffer = [];
            if (this.ended && this._winner) v.showWinner(this._winner.name, this._winner.color, this._winner.note);
            this.onEvent('caughtup', null);
        }

        _gameLog(msg) {
            this.logLines.push(msg);
            if (this.logLines.length > 3000) this.logLines.splice(0, 1000);
            if (this.view && !this.fast) this.view.log(msg);
            else if (this.view) {
                this.logBuffer.push(msg);
                if (this.logBuffer.length > 40) this.logBuffer.shift();
            }
        }

        /** 게임 흐름과 무관한 안내 (연결 끊김 감지 등) — 화면 로그에만 */
        _notice(msg) {
            this.onEvent('notice', msg);
        }

        // ─────────────────────────────────────────────────────────
        // 선택 (decision)
        // ─────────────────────────────────────────────────────────
        /**
         * @param spec { ask(view)→Promise<wire>, bot(rng)→wire, sanitize(wire)→value, def: value, tdef?: wire|fn }
         * @param opts { phase?: boolean, timeout?: number }
         * @returns 정리된 값 / 단계 선택에서 모두 나갔으면 GONE
         */
        async decide(epoch, player, kind, spec, opts = {}) {
            for (;;) {
                if (epoch !== this.epoch) return dead();
                const peer = this.controllerOf(player);
                if (peer === null) return opts.phase ? GONE : spec.def;
                const d = this.decIdx.get(peer) || 0;
                const m = await this._obtainDecision(epoch, peer, d, kind, spec, opts);
                if (epoch !== this.epoch) return dead();
                if (m === GONE) { this._markGone(peer); continue; }
                this.decIdx.set(peer, d + 1);
                if (m.kind !== kind) {
                    this._notice(`${this.nameOf.get(peer)}님의 선택 정보가 게임 흐름과 맞지 않아 기본값으로 진행합니다.`);
                    return spec.def;
                }
                let raw;
                try { raw = JSON.parse(m.vs); } catch (e) { raw = undefined; }
                return spec.sanitize(raw);
            }
        }

        _decOrGone(peer, d) {
            const st = this.decs.get(peer);
            const m = st ? st.get(d) : undefined;
            const dr = this.drops.get(peer);
            if (dr) return d < dr.dropD ? m : GONE;
            return m;
        }

        async _obtainDecision(epoch, peer, d, kind, spec, opts) {
            const have = this._decOrGone(peer, d);
            if (have !== undefined) return have;
            const timeout = opts.timeout || this.timeouts.prompt;
            const name = this.nameOf.get(peer);
            if (peer === this.self) {
                this.onEvent('waiting', { mine: true, name, kind, deadline: Date.now() + timeout });
                const raw = await this._askLocal(epoch, spec, timeout);
                if (epoch !== this.epoch) return dead();
                const again = this._decOrGone(peer, d);
                if (again !== undefined) { this.onEvent('waiting', null); return again; }
                let vs = JSON.stringify(raw === undefined ? null : raw);
                if (typeof vs !== 'string' || vs.length > MAX_VS) vs = 'null';
                const sig = await this.fair.sign(this.keys.privateKey, decText(this.gid, peer, d, kind, vs));
                if (epoch !== this.epoch) return dead();
                const again2 = this._decOrGone(peer, d);
                if (again2 !== undefined) { this.onEvent('waiting', null); return again2; }
                const m = { gid: this.gid, p: peer, d, kind, vs, sig };
                this.decs.get(peer).set(d, m);
                this._send('dec', m);
                this.onEvent('waiting', null);
                return m;
            }
            this.onEvent('waiting', { mine: false, name, kind, deadline: Date.now() + timeout });
            const r = await this._waitFor(epoch, `d|${peer}|${d}`, () => this._decOrGone(peer, d),
                { item: { t: 'd', p: peer, d }, stall: timeout + this.tune.stallGrace });
            this.onEvent('waiting', null);
            return r;
        }

        async _askLocal(epoch, spec, timeout) {
            if (this.fast) this._catchUp();
            if (this.bot) {
                if (this.botDelay) await sleep(this.botDelay);
                return spec.bot(this.botRng);
            }
            const tdef = () => (typeof spec.tdef === 'function') ? spec.tdef() : (spec.tdef !== undefined ? spec.tdef : spec.def);
            const v = this.view;
            if (!v) return tdef();
            let timer;
            const tp = new Promise(r => { timer = setTimeout(() => r(TIMEOUT), timeout); });
            const res = await Promise.race([spec.ask(v), tp]);
            clearTimeout(timer);
            if (epoch !== this.epoch) return dead();
            if (res === TIMEOUT) {
                if (v.cancelInteraction) v.cancelInteraction();
                this._notice('시간이 초과되어 자동으로 진행합니다.');
                return tdef();
            }
            return res;
        }

        async _storeDec(peer, it, replace) {
            // it: [d, kind, vs, sig]
            if (!Array.isArray(it) || it.length !== 4) return false;
            const [d, kind, vs, sig] = it;
            if (!Number.isInteger(d) || d < 0 || d > 1e6 || typeof kind !== 'string' || kind.length > 40
                || typeof vs !== 'string' || vs.length > MAX_VS || typeof sig !== 'string' || sig.length > 200) return false;
            const st = this.decs.get(peer);
            const cur = st.get(d);
            if (cur && cur.vs === vs && cur.kind === kind) return true;
            if (cur && (!replace || peer === this.self)) return false;
            const key = this.pubKeys.get(peer);
            if (!key || !(await this.fair.verify(key, decText(this.gid, peer, d, kind, vs), sig))) return false;
            // 서명 확인 중에 끊김이 확정됐으면 확정 지점 뒤의 기록은 받지 않는다
            const dr = this.drops.get(peer);
            if (dr && d >= dr.dropD) return false;
            const cur2 = st.get(d);
            if (cur2 && (!replace || peer === this.self)) return cur2.vs === vs && cur2.kind === kind;
            st.set(d, { gid: this.gid, p: peer, d, kind, vs, sig });
            return true;
        }

        // ─────────────────────────────────────────────────────────
        // 난수 (reveal)
        // ─────────────────────────────────────────────────────────
        _contributors(k) {
            const out = [];
            for (const r of this.roster) {
                if (this.gone.has(r.peer)) continue;
                if (k > 0) {
                    const pl = this.game && this.game.players[this.playerOfPeer.get(r.peer)];
                    if (!pl || pl.isBankrupt) continue;
                }
                out.push(r.peer);
            }
            return out;
        }

        async _eventRandom(epoch, k) {
            const seed = await this._eventSeed(epoch, k);
            return new this.logic.SeededRandom(seed);
        }

        async _eventSeed(epoch, k) {
            const contributors = this._contributors(k);
            if (contributors.includes(this.self)) this._revealOwn(k);
            const parts = [];
            for (const r of this.roster) {
                if (!contributors.includes(r.peer)) { parts.push(null); continue; }
                const v = await this._waitFor(epoch, `r|${r.peer}|${k}`, () => this._revealOrGone(r.peer, k),
                    { item: { t: 'r', p: r.peer, k }, stall: this.tune.revealStall });
                if (epoch !== this.epoch) return dead();
                if (v === GONE) { this._markGone(r.peer); parts.push(null); }
                else parts.push(v);
            }
            return this.fair.combineReveals(this.gid, k, parts);
        }

        _revealOwn(k) {
            if (!this.chain || this.myRevealed.has(k) || this.drops.has(this.self)) return;
            const v = this.chain.reveal(k);
            if (!v) return;
            this.myRevealed.add(k);
            this.verifiers.get(this.self).accept(k, v);
            this._send('rev', { gid: this.gid, p: this.self, k, v });
        }

        _revealOrGone(peer, k) {
            const dr = this.drops.get(peer);
            if (dr && k > dr.dropK) return GONE;
            return this._revealValue(peer, k);
        }

        /** k번째 공개값 — 더 뒤의 값을 알면 해시해서 구할 수 있다 */
        _revealValue(peer, k) {
            const ver = this.verifiers.get(peer);
            if (!ver) return undefined;
            if (ver.has(k)) return ver.get(k);
            let best = Infinity;
            for (const key of ver.known.keys()) if (key > k && key < best) best = key;
            if (best === Infinity) return undefined;
            let bytes = this.fair.fromHex(ver.get(best));
            for (let i = best; i > k; i--) bytes = this.fair.sha256(bytes);
            const hex = this.fair.toHex(bytes);
            ver.known.set(k, hex);
            return hex;
        }

        _maxRevealKey(peer) {
            const ver = this.verifiers.get(peer);
            let mk = -1;
            if (ver) for (const key of ver.known.keys()) if (key > mk) mk = key;
            return mk;
        }

        // ─────────────────────────────────────────────────────────
        // 기다리기 / 대신 받기
        // ─────────────────────────────────────────────────────────
        _waitFor(epoch, key, check, info) {
            const v = check();
            if (v !== undefined) return Promise.resolve(v);
            if (this.fast) this._catchUp();
            return new Promise(resolve => {
                this.waiters.set(key, { epoch, check, resolve, info, since: Date.now(), lastNeed: 0 });
            });
        }

        _poke() {
            for (const [key, w] of this.waiters) {
                if (w.epoch !== this.epoch) { this.waiters.delete(key); continue; }
                const v = w.check();
                if (v !== undefined) { this.waiters.delete(key); w.resolve(v); }
            }
        }

        _tick() {
            if (this.destroyed) return;
            const now = Date.now();
            const needs = [];
            for (const [key, w] of this.waiters) {
                if (w.epoch !== this.epoch) { this.waiters.delete(key); continue; }
                const v = w.check();
                if (v !== undefined) { this.waiters.delete(key); w.resolve(v); continue; }
                if (now - w.since > this.tune.needDelay && now - w.lastNeed > this.tune.needRepeat) {
                    w.lastNeed = now;
                    needs.push(w.info.item);
                }
                if (now - w.since > w.info.stall) this._suspect(w.info.item.p);
            }
            if (needs.length) this._send('need', { gid: this.gid, items: needs.slice(0, 20) });
            this._checkDrops(now);
        }

        _relay(author, type, msg, from) {
            const set = this.relayTo.get(author);
            if (!set || !set.size) return;
            const targets = [...set].filter(p => p !== from && p !== author && this.members.has(p));
            if (targets.length) this._send(type, msg, targets);
        }

        _send(type, data, targets) {
            const list = targets || [...this.members];
            if (!list.length || this.destroyed && type !== 'bye') return;
            try { this.net.send(type, data, list); } catch (e) { console.warn('[PeerGame] 전송 실패', e); }
        }

        // ─────────────────────────────────────────────────────────
        // 연결 끊김 처리
        // ─────────────────────────────────────────────────────────
        _amCoordinator() {
            for (const r of this.roster) {
                const p = r.peer;
                if (this.drops.has(p) || this.frozen.has(p)) continue;
                if (p === this.self) return true;
                if (this.connected.has(p)) return false;
            }
            return false;
        }

        _checkDrops(now) {
            if (!this.goDone || this.ended) return;
            for (const r of this.roster) {
                const x = r.peer;
                if (x === this.self || this.drops.has(x) || this.dropping.has(x)) continue;
                if (this.connected.has(x)) { this.lostAt.delete(x); continue; }
                if (!this.lostAt.has(x)) this.lostAt.set(x, now);
                if (now - this.lostAt.get(x) >= this.tune.lostGrace && this._amCoordinator()) this._startDrop(x, false);
            }
        }

        _suspect(x) {
            if (x === this.self || this.ended || this.drops.has(x) || this.dropping.has(x)) return;
            if (this._amCoordinator()) this._startDrop(x, true);
        }

        async _startDrop(x, force) {
            if (this.dropping.has(x) || this.drops.has(x) || this.destroyed) return;
            this.dropping.add(x);
            const targets = [...this.members].filter(p => p !== x && this.connected.has(p));
            const replies = new Map();
            this.dqCollect.set(x, replies);
            const wasFrozen = this.frozen.has(x);
            this.frozen.add(x);
            this._send('dq', { gid: this.gid, x, force: !!force }, targets);
            const until = Date.now() + this.tune.dqWait;
            while (Date.now() < until && replies.size < targets.length && !this.destroyed) await sleep(100);
            this.dqCollect.delete(x);
            if (this.destroyed || this.drops.has(x)) { this.dropping.delete(x); return; }

            if (!force && [...replies.values()].some(r => r.alive === true)) {
                // 다른 사람과는 연결돼 있음 → 끊지 않고 중계로 계속
                if (!wasFrozen) this.frozen.delete(x);
                this.dropping.delete(x);
                this.lostAt.set(x, Date.now() + 30000);
                this._send('undq', { gid: this.gid, x }, targets);
                this._poke();
                return;
            }

            // 기록 모으기
            for (const rep of replies.values()) {
                if (Array.isArray(rep.decs)) {
                    for (const it of rep.decs.slice(0, 20000)) await this._storeDec(x, it, false);
                }
                if (Array.isArray(rep.rv) && rep.rv.length === 2) {
                    const ver = this.verifiers.get(x);
                    if (ver) ver.accept(rep.rv[0], rep.rv[1]);
                }
            }
            const st = this.decs.get(x);
            let dropD = 0;
            while (st.has(dropD)) dropD++;
            const dropK = this._maxRevealKey(x);
            const decs = [];
            for (let d = 0; d < dropD; d++) { const m = st.get(d); decs.push([m.d, m.kind, m.vs, m.sig]); }
            const msg = { gid: this.gid, x, dropD, dropK, rv: dropK >= 0 ? this.verifiers.get(x).get(dropK) : null, decs };
            this._send('drop', msg);
            await this._applyDrop(msg, this.self);
        }

        _onDq(data, from) {
            const x = data.x;
            if (!this.rosterSet.has(x) || !this.rosterSet.has(from) || from === x || this.drops.has(x)) return;
            if (x === this.self) return;
            if (this.connected.has(x) && !data.force) {
                this._send('dqr', { gid: this.gid, x, alive: true }, [from]);
                return;
            }
            this.frozen.add(x);
            const st = this.decs.get(x);
            const decs = [...st.values()].map(m => [m.d, m.kind, m.vs, m.sig]);
            const mk = this._maxRevealKey(x);
            this._send('dqr', { gid: this.gid, x, alive: false, decs, rv: mk >= 0 ? [mk, this.verifiers.get(x).get(mk)] : null }, [from]);
        }

        _onDqr(data, from) {
            const replies = this.dqCollect.get(data.x);
            if (replies && !replies.has(from)) replies.set(from, data);
        }

        _onUndq(data, from) {
            if (!this.rosterSet.has(from) || this.drops.has(data.x)) return;
            this.frozen.delete(data.x);
        }

        async _applyDrop(msg, from) {
            const x = msg.x;
            if (this.drops.has(x) || !this.rosterSet.has(x)) return;
            if (from !== this.self && (!this.rosterSet.has(from) || from === x)) return;
            if (!Number.isInteger(msg.dropD) || msg.dropD < 0 || !Number.isInteger(msg.dropK) || msg.dropK < -1) return;
            const ver = this.verifiers.get(x);
            if (!ver) return;
            if (msg.dropK >= 0 && !ver.accept(msg.dropK, msg.rv)) return;
            if (Array.isArray(msg.decs)) {
                for (const it of msg.decs.slice(0, msg.dropD)) {
                    if (Array.isArray(it) && it[0] < msg.dropD) await this._storeDec(x, it, false);
                }
            }
            if (this.drops.has(x)) return;
            // 확정된 지점 뒤의 기록은 버린다 (모두 같은 기록을 쓰도록)
            for (const key of [...ver.known.keys()]) if (key > msg.dropK) ver.known.delete(key);
            const st = this.decs.get(x);
            for (const d of [...st.keys()]) if (d >= msg.dropD) st.delete(d);
            this.drops.set(x, { dropD: msg.dropD, dropK: msg.dropK });
            this.frozen.add(x);
            this.dropping.delete(x);
            if (from !== this.self) {
                // 일부만 연결된 경우를 위해 한 번 더 퍼뜨림
                this._send('drop', msg, [...this.members].filter(p => p !== from));
            }
            if (x === this.self) this.onEvent('dropped', null);
            else if (!this.ended) this._notice(`${this.nameOf.get(x)}님의 연결이 끊겼습니다.`);
            this._poke();
        }

        // ─────────────────────────────────────────────────────────
        // 상태 해시 비교 / 다시 맞추기
        // ─────────────────────────────────────────────────────────
        _sendHash() {
            if (!this.game) return;
            const n = this.phaseNo;
            const h = this.fair.sha256Hex(stateSnapshot(this.game));
            this.myHashes.set(n, h);
            if (this.onHashHook) this.onHashHook(n, h);
            if (this.myHashes.size > 64) this.myHashes.delete(this.myHashes.keys().next().value);
            if (this.isPlayer && !this.fast) this._send('hash', { gid: this.gid, n, h });
            this._checkHash(n);
        }

        _onHash(data, from) {
            if (!this.rosterSet.has(from) || !Number.isInteger(data.n) || !isHex64(data.h)) return;
            let m = this.peerHashes.get(data.n);
            if (!m) {
                m = new Map();
                this.peerHashes.set(data.n, m);
                if (this.peerHashes.size > 256) this.peerHashes.delete(this.peerHashes.keys().next().value);
            }
            m.set(from, data.h);
            this._checkHash(data.n);
        }

        _checkHash(n) {
            const mine = this.myHashes.get(n);
            const m = this.peerHashes.get(n);
            if (!mine || !m || this.syncFrom) return;
            const votes = new Map([[mine, this.isPlayer ? 1 : 0]]);
            let diff = false;
            for (const h of m.values()) {
                votes.set(h, (votes.get(h) || 0) + 1);
                if (h !== mine) diff = true;
            }
            if (!diff) return;
            let best = null, bestN = 0;
            for (const [h, c] of votes) if (c > bestN) { best = h; bestN = c; }
            const live = this.roster.filter(r => !this.drops.has(r.peer)).length;
            const majority = bestN * 2 > live;
            if (majority && best === mine) return;          // 내가 다수 쪽 — 소수 쪽이 스스로 맞춘다
            if (majority) {
                const target = [...m.entries()].find(([p, h]) => h === best && this.connected.has(p));
                if (target) {
                    this._notice('게임 상태가 다른 참가자와 달라 다수의 기록으로 다시 맞춥니다.');
                    this.requestSync(target[0]);
                    return;
                }
            }
            // 아직 모두의 해시가 오지 않았으면 판단 보류
            if (m.size + (this.isPlayer ? 1 : 0) < live) return;
            if (!this.hashWarned) {
                this.hashWarned = true;
                this.onEvent('warning', '다른 참가자와 게임 상태가 다릅니다. 누군가 게임을 조작했거나 오류가 생겼을 수 있습니다.');
            }
        }

        _syncPayload() {
            const commits = {};
            this.roster.forEach(r => { commits[r.peer] = this.commits.get(r.peer); });
            const decs = {}, revs = {}, drops = {};
            for (const r of this.roster) {
                decs[r.peer] = [...this.decs.get(r.peer).values()].map(m => [m.d, m.kind, m.vs, m.sig]);
                const mk = this._maxRevealKey(r.peer);
                revs[r.peer] = mk >= 0 ? [mk, this.verifiers.get(r.peer).get(mk)] : null;
            }
            for (const [x, dr] of this.drops) drops[x] = dr;
            return { gid: this.gid, prep: this.prep, commits, decs, revs, drops };
        }

        _onSync(data, from) {
            if (!this.goDone) return;
            this._send('syncr', this._syncPayload(), [from]);
        }

        async _onSyncr(data, from) {
            if (from !== this.syncFrom) return;
            this.syncFrom = null;
            if (!this.goDone) {
                if (!(await this._applyGo(data.commits))) return;
            }
            for (const r of this.roster) {
                const list = data.decs && data.decs[r.peer];
                if (Array.isArray(list)) for (const it of list.slice(0, 20000)) await this._storeDec(r.peer, it, true);
                const rv = data.revs && data.revs[r.peer];
                if (Array.isArray(rv) && rv.length === 2) {
                    const ver = this.verifiers.get(r.peer);
                    if (ver && Number.isInteger(rv[0])) ver.accept(rv[0], rv[1]);
                }
            }
            if (data.drops && typeof data.drops === 'object') {
                for (const r of this.roster) {
                    const dr = data.drops[r.peer];
                    if (!dr || this.drops.has(r.peer) || !Number.isInteger(dr.dropD) || !Number.isInteger(dr.dropK)) continue;
                    const ver = this.verifiers.get(r.peer);
                    for (const key of [...ver.known.keys()]) if (key > dr.dropK) ver.known.delete(key);
                    const st = this.decs.get(r.peer);
                    for (const d of [...st.keys()]) if (d >= dr.dropD) st.delete(d);
                    this.drops.set(r.peer, { dropD: dr.dropD, dropK: dr.dropK });
                    this.frozen.add(r.peer);
                }
            }
            this.hashWarned = false;
            this._rebuild();
        }

        // ─────────────────────────────────────────────────────────
        // 메시지 처리 (client.js가 gid가 맞는 게임 메시지를 넘겨줌)
        // ─────────────────────────────────────────────────────────
        handle(type, data, from) {
            if (this.destroyed || !data || typeof data !== 'object' || data.gid !== this.gid) return;
            if (!this.goDone && ['rev', 'dec', 'need', 'hash', 'dq', 'dqr', 'drop', 'undq'].includes(type)) {
                if (this.early.length < 500) this.early.push([type, data, from]);
                return;
            }
            switch (type) {
                case 'commit': return this._onCommit(data, from);
                case 'go': return this._onGo(data, from);
                case 'abort': if (from === this.host && !this.goDone) this._abort(typeof data.reason === 'string' ? data.reason.slice(0, 100) : '게임 시작이 취소되었습니다.'); return;
                case 'rev': return this._onRev(data, from);
                case 'dec': return this._onDec(data, from);
                case 'need': return this._onNeed(data, from);
                case 'dq': return this._onDq(data, from);
                case 'dqr': return this._onDqr(data, from);
                case 'undq': return this._onUndq(data, from);
                case 'drop': return this._applyDrop(data, from);
                case 'hash': return this._onHash(data, from);
                case 'sync': return this._onSync(data, from);
                case 'syncr': return this._onSyncr(data, from);
                case 'bye':
                    if (this.rosterSet.has(from)) { this.connected.delete(from); this.lostAt.set(from, Date.now() - this.tune.lostGrace); }
                    this.members.delete(from);
                    return;
            }
        }

        _onCommit(data, from) {
            // 일부만 연결된 경우를 위해 처음 받은 커밋은 한 번씩 퍼뜨린다
            // (중간에서 위조하면 본인이 go에서 불일치를 발견해 시작이 취소될 뿐 속일 수는 없다)
            const p = data.p;
            if (!this.rosterSet.has(p) || !this.rosterSet.has(from) || this.goDone || this.commits.has(p) || p === this.self) return;
            if (!isHex64(data.head) || !validJwk(data.pub)) return;
            this.commits.set(p, { pub: { kty: 'EC', crv: 'P-256', x: data.pub.x, y: data.pub.y }, head: data.head });
            this._send('commit', { gid: this.gid, p, pub: data.pub, head: data.head }, [...this.members].filter(q => q !== from && q !== p));
            if (this.self === this.host) this._maybeGo();
        }

        _onGo(data, from) {
            if (this.goDone || this._goSeen) return;
            // 방장에게서 직접, 또는 방장과 직접 연결이 없을 때만 다른 플레이어가 전달한 것
            const relayed = from !== this.host;
            if (relayed && (!this.rosterSet.has(from) || this.connected.has(this.host))) return;
            this._goSeen = true;
            this._send('go', data, [...this.members].filter(q => q !== from && q !== this.host));
            this._applyGo(data.commits).then(ok => { if (ok) this._rebuild(); });
        }

        _onRev(data, from) {
            const p = data.p;
            if (!this.rosterSet.has(p) || this.frozen.has(p) || this.drops.has(p) || p === this.self) return;
            if (!Number.isInteger(data.k) || !isHex64(data.v)) return;
            const ver = this.verifiers.get(p);
            if (!ver) return;
            const isNew = !ver.has(data.k);
            if (ver.accept(data.k, data.v)) {
                if (isNew) this._relay(p, 'rev', { gid: this.gid, p, k: data.k, v: data.v }, from);
                this._poke();
            }
        }

        async _onDec(data, from) {
            const p = data.p;
            if (!this.rosterSet.has(p) || this.frozen.has(p) || this.drops.has(p) || p === this.self) return;
            const st = this.decs.get(p);
            const cur = st.get(data.d);
            if (cur) {
                if (cur.vs !== data.vs || cur.kind !== data.kind) {
                    this._notice(`${this.nameOf.get(p)}님이 같은 선택을 서로 다르게 보냈습니다 (먼저 받은 것을 사용).`);
                }
                return;
            }
            const ok = await this._storeDec(p, [data.d, data.kind, data.vs, data.sig], false);
            if (!ok) {
                if (!st.has(data.d)) this._notice(`${this.nameOf.get(p)}님의 선택 서명이 올바르지 않아 무시했습니다.`);
                return;
            }
            this._relay(p, 'dec', st.get(data.d) || data, from);
            this._poke();
        }

        _onNeed(data, from) {
            if (!Array.isArray(data.items)) return;
            for (const it of data.items.slice(0, 20)) {
                if (!it || !this.rosterSet.has(it.p)) continue;
                let sent = false;
                if (it.t === 'd' && Number.isInteger(it.d)) {
                    const m = this.decs.get(it.p).get(it.d);
                    if (m) { this._send('dec', m, [from]); sent = true; }
                } else if (it.t === 'r' && Number.isInteger(it.k) && it.k >= 0) {
                    const dr = this.drops.get(it.p);
                    if (dr && it.k > dr.dropK) continue;
                    const v = this._revealValue(it.p, it.k);
                    if (v) { this._send('rev', { gid: this.gid, p: it.p, k: it.k, v }, [from]); sent = true; }
                }
                // 남의 항목을 대신 줬다 = from은 그 사람과 직접 연결이 안 되는 듯 → 앞으로는 바로 전달
                if (sent && it.p !== this.self && it.p !== from) {
                    let set = this.relayTo.get(it.p);
                    if (!set) { set = new Set(); this.relayTo.set(it.p, set); }
                    set.add(from);
                }
            }
        }
    }

    function makePrep(host, players, rules, fair) {
        return {
            gid: fair.randomId(8),
            host,
            roster: players.map(p => ({ peer: p.peer, name: p.name })),
            rules: sanitizeRules(rules)
        };
    }

    return { PeerGame, FlowUI, sanitizeRules, checkStart, setupGame, stateSnapshot, makePrep, GONE, MAX_PLAYERS, START_MONEYS };
});
