// =====================================================================
// 공정성 도구: SHA-256, 해시 체인(commit-reveal 난수), ECDSA 서명
//
// 난수 방식 (서버 없이 아무도 결과를 미리 알 수 없게)
//   - 게임 시작 전 각 플레이어가 비밀값 s를 정하고 x0 = s, x(j+1) = H(xj)로
//     x0..xN을 만든 뒤 맨 끝 xN(= head)만 공개한다. (commit)
//   - k번째 난수 이벤트마다 각자 x(N-1-k)를 공개한다. (reveal)
//     받은 쪽은 H(공개값) == 직전 공개값(처음엔 head)인지 확인 → 위조 불가
//   - 이벤트 난수 = H(게임ID | k | 모든 참가자의 공개값)
//     → 한 명이라도 정직하면 결과를 미리 알거나 고를 수 없다.
//   - 공개는 "그 이벤트가 필요해진 순간"에만 한다. 그래서 결과를 알면 안 되는
//     선택(홀짝 예측 등)은 공개 전에 이미 확정되어 있다.
//
// 선택(구매/턴 넘기기 등)은 각자 ECDSA P-256 키로 서명해서 보낸다.
// 연결이 끊긴 사람의 마지막 선택을 다른 사람이 대신 전달해도 위조할 수 없다.
// =====================================================================
(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.Fair = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // ── SHA-256 (동기, 순수 JS) ─────────────────────────────────────
    const K = new Uint32Array([
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]);
    const W = new Uint32Array(64);

    /** @param {Uint8Array} msg @returns {Uint8Array} 32바이트 */
    function sha256(msg) {
        const len = msg.length;
        const total = ((len + 9 + 63) >> 6) << 6;
        const buf = new Uint8Array(total);
        buf.set(msg);
        buf[len] = 0x80;
        const bitLenHi = Math.floor(len / 0x20000000);
        const bitLenLo = (len << 3) >>> 0;
        buf[total - 8] = (bitLenHi >>> 24) & 0xff; buf[total - 7] = (bitLenHi >>> 16) & 0xff;
        buf[total - 6] = (bitLenHi >>> 8) & 0xff;  buf[total - 5] = bitLenHi & 0xff;
        buf[total - 4] = (bitLenLo >>> 24) & 0xff; buf[total - 3] = (bitLenLo >>> 16) & 0xff;
        buf[total - 2] = (bitLenLo >>> 8) & 0xff;  buf[total - 1] = bitLenLo & 0xff;

        let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
        let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
        for (let off = 0; off < total; off += 64) {
            for (let i = 0; i < 16; i++) {
                const j = off + i * 4;
                W[i] = (buf[j] << 24) | (buf[j + 1] << 16) | (buf[j + 2] << 8) | buf[j + 3];
            }
            for (let i = 16; i < 64; i++) {
                const a = W[i - 15], b = W[i - 2];
                const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
                const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
                W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
            }
            let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
            for (let i = 0; i < 64; i++) {
                const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
                const ch = (e & f) ^ (~e & g);
                const t1 = (h + S1 + ch + K[i] + W[i]) | 0;
                const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
                const mj = (a & b) ^ (a & c) ^ (b & c);
                const t2 = (S0 + mj) | 0;
                h = g; g = f; f = e; e = (d + t1) | 0;
                d = c; c = b; b = a; a = (t1 + t2) | 0;
            }
            h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
            h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
        }
        const out = new Uint8Array(32);
        [h0, h1, h2, h3, h4, h5, h6, h7].forEach((v, i) => {
            out[i * 4] = (v >>> 24) & 0xff; out[i * 4 + 1] = (v >>> 16) & 0xff;
            out[i * 4 + 2] = (v >>> 8) & 0xff; out[i * 4 + 3] = v & 0xff;
        });
        return out;
    }

    // ── 변환 ───────────────────────────────────────────────────────
    const enc = new TextEncoder();
    const utf8 = (str) => enc.encode(str);

    function toHex(bytes) {
        let s = '';
        for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, '0');
        return s;
    }

    function fromHex(hex) {
        if (typeof hex !== 'string' || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) return null;
        const out = new Uint8Array(hex.length / 2);
        for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
        return out;
    }

    function toB64(bytes) {
        let s = '';
        for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
        return btoa(s);
    }

    function fromB64(b64) {
        try {
            const s = atob(b64);
            const out = new Uint8Array(s.length);
            for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
            return out;
        } catch (e) { return null; }
    }

    const sha256Hex = (str) => toHex(sha256(utf8(str)));

    function randomBytes(n) {
        const b = new Uint8Array(n);
        globalThis.crypto.getRandomValues(b);
        return b;
    }

    const randomId = (bytes = 8) => toHex(randomBytes(bytes));

    // ── 해시 체인 ──────────────────────────────────────────────────
    // 한 게임에서 쓸 수 있는 난수 이벤트 수 (보통 한 판 300~1500회)
    const CHAIN_LENGTH = 8192;

    class HashChain {
        constructor(length = CHAIN_LENGTH) {
            this.length = length;
            this.data = new Uint8Array((length + 1) * 32);
            this.data.set(randomBytes(32), 0);
            for (let j = 1; j <= length; j++) {
                this.data.set(sha256(this.data.subarray((j - 1) * 32, j * 32)), j * 32);
            }
        }
        /** 공개할 머리값 xN */
        head() { return toHex(this.data.subarray(this.length * 32)); }
        /** k번째 이벤트에 공개할 값 x(N-1-k) — 범위 밖이면 null */
        reveal(k) {
            const j = this.length - 1 - k;
            if (!Number.isInteger(k) || j < 0) return null;
            return toHex(this.data.subarray(j * 32, (j + 1) * 32));
        }
    }

    /**
     * 상대가 공개한 값 검증기. head에서 시작해 알려진 값들을 기억하고,
     * 새 값 v(k)는 "k보다 작은 가장 가까운 알려진 값"까지 해시해서 확인한다.
     */
    class RevealVerifier {
        constructor(headHex, length = CHAIN_LENGTH) {
            this.length = length;
            this.known = new Map([[-1, headHex]]); // k → hex (head는 -1)
        }
        has(k) { return this.known.has(k); }
        get(k) { return this.known.get(k); }
        /** 올바르면 저장하고 true */
        accept(k, hex) {
            if (!Number.isInteger(k) || k < 0 || k >= this.length) return false;
            if (this.known.has(k)) return this.known.get(k) === hex;
            let bytes = fromHex(hex);
            if (!bytes || bytes.length !== 32) return false;
            let lower = -1;
            for (const key of this.known.keys()) if (key < k && key > lower) lower = key;
            for (let i = k; i > lower; i--) bytes = sha256(bytes);
            if (toHex(bytes) !== this.known.get(lower)) return false;
            this.known.set(k, hex);
            return true;
        }
    }

    /** 이벤트 k의 공통 난수 시드 (참가자 순서는 정해진 순서, 빠진 사람은 '-') */
    function combineReveals(gameId, k, parts) {
        return sha256Hex(`${gameId}|${k}|${parts.map(v => v || '-').join('|')}`);
    }

    // ── ECDSA P-256 서명 ───────────────────────────────────────────
    const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
    const SIGN = { name: 'ECDSA', hash: 'SHA-256' };

    async function generateSigningKeys() {
        const pair = await globalThis.crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
        const jwk = await globalThis.crypto.subtle.exportKey('jwk', pair.publicKey);
        return { privateKey: pair.privateKey, publicJwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y } };
    }

    async function importPublicKey(jwk) {
        if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || typeof jwk.x !== 'string' || typeof jwk.y !== 'string') {
            throw new Error('잘못된 공개키');
        }
        return globalThis.crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, ext: true }, ALG, true, ['verify']);
    }

    async function sign(privateKey, text) {
        const sig = await globalThis.crypto.subtle.sign(SIGN, privateKey, utf8(text));
        return toB64(new Uint8Array(sig));
    }

    async function verify(publicKey, text, sigB64) {
        const sig = fromB64(sigB64);
        if (!sig) return false;
        try {
            return await globalThis.crypto.subtle.verify(SIGN, publicKey, sig, utf8(text));
        } catch (e) {
            return false;
        }
    }

    return {
        sha256, sha256Hex, utf8, toHex, fromHex, toB64, fromB64, randomBytes, randomId,
        CHAIN_LENGTH, HashChain, RevealVerifier, combineReveals,
        generateSigningKeys, importPublicKey, sign, verify
    };
});
