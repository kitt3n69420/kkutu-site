---
title: PR 합치기
category: 운영·관리
order: 140
summary: 다른 개발자가 만든 PR(병합 요청)을 내 끄투 저장소에 Git으로 합치는 방법과, 운영하면서 자주 쓰는 PR 목록이에요.
keywords: PR, Pull Request, 병합 요청, merge, git remote add, git remote update, git merge, conflict, 충돌, git merge --abort, fork, 포크, git push, 그림퀴즈, 별명 변경, 볼륨 조절, XSS, 로그 파일, 최신 Node.js
---

원하는 기능을 이미 다른 사람이 만들어서 PR로 올려 둔 경우가 있어요. Git을 쓰면 그 변경 사항을 내 저장소에 그대로 가져올 수 있어요. 이 문서는 [운영 도움말의 "PR 병합"](https://github.com/lshqqytiger/KKuTuManual) 장을 따라 해요.

> [참고] 끄투 master에는 아직 합쳐지지 않은 PR이 많아요. PR이 master에 합쳐졌는지는 GitHub의 PR 페이지에서 `Merged` 표시로 확인해요. 이미 합쳐진 PR은 새로 받은 master에 들어 있으니 따로 합칠 필요가 없어요.

## 준비

- 저장소를 zip으로 받았다면 Git으로 관리할 수 없어요. `git clone`으로 받은 저장소가 필요해요 ([끄투 받고 설정하기](doc:setup)).
- [Git](https://git-scm.com/)이 설치돼 있어야 해요.
- 내 서버 저장소를 GitHub에 올려 두려면 JJoriping/KKuTu의 Fork가 필요해요. 저장소 페이지 오른쪽 위의 `Fork` 단추로 만들어요. Fork는 `https://github.com/깃허브ID/KKuTu`에 생겨요.

Fork를 만들었다면 내 Fork를 받아서 써요. PowerShell이나 명령 프롬프트에서 실행해요.

```shell
git clone https://github.com/깃허브ID/KKuTu
```

명령을 실행한 곳에 `KKuTu` 폴더가 생기면 성공이에요. Fork 없이 JJoriping/KKuTu를 그대로 `clone`해서 내 컴퓨터에서만 합쳐도 돼요. 이때는 마지막 `git push` 단계가 필요 없어요.

## 1. PR 주인의 저장소 주소 찾기

PR 페이지 가운데에 이런 문구가 있어요.

```text
someone wants to merge n commits into JJoriping:master from someone:branch
```

`someone:branch`를 누르면 `https://github.com/someone/KKuTu/tree/branch`로 가요. 여기서 `https://github.com/someone/KKuTu` 부분이 저장소 주소고, `branch`가 가져올 가지(branch) 이름이에요. 위 주소는 예시이니 실제 PR 페이지에서 확인하세요.

## 2. 저장소 가져와서 합치기

`clone`한 `KKuTu` 폴더에서 실행해요.

```shell
git remote add someone https://github.com/someone/KKuTu.git
git remote update
git merge someone/branch
```

- `git remote add`: PR 주인의 저장소를 `someone`이라는 이름으로 등록해요. 이름은 마음대로 정해도 돼요.
- `git remote update`: 등록한 저장소의 새 내용을 받아와요.
- `git merge`: 그 가지를 내 저장소에 합쳐요.

## 충돌이 났을 때

내가 고친 파일과 PR이 고친 곳이 겹치면 충돌(Conflict)이 나요. 파일 안에 `<<<<<<<`, `=======`, `>>>>>>>` 표시가 생겨요. 편집기에서 어느 쪽을 남길지 정해서 표시를 지워요.

모두 해결했다면 이어서 실행해요. 충돌이 없었다면 필요 없어요.

```shell
git add .
git merge --continue
```

합치다가 마음이 바뀌면 이 명령으로 합치기 전 상태로 돌아가요.

```shell
git merge --abort
```

이미 합친 뒤에 되돌리려면 Revert를 해야 해요. 도움말은 그 방법을 설명하지 않아요.

## 3. GitHub에 올리기 (Fork를 쓸 때)

```shell
git push
```

## 합친 뒤에 할 일

PR이 어떤 파일을 바꿨느냐에 따라 달라요.

- 패키지가 바뀌었을 수 있어요. 새로 설치하려면 `server-flush.bat`을 실행한 뒤 `server-setup.bat`을 실행해요. 이 두 파일은 [끄투 받고 설정하기](doc:setup)에 나와요. `server-setup.bat`은 `Server`에서 `node setup`을 하고, 끝에 `grunt default pack`도 실행해요.
- 화면 스크립트(`Server/lib/Web/lib` 아래)가 바뀌었다면 `Server/lib`에서 `grunt default pack`이 꼭 필요해요. 자세한 건 [자주 고치는 것들](doc:customize)에 있어요 ([#1050](issue:1050)).
- 서버를 껐다가 다시 켜요.

## 자주 쓰는 PR

운영 도움말의 "기능 구현"과 "문제 해결"에 나오는 PR이에요. "master" 칸은 이 문서를 쓸 때 원본 저장소(JJoriping/KKuTu)에 합쳐졌는지 보여줘요. 합쳐지지 않은 PR은 나중에 충돌이 나거나 내 코드와 맞지 않을 수 있어요. 합치기 전에 PR의 변경 파일을 꼭 읽어 보세요.

### 기능

| PR | 하는 일 | master |
|---|---|---|
| [#326](pr:326) | 그림퀴즈 | 아니요 |
| [#553](pr:553) | 서버 로그를 파일로 남기기 | 아니요 |
| [#865](pr:865) | 별명 변경 기능 | 아니요 |
| [#871](pr:871) | WAF 서비스와 함께 쓸 수 있게 | 아니요 |
| [#877](pr:877) | 볼륨 조절 기능 | 아니요 |
| [#935](pr:935) | XSS 취약점을 이용한 공격 막기 | 아니요 |

### 오류와 문제

| PR | 해결하는 문제 | master |
|---|---|---|
| [#965](pr:965) | 최신 Node.js에서 끄투가 안 켜질 때 (`Game server #1 has an error: Error: connect ECONNREFUSED 127.0.0.2:8080`) | 예 |
| [#958](pr:958) | 최신 Node.js에 더해 TypeORM과 일부 코드까지 새로 고칠 때 | 아니요 |
| [#970](pr:970) | `TypeError: Cannot read property 'reasonBlocked' of undefined` | 예 |
| [#934](pr:934) | 카카오 로그인 `InternalOAuthError: failed to fetch user profile` | 예 |
| [#598](pr:598) | 구글 로그인 `InternalOAuthError: failed to fetch user profile` | 아니요 |
| [#932](pr:932) | 달달소 로그인 `Cannot read property 'image' of undefined` | 아니요 |
| [#887](pr:887) | 상단 메뉴에 마우스를 대면 공지사항이 밀림 | 예 |
| [#584](pr:584) | 게임 로딩 화면이 깨짐 | 아니요 |
| [#781](pr:781) | 손님 계정 채팅에서 프로필이 안 열리고 말풍선이 안 보임 | 아니요 |
| [#925](pr:925) | 상점 데이터를 고친 뒤 서버를 다시 켜야만 상점이 뜨는 문제 | 아니요 |
| [#985](pr:985) | 도움말 어인정 메뉴의 '사용 가능한 단어 그룹'이 제대로 안 나옴 | 아니요 |
| [#977](pr:977) | KKuTu Server Manager에서 간헐적으로 줄바꿈이 어긋남 | 아니요 |
| [#975](pr:975) | 트위치 로그인 문제. 합쳐지지 않고 닫혔어요. | 닫힘 |

> [참고] "예"인 PR은 master에 들어 있어요. 이 PR들은 최신 master를 받았다면 이미 적용된 거예요. 도움말이 "적용하세요"라고 한 PR이라도 이미 합쳐졌을 수 있으니, 먼저 내 저장소가 최신 master를 기반으로 하는지 보세요. 로그인 오류와 해결은 [소셜 로그인](doc:social-login), 실행 오류는 [서버가 안 켜져요](doc:err-start)를 같이 보세요.

## 출처

- 운영 도움말 "PR 병합" 장 (2024년 1월 12일): Fork, clone, remote, merge, 충돌, push
- 운영 도움말 "기능 구현"과 "문제 해결" 장: PR 목록과 설명
- 원본 끄투 `server-setup.bat`, `server-flush.bat`, `Server/setup.js`
- 이슈 [#1050](issue:1050)
- PR 병합 여부는 원본 저장소 master의 병합 기록 기준
