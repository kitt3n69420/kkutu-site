---
title: DB·관리 페이지·상점 오류
category: 오류 해결
order: 230
summary: 데이터베이스(PostgreSQL) 오류, 관리 페이지(/gwalli) 오류, 상점·단어 관련 문제를 오류 문장별로 찾아요.
keywords: Error when querying, Context, 릴레이션이 없습니다, relation does not exist, users, session, kkutu_shop, kkutu_shop_desc, kkutu_cw_en, createdb, dropdb, psql, 내부 또는 외부 명령, main 이름의 데이터베이스는 이미 있음, 글자 깨짐, pgAdmin, ERROR 1 부근, db.sql, gwalli, error 400, Cannot read property insert of undefined, Cannot read property toString of undefined, KKUTUHOT_PATH, 인기 단어, 상점이 비어, 인벤토리, ON CONFLICT, 다른 주제, 봇
---

DB 오류는 서버 로그에 두 줄로 나와요. `Error when querying:` 뒤에 실행하려던 명령이, 바로 아래 `Context:` 뒤에 DB가 돌려준 이유가 적혀요(코드). 이유 줄을 읽으면 돼요. DB를 만드는 순서와 직접 다루는 법은 [PostgreSQL 설치하고 DB 만들기](doc:postgresql)에 있어요.

## `Error when querying: ... Context: error: "users" 이름의 릴레이션(relation)이 없습니다`

```text
Error when querying: UPDATE users SET "server"='' WHERE "server"='0'
Context: error: "users" 이름의 릴레이션(relation)이 없습니다
Error when querying: SELECT * FROM kkutu_shop WHERE TRUE
Context: error: "kkutu_shop" 이름의 릴레이션(relation)이 없습니다
```

영어 PostgreSQL이면 `Context: error: relation "session" does not exist`로 나와요 ([#501](issue:501)).

**원인** `main` 데이터베이스에 표(테이블)가 없어요. `db.sql`을 넣지 않았거나 중간에 실패한 거예요. `users`, `session`, `kkutu_shop`, `kkutu_shop_desc` 같은 어떤 표 이름이든 같은 원인이에요 ([#1097](issue:1097), [#487](issue:487), [#501](issue:501), [#1059](issue:1059)). 이 오류가 나면 서버는 켜져도 접속이 안 돼요. 이슈에서는 접속 화면이 "응답하는 데 시간이 너무 오래 걸립니다"로 보였어요 ([#1059](issue:1059)).

**해결** 기존 `main`을 지우고 `db.sql`을 다시 넣어요. 답변자가 권한 문제가 아니라 DB가 제대로 구축되지 않은 것이라고 답했어요 ([#1097](issue:1097), [#803](issue:803)). 명령은 [PostgreSQL 설치하고 DB 만들기의 "처음부터 다시 만들기"](doc:postgresql)를 따라 하세요. 지우면 유저와 단어가 모두 사라지니 운영 중인 서버라면 백업부터 해요.

## `createdb`에서 `"main" 이름의 데이터베이스는 이미 있음`

```text
createdb: 데이터베이스 만들기 실패: 오류:  "main" 이름의 데이터베이스는 이미 있음
```

한국어 Windows에서는 글자가 깨져서 `?ㅻ쪟: "main" ?대쫫???곗씠?곕쿋?댁뒪???대? ?덉쓬`처럼 보여요 ([#127](issue:127), [#546](issue:546), [#1097](issue:1097)).

**뜻** `main`을 이미 만들었다는 거예요. 오류가 아니에요. 만드는 단계를 건너뛰고 `db.sql`만 넣으면 돼요 ([#546](issue:546)). 처음부터 다시 하고 싶으면 `dropdb`로 지운 뒤 다시 만들어요 ([PostgreSQL 설치하고 DB 만들기](doc:postgresql)).

## `'psql'은(는) 내부 또는 외부 명령... 아닙니다` (`createdb`, `dropdb`도 같아요)

```text
'dropdb'은(는) 내부 또는 외부 명령, 실행할 수 있는 프로그램, 또는
배치 파일이 아닙니다.
```

**원인** `psql.exe`, `createdb.exe`, `dropdb.exe`는 PostgreSQL을 설치한 폴더의 `bin` 폴더 안에 있어요. 그 폴더에서 실행하지 않아서 못 찾는 거예요 ([#1097](issue:1097), [#557](issue:557), [#1148](issue:1148)).

**해결**

1. 명령 프롬프트(CMD)에서 `bin` 폴더로 이동해요. Windows 기본 위치는 `C:\Program Files\PostgreSQL\버전\bin`이에요 ([#557](issue:557)). 다른 드라이브에 설치했으면 `d:`처럼 드라이브를 먼저 바꿔요.

   ```shell
   cd "C:\Program Files\PostgreSQL\11\bin"
   dropdb -U postgres main
   ```

2. PowerShell에서는 명령 앞에 `.\`를 붙여요 ([#1097](issue:1097), [#1148](issue:1148)).

   ```shell
   .\dropdb -U postgres main
   ```

3. `DROP DATABASE main;`처럼 SQL 문장은 CMD에 입력하는 게 아니에요. `'drop'은(는) 내부 또는 외부 명령...`이 나오는 이유예요. SQL은 SQL Shell(psql) 안에서 쳐요 ([#1097](issue:1097)).

## pgAdmin에서 `ERROR: "1" 부근`

```text
ERROR: "1" 부근
LINE 312: 1 쥐 0,1,0,3반주단|5,1,0,3복와상...
```

pgAdmin의 Query Tool에 `db.sql` 내용을 그대로 붙여 넣어 실행하면 나와요 ([#1148](issue:1148)). `db.sql`은 `psql -f`로 넣는 형식이에요. 답변자도 pgAdmin이 아니라 `psql -U "postgres" -d "main" -f "(SQL 파일 경로)"` 명령을 쓰라고 안내했어요 ([#1148](issue:1148), [#546](issue:546)). 위 항목처럼 `bin` 폴더에서 실행해요.

## `relation "kkutu_cw_en"`이 없어요

```text
Error when querying: SELECT * FROM kkutu_cw_en WHERE ...
Context: error: "kkutu_cw_en" 이름의 릴레이션(relation)이 없습니다
```

원본 `db.sql`에는 십자말풀이 표가 `kkutu_cw_ko` 하나뿐이에요(코드). 영어 십자말풀이 표(`kkutu_cw_en`)는 원래 DB에 없어요 ([#538](issue:538)). 이 오류는 영어 십자말풀이·그림퀴즈를 넣은 PR을 쓰는 서버에서 났어요 ([#535](issue:535)). 해결은 `kkutu_cw_en` 표를 만드는 것이라는 답변이 있었지만 표의 내용은 확인되지 않았어요 ([#535](issue:535)). 원본 `const.js`에는 한국어 십자말풀이(`KCW`)만 있어서 원본 그대로는 이 표를 쓰지 않아요.

## `INSERT INTO session ... ON CONFLICT` 오류

```text
Error when querying: INSERT INTO session ("profile", "createdAt", "_id") ... ON CONFLICT (_id) DO UPDATE SET ...
Context: error: ON CONFLICT 절을 사용하는 경우, unique 나 exclude 제약 조건이 있어야 함
```

로그인할 때 이 오류가 나면서 로그인이 풀려요. 이슈에서는 **DB 백업본이 손상**된 것이 원인이었어요. PostgreSQL을 다시 설치해도 그대로였어요 ([#711](issue:711)). 백업을 되살린 DB라면 그 백업을 의심하고, 의심되면 `db.sql`로 [처음부터 다시 만드세요](doc:postgresql).

## `/gwalli`에 `{"error":400}`만 나와요

```json
{"error":400}
```

로그인하지 않았거나, 로그인한 계정의 식별 번호가 `global.json`의 `ADMIN`에 없을 때 나와요 ([#1122](issue:1122), [#1089](issue:1089), [#994](issue:994)). 식별 번호는 게임 안 채팅에서 `/id`로 알 수 있어요 ([#994](issue:994)). 관리자 칭호나 휘장으로 구분하지 않아요 ([#1089](issue:1089)). 자세한 순서는 [관리자 설정과 관리 페이지](doc:admin)에 있어요.

> [주의] `global.json`을 이슈나 채팅에 올릴 때 `PG_PASSWORD`와 `PASS`가 그대로 보이지 않게 가리세요 ([#1089](issue:1089)).

## 단어를 넣었는데 `Cannot read property 'insert' of undefined`

```text
TypeError: Cannot read property 'insert' of undefined
    at onKKuTuDB (...\Server\lib\Web\routes\admin.js:173:12)
```

**원인** 관리 페이지의 **자격 칸**에서 "테이블"이 비었거나 `ko`, `en`이 아니라서 DB 표를 못 찾았어요. 맨 위 **자격**에 암호(`global.json`의 `PASS`)와 테이블 코드(`ko` 또는 `en`)를 모두 적어야 해요 ([#442](issue:442), [#76](issue:76)). 테이블 칸에 `main`처럼 DB 이름을 넣으면 오류가 나요 ([#442](issue:442)). 그리고 이 오류가 서버를 죽이는 건 코드의 결함이었어요. 표가 없다고 판단하고도 함수를 끝내지 않아서 생겼어요 ([#895](issue:895)).

**해결** 자격 칸을 확인해요. 결함은 [#896](pr:896)에서 고쳐졌고 master에 병합됐어요. 오래된 코드라면 최신 master를 받아요. 단어 추가 방법은 [단어 추가하고 고치기](doc:words)에 있어요.

## 인기 단어를 누르면 서버가 꺼져요 (`Cannot read property 'toString' of undefined`)

```text
admin.js:118
var data = JSON.parse(file.toString());
TypeError: Cannot read property 'toString' of undefined
```

**원인** `global.json`의 `KKUTUHOT_PATH`가 가리키는 파일이 없어서예요. 원본 코드는 파일을 못 읽어도 그대로 `toString()`을 불러서 웹 서버가 꺼져요 ([#76](issue:76), [#895](issue:895)). 이슈에서는 `W: closed with code 0`으로 보였어요 ([#76](issue:76)). 개발자 답변도 "그 경로에 파일이 있는지 확인하라"였어요 ([#76](issue:76)).

**해결** 파일이 있게 만들어요. 방법은 [단어 추가하고 고치기의 "인기 단어 조회가 서버를 멈추게 해요"](doc:words#인기-단어-조회가-서버를-멈추게-해요)에 있어요. 기본 경로는 `/kkutu/data/kkutuhot.json`이에요(`global.inc.json`).

## 상점 아이템을 고쳤는데 상점이 비었어요

관리 페이지에서 아이템을 넣거나 고친 뒤에는 **서버를 다시 켜야** 상점에 보여요. 끄투가 원래 그렇게 만들어졌어요 ([#811](issue:811), [#71](issue:71)). 가격 `cost`가 `-1`이면 상점에서 구매할 수 없어요 ([#811](issue:811)). 이 문제를 고치는 PR [#925](pr:925)는 master에 병합되지 않았어요. 자세한 건 [상점 아이템 추가하기](doc:shop)에 있어요.

## 아이템 하나 때문에 상점·인벤토리가 통째로 비어요

아이템을 추가했더니 상점에 방금 만든 아이템만 보이고 나머지가 사라지거나 ([#674](issue:674)), 인벤토리와 기본 눈·입까지 안 보여요 ([#1102](issue:1102)).

**원인** 끄투는 아이템을 못 불러올 때를 위한 처리가 없어서, 잘못된 값 하나가 목록 전체를 막아요 ([#1102](issue:1102)).

**해결** 방금 추가한 아이템을 지우거나 고쳐요. 지우는 SQL과 pgAdmin 사용법은 [상점 아이템 추가하기](doc:shop)와 [PostgreSQL 설치하고 DB 만들기](doc:postgresql)에 있어요 ([#674](issue:674)).

## 산 아이템이 인벤토리에 없어요

구매 메시지는 떴는데 인벤토리가 비어 있어요 ([#786](issue:786), [#1102](issue:1102)). 순서대로 확인해요.

1. 되팔기를 했는지, 새로고침을 했는지 봐요 ([#1102](issue:1102)).
2. 관리 페이지의 **유저 DB 다루기**에서 그 유저의 보관함에 아이템이 들어왔는지 봐요. 들어왔다면 아이템 DB 설정(이미지 파일이 없거나 상점 DB에 아이템이 없는 경우)이 잘못된 거예요. 안 들어왔다면 지급 과정의 문제예요 ([#786](issue:786)).
3. GM 배지는 비매품이라 상점에서 못 사요. 관리 페이지에서 직접 넣어요 ([#1102](issue:1102)).
4. 인벤토리가 통째로 비면 위 항목의 "아이템 하나 때문에" 경우예요 ([#1102](issue:1102)).

## 단어를 넣었는데 단어 대결에서 "다른 주제"라고 해요

끝말잇기에서는 되는데 단어 대결에서만 "다른 주제"가 나와요. 단어의 `theme`에 주제 코드가 없거나, 주제 자체가 `const.js`와 언어 파일에 제대로 등록되지 않은 경우예요 ([#190](issue:190)). 서버를 다시 켜도 같은 증상이 계속돼서 결론이 나지 않은 사례도 있어요 ([#788](issue:788)). 고치는 방법은 [단어 추가하고 고치기](doc:words)와 [주제 추가하기](doc:themes)에 있어요.

## 봇이 가장 센 단계만 한글 단어를 쳐요

새 DB에서는 단어의 `hit`(사용 횟수)가 쌓이지 않아서 낮은 단계의 봇이 낼 단어를 못 찾아요 ([#974](issue:974)). `hit` 값을 직접 조정해서 해결했어요([#974](issue:974)). 방법은 [단어 추가하고 고치기](doc:words)에 있어요.

## 출처

- 끄투 소스 `Server/lib/sub/collection.js`, `Server/lib/Web/routes/admin.js`, `Server/lib/Web/db.js`, `Server/lib/sub/global.inc.json`, `db.sql`
- 운영 도움말 "문제 해결" (상점 항목)
- 이슈 [#71](issue:71), [#76](issue:76), [#127](issue:127), [#190](issue:190), [#442](issue:442), [#487](issue:487), [#501](issue:501), [#535](issue:535), [#538](issue:538), [#546](issue:546), [#557](issue:557), [#674](issue:674), [#711](issue:711), [#786](issue:786), [#788](issue:788), [#803](issue:803), [#811](issue:811), [#895](issue:895), [#974](issue:974), [#994](issue:994), [#1059](issue:1059), [#1089](issue:1089), [#1097](issue:1097), [#1102](issue:1102), [#1122](issue:1122), [#1148](issue:1148)
- PR [#896](pr:896) 병합. [#925](pr:925) 미병합
