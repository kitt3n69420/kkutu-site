---
title: Node.js 설치하기
category: 설치
order: 20
summary: 끄투 웹 서버와 게임 서버를 돌리는 Node.js를 설치해요. 무엇보다 버전이 중요해요.
keywords: node, nodejs, npm, nvm, 버전, v16, v12, grunt, grunt-cli
---

## 어떤 버전을 깔까요

지금 master에는 **Node.js 16**을 권해요. 16의 마지막 버전은 16.20.2예요.

- 2023년에 Node.js 16, PostgreSQL 11 조합에서 정상 작동이 확인됐어요 ([#1069](issue:1069)). 그보다 새 버전은 확인된 자료가 적어요. 이상한 오류가 나면 16으로 바꿔 보세요.
- 2022년 5월 전에 받은 코드(또는 그 코드를 이어받은 서버)는 Node.js 12(12.22.12)에서 가장 잘 돌아가요. 14 이상에서는 `Game server #1 has an error: Error: connect ECONNREFUSED 127.0.0.2:8080`으로 열리지 않아요 ([#982](issue:982)).
- Node.js 8 이하는 끄투가 쓰는 문법을 몰라서 켜지지 않아요 ([#1003](issue:1003), [#1034](issue:1034)).

## Windows

1. [Node.js 16.20.2 받는 곳](https://nodejs.org/download/release/v16.20.2/)에서 `node-v16.20.2-x64.msi`를 받아 설치해요. npm도 같이 설치돼요.
2. 설치 중에 "Tools for Native Modules"(Chocolatey)를 설치할지 물으면 체크하지 않아도 돼요. 끄투에는 필요 없어요.
3. 명령 프롬프트를 **새로** 열고 버전을 확인해요.

```shell
node -v
npm -v
```

`v16.20.2`처럼 나오면 됐어요.

> [참고] 다른 버전이 이미 깔려 있으면 지우고 다시 설치하거나, [nvm-windows](https://github.com/coreybutler/nvm-windows)로 여러 버전을 바꿔 가며 쓸 수 있어요.

```shell
nvm install 16.20.2
nvm use 16.20.2
```

## Linux

배포판 기본 패키지는 버전이 너무 낮거나 높을 수 있어서 nvm으로 설치하는 게 편해요.

```shell
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
# 터미널을 다시 연 뒤
nvm install 16
node -v
```

> [주의] Linux에서 80 포트는 관리자(root)만 열 수 있어서 웹 서버를 `sudo`로 켜게 돼요. nvm으로 설치한 Node.js는 `sudo`가 찾지 못하니 `sudo $(which node) lib/Web/cluster.js 1`처럼 경로를 넣어 실행해요.

## Grunt (선택)

Grunt는 게임 화면 스크립트(`Server/lib/Web/lib` 폴더의 파일)를 하나로 묶고 줄여 주는 도구예요. `server-setup.bat`도 마지막에 grunt를 불러요. 운영 도움말은 아래 버전을 권해요.

```shell
npm install -g grunt@1.0.4 grunt-cli@1.2.0
```

전역 설치를 하지 않아도 끄투 안에 grunt가 들어 있어서, `Server/lib` 폴더에서 `npx grunt default pack`으로 같은 일을 할 수 있어요.

게임 화면 스크립트를 고쳤다면 `Server/lib` 폴더에서 다시 묶어야 반영돼요 ([#1050](issue:1050)).

```shell
grunt default pack
```

## 출처

- 운영 도움말 "구축" 0, 2, 5번
- README "설치 방법"
- 이슈 [#982](issue:982), [#1003](issue:1003), [#1034](issue:1034), [#1050](issue:1050), [#1069](issue:1069)
