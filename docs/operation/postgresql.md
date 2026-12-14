---
title: PostgreSQL 설치하고 DB 만들기
category: 설치
order: 30
summary: 유저·단어·상점 자료가 들어가는 PostgreSQL을 설치하고, 끄투의 db.sql을 main 데이터베이스에 넣어요.
keywords: postgres, psql, pgadmin, createdb, dropdb, db.sql, main, 5432, 비밀번호, 데이터베이스, sql shell, services.msc
---

## 어떤 버전을 깔까요

**PostgreSQL 11**(11.22)을 권해요.

- 끄투가 쓰는 `pg` 모듈과 PostgreSQL 버전이 맞지 않으면 접속 단계에서 오류가 나요. 2023년에 "Node.js 16, PostgreSQL 11, pg 8.0.3에서 정상 작동"이 확인됐고 ([#1069](issue:1069)), 2026년에도 PostgreSQL 18을 깔고 막힌 사람에게 11로 내려 보라고 답했어요 ([#1148](issue:1148)).
- 2022년 5월 전 코드는 PostgreSQL 13 이상과 연결되지 않아요. 그때 운영 도움말은 9.6을 권했어요.

## Windows에 설치하기

1. [PostgreSQL 11.22 설치 파일](https://get.enterprisedb.com/postgresql/postgresql-11.22-1-windows-x64.exe)을 받아 실행해요.
2. 설치 중에 `postgres` 계정의 비밀번호를 정하라고 나와요. 이 비밀번호는 나중에 `global.json`의 `PG_PASSWORD`에 그대로 넣어요. 한/영 전환 실수가 잦으니 영문과 숫자로 정하고 적어 두세요 ([#478](issue:478)).
3. 포트는 기본값 `5432`를 그대로 둬요.
4. 마지막에 Stack Builder를 실행할지 물으면 체크하지 않아도 돼요.

PostgreSQL은 Windows 서비스로 등록돼서 컴퓨터를 켜면 저절로 실행돼요. 꺼져 있으면 `Win + R`을 누르고 `services.msc`를 입력해서 `postgresql-x64-11` 서비스를 시작해요 ([#302](issue:302)).

## Linux에 설치하기

Debian·Ubuntu는 이렇게 설치해요.

```shell
sudo apt install postgresql
sudo systemctl enable --now postgresql
```

배포판마다 깔리는 버전이 달라요. 끄투가 DB에 붙지 못하면 버전부터 확인하세요(`psql --version`). 끄투는 비밀번호로 접속하므로 `postgres` 계정에 비밀번호를 정해 줘요.

```shell
sudo -u postgres psql -c "ALTER USER postgres PASSWORD '비밀번호';"
```

재부팅한 뒤 `ECONNREFUSED 127.0.0.1:5432`가 나면 PostgreSQL이 자동으로 켜지지 않은 거예요. 위의 `systemctl enable` 명령을 확인하세요 ([#1104](issue:1104)).

## main 데이터베이스 만들고 db.sql 넣기

끄투 저장소 맨 위에 있는 `db.sql`에는 테이블과 단어, 기본 상점 자료가 들어 있어요. 먼저 [끄투 저장소를 받아](doc:setup) 두세요.

### Windows

1. PostgreSQL을 설치한 폴더의 `bin` 폴더로 가요. 기본 위치는 `C:\Program Files\PostgreSQL\11\bin`이에요.
2. 탐색기 주소창에 `cmd`를 입력하고 Enter를 누르면 그 자리에서 명령 프롬프트가 열려요.
3. 아래 두 명령을 차례로 입력해요. 비밀번호를 물으면 설치할 때 정한 비밀번호를 넣어요. 입력하는 글자는 화면에 보이지 않아요.

```shell
createdb -U postgres main
psql -U postgres -d main -f "C:\KKuTu\db.sql"
```

`-f` 뒤에는 `db.sql`의 실제 경로를 넣어요. 파일이 커서 몇 분 걸려요.

PowerShell에서는 명령 앞에 `.\`를 붙여야 해요 ([#1097](issue:1097), [#1148](issue:1148)).

```shell
.\createdb -U postgres main
.\psql -U postgres -d main -f "C:\KKuTu\db.sql"
```

> [주의] pgAdmin의 Query Tool에 db.sql 내용을 붙여 넣으면 `ERROR: "1" 부근` 같은 오류가 나요 ([#1148](issue:1148)). db.sql은 psql로 넣는 형식이라서 꼭 `psql -f`를 쓰세요.

### Linux

README에 나온 방법이에요. 끄투 저장소 폴더에서 실행해요.

```shell
sudo -u postgres createdb main
sudo -u postgres psql --quiet main < ./db.sql
```

### 잘 들어갔는지 확인하기

```shell
psql -U postgres -d main -c "SELECT COUNT(*) FROM kkutu_ko;"
```

숫자가 나오면 됐어요. `"users" 이름의 릴레이션(relation)이 없습니다` 같은 오류가 나면 db.sql이 제대로 들어가지 않은 거예요. 아래처럼 지우고 다시 넣어요 ([#1097](issue:1097)).

## 처음부터 다시 만들기

`createdb`에서 `"main" 이름의 데이터베이스가 이미 있음`이 나오면 이미 만든 적이 있는 거예요. 글자가 깨져서 `?ㅻ쪟: "main" ?대쫫???곗씠?곕쿋?댁뒪???대? ?덉쓬`처럼 보이기도 해요. 그대로 써도 되고, 처음부터 다시 넣으려면 지운 뒤 다시 만들어요 ([#546](issue:546), [#1097](issue:1097)).

```shell
dropdb -U postgres main
```

> [주의] 지우면 유저, 단어, 상점 자료가 모두 사라져요. 운영 중인 서버라면 먼저 백업하세요. 백업은 `pg_dump -U postgres main > backup.sql`, 되살리기는 빈 main을 만든 뒤 `psql -U postgres -d main -f backup.sql`이에요.

## DB를 직접 다루는 도구

단어를 한꺼번에 지우거나 망가진 상점 아이템을 고칠 때는 SQL을 직접 실행해요.

- **SQL Shell (psql)**: 시작 메뉴에 있어요. Server, Database, Port, Username을 차례로 물으면 Enter로 기본값을 쓰되 Database에는 `main`을 입력해요. 그다음 비밀번호를 넣어요 ([#734](issue:734), [#23](issue:23)).
- **pgAdmin**: Servers → PostgreSQL 11 → Databases → main을 고르고 위 메뉴의 Tools → Query Tool을 열어요. SQL을 입력하고 실행 단추(F5)를 눌러요 ([#674](issue:674)).

`.sql` 파일을 고쳐도 이미 만든 DB에는 아무 영향이 없어요. db.sql은 처음 넣을 때만 쓰는 백업본이에요 ([#1125](issue:1125)).

## 출처

- 운영 도움말 "구축" 3번, 6번
- README "설치 방법"
- 이슈 [#23](issue:23), [#302](issue:302), [#478](issue:478), [#546](issue:546), [#674](issue:674), [#734](issue:734), [#1069](issue:1069), [#1097](issue:1097), [#1104](issue:1104), [#1125](issue:1125), [#1148](issue:1148)
