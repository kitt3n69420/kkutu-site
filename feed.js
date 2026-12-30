// 업데이트 피드: 업데이트 로그를 지원하는 서버들의 로그를 날짜순으로 모아 보여줌
// 받아온 로그를 나누고 정렬하는 일은 모두 브라우저에서 함 (워커는 기존 업데이트 로그처럼 받아오기만 함)

// ---- 업데이트 로그 HTML에서 날짜가 붙은 항목을 뽑아냄 ----
// 서버마다 모양이 달라서 "날짜가 들어 있는 짧은 제목줄 + 그 뒤에 오는 목록" 꼴을 찾음
// 예: <h3>N0.9.7 [261219]</h3><ul>..</ul>, <div class="card-header">v1.9.3 <span>26.12.13</span></div><ul>..</ul>

const FEED_SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'NAV', 'BUTTON', 'SELECT', 'TEXTAREA', 'LI', 'TD', 'HEAD', 'TITLE']);
const FEED_BLOCK_SELECTOR = 'ul,ol,li,p,table,h1,h2,h3,h4,h5,h6,article,section,blockquote,pre';
const FEED_HEADER_MAX_CHARS = 80;

// 끄투가 나온 해부터 내년까지만 날짜로 침 (버전 번호 "10.2.3" 같은 걸 날짜로 잘못 읽지 않도록)
function makeFeedDate(y, m, d) {
    if (y < 100) y += 2000;
    const maxYear = new Date().getFullYear() + 1;
    if (y < 2014 || y > maxYear || m < 1 || m > 12 || d < 1 || d > 31) return null;
    const date = new Date(y, m - 1, d);
    if (date.getMonth() !== m - 1) return null; // 2월 30일 같은 없는 날짜
    return date;
}

// 글에서 날짜를 찾음: [261219], [20261208], 26.12.13, 2026-12-08, 2026년 12월 8일
function findFeedDate(text) {
    const patterns = [
        { re: /(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/, parts: m => [+m[1], +m[2], +m[3]] },
        { re: /(?<![\d.])(\d{4}|\d{2})[.\-/]\s?(\d{1,2})[.\-/]\s?(\d{1,2})(?![\d.])/, parts: m => [+m[1], +m[2], +m[3]] },
        // 붙여 쓴 숫자는 괄호 안에 있거나 그 숫자만 있을 때만 (버전 번호·숫자와 헷갈리지 않도록)
        { re: /[\[(]\s*(\d{8}|\d{6})\s*[\])]|^\s*(\d{8}|\d{6})\s*$/, parts: m => {
            const s = m[1] || m[2];
            return s.length === 8 ? [+s.slice(0, 4), +s.slice(4, 6), +s.slice(6, 8)] : [+s.slice(0, 2), +s.slice(2, 4), +s.slice(4, 6)];
        } },
    ];
    for (const { re, parts } of patterns) {
        const m = text.match(re);
        if (!m) continue;
        const date = makeFeedDate(...parts(m));
        if (date) return { date, match: m[0] };
    }
    return null;
}

function feedText(node) {
    return (node.textContent || '').replace(/\s+/g, ' ').trim();
}

function isSkippedFeedNode(el, root) {
    for (let n = el; n && n !== root; n = n.parentNode) {
        if (n.nodeType === 1 && FEED_SKIP_TAGS.has(n.tagName.toUpperCase())) return true;
    }
    return false;
}

// 날짜가 든 글자에서 시작해서, 짧은 글만 담은 동안 바깥 요소로 넓혀서 제목줄을 찾음
// (버전과 날짜가 따로 떨어진 <span>이어도 한 제목줄로 묶이도록)
function climbFeedHeader(el, root) {
    let header = el;
    while (header.parentNode && header.parentNode !== root && header.parentNode.nodeType === 1) {
        const parent = header.parentNode;
        if (feedText(parent).length > FEED_HEADER_MAX_CHARS) break;
        const blocks = Array.from(parent.querySelectorAll(FEED_BLOCK_SELECTOR));
        if (blocks.some(b => b !== header && !b.contains(header) && !header.contains(b))) break;
        header = parent;
    }
    return header;
}

// 안전하게 옮길 수 있는 내용만 남김: 글자, 줄바꿈, http(s) 링크
function copyFeedInline(node, doc, baseUrl) {
    const frag = doc.createDocumentFragment();
    node.childNodes.forEach(child => {
        if (child.nodeType === 3) {
            frag.appendChild(doc.createTextNode(child.textContent));
        } else if (child.nodeType === 1) {
            const tag = child.tagName.toUpperCase();
            if (FEED_SKIP_TAGS.has(tag) && tag !== 'LI' && tag !== 'TD') return;
            if (tag === 'BR') {
                frag.appendChild(doc.createElement('br'));
            } else if (tag === 'A' && child.getAttribute('href')) {
                let href = null;
                try { href = new URL(child.getAttribute('href'), baseUrl).href; } catch { /* 건너뜀 */ }
                if (href && /^https?:/i.test(href)) {
                    const a = doc.createElement('a');
                    a.href = href;
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                    a.appendChild(copyFeedInline(child, doc, baseUrl));
                    frag.appendChild(a);
                } else {
                    frag.appendChild(copyFeedInline(child, doc, baseUrl));
                }
            } else {
                frag.appendChild(copyFeedInline(child, doc, baseUrl));
            }
        }
    });
    return frag;
}

// 제목줄 뒤의 내용(다음 제목줄 전까지)에서 항목을 뽑음. 목록이 있으면 목록 항목, 없으면 문단
function collectFeedItems(nodes) {
    const items = [];
    nodes.forEach(node => {
        if (node.nodeType === 3) {
            if (node.textContent.trim()) items.push(node);
            return;
        }
        if (node.nodeType !== 1) return;
        const tag = node.tagName.toUpperCase();
        if (tag !== 'LI' && FEED_SKIP_TAGS.has(tag)) return;
        if (tag === 'LI') { items.push(node); return; }
        const lis = Array.from(node.querySelectorAll('li')).filter(li => !li.parentNode.closest('li'));
        if (lis.length) { items.push(...lis); return; }
        const paras = Array.from(node.querySelectorAll('p'));
        if (paras.length) { items.push(...paras.filter(p => feedText(p))); return; }
        if (feedText(node)) items.push(node);
    });
    return items;
}

// 결과: [{ date: Date, title: '버전 이름', items: [DocumentFragment, ...] }] (문서 순서)
function parseBulletinEntries(doc, baseUrl, outDoc) {
    const root = (doc.body && doc.body.firstChild) ? doc.body : doc.documentElement;
    if (!root) return [];

    // 1. 날짜가 든 제목줄 찾기
    const headers = [];
    const walker = doc.createTreeWalker(root, 4 /* SHOW_TEXT */);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
        const parent = t.parentNode;
        if (!parent || parent.nodeType !== 1 || !t.textContent.trim()) continue;
        if (isSkippedFeedNode(parent, root)) continue;
        const found = findFeedDate(t.textContent);
        if (!found) continue;
        const header = climbFeedHeader(parent, root);
        if (feedText(header).length > FEED_HEADER_MAX_CHARS) continue;
        if (headers.some(h => h.el === header || h.el.contains(header))) continue;
        headers.push({ el: header, date: found.date, match: found.match });
    }
    const headerEls = headers.map(h => h.el);
    const isHeaderish = n => n.nodeType === 1 && headerEls.some(h => h === n || n.contains(h));

    // 2. 제목줄마다 뒤따르는 형제 요소를 다음 제목줄 전까지 모음
    return headers.map(h => {
        const body = [];
        for (let n = h.el.nextSibling; n; n = n.nextSibling) {
            if (isHeaderish(n)) break;
            body.push(n);
        }
        const title = feedText(h.el)
            .replace(h.match, ' ')
            .replace(/\bNEW\b/g, ' ')
            .replace(/[\[\]()]/g, ' ')
            .replace(/\s+/g, ' ')
            .replace(/^[\s\-–—·:|,]+|[\s\-–—·:|,]+$/g, '');
        const items = collectFeedItems(body).map(node =>
            node.nodeType === 3 ? outDoc.createTextNode(node.textContent.trim()) : copyFeedInline(node, outDoc, baseUrl)
        );
        return { date: h.date, title, items };
    }).filter(e => e.items.length > 0 || e.title);
}


// ========== 업데이트 피드 화면 ==========
// 업데이트 로그를 지원하는 모든 서버의 로그를 받아서 날짜순(최신 먼저)으로 한데 모아 보여줌.
// 끄투 서버 화면 안에서 "서버 목록 / 업데이트 피드"로 바꿔 봄. 피드를 처음 열 때 받아옴
(function () {
    const section = document.querySelector('.server-section');
    const switchEl = document.getElementById('serverViewSwitch');
    const titleEl = document.getElementById('serverSectionTitle');
    const grid = document.getElementById('grid');
    const feedEl = document.getElementById('updateFeed');
    if (!section || !switchEl || !feedEl) return;

    const DAYS_PER_PAGE = 30;
    const FUTURE_LIMIT_MS = 2 * 24 * 60 * 60 * 1000; // 예정 날짜를 적어 둔 항목은 빼기 위함
    const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

    const results = new Map(); // server.id -> { data, entries }
    let sources = null;        // 업데이트 로그를 확인할 서버들 (지금 운영 중인 서버 먼저)
    let settled = 0;
    let filterId = 'all';
    let shownDays = DAYS_PER_PAGE;
    let renderQueued = false;

    // 화면 뼈대
    const statusEl = document.createElement('p');
    statusEl.className = 'feed-status';
    const filtersEl = document.createElement('div');
    filtersEl.className = 'feed-filters';
    filtersEl.setAttribute('role', 'group');
    filtersEl.setAttribute('aria-label', '서버 고르기');
    const listEl = document.createElement('div');
    listEl.className = 'feed-list';
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'feed-more-btn';
    moreBtn.textContent = '더 보기';
    moreBtn.addEventListener('click', () => {
        shownDays += DAYS_PER_PAGE;
        render();
    });
    feedEl.append(statusEl, filtersEl, listEl, moreBtn);

    function startOfDay(date) {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate());
    }

    function formatFeedDay(date) {
        const today = startOfDay(new Date());
        const diff = Math.round((today - date) / 86400000);
        const year = date.getFullYear() !== today.getFullYear() ? `${date.getFullYear()}년 ` : '';
        const label = `${year}${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`;
        if (diff === 0) return { label, badge: '오늘' };
        if (diff === 1) return { label, badge: '어제' };
        return { label, badge: '' };
    }

    function getSources() {
        if (sources) return sources;
        // feed: false인 서버는 업데이트 로그를 상세 카드에서만 보여주고 피드에는 넣지 않음
        const all = (window.servers || []).filter(s => s.feed !== false && (s.bulletin || getBulletinGuesses(s).length > 0));
        // 같은 업데이트 로그를 여러 서버(옛 인스턴스 등)가 가리키면 지금 운영 중인 서버 것으로 침
        sources = [
            ...all.filter(s => s.endYear == null),
            ...all.filter(s => s.endYear != null),
        ];
        return sources;
    }

    function load() {
        if (sources) return;
        getSources().forEach(server => {
            findBulletin(server)
                .then(data => {
                    const doc = new DOMParser().parseFromString(data.html, 'text/html');
                    // 서버가 생기기 한참 전 날짜는 원래 끄투에서 물려받은 기본 공지라서 뺌
                    const since = server.startYear ? new Date(Math.floor(server.startYear) - 1, Math.round((server.startYear % 1) * 12), 1) : null;
                    const limit = Date.now() + FUTURE_LIMIT_MS;
                    const entries = parseBulletinEntries(doc, data.url, document)
                        .filter(e => e.date.getTime() <= limit && (!since || e.date >= since));
                    results.set(server.id, { data, entries });
                })
                .catch(() => { /* 업데이트 로그가 없거나 못 받아온 서버는 빼고 보여줌 */ })
                .finally(() => {
                    settled++;
                    queueRender();
                });
        });
        queueRender();
    }

    function queueRender() {
        if (renderQueued) return;
        renderQueued = true;
        requestAnimationFrame(() => {
            renderQueued = false;
            render();
        });
    }

    // 같은 업데이트 로그 주소는 한 번만 (우선순위가 높은 서버 것만)
    function collectServers() {
        const seenUrls = new Set();
        const list = [];
        getSources().forEach(server => {
            const result = results.get(server.id);
            if (!result || seenUrls.has(result.data.url)) return;
            seenUrls.add(result.data.url);
            if (result.entries.length > 0) list.push({ server, ...result });
        });
        return list;
    }

    function renderFilters(list) {
        if (filterId !== 'all' && !list.some(r => r.server.id === filterId)) filterId = 'all';
        filtersEl.innerHTML = '';
        const makeChip = (id, label, server) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'feed-chip';
            chip.setAttribute('aria-pressed', filterId === id ? 'true' : 'false');
            if (server) chip.style.setProperty('--feed-solid', getSolidColor(server.color));
            chip.textContent = label;
            chip.addEventListener('click', () => {
                if (filterId === id) return;
                filterId = id;
                shownDays = DAYS_PER_PAGE;
                render();
            });
            filtersEl.appendChild(chip);
        };
        if (list.length > 1) {
            makeChip('all', '전체');
            [...list]
                .sort((a, b) => a.server.name.localeCompare(b.server.name, 'ko'))
                .forEach(r => makeChip(r.server.id, r.server.name, r.server));
        }
    }

    function createEntryCard(server, entries) {
        const card = document.createElement('article');
        card.className = 'feed-card';
        const { color1, color2 } = getGradientColors(server.color);
        card.style.setProperty('--card-accent-1', color1);
        card.style.setProperty('--card-accent-2', color2);
        card.style.setProperty('--feed-solid', getSolidColor(server.color));

        const head = document.createElement('button');
        head.type = 'button';
        head.className = 'feed-card-head';
        head.title = `${server.name} 정보 보기`;
        const avatar = document.createElement('span');
        avatar.className = 'feed-avatar';
        avatar.textContent = getAvatarLetter(server.name);
        const name = document.createElement('span');
        name.className = 'feed-server-name';
        name.textContent = server.name;
        head.append(avatar, name);
        head.addEventListener('click', () => openDetail(server, card));
        card.appendChild(head);

        entries.forEach(entry => {
            const block = document.createElement('div');
            block.className = 'feed-entry';
            if (entry.title) {
                const version = document.createElement('div');
                version.className = 'feed-version';
                version.textContent = entry.title;
                block.appendChild(version);
            }
            if (entry.items.length > 0) {
                const ul = document.createElement('ul');
                ul.className = 'feed-items';
                entry.items.forEach(item => {
                    const li = document.createElement('li');
                    li.appendChild(item.cloneNode(true));
                    ul.appendChild(li);
                });
                block.appendChild(ul);
            }
            card.appendChild(block);
        });
        return card;
    }

    function render() {
        const list = collectServers();
        const total = getSources().length;
        const loading = settled < total;

        renderFilters(list);

        // 날짜별로 묶고, 하루 안에서는 서버별로 묶음 (서버 순서는 업데이트 로그에 먼저 나온 것부터)
        const days = new Map(); // 날짜 -> Map(server.id -> { server, entries })
        list.forEach(({ server, entries }) => {
            if (filterId !== 'all' && server.id !== filterId) return;
            entries.forEach(entry => {
                const key = startOfDay(entry.date).getTime();
                if (!days.has(key)) days.set(key, new Map());
                const byServer = days.get(key);
                if (!byServer.has(server.id)) byServer.set(server.id, { server, entries: [] });
                byServer.get(server.id).entries.push(entry);
            });
        });
        const dayKeys = [...days.keys()].sort((a, b) => b - a);

        listEl.innerHTML = '';
        dayKeys.slice(0, shownDays).forEach(key => {
            const day = document.createElement('section');
            day.className = 'feed-day';
            const heading = document.createElement('h3');
            heading.className = 'feed-date';
            const { label, badge } = formatFeedDay(new Date(key));
            heading.textContent = label;
            if (badge) {
                const b = document.createElement('span');
                b.className = 'feed-date-badge';
                b.textContent = badge;
                heading.appendChild(b);
            }
            day.appendChild(heading);
            days.get(key).forEach(({ server, entries }) => day.appendChild(createEntryCard(server, entries)));
            listEl.appendChild(day);
        });
        moreBtn.hidden = dayKeys.length <= shownDays;

        if (loading) {
            statusEl.textContent = `업데이트 로그를 모으는 중... (${settled}/${total})`;
        } else if (list.length === 0) {
            statusEl.textContent = '지금은 불러올 수 있는 업데이트 로그가 없어요.';
        } else {
            statusEl.textContent = `업데이트 로그를 지원하는 서버 ${list.length}곳의 소식을 날짜순으로 모았어요.`;
        }
    }

    function setServerView(view) {
        const feed = view === 'feed';
        section.classList.toggle('feed-mode', feed);
        grid.hidden = feed;
        feedEl.hidden = !feed;
        titleEl.textContent = feed ? '업데이트 피드' : '끄투 서버 목록';
        switchEl.querySelectorAll('button[data-view]').forEach(btn => {
            btn.setAttribute('aria-pressed', btn.dataset.view === view ? 'true' : 'false');
        });
        if (feed) load();
    }

    switchEl.addEventListener('click', e => {
        const btn = e.target.closest('button[data-view]');
        if (btn) setServerView(btn.dataset.view);
    });
})();
