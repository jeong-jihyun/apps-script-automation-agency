// 자동화 작업 목록. Python 도구(gasagency/core.py)의 4종을 웹용으로 옮긴 것.
export type Scope = { url: string; label: string };

export type Task = {
  id: string;
  name: string;
  icon: string;
  summary: string;
  example: string;
  scopes: Scope[];
  caution: string[];
};

export const SCOPE_LABELS: Record<string, string> = {
  "https://www.googleapis.com/auth/spreadsheets": "구글 시트 읽기·쓰기",
  "https://www.googleapis.com/auth/script.send_mail": "내 계정으로 메일 보내기",
  "https://www.googleapis.com/auth/script.scriptapp": "자동 실행(트리거) 관리",
  "https://www.googleapis.com/auth/forms": "구글 설문지 읽기",
  "https://www.googleapis.com/auth/script.external_request": "외부 서비스 호출",
};

const s = (url: string): Scope => ({ url, label: SCOPE_LABELS[url] ?? url });

export const TASKS: Task[] = [
  {
    id: "dedupe",
    name: "중복 행 정리",
    icon: "🧹",
    summary: "같은 값이 여러 번 들어간 행을 찾아 하나만 남깁니다.",
    example: "고객 명단에서 같은 전화번호가 두 번 들어간 줄 정리",
    scopes: [s("https://www.googleapis.com/auth/spreadsheets")],
    caution: ["중복 행을 삭제합니다. 백업 시트 만들기를 켜 두거나 사본에서 먼저 시험하세요."],
  },
  {
    id: "summary_mail",
    name: "요약 메일 보내기",
    icon: "✉️",
    summary: "시트의 행 수·합계 같은 요약을 정해진 주소로 메일로 보냅니다.",
    example: "매일 접수된 주문 건수를 내 메일로 받기",
    scopes: [
      s("https://www.googleapis.com/auth/spreadsheets"),
      s("https://www.googleapis.com/auth/script.send_mail"),
    ],
    caution: ["계정마다 하루 메일 발송 한도가 있습니다.", "받는 주소를 꼭 확인하세요."],
  },
  {
    id: "daily_trigger",
    name: "매일 정해진 시간 실행",
    icon: "⏰",
    summary: "원하는 함수를 매일 정해진 시각에 자동으로 실행하도록 예약합니다.",
    example: "매일 아침 8시에 시트 정리 함수 실행",
    scopes: [
      s("https://www.googleapis.com/auth/spreadsheets"),
      s("https://www.googleapis.com/auth/script.scriptapp"),
    ],
    caution: ["이 도구가 만든 예약만 바꾸고, 다른 예약은 건드리지 않게 만듭니다."],
  },
  {
    id: "form_to_sheet",
    name: "설문 응답 시트로 정리",
    icon: "📝",
    summary: "구글 설문지에 응답이 들어오면 원하는 시트에 한 줄씩 정리합니다.",
    example: "신청서 응답을 '접수 목록' 시트에 날짜와 함께 기록",
    scopes: [
      s("https://www.googleapis.com/auth/spreadsheets"),
      s("https://www.googleapis.com/auth/script.scriptapp"),
    ],
    caution: ["설문지 응답이 연결된 스프레드시트에 붙여넣어야 합니다.", "처음 한 번 installFormTrigger를 실행해 예약을 걸어야 합니다."],
  },
];

export const getTask = (id: string) => TASKS.find((t) => t.id === id);
