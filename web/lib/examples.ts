// 예제 모음 데이터 형식(web/public/examples, 깃 액션이 매일 갱신).
export type ExampleItem = {
  id: string; slug: string; title: string; summary: string;
  kinds: string[]; container: "sheet" | "doc" | "slides" | "form" | "standalone";
  needsKey: boolean; settings: string[]; usesActiveSheet?: boolean; needsSelection?: boolean; syntaxOk: boolean; functions: string[]; entry: string; source: string;
};
export type ExampleIndex = { source: string; count: number; items: ExampleItem[] };
export type ExampleDetail = ExampleItem & { readme: string; code: string };
export const KIND_FILTERS = ["시트", "메일", "문서", "드라이브", "캘린더", "슬라이드", "폼", "AI"];
