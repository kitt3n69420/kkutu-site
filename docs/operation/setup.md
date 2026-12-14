---
title: 끄투 받고 설정하기
category: 설치
order: 50
summary: 저장소를 받고 global.json·auth.json을 만든 뒤, 서버를 처음 켜서 접속하는 데까지 따라 해요.
keywords: global.json, auth.json, settings.json, global.inc.json, auth.inc.json, server-setup.bat, server-flush.bat, run.bat, npm start, cluster.js, pub.txt, PG_PASSWORD, PASS, MAIN_PORTS, 서버 매니저
---

## 1. 저장소 받기

- 그냥 받기: [master zip 내려받기](https://github.com/JJoriping/KKuTu/archive/refs/heads/master.zip)
- Git으로 받기: 나중에 [PR을 합치거나](doc:merge-pr) 고친 내용을 관리하기 쉬워서 이쪽을 권해요.

```shell
git clone https://github.com/JJoriping/KKuTu.git
```

명령어에 경로를 칠 일이 많아서 `C:\KKuTu`처럼 짧은 경로에 두면 편해요. 아래에서는 저장소 폴더를 `KKuTu`라고 부를게요.

## 2. 설정 파일 만들기

`Server/lib/sub` 폴더에는 예시 파일만 들어 있어요. 복사해서 이름을 바꿔요.

| 예시 파일 | 만들 파일 |
|---|---|
| `global.inc.json` | `global.json` |
| `auth.inc.json` | `auth.json` |

이 두 파일이 없으면 `Cannot find module './sub/global.json'` 오류로 서버가 켜지지 않아요 ([#1038](issue:1038)).

### global.json

꼭 고칠 값이에요.

| 키 | 넣을 값 |
|---|---|
| `PG_PASSWORD` | PostgreSQL을 설치할 때 정한 비밀번호. README에는 `PG_PASS`라고 적혀 있지만 실제 키 이름은 `PG_PASSWORD`예요 ([#546](issue:546)). |
| `PASS` | 관리 페이지에서 쓸 암호. 아무거나 정해요. PostgreSQL 비밀번호와 같을 필요 없어요 ([#1122](issue:1122)). |
| `ADMIN` | 관리자 계정의 식별 번호. 처음에는 그대로 두고 [관리자 설정](doc:admin)에서 채워요. |

나머지는 처음에는 그대로 둬요.

| 키 | 뜻 |
|---|---|
| `MAIN_PORTS` | 게임 서버 포트 목록. 게임 서버 하나에 포트 하나예요. |
| `GAME_SERVER_HOST` | 웹 서버가 게임 서버에 붙는 주소(`127.0.0.2`). |
| `PG_HOST`, `PG_USER`, `PG_PORT`, `PG_DATABASE` | DB 접속 정보. 기본값은 localhost, postgres, 5432, main이에요. |
| `IS_SECURED`, `SSL_OPTIONS` | [HTTPS](doc:https)를 쓸 때만 고쳐요. |
| `USER_BLOCK_OPTIONS` | 차단 기능 설정. 이 키를 지우면 서버가 켜지지 않아요 ([#1143](issue:1143)). |
| `GOOGLE_RECAPTCHA_…` | 손님이나 유저에게 reCAPTCHA를 띄울 때 써요. |
| `KKUTUHOT_PATH` | 관리 페이지 "인기 단어" 기능이 쓰는 파일 경로예요. |

> [주의] JSON 문법(쉼표, 따옴표, 괄호)이 하나라도 틀리면 `SyntaxError ... Unexpected token in JSON`으로 서버가 켜지지 않아요 ([#776](issue:776), [#1138](issue:1138)). Windows 경로를 넣을 때는 `\`를 `\\`로 쓰거나 `/`로 바꿔요.

### auth.json

소셜 로그인 설정이에요. 아직 쓰지 않는다면 쓰지 않을 로그인 항목을 지워 두세요. 값이 빈 항목이 있으면 켤 때 `OAuth Strategy naver is not loaded`, `OAuth2Strategy requires a clientID option`이 뜨는데, 그 로그인만 안 될 뿐 서버에는 문제가 없어요 ([#505](issue:505), [#563](issue:563)). 자세한 건 [소셜 로그인](doc:social-login)을 보세요.

### settings.json

저장소 맨 위에 있고, 서버 매니저(`run.bat`)가 읽어요.

| 키 | 뜻 |
|---|---|
| `server-name` | 서버 매니저 창에 보이는 이름 |
| `web-num-cpu` | 웹 서버 작업자 수 |
| `game-num-inst` | 게임 서버 개수. `global.json`의 `MAIN_PORTS`에 포트가 그만큼 있어야 해요. |
| `game-num-cpu` | 게임 서버마다 여는 채널 수 |

`game-num-inst`를 2로 올리고 `MAIN_PORTS`에 포트를 하나만 두면 `bind EACCES NaN` 오류가 나요. 이때는 `"MAIN_PORTS": [ 8080, 8090 ]`처럼 포트를 늘려요 ([#879](issue:879)).

## 3. 설치 스크립트 실행하기

저장소 맨 위의 `server-setup.bat`을 실행해요. npm으로 필요한 모듈을 설치하고, `Server/run.bat`을 만들고, grunt로 게임 화면 스크립트를 묶어요. 몇 분 걸려요.

Linux에서도 같은 파일을 셸 스크립트로 실행할 수 있어요(README).

```shell
sh server-setup.bat
```

- `'grunt'은(는) 내부 또는 외부 명령...이 아닙니다`가 나오면 `npm install -g grunt-cli`로 설치하거나 `Server/lib` 폴더에서 `npx grunt default pack`을 실행해요.
- 설치가 꼬였거나 `run.bat`이 바로 꺼지면 `server-flush.bat`으로 설치한 모듈을 지운 뒤 `server-setup.bat`을 다시 실행해요 ([#1007](issue:1007)). `server-flush.bat`이 "지정된 파일을 찾을 수 없습니다"라고 해도 무시해도 돼요.

## 4. 서버 켜기

### 서버 매니저로 켜기 (Windows)

`Server/run.bat`을 실행하면 KKuTu Server Manager 창이 떠요. 위 메뉴의 **서버 → 서버 켜기**로 켜고 **서버 → 서버 끄기**로 꺼요. 끌 때는 `run.bat`의 검은 창을 먼저 닫지 말고, 매니저에서 서버를 끈 뒤 매니저 창을 닫아요(README, 운영 도움말).

### 명령어로 켜기 (Linux, 또는 매니저가 안 될 때)

`Server` 폴더에서 터미널을 두 개 열고, **게임 서버를 먼저** 켠 뒤 웹 서버를 켜요. 웹 서버가 먼저 켜지면 게임 서버에 붙지 못해서 `ECONNREFUSED 127.0.0.2:8080`이 떠요 ([#123](issue:123), [#776](issue:776)).

```shell
node lib/Game/cluster.js 0 1
```

```shell
node lib/Web/cluster.js 1
```

게임 서버 명령의 `0`은 몇 번째 게임 서버인지(`MAIN_PORTS`의 순서), `1`은 채널 수예요. 웹 서버 명령의 `1`은 작업자 수예요. Linux에서 웹 서버는 80 포트 때문에 `sudo`가 필요해요([Node.js 설치](doc:nodejs) 참고).

### 잘 켜졌는지 보기

정상이면 서버 로그에 이런 줄이 보여요.

```text
<< KKuTu Web >>
<< KKuTu Server:8496 >>
DB is ready.
Master DB is ready.
Game server #1 connected
```

- `Run with no-redis mode.`는 Redis가 없다는 알림이에요. [Redis](doc:redis)를 보세요.
- `OAuth Strategy … is not loaded`는 그 소셜 로그인이 설정되지 않았다는 뜻이에요.
- `<< KKuTu Server:null >>`처럼 포트가 null로 보이는 건 표시만 잘못된 것이라 무시해도 돼요 ([#1072](issue:1072)).

## 5. 접속하기

브라우저에서 `http://localhost` 또는 `http://127.0.0.1`로 들어가요. **포트를 붙이지 마세요.** `127.0.0.1:8080`은 게임 서버라서 `Upgrade Required`만 떠요 ([#981](issue:981), [#370](issue:370)).

`global.json`, `auth.json`, `const.js`, 언어 파일(`ko_KR.json`)은 서버가 켜질 때 한 번 읽어요. 고친 뒤에는 서버를 다시 켜야 반영돼요 ([#604](issue:604)).

## 6. 손님과 로그인

`Server/lib/sub/pub.txt` 파일이 있으면 "공개 서버"로 동작해서 로그인은 [소셜 로그인](doc:social-login)으로만 돼요. 소셜 로그인을 설정하기 전에는 손님으로만 들어갈 수 있어요.

> [주의] pub.txt를 지우면 시험용 모드가 돼요. `/login?id=아무거나`로 누구나 그 계정으로 로그인하고, 관리 페이지도 누구나 열 수 있어요. 혼자 시험할 때만 쓰고, 외부에 공개한 서버에서는 절대 지우지 마세요.

## 출처

- 운영 도움말 "구축" 1번, 7번
- README "설치 방법", "공통"
- 끄투 소스 `server-setup.bat`, `Server/runner.js`, `Server/lib/sub/checkpub.js`, `Server/lib/Web/routes/login.js`
- 이슈 [#123](issue:123), [#370](issue:370), [#505](issue:505), [#546](issue:546), [#563](issue:563), [#604](issue:604), [#776](issue:776), [#879](issue:879), [#981](issue:981), [#1007](issue:1007), [#1038](issue:1038), [#1072](issue:1072), [#1122](issue:1122), [#1138](issue:1138), [#1143](issue:1143)
