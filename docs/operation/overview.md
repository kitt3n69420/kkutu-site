---
title: 끄투 서버 한눈에 보기
category: 시작하기
order: 10
summary: 끄투 서버를 열려면 무엇이 필요한지, 각 부분이 어떤 포트를 쓰는지, 어떤 버전을 깔면 되는지 정리했어요.
keywords: 구조, 포트, 추천 버전, 설치 순서, 80, 8080, 8496, 5432, 6379, 127.0.0.2
---

## 끄투 서버는 이렇게 생겼어요

끄투 오픈 소스([JJoriping/KKuTu](https://github.com/JJoriping/KKuTu))는 여러 프로그램이 함께 돌아가요.

| 부분 | 하는 일 | 기본 포트 |
|---|---|---|
| 웹 서버 | 접속 화면, 로그인, 관리 페이지(`/gwalli`)를 보여 줘요 | 80 (HTTPS를 켜면 443도) |
| 게임 서버 | 로비와 채팅을 맡아요 | 8080 |
| 게임 채널 | 방 안의 게임을 맡아요. 게임 서버마다 하나 이상 열려요 | 8496 |
| PostgreSQL | 유저, 단어, 상점 자료를 저장해요 | 5432 |
| Redis (선택) | 랭킹 점수를 저장해요 | 6379 |

- 채널 포트는 게임 서버 포트에 416을 더한 값이에요. 8080이면 8496, 채널을 둘 열면 8496과 8497이에요.
- 웹 서버는 게임 서버에 `127.0.0.2`라는 주소로 붙어요. 끄투가 쓰려고 비워 둔 주소라서 다른 프로그램에 쓰면 안 돼요.
- 브라우저로 들어갈 주소는 웹 서버(80)예요. `주소:8080`으로 들어가면 `Upgrade Required`만 보여요.

## 추천 버전

| 프로그램 | 추천 | 이유 |
|---|---|---|
| Node.js | 16 (16.20.2) | 2023년에 "Node.js 16, PostgreSQL 11, pg 8.0.3에서 정상 작동"이 확인됐어요 ([#1069](issue:1069)). |
| PostgreSQL | 11 (11.22) | 2026년 이슈에서도 11을 권했어요 ([#1135](issue:1135), [#1148](issue:1148)). 저장소의 Docker 설정도 11을 써요. |
| Redis | Windows: 3.0.504, Linux: 배포판 패키지 | 없어도 서버는 켜져요. |

> [참고] 2022년 4월에 쓰인 운영 도움말은 Node.js 12와 PostgreSQL 9.6을 권하고, Node.js 14 이상을 쓰려면 PR을 적용하라고 해요. 그 PR([#965](pr:965) "Node.js 17 및 PostgreSQL 14 지원")은 2022년 5월에 master에 합쳐졌어요. 지금 master를 받으면 따로 적용하지 않아도 돼요. 그보다 오래된 코드를 쓰고 있다면 운영 도움말의 버전을 따르세요.

## 설치 순서

1. [Node.js 설치](doc:nodejs)
2. [PostgreSQL 설치하고 DB 만들기](doc:postgresql)
3. [Redis 설치](doc:redis) (선택)
4. [끄투 받고 설정하기](doc:setup)
5. [관리자 설정](doc:admin)
6. 다른 사람도 들어오게 하려면 [외부 접속](doc:external-access), 필요하면 [HTTPS](doc:https)와 [소셜 로그인](doc:social-login)

막히면 [오류 해결](doc:err-start) 문서들에서 오류 메시지를 검색해 보세요. 왼쪽 검색창에 오류 메시지를 그대로 붙여 넣어도 돼요.

## 미리 알아 둘 것

- 끄투 서버를 오래 운영하려면 JavaScript(Node.js), SQL, 네트워크 기초가 필요해요. 끄투 저장소의 이슈 게시판은 끄투 코드 자체의 문제를 알리는 곳이고, 구축을 대신 도와주는 곳이 아니에요 ([#689](issue:689)). 질문하기 전에 [도움을 구하기 전에](doc:asking-help)를 읽어 주세요.
- 끄투 코드는 GPL 라이선스예요. 서버를 공개하면 고친 소스 코드도 공개해야 해요. [라이선스](doc:license)를 꼭 확인하세요.

## 출처

- [끄투 서버 운영 도움말](https://github.com/lshqqytiger/KKuTuManual) (베프 지음, 2021–2024): 구축, 기능 구현, 문제 해결, PR 병합
- [JJoriping/KKuTu README](https://github.com/JJoriping/KKuTu#kkutu)
- [JJoriping/KKuTu 닫힌 이슈](https://github.com/JJoriping/KKuTu/issues?q=is%3Aissue+state%3Aclosed) 967개 (2017–2026)
- 끄투 소스 코드 (master, 2023년 3월 마지막 커밋 기준)
