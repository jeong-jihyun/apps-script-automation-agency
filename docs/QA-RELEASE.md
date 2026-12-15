# PRJ-0079 QA 및 릴리즈 기준

- 문서 버전: 1.0.0

## 테스트 명령
```bash
python -m unittest discover -s tests -v
python -m gasagency quote sample/requests.csv
python -m gasagency gen dedupe
python -m gasagency gen summary_mail
python -m gasagency gen daily_trigger
python -m gasagency gen form_to_sheet
```

## 검증 범위
자동 테스트는 CSV 검증, 견적 계산, 위험·scope 결과, CLI 동작 및 코드 텍스트/문법 수준을 검증할 수 있다. 이것만으로 Google Apps Script 런타임 통합 테스트나 실제 고객 환경 검증이 완료된 것은 아니다.

## 릴리즈 게이트
- [ ] 전체 Python 테스트 통과
- [ ] 샘플 CSV 출력 확인
- [ ] 지원/제외 행 결과 확인
- [ ] 계산식과 예시 단가 문서 일치
- [ ] 코드 초안의 파괴적 동작 점검
- [ ] 별도 Google 테스트 프로젝트에서 통합 검증
- [ ] 운영 데이터 백업·롤백 절차 확인
- [ ] 릴리즈 노트와 버전 태그 확인

## 알려진 제한
현재 고객 접수·결제·계약·작업 상태·검수·인수 포털은 미구현이다. Google 인증·배포·실행 또한 미구현이다. 따라서 본 버전은 문서와 CLI MVP 기준선이며 완성형 대행 플랫폼 출시로 표현하지 않는다.
