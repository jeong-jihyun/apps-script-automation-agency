// 등록할 때 함께 올리는 '실행 도우미' 파일: 나만 여는 실행 URL(doGet)과 시트 메뉴(onOpen).
// 실행 URL은 열자마자 실행하지 않고 [▶ 실행] 버튼을 한 번 더 눌러야 실행된다(실수 방지).
export const RUNNER_FILE = "시트자동화도우미_실행";

export type RunnerOpts = { entry: string; web: boolean; menu: boolean; ui?: string; needsSheet?: boolean; keys?: string[]; selfKeys?: string[] };
const UI_APP: Record<string, string> = { sheet: "SpreadsheetApp", doc: "DocumentApp", slides: "SlidesApp", form: "FormApp" };

export function buildRunner({ entry, web, menu, ui = "sheet", needsSheet = false, keys = [], selfKeys = [] }: RunnerOpts): string {
  const app = UI_APP[ui] ?? "SpreadsheetApp";
  const parts: string[] = [`/**
 * 시트 자동화 도우미가 만든 실행 도우미입니다. 재등록할 때 이 파일은 다시 덮어씁니다.
 * ⚠ 구글 환경에서 실행해 보지 않은 초안입니다. 사본 시트에서 먼저 시험하세요.
 */
var SAH_ENTRY = ${JSON.stringify(entry)};
var SAH_SHEET = ${ui === "sheet" ? "true" : "false"}; // 시트에 붙인 스크립트인지
var SAH_NEEDS_SHEET = ${needsSheet || ui === "sheet" ? "true" : "false"}; // 코드가 '지금 시트'를 쓰는지

var SAH_KEYS = ${JSON.stringify(keys)}; // 코드가 읽는 스크립트 속성(설정값) 이름
var SAH_SELF_KEYS = ${JSON.stringify(selfKeys)}; // 그중 코드가 스스로 저장하는 값

// ---- 설정값(스크립트 속성) 넣기: 값은 구글 안에서만 저장되고, 화면에는 '설정됨'만 보입니다 ----
function sahPropStatus() {
  var p = PropertiesService.getScriptProperties();
  return SAH_KEYS.map(function (k) { return { key: k, set: !!p.getProperty(k), self: SAH_SELF_KEYS.indexOf(k) >= 0 }; });
}
function sahSaveProps(values) {
  var p = PropertiesService.getScriptProperties();
  Object.keys(values || {}).forEach(function (k) {
    if (SAH_KEYS.indexOf(k) < 0) return; // 목록에 있는 이름만 저장
    var v = String(values[k] || '').trim();
    if (v) p.setProperty(k, v);
  });
  return sahPropStatus();
}
function sahDeleteProp(k) {
  if (SAH_KEYS.indexOf(k) >= 0) PropertiesService.getScriptProperties().deleteProperty(k);
  return sahPropStatus();
}
function sahSetupHtml_(backUrl) {
  var rows = sahPropStatus().map(function (s) {
    return '<div style="margin:12px 0"><label style="font-weight:bold">' + sahEsc_(s.key) + '</label> ' +
      '<span id="st_' + sahEsc_(s.key) + '" style="font-size:13px;padding:2px 8px;border-radius:6px;background:' + (s.set ? '#E3F2F1;color:#167C78">설정됨' : '#FDF6E7;color:#B7791F">없음') + '</span>' +
      (s.self ? '<div style="font-size:13px;color:#5B6B77">코드가 스스로 저장하는 값입니다. 보통 비워 두세요.</div>' : '') +
      '<input type="password" autocomplete="off" data-k="' + sahEsc_(s.key) + '" placeholder="새 값 (비우면 그대로)" style="display:block;width:100%;box-sizing:border-box;font-size:16px;padding:10px;margin-top:6px;border:1px solid #D8E0E5;border-radius:10px">' +
      (s.set ? '<button onclick="del(&quot;' + sahEsc_(s.key) + '&quot;)" style="margin-top:6px;font-size:14px;padding:6px 10px;border-radius:8px;border:1px solid #F1C4BF;background:#fff;color:#B42318">지우기</button>' : '') +
      '</div>';
  }).join('');
  return '<div style="font-family:sans-serif;padding:20px;max-width:640px;margin:auto;line-height:1.6">' +
    '<h2 style="color:#172B3A">🔑 설정값 넣기</h2>' +
    '<p style="font-size:14px;color:#5B6B77">API 키 같은 값은 이 스크립트의 「스크립트 속성」에만 저장됩니다. 저장한 값은 다시 보여 주지 않습니다.</p>' +
    (rows || '<p>이 코드는 설정값을 쓰지 않습니다.</p>') +
    (rows ? '<button onclick="save()" style="background:#167C78;color:#fff;border:0;padding:12px 20px;border-radius:10px;font-size:16px;font-weight:bold">저장</button> ' : '') +
    (backUrl ? '<a href="' + sahEsc_(backUrl) + '" target="_top" style="margin-left:8px">‹ 실행 화면으로</a>' : '') +
    '<p id="msg" style="font-weight:bold"></p></div>' +
    '<script>function show(st){st.forEach(function(s){var e=document.getElementById("st_"+s.key);if(e){e.textContent=s.set?"설정됨":"없음";e.style.background=s.set?"#E3F2F1":"#FDF6E7";e.style.color=s.set?"#167C78":"#B7791F";}});}' +
    'function save(){var v={};document.querySelectorAll("input[data-k]").forEach(function(i){if(i.value)v[i.dataset.k]=i.value;});' +
    'document.getElementById("msg").textContent="저장 중…";google.script.run.withSuccessHandler(function(st){show(st);document.querySelectorAll("input[data-k]").forEach(function(i){i.value="";});document.getElementById("msg").textContent="저장했습니다.";}).withFailureHandler(function(e){document.getElementById("msg").textContent="오류: "+e.message;}).sahSaveProps(v);}' +
    'function del(k){if(!confirm(k+" 값을 지울까요?"))return;google.script.run.withSuccessHandler(function(st){show(st);document.getElementById("msg").textContent=k+" 값을 지웠습니다.";}).sahDeleteProp(k);}</script>';
}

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
  if (e && e.parameter && e.parameter.setup === '1') {
    return HtmlService.createHtmlOutput(sahSetupHtml_(url)).setTitle('설정값 넣기')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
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
    var st = sahPropStatus().filter(function (x) { return !x.self; });
    var missing = st.filter(function (x) { return !x.set; }).length;
    var keyBox = st.length ? '<p style="background:' + (missing ? '#FDF6E7' : '#E3F2F1') + ';padding:12px;border-radius:8px">' +
      (missing ? '⚠ 먼저 넣어야 할 설정값이 ' + missing + '개 있습니다. ' : '✅ 설정값이 모두 들어 있습니다. ') +
      '<a href="' + sahEsc_(url) + '?setup=1" target="_top">🔑 설정값 넣기</a></p>' : '';
    html = box + '<h2 style="color:#172B3A">시트 자동화 도우미</h2>' + keyBox +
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
  var m = ${app}.getUi().createMenu('자동화').addItem('실행: ' + SAH_ENTRY, 'sahRunFromMenu');
  if (SAH_KEYS.length) m.addItem('🔑 설정값 넣기', 'sahSetupFromMenu');
  m.addToUi();
}

function sahSetupFromMenu() {
  ${app}.getUi().showModalDialog(HtmlService.createHtmlOutput(sahSetupHtml_('')).setWidth(480).setHeight(520), '설정값 넣기');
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

/** 코드가 읽는 스크립트 속성 이름과, 코드가 스스로 저장하는 이름. */
export function propertyKeys(code: string) {
  const read = [...new Set([...code.matchAll(/getProperty\(\s*['"]([A-Za-z0-9_]+)['"]\s*\)/g)].map((m) => m[1]))];
  const set = new Set([...code.matchAll(/setProperty\(\s*['"]([A-Za-z0-9_]+)['"]/g)].map((m) => m[1]));
  // 예시 글자('여기에…')를 저장하는 코드는 사용자가 넣을 값으로 본다
  const placeholder = new Set([...code.matchAll(/setProperty\(\s*['"]([A-Za-z0-9_]+)['"]\s*,\s*['"][^'"]*여기에/g)].map((m) => m[1]));
  return { keys: read, selfKeys: read.filter((k) => set.has(k) && !placeholder.has(k)) };
}
