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


// ---- 6단계 추가 작업 ----

const trig = (handler: string, hour: number, label: string) => `
// 매일 ${hour}시 무렵 자동 실행 예약(이 함수가 만든 예약만 교체합니다).
function install${handler[0].toUpperCase() + handler.slice(1)}Trigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === '${handler}') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('${handler}').timeBased().everyDays(1).atHour(${hour}).create();
  Logger.log('매일 ${hour}시 무렵 ${label} 예약을 걸었습니다.');
}
`;

const moveRows: Generator = {
  fields: [
    { key: "sheet", label: "원본 시트 이름", type: "text" },
    { key: "target", label: "옮길 시트 이름", type: "text", help: "없으면 새로 만들고 제목 줄을 복사합니다." },
    { key: "col", label: "조건을 볼 열", type: "text", placeholder: "예: D" },
    { key: "value", label: "이 값이면 옮기기", type: "text", placeholder: "완료" },
    { key: "header", label: "제목 줄 수", type: "number", min: 0, max: 10 },
  ],
  defaults: { sheet: "할일", target: "보관", col: "D", value: "완료", header: 1 },
  validate: (c) => {
    const e: string[] = [];
    if (!String(c.sheet).trim() || !String(c.target).trim()) e.push("원본·옮길 시트 이름을 적어 주세요.");
    if (String(c.sheet).trim() === String(c.target).trim()) e.push("원본과 옮길 시트가 같을 수 없습니다.");
    if (isNaN(colToNum(String(c.col)))) e.push("조건 열은 D처럼 열 글자로 적어 주세요.");
    if (!String(c.value).trim()) e.push("옮길 조건 값을 적어 주세요.");
    return e;
  },
  generate: (c) => `${head("조건 맞는 행 다른 시트로 옮기기")}
const SHEET_NAME = ${q(c.sheet)};
const TARGET_NAME = ${q(c.target)};
const STATUS_COLUMN = ${colToNum(String(c.col))}; // ${String(c.col).toUpperCase()} 열
const MATCH_VALUE = ${q(String(c.value).trim())};
const HEADER_ROWS = ${Number(c.header)};

function moveRows() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('시트를 찾을 수 없습니다: ' + SHEET_NAME);
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow <= HEADER_ROWS) { Logger.log('옮길 데이터가 없습니다.'); return; }

  let target = ss.getSheetByName(TARGET_NAME);
  if (!target) {
    target = ss.insertSheet(TARGET_NAME);
    if (HEADER_ROWS > 0) target.getRange(1, 1, HEADER_ROWS, lastCol).setValues(sheet.getRange(1, 1, HEADER_ROWS, lastCol).getValues());
  }

  const values = sheet.getRange(HEADER_ROWS + 1, 1, lastRow - HEADER_ROWS, lastCol).getValues();
  const moveIdx = [];
  values.forEach(function (row, i) {
    if (String(row[STATUS_COLUMN - 1]).trim() === MATCH_VALUE) {
      target.appendRow(row); // 먼저 복사하고
      moveIdx.push(HEADER_ROWS + 1 + i);
    }
  });
  // 복사가 끝난 뒤 아래쪽 행부터 지웁니다.
  for (let j = moveIdx.length - 1; j >= 0; j--) sheet.deleteRow(moveIdx[j]);
  Logger.log(moveIdx.length + '행을 「' + TARGET_NAME + '」로 옮겼습니다.');
}
`,
  sample: (c) => ({
    entry: "moveRows",
    sheets: { [String(c.sheet)]: [["할 일", "담당", "마감", "상태"], ["견적서 보내기", "김", "2026-12-20", String(c.value)], ["재고 확인", "이", "2026-12-21", "진행"], ["세금계산서 발행", "박", "2026-12-18", String(c.value)], ["회의록 정리", "김", "2026-12-22", ""]] },
  }),
};

const deadlineMail: Generator = {
  fields: [
    { key: "sheet", label: "시트 이름", type: "text" },
    { key: "dateCol", label: "마감일 열", type: "text", placeholder: "예: C" },
    { key: "titleCol", label: "항목 이름 열", type: "text", placeholder: "예: A" },
    { key: "days", label: "며칠 전에 알릴까요 (0=당일)", type: "number", min: 0, max: 30 },
    { key: "to", label: "받는 사람 메일", type: "text", placeholder: "비우면 내 메일" },
    { key: "hour", label: "매일 확인 시각(시)", type: "number", min: 0, max: 23 },
    { key: "header", label: "제목 줄 수", type: "number", min: 0, max: 10 },
    { key: "dryRun", label: "시험 모드(메일 보내지 않고 기록만)", type: "bool", help: "처음에는 켜 두고 결과를 확인한 뒤 끄세요." },
  ],
  defaults: { sheet: "할일", dateCol: "C", titleCol: "A", days: 1, to: "", hour: 9, header: 1, dryRun: true },
  validate: (c) => {
    const e: string[] = [];
    if (!String(c.sheet).trim()) e.push("시트 이름을 적어 주세요.");
    if (isNaN(colToNum(String(c.dateCol))) || isNaN(colToNum(String(c.titleCol)))) e.push("열은 C처럼 열 글자로 적어 주세요.");
    const d = Number(c.days), h = Number(c.hour);
    if (!Number.isInteger(d) || d < 0 || d > 30) e.push("며칠 전은 0~30 사이로 적어 주세요.");
    if (!Number.isInteger(h) || h < 0 || h > 23) e.push("확인 시각은 0~23 사이로 적어 주세요.");
    const bad = cols(String(c.to)).filter((m) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m));
    if (bad.length) e.push("메일 주소 형식을 확인해 주세요: " + bad.join(", "));
    return e;
  },
  generate: (c) => `${head("마감일 알림 메일")}
const SHEET_NAME = ${q(c.sheet)};
const DATE_COLUMN = ${colToNum(String(c.dateCol))}; // ${String(c.dateCol).toUpperCase()} 열
const TITLE_COLUMN = ${colToNum(String(c.titleCol))}; // ${String(c.titleCol).toUpperCase()} 열
const DAYS_BEFORE = ${Number(c.days)};
const TO = ${q(cols(String(c.to)).join(","))}; // 비어 있으면 내 메일
const HEADER_ROWS = ${Number(c.header)};
const DRY_RUN = ${Boolean(c.dryRun)}; // true면 메일을 보내지 않고 기록만 남깁니다.

function sendDeadlineReminders() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('시트를 찾을 수 없습니다: ' + SHEET_NAME);
  const tz = Session.getScriptTimeZone();
  const target = new Date();
  target.setDate(target.getDate() + DAYS_BEFORE);
  const targetDay = Utilities.formatDate(target, tz, 'yyyy-MM-dd');

  const count = sheet.getLastRow() - HEADER_ROWS;
  if (count <= 0) { Logger.log('데이터가 없습니다.'); return; }
  const rows = sheet.getRange(HEADER_ROWS + 1, 1, count, sheet.getLastColumn()).getValues();
  const due = [];
  rows.forEach(function (r) {
    const d = toDate_(r[DATE_COLUMN - 1]);
    if (d && Utilities.formatDate(d, tz, 'yyyy-MM-dd') === targetDay) due.push('- ' + r[TITLE_COLUMN - 1]);
  });
  if (due.length === 0) { Logger.log(targetDay + ' 마감 항목이 없습니다.'); return; }

  const to = TO || Session.getActiveUser().getEmail();
  const subject = '[마감 알림] ' + targetDay + ' 마감 ' + due.length + '건';
  const body = targetDay + ' 마감 항목입니다.\\n\\n' + due.join('\\n');
  if (DRY_RUN) { Logger.log('[시험 모드] 메일을 보내지 않았습니다. 받는 사람: ' + to + '\\n' + subject + '\\n' + body); return; }
  if (MailApp.getRemainingDailyQuota() < 1) throw new Error('오늘 메일 발송 한도를 모두 썼습니다.');
  MailApp.sendEmail(to, subject, body);
  Logger.log('알림 메일을 보냈습니다: ' + to);
}

function toDate_(v) {
  if (v instanceof Date) return v;
  const s = String(v).trim().replace(/\\./g, '-').replace(/-$/, '');
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
${trig("sendDeadlineReminders", Number(c.hour), "마감 알림")}`,
  sample: (c) => {
    const pad2 = (n: number) => String(n).padStart(2, "0");
    const day = (add: number) => { const d = new Date(); d.setDate(d.getDate() + add); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
    const n = Number(c.days) || 0;
    return { entry: "sendDeadlineReminders", sheets: { [String(c.sheet)]: [["할 일", "담당", "마감"], ["견적서 보내기", "김", day(n)], ["재고 확인", "이", day(n + 3)], ["세금계산서 발행", "박", day(n)]] } };
  },
};

const backup: Generator = {
  fields: [
    { key: "sheet", label: "백업할 시트 이름", type: "text" },
    { key: "keep", label: "백업 보관 개수", type: "number", min: 1, max: 60, help: "이보다 많아지면 가장 오래된 백업부터 지웁니다." },
    { key: "hour", label: "매일 백업 시각(시)", type: "number", min: 0, max: 23 },
  ],
  defaults: { sheet: "주문", keep: 7, hour: 23 },
  validate: (c) => {
    const e: string[] = [];
    if (!String(c.sheet).trim()) e.push("시트 이름을 적어 주세요.");
    const k = Number(c.keep), h = Number(c.hour);
    if (!Number.isInteger(k) || k < 1 || k > 60) e.push("보관 개수는 1~60 사이로 적어 주세요.");
    if (!Number.isInteger(h) || h < 0 || h > 23) e.push("백업 시각은 0~23 사이로 적어 주세요.");
    return e;
  },
  generate: (c) => `${head("시트 정기 백업")}
// 같은 파일 안에 「시트이름_백업_날짜」 탭으로 복사본을 남깁니다(다른 파일·드라이브는 건드리지 않음).
const SHEET_NAME = ${q(c.sheet)};
const KEEP = ${Number(c.keep)};

function backupNow() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('시트를 찾을 수 없습니다: ' + SHEET_NAME);
  const prefix = SHEET_NAME + '_백업_';
  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmmss');
  sheet.copyTo(ss).setName(prefix + stamp);

  // 오래된 백업 정리: 이름(날짜순)으로 정렬해 KEEP개만 남깁니다. 이 도구가 만든 백업 이름만 지웁니다.
  const backups = ss.getSheets().filter(function (s) { return s.getName().indexOf(prefix) === 0; })
    .sort(function (a, b) { return a.getName() < b.getName() ? -1 : 1; });
  const remove = backups.slice(0, Math.max(0, backups.length - KEEP));
  remove.forEach(function (s) { ss.deleteSheet(s); });
  Logger.log('백업을 만들었습니다: ' + prefix + stamp + (remove.length ? ' / 오래된 백업 ' + remove.length + '개 삭제' : ''));
}
${trig("backupNow", Number(c.hour), "백업")}`,
  sample: (c) => ({
    entry: "backupNow",
    sheets: {
      [String(c.sheet)]: [["날짜", "고객", "금액"], ["2026-12-16", "김하나", 15000]],
      ...Object.fromEntries(Array.from({ length: Math.min(Number(c.keep) || 1, 8) }, (_, i) => [`${c.sheet}_백업_2026120${i + 1}_230000`, [["예전 백업"]]])),
    },
  }),
};

const mailMerge: Generator = {
  fields: [
    { key: "sheet", label: "시트 이름", type: "text" },
    { key: "emailCol", label: "메일 주소 열", type: "text", placeholder: "예: B" },
    { key: "statusCol", label: "발송 표시 열", type: "text", placeholder: "예: D", help: "보낸 행에 「발송됨」과 시각을 적고, 다음에는 건너뜁니다." },
    { key: "subject", label: "제목 (예: {{이름}}님 안내)", type: "text", help: "{{제목줄 이름}}을 쓰면 그 칸 값으로 바뀝니다." },
    { key: "body", label: "본문", type: "text", placeholder: "{{이름}}님, 주문하신 {{상품}} 발송했습니다." },
    { key: "max", label: "한 번에 보낼 최대 건수", type: "number", min: 1, max: 100 },
    { key: "dryRun", label: "시험 모드(메일 보내지 않고 기록만)", type: "bool", help: "처음에는 켜 두고 결과를 확인한 뒤 끄세요." },
  ],
  defaults: { sheet: "고객", emailCol: "B", statusCol: "D", subject: "{{이름}}님, 주문 안내드립니다", body: "{{이름}}님, 주문하신 {{상품}}을(를) 오늘 발송했습니다. 감사합니다.", max: 20, dryRun: true },
  validate: (c) => {
    const e: string[] = [];
    if (!String(c.sheet).trim()) e.push("시트 이름을 적어 주세요.");
    if (isNaN(colToNum(String(c.emailCol))) || isNaN(colToNum(String(c.statusCol)))) e.push("열은 B처럼 열 글자로 적어 주세요.");
    if (colToNum(String(c.emailCol)) === colToNum(String(c.statusCol))) e.push("메일 주소 열과 발송 표시 열은 달라야 합니다.");
    if (!String(c.subject).trim() || !String(c.body).trim()) e.push("제목과 본문을 적어 주세요.");
    const m = Number(c.max);
    if (!Number.isInteger(m) || m < 1 || m > 100) e.push("최대 건수는 1~100 사이로 적어 주세요.");
    return e;
  },
  generate: (c) => `${head("행마다 맞춤 메일 보내기")}
const SHEET_NAME = ${q(c.sheet)};
const EMAIL_COLUMN = ${colToNum(String(c.emailCol))}; // ${String(c.emailCol).toUpperCase()} 열
const STATUS_COLUMN = ${colToNum(String(c.statusCol))}; // ${String(c.statusCol).toUpperCase()} 열 (보낸 표시)
const SUBJECT = ${q(c.subject)};
const BODY = ${q(c.body)};
const MAX_PER_RUN = ${Number(c.max)};
const DRY_RUN = ${Boolean(c.dryRun)}; // true면 메일을 보내지 않고 기록만 남깁니다(발송 표시도 하지 않음).

function sendMailMerge() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('시트를 찾을 수 없습니다: ' + SHEET_NAME);
  const lastRow = sheet.getLastRow();
  const lastCol = Math.max(sheet.getLastColumn(), STATUS_COLUMN);
  if (lastRow < 2) { Logger.log('데이터가 없습니다.'); return; }
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  let sent = 0;

  for (let i = 0; i < rows.length && sent < MAX_PER_RUN; i++) {
    const row = rows[i];
    const email = String(row[EMAIL_COLUMN - 1]).trim();
    if (!email || String(row[STATUS_COLUMN - 1]).trim()) continue; // 주소 없음 또는 이미 보냄
    if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(email)) { Logger.log((i + 2) + '행: 메일 주소 형식이 아닙니다 → ' + email); continue; }
    const fill = function (t) {
      return t.replace(/{{\\s*([^}]+?)\\s*}}/g, function (m, key) {
        const k = headers.indexOf(key);
        return k >= 0 ? String(row[k]) : m;
      });
    };
    const subject = fill(SUBJECT), body = fill(BODY);
    if (DRY_RUN) {
      Logger.log('[시험 모드] ' + (i + 2) + '행 → ' + email + ' / ' + subject + ' / ' + body);
    } else {
      if (MailApp.getRemainingDailyQuota() < 1) { Logger.log('오늘 메일 발송 한도를 모두 써서 멈췄습니다.'); break; }
      MailApp.sendEmail(email, subject, body);
      sheet.getRange(i + 2, STATUS_COLUMN).setValue('발송됨 ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'));
    }
    sent++;
  }
  Logger.log((DRY_RUN ? '[시험 모드] 보낼 메일 ' : '보낸 메일 ') + sent + '건');
}
`,
  sample: (c) => ({
    entry: "sendMailMerge",
    sheets: { [String(c.sheet)]: [["이름", "메일", "상품", "발송"], ["김하나", "hana@example.com", "원두 200g", ""], ["이두리", "duri@example.com", "드립백", "발송됨 2026-12-15 10:00"], ["박세나", "sena@example.com", "원두 500g", ""], ["최네모", "", "머그컵", ""]] },
  }),
};

export const GENERATORS: Record<string, Generator> = {
  dedupe,
  summary_mail: summaryMail,
  daily_trigger: dailyTrigger,
  form_to_sheet: formToSheet,
  move_rows: moveRows,
  deadline_mail: deadlineMail,
  backup,
  mail_merge: mailMerge,
};
