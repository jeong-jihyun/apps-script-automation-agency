// 설정값(스크립트 속성)별 '어디서 가져오나' 안내. 화면·실행 도우미 설정 화면에 함께 표시한다.
export type KeyHelp = { label: string; how: string; url?: string; skip?: boolean };

export const KEY_GUIDE: Record<string, KeyHelp> = {
  CLAUDE_API_KEY: { label: "Claude API 키", how: "Claude Console → Settings → API keys → Create key → sk-ant-로 시작하는 값 복사 (만들 때 한 번만 보임)", url: "https://platform.claude.com/settings/keys" },
  GEMINI_API_KEY: { label: "Gemini API 키", how: "Google AI Studio → API 키 만들기 → 값 복사", url: "https://aistudio.google.com/app/apikey" },
  FOLDER_ID: { label: "드라이브 폴더 ID", how: "구글 드라이브에서 쓸 폴더를 열고 주소창의 drive.google.com/drive/folders/ 뒤의 긴 글자를 복사 (예: …/folders/1AbCdEf… → 1AbCdEf…)", url: "https://drive.google.com/drive/my-drive" },
  IMAGE_FOLDER_ID: { label: "이미지 저장 폴더 ID", how: "이미지를 저장할 드라이브 폴더를 열고 주소창 drive.google.com/drive/folders/ 뒤의 긴 글자를 복사", url: "https://drive.google.com/drive/my-drive" },
  MY_SECRET: { label: "연습용 비밀값", how: "연습용이라 아무 값이나 정해서 넣으면 됩니다 (예: test1234)" },
  COUNT: { label: "코드가 쓰는 값", how: "넣지 않습니다. 코드가 알아서 씁니다.", skip: true },
  COUNT_DATE: { label: "코드가 쓰는 값", how: "넣지 않습니다. 코드가 알아서 씁니다.", skip: true },
};

/** 모르는 이름이면 일반 안내 */
export const keyHelp = (k: string): KeyHelp =>
  KEY_GUIDE[k] ?? (/FOLDER_ID$/.test(k)
    ? { label: "드라이브 폴더 ID", how: "쓸 드라이브 폴더를 열고 주소창 drive.google.com/drive/folders/ 뒤의 긴 글자를 복사", url: "https://drive.google.com/drive/my-drive" }
    : { label: "설정값", how: "예제 설명(README)의 따라 하기에서 이 값이 무엇인지 확인하세요." });
