---
title: 상점 아이템 추가하기
category: 운영·관리
order: 120
summary: 관리 페이지의 상점 DB 다루기로 아이템을 추가하고, 이미지를 알맞은 폴더에 넣은 뒤 서버를 다시 켜는 방법이에요.
keywords: 상점, 아이템, gwalli, 상점 DB 다루기, kkutu_shop, kkutu_shop_desc, group, cost, term, options, gEXP, gMNY, hEXP, hMNY, gif, 휘장, BDG1, Mhead, 상점이 안 보여요, 상점 아이템 증발, 인벤토리 안 보임, 아이템 삭제
---

상점 아이템은 데이터베이스(DB)의 표 두 개에 들어 있어요. 관리 페이지에서 한 줄을 추가하고, 이미지 파일을 맞는 폴더에 넣으면 끝이에요. 관리 페이지에 들어가는 방법은 [관리자 설정](doc:admin)에서 설명해요.

> [참고] 상점 아이템을 바꾼 뒤에는 서버를 다시 시작하라고 JJoriping이 직접 안내했어요 ([#71](issue:71)).

## 준비물

- 관리자 계정으로 로그인한 상태 ([관리자 설정](doc:admin))
- `Server/lib/sub/global.json`의 `PASS` 값. 관리 페이지에서 저장할 때 "자격 암호"로 넣어요. 틀리면 저장되지 않아요.
- 아이템 이미지 파일

## 관리 페이지에서 한 줄 추가하기

`/gwalli` 페이지의 "상점 DB 다루기" 칸에서 해요.

1. 위쪽 입력칸에 아이템 식별자를 넣고 `조회`를 눌러요. 전부 보려면 `~ALL`을 넣어요. 이미 있는 아이템은 여기서 고칠 수 있어요.
2. `추가`를 누르면 식별자를 물어봐요. 영어로 짧게 정해요. 이 식별자가 곧 이미지 파일 이름이 돼요.
3. 새로 생긴 줄의 칸을 채워요.
4. 페이지 위쪽의 자격 암호 칸에 `PASS` 값을 넣고 `적용`을 눌러요.
5. 서버를 껐다가 다시 켜요.

`적용`은 화면에 보이는 줄을 모두 저장해요. `숨기기`로 기존 줄을 감춰 두면 새 줄만 저장돼요.

## 칸의 뜻

| 칸 | 뜻 |
|---|---|
| `#` | 식별자. 이미지 파일 이름과 같아요. |
| `cost` | 가격(핑). `-1`이면 상점에 나오지 않아요 ([#811](issue:811)). |
| `hit` | 구매 횟수. 비워 두면 0이에요. |
| `term` | 사용 기간(초). `0`이면 영구예요. `604800`은 7일이에요. |
| `group` | 아이템 종류. 아래 표를 보세요. |
| `updatedAt` | 비워 두면 저장하는 시각이 들어가요. 상점에는 이 값이 큰 아이템부터 보여요. |
| `options` | 효과를 JSON으로 적어요. 효과가 없으면 `{}`를 그대로 둬요. |
| `name_ko_KR`, `desc_ko_KR` | 한국어 이름과 설명 |
| `name_en_US`, `desc_en_US` | 영어 이름과 설명 |

예를 들어 7일 동안 경험치를 25% 더 주는 휘장은 이렇게 적어요. 원본 `db.sql`에 있는 `b2_fire`가 이 값이에요.

```text
cost: -1    term: 604800    group: BDG2    options: { "gEXP": 0.25 }
```

`term`은 아이템 설명에 "N일"로 나와요. 기간이 있는 아이템은 구매한 시점부터 `term`초가 지나면 사라져요.

## group과 이미지 위치

`group`에 따라 이미지를 찾는 폴더가 달라요. 이미지는 `Server/lib/Web/public/img/kkutu/` 아래에 넣어요.

| group | 뜻 | 이미지 경로 |
|---|---|---|
| `NIK` | 이름 색깔 | `shop/<식별자>.png` |
| `BDG1` ~ `BDG4` | 휘장 | `moremi/badge/<식별자>.png` |
| `Mhead` | 모레미 머리 | `moremi/head/<식별자>.png` |
| `Meye` | 눈 | `moremi/eye/<식별자>.png` |
| `Mmouth` | 입 | `moremi/mouth/<식별자>.png` |
| `Mclothes` | 옷 | `moremi/clothes/<식별자>.png` |
| `Mshoes` | 신발 | `moremi/shoes/<식별자>.png` |
| `Mhand` | 손 (왼손과 오른손 모두에 껴요) | `moremi/hand/<식별자>.png` |
| `Mback` | 뒷배경 | `moremi/back/<식별자>.png` |
| `Mfront` | 앞 꾸미개 | `moremi/front/<식별자>.png` |
| `PIX`, `PIY`, `PIZ`, `CNS` | 특수 아이템(상자 등) | `shop/<식별자>.png` |

`M`으로 시작하는 group은 `M`을 뺀 이름이 폴더 이름이에요. 장착할 수 있는 group은 `NIK`, `BDG1`~`BDG4`, `Mhead`, `Meye`, `Mmouth`, `Mhand`, `Mclothes`, `Mshoes`, `Mback`이에요. 이 목록은 `Server/lib/const.js`의 `AVAIL_EQUIP`에 있어요. 상점 탭 분류는 같은 파일의 `GROUPS`가 정해요.

### gif 이미지

휘장과 모레미 부품은 `options`에 `"gif": true`를 넣으면 `.gif` 파일을 찾아요 ([#531](issue:531), [#626](issue:626)). 코드는 `gif`라는 키가 있는지만 보기 때문에 값을 `false`로 적어도 gif로 읽어요. gif를 쓰지 않을 때는 키를 아예 넣지 마세요. 이름 색깔과 특수 아이템(`shop` 폴더)은 항상 `.png`예요.

gif 배경이 투명하지 않으면 모레미를 가려요. 배경이 투명(RGBA 0x00000000)인지 확인하세요 ([#184](issue:184)).

## options로 줄 수 있는 효과

장착한 아이템의 `options`는 게임이 끝날 때 점수와 핑에 더해져요 (`Server/lib/Game/kkutu.js`의 `applyEquipOptions`).

| 키 | 효과 |
|---|---|
| `gEXP` | 얻은 점수에 곱해서 더해요. `0.25`면 25% 더 줘요. |
| `gMNY` | 얻은 핑에 곱해서 더해요. |
| `hEXP` | 플레이한 시간(분)에 곱해서 점수에 더해요. `20`이면 1분에 20점이에요. |
| `hMNY` | 플레이한 시간(분)에 곱해서 핑에 더해요. |
| `gif` | 위에서 설명한 gif 표시 |

## 휘장의 칭호와 이름 색깔 고치기

- 이름 색깔(`NIK`)은 `Server/lib/Web/public/css/in_game_kkutu_shop.css`에 `.x-<식별자>{ color: … }` 형태로 있어요. 새 색을 쓰려면 같은 식으로 줄을 더해요.
- `[GM]` 같은 칭호는 휘장 식별자를 코드가 직접 비교해서 붙여요. `b1_gm`을 검색하면 `Server/lib/Web/lib/kkutu/body.js`와 `in_game_kkutu_shop.css`가 나와요 ([#164](issue:164), [#181](issue:181)).
- `Web/lib` 아래 파일을 고쳤다면 `Server/lib`에서 `grunt default pack`을 다시 실행해야 화면에 반영돼요. 자세한 건 [자주 고치는 것들](doc:customize)에 있어요.

## 문제가 생겼을 때

### 추가했는데 상점에 안 보여요

서버를 다시 시작했는지 확인하세요. 게임 서버와 웹 서버가 시작할 때 상점 데이터를 한 번 읽어 두기 때문에, 저장만 하고 재시작하지 않으면 상점이 비어 보일 수 있어요 ([#811](issue:811), [#529](issue:529)). 이 문제를 고치는 [PR #925](pr:925)는 아직 master에 합쳐지지 않았어요. `cost`가 `-1`이면 재시작해도 상점에 나오지 않아요.

### 아이템 하나 때문에 상점이나 인벤토리가 통째로 안 열려요

아이템을 추가한 뒤 다른 아이템이 전부 사라졌다면, 방금 추가한 아이템의 값이 잘못됐을 가능성이 커요 ([#674](issue:674)). 끄투는 아이템을 못 불러올 때를 대비한 처리가 없어서, 잘못된 값 하나가 인벤토리 전체를 못 열게 만들어요 ([#1102](issue:1102)). `group`, `options` 같은 칸을 비우거나 JSON을 틀리게 적지 않았는지 보세요. 의심되는 아이템은 고치거나 DB에서 지워요.

`updatedAt` 값이 같은 아이템이 있는지 확인해 보라는 안내도 있었어요 ([#666](issue:666)).

### 아이템 삭제하기

관리 페이지에는 삭제 단추가 없어요. pgAdmin에서 지워요 ([#554](issue:554), [#674](issue:674)).

1. pgAdmin에서 `Servers` > `PostgreSQL` > `Databases` > `main`에 연결해요 (비밀번호 입력).
2. 위쪽 메뉴 `Tools` > `Query Tool`을 열어요.
3. 아래처럼 입력하고 번개 모양 단추(실행, F5)를 눌러요.

```sql
DELETE FROM kkutu_shop WHERE _id = 'myitem';
DELETE FROM kkutu_shop_desc WHERE _id = 'myitem';
```

pgAdmin 설치와 사용법은 [PostgreSQL 설치하기](doc:postgresql)에 있어요. 지운 뒤에는 서버를 다시 시작해요.

> [참고] `GM 배지`(`b1_gm`)처럼 `cost`가 `-1`인 아이템은 비매품이라 상점에서 살 수 없어요. 유저에게 주려면 관리 페이지에서 직접 넣어야 해요 ([#1102](issue:1102), [관리자 설정](doc:admin)).

## 출처

- 원본 끄투 코드: `Server/lib/Web/views/gwalli.pug`, `Server/lib/Web/lib/in_admin.js`, `Server/lib/Web/routes/admin.js`, `Server/lib/Web/routes/major.js`, `Server/lib/Web/lib/kkutu/body.js`, `Server/lib/Game/kkutu.js`, `Server/lib/const.js`, `Server/lib/Game/shop.js`, `db.sql`
- 운영 도움말 "문제 해결" (상점 데이터를 고친 뒤 서버 재부팅)
- 이슈 [#71](issue:71), [#164](issue:164), [#181](issue:181), [#184](issue:184), [#529](issue:529), [#531](issue:531), [#554](issue:554), [#626](issue:626), [#666](issue:666), [#674](issue:674), [#811](issue:811), [#1006](issue:1006), [#1102](issue:1102)
