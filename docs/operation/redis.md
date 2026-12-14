---
title: Redis 설치하기 (선택)
category: 설치
order: 40
summary: 랭킹 점수를 저장하는 Redis예요. 없어도 서버는 켜지지만, 공개 서버라면 까는 게 좋아요.
keywords: redis, 6379, no-redis mode, redis-server, redis-cli, msi, wsl, 랭킹, 세션
---

## 꼭 깔아야 하나요

없어도 서버는 켜져요. 끄투는 켜질 때 Redis에 붙어 보고, 실패하면 아래 메시지를 남긴 뒤 Redis 없이 실행해요.

```text
Error from Redis: Error: Redis connection to 127.0.0.1:6379 failed - connect ECONNREFUSED 127.0.0.1:6379
Run with no-redis mode.
```

이 메시지는 서버가 멈추는 오류가 아니에요 ([#342](issue:342)). 다만 Redis가 없으면 랭킹 점수가 저장되지 않아요. 운영 도움말은 외부에 공개하는 서버라면 Redis를 깔라고 권해요.

> [참고] 웹 서버의 `Server/lib/Web/main.js`에는 로그인 세션을 Redis에 저장하는 코드가 주석으로 들어 있어요(`use only for redis-installed`). 기본 상태에서는 세션을 메모리에 저장해서, 웹 서버를 다시 켜면 로그인이 풀려요.

## Windows

Redis는 Windows를 공식 지원하지 않아요. 끄투 운영자들이 주로 쓰는 방법은 두 가지예요.

1. **Microsoft가 만들었던 Windows판**: 가장 간단해요. [Redis-x64-3.0.504.msi](https://github.com/microsoftarchive/redis/releases/download/win-3.0.504/Redis-x64-3.0.504.msi)를 받아 설치해요. 설치하면 서비스로 등록돼서 백그라운드에서 저절로 켜져요. `redis-server.exe`를 따로 실행할 필요가 없어요 ([#1135](issue:1135)). 64비트 Windows에서만 돼요 ([#563](issue:563)).
2. **WSL**: Windows 안의 Linux(WSL)에 Redis를 깔아요. 2026년 이슈 답변은 이쪽을 더 권했어요 ([#1135](issue:1135)). WSL의 Ubuntu에서 아래 Linux 방법을 따라 하면 돼요.

설치 파일이나 Redis 폴더를 끄투 폴더에 복사할 필요는 없어요. 설치만 하면 끄투가 `127.0.0.1:6379`로 알아서 붙어요 ([#546](issue:546)).

## Linux

```shell
sudo apt install redis-server
sudo systemctl enable --now redis-server
```

## 켜져 있는지 확인하기

```shell
redis-cli ping
```

`PONG`이 나오면 켜져 있어요. Windows판은 작업 관리자의 백그라운드 프로세스에 `redis-server.exe`가 보이면 켜진 거예요 ([#563](issue:563)).

설치했는데도 `Run with no-redis mode.`가 뜨면 Redis가 꺼져 있거나 6379 포트를 다른 프로그램이 쓰고 있는 거예요 ([#563](issue:563)). `services.msc`에서 Redis 서비스를 시작해 보세요 ([#302](issue:302)).

## 출처

- 운영 도움말 "구축" 4번
- README "공통"
- 끄투 소스 `Server/lib/Web/db.js`, `Server/lib/Web/main.js`
- 이슈 [#302](issue:302), [#342](issue:342), [#546](issue:546), [#563](issue:563), [#1135](issue:1135)
