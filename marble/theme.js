// 설정 창 — kkutu.site와 같은 테마(다크/라이트)·디자인(오리지널/심플)
//  오리지널 = 싱글플레이어 스타일(다크 style.css / 라이트 light.css), 심플 = kkutu.site 심플(simple.css, 다크/라이트)
// 처음 그릴 때의 적용은 index.html <head>의 인라인 스크립트가 함 (깜빡임 방지).
// 저장 키도 kkutu.site와 같은 'theme' / 'design' → 같은 도메인에 올리면 설정이 그대로 이어짐.
(function () {
    const root = document.documentElement;
    const CHOICES = {
        'data-theme': { storageKey: 'theme', values: ['dark', 'light'] },
        'data-design': { storageKey: 'design', values: ['modern', 'classic'] },
        'data-iso': { storageKey: 'iso', values: ['on', 'off'] },
    };

    function markSegment(segment, value) {
        segment.querySelectorAll('button[data-value]').forEach(b => {
            b.setAttribute('aria-pressed', b.dataset.value === value ? 'true' : 'false');
        });
    }

    function bindSegment(segmentId, attr) {
        const segment = document.getElementById(segmentId);
        if (!segment) return;
        const { storageKey, values } = CHOICES[attr];
        markSegment(segment, root.getAttribute(attr));
        segment.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-value]');
            if (!btn || !values.includes(btn.dataset.value)) return;
            root.setAttribute(attr, btn.dataset.value);
            try { localStorage.setItem(storageKey, btn.dataset.value); } catch (_) { /* 저장 불가(사생활 보호 모드 등) */ }
            markSegment(segment, btn.dataset.value);
        });
    }

    function overlay() { return document.getElementById('settings-overlay'); }
    function isOpen() { const o = overlay(); return !!o && o.style.display !== 'none'; }

    function openSettingsDialog() {
        const o = overlay();
        if (!o) return;
        o.style.display = 'flex';
        o.querySelector('.settings-segment [aria-pressed="true"]')?.focus({ preventScroll: true });
    }

    // client.js가 게임 화면으로 넘어갈 때도 부름
    window.closeSettingsDialog = function () {
        const o = overlay();
        if (o) o.style.display = 'none';
    };

    // 보드 눕혀보기: 켜져 있고 데스크탑·가로 화면일 때만. 켜면 중앙 패널을 보드 밖으로 빼서 모서리에 배치
    const ISO_MQ = window.matchMedia('(min-width: 601px) and (min-height: 501px) and (orientation: landscape)');
    window.isIsoActive = () => root.getAttribute('data-iso') === 'on' && ISO_MQ.matches;
    window.applyIsoLayout = function () {
        const panel = document.getElementById('center-panel');
        const board = document.getElementById('board');
        const game = document.getElementById('game-container');
        if (!panel || !board || !game) return;
        const want = window.isIsoActive() ? game : board;
        if (panel.parentElement !== want) want.appendChild(panel);
        window.dispatchEvent(new Event('resize'));   // 말 위치 다시 계산
    };
    ISO_MQ.addEventListener('change', window.applyIsoLayout);

    document.addEventListener('DOMContentLoaded', () => {
        bindSegment('theme-segment', 'data-theme');
        bindSegment('design-segment', 'data-design');
        bindSegment('iso-segment', 'data-iso');
        document.getElementById('iso-segment')?.addEventListener('click', () => requestAnimationFrame(window.applyIsoLayout));

        // 음악 / 효과음 / 음성 켜기·끄기
        document.querySelectorAll('.settings-segment[data-sound]').forEach(seg => {
            const kind = seg.dataset.sound;
            const am = window.audioManager;
            markSegment(seg, am && !am.on[kind] ? 'off' : 'on');
            seg.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-value]');
                if (!btn || !am) return;
                am.setEnabled(kind, btn.dataset.value === 'on');
                markSegment(seg, btn.dataset.value);
            });
        });

        // 가이드 창
        const guide = document.getElementById('guide-overlay');
        const closeGuide = () => { if (guide) guide.style.display = 'none'; };
        document.getElementById('btn-open-guide')?.addEventListener('click', () => {
            if (!guide) return;
            guide.style.display = 'flex';
            guide.querySelector('.dialog-body')?.scrollTo(0, 0);
        });
        document.getElementById('guide-close')?.addEventListener('click', closeGuide);
        guide?.addEventListener('click', (e) => { if (e.target === guide) closeGuide(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && guide && guide.style.display !== 'none') closeGuide(); });

        document.getElementById('btn-open-settings')?.addEventListener('click', openSettingsDialog);
        // 모바일 아래 버튼 줄의 가이드·설정 → 오른쪽 위 버튼과 같은 동작
        document.querySelectorAll('button[data-open]').forEach(b => {
            b.addEventListener('click', () => document.getElementById(b.dataset.open)?.click());
        });
        document.getElementById('settings-close')?.addEventListener('click', window.closeSettingsDialog);
        // 바깥 어두운 부분을 누르면 닫힘
        overlay()?.addEventListener('click', (e) => { if (e.target === overlay()) window.closeSettingsDialog(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) window.closeSettingsDialog(); });
    });
})();
