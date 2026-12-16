// 작업별 설정 항목과 .gs 코드 생성기. 결과 코드는 구글 환경에서 실행해 보지 않은 초안이다.
import type { Grid, TriggerRec } from "./mockGas";

export type Field =
  | { key: string; label: string; type: "text"; placeholder?: string; help?: string }
  | { key: string; label: string; type: "number"; min: number; max: number; help?: string }
  | { key: string; label: string; type: "bool"; help?: string };

export type Config = Record<string, string | number | boolean>;

export type Sample = { sheets: Record<string, Grid>; triggers?: TriggerRec[]; event?: unknown; entry: string };

export type Generator = {
  fields: Field[];
  defaults: Config;
  validate: (c: Config) => string[];
  generate: (c: Config) => string;
  sample: (c: Config) => Sample;
};

const q = (s: unknown) => JSON.stringify(String(s));
export const colToNum = (s: string) => {
  const t = s.trim().toUpperCase();
  if (!/^[A-Z]{1,2}$/.test(t)) return NaN;
  return [...t].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
};
const cols = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
const IDENT = /^[A-Za-z_$][\w$]*$/;

const head = (title: string) => `/**
 * 시트 자동화 도우미가 만든 코드 초안 — ${title}
 * ⚠ 구글 환경에서 실행해 보지 않은 초안입니다. 사본 시트에서 먼저 시험하세요.
 */
`;

const dedupe: Generator = {
  fields: [
    { key: "sheet", label: "시트 이름", type: "text", placeholder: "시트1" },
    { key: "keys", label: "중복을 판단할 열", type: "text", placeholder: "B 또는 A,C", help: "열 글자를 쉼표로 구분해 적습니다." },
    { key: "header", label: "제목 줄 수", type: "number", min: 0, max: 10 },
    { key: "ignoreCase", label: "대소문자·앞뒤 공백 무시", type: "bool" },
    { key: "backup", label: "정리 전에 백업 시트 만들기", type: "bool", help: "권장: 실수해도 되돌릴 수 있습니다." },
  ],
  defaults: { sheet: "고객명단", keys: "B", header: 1, ignoreCase: true, backup: true },
  validate: (c) => {
    const e: string[] = [];
    if (!String(c.sheet).trim()) e.push("시트 이름을 적어 주세요.");
    const ks = cols(String(c.keys));
    if (!ks.length || ks.some((k) => isNaN(colToNum(k)))) e.push("중복 판단 열은 A, B, AA처럼 열 글자로 적어 주세요.");
    return e;
  },
  generate: (c) => {
    const ks = cols(String(c.keys)).map((k) => k.toUpperCase());
    return `${head("중복 행 정리")}
const SHEET_NAME = ${q(c.sheet)};
const KEY_COLUMNS = [${ks.map(colToNum).join(", ")}]; // ${ks.join(", ")} 열
const HEADER_ROWS = ${Number(c.header)};
const IGNORE_CASE = ${Boolean(c.ignoreCase)};
const MAKE_BACKUP = ${Boolean(c.backup)};

function dedupeRows() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('시트를 찾을 수 없습니다: ' + SHEET_NAME);
  const lastRow = sheet.getLastRow();
  if (lastRow <= HEADER_ROWS) {
    Logger.log('정리할 데이터가 없습니다.');
    return;
  }
  if (MAKE_BACKUP) backupSheet_(ss, sheet);

  const values = sheet.getRange(HEADER_ROWS + 1, 1, lastRow - HEADER_ROWS, sheet.getLastColumn()).getValues();
  const seen = {};
  const removeRows = [];
  values.forEach(function (row, i) {
    const key = KEY_COLUMNS.map(function (col) {
      const v = String(row[col - 1]);
      return IGNORE_CASE ? v.trim().toLowerCase() : v;
    }).join('|');
    if (key.replace(/\\|/g, '').trim() === '') return; // 빈 칸은 건너뜀
    if (seen[key]) removeRows.push(HEADER_ROWS + 1 + i);
    else seen[key] = true;
  });

  // 아래쪽 행부터 지워야 행 번호가 밀리지 않습니다. 다른 행의 서식·수식은 그대로 둡니다.
  for (let j = removeRows.length - 1; j >= 0; j--) sheet.deleteRow(removeRows[j]);
  Logger.log('중복 ' + removeRows.length + '행을 삭제했습니다.');
}

function backupSheet_(ss, sheet) {
  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmmss');
  sheet.copyTo(ss).setName(sheet.getName() + '_백업_' + stamp);
}
`;
  },
  sample: (c) => ({
    entry: "dedupeRows",
    sheets: {
      [String(c.sheet)]: [
        ["이름", "전화번호", "메모"],
        ["김하나", "010-1111-2222", "첫 주문"],
        ["이두리", "010-3333-4444", ""],
        ["김하나", "010-1111-2222 ", "다시 신청"],
        ["박세나", "010-5555-6666", ""],
        ["이두리", "010-3333-4444", "중복"],
      ],
    },
  }),
};

const summaryMail: Generator = {
  fields: [
    { key: "sheet", label: "시트 이름", type: "text", placeholder: "주문" },
    { key: "to", label: "받는 사람 메일", type: "text", placeholder: "비우면 내 메일", help: "쉼표로 여러 명을 적을 수 있습니다." },
    { key: "subject", label: "메일 제목", type: "text" },
    { key: "sumCol", label: "합계 낼 열(선택)", type: "text", placeholder: "예: D" },
    { key: "header", label: "제목 줄 수", type: "number", min: 0, max: 10 },
    { key: "dryRun", label: "시험 모드(메일 보내지 않고 기록만)", type: "bool", help: "처음에는 켜 두고 결과를 확인한 뒤 끄세요." },
  ],
  defaults: { sheet: "주문", to: "", subject: "오늘의 주문 요약", sumCol: "D", header: 1, dryRun: true },
  validate: (c) => {
    const e: string[] = [];
    if (!String(c.sheet).trim()) e.push("시트 이름을 적어 주세요.");
    if (!String(c.subject).trim()) e.push("메일 제목을 적어 주세요.");
    if (String(c.sumCol).trim() && isNaN(colToNum(String(c.sumCol)))) e.push("합계 열은 D처럼 열 글자로 적어 주세요.");
    const bad = cols(String(c.to)).filter((m) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m));
    if (bad.length) e.push("메일 주소 형식을 확인해 주세요: " + bad.join(", "));
    return e;
  },
  generate: (c) => {
    const sc = String(c.sumCol).trim() ? colToNum(String(c.sumCol)) : 0;
    return `${head("요약 메일 보내기")}
const SHEET_NAME = ${q(c.sheet)};
const TO = ${q(cols(String(c.to)).join(","))}; // 비어 있으면 내 메일로 보냅니다.
const SUBJECT = ${q(c.subject)};
const SUM_COLUMN = ${sc}; // ${sc ? String(c.sumCol).toUpperCase() + " 열" : "0이면 합계를 내지 않습니다"}
const HEADER_ROWS = ${Number(c.header)};
const DRY_RUN = ${Boolean(c.dryRun)}; // true면 메일을 보내지 않고 기록만 남깁니다.

function sendSummary() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('시트를 찾을 수 없습니다: ' + SHEET_NAME);
  const count = Math.max(sheet.getLastRow() - HEADER_ROWS, 0);
  const lines = ['시트: ' + SHEET_NAME, '데이터 행 수: ' + count];

  if (SUM_COLUMN > 0 && count > 0) {
    const values = sheet.getRange(HEADER_ROWS + 1, SUM_COLUMN, count, 1).getValues();
    let sum = 0;
    values.forEach(function (r) {
      const n = Number(r[0]);
      if (!isNaN(n)) sum += n;
    });
    lines.push('합계: ' + sum.toLocaleString('ko-KR'));
  }

  const to = TO || Session.getActiveUser().getEmail();
  const body = lines.join('\\n');
  if (DRY_RUN) {
    Logger.log('[시험 모드] 메일을 보내지 않았습니다. 받는 사람: ' + to + '\\n' + body);
    return;
  }
  if (MailApp.getRemainingDailyQuota() < 1) throw new Error('오늘 메일 발송 한도를 모두 썼습니다.');
  MailApp.sendEmail(to, SUBJECT, body);
  Logger.log('메일을 보냈습니다: ' + to);
}
`;
  },
  sample: (c) => ({
    entry: "sendSummary",
    sheets: {
      [String(c.sheet)]: [
        ["날짜", "고객", "상품", "금액"],
        ["2026-12-16", "김하나", "원두 200g", 15000],
        ["2026-12-16", "이두리", "드립백 10개", 12000],
        ["2026-12-16", "박세나", "원두 500g", 32000],
      ],
    },
  }),
};

const dailyTrigger: Generator = {
  fields: [
    { key: "handler", label: "매일 실행할 함수 이름", type: "text", placeholder: "main", help: "영문·숫자·_ 만 쓸 수 있습니다." },
    { key: "hour", label: "실행 시각(시)", type: "number", min: 0, max: 23, help: "구글이 그 시각 1시간 안에서 실행합니다." },
    { key: "sheet", label: "기록할 시트 이름", type: "text" },
  ],
  defaults: { handler: "main", hour: 8, sheet: "실행기록" },
  validate: (c) => {
    const e: string[] = [];
    if (!IDENT.test(String(c.handler))) e.push("함수 이름은 영문으로 시작하고 영문·숫자·_ 만 쓸 수 있습니다.");
    const h = Number(c.hour);
    if (!Number.isInteger(h) || h < 0 || h > 23) e.push("시각은 0~23 사이 정수로 적어 주세요.");
    if (!String(c.sheet).trim()) e.push("기록할 시트 이름을 적어 주세요.");
    return e;
  },
  generate: (c) => `${head("매일 정해진 시간 실행")}
const HANDLER = ${q(c.handler)};
const HOUR = ${Number(c.hour)};
const LOG_SHEET = ${q(c.sheet)};

// 1) 이 함수를 한 번 실행하면 매일 예약이 걸립니다.
function installDailyTrigger() {
  removeDailyTrigger(); // 같은 예약이 두 번 생기지 않게 먼저 정리
  ScriptApp.newTrigger(HANDLER).timeBased().everyDays(1).atHour(HOUR).create();
  Logger.log('매일 ' + HOUR + '시 무렵 ' + HANDLER + ' 실행을 예약했습니다.');
}

// 2) 예약을 끄고 싶을 때 실행합니다. 이 함수가 만든 예약만 지우고 다른 예약은 건드리지 않습니다.
function removeDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === HANDLER) ScriptApp.deleteTrigger(t);
  });
}

// 3) 매일 할 일을 여기에 적습니다. 지금은 실행 기록만 남깁니다.
function ${c.handler}() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LOG_SHEET) || ss.insertSheet(LOG_SHEET);
  sheet.appendRow([new Date(), '매일 실행됨']);
}
`,
  sample: (c) => ({
    entry: "installDailyTrigger",
    sheets: { 시트1: [["메모"], ["예시 데이터"]] },
    triggers: [
      { id: "1", handler: "otherJob", kind: "시간 기반", detail: "1시간마다 (다른 자동화)" },
      { id: "2", handler: String(c.handler), kind: "시간 기반", detail: "1일마다 7시 무렵 (예전 예약)" },
    ],
  }),
};

const formToSheet: Generator = {
  fields: [
    { key: "sheet", label: "정리할 시트 이름", type: "text", help: "없으면 처음 응답이 올 때 새로 만듭니다." },
    { key: "questions", label: "설문 질문 제목", type: "text", placeholder: "이름, 연락처, 신청 내용", help: "설문지에 적힌 질문 제목과 똑같이 쉼표로 구분해 적습니다." },
  ],
  defaults: { sheet: "접수목록", questions: "이름, 연락처, 신청 내용" },
  validate: (c) => {
    const e: string[] = [];
    if (!String(c.sheet).trim()) e.push("시트 이름을 적어 주세요.");
    if (!cols(String(c.questions)).length) e.push("질문 제목을 하나 이상 적어 주세요.");
    return e;
  },
  generate: (c) => `${head("설문 응답 시트로 정리")}
// 설문지 응답이 연결된 스프레드시트의 앱스 스크립트에 붙여넣으세요.
const SHEET_NAME = ${q(c.sheet)};
const QUESTIONS = [${cols(String(c.questions)).map(q).join(", ")}];

// 1) 처음 한 번 실행: 설문 제출 시 자동 실행 예약
function installFormTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'onFormSubmitSave') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('onFormSubmitSave').forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet()).onFormSubmit().create();
  Logger.log('설문 제출 시 자동 정리를 예약했습니다.');
}

// 2) 응답이 들어올 때마다 자동으로 실행됩니다(직접 실행하면 e가 비어 오류가 납니다).
function onFormSubmitSave(e) {
  if (!e || !e.namedValues) throw new Error('설문 제출 예약으로 실행되어야 합니다.');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(['받은 시각'].concat(QUESTIONS));
  }
  const row = [new Date()].concat(QUESTIONS.map(function (title) {
    return (e.namedValues[title] || [''])[0];
  }));
  sheet.appendRow(row);
}
`,
  sample: (c) => {
    const qs = cols(String(c.questions));
    const ex = ["홍길동", "010-0000-0000", "상담 신청합니다"];
    return {
      entry: "onFormSubmitSave",
      sheets: { "설문지 응답 시트1": [["타임스탬프", ...qs]] },
      event: { namedValues: Object.fromEntries(qs.map((t, i) => [t, [ex[i] ?? "예시 답변 " + (i + 1)]])) },
    };
  },
};

export const GENERATORS: Record<string, Generator> = {
  dedupe,
  summary_mail: summaryMail,
  daily_trigger: dailyTrigger,
  form_to_sheet: formToSheet,
};
