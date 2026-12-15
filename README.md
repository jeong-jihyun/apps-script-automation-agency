# PRJ-0079 Google Apps Script 자동화 의뢰 분석 도구

> 문서 기준선: v1.0.0 · 제품 유형: 내부 운영자용 Python CLI MVP

CSV로 정리한 Apps Script 자동화 요청을 검증하고 지원 여부, 예시 견적, 위험 항목, OAuth scope 후보, 시작 코드 초안을 생성합니다.

## 현재 제공 기능
- CSV 필수 열·행 검증 및 제외 사유 출력
- 지원 작업 분류: `dedupe`, `summary_mail`, `daily_trigger`, `form_to_sheet`
- 예시 작업 시간·금액 추정
- 개인정보·외부 API·메일·급행 위험 안내
- OAuth scope 후보 및 Apps Script 코드 초안 생성

## 빠른 시작
```bash
python -m pip install -r requirements.txt
python -m gasagency quote sample/requests.csv
python -m gasagency gen dedupe
python -m unittest discover -s tests -v
```

## 제품 범위의 중요한 제한
이 저장소는 고객 로그인·의뢰 접수·계약·결제·진행관리·검수·인수 기능을 갖춘 대행 플랫폼이 아닙니다. Google OAuth, Apps Script 배포·실행도 제공하지 않습니다. 견적은 예시 추정치이며 생성 코드는 검토·테스트가 필요한 초안입니다.

## 공식 문서
- [제품 기획서](docs/PRD.md)
- [기능 정의서](docs/FUNCTIONAL-SPEC.md)
- [기술 설계서](docs/TECHNICAL-DESIGN.md)
- [UI/UX·디자인 시스템](docs/DESIGN-SYSTEM.md)
- [QA·릴리즈 기준](docs/QA-RELEASE.md)
- [변경 이력](CHANGELOG.md)

향후 고객 포털 및 결제·검수 프로세스는 별도 요구사항·보안 설계·승인 후 개발합니다.
