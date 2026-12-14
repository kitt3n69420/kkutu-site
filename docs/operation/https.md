---
title: HTTPS(SSL) 적용하기
category: 공개하기
order: 70
summary: 인증서를 global.json에 연결해서 https와 wss로 접속하게 해요. 자주 나는 오류도 함께 정리했어요.
keywords: ssl, https, tls, 인증서, letsencrypt, zerossl, pem, pfx, fullchain, chain, wss, 443, IS_SECURED, SSL_OPTIONS, mixed content, no start line, EADDRINUSE 443
---

## 준비할 것

- 도메인. 인증서는 도메인에 발급돼요.
- 인증서 파일: 개인 키, 인증서, (있으면) 체인 또는 CA 번들. Let's Encrypt, ZeroSSL 등에서 무료로 받을 수 있어요.
- 443 포트 개방. [외부 접속](doc:external-access)에서 연 포트에 443을 더해요.

## global.json 설정

```json
"IS_SECURED": true,
"SSL_OPTIONS": {
    "PRIVKEY": "C:/ssl/privkey.pem",
    "CERT": "C:/ssl/fullchain.pem",
    "CA": "",
    "PFX": "",
    "isPFX": false,
    "isCA": false
}
```

- 값에는 파일 내용이 아니라 **파일 경로**를 넣어요. Windows 경로는 `/`로 쓰거나 `\\`로 써요. JSON 안에서 `\` 하나는 문법 오류예요.
- 체인 파일이 따로 있으면 `CA`에 경로를 넣고 `isCA`를 `true`로 해요. Let's Encrypt처럼 체인이 합쳐진 `fullchain.pem`이 있으면 그걸 `CERT`에 넣으면 돼요.
- 인증서가 `.pfx` 파일 하나라면 `isPFX`를 `true`로 하고 `PFX`에 경로를 넣어요.

저장하고 서버를 다시 켜면 이렇게 바뀌어요.

- 웹 서버가 443도 열고, http로 들어오면 https로 넘겨요.
- 게임 서버(8080)와 채널(8496)도 같은 인증서로 wss를 써요. 포트 번호는 그대로예요.

## 자주 나는 오류

### `PEM routines:get_name:no start line`

`CERT`나 `PRIVKEY`에 엉뚱한 파일이 들어갔어요. 키와 인증서가 서로 바뀌지 않았는지 보고, 인증서 자리에 `-chain.pem`이나 `fullchain.pem`을 넣어 보세요. 이슈에서는 체인 파일을 넣어서 해결했어요 ([#549](issue:549)).

### `bind EADDRINUSE ... 443`, 또는 접속하면 403

다른 프로그램이 443 포트를 쓰고 있어요. VMware와 IIS가 자주 그래요 ([#835](issue:835), [#820](issue:820)). 어떤 프로그램인지 찾는 방법은 [서버가 안 켜질 때](doc:err-start#포트가-이미-쓰이고-있어요-eaddrinuse)에 있어요.

### 브라우저 콘솔에 `Mixed Content ... insecure WebSocket endpoint 'ws://...'`

페이지는 https인데 게임 서버는 ws로 연결하려는 거예요. `IS_SECURED`가 `true`인지 확인하고 서버를 다시 켜요. 클라우드 IDE나 프록시가 앞에서 https를 대신 처리하는 경우에는 끄투가 그 사실을 몰라서 생기는데, 이때는 코드를 고치거나 프록시 설정이 필요해요 ([#1048](issue:1048)).

### Cloudflare 프록시를 켰더니 방에 못 들어가요

[외부 접속의 Cloudflare 부분](doc:external-access#cloudflare를-쓸-때)을 보세요.

## 출처

- 끄투 소스 `Server/lib/sub/secure.js`, `Server/lib/Web/main.js`, `Server/lib/Game/master.js`
- 이슈 [#549](issue:549), [#820](issue:820), [#835](issue:835), [#941](issue:941), [#1048](issue:1048)
