// 게임 핵심 로직 (상태 머신 및 Promise 기반 리팩토링)

// Node.js 서버 환경에서는 window/audioManager가 없으므로 no-op 스텁 생성
if (typeof window === 'undefined') {
    const noop = () => {};
    const noopAsync = () => Promise.resolve();
    global.window = {
        audioManager: {
            playSFX: noop,
            playBGM: noop,
            stopBGM: noop,
            playVoice: noop,
            playVoiceSequence: noopAsync,
            playMove: noop
        }
    };
}

// ─────────────────────────────────────────────────────────────
// 시드 기반 난수
// 같은 시드 → 어느 브라우저/서버에서 돌려도 같은 결과 (P2P 검증의 전제 조건)
// 게임 로직 안에서는 Math.random()을 쓰지 않는다.
// ─────────────────────────────────────────────────────────────

/** 문자열 시드를 128비트 상태(32비트 정수 4개)로 해싱 (cyrb128) */
function hashSeed(str) {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0, k; i < str.length; i++) {
        k = str.charCodeAt(i);
        h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
        h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
        h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
        h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    h1 ^= (h2 ^ h3 ^ h4); h2 ^= h1; h3 ^= h1; h4 ^= h1;
    return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/** 시드 기반 의사난수 생성기 (sfc32) */
class SeededRandom {
    constructor(seed) {
        this.seed = String(seed);
        [this.a, this.b, this.c, this.d] = hashSeed(this.seed);
    }

    /** [0, 1) 실수 */
    next() {
        let { a, b, c, d } = this;
        const t = (((a + b) | 0) + d) | 0;
        d = (d + 1) | 0;
        a = b ^ (b >>> 9);
        b = (c + (c << 3)) | 0;
        c = (c << 21) | (c >>> 11);
        c = (c + t) | 0;
        this.a = a; this.b = b; this.c = c; this.d = d;
        return (t >>> 0) / 4294967296;
    }

    /** [0, n) 정수 */
    int(n) {
        return Math.floor(this.next() * n);
    }

    /** 주사위 1개 (1~6) */
    dice() {
        return this.int(6) + 1;
    }

    /** 배열에서 하나 고르기 (빈 배열이면 undefined) */
    pick(array) {
        return array.length > 0 ? array[this.int(array.length)] : undefined;
    }

    /** 피셔-예이츠 셔플 (제자리) */
    shuffle(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = this.int(i + 1);
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }
}

/** 새 게임 시드 (128비트 hex) — 시드를 받지 않았을 때만 사용 */
function generateSeed() {
    const buf = new Uint32Array(4);
    globalThis.crypto.getRandomValues(buf);
    return Array.from(buf, n => n.toString(16).padStart(8, '0')).join('');
}

/**
 * 기본 난수 공급자: 게임 시드 + 이벤트 번호로 이벤트마다 독립된 난수열을 만든다.
 * 서버 버전/테스트에서는 이걸 그대로 쓰고, P2P에서는 commit-reveal로 만든 시드를
 * 돌려주는 함수로 교체한다. (Promise를 돌려줘도 됨)
 * @param {string} gameSeed
 * @returns {(eventNo: number, label: string) => SeededRandom | Promise<SeededRandom>}
 */
function createSeedRandomProvider(gameSeed) {
    return (eventNo) => new SeededRandom(`${gameSeed}:event:${eventNo}`);
}

// 플레이어/팀 색상 (client.js의 PLAYER_COLORS와 동기화 — 앞 4개는 싱글플레이 인게임 색)
// 표시용이라 게임 결과에는 영향 없음
const GAME_COLORS = ['#FF4500', '#2979FF', '#8BC34A', '#EC4899', '#FACC15', '#A855F7', '#14B8A6', '#94A3B8'];

/** 땅이 주인 없는 상태(은행/공공재)로 돌아갈 때의 초기화 — 채널·할증·정전 모두 리셋 */
function releaseCell(cell) {
    cell.owner = null;
    cell.tollMultiplier = 1.0;
    if (cell.channels) cell.channels = { potato: 0, naengi: 0, darae: 0 };
    if (cell.powerOutage) cell.powerOutage = false;
}

class Player {
    constructor(id, name, startingMoney) {
        this.id = id;
        this.name = name;
        this.money = startingMoney;
        this.position = 0;
        this.properties = [];
        this.inJail = false;
        this.jailTurns = 0;
        this.isSpaceTraveling = false;
        this.isBankrupt = false;
        this.skipNextWildcard = false;
        this.inventory = { freePass: 0, goldenCard: 0, molcomMaster: 0 };
        this.transportOwnerBonus = false;
        this.isSurrendered = false;
        // 팀 관련 필드
        this.teamId = null;
        this.teamMemberIndex = 0;
        // 더블 모드 전용
        this.socketIds = null;       // [socketId0, socketId1]
        this.activeDoubleIndex = 0;  // 현재 조작 중인 멤버 인덱스
    }

    async pay(amount, game, isToll = false) {
        if (this.isBankrupt) return 0;
        if (!Number.isFinite(amount) || amount <= 0) return 0;
        if ((isToll && this.inventory.freePass > 0) || this.inventory.goldenCard > 0) {
            let itemUse = null;
            if (game.rules.beggarKing) {
                // 거지왕 룰에서는 아이템이 있으면 강제 사용 (돈을 잃지 않게 방어)
                itemUse = (isToll && this.inventory.freePass > 0) ? 'freePass' : 'goldenCard';
            } else {
                itemUse = await game.ui.promptItemUse(this, amount, isToll);
            }

            if (itemUse === 'freePass' && isToll && this.inventory.freePass > 0) {
                await game.ui.log(`[아이템] ${this.name}님이 '무료이용권'을 사용하여 통행료 ${amount}핑을 면제받았습니다!`);
                this.inventory.freePass--;
                return 0;
            } else if (itemUse === 'goldenCard' && this.inventory.goldenCard > 0) {
                await game.ui.log(`[아이템] ${this.name}님이 '골든카드'를 사용하여 ${amount}핑 지불을 방어했습니다!`);
                this.inventory.goldenCard--;
                return 0;
            }
        }

        if (this.money >= amount) {
            this.money -= amount;
            if (game) {
                game.ui.playSFX('purchase');
                game.ui.updateStatus();
                game.ui.animateMoney(this, amount, 'minus');
            }
            return amount;
        }

        // 돈이 부족한 경우 (파산 위기)
        if (isToll) {
            return await game.handleBankruptcyOrTransfer(this, amount);
        } else {
            // 비 통행료 지불 시 (벌금 등) 자산 매각으로 충당 시도
            return await game.handleFinesWithSell(this, amount);
        }
    }

    receive(amount, game = null) {
        if (!Number.isFinite(amount) || amount <= 0) return;
        this.money += amount;
        if (game) {
            game.ui.playSFX('purchase');
            game.ui.updateStatus();
            game.ui.animateMoney(this, amount, 'plus');
        }
    }

    bankrupt(game) {
        this.isBankrupt = true;
        this.money = 0;
        this.properties.forEach(prop => releaseCell(prop));
        this.properties = [];
        if (game && game.ui) {
            game.ui.updateBoard();
            game.ui.updateTokens();
        }
    }
}

class Cell {
    constructor(index, name, type) {
        this.index = index;
        this.name = name;
        this.type = type;
    }
}

class PropertyCell extends Cell {
    constructor(index, name, type, price, toll) {
        super(index, name, type);
        this.price = price;
        this.baseToll = toll;
        this.owner = null;
        this.tollMultiplier = 1.0;
    }

    getTotalValue() {
        return this.price;
    }
}

class ServerCell extends PropertyCell {
    constructor(index, group, name, prices, tolls) {
        super(index, name, 'SERVER', prices.domain, tolls.domain);
        this.group = group;
        this.prices = prices;
        this.tolls = tolls;
        this.channels = { potato: 0, naengi: 0, darae: 0 };
        this.powerOutage = false;
    }

    getChannelCount() {
        return this.channels.potato + this.channels.naengi + this.channels.darae;
    }

    isFull() {
        return this.getChannelCount() >= 8;
    }

    calculateToll() {
        if (!this.owner) return 0;
        if (this.powerOutage) return 0;
        let totalToll = this.baseToll;
        if (this.channels.potato === 1) totalToll += this.tolls.potato1;
        else if (this.channels.potato === 2) totalToll += this.tolls.potato2;
        if (this.channels.naengi > 0) totalToll += (this.tolls.naengi * this.channels.naengi);
        if (this.channels.darae > 0) totalToll += (this.tolls.darae * this.channels.darae);
        return Math.round(totalToll * this.tollMultiplier);
    }

    getTotalValue() {
        let val = this.price;
        val += this.channels.potato * this.prices.potato;
        val += this.channels.naengi * this.prices.naengi;
        val += this.channels.darae * this.prices.darae;
        return val;
    }
}

class WildcardDeck {
    constructor() {
        this.cards = [
            { name: "Lets Go Gambling!", desc: g => "인생은 도박이야! 랜덤한 여행지로 이동한다.", action: async (g, p) => { const rng = await g.nextRandom('gambling'); await g.movePlayerTo(p, rng.int(40)); } },
            {
                name: "랜덤 여행", desc: g => `주사위 2개를 굴려 합이 7이면 ${g.board[g.getBoardPos(39)].name} 칸으로, 6 이하면 ${g.board[g.getBoardPos(5)].name} 칸으로, 8 이상이면 ${g.board[g.getBoardPos(25)].name} 칸으로 간다.`, action: async (g, p) => {
                    const rng = await g.nextRandom('dice');
                    const dice1 = rng.dice();
                    const dice2 = rng.dice();
                    const diceSum = dice1 + dice2;

                    await g.ui.showDiceAnimation(dice1, dice2);

                    await g.ui.log(`[랜덤 여행] 주사위 합: ${diceSum}`);
                    if (diceSum === 7) await g.movePlayerTo(p, g.getBoardPos(39), true);
                    else if (diceSum <= 6) await g.movePlayerTo(p, g.getBoardPos(5), true);
                    else await g.movePlayerTo(p, g.getBoardPos(25), true);
                }
            },
            {
                name: "순간이동", desc: g => "이전, 다음, 랜덤 1개의 와일드카드 칸 중 한 곳으로 갈 수 있다. 카드는 또 뽑지 않는다.", action: async (g, p) => {
                    // c.index는 원래 인덱스라 보드 섞기 후 배열 위치와 다름 → indexOf로 보드 위치 수집
                    const wildcardBoardPositions = [];
                    g.board.forEach((c, i) => { if (c.type === 'WILDCARD') wildcardBoardPositions.push(i); });

                    let nextIdx = p.position + 1;
                    while (g.board[nextIdx % 40].type !== 'WILDCARD') nextIdx++;
                    const nextW = nextIdx % 40;

                    let prevIdx = p.position - 1;
                    if (prevIdx < 0) prevIdx += 40;
                    while (g.board[prevIdx].type !== 'WILDCARD') {
                        prevIdx--;
                        if (prevIdx < 0) prevIdx += 40;
                    }
                    const prevW = prevIdx;

                    const otherWildcards = wildcardBoardPositions.filter(w => w !== nextW && w !== prevW && w !== p.position);
                    const randomW = otherWildcards.length > 0
                        ? (await g.nextRandom('teleport')).pick(otherWildcards)
                        : undefined;

                    const options = [
                        { value: prevW, label: `이전 와일드카드 (${prevW}번째 칸)` },
                        { value: nextW, label: `다음 와일드카드 (${nextW}번째 칸)` }
                    ];
                    if (randomW !== undefined) {
                        options.push({ value: randomW, label: `랜덤 와일드카드 (${randomW}번째 칸)` });
                    }

                    g.ui.playVoice('selectwheretogo');
                    const selection = await g.ui.promptSelect("순간이동", "이동할 와일드카드 칸을 선택하세요.", options, true);
                    const dest = parseInt(selection);

                    if (isNaN(dest)) {
                        await g.ui.log(`${p.name}님이 순간이동을 취소했습니다.`);
                        return;
                    }

                    await g.ui.log(`${p.name}님이 ${dest}번째 칸 와일드카드로 순간이동합니다!`);
                    p.skipNextWildcard = true;
                    const isForward = dest !== prevW;
                    await g.movePlayerTo(p, dest, true, true, false, isForward);
                }
            },
            { name: "묻고 더블로 가!", desc: g => "이 카드가 등장한 이후로 처음 상대 서버에 들어간 사람은 핑을 2배로 지불해야 한다(중첩 가능)", action: async (g, p) => { g.globalDoubleToll++; g.ui.updateStatus(); await g.ui.log(`[글로벌 효과] 다음 통행료는 ${Math.pow(2, g.globalDoubleToll)}배가 됩니다! (현재 중첩 ${g.globalDoubleToll}회)`); } },
            {
                name: "해킹은 모든 것을 해결해 주지", desc: g => "다른 사람의 서버 하나를 해킹해서 파괴한다.", action: async (g, p) => {
                    const opponentServers = g.board.filter(c =>
                        c instanceof ServerCell && c.owner && c.owner !== p && !c.owner.isBankrupt &&
                        !(g.gameMode === 'team' && c.owner.teamId !== null && c.owner.teamId === p.teamId)
                    );
                    if (opponentServers.length === 0) {
                        await g.ui.log(`[해킹] 파괴할 서버가 없습니다.`);
                        return;
                    }

                    await g.ui.log(`[해킹] 보드에서 파괴할 서버를 클릭하세요.`);
                    const targetBoardIdx = await new Promise(resolve => {
                        g.ui.enableHackingSelection(opponentServers, resolve);
                    });

                    if (targetBoardIdx === 'skip' || targetBoardIdx === null) {
                        await g.ui.log(`[해킹] 시간이 초과되었거나 취소되었습니다.`);
                        return;
                    }

                    const server = g.board[targetBoardIdx];
                    if (!server || !server.owner || server.owner === p) {
                        await g.ui.log(`[해킹] 유효하지 않은 대상입니다.`);
                        return;
                    }
                    const prevOwner = server.owner;
                    prevOwner.properties = prevOwner.properties.filter(prop => prop !== server);
                    releaseCell(server);
                    await g.ui.log(`[해킹] ${prevOwner.name}님의 '${server.name}' 서버를 완전히 파괴했습니다!`);
                    g.ui.updateBoard();
                    g.ui.updateStatus();
                }
            },
            {
                name: "서비스 종료", desc: g => "학업으로 인해 당신은 서버를 운영하기 힘들게 되었다. 가장 비싼 서버를 반값을 주고 팔아야 한다.", action: async (g, p) => {
                    const servers = p.properties.filter(prop => prop instanceof ServerCell).sort((a, b) => b.getTotalValue() - a.getTotalValue());
                    if (servers.length > 0) {
                        const server = servers[0];
                        const sellPrice = server.getTotalValue() / 2;
                        await g.ui.log(`[서비스 종료] ${server.name} 서버를 반값(${sellPrice}핑)에 팝니다.`);
                        p.receive(sellPrice, g);
                        releaseCell(server);
                        p.properties = p.properties.filter(prop => prop !== server);
                        g.ui.updateBoard();
                    } else {
                        await g.ui.log(`[서비스 종료] 팔 서버가 없습니다.`);
                    }
                }
            },
            {
                name: "고장났어요..", desc: g => "서버 컴퓨터를 고쳐야 한다! 채널 하나당 다래는 2000핑, 냉이는 1500핑, 감자는 1000핑을 내야 한다.", action: async (g, p) => {
                    let cost = 0;
                    p.properties.forEach(prop => {
                        if (prop instanceof ServerCell) {
                            cost += prop.channels.darae * 2000 + prop.channels.naengi * 1500 + prop.channels.potato * 1000;
                        }
                    });
                    await g.ui.log(`[수리비] 채널 수리비로 ${cost}핑을 청구합니다.`);
                    if (cost > 0) {
                        const paid = await p.pay(cost, g);
                        if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); }
                    }
                }
            },
            {
                name: "서버비 낼 시간", desc: g => "서버비가 만만치 않다. 채널 하나당 다래는 1500핑, 냉이는 1000핑, 감자는 600핑을 내야 한다.", action: async (g, p) => {
                    let cost = 0;
                    p.properties.forEach(prop => {
                        if (prop instanceof ServerCell) {
                            cost += prop.channels.darae * 1500 + prop.channels.naengi * 1000 + prop.channels.potato * 600;
                        }
                    });
                    await g.ui.log(`[서버비] 서버비로 ${cost}핑을 청구합니다.`);
                    if (cost > 0) {
                        const paid = await p.pay(cost, g);
                        if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); }
                    }
                }
            },
            {
                name: "운영자 고용", desc: g => "핵을 잡기 위해 운영자를 뽑기로 했다. 채널당 다래는 1000핑, 냉이는 600핑, 감자는 300핑을 내야 한다.", action: async (g, p) => {
                    let cost = 0;
                    p.properties.forEach(prop => {
                        if (prop instanceof ServerCell) {
                            cost += prop.channels.darae * 1000 + prop.channels.naengi * 600 + prop.channels.potato * 300;
                        }
                    });
                    await g.ui.log(`[운영자] 운영자 고용비로 ${cost}핑을 청구합니다.`);
                    if (cost > 0) {
                        const paid = await p.pay(cost, g);
                        if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); }
                    }
                }
            },
            { name: "몰컴의 달인", desc: g => "컴퓨터 금지 칸에 도착했을 때 1회에 한해 바로 빠져나올 수 있다.", action: async (g, p) => { p.inventory.molcomMaster++; await g.ui.log(`[획득] '몰컴의 달인' 획득!`); } },
            {
                name: "내가 1등이라니!", desc: g => "당신은 끄투 랭킹 1위를 달성했다. 축하의 의미로 다른 사람들로부터 2000핑씩 받는다.", action: async (g, p) => {
                    for (let op of g.players) {
                        if (op !== p && !op.isBankrupt &&
                            !(g.gameMode === 'team' && op.teamId !== null && op.teamId === p.teamId)) {
                            const paid = await op.pay(2000, g);
                            // 파산해서 남은 잔액이 있어도 받는 사람에게 전달
                            if (paid > 0) p.receive(paid, g);
                        }
                    }
                }
            },
            {
                name: "죽음의 이지선다", desc: g => "홀짝을 예측하고 주사위 2개를 굴린다. 맞추면 주사위 눈 수 X 500핑을 얻고, 틀리면 잃는다.", action: async (g, p) => {
                    const prediction = await g.ui.promptOddEvenPrediction();
                    // 예측을 받은 "뒤에" 난수를 요청해야 함 (P2P에서 미리 알 수 없게)
                    const rng = await g.nextRandom('dice');
                    const dice1 = rng.dice();
                    const dice2 = rng.dice();
                    const diceSum = dice1 + dice2;

                    await g.ui.showDiceAnimation(dice1, dice2);

                    const isEven = (diceSum % 2 === 0);
                    const betEven = (prediction === 'even');

                    if (isEven === betEven) {
                        await g.ui.log(`주사위 합: ${diceSum}. 예측 성공! ${diceSum * 500}핑 획득.`); p.receive(diceSum * 500, g);
                    }
                    else {
                        await g.ui.log(`주사위 합: ${diceSum}. 예측 실패! ${diceSum * 500}핑 잃음.`); await p.pay(diceSum * 500, g);
                    }
                }
            },
            { name: "지름신 강림", desc: g => "상점에서 개쩌는 아이템을 2000핑에 샀다.", action: async (g, p) => { const paid = await p.pay(2000, g); if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); } } },
            { name: "이건 무효!", desc: g => "친구랑 끄투로 내기를 하다 졌다. 2000핑을 잃는다.", action: async (g, p) => { const paid = await p.pay(2000, g); if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); } } },
            { name: "게관위가 또...", desc: g => "게관위에 서버의 등급심사를 맡겼다. 5000핑을 잃는다.", action: async (g, p) => { const paid = await p.pay(5000, g); if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); } } },
            { name: "하늘의 뜻", desc: g => "하늘에서 10000핑이 떨어졌다! 이건 있을 수 없는 일이야!", action: async (g, p) => p.receive(10000, g) },
            { name: "맛있는 겨울 광고", desc: g => "끄투에 광고를 달아놓았더니 짭짤한 광고수익이 들어온다. 1000핑을 얻는다.", action: async (g, p) => p.receive(1000, g) },
            { name: "사랑의 후원", desc: g => "누가 당신의 끄투를 후원해줬다. 2000핑을 얻는다.", action: async (g, p) => p.receive(2000, g) },
            { name: "이벤트 당첨", desc: g => "공식 카페 이벤트에 당첨되어 3000핑을 얻는다.", action: async (g, p) => p.receive(3000, g) },
            { name: "내일은 끄투왕", desc: g => "당신은 끄투 대회에서 우승했다. 5000핑을 얻는다. 축하한다!", action: async (g, p) => p.receive(5000, g) },
            { name: "점검 중!", desc: g => "오늘은 이쪽 서버가 점검중이다. 뒤로 2칸 가자.", action: async (g, p) => await g.movePlayer(p, -2) },
            { name: "서버가 자고있어요", desc: g => "오늘은 이 끄투 서버가 안 켜졌다. 뒤로 3칸 가자", action: async (g, p) => await g.movePlayer(p, -3) },
            {
                name: "시험기간", desc: g => "시험기간이 찾아왔다. 의지력이 강한 당신은 끄투를 끊으려고 컴퓨터를 잠궈버렸다. 컴퓨터 금지 칸으로 간다. 출석 보상도 받지 못한다", action: async (g, p) => {
                    const jailPos = g.getBoardPos(10);
                    p.position = jailPos;
                    p.inJail = true;
                    p.jailTurns = 0;
                    g.ui.playSFX('fail');
                    g.ui.playVoice('computerblocked');
                    await g.ui.log("컴퓨터 금지 칸으로 강제 이동됨!");
                    g.ui.updateTokens();
                }
            },
            {
                name: "서버 한바퀴", desc: g => "현재 위치에서 1바퀴를 돌아 끄투 발전기금과 출석 보상을 얻는다", action: async (g, p) => {
                    const origPos = p.position;
                    const fundPos = g.getBoardPos(20);
                    const stepsToFund = (fundPos - origPos + 40) % 40;
                    const stepsBack = (origPos - fundPos + 40) % 40;

                    await g.ui.log(`[서버 한바퀴] 한 바퀴를 돌아 기금을 회수합니다!`);
                    await g.movePlayer(p, stepsToFund, 100);

                    if (!p.isBankrupt) {
                        p.skipNextWildcard = true;
                        await g.movePlayer(p, stepsBack, 100);
                    }
                }
            },
            {
                name: "링크를 타고", desc: g => `${g.board[g.getBoardPos(15)].name}을(를) 거쳐 ${g.board[g.getBoardPos(3)].name} 칸으로 가자. ${g.board[g.getBoardPos(15)].name} 주인이 있으면 통행료를 지불해야 한다.`, action: async (g, p) => {
                    await g.ui.log(`[링크] ${g.board[g.getBoardPos(15)].name}을(를) 거쳐 (${g.board[g.getBoardPos(3)].name})으로 갑니다.`);
                    await g.movePlayerTo(p, g.getBoardPos(15), true, true, true);
                    if (!p.isBankrupt) await g.movePlayerTo(p, g.getBoardPos(3), true, true, false);
                }
            },
            {
                name: "여기는 어디오?", desc: g => `${g.board[g.getBoardPos(28)].name}을(를) 거쳐서 ${g.board[g.getBoardPos(1)].name} 칸으로 가자. ${g.board[g.getBoardPos(28)].name} 주인이 있으면 통행료는 지불해야 한다.`, action: async (g, p) => {
                    await g.ui.log(`[링크] ${g.board[g.getBoardPos(28)].name}을(를) 거쳐 (${g.board[g.getBoardPos(1)].name})으로 갑니다.`);
                    await g.movePlayerTo(p, g.getBoardPos(28), true, true, true);
                    if (!p.isBankrupt) await g.movePlayerTo(p, g.getBoardPos(1), true, true, false);
                }
            },
            {
                name: "음 맛있다~", desc: g => "끄투 발전 기금 칸에 이때까지 모인 기금을 얻는다. (이동은 하지 않는다)", action: async (g, p) => {
                    await g.ui.log(`[기금 획득] 누적된 기금 ${g.fundAmount}핑 획득!`);
                    p.receive(g.fundAmount, g);
                    g.fundAmount = 0;
                    g.ui.updateBoard();
                }
            },
            {
                name: "업그레이드 타임", desc: g => "자신이 가진 서버 중 하나를 선택해 새 채널을 1개 설치한다. (설치 비용이 발생하며, 돈이 부족하면 자산을 매각해서라도 지어야 합니다.)", action: async (g, p) => {
                    const upgradeableServers = p.properties.filter(prop =>
                        prop instanceof ServerCell && !prop.isFull()
                    );

                    if (upgradeableServers.length > 0) {
                        const decision = await g.ui.promptSelectServerToBuild(p, upgradeableServers);
                        if (decision !== 'cancel') {
                            const s = upgradeableServers[decision];

                            const channelOptions = [];
                            if (s.channels.darae < 3) channelOptions.push({ value: 'darae', label: `다래 채널 (${s.prices.darae}핑, ${s.channels.darae}/3)` });
                            if (s.channels.naengi < 3) channelOptions.push({ value: 'naengi', label: `냉이 채널 (${s.prices.naengi}핑, ${s.channels.naengi}/3)` });
                            if (s.channels.potato < 2) channelOptions.push({ value: 'potato', label: `감자 채널 (${s.prices.potato}핑, ${s.channels.potato}/2)` });

                            const type = channelOptions.length > 0
                                ? await g.ui.promptSelect(`'${s.name}' 채널 선택`, '설치할 채널 종류를 선택하세요.', channelOptions)
                                : '';
                            const cost = type ? s.prices[type] : 0;

                            if (type) {
                                const maxPerType = { darae: 3, naengi: 3, potato: 2 };
                                if (s.channels[type] >= maxPerType[type] || s.isFull()) {
                                    await g.ui.log(`[업그레이드] 채널 한계를 초과했습니다.`);
                                } else {
                                    await p.pay(cost, g);
                                    if (!p.isBankrupt) {
                                        s.channels[type]++;
                                        await g.ui.log(`[업그레이드] '${s.name}' 서버에 ${type} 채널 설치 완료!`);
                                        g.ui.updateBoard();
                                        g.ui.updateStatus();
                                    }
                                }
                            }
                        } else {
                            await g.ui.log(`[업그레이드] 취소되었습니다.`);
                        }
                    } else {
                        await g.ui.log(`[업그레이드] 채널을 추가할 수 있는 서버가 없습니다.`);
                    }
                }
            },
            { name: "전설의 부활", desc: g => "드디어 끄투 공식서버가 부활했다! 끄투 온라인 칸으로 가자.", action: async (g, p) => await g.movePlayerTo(p, g.getBoardPos(39), true) },
            { name: "집에 가고 싶다", desc: g => "출발 칸으로 돌아간다. 출석 보상도 받는다", action: async (g, p) => { await g.movePlayerTo(p, 0, true, true); await g.ui.log("출발지로 돌아가 5000핑을 받았습니다."); } },
            { name: "무료이용권", desc: g => "원하는 때에 1회에 한해서 통행료를 면제받을 수 있다.", action: async (g, p) => { p.inventory.freePass++; await g.ui.log(`[획득] '무료이용권' 획득!`); } },
            { name: "무료이용귄", desc: g => "원하는 때에 1회에 한해서 통행료를 면제받을 수 없다.", action: async (g, p) => { await g.ui.log(`[획득] '무료이용귄' 획득!`); } },
            { name: "골든카드", desc: g => "원하는 때에 1회에 한해서 나쁜 와일드카드 효과나 현금 지불을 면제받을 수 있다.", action: async (g, p) => { p.inventory.goldenCard++; await g.ui.log(`[획득] '골든카드' 획득!`); } },
            { name: "엄청난 인기", desc: g => "서버에 사람이 너무 붐빈다! 앞으로 2칸 도망치자.", action: async (g, p) => await g.movePlayer(p, 2) },
            { name: "디도스 공격", desc: g => "큰일이다! 서버가 DDoS 공격을 받고 있다! 앞으로 3칸 도망치자.", action: async (g, p) => await g.movePlayer(p, 3) },
            {
                name: "더블 앤 하프", desc: g => "자기 땅 두 개를 골라 첫 번째는 통행료 2배, 두 번째는 통행료 절반으로 만든다.", action: async (g, p) => {
                    const owned = p.properties.filter(c => c instanceof PropertyCell);
                    if (owned.length < 2) {
                        await g.ui.log(`[더블 앤 하프] 자신의 소유 땅이 2개 미만이라 효과 없음.`);
                        return;
                    }
                    const options1 = owned.map((c, i) => ({ value: i.toString(), label: c.name }));
                    const selection1 = await g.ui.promptSelect("더블 앤 하프 ①", "통행료를 2배로 만들 땅을 선택하세요.", options1);
                    const idx1 = parseInt(selection1);
                    if (isNaN(idx1)) return;
                    const cell1 = owned[idx1];
                    const remaining = owned.filter((_, i) => i !== idx1);
                    const options2 = remaining.map((c, i) => ({ value: i.toString(), label: c.name }));
                    const selection2 = await g.ui.promptSelect("더블 앤 하프 ②", "통행료를 절반으로 만들 땅을 선택하세요.", options2);
                    const idx2 = parseInt(selection2);
                    if (isNaN(idx2)) return;
                    const cell2 = remaining[idx2];
                    cell1.tollMultiplier = Math.round(cell1.tollMultiplier * 2 * 100) / 100;
                    cell2.tollMultiplier = Math.round(cell2.tollMultiplier * 0.5 * 100) / 100;
                    await g.ui.log(`[더블 앤 하프] '${cell1.name}' 통행료 ${cell1.tollMultiplier}배, '${cell2.name}' 통행료 ${cell2.tollMultiplier}배로 변경!`);
                    g.ui.updateBoard();
                }
            },
            {
                name: "핫타임", desc: g => "다음 플레이어부터 3바퀴 동안 모든 칸의 통행료가 2배가 됩니다. (2인 6턴, 8인 24턴)", action: async (g, p) => {
                    // hotTimeTurns = 남은 바퀴 수. 카드를 뽑은 사람의 차례를 떠날 때마다 1바퀴씩 줄어든다.
                    g.hotTimeTurns = 3;
                    g.hotTimeAnchor = p.id;
                    g.hotTimeFirstTransition = true;
                    g.ui.updateStatus();
                    await g.ui.log(`[핫타임] 다음 플레이어부터 3바퀴간 모든 통행료가 2배가 됩니다!`);
                }
            },
            {
                name: "정전", desc: g => "자신의 무작위 서버 하나의 통행료가 0원이 된다. 누군가가 방문하면 해제된다.", action: async (g, p) => {
                    const myServers = p.properties.filter(prop => prop instanceof ServerCell && !prop.powerOutage);
                    if (myServers.length === 0) {
                        await g.ui.log(`[정전] 정전시킬 수 있는 서버가 없습니다.`);
                        return;
                    }
                    const server = (await g.nextRandom('outage')).pick(myServers);
                    server.powerOutage = true;
                    await g.ui.log(`[정전] '${server.name}' 서버에 정전 발생! 누군가 방문할 때까지 통행료가 무료입니다.`);
                    g.ui.updateBoard();
                }
            },
            {
                name: "투기꾼", desc: g => "무작위 빈 땅이 선택됩니다. 2배 가격으로 구입할 수 있습니다. (채널 건설은 나중에)", action: async (g, p) => {
                    const emptyLands = g.board.filter(c => c instanceof PropertyCell && !c.owner);
                    if (emptyLands.length === 0) {
                        await g.ui.log(`[투기꾼] 구입 가능한 빈 땅이 없습니다.`);
                        return;
                    }
                    const land = (await g.nextRandom('speculator')).pick(emptyLands);
                    const buyPrice = land.price * 2;
                    await g.ui.log(`[투기꾼] '${land.name}' 땅이 선택되었습니다! 2배 가격(${buyPrice}핑)에 구입 가능합니다.`);
                    if (p.money < buyPrice) {
                        await g.ui.log(`[투기꾼] 자금이 부족하여 구입할 수 없습니다.`);
                        return;
                    }
                    const confirmed = await g.ui.confirm(`'${land.name}'을(를) ${buyPrice}핑(2배 가격)에 구입하시겠습니까?`);
                    if (confirmed) {
                        p.money -= buyPrice;
                        g.ui.animateMoney(p, buyPrice, 'minus');
                        land.owner = p;
                        land.tollMultiplier = 1.0;
                        p.properties.push(land);
                        g.ui.playSFX('purchase');
                        g.ui.playVoice('purchasecomplete');
                        await g.ui.log(`[투기꾼] '${land.name}' 구입 완료! (${buyPrice}핑 지불)`);
                        g.ui.updateBoard();
                        g.ui.updateStatus();
                        g.checkAndDeclareMonopolyWin(p);
                    } else {
                        await g.ui.log(`[투기꾼] 구입을 포기했습니다.`);
                    }
                }
            }
        ];
        // 덱 순서를 미리 섞어두지 않는다. P2P에서는 모든 참가자가 상태를 갖고 있으므로
        // 순서가 미리 정해져 있으면 개발자도구로 다음 카드를 엿볼 수 있기 때문.
        // 대신 뽑는 순간 "이번 바퀴에 아직 안 나온 카드" 중에서 무작위로 고른다.
        // cards 배열 앞쪽 undrawnCount개 = 아직 안 나온 카드, 뒤쪽 = 이번 바퀴에 이미 나온 카드
        this.undrawnCount = this.cards.length;
    }

    async draw(game, player) {
        if (this.cards.length === 0) {
            console.error("Wildcard deck is empty! Reshuffling default cards.");
            // 원래는 이 상황이 발생하면 안 됩니다. 비상용으로 재생성 로직이 필요할 수 있습니다.
            return;
        }

        // 한 바퀴를 다 돌았으면 전체를 다시 후보로 (= 덱 다시 섞기)
        if (this.undrawnCount <= 0 || this.undrawnCount > this.cards.length) {
            this.undrawnCount = this.cards.length;
        }
        const rng = await game.nextRandom('wildcard');
        const [card] = this.cards.splice(rng.int(this.undrawnCount), 1);
        this.undrawnCount--;
        console.log(`[Wildcard] Player ${player.name} drew: ${card.name}`);

        try {
            if (['무료이용권', '무료이용귄', '골든카드', '몰컴의 달인'].includes(card.name)) {
                game.ui.playSFX('specialcard');
            } else if (['서비스 종료', '고장났어요..', '서버비 낼 시간', '운영자 고용', '지름신 강림', '이건 무효!', '게관위가 또...', '점검 중!', '서버가 자고있어요', '시험기간', '정전'].includes(card.name)) {
                game.ui.playSFX('fail');
            } else {
                game.ui.playSFX('normalcard');
            }

            const descText = typeof card.desc === 'function' ? card.desc(game) : card.desc;
            await game.ui.showWildcard(player.id, player.name, card.name, descText);

            // 골든카드: 현금 지불 카드는 pay()에서 막고, 그 외 나쁜 카드(이동·매각·정전)는 여기서 막는다.
            // 거지왕 룰에서는 골든카드가 파산을 방해하므로 있으면 강제 사용.
            if (WildcardDeck.BLOCKABLE.includes(card.name) && player.inventory.goldenCard > 0) {
                const use = game.rules.beggarKing
                    ? true
                    : await game.ui.confirm(`'${card.name}' 카드 효과를 골든카드로 막으시겠습니까?`);
                if (use) {
                    player.inventory.goldenCard--;
                    await game.ui.log(`[아이템] ${player.name}님이 '골든카드'를 사용하여 '${card.name}' 효과를 막았습니다!`);
                    game.ui.updateStatus();
                    return;
                }
            }
            await card.action(game, player);
        } catch (error) {
            console.error(`Error executing wildcard '${card.name}':`, error);
        } finally {
            this.cards.push(card);
        }
    }
}

class KkutuMarbleGame {
    /**
     * @param {object} [options]
     * @param {string} [options.seed] 게임 시드. 같은 시드 + 같은 행동 순서 → 항상 같은 결과. 없으면 새로 생성.
     * @param {(eventNo: number, label: string) => SeededRandom | Promise<SeededRandom>} [options.randomProvider]
     *        게임 중 난수 이벤트마다 호출. P2P에서는 commit-reveal 결과를 돌려주는 함수로 교체.
     */
    constructor(ui, playerCount = 2, startMoney = 35000, rule = 'instant', playerNames = [], rules = {}, gameMode = 'solo', teamAssignments = null, options = {}) {
        this.ui = ui;
        this.players = [];
        this.gameMode = gameMode;

        // 난수: 보드 배치(공개 정보)는 시드에서 바로 뽑고,
        // 게임 중 랜덤(주사위·카드 등)은 이벤트마다 공급자에게 새로 요청한다.
        this.seed = options.seed != null ? String(options.seed) : generateSeed();
        this.setupRandom = new SeededRandom(`${this.seed}:setup`);
        this.randomProvider = options.randomProvider || createSeedRandomProvider(this.seed);
        this.randomEventCount = 0;

        // 이름 목록이 없으면 기본 이름 생성
        if (playerNames.length === 0) {
            for (let i = 0; i < playerCount; i++) playerNames.push(`플레이어 ${i + 1}`);
        }

        for (let i = 0; i < playerCount; i++) {
            const p = new Player(i, playerNames[i], startMoney);
            if (gameMode === 'team' && teamAssignments && teamAssignments[i]) {
                p.teamId = teamAssignments[i].teamId;
                p.teamMemberIndex = teamAssignments[i].teamMemberIndex;
            }
            this.players.push(p);
        }

        this.currentPlayerIndex = 0;
        this.fundAmount = 0;
        this.fundTax = 2000;
        this.globalDoubleToll = 0;
        this.deck = new WildcardDeck();
        this.board = this.initBoard();
        this.rule = rule;
        this.rules = { landBuyout: false, lineMonopoly: false, publicGoods: false, beggarKing: false, serverShuffle: false, slightlyRandom: false, ...rules };
        // 도메인 분배와 라인 독점은 함께 쓸 수 없다 (분배가 우선)
        if (rule === 'draft') this.rules.lineMonopoly = false;
        this.gameEnded = false;
        this.hotTimeTurns = 0;          // 핫타임 남은 바퀴 수
        this.hotTimeAnchor = -1;        // 핫타임 카드를 뽑은 플레이어(이 사람의 차례를 지나갈 때마다 1바퀴)
        this.hotTimeFirstTransition = false;

        if (this.rules.slightlyRandom) this.applySlightlyRandom();
        if (this.rules.serverShuffle) this.applyServerShuffle();

        this.draftQueue = [];
        this.draftDirection = 1;
        this.draftIndex = 0;
        this.draftTurnsUsed = [];
        this.draftMaxTurns = 0;
        this.onGameEnd = null;
        this.isProcessingDice = false;
        this.awaitingEndTurn = false;
    }

    /**
     * 게임 중 난수 이벤트 1회(주사위 굴림, 카드 뽑기 등)에 쓸 난수열을 받는다.
     * 모든 참가자가 같은 코드를 같은 순서로 실행하므로 eventNo가 곧 동기화 기준이 된다.
     * 결과를 미리 알면 안 되는 선택(홀짝 예측 등)은 반드시 이 호출 "전에" 받아야 한다.
     * @param {string} label 이벤트 이름 ('dice', 'wildcard' 등) — P2P 표시/디버그용
     * @returns {Promise<SeededRandom>}
     */
    async nextRandom(label) {
        const eventNo = this.randomEventCount++;
        return await this.randomProvider(eventNo, label);
    }

    initBoard() {
        const rng = this.setupRandom;
        const groups = {
            A: rng.shuffle(["DE LZB 끄투", "바로끄투", "티에프끄투", "라이트끄투", "스카이끄투", "개미끄투", "연끄투"]),
            B: rng.shuffle(["쯔투온라인", "레전드끄투", "끄투엔", "이름 없는 끄투", "철팽끄투", "행성끄투", "음악끄투", "카투", "호박파이 끄투", "차누끄투", "휴산끄투", "끄투게임", "파얼끄투"]),
            C: rng.shuffle(["마한끄투", "프로젝트 끄투", "플러스끄투", "트꾸", "끄투블루", "도토리끄투", "투데이끄투", "비트유끄투"]),
            D: rng.shuffle(["BF끄투", "분홍끄투", "끄투닷넷", "끄투클럽", "끄투한국", "알파끄투", "끄투닷컴"]),
            E: rng.shuffle(["끄투리오", "끄투코리아"]),
            X: rng.shuffle(["말꼬리", "이끼", "파워 쿵쿵따", "토스 쿵쿵따", "마이워드", "캔디바 쿵쿵따", "한국 끝말잇기"]),
            // 이동수단 칸 15, 28은 후보 3개 중 2개가 무작위로 배정됨 (32번 칸은 항상 달달소 = free.kkutu.kr)
            T: rng.shuffle(["끄투미", "끄투닷사이트", "끄투커넥트"])
        };

        const createServer = (idx, groupName, pArr) => {
            const [dP, dT, dC, nC, pC, dTl, nTl, p1Tl, p2Tl] = pArr.map(x => x * 100);
            return new ServerCell(idx, groupName, groups[groupName].pop(),
                { domain: dP, darae: dC, naengi: nC, potato: pC },
                { domain: dT, darae: dTl, naengi: nTl, potato1: p1Tl, potato2: p2Tl });
        };
        const createTourism = (idx, p, t) => new PropertyCell(idx, groups['X'].pop(), 'TOURISM', p * 100, t * 100);

        const board = new Array(40);
        board[0] = new Cell(0, "출발", 'START');
        board[1] = createServer(1, 'A', [5, 1, 25, 15, 5, 25, 9, 2, 5]);
        board[2] = new Cell(2, "와일드카드", 'WILDCARD');
        board[3] = createServer(3, 'A', [8, 2, 25, 15, 5, 45, 18, 3, 7]);
        board[4] = createServer(4, 'A', [8, 2, 25, 15, 5, 45, 18, 3, 7]);
        board[5] = createTourism(5, 20, 30);
        board[6] = createServer(6, 'A', [10, 3, 25, 15, 5, 55, 27, 4, 9]);
        board[7] = new Cell(7, "와일드카드", 'WILDCARD');
        board[8] = createServer(8, 'A', [10, 3, 25, 15, 5, 55, 27, 4, 9]);
        board[9] = createServer(9, 'B', [12, 4, 25, 15, 5, 60, 30, 4, 10]);
        board[10] = new Cell(10, "컴퓨터 금지", 'JAIL');
        board[11] = createServer(11, 'B', [14, 5, 50, 30, 10, 75, 45, 6, 15]);
        board[12] = new Cell(12, "와일드카드", 'WILDCARD');
        board[13] = createServer(13, 'B', [16, 5, 50, 30, 10, 90, 50, 6, 18]);
        board[14] = createServer(14, 'B', [16, 5, 50, 30, 10, 90, 50, 6, 18]);
        board[15] = new PropertyCell(15, groups['T'].pop(), 'TRANSPORT', 2000, 3000);
        board[16] = createServer(16, 'B', [18, 6, 50, 30, 10, 95, 55, 7, 20]);
        board[17] = new Cell(17, "와일드카드", 'WILDCARD');
        board[18] = createServer(18, 'B', [18, 6, 50, 30, 10, 95, 55, 7, 20]);
        board[19] = createServer(19, 'C', [20, 6, 50, 30, 10, 100, 60, 8, 22]);
        board[20] = new Cell(20, "끄투발전기금 수령", 'FUND_RECV');
        board[21] = createServer(21, 'C', [22, 7, 75, 40, 15, 105, 70, 9, 25]);
        board[22] = new Cell(22, "와일드카드", 'WILDCARD');
        board[23] = createServer(23, 'C', [24, 7, 75, 45, 15, 110, 75, 10, 30]);
        board[24] = createServer(24, 'C', [24, 7, 75, 45, 15, 110, 75, 10, 30]);
        board[25] = createTourism(25, 50, 60);
        board[26] = createServer(26, 'C', [26, 8, 75, 45, 15, 115, 80, 11, 33]);
        board[27] = createServer(27, 'C', [26, 8, 75, 45, 15, 115, 80, 11, 33]);
        board[28] = new PropertyCell(28, groups['T'].pop(), 'TRANSPORT', 3000, 2000);
        board[29] = createServer(29, 'D', [28, 8, 75, 45, 15, 120, 85, 12, 36]);
        board[30] = new Cell(30, "끄투 서버 목록", 'SPACE_TRAVEL');
        board[31] = createServer(31, 'D', [30, 9, 100, 60, 20, 125, 90, 13, 39]);
        board[32] = new PropertyCell(32, "free.kkutu.kr", 'TRANSPORT', 4500, 4000);
        board[33] = createServer(33, 'D', [32, 9, 100, 60, 20, 140, 100, 15, 45]);
        board[34] = createServer(34, 'D', [32, 9, 100, 60, 20, 140, 100, 15, 45]);
        board[35] = new Cell(35, "와일드카드", 'WILDCARD');
        board[36] = createServer(36, 'E', [35, 10, 100, 60, 20, 150, 110, 17, 50]);
        board[37] = createServer(37, 'E', [35, 10, 100, 60, 20, 150, 110, 17, 50]);
        board[38] = new Cell(38, "끄투 발전 기금 수납처", 'FUND_PAY');
        board[39] = new PropertyCell(39, "끄투 온라인", 'TOURISM', 15000, 30000);
        return board;
    }

    getBoardPos(originalIndex) {
        return this.board.findIndex(c => c.index === originalIndex);
    }

    applyServerShuffle() {
        const rng = this.setupRandom;
        const shuffleAtPositions = (positions) => {
            const cells = positions.map(i => this.board[i]);
            rng.shuffle(cells);
            positions.forEach((pos, i) => this.board[pos] = cells[i]);
        };
        const serverPos = [], tourismPos = [], transportPos = [];
        this.board.forEach((cell, i) => {
            if (cell instanceof ServerCell) serverPos.push(i);
            else if (cell.type === 'TOURISM') tourismPos.push(i);
            else if (cell.type === 'TRANSPORT' && cell.index !== 32) transportPos.push(i); // 32번(달달소)은 고정
        });
        shuffleAtPositions(serverPos);
        shuffleAtPositions(tourismPos);
        shuffleAtPositions(transportPos);

        // 기존 FUND_PAY(납부처)를 와일드카드로, 랜덤 와일드카드 2곳을 납부처로 교체
        const fundPayPos = this.getBoardPos(38);
        const fundPayOrigIdx = this.board[fundPayPos].index;
        this.board[fundPayPos] = new Cell(fundPayOrigIdx, "와일드카드", 'WILDCARD');

        const wildcardPositions = [];
        this.board.forEach((cell, i) => { if (cell.type === 'WILDCARD') wildcardPositions.push(i); });
        rng.shuffle(wildcardPositions);
        wildcardPositions.slice(0, 2).forEach(pos => {
            const origIdx = this.board[pos].index;
            this.board[pos] = new Cell(origIdx, "끄투 발전 기금 수납처", 'FUND_PAY');
        });
    }

    applySlightlyRandom() {
        const rng = this.setupRandom;
        const shuffleAtPositions = (positions) => {
            const cells = positions.map(i => this.board[i]);
            rng.shuffle(cells);
            positions.forEach((pos, i) => this.board[pos] = cells[i]);
        };
        [[1, 9], [11, 19], [21, 29], [31, 39]].forEach(([start, end]) => {
            for (let offset = start; offset <= end; offset += 3) {
                const chunk = [];
                for (let i = offset; i < offset + 3 && i <= end; i++) chunk.push(i);
                shuffleAtPositions(chunk);
            }
        });
        shuffleAtPositions([10, 20, 30]);
    }

    /**
     * 라인 독점 대상 묶음. 칸 번호가 아니라 "현재 보드 위치" 기준이라
     * 서버 셔플 후에도 화면에 보이는 한 변(1~9, 11~19, 21~29, 31~39)과 일치한다.
     * 마지막 묶음은 관광지·이동수단 전체.
     */
    getMonopolyGroups() {
        const groups = [[1, 9], [11, 19], [21, 29], [31, 39]].map(([s, e]) => {
            const cells = [];
            for (let i = s; i <= e; i++) if (this.board[i] instanceof PropertyCell) cells.push(this.board[i]);
            return cells;
        });
        groups.push(this.board.filter(c => c.type === 'TOURISM' || c.type === 'TRANSPORT'));
        return groups.filter(g => g.length > 0);
    }

    /** 소유권이 바뀐 직후 호출 — 독점이 완성되는 순간 바로 승리 처리 */
    checkAndDeclareMonopolyWin(player) {
        if (!this.rules.lineMonopoly || this.gameEnded || !player || player.isBankrupt) return false;
        const isTeam = this.gameMode === 'team' && player.teamId !== null;
        for (const cells of this.getMonopolyGroups()) {
            if (isTeam) {
                // 팀전: 같은 팀이 라인 전체를 소유하면 (혼자 다 가져도) 팀 승리
                if (cells.every(c => c.owner && c.owner.teamId === player.teamId)) {
                    const teamPlayers = this.players.filter(p => !p.isBankrupt && p.teamId === player.teamId);
                    this.declareTeamWinner(teamPlayers, player.teamId, '라인 독점');
                    return true;
                }
            } else if (cells.every(c => c.owner === player)) {
                this.declareWinner(player, '라인 독점');
                return true;
            }
        }
        return false;
    }

    /** 거지왕: 팀전이면 팀 단위 승리 */
    declareBeggarKing(player) {
        if (this.gameMode === 'team' && player.teamId !== null) {
            this.declareTeamWinner(this.players.filter(p => p.teamId === player.teamId), player.teamId, '거지왕');
        } else {
            this.declareWinner(player, '거지왕');
        }
    }

    /** 전원 파산: 승자 없음 */
    declareAllBankrupt() {
        if (this.gameEnded) return;
        this.gameEnded = true;
        this.ui.stopBGM();
        this.ui.playSFX('fail');
        this.ui.log(`\n모든 플레이어가 파산했습니다. 게임이 종료됩니다.`);
        this.ui.hideControls();
        this.ui.showWinner('전원 파산', '#94A3B8', '모든 플레이어가 파산하여 승자 없이 게임이 종료되었습니다.');
        if (this.onGameEnd) this.onGameEnd(null, '전원 파산');
    }

    declareWinner(player, reason = '') {
        if (this.gameEnded) return;
        this.gameEnded = true;
        this.ui.stopBGM();
        this.ui.playSFX('winner');
        const reasonText = reason ? ` [${reason}]` : '';
        this.ui.log(`\n게임 종료! ${player.name}님이 승리했습니다!${reasonText}`);
        this.ui.hideControls();
        this.ui.showWinner(player.name, GAME_COLORS[player.id % GAME_COLORS.length]);
        
        if (this.onGameEnd) {
            this.onGameEnd(player, reason);
        }
    }

    async start() {
        this.ui.updateBoard();
        this.ui.updateTokens();
        this.ui.updateStatus();

        if (this.rule === 'draft') {
            this.ui.playBGM('bgm');
            // 분배 대상은 서버 칸만 (관광지·이동수단 같은 특수 칸은 제외).
            // 사람마다 쓸 수 있는 턴은 (서버 수 / 인원, 올림) + 2 — 패스도 1턴으로 센다.
            // 턴이 모두 소진되거나 서버가 다 분배되면 끝나며, 남은 칸은 주인 없는 공공재로 남는다.
            const serverCount = this.board.filter(c => c instanceof ServerCell).length;
            this.draftMaxTurns = Math.ceil(serverCount / this.players.length) + 2;
            this.draftTurnsUsed = this.players.map(() => 0);
            await this.ui.log(`도메인 분배 룰 시작: 서버 칸을 하나씩 가져가세요. (특수 칸 제외, 각자 최대 ${this.draftMaxTurns}턴 / 패스도 1턴)`);
            this.draftQueue = this.players.map((_, i) => i);
            this.draftIndex = 0;
            this.draftDirection = 1;
            this.processDraftTurn();
        } else {
            this.ui.playBGM('bgm');
            await this.ui.log(`게임이 시작되었습니다. ${this.players[0].name}의 턴입니다.`);
            this.ui.playVoice('dice');
            this.ui.enableRollDice();
        }
    }

    async processDraftTurn() {
        const hasFree = this.board.some(c => c instanceof ServerCell && !c.owner);
        const turnsLeft = (idx) => this.draftMaxTurns - this.draftTurnsUsed[idx];

        // 턴을 다 쓴 사람은 건너뛴다 (스네이크 순서를 한 바퀴 이상 훑어도 없으면 분배 종료)
        let guard = this.draftQueue.length * 2 + 2;
        while (hasFree && turnsLeft(this.draftQueue[this.draftIndex]) <= 0 && guard-- > 0) {
            this.stepDraftIndex();
        }

        if (!hasFree || turnsLeft(this.draftQueue[this.draftIndex]) <= 0) {
            const leftover = this.board.filter(c => c instanceof ServerCell && !c.owner).length;
            await this.ui.log(leftover > 0
                ? `분배가 끝났습니다. 남은 서버 ${leftover}곳은 공공재(주인 없는 땅)로 남습니다. 본 게임을 시작합니다.`
                : "모든 서버가 분배되었습니다. 본 게임을 시작합니다.");
            this.currentPlayerIndex = 0;
            this.ui.updateStatus();
            this.ui.playVoice('dice');
            this.ui.enableRollDice();
            return;
        }

        this.currentPlayerIndex = this.draftQueue[this.draftIndex];
        const p = this.players[this.currentPlayerIndex];
        this.ui.updateStatus();
        await this.ui.log(`${p.name}의 분배 턴입니다. (남은 턴 ${turnsLeft(this.currentPlayerIndex)}) 가져갈 서버를 클릭하거나 패스하세요.`);

        this.ui.enableDraftMode(async (cellIdx) => {
            this.draftTurnsUsed[this.currentPlayerIndex]++;   // 선택·패스 모두 1턴 소모
            if (cellIdx === 'skip' || typeof cellIdx !== 'number') {
                this.nextDraftTurn();
                return;
            }
            const safeIdx = Math.floor(cellIdx);
            if (safeIdx < 0 || safeIdx >= 40) { this.nextDraftTurn(); return; }
            const cell = this.board[safeIdx];
            if (cell instanceof ServerCell && !cell.owner) {
                // 도메인 분배 모드에서는 무료로 제공
                cell.owner = p;
                cell.tollMultiplier = 1.0;
                p.properties.push(cell);
                await this.ui.log(`${p.name}님이 '${cell.name}' 도메인을 선택했습니다.`);
                this.ui.updateBoard();
                this.ui.updateStatus();
                if (!this.checkAndDeclareMonopolyWin(p)) this.nextDraftTurn();
            } else {
                this.nextDraftTurn();
            }
        });
    }

    /** 스네이크 순서로 한 칸 이동 (양 끝 사람은 연속 2번) */
    stepDraftIndex() {
        this.draftIndex += this.draftDirection;
        if (this.draftIndex >= this.draftQueue.length) {
            this.draftIndex = this.draftQueue.length - 1;
            this.draftDirection = -1;
        } else if (this.draftIndex < 0) {
            this.draftIndex = 0;
            this.draftDirection = 1;
        }
    }

    nextDraftTurn() {
        this.stepDraftIndex();
        this.processDraftTurn();
    }

    async skipDraft() {
        if (this.isProcessingDice) return;
        this.isProcessingDice = true;
        try {
            await this.ui.log(`${this.players[this.currentPlayerIndex].name}님이 선택을 패스했습니다.`);
            this.draftTurnsUsed[this.currentPlayerIndex]++;
            this.nextDraftTurn();
        } finally {
            this.isProcessingDice = false;
        }
    }

    async handleDiceRoll() {
        if (this.isProcessingDice || this.awaitingEndTurn || this.gameEnded) return;
        this.isProcessingDice = true;
        try {
            await this._handleDiceRollInner();
        } finally {
            this.isProcessingDice = false;
        }
    }

    async _handleDiceRollInner() {
        const p = this.players[this.currentPlayerIndex];

        if (p.inJail) {
            if (p.inventory.molcomMaster > 0) {
                const use = await this.ui.confirm("몰컴의 달인 아이템을 사용하여 탈출하시겠습니까?");
                if (use) {
                    await this.ui.log(`[아이템] ${p.name}님이 '몰컴의 달인'으로 컴퓨터 금지에서 즉시 탈출합니다!`);
                    p.inventory.molcomMaster--;
                    p.inJail = false;
                    p.jailTurns = 0;
                }
            }
            if (p.inJail) {
                const rng = await this.nextRandom('dice');
                const d1 = rng.dice();
                const d2 = rng.dice();
                await this.ui.showDiceAnimation(d1, d2);

                await this.ui.log(`[컴퓨터 금지] 주사위: ${d1}, ${d2}`);
                if (d1 === d2) {
                    await this.ui.log(`더블! 탈출합니다.`);
                    p.inJail = false;
                    p.jailTurns = 0;
                    await this.movePlayer(p, d1 + d2);
                    this.checkEndTurn(false);
                } else {
                    p.jailTurns++;
                    if (p.jailTurns >= 3) {
                        await this.ui.log(`3턴 경과. 다음 턴부터 정상 이동합니다.`);
                        p.inJail = false;
                        p.jailTurns = 0;
                    } else {
                        await this.ui.log(`탈출 실패. (남은 턴: ${3 - p.jailTurns})`);
                    }
                    this.checkEndTurn(false);
                }
                return;
            }
        }

        if (p.isSpaceTraveling) {
            await this.ui.log(`가고 싶은 서버를 클릭하세요.`);
            const handleSpaceSelection = async (targetIdx) => {
                p.isSpaceTraveling = false;
                // null = 타임아웃: 이동 없이 턴 종료
                if (targetIdx === null) {
                    await this.ui.log(`[우주여행] 시간 초과. 이동 없이 턴을 종료합니다.`);
                    if (!this.gameEnded) {
                        if (p.isBankrupt) this.nextTurn();
                        else this.checkEndTurn(false);
                    }
                    return;
                }
                const safeIdx = Math.floor(Number(targetIdx));
                const targetCell = this.board[safeIdx];
                if (!Number.isFinite(safeIdx) || safeIdx < 0 || safeIdx >= 40
                    || !targetCell || targetCell.type === 'JAIL' || targetCell.type === 'SPACE_TRAVEL') {
                    if (!this.gameEnded) {
                        if (p.isBankrupt) this.nextTurn();
                        else this.checkEndTurn(false);
                    }
                    return;
                }
                await this.movePlayerTo(p, safeIdx, false);
                this.checkEndTurn(false);
            };
            // await를 추가해야 isProcessingDice가 우주여행 선택 완료 전에 해제되지 않음
            await this.ui.enableSpaceTravelSelection(handleSpaceSelection);
            return;
        }

        const rng = await this.nextRandom('dice');
        const dice1 = rng.dice();
        const dice2 = rng.dice();
        const isDouble = (dice1 === dice2);

        await this.ui.showDiceAnimation(dice1, dice2);

        const sum = dice1 + dice2;

        await this.ui.log(`주사위 굴림: ${dice1}, ${dice2} (합: ${sum})${isDouble ? ' [더블!]' : ''}`);

        let moveSteps = sum;
        if (p.transportOwnerBonus) {
            p.transportOwnerBonus = false;
            const diff = Math.abs(dice1 - dice2);
            const bodyHtml = `
                <div style="text-align:center; padding: 4px 0 10px;">
                    <div style="font-size:22px; margin-bottom:6px;">${dice1} &nbsp;+&nbsp; ${dice2}</div>
                    <div style="font-size:14px; color:#333;">
                        합: <strong style="color:#111;">+${sum}칸</strong>
                        ${diff > 0 ? `&nbsp;&nbsp;|&nbsp;&nbsp; 차: <strong style="color:#111;">${diff}칸</strong>` : '&nbsp;&nbsp;(더블 — 차 없음)'}
                    </div>
                    <div style="font-size:12px; color:#777; margin-top:8px;">앞(+) 또는 뒤(−) 방향과 칸수를 선택하세요.</div>
                </div>
            `;
            const buttons = [
                { text: `▲ 앞으로 +${sum}칸 (합)`, primary: true, value: `f${sum}` },
                { text: `▼ 뒤로  −${sum}칸 (합)`, primary: false, value: `b${sum}` },
            ];
            if (diff > 0) {
                buttons.push({ text: `▲ 앞으로 +${diff}칸 (차)`, primary: false, value: `f${diff}` });
                buttons.push({ text: `▼ 뒤로  −${diff}칸 (차)`, primary: false, value: `b${diff}` });
            }
            const choice = await this.ui.showModal("이동수단 보너스", bodyHtml, buttons);
            const isBackward = choice.startsWith('b');
            moveSteps = parseInt(choice.slice(1)) * (isBackward ? -1 : 1);
            await this.ui.log(`[이동수단 보너스] ${isBackward ? '뒤로' : '앞으로'} ${Math.abs(moveSteps)}칸 이동!`);
        }

        await this.movePlayer(p, moveSteps);

        this.checkEndTurn(isDouble && !p.inJail && !p.isBankrupt && !p.isSpaceTraveling);
    }

    async movePlayer(player, steps, animDelay = 200) {
        const startPos = player.position;
        const dir = steps > 0 ? 1 : -1;
        const absSteps = Math.abs(steps);
        
        // 이동 애니메이션 시작 알림 (연출은 UI 담당)
        this.ui.showMove({
            playerIndex: player.id,
            startPos: startPos,
            steps: steps,
            isTeleport: false
        });

        let currentPos = startPos;
        for (let i = 1; i <= absSteps; i++) {
            currentPos = (currentPos + dir + 40) % 40;
            player.position = currentPos;
            
            // 주사위 굴림 등으로 인한 이동 중 출발지 통과 처리
            if (currentPos === 0 && dir > 0) {
                await this.ui.log(`${player.name}님이 출발지를 지나가며 출석 보상 5000핑을 받습니다.`);
                player.receive(5000, this);
                await this.applySurchargeOnPassStart(player);
            }
            
            // 애니메이션 속도에 맞춘 연출 대기 — 결과에는 영향 없음 (리플레이/테스트에서는 0초)
            await this.ui.wait(animDelay);
        }
        
        // 최종 상태 동기화
        this.ui.updateTokens();
        this.ui.updateStatus();
        
        // 실제 도착지 로직 처리를 위해 movePlayerTo 호출 (isTeleport=false로 애니메이션 중복 방지)
        await this.movePlayerTo(player, currentPos, false, false);
    }

    async movePlayerTo(player, position, checkStart = false, isTeleport = true, isPassing = false, isForward = true) {
        if (isTeleport) {
            const startPos = player.position;
            const stepsCount = isForward
                ? (position - startPos + 40) % 40
                : (startPos - position + 40) % 40;
            const dir = isForward ? 1 : -1;

            // 텔레포트(고속 이동) 애니메이션 알림 (연출은 UI 담당)
            this.ui.showMove({
                playerIndex: player.id,
                startPos: startPos,
                targetPos: position,
                isTeleport: true,
                isForward: isForward
            });

            let currentPos = startPos;
            for (let i = 0; i < stepsCount; i++) {
                currentPos = (currentPos + dir + 40) % 40;
                player.position = currentPos;
                
                if (checkStart && isForward && currentPos === 0) {
                    await this.ui.log(`${player.name}님이 출발지를 지나가며 출석 보상 5000핑을 받습니다.`);
                    player.receive(5000, this);
                    await this.applySurchargeOnPassStart(player);
                }
                
                // 텔레포트 애니메이션 속도 (0.1초) — 연출 대기
                await this.ui.wait(100);
            }
            
            player.position = position;
            this.ui.updateTokens();
            this.ui.updateStatus();
        }
        this.ui.updateStatus();

        const cell = this.board[position];
        if (!cell) {
            console.error(`Invalid board position: ${position}`);
            return;
        }
        await this.ui.log(`${player.name}님이 '${cell.name}'에 도착했습니다.`);
        const voiceKey = cell.name.replace(/[^가-힣a-zA-Z0-9]/g, '');
        this.ui.playVoiceSequence([`servers/${voiceKey}`]);
        await this.handleLanding(player, cell, isPassing);
    }

    async handleLanding(player, cell, isPassing = false) {
        if (cell instanceof PropertyCell) {
            if (cell.owner && cell.owner !== player) {
                // 팀전 모드: 같은 팀 땅이면 통행료 면제
                if (this.gameMode === 'team' &&
                    cell.owner.teamId !== null &&
                    cell.owner.teamId === player.teamId) {
                    await this.ui.log(`[팀전] ${player.name}님이 팀원 ${cell.owner.name}님의 땅에 도착했습니다. 통행료 면제!`);
                    if (cell instanceof ServerCell && cell.powerOutage) {
                        cell.powerOutage = false;
                        this.ui.updateBoard();
                    }
                    return;
                }

                // 정전 효과: 통행료 면제 (buyout은 가능하게 처리하기 위해 여기서 return하지 않고 toll=0으로 설정)
                let isPowerOutage = false;
                if (cell instanceof ServerCell && cell.powerOutage) {
                    isPowerOutage = true;
                }

                // 상대방 땅
                let toll = cell.baseToll;
                let surchargeNote = '';
                if (isPowerOutage) {
                    toll = 0;
                } else if (cell instanceof ServerCell) {
                    toll = cell.calculateToll();
                } else {
                    const multiplier = cell.tollMultiplier || 1.0;
                    toll = Math.round(toll * multiplier);
                    if (multiplier > 1.0) surchargeNote = ` (${multiplier.toFixed(1)}배 할증)`;
                }
                if (this.globalDoubleToll > 0) {
                    const multiplier = Math.pow(2, this.globalDoubleToll);
                    toll *= multiplier;
                    await this.ui.log(`[묻고 더블로 가] 통행료가 ${multiplier}배로 부과됩니다!`);
                    this.globalDoubleToll = 0;
                    this.ui.updateStatus();
                }
                if (this.hotTimeTurns > 0) {
                    toll *= 2;
                    await this.ui.log(`[핫타임] 통행료 2배 적용! (남은 ${this.hotTimeTurns}턴)`);
                }

                this.ui.playVoice('payfee');
                if (isPowerOutage) {
                    await this.ui.log(`[정전] '${cell.name}' 서버가 정전 중! 통행료는 0핑입니다.`);
                } else {
                    await this.ui.log(`${player.name}님이 ${cell.owner.name}님에게 통행료 ${toll}핑을 지불해야 합니다.${surchargeNote}`);
                }

                const nominalToll = cell instanceof ServerCell
                    ? (() => {
                        let t = cell.baseToll;
                        if (cell.channels.potato === 1) t += cell.tolls.potato1;
                        else if (cell.channels.potato === 2) t += cell.tolls.potato2;
                        t += cell.tolls.naengi * cell.channels.naengi;
                        t += cell.tolls.darae * cell.channels.darae;
                        return t;
                    })()
                    : cell.baseToll;
                const buyoutCost = Math.round(nominalToll * (cell.tollMultiplier + 1.5));
                const canAffordBuyout = player.money >= buyoutCost;
                const action = await this.ui.promptTollOrBuyout(player, cell, toll, buyoutCost, this.rules.landBuyout && canAffordBuyout);

                if (action === 'buyout' && this.rules.landBuyout && player.money >= buyoutCost) {
                    const previousOwner = cell.owner;
                    player.money -= buyoutCost;
                    this.ui.animateMoney(player, buyoutCost, 'minus');
                    previousOwner.receive(buyoutCost, this);
                    previousOwner.properties = previousOwner.properties.filter(p => p !== cell);
                    cell.owner = player;
                    cell.tollMultiplier = 1.0;
                    // 인수해도 정전 상태는 유지 (사용자 요청)
                    player.properties.push(cell);
                    this.ui.playSFX('purchase');
                    this.ui.playVoice('purchasecomplete');
                    await this.ui.log(`${player.name}님이 '${cell.name}'을(를) ${buyoutCost}핑에 인수했습니다!`);
                    this.ui.updateBoard();
                    this.ui.updateStatus();
                    if (this.checkAndDeclareMonopolyWin(player)) return;
                } else {
                    const tollOwner = cell.owner;
                    const paid = await player.pay(toll, this, true);
                    // 파산해서 남은 잔액만 낸 경우에도 채권자가 받는다 (돈이 사라지지 않게)
                    if (paid > 0) tollOwner.receive(paid, this);
                    // 통행료 지불(0원 포함) 시 정전 해제
                    if (isPowerOutage) {
                        await this.ui.log(`[정전 해제] '${cell.name}'의 정전이 복구되었습니다.`);
                        cell.powerOutage = false;
                        this.ui.updateBoard();
                    }
                }

            } else if (!cell.owner || cell.owner === player) {
                // 정전 효과 해제: 주인이 자기 서버에 도착해도 해제
                if (cell instanceof ServerCell && cell.powerOutage) {
                    await this.ui.log(`[정전 해제] '${cell.name}'의 정전이 복구되었습니다!`);
                    cell.powerOutage = false;
                    this.ui.updateBoard();
                }

                if (isPassing && !cell.owner) {
                    await this.ui.log(`주인이 없어 통행료 없이 지나갑니다.`);
                    return;
                }

                // 빈 땅 또는 내 땅 (채널 구매 모달 띄우기)
                const isOwned = cell.owner === player;
                const canBuyChannels = cell instanceof ServerCell;

                if (!isOwned && player.money < cell.price) {
                    await this.ui.log(`자본이 부족하여 도메인 구매를 건너뜁니다.`);
                    return;
                }

                if (isOwned && cell instanceof ServerCell && cell.isFull()) {
                    await this.ui.log(`이 서버는 이미 모든 채널이 설치되어 있습니다.`);
                    return;
                }

                if (canBuyChannels || (!isOwned && cell.price > 0)) {
                    const result = await this.ui.promptPurchase(player, cell, isOwned);
                    if (result.buy) {
                        if (!isOwned) {
                            this.ui.playSFX('purchase');
                            this.ui.playVoice('purchasecomplete');
                            player.money -= cell.price;
                            this.ui.animateMoney(player, cell.price, 'minus');
                            cell.owner = player;
                            cell.tollMultiplier = 1.0;
                            player.properties.push(cell);
                            await this.ui.log(`'${cell.name}' 도메인 구매 완료.`);
                            this.ui.updateBoard();
                            this.ui.updateStatus();
                            // 독점은 도메인을 사는 순간 완성되므로 채널 설치 결과와 상관없이 바로 판정
                            if (this.checkAndDeclareMonopolyWin(player)) return;
                        }
                        if (canBuyChannels) {
                            // 음수·소수 입력 방지 (클라이언트 우회 익스플로잇 차단)
                            const addDarae = Math.max(0, Math.floor(result.darae || 0));
                            const addNaengi = Math.max(0, Math.floor(result.naengi || 0));
                            const addPotato = Math.max(0, Math.floor(result.potato || 0));
                            let totalCost = addDarae * cell.prices.darae + addNaengi * cell.prices.naengi + addPotato * cell.prices.potato;
                            if (totalCost > 0) {
                                const newDarae = cell.channels.darae + addDarae;
                                const newNaengi = cell.channels.naengi + addNaengi;
                                const newPotato = cell.channels.potato + addPotato;
                                if (newDarae > 3 || newNaengi > 3 || newPotato > 2 || newDarae + newNaengi + newPotato > 8) {
                                    await this.ui.log("채널 개수 한계를 초과했습니다.");
                                    return;
                                }
                                // 서버에서 직접 잔액 검증 (클라이언트 우회 방지)
                                if (totalCost > player.money) {
                                    await this.ui.log(`[구매 오류] 채널 설치 잔액 부족 (필요: ${totalCost}핑, 보유: ${player.money}핑)`);
                                    return;
                                }
                                this.ui.playSFX('purchase');
                                this.ui.playVoice('installcomplete');
                                player.money -= totalCost;
                                this.ui.animateMoney(player, totalCost, 'minus');
                                cell.channels.darae = newDarae;
                                cell.channels.naengi = newNaengi;
                                cell.channels.potato = newPotato;
                                await this.ui.log(`   + 채널 설치 완료 (${totalCost}핑 소모)`);
                            }
                        }
                        this.ui.updateBoard();
                        this.ui.updateStatus();
                        if (this.checkAndDeclareMonopolyWin(player)) return;
                    }
                }
                if (cell.owner === player && cell.type === 'TRANSPORT') {
                    player.transportOwnerBonus = true;
                    await this.ui.log(`[이동수단] '${cell.name}'의 주인입니다! 다음 턴에 주사위 합 또는 차만큼 앞뒤로 이동할 수 있습니다.`);
                }
            }
        } else {
            switch (cell.type) {
                case 'WILDCARD':
                    if (player.skipNextWildcard) {
                        player.skipNextWildcard = false;
                        await this.ui.log(`와일드카드 효과로 카드를 다시 뽑지 않습니다.`);
                    } else {
                        this.ui.playVoice('wildcard');
                        await this.deck.draw(this, player);
                    }
                    break;
                case 'JAIL':
                    this.ui.playSFX('fail');
                    await this.ui.wait(1000);
                    this.ui.playVoice('computerblocked');
                    await this.ui.log(`컴퓨터 금지 구역에 갇혔습니다!`);
                    player.inJail = true;
                    player.jailTurns = 0;
                    break;
                case 'SPACE_TRAVEL': {
                    const spaceTargetCell = this.board[this.getBoardPos(32)];
                    const spaceOwnerIsTeammate = this.gameMode === 'team' &&
                        spaceTargetCell.owner &&
                        spaceTargetCell.owner !== player &&
                        spaceTargetCell.owner.teamId === player.teamId;
                    if (spaceTargetCell.owner && spaceTargetCell.owner !== player && !spaceOwnerIsTeammate) {
                        await this.ui.log(`끄투 서버 목록! ${spaceTargetCell.name} 소유자 ${spaceTargetCell.owner.name}님에게 2000핑을 지불합니다.`);
                        const spaceOwner = spaceTargetCell.owner;
                        const spacePaid = await player.pay(2000, this, false);
                        if (spacePaid > 0) spaceOwner.receive(spacePaid, this);
                    } else {
                        await this.ui.log(`끄투 서버 목록 칸! 이용료 없음.`);
                    }

                    if (!player.isBankrupt) {
                        player.isSpaceTraveling = true;
                        await this.ui.log(`다음 턴에 원하는 칸으로 이동할 수 있습니다!`);
                    }
                    break;
                }
                case 'FUND_RECV':
                    if (this.fundAmount > 0) {
                        this.ui.playVoice('gigum_get');
                        await this.ui.log(`모인 끄투 발전기금 ${this.fundAmount}핑을 받습니다!`);
                        player.receive(this.fundAmount, this);
                        this.fundAmount = 0;
                        this.ui.updateBoard();
                    }
                    break;
                case 'FUND_PAY': {
                    this.ui.playVoice('gigum_pay');
                    await this.ui.log(`끄투 발전기금에 ${this.fundTax}핑을 기부합니다.`);
                    const actualPaid = await player.pay(this.fundTax, this, false);
                    this.fundAmount += actualPaid;
                    this.fundTax += 2000;
                    this.ui.updateBoard();
                    break;
                }
            }
        }
    }
    async openBuildManager() {
        if (this.isProcessingDice || this.gameEnded) return;
        this.isProcessingDice = true;
        try {
            await this._openBuildManagerInner();
        } finally {
            this.isProcessingDice = false;
        }
    }

    async _openBuildManagerInner() {
        const p = this.players[this.currentPlayerIndex];
        const servers = p.properties.filter(prop =>
            prop instanceof ServerCell && !prop.isFull()
        );
        if (servers.length === 0) {
            await this.ui.alert("건설할 수 있는 서버(도메인)가 없습니다.");
            return;
        }

        const decision = await this.ui.promptSelectServerToBuild(p, servers);
        if (decision !== 'cancel') {
            const cell = servers[decision];
            const result = await this.ui.promptPurchase(p, cell, true);
            if (result.buy) {
                // 음수·소수 입력 방지 (클라이언트 우회 익스플로잇 차단)
                const addDarae = Math.max(0, Math.floor(result.darae || 0));
                const addNaengi = Math.max(0, Math.floor(result.naengi || 0));
                const addPotato = Math.max(0, Math.floor(result.potato || 0));
                let totalCost = addDarae * cell.prices.darae + addNaengi * cell.prices.naengi + addPotato * cell.prices.potato;
                if (totalCost > p.money) {
                    await this.ui.alert("잔액이 부족합니다.");
                    return;
                }
                if (totalCost > 0) {
                    const newDarae = cell.channels.darae + addDarae;
                    const newNaengi = cell.channels.naengi + addNaengi;
                    const newPotato = cell.channels.potato + addPotato;
                    if (newDarae > 3 || newNaengi > 3 || newPotato > 2 || newDarae + newNaengi + newPotato > 8) {
                        await this.ui.alert("채널 개수 한계를 초과했습니다.");
                        return;
                    }
                    p.money -= totalCost;
                    this.ui.animateMoney(p, totalCost, 'minus');
                    cell.channels.darae = newDarae;
                    cell.channels.naengi = newNaengi;
                    cell.channels.potato = newPotato;
                    await this.ui.log(`'${cell.name}'에 채널 설치 완료 (${totalCost}핑 소모)`);
                    this.ui.updateBoard();
                    this.ui.updateStatus();
                }
            }
        }
    }

    async applySurchargeOnPassStart(player) {
        // 32번 이동수단 칸는 할증 제외
        const affected = player.properties.filter(p =>
            p.type === 'TOURISM' || (p.type === 'TRANSPORT' && p.index !== 32)
        );
        if (affected.length === 0) return;
        affected.forEach(p => {
            p.tollMultiplier = Math.round((p.tollMultiplier + 0.1) * 10) / 10;
        });
        const maxMult = Math.max(...affected.map(p => p.tollMultiplier));
        await this.ui.log(`[출발 통과] ${player.name}님의 관광지·이동수단 통행료에 +10% 할증! (현재 최대 ${maxMult.toFixed(1)}배)`);
        this.ui.updateBoard();
        this.ui.updateStatus();
    }

    // 턴 진행 없이 생존 조건만 확인. 비현재 플레이어 접속 끊김 시 사용.
    checkSurvivalWin() {
        if (this.gameEnded) return false;
        const alivePlayers = this.players.filter(p => !p.isBankrupt);

        if (alivePlayers.length === 0) {
            this.declareAllBankrupt();
            return true;
        }

        if (this.gameMode === 'team') {
            const aliveTeamIds = new Set(alivePlayers.map(p => p.teamId));
            if (aliveTeamIds.size === 1) {
                const winnerTeamId = [...aliveTeamIds][0];
                const teamPlayers = alivePlayers.filter(p => p.teamId === winnerTeamId);
                this.declareTeamWinner(teamPlayers, winnerTeamId);
                return true;
            }
        } else if (alivePlayers.length === 1) {
            this.declareWinner(alivePlayers[0]);
            return true;
        }

        return false;
    }

    checkEndTurn(hasDouble) {
        if (this.gameEnded) return;
        const alivePlayers = this.players.filter(p => !p.isBankrupt);

        if (alivePlayers.length === 0) {
            this.declareAllBankrupt();
            return;
        }

        if (this.gameMode === 'team') {
            const aliveTeamIds = new Set(alivePlayers.map(p => p.teamId));
            if (aliveTeamIds.size === 1) {
                const winnerTeamId = [...aliveTeamIds][0];
                const teamPlayers = alivePlayers.filter(p => p.teamId === winnerTeamId);
                this.declareTeamWinner(teamPlayers, winnerTeamId);
                return;
            }
        } else {
            if (alivePlayers.length === 1) {
                this.declareWinner(alivePlayers[0]);
                return;
            }
        }

        const currentPlayer = this.players[this.currentPlayerIndex];
        if (currentPlayer && currentPlayer.isBankrupt) {
            this.nextTurn();
            return;
        }

        if (hasDouble) {
            this.awaitingEndTurn = false;
            this.ui.log(`더블! 한 번 더 주사위를 굴립니다.`);
            this.ui.enableRollDice();
        } else {
            this.awaitingEndTurn = true;
            this.ui.enableEndTurn();
        }
    }

    declareTeamWinner(teamPlayers, teamId, reason = '팀 승리') {
        if (this.gameEnded) return;
        this.gameEnded = true;
        this.ui.stopBGM();
        this.ui.playSFX('winner');
        const teamName = teamPlayers.map(p => p.name).join(' & ');
        const teamColor = GAME_COLORS[teamId % GAME_COLORS.length];
        const reasonText = reason && reason !== '팀 승리' ? ` [${reason}]` : '';
        this.ui.log(`\n게임 종료! 팀 [${teamName}]이 승리했습니다!${reasonText}`);
        this.ui.hideControls();
        this.ui.showWinner(teamName, teamColor);
        if (this.onGameEnd) {
            this.onGameEnd(teamPlayers[0], reason);
        }
    }

    nextTurn() {
        this.awaitingEndTurn = false;

        // 더블 모드: 현재 팀의 activeDoubleIndex 토글
        if (this.gameMode === 'double') {
            const currentPlayer = this.players[this.currentPlayerIndex];
            if (currentPlayer && !currentPlayer.isBankrupt && currentPlayer.socketIds) {
                const next = 1 - currentPlayer.activeDoubleIndex;
                // 다음 멤버가 연결 끊긴 상태면 그대로 유지
                if (currentPlayer.socketIds[next] !== null) {
                    currentPlayer.activeDoubleIndex = next;
                }
            }
        }

        // 살아있는 플레이어/팀 확인 및 승리 조건 체크
        const alivePlayers = this.players.filter(p => !p.isBankrupt);
        if (alivePlayers.length === 0) {
            this.declareAllBankrupt();
            return;
        }

        if (this.gameMode === 'team') {
            const aliveTeamIds = new Set(alivePlayers.map(p => p.teamId));
            if (aliveTeamIds.size === 1) {
                const winnerTeamId = [...aliveTeamIds][0];
                const teamPlayers = alivePlayers.filter(p => p.teamId === winnerTeamId);
                this.declareTeamWinner(teamPlayers, winnerTeamId);
                return;
            }
        } else if (alivePlayers.length === 1) {
            this.declareWinner(alivePlayers[0]);
            return;
        }

        do {
            // 핫타임: 카드를 뽑은 사람의 자리를 지나갈 때마다 1바퀴 (그 사람이 파산해도 자리는 그대로 센다)
            // 카드를 뽑은 직후 첫 전환은 "다음 플레이어부터" 시작이므로 세지 않는다.
            if (this.hotTimeTurns > 0 && this.currentPlayerIndex === this.hotTimeAnchor) {
                if (this.hotTimeFirstTransition) this.hotTimeFirstTransition = false;
                else this.hotTimeTurns--;
            }
            this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
        } while (this.players[this.currentPlayerIndex].isBankrupt);

        this.ui.playVoice('dice');
        this.ui.updateStatus();
        this.ui.enableRollDice();
    }

    // 팀전: 팀원에게 지원 요청
    async askTeammateSupport(player, debt) {
        const shortfall = debt - player.money;
        if (shortfall <= 0) return;

        const eligibleTeammates = this.players.filter(p =>
            !p.isBankrupt &&
            p.teamId === player.teamId &&
            p.id !== player.id &&
            p.money > 0
        );
        if (eligibleTeammates.length === 0) return;

        for (const teammate of eligibleTeammates) {
            if (player.money >= debt) break;
            if (teammate.isBankrupt || teammate.money <= 0) continue;

            const remaining = debt - player.money;
            const maxSend = Math.min(teammate.money, remaining);

            await this.ui.log(`[팀전] ${player.name}님에게 지불금 ${remaining}핑이 부족합니다. 팀원 ${teammate.name}님에게 지원을 요청합니다.`);

            const amount = await this.ui.promptTeammateSupport(teammate, player, remaining, maxSend);
            const safeAmount = Math.min(Math.max(0, Math.floor(amount || 0)), maxSend);

            if (safeAmount > 0) {
                teammate.money -= safeAmount;
                this.ui.animateMoney(teammate, safeAmount, 'minus');
                player.money += safeAmount;
                this.ui.animateMoney(player, safeAmount, 'plus');
                this.ui.updateStatus();
                await this.ui.log(`[팀전] ${teammate.name}님이 ${player.name}님에게 ${safeAmount}핑을 지원했습니다.`);
            }
        }
    }

    // 파산 위기 시 자산 처리
    async handleBankruptcyOrTransfer(player, debt) {
        const currentCell = this.board[player.position];
        const creditor = (currentCell instanceof PropertyCell && currentCell.owner && currentCell.owner !== player)
            ? currentCell.owner : null;

        // 팀전: 자산 매각 전 팀원에게 지원 요청
        if (this.gameMode === 'team' && player.money < debt) {
            await this.askTeammateSupport(player, debt);
        }

        // 양도로 차감 가능한 남은 채무 (채권자에게 자산 양도 시 통행료에서 차감)
        let remainingDebt = debt;

        if (player.money < remainingDebt && player.properties.length > 0) {
            this.ui.playSFX('fail');
        }
        while (player.money < remainingDebt && player.properties.length > 0) {
            const decision = await this.ui.promptDebtAction(player, remainingDebt, creditor);

            if (decision.action === 'skip') {
                // 더블 모드: active 멤버 접속 끊김 → 생존 팀원 소켓으로 다음 이터레이션에서 재프롬프트
                continue;
            } else if (decision.action === 'surrender') {
                player.isSurrendered = true;
                const allProps = [...player.properties];
                // 서렌: 채권자와 무관하게 자산은 전부 은행에 매각, 현금도 은행으로 회수 (채권자에게 가는 것 없음)
                for (const prop of allProps) {
                    releaseCell(prop);
                    await this.ui.log(`[서렌] '${prop.name}'을(를) 은행에 매각했습니다.`);
                }
                player.properties = [];
                if (player.money > 0) {
                    await this.ui.log(`[서렌] 남은 현금 ${player.money}핑은 은행으로 회수됩니다.`);
                }
                player.money = 0;
                this.ui.updateBoard();
                this.ui.updateStatus();
                break;
            } else if (decision.action === 'sell_channel') {
                const cell = decision.cell;
                const type = decision.channelType;
                if (!['potato', 'naengi', 'darae'].includes(type) || !(cell instanceof ServerCell) || cell.channels[type] <= 0 || cell.owner !== player) {
                    await this.ui.log(`[오류] 유효하지 않은 채널 매각 요청입니다.`);
                    continue;
                }
                cell.channels[type]--;
                const refund = cell.prices[type];
                player.receive(refund, this);
                await this.ui.log(`[채널 매각] ${cell.name}의 ${type} 채널을 팔아 ${refund}핑을 마련했습니다.`);
            } else if (decision.action === 'transfer_domain') {
                const cell = decision.cell;
                if (!player.properties.includes(cell)) { continue; }
                const value = cell.getTotalValue();
                player.properties = player.properties.filter(p => p !== cell);
                if (creditor) {
                    // 자산 가치를 남은 통행료에서 차감. 초과분은 플레이어에게 잔돈으로 반환
                    cell.owner = creditor;
                    cell.tollMultiplier = 1.0;
                    creditor.properties.push(cell);
                    this.ui.updateBoard();
                    if (this.checkAndDeclareMonopolyWin(creditor)) return 0;
                    if (value >= remainingDebt) {
                        const change = value - remainingDebt;
                        remainingDebt = 0;
                        if (change > 0) {
                            player.receive(change, this);
                            await this.ui.log(`[양도] ${cell.name}를(을) ${creditor.name}님에게 양도했습니다. 통행료 완납, 잔돈 ${change}핑 반환.`);
                        } else {
                            await this.ui.log(`[양도] ${cell.name}를(을) ${value}핑 가치로 ${creditor.name}님에게 양도하여 통행료를 완납했습니다.`);
                        }
                        this.ui.updateBoard();
                        this.ui.updateStatus();
                        break;
                    } else {
                        remainingDebt -= value;
                        await this.ui.log(`[양도] ${cell.name}를(을) ${value}핑 가치로 ${creditor.name}님에게 양도했습니다. (남은 통행료: ${remainingDebt}핑)`);
                    }
                } else {
                    player.receive(value, this);
                    releaseCell(cell);
                    await this.ui.log(`[양도] ${cell.name}를(을) 은행에 매각했습니다 (${value}핑).`);
                }
            } else if (decision.action === 'sell_domain') {
                const cell = decision.cell;
                if (!player.properties.includes(cell)) { continue; }
                const value = cell.getTotalValue();
                player.receive(value, this);
                player.properties = player.properties.filter(p => p !== cell);
                releaseCell(cell);
                await this.ui.log(`[은행 매각] ${cell.name}를(을) 은행에 매각하여 ${value}핑을 마련했습니다.`);
            }
            this.ui.updateBoard();
            this.ui.updateStatus();
        }

        if (player.money < remainingDebt) {
            if (player.isBankrupt) return 0; // 외부(접속 끊김 등)에서 이미 처리됨
            this.ui.playSFX('bankrupt');
            this.ui.playVoice('bankrupt');
            await this.ui.log(`${player.name}님이 파산했습니다.`);
            const remainingMoney = player.money;
            player.bankrupt(this);
            this.ui.updateTokens();
            this.ui.updateBoard();
            if (this.rules.beggarKing && !player.isSurrendered) this.declareBeggarKing(player);
            return remainingMoney;
        } else {
            player.money -= remainingDebt;
            return remainingDebt;
        }
    }

    async handleFinesWithSell(player, debt) {
        // 팀전: 벌금·카드 비용도 통행료처럼 팀원 지원을 먼저 요청
        if (this.gameMode === 'team' && player.money < debt) {
            await this.askTeammateSupport(player, debt);
        }
        // 통행료가 아닌 벌금(은행에 지불)일 때는 양도가 안 되고 매각만 가능
        while (player.money < debt && player.properties.length > 0) {
            const decision = await this.ui.promptSellAction(player, debt);
            if (decision.action === 'skip') {
                continue;
            } else if (decision.action === 'sell_channel') {
                const cell = decision.cell;
                const type = decision.channelType;
                if (!['potato', 'naengi', 'darae'].includes(type) || !(cell instanceof ServerCell) || cell.channels[type] <= 0 || cell.owner !== player) {
                    await this.ui.log(`[오류] 유효하지 않은 채널 매각 요청입니다.`);
                    continue;
                }
                cell.channels[type]--;
                const refund = cell.prices[type];
                player.receive(refund, this);
                await this.ui.log(`[채널 매각] ${cell.name}의 ${type} 채널을 팔아 ${refund}핑을 마련했습니다.`);
            } else if (decision.action === 'sell_domain') {
                const cell = decision.cell;
                if (!player.properties.includes(cell)) { continue; }
                const value = cell.getTotalValue();
                player.receive(value, this);
                player.properties = player.properties.filter(p => p !== cell);
                releaseCell(cell);
                await this.ui.log(`[은행 매각] ${cell.name}를(을) 은행에 매각하여 ${value}핑을 마련했습니다.`);
            }
            this.ui.updateBoard();
            this.ui.updateStatus();
        }
        if (player.money < debt) {
            if (player.isBankrupt) return 0; // 외부(접속 끊김 등)에서 이미 처리됨
            this.ui.playSFX('bankrupt');
            this.ui.playVoice('bankrupt');
            await this.ui.log(`${player.name}님이 파산했습니다.`);
            const remainingMoney = player.money;
            player.bankrupt(this);
            this.ui.updateTokens();
            this.ui.updateBoard();
            if (this.rules.beggarKing && !player.isSurrendered) this.declareBeggarKing(player);
            return remainingMoney;
        } else {
            player.money -= debt;
            return debt;
        }
    }
}

// 골든카드로 막을 수 있는 나쁜 카드 (현금 지불 카드는 Player.pay에서 처리)
WildcardDeck.BLOCKABLE = ['서비스 종료', '점검 중!', '서버가 자고있어요', '시험기간', '정전'];

const GAME_LOGIC_EXPORTS = { KkutuMarbleGame, Player, Cell, ServerCell, PropertyCell, WildcardDeck, SeededRandom, createSeedRandomProvider, GAME_COLORS };
if (typeof module !== 'undefined' && module.exports) {
    module.exports = GAME_LOGIC_EXPORTS;
} else if (typeof window !== 'undefined') {
    window.GameLogic = GAME_LOGIC_EXPORTS;
}
