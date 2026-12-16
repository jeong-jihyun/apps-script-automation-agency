# PRJ-0079 시트 자동화 도우미 (Google Apps Script 자동화 도구)

> v2.1.0 · 개인용 반응형 웹 도구(Next.js, Vercel) + 운영자용 Python CLI(v1.0)

구글 시트 반복 업무를 앱스 스크립트 코드로 만들고, 브라우저에서 모의 실행해 본 뒤, 내 구글 시트에 등록해 **나만 여는 실행 URL**로 실행하는 도구입니다. 판매·대행용 플랫폼이 아니며 소유자 1명만 쓰도록 잠겨 있습니다.

- 운영 주소: https://apps-script-automation-agency.vercel.app
- 사용 안내: https://apps-script-automation-agency.vercel.app/guide

## 웹 기능 (`web/`)
- 작업 8종 코드 생성: 중복 행 정리, 요약 메일, 매일 실행 예약, 설문 응답 정리, 조건 행 옮기기, 마감일 알림, 정기 백업, 맞춤 메일
- 편집기(줄 번호) · 구문 검사(acorn, 오류 줄·칸, 위험 코드 경고) · 코드 정렬(Prettier) · 가짜 시트 모의 실행(Worker, 3초 제한, 외부 호출 차단)
- 구글 로그인(소유자 계정만) · 내 구글 드라이브 보관(설정·스크립트·버전 기록·등록 기록, drive.file 범위)
- 내 스크립트: 목록, 버전 기록(최대 50), 비교, 되돌리기, .gs 내보내기·가져오기
- 예제 모음: [google-app-script](https://github.com/jeong-jihyun/google-app-script) 예제 150개+ (깃 액션 매일 동기화, AI 예제는 「키 필요」 표시)
- 시트·문서·슬라이드·설문지·단독 스크립트에 등록·재등록(등록마다 인증 앱 OTP, 서버 확인) · 나만 여는 실행 URL(웹 앱, 확인 후 실행) · 시트 「자동화」 메뉴

## 빠른 시작
```bash
cd web && npm install
npm test            # node --test (41개)
npm run build && npx next start -p 3100
```
서버 환경변수(Vercel, 서버 전용): `OWNER_EMAILS`, `OTP_SECRET`, `SESSION_SECRET`. 구글 OAuth 클라이언트 ID는 웹 「설정」 화면에서 넣습니다.

## Python CLI (v1.0, 그대로 유지)
```bash
python -m pip install -r requirements.txt
python -m gasagency quote sample/requests.csv
python -m pytest -q   # 13개
```

## 확인한 것 / 확인하지 못한 것 (정직하게)
- 확인: 자동 시험(웹 41개, Python 13개), 휴대폰(390px)·폴더블(720px)·PC(1280px) 화면, 소유자 휴대폰에서 실제 로그인·OTP·드라이브 저장·시트 등록·실행 URL 실행(요약 메일 작업)
- 확인 못 함: 예제 150개는 구문 검사만 했고 실제 실행은 하지 않았습니다. 생성 코드 8종 대부분도 실제 구글 환경에서 끝까지 실행해 보지 않았습니다(모의 실행과 자동 시험만). 메일 실제 발송, 매일 예약 동작, 설문 제출 트리거는 실제 계정에서 확인이 필요합니다.
- 생성 코드는 시작용 초안입니다. 사본 시트에서 먼저 시험하세요.

## 문서
[기획](docs/PRD.md) · [기능](docs/FUNCTIONAL-SPEC.md) · [기술](docs/TECHNICAL-DESIGN.md) · [디자인](docs/DESIGN-SYSTEM.md) · [QA·릴리즈](docs/QA-RELEASE.md) · [인수인계](docs/인수인계.md) · [변경 이력](CHANGELOG.md)
