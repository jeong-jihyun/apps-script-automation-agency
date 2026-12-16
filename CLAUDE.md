# PRJ-0079 규칙
- 결제 기능은 넣지 않는다.
- (2026-12-16 사용자 결정으로 변경) 웹에서 구글 시트에 스크립트 **등록**은 허용한다. 단, 소유자 계정(OWNER_EMAILS) + 등록 때마다 서버 OTP 확인(`requireOwnerWithPass`)을 반드시 거친다. 웹 화면이 직접 구글 실행(scripts.run)을 하지는 않는다. 실행은 등록 때 만든 '나만 여는 실행 URL'(웹 앱, access MYSELF, 확인 후 실행) 또는 구글 편집기·시트 메뉴에서 한다.
- 브라우저 모의 실행은 가짜 시트로만 — 실제 메일·트리거·외부 호출은 일어나지 않아야 한다.
- 비밀값(OTP_SECRET, SESSION_SECRET)은 Vercel 서버 환경변수에만 둔다. 저장소·브라우저·드라이브에 두지 않는다.
- 뼈대 코드는 구글 환경에서 시험하지 않았다는 문구를 유지한다.
- 시험: `python -m pytest -q` (13개). 확인 못 한 것은 README에 정직하게 적는다.
- 웹(`web/`) 시험: `cd web && npm test` (node --test, 46개), 빌드 `npx next build`.
