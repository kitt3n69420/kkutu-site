# 끄투 운영 문서

사이트의 "끄투 운영" 탭에 나오는 문서의 원본이에요. 이 폴더의 `.md` 파일을 고친 뒤 저장소 맨 위에서 아래 명령을 실행하면 `data/operation.js`가 다시 만들어져요.

```shell
node tools/build-operation.js
```

`data/operation.js`는 만들어지는 파일이니 직접 고치지 마세요. 이 README는 사이트에 나오지 않아요.

## 파일 하나 = 문서 하나

파일 이름(확장자 뺀 것)이 문서의 주소예요. `nodejs.md`는 `#운영/nodejs`로 열려요.

맨 위에 머리말을 둬요.

```text
---
title: Node.js 설치하기
category: 설치
order: 20
summary: 한 문장 요약. 문서 맨 위와 검색 결과에 보여요.
keywords: 검색에 걸릴 말, 쉼표로 구분, 오류 메시지 조각도 넣어요
---
```

- `category`는 `시작하기`, `설치`, `공개하기`, `운영·관리`, `오류 해결`, `참고` 중 하나예요.
- `order`가 작은 문서부터 보여요. 분류도 그 순서를 따라요.

| order | 파일 |
|---|---|
| 10 | overview |
| 20–50 | nodejs, postgresql, redis, setup |
| 60–80 | external-access, https, social-login |
| 90–140 | admin, words, themes, shop, customize, merge-pr |
| 200–230 | err-start, err-connect, err-login, err-db |
| 300–310 | license, asking-help |

## 쓸 수 있는 문법

- 제목: `## 절`, `### 작은 절`만 써요. `#`과 `####`는 쓰지 않아요. `##` 제목은 문서 안 목차와 검색 결과에 나와요.
- 문단, `-` 목록, `1.` 번호 목록. 목록 안에 목록을 넣으려면 2칸 들여 써요.
- 코드 블록: ```` ```shell ````, ```` ```json ````, ```` ```sql ````, ```` ```js ````, ```` ```text ````. 복사 단추가 붙어요.
- 표: 첫 줄 머리, 둘째 줄 `|---|---|`.
- 알림 상자: `> [참고] …` 또는 `> [주의] …`로 시작하는 인용문.
- 글자 안: `` `코드` ``, `**굵게**`, `[글](주소)`.
- HTML, 그림, 이모지는 쓰지 않아요.

## 링크

| 쓰는 법 | 가는 곳 |
|---|---|
| `[#982](issue:982)` | JJoriping/KKuTu 이슈 982 |
| `[#965](pr:965)` | JJoriping/KKuTu PR 965 |
| `[Node.js 설치](doc:nodejs)` | 다른 문서 |
| `[포트](doc:err-start#포트가-이미-쓰이고-있어요-eaddrinuse)` | 다른 문서의 `##` 절 |
| `https://…` | 바깥 사이트 (새 탭) |

절 주소는 `##` 제목에서 만들어요. 영어는 소문자로 바꾸고, 글자·숫자·한글이 아닌 것은 지우고, 띄어쓰기는 `-`로 바꿔요. `## 포트가 이미 쓰이고 있어요 (EADDRINUSE)` → `포트가-이미-쓰이고-있어요-eaddrinuse`

## 글 쓰는 방식

- 해요체로, 짧고 쉽게 써요. 끄투 서버를 처음 여는 사람이 읽어요.
- 확인한 것만 써요. 근거는 원본 끄투 코드(JJoriping/KKuTu master), 운영 도움말(lshqqytiger/KKuTuManual), README, 닫힌 이슈예요.
- 이슈에서 가져온 해결법에는 이슈 번호를 달아요. 문서 끝에 `## 출처` 절을 둬요.
