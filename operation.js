// ========== 끄투 운영 문서 ==========
// 데이터: data/operation.js(window.kkutuOperation). tools/build-operation.js가 docs/operation/*.md로 만듦
// 화면 모양은 게임 모드·특수 규칙 백과(encyclopedia.js/css)를 그대로 씀
//   왼쪽: 검색창 + 문서 목록(고른 문서 아래에 절 목록) / 가운데: 문서
//   좁은 화면에서는 목록과 문서를 한 화면씩 번갈아 보여 줌
// 검색은 문서를 절(##, ###) 단위로 나눠서 봄. 오류 로그를 통째로 붙여 넣어도 되도록
//   낱말마다 드문 정도로 무게를 매기고(흔한 낱말은 가볍게), 낱말 대부분이 들어 있는 절을 앞에 둠
// 주소 끝에 #운영/문서, #운영/문서/절, #운영/찾기/검색어 를 붙이면 바로 열림
(function () {
    'use strict';

    const DATA = window.kkutuOperation;
    const root = document.getElementById('operationRoot');
    if (!DATA || !root || !DATA.docs || !DATA.docs.length) return;

    const TAB = '끄투 운영'; // index.html 탭의 data-category와 같아야 함
    const REPO = 'https://github.com/JJoriping/KKuTu';
    const DOCS = DATA.docs;
    const DOC = {};
    DOCS.forEach((d, i) => { d.index = i; DOC[d.id] = d; });

    // 작은 DOM 도우미: h('div', { class, title, onclick }, ...자식)
    function h(tag, attrs, ...children) {
        const el = document.createElement(tag);
        if (attrs) {
            for (const [k, v] of Object.entries(attrs)) {
                if (v == null || v === false) continue;
                if (k === 'class') el.className = v;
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

    const store = {
        get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
        set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } },
    };

    // ================= 절 주소 (tools/build-operation.js와 같아야 함) =================
    function plainInline(s) {
        return s
            .replace(/`([^`]*)`/g, '$1')
            .replace(/\*\*(.+?)\*\*/g, '$1')
            .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1');
    }

    function slugify(text) {
        return plainInline(text).toLowerCase()
            .replace(/[^\p{L}\p{N}\s]/gu, '')
            .trim()
            .replace(/\s+/g, '-');
    }

    const isFence = l => /^\s*```/.test(l);
    const HEADING = /^(##|###)\s+(.+?)\s*$/;

    // 문서를 절로 나눔. 첫 항목은 첫 제목 앞부분(id '')
    function splitSections(d) {
        const units = [{ id: '', level: 1, heading: '', parent: '', lines: [] }];
        const seen = {};
        let fence = false;
        let h2 = '';
        d.body.split('\n').forEach(line => {
            if (isFence(line)) fence = !fence;
            const m = !fence && HEADING.exec(line);
            if (!m) {
                units[units.length - 1].lines.push(line);
                return;
            }
            let id = slugify(m[2]) || 'section';
            if (seen[id]) id += '-' + (++seen[id]);
            else seen[id] = 1;
            const heading = plainInline(m[2]);
            const level = m[1].length;
            if (level === 2) h2 = heading;
            units.push({ id, level, heading, parent: level === 3 ? h2 : '', lines: [] });
        });
        return units;
    }

    DOCS.forEach(d => {
        d.units = splitSections(d);
        d.ids = d.units.slice(1).map(u => u.id);
        d.toc = d.units.filter(u => u.level === 2 && u.heading !== '출처');
    });

    // ================= 마크다운 (docs/operation/README.md의 문법만) =================
    const LIST_RE = /^(\s*)([-*]|\d+[.)])\s+(.*)$/;
    const isSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
    const isTableStart = (lines, i) => /\|/.test(lines[i]) && i + 1 < lines.length && isSep(lines[i + 1]);
    const indentOf = l => l.search(/\S|$/);

    function startsBlock(lines, i) {
        const l = lines[i];
        return isFence(l) || HEADING.test(l) || /^\s*>/.test(l) || LIST_RE.test(l) || isTableStart(lines, i);
    }

    function splitRow(line) {
        let s = line.trim();
        if (s.startsWith('|')) s = s.slice(1);
        if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
        const cells = [];
        let cur = '';
        let code = false;
        for (let k = 0; k < s.length; k++) {
            const c = s[k];
            if (c === '\\' && s[k + 1] === '|') { cur += '|'; k++; continue; }
            if (c === '`') code = !code;
            if (c === '|' && !code) { cells.push(cur.trim()); cur = ''; continue; }
            cur += c;
        }
        cells.push(cur.trim());
        return cells;
    }

    function parseList(lines, i) {
        const first = LIST_RE.exec(lines[i]);
        const base = first[1].length;
        const ordered = /\d/.test(first[2]);
        const items = [];
        while (i < lines.length) {
            const m = LIST_RE.exec(lines[i]);
            if (!m || m[1].length !== base || /\d/.test(m[2]) !== ordered) break;
            const inner = m[0].length - m[3].length; // 항목 글이 시작하는 칸
            const body = [m[3]];
            i++;
            while (i < lines.length) {
                const l = lines[i];
                if (!l.trim()) {
                    let j = i;
                    while (j < lines.length && !lines[j].trim()) j++;
                    if (j < lines.length && indentOf(lines[j]) > base) { body.push(''); i++; continue; }
                    break;
                }
                const ind = indentOf(l);
                if (ind > base) { body.push(l.slice(Math.min(ind, inner))); i++; continue; }
                // 들여 쓰지 않고 이어 쓴 줄은 앞 문단에 붙임
                if (!startsBlock(lines, i) && body[body.length - 1].trim()) { body.push(l.trim()); i++; continue; }
                break;
            }
            items.push(parseBlocks(body));
        }
        return { block: { type: 'list', ordered, start: ordered ? parseInt(first[2], 10) : 1, items }, next: i };
    }

    function parseBlocks(lines) {
        const out = [];
        let i = 0;
        while (i < lines.length) {
            const line = lines[i];
            if (!line.trim()) { i++; continue; }
            let m;
            if ((m = /^(\s*)```\s*([\w-]*)\s*$/.exec(line))) {
                const ind = m[1].length;
                const code = [];
                i++;
                while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
                    code.push(lines[i].slice(Math.min(ind, indentOf(lines[i]))));
                    i++;
                }
                i++;
                out.push({ type: 'code', lang: m[2].toLowerCase(), text: code.join('\n') });
                continue;
            }
            if ((m = HEADING.exec(line))) {
                out.push({ type: 'heading', level: m[1].length, text: m[2] });
                i++;
                continue;
            }
            if (/^\s*>/.test(line)) {
                const q = [];
                while (i < lines.length && /^\s*>/.test(lines[i])) {
                    q.push(lines[i].replace(/^\s*>\s?/, ''));
                    i++;
                }
                let kind = null;
                const km = /^\[(참고|주의)\]\s*/.exec(q[0]);
                if (km) {
                    kind = km[1];
                    q[0] = q[0].slice(km[0].length);
                }
                out.push({ type: 'callout', kind, blocks: parseBlocks(q) });
                continue;
            }
            if (isTableStart(lines, i)) {
                const head = splitRow(lines[i]);
                const rows = [];
                i += 2;
                while (i < lines.length && lines[i].trim() && /\|/.test(lines[i])) {
                    rows.push(splitRow(lines[i]));
                    i++;
                }
                out.push({ type: 'table', head, rows });
                continue;
            }
            if (LIST_RE.test(line)) {
                const r = parseList(lines, i);
                out.push(r.block);
                i = r.next;
                continue;
            }
            const para = [];
            while (i < lines.length && lines[i].trim() && (!para.length || !startsBlock(lines, i))) {
                para.push(lines[i].trim());
                i++;
            }
            out.push({ type: 'p', text: para.join(' ') });
        }
        return out;
    }

    // ---------- 글자 안 ----------
    const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"])/g;

    function inline(s) {
        const re = new RegExp(INLINE.source, 'g');
        const out = [];
        let last = 0;
        let m;
        while ((m = re.exec(s))) {
            out.push(s.slice(last, m.index));
            if (m[1] != null) out.push(h('code', null, m[1]));
            else if (m[2] != null) out.push(h('strong', null, inline(m[2])));
            else if (m[3] != null) out.push(linkEl(m[4], inline(m[3])));
            else out.push(linkEl(m[5], m[5]));
            last = m.index + m[0].length;
        }
        out.push(s.slice(last));
        return out.filter(x => x !== '');
    }

    const hashFor = (id, sec) => '#' + ['운영', id, sec].filter(Boolean).join('/');

    function linkEl(href, children) {
        let m;
        if ((m = /^issue:(\d+)$/.exec(href))) {
            return h('a', { href: `${REPO}/issues/${m[1]}`, target: '_blank', rel: 'noopener', title: `JJoriping/KKuTu 이슈 #${m[1]}` }, children);
        }
        if ((m = /^pr:(\d+)$/.exec(href))) {
            return h('a', { href: `${REPO}/pull/${m[1]}`, target: '_blank', rel: 'noopener', title: `JJoriping/KKuTu PR #${m[1]}` }, children);
        }
        if ((m = /^doc:([a-z0-9-]+)(?:#(.+))?$/.exec(href))) {
            const id = m[1];
            const sec = m[2] || '';
            return h('a', {
                href: hashFor(id, sec),
                onclick: ev => {
                    if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
                    ev.preventDefault();
                    goTo(id, sec);
                },
            }, children);
        }
        if (/^https?:\/\//.test(href)) return h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, children);
        return h('span', null, children);
    }

    // ---------- 블록 그리기 ----------
    const LANG = {
        shell: '명령', sh: '명령', bash: '명령', cmd: '명령', bat: '명령',
        powershell: 'PowerShell', ps1: 'PowerShell',
        json: 'JSON', sql: 'SQL', js: 'JavaScript', javascript: 'JavaScript',
        pug: 'Pug', html: 'HTML', css: 'CSS', text: '', txt: '',
    };

    function codeBlock(lang, text) {
        const btn = h('button', { type: 'button', class: 'ops-copy', 'aria-label': '코드 복사' }, '복사');
        btn.addEventListener('click', () => copyText(text, btn, '복사'));
        return h('div', { class: 'ops-code' },
            h('div', { class: 'ops-code-bar' },
                h('span', { class: 'ops-code-lang' }, lang in LANG ? LANG[lang] : lang),
                btn),
            h('pre', null, h('code', null, text)));
    }

    function heading(b, ctx, depth) {
        // 맨 위 단계의 ##, ###만 절이 됨 (알림 상자 안 제목은 굵은 글로)
        if (depth > 0) return h('p', null, h('strong', null, inline(b.text)));
        const id = ctx.ids.shift() || slugify(b.text);
        const anchor = h('a', {
            class: 'ops-anchor',
            href: hashFor(ctx.doc.id, id),
            'aria-label': '이 절의 링크 복사',
            title: '이 절의 링크 복사',
        }, '#');
        anchor.addEventListener('click', ev => {
            if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
            ev.preventDefault();
            const hash = hashFor(ctx.doc.id, id);
            try { history.replaceState(null, '', hash); } catch (e) { }
            copyText(location.href.split('#')[0] + hash, anchor, '#', true);
        });
        // 문서 제목이 h3이라 절은 h4, 작은 절은 h5
        return h(b.level === 2 ? 'h4' : 'h5', {
            class: 'ops-h ops-h' + b.level,
            id: 'ops-' + ctx.doc.id + '-' + id,
            'data-sec': id,
            'data-level': b.level,
        }, inline(b.text), anchor);
    }

    function renderBlocks(blocks, ctx, depth) {
        return blocks.map(b => {
            if (b.type === 'heading') return heading(b, ctx, depth);
            if (b.type === 'p') return h('p', null, inline(b.text));
            if (b.type === 'code') return codeBlock(b.lang, b.text);
            if (b.type === 'list') {
                return h(b.ordered ? 'ol' : 'ul', { start: b.ordered && b.start !== 1 ? b.start : null },
                    b.items.map(item => h('li', null,
                        item.length && item[0].type === 'p'
                            ? [inline(item[0].text), renderBlocks(item.slice(1), ctx, depth + 1)]
                            : renderBlocks(item, ctx, depth + 1))));
            }
            if (b.type === 'table') {
                return h('div', { class: 'ops-table-wrap' }, h('table', { class: 'ops-table' },
                    h('thead', null, h('tr', null, b.head.map(c => h('th', { scope: 'col' }, inline(c))))),
                    h('tbody', null, b.rows.map(r => h('tr', null, b.head.map((_, k) => h('td', null, inline(r[k] || ''))))))));
            }
            if (b.type === 'callout') {
                return h('div', { class: 'ops-callout' + (b.kind === '주의' ? ' is-warn' : b.kind ? ' is-note' : ''), role: 'note' },
                    b.kind ? h('strong', { class: 'ops-callout-label' }, b.kind) : null,
                    renderBlocks(b.blocks, ctx, depth + 1));
            }
            return null;
        });
    }

    // ---------- 복사 ----------
    function copyText(text, btn, label, quiet) {
        const done = ok => {
            clearTimeout(btn._opsTimer);
            if (quiet) btn.setAttribute('data-copied', ok ? '링크를 복사했어요' : '주소창의 링크를 쓰세요');
            else btn.textContent = ok ? '복사했어요' : '복사 못 했어요';
            btn._opsTimer = setTimeout(() => {
                if (quiet) btn.removeAttribute('data-copied');
                else btn.textContent = label;
            }, 1600);
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(() => done(true), () => done(copyFallback(text)));
        } else {
            done(copyFallback(text));
        }
    }

    function copyFallback(text) {
        const ta = h('textarea', { readonly: true, style: 'position:fixed;top:-1000px;opacity:0' });
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { }
        ta.remove();
        return ok;
    }

    // ================= 찾기 =================
    const SKIP = /[\s·・\-_.,/\\()[\]{}'"“”‘’!?~:;<>|=+*#@`$%^&]/;
    const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
    const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ',
        'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
    const syl = c => {
        const k = c ? c.charCodeAt(0) - 0xAC00 : -1;
        return k >= 0 && k < 11172 ? k : -1;
    };
    const chr = k => String.fromCharCode(0xAC00 + k);

    // 띄어쓰기·문장부호를 뺀 글자 배열과, 각 글자의 원래 위치
    function prep(text) {
        const s = String(text == null ? '' : text);
        const chars = [];
        const pos = [];
        for (let i = 0; i < s.length; i++) {
            if (SKIP.test(s[i])) continue;
            chars.push(s[i].toLowerCase());
            pos.push(i);
        }
        return { chars, pos };
    }

    const norm = s => prep(s).chars.join('');
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // 치는 중인 마지막 글자: 끝마 → 끝말, 퐅 → 포트, ㅍ → 파·포·…
    function typingAlt(c) {
        const ci = CHO.indexOf(c);
        if (ci >= 0) return `[${chr(ci * 588)}-${chr(ci * 588 + 587)}]`;
        const k = syl(c);
        if (k < 0) return esc(c);
        const base = k - (k % 28);
        if (k % 28 === 0) return `[${chr(base)}-${chr(base + 27)}]`;
        const ji = CHO.indexOf(JONG[k % 28]);
        if (ji < 0) return esc(c);
        return `(?:${esc(c)}|${chr(base)}[${chr(ji * 588)}-${chr(ji * 588 + 587)}])`;
    }

    // 조사·어미를 뗀 줄기: 단어를 → 단어, 서버에서 → 서버, 추가하는 → 추가
    const SUFFIX = ['하려면', '하려고', '하는데', '으로', '에서', '에게', '부터', '까지', '하는', '하면', '하기', '해요',
        '이랑', '이나', '하고', '을', '를', '이', '가', '은', '는', '에', '의', '로', '와', '과', '도', '만', '랑', '할', '한'];
    function stemOf(n) {
        if (!/[가-힣]$/.test(n)) return '';
        for (const s of SUFFIX) if (n.length - s.length >= 2 && n.endsWith(s)) return n.slice(0, -s.length);
        return '';
    }

    // 검색어 → 낱말들. 여러 줄을 붙여 넣으면 스택 줄(at ...)은 뺌
    function termsOf(raw) {
        const text = raw.split(/\r?\n/).filter(l => !/^\s*at\s+\S/.test(l)).join(' ');
        const words = text.split(/[\s,;()[\]{}<>"'`|=]+/).filter(Boolean);
        const typing = !/\s$/.test(raw);
        const seen = new Set();
        const out = [];
        words.forEach((w, i) => {
            const n = norm(w);
            if (!n || seen.has(n) || out.length >= 40) return;
            const last = typing && i === words.length - 1;
            // 한 글자 영어·숫자와 낱자(ㅁ)는 너무 많이 걸림. 다만 치는 중인 낱자는 앞 글자와 함께 씀
            if (n.length < 2 && !/[가-힣]/.test(n)) return;
            seen.add(n);
            const alts = [last ? esc(n.slice(0, -1)) + typingAlt(n.slice(-1)) : esc(n)];
            const stem = stemOf(n);
            if (stem) alts.push(esc(stem));
            out.push({ n, re: new RegExp(alts.join('|')) });
        });
        return out;
    }

    // 찾기용 맨 글 (마크다운 기호를 뺌)
    function plainText(lines) {
        const out = [];
        let fence = false;
        lines.forEach(l => {
            if (isFence(l)) { fence = !fence; return; }
            if (fence) { out.push(l); return; }
            if (isSep(l)) return;
            out.push(plainInline(l
                .replace(/^\s*>\s?/, '')
                .replace(/^\[(참고|주의)\]\s*/, '$1 ')
                .replace(/^\s*(?:[-*]|\d+[.)])\s+/, '')
                .replace(/\s*\|\s*/g, ' ')));
        });
        return out.join('\n').trim();
    }

    const UNITS = [];
    DOCS.forEach(d => {
        d.nTitle = norm(d.title);
        d.nKeys = d.keywords.map(norm).join('|');
        d.nSum = norm(d.summary);
        d.units.forEach((u, i) => {
            u.doc = d;
            u.intro = i === 0;
            u.text = plainText(u.lines);
            u.nHead = norm(u.heading);
            u.nText = norm(u.text);
            UNITS.push(u);
        });
    });

    // 한 낱말이 한 절에 얼마나 잘 맞는지. 문서 제목·키워드·요약은 그 문서의 모든 절에 반만 더함
    function matchUnit(u, re) {
        let own = 0;
        if (u.nHead && re.test(u.nHead)) own = 3;
        else if (u.nText && re.test(u.nText)) own = 1;
        const d = u.doc;
        const doc = re.test(d.nTitle) ? 2.5 : re.test(d.nKeys) ? 2 : re.test(d.nSum) ? 1 : 0;
        if (u.intro) {
            const v = Math.max(own, doc);
            return { val: v, own: v > 0 };
        }
        return { val: Math.max(own, doc / 2), own: own > 0 };
    }

    // 결과: { terms(맞는 데가 있는 낱말), list: [{ unit, score }], partial(일부 낱말만 맞음) }
    function search(raw) {
        const terms = termsOf(raw);
        if (!terms.length) return null;
        const N = UNITS.length;
        const table = terms.map(t => {
            const vals = UNITS.map(u => matchUnit(u, t.re));
            const df = vals.filter(v => v.own).length;
            t.idf = df ? Math.log(1 + N / df) : 0;
            return vals;
        });
        const live = terms.filter(t => t.idf > 0);
        if (!live.length) return { terms: [], list: [], partial: false };
        const W = live.reduce((s, t) => s + t.idf, 0);
        const whole = norm(raw);
        const phrase = terms.length > 1 && whole.length >= 4 ? new RegExp(esc(whole)) : null;

        const score = need => {
            const out = [];
            UNITS.forEach((u, i) => {
                let s = 0;
                let cov = 0;
                let own = false;
                terms.forEach((t, k) => {
                    const v = table[k][i];
                    if (!t.idf || !v.val) return;
                    s += t.idf * v.val;
                    cov += t.idf;
                    if (v.own) own = true;
                });
                if (!own) return;
                cov /= W;
                if (cov < need - 1e-9) return;
                let bonus = 0;
                if (phrase) {
                    if (u.nHead && phrase.test(u.nHead)) bonus = 3 * W;
                    else if (phrase.test(u.nText)) bonus = 1.5 * W;
                }
                out.push({ unit: u, score: s * cov * cov + bonus });
            });
            return out;
        };

        const n = live.length;
        let list = score(n <= 2 ? 1 : n <= 4 ? 0.6 : 0.45);
        let partial = false;
        if (!list.length && n >= 2) {
            list = score(0.3);
            partial = list.length > 0;
        }
        list.sort((a, b) => b.score - a.score || a.unit.doc.index - b.unit.doc.index);
        if (list.length) {
            const top = list[0].score;
            list = list.filter(r => r.score >= top * 0.15).slice(0, 30);
        }
        // 표시는 드문 낱말에만 (error, server처럼 어디에나 있는 말까지 칠하면 읽기 어려움)
        const maxIdf = Math.max(...live.map(t => t.idf));
        const marks = live.filter(t => t.idf >= maxIdf * 0.45);
        return { terms: marks, list, partial };
    }

    // 맞는 부분을 <mark>로 감쌈 → [글, 요소, 글 …]
    function markText(text, terms) {
        const s = String(text);
        if (!terms || !terms.length) return [s];
        const p = prep(s);
        const joined = p.chars.join('');
        const ranges = [];
        terms.forEach(t => {
            const g = new RegExp(t.re.source, 'g');
            let m;
            let count = 0;
            while ((m = g.exec(joined)) && count++ < 60) {
                if (!m[0].length) { g.lastIndex++; continue; }
                ranges.push([p.pos[m.index], p.pos[m.index + m[0].length - 1] + 1]);
            }
        });
        if (!ranges.length) return [s];
        ranges.sort((a, b) => a[0] - b[0]);
        // 띄어쓰기·문장부호만 사이에 둔 표시는 하나로 이음 (connect ECONNREFUSED 127.0.0.2:8080 → 한 덩어리)
        const merged = [ranges[0].slice()];
        ranges.slice(1).forEach(([a, b]) => {
            const cur = merged[merged.length - 1];
            const gap = s.slice(cur[1], a);
            if (a <= cur[1] || [...gap].every(c => SKIP.test(c))) cur[1] = Math.max(cur[1], b);
            else merged.push([a, b]);
        });
        const out = [];
        let last = 0;
        merged.forEach(([a, b]) => {
            a = Math.max(a, last);
            if (b <= a) return;
            out.push(s.slice(last, a), h('mark', { class: 'ency-hit' }, s.slice(a, b)));
            last = b;
        });
        out.push(s.slice(last));
        return out.filter(x => x !== '');
    }

    // 결과 목록에 보일 한 줄: 가장 드문 낱말이 처음 나오는 곳 둘레
    function snippet(text, terms) {
        const flat = String(text || '').replace(/\s+/g, ' ').trim();
        if (!flat) return '';
        const p = prep(flat);
        const joined = p.chars.join('');
        let at = -1;
        for (const t of terms.slice().sort((a, b) => b.idf - a.idf)) {
            const m = t.re.exec(joined);
            if (m) { at = p.pos[m.index]; break; }
        }
        if (at < 0) return flat.length > 90 ? flat.slice(0, 90) + '…' : flat;
        let start = Math.max(0, at - 28);
        if (start > 0) {
            const sp = flat.lastIndexOf(' ', start);
            if (sp >= 0 && start - sp < 12) start = sp + 1;
        }
        const end = Math.min(flat.length, start + 110);
        return (start > 0 ? '…' : '') + flat.slice(start, end) + (end < flat.length ? '…' : '');
    }

    // 문서 속 글자에 표시 (복사 단추·링크 표시는 빼고)
    function markNodes(nodes, terms) {
        if (!terms || !terms.length) return;
        nodes.forEach(node => {
            const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
                acceptNode: t => (t.parentElement && t.parentElement.closest('.ops-code-bar, .ops-anchor, mark')
                    ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
            });
            const texts = [];
            while (walker.nextNode()) texts.push(walker.currentNode);
            texts.forEach(t => {
                const parts = markText(t.nodeValue, terms);
                if (parts.length === 1 && typeof parts[0] === 'string') return;
                t.replaceWith(...parts);
            });
        });
    }

    // ================= 상태 =================
    const state = {
        sel: DOC[store.get('ops-sel')] ? store.get('ops-sel') : DOCS[0].id,
        sec: '',
        terms: null, // 문서에 표시할 검색 낱말
        query: '',
        pane: 'list', // 좁은 화면에서 지금 보이는 쪽: list | detail
    };
    let results = null;
    let rows = []; // 왼쪽 목록에 지금 보이는 것 [{ doc, sec, hit }]

    const stacked = () => root.clientWidth < 700; // encyclopedia.css의 @container 너비와 같아야 함

    // ================= 고정 부분 =================
    const searchInput = h('input', {
        type: 'search',
        class: 'ency-search-input',
        autocomplete: 'off',
        spellcheck: 'false',
        enterkeyhint: 'search',
        placeholder: '문서 찾기, 오류 메시지 붙여 넣기',
        'aria-label': '끄투 운영 문서 찾기',
    });

    let autoTimer = 0;
    searchInput.addEventListener('input', () => {
        state.query = searchInput.value;
        update();
    });

    // 여러 줄 로그를 붙여 넣으면 입력칸이 줄바꿈을 지워 낱말이 붙어 버림 → 한 줄로 고쳐 넣음
    searchInput.addEventListener('paste', ev => {
        const text = ev.clipboardData && ev.clipboardData.getData('text');
        if (!text || !/\n/.test(text)) return;
        ev.preventDefault();
        const one = text.split(/\r?\n/)
            .filter(l => l.trim() && !/^\s*at\s+\S/.test(l))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 400);
        searchInput.setRangeText(one, searchInput.selectionStart, searchInput.selectionEnd, 'end');
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    searchInput.addEventListener('keydown', ev => {
        if (ev.key === 'Escape' && searchInput.value) {
            ev.stopPropagation();
            setQuery('');
        } else if (ev.key === 'Enter') {
            clearTimeout(autoTimer);
            if (results && results.list.length) openHit(results.list[0], true);
            if (stacked()) searchInput.blur(); // 휴대폰에서 자판을 내림
        } else if (ev.key === 'ArrowDown') {
            const cur = list.querySelector('.ency-li[aria-current="true"]') || list.querySelector('.ency-li');
            if (cur) { ev.preventDefault(); cur.focus(); }
        }
    });

    const clearBtn = h('button', {
        type: 'button', class: 'ency-search-clear', 'aria-label': '검색어 지우기', title: '지우기',
        onclick: () => { setQuery(''); searchInput.focus(); },
    }, '×');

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
            next.click(); // 문서·결과를 바로 보여 줌 (좁은 화면이면 목록에 남음: 아래 openRow)
        } else if (ev.key === 'ArrowUp') {
            searchInput.focus();
        }
    });

    const main = h('div', { class: 'ency-main' });

    const about = h('details', { class: 'ency-about' },
        h('summary', null, '이 문서들의 기준과 출처'),
        h('p', null, '원본 끄투(JJoriping/KKuTu)의 마지막 코드(2023년 3월)를 기준으로 썼어요. '
            + '운영 도움말(lshqqytiger/KKuTuManual), 저장소의 README, 닫힌 이슈에서 해결된 내용을 하나씩 확인해서 모았어요. '
            + '코드를 많이 고친 끄투는 파일 위치나 설정 이름이 다를 수 있어요.'),
        h('p', null, '참고한 이슈는 문서마다 맨 끝 출처에 모아 두었어요. 번호를 누르면 원래 글이 열려요.'),
        h('ul', { class: 'ops-about-links' },
            h('li', null, h('a', { href: REPO, target: '_blank', rel: 'noopener' }, '원본 끄투 저장소')),
            h('li', null, h('a', { href: 'https://github.com/lshqqytiger/KKuTuManual', target: '_blank', rel: 'noopener' }, '끄투 운영 도움말')),
            h('li', null, h('a', { href: `${REPO}/issues?q=is%3Aissue+state%3Aclosed`, target: '_blank', rel: 'noopener' }, '닫힌 이슈 목록'))));

    root.append(
        h('div', { class: 'ency-head' },
            h('div', null,
                h('h2', null, TAB, h('small', null, `${DOCS.length}개 문서`)),
                h('p', { class: 'ency-intro' }, '끄투 서버를 직접 여는 방법과 자주 나는 오류의 해결법이에요. 오류 메시지를 그대로 붙여 넣어 찾을 수 있어요.'))),
        h('div', { class: 'ency-layout' },
            h('div', { class: 'ency-side' },
                h('div', { class: 'ency-search', role: 'search' },
                    h('span', { class: 'ency-search-icon', 'aria-hidden': 'true' }),
                    searchInput,
                    clearBtn),
                status,
                list),
            main));

    function setQuery(q) {
        state.query = q;
        searchInput.value = q;
        update();
    }

    // 검색어가 바뀜: 목록을 새로 그리고, 잠깐 멈추면 가장 잘 맞는 절을 가운데에 띄움
    function update() {
        const q = state.query.trim();
        results = q ? search(q) : null;
        clearTimeout(autoTimer);
        if (!results && state.terms) {
            state.terms = null;
            renderMain();
        }
        renderSide();
        if (results && results.list.length && !stacked()) {
            autoTimer = setTimeout(() => openHit(results.list[0], false), 250);
        }
    }

    // ================= 왼쪽 목록 =================
    function renderSide() {
        const q = state.query.trim();
        clearBtn.hidden = !state.query;
        status.hidden = !results;
        if (results) {
            status.textContent = results.list.length
                ? (results.partial ? `‘${clip(q)}’와 딱 맞는 곳이 없어 비슷한 곳 ${results.list.length}개` : `‘${clip(q)}’ 찾은 결과 ${results.list.length}개`)
                : '';
        }
        const scroll = list.scrollTop;
        list.replaceChildren(...[results ? renderResults(q) : renderDocs()].flat(Infinity).filter(Boolean));
        list.scrollTop = scroll;
        markCurrent();
    }

    const clip = s => (s.length > 24 ? s.slice(0, 24) + '…' : s);

    function renderDocs() {
        rows = [];
        const out = [];
        let cat = null;
        DOCS.forEach(d => {
            if (d.category !== cat) {
                cat = d.category;
                out.push(h('div', { class: 'ency-group' }, cat));
            }
            const on = d.id === state.sel;
            rows.push({ doc: d, sec: '' });
            out.push(h('button', {
                type: 'button',
                class: 'ency-li',
                'data-id': d.id,
                'aria-current': String(on),
                onclick: () => select(d.id, '', true, null),
            }, h('span', { class: 'ency-li-title' }, d.title)));
            if (on && d.toc.length > 1) {
                out.push(h('div', { class: 'ops-toc', role: 'list', 'aria-label': d.title + ' 목차' },
                    d.toc.map(u => tocLink(d, u))));
            }
        });
        return out;
    }

    function tocLink(d, u) {
        return h('a', {
            class: 'ops-toc-li',
            role: 'listitem',
            href: hashFor(d.id, u.id),
            'data-sec': u.id,
            onclick: ev => {
                if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
                ev.preventDefault();
                select(d.id, u.id, true, null);
            },
        }, u.heading);
    }

    function renderResults(q) {
        if (!results.list.length) return noResults(q);
        const terms = results.terms;
        return results.list.map(r => {
            const u = r.unit;
            const d = u.doc;
            const on = d.id === state.sel && u.id === state.sec;
            return h('button', {
                type: 'button',
                class: 'ency-li ops-hit',
                'data-id': d.id,
                'aria-current': String(on),
                onclick: () => openHit(r, true),
            },
                h('span', { class: 'ency-li-title' }, markText(u.id ? u.heading : d.title, terms)),
                h('span', { class: 'ency-li-sub' }, u.id ? [d.title, u.parent ? ' · ' + u.parent : ''] : d.category),
                h('span', { class: 'ops-snip' }, markText(snippet(u.text || d.summary, terms), terms)));
        });
    }

    function noResults(q) {
        const errDocs = DOCS.filter(d => d.category === '오류 해결');
        return h('div', { class: 'ency-empty' },
            h('p', null, `‘${clip(q)}’와 맞는 문서가 없어요.`),
            h('p', { class: 'ency-tip' }, '오류 메시지는 처음 한두 줄이면 충분해요. 컴퓨터마다 다른 경로나 숫자는 지우고 찾아 보세요.'),
            errDocs.length ? h('p', { class: 'ency-tip' }, '오류 해결 문서: ', errDocs.map((d, i) => [
                i ? ', ' : '',
                h('button', { type: 'button', class: 'ency-link', onclick: () => goTo(d.id, '') }, d.title),
            ])) : null);
    }

    // 고른 항목을 목록에 표시하고, 목록 밖으로 나가 있으면 목록만 굴려서 보이게
    function markCurrent() {
        let cur = null;
        list.querySelectorAll('.ency-li[aria-current="true"]').forEach(b => { cur = cur || b; });
        if (!cur || list.scrollHeight <= list.clientHeight) return;
        const box = list.getBoundingClientRect();
        const top = Math.max(box.top, 0) + 8;
        const bottom = Math.min(box.bottom, window.innerHeight) - 8;
        const r = cur.getBoundingClientRect();
        if (bottom - top < r.height * 3) return;
        if (r.top < top) list.scrollTop -= top - r.top + 32;
        else if (r.bottom > bottom) list.scrollTop += r.bottom - bottom + 32;
    }

    // ================= 가운데: 문서 =================
    function renderMain() {
        const d = DOC[state.sel];
        if (!d.blocks) d.blocks = parseBlocks(d.body.split('\n'));
        const ctx = { doc: d, ids: d.ids.slice() };
        const body = h('div', { class: 'ops-body' }, renderBlocks(d.blocks, ctx, 0));
        const prev = DOCS[d.index - 1];
        const next = DOCS[d.index + 1];
        const summary = h('p', { class: 'ops-summary' }, d.summary);

        const article = h('article', { class: 'ency-detail ops-doc', 'aria-labelledby': 'ops-d-title' },
            h('button', { type: 'button', class: 'ency-back', onclick: backToList }, '← 목록'),
            h('div', { class: 'ency-eyebrow' }, d.category),
            h('h3', { class: 'ency-d-title', id: 'ops-d-title' }, d.title),
            d.summary ? summary : null,
            d.toc.length > 2 ? h('nav', { class: 'ops-toc-inline', 'aria-label': '이 문서의 목차' },
                h('strong', null, '이 문서에서'),
                h('ol', null, d.toc.map(u => h('li', null, tocLink(d, u))))) : null,
            body,
            h('nav', { class: 'ency-pager', 'aria-label': '앞뒤 문서' },
                prev ? h('button', { type: 'button', class: 'ency-prev', onclick: () => select(prev.id, '', true, null) },
                    h('small', null, '← 이전'), prev.title) : h('span'),
                next ? h('button', { type: 'button', class: 'ency-next', onclick: () => select(next.id, '', true, null) },
                    h('small', null, '다음 →'), next.title) : h('span')));

        main.replaceChildren(article, about);

        if (state.terms) {
            markNodes(sectionNodes(body, state.sec), state.terms);
            if (!state.sec) markNodes([summary], state.terms);
        }
    }

    const findHead = sec => [...main.querySelectorAll('.ops-h')].find(el => el.dataset.sec === sec) || null;

    // 한 절에 속한 요소들 (제목부터 같거나 높은 단계의 다음 제목 전까지). sec ''은 첫 제목 앞부분
    function sectionNodes(body, sec) {
        const out = [];
        if (!sec) {
            for (const el of body.children) {
                if (el.classList.contains('ops-h')) break;
                out.push(el);
            }
            return out;
        }
        const head = [...body.querySelectorAll('.ops-h')].find(el => el.dataset.sec === sec);
        if (!head) return out;
        const level = Number(head.dataset.level);
        out.push(head);
        for (let el = head.nextElementSibling; el; el = el.nextElementSibling) {
            if (el.classList.contains('ops-h') && Number(el.dataset.level) <= level) break;
            out.push(el);
        }
        return out;
    }

    // 고른 절이 보이게 굴림. 절이 없으면 문서 머리가 화면 위로 지나가 있을 때만 올림
    function reveal(open) {
        const head = state.sec ? findHead(state.sec) : null;
        if (head) {
            head.scrollIntoView({ block: 'start' });
            head.classList.remove('ops-flash');
            void head.offsetWidth;
            head.classList.add('ops-flash');
        } else if (main.getBoundingClientRect().top < 0 || (open && stacked())) {
            main.scrollIntoView({ block: 'start' });
        }
        spy();
    }

    // 목록에서 고르기. open이면 좁은 화면에서 문서 쪽으로 넘어감
    function select(id, sec, open, terms) {
        if (!DOC[id]) return;
        clearTimeout(autoTimer);
        state.sel = id;
        state.sec = sec && DOC[id].ids.includes(sec) ? sec : '';
        state.terms = terms || null;
        store.set('ops-sel', id);
        if (open && stacked()) state.pane = 'detail';
        root.classList.toggle('pane-detail', state.pane === 'detail');
        renderSide();
        renderMain();
        reveal(open);
    }

    function openHit(r, open) {
        select(r.unit.doc.id, r.unit.id, open, results ? results.terms : null);
    }

    function backToList() {
        state.pane = 'list';
        root.classList.remove('pane-detail');
        markCurrent();
        const cur = list.querySelector('.ency-li[aria-current="true"]');
        if (cur) cur.scrollIntoView({ block: 'center' });
        else root.scrollIntoView({ block: 'start' });
    }

    // 문서 속 링크·주소에서 바로 감 (찾는 중이면 검색을 끝냄)
    function goTo(id, sec) {
        if (!DOC[id]) return;
        if (state.query) {
            state.query = '';
            searchInput.value = '';
            results = null;
        }
        select(id, findSec(id, sec), true, null);
    }

    function findSec(id, sec) {
        if (!sec) return '';
        const ids = DOC[id].ids;
        if (ids.includes(sec)) return sec;
        const key = s => s.replace(/-/g, '');
        return ids.find(x => key(x) === key(slugify(sec))) || '';
    }

    // ================= 읽는 중인 절 표시 =================
    let spyFrame = 0;
    function spy() {
        if (!root.offsetParent || results) return;
        const toc = list.querySelectorAll('.ops-toc-li');
        if (!toc.length) return;
        const line = (parseFloat(getComputedStyle(main).scrollMarginTop) || 0) + 40;
        let cur = '';
        main.querySelectorAll('.ops-body .ops-h2').forEach(el => {
            if (el.getBoundingClientRect().top <= line) cur = el.dataset.sec;
        });
        let on = null;
        toc.forEach(a => {
            const is = a.dataset.sec === cur;
            a.setAttribute('aria-current', String(is));
            if (is) on = a;
        });
        // 읽는 절이 목록 밖으로 나가 있으면 목록만 굴림 (페이지는 그대로)
        if (on && list.scrollHeight > list.clientHeight) {
            const box = list.getBoundingClientRect();
            const r = on.getBoundingClientRect();
            if (r.top < box.top + 8) list.scrollTop -= box.top + 8 - r.top + 24;
            else if (r.bottom > box.bottom - 8) list.scrollTop += r.bottom - (box.bottom - 8) + 24;
        }
    }
    window.addEventListener('scroll', () => {
        if (spyFrame) return;
        spyFrame = requestAnimationFrame(() => { spyFrame = 0; spy(); });
    }, { passive: true });

    // ================= 주소 =================
    function readHash() {
        try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ''; }
    }

    function openFromHash() {
        const m = /^운영(?:\/(.*))?$/.exec(readHash());
        if (!m) return;
        if (typeof window.switchView === 'function') window.switchView(TAB);
        const rest = m[1] || '';
        const q = /^찾기\/(.+)$/.exec(rest);
        if (q) {
            setQuery(q[1]);
            if (results && results.list.length) openHit(results.list[0], true);
            return;
        }
        const [id, sec] = rest.split('/');
        if (DOC[id]) goTo(id, sec || '');
        else if (rest) {
            setQuery(rest);
            if (results && results.list.length) openHit(results.list[0], true);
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

    // 이 탭을 누르면 마우스 환경에서 바로 칠 수 있게. 다른 탭으로 가면 #운영 주소를 지움(새로 고침해도 그 탭에 남도록)
    document.querySelectorAll('.category-tab[data-category]').forEach(tab => {
        tab.addEventListener('click', () => {
            if (tab.dataset.category === TAB) {
                if (window.matchMedia && matchMedia('(pointer: fine)').matches) searchInput.focus({ preventScroll: true });
                return;
            }
            if (/^운영(\/|$)/.test(readHash())) {
                try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
            }
        });
    });

    window.addEventListener('hashchange', openFromHash);
    renderSide();
    renderMain();
    openFromHash();
})();
