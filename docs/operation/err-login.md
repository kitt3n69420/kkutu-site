---
title: 로그인이 안 될 때
category: 오류 해결
order: 220
summary: 로그인 버튼이 안 보이거나, 로그인 중 오류가 나거나, 로그인 뒤 이름이 이상할 때 오류 문장별로 해결법을 찾아요.
keywords: 로그인 안 돼요, 로그인 버튼, redirect_uri_mismatch, InternalOAuthError, failed to fetch user profile, TokenError, Cannot GET /auth/google/callback, profile_image of undefined, image of undefined, replace of undefined, 닉네임 undefined, 이름 안 나와요, loginfail, 로그인 실패, 구글 로그인, 카카오 로그인, 디스코드 로그인, 네이버 로그인, 달달소 로그인, pub.txt, LOCAL ADMIN, 로그인 풀림, gwalli 400
---

로그인 오류는 **웹 서버 로그**에 나와요. 로그인 버튼을 누른 직후 서버 창에 빨간 오류가 생겼는지 보세요. 로그인 화면이 `로그인에 실패하였습니다. 다시 시도해주세요.`로 바뀌면 로그인 도중 오류가 난 거예요(코드). 설정 방법은 [소셜 로그인 설정하기](doc:social-login)에 있어요.

## 로그인 버튼이 하나도 안 보여요

**원인 1** `Server/lib/sub/pub.txt` 파일이 없어요. 이 파일이 없으면 끄투는 소셜 로그인 화면을 만들지 않고, `/login`으로 들어가면 시험용 계정(`LOCAL #ADMIN`)으로 바로 들어가요(코드). 공개 서버로 쓰려면 `pub.txt`가 있어야 해요 ([소셜 로그인 설정하기](doc:social-login), [끄투 받고 설정하기](doc:setup)).

**원인 2** `Server/lib/sub/auth.json`이 없거나 이름이 `auth.inc.json`이에요. 이름을 바꾸고 서버를 다시 켜요 ([#856](issue:856)).

**원인 3** 서버 로그에 `OAuth Strategy google is not loaded`가 떠 있어요. 로그인 화면에는 `loaded successfully`가 뜬 제공사 버튼만 나와요(코드). 아래 줄의 이유를 읽어요. `auth.json`에 `clientID`가 비어 있으면 `OAuth2Strategy requires a clientID option`이 나와요 ([#856](issue:856)).

**원인 4** 서버를 다시 켜지 않았어요. `auth.json`을 고친 뒤에는 서버를 다시 켜야 해요. 이슈에서는 서버를 껐다 켜자 버튼이 나왔어요 ([#856](issue:856)).

> [참고] 이슈에는 쓰지 않는 `auth_*.js` 파일의 이름을 바꾸라는 답변이 있어요 ([#505](issue:505), [#1049](issue:1049)). 옛 코드는 `auth` 폴더의 파일을 모두 읽어서 그랬어요. 지금 코드(`Server/lib/Web/routes/login.js`)는 `auth.json`에 적힌 항목만 읽으니, 쓰지 않는 로그인은 `auth.json`에서 항목을 지우면 돼요.

> [참고] 구글 로그인을 시험하려고 localhost로 열었는데 버튼이 안 나온 사례도 있었어요. 코드는 고칠 것이 없고 `auth.json`에 값만 넣고 서버를 다시 켜면 된다는 답변이 있었어요 ([#1124](issue:1124)).

## `redirect_uri_mismatch`

**원인** 구글 콘솔에 등록한 리디렉션 URI가 끄투가 보낸 주소와 달라요.

**해결** 구글 콘솔의 "승인된 리디렉션 URI"에 `http://내도메인/login/google/callback`을 추가해요. 서버를 연 주소와 한 글자라도 다르면 안 돼요 ([#525](issue:525)). 이슈에서는 이걸 고치자 다음 단계(`failed to fetch user profile`)로 넘어갔어요.

## `InternalOAuthError: failed to fetch user profile` (구글)

```text
InternalOAuthError: failed to fetch user profile
    at ...\Server\lib\node_modules\passport-google-oauth2\lib\oauth2.js:92:28
```

**원인** 구글이 사용자 정보를 주지 않았어요. 오래된 `passport-google-oauth2` 패키지가 문제로 알려졌어요.

**해결**

1. `Server/lib` 폴더(`Server`가 아니에요)에서 패키지를 올려요 ([#1124](issue:1124), [#1065](issue:1065)).

   ```shell
   npm install passport-google-oauth2@0.2.0
   ```

   같은 내용을 담은 PR [#598](pr:598)은 master에 합쳐지지 않았어요(master의 `package.json`은 `^0.1.6`). 운영 도움말은 PR 적용 뒤 `server-setup.bat`을 다시 실행하라고 해요.
2. 서버를 다시 켜요.
3. 그래도 안 되면 `Server/lib/Web/auth/auth_google.js`의 `scope`에 `profile`이 있는지, 구글 콘솔의 OAuth 동의 화면에 `email`과 `profile` 범위가 있는지, 애플리케이션이 Google+ API를 쓰도록 되어 있는지 확인해요 ([#525](issue:525), [#1033](issue:1033)). #1033에서는 패키지를 올리고 범위를 바꿨는데도 같은 오류가 계속돼서 결론이 나지 않았어요.

> [참고] `npm`을 `C:\Users\내이름`처럼 엉뚱한 폴더에서 실행하면 모듈이 끄투 폴더에 설치되지 않아요. 반드시 `KKuTu-master\Server\lib`에서 실행하세요 ([#645](issue:645), [#1124](issue:1124)).

## `Cannot GET /auth/google/callback`

**원인** 콜백 주소를 `/auth/google/callback`으로 등록했어요. 끄투의 콜백 주소는 `/login/google/callback`이에요. `auth.json`의 `callbackURL`도 이 값이에요 ([#508](issue:508)).

**해결** 구글 콘솔에 `http://내도메인/login/google/callback`으로 등록해요. 리디렉션 URL에는 공유기 주소가 아니라 내 **외부 IP나 도메인**을 써야 해요 ([#508](issue:508)).

## `InternalOAuthError: failed to fetch user profile` (카카오)

```text
InternalOAuthError: failed to fetch user profile
    at ...\Server\lib\node_modules\passport-kakao\lib\strategy.js:58:28
```

**해결** PR [#934](pr:934)가 고쳤고 master에 병합됐어요. 최신 master 코드를 쓰면 `auth_kakao.js`의 `scope`가 `profile_nickname`, `profile_image`로 되어 있어요. 오래된 코드라면 최신으로 올려요 ([소셜 로그인 설정하기](doc:social-login)). 코드를 올린 뒤에는 `server-setup.bat`을 다시 실행하라는 안내가 있어요(운영 도움말).

카카오 개발자 사이트의 설정도 확인해요. 같은 오류가 이슈에서는 **프로필 정보(닉네임, 프로필 사진) 동의 항목을 "필수 동의"로 바꿔서** 해결됐어요 ([#645](issue:645)). `passport-kakao`를 `Server/lib`가 아닌 곳에 설치하면 인식이 안 돼요([#645](issue:645)).

## `Cannot read property 'profile_image' of undefined` (카카오)

```text
TypeError: Cannot read property 'profile_image' of undefined
    at Strategy._verify (.../Server/lib/Web/auth/auth_kakao.js:25:45)
```

**원인** 카카오가 프로필 정보를 주지 않았어요. 카카오 앱의 **동의 항목**(스코프와 앱 권한) 설정 문제예요. 위 #934와 같은 종류예요 ([#995](issue:995)).

**해결** 카카오 개발자 사이트의 동의 항목에서 닉네임과 프로필 사진을 사용하도록 설정하고 서버를 다시 켜요 ([#995](issue:995)). 코드의 스코프가 `profile_nickname`, `profile_image`예요.

## `TokenError` (디스코드)

```text
TokenError
    at Strategy.OAuth2Strategy.parseErrorResponse (...\passport-oauth2\lib\strategy.js:329:12)
```

**원인** 디스코드 앱의 Client ID나 Client Secret이 틀렸어요 ([#946](issue:946), [#908](issue:908)). 가끔 **Application ID와 Public Key**를 넣은 경우가 있어요. 필요한 건 OAuth2 메뉴의 **Client ID**와 **Client Secret**이에요 ([#1023](issue:1023)). 리디렉션 URL을 디스코드에 등록하지 않아도 오류가 나요 ([#908](issue:908)).

**해결**

1. 디스코드 개발자 포털의 애플리케이션에서 OAuth2 메뉴로 가요.
2. Client ID를 복사해 `auth.json`의 `discord.clientID`에, Client Secret은 `Reset Secret`으로 새로 받아서 `discord.clientSecret`에 넣어요 ([#1098](issue:1098)). 2단계 인증을 쓰면 OTP를 물어봐요.
3. 같은 메뉴의 리디렉션에 `http://내주소/login/discord/callback`을 넣고 저장해요. `auth.json`의 `discord.callbackURL`은 `/login/discord/callback` 그대로 둬요 ([#1023](issue:1023), [#1098](issue:1098)).
4. 서버를 다시 켜요. 이슈 하나에서는 값이 맞는데도 여러 번 다시 켠 뒤에야 됐어요 ([#1023](issue:1023)).

> [주의] Client Secret은 비밀번호 같은 값이에요. 이슈나 채팅에 사진을 올리지 마세요. 이미 올렸다면 `Reset Secret`으로 새로 받아요 ([#1023](issue:1023)).

## 닉네임 앞에 `undefined`가 붙어요

구글로 로그인했더니 이름이 `undefined 홍길동`처럼 나와요 ([#1008](issue:1008), [#720](issue:720)). 구글의 `passport-google-oauth2` 0.2.0으로 바꾼 뒤 `auth_google.js`가 새 형식에 맞지 않아서 생겼어요.

**해결** PR [#1009](pr:1009)에서 고쳤고 master에 병합됐어요. 최신 `auth_google.js`로 바꿔요 ([#1008](issue:1008)).

## 로그인했더니 "불러오는 중 1"에서 멈추고 `Cannot read property 'replace' of undefined`

```text
ERROR OCCURRED ON THE MASTER! :8100 ... ERROR: TypeError: Cannot read property 'replace' of undefined
    at ...\Server\lib\Game\master.js:444:51
```

**원인** 게임 서버가 로그인한 계정의 이름(`profile.title` 또는 `profile.name`)을 읽는데 둘 다 비어 있어요(코드). 이슈에서는 **별명 바꾸기 기능**(PR [#865](pr:865), master에 병합되지 않음)을 나중에 넣은 서버에서 났어요. 이미 있던 사용자의 `nickname` 칸이 `NULL`로 남았기 때문이었어요 ([#1039](issue:1039), [#1144](issue:1144)).

**해결** `nickname` 칸에 값을 직접 넣거나, 시험 서버라면 `DELETE FROM users;`로 사용자를 지우고 다시 로그인해요. DB는 PostgreSQL Shell(`설치경로/scripts/runpsql.bat`)이나 pgAdmin, DBeaver로 열어요 ([#1144](issue:1144)).

> [주의] `DELETE FROM users;`는 모든 사용자의 돈, 보관함, 장착 정보를 지워요. 시험 서버에서만 쓰세요.

손님으로는 들어가지는데 로그인하면 안 되는 증상이라면 이 경우예요 ([#1144](issue:1144)). 같은 로그가 Node.js, PostgreSQL, pg 버전 문제에서도 나요. 로그에 `handleRowDescription`이 보이면 [서버가 안 켜질 때](doc:err-start#cannot-read-property-replace-of-undefined-handlerowdescription)를 보세요 ([#1069](issue:1069)).

## 네이버로 로그인했는데 이름이 안 나와요

네이버는 로그인 도중 제공 정보 동의 창이 떠요. 여기서 **필수 항목까지 체크를 뺀 채** 로그인하면 닉네임이 안 나와요. 네이버 계정 설정에서 끄투 연동을 해제한 뒤 다시 로그인하면 해결돼요 ([#858](issue:858)). 네이버 개발자 센터에서 앱의 정보 제공 권한이 제대로 체크돼 있는지도 확인해요 ([#858](issue:858)). 끄투는 계정 이름을 DB에 저장하지 않는다고 답변했어요 ([#858](issue:858)).

## `Cannot read property 'image' of undefined` (달달소)

```text
TypeError: Cannot read property 'image' of undefined
    at Strategy._verify (...\Server\Lib\Web\auth\auth_daldalso.js:25:24)
```

**원인** 달달소가 프로필 정보(`profile`)를 주지 않았어요. 코드의 `auth_daldalso.js`가 `o.profile.image`를 읽어요. 이 오류를 고치는 PR [#932](pr:932)가 운영 도움말에 소개되어 있는데 master에는 병합되지 않았어요. #926에서는 최신 `auth_daldalso.js`로 바꾸라는 안내가 있었고, 달달소 앱 설정의 권한 문제라는 의견이 있었어요. 스스로 해결됐다는 보고로 끝났어요 ([#926](issue:926)).

달달소 로그인 뒤 `Cannot read property 'replace' of undefined`(`master.js`)가 나면 `passport-daldalso` 모듈을 업데이트해 보라는 답변이 있었어요 ([#770](issue:770)).

## 서버를 다시 켰더니 로그인이 풀렸어요

기본 상태에서는 로그인 정보를 서버 메모리에 저장해서 웹 서버를 다시 켜면 풀려요. 로그인한 채 게임 화면으로 넘어갈 때 풀리는 것도 같은 이유일 수 있어요. 자세한 설명과 해결은 [접속·게임이 안 될 때](doc:err-connect#게임-화면으로-들어가면-로그인이-풀려요)와 [Redis 설치하기](doc:redis)에 있어요 ([#79](issue:79)).

## 관리자인데 `/gwalli`에 `{"error":400}`만 나와요

로그인하지 않았거나 내 식별 번호가 `global.json`의 `ADMIN`에 없다는 뜻이에요. 식별 번호는 게임 채팅에서 `/id`로 알아내요 ([#994](issue:994)). 디스코드는 `discord-숫자` 모양이에요. 자세한 방법은 [관리자 설정과 관리 페이지](doc:admin)에 있어요.

## 출처

- 끄투 소스 `Server/lib/Web/routes/login.js`, `Server/lib/Web/auth/auth_*.js`, `Server/lib/sub/checkpub.js`, `Server/lib/sub/auth.inc.json`, `Server/lib/Game/master.js`, `Server/lib/Web/lang/ko_KR.json`
- 운영 도움말 "문제 해결" (구글·카카오·달달소 항목)
- 이슈 [#79](issue:79), [#508](issue:508), [#525](issue:525), [#645](issue:645), [#720](issue:720), [#770](issue:770), [#856](issue:856), [#858](issue:858), [#908](issue:908), [#926](issue:926), [#946](issue:946), [#994](issue:994), [#995](issue:995), [#1008](issue:1008), [#1023](issue:1023), [#1033](issue:1033), [#1039](issue:1039), [#1049](issue:1049), [#1065](issue:1065), [#1069](issue:1069), [#1098](issue:1098), [#1124](issue:1124), [#1144](issue:1144)
- PR [#934](pr:934), [#1009](pr:1009) 병합. [#598](pr:598), [#865](pr:865), [#932](pr:932) 미병합
