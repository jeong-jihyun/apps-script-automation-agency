# PRJ-0079 기술/API 설계서

- 버전: 1.0.0
- 아키텍처: Python 패키지 + CLI
- 네트워크 API 서버: 없음

## 모듈
- `gasagency/core.py`: CSV 처리, 검증, 견적, 위험, scope, 코드 뼈대, 리포트
- `gasagency/cli.py`: CLI 인자 및 명령 처리
- `gasagency/__main__.py`: 모듈 실행 진입점
- `sample/requests.csv`: 입력 예제
- `tests/test_all.py`: 자동 테스트

## CLI 계약
```bash
python -m gasagency quote <csv_path>
python -m gasagency gen <task>
```
지원 task: dedupe, summary_mail, daily_trigger, form_to_sheet.

## 입력 스키마
```csv
id,client,task,sheets,external_api,personal_data,urgency
REQ-001,Sample,dedupe,2,0,0,normal
```

## 처리 파이프라인
CSV 읽기 → 헤더 검사 → 행별 정규화·검증 → 중복 ID 검사 → 작업 지원 판별 → 시간·금액 추정 → 위험 및 scope 계산 → 결과 출력.

## 계산 규칙(현 구현)
| 요소 | 규칙 |
|---|---|
| 기본 시간 | dedupe 3h, summary_mail 4h, daily_trigger 3h, form_to_sheet 4h |
| 시트 추가 | 추가 시트당 2h |
| 외부 API | +4h |
| 개인정보 | +2h |
| 급행 | 합산 시간 ×1.3 |
| 예시 단가 | 50,000원/h |
| 범위 | 시간×단가×0.8 ~ 시간×단가×1.3 |

## 오류 처리
- 파일/헤더 오류: 전체 입력 처리를 중단하고 원인을 출력.
- 행 오류: 행 번호와 오류 사유를 출력하고 해당 행을 제외.
- 미지원 task: 지원하지 않는 작업임을 명시.
- CLI는 성공/실패에 적절한 종료 코드를 반환해야 한다.

## 보안·운영
현재 CLI는 고객 인증, 데이터베이스, Google OAuth, 외부 API 호출, Apps Script 배포 기능을 제공하지 않는다. 고객 CSV는 최소 수집·보관 원칙을 따르고, 민감 데이터는 샘플에서 익명화한다. 생성 scope는 최소 권한 원칙으로 검증한다.

## 생성 코드 주의
- dedupe: 첫 열을 키로 간주하거나 전체 범위를 다시 쓰는 구현은 실제 시트 구조·헤더·수식·서식·백업 확인 후 사용.
- daily_trigger: 기존 프로젝트 트리거 전체 삭제 동작은 운영상 위험. 프로젝트가 생성한 트리거만 식별·교체하도록 개선 전에는 운영 사용 금지.
- summary_mail: 실제 발송 전에 수신자, 승인, 실행 주체, 쿼터, 오발송 방지 검증.
- form_to_sheet: 이벤트 객체, 대상 시트, 설치형 트리거 설정 검증.

이 문서는 HTTP REST API 명세가 아니다. 서버/API가 추가되면 인증·인가·요청/응답·오류 코드·레이트 리밋을 별도 정의한다.
