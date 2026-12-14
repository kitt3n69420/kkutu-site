---
title: 자주 고치는 것들
category: 운영·관리
order: 130
summary: 공지, 업데이트 내역, 라운드 시간, 인원, 게임 서버 수, 상단 메뉴 버튼, 로고와 소리 파일처럼 운영하면서 자주 바꾸는 곳을 한 번에 모았어요.
keywords: global_notice.html, kkutu_bulletin.html, 공지, 업데이트 내역, 버전 내역, ENABLE_ROUND_TIME, room-time, KKUTU_MAX, MAX_OBSERVER, 옵저버, game-num-inst, game-num-cpu, MAIN_PORTS, 서버 증설, 채널, 상단 메뉴, 버튼 추가, 특수 규칙, grunt default pack, in_game_kkutu.js, 변경사항이 저장되지 않아요, 배경음악, 효과음, 로딩 화면, 파비콘, favicon, 페이지 제목, 경험치
---

끄투는 설정 화면이 따로 없어서 대부분 파일을 직접 고쳐요. 이 문서는 자주 묻는 것만 모았어요. 경로는 모두 저장소 폴더(`KKuTu`) 기준이에요.

> [주의] 고치기 전에 해당 파일을 복사해 두세요. 문법이 하나라도 틀리면 서버가 켜지지 않거나 화면이 멈춰요.

## 어떤 파일을 고치면 어떻게 반영돼요?

| 고친 곳 | 반영하는 법 |
|---|---|
| `Server/lib/Web/public/` 안의 `.html`, 이미지, 소리 | 저장하면 끝이에요. 브라우저 캐시 때문에 그대로 보일 수 있으니 `Ctrl+F5`로 새로 고쳐요 ([#361](issue:361), [#773](issue:773)). |
| `Server/lib/Web/views/`의 `.pug`, `Server/lib/Web/lang/`의 `.json`, `Server/lib/const.js`, `Server/lib/Game/` | 서버를 껐다 켜요. |
| `Server/lib/Web/lib/` 아래의 `.js` | `Server/lib` 폴더에서 `grunt default pack`을 실행해요. 그다음 서버를 다시 켜요. |

### 화면 스크립트를 고친 뒤에는 grunt

브라우저가 실제로 읽는 파일은 `Server/lib/Web/public/js/*.min.js`예요. `Web/lib`의 파일은 원본이고, grunt가 합치고 압축해서 `.min.js`를 만들어요. 그래서 원본을 고치고 grunt를 실행하지 않으면 바뀐 게 없어요 ([#1050](issue:1050)).

```shell
cd Server/lib
grunt default pack
```

- 게임 화면의 `Web/lib/in_game_kkutu.js`는 `Web/lib/kkutu` 폴더의 `head.js`, `ready.js`, `rule_*.js`, `body.js`, `tail.js`를 합친 파일이에요. 이 파일을 직접 고치지 말고 `kkutu` 폴더 안의 파일을 고쳐요 ([#1050](issue:1050)).
- `server-setup.bat`도 마지막에 같은 명령을 실행해요. `server-flush.bat`은 합쳐진 `in_game_kkutu.js`를 지워요.

## 공지와 업데이트 내역

- 모든 화면 위쪽 공지: `Server/lib/Web/public/global_notice.html`을 고쳐요. 레이아웃이 이 파일을 그대로 넣어요.
- 포털 화면의 버전 내역: `Server/lib/Web/public/kkutu_bulletin.html`을 고쳐요. 포털 화면이 이 파일을 `iframe`으로 보여줘요.

HTML 파일이라 태그를 그대로 쓸 수 있어요.

## 라운드 시간 바꾸기

기본으로 고를 수 있는 시간은 10, 30, 60, 90, 120, 150초예요. 새 시간을 넣으려면 두 곳을 모두 고쳐요.

1. `Server/lib/Web/views/kkutu.pug`의 `select#room-time` 아래에 `option(value=45)`처럼 줄을 더해요.
2. `Server/lib/Game/master.js`의 `ENABLE_ROUND_TIME`에 같은 숫자를 넣어요.

```js
const ENABLE_ROUND_TIME = exports.ENABLE_ROUND_TIME = [ 10, 30, 60, 90, 120, 150 ];
```

`ENABLE_ROUND_TIME`에 없는 시간으로 방을 만들면 서버가 거절하고 오류 431을 돌려줘요 (`master.js`).

## 인원과 관전자 수

`Server/lib/const.js`의 값을 고쳐요.

| 상수 | 기본값 | 뜻 |
|---|---|---|
| `KKUTU_MAX` | 400 | 게임 서버 하나에 동시에 들어올 수 있는 인원. 넘으면 새 접속에 `full` 오류를 보내요. |
| `MAX_OBSERVER` | 4 | 방이 가득 찼을 때 추가로 들어올 수 있는 관전자 수 ([#486](issue:486)). |

한 방의 최대 인원 8명은 `kkutu.pug`(`input#room-limit`의 `max=8`)와 `Server/lib/Game/master.js`(`msg.limit > 8`을 거절하는 검사)에 각각 적혀 있어요. 8명을 넘기려면 둘 다 고쳐야 하고, 화면에 맞는 다른 곳도 손봐야 할 수 있어요.

## 게임 서버와 채널 늘리기

서버 수는 두 파일이 짝을 이뤄요 ([#708](issue:708), [#879](issue:879)).

- `settings.json`의 `game-num-inst`: 게임 서버 개수
- `settings.json`의 `game-num-cpu`: 게임 서버 하나가 만드는 채널 개수
- `Server/lib/sub/global.json`의 `MAIN_PORTS`: 게임 서버마다 포트 하나. 개수가 `game-num-inst`와 같아야 해요.

게임 서버를 2개로 늘린다면 이렇게 해요.

```json
"game-num-inst": 2
```

```json
"MAIN_PORTS": [ 8080, 8090 ]
```

`MAIN_PORTS`가 모자라면 `Error: bind EACCES NaN`이 나와요 ([#879](issue:879)).

채널은 게임 서버 포트에 416을 더한 번호부터 하나씩 써요 (`Server/lib/Game/cluster.js`). `game-num-cpu`가 1, `game-num-inst`가 2, `MAIN_PORTS`가 `8080, 8090`이면 `8080`, `8090`, `8496`, `8506`을 열어야 해요 ([#708](issue:708)). 방화벽과 포트포워딩 방법은 [외부 접속 열기](doc:external-access)를 보세요.

> [참고] 서버를 이용자용, 운영자 전용, 대회용으로 나누는 접근 권한 관리는 기본 기능이 없어서 직접 코드를 고쳐야 해요 ([#638](issue:638)).

## 상단 메뉴에 버튼 넣기

`도움말`, `설정`, `상점` 같은 메뉴 버튼이에요.

1. `Server/lib/Web/views/kkutu.pug`의 `div.kkutu-menu` 안에 `button` 줄을 하나 더해요. 다른 줄을 복사하면 쉬워요.
2. 클릭했을 때 할 일이 있다면 `Server/lib/Web/lib/kkutu/ready.js`의 `$stage.menu`에 `myBtn: $("#MyBtn")`처럼 버튼을 등록하고, 그 아래에 `$stage.menu.myBtn.on('click', …)`을 달아요.
3. `grunt default pack`을 실행해요.

버튼의 `for-lobby`, `for-master`, `for-normal`, `for-gaming` 클래스는 버튼이 보이는 상태를 정해요. 로비, 방장, 일반 참가자, 게임 중이에요. 기존 버튼을 보고 필요한 것만 남기세요.

## 새 특수 규칙 만들기 (개요)

방 만들기에서 고르는 `매너`, `미션` 같은 체크 상자가 특수 규칙이에요. 여러 파일을 함께 고쳐야 하고 코드를 직접 짜야 해요.

1. `Server/lib/const.js`의 `OPTIONS`에 항목을 더해요. 키는 짧은 코드, `name`은 영어 이름이에요.

```js
'no2': { name: "No2" }
```

2. 같은 파일의 `RULE`에서 이 규칙을 쓸 게임 모드의 `opts` 배열에 키를 넣어요.
3. `Server/lib/Web/lang/ko_KR.json`에 `opt` + 이름(`optNo2`)으로 이름을, `expl` + 이름(`explNo2`)으로 설명을 적어요.
4. 게임 규칙 코드(`Server/lib/Game/games/<모드>.js`)에서 켜졌는지 읽어요. 키는 `name`을 소문자로 바꾼 것이라 `my.opts.no2`처럼 써요. 화면 쪽(`Server/lib/Web/lib/kkutu/`)에도 반영할 것이 있다면 고치고 grunt를 실행해요.

체크 상자는 `kkutu.pug`가 `OPTIONS`를 읽어 알아서 만들어 줘요. 이 규칙을 어떻게 구현하는지까지는 이슈에서 도와주지 않는다고 저장소가 안내하고 있어요 ([#773](issue:773), [도움을 구하기 전에](doc:asking-help)).

## 주제 추가하기

주제 코드를 `const.js`에 넣고 이름을 `ko_KR.json`에 적는 일이에요. 단어를 DB에 넣는 방법까지 포함해서 [주제 추가하기](doc:themes)에 따로 정리했어요.

## 로고, 소리, 제목 바꾸기

모두 `Server/lib/Web/public/` 아래에서 해요. 이미지와 소리는 같은 이름으로 덮어쓰면 돼요.

| 바꿀 것 | 위치 |
|---|---|
| 게임 창 바깥 배경 | `img/bg/def.png` ([#404](issue:404)) |
| 로딩 화면 이미지, 서버 선택 화면 로고 | `img/kkutu/intro.png`, `img/kkutu/short_logo.png` ([#404](issue:404)) |
| 배경음악, 효과음 | `media/kkutu/` ([#403](issue:403)) |
| 파비콘 | `favicon.ico` ([#361](issue:361)) |
| 방 화면 같은 CSS로 그린 부분 | 이미지가 없고 CSS로 그려서, 바꾸려면 CSS를 고쳐야 해요 ([#404](issue:404)) |

소리나 파비콘을 바꿨는데 그대로라면 브라우저 캐시 때문이에요. `Ctrl+F5`로 새로 고치거나 개발자 도구(F12)의 Network 탭에서 `Disable cache`를 켜고 다시 불러오세요 ([#361](issue:361), [#773](issue:773)).

게임 페이지 제목은 `Server/lib/Web/views/kkutu.pug`의 `block Subject`에서 정해요. 제목 앞의 글자를 지우고 싶을 때 이 부분을 고치면 된다고 알려진 이슈가 있어요 ([#461](issue:461)). 기본 문구는 `ko_KR.json`의 `kkutu` 아래 `title`이에요.

## 점수와 경험치 배율

판이 끝나고 받는 점수와 핑은 `Server/lib/Game/kkutu.js`의 `getRewards`가 계산해요 ([#316](issue:316)). 게임 모드마다 곱하는 값이 `switch` 안에 있어요. 상점 아이템으로 배율을 주는 방법은 [상점 아이템 추가하기](doc:shop)의 `options`에 있어요.

## 출처

- 운영 도움말 "기능 구현" 장: 상단 메뉴 버튼, 버전 내역, 공지, 라운드 시간, 특수 규칙
- 원본 끄투 코드: `Server/lib/const.js`, `Server/lib/Game/master.js`, `Server/lib/Game/cluster.js`, `Server/lib/Game/kkutu.js`, `Server/lib/Web/views/kkutu.pug`, `Server/lib/Web/views/layout.pug`, `Server/lib/Web/views/portal.pug`, `Server/lib/Web/lib/kkutu/ready.js`, `Server/lib/Web/lang/ko_KR.json`, `Server/lib/Gruntfile.js`, `settings.json`, `server-setup.bat`, `server-flush.bat`
- 이슈 [#316](issue:316), [#361](issue:361), [#403](issue:403), [#404](issue:404), [#461](issue:461), [#486](issue:486), [#638](issue:638), [#708](issue:708), [#773](issue:773), [#879](issue:879), [#1050](issue:1050)
