---
title: 서버가 안 켜질 때
category: 오류 해결
order: 200
summary: 서버를 켰는데 로그에 오류가 뜨거나 창이 바로 꺼질 때, 로그 문장별로 원인과 해결법을 찾아요.
keywords: ECONNREFUSED, 127.0.0.2:8080, closed 1006, EADDRINUSE, EACCES, bind EACCES null:80, bind EACCES NaN, 8496, 포트 사용 중, netstat, taskkill, Cannot find module, global.json, auth.json, SyntaxError, Unexpected token in JSON, Error when connect to PostgreSQL server, password, 비밀번호, ECONNREFUSED 127.0.0.1:5432, Unknown authenticationOk message typeMessage, handleRowDescription, Run with no-redis mode, OAuth Strategy is not loaded, reasonBlocked, USER_BLOCK_OPTIONS, missing script start, run.bat 꺼짐, Cannot find module colors, ERROR OCCURRED, worker will die, Worker died, Invalid Server ID, 안 켜져요, 안 열려요
---

서버를 켜면 검은 창(콘솔)에 로그가 나와요. 맨 위부터 읽지 말고 **빨간 `ERROR`나 `Error:`가 붙은 첫 줄**을 찾으세요. 뒤의 오류는 첫 오류 때문에 따라 나오는 경우가 많아요. 창이 바로 꺼지면 `cmd`나 PowerShell을 먼저 열고 거기서 명령을 쳐야 로그가 남아요. 정상일 때 어떤 로그가 나오는지는 [끄투 받고 설정하기](doc:setup)에 있어요.

## `Cannot find module './sub/global.json'`

```text
Error: Cannot find module './sub/global.json'
Require stack:
- C:\...\Server\lib\const.js
- C:\...\Server\lib\Game\cluster.js
```

**원인** `Server/lib/sub` 폴더에 `global.json`(또는 `auth.json`)이 없어요. 저장소에는 `global.inc.json`, `auth.inc.json`이라는 **예제 파일**만 들어 있어요 ([#1038](issue:1038), 운영 도움말).

**해결** 두 파일의 이름을 바꿔요. 복사해서 이름을 바꿔 두면 예제가 남아서 편해요.

- `global.inc.json` -> `global.json`
- `auth.inc.json` -> `auth.json`

그다음 `global.json`의 `PG_PASSWORD`를 고쳐요. 자세한 설정은 [끄투 받고 설정하기](doc:setup)를 보세요.

## `SyntaxError: ...json: Unexpected token ... in JSON at position 633`

```text
SyntaxError: C:\...\Server\lib\sub\auth.json: Unexpected token in JSON at position 633
```

**원인** JSON 문법이 틀렸어요. 줄 끝 쉼표가 빠졌거나 남았거나, 따옴표가 빠졌거나, 줄이 엉뚱한 곳에서 바뀐 경우가 많아요. 이슈에서는 `auth.json` 중간에 엉뚱한 줄바꿈이 있었어요 ([#1138](issue:1138)). 파일 이름이 로그에 나오니 그 파일을 열어요.

**해결** `position` 뒤 숫자는 파일 맨 앞에서 센 글자 위치예요. 그 근처를 고쳐요. Windows 경로의 `\`는 JSON 안에서 `\\`로 쓰거나 `/`로 써야 해요. 어디가 틀렸는지 모르겠으면 예제 파일(`global.inc.json`, `auth.inc.json`)을 다시 복사해서 필요한 값만 다시 넣어요 ([#776](issue:776)).

## `SyntaxError: Unexpected token ';'` (파일을 고친 뒤)

```text
C:\...\Server\lib\const.js:195
};
^
SyntaxError: Unexpected token ';'
```

**원인** `.js` 파일을 고치다가 문법이 틀렸어요. 로그의 첫 줄이 **파일 경로와 줄 번호**예요. `const.js:195`면 그 파일의 195번째 줄이에요. 단어 대결 주제를 추가하다 `const.js`에 세미콜론을 잘못 넣은 사례가 있어요 ([#828](issue:828)). `Invalid or unexpected token`이 `kkutu.js`에서 난 사례도 같은 원인이에요 ([#573](issue:573)).

**해결** 고친 곳의 괄호, 쉼표, 세미콜론을 확인해요. 그래도 모르겠으면 [저장소](https://github.com/JJoriping/KKuTu)에서 그 파일을 새로 받아 덮어쓰고 고친 부분을 다시 해요. 그래도 안 되면 저장소를 새로 받아 처음부터 해요(운영 도움말).

## `Game server #1 has an error: Error: connect ECONNREFUSED 127.0.0.2:8080`

```text
[2023-12-30 08:15:42] Game server #1 has an error: Error: connect ECONNREFUSED 127.0.0.2:8080
[2023-12-30 08:15:42] Game server #1 closed: 1006
```

웹 서버가 게임 서버에 연결하지 못했다는 뜻이에요. `127.0.0.2`는 둘을 잇는 내부 주소라서 바꾸면 안 돼요(README). 원인은 여러 가지예요. 위에서부터 확인해 보세요.

1. **게임 서버가 안 켜졌거나 웹 서버보다 늦게 켜졌어요.** 게임 서버를 먼저 켜고 웹 서버를 켜요 ([#123](issue:123), [#776](issue:776)). 명령어로 켜면 이래요.

   ```shell
   node lib/Game/cluster.js 0 1
   node lib/Web/cluster.js 1
   ```

   두 개를 각각 다른 창에서 `Server` 폴더에서 실행해요.
2. **게임 서버가 켜지다가 죽었어요.** 게임 서버 로그를 보세요. PostgreSQL 비밀번호가 틀려서 죽는 경우가 있어요 ([#96](issue:96)). 아래 `Error when connect to PostgreSQL server` 항목을 보세요.
3. **게임 서버가 쓸 포트를 다른 프로그램이 쓰고 있어요.** [포트가 이미 쓰이고 있어요](doc:err-start#포트가-이미-쓰이고-있어요-eaddrinuse)를 보세요 ([#730](issue:730), [#772](issue:772)).
4. **Node.js 버전이 코드와 안 맞아요.** 2022년 5월 전에 받은 코드는 Node.js 12(12.22.12)로 내리면 열려요. 새 Node.js를 쓰려면 master에 병합된 [#965](pr:965)가 필요해요. TypeORM까지 새로 하는 [#958](pr:958)은 아직 병합되지 않았어요 ([#982](issue:982), 운영 도움말). 버전 고르는 법은 [Node.js 설치하기](doc:nodejs)에 있어요.

`Game server #1 closed: 1006`은 연결이 끊겼다는 결과일 뿐이에요. 그 위의 줄을 보세요.

## `Error when connect to PostgreSQL server: error: ... password`

한국어 Windows에서는 글자가 깨져서 이렇게 보여요.

```text
Error when connect to PostgreSQL server: error: ����� "postgres"�� password ������ �����߽��ϴ�
```

**원인** DB 계정 `postgres`의 비밀번호가 틀렸어요. 깨진 글자는 PostgreSQL이 한국어 Windows(cp949)로 보낸 메시지를 콘솔이 못 읽어서 그래요. 뜻은 "사용자 "postgres"의 password 인증을 실패했습니다"예요 ([#478](issue:478), [#1101](issue:1101)).

**해결** `Server/lib/sub/global.json`의 `PG_PASSWORD`에 **PostgreSQL을 설치할 때 정한 비밀번호**를 넣고 서버를 다시 켜요. 오래된 README는 `PG_PASS`라고 쓰지만 지금 코드의 항목 이름은 `PG_PASSWORD`예요 ([#96](issue:96)). 한/영 상태가 바뀐 채 설치해서 비밀번호가 다르게 들어간 경우도 있었어요. 설치할 때 숫자로 된 비밀번호를 쓰라고 권한 답변이 있어요 ([#478](issue:478)). `PG_USER`, `PG_PORT`(5432), `PG_DATABASE`(`main`)도 함께 확인해요. DB를 직접 다루는 법은 [PostgreSQL 설치하고 DB 만들기](doc:postgresql)에 있어요.

> [참고] 이 오류가 나면 서버는 DB에 연결하지 않고 그 자리에서 멈춰요(코드). 이슈에서는 같은 로그에 `<< KKuTu Web >>` 같은 시작 줄이 함께 보였어요.

## `connect ECONNREFUSED 127.0.0.1:5432`

```text
Error when connect to PostgreSQL server: Error: connect ECONNREFUSED 127.0.0.1:5432
```

**원인** PostgreSQL 서버가 꺼져 있어서 5432 포트가 닫혀 있어요 ([#123](issue:123), [#730](issue:730)). 컴퓨터를 재부팅한 뒤에 생기면 PostgreSQL 서비스가 자동 시작으로 되어 있지 않은 경우가 많아요 ([#1104](issue:1104)).

**해결** Windows는 `Win + R`로 `services.msc`를 열어 PostgreSQL 서비스를 시작해요 ([#302](issue:302)). 서비스 시작 유형을 "자동"으로 바꿔 두면 재부팅 뒤에도 켜져요. Linux는 PostgreSQL이 5432 포트로 열려 있고 접속되는지 확인해요 ([#1104](issue:1104)). 포트를 바꿨다면 `global.json`의 `PG_PORT`도 맞춰요.

## `Unknown authenticationOk message typeMessage`

```text
ERROR OCCURRED ON THE MASTER! :8080 [...] ERROR: Error: Unknown authenticationOk message typeMessage { name: 'authenticationOk', length: 23 }
```

**원인** Node.js, PostgreSQL, `pg` 모듈의 버전이 서로 안 맞아요. 로그에 `Error: Unknown authenticationOk message type`이 나오면 DB 접속 단계에서 막힌 거예요 ([#823](issue:823), [#752](issue:752)).

**해결** 정상 작동이 확인된 조합은 **Node.js 16, PostgreSQL 11, pg 8.0.3**이에요 ([#1069](issue:1069)). 다른 이슈에서는 Node.js 12.21.0, PostgreSQL 11.0, pg 6.4.2도 안내했어요 ([#842](issue:842)). `Server/lib` 폴더에서 `npm install pg@8.0.3`처럼 버전을 정해 설치해 보세요. PostgreSQL을 최신으로 깔았다면 11로 내려요 ([PostgreSQL 설치하고 DB 만들기](doc:postgresql)). 이슈에서는 PostgreSQL을 9.5로 낮춰 해결했다는 답도 있었어요 ([#823](issue:823)).

## `Cannot read property 'replace' of undefined` (`handleRowDescription`)

```text
ERROR OCCURRED ON THE MASTER! :8080 ... ERROR: TypeError: Cannot read property 'replace' of undefined
    at ...\Server\lib\Game\master.js:444:51
    ...
```

위 줄 근처에 `handleRowDescription`이 보이면 앞의 `authenticationOk` 오류와 같은 원인이에요. Node.js, PostgreSQL, `pg` 버전이 안 맞아서 생겨요. 이슈에서는 같은 문제로 "불러오는 중... 앞으로 1"에서 멈췄어요 ([#1069](issue:1069)). 해결도 같아요. **Node.js 16, PostgreSQL 11, pg 8.0.3**으로 맞춰요.

## 포트가 이미 쓰이고 있어요 (EADDRINUSE)

```text
Error on ws: Error: bind EADDRINUSE null:8496
Error on ws: Error: listen EADDRINUSE: address already in use :::8080
Error: bind EADDRINUSE null:443
```

**원인** 끄투가 쓰려는 포트를 다른 프로그램이 이미 쓰고 있어요. 끄투가 쓰는 포트는 이래요.

| 포트 | 누가 쓰나요 |
|---|---|
| 80 (https면 443도) | 웹 서버 |
| 8080 | 게임 서버 (`MAIN_PORTS`) |
| 8496 | 게임 서버의 채널 (`MAIN_PORTS` 첫 값 + 416) |

가장 흔한 원인은 **끄투를 이미 켜 둔 채 또 켠 것**이에요. 이전 서버 창을 모두 닫아도 안 꺼지면 작업 관리자에서 `Node.js JavaScript Runtime`(node.exe)을 모두 끝내고 다시 켜요 ([#1136](issue:1136)).

**해결** 어떤 프로그램이 포트를 쓰는지 찾아서 끄거나, 끄투의 포트를 바꿔요. Windows에서는 `cmd`를 **관리자 권한**으로 열고 이렇게 해요 ([#772](issue:772), [#835](issue:835)).

```shell
netstat -ano | findstr 8080
netstat -ano | findstr 8496
netstat -ano | findstr :80
```

`LISTENING`이라고 적힌 줄의 맨 오른쪽 숫자가 PID예요. 그 PID로 프로그램 이름을 확인하고 끝내요.

```shell
tasklist | findstr 1234
taskkill /f /pid 1234
```

- `taskkill /f /pid` 뒤에는 **포트 번호가 아니라 PID**를 써야 해요. `taskkill /f /pid 8496`은 "프로세스를 찾을 수 없습니다"가 나와요 ([#776](issue:776), [#835](issue:835)).
- PID가 `0`이나 `4`면 Windows 시스템이 쓰는 거예요. 끝낼 수 없어요. 그 뒤에 IIS 같은 서비스가 있는지 봐요.
- 프로그램 이름까지 보려면 관리자 `cmd`에서 `netstat -a -b`도 돼요 ([#772](issue:772)).

자주 포트를 잡고 있던 프로그램은 이슈에서 이런 것들이었어요.

- **IIS**(`w3wp.exe`)가 80 포트를 잡고 있었어요. 끄면 다시 켜져서, "Windows 기능 켜기/끄기"에서 "인터넷 정보 서비스"를 해제해 해결했어요 ([#388](issue:388)).
- **Bitnami**가 설치돼 있어서 127.0.0.1로 들어가면 Bitnami 페이지가 나왔어요. Bitnami를 지우자 끄투가 열렸어요 ([#370](issue:370)). Apache가 `127.0.0.1:8080`에서 `It works!`를 보여 준 사례도 있어요 ([#139](issue:139)).
- **VMware**가 443을 잡고 있었어요 ([#835](issue:835), [HTTPS 적용하기](doc:https)).

> [주의] 같은 포트를 쓰는 프로그램이 끄투 자신(node.exe)이 아닌지 먼저 확인하세요. 모르는 프로그램을 함부로 끝내지 마세요.

## `bind EACCES null:80`

```text
Error: bind EACCES null:80
```

**원인** 80 포트를 열 권한이 없거나, 이미 다른 웹 서버(IIS 등)가 쓰고 있어요. Windows에서는 IIS가 원인이었어요 ([#388](issue:388)). Linux에서는 80 같은 낮은 포트를 열려면 `sudo`가 필요해요([Node.js 설치하기](doc:nodejs)). 위의 `netstat` 명령으로 80 포트 사용자를 찾아요.

## `bind EACCES NaN`

```text
<< KKuTu Server:NaN >>
Error on ws: Error: bind EACCES NaN
```

**원인** 게임 서버 개수와 포트 개수가 안 맞아요. `settings.json`의 `game-num-inst`를 2로 했는데 `global.json`의 `MAIN_PORTS`에 포트가 하나뿐이면 2번 게임 서버가 쓸 포트가 비어서 `NaN`이 돼요 ([#879](issue:879)).

**해결** 게임 서버 수만큼 `MAIN_PORTS`에 포트를 적어요.

```json
"MAIN_PORTS": [ 8080, 8090 ],
```

포트를 늘리면 외부 접속에서도 그 포트를 열어야 해요 ([외부에서 접속하게 하기](doc:external-access)).

## `Run with no-redis mode.`

```text
Error from Redis: Error: Redis connection to 127.0.0.1:6379 failed - connect ECONNREFUSED 127.0.0.1:6379
Run with no-redis mode.
```

**괜찮아요.** Redis가 없다는 알림이고 서버는 그대로 켜져요. 이 오류 때문에 서버가 안 켜진 게 아니에요. Redis를 설치하면 이 줄이 사라지고 랭킹이 저장돼요 ([#342](issue:342), [#563](issue:563), [Redis 설치하기](doc:redis)). 로그인 세션은 Redis를 깔아도 그대로 메모리에 저장돼요. `Server/lib/Web/main.js`의 Redis 세션 코드가 주석으로 막혀 있어서예요. Redis를 깔았는데도 나오면 작업 관리자에 `redis-server.exe`가 떠 있는지, 6379 포트를 다른 프로그램이 쓰지 않는지 봐요 ([#563](issue:563)).

## `OAuth Strategy ... is not loaded`

```text
OAuth Strategy naver is not loaded
OAuth2Strategy requires a clientID option
```

**괜찮아요.** `auth.json`에 값을 넣지 않은 소셜 로그인은 읽지 않았다는 알림이에요. 서버는 켜져요 ([#505](issue:505), [#563](issue:563)). 그 로그인을 쓰려면 [소셜 로그인 설정](doc:social-login)을 보세요. 서버는 `auth.json`에 적힌 항목마다 로그인을 읽으려고 해요(`Server/lib/Web/routes/login.js`). 쓰지 않는 로그인은 `auth.json`에서 그 항목을 통째로 지우면 알림도 사라져요.

> [참고] 이 알림과 같이 보이는 **PostgreSQL 오류나 `ECONNREFUSED`가 진짜 원인**이에요. OAuth 줄은 무시하고 다른 오류를 찾으세요.

## `TypeError: Cannot read property 'reasonBlocked' of undefined`

```text
ERROR: TypeError: Cannot read property 'reasonBlocked' of undefined
```

**원인** 손님으로 접속할 때 IP 차단 기능이 `undefined`를 읽어서 생긴 버그예요. `USER_BLOCK_OPTIONS`의 `USE_MODULE`을 `true`로 한 경우에 났어요 ([#967](issue:967)). 고친 [#970](pr:970)은 master에 병합됐어요. 받은 지 오래된 코드라면 최신 master로 받아요.

**해결** 코드를 최신 master로 바꿔요.

## `global.json`에 `USER_BLOCK_OPTIONS`가 없어요

서버를 켰을 때 오류가 나는데 `global.json`에 `USER_BLOCK_OPTIONS` 항목이 없으면 이게 원인일 수 있어요. 이슈에서는 이 항목이 없어서 서버가 안 열렸어요 ([#1143](issue:1143)). 옛날 `global.json`을 새 코드에 쓰면 생겨요. `global.inc.json`의 `USER_BLOCK_OPTIONS` 부분을 가져와 붙여 넣어요.

```json
"USER_BLOCK_OPTIONS": {
    "USE_MODULE": false,
    "USE_X_FORWARDED_FOR": false,
    "BLOCK_IP_ONLY_FOR_GUEST": true,
    "DEFAULT_BLOCKED_TEXT": "관리자에 의해 서비스 이용이 제한되었습니다.",
    "BLOCKED_FOREVER": "영구 이용제한"
}
```

## `run.bat`이 바로 꺼져요 / `npm ERR! missing script: start`

```text
npm ERR! missing script: start
```

**원인** `server-setup.bat`을 아직 안 했거나, 설치가 꼬였거나, `Server` 폴더가 아닌 곳에서 실행했어요. `run.bat`은 `server-setup.bat`이 만들어 주는 파일이라서 setup을 먼저 해야 해요 ([#1007](issue:1007)).

**해결**

1. 창이 바로 꺼지니 `cmd`를 열어 `Server` 폴더로 `cd`한 뒤 `run.bat`을 쳐서 오류 내용을 봐요 ([#1007](issue:1007)).
2. 저장소 맨 위에서 `server-flush.bat`을 실행한 뒤 `server-setup.bat`을 실행하고 다시 해요. `server-flush.bat`이 "지정된 파일을 찾을 수 없습니다"라고 해도 무시해도 돼요 ([#1007](issue:1007)).
3. 그래도 `missing script: start`가 나오면 답변자는 [#1012](pr:1012)를 적용하라고 안내했어요. 이 PR은 master에 병합됐으니, 오래된 코드를 쓰는 중이면 최신 master를 받아요.
4. PowerShell에서는 `./run.bat`이 안 될 때가 있어요. `cmd`에서 `run.bat`을 쳐요. Node.js와 npm이 설치돼 있는지도 확인해요.

## `Cannot find module 'colors'`

```text
Error: Cannot find module 'colors'
```

**원인** 설치 과정에서 `colors` 모듈이 빠졌어요 ([#1003](issue:1003)). `Cannot find module 'request'`처럼 다른 모듈 이름이 나올 때도 같은 종류의 문제예요 ([#837](issue:837)).

**해결** `Server/lib` 폴더에서 모듈을 직접 설치해요.

```shell
npm i colors
```

여러 모듈이 한꺼번에 없으면 `server-flush.bat` 후 `server-setup.bat`으로 다시 설치해요.

## 옛 Node.js에서 나는 `SyntaxError`

```text
C:\...\Server\setup.js:22
let step = [
    ^^^^
SyntaxError: Unexpected identifier
```

**원인** Node.js가 너무 낮아서 코드 문법을 읽지 못해요. `let`은 Node.js 6.0.0부터 쓸 수 있고, v0.10.37에서는 위 오류가 났어요 ([#1034](issue:1034)). Node.js 8.10.0에서는 비동기 제너레이터 문법을 몰라서 `Worker @1 ... died`와 `ERROR OCCURRED ON THE MASTER!`가 반복됐고, v10 이상에서 해결됐어요 ([#1003](issue:1003)). 오래된 `node_modules/dddos`가 `Block-scoped declarations (let, const, function, class) not yet supported outside strict mode`를 낸 사례도 있어요 ([#96](issue:96)).

**해결** Node.js를 16으로 올리세요. 옛 코드를 쓴다면 12.22.12가 좋아요 ([Node.js 설치하기](doc:nodejs)). `node -v`로 지금 버전을 확인할 수 있어요.

## `ERROR OCCURRED! This worker will die in 10 seconds.`

```text
ERROR OCCURRED! This worker will die in 10 seconds.
:8496 [2023-12-29 9:16:22] ERROR: Error: Unknown authenticationOk message typeMessage ...
```

이 줄은 **오류 자체가 아니라 "처리하지 못한 오류가 났다"는 신호**예요. 게임 서버의 채널 작업자가 이 줄을 낸 뒤 10초 뒤에 종료하고, `Worker @1 ... died`가 나오며 다시 뜨기를 반복해요(코드). 웹 서버 쪽은 `ERROR OCCURRED ON THE MASTER!`로 나와요. **바로 다음 줄의 `ERROR:` 뒤 내용이 진짜 원인**이니 그 문장으로 이 페이지를 찾으세요. 같은 내용이 `KKUTU_ERROR.log` 파일에도 쌓여요. `Server` 폴더에서 실행했다면 저장소 맨 위 폴더에 생겨요(코드, [#756](issue:756)).

오래된 저장소에서는 `ws` 모듈이 낡아서 이런 증상이 계속됐고, `Server\lib`에서 `npm explain ws`로 설치된 `ws` 버전을 보라고 안내했어요. 1.1.5가 설치돼 있었고 저장소와 Node.js가 너무 오래된 것으로 판단했어요 ([#1145](issue:1145)). 최신 master는 `ws` 3.3.1 이상을 써요. 이럴 때는 코드를 새로 받아 설치해요.

## `Invalid Server ID` / `Invalid CPU Number`

```text
Invalid Server ID undefined
Invalid CPU Number undefined
```

게임 서버를 `node lib/Game/cluster.js`만 치고 숫자를 빼먹으면 나와요(코드). 서버 번호와 채널 수를 함께 써요.

```shell
node lib/Game/cluster.js 0 1
```

## 출처

- 끄투 소스 `Server/lib/Game/cluster.js`, `Server/lib/Game/master.js`, `Server/lib/Game/slave.js`, `Server/lib/Web/db.js`, `Server/lib/Web/main.js`, `Server/lib/Web/routes/login.js`, `Server/lib/sub/global.inc.json`, `server-setup.bat`, `server-flush.bat`
- 운영 도움말 "문제 해결" (lshqqytiger/KKuTuManual)
- 이슈 [#96](issue:96), [#123](issue:123), [#139](issue:139), [#302](issue:302), [#342](issue:342), [#370](issue:370), [#388](issue:388), [#478](issue:478), [#505](issue:505), [#563](issue:563), [#573](issue:573), [#730](issue:730), [#752](issue:752), [#756](issue:756), [#772](issue:772), [#776](issue:776), [#823](issue:823), [#828](issue:828), [#835](issue:835), [#837](issue:837), [#842](issue:842), [#879](issue:879), [#967](issue:967), [#982](issue:982), [#1003](issue:1003), [#1007](issue:1007), [#1034](issue:1034), [#1038](issue:1038), [#1069](issue:1069), [#1101](issue:1101), [#1104](issue:1104), [#1136](issue:1136), [#1138](issue:1138), [#1143](issue:1143), [#1145](issue:1145)
- PR [#965](pr:965) 병합, [#958](pr:958) 미병합, [#970](pr:970) 병합, [#1012](pr:1012) 병합
