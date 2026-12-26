// 끄투마블 입장권 서명 키 만들기 (ECDSA P-256)
//   node tools/marble-keygen.js
// - 개인키 JWK를 worker/.dev.vars에 MARBLE_TICKET_KEY로 적는다 (.gitignore에 들어 있음, 커밋되지 않음)
// - 공개키를 marble/p2p/auth.js의 TICKET_PUBLIC_KEY에 적는다
// 그 다음 Worker에 secret으로 넣는다:
//   cd worker && npx wrangler secret put MARBLE_TICKET_KEY   (붙여 넣을 값: .dev.vars의 따옴표 안 JSON)
// 키를 바꾸면 그 전에 받은 입장권은 모두 쓸 수 없게 된다 (모두 새로고침해야 함).
const fs = require('fs');
const path = require('path');
const { webcrypto } = require('crypto');

(async () => {
    const root = path.resolve(__dirname, '..');
    const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const priv = await webcrypto.subtle.exportKey('jwk', pair.privateKey);
    const pub = await webcrypto.subtle.exportKey('jwk', pair.publicKey);
    const privJson = JSON.stringify({ kty: priv.kty, crv: priv.crv, x: priv.x, y: priv.y, d: priv.d });

    const varsPath = path.join(root, 'worker', '.dev.vars');
    let vars = fs.existsSync(varsPath) ? fs.readFileSync(varsPath, 'utf8') : '';
    vars = vars.split(/\r?\n/).filter(l => l && !l.startsWith('MARBLE_TICKET_KEY=')).join('\n');
    vars = (vars ? vars + '\n' : '') + `MARBLE_TICKET_KEY='${privJson}'\n`;
    fs.writeFileSync(varsPath, vars);

    const authPath = path.join(root, 'marble', 'p2p', 'auth.js');
    const src = fs.readFileSync(authPath, 'utf8');
    const re = /const TICKET_PUBLIC_KEY = \{[^}]*\};/;
    if (!re.test(src)) throw new Error('auth.js에서 TICKET_PUBLIC_KEY를 찾지 못했습니다.');
    fs.writeFileSync(authPath, src.replace(re, `const TICKET_PUBLIC_KEY = { kty: 'EC', crv: 'P-256', x: '${pub.x}', y: '${pub.y}' };`));

    console.log('개인키 → worker/.dev.vars (MARBLE_TICKET_KEY)');
    console.log('공개키 → marble/p2p/auth.js (TICKET_PUBLIC_KEY)');
    console.log('다음: cd worker && npx wrangler secret put MARBLE_TICKET_KEY');
})().catch(e => { console.error(e); process.exit(1); });
