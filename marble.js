// 끄투마블: 메뉴의 "끄투마블"을 누르면 로딩 화면에서 소리·코드·자료(marble/assets.json 목록)를 먼저 받아 둔 뒤
// marble/ 안의 게임(P2P, 게임 서버 없음 — 입장 확인만 Worker)을 iframe으로 보여 줌. 같은 주소라서 테마·디자인·소리 설정은 사이트와 그대로 공유됨.
(function () {
    const BASE = 'marble/';
    const CONCURRENCY = 6;
    const overlay = document.getElementById('marbleOverlay');
    if (!overlay) return;
    const frame = document.getElementById('marbleFrame');
    const fill = document.getElementById('marbleBarFill');
    const stat = document.getElementById('marbleLoadingStat');
    const fileEl = document.getElementById('marbleLoadingFile');
    const errEl = document.getElementById('marbleLoadingError');
    const retryBtn = document.getElementById('marbleRetry');

    let open = false;
    let loaded = false;    // 이번 방문에서 리소스를 모두 받았는지
    let loading = null;    // 진행 중인 받기 (Promise)
    let session = 0;       // 닫았다 다시 열 때 이전 로딩을 무시하기 위함

    function mb(n) { return (n / 1048576).toFixed(1); }

    async function preload(my) {
        errEl.classList.remove('show');
        retryBtn.classList.remove('show');
        fill.style.width = '0%';
        stat.textContent = '목록을 불러오는 중...';
        fileEl.textContent = '';

        const res = await fetch(BASE + 'assets.json');
        if (!res.ok) throw new Error('assets.json ' + res.status);
        const { files } = await res.json();
        const total = files.reduce((n, f) => n + f.s, 0) || 1;
        let count = 0, failed = 0;
        let done = 0;                          // 지금까지 받은 바이트 (파일 크기 기준, 받는 도중에도 올라감)
        const queue = files.slice();

        const paint = () => {
            const ratio = Math.min(1, done / total);
            fill.style.width = (ratio * 100).toFixed(1) + '%';
            stat.textContent = `${Math.floor(ratio * 100)}%  ·  ${count} / ${files.length}  ·  ${mb(done)} / ${mb(total)}MB`;
        };
        paint();

        async function worker() {
            while (queue.length && my === session) {
                const f = queue.shift();
                fileEl.textContent = f.p;
                let got = 0;                   // 이 파일에서 이미 합산한 바이트
                const add = (n) => {           // 목록의 크기를 넘지 않게 합산
                    const d = Math.min(n, f.s - got);
                    if (d > 0) { got += d; done += d; paint(); }
                };
                try {
                    // 응답을 끝까지 읽어서 브라우저 캐시에 넣음 → 게임이 같은 주소를 부를 때 바로 나옴
                    const r = await fetch(BASE + f.p.split('/').map(encodeURIComponent).join('/'));
                    if (!r.ok) throw new Error(r.status);
                    if (r.body && r.body.getReader) {
                        const reader = r.body.getReader();
                        for (;;) {
                            const { done: end, value } = await reader.read();
                            if (end) break;
                            if (my !== session) { reader.cancel(); break; }
                            add(value.length);
                        }
                    } else {
                        await r.arrayBuffer();
                    }
                } catch (e) {
                    failed++;
                }
                add(f.s - got);                // 다 받았거나 실패한 파일은 남은 크기를 채워 100%에 맞춤
                count++;
                paint();
            }
        }
        await Promise.all(Array.from({ length: CONCURRENCY }, worker));
        if (my !== session) return;
        // 필수 파일이 많이 빠졌으면 실패로 봄 (몇 개 정도는 게임이 알아서 넘어감)
        if (failed > files.length * 0.2) throw new Error(failed + '개 실패');
    }

    function start() {
        const my = ++session;
        overlay.classList.remove('ready');
        loading = preload(my).then(() => {
            if (my !== session) return;
            loaded = true;
            show(my);
        }).catch(() => {
            if (my !== session) return;
            errEl.classList.add('show');
            retryBtn.classList.add('show');
            stat.textContent = '불러오지 못했어요';
        });
    }

    function show(my) {
        stat.textContent = '게임을 여는 중...';
        fill.style.width = '100%';
        // 테마·디자인을 주소로도 넘겨서 첫 화면부터 맞춤 (저장 값과 같음)
        const q = new URLSearchParams({
            theme: document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark',
            design: document.documentElement.getAttribute('data-design') === 'classic' ? 'classic' : 'modern'
        });
        frame.onload = () => {
            if (my !== session || frame.getAttribute('src') === 'about:blank') return;
            overlay.classList.add('ready');
            try { frame.contentWindow.focus(); } catch (e) { /* 무시 */ }
        };
        frame.src = BASE + 'index.html?' + q;
    }

    function openMarble() {
        if (open) return;
        open = true;
        overlay.classList.add('active');
        document.body.classList.add('marble-active');   // 사이트의 떠 있는 버튼을 숨김 (marble.css)
        document.body.style.overflow = 'hidden';
        if (loaded) { show(++session); } else { start(); }
    }

    function closeMarble() {
        if (!open) return;
        open = false;
        session++;                           // 진행 중인 로딩 중단
        overlay.classList.remove('active', 'ready');
        document.body.classList.remove('marble-active');
        document.body.style.overflow = '';
        frame.onload = null;
        frame.src = 'about:blank';           // 접속(P2P)과 BGM을 끊음
    }

    document.querySelectorAll('.category-tab[data-action="marble"]').forEach(tab => {
        tab.addEventListener('click', () => {
            if (typeof setSettingsOpen === 'function') setSettingsOpen(false);
            openMarble();
        });
    });
    document.getElementById('marbleExit').addEventListener('click', closeMarble);
    document.getElementById('marbleLoadingExit').addEventListener('click', closeMarble);
    retryBtn.addEventListener('click', start);
    document.addEventListener('keydown', (e) => {
        // 게임 안에서 누른 키는 여기까지 오지 않음. 로딩 중에만 ESC로 나감
        if (e.key === 'Escape' && open && !overlay.classList.contains('ready')) closeMarble();
    });

    // 게임 안 설정에서 테마·디자인을 바꾸면(같은 저장 키) 사이트도 따라 바꿈
    // → 위에 떠 있는 로고 색이 게임 배경과 맞고, 닫은 뒤 사이트도 같은 모양
    window.addEventListener('storage', (e) => {
        if (e.storageArea !== localStorage || (e.key !== 'theme' && e.key !== 'design')) return;
        const seg = document.getElementById(e.key === 'theme' ? 'themeSegment' : 'designSegment');
        const btn = seg && seg.querySelector(`button[data-value="${e.newValue === 'light' || e.newValue === 'classic' ? e.newValue : (e.key === 'theme' ? 'dark' : 'modern')}"]`);
        if (btn) btn.click();   // 사이트 설정 창의 버튼과 같은 처리 (저장 값은 이미 같아서 다시 알리지 않음)
    });

    window.MarbleView = { open: openMarble, close: closeMarble, isOpen: () => open };
})();
