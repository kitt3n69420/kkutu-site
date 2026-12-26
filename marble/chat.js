// =============================================
// 간단 채팅 — 정해진 말만 골라서 보냄
//  관리자가 없어서 닉네임처럼 자유 입력은 없음. 네트워크로는 말 번호만 오감 (client.js)
//  - 채팅 버튼(.chat-open)을 누르면 말 목록이 뜨고, 하나 고르면 KkutuChat.onPick(번호)
//  - 말풍선은 플레이어 카드 옆에 잠깐 떴다가 사라짐. 카드가 다시 그려지거나 자리가 바뀌어도 따라감
// =============================================
(function (root) {
    'use strict';

    // 순서를 바꾸면 안 됨: 번호로 주고받으므로 새 말은 맨 뒤에만 추가
    const PRESETS = [
        '안녕하세요!',
        '좋아요!',
        '싫어요!',
        '여기로 와주세요!',
        '서로서로 도와요!',
        '앗싸!',
        '안 돼!',
        '잠깐만요!',
        '고마워요!',
        '미안해요!',
        '아잇 진짜!!',
        '잘했어요!',
        '도와주세요!',
        '제가 졌어요...',
        '어떻게 해요?',
        '수고하셨습니다!'
    ];

    const SHOW_MS = 3500;      // 말풍선이 떠 있는 시간
    const FADE_MS = 250;       // 사라지는 시간 (style.css .chat-bubble.out)
    const GAP = 10;            // 카드와 말풍선 사이
    const EDGE = 8;            // 화면 가장자리 여백

    let layer = null;
    let menu = null;
    let menuFor = null;        // 목록을 연 버튼
    const bubbles = new Map(); // 자리 이름 → { el, locate, until, scrollers }
    let raf = 0;

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    // ---------- 말 목록 ----------
    function buildMenu() {
        menu = document.createElement('div');
        menu.id = 'chat-menu';
        menu.setAttribute('role', 'menu');
        menu.setAttribute('aria-label', '채팅');
        menu.hidden = true;
        PRESETS.forEach((text, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'chat-item';
            b.setAttribute('role', 'menuitem');
            b.textContent = text;
            b.addEventListener('click', () => {
                closeMenu();
                if (typeof api.onPick === 'function') api.onPick(i);
            });
            menu.appendChild(b);
        });
        document.body.appendChild(menu);
    }

    function openMenu(btn) {
        if (!menu) buildMenu();
        if (menuFor && menuFor !== btn) menuFor.setAttribute('aria-expanded', 'false');
        menuFor = btn;
        btn.setAttribute('aria-expanded', 'true');
        menu.hidden = false;
        placeMenu();
        const first = menu.querySelector('.chat-item');
        if (first) first.focus({ preventScroll: true });
    }

    function closeMenu() {
        if (!menu || menu.hidden) return;
        menu.hidden = true;
        if (menuFor) menuFor.setAttribute('aria-expanded', 'false');
        menuFor = null;
    }

    // 버튼 아래(자리가 없으면 위)에, 버튼 왼쪽 끝에 맞춰서(넘치면 오른쪽 끝에 맞춰서) 화면 안에
    function placeMenu() {
        if (!menu || menu.hidden || !menuFor) return;
        const r = menuFor.getBoundingClientRect();
        if (!r.width && !r.height) { closeMenu(); return; }
        const vw = document.documentElement.clientWidth;
        const vh = window.innerHeight;
        const w = menu.offsetWidth;
        const h = menu.offsetHeight;
        let top = r.bottom + 6;
        if (top + h > vh - EDGE && r.top - 6 - h >= EDGE) top = r.top - 6 - h;
        let left = r.left;
        if (left + w > vw - EDGE) left = r.right - w;
        menu.style.left = clamp(left, EDGE, Math.max(EDGE, vw - w - EDGE)) + 'px';
        menu.style.top = clamp(top, EDGE, Math.max(EDGE, vh - h - EDGE)) + 'px';
    }

    // 채팅 버튼은 화면마다 따로 있어서(.chat-open) 문서 전체에서 받음
    document.addEventListener('click', (e) => {
        const btn = e.target.closest && e.target.closest('.chat-open');
        if (!btn) return;
        if (menuFor === btn && menu && !menu.hidden) closeMenu();
        else openMenu(btn);
    });
    // 바깥을 누르면 닫힘
    document.addEventListener('pointerdown', (e) => {
        if (!menu || menu.hidden) return;
        if (menu.contains(e.target) || (e.target.closest && e.target.closest('.chat-open'))) return;
        closeMenu();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && menu && !menu.hidden) {
            const btn = menuFor;
            closeMenu();
            if (btn) btn.focus({ preventScroll: true });
        }
    });
    window.addEventListener('resize', placeMenu);
    window.addEventListener('scroll', placeMenu, true);

    // ---------- 말풍선 ----------
    function ensureLayer() {
        if (layer && layer.isConnected) return layer;
        layer = document.createElement('div');
        layer.id = 'chat-layer';
        layer.setAttribute('aria-live', 'polite');
        document.body.appendChild(layer);
        return layer;
    }

    // 안쪽에서 스크롤되는 상자들 (접속자 목록 등) — 그 밖으로 나간 줄의 말풍선은 숨김
    function scrollParents(el) {
        const list = [];
        for (let p = el && el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
            const ov = getComputedStyle(p).overflowY;
            if (ov === 'auto' || ov === 'scroll') list.push(p);
        }
        return list;
    }

    /**
     * 요소의 화면 위치. text: 글자가 있는 부분만 (목록 줄처럼 폭이 꽉 찬 칸에서 이름 바로 옆에 띄우려고)
     * 숨은 화면이면 null
     */
    function rectOf(el, text) {
        if (!el || !el.isConnected) return null;
        const box = el.getBoundingClientRect();
        if (!box.width && !box.height) return null;
        if (!text) return box;
        const range = document.createRange();
        range.selectNodeContents(el);
        const t = range.getBoundingClientRect();
        if (!t.width) return box;
        const right = Math.min(t.right, box.right);   // 말줄임(…)으로 잘린 긴 이름
        return { left: t.left, right, top: t.top, bottom: t.bottom, width: right - t.left, height: t.height };
    }

    /**
     * 말풍선 띄우기
     * @param {string} key     자리 이름 — 같은 자리의 이전 말풍선은 새 것으로 바뀜
     * @param {() => Element|null} find  지금 그 자리의 요소 (카드가 다시 그려져도 찾을 수 있게 함수로)
     * @param {string} text
     * @param {object} [o]
     * @param {string} [o.who]    말한 사람 (한 카드를 둘이 쓰는 더블 모드)
     * @param {string} [o.color]  테두리 색 (플레이어 색)
     * @param {boolean} [o.text]  요소에서 글자 부분 옆에 띄움
     */
    function show(key, find, text, o = {}) {
        ensureLayer();
        const old = bubbles.get(key);
        if (old) old.el.remove();
        const el = document.createElement('div');
        el.className = 'chat-bubble';
        if (o.color) el.style.setProperty('--bc', o.color);
        if (o.who) {
            const who = document.createElement('span');
            who.className = 'chat-who';
            who.textContent = o.who;
            el.appendChild(who);
        }
        el.appendChild(document.createTextNode(text));
        layer.appendChild(el);
        const target = find();
        bubbles.set(key, {
            el, find, textOnly: !!o.text,
            until: Date.now() + SHOW_MS,
            scrollers: target ? scrollParents(target) : []
        });
        tick();
    }

    // 카드 오른쪽 → 자리가 없으면 왼쪽 → 둘 다 없으면 위 (꼬리는 카드 쪽)
    function place(b) {
        const target = b.find();
        const r = target && rectOf(target, b.textOnly);
        let hidden = !r;
        if (r) {
            for (const s of b.scrollers) {
                const sb = s.getBoundingClientRect();
                const mid = (r.top + r.bottom) / 2;
                if (mid < sb.top || mid > sb.bottom) { hidden = true; break; }
            }
        }
        b.el.classList.toggle('hidden', hidden);
        if (hidden) return;
        const vw = document.documentElement.clientWidth;
        const vh = window.innerHeight;
        const w = b.el.offsetWidth;
        const h = b.el.offsetHeight;
        const midY = (r.top + r.bottom) / 2;
        let side, x, y;
        if (r.right + GAP + w <= vw - EDGE) { side = 'right'; x = r.right + GAP; y = midY - h / 2; }
        else if (r.left - GAP - w >= EDGE) { side = 'left'; x = r.left - GAP - w; y = midY - h / 2; }
        else { side = 'top'; x = (r.left + r.right) / 2 - w / 2; y = r.top - GAP - h; }
        if (side === 'top' && y < EDGE) { side = 'bottom'; y = r.bottom + GAP; }
        x = clamp(x, EDGE, Math.max(EDGE, vw - w - EDGE));
        y = clamp(y, EDGE, Math.max(EDGE, vh - h - EDGE));
        if (b.side !== side) {
            b.el.classList.remove('side-' + b.side);
            b.el.classList.add('side-' + side);
            b.side = side;
        }
        // 위·아래에 뜰 때는 화면 끝에 밀려도 꼬리가 카드 가운데를 가리키게
        if (side === 'top' || side === 'bottom') {
            b.el.style.setProperty('--tail-x', clamp((r.left + r.right) / 2 - x, 14, w - 14) + 'px');
        }
        b.el.style.left = Math.round(x) + 'px';
        b.el.style.top = Math.round(y) + 'px';
    }

    function tick() {
        if (raf) return;
        const step = () => {
            raf = 0;
            const now = Date.now();
            for (const [key, b] of bubbles) {
                if (now >= b.until + FADE_MS) { b.el.remove(); bubbles.delete(key); continue; }
                if (now >= b.until) b.el.classList.add('out');
                place(b);
            }
            if (bubbles.size) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
    }

    // 화면이 바뀔 때 (로비 → 방 → 게임)
    function clear() {
        for (const b of bubbles.values()) b.el.remove();
        bubbles.clear();
        closeMenu();
    }

    const api = { PRESETS, show, clear, closeMenu, onPick: null };
    root.KkutuChat = api;
})(window);
