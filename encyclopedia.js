// ========== 게임 모드·특수 규칙 백과 ==========
// 데이터: data/encyclopedia.js(window.kkutuEncyclopedia). 서버 색은 data/servers.js의 같은 인스턴스 색을 씀.
// 사이트 탭 '게임 모드'와 '특수 규칙'이 이 화면 하나를 같이 쓰고, 보여 주는 종류만 바뀜
//   왼쪽: 검색창 + 정렬(기본·가나다·서버 많은 순) + 목록 / 가운데: 고른 항목을 크게
//   좁은 화면에서는 목록과 설명을 한 화면씩 번갈아 보여 줌. 서버별 대조표는 위 단추로 따로 열어 봄
//   검색은 이름·다른 이름·코드·설명을 모두 봄. 띄어쓰기·대소문자 무시,
//   초성 검색(ㅁㄴ → 매너), 치는 중인 글자(끝마 → 끝말잇기)도 맞춰 줌
// 서버 태그는 일부 서버에만 있는 항목에만 붙임 (사실상 모든 서버에 있으면 붙이지 않음)
// 주소 끝에 #모드/이름, #규칙/이름, #찾기/검색어 를 붙이면 바로 열림
(function () {
    'use strict';

    const DATA = window.kkutuEncyclopedia;
    const root = document.getElementById('encyclopediaRoot');
    if (!DATA || !root) return;

    // index.html 탭의 data-category와 같아야 함
    const TAB = { modes: '게임 모드', rules: '특수 규칙' };
    const KIND_OF_TAB = { '게임 모드': 'modes', '특수 규칙': 'rules' };
    const WORD = { modes: '모드', rules: '규칙' };
    const OTHER = { modes: 'rules', rules: 'modes' };

    const SERVERS = DATA.servers;
    const SERVER = {};
    SERVERS.forEach(s => { SERVER[s.id] = s; });
    const INSTANCES = [...new Set(SERVERS.map(s => s.instance))];
    // 옛 버전과 지금 버전은 한 서버로 셈. 이만큼 넘는 서버에 있으면 사실상 모든 서버라 태그를 붙이지 않음
    const ALMOST_ALL = Math.ceil(INSTANCES.length * 0.8);

    // 그 서버에서 실제로 쓸 수 있는지 (코드에만 있고 막혀 있는 것은 빼고, 문서로만 확인된 이름은 셈)
    const usable = c => !!c && ((c.names || []).length > 0 || !!c.memo) && !c.unused;

    const ALL = [];
    const ENTRY = {};
    ['modes', 'rules'].forEach(kind => DATA[kind].forEach(e => {
        e.kind = kind;
        e.order = ALL.length;
        e.places = placesOf(e);
        e.reach = e.places.filter(p => p.usable).length;
        e.tags = e.reach >= ALMOST_ALL ? [] : e.places;
        ENTRY[e.id] = e;
        ALL.push(e);
    }));

    // 항목이 있는 서버를 서버(인스턴스)마다 하나씩: 쓸 수 있는 버전 중 가장 최근 것, 없으면 코드만 있는 버전
    function placesOf(e) {
        const out = [];
        INSTANCES.forEach(inst => {
            const here = SERVERS.filter(s => s.instance === inst && e.servers[s.id]);
            if (!here.length) return;
            const ok = here.filter(s => usable(e.servers[s.id]));
            const pool = ok.length ? ok : here;
            out.push({ server: pool[pool.length - 1], usable: ok.length > 0 });
        });
        return out.sort((a, b) => a.server.year - b.server.year);
    }

    // 사이트 카드와 같은 방식으로 정규화한 서버 색
    const COLOR = {};
    SERVERS.forEach(s => {
        const inst = (window.servers || []).find(x => x.id === s.instance);
        // 서버 목록에 없는 서버(알려지지 않은 끄투)는 회색. 정규화하면 채도가 붙어서 정규화하지 않음
        let c = '#8a8a8a';
        if (inst) {
            c = inst.color;
            try { if (typeof getSolidColor === 'function') c = getSolidColor(c); } catch (e) { }
        }
        COLOR[s.id] = c;
    });

    // 작은 DOM 도우미: h('div', { class, title, vars: { '--x': 1 }, onclick }, ...자식)
    function h(tag, attrs, ...children) {
        const el = document.createElement(tag);
        if (attrs) {
            for (const [k, v] of Object.entries(attrs)) {
                if (v == null || v === false) continue;
                if (k === 'class') el.className = v;
                else if (k === 'vars') Object.entries(v).forEach(([p, x]) => el.style.setProperty(p, x));
                else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
                else el.setAttribute(k, v === true ? '' : v);
            }
        }
        for (const c of children.flat(Infinity)) {
            if (c == null || c === false) continue;
            el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
        }
        return el;
    }

    // ================= 찾기 =================
    const SKIP = /[\s·・\-_.,/()[\]{}'"“”‘’!?~:]/;
    const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
    const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ',
        'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
    const syl = c => {
        const k = c ? c.charCodeAt(0) - 0xAC00 : -1;
        return k >= 0 && k < 11172 ? k : -1;
    };
    const choOf = c => { const k = syl(c); return k < 0 ? '' : CHO[Math.floor(k / 588)]; };

    // 띄어쓰기·문장부호를 뺀 글자 배열과, 각 글자의 원래 위치
    function prep(text) {
        const s = String(text == null ? '' : text);
        const chars = [], pos = [];
        for (let i = 0; i < s.length; i++) {
            if (SKIP.test(s[i])) continue;
            chars.push(s[i].toLowerCase());
            pos.push(i);
        }
        return { chars, pos };
    }

    const norm = s => prep(s).chars.join('');

    function charHit(q, t, cho) {
        return q === t || (cho && CHO.includes(q) && choOf(t) === q);
    }

    // 검색어의 마지막 글자는 아직 치는 중일 수 있음: 끝마 → 끝말, 언농 → 언노운
    function lastHit(q, t, at, cho) {
        const c = t[at];
        if (c === undefined) return 0;
        if (charHit(q, c, cho)) return at + 1;
        const qk = syl(q), ck = syl(c);
        if (qk < 0 || ck < 0 || Math.floor(qk / 28) !== Math.floor(ck / 28)) return 0;
        if (qk % 28 === 0) return at + 1;
        if (ck % 28 === 0 && choOf(t[at + 1]) && choOf(t[at + 1]) === JONG[qk % 28]) return at + 2;
        return 0;
    }

    // q가 t 안에 있으면 [시작, 끝) (글자 배열 기준)
    function find(q, t, cho) {
        const n = q.length;
        if (!n) return null;
        for (let i = 0; i + n <= t.length; i++) {
            let ok = true;
            for (let j = 0; ok && j < n - 1; j++) ok = charHit(q[j], t[i + j], cho);
            if (!ok) continue;
            const end = lastHit(q[n - 1], t, i + n - 1, cho);
            if (end) return [i, end];
        }
        return null;
    }

    // 찾아볼 곳과 기본 점수. 초성만으로 친 검색어는 이름에서만 찾음(설명까지 보면 너무 많이 걸림)
    // only/srv: 태그로 붙는 서버 이름 ("끄투엔"으로 찾으면 끄투엔에만 있는 것부터, 그다음 끄투엔에도 있는 것)
    const BASE = { title: 100, alias: 90, code: 85, memo: 70, only: 50, srv: 46, category: 45, desc: 40, note: 30 };
    const NAME_FIELDS = new Set(['title', 'alias', 'memo']);
    const WHOLE_ONLY = new Set(['only', 'srv']);

    const INDEX = ALL.map(e => {
        const fields = [];
        const add = (type, text, servers) => {
            if (text) fields.push({ type, text, p: prep(text).chars, servers: servers || [] });
        };
        add('title', e.title);
        e.aliases.forEach(a => add(a.memoOnly ? 'memo' : 'alias', a.name, a.servers));
        const codes = {};
        SERVERS.forEach(s => {
            const c = e.servers[s.id];
            ((c && c.codes) || []).forEach(code => { (codes[code] = codes[code] || []).push(s.id); });
        });
        Object.entries(codes).forEach(([code, sids]) => add('code', code, sids));
        const srvType = e.tags.length === 1 ? 'only' : 'srv';
        e.tags.forEach(t => {
            add(srvType, t.server.name);
            add(srvType, t.server.short);
        });
        add('category', e.category);
        add('desc', e.desc);
        add('note', e.note);
        // 기타 규칙: 묶여 있는 규칙 이름과 설명도 찾아 줌
        (e.items || []).forEach(it => {
            add('alias', it.name, [it.server]);
            it.name.split(' / ').forEach(n => add('alias', n, [it.server]));
            add('desc', it.desc);
        });
        return { entry: e, fields };
    });

    // 점수가 같으면 여러 서버에 있는 항목, 짧은 이름을 앞에
    function scoreTerm(item, q) {
        const hasSyl = q.some(c => syl(c) >= 0);
        let best = null;
        for (const f of item.fields) {
            const r = find(q, f.p, NAME_FIELDS.has(f.type) || hasSyl);
            if (!r) continue;
            const whole = r[0] === 0 && r[1] === f.p.length;
            if (f.type === 'code' && r[0] !== 0) continue;
            if (WHOLE_ONLY.has(f.type) && !whole) continue;
            const score = BASE[f.type] - (whole ? 0 : r[0] === 0 ? 8 : 20) + item.entry.reach / 50 - Math.min(f.p.length, 50) / 1000;
            if (!best || score > best.score) best = { score, via: f };
        }
        return best;
    }

    // 결과: [{ entry, score, via(가장 잘 맞은 곳), terms(강조할 검색어) }] 점수 순 (모드·규칙 모두)
    function search(raw) {
        const whole = prep(raw).chars;
        if (!whole.length) return null;
        const tokens = raw.split(/\s+/).map(t => prep(t).chars).filter(t => t.length);
        const out = [];
        INDEX.forEach(item => {
            const hit = scoreTerm(item, whole);
            if (hit) {
                out.push({ entry: item.entry, score: hit.score, via: hit.via, terms: [whole] });
                return;
            }
            // 통째로는 없으면 띄어 쓴 낱말이 모두 들어 있는지 (예: "영어 3글자")
            if (tokens.length < 2) return;
            const parts = tokens.map(t => scoreTerm(item, t));
            if (!parts.every(Boolean)) return;
            const top = parts.reduce((a, b) => (b.score > a.score ? b : a));
            const mean = parts.reduce((sum, p) => sum + p.score, 0) / parts.length;
            out.push({ entry: item.entry, score: mean - 10, via: top.via, terms: tokens });
        });
        return out.sort((a, b) => b.score - a.score || a.entry.order - b.entry.order);
    }

    // 하나도 없을 때 비슷한 이름 (q와 가장 비슷한 부분의 편집 거리)
    function distance(q, t) {
        let prev = new Array(t.length + 1).fill(0);
        for (let i = 1; i <= q.length; i++) {
            const cur = [i];
            for (let j = 1; j <= t.length; j++) {
                cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (q[i - 1] === t[j - 1] ? 0 : 1));
            }
            prev = cur;
        }
        return Math.min(...prev);
    }

    function suggest(raw) {
        const q = prep(raw).chars;
        if (q.length < 2) return [];
        const limit = q.length <= 4 ? 1 : 2;
        const found = [];
        INDEX.forEach(item => {
            let best = null;
            item.fields.forEach(f => {
                if (!NAME_FIELDS.has(f.type)) return;
                const d = distance(q, f.p);
                if (d <= limit && (!best || d < best.d)) best = { d, name: f.text };
            });
            if (best) found.push({ entry: item.entry, ...best });
        });
        return found.sort((a, b) => a.d - b.d || a.name.length - b.name.length).slice(0, 6);
    }

    // 검색어와 맞는 부분을 <mark>로 감쌈
    function mark(text, terms, names) {
        const s = String(text);
        if (!terms) return s;
        const p = prep(s);
        const ranges = [];
        terms.forEach(t => {
            const r = find(t, p.chars, names || t.some(c => syl(c) >= 0));
            if (r) ranges.push([p.pos[r[0]], p.pos[r[1] - 1] + 1]);
        });
        if (!ranges.length) return s;
        ranges.sort((a, b) => a[0] - b[0]);
        const out = [];
        let last = 0;
        ranges.forEach(([a, b]) => {
            a = Math.max(a, last);
            if (b <= a) return;
            out.push(s.slice(last, a), h('mark', { class: 'ency-hit' }, s.slice(a, b)));
            last = b;
        });
        out.push(s.slice(last));
        return out;
    }

    // ================= 정렬 =================
    const SORTS = [['default', '기본'], ['name', '가나다'], ['reach', '서버 많은 순']];
    const collator = new Intl.Collator('ko');

    function sortRows(rows, mode) {
        if (mode === 'name') return rows.slice().sort((a, b) => collator.compare(a.entry.title, b.entry.title) || a.entry.order - b.entry.order);
        if (mode === 'reach') return rows.slice().sort((a, b) => b.entry.reach - a.entry.reach || a.entry.order - b.entry.order);
        return rows; // 기본: 분류 순서, 찾는 중이면 잘 맞는 순서
    }

    function initialOf(title) {
        const c = choOf(title[0]);
        return c || '숫자·영어·기호';
    }

    // 목록을 나누는 제목 (찾는 중에 기본 정렬이면 나누지 않음)
    function groupName(e, searching) {
        if (state.sort === 'name') return initialOf(e.title);
        if (state.sort === 'reach') return e.reach ? `${e.reach}개 서버` : e.other ? '기타' : '쓸 수 있는 서버 없음';
        return searching ? '' : e.category;
    }

    function groupRows(rows, searching) {
        const groups = [];
        rows.forEach(row => {
            const name = groupName(row.entry, searching);
            let g = groups[groups.length - 1];
            if (!g || g.name !== name) groups.push(g = { name, rows: [] });
            g.rows.push(row);
        });
        return groups;
    }

    // ================= 상태 =================
    const store = {
        get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
        set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } },
    };

    const state = {
        kind: 'modes',
        sort: 'default',
        query: '',
        table: false,
        pane: 'list', // 좁은 화면에서 지금 보이는 쪽: list | detail
        sel: { modes: null, rules: null },
    };
    if (SORTS.some(([v]) => v === store.get('ency-sort'))) state.sort = store.get('ency-sort');
    try { Object.assign(state.sel, JSON.parse(store.get('ency-sel')) || {}); } catch (e) { }
    const activeTab = document.querySelector('.category-tab.active');
    if (activeTab && KIND_OF_TAB[activeTab.dataset.category]) state.kind = KIND_OF_TAB[activeTab.dataset.category];

    let rows = [];      // 지금 왼쪽 목록에 보이는 항목 [{ entry, hit }]
    let results = null; // 찾는 중이면 모드·규칙 전체 결과
    let lastQuery = '';

    const stacked = () => root.clientWidth < 700; // encyclopedia.css의 @container 너비와 같아야 함

    // ================= 고정 부분 =================
    const titleEl = h('h2');
    const introEl = h('p', { class: 'ency-intro' });
    const tableBtn = h('button', {
        type: 'button', class: 'ency-view-btn',
        onclick: () => {
            state.table = !state.table;
            render();
        },
    });

    const searchInput = h('input', {
        type: 'search',
        class: 'ency-search-input',
        autocomplete: 'off',
        spellcheck: 'false',
        enterkeyhint: 'search',
    });
    searchInput.addEventListener('input', () => {
        state.query = searchInput.value;
        render();
    });
    searchInput.addEventListener('keydown', ev => {
        if (ev.key === 'Escape' && searchInput.value) {
            ev.stopPropagation();
            setQuery('');
        } else if (ev.key === 'Enter') {
            if (rows.length && !state.table) select(rows[0].entry.id, true);
            if (stacked()) searchInput.blur(); // 휴대폰에서 자판을 내림
        } else if (ev.key === 'ArrowDown' && !state.table) {
            const cur = list.querySelector('[aria-current="true"]') || list.querySelector('.ency-li');
            if (cur) { ev.preventDefault(); cur.focus(); }
        }
    });

    const clearBtn = h('button', {
        type: 'button', class: 'ency-search-clear', 'aria-label': '검색어 지우기', title: '지우기',
        onclick: () => { setQuery(''); searchInput.focus(); },
    }, '×');

    const sortSeg = h('div', { class: 'ency-sort', role: 'group', 'aria-label': '정렬' },
        SORTS.map(([value, label]) => h('button', {
            type: 'button',
            'data-value': value,
            onclick: () => {
                state.sort = value;
                store.set('ency-sort', value);
                render();
            },
        }, label)));

    const status = h('p', { class: 'ency-status', 'aria-live': 'polite' });
    const list = h('div', { class: 'ency-list' });
    list.addEventListener('keydown', ev => {
        if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
        const items = [...list.querySelectorAll('.ency-li')];
        const i = items.indexOf(document.activeElement);
        if (i < 0) return;
        ev.preventDefault();
        const next = items[i + (ev.key === 'ArrowDown' ? 1 : -1)];
        if (next) {
            next.focus();
            select(next.dataset.id, false);
        } else if (ev.key === 'ArrowUp') {
            searchInput.focus();
        }
    });

    const main = h('div', { class: 'ency-main' });

    root.append(
        h('div', { class: 'ency-head' },
            h('div', null, titleEl, introEl),
            tableBtn),
        h('div', { class: 'ency-layout' },
            h('div', { class: 'ency-side' },
                h('div', { class: 'ency-search', role: 'search' },
                    h('span', { class: 'ency-search-icon', 'aria-hidden': 'true' }),
                    searchInput,
                    clearBtn),
                sortSeg,
                status,
                list),
            main));

    function setQuery(q) {
        state.query = q;
        searchInput.value = q;
        render();
    }

    // ================= 왼쪽 목록 =================
    function renderList() {
        const q = state.query.trim();
        if (results && !rows.length) return noResults(q);
        const out = groupRows(rows, !!results).map(g => [
            g.name ? h('div', { class: 'ency-group' }, g.name) : null,
            g.rows.map(row => listItem(row)),
        ]);
        out.push(otherKindHint());
        return out;
    }

    function listItem({ entry: e, hit }) {
        const terms = hit ? hit.terms : null;
        let sub = null;
        if (hit && (hit.via.type === 'alias' || hit.via.type === 'memo')) sub = mark(hit.via.text, terms, true);
        else if (hit && hit.via.type === 'code') sub = ['코드 ', mark(hit.via.text, terms, true)];
        return h('button', {
            type: 'button',
            class: 'ency-li',
            'data-id': e.id,
            'aria-current': String(e.id === state.sel[state.kind]),
            onclick: () => select(e.id, true),
        },
            h('span', { class: 'ency-li-title' }, mark(e.title, terms, true)),
            sub ? h('span', { class: 'ency-li-sub' }, sub) : null);
    }

    // 다른 종류에서도 찾았으면 그쪽 탭으로 가는 단추
    function otherKindHint() {
        if (!results) return null;
        const other = OTHER[state.kind];
        const n = results.filter(r => r.entry.kind === other).length;
        if (!n) return null;
        return h('button', { type: 'button', class: 'ency-other', onclick: () => showKind(other) },
            `${TAB[other]}에서도 ${n}개 찾았어요 →`);
    }

    function noResults(q) {
        const sug = suggest(q);
        return h('div', { class: 'ency-empty' },
            h('p', null, `‘${q}’와 맞는 ${WORD[state.kind]}이(가) 없어요.`),
            sug.length ? h('p', { class: 'ency-suggest' },
                '혹시 ',
                sug.map((s, i) => [
                    i ? ', ' : '',
                    h('button', { type: 'button', class: 'ency-link', onclick: () => goTo(s.entry.id) }, s.name),
                ]),
                '을(를) 찾나요?') : null,
            otherKindHint(),
            h('p', { class: 'ency-tip' }, '띄어쓰기는 몰라도 괜찮아요. 초성(ㅇㄴㅇㅇ)이나 모드 코드(KAW)로도 찾을 수 있어요.'));
    }

    // 고른 항목을 목록에 표시하고, 목록 밖으로 나가 있으면 목록만 굴려서 보이게
    function markCurrent() {
        let cur = null;
        list.querySelectorAll('.ency-li').forEach(b => {
            const on = b.dataset.id === state.sel[state.kind];
            b.setAttribute('aria-current', String(on));
            if (on) cur = b;
        });
        if (!cur || list.scrollHeight <= list.clientHeight) return;
        // 목록 중 지금 화면에 보이는 부분 (처음엔 목록 아래쪽이 화면 밖에 있음)
        const box = list.getBoundingClientRect();
        const top = Math.max(box.top, 0) + 8;
        const bottom = Math.min(box.bottom, window.innerHeight) - 8;
        const r = cur.getBoundingClientRect();
        if (bottom - top < r.height * 3) return;
        if (r.top < top) list.scrollTop -= top - r.top + 32;
        else if (r.bottom > bottom) list.scrollTop += r.bottom - bottom + 32;
    }

    // ================= 가운데: 고른 항목 =================
    function serverNames(ids) {
        return ids.map(id => SERVER[id].short).join('·');
    }

    // 코드 밖 이름의 출처: 대부분 문서, 제로끄투처럼 제보로만 아는 서버는 제보
    function memoKinds(ids) {
        return [...new Set(ids.map(id => SERVER[id].memoKind || '문서'))].join('·');
    }

    // 기타 규칙: 한 서버에만 있는 규칙을 서버별로 간단히 정리한 목록 (서버별 대조표에는 넣지 않음)
    function othersList(e, terms) {
        const bySrv = [];
        e.items.forEach(it => {
            let g = bySrv.find(x => x.server === it.server);
            if (!g) bySrv.push(g = { server: it.server, items: [] });
            g.items.push(it);
        });
        return bySrv.map(g => h('section', { class: 'ency-d-section ency-others' },
            h('h4', { vars: { '--srv': COLOR[g.server] } }, SERVER[g.server].name + '에만 있는 규칙'),
            h('ul', { class: 'ency-others-list' }, g.items.map(it => h('li', null,
                h('strong', null, mark(it.name, terms, true)),
                h('span', null, mark(it.desc, terms, false)))))));
    }

    function renderDetail() {
        const e = ENTRY[state.sel[state.kind]];
        if (!e) return null;
        const idx = rows.findIndex(row => row.entry.id === e.id);
        const hit = idx >= 0 ? rows[idx].hit : null;
        const terms = hit ? hit.terms : null;
        const prev = idx > 0 ? rows[idx - 1].entry : null;
        const next = idx >= 0 && idx < rows.length - 1 ? rows[idx + 1].entry : null;

        return h('article', { class: 'ency-detail', 'aria-labelledby': 'ency-d-title' },
            h('button', { type: 'button', class: 'ency-back', onclick: backToList }, '← 목록'),
            h('div', { class: 'ency-eyebrow' }, e.category),
            h('h3', { class: 'ency-d-title', id: 'ency-d-title' }, mark(e.title, terms, true)),
            e.tags.length ? h('ul', { class: 'ency-tags', 'aria-label': '이 ' + WORD[e.kind] + '가 있는 서버' },
                e.tags.map(t => h('li', {
                    class: 'ency-tag' + (t.usable ? '' : ' code-only'),
                    vars: { '--srv': COLOR[t.server.id] },
                    title: t.usable ? t.server.name : `${t.server.name}: 코드에만 있고 쓸 수 없어요`,
                }, t.server.name, t.usable ? null : h('small', null, '코드만')))) : null,
            h('p', { class: 'ency-d-desc' }, mark(e.desc, terms, false)),
            e.other ? othersList(e, terms) : null,
            hit && hit.via.type === 'code'
                ? h('p', { class: 'ency-d-code' }, '모드 코드 ', h('code', null, hit.via.text), ` · ${hit.via.servers.map(id => SERVER[id].name).join(', ')}`)
                : null,
            e.note ? h('p', { class: 'ency-d-note' }, mark(e.note, terms, false)) : null,
            e.aliases.length ? h('section', { class: 'ency-d-section' },
                h('h4', null, '다른 이름'),
                h('ul', { class: 'ency-names' }, e.aliases.map(a => h('li', null,
                    h('span', {
                        class: 'ency-name' + (a.memoOnly ? ' ency-memo' : ''),
                        title: a.memoOnly ? '코드에는 없고 문서나 제보로 확인된 이름' : null,
                    }, mark(a.name, terms, true)),
                    h('span', { class: 'ency-where', title: a.servers.map(id => SERVER[id].name).join(', ') },
                        serverNames(a.servers) + (a.memoOnly ? ' ' + memoKinds(a.servers) : '')))))) : null,
            prev || next ? h('nav', { class: 'ency-pager', 'aria-label': '앞뒤 항목' },
                prev ? h('button', { type: 'button', class: 'ency-prev', onclick: () => select(prev.id, true) },
                    h('small', null, '← 이전'), prev.title) : h('span'),
                next ? h('button', { type: 'button', class: 'ency-next', onclick: () => select(next.id, true) },
                    h('small', null, '다음 →'), next.title) : h('span')) : null);
    }

    // ================= 서버별 대조표 =================
    function renderTable() {
        const q = state.query.trim();
        if (results && !rows.some(r => !r.entry.other)) return noResults(q);

        const head = h('thead', null, h('tr', null,
            h('th', { class: 'ency-th-name', scope: 'col' }, '이름'),
            SERVERS.map(s => h('th', { scope: 'col', title: `${s.name} · ${s.source}`, vars: { '--srv': COLOR[s.id] } },
                s.short, h('small', null, String(Math.floor(s.year)))))));

        const body = h('tbody');
        groupRows(rows.filter(r => !r.entry.other), !!results).forEach(g => {
            if (g.name) {
                body.append(h('tr', { class: 'ency-cat-row' },
                    h('th', { scope: 'rowgroup' }, g.name),
                    h('td', { colspan: SERVERS.length })));
            }
            g.rows.forEach(({ entry: e, hit }) => body.append(h('tr', null,
                h('th', { scope: 'row', class: 'ency-row-name' },
                    h('button', { type: 'button', class: 'ency-link', title: '설명 보기', onclick: () => goTo(e.id) },
                        mark(e.title, hit ? hit.terms : null, true))),
                SERVERS.map(s => tableCell(e, s.id)))));
        });

        return [
            h('p', { class: 'ency-sub' }, '✓는 항목 이름과 같은 이름, 글자는 그 서버에서 부르는 이름이에요. 점선 밑줄은 코드에만 있고 쓸 수 없는 것, 기울어진 글자는 코드 밖에서만 확인된 이름이에요.'),
            h('div', { class: 'ency-table-wrap' }, h('table', { class: 'ency-table' }, head, body)),
            otherKindHint(),
        ];
    }

    function titleParts(entry) {
        const base = entry.title.replace(/\s*\([^)]*\)$/, '');
        return new Set([base, ...entry.title.split(' / ')].map(norm));
    }

    function tableCell(e, sid) {
        const c = e.servers[sid];
        if (!c) return h('td', { class: 'ency-cell' });
        const names = c.names || [];
        const same = names.length > 0 && names.every(n => titleParts(e).has(norm(n)));
        const tip = [SERVER[sid].name, names.join(', '), c.memo ? `코드 밖 이름: ${c.memo}` : '',
            (c.codes || []).length ? `코드 ${c.codes.join(', ')}` : '', c.unused ? '코드에만 있고 쓸 수 없음' : '']
            .filter(Boolean).join(' · ');
        return h('td', { class: 'ency-cell ' + (same ? 'same' : 'diff') + (c.unused ? ' unused' : ''), title: tip },
            names.length ? (same ? '✓' : names.join(' · ')) : null,
            c.memo ? h('span', { class: 'ency-memo' }, c.memo) : null);
    }

    // ================= 출처 =================
    function linkRepos(text) {
        const parts = [];
        let last = 0;
        const re = /\b([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/g;
        let m;
        while ((m = re.exec(text))) {
            parts.push(text.slice(last, m.index));
            parts.push(h('a', { href: 'https://github.com/' + m[1], target: '_blank', rel: 'noopener' }, m[1]));
            last = m.index + m[1].length;
        }
        parts.push(text.slice(last));
        return parts;
    }

    const about = h('details', { class: 'ency-about' },
        h('summary', null, '이름을 정한 방법과 출처'),
        h('p', null, '한 항목은 서버마다 이름이 달라도 같은 모드나 규칙이에요. 항목 이름은 코드에서 확인된 서버 중 가장 오래된 서버의 이름을 따랐고, '
            + '같은 이름이 다른 항목과 겹치면 뒤에 괄호로 구분했어요. '
            + `서버 이름표는 일부 서버에만 있는 항목에만 붙였어요(${INSTANCES.length}개 서버 중 ${ALMOST_ALL}개 이상에 있으면 생략). 옛 버전과 지금 버전은 한 서버로 셌어요.`),
        h('div', { class: 'ency-sources-wrap' },
            h('table', { class: 'ency-sources' },
                h('thead', null, h('tr', null, h('th', null, '서버'), h('th', null, '기준 연도'), h('th', null, '출처'))),
                h('tbody', null, SERVERS.map(s => h('tr', null,
                    h('td', null, s.name),
                    h('td', null, String(Math.floor(s.year))),
                    h('td', null, linkRepos(s.source))))))));

    // ================= 그리기 =================
    function render() {
        const q = state.query.trim();
        results = q ? search(q) : null;
        rows = sortRows(results
            ? results.filter(r => r.entry.kind === state.kind).map(r => ({ entry: r.entry, hit: r }))
            : DATA[state.kind].map(e => ({ entry: e, hit: null })), state.sort);

        // 검색어가 바뀌면 가장 잘 맞는 것을, 고른 항목이 목록에 없으면 맨 위 항목을 보여 줌
        const sel = state.sel[state.kind];
        if (rows.length && ((q && q !== lastQuery) || !rows.some(row => row.entry.id === sel))) {
            state.sel[state.kind] = (results ? results.find(r => r.entry.kind === state.kind).entry : rows[0].entry).id;
            saveSel();
        }
        lastQuery = q;

        titleEl.replaceChildren(TAB[state.kind], h('small', null, `${DATA[state.kind].length}개`));
        introEl.textContent = `서버마다 이름이 달라도 같은 ${WORD[state.kind]}는 한 항목으로 모아 설명해요.`;
        tableBtn.textContent = state.table ? '설명 보기' : '서버별 대조표';
        searchInput.placeholder = `${WORD[state.kind]} 이름, 다른 이름, 초성으로 찾기`;
        searchInput.setAttribute('aria-label', `${TAB[state.kind]} 찾기`);
        clearBtn.hidden = !state.query;
        sortSeg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === state.sort)));
        status.textContent = results ? `‘${q}’ 찾은 결과 ${rows.length}개` : '';
        status.hidden = !results;
        root.classList.toggle('is-table', state.table);
        root.classList.toggle('pane-detail', state.pane === 'detail');

        const scroll = list.scrollTop;
        list.replaceChildren(...[renderList()].flat(Infinity).filter(Boolean));
        list.scrollTop = scroll;
        renderMain();
        markCurrent();
    }

    function renderMain() {
        const content = state.table ? renderTable() : renderDetail();
        main.replaceChildren(...[content, about].flat(Infinity).filter(Boolean));
    }

    function saveSel() {
        store.set('ency-sel', JSON.stringify(state.sel));
    }

    // 목록에서 고르기. open이면 좁은 화면에서 설명 쪽으로 넘어감
    function select(id, open) {
        const e = ENTRY[id];
        if (!e || e.kind !== state.kind) return;
        state.sel[state.kind] = id;
        saveSel();
        if (state.table) state.table = false;
        if (open && stacked()) state.pane = 'detail';
        root.classList.toggle('is-table', state.table);
        root.classList.toggle('pane-detail', state.pane === 'detail');
        tableBtn.textContent = '서버별 대조표';
        renderMain();
        markCurrent();
        // 설명의 머리가 화면 위로 지나가 있으면 다시 보이게 (scroll-margin이 목록의 sticky 위치와 같아 목록은 제자리)
        if (open && main.getBoundingClientRect().top < 0) main.scrollIntoView({ block: 'start' });
    }

    function backToList() {
        state.pane = 'list';
        root.classList.remove('pane-detail');
        markCurrent();
        const cur = list.querySelector('[aria-current="true"]');
        if (cur) cur.scrollIntoView({ block: 'center' });
        else root.scrollIntoView({ block: 'start' });
    }

    // 사이트 탭을 바꿈 (탭 단추를 누른 것과 같게)
    function showKind(kind) {
        if (typeof window.switchView === 'function') window.switchView(TAB[kind]);
        setKind(kind);
    }

    function setKind(kind) {
        if (state.kind === kind) return;
        state.kind = kind;
        state.pane = 'list';
        lastQuery = state.query.trim(); // 탭만 바꿨을 땐 고른 항목을 그대로 둠
        render();
        list.scrollTop = 0;
        markCurrent();
    }

    // 대조표·추천·주소에서 항목으로 바로 감
    function goTo(id) {
        const e = ENTRY[id];
        if (!e) return;
        state.table = false;
        if (e.kind !== state.kind) showKind(e.kind);
        if (state.query && !rows.some(row => row.entry.id === id)) {
            state.query = '';
            searchInput.value = '';
        }
        state.sel[e.kind] = id;
        saveSel();
        lastQuery = state.query.trim();
        render();
        select(id, true);
    }

    function openFromHash() {
        let hash;
        try { hash = decodeURIComponent(location.hash.slice(1)); } catch (err) { return; }
        const m = /^(모드|규칙|찾기)\/(.+)$/.exec(hash);
        if (!m) return;
        if (m[1] === '찾기') {
            const res = search(m[2]);
            showKind(res && res.length ? res[0].entry.kind : state.kind);
            state.table = false;
            setQuery(m[2]);
            return;
        }
        const kind = m[1] === '모드' ? 'modes' : 'rules';
        const e = DATA[kind].find(x => x.title === m[2]) || DATA[kind].find(x => norm(x.title) === norm(m[2]));
        showKind(kind);
        if (e) {
            state.query = '';
            searchInput.value = '';
            goTo(e.id);
        } else {
            state.table = false;
            setQuery(m[2]);
        }
    }

    // 백과 화면에서 / 를 누르면 검색창으로
    document.addEventListener('keydown', ev => {
        if (ev.key !== '/' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        const t = ev.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        if (!root.offsetParent) return;
        ev.preventDefault();
        if (stacked()) backToList();
        searchInput.focus();
        searchInput.select();
    });

    // 사이트 탭을 누르면 종류를 바꾸고, 마우스 환경이면 바로 칠 수 있게 (휴대폰은 자판이 튀어나와서 안 함)
    document.querySelectorAll('.category-tab').forEach(tab => {
        const kind = KIND_OF_TAB[tab.dataset.category];
        if (!kind) return;
        tab.addEventListener('click', () => {
            setKind(kind);
            if (window.matchMedia && matchMedia('(pointer: fine)').matches) searchInput.focus({ preventScroll: true });
        });
    });

    window.addEventListener('hashchange', openFromHash);
    render();
    openFromHash();
})();
