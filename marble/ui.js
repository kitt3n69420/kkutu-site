// 이름 뒤 "#123"(브라우저 고유 번호)은 작게 — 더블 모드는 "A#001 & B#002"
function nameWithTag(name) {
    const esc = String(name).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    return esc.replace(/#(\d{3})/g, '<span class="nick-tag">#$1</span>');
}

// 모바일 보드용 줄임말 (끄투 커뮤니티 줄여 말하기)
//  기본: 끄투코리아→끄코, 끄투닷사이트→끄닷, 바로끄투→바끄, 토스 쿵쿵따→토쿵 (단어마다 첫 글자)
//  3글자 이하는 그대로. 아래는 예외
const SHORT_CELL_NAMES = {
    // 끄투만 뺌
    'BF끄투': 'BF', '개미끄투': '개미', '끄투닷넷': '닷넷', '끄투닷컴': '닷컴', '알파끄투': '알파', '케이니끄투': '케이니',
    // 온라인만 뺌
    '멘트온라인': '멘트', '쯔투온라인': '쯔투', '해티온라인': '해티',
    // 그 밖의 예외
    '끄투 온라인': '끄3', '끄투온라인': '끄3', '끄투게임': '끄겜', '끄투닷플러스': '닷플', '끄튜브': '끄튭', '캔디바 쿵쿵따': '캔디바',
    '티에프끄투': '티에프', '프로젝트 끄투': '플젝', '프로젝트끄투': '플젝', '말꼬리': '말꼬리', '마이워드': '마이', '끄투엔': '끄엔', '호박파이 끄투': '호박',
    // 칸 종류 (끄투 이름이 아님)
    '와일드카드': '와일드', '끄투발전기금 수령': '기금|수령', '끄투 발전 기금 수납처': '기금|수납',
    '끄투 서버 목록': '서버|목록', 'free.kkutu.kr': '달달소', 'DE LZB 끄투': 'DELZB', '컴퓨터 금지': '금지',
    // 장문 맵 이동수단 (장문 칸은 gameLogic.js의 boardName을 씀)
    '끄투 단어사전': '단어|사전', '끄코유틸': '끄코|유틸', '끄투 헬퍼': '헬퍼',
    // 끄투 게임모드 맵 — "한국어 끝말잇기 → 한끝"처럼 단어마다 첫 글자는 기본 규칙으로 되고, 아래는 예외
    '스피드퀴즈': '스피드|퀴즈', '워드스택': '워드|스택', '모음퀴즈': '모음|퀴즈', '자음퀴즈': '자음|퀴즈', '그림퀴즈': '그림|퀴즈',
    '수학 대결': '수학|대결', '훈민정음': '훈민|정음', '한국어 단어 대결': '한단',
    'PostgreSQL': 'PG|SQL', 'Node.js': 'Node|.js', 'WebSocket': 'Web|Socket', 'Express': 'Ex|press', 'Passport': 'Pass|port', 'Cloudflare': 'Cloud|flare',
    // 끄투 프리서버 키우기 맵 — 첫 글자만 모으면 뜻이 안 보여서(단어 추가 → 단추) 앞 두 단어를 줄을 바꿔 보여 줌
    '단어 추가': '단어|추가', '공지 작성': '공지|작성', '버그 수정': '버그|수정', '출석 이벤트': '출석|이벤트', '친구 초대': '친구|초대',
    '서버 목록 등록': '목록|등록', '튜토리얼 제작': '튜토|리얼', '단어팀 고용': '단어팀', '디자이너 고용': '디자|이너', '상점 오픈': '상점|오픈',
    '칭호 추가': '칭호|추가', '랭킹 도입': '랭킹|도입', '신고 기능': '신고|기능', '매크로 차단': '매크로|차단', '게임모드 추가': '게임|모드',
    '개발자 고용': '개발자', '운영자 고용': '운영자', '유튜브 홍보': '유튜브|홍보', '백업 시스템': '백업', '모바일 지원': '모바일',
    '시즌 이벤트': '시즌|이벤트', 'UI 개편': 'UI|개편', '서버 확장': '서버|확장', '24시간 운영': '24|시간', '끄투 대회 개최': '끄투|대회',
    '방송인 섭외': '방송인|섭외', '전용 앱 출시': '전용|앱', '데이터센터 구축': '데이터|센터', 'TV 광고': 'TV|광고', '끄투 리그 출범': '끄투|리그',
    '디스코드 서버': '디스|코드', '공식 카페': '공식|카페', '오픈채팅방': '오픈|채팅', '명예의 전당': '명예|전당',
    '검색 광고': '검색|광고', '배너 광고': '배너|광고', '추천인 링크': '추천인|링크', '서버 이전': '서버|이전', '호스팅 업체': '호스팅'
};

function shortCellName(name) {
    if (SHORT_CELL_NAMES[name]) return SHORT_CELL_NAMES[name];
    const compact = name.replace(/\s+/g, '');
    if (compact.length <= 3) return name;                                                   // 3글자 이하는 예외 목록에 있는 것만 줄임
    const words = name.trim().split(/\s+/);
    if (compact.startsWith('끄투')) return '끄' + compact[2];                                   // 끄투코리아 → 끄코
    if (compact.endsWith('끄투')) return compact[0] + '끄';                                  // 바로끄투 → 바끄
    if (words.length > 1) return words.map(w => w[0]).join('');                              // 토스 쿵쿵따 → 토쿵
    return name;
}

// 가장 긴 줄의 폭(글씨 크기 1 기준) — 칸 폭에 맞춰 글씨 크기를 정할 때 씀 (style.css의 --nl, --nl1, --nlf)
function cellLineWidth(lines) {
    // 글자 폭(글씨 크기 1 기준, 칸 글꼴로 잰 값보다 조금 넉넉하게): 한글 0.95, 영문 소문자 0.62, 대문자·숫자 0.68, 점 등 0.4
    const w = ch => /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(ch) ? 0.95 : /[a-z]/.test(ch) ? 0.62 : /[A-Z0-9]/.test(ch) ? 0.68 : /[.,:;'!|()\[\]\-]/.test(ch) ? 0.4 : 0.65;
    return Math.max(1, ...lines.map(l => [...l].reduce((n, ch) => n + w(ch), 0)));
}

class KkutuUI {
    static MAX_ZOOM = 3;

    constructor() {
        this.game = null;
        this.boardEl = document.getElementById('board');
        this.logBox = document.getElementById('log-box');
        this.tokensContainer = document.getElementById('tokens-container');
        this.modalOverlay = document.getElementById('modal-overlay');

        this._tooltipCellIdx = null;
        this._isTouchDevice = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
        if (this._isTouchDevice) {
            // 칸 정보는 탭(click)으로 — 보드를 끌어서 옮길 때는 뜨지 않음. 칸 밖을 누르면 닫기
            document.addEventListener('click', (e) => {
                const c = e.target.closest && e.target.closest('.cell');
                if (c && c.dataset.prop) return;   // 땅 칸은 칸에서 처리
                this._hideCellTooltip();
                this._tooltipCellIdx = null;
            });
        }

        // 모바일: 차례 표시는 위 줄, 버튼·메시지는 아래 줄로 옮기고 보드는 확대·이동 가능
        // (style.css 모바일 블록과 같은 조건)
        this.viewportEl = document.getElementById('board-viewport');
        this._zoom = 1;
        this._mobileMQ = window.matchMedia('(max-width: 600px), (max-height: 500px)');
        const onLayout = () => this._applyMobileLayout();
        if (this._mobileMQ.addEventListener) this._mobileMQ.addEventListener('change', onLayout);
        else this._mobileMQ.addListener(onLayout);
        this._applyMobileLayout();
        this._bindBoardZoom();
        
        // 버튼 → PeerGame이 걸어 둔 onCommand('roll' | 'end' | 'build' | 'skip')
        // (내 차례일 때만 onCommand가 있고, 다른 사람 차례에는 버튼이 숨겨져 있음)
        this.onCommand = null;
        const bindCommand = (id, cmd) => {
            document.getElementById(id).addEventListener('click', () => {
                if (!this.onCommand) return;
                window.audioManager.playSFX('generic');
                this.disableControls();
                // 분배 '패스'처럼 버튼으로 끝나는 칸 선택도 강조 표시·클릭 처리를 남기지 않게
                this._endBoardSelection();
                const fn = this.onCommand;
                fn(cmd);
            });
        };
        bindCommand('btn-roll-dice', 'roll');
        bindCommand('btn-end-turn', 'end');
        bindCommand('btn-build-channels', 'build');
        bindCommand('btn-skip-draft', 'skip');

        this._boardClickHandler = null;

        // 화면 크기에 따라 보드가 다시 배치되므로 말 위치도 다시 계산
        window.addEventListener('resize', () => {
            if (this.game && this.game.players.length) this.updateTokens();
        });
        // 확대·아래 줄 높이 변화 등으로 보드 크기만 바뀔 때도
        if (window.ResizeObserver) {
            new ResizeObserver(() => {
                if (this.game && this.game.players.length) this.updateTokens();
            }).observe(this.boardEl);
        }
    }

    _applyMobileLayout() {
        const mobile = this._mobileMQ.matches;
        const turnBox = document.getElementById('turn-box');
        const controls = document.getElementById('controls');
        if (mobile) {
            const top = document.getElementById('game-top');
            top.insertBefore(turnBox, top.firstChild);
            document.getElementById('game-bottom').appendChild(controls);
        } else {
            document.getElementById('status-bar').insertBefore(turnBox, document.getElementById('player-info-container'));
            document.getElementById('center-panel').insertBefore(controls, this.logBox);
        }
        this._resetBoardView();
    }

    /** 보드 확대 (모바일). anchor: 확대 중심 {x, y}(보드 상자 기준 화면 좌표) — 없으면 가운데 */
    _setZoom(z, anchor) {
        const vp = this.viewportEl;
        if (!vp) return;
        const ax = anchor ? anchor.x : vp.clientWidth / 2;
        const ay = anchor ? anchor.y : vp.clientHeight / 2;
        const vr = vp.getBoundingClientRect();
        const br = this.boardEl.getBoundingClientRect();
        // 확대 중심이 보드의 어디(비율)인지 — 확대한 뒤 그 지점이 같은 자리에 오게 스크롤
        const fx = br.width ? (vr.left + ax - br.left) / br.width : 0.5;
        const fy = br.height ? (vr.top + ay - br.top) / br.height : 0.5;
        this._applyZoom(z);
        const nb = this.boardEl.getBoundingClientRect();
        vp.scrollLeft += (nb.left + fx * nb.width) - (vr.left + ax);
        vp.scrollTop += (nb.top + fy * nb.height) - (vr.top + ay);
    }

    /** 배율 1, 보드 가운데가 보이게 */
    _resetBoardView() {
        const vp = this.viewportEl;
        if (!vp) return;
        this._applyZoom(1);
        vp.scrollLeft = (vp.scrollWidth - vp.clientWidth) / 2;
        vp.scrollTop = (vp.scrollHeight - vp.clientHeight) / 2;
    }

    /** 말이 움직인 칸이 화면 밖이면 보이게 옮김 (모바일, 방금 직접 보드를 만졌으면 그대로) */
    _followCell(cell) {
        const vp = this.viewportEl;
        if (!vp || !this._mobileMQ.matches) return;
        if (performance.now() - (this._lastBoardTouch || 0) < 2500) return;
        const vr = vp.getBoundingClientRect(), cr = cell.getBoundingClientRect();
        const padX = Math.min(cr.width * 0.5 + 8, vr.width / 4), padY = Math.min(cr.height * 0.5 + 8, vr.height / 4);
        let dx = 0, dy = 0;
        if (cr.left < vr.left + padX) dx = cr.left - vr.left - padX;
        else if (cr.right > vr.right - padX) dx = cr.right - vr.right + padX;
        if (cr.top < vr.top + padY) dy = cr.top - vr.top - padY;
        else if (cr.bottom > vr.bottom - padY) dy = cr.bottom - vr.bottom + padY;
        if (dx || dy) vp.scrollBy({ left: dx, top: dy, behavior: 'smooth' });
    }

    /** 가장 작은 배율: 보드 전체가 화면에 들어가는 크기
        (배율 1 = 높이에 맞춘 정사각형이라, 세로 화면에서는 폭에 맞추려면 1보다 작아야 함 — style.css #board) */
    _minZoom() {
        const vp = this.viewportEl;
        if (!vp || !vp.clientHeight) return 1;
        return Math.min(1, (vp.clientWidth - 8) / (vp.clientHeight - 8));
    }

    /** 확대 배율만 바꿈 (스크롤은 그대로) */
    _applyZoom(z) {
        const vp = this.viewportEl;
        const min = this._minZoom();
        z = Math.min(KkutuUI.MAX_ZOOM, Math.max(min, z));
        if (z < min * 1.04) z = min;   // 거의 다 줄였으면 딱 맞게
        this._zoom = z;
        vp.style.setProperty('--zoom', z);
        // 칸이 충분히 크면(폭 76px 이상) 원래 이름 — 세로·가로 화면의 기본 칸 크기가 달라서 배율 대신 실제 크기로
        vp.classList.toggle('zoomed', this.boardEl.offsetWidth / 11 >= 76);
        // 말이 확대를 따라 미끄러지지 않게
        this.tokensContainer.classList.add('no-anim');
        clearTimeout(this._zoomAnimTimer);
        this._zoomAnimTimer = setTimeout(() => this.tokensContainer.classList.remove('no-anim'), 250);
        this._hideCellTooltip();
        this._tooltipCellIdx = null;
    }

    /**
     * 모바일 보드 조작: 한 손가락(또는 마우스)으로 끌기 = 이동(놓으면 조금 더 미끄러짐),
     * 두 손가락 벌리기·오므리기 = 확대·축소, +/− 버튼, Ctrl+휠(노트북 터치패드 핀치)
     * 브라우저 기본 스크롤·확대는 끄고(touch-action: none) 직접 처리 — 기기마다 다르게 동작하지 않게.
     * 짧게 누르기(탭)는 그대로 click이 되어 칸 정보·칸 선택에 쓰임.
     */
    _bindBoardZoom() {
        const vp = this.viewportEl;
        const wrap = document.getElementById('board-wrap');
        if (!vp || !wrap) return;
        document.querySelectorAll('#board-zoom button[data-zoom]').forEach(b => {
            b.addEventListener('click', () => this._setZoom(this._zoom * (b.dataset.zoom === 'in' ? 1.4 : 1 / 1.4)));
        });

        const SLOP = 8;                 // 이만큼 움직이면 탭이 아니라 끌기
        const pts = new Map();          // pointerId → {x, y}
        let mode = null;                // null(탭일 수도) | 'pan' | 'pinch'
        let pan = null, pinch = null, frame = 0, glide = 0;
        let vel = { x: 0, y: 0 }, last = null;
        let blockClickUntil = 0;
        const on = () => this._mobileMQ.matches;
        const rel = (p) => { const r = vp.getBoundingClientRect(); return { x: p.x - r.left, y: p.y - r.top }; };
        const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; };

        const startPan = (p, t) => {
            pan = { x: p.x, y: p.y, sl: vp.scrollLeft, st: vp.scrollTop };
            last = { x: p.x, y: p.y, t };
            vel = { x: 0, y: 0 };
        };
        const startPinch = () => {
            const { d, m } = two();
            const wr = wrap.getBoundingClientRect(), br = this.boardEl.getBoundingClientRect();
            pinch = {
                d, m, z: this._zoom, s: 1, cur: m, min: this._minZoom(),
                // 손가락 가운데가 보드의 어디(비율)인지 → 끝날 때 그 지점을 손가락 아래로
                fx: (m.x - br.left) / br.width, fy: (m.y - br.top) / br.height
            };
            // 움직이는 동안은 transform으로만 키움(빠름), 손을 떼면 실제 크기로 바꿈(글씨가 선명하고 이름도 바뀜)
            wrap.style.transformOrigin = `${m.x - wr.left}px ${m.y - wr.top}px`;
            mode = 'pinch';
            this._hideCellTooltip();
        };
        const drawPinch = () => {
            frame = 0;
            const { m, s } = pinch;
            wrap.style.transform = `translate(${m.x - pinch.m.x}px, ${m.y - pinch.m.y}px) scale(${s})`;
        };
        const endPinch = () => {
            cancelAnimationFrame(frame);
            frame = 0;
            wrap.style.transform = '';
            wrap.style.transformOrigin = '';
            const vr = vp.getBoundingClientRect();
            this._applyZoom(pinch.z * pinch.s);
            const nb = this.boardEl.getBoundingClientRect();
            vp.scrollLeft += (nb.left + pinch.fx * nb.width) - pinch.cur.x;
            vp.scrollTop += (nb.top + pinch.fy * nb.height) - pinch.cur.y;
            pinch = null;
        };
        const stopGlide = () => { cancelAnimationFrame(glide); glide = 0; };
        const startGlide = () => {
            let v = { x: vel.x, y: vel.y }, prev = performance.now();
            const step = (now) => {
                const dt = Math.min(32, now - prev);
                prev = now;
                vp.scrollLeft -= v.x * dt;
                vp.scrollTop -= v.y * dt;
                const k = Math.pow(0.94, dt / 16);
                v = { x: v.x * k, y: v.y * k };
                glide = Math.hypot(v.x, v.y) > 0.02 ? requestAnimationFrame(step) : 0;
            };
            if (Math.hypot(v.x, v.y) > 0.1) glide = requestAnimationFrame(step);
        };

        vp.addEventListener('pointerdown', (e) => {
            if (!on() || (e.pointerType === 'mouse' && e.button !== 0)) return;
            stopGlide();
            this._lastBoardTouch = performance.now();
            pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pts.size === 1) {
                mode = null;
                startPan(pts.get(e.pointerId), e.timeStamp);
            } else if (pts.size === 2) {
                if (mode !== 'pinch') startPinch();
                for (const id of pts.keys()) { try { vp.setPointerCapture(id); } catch (err) { } }
            }
        });

        vp.addEventListener('pointermove', (e) => {
            if (!pts.has(e.pointerId)) return;
            const p = { x: e.clientX, y: e.clientY };
            pts.set(e.pointerId, p);
            this._lastBoardTouch = performance.now();
            if (mode === 'pinch' && pts.size >= 2) {
                const { d, m } = two();
                const z = Math.min(KkutuUI.MAX_ZOOM, Math.max(pinch.min, pinch.z * d / pinch.d));
                pinch.s = z / pinch.z;
                pinch.cur = m;
                if (!frame) frame = requestAnimationFrame(drawPinch);
                return;
            }
            if (pts.size !== 1 || !pan) return;
            const dx = p.x - pan.x, dy = p.y - pan.y;
            if (mode !== 'pan') {
                if (Math.hypot(dx, dy) < SLOP) return;   // 아직은 탭
                mode = 'pan';
                try { vp.setPointerCapture(e.pointerId); } catch (err) { }
                this._hideCellTooltip();
            }
            vp.scrollLeft = pan.sl - dx;
            vp.scrollTop = pan.st - dy;
            const dt = e.timeStamp - last.t;
            if (dt > 0) vel = { x: (p.x - last.x) / dt, y: (p.y - last.y) / dt };
            last = { x: p.x, y: p.y, t: e.timeStamp };
        });

        const up = (e) => {
            if (!pts.has(e.pointerId)) return;
            pts.delete(e.pointerId);
            if (mode === 'pinch') {
                if (pts.size < 2) {
                    endPinch();
                    blockClickUntil = performance.now() + 350;
                    // 한 손가락이 남아 있으면 이어서 끌기
                    if (pts.size === 1) { mode = 'pan'; startPan([...pts.values()][0], e.timeStamp); }
                    else mode = null;
                }
                return;
            }
            if (pts.size === 0) {
                if (mode === 'pan') {
                    blockClickUntil = performance.now() + 350;
                    // 손을 멈췄다가 떼면 미끄러지지 않게
                    if (e.timeStamp - last.t < 80) startGlide();
                }
                mode = null;
                pan = null;
            }
        };
        vp.addEventListener('pointerup', up);
        vp.addEventListener('pointercancel', up);

        // 끌기·확대 직후의 click은 칸 선택·칸 정보로 이어지지 않게
        vp.addEventListener('click', (e) => {
            if (performance.now() < blockClickUntil) { e.stopPropagation(); e.preventDefault(); }
        }, true);

        // iOS 사파리: 화면 전체 확대 막기
        vp.addEventListener('gesturestart', (e) => e.preventDefault());

        // 휠: 이동, Ctrl+휠(터치패드 핀치): 확대
        vp.addEventListener('wheel', (e) => {
            if (!on()) return;
            e.preventDefault();
            this._lastBoardTouch = performance.now();
            if (e.ctrlKey) this._setZoom(this._zoom * Math.exp(-e.deltaY * 0.01), rel({ x: e.clientX, y: e.clientY }));
            else { vp.scrollLeft += e.deltaX; vp.scrollTop += e.deltaY; }
        }, { passive: false });

        // 보드를 옮기면 칸 정보 창은 닫기 (화면에 고정된 창이라 칸과 어긋남)
        vp.addEventListener('scroll', () => this._hideCellTooltip(), { passive: true });
    }

    _setBoardClickHandler(handler) {
        if (this._boardClickHandler) {
            this.boardEl.removeEventListener('click', this._boardClickHandler);
        }
        this._boardClickHandler = handler;
        this.boardEl.addEventListener('click', handler);
    }

    _removeBoardClickHandler() {
        if (this._boardClickHandler) {
            this.boardEl.removeEventListener('click', this._boardClickHandler);
            this._boardClickHandler = null;
        }
    }

    startGame() {
        // PeerGame이 게임을 만든 직후(또는 다시 계산할 때) 호출
        // <html data-map>: 맵마다 게임 화면 모양이 다름 (maps.css — 프리서버 맵은 칸·패널이 기본 모양이고 바탕만 꾸밈)
        document.documentElement.setAttribute('data-map', this.game.map);
        this.cancelInteraction();
        this.logBox.innerHTML = '';
        this.tokensContainer.innerHTML = '';
        this.buildBoardDOM();
        this._resetBoardView();
        if (this._ruleDisplayTimer) clearTimeout(this._ruleDisplayTimer);
        this._ruleDisplayTimer = null;
        this._showCurrentRules();
    }

    /** 진행 중인 선택(모달·보드 클릭·버튼)을 모두 닫는다 — 시간 초과/다시 계산/나가기 */
    cancelInteraction() {
        this.onCommand = null;
        this.disableControls();
        this._endBoardSelection();
        if (this.modalOverlay) this.modalOverlay.style.display = 'none';
    }

    /** 보드 칸 선택(해킹·우주여행·순간이동·분배)을 끝낸다: 클릭 처리, 강조 표시, 안내 배너를 함께 치운다 */
    _endBoardSelection() {
        this._removeBoardClickHandler();
        document.querySelectorAll('.cell.clickable').forEach(c => c.classList.remove('clickable'));
        const cancelBtn = document.getElementById('btn-cancel-selection');
        if (cancelBtn) cancelBtn.onclick = null;
        this.hideSelectionGuide();
    }

    /** 보드 클릭 안내 (취소 버튼 없음) */
    showSelectionGuide(title, message) {
        const guide = document.getElementById('selection-guide');
        if (!guide) return;
        document.getElementById('selection-guide-msg').innerText = `${title}: ${message}`;
        document.getElementById('btn-cancel-selection').style.display = 'none';
        guide.style.display = 'block';
    }

    hideSelectionGuide() {
        const guide = document.getElementById('selection-guide');
        if (guide) guide.style.display = 'none';
    }

    buildBoardDOM() {
        // 기존 중앙 패널을 빼놓았다가 나중에 다시 삽입
        const centerPanel = document.getElementById('center-panel');
        this.boardEl.innerHTML = '';
        this.boardEl.appendChild(centerPanel);

        this.game.board.forEach((cell, idx) => {
            const cellEl = document.createElement('div');
            cellEl.className = 'cell';
            cellEl.id = `cell-${idx}`;
            
            // Grid Position Calculation (11x11)
            let row, col, dirClass;
            if (idx >= 0 && idx <= 10) { row = 11; col = 11 - idx; dirClass = 'bottom-row'; }
            else if (idx >= 11 && idx <= 19) { col = 1; row = 11 - (idx - 10); dirClass = 'left-row'; }
            else if (idx >= 20 && idx <= 30) { row = 1; col = 1 + (idx - 20); dirClass = 'top-row'; }
            else { col = 11; row = 1 + (idx - 30); dirClass = 'right-row'; }
            
            cellEl.style.setProperty('--zo', row + col);   // 눕혀보기: 앞쪽(아래) 칸이 위에 그려지게
            cellEl.style.gridRow = row;
            cellEl.style.gridColumn = col;
            cellEl.classList.add(dirClass);

            if (cell.type !== 'SERVER') {
                cellEl.classList.add(`cell-type-${cell.type}`);
            }

            if(cell.group) cellEl.classList.add(`group-${cell.group}`);

            // Content
            // 이름: PC는 원래 이름, 모바일은 짧은 이름(크게 확대하면 원래 이름) — style.css가 골라 보여 줌
            // --nl/--nlf: 가장 긴 줄의 글자 폭, --nl1: 짧은 이름을 한 줄로 이었을 때(가로 폰) → 칸 폭에 맞는 글씨 크기
            // 줄바꿈: 띄어쓰기 → " <br>"(가로 폰에서 <br>을 숨기면 띄어쓰기만 남음), '|' → "<br>"(숨기면 붙음)
            // 장문 맵: 보드에는 줄임말(cell.boardName — PC는 '|'을 빼고 이어서, 모바일은 '|'에서 줄바꿈).
            //   줄임말은 보드에서만 — 기록·칸 정보·창은 cell.name(장문 전체)
            const boardFull = cell.boardName ? cell.boardName.replace(/\|/g, '') : cell.name;
            const short = cell.boardName || shortCellName(cell.name);
            const nl = cellLineWidth(short.split(/[ |]/));
            const nl1 = cellLineWidth([short.replace(/\|/g, '')]);
            const nlf = cellLineWidth(boardFull.split(/\s+/));
            const shortHtml = short.replace(/ /g, ' <br>').replace(/\|/g, '<br>');
            let innerHTML = `<div class="cell-name" style="--nl:${nl};--nl1:${nl1};--nlf:${nlf};--nll:${short.split(/[ |]/).length}"><span class="nm-full">${boardFull}</span><span class="nm-short">${shortHtml}</span></div>`;
            if (cell instanceof PropertyCell) {
                const { color, glow } = this._getPriceColor(cell.price);
                innerHTML += `<div class="cell-price" style="color:${color};text-shadow:0 1px 5px ${glow};">${this.moneyNum(cell.price, true)}<span class="price-unit">${this.moneyName}</span></div>`;
            }
            if (cell.type === 'FUND_RECV' || cell.type === 'FUND_PAY') {
                innerHTML += `<div class="cell-fund" id="fund-amount-${idx}">0 ${this.moneyName}</div>`;
            }
            // .cell-in: 눕혀보기에서 글씨를 똑바로 세우는 상자 (평소엔 display: contents라 영향 없음)
            // 채널은 그 밖에 둠 — 눕혀보기에서 마름모 칸의 변을 따라 놓아야 해서
            cellEl.innerHTML = `<div class="cell-in">${innerHTML}</div><div class="cell-channels" id="channels-${idx}"></div>`;

            if (cell instanceof PropertyCell) {
                if (this._isTouchDevice) {
                    // 모바일: 탭으로 토글 (click이라 보드를 끌어서 옮길 때는 안 뜸)
                    cellEl.dataset.prop = '1';
                    cellEl.addEventListener('click', () => {
                        // 칸 선택 중(이동·분배 등)에는 탭 = 선택이므로 정보창을 띄우지 않음
                        if (cellEl.classList.contains('clickable')) return;
                        if (this._tooltipCellIdx === idx) {
                            // 같은 칸 재탭 → 닫기
                            this._hideCellTooltip();
                            this._tooltipCellIdx = null;
                        } else {
                            this._showCellTooltip(this.game.board[idx], cellEl);
                            this._tooltipCellIdx = idx;
                        }
                    });
                } else {
                    // 데스크톱: 호버
                    cellEl.addEventListener('mouseenter', () => this._showCellTooltip(this.game.board[idx], cellEl));
                    cellEl.addEventListener('mouseleave', () => this._hideCellTooltip());
                }
            }

            this.boardEl.appendChild(cellEl);
        });
        if (window.applyIsoLayout) window.applyIsoLayout();
    }

    updateBoard() {
        this.game.board.forEach((cell, idx) => {
            const cellEl = document.getElementById(`cell-${idx}`);
            // 소유권 배경색
            cellEl.className = cellEl.className.replace(/owner-p\d/g, '').trim();
            if (cell.owner) {
                cellEl.classList.add(`owner-p${cell.owner.id}`);
            }

            // 통행료 배수 아우라 (보간 색상)
            cellEl.classList.remove('has-aura');
            cellEl.style.removeProperty('--aura-color');
            cellEl.style.removeProperty('--aura-duration');
            if (cell instanceof PropertyCell) {
                const m = cell.tollMultiplier || 1.0;
                const color = this._getAuraColor(m);
                if (color) {
                    cellEl.style.setProperty('--aura-color', color);
                    cellEl.style.setProperty('--aura-duration', m > 1.0 ? '2s' : '3s');
                    cellEl.classList.add('has-aura');
                }
            }

            // 채널 렌더링
            const chContainer = document.getElementById(`channels-${idx}`);
            if (chContainer && cell instanceof ServerCell) {
                chContainer.innerHTML = '';
                const ownerColorClass = cell.owner ? `shape-owner-p${cell.owner.id}` : '';
                for(let i=0; i<cell.channels.potato; i++) chContainer.innerHTML += `<div class="shape shape-potato ${ownerColorClass}"></div>`;
                for(let i=0; i<cell.channels.naengi; i++) chContainer.innerHTML += `<div class="shape shape-naengi ${ownerColorClass}"></div>`;
                for(let i=0; i<cell.channels.darae; i++) chContainer.innerHTML += `<div class="shape shape-darae ${ownerColorClass}"></div>`;
            }

            // 기금 표시 업데이트
            const fundEl = document.getElementById(`fund-amount-${idx}`);
            if (fundEl) {
                fundEl.innerText = `${this.moneyNum(this.game.fundAmount)} ${this.moneyName}`;
            }
        });
    }

    updateTokens() {
        const base = this.tokensContainer.getBoundingClientRect();
        let movedTo = null;   // 이번에 자리를 옮긴 말의 칸 (모바일에서 화면 밖이면 따라감)
        this.game.players.forEach(p => {
            if (p.isBankrupt) {
                const existing = document.getElementById(`token-p${p.id}`);
                if (existing) existing.remove();
                return;
            }
            const targetCell = document.getElementById(`cell-${p.position}`);
            if(!targetCell) return;
            const rect = targetCell.getBoundingClientRect();
            
            let token = document.getElementById(`token-p${p.id}`);
            const isNew = !token;
            if (!isNew && token.dataset.pos !== String(p.position)) movedTo = targetCell;
            if (isNew) {
                token = document.createElement('div');
                token.id = `token-p${p.id}`;
                token.className = `player-token token-p${p.id}`;
                token.setAttribute('data-name', p.name);
                // 처음 놓을 때는 미끄러지지 않게 (안 그러면 화면 왼쪽 위에서 날아옴)
                token.style.transition = 'none';
                this.tokensContainer.appendChild(token);
            }
            
            // 9분할(중앙 제외) 배치 — 5인 이상에서도 겹치지 않게
            // 배치도 (p.id % 8):
            //  0(좌상)  4(상중)  2(우상)
            //  6(중좌)  [ X ]    7(중우)
            //  3(좌하)  5(하중)  1(우하)
            // 보드는 고정 px — 말 크기·여백도 고정값
            const tokenSize = token.offsetWidth || 18;
            const margin = tokenSize < 16 ? 1 : 3;   // 모바일(작은 말): 좁은 칸에 9자리가 들어가게
            const cx = (rect.width  - tokenSize) / 2;
            const cy = (rect.height - tokenSize) / 2;
            const rx = rect.width  - tokenSize - margin;
            const by = rect.height - tokenSize - margin;
            const offsets = [
                { x: margin, y: margin  },  // 0: 좌상
                { x: rx,     y: by      },  // 1: 우하
                { x: rx,     y: margin  },  // 2: 우상
                { x: margin, y: by      },  // 3: 좌하
                { x: cx,     y: margin  },  // 4: 상중
                { x: cx,     y: by      },  // 5: 하중
                { x: margin, y: cy      },  // 6: 중좌
                { x: rx,     y: cy      },  // 7: 중우
            ];
            let { x: offsetX, y: offsetY } = offsets[p.id % 8];
            if (window.isIsoActive && window.isIsoActive()) {
                // 눕혀보기: 칸은 45° 돌린 정사각형을 세로로 반 누른 마름모 (style.css: scaleY(.5) rotate(45deg))
                // 평소 보드와 같은 9칸 배치를 칸 좌표(u, v: -0.5~0.5)로 잡고, 마름모 꼭짓점·중심 기준으로 옮김
                //  칸의 왼쪽 위 = 위 꼭짓점, 오른쪽 위 = 오른쪽 꼭짓점, 오른쪽 아래 = 아래 꼭짓점, 왼쪽 아래 = 왼쪽 꼭짓점
                const grid9 = [[-1, -1], [1, 1], [1, -1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]][p.id % 8];
                const k = 0.3;                                    // 중심에서 꼭짓점·변 가운데까지의 60%
                const u = grid9[0] * k, v = grid9[1] * k;
                const sx = (u - v) * rect.width / 2;              // (-.5,-.5)→위 꼭짓점, (.5,-.5)→오른쪽 꼭짓점
                const sy = (u + v) * rect.height / 2;
                offsetX = rect.width / 2 + sx - tokenSize / 2;    // 말 밑동이 그 자리에 서게
                offsetY = rect.height / 2 + sy - tokenSize * 0.85;
                token.style.zIndex = String(30 + Math.round(rect.top + rect.height / 2 + sy));   // 앞(아래) 말이 위에
            } else {
                token.style.zIndex = '';
            }
            
            // #tokens-container(보드 옆, absolute) 기준 좌표 — 보드를 확대·이동해도 같이 움직임
            token.style.transform = `translate(${rect.left - base.left + offsetX}px, ${rect.top - base.top + offsetY}px)`;
            token.dataset.pos = p.position;
            if (isNew) {
                void token.offsetWidth;          // 위치를 먼저 확정하고
                token.style.transition = '';     // 그다음부터는 CSS의 이동 애니메이션 사용
            }
        });
        if (movedTo) this._followCell(movedTo);
    }

    playBGM(name) {
        if (window.audioManager) window.audioManager.playBGM(name);
    }

    stopBGM() {
        if (window.audioManager) window.audioManager.stopBGM();
    }

    animateMoney(player, amount, type) {
        const container = document.getElementById('player-info-container');
        if(!container) return;
        const box = container.querySelector(`[data-player-id="${player.id}"]`);
        if(!box) return;
        const rect = box.getBoundingClientRect();
        
        const floating = document.createElement('div');
        floating.className = `floating-money ${type === 'plus' ? 'money-plus' : 'money-minus'}`;
        floating.innerText = type === 'plus' ? `+${amount}` : `-${amount}`;
        floating.style.left = (rect.left + rect.width / 2) + 'px';
        floating.style.top = rect.top + 'px';
        
        document.body.appendChild(floating);
        setTimeout(() => {
            if(floating.parentNode) floating.remove();
        }, 1200);
    }

    updateStatus() {
        const cp = this.game.players[this.game.currentPlayerIndex];
        const turnText = document.getElementById('current-turn-text');
        if (turnText && cp) {
            const mine = typeof window.isMyPlayer === 'function' && window.isMyPlayer(cp);
            turnText.innerHTML = `<span class="turn-name">${nameWithTag(cp.name)}</span> 턴${mine ? ' (나)' : ''}`;
            turnText.style.color = getPlayerColor(cp);
            // 차례 카드 바탕도 그 플레이어 색으로 (style.css #turn-box)
            document.getElementById('turn-box').style.setProperty('--pc', getPlayerColor(cp));
        }

        const container = document.getElementById('player-info-container');
        container.innerHTML = '';
        
        const alivePlayers = [];
        const bankruptPlayers = [];
        
        const pCount = this.game.players.length;
        for (let i = 0; i < pCount; i++) {
            const p = this.game.players[(this.game.currentPlayerIndex + i) % pCount];
            if (p.isBankrupt) {
                bankruptPlayers.push(p);
            } else {
                alivePlayers.push(p);
            }
        }
        
        const arrangedPlayers = [...alivePlayers, ...bankruptPlayers];

        const effectsEl = document.getElementById('active-effects');
        if (effectsEl && this.game) {
            let html = '';
            if (this.game.globalDoubleToll > 0) {
                const mult = Math.pow(2, this.game.globalDoubleToll);
                html += `<div class="effect-badge effect-double">${this.game.cardName('doubleDown')} 다음 통행료 ×${mult}${this.game.globalDoubleToll > 1 ? ` (${this.game.globalDoubleToll}회 중첩)` : ''}</div>`;
            }
            if (this.game.hotTimeTurns > 0) {
                html += `<div class="effect-badge effect-hot">${this.game.cardName('hotTime')} 진행 중! 통행료 2배 (남은 ${this.game.hotTimeTurns}바퀴)</div>`;
            }
            if (this.game.timeLimit || this.game.turnLimit) html += '<div class="effect-badge effect-limit" id="limit-badge"></div>';
            effectsEl.innerHTML = html;
            this.updateLimitBadge();
        }

        arrangedPlayers.forEach(p => {
            const el = document.createElement('div');
            const mine = typeof window.isMyPlayer === 'function' && window.isMyPlayer(p);
            // 특수 아이템은 카드 테두리로 표시 (골든카드 금색, 무료 이용권 초록, 둘 다면 두 줄 — style.css .item-golden/.item-free)
            const items = [];
            if (p.inventory.goldenCard > 0) items.push(['item-golden', this.game.cardName('goldenCard')]);
            if (p.inventory.freePass > 0) items.push(['item-free', this.game.cardName('freePass')]);
            el.className = `player-info ${p === cp ? 'active' : ''} ${p.isBankrupt ? 'bankrupt' : ''} ${mine ? 'me' : ''} ${items.map(i => i[0]).join(' ')}`;
            el.dataset.playerId = p.id;
            el.style.setProperty('--pc', getPlayerColor(p));
            if (items.length) el.title = items.map(i => i[1]).join(', ') + ' 보유';

            el.innerHTML = `
                <strong>${nameWithTag(p.name)}${mine ? ' <em class="me-tag">나</em>' : ''}</strong><span>${this.moneyNum(p.money, true)} ${this.moneyName}</span>
            `;
            container.appendChild(el);
        });
        this.updateBoard();
    }

    /**
     * 시간·턴 제한 배지 (#limit-badge). 남은 시간은 client.js가 1초마다 다시 부른다.
     * 화면의 시계는 내 시계로 어림한 값이고, 마지막 바퀴는 모두가 같은 게임 시간(gameLogic.js gameClock)으로 정해진다.
     */
    updateLimitBadge() {
        const el = document.getElementById('limit-badge');
        const g = this.game;
        if (!el || !g) return;
        const parts = [];
        let urgent = false;
        if (g.finalLapFrom >= 0) {
            parts.push('시간 종료 · 마지막 바퀴');
            urgent = true;
        } else if (g.timeLimit) {
            const now = typeof window.marbleClockNow === 'function' ? window.marbleClockNow() : null;
            const played = g.clockBase < 0 ? 0 : (now === null ? g.playedSeconds() : Math.max(0, now - g.clockBase));
            const left = Math.ceil(g.timeLimit - played);
            if (left <= 0) {
                parts.push('시간 종료 · 다음 차례부터 마지막 바퀴');
                urgent = true;
            } else {
                parts.push(`남은 시간 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
                if (left <= 60) urgent = true;
            }
        }
        if (g.turnLimit) {
            const last = g.round >= g.turnLimit;
            parts.push(last ? `마지막 턴 (${g.turnLimit}/${g.turnLimit})` : `${g.round}/${g.turnLimit}턴`);
            if (last) urgent = true;
        }
        const text = parts.join(' · ');
        if (el.textContent !== text) el.textContent = text;
        el.classList.toggle('urgent', urgent);
    }

    log(msg) {
        return new Promise(resolve => {
            const p = document.createElement('div');
            p.innerText = msg;
            this.logBox.appendChild(p);
            this.logBox.scrollTop = this.logBox.scrollHeight;
            document.getElementById('system-msg').innerText = msg;

            if (this._ruleDisplayTimer) clearTimeout(this._ruleDisplayTimer);
            this._ruleDisplayTimer = setTimeout(() => this._showCurrentRules(), 7000);

            setTimeout(resolve, 500);
        });
    }

    _showCurrentRules() {
        const el = document.getElementById('system-msg');
        if (!el || !this.game) return;
        const rules = this.game.rules || {};
        const modeNames = { solo: '솔로', double: '더블', team: '팀전' };
        const parts = [`모드: ${modeNames[rules.gameMode] || '솔로'}`, `맵: ${(GAME_MAPS[rules.map] || GAME_MAPS.free).label}`];
        const active = [];
        if (rules.draft) active.push(`${this.domainWord} 분배`);
        if (rules.landBuyout) active.push('땅 인수');
        if (rules.lineMonopoly) active.push('라인 독점');
        if (rules.publicGoods) active.push('공공재');
        if (rules.beggarKing) active.push('거지왕');
        if (rules.serverShuffle) active.push('타일 섞기');
        if (rules.slightlyRandom) active.push('약간 랜덤');
        if (rules.timeLimit) active.push(`시간 ${rules.timeLimit}분`);
        if (rules.turnLimit) active.push(`${rules.turnLimit}턴`);
        parts.push(active.length > 0 ? `룰: ${active.join(', ')}` : '룰: 기본 설정');
        el.innerText = parts.join(' | ');
    }

    // Controls
    disableControls() {
        document.getElementById('btn-roll-dice').style.display = 'none';
        document.getElementById('btn-build-channels').style.display = 'none';
        document.getElementById('btn-end-turn').style.display = 'none';
        document.getElementById('btn-skip-draft').style.display = 'none';
    }
    hideControls() { this.disableControls(); }
    enableRollDice() {
        this.disableControls();
        document.getElementById('btn-roll-dice').style.display = 'inline-block';
        document.getElementById('btn-build-channels').style.display = 'inline-block';
    }
    enableEndTurn() {
        this.disableControls();
        document.getElementById('btn-end-turn').style.display = 'inline-block';
        document.getElementById('btn-build-channels').style.display = 'inline-block';
    }
    enableDraftMode(onClickCb) {
        this.disableControls();
        document.getElementById('btn-skip-draft').style.display = 'inline-block';

        const clickHandler = (e) => {
            const cellEl = e.target.closest('.cell');
            if(!cellEl) return;
            const idx = parseInt(cellEl.id.replace('cell-', ''));
            const cell = this.game.board[idx];
            if (cell instanceof ServerCell && !cell.owner) {
                window.audioManager.playSFX('generic');
                this._endBoardSelection();
                onClickCb(idx);
            }
        };

        this._setBoardClickHandler(clickHandler);
        document.querySelectorAll('.cell').forEach(c => {
            const idx = parseInt(c.id.replace('cell-', ''));
            const cell = this.game.board[idx];
            if (cell instanceof ServerCell && !cell.owner) {
                c.classList.add('clickable');
            }
        });
    }
    enableSpaceTravelSelection(cb) {
        this.disableControls();
        const isBlocked = (cell) => cell.type === 'JAIL' || cell.type === 'SPACE_TRAVEL' || cell.index === 39;
        const clickHandler = (e) => {
            const cellEl = e.target.closest('.cell');
            if(!cellEl) return;
            const idx = parseInt(cellEl.id.replace('cell-', ''));
            if (isBlocked(this.game.board[idx])) return;
            window.audioManager.playSFX('generic');
            this._endBoardSelection();
            cb(idx);
        };
        this._setBoardClickHandler(clickHandler);
        document.querySelectorAll('.cell').forEach(c => {
            const idx = parseInt(c.id.replace('cell-', ''));
            if (!isBlocked(this.game.board[idx])) c.classList.add('clickable');
        });
    }

    enableHackingSelection(validCells, cb) {
        this.disableControls();
        const validIdxSet = new Set(validCells.map(c => this.game.board.indexOf(c)));

        const clickHandler = (e) => {
            const cellEl = e.target.closest('.cell');
            if (!cellEl) return;
            const idx = parseInt(cellEl.id.replace('cell-', ''));
            if (!validIdxSet.has(idx)) return;
            window.audioManager.playSFX('generic');
            this._endBoardSelection();
            cb(idx);
        };

        this._setBoardClickHandler(clickHandler);
        document.querySelectorAll('.cell').forEach(c => {
            const idx = parseInt(c.id.replace('cell-', ''));
            if (validIdxSet.has(idx)) c.classList.add('clickable');
        });
    }

    // Modal Prompts
    showModal(title, bodyHtml, buttons) {
        return new Promise(resolve => {
            document.getElementById('modal-title').innerText = title;
            document.getElementById('modal-body').innerHTML = bodyHtml;
            const controls = document.getElementById('modal-controls');
            controls.innerHTML = '';
            
            buttons.forEach(btn => {
                const b = document.createElement('button');
                b.innerText = btn.text;
                b.className = btn.primary ? 'btn-primary' : 'btn-secondary';
                b.onclick = () => {
                    window.audioManager.playSFX('generic');
                    this.modalOverlay.style.display = 'none';
                    resolve(btn.value);
                };
                controls.appendChild(b);
            });
            
            this.modalOverlay.style.display = 'flex';
        });
    }

    // 돈 표시: 금액은 늘 핑으로 받고, 장문 맵이면 점으로 바꿔 보여 줌 (10핑 = 1점). 게임이 없으면 핑
    money(amount, sep) {
        return this.game ? this.game.money(amount, sep) : `${this.money(sep ? amount.toLocaleString() : amount)}`;
    }

    moneyNum(amount, sep) {
        return this.game ? this.game.moneyNum(amount, sep) : (sep ? amount.toLocaleString() : String(amount));
    }

    get moneyName() {
        return this.game ? this.game.moneyName : '핑';
    }

    // 실제 통행료와 같은 반올림 (장문 맵: 1점 = 10핑 단위)
    _roundMoney(amount) {
        return this.game ? this.game.roundMoney(amount) : amount;
    }

    // 구매·분배에서 땅을 부르는 말 (프리서버 맵: 도메인, 장문 맵: 단어, 끄투 게임모드 맵: 모드)
    // 관광지·이동수단은 맵마다 따로 정할 수 있어서 game.domainOf(cell)로 (끄투 게임모드 맵: 기술)
    get domainWord() {
        return this.game ? this.game.domain : '도메인';
    }

    alert(msg) {
        return this.showModal("알림", msg, [{text: "확인", primary: true, value: true}]);
    }

    // 팀원 파산 위기 지원 금액 입력 프롬프트
    promptTeammateSupport(bankruptPlayerName, shortfall, maxAmount) {
        return new Promise(resolve => {
            const inputId = 'teammate-support-input';
            const bodyHtml = `
                <div style="margin-bottom:12px;">
                    <strong style="color:#FF2A55;">${bankruptPlayerName}</strong>님이 통행료를 내지 못하고 있습니다.
                    <div style="margin-top:8px; font-size:13px; color:#94a3b8;">부족한 금액: <strong style="color:#FFD700;">${this.money(shortfall, true)}</strong></div>
                </div>
                <div style="margin-bottom:8px; font-size:14px;">얼마를 지원하시겠습니까? (0~${this.money(maxAmount, true)})</div>
                <input id="${inputId}" type="number" value="0" min="0" max="${this.moneyNum(maxAmount)}" step="${this.moneyNum(100)}"
                    style="width:100%; padding:10px; font-size:16px; border-radius:8px; border:1px solid rgba(255,255,255,0.2); background:rgba(0,0,0,0.3); color:#fff; box-sizing:border-box;">
                <div style="margin-top:6px; font-size:12px; color:#64748b;">내 잔액 기준 최대 ${this.money(maxAmount, true)}까지 가능</div>
            `;
            document.getElementById('modal-title').innerText = '팀원 긴급 지원';
            document.getElementById('modal-body').innerHTML = bodyHtml;
            const controls = document.getElementById('modal-controls');
            controls.innerHTML = '';

            const sendBtn = document.createElement('button');
            sendBtn.innerText = '지원하기';
            sendBtn.className = 'btn-primary';
            sendBtn.onclick = () => {
                // 입력은 화면 단위(장문 맵: 점) → 핑으로 바꿔서 돌려줌
                const typed = parseFloat(document.getElementById(inputId)?.value || 0);
                const val = Math.min(Math.max(0, this.game ? this.game.moneyFromInput(typed) : Math.floor(typed)), maxAmount);
                window.audioManager?.playSFX('generic');
                this.modalOverlay.style.display = 'none';
                resolve(isNaN(val) ? 0 : val);
            };
            const skipBtn = document.createElement('button');
            skipBtn.innerText = '지원 안 함';
            skipBtn.className = 'btn-secondary';
            skipBtn.onclick = () => {
                window.audioManager?.playSFX('generic');
                this.modalOverlay.style.display = 'none';
                resolve(0);
            };
            controls.appendChild(sendBtn);
            controls.appendChild(skipBtn);
            this.modalOverlay.style.display = 'flex';
        });
    }

    showDiceAnimation(dice1, dice2) {
        return new Promise(resolve => {
            const overlay = document.getElementById('dice-overlay');
            const d1El = document.getElementById('dice-1');
            const d2El = document.getElementById('dice-2');
            
            d1El.innerText = '?';
            d2El.innerText = '?';
            d1El.classList.remove('stop');
            d2El.classList.remove('stop');
            overlay.classList.add('show');
            
            setTimeout(() => {
                d1El.innerText = dice1;
                d2El.innerText = dice2;
                d1El.classList.add('stop');
                d2El.classList.add('stop');
                
                setTimeout(() => {
                    overlay.classList.remove('show');
                    resolve();
                }, 1000); // 1초 뒤 사라짐
            }, 500); // 0.5초 동안 굴러감
        });
    }

    promptOddEvenPrediction() {
        return new Promise(resolve => {
            const html = `<div>홀수일지 짝수일지 예측해 보세요.</div><hr>`;
            this.showModal("죽음의 이지선다", html, [
                {text: "홀수", primary: true, value: 'odd'},
                {text: "짝수", primary: true, value: 'even'}
            ]).then(res => {
                resolve(res);
            });
        });
    }

    // note가 있으면 승자 없는 결과(전원 파산 등): "승리!" 대신 제목만 보여준다
    // detail이 있으면 시간·턴 제한으로 끝난 결과: { title?, sub, ranks: [{ rank, name, money, color }] } (gameLogic.js declareLimitWinner)
    showWinner(winnerName, playerColor, note, detail) {
        const html = detail ? `
            <div style="text-align: center; padding: 20px 20px 12px;">
                <h2 style="color: ${playerColor}; margin-bottom: 10px;">${detail.title ? nameWithTag(detail.title) : `${nameWithTag(winnerName)} 승리!`}</h2>
                <p>${nameWithTag(detail.sub)}</p>
                <ol class="final-ranks">${detail.ranks.map(r => `
                    <li style="--pc: ${r.color}"><span class="final-rank">${r.rank}위</span><span class="final-name">${nameWithTag(r.name)}</span><span class="final-money">${nameWithTag(r.money)}</span></li>`).join('')}
                </ol>
            </div>
        ` : note ? `
            <div style="text-align: center; padding: 20px;">
                <h2 style="color: ${playerColor}; margin-bottom: 10px;">${winnerName}</h2>
                <p>${note}</p>
            </div>
        ` : `
            <div style="text-align: center; padding: 20px;">
                <h2 style="color: ${playerColor}; margin-bottom: 10px;">${winnerName} 승리!</h2>
                <p>축하합니다! 모든 경쟁자를 물리치고 최종 승자가 되었습니다.</p>
            </div>
        `;
        const done = this.showModal("게임 종료", html, [
            {text: "로비로 이동", primary: true, value: 'lobby'}
        ]);
        // 결과 창이 화면을 덮고 있어도 인사할 수 있게 채팅 버튼 (chat.js — 눌러도 창은 닫히지 않음)
        if (window.KkutuChat) {
            const chatBtn = document.createElement('button');
            chatBtn.type = 'button';
            chatBtn.className = 'btn-secondary chat-open';
            chatBtn.setAttribute('aria-haspopup', 'menu');
            chatBtn.setAttribute('aria-expanded', 'false');
            chatBtn.textContent = '채팅';
            const controls = document.getElementById('modal-controls');
            controls.insertBefore(chatBtn, controls.firstChild);
        }
        return done.then(res => {
            if (res === 'lobby') {
                if (typeof window.onReturnToLobby === 'function') {
                    window.onReturnToLobby();
                } else {
                    location.reload();
                }
            }
        });
    }

    confirm(msg) {
        return this.showModal("확인", msg, [
            {text: "예", primary: true, value: true},
            {text: "아니오", primary: false, value: false}
        ]);
    }

    async promptSelect(title, message, options, boardMode = false) {
        if (boardMode) {
            const indices = options.map(opt => parseInt(opt.value));
            return await this.selectFromBoard(indices, title, message, false);
        }

        let html = `<div>${message}</div><hr>`;
        html += `<select id="generic-select" style="width:100%; padding: 5px; margin-top: 10px;">`;
        options.forEach(opt => {
            html += `<option value="${opt.value}">${opt.label}</option>`;
        });
        html += `</select>`;
        return new Promise(resolve => {
            this.showModal(title, html, [
                {text: "선택", primary: true, value: 'select'}
            ]).then(res => {
                if (res === 'select') resolve(document.getElementById('generic-select').value);
                else resolve(options[0].value);
            });
        });
    }

    async selectFromBoard(indices, title, message, allowCancel = true) {
        return new Promise(resolve => {
            const guide = document.getElementById('selection-guide');
            const guideMsg = document.getElementById('selection-guide-msg');
            const cancelBtn = document.getElementById('btn-cancel-selection');

            guideMsg.innerText = `${title}: ${message}`;
            guide.style.display = 'block';
            cancelBtn.style.display = allowCancel ? 'inline-block' : 'none';

            const cleanup = () => this._endBoardSelection();

            const clickHandler = (e) => {
                const cellEl = e.target.closest('.cell');
                if (!cellEl) return;
                const idx = parseInt(cellEl.id.replace('cell-', ''));
                if (indices.includes(idx)) {
                    window.audioManager.playSFX('generic');
                    cleanup();
                    resolve(idx);
                }
            };

            cancelBtn.onclick = () => {
                cleanup();
                resolve('cancel');
            };

            // _setBoardClickHandler로 걸어야 시간 초과(cancelInteraction) 때 함께 떼어진다.
            // 직접 addEventListener로 걸면 핸들러가 남아, 나중에 그 칸을 누를 때 다른 선택의 강조·안내까지 지워 버린다.
            this._setBoardClickHandler(clickHandler);
            indices.forEach(idx => {
                const el = document.getElementById(`cell-${idx}`);
                if (el) el.classList.add('clickable');
            });
        });
    }

    showWildcard(playerName, cardName, cardDesc) {
        return this.alert(`${playerName}님이 와일드카드 '${cardName}'을(를) 뽑았습니다!<br><br><b>효과:</b> ${cardDesc}`);
    }

    async promptTollOrBuyout(player, cell, toll, buyoutCost, allowBuyout = true) {
        const canAffordBuyout = allowBuyout && player.money >= buyoutCost;
        const ownerName = cell.owner ? cell.owner.name : '은행';

        const buyoutPanel = allowBuyout ? `
                    <div style="flex:1; background:rgba(255,215,0,${canAffordBuyout ? '0.1' : '0.03'}); border-radius:10px; padding:12px; border:1px solid rgba(255,215,0,${canAffordBuyout ? '0.4' : '0.1'});">
                        <div style="font-size:12px; color:${canAffordBuyout ? '#FFD700' : '#64748b'}; margin-bottom:6px;">인수 (기본 통행료 ×2.5)</div>
                        <div style="font-size:20px; font-weight:bold; color:${canAffordBuyout ? '#FFD700' : '#475569'};">${this.money(buyoutCost)}</div>
                        <div style="font-size:11px; color:${canAffordBuyout ? '#94a3b8' : '#ef4444'}; margin-top:4px;">${canAffordBuyout ? '이 땅이 내 것이 됩니다!' : '잔액 부족'}</div>
                    </div>` : '';

        let html = `
            <div style="text-align:center; padding: 4px 0 8px;">
                <div style="font-size:15px; margin-bottom:12px; overflow-wrap:anywhere;"><strong>${ownerName}</strong>님의 <strong>'${cell.name}'</strong>에 도착!</div>
                <div style="display:flex; gap:12px; margin-bottom:12px;">
                    <div style="flex:1; background:rgba(255,255,255,0.05); border-radius:10px; padding:12px; border:1px solid rgba(255,255,255,0.1);">
                        <div style="font-size:12px; color:#94a3b8; margin-bottom:6px;">통행료 지불</div>
                        <div style="font-size:20px; font-weight:bold; color:#e2e8f0;">${this.money(toll)}</div>
                    </div>
                    ${buyoutPanel}
                </div>
                <div style="font-size:12px; color:#64748b;">현재 잔액: ${this.money(player.money)}</div>
            </div>
        `;

        const buttons = [];
        if (canAffordBuyout) {
            buttons.push({ text: `인수! (${this.money(buyoutCost)})`, primary: true, value: 'buyout' });
        }
        buttons.push({ text: `통행료 지불 (${this.money(toll)})`, primary: !canAffordBuyout, value: 'toll' });

        return await this.showModal("통행료 납부", html, buttons);
    }

    async promptItemUse(player, amount, isToll) {
        let options = [];
        if (isToll && player.inventory.freePass > 0) {
            options.push({ text: `${this.game.cardName('freePass')} 사용`, value: 'freePass', primary: true });
        }
        if (player.inventory.goldenCard > 0) {
            options.push({ text: `${this.game.cardName('goldenCard')} 사용`, value: 'goldenCard', primary: true });
        }
        
        if (options.length === 0) return 'none';
        
        options.push({ text: "사용 안 함", value: 'none', primary: false });
        
        return await this.showModal("방어 아이템 사용", `${this.money(amount)}을 지불해야 합니다. 아이템을 사용하시겠습니까?`, options);
    }

    // 설명은 kkutu.site 서버 파일에서: ../data/servers.js(serversData) → ../data/unknown.js(unknownKkutus)
    getServerDescription(serverName) {
        const normalize = s => String(s || '').replace(/\s+/g, '').toLowerCase();
        const target = normalize(serverName);
        // 9999년(준비 중) 제외하고 가장 최신
        const latest = list => list
            .filter(inst => inst.startYear !== 9999 && inst.description)
            .reduce((prev, curr) => (!prev || curr.startYear > prev.startYear) ? curr : prev, null);

        if (typeof serversData !== 'undefined') {
            // 1) 그룹 안 서버 이름과 같은 것 (예: 끄투클럽 그룹의 "스카이끄투")
            const byInstance = latest(serversData.flatMap(g => (g.instances || []).filter(inst => normalize(inst.name) === target)));
            if (byInstance) return byInstance.description;

            // 2) 이름이 포함되거나 포함하는 그룹 (예: "바로끄투" <-> "바로끄투 (구. 랜덤스튜디오)")
            const group = serversData.find(g => {
                const gName = normalize(g.name);
                return gName.includes(target) || target.includes(gName);
            });
            const byGroup = group && latest(group.instances || []);
            if (byGroup) return byGroup.description;
        }

        // 3) 알려지지 않은 서버 목록 (예: 휴산끄투)
        const unknown = (window.unknownKkutus || []).find(s => normalize(s.name) === target);
        return (unknown && unknown.description) || '';
    }

    /**
     * 게임모드 칸의 설명 (맵의 cellInfo가 'encyclopedia'일 때): 끄투 백과(../data/encyclopedia.js의 kkutuEncyclopedia.modes)에서.
     * 띄어쓰기를 빼고 백과 항목 제목 → 다른 이름 순으로 찾음 (예: "영어 단어대결" → 영어 단어 대결, "스피드퀴즈" → 한국어 스피드퀴즈).
     * 백과에 그 이름이 없으면 gameLogic.js 그 맵의 encyclopedia에 적은 항목 제목으로
     */
    getModeDescription(modeName) {
        const modes = window.kkutuEncyclopedia && window.kkutuEncyclopedia.modes;
        if (!modes) return '';
        const normalize = s => String(s || '').replace(/\s+/g, '');
        const titles = this._mapDef().encyclopedia || {};
        const target = normalize(titles[modeName] || modeName);
        const entry = modes.find(m => normalize(m.title) === target)
            || modes.find(m => (m.aliases || []).some(a => normalize(a.name) === target));
        return String((entry && entry.desc) || '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));   // 창·칸 정보에 HTML로 넣음
    }

    async promptPurchase(player, cell, isOwned) {
        if (!(cell instanceof ServerCell)) {
            const word = this.game ? this.game.domainOf(cell) : this.domainWord;   // 관광지·이동수단을 부르는 말 (맵마다)
            const buy = await this.confirm(`'${cell.name}' ${josa(word, '을', '를')} 구매하시겠습니까?\n가격: ${this.money(cell.price)}\n(내 잔액: ${this.money(player.money)})`);
            if (buy === false) {
                const reallyCancel = await this.confirm("구매를 취소하시겠습니까?");
                if (!reallyCancel) return await this.promptPurchase(player, cell, isOwned);
            }
            return { buy, darae: 0, naengi: 0, potato: 0 };
        }

        // 장문 맵(longNames)은 제목이 장문 전체(긴 글이라 작게, 아무 글자에서나 줄바꿈). 제목 아래 설명은 맵의 cellInfo
        // (프리서버 맵: 서버 소개, 끄투 게임모드 맵: 끄투 백과의 게임 모드 설명)
        const longMap = this._isLongMap();
        const desc = this._cellDescription(cell.name);
        const titleStyle = longMap ? 'font-size: 15px; line-height: 1.4; overflow-wrap: anywhere;' : 'font-size: 20px;';
        const descHtml = desc ? `<div style="font-size:12px; color:#cbd5e1; margin-bottom:10px; padding:10px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.05); border-radius:8px; overflow-wrap:anywhere;">${desc.replace(/\n/g, '<br>')}</div>` : '';

        const showModalLoop = async () => {
            const maxDarae = 3 - cell.channels.darae;
            const maxNaengi = 3 - cell.channels.naengi;
            const maxPotato = 2 - cell.channels.potato;

            let html = `
                <div style="background: linear-gradient(135deg, #6366f1, #a855f7); color: white; padding: 15px; border-radius: 16px 16px 0 0; margin: -25px -25px 15px -25px;">
                    <div style="${titleStyle} font-weight: bold;">${cell.name}</div>
                    <div style="font-size: 13px; opacity: 0.9; margin-top: 4px;">${this.game ? this.game.unit : '서버'} 상세 정보 및 채널 건설</div>
                </div>
            `;
            html += `<div>${descHtml}</div>`;
            html += `<div style="margin-bottom: 10px; font-weight: bold; color:#e2e8f0;">구매할 채널을 선택하세요. <span style="float:right; color:#00E5FF;">내 잔액: ${this.money(player.money)}</span></div><hr>`;
            if(!isOwned) html += `<div style="background:rgba(255, 215, 0, 0.15); border:1px solid rgba(255, 215, 0, 0.3); color:#e2e8f0; padding:10px; border-radius:8px; margin-bottom:10px;">${this.domainWord} 가격: <strong style="color:#FFD700; font-size:1.1em;">${this.money(cell.price)}</strong> (최초 구매 필수)</div><hr>`;
            
            // 실시간 합계 계산을 위한 글로벌 함수 등록
            window.updatePurchaseTotal = () => {
                const d = parseInt(document.getElementById('buy-darae')?.value) || 0;
                const n = parseInt(document.getElementById('buy-naengi')?.value) || 0;
                const p = parseInt(document.getElementById('buy-potato')?.value) || 0;
                const cost = (isOwned ? 0 : cell.price) + d*cell.prices.darae + n*cell.prices.naengi + p*cell.prices.potato;
                const el = document.getElementById('total-purchase-cost');
                if(el) el.innerText = this.moneyNum(cost, true);
                if(el) el.style.color = (cost > player.money) ? '#ef4444' : '#00E5FF';
            };

            html += `
                <div class="channel-buy-row">
                    <span>다래 (비용: ${this.money(cell.prices.darae)} / 통행료: +${this.money(cell.tolls.darae)})</span>
                    <input type="number" id="buy-darae" min="0" max="${maxDarae}" value="0" oninput="updatePurchaseTotal()">
                </div>
                <div class="channel-buy-row">
                    <span>냉이 (비용: ${this.money(cell.prices.naengi)} / 통행료: +${this.money(cell.tolls.naengi)})</span>
                    <input type="number" id="buy-naengi" min="0" max="${maxNaengi}" value="0" oninput="updatePurchaseTotal()">
                </div>
                <div class="channel-buy-row">
                    <span style="font-size: 0.9em;">감자 (비용: ${this.money(cell.prices.potato)} / 통행료: +${this.money(cell.tolls.potato1)}, 2개시 +${this.money(cell.tolls.potato2)})</span>
                    <input type="number" id="buy-potato" min="0" max="${maxPotato}" value="0" oninput="updatePurchaseTotal()">
                </div>
                <hr>
                <div style="text-align: right; font-size: 1.2em; font-weight: bold; color: #e2e8f0;">
                    총 비용: <span id="total-purchase-cost" style="color: #00E5FF;">${this.moneyNum(isOwned ? 0 : cell.price, true)}</span> ${this.moneyName}
                </div>
            `;

            const res = await this.showModal(isOwned ? "채널 추가 설치" : `${this.domainWord} 및 채널 구매`, html, [
                {text: "구매", primary: true, value: 'buy'},
                {text: "취소", primary: false, value: 'cancel'}
            ]);

            if(res === 'buy') {
                const darae = parseInt(document.getElementById('buy-darae').value) || 0;
                const naengi = parseInt(document.getElementById('buy-naengi').value) || 0;
                const potato = parseInt(document.getElementById('buy-potato').value) || 0;
                const totalCost = (isOwned ? 0 : cell.price) + darae*cell.prices.darae + naengi*cell.prices.naengi + potato*cell.prices.potato;
                
                if(totalCost > player.money) {
                    if (window.audioManager) window.audioManager.playVoice('notenoughmoney');
                    await this.alert("잔액이 부족합니다.");
                    return await showModalLoop();
                } else {
                    return {buy: true, darae, naengi, potato};
                }
            } else {
                const reallyCancel = await this.confirm("구매를 취소하시겠습니까?");
                if (reallyCancel) return {buy: false};
                else return await showModalLoop();
            }
        };

        return await showModalLoop();
    }

    async promptSelectServerToBuild(player, servers) {
        const unit = this.game ? this.game.unit : '서버';
        let html = `<div style="margin-bottom: 15px; color:#cbd5e1;">채널을 건설할 ${josa(unit, '을', '를')} 선택하세요.</div>`;
        html += `<div style="max-height: 300px; overflow-y: auto; padding-right: 5px;">`;
        
        servers.forEach((s, idx) => {
            html += `
                <div class="server-select-item" onclick="document.getElementById('server-radio-${idx}').click()" style="display: flex; align-items: center; gap: 12px; background: rgba(255,255,255,0.05); padding: 12px; border-radius: 10px; margin-bottom: 8px; cursor: pointer; border: 1px solid rgba(255,255,255,0.1); transition: all 0.2s;">
                    <input type="radio" name="server-choice" id="server-radio-${idx}" value="${idx}" ${idx === 0 ? 'checked' : ''} style="margin-top: 0;">
                    <div style="flex: 1;">
                        <div style="font-weight: bold; color: #fff; font-size: 14px; overflow-wrap: anywhere;">${s.name}</div>
                        <div style="font-size: 12px; color: #94a3b8; margin-top: 4px; display: flex; gap: 12px;">
                            <span>감자 ${s.channels.potato}/2</span>
                            <span>냉이 ${s.channels.naengi}/3</span>
                            <span>다래 ${s.channels.darae}/3</span>
                        </div>
                    </div>
                </div>
            `;
        });
        html += `</div>`;

        const res = await this.showModal(`채널 건설 ${unit} 선택`, html, [
            { text: "선택", primary: true, value: 'select' },
            { text: "취소", primary: false, value: 'cancel' }
        ]);

        if (res === 'select') {
            const selectedRadio = document.querySelector('input[name="server-choice"]:checked');
            return selectedRadio ? parseInt(selectedRadio.value) : 0;
        }
        return 'cancel';
    }

    async promptSpaceTravel(board, player) {
        const indices = [];
        for (let i = 0; i < board.length; i++) {
            if (i === player.position || i === 39) continue;
            indices.push(i);
        }
        return await this.selectFromBoard(indices, this.game ? this.game.spaceTravelName : '끄투 서버 목록', "이동할 칸을 선택하세요.");
    }

    /** 지금 맵의 정의 (gameLogic.js GAME_MAPS). 게임 전에는 프리서버 맵 */
    _mapDef() {
        return (this.game && GAME_MAPS[this.game.map]) || GAME_MAPS.free;
    }

    /** 칸 이름이 아주 긴 맵인지 (장문 맵 — 칸 이름이 긴 장문 전체라 창을 그에 맞게 꾸밈) */
    _isLongMap() {
        return !!this._mapDef().longNames;
    }

    /** 서버 칸 설명 — 맵의 cellInfo에 따라 kkutu.site 서버 소개('servers'), 끄투 백과('encyclopedia'),
     *  그 맵에 적은 설명('map': GAME_MAPS의 cellDesc), 없으면 '' */
    _cellDescription(name) {
        const def = this._mapDef();
        if (def.cellInfo === 'encyclopedia') return this.getModeDescription(name);
        if (def.cellInfo === 'servers') return this.getServerDescription(name);
        if (def.cellInfo === 'map') return (def.cellDesc && def.cellDesc[name]) || '';
        return '';
    }

    /**
     * 매각·양도 목록 한 줄. 장문 맵의 장문은 길어서 목록 상자에서 뒤가 잘리니,
     * 채널·금액을 앞에 두고 이름은 맨 뒤에: "[채널 매각] 다래 (+100점) 국가보위에관한특별조치법…"
     */
    _assetLabel(tag, cell, channel, price) {
        const amount = `(+${this.money(price)})`;
        if (this._isLongMap()) return `${tag} ${channel ? channel + ' ' : ''}${amount} ${cell.name}`;
        return `${tag} ${cell.name}${channel ? ' - ' + channel : ''} ${amount}`;
    }

    async promptDebtAction(player, debt, creditor = null, beggarKing = false) {
        while (true) {
            let html = `<div>지불해야 할 금액: <strong>${this.money(debt)}</strong><br>내 잔액: ${this.money(player.money)}<br>부족한 금액: <strong style="color:#ef4444;">${this.money(debt - player.money)}</strong></div><hr>`;
            html += `<div style="margin-bottom:6px;">매각하거나 양도할 자산을 선택하세요.</div>`;
            html += `<select id="debt-action-select" style="width:100%; padding: 5px; margin-top: 4px;">`;

            const debtOpts = [];
            player.properties.forEach((p, idx) => {
                if (p instanceof ServerCell) {
                    if (p.channels.darae > 0) debtOpts.push({ value: `sell_channel_${idx}_darae`, label: this._assetLabel('[채널 매각]', p, '다래', p.prices.darae), price: p.prices.darae, name: p.name, kind: 0 });
                    if (p.channels.naengi > 0) debtOpts.push({ value: `sell_channel_${idx}_naengi`, label: this._assetLabel('[채널 매각]', p, '냉이', p.prices.naengi), price: p.prices.naengi, name: p.name, kind: 0 });
                    if (p.channels.potato > 0) debtOpts.push({ value: `sell_channel_${idx}_potato`, label: this._assetLabel('[채널 매각]', p, '감자', p.prices.potato), price: p.prices.potato, name: p.name, kind: 0 });
                }
                const val = p.getTotalValue();
                debtOpts.push({ value: `sell_domain_${idx}`, label: this._assetLabel('[은행 매각]', p, null, val), price: val, name: p.name, kind: 0 });
                if (creditor) {
                    debtOpts.push({ value: `transfer_domain_${idx}`, label: this._assetLabel(`[${creditor.name}에게 양도]`, p, null, val), price: val, name: p.name, kind: 1 });
                }
            });
            debtOpts.sort((a, b) => {
                if (a.price !== b.price) return a.price - b.price;
                const nc = a.name.localeCompare(b.name, 'ko');
                if (nc !== 0) return nc;
                return a.kind - b.kind;
            });
            html += debtOpts.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
            html += `</select>`;

            const creditorName = creditor ? creditor.name : '은행';
            const debtButtons = [{text: "실행", primary: true, value: 'exec'}];
            if (!beggarKing) {
                debtButtons.push({text: "서렌 (항복)", primary: false, value: 'surrender'});
            }
            const result = await this.showModal("파산 위기! 자산 처분", html, debtButtons);

            if (result === 'surrender') {
                const confirmed = await this.confirm(
                    `정말 서렌더하시겠습니까?\n\n모든 재산이 ${creditorName}에게 양도(또는 매각)되고 파산합니다.\n이 작업은 되돌릴 수 없습니다.`
                );
                if (confirmed) return {action: 'surrender'};
                continue;
            }

            const val = document.getElementById('debt-action-select').value;
            const parts = val.split('_');
            if (parts[0] === 'sell' && parts[1] === 'channel') {
                return {action: 'sell_channel', cell: player.properties[parseInt(parts[2])], channelType: parts[3]};
            } else if (parts[0] === 'transfer' && parts[1] === 'domain') {
                return {action: 'transfer_domain', cell: player.properties[parseInt(parts[2])]};
            } else {
                return {action: 'sell_domain', cell: player.properties[parseInt(parts[2])]};
            }
        }
    }

    async promptSellAction(player, debt) {
        // 벌금 등 은행에 매각
        let html = `<div>지불해야 할 금액: ${this.money(debt)}<br>내 잔액: ${this.money(player.money)}<br>부족한 금액: ${this.money(debt - player.money)}</div><hr>`;
        html += `<select id="sell-action-select" style="width:100%; padding: 5px; margin-top: 10px;">`;
        const sellOpts = [];
        player.properties.forEach((p, idx) => {
            if (p instanceof ServerCell) {
                if (p.channels.darae > 0) sellOpts.push({ value: `sell_channel_${idx}_darae`, label: this._assetLabel('[채널 매각]', p, '다래', p.prices.darae), price: p.prices.darae, name: p.name });
                if (p.channels.naengi > 0) sellOpts.push({ value: `sell_channel_${idx}_naengi`, label: this._assetLabel('[채널 매각]', p, '냉이', p.prices.naengi), price: p.prices.naengi, name: p.name });
                if (p.channels.potato > 0) sellOpts.push({ value: `sell_channel_${idx}_potato`, label: this._assetLabel('[채널 매각]', p, '감자', p.prices.potato), price: p.prices.potato, name: p.name });
            }
            const sellVal = p.getTotalValue();
            sellOpts.push({ value: `sell_domain_${idx}`, label: this._assetLabel('[은행 매각]', p, null, sellVal), price: sellVal, name: p.name });
        });
        sellOpts.sort((a, b) => {
            if (a.price !== b.price) return a.price - b.price;
            return a.name.localeCompare(b.name, 'ko');
        });
        html += sellOpts.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
        html += `</select>`;

        return new Promise(resolve => {
            this.showModal("파산 위기! 은행에 매각", html, [{text: "매각", primary: true, value: 'exec'}]).then(() => {
                const val = document.getElementById('sell-action-select').value;
                const parts = val.split('_');
                if(parts[0] === 'sell' && parts[1] === 'channel') {
                    resolve({action: 'sell_channel', cell: player.properties[parseInt(parts[2])], channelType: parts[3]});
                } else {
                    resolve({action: 'sell_domain', cell: player.properties[parseInt(parts[2])]});
                }
            });
        });
    }

    _showCellTooltip(cell, cellEl) {
        const tooltip = document.getElementById('cell-tooltip');
        if (!tooltip) return;

        // 장문 맵: 제목은 보드의 줄임말 대신 장문 전체
        let content = `<div class="tt-name${this._isLongMap() && cell instanceof ServerCell ? ' tt-long' : ''}">${cell.name}</div>`;
        // 끄투 백과 설명을 쓰는 맵(끄투 게임모드 맵)·맵에 설명을 적은 맵(키우기 맵): 이름 아래에 그 설명. 서버 소개는 길어서 구매 창에만
        const modeDesc = ['encyclopedia', 'map'].includes(this._mapDef().cellInfo) && cell instanceof ServerCell ? this._cellDescription(cell.name) : '';
        if (modeDesc) content += `<div class="tt-desc">${modeDesc}</div>`;
        content += `<div class="tt-row tt-price"><span class="tt-label">구매가</span><span class="tt-value">${this.money(cell.price, true)}</span></div>`;

        // 글로벌 배율 계산
        let globalMult = 1.0;
        if (this.game) {
            if (this.game.globalDoubleToll > 0) globalMult *= Math.pow(2, this.game.globalDoubleToll);
            if (this.game.hotTimeTurns > 0) globalMult *= 2;
        }

        if (cell instanceof ServerCell) {
            const multiplier = cell.tollMultiplier || 1.0;
            const baseTollValue = this._roundMoney(cell.owner ? cell.calculateToll() : cell.baseToll);
            const currentToll = Math.round(baseTollValue * globalMult);
            const totalMult = multiplier * globalMult;
            const label = cell.owner ? `현재 통행료 (×${totalMult.toFixed(1)})` : '기본 통행료';
            content += `<div class="tt-row tt-toll"><span class="tt-label">${label}</span><span class="tt-value">${this.money(currentToll, true)}</span></div>`;
            if (cell.owner) {
                content += `<div class="tt-row tt-owner"><span class="tt-label">소유자</span><span class="tt-value">${cell.owner.name}</span></div>`;
            }
        } else if (cell instanceof PropertyCell) {
            const multiplier = cell.tollMultiplier || 1.0;
            const baseTollValue = this._roundMoney(Math.round(cell.baseToll * multiplier));
            const currentToll = Math.round(baseTollValue * globalMult);
            const totalMult = multiplier * globalMult;
            const label = totalMult !== 1.0
                ? `통행료 (×${totalMult.toFixed(1)})`
                : (cell.owner ? '현재 통행료' : '기본 통행료');
            content += `<div class="tt-row tt-toll"><span class="tt-label">${label}</span><span class="tt-value">${this.money(currentToll, true)}</span></div>`;
            if (cell.owner) {
                content += `<div class="tt-row tt-owner"><span class="tt-label">소유자</span><span class="tt-value">${cell.owner.name}</span></div>`;
            }
        }

        // 글로벌 배율 표시 (싱글플레이 방식)
        if (this.game) {
            if (this.game.globalDoubleToll > 0) {
                const multiplier = Math.pow(2, this.game.globalDoubleToll);
                content += `<div class="tt-double">${this.game.cardName('doubleDown')} 통행료 ×${multiplier}</div>`;
            }
            if (this.game.hotTimeTurns > 0) {
                content += `<div class="tt-hot">${this.game.cardName('hotTime')} 진행 중! 통행료 ×2</div>`;
            }
        }

        tooltip.innerHTML = content;

        const rect = cellEl.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const isTopHalf = rect.top < window.innerHeight / 2;

        tooltip.style.transform = isTopHalf ? 'none' : 'translateY(-100%)';
        tooltip.style.top = isTopHalf
            ? `${rect.bottom + 8}px`
            : `${rect.top - 8}px`;

        tooltip.classList.add('visible');

        // 칸 가운데에 맞추되 화면 밖으로 나가지 않게 (모바일에서 가장자리 칸)
        const w = tooltip.offsetWidth;
        const left = Math.min(Math.max(8, centerX - w / 2), window.innerWidth - w - 8);
        tooltip.style.left = `${Math.max(8, left)}px`;
    }

    _hideCellTooltip() {
        const tooltip = document.getElementById('cell-tooltip');
        if (tooltip) tooltip.classList.remove('visible');
    }

    _getAuraColor(m) {
        if (m === 1.0) return null;

        function lerp(a, b, t) {
            t = Math.max(0, Math.min(1, t));
            return [
                Math.round(a[0] + (b[0] - a[0]) * t),
                Math.round(a[1] + (b[1] - a[1]) * t),
                Math.round(a[2] + (b[2] - a[2]) * t),
            ];
        }

        let rgb;
        if (m > 1.0) {
            const skyBlue = [145, 255, 0];
            const green   = [0, 255, 162];
            const yellow  = [0, 150, 255];
            const red     = [0, 0, 255];

            if (m <= 1.1) {
                rgb = skyBlue;
            } else if (m <= 2.0) {
                rgb = lerp(skyBlue, green, (m - 1.1) / (2.0 - 1.1));
            } else if (m <= 4.0) {
                rgb = lerp(green, yellow, (m - 2.0) / (4.0 - 2.0));
            } else if (m <= 8.0) {
                rgb = lerp(yellow, red, (m - 4.0) / (8.0 - 4.0));
            } else {
                rgb = red;
            }
            return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.9)`;
        } else {
            const brightGray = [255, 255, 0];
            const nearBlack  = [255 , 0, 0];
            const t = Math.max(0, Math.min(1, m / 0.9));
            rgb = lerp(nearBlack, brightGray, t);
            return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.85)`;
        }
    }

    _getPriceColor(price) {
        if (price >= 4000) {
            return { color: '#f472b6', glow: 'rgba(244,114,182,0.45)' };
        }
        const t = Math.max(0, Math.min(1, (price - 500) / (3500 - 500)));
        const hue = Math.round(199 * (1 - t));
        return {
            color: `hsl(${hue},90%,62%)`,
            glow: `hsla(${hue},90%,62%,0.45)`
        };
    }
}

// KkutuUI는 client.js가 게임 화면에 들어갈 때 한 번 만든다 (PeerGame의 view)
