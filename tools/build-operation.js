#!/usr/bin/env node
// docs/operation/*.md → data/operation.js (window.kkutuOperation)
// 사용: 저장소 맨 위에서 `node tools/build-operation.js`
// 문서 형식은 docs/operation/README.md. 의존성 없음.
// 고장 난 doc: 링크, 모르는 분류, 이모지처럼 사이트에서 깨질 것은 경고로 알려 줌 (--strict면 실패로 끝냄)
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'docs', 'operation');
const OUT = path.join(ROOT, 'data', 'operation.js');
const CATEGORIES = ['시작하기', '설치', '공개하기', '운영·관리', '오류 해결', '참고'];
const strict = process.argv.includes('--strict');

const warnings = [];
const warn = (file, msg) => warnings.push(`${file}: ${msg}`);

// operation.js의 slugify와 같아야 함 (README의 절 주소 규칙)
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

// 코드 블록 밖의 ##, ### 제목과 그 주소 (겹치면 -2, -3)
function headingIds(lines) {
    const ids = [];
    const seen = {};
    let fence = false;
    lines.forEach(line => {
        if (/^\s*```/.test(line)) { fence = !fence; return; }
        if (fence) return;
        const m = /^(##|###)\s+(.+?)\s*$/.exec(line);
        if (!m) return;
        let id = slugify(m[2]) || 'section';
        if (seen[id]) id += '-' + (++seen[id]);
        else seen[id] = 1;
        ids.push(id);
    });
    return ids;
}

function parseFrontMatter(text, file) {
    const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
    if (!m) {
        warn(file, '머리말(---)이 없어요');
        return { meta: {}, body: text };
    }
    const meta = {};
    m[1].split(/\r?\n/).forEach(line => {
        const kv = /^([A-Za-z_]+)\s*:\s*(.*)$/.exec(line);
        if (kv) meta[kv[1]] = kv[2].trim();
        else if (line.trim()) warn(file, `머리말 줄을 읽지 못했어요: ${line}`);
    });
    return { meta, body: text.slice(m[0].length) };
}

// 이모지 (한글·기호 문자는 건드리지 않음)
const EMOJI = /\p{Extended_Pictographic}/u;

const files = fs.readdirSync(SRC).filter(f => f.endsWith('.md') && f.toLowerCase() !== 'readme.md').sort();
const docs = files.map(file => {
    const text = fs.readFileSync(path.join(SRC, file), 'utf8').replace(/^﻿/, '');
    const { meta, body } = parseFrontMatter(text, file);
    const id = file.replace(/\.md$/, '');
    if (!/^[a-z0-9-]+$/.test(id)) warn(file, '파일 이름은 영어 소문자, 숫자, - 만 써요');
    if (!meta.title) warn(file, 'title이 없어요');
    if (!CATEGORIES.includes(meta.category)) warn(file, `모르는 분류: ${meta.category}`);
    const order = Number(meta.order);
    if (!Number.isFinite(order)) warn(file, `order가 숫자가 아니에요: ${meta.order}`);
    if (!meta.summary) warn(file, 'summary가 없어요');
    return {
        id,
        title: meta.title || id,
        category: CATEGORIES.includes(meta.category) ? meta.category : '참고',
        order: Number.isFinite(order) ? order : 999,
        summary: meta.summary || '',
        keywords: (meta.keywords || '').split(/\s*,\s*/).filter(Boolean),
        body: body.replace(/\r\n/g, '\n').replace(/\s+$/, '') + '\n',
    };
}).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

// 링크와 문법 검사
const ANCHORS = {};
docs.forEach(d => { ANCHORS[d.id] = new Set(headingIds(d.body.split('\n'))); });

docs.forEach(d => {
    const file = d.id + '.md';
    const lines = d.body.split('\n');
    let fence = false;
    lines.forEach((line, i) => {
        const at = `${i + 1}째 줄`;
        if (/^\s*```/.test(line)) { fence = !fence; return; }
        if (EMOJI.test(line)) warn(file, `${at}: 이모지가 있어요`);
        if (fence) return;
        if (/^(#|####+)\s/.test(line)) warn(file, `${at}: ##, ### 제목만 써요`);
        if (/<\/?[a-z][^>]*>/i.test(line.replace(/`[^`]*`/g, ''))) warn(file, `${at}: HTML 태그가 있어요`);
        if (/!\[/.test(line.replace(/`[^`]*`/g, ''))) warn(file, `${at}: 그림은 쓰지 않아요`);
        const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
        let m;
        while ((m = re.exec(line.replace(/`[^`]*`/g, s => ' '.repeat(s.length))))) {
            const href = m[2];
            if (/^(issue|pr):\d+$/.test(href) || /^https?:\/\//.test(href)) continue;
            const dm = /^doc:([a-z0-9-]+)(?:#(.+))?$/.exec(href);
            if (!dm) { warn(file, `${at}: 모르는 링크 ${href}`); continue; }
            if (!ANCHORS[dm[1]]) { warn(file, `${at}: 없는 문서 ${dm[1]}`); continue; }
            if (dm[2] && !ANCHORS[dm[1]].has(dm[2])) warn(file, `${at}: ${dm[1]}에 없는 절 #${dm[2]}`);
        }
    });
    if (fence) warn(file, '닫히지 않은 코드 블록이 있어요');
});

const header = '// 만들어지는 파일이에요. 직접 고치지 말고 docs/operation/*.md를 고친 뒤\n'
    + '// `node tools/build-operation.js`를 실행하세요.\n';
fs.writeFileSync(OUT, header + 'window.kkutuOperation = ' + JSON.stringify({ docs }, null, 1) + ';\n');

console.log(`data/operation.js: 문서 ${docs.length}개`);
docs.forEach(d => console.log(`  ${String(d.order).padStart(3)}  ${d.category}\t${d.id}\t${d.title}`));
if (warnings.length) {
    console.warn(`\n경고 ${warnings.length}개`);
    warnings.forEach(w => console.warn('  ' + w));
    if (strict) process.exit(1);
}
