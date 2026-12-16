# PRJ-0079 기능 정의서

- 버전: 2.0.0 · CLI 기능(FR-01~10)은 v1.0 그대로

| ID | 기능 | 화면/위치 | 상태 |
|---|---|---|---|
| W-01 | 작업 8종 목록·상세(권한·주의) | `/`, `/tasks/[id]` | 구현 |
| W-02 | 설정 입력·검증 → 코드 생성 | 작업 상세 ① | 구현 |
| W-03 | 편집기·구문 검사·코드 정렬·복사 | 작업 상세 ②, 내 스크립트 | 구현 |
| W-04 | 가짜 시트 모의 실행(시트·메일·예약 기록) | 작업 상세 ③ | 구현 |
| W-05 | 구글 로그인·소유자 확인 | `/settings` | 구현 |
| W-06 | 클라이언트 ID 관리(브라우저+드라이브 기록) | `/settings` | 구현 |
| W-07 | Apps Script API 점검(불확실하면 확인 안내) | `/settings` | 구현 |
| W-08 | 자주 쓰는 시트 목록 | `/settings` | 구현 |
| W-09 | OTP 확인(인증 앱, 서버) | `/settings`, 등록 화면 | 구현 |
| W-10 | 내 스크립트 저장·목록·이름 변경·삭제(휴지통) | `/scripts` | 구현 |
| W-11 | 버전 기록·비교·되돌리기·.gs 내보내기/가져오기 | `/scripts/edit` | 구현 |
| W-12 | 시트에 등록·재등록(다른 파일 보존) | `/scripts/edit` | 구현 |
| W-13 | 나만 여는 실행 URL(확인 후 실행), 시트 「자동화」 메뉴 | 등록 시 생성 | 구현 |
| W-14 | 사용 안내·자주 생기는 일 | `/guide` | 구현 |

## 작업 8종 (id → 기본 실행 함수)
dedupe→dedupeRows · summary_mail→sendSummary · daily_trigger→installDailyTrigger · form_to_sheet→installFormTrigger · move_rows→moveRows · deadline_mail→sendDeadlineReminders(예약: installSendDeadlineRemindersTrigger) · backup→backupNow(예약: installBackupNowTrigger) · mail_merge→sendMailMerge

## 수용 기준
- 메일 작업은 기본 시험 모드(DRY_RUN=true)
- 예약 작업은 자기 함수 예약만 교체(다른 예약 보존)
- 삭제 동작(중복 정리·행 옮기기·백업 정리)은 복사/백업 후 아래 행부터 삭제, 이 도구가 만든 백업 이름만 정리
- 생성 코드 머리말에 "구글 환경에서 실행해 보지 않은 초안" 문구 유지
