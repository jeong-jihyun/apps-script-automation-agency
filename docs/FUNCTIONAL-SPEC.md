# PRJ-0079 기능 정의서

- 버전: 1.0.0
- 기준: 현재 저장소의 CLI 구현

| ID | 기능 | 입력 | 결과 | 상태 |
|---|---|---|---|---|
| FR-01 | CSV 파일 읽기 | UTF-8 CSV | 요청 행 목록 | 구현 |
| FR-02 | 필수 열 검사 | CSV 헤더 | 누락 열 오류 | 구현 |
| FR-03 | 행 검증 | id/client/task/sheets/flags/urgency | 유효 행 또는 제외 사유 | 구현 |
| FR-04 | 중복 ID 검증 | id | 중복 행 제외 | 구현 |
| FR-05 | 작업 지원 판별 | task | 지원/미지원 | 구현 |
| FR-06 | 시간 추정 | task, sheets, 위험 플래그 | 추정 시간 | 구현 |
| FR-07 | 금액 범위 | 추정 시간, 예시 단가 | 하한·상한 | 구현 |
| FR-08 | 위험 표시 | 개인정보/API/메일/급행 | 위험 안내 | 구현 |
| FR-09 | 권한 후보 | task, external_api | OAuth scope 후보 | 구현 |
| FR-10 | 코드 초안 생성 | 지원 task | .gs 텍스트 | 구현 |
| FR-11 | 고객 의뢰 접수 | 웹 폼 | 접수 레코드 | 미구현 |
| FR-12 | 견적 승인·결제 | 고객 승인/결제정보 | 계약·결제 상태 | 미구현 |
| FR-13 | 개발·검수·인수 | 작업·테스트 증적 | 인수 기록 | 미구현 |

## CSV 계약
필수 열: `id, client, task, sheets, external_api, personal_data, urgency`.

- task: `dedupe`, `summary_mail`, `daily_trigger`, `form_to_sheet`
- sheets: 1 이상의 정수
- external_api, personal_data: 0 또는 1
- urgency: `normal` 또는 `rush`
- id: 빈 값 및 파일 내 중복 불가
- UTF-8 BOM 입력 허용

## 위험 및 수용 기준
- 파일 헤더 누락은 파일 수준 오류로 처리한다.
- 행 값 오류는 행 번호와 사유를 표시하고 해당 행을 제외한다.
- 견적 결과에는 예시 추정임을 표시한다.
- scope 결과에는 후보임을 표시한다.
- 생성 코드에는 운영 적용 전 리뷰·백업·테스트 필요성을 고지한다.
- 미구현 기능을 구현 완료로 표시하지 않는다.
