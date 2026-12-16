// 등록할 때 함께 올리는 '실행 도우미' 파일: 나만 여는 실행 URL(doGet)과 시트 메뉴(onOpen).
// 실행 URL은 열자마자 실행하지 않고 [▶ 실행] 버튼을 한 번 더 눌러야 실행된다(실수 방지).
export const RUNNER_FILE = "시트자동화도우미_실행";

export type RunnerOpts = { entry: string; web: boolean; menu: boolean; ui?: string };
const UI_APP: Record<string, string> = { sheet: "SpreadsheetApp", doc: "DocumentApp", slides: "SlidesApp", form: "FormApp" };

export function buildRunner({ entry, web, menu, ui = "sheet" }: RunnerOpts): string {
  const app = UI_APP[ui] ?? "SpreadsheetApp";
  const parts: string[] = [`/**
 * 시트 자동화 도우미가 만든 실행 도우미입니다. 재등록할 때 이 파일은 다시 덮어씁니다.
 * ⚠ 구글 환경에서 실행해 보지 않은 초안입니다. 사본 시트에서 먼저 시험하세요.
 */
var SAH_ENTRY = ${JSON.stringify(entry)};

function sahRun_() {
  var fn = globalThis[SAH_ENTRY];
  if (typeof fn !== 'function') throw new Error('실행할 함수를 찾을 수 없습니다: ' + SAH_ENTRY);
  Logger.clear();
  var started = Date.now();
  fn();
  return { log: Logger.getLog(), ms: Date.now() - started };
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
  if (!e || !e.parameter || e.parameter.run !== '1') {
    html = box + '<h2 style="color:#172B3A">시트 자동화 도우미</h2>' +
      '<p>실행할 함수: <b>' + sahEsc_(SAH_ENTRY) + '</b></p>' +
      '<p><a href="' + sahEsc_(url) + '?run=1" target="_top" style="display:inline-block;background:#167C78;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">▶ 실행</a></p>' +
      '<p style="color:#5B6B77;font-size:14px">이 주소는 나만 열 수 있습니다.</p></div>';
  } else {
    try {
      var r = sahRun_();
      html = box + '<h2 style="color:#167C78">✅ 실행했습니다 (' + r.ms + 'ms)</h2>' +
        (r.log ? '<pre style="white-space:pre-wrap;background:#F5F7F8;padding:12px;border-radius:8px">' + sahEsc_(r.log) + '</pre>' : '<p>기록 없음</p>');
    } catch (err) {
      html = box + '<h2 style="color:#B42318">⚠ 오류</h2><p>' + sahEsc_(err && err.message ? err.message : err) + '</p>';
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
    ui.alert('오류', String(err && err.message ? err.message : err), ui.ButtonSet.OK);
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
