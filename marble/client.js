// =============================================
// 끄투마블 P2P 클라이언트
//  - 로비: 서버 대신 브라우저끼리 "접속 정보(presence)"를 주고받아 방 목록·참가자를 만든다
//  - 게임: 방장이 시작 정보(prep)를 보내면 각자 PeerGame(p2p/peerGame.js)을 돌린다
// =============================================

// =============================================
// 플레이어 색상 — gameLogic.js의 GAME_COLORS(싱글플레이와 같은 색)
// =============================================
const PLAYER_COLORS = (window.GameLogic && window.GameLogic.GAME_COLORS)
    ? window.GameLogic.GAME_COLORS.slice()
    : ['#FF4500', '#2979FF', '#8BC34A', '#EC4899', '#FACC15', '#A855F7', '#14B8A6', '#94A3B8'];
// 더블/팀전 팀 색 (팀원 두 번째 사람은 밝게)
const TEAM_COLORS = PLAYER_COLORS.slice(0, 4);

// 색상을 흰색 쪽으로 amount(0~1)만큼 밝게
function lightenColor(hex, amount) {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const lr = Math.round(r + (255 - r) * amount);
    const lg = Math.round(g + (255 - g) * amount);
    const lb = Math.round(b + (255 - b) * amount);
    return `rgb(${lr}, ${lg}, ${lb})`;
}

// 현재 게임 모드와 팀 정보를 기반으로 플레이어 색상 반환 (ui.js도 사용)
function getPlayerColor(playerOrId) {
    const gameMode = window.game?.gameMode || 'solo';
    let id, teamId, teamMemberIndex;
    if (typeof playerOrId === 'object') {
        id = playerOrId.id;
        teamId = playerOrId.teamId;
        teamMemberIndex = playerOrId.teamMemberIndex;
    } else {
        id = playerOrId;
        const p = window.game?.players?.find(x => x.id === id);
        teamId = p?.teamId;
        teamMemberIndex = p?.teamMemberIndex;
    }
    if (gameMode === 'solo' || teamId === null || teamId === undefined) {
        return PLAYER_COLORS[id % PLAYER_COLORS.length];
    }
    const base = TEAM_COLORS[teamId % TEAM_COLORS.length];
    return teamMemberIndex === 1 ? lightenColor(base, 0.4) : base;
}

// CSS 커스텀 프로퍼티 (game.css가 --player-color-N / -rgb를 참조)
function setPlayerColorVar(i, css) {
    let r, g, b;
    const m = css.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
    if (m) { r = m[1]; g = m[2]; b = m[3]; }
    else { r = parseInt(css.slice(1, 3), 16); g = parseInt(css.slice(3, 5), 16); b = parseInt(css.slice(5, 7), 16); }
    document.documentElement.style.setProperty(`--player-color-${i}`, css);
    document.documentElement.style.setProperty(`--player-color-${i}-rgb`, `${r}, ${g}, ${b}`);
}

function resetPlayerColors() {
    PLAYER_COLORS.forEach((hex, i) => setPlayerColorVar(i, hex));
}

// 팀 모드: 플레이어별 CSS 변수를 팀 색상으로
function applyTeamColors(players, gameMode) {
    resetPlayerColors();
    if (gameMode === 'solo') return;
    players.forEach(p => {
        if (p.teamId === null || p.teamId === undefined) return;
        setPlayerColorVar(p.id, getPlayerColor(p));
    });
}
resetPlayerColors();

// =============================================
// 설정값
// =============================================
const ROOM_COUNT = 8;
const MAX_PLAYERS = 8;
const MAX_SPECTATORS = 4;
const HEARTBEAT_MS = 4000;      // 접속 정보를 다시 알리는 간격
const EXPIRE_MS = 15000;        // 이만큼 소식이 없으면 목록에서 지움
const LATE_SYNC_RETRY_MS = 6000;

// 주소 옵션
//  ?channel=이름  같은 채널끼리만 만남 (테스트할 때 분리용 — 어느 채널이든 입장권이 있어야 들어옴)
//  ?bot=1&room=1&start=3  자동 플레이 (테스트용: 1번 방에 들어가 준비, 방장이면 3명 모이면 시작)
const QUERY = new URLSearchParams(location.search);
const CHANNEL = (QUERY.get('channel') || '').replace(/[^\w-]/g, '').slice(0, 40);
const BOT = QUERY.get('bot') === '1';
const AUTO_ROOM = BOT ? (parseInt(QUERY.get('room'), 10) || 0) : 0;
const AUTO_START = BOT ? (parseInt(QUERY.get('start'), 10) || 0) : 0;

const $ = (id) => document.getElementById(id);

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function randomInt(n) {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] % n;
}

// =============================================
// 내 닉네임: 프리셋 + 브라우저마다 고유한 #숫자 3자리
// =============================================
const STORE_NICK = 'kkutuMarble.nick';
const STORE_TAG = 'kkutuMarble.tag';

function loadStored(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function saveStored(key, v) { try { localStorage.setItem(key, v); } catch (e) { /* 저장 불가(사생활 보호 모드 등) */ } }

function loadIdentity() {
    // 봇(테스트)은 같은 브라우저에서 여러 개 띄우므로 저장하지 않고 매번 새로
    let name = BOT ? null : loadStored(STORE_NICK);
    let tag = BOT ? null : loadStored(STORE_TAG);
    if (!/^\d{3}$/.test(tag || '')) {
        tag = String(randomInt(1000)).padStart(3, '0');
        if (!BOT) saveStored(STORE_TAG, tag);
    }
    if (!NICKNAME_PRESETS.includes(name)) {
        name = NICKNAME_PRESETS[randomInt(NICKNAME_PRESETS.length)];
        if (!BOT) saveStored(STORE_NICK, name);
    }
    return { name, tag };
}

const isValidNick = (name, tag) => NICKNAME_PRESETS.includes(name) && /^\d{3}$/.test(tag);
const fullName = (p) => `${p.name}#${p.tag}`;
const nameHTML = (p) => `${escapeHtml(p.name)}<span class="nick-tag">#${escapeHtml(p.tag)}</span>`;

// 게임 명단의 이름("끄투맨#042")이 올바른지
function isValidRosterName(s) {
    if (typeof s !== 'string') return false;
    const m = s.match(/^(.+)#(\d{3})$/);
    return !!m && NICKNAME_PRESETS.includes(m[1]);
}

// =============================================
// 상태
// =============================================
const ident = loadIdentity();
const me = {
    name: ident.name, tag: ident.tag,
    room: null,           // 1 ~ ROOM_COUNT, 메인 로비면 null
    role: 'player',       // 'player' | 'spectator'
    ready: false,
    jt: 0,                // 방에 들어온 순서 (가장 작은 사람이 방장)
    gid: null,            // 지금 하고 있는 게임
    ended: false          // 그 게임이 끝나서 결과 화면에 있음
};

let net = null;
let selfId = null;
let admission = null;             // 입장권 (p2p/auth.js)
let netPhase = 'auth';            // 'auth' 입장권 받는 중 | 'failed' 들어갈 수 없음 | 'ok'
let netMessage = '';              // 입장 중 안내 / 실패 이유
const peers = new Map();          // peerId → { name, tag, room, role, ready, jt, gid, ended, rules, seen }
let ui = null;                    // KkutuUI
let pg = null;                    // 지금 게임 (PeerGame)
const lingering = new Map();      // 끝난 게임: 늦게 따라오는 사람에게 잠시 더 응답
const finishedGids = new Set();
let earlyMsgs = [];               // 게임을 만들기 전에 도착한 게임 메시지
let lateSync = null;              // 늦게 들어온 관전자의 기록 요청 { gid, peer, at, tries }
let waitInfo = null;              // HUD: 누구를 기다리는지
let catchingUp = false;
let currentScreen = 'main_lobby'; // 'main_lobby' | 'room_lobby' | 'game'

// ui.js의 getPlayerColor·updateStatus가 쓰는 전역
Object.defineProperty(window, 'game', { configurable: true, get: () => (pg && pg.game) || null });
window.isMyPlayer = (p) => !!(pg && p && pg.isMyPlayer(p.id));

// 화면 전환: <html data-screen>에도 표시 (게임 화면에서는 설정 버튼을 숨김)
function setScreen(name) {
    if (currentScreen !== name && window.KkutuChat) KkutuChat.clear();
    currentScreen = name;
    document.documentElement.setAttribute('data-screen', name);
    if (name === 'game' && typeof window.closeSettingsDialog === 'function') window.closeSettingsDialog();
    if (name === 'game') { const g = document.getElementById('guide-overlay'); if (g) g.style.display = 'none'; }
    $('main-lobby').style.display = name === 'main_lobby' ? 'block' : 'none';
    $('lobby').style.display = name === 'room_lobby' ? 'block' : 'none';
    $('game-container').style.display = name === 'game' ? 'flex' : 'none';
    // 로비·방에서는 각각의 배경음악 (게임 중에는 게임이 자기 음악을 틀음)
    if (name !== 'game' && window.audioManager && !BOT) {
        window.audioManager.playBGM(name === 'main_lobby' ? 'lobbybgm' : 'roombgm');
    }
    if (typeof updateSearchSound === 'function') updateSearchSound();
}

// 잠깐 뜨는 알림 (alert 대신 — iframe 안에서도 자연스럽게)
let toastTimer = null;
function toast(msg) {
    let el = $('toast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'toast';
        document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}

// =============================================
// 접속 정보 (presence)
// =============================================
function cleanPresence(d) {
    if (!d || typeof d !== 'object' || d.v !== 1) return null;
    if (!isValidNick(d.name, d.tag)) return null;
    const room = (Number.isInteger(d.room) && d.room >= 1 && d.room <= ROOM_COUNT) ? d.room : null;
    return {
        name: d.name, tag: d.tag, room,
        role: d.role === 'spectator' ? 'spectator' : 'player',
        ready: !!d.ready,
        jt: Number.isFinite(d.jt) ? d.jt : 0,
        gid: (room && typeof d.gid === 'string' && /^[0-9a-f]{16}$/.test(d.gid)) ? d.gid : null,
        ended: !!d.ended,
        rules: (d.rules && typeof d.rules === 'object') ? PeerGameLib.sanitizeRules(d.rules) : null
    };
}

function presencePayload() {
    return {
        v: 1, name: me.name, tag: me.tag, room: me.room, role: me.role, ready: me.ready,
        jt: me.jt, gid: me.gid, ended: me.ended,
        rules: (me.room && amHost()) ? gatherRulesFromUI() : null
    };
}

let presenceTimer = null;
function schedulePresence() {
    if (presenceTimer) return;
    presenceTimer = setTimeout(() => {
        presenceTimer = null;
        if (net) net.sendPresence(presencePayload());
    }, 30);
}

function onPresence(data, peer) {
    const p = cleanPresence(data);
    if (!p) return;
    p.seen = Date.now();
    peers.set(peer, p);
    onLobbyChanged();
}

// 방 참가자 (나 포함), 들어온 순서대로 — 맨 앞이 방장
function membersOf(room) {
    const list = [];
    if (me.room === room && selfId) list.push({ peer: selfId, self: true, ...me });
    for (const [peer, p] of peers) if (p.room === room) list.push({ peer, self: false, ...p });
    list.sort((a, b) => (a.jt - b.jt) || (a.peer < b.peer ? -1 : a.peer > b.peer ? 1 : 0));
    return list;
}

function hostOf(room) {
    const ms = membersOf(room);
    return ms.length ? ms[0] : null;
}

function amHost() {
    if (!me.room || !selfId) return false;
    const h = hostOf(me.room);
    return !!h && h.peer === selfId;
}

const isPlayingMember = (m) => !!m.gid && !m.ended;

function roomInfo(room) {
    const ms = membersOf(room);
    const players = ms.filter(m => m.role === 'player').length;
    const spectators = ms.length - players;
    const playing = ms.some(isPlayingMember);
    let status = 'waiting';
    if (!ms.length) status = 'empty';
    else if (players >= MAX_PLAYERS && spectators >= MAX_SPECTATORS) status = 'full';
    else if (playing) status = 'playing';
    return { room, members: ms, host: ms[0] || null, players, spectators, playing, status };
}

// =============================================
// 메인 로비
// =============================================
const STATUS_LABEL = { empty: '빈 방', waiting: '대기 중', playing: '게임 중', full: '가득 참' };

// 방 목록: 싱글플레이어 룰 선택 칸과 같은 모양의 줄 (번호 | 제목·상태 | 인원)
function renderMainLobby() {
    const grid = $('room-grid');
    grid.innerHTML = '';
    for (let r = 1; r <= ROOM_COUNT; r++) {
        const info = roomInfo(r);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `room-card status-${info.status}`;
        const title = info.host ? `${escapeHtml(fullName(info.host))}의 방` : '방 만들기';
        const sub = info.status === 'playing' ? '게임 중 · 눌러서 관전' : STATUS_LABEL[info.status];
        card.innerHTML = `
            <span class="room-number">${r}</span>
            <span class="room-main">
                <span class="room-title">${title}</span>
                <span class="rule-hint room-status-badge">${sub}</span>
            </span>
            <span class="room-players">${info.players} / ${MAX_PLAYERS}</span>
        `;
        if (info.status === 'full') card.disabled = true;
        else card.addEventListener('click', () => joinRoom(r));
        grid.appendChild(card);
    }
    renderUserList();
    renderMyInfo();
}

// 접속한 사람들 (방 번호 | 닉네임 | 관전)
function renderUserList() {
    const list = $('user-list');
    const all = [];
    if (selfId) all.push({ peer: selfId, self: true, ...me });
    for (const [peer, p] of peers) all.push({ peer, self: false, ...p });
    all.sort((a, b) => ((a.room || 99) - (b.room || 99)) || fullName(a).localeCompare(fullName(b)));
    $('user-list-count').textContent = all.length;
    list.innerHTML = '';
    all.forEach(u => {
        const item = document.createElement('div');
        item.className = 'users-item' + (u.self ? ' users-me' : '');
        item.dataset.peer = u.peer;   // 채팅 말풍선 자리
        item.innerHTML = `
            <span class="users-room">${u.room ? `${u.room}번 방` : '로비'}</span>
            <span class="users-name">${nameHTML(u)}${u.self ? ' <span class="me-note">(나)</span>' : ''}</span>
            ${u.room && u.role !== 'player' ? '<span class="users-tag">관전</span>' : ''}
        `;
        list.appendChild(item);
    });
    if (!all.length) list.innerHTML = '<div class="users-empty">접속하는 중...</div>';
}

function renderMyInfo() {
    $('lobby-name-display').innerHTML = nameHTML(me);
    const preview = $('nick-tag-preview');
    if (preview) preview.textContent = `#${me.tag}`;
}

// 다른 접속자를 찾는 중(나 혼자일 때 포함)에는 searching을 반복 재생
let searchAudio = null;
function updateSearchSound() {
    const want = !!(currentScreen === 'main_lobby' && net && (!window.audioManager || window.audioManager.on.sfx) && selfId && net.connected.size === 0 && !pg && !BOT);
    if (!want) {
        if (searchAudio) { searchAudio.pause(); searchAudio.currentTime = 0; }
        return;
    }
    if (!searchAudio) {
        searchAudio = new Audio('sounds/searching.mp3');
        searchAudio.loop = true;
        searchAudio.volume = 0.2;
    }
    if (searchAudio.paused) searchAudio.play().catch(() => { /* 첫 클릭 후 다시 시도 */ });
}
document.addEventListener('pointerdown', updateSearchSound);
window.addEventListener('soundsettingschanged', updateSearchSound);

function renderNetStatus() {
    updateSearchSound();
    const el = $('net-status');
    if (!el) return;
    const ch = CHANNEL ? ` · 채널 ${CHANNEL}` : '';
    if (netPhase === 'failed') { el.textContent = netMessage || '연결 모듈을 불러오지 못했습니다. 새로고침해 주세요.'; el.className = 'net-status bad'; return; }
    if (!net) { el.textContent = (netMessage || '입장하는 중...') + ch; el.className = 'net-status'; return; }
    if (!selfId) { el.textContent = '접속하는 중...' + ch; el.className = 'net-status'; return; }
    const n = net.connected.size;
    el.textContent = n ? `${n}명과 직접 연결됨${ch}` : `다른 접속자를 찾는 중...${ch}`;
    el.className = 'net-status' + (n ? ' ok' : '');
}

function joinRoom(r) {
    if (!selfId) return toast('아직 접속하는 중이에요. 잠시 후 다시 눌러 주세요.');
    if (me.room === r) return;
    const info = roomInfo(r);
    let role;
    if (info.playing) {
        if (info.spectators >= MAX_SPECTATORS) return toast('관전 자리가 없습니다.');
        role = 'spectator';
    } else if (info.players < MAX_PLAYERS) role = 'player';
    else if (info.spectators < MAX_SPECTATORS) role = 'spectator';
    else return toast('방이 가득 찼습니다.');

    // 들어온 순서: 이미 있는 사람들보다 항상 뒤 (컴퓨터 시계가 달라도 방장이 바뀌지 않게)
    const maxJt = info.members.reduce((m, x) => Math.max(m, x.jt), 0);
    me.room = r;
    me.role = role;
    me.ready = false;
    me.jt = info.members.length ? maxJt + 1 : Date.now();
    me.gid = null;
    me.ended = false;
    lateSync = null;
    $('room-head-number').textContent = r;
    setScreen('room_lobby');
    schedulePresence();
    onLobbyChanged();
}

function leaveRoom() {
    me.room = null;
    me.role = 'player';
    me.ready = false;
    me.gid = null;
    me.ended = false;
    lateSync = null;
    closeNicknameDialog();
    setScreen('main_lobby');
    schedulePresence();
    onLobbyChanged();
}

// =============================================
// 방 로비
// =============================================

function renderRoom() {
    if (!me.room) return;
    const info = roomInfo(me.room);
    const host = info.host;
    const isHost = amHost();

    $('connection-count').textContent = info.players;

    // 참가자: 싱글플레이어 이름 입력칸과 같은 모양의 줄 (닉네임 | 상태)
    const listUi = $('player-list-ui');
    listUi.innerHTML = '';
    info.members.forEach((c, i) => {
        const li = document.createElement('li');
        li.className = `room-user${c.self ? ' room-user-me' : ''}${c.role !== 'player' ? ' room-user-spectator' : ''}`;
        li.dataset.peer = c.peer;     // 채팅 말풍선 자리
        let state;
        if (isPlayingMember(c)) state = '<span class="room-user-state state-playing">게임 중</span>';
        else if (c.gid) state = '<span class="room-user-state state-waiting">결과 보는 중</span>';
        else if (i === 0) state = '<span class="room-user-state state-master">방장</span>';
        else if (c.role !== 'player') state = '<span class="room-user-state state-spectate">관전</span>';
        else if (c.ready) state = '<span class="room-user-state state-ready">준비</span>';
        else state = '<span class="room-user-state state-waiting">대기</span>';
        li.innerHTML = `
            <span class="room-user-title">${nameHTML(c)}${c.self ? ' <span class="me-note">(나)</span>' : ''}</span>
            ${state}
        `;
        listUi.appendChild(li);
    });

    // 규칙: 방장은 자기 설정, 나머지는 방장이 알려 준 설정을 표시 (싱글플레이어처럼 로비에서 바로 바꿈)
    if (!isHost && host && host.rules) applyRulesToUI(host.rules);
    const rules = gatherRulesFromUI();
    renderRoomSummary(rules);

    $('rule-host-label').style.display = isHost ? 'none' : 'inline';
    $('btn-start-game').style.display = isHost ? 'block' : 'none';
    $('waiting-msg').style.display = isHost ? 'none' : 'block';
    $('waiting-msg').textContent = info.playing ? '게임이 진행 중입니다. 관전 화면을 불러오는 중...' : '방장이 시작하기를 기다리는 중...';
    document.querySelectorAll('#rule-checkboxes input[type="checkbox"]').forEach(input => input.disabled = !isHost);
    $('game-mode').disabled = !isHost;
    $('start-money').disabled = !isHost;
    $('time-limit').disabled = !isHost;
    $('turn-limit').disabled = !isHost;
    $('map-select').disabled = !isHost;
    $('rule-checkboxes').classList.toggle('locked', !isHost);

    // 더블/팀전 인원 경고 (최소 4명, 짝수)
    const teamWarning = $('team-mode-warning');
    const isTeamMode = rules.gameMode === 'double' || rules.gameMode === 'team';
    if (isTeamMode && info.players < 4) {
        teamWarning.textContent = '더블/팀전은 최소 4명이 필요합니다.';
        teamWarning.style.display = 'block';
    } else if (isTeamMode && info.players % 2 !== 0) {
        teamWarning.textContent = '더블/팀전은 플레이어 수가 짝수여야 합니다.';
        teamWarning.style.display = 'block';
    } else {
        teamWarning.style.display = 'none';
    }

    const btnReady = $('btn-ready');
    const btnUnready = $('btn-unready');
    const btnSpectate = $('btn-spectate');
    btnReady.style.display = (!isHost && me.role === 'player' && !me.ready) ? 'block' : 'none';
    btnUnready.style.display = (!isHost && me.role === 'player' && me.ready) ? 'block' : 'none';
    btnSpectate.style.display = isHost ? 'none' : '';
    btnSpectate.textContent = me.role === 'player' ? '관전하기' : '참가하기';
    renderMyInfo();
}

// =============================================
// 게임 모드 설명 (모드 선택 아래)
// =============================================
const MODE_HINT = {
    solo: '개인전입니다. 마지막 남은 플레이어가 승리합니다.',
    double: '팀끼리 같은 말을 공유하여 플레이합니다. 인원이 짝수여야 합니다.',
    team: '2인 1팀으로 각자 말을 가지고 플레이합니다. 인원이 짝수여야 합니다.'
};

// 맵 선택 목록: gameLogic.js의 GAME_MAPS 순서대로 '이름 맵' (새 맵은 GAME_MAPS에만 넣으면 여기에 나옴)
function fillMapOptions() {
    const GL = window.GameLogic;
    const select = $('map-select');
    if (!GL || !select) return;
    select.replaceChildren(...Object.entries(GL.GAME_MAPS).map(([key, def]) => new Option(`${def.label} 맵`, key, key === 'free', key === 'free')));
}
fillMapOptions();   // 규칙을 받기 전에 목록이 있어야 해서 바로 (스크립트는 body 끝에 있음)

function renderRoomSummary(rules) {
    $('game-mode-hint').textContent = MODE_HINT[rules.gameMode || 'solo'] || '';
    // 맵 설명(hint)·용어·돈 단위는 맵마다 다름 (장문 맵: 도메인 → 단어, 핑 → 점, 10핑 = 1점 / 끄투 게임모드 맵: 도메인 → 모드)
    const GL = window.GameLogic;
    const mapDef = GL && GL.GAME_MAPS[rules.map] || GL && GL.GAME_MAPS.free;
    $('map-hint').textContent = (mapDef && mapDef.hint) || '';
    if (!mapDef) return;
    $('rule-draft-name').textContent = `${mapDef.domain} 분배`;
    $('start-money-unit').textContent = mapDef.money.name;
    for (const opt of $('start-money').options) opt.textContent = GL.formatMoney(Number(opt.value), rules.map);
    $('limit-hint').textContent = limitHint(rules, mapDef);
}

// 게임 제한 설명 (시간·턴 고르는 칸 아래). 끝날 때 견주는 돈 이름은 맵을 따름 (핑 / 점수 / 명성)
function limitHint(rules, mapDef) {
    if (!rules.timeLimit && !rules.turnLimit) return '마지막 한 명(팀)이 남을 때까지 해요.';
    const parts = [];
    if (rules.timeLimit) parts.push(`${rules.timeLimit}분이 지나면 다음 차례부터 마지막 한 바퀴를 돌고 끝나요.`);
    if (rules.turnLimit) parts.push(`모두 ${rules.turnLimit}턴씩 돌면 끝나요.`);
    const noun = window.GameLogic.josa(mapDef.money.noun, '이', '가');
    parts.push(`끝날 때 ${noun} ${rules.beggarKing ? '가장 적은' : '가장 많은'} ${rules.gameMode === 'team' ? '팀이' : '사람이'} 승리해요.`);
    return parts.join(' ');
}

function emitRulesUpdate() {
    renderRoomSummary(gatherRulesFromUI());
    schedulePresence();
    renderRoom();
}

// 도메인 분배 ↔ 라인 독점은 동시에 켤 수 없음: 하나를 켜면 다른 하나는 꺼진다
document.addEventListener('change', (e) => {
    const id = e.target && e.target.id;
    if (!e.target.checked) return;
    if (id === 'rule-draft') { const o = $('rule-line-monopoly'); if (o) o.checked = false; }
    else if (id === 'rule-line-monopoly') { const o = $('rule-draft'); if (o) o.checked = false; }
});

function applyRulesToUI(rules) {
    if (rules.startMoney) $('start-money').value = rules.startMoney;
    $('time-limit').value = String(rules.timeLimit || 0);
    $('turn-limit').value = String(rules.turnLimit || 0);
    $('game-mode').value = rules.gameMode || 'solo';
    $('map-select').value = rules.map || 'free';
    const setChecked = (id, val) => { const el = $(id); if (el) el.checked = !!val; };
    setChecked('rule-draft', rules.draft);
    setChecked('rule-land-buyout', rules.landBuyout);
    setChecked('rule-line-monopoly', rules.lineMonopoly);
    setChecked('rule-public-goods', rules.publicGoods);
    setChecked('rule-beggar-king', rules.beggarKing);
    setChecked('rule-server-shuffle', rules.serverShuffle);
    setChecked('rule-slightly-random', rules.slightlyRandom);
}

function gatherRulesFromUI() {
    return PeerGameLib.sanitizeRules({
        startMoney: parseInt($('start-money').value, 10) || 100000,
        timeLimit: parseInt($('time-limit').value, 10) || 0,
        turnLimit: parseInt($('turn-limit').value, 10) || 0,
        gameMode: $('game-mode').value || 'solo',
        map: $('map-select').value || 'free',
        draft: $('rule-draft').checked,
        landBuyout: $('rule-land-buyout').checked,
        lineMonopoly: $('rule-line-monopoly').checked,
        publicGoods: $('rule-public-goods').checked,
        beggarKing: $('rule-beggar-king').checked,
        serverShuffle: $('rule-server-shuffle').checked,
        slightlyRandom: $('rule-slightly-random').checked
    });
}

// =============================================
// 닉네임 선택 (메인 로비, 프리셋 그리드 — 같은 닉네임도 #숫자로 구분)
// =============================================
function openNicknameDialog() {
    $('nickname-overlay').style.display = 'flex';
    renderNicknameGrid();
}

function closeNicknameDialog() {
    const overlay = $('nickname-overlay');
    if (overlay) overlay.style.display = 'none';
}

function renderNicknameGrid() {
    const grid = $('nickname-grid');
    grid.innerHTML = '';
    NICKNAME_PRESETS.forEach(name => {
        const btn = document.createElement('button');
        btn.className = 'nick-item';
        btn.textContent = name;
        if (me.name === name) {
            btn.classList.add('nick-current');
            btn.disabled = true;
            btn.title = '현재 닉네임';
        } else {
            btn.addEventListener('click', () => {
                me.name = name;
                if (!BOT) saveStored(STORE_NICK, name);
                closeNicknameDialog();
                schedulePresence();
                onLobbyChanged();
            });
        }
        grid.appendChild(btn);
    });
    renderMyInfo();
}

// =============================================
// 로비 변화 처리 (접속 정보가 바뀔 때마다)
// =============================================
let lobbyRenderQueued = false;
function onLobbyChanged() {
    // 게임 중이면: 같은 방에 새로 온 관전자에게도 게임 메시지를 보내도록
    if (pg && !pg.destroyed && me.room) {
        for (const m of membersOf(me.room)) if (!m.self && !pg.members.has(m.peer)) pg.addMember(m.peer);
    }
    keepRoomRules();
    if (lobbyRenderQueued) return;
    lobbyRenderQueued = true;
    setTimeout(() => {   // rAF는 뒤에 있는 탭·숨은 iframe에서 멈추므로 타이머로
        lobbyRenderQueued = false;
        renderNetStatus();
        if (currentScreen === 'main_lobby') renderMainLobby();
        else if (currentScreen === 'room_lobby') renderRoom();
        maybeLateSync();
        botStep();
    });
}

// 정원 넘침(동시에 들어온 경우)·방장 역할 정리
function keepRoomRules() {
    if (!me.room || pg || !selfId) return;
    const ms = membersOf(me.room);
    const players = ms.filter(m => m.role === 'player');
    const spectators = ms.filter(m => m.role === 'spectator');
    const playing = ms.some(isPlayingMember);
    if (me.role === 'player' && !playing && players.findIndex(m => m.self) >= MAX_PLAYERS) {
        if (spectators.length < MAX_SPECTATORS) { me.role = 'spectator'; me.ready = false; schedulePresence(); toast('자리가 꽉 차서 관전자로 바뀌었습니다.'); }
        else { toast('방이 가득 찼습니다.'); leaveRoom(); }
        return;
    }
    if (me.role === 'spectator' && spectators.findIndex(m => m.self) >= MAX_SPECTATORS) {
        toast('관전 자리가 없습니다.');
        leaveRoom();
        return;
    }
    // 방장은 플레이어여야 함 (방장이 나가서 관전자가 방장이 된 경우)
    if (amHost() && me.role === 'spectator' && !playing && players.length < MAX_PLAYERS) {
        me.role = 'player';
        me.ready = false;
        schedulePresence();
    }
}

function toggleRole() {
    if (!me.room || pg) return;
    const info = roomInfo(me.room);
    if (me.role === 'player') {
        if (info.spectators >= MAX_SPECTATORS) return toast('관전 자리가 없습니다.');
        me.role = 'spectator';
    } else {
        if (info.players >= MAX_PLAYERS) return toast('플레이어 자리가 없습니다.');
        if (info.playing) return toast('게임이 끝난 뒤에 참가할 수 있어요.');
        me.role = 'player';
    }
    me.ready = false;
    schedulePresence();
    onLobbyChanged();
}

function setReady(on) {
    if (!me.room || me.role !== 'player' || pg) return;
    me.ready = !!on;
    schedulePresence();
    onLobbyChanged();
}

// =============================================
// 게임 시작
// =============================================
function validPrep(prep) {
    if (!prep || typeof prep !== 'object') return false;
    if (typeof prep.gid !== 'string' || !/^[0-9a-f]{16}$/.test(prep.gid)) return false;
    if (typeof prep.host !== 'string' || !Array.isArray(prep.roster)) return false;
    const n = prep.roster.length;
    if (n < 2 || n > MAX_PLAYERS) return false;
    const seen = new Set();
    for (const r of prep.roster) {
        if (!r || typeof r.peer !== 'string' || r.peer.length > 64 || seen.has(r.peer)) return false;
        if (!isValidRosterName(r.name)) return false;
        seen.add(r.peer);
    }
    if (!seen.has(prep.host)) return false;
    return PeerGameLib.checkStart(PeerGameLib.sanitizeRules(prep.rules || {}), n) === null;
}

function hostStart() {
    if (!amHost() || pg) return;
    const ms = membersOf(me.room);
    const players = ms.filter(m => m.role === 'player');
    const notReady = players.filter(m => !m.self && (!m.ready || m.gid));
    if (notReady.length) return toast(`아직 준비하지 않은 사람이 있습니다: ${notReady.map(fullName).join(', ')}`);
    const rules = gatherRulesFromUI();
    const err = PeerGameLib.checkStart(rules, players.length);
    if (err) return toast(err);
    const prep = PeerGameLib.makePrep(selfId, players.map(m => ({ peer: m.peer, name: fullName(m) })), rules, Fair);
    net.sendGame('prep', { prep }, ms.filter(m => !m.self).map(m => m.peer));
    startGame(prep);
}

function onPrep(data, from) {
    const prep = data && data.prep;
    if (!validPrep(prep) || prep.host !== from) return;
    if (pg && !pg.destroyed) return;
    if (finishedGids.has(prep.gid) || !me.room) return;
    const sender = peers.get(from);
    if (!sender || sender.room !== me.room) return;
    const inRoster = prep.roster.some(r => r.peer === selfId);
    const host = hostOf(me.room);
    // 명단에 내가 있거나(방장이 나를 넣었음), 내가 보기에도 방장이 보낸 것이면 관전으로
    if (!inRoster && !(host && host.peer === from && me.role === 'spectator')) return;
    startGame(prep);
}

/**
 * @param prep  시작 정보
 * @param late  늦게 들어온 관전자: { sync: syncr 내용, from }
 */
function startGame(prep, late) {
    const members = new Set(prep.roster.map(r => r.peer));
    if (me.room) for (const m of membersOf(me.room)) members.add(m.peer);
    members.delete(selfId);
    const list = [...members];

    const game = new PeerGameLib.PeerGame({
        logic: window.GameLogic,
        fair: Fair,
        net: { send: (type, data, targets) => net.sendGame(type, data, targets) },
        // 게임 키를 입장권 신원에 묶음 (입장권 없는 사람을 중계로 자리에 끼워 넣지 못하게)
        auth: { prove: (text) => net.prove(text), verify: (peer, text, proof) => net.verifyProof(peer, text, proof) },
        self: selfId,
        prep,
        members: list,
        connected: list.filter(p => net.connected.has(p)),
        view: ui,
        audio: window.audioManager,
        fast: !!late,
        bot: BOT,
        botDelay: BOT ? 250 : 0,
        onEvent: (type, data) => onGameEvent(game, type, data)
    });
    pg = game;
    lateSync = null;
    me.gid = prep.gid;
    me.ended = false;
    me.ready = false;
    schedulePresence();

    waitInfo = null;
    catchingUp = !!late;
    closeNicknameDialog();
    setScreen('game');
    renderWait();

    if (late) game.adoptSync(late.sync, late.from);
    else game.begin();

    // 게임을 만들기 전에 먼저 도착한 메시지
    const now = Date.now();
    const mine = earlyMsgs.filter(e => e.data.gid === prep.gid && now - e.at < 30000);
    earlyMsgs = earlyMsgs.filter(e => e.data.gid !== prep.gid && now - e.at < 30000);
    for (const e of mine) game.handle(e.type, e.data, e.from);
}

function onGameEvent(game, type, data) {
    if (game !== pg) return;
    switch (type) {
        case 'started':
            applyTeamColors(data.game.players, data.game.gameMode);
            if (ui) ui.updateStatus();
            break;
        case 'waiting':
            waitInfo = data;
            renderWait();
            break;
        case 'notice':
            if (ui) ui.log(data);
            break;
        case 'warning':
            toast('' + data);
            if (ui) ui.log('' + data);
            break;
        case 'ended':
            waitInfo = null;
            me.ended = true;
            finishedGids.add(game.gid);
            schedulePresence();
            renderWait();
            break;
        case 'aborted':
            toast(data || '게임이 취소되었습니다.');
            retireGame(false);
            backToRoomLobby();
            break;
        case 'dropped':
            toast('연결이 불안정해 기권 처리되었습니다. 이제 관전만 할 수 있어요.');
            if (ui) ui.log('연결이 불안정해 기권 처리되었습니다. 이제 관전만 할 수 있어요.');
            renderWait();
            break;
        case 'caughtup':
            catchingUp = false;
            renderWait();
            break;
    }
}

// 차례 표시 아래 줄: 누구를 기다리는지 + 남은 시간 (관전 중이면 앞에 표시)
function renderWait() {
    const el = $('game-hud-wait');
    if (!el) return;
    el.classList.toggle('mine', !!(waitInfo && waitInfo.mine));
    if (!pg) { el.textContent = ''; return; }
    const prefix = pg.isPlayer ? '' : '관전 중 · ';
    let text;
    if (catchingUp) text = '지난 기록을 받아 따라잡는 중...';
    else if (!waitInfo) text = pg.ended ? '게임 종료' : '';
    else {
        const sec = Math.max(0, Math.ceil((waitInfo.deadline - Date.now()) / 1000));
        text = waitInfo.mine
            ? `내 차례 (${sec}초 뒤 자동 진행)`
            : `${waitInfo.name}님을 기다리는 중 (${sec}초)`;
    }
    el.textContent = (prefix + text).replace(/ · $/, '');
}

/** 지금 게임 정리. leaving: 진행 중에 스스로 나감(기권) */
function retireGame(leaving) {
    const old = pg;
    pg = null;
    waitInfo = null;
    catchingUp = false;
    me.gid = null;
    me.ended = false;
    me.ready = false;
    schedulePresence();
    if (!old) return;
    finishedGids.add(old.gid);
    if (leaving || !old.ended) { old.leave(); return; }
    // 끝난 게임: 늦게 따라오는 사람(need 요청)에게 응답할 수 있게 1분간 화면 없이 유지
    old.view = null;
    old.audio = null;
    old.onEvent = () => {};
    lingering.set(old.gid, old);
    setTimeout(() => { old.destroy(); lingering.delete(old.gid); }, 60000);
}

function clearGameUI() {
    if (ui) ui.cancelInteraction();
    $('tokens-container').innerHTML = '';
    $('modal-overlay').style.display = 'none';
    $('selection-guide').style.display = 'none';
    $('dice-overlay').classList.remove('show');
    $('game-hud-wait').textContent = '';
    const tip = $('cell-tooltip');
    if (tip) tip.classList.remove('visible');   // style.display로 숨기면 다음 게임에서 다시 안 뜸
    if (window.audioManager) window.audioManager.stopBGM();
    resetPlayerColors();
}

function backToRoomLobby() {
    clearGameUI();
    if (me.room) setScreen('room_lobby'); else setScreen('main_lobby');
    onLobbyChanged();
}

// 게임 종료 후 winner 모달에서 "로비로 이동" (ui.js)
window.onReturnToLobby = () => {
    retireGame(false);
    backToRoomLobby();
};

// 게임 중 "게임 나가기"
function leaveGame() {
    if (pg && pg.isPlayer && !pg.ended && !pg.destroyed) {
        if (!confirm('게임 중에 나가면 기권 처리됩니다. 나갈까요?')) return;
    }
    retireGame(true);
    clearGameUI();
    leaveRoom();
}

// =============================================
// 늦게 들어온 관전자: 진행 중인 사람에게 기록을 받아 따라잡기
// =============================================
function maybeLateSync() {
    if (pg || !me.room || currentScreen !== 'room_lobby' || !selfId) return;
    const ms = membersOf(me.room).filter(m => !m.self && isPlayingMember(m) && !finishedGids.has(m.gid));
    if (!ms.length) { lateSync = null; return; }
    if (lateSync && Date.now() - lateSync.at < LATE_SYNC_RETRY_MS) return;
    const players = ms.filter(m => m.role === 'player' && net.connected.has(m.peer));
    const pool = players.length ? players : ms.filter(m => net.connected.has(m.peer));
    if (!pool.length) return;
    const tries = lateSync ? lateSync.tries + 1 : 0;
    const pick = pool[tries % pool.length];
    lateSync = { gid: pick.gid, peer: pick.peer, at: Date.now(), tries };
    net.sendGame('sync', { gid: pick.gid }, [pick.peer]);
}

function onLateSyncr(data, from) {
    if (!lateSync || from !== lateSync.peer || data.gid !== lateSync.gid) return;
    if (pg || !me.room || !validPrep(data.prep) || data.prep.gid !== data.gid) return;
    startGame(data.prep, { sync: data, from });
}

// =============================================
// 채팅 (chat.js) — 정해진 말의 번호만 주고받고, 같은 방(메인 로비끼리는 로비)에 있는 사람만 봄
//  메인 로비: 접속자 목록 / 방: 참가자 목록 / 게임: 플레이어 카드 옆에 말풍선 (관전자는 알림으로)
// =============================================
const CHAT_COOLDOWN_MS = 1500;   // 내가 연달아 보낼 수 있는 간격
const CHAT_PEER_GAP_MS = 1000;   // 한 사람이 이보다 빨리 보내면 무시
let lastChatAt = 0;
const lastChatFrom = new Map();  // peerId → 마지막으로 받은 때

function sendChat(i) {
    if (!net || !selfId) return toast('아직 접속하는 중이에요. 잠시 후 다시 보내 주세요.');
    if (!KkutuChat.PRESETS[i]) return;
    const now = Date.now();
    if (now - lastChatAt < CHAT_COOLDOWN_MS) return toast('조금 있다가 다시 보낼 수 있어요.');
    lastChatAt = now;
    net.sendChat({ v: 1, i, room: me.room });
    showChat(selfId, i);
}

function onChat(data, peer) {
    if (!data || typeof data !== 'object' || data.v !== 1) return;
    if (!Number.isInteger(data.i) || !KkutuChat.PRESETS[data.i]) return;
    const room = data.room === undefined ? null : data.room;
    const p = peers.get(peer);
    if (!p || room !== me.room || p.room !== me.room) return;
    const now = Date.now();
    if (now - (lastChatFrom.get(peer) || 0) < CHAT_PEER_GAP_MS) return;
    lastChatFrom.set(peer, now);
    showChat(peer, data.i);
}

function showChat(peer, i) {
    const text = KkutuChat.PRESETS[i];
    const info = peer === selfId ? me : peers.get(peer);
    const who = info ? fullName(info) : '';
    const sel = (s) => `[data-peer="${CSS.escape(peer)}"] ${s}`;
    if (currentScreen === 'game') {
        const pid = pg && pg.playerOfPeer ? pg.playerOfPeer.get(peer) : undefined;
        if (pid === undefined) {
            // 관전자는 카드가 없어서 알림으로
            toast(`${who} (관전): ${text}`);
        } else {
            const shared = !!(pg.game && pg.game.gameMode === 'double');   // 더블: 한 카드를 둘이 씀
            KkutuChat.show(`card:${pid}`,
                () => document.querySelector(`#player-info-container .player-info[data-player-id="${pid}"]`),
                text, { who: shared ? who : '', color: getPlayerColor(pid) });
        }
    } else if (currentScreen === 'room_lobby') {
        KkutuChat.show(`peer:${peer}`, () => document.querySelector('#player-list-ui ' + sel('.room-user-title')), text, { text: true });
    } else {
        KkutuChat.show(`peer:${peer}`, () => document.querySelector('#user-list ' + sel('.users-name')), text, { text: true });
    }
    if (window.audioManager && !BOT) window.audioManager.playSFX('chat');
}

// =============================================
// 네트워크 메시지
// =============================================
function onGameMessage(type, data, from) {
    if (type === 'prep') return onPrep(data, from);
    if (!data || typeof data !== 'object' || typeof data.gid !== 'string') return;
    if (pg && !pg.destroyed && data.gid === pg.gid) return pg.handle(type, data, from);
    const old = lingering.get(data.gid);
    if (old) return old.handle(type, data, from);
    if (type === 'syncr') return onLateSyncr(data, from);
    if (finishedGids.has(data.gid) || type === 'sync') return;
    earlyMsgs.push({ type, data, from, at: Date.now() });
    if (earlyMsgs.length > 600) earlyMsgs.shift();
}

function onPeerJoin(peer) {
    if (!BOT && currentScreen === 'main_lobby' && window.audioManager) window.audioManager.playSFX('found', 0.2);
    if (net) net.sendPresence(presencePayload(), peer);
    if (pg && pg.rosterSet.has(peer)) pg.setConnected(peer, true);
    onLobbyChanged();
}

function onPeerLeave(peer) {
    peers.delete(peer);
    lastChatFrom.delete(peer);
    if (pg) {
        if (pg.rosterSet.has(peer)) pg.setConnected(peer, false);
        else pg.removeMember(peer);
    }
    onLobbyChanged();
}

function heartbeat() {
    const now = Date.now();
    let changed = false;
    for (const [peer, p] of peers) {
        if (now - p.seen > EXPIRE_MS) { peers.delete(peer); changed = true; }
    }
    if (net && selfId) net.sendPresence(presencePayload());
    if (changed) onLobbyChanged();
    else { renderNetStatus(); maybeLateSync(); botStep(); }
}

// =============================================
// 접속: 입장권(Worker) → P2P 연결
// =============================================
function failNetwork(msg) {
    netPhase = 'failed';
    netMessage = msg;
    renderNetStatus();
}

async function startNetwork() {
    renderNetStatus();
    try {
        admission = await KkutuAuth.admit({
            container: $('turnstile-box'),
            onStatus: (msg) => { netMessage = msg; renderNetStatus(); },
            onProblem: (msg) => toast(msg)
        });
    } catch (e) {
        console.error(e);
        return failNetwork((e && e.message) || '입장권을 받지 못했습니다. 새로고침해 주세요.');
    }
    netMessage = '';
    try {
        net = KkutuNet.connect({
            admission,
            channel: CHANNEL,
            onPeerJoin, onPeerLeave,
            onPresence,
            onGame: onGameMessage,
            onChat,
            onError: (e) => console.warn('[net]', e)
        });
    } catch (e) {
        console.error(e);
        net = null;
        return failNetwork('연결 모듈을 불러오지 못했습니다. 새로고침해 주세요.');
    }
    netPhase = 'ok';
    renderNetStatus();
    net.ready.then(id => {
        selfId = id;
        botStarted = Date.now();
        schedulePresence();
        onLobbyChanged();
    }).catch(e => { console.error(e); failNetwork('연결하지 못했습니다. 새로고침해 주세요.'); });
}

// =============================================
// 자동 플레이 (?bot=1 — 테스트용)
// =============================================
let botLastStart = 0;
function botStep() {
    if (!BOT || !selfId || pg) return;
    if (!me.room && AUTO_ROOM && currentScreen === 'main_lobby') {
        if (Date.now() - botStarted > 2500) joinRoom(AUTO_ROOM);
        return;
    }
    if (!me.room || currentScreen !== 'room_lobby') return;
    if (!amHost()) {
        if (me.role === 'player' && !me.ready) setReady(true);
        return;
    }
    if (!AUTO_START || Date.now() - botLastStart < 5000) return;
    const ms = membersOf(me.room);
    const players = ms.filter(m => m.role === 'player');
    if (players.length >= AUTO_START && players.every(m => m.self || (m.ready && !m.gid))) {
        botLastStart = Date.now();
        hostStart();
    }
}
let botStarted = Date.now();

// 봇 방장의 규칙: ?mode=team&money=50000&map=long&time=10&turns=10&rules=draft,landBuyout
function applyBotRules() {
    if (!BOT) return;
    const r = {};
    const mode = QUERY.get('mode');
    if (mode) r.gameMode = mode;
    const money = parseInt(QUERY.get('money'), 10);
    if (money) r.startMoney = money;
    const map = QUERY.get('map');
    if (map) r.map = map;
    const time = parseInt(QUERY.get('time'), 10);   // 시간 제한(분): ?time=10
    if (time) r.timeLimit = time;
    const turns = parseInt(QUERY.get('turns'), 10); // 턴 제한: ?turns=10
    if (turns) r.turnLimit = turns;
    (QUERY.get('rules') || '').split(',').filter(Boolean).forEach(k => { r[k] = true; });
    applyRulesToUI(PeerGameLib.sanitizeRules(r));
}

// =============================================
// 시작
// =============================================
document.addEventListener('DOMContentLoaded', () => {
    ui = new KkutuUI();
    window.ui = ui;
    applyBotRules();
    renderRoomSummary(gatherRulesFromUI());
    renderMyInfo();

    $('btn-leave-room').addEventListener('click', leaveRoom);
    $('btn-open-nickname').addEventListener('click', openNicknameDialog);
    $('nickname-close').addEventListener('click', closeNicknameDialog);
    $('nickname-random').addEventListener('click', () => {
        const others = NICKNAME_PRESETS.filter(n => n !== me.name);
        if (!others.length) return;
        me.name = others[randomInt(others.length)];
        if (!BOT) saveStored(STORE_NICK, me.name);
        closeNicknameDialog();
        schedulePresence();
        onLobbyChanged();
    });
    // 바깥 어두운 부분을 누르면 닫힘
    $('nickname-overlay').addEventListener('click', (e) => { if (e.target === $('nickname-overlay')) closeNicknameDialog(); });

    document.querySelectorAll('#rule-checkboxes input[type="checkbox"]').forEach(input => {
        input.addEventListener('change', () => { if (amHost()) emitRulesUpdate(); });
    });
    $('game-mode').addEventListener('change', () => { if (amHost()) emitRulesUpdate(); });
    $('start-money').addEventListener('change', () => { if (amHost()) emitRulesUpdate(); });
    $('time-limit').addEventListener('change', () => { if (amHost()) emitRulesUpdate(); });
    $('turn-limit').addEventListener('change', () => { if (amHost()) emitRulesUpdate(); });
    $('map-select').addEventListener('change', () => { if (amHost()) emitRulesUpdate(); });

    $('btn-start-game').addEventListener('click', hostStart);
    $('btn-ready').addEventListener('click', () => setReady(true));
    $('btn-unready').addEventListener('click', () => setReady(false));
    $('btn-spectate').addEventListener('click', toggleRole);
    $('btn-leave-game').addEventListener('click', leaveGame);
    KkutuChat.onPick = sendChat;

    setScreen('main_lobby');
    renderMainLobby();
    startNetwork();

    setInterval(heartbeat, HEARTBEAT_MS);
    setInterval(() => { if (pg && waitInfo) renderWait(); }, 500);
    // 시간 제한 배지의 남은 시간 (ui.js updateLimitBadge가 window.marbleClockNow로 경과 시간을 읽음)
    window.marbleClockNow = () => (pg && !pg.destroyed) ? pg.clockNow() : null;
    setInterval(() => { if (pg && ui && ui.game && currentScreen === 'game') ui.updateLimitBadge(); }, 1000);

    // 창을 닫으면 바로 알림 (안 보내져도 연결이 끊기면 다른 사람이 알아챔)
    window.addEventListener('pagehide', () => {
        if (pg && !pg.destroyed) pg.leave();
        if (net) net.leave();
    });
});
