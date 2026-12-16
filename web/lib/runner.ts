// 등록할 때 함께 올리는 '실행 도우미' 파일: 나만 여는 실행 URL(doGet)과 시트 메뉴(onOpen).
// 실행 URL은 열자마자 실행하지 않고 [▶ 실행] 버튼을 한 번 더 눌러야 실행된다(실수 방지).
export const RUNNER_FILE = "시트자동화도우미_실행";

export type RunnerOpts = { entry: string; web: boolean; menu: boolean; ui?: string; needsSheet?: boolean };
const UI_APP: Record<string, string> = { sheet: "SpreadsheetApp", doc: "DocumentApp", slides: "SlidesApp", form: "FormApp" };

export function buildRunner({ entry, web, menu, ui = "sheet", needsSheet = false }: RunnerOpts): string {
  const app = UI_APP[ui] ?? "SpreadsheetApp";
  const parts: string[] = [`/**
 * 시트 자동화 도우미가 만든 실행 도우미입니다. 재등록할 때 이 파일은 다시 덮어씁니다.
 * ⚠ 구글 환경에서 실행해 보지 않은 초안입니다. 사본 시트에서 먼저 시험하세요.
 */
var SAH_ENTRY = ${JSON.stringify(entry)};
var SAH_SHEET = ${ui === "sheet" ? "true" : "false"}; // 시트에 붙인 스크립트인지
var SAH_NEEDS_SHEET = ${needsSheet || ui === "sheet" ? "true" : "false"}; // 코드가 '지금 시트'를 쓰는지

// 어디에 연결된 스크립트인지 알려 줍니다(문제 진단용).
function sahWhere_() {
  if (!SAH_NEEDS_SHEET) return { ok: true, text: '' };
  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
  if (!ss) return { ok: false, text: '이 스크립트는 어떤 구글 시트에도 연결되어 있지 않습니다. 그래서 시트를 쓰는 코드가 실행되지 않습니다. 웹의 「내 스크립트 → 구글 파일에 등록 → 새로 등록」에 시트 주소를 넣어 다시 등록한 뒤, 새로 생긴 실행 URL을 쓰세요.' };
  return { ok: true, text: '연결된 시트: ' + ss.getName() };
}

// sheetName을 주면 그 탭을 '열려 있는 탭'으로 정한 뒤 실행합니다(실행 URL에는 열린 화면이 없기 때문).
function sahRun_(sheetName) {
  if (SAH_SHEET && sheetName) {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss && ss.getSheetByName(sheetName);
    if (!sh) throw new Error('탭을 찾을 수 없습니다: ' + sheetName);
    ss.setActiveSheet(sh);
  }
  var fn = globalThis[SAH_ENTRY];
  if (typeof fn !== 'function') throw new Error('실행할 함수를 찾을 수 없습니다: ' + SAH_ENTRY);
  Logger.clear();
  var started = Date.now();
  fn();
  return { log: Logger.getLog(), ms: Date.now() - started };
}

function sahHint_(msg) {
  if (/null|undefined/.test(String(msg))) {
    return '열려 있는 탭이나 선택한 칸이 필요한 코드일 수 있습니다. 탭을 골라 다시 실행하거나, PC에서 파일을 열고 위쪽 「자동화」 메뉴로 실행해 보세요.';
  }
  return '';
}

function sahEsc_(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
`];
  if (web) parts.push(`
// 나만 여는 실행 URL: 처음 열면 확인 화면, [▶ 실행]을 누르면 실행합니다.
function doGet(e) {
  var url = ScriptApp.getService().getUrl();
  var box = '<div style="font-family:sans-serif;padding:20px;max-width:640px;margin:auto;line-height:1.6">';
  var html;
  var btn = function (href, label) {
    return '<a href="' + sahEsc_(href) + '" target="_top" style="display:inline-block;background:#167C78;color:#fff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:bold;margin:0 8px 8px 0">' + sahEsc_(label) + '</a>';
  };
  var sheetParam = e && e.parameter && e.parameter.sheet ? String(e.parameter.sheet) : '';
  var where = sahWhere_();
  if (!where.ok) {
    return HtmlService.createHtmlOutput(box + '<h2 style="color:#B42318">⚠ 시트에 연결되지 않음</h2><p>' + sahEsc_(where.text) + '</p>' +
      '<p style="color:#5B6B77;font-size:14px">실행할 함수: ' + sahEsc_(SAH_ENTRY) + '</p></div>')
      .setTitle('시트 자동화 도우미 실행').addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  if (!e || !e.parameter || e.parameter.run !== '1') {
    var buttons = '';
    if (SAH_SHEET) {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      var tabs = ss ? ss.getSheets().map(function (s) { return s.getName(); }) : [];
      buttons = '<p>어느 탭에서 실행할까요?</p><p>' + tabs.map(function (t) {
        return btn(url + '?run=1&sheet=' + encodeURIComponent(t), '▶ 「' + t + '」 탭에서 실행');
      }).join('') + '</p>';
    } else {
      buttons = '<p>' + btn(url + '?run=1', '▶ 실행') + '</p>';
    }
    html = box + '<h2 style="color:#172B3A">시트 자동화 도우미</h2>' +
      '<p>실행할 함수: <b>' + sahEsc_(SAH_ENTRY) + '</b>' + (where.text ? '<br>' + sahEsc_(where.text) : '') + '</p>' + buttons +
      '<p style="color:#5B6B77;font-size:14px">이 주소는 나만 열 수 있습니다. 선택한 칸이 필요한 코드는 PC에서 파일을 열고 「자동화」 메뉴로 실행하세요.</p></div>';
  } else {
    try {
      var r = sahRun_(sheetParam);
      html = box + '<h2 style="color:#167C78">✅ 실행했습니다 (' + r.ms + 'ms)</h2>' +
        (sheetParam ? '<p>탭: <b>' + sahEsc_(sheetParam) + '</b></p>' : '') +
        (r.log ? '<pre style="white-space:pre-wrap;background:#F5F7F8;padding:12px;border-radius:8px">' + sahEsc_(r.log) + '</pre>' : '<p>기록 없음</p>');
    } catch (err) {
      var m = err && err.message ? err.message : String(err);
      var hint = sahHint_(m);
      html = box + '<h2 style="color:#B42318">⚠ 오류</h2><p>' + sahEsc_(m) + '</p>' +
        (hint ? '<p style="background:#FDF6E7;padding:12px;border-radius:8px">' + sahEsc_(hint) + '</p>' : '') +
        '<p>' + btn(url, '‹ 다시 고르기') + '</p>';
    }
    html += '<p style="color:#5B6B77;font-size:14px">' + sahEsc_(new Date().toLocaleString()) + '</p></div>';
  }
  return HtmlService.createHtmlOutput(html).setTitle('시트 자동화 도우미 실행')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
`);
  if (menu) parts.push(`
// 파일 위쪽에 '자동화' 메뉴를 붙입니다(PC·브라우저에서 보임).
function onOpen() {
  ${app}.getUi().createMenu('자동화').addItem('실행: ' + SAH_ENTRY, 'sahRunFromMenu').addToUi();
}

function sahRunFromMenu() {
  var ui = ${app}.getUi();
  try {
    var r = sahRun_();
    ui.alert('실행했습니다', r.log || '완료', ui.ButtonSet.OK);
  } catch (err) {
    var m = err && err.message ? err.message : String(err);
    ui.alert('오류', m + (sahHint_(m) ? '\\n\\n' + sahHint_(m) : ''), ui.ButtonSet.OK);
  }
}
`);
  return parts.join("");
}

/** 사용자 코드에 이미 doGet/onOpen이 있으면 덮어쓰지 않도록 해당 기능을 끈다. */
export function runnerPlan(userFunctions: string[], want: { web: boolean; menu: boolean }) {
  const notes: string[] = [];
  const web = want.web && !userFunctions.includes("doGet");
  const menu = want.menu && !userFunctions.includes("onOpen");
  if (want.web && !web) notes.push("코드에 이미 doGet이 있어 실행 URL은 만들지 않았습니다.");
  if (want.menu && !menu) notes.push("코드에 이미 onOpen이 있어 시트 메뉴는 넣지 않았습니다.");
  return { web, menu, notes };
}

/** 실행 대상에서 뺄 함수(도우미·트리거 전용·내부용). */
export const runnableFunctions = (fns: string[]) =>
  fns.filter((f) => !f.endsWith("_") && !/^(doGet|doPost|onOpen|onEdit|onInstall|onSelectionChange|sah)/.test(f));

/** 작업별 기본 실행 함수. */
export const DEFAULT_ENTRY: Record<string, string> = {
  dedupe: "dedupeRows",
  summary_mail: "sendSummary",
  daily_trigger: "installDailyTrigger",
  form_to_sheet: "installFormTrigger",
  move_rows: "moveRows",
  deadline_mail: "sendDeadlineReminders",
  backup: "backupNow",
  mail_merge: "sendMailMerge",
};
