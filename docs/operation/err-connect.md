---
title: 접속·게임이 안 될 때
category: 오류 해결
order: 210
summary: 서버는 켜졌는데 접속 화면이 안 열리거나, 불러오는 중에 멈추거나, 방에 못 들어갈 때 증상별로 원인을 찾아요.
keywords: Upgrade Required, 426, 불러오는 중, 앞으로 1, 서버와의 연결이 종료되었습니다, 1006, WebSocket is closed before the connection is established, 연결 중 문제가 발생했습니다, 방과 연결하는 중, 방 만들기, 방 입장, Mixed Content, insecure WebSocket endpoint, Cloudflare, in_kkutu.min.js 404, 127.0.0.2, 공유기 설정 화면, 서버 오프라인, 회색, 채널 목록, /servers, list null, 로그인 풀림, 409 이미 접속 중, 408, 서버 제한 인원을 초과, ERR_CONNECTION_REFUSED, ERR_CONNECTION_TIMED_OUT, 접속 안 돼요, 외부 접속
---

접속 문제는 서버 로그보다 **브라우저 개발자 도구**를 먼저 보는 게 빨라요. 접속 화면에서 `F12`를 누르고 **Console** 탭의 빨간 글씨를 읽어요 ([#21](issue:21), [#288](issue:288), [#1069](issue:1069)). 서버가 아예 안 켜졌다면 [서버가 안 켜질 때](doc:err-start)를 먼저 보세요. 포트와 방화벽은 [외부에서 접속하게 하기](doc:external-access)에 정리했어요.

## `Upgrade Required`

접속하니 `Upgrade Required`라는 글만 보여요 ([#981](issue:981), [#370](issue:370)).

**원인** 게임 서버 포트(8080, 8496)로 들어갔어요. 이 포트는 웹소켓 전용이라 브라우저로 열면 이 글만 나와요. 웹 서버는 **80 포트**예요.

**해결** 포트를 붙이지 말고 접속해요 ([#981](issue:981)).

```text
http://localhost/
http://127.0.0.1/
http://내.IP.주소/
http://내도메인/
```

`global.json`의 `MAIN_PORTS`는 웹 서버가 아니라 게임 서버 포트예요 ([#370](issue:370)). 포트 없이 들어가도 같은 글이 나온다면 Node.js 버전이 안 맞는 경우가 있어요. 12.22.9 이상에서 그랬다는 답변이 있었어요 ([#769](issue:769)). [서버가 안 켜질 때](doc:err-start#game-server-1-has-an-error-error-connect-econnrefused-1270028080)의 Node.js 항목을 보세요.

## 127.0.0.1로 들어갔는데 끄투가 아닌 다른 페이지가 나와요

**원인** 같은 컴퓨터의 80 포트를 다른 웹 서버가 쓰고 있어요. 이슈에서는 Bitnami를 지우자 끄투 페이지가 나왔어요 ([#370](issue:370)). Apache가 8080 포트에서 `It works!`를 보여 준 사례도 있어요 ([#139](issue:139)).

**해결** 그 프로그램을 끄거나 지워요. 어떤 프로그램인지 찾는 법은 [포트가 이미 쓰이고 있어요](doc:err-start#포트가-이미-쓰이고-있어요-eaddrinuse)에 있어요.

## 주소가 `127.0.0.2`로 열렸어요

```text
Refused to execute script from 'http://127.0.0.2/js/in_kkutu.min.js' because its MIME type ('text/html') is not executable
```

**원인** 접속 주소가 `127.0.0.2`예요. 이 주소는 웹 서버와 게임 서버를 잇는 내부 주소라서 브라우저로 쓰면 안 돼요(README). 이슈에서는 `127.0.0.1`로 바꾸자 열렸어요 ([#1140](issue:1140)).

**해결** 주소창에 `http://127.0.0.1` 또는 `http://localhost`를 써요.

## `in_kkutu.min.js` 404

```text
Failed to load resource: the server responded with a status of 404 (Not Found)
in_kkutu.min.js:1
```

**괜찮아요.** 이 파일은 Grunt가 만들지 않고 끄투 화면의 구성 요소도 아니라서 이 404는 끄투 동작에 영향이 없어요. 답변자가 확인했어요 ([#1048](issue:1048)). 이 줄 때문에 멈춘 게 아니니 콘솔의 **다른 오류**를 찾으세요. 주소가 `127.0.0.2`였다면 바로 위 항목이에요.

## 불러오는 중... 앞으로 1에서 멈춰요

서버를 골랐더니 "불러오는 중... 앞으로 1"만 나오고 넘어가지 않아요. 브라우저가 **게임 서버에 웹소켓으로 연결하는 중** 막힌 거예요. 콘솔에 뜨는 글에 따라 갈려요.

| 콘솔에 보이는 것 | 원인 | 해결 |
|---|---|---|
| `WebSocket connection to 'ws://...:8080/...' failed: ... ERR_CONNECTION_REFUSED` 또는 `ERR_CONNECTION_TIMED_OUT` | 8080 포트가 막혔거나 게임 서버가 안 켜졌어요 ([#130](issue:130), [#590](issue:590)) | [외부에서 접속하게 하기](doc:external-access)에서 8080을 열고, 게임 서버 로그를 확인해요 |
| `Mixed Content: ... insecure WebSocket endpoint 'ws://...'` | https 페이지에서 ws로 연결해요 ([#1048](issue:1048)) | 아래 Mixed Content 항목 |
| 아무 오류도 없어요 | 서버 쪽 오류예요. 게임 서버 로그를 봐요 | 아래 안내 |
| `ERR_CONNECTION_...`인데 나만 안 돼요 | 공유기나 방화벽 문제 ([#633](issue:633)) | 아래 "나는 되는데 다른 사람은 안 돼요" |

콘솔에 아무것도 없을 때는 서버 로그를 봐요. 게임 서버 로그에 아래 오류가 있는지 확인해요.

- `ERROR OCCURRED ON THE MASTER!` 다음의 `TypeError: Cannot read property 'replace' of undefined`가 `master.js:444`에서 나면 두 가지 원인이 있었어요.
  - 로그인한 계정의 닉네임이 비어 있어요. 별명 바꾸기 PR을 받은 뒤 디스코드로 로그인한 사례예요. [로그인이 안 될 때](doc:err-login)를 보세요 ([#1039](issue:1039), [#1144](issue:1144)).
  - Node.js, PostgreSQL, pg 버전이 안 맞아요. 이 경우 같은 로그에 `handleRowDescription`이 보여요 ([#1069](issue:1069), [서버가 안 켜질 때](doc:err-start#cannot-read-property-replace-of-undefined-handlerowdescription)).
- `Unknown authenticationOk message type`: 버전 문제예요 ([서버가 안 켜질 때](doc:err-start#unknown-authenticationok-message-typemessage)).

> [참고] 소스를 고친 뒤 갑자기 멈췄다면 고친 파일을 의심하세요. jQuery 같은 화면 쪽 소스 파일을 건드리면 1에서 멈춘다는 답변이 있었어요 ([#590](issue:590)). GM 레벨 시스템을 넣다가 멈춘 사례도 있었어요 ([#1025](issue:1025)). 고친 화면 스크립트는 `Server/lib` 폴더에서 `grunt default pack`으로 다시 묶어야 해요 ([Node.js 설치하기](doc:nodejs)).

## 서버와의 연결이 종료되었습니다. (#1006)

```text
서버와의 연결이 종료되었습니다. (#1006)
```

**뜻** 브라우저와 게임 서버의 웹소켓이 끊겼어요. 괄호 안 숫자는 끊긴 이유 코드예요(코드). `#1006`은 비정상적으로 끊겼다는 뜻이라서 이 숫자만으로는 원인을 알 수 없어요. 아래에서 상황에 맞는 걸 찾으세요.

- **웹 서버 로그에 `ECONNREFUSED 127.0.0.2:8080`이 있어요.** 게임 서버가 안 열린 거예요. [서버가 안 켜질 때](doc:err-start#game-server-1-has-an-error-error-connect-econnrefused-1270028080)를 보세요. 최신 Node.js 때문에 이런 증상이 났고 Node.js를 12로 낮춰 해결한 사례가 있어요 ([#806](issue:806), [#982](issue:982)).
- **나는 되는데 다른 사람만 이래요.** 아래 항목을 보세요.
- **localhost는 되고 외부에서만 이래요.** 8080과 8496이 안 열렸어요 ([#1054](issue:1054)).
- **서버 목록의 원이 회색이에요.** 아래 "서버 목록이 회색이에요" 항목을 보세요.
- **Linux에서 켰어요.** 일반 사용자 계정은 1024 미만 포트(80)를 쓸 수 없어요. `sudo`로 켜거나 nginx 같은 웹 서버로 리버스 프록시를 두라는 답변이 있었어요 ([#702](issue:702)).

## 나는 되는데 다른 사람은 안 돼요

내 컴퓨터(localhost, 같은 공유기 안)에서는 되는데 외부 사람이 "불러오는 중... 앞으로 1"에서 멈추거나 `#1006`으로 끊겨요 ([#590](issue:590), [#894](issue:894), [#1054](issue:1054)).

**원인** 웹 서버 포트(80)만 열고 게임 서버 포트를 안 열었어요. 열어야 하는 포트는 이래요.

- 웹 서버: 80 (https면 443)
- 게임 서버: `MAIN_PORTS`의 포트 (기본 8080)
- 게임 채널: 게임 서버 포트 + 416 + 채널 번호 (기본 8496). 채널을 늘렸다면 그만큼 더 열어요 ([#146](issue:146)).

**해결** 공유기 포트포워딩과 Windows 방화벽 인바운드 규칙에서 모두 열어요. 자세한 순서는 [외부에서 접속하게 하기](doc:external-access)에 있어요. 공유기가 외부 포트와 내부 포트가 같으면 안 된다고 하거나 8080을 막고 있다면 DMZ를 쓰거나 공유기를 바꾸라는 답변이 있었어요 ([#894](issue:894)). 포트 번호를 바꿔서 해결한 사례도 있어요 ([#590](issue:590)).

## 방 만들기·입장이 "방과 연결하는 중..."에서 멈춰요

```text
WebSocket is closed before the connection is established
연결 중 문제가 발생했습니다!
```

**원인** 로비까지는 되는데 방에 들어갈 때 쓰는 **8496 포트**가 막혔어요. 같은 공유기 안에서는 되고 외부에서만 안 되는 증상이에요 ([#1044](issue:1044)).

**해결** 8496 포트를 열어요 ([외부에서 접속하게 하기](doc:external-access)). Cloudflare 프록시를 켜 놓았을 때도 방 만들기와 입장이 안 돼요. 아래 Cloudflare 항목을 보세요(README).

## `Mixed Content ... insecure WebSocket endpoint 'ws://...'`

```text
Mixed Content: The page at 'https://...' was loaded over HTTPS, but attempted to connect to the insecure WebSocket endpoint 'ws://...'. This request has been blocked
```

**원인** 페이지는 https인데 게임 서버는 `ws://`로 연결하려고 해서 브라우저가 막았어요. 끄투가 https라는 걸 몰라서 생겨요. 클라우드 IDE나 프록시가 앞에서 https를 대신 처리하는 환경에서 났어요 ([#1048](issue:1048), [#21](issue:21)).

**해결** 끄투 자체에 SSL을 적용하면 `wss://`로 연결돼요. [HTTPS 적용하기](doc:https)를 따라 하세요. 프록시가 앞단에서 https를 처리하는 환경은 코드 수정이나 프록시 설정이 필요해요. #1048에서는 [#871](pr:871)(미병합)을 쓰라는 안내가 있었고, 결국 프록시로 웹소켓을 우회해서 해결했어요.

## Cloudflare를 켰더니 방에 못 들어가요

Cloudflare의 DNS 설정에서 프록시를 끄고 **DNS only**(회색 구름)로 두세요. 프록시를 켜면 방 만들기와 입장이 안 돼요(README). https 페이지가 1에서 멈췄을 때도 Cloudflare를 끄라는 답변이 있었어요 ([#817](issue:817)). 왜 그런지와 프록시를 쓰는 방법은 [외부에서 접속하게 하기](doc:external-access#cloudflare를-쓸-때)에 있어요.

## 외부 IP로 접속했더니 공유기 설정 화면이 나와요

**원인** 서버 컴퓨터나 같은 공유기에 붙은 기기에서 외부 IP로 접속하면, 일부 공유기는 끄투 대신 자기 설정 화면을 보여 줘요. 포트포워딩이 안 됐다는 뜻일 수도 있어요 ([#392](issue:392), [#507](issue:507), [#1141](issue:1141)).

**해결** 휴대폰 데이터처럼 **다른 망**의 기기로 외부 IP에 접속해 봐요. 그래도 공유기 화면이 나오면 포트포워딩이나 DMZ를 설정해요. DMZ로 해결한 사례와, 공유기의 원격 접속 설정을 꺼 보라는 답변이 있었어요 ([#392](issue:392)). 도메인에 연결한 IP는 내부 IP가 아니라 **외부 IP**여야 해요 ([#507](issue:507)).

## 서버 목록이 회색이에요 (감자 서버 오프라인)

서버 이름 옆 원이 회색이고 게임 시작이 안 돼요. `/servers`로 들어가 보면 이렇게 나와요 ([#951](issue:951)).

```json
{"list":[null],"max":400}
```

**원인** 웹 서버가 게임 서버에 연결하지 못했어요. 웹 서버는 게임 서버가 보내 주는 정보로 목록을 그리는데, 연결이 안 되면 `null`이 돼요(코드). 위 `ECONNREFUSED 127.0.0.2:8080`과 같은 문제예요 ([#652](issue:652), [#270](issue:270), [#631](issue:631)).

**해결** [서버가 안 켜질 때](doc:err-start#game-server-1-has-an-error-error-connect-econnrefused-1270028080)의 순서대로 확인해요. 게임 서버를 먼저 켜고, DB와 Node.js 버전을 확인해요. #951에서는 Node.js 12, PostgreSQL 11.13인데도 안 열려서, 게임 서버 로그에 `seek`가 계속 나오면 옛 버전 저장소(`35dc04cc20c15da73ef0b80abb1ba9e83db574ef`)로 열어 보라는 답변을 따라 해결했어요 ([#951](issue:951)). 그 밖에 방화벽 프로그램(McAfee 등)이 막는 경우도 있었어요 ([#652](issue:652)).

## 서버 제한 인원을 초과했습니다

```text
서버 제한 인원을 초과했습니다... 잠시 후 접속해 주세요!!!
```

한 서버에 동시에 400명 이상 접속하면 나와요(코드, `const.js`의 `KKUTU_MAX`). 사람이 많다는 뜻이라 오류가 아니에요. 게임 서버를 더 열어 나눠야 해요.

## 게임 화면으로 들어가면 로그인이 풀려요

로그인했는데 게임 화면으로 들어가면 손님으로 바뀌거나 로그인이 풀려요 ([#79](issue:79), [#742](issue:742)).

**원인** 기본 상태에서는 로그인 정보(세션)를 서버 메모리에 저장해요. 웹 서버가 여러 개(`web-num-cpu`가 2 이상)이면 각자 따로 기억해서 다른 서버로 연결될 때 풀려요. 웹 서버를 다시 켜도 모두 풀려요. 원본 개발자의 답변은 "Redis 서버를 설치하고 Redis 관련 주석을 푼 뒤 켜야 정상 작동한다"였어요 ([#79](issue:79)). 코드에서도 `Server/lib/Web/main.js`의 세션 저장소가 Redis용 주석으로 막혀 있어요.

**해결** 먼저 [Redis](doc:redis)를 설치하고, `Server/lib/Web/main.js`의 `use only for redis-installed` 주석 부분을 풀어요([#79](issue:79)). IIS에서 세션을 DB에 저장하는 방식으로 해결한 적이 있다는 답변도 있었어요([#742](issue:742)). `settings.json`의 `web-num-cpu`를 1로 해 두면 프로세스 간 세션 차이는 생기지 않아요.

로그에 아래 같은 오류가 보이면 세션을 DB에 쓰지 못하는 거예요. 이슈에서는 DB 백업본이 손상돼서 생겼어요 ([#711](issue:711)).

```text
Error when querying: INSERT INTO session ("profile", "createdAt", "_id") ... ON CONFLICT (_id) DO UPDATE SET ...
Context: error: ON CONFLICT 절을 사용하는 경우, unique 나 exclude 제약 조건이 있어야 함
```

DB를 `db.sql`로 [처음부터 다시 만들어 보세요](doc:postgresql).

## `[#409] 해당 계정은 이미 접속 중에 있습니다.`

**원인** 같은 계정이 이미 접속 중이라고 서버가 알고 있어요. 게임 서버는 접속한 사용자의 DB 기록(`server` 칸)을 보고 판단해요(코드). 서버를 켤 때 이 기록은 비워져요. 다른 곳에서 같은 계정으로 접속하면 먼저 접속한 쪽이 `다른 곳에서 해당 계정으로 접속하여 이 곳의 연결이 종료되었습니다`(#408)로 끊겨요.

**해결** 다른 기기나 탭에 같은 계정이 열려 있으면 닫아요. 게임 서버를 껐다 켜면 접속 기록이 지워져요. 게임 중인 방에서 나갈 때 `[#409] ...undefined`가 뜬 건 원본에도 있는 문제로 알려졌고, 클라이언트 쪽 코드(`Server/lib/Web/lib/kkutu` 폴더의 파일)에서 409가 들어간 부분을 모두 주석 처리해서 해결했다는 보고가 있어요 ([#767](issue:767)). 코드를 직접 고치는 방법이라 꼭 필요할 때만 하세요.

## 손님으로 들어가면 안내 창이 떠요

- `손님 계정은 게임 관전만 가능합니다.`(#401): 손님은 방에서 게임을 하지 못해요. 로그인이 필요해요.
- `손님 계정은 감자 서버에만 접속이 가능합니다.`(#402): 손님은 첫 번째 게임 서버(감자)에만 들어갈 수 있어요.

코드에서 확인한 규칙이에요. 로그인 설정은 [소셜 로그인 설정](doc:social-login), 로그인이 안 될 때는 [로그인이 안 될 때](doc:err-login)를 보세요.

## 출처

- 끄투 소스 `Server/lib/Game/master.js`, `Server/lib/Game/kkutu.js`, `Server/lib/Web/main.js`, `Server/lib/Web/lib/in_game_kkutu.js`, `Server/lib/Web/lang/ko_KR.json`, `Server/lib/const.js`
- README "공통" (127.0.0.2, 127.0.0.1, Cloudflare)
- 이슈 [#21](issue:21), [#79](issue:79), [#130](issue:130), [#139](issue:139), [#146](issue:146), [#270](issue:270), [#288](issue:288), [#370](issue:370), [#392](issue:392), [#507](issue:507), [#590](issue:590), [#631](issue:631), [#633](issue:633), [#652](issue:652), [#702](issue:702), [#711](issue:711), [#742](issue:742), [#767](issue:767), [#769](issue:769), [#806](issue:806), [#817](issue:817), [#894](issue:894), [#951](issue:951), [#981](issue:981), [#982](issue:982), [#1025](issue:1025), [#1039](issue:1039), [#1044](issue:1044), [#1048](issue:1048), [#1054](issue:1054), [#1069](issue:1069), [#1140](issue:1140), [#1141](issue:1141), [#1144](issue:1144)
- PR [#871](pr:871) 미병합
