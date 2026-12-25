// marble/ 폴더의 파일 목록과 크기를 marble/assets.json으로 만든다 (로딩 화면이 미리 불러올 목록).
// 게임 파일을 바꾼 뒤에는:  node tools/build-marble-manifest.js
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', 'marble');
const skip = new Set(['assets.json']);
const files = [];
(function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) { walk(full); continue; }
        const rel = path.relative(root, full).split(path.sep).join('/');
        if (skip.has(rel) || !/\.(js|css|mp3|txt|png|jpg|svg|woff2?)$/i.test(rel)) continue;
        const kind = /\.mp3$/i.test(rel) ? (rel.startsWith('voice/') ? 'voice' : 'sound') : 'code';
        files.push({ p: rel, s: fs.statSync(full).size, k: kind });
    }
})(root);
// 소리와 코드가 먼저, 서버 이름 음성이 마지막
files.sort((a, b) => (a.p.startsWith('voice/servers/') - b.p.startsWith('voice/servers/')) || a.p.localeCompare(b.p));
fs.writeFileSync(path.join(root, 'assets.json'), JSON.stringify({ built: new Date().toISOString().slice(0, 10), files }));
console.log(files.length + '개, ' + (files.reduce((n, f) => n + f.s, 0) / 1048576).toFixed(1) + 'MB');
