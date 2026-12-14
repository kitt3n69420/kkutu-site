---
title: 라이선스와 소스 공개
category: 참고
order: 300
summary: 끄투 코드와 이미지, 소리에 걸린 라이선스, 화면 아래 GPL 문구 채우기, 고친 코드를 공개해야 하는 이유를 확인된 내용만 모았어요.
keywords: 라이선스, 라이센스, GPL, GPL-3.0, CC BY, 저작자 표시, 소스 공개, 소스코드, 파생물, WordNet, GPL 위반, 저작권, 끄투코리아 레벨 이미지, AGPL, bottom-legal, 서버 목록 등록
---

이 문서는 저장소 README, 이슈의 답변, 언어 파일에서 확인한 내용만 적었어요. 법률 자문이 아니에요. 애매하면 [GPL 원문](https://github.com/JJoriping/KKuTu/blob/master/LICENSE)과 [GNU의 안내](https://www.gnu.org/licenses/)를 직접 확인하세요.

## 무엇에 어떤 라이선스가 걸려 있나요?

저장소 README의 "라이선스" 항목이에요.

| 대상 | 라이선스 |
|---|---|
| 모든 소스 코드 | [GNU 일반 공중 사용 라이선스(GPL)](https://github.com/JJoriping/KKuTu/blob/master/LICENSE). 저장소 `LICENSE` 파일은 3판(2007년 6월 29일)이에요. |
| 모든 이미지와 소리 | [크리에이티브 커먼즈 CC BY](https://creativecommons.org/licenses/by/4.0/) |
| 영어 단어 자료 | WordNet. README는 서버를 운영할 때 반드시 이용자에게 이 라이선스를 안내하라고 해요. |

이미지와 소리는 CC BY라서 원래는 만든 사람을 표시해야 해요. 하지만 README는 "이 레포지토리의 소스 코드로 끄투 서비스를 운영하려고 이들을 쓰는 경우에는 저작자 표시(BY)를 생략할 수 있다"고 덧붙여요. 이 허락은 끄투 서버를 여는 데 쓰는 경우에 한해요. 이 이미지와 소리를 다른 곳에 따로 가져다 쓸 때는 해당하지 않아요.

> [참고] 2018년 이슈 [#307](issue:307)을 닫으면서 JJoriping은 "2020년 1월 1일 AGPL 전환에 따라" 닫는다고 적었어요. 하지만 이 문서가 확인한 master의 `LICENSE`와 README에는 GPL이라고 적혀 있어요. AGPL로 바뀌었다는 근거는 저장소에서 찾지 못했어요. 쓰기 전에 원본 저장소의 `LICENSE`를 직접 확인하세요.

## 다른 서버의 이미지는 따로예요

README의 허락은 이 저장소에 들어 있는 파일에만 해당해요. 다른 끄투 서버에서 가져온 이미지는 그 서버 주인에게 저작권이 있을 수 있어요. 예를 들어 [#788](issue:788)에서는 끄투코리아의 레벨 이미지를 허락 없이 쓰는 것 같다는 지적이 있었고, 그 리소스는 저작권이 있는 것으로 안다는 답이 달렸어요.

## 화면 아래의 GPL 문구 채우기

기본 언어 파일에는 GPL 안내 문구가 빈칸 채로 들어 있어요. 서버를 열기 전에 빈칸을 채워야 해요.

- 한국어: `Server/lib/Web/lang/ko_KR.json`의 `GPL`
- 영어: `Server/lib/Web/lang/en_US.json`의 `GPL`

한국어 문구에는 이런 빈칸이 있어요.

```text
{년도}  {배포자}  {이메일 등}  {이 서버의 소스 코드 위치}
```

- `{년도}`, `{배포자}`, `{이메일 등}`은 이 서버를 운영하는 쪽의 정보로 바꿔요.
- `{이 서버의 소스 코드 위치}`는 이 서버의 소스 코드를 받을 수 있는 주소로 바꿔요. 문구는 이 주소를 링크로 두 번 보여줘요.

이 문구는 게임 화면 아래쪽의 `div.bottom-legal`에 나와요 (`Server/lib/Web/views/layout.pug`). 언어 파일을 고친 뒤에는 서버를 다시 시작해요.

게임 화면 아래의 `dictionarySupport` 문구(`ko_KR.json`)에는 "WordNet 3.0 Copyright 2006 by Princeton University. All rights reserved."가 들어 있어요. README가 요구하는 WordNet 안내예요. 이 줄을 지우지 마세요.

> [참고] 소스 파일 맨 위의 `Copyright (C) 2017 JJoriping(op@jjo.kr)`로 시작하는 GPL 안내 주석도 그대로 두세요. `Gruntfile.js`도 압축한 파일 맨 위에 이 안내를 붙여 줘요.

## 고친 코드를 공개해야 하나요?

이슈 답변자 lshqqytiger는 [#996](issue:996)에서 이렇게 답했어요.

- 소스 코드를 제공하지 않는 것은 GPL 위반이에요. 서버를 공개하든 안 하든 소스 코드는 제공하는 것이 원칙이에요.
- 서버를 외부에 공개하지 않으면 의무가 지켜지는지 확인할 방법이 없어서 누구도 따지지 않을 뿐이에요.
- 끄투 서버 목록(kkutu.kr)에 서버를 올리려면 소스 코드 주소가 필요해요.
- GPL이 적용된 모든 파일을 공개해야 해요. 질문한 사람은 저장소 맨 위 `KKuTu` 폴더 전체를 공개하기로 했어요.

그러니 서버를 이용자에게 열어 둘 거라면 GitHub 같은 곳에 고친 코드를 올리고 그 주소를 위 GPL 문구에 넣는 것이 안전해요. [PR 합치기](doc:merge-pr)에서 설명한 Fork를 쓰면 올리기 쉬워요. 올리지 말아야 하는 파일은 다음처럼 비밀이 들어 있는 것들이에요.

- `Server/lib/sub/global.json` (`PASS`, `PG_PASSWORD`가 있어요)
- `Server/lib/sub/auth.json` (소셜 로그인 비밀 키가 있어요)

원본 저장소의 `.gitignore`에는 이 두 파일이 이미 들어 있어서 평소처럼 올리면 빠져요. 그래도 올리기 전에 한 번 확인하세요. 설정 파일 설명은 [끄투 받고 설정하기](doc:setup)에 있어요.

## GPL 위반 신고가 있었어요

이슈 [#254](issue:254), [#307](issue:307), [#452](issue:452)는 고친 소스를 공개하지 않은 프리서버를 신고한 글이에요. #254와 #307에서는 신고된 서버 여럿이 소스 저장소를 올리거나 갱신해서 해결됐다고 답했어요. 이슈 [#1132](issue:1132)에서도 파생 서버가 소스 주소를 보여주지 않는 점이 다시 지적됐어요. 소스 공개는 지금도 서버 운영자들이 서로 확인하는 일이에요.

## 출처

- 원본 끄투 `README.md` ("라이선스", "공통"의 WordNet 안내), `LICENSE`
- 원본 끄투 `Server/lib/Web/lang/ko_KR.json`, `Server/lib/Web/lang/en_US.json`, `Server/lib/Web/views/layout.pug`, `Server/lib/Gruntfile.js`
- 이슈 [#254](issue:254), [#307](issue:307), [#452](issue:452), [#788](issue:788), [#996](issue:996), [#1132](issue:1132)
