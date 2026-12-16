# PRJ-0079 기술 설계서

- 버전: 2.0.0 · 구성: `web/`(Next.js 15 App Router, Vercel) + `gasagency/`(Python CLI v1.0)

## 구조
- `lib/generators.ts` 작업별 설정·검증·코드·모의 예제 · `lib/tasks.ts` 목록·권한 라벨
- `lib/syntax.ts` acorn 구문 검사·위험 경고 · `lib/format.ts` Prettier(지연 로드)
- `lib/mockGas.ts` 가짜 SpreadsheetApp/MailApp/ScriptApp 등, 미지원 기능 한국어 오류, 외부 호출 차단 · `lib/mock.worker.ts`(3초 제한)
- `lib/google.ts` GIS 토큰 로그인(sessionStorage), 클라이언트 ID(localStorage), API 호출·점검
- `lib/driveStore.ts` 드라이브 폴더·JSON 읽기/쓰기/휴지통 · `lib/scriptStore.ts` 스크립트·버전·등록 기록·줄 비교
- `lib/totp.ts`, `lib/serverAuth.ts` 서버 전용 OTP·소유자·통행증 · `lib/register.ts`, `lib/runner.ts` 등록·실행 도우미
- API: `POST /api/auth/me`, `POST|DELETE /api/auth/otp`, `POST /api/register`

## 인증·권한
OAuth 범위: userinfo.email, drive.file, script.projects, script.deployments. 서버는 tokeninfo로 실제 메일 확인 → OWNER_EMAILS 비교 → OTP 통행증(HttpOnly·Secure·SameSite=Strict, 5분, 등록 성공 시 삭제).

## 등록(Apps Script API)
처음: projects.create(parentId=시트) → updateContent(매니페스트+「시트자동화도우미」+「시트자동화도우미_실행」) → versions.create → deployments.create. 재등록: parentId 확인 → 기존 파일 보존·우리 파일 교체 → 새 버전 → 같은 배포 갱신(URL 유지). 매니페스트 webapp: access MYSELF, executeAs USER_DEPLOYING. 사용자 코드에 doGet/onOpen이 있으면 해당 도우미 생략.

## 드라이브 형식
`settings.json`, `scripts.json`(목록), `script-<id>.json`(versions ≤50, registrations[시트·스크립트ID·배포ID·URL·버전·실행 함수])

## 보안
CSP(구글 로그인·API만, 화면 eval 금지, Worker 파일만 eval), HSTS, nosniff, frame-ancestors none, 의존성 고정, Origin 검사, 비밀값은 Vercel 서버 환경변수만.
