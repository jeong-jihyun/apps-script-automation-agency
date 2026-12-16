// 브라우저 안 모의 실행기: 구글 계정과 연결하지 않고 가짜 시트·메일·트리거로 코드를 돌려 본다.
// 실제 메일 발송, 트리거 예약, 외부 호출은 일어나지 않는다.
export type Cell = string | number | boolean | Date | null;
export type Grid = Cell[][];
export type Mail = { to: string; subject: string; body: string };
export type TriggerRec = { id: string; handler: string; kind: string; detail: string };
export type MockInput = {
  code: string;
  entry: string;
  sheets: Record<string, Grid>;
  triggers?: TriggerRec[];
  event?: unknown;
};
export type MockResult = {
  ok: boolean;
  error?: string;
  errorLine?: number;
  logs: string[];
  mails: Mail[];
  triggers: TriggerRec[];
  sheets: Record<string, Grid>;
  ms: number;
};

const ME = "me@example.com";
const TZ = "Asia/Seoul";

function unsupported(owner: string) {
  return <T extends object>(target: T): T =>
    new Proxy(target, {
      get(t, p, r) {
        if (typeof p === "symbol" || p in t || p === "then" || p === "toJSON") return Reflect.get(t, p, r);
        return () => {
          throw new Error(`모의 실행에서 지원하지 않는 기능입니다: ${owner}.${String(p)}()`);
        };
      },
    });
}

const pad = (n: number) => String(n).padStart(2, "0");
export function formatDate(d: Date, _tz: string, fmt: string) {
  const map: Record<string, string> = {
    yyyy: String(d.getFullYear()), MM: pad(d.getMonth() + 1), dd: pad(d.getDate()),
    HH: pad(d.getHours()), mm: pad(d.getMinutes()), ss: pad(d.getSeconds()),
  };
  return fmt.replace(/yyyy|MM|dd|HH|mm|ss/g, (k) => map[k]);
}

function a1ToRC(a1: string) {
  const m = /^([A-Z]+)(\d+)$/i.exec(a1.trim());
  if (!m) throw new Error("범위 표기를 이해하지 못했습니다: " + a1);
  let c = 0;
  for (const ch of m[1].toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64);
  return [Number(m[2]), c];
}

export function runMock(input: MockInput): MockResult {
  const t0 = Date.now();
  const logs: string[] = [];
  const mails: Mail[] = [];
  let triggers: TriggerRec[] = (input.triggers ?? []).map((t) => ({ ...t }));
  let tid = 100;
  const order: string[] = Object.keys(input.sheets);
  const data: Record<string, Grid> = {};
  for (const k of order) data[k] = input.sheets[k].map((r) => r.slice());

  const width = (g: Grid) => g.reduce((w, r) => Math.max(w, r.length), 0);
  const isEmpty = (v: Cell) => v === "" || v === null || v === undefined;
  const lastRow = (g: Grid) => {
    for (let i = g.length - 1; i >= 0; i--) if (g[i].some((v) => !isEmpty(v))) return i + 1;
    return 0;
  };
  const lastCol = (g: Grid) => {
    let w = 0;
    g.forEach((r) => r.forEach((v, j) => { if (!isEmpty(v)) w = Math.max(w, j + 1); }));
    return w;
  };
  const ensure = (g: Grid, rows: number, cols: number) => {
    while (g.length < rows) g.push([]);
    g.forEach((r) => { while (r.length < cols) r.push(""); });
  };

  const makeSheet = (name: string): object => {
    const self = {
      getName: () => name,
      setName(n: string) {
        if (data[n]) throw new Error("같은 이름의 시트가 이미 있습니다: " + n);
        data[n] = data[name]; delete data[name];
        order[order.indexOf(name)] = n; name = n; return sheet;
      },
      getLastRow: () => lastRow(data[name]),
      getLastColumn: () => lastCol(data[name]),
      getMaxRows: () => Math.max(data[name].length, 1000),
      getMaxColumns: () => Math.max(width(data[name]), 26),
      getDataRange: () => makeRange(name, 1, 1, Math.max(lastRow(data[name]), 1), Math.max(lastCol(data[name]), 1)),
      getRange(a: number | string, b?: number, c?: number, d?: number) {
        if (typeof a === "string") {
          const [s, e] = a.split(":");
          const [r1, c1] = a1ToRC(s);
          const [r2, c2] = e ? a1ToRC(e) : [r1, c1];
          return makeRange(name, r1, c1, r2 - r1 + 1, c2 - c1 + 1);
        }
        return makeRange(name, a, b ?? 1, c ?? 1, d ?? 1);
      },
      appendRow(row: Cell[]) {
        const g = data[name];
        const at = lastRow(g);
        ensure(g, at + 1, row.length);
        row.forEach((v, j) => { g[at][j] = v; });
        return sheet;
      },
      deleteRow(r: number) { self.deleteRows(r, 1); },
      deleteRows(r: number, n: number) {
        if (r < 1 || r > data[name].length) throw new Error(`행 번호가 범위를 벗어났습니다: ${r}`);
        data[name].splice(r - 1, n);
      },
      insertRowBefore(r: number) { data[name].splice(r - 1, 0, []); return sheet; },
      clearContents() { data[name] = data[name].map((row) => row.map(() => "")); return sheet; },
      clear() { data[name] = []; return sheet; },
      setFrozenRows() { return sheet; },
      autoResizeColumns() { return sheet; },
      copyTo(_ss: unknown) {
        let n = "Copy of " + name;
        while (data[n]) n += "+";
        data[n] = data[name].map((r) => r.slice()); order.push(n);
        return makeSheet(n);
      },
      getParent: () => ss,
    };
    const sheet = unsupported("Sheet")(self);
    return sheet;
  };

  const makeRange = (sheetName: string, row: number, col: number, nr: number, nc: number): object => {
    if (row < 1 || col < 1 || nr < 1 || nc < 1) throw new Error(`범위가 잘못되었습니다: (${row}, ${col}, ${nr}, ${nc})`);
    const get = () => {
      const g = data[sheetName];
      const out: Grid = [];
      for (let i = 0; i < nr; i++) {
        const src = g[row - 1 + i] ?? [];
        const r: Cell[] = [];
        for (let j = 0; j < nc; j++) r.push(src[col - 1 + j] ?? "");
        out.push(r);
      }
      return out;
    };
    const rng = {
      getValues: get,
      getDisplayValues: () => get().map((r) => r.map((v) => (v instanceof Date ? formatDate(v, TZ, "yyyy-MM-dd HH:mm:ss") : String(v ?? "")))),
      getValue: () => get()[0][0],
      setValues(v: Grid) {
        if (!Array.isArray(v) || v.length !== nr) throw new Error(`데이터 행 수(${v?.length})가 범위 행 수(${nr})와 다릅니다.`);
        v.forEach((r, i) => { if (r.length !== nc) throw new Error(`${i + 1}번째 줄의 열 수(${r.length})가 범위 열 수(${nc})와 다릅니다.`); });
        const g = data[sheetName];
        ensure(g, row - 1 + nr, col - 1 + nc);
        v.forEach((r, i) => r.forEach((x, j) => { g[row - 1 + i][col - 1 + j] = x; }));
        return range;
      },
      setValue(x: Cell) { return rng.setValues([[x]]); },
      clearContent() {
        const g = data[sheetName];
        for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (g[row - 1 + i]) g[row - 1 + i][col - 1 + j] = "";
        return range;
      },
      getRow: () => row, getColumn: () => col, getNumRows: () => nr, getNumColumns: () => nc,
      setNumberFormat() { return range; }, setFontWeight() { return range; }, setBackground() { return range; },
    };
    const range = unsupported("Range")(rng);
    return range;
  };

  const ss = unsupported("Spreadsheet")({
    getSheetByName: (n: string) => (data[n] ? makeSheet(n) : null),
    getSheets: () => order.map((n) => makeSheet(n)),
    getActiveSheet: () => makeSheet(order[0]),
    insertSheet(n?: string) {
      const nm = n ?? "시트" + (order.length + 1);
      if (data[nm]) throw new Error("같은 이름의 시트가 이미 있습니다: " + nm);
      data[nm] = []; order.push(nm); return makeSheet(nm);
    },
    deleteSheet(s: { getName: () => string }) { const n = s.getName(); delete data[n]; order.splice(order.indexOf(n), 1); },
    getName: () => "모의 스프레드시트",
    getId: () => "MOCK_SPREADSHEET_ID",
    getUrl: () => "https://docs.google.com/spreadsheets/d/MOCK",
  });

  const fmt = (a: unknown[]) => a.map((x) => (x instanceof Date ? formatDate(x, TZ, "yyyy-MM-dd HH:mm:ss") : typeof x === "object" ? JSON.stringify(x) : String(x))).join(" ");
  const Logger = { log: (...a: unknown[]) => { logs.push(fmt(a)); } };
  const consoleMock = { log: Logger.log, info: Logger.log, warn: Logger.log, error: Logger.log };

  const triggerObj = (t: TriggerRec) => ({
    getHandlerFunction: () => t.handler,
    getUniqueId: () => t.id,
    getEventType: () => t.kind,
    __id: t.id,
  });
  const builder = (handler: string) => {
    let kind = "", detail = "";
    const b: Record<string, unknown> = {
      timeBased() { kind = "시간 기반"; return b; },
      everyDays(n: number) { detail += `${n}일마다 `; return b; },
      everyHours(n: number) { detail += `${n}시간마다 `; return b; },
      everyWeeks(n: number) { detail += `${n}주마다 `; return b; },
      onWeekDay(d: unknown) { detail += `${String(d)} `; return b; },
      atHour(h: number) { detail += `${h}시 무렵 `; return b; },
      nearMinute(m: number) { detail += `${m}분 `; return b; },
      inTimezone(z: string) { detail += `(${z}) `; return b; },
      forSpreadsheet() { kind = "스프레드시트"; return b; },
      onFormSubmit() { detail += "설문 제출 시 "; return b; },
      onEdit() { detail += "편집 시 "; return b; },
      onOpen() { detail += "열 때 "; return b; },
      create() {
        const t = { id: String(++tid), handler, kind, detail: detail.trim() };
        triggers.push(t);
        return triggerObj(t);
      },
    };
    return unsupported("TriggerBuilder")(b);
  };
  const ScriptApp = unsupported("ScriptApp")({
    getProjectTriggers: () => triggers.map(triggerObj),
    deleteTrigger: (t: { __id: string }) => { triggers = triggers.filter((x) => x.id !== t.__id); },
    newTrigger: (h: string) => builder(h),
    WeekDay: { MONDAY: "월요일", TUESDAY: "화요일", WEDNESDAY: "수요일", THURSDAY: "목요일", FRIDAY: "금요일", SATURDAY: "토요일", SUNDAY: "일요일" },
  });

  const MailApp = unsupported("MailApp")({
    sendEmail(a: string | Mail, subject?: string, body?: string) {
      const m = typeof a === "object" ? { to: a.to, subject: a.subject, body: a.body } : { to: a, subject: subject ?? "", body: body ?? "" };
      if (!m.to) throw new Error("받는 사람 주소가 비어 있습니다.");
      mails.push(m);
    },
    getRemainingDailyQuota: () => 100 - mails.length,
  });
  const Session = unsupported("Session")({
    getActiveUser: () => ({ getEmail: () => ME }),
    getEffectiveUser: () => ({ getEmail: () => ME }),
    getScriptTimeZone: () => TZ,
  });
  const Utilities = unsupported("Utilities")({ formatDate, sleep: () => undefined });
  const props: Record<string, string> = {};
  const store = { getProperty: (k: string) => props[k] ?? null, setProperty: (k: string, v: string) => { props[k] = String(v); return store; }, deleteProperty: (k: string) => { delete props[k]; return store; } };
  const PropertiesService = { getScriptProperties: () => store, getUserProperties: () => store, getDocumentProperties: () => store };
  const lock = { waitLock: () => undefined, tryLock: () => true, releaseLock: () => undefined };
  const LockService = { getScriptLock: () => lock, getDocumentLock: () => lock };
  const SpreadsheetApp = unsupported("SpreadsheetApp")({ getActiveSpreadsheet: () => ss, getActive: () => ss, flush: () => undefined });
  const blocked = (name: string) => unsupported(name)({});

  if (!/^[A-Za-z_$][\w$]*$/.test(input.entry)) {
    return { ok: false, error: "실행할 함수 이름이 올바르지 않습니다.", logs, mails, triggers, sheets: data, ms: 0 };
  }

  const params = ["SpreadsheetApp", "MailApp", "Session", "ScriptApp", "Logger", "console", "Utilities", "PropertiesService", "LockService",
    "UrlFetchApp", "GmailApp", "DriveApp", "FormApp", "CalendarApp", "DocumentApp",
    "fetch", "XMLHttpRequest", "importScripts", "self", "postMessage", "WebSocket", "globalThis", "window", "document"];
  const args = [SpreadsheetApp, MailApp, Session, ScriptApp, Logger, consoleMock, Utilities, PropertiesService, LockService,
    blocked("UrlFetchApp"), blocked("GmailApp"), blocked("DriveApp"), blocked("FormApp"), blocked("CalendarApp"), blocked("DocumentApp"),
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined];

  try {
    const body = `"use strict";\n${input.code}\n;return (typeof ${input.entry} === "function") ? ${input.entry} : null;`;
    const fn = new Function(...params, body)(...args);
    if (!fn) throw new Error(`코드에서 '${input.entry}' 함수를 찾지 못했습니다.`);
    fn(input.event);
    return { ok: true, logs, mails, triggers, sheets: data, ms: Date.now() - t0 };
  } catch (e) {
    const err = e as Error;
    const m = /(?:<anonymous>|anonymous):(\d+):\d+/.exec(err.stack ?? "");
    // new Function은 앞에 두 줄을 붙이고, 본문 첫 줄은 "use strict" 이다.
    const line = m ? Number(m[1]) - 3 : undefined;
    return { ok: false, error: err.message, errorLine: line && line > 0 ? line : undefined, logs, mails, triggers, sheets: data, ms: Date.now() - t0 };
  }
}
