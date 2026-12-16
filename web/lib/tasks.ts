// 자동화 작업 목록. 앞의 4종은 Python 도구(gasagency/core.py)에서 옮긴 것, 뒤의 4종은 6단계에서 추가.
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
  {
    id: "move_rows",
    name: "조건 맞는 행 옮기기",
    icon: "📦",
    summary: "상태가 「완료」인 행처럼 조건에 맞는 행을 다른 시트로 옮깁니다.",
    example: "할 일 목록에서 완료된 일을 '보관' 시트로 옮기기",
    scopes: [s("https://www.googleapis.com/auth/spreadsheets")],
    caution: ["행을 옮긴 뒤 원본에서 지웁니다. 사본에서 먼저 시험하세요."],
  },
  {
    id: "deadline_mail",
    name: "마감일 알림 메일",
    icon: "⏳",
    summary: "마감일 열을 보고 오늘·내일 마감인 항목을 메일로 알려 줍니다.",
    example: "내일 마감인 일을 매일 아침 9시에 메일로 받기",
    scopes: [
      s("https://www.googleapis.com/auth/spreadsheets"),
      s("https://www.googleapis.com/auth/script.send_mail"),
      s("https://www.googleapis.com/auth/script.scriptapp"),
    ],
    caution: ["처음에는 시험 모드로 결과를 확인하세요.", "매일 받으려면 예약 함수를 한 번 실행해야 합니다."],
  },
  {
    id: "backup",
    name: "시트 정기 백업",
    icon: "🗂️",
    summary: "시트를 날짜별 복사본 탭으로 남기고, 오래된 백업은 정한 개수만 남깁니다.",
    example: "주문 시트를 매일 밤 백업하고 최근 7개만 보관",
    scopes: [
      s("https://www.googleapis.com/auth/spreadsheets"),
      s("https://www.googleapis.com/auth/script.scriptapp"),
    ],
    caution: ["같은 파일 안에 탭으로 쌓입니다. 보관 개수를 너무 크게 하지 마세요."],
  },
  {
    id: "mail_merge",
    name: "행마다 맞춤 메일",
    icon: "💌",
    summary: "행의 이름·상품 같은 값을 넣어 사람마다 다른 메일을 보내고 '발송됨'을 표시합니다.",
    example: "고객 명단에 주문 발송 안내 메일 보내기",
    scopes: [
      s("https://www.googleapis.com/auth/spreadsheets"),
      s("https://www.googleapis.com/auth/script.send_mail"),
    ],
    caution: ["받는 사람 주소를 꼭 확인하세요.", "계정마다 하루 발송 한도가 있습니다."],
  },
];

export const getTask = (id: string) => TASKS.find((t) => t.id === id);

/** 저장한 스크립트의 종류 이름: 작업 / 예제 / 가져온 코드 */
export function taskLabel(taskId: string) {
  if (taskId.startsWith("example:")) return `예제 ${taskId.slice(8)}`;
  return getTask(taskId)?.name ?? "가져온 코드";
}
export const taskIcon = (taskId: string) => (taskId.startsWith("example:") ? "📚" : getTask(taskId)?.icon ?? "📄");
