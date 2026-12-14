---
title: 소셜 로그인 설정하기
category: 공개하기
order: 80
summary: auth.json에 키를 넣고 각 로그인 제공사에 콜백 주소를 등록해서 구글, 디스코드, 카카오 같은 소셜 로그인을 켜는 방법이에요.
keywords: 소셜 로그인, auth.json, auth.inc.json, passport, 구글 로그인, 디스코드 로그인, 카카오 로그인, 네이버, 페이스북, 트위터, 트위치, 깃허브, 달달소, clientID, clientSecret, callbackURL, redirect_uri_mismatch, OAuth Strategy is not loaded, OAuth2Strategy requires a clientID option, InternalOAuthError, failed to fetch user profile, undefined, 로그인 버튼이 안 보여요, 로그인 버튼 없음
---

## 로그인이 켜지는 조건

소셜 로그인은 공개 서버에서만 써요. `Server/lib/sub/pub.txt` 파일이 있어야 해요. 이 파일이 없으면 로그인 주소가 소셜 로그인 대신 시험용 계정으로 바로 들어가요. 자세한 내용은 [서버 설치하고 켜기](doc:setup)에 있어요.

소셜 로그인 코드는 이미 끄투에 들어 있어요. 코드는 고칠 필요가 없고, `auth.json`에 키만 넣고 서버를 다시 켜면 돼요 ([#1124](issue:1124)).

지원하는 제공사는 달달소, 디스코드, 페이스북, 깃허브, 구글, 인스타그램, 카카오, 라인, 네이버, 스포티파이, 트위치, 트위터예요.

## 1. 제공사에서 앱 등록하기

쓰려는 제공사의 개발자 사이트에서 앱(애플리케이션)을 등록해요. 그러면 API 키(clientID)와 시크릿 키(clientSecret)를 받아요. 화면은 제공사마다 달라서 "(제공사 이름) OAuth 앱 등록"으로 찾아보세요.

등록할 때 **콜백 주소**(리디렉션 URI)를 꼭 넣어야 해요. `/login/제공사/callback` 앞에 접속 주소를 붙여요.

| 상황 | 등록할 주소 (구글 예시) |
|---|---|
| 내 컴퓨터에서 시험 | `http://localhost/login/google/callback` |
| 도메인 사용 | `http://내도메인/login/google/callback` |
| HTTPS 사용 | `https://내도메인/login/google/callback` |

- 제공사 이름 자리는 `google`, `discord`, `kakao`처럼 `auth.json`의 키 이름이에요.
- 서버를 열어 둔 주소와 한 글자라도 다르면 로그인이 안 돼요. 포트 번호나 `https`도 같아야 해요.
- 구글은 `localhost`도 등록할 수 있어요 ([#1124](issue:1124)).
- HTTPS 설정은 [HTTPS 적용하기](doc:https)를 보세요.

## 2. auth.json에 키 넣기

`Server/lib/sub/auth.inc.json`을 `auth.json`으로 이름을 바꿨는지 먼저 봐요 ([서버 설치하고 켜기](doc:setup)). 그다음 쓸 제공사의 값만 채워요.

```json
"google": {
    "clientID": "발급받은 클라이언트 ID",
    "clientSecret": "발급받은 시크릿",
    "callbackURL": "/login/google/callback"
}
```

- `callbackURL`은 지금 있는 상대 주소 그대로 두세요. 앞에 도메인을 붙이는 건 제공사 사이트에 등록할 때만 해요 ([#1124](issue:1124)).
- 제공사마다 키 이름이 조금 달라요. 트위터는 `consumerKey`와 `consumerSecret`을 쓰고, 카카오는 `clientID`만 있어요.
- 안 쓰는 제공사는 값을 비워 둬도 서버는 돌아가요. 그 제공사만 로그인 버튼이 안 생겨요. 로그를 깔끔하게 하고 싶으면 `auth.json`에서 그 항목을 지워도 돼요.
- 고친 뒤에는 서버를 다시 켜야 해요. 끄투는 프런트엔드가 아닌 부분을 고치면 거의 다 재시작이 필요해요 ([#856](issue:856)).

## 3. 잘 켜졌는지 보기

서버를 켜면 로그에 제공사마다 한 줄씩 나와요.

```text
OAuth Strategy google loaded successfully.
OAuth Strategy daldalso is not loaded
```

- `loaded successfully`가 보이면 그 제공사 버튼이 로그인 화면에 생겨요.
- `is not loaded`가 나오면 그 아래 줄에 이유가 같이 나와요. 예를 들어 `OAuth2Strategy requires a clientID option`이면 `clientID`가 비어 있다는 뜻이에요.
- `is not loaded`가 뜬 제공사는 콜백 주소 문제가 아니라 그보다 앞 단계 문제예요. `auth.json`이 있는지, 값이 들어 있는지, JSON 문법이 맞는지부터 봐요 ([#856](issue:856)).

> [참고] 로그인 화면에는 `loaded successfully`가 뜬 제공사 버튼만 나와요. 버튼이 하나도 안 보이면 로그부터 확인하세요.

## 제공사별로 자주 막히는 곳

### 구글

- `redirect_uri_mismatch`: 구글 콘솔의 "승인된 리디렉션 URI"에 `http://내도메인/login/google/callback`을 추가해요 ([#525](issue:525), [#856](issue:856)).
- `InternalOAuthError: failed to fetch user profile`: 오래된 패키지 때문이에요. `Server/lib` 폴더에서 아래 명령을 실행하고 서버를 다시 켜요 ([#1124](issue:1124)). 같은 내용을 고친 PR [#598](pr:598)은 master에 합쳐지지 않았어요.

  ```shell
  npm install passport-google-oauth2@0.2.0
  ```

  그래도 안 되면 `Server/lib/Web/auth/auth_google.js`의 `scope`를 `['profile', 'email']`로 바꿔 보세요 ([#856](issue:856)). 구글 콘솔의 OAuth 동의 화면에서 `email`과 `profile` 범위를 추가했는지도 확인해요 ([#525](issue:525)).
- 닉네임 앞에 `undefined`가 붙어요: PR [#1009](pr:1009)에서 고쳐서 master에 합쳐졌어요. 최신 코드를 쓰면 돼요 ([#1008](issue:1008), [#720](issue:720)).
- 클라이언트 ID가 `.apps.googleusercontent.com`으로 끝나는 건 정상이에요 ([#856](issue:856)).

### 카카오

`InternalOAuthError: failed to fetch user profile`은 PR [#934](pr:934)에서 고쳤어요. 2022년 7월에 master에 합쳐졌어요. 그보다 오래된 코드를 쓰고 있다면 최신 코드로 올려야 해요.

### 디스코드

- 로그인 뒤 "불러오는 중 1.."에서 멈추고 게임 서버 로그에 `Cannot read property 'replace' of undefined`가 떠요: 프로필에 이름이 없어서 생기는 오류예요. `Server/lib` 폴더에서 `npm i passport-discord@0.1.3`을 실행해 보라는 안내가 있었어요 ([#1039](issue:1039)).
- 별명 변경 기능(PR [#865](pr:865), master에 합쳐지지 않음)을 나중에 적용한 서버에서도 같은 증상이 나왔어요. 이 경우는 이미 있던 사용자의 `nickname` 칸이 비어(`NULL`) 있어서 생긴 문제였어요. `nickname`에 값을 직접 넣거나, 시험 서버라면 `DELETE FROM users;`로 사용자 정보를 지워서 해결했어요 ([#1039](issue:1039), [#1144](issue:1144)).

> [주의] `DELETE FROM users;`는 모든 사용자의 돈, 보관함, 장착 정보를 지워요. 손님만 있는 시험 서버에서만 쓰세요.

### 달달소와 트위치

- 달달소에서 `Cannot read property 'image' of undefined`가 나면 PR [#932](pr:932)가 고친다고 운영 도움말에 적혀 있어요. master에는 합쳐지지 않았어요.
- 트위치 로그인이 제대로 안 되는 문제는 PR [#975](pr:975)가 다뤘어요. 이 PR은 합쳐지지 않고 닫혔어요. 트위치는 master 코드로는 안 될 수 있어요.

PR을 적용하는 방법은 [PR 병합하기](doc:merge-pr)를 보세요.

## 계정 ID와 관리자

로그인하면 계정마다 식별 번호가 생겨요. 형식은 제공사마다 달라요.

| 제공사 | 식별 번호 |
|---|---|
| 구글, 페이스북, 네이버, 트위터, 달달소, 카카오 | 제공사가 준 번호 그대로 |
| 디스코드, 깃허브, 인스타그램, 라인, 스포티파이, 트위치 | `제공사-번호` (예: `discord-123…`) |

이 식별 번호를 관리자로 등록하는 방법은 [관리자 설정과 관리 페이지](doc:admin)에 있어요. 로그인이 안 될 때의 다른 원인은 [로그인 오류](doc:err-login)를 보세요.

## 출처

- 운영 도움말 "기능 구현" (소셜 로그인 기능), "문제 해결" (구글·카카오·달달소·트위치 항목)
- 끄투 소스 `Server/lib/Web/routes/login.js`, `Server/lib/Web/auth/auth_*.js`, `Server/lib/sub/auth.inc.json`
- 이슈 [#525](issue:525), [#720](issue:720), [#856](issue:856), [#1008](issue:1008), [#1039](issue:1039), [#1124](issue:1124), [#1144](issue:1144)
- PR [#598](pr:598), [#865](pr:865), [#932](pr:932), [#934](pr:934), [#975](pr:975), [#1009](pr:1009)
