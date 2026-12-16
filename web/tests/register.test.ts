import { test } from "node:test";
import assert from "node:assert/strict";
import { registerScript, validateInput, OUR_FILE } from "../lib/register.ts";
import { buildRunner, RUNNER_FILE, runnerPlan, runnableFunctions } from "../lib/runner.ts";
import { checkSyntax } from "../lib/syntax.ts";

const SHEET = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
const SCRIPT = "1ScriptIdAbCdEfGhIjKlMnOpQrStUvWx";
const DEP = "AKfycbDeploymentIdAbCdEfGhIjKlMnOp";
const res = (status: number, b: unknown) => new Response(JSON.stringify(b), { status });
const base = { token: "t", sheetId: SHEET, title: "x", code: "function a(){}", entry: "a", web: true, menu: true, kind: "sheet" as const };

test("입력 검사: 시트 ID·구문 오류·없는 실행 함수", () => {
  assert.throws(() => validateInput({ sheetId: "x", code: "function a(){}", entry: "a" }), /파일 주소/);
  assert.throws(() => validateInput({ sheetId: SHEET, code: "function a( {", entry: "a" }), /구문 오류/);
  assert.throws(() => validateInput({ sheetId: SHEET, code: "function a(){}", entry: "b" }), /실행할 함수/);
  assert.equal(validateInput({ sheetId: SHEET, code: "function a(){}", entry: "a", title: "" }).title, "시트 자동화 도우미");
});

test("실행 도우미 코드는 문법이 맞고, 확인 후 실행·나만 접근", () => {
  const src = buildRunner({ entry: "sendSummary", web: true, menu: true });
  const c = checkSyntax(src);
  assert.ok(c.ok, c.message);
  assert.deepEqual(c.functions.sort(), ["doGet", "onOpen", "sahDeleteProp", "sahDiff_", "sahEsc_", "sahHint_", "sahNeedsHtml_", "sahPropStatus", "sahRow_", "sahRun_", "sahRunFromMenu", "sahSaveProps", "sahSetupFromMenu", "sahSetupHtml_", "sahSnapshot_", "sahValue_", "sahWhereHtml_", "sahWhere_"].sort());
  assert.match(src, /run !== '1'/);
  assert.match(src, /구글 환경에서 실행해 보지 않은 초안/);
  assert.deepEqual(runnerPlan(["doGet"], { web: true, menu: true }), { web: false, menu: true, notes: ["코드에 이미 doGet이 있어 실행 URL은 만들지 않았습니다."] });
  assert.deepEqual(runnableFunctions(["a", "b_", "onOpen", "doGet", "sahRun_", "main"]), ["a", "main"]);
});

test("처음 등록: 프로젝트 생성 → 파일(매니페스트 webapp 나만) → 버전 → 배포 생성", async () => {
  const calls: { m: string; u: string; b?: string }[] = [];
  const f = (async (u: string, i: RequestInit = {}) => {
    const m = i.method ?? "GET"; calls.push({ m, u, b: i.body as string });
    if (m === "POST" && u.endsWith("/projects")) return res(200, { scriptId: SCRIPT });
    if (u.endsWith("/versions")) return res(200, { versionNumber: 1 });
    if (u.endsWith("/deployments")) return res(200, { deploymentId: DEP, entryPoints: [{ entryPointType: "WEB_APP", webApp: { url: "https://script.google.com/macros/s/X/exec" } }] });
    return res(200, {});
  }) as unknown as typeof fetch;
  const r = await registerScript(base, f);
  assert.equal(r.created, true); assert.equal(r.deploymentId, DEP);
  assert.equal(r.webAppUrl, "https://script.google.com/macros/s/X/exec");
  const put = JSON.parse(calls.find((c) => c.m === "PUT")!.b!);
  assert.deepEqual(put.files.map((x: { name: string }) => x.name), ["appsscript", OUR_FILE, RUNNER_FILE]);
  assert.deepEqual(JSON.parse(put.files[0].source).webapp, { access: "MYSELF", executeAs: "USER_DEPLOYING" });
  assert.deepEqual(calls.map((c) => c.m + " " + c.u.split("/projects")[1]), ["POST ", `PUT /${SCRIPT}/content`, `POST /${SCRIPT}/versions`, `POST /${SCRIPT}/deployments`]);
});

test("재등록: 다른 파일·매니페스트 보존, 같은 배포 갱신(URL 유지), 다른 시트 거부", async () => {
  const calls: { m: string; u: string; b?: string }[] = [];
  const mk = (parent: string) => (async (u: string, i: RequestInit = {}) => {
    const m = i.method ?? "GET"; calls.push({ m, u, b: i.body as string });
    if (m === "GET" && u.endsWith("/content")) return res(200, { files: [
      { name: "appsscript", type: "JSON", source: "{\"timeZone\":\"Asia/Tokyo\"}" },
      { name: "내코드", type: "SERVER_JS", source: "function mine(){}" },
      { name: OUR_FILE, type: "SERVER_JS", source: "old" },
      { name: RUNNER_FILE, type: "SERVER_JS", source: "old runner" } ] });
    if (u.endsWith("/versions")) return res(200, { versionNumber: 2 });
    if (m === "PUT" && u.includes("/deployments/")) return res(200, { deploymentId: DEP, entryPoints: [{ entryPointType: "WEB_APP", webApp: { url: "U" } }] });
    if (m === "GET") return res(200, { parentId: parent });
    return res(200, {});
  }) as unknown as typeof fetch;
  const r = await registerScript({ ...base, code: "function b(){}", entry: "b", scriptId: SCRIPT, deploymentId: DEP }, mk(SHEET));
  assert.equal(r.created, false); assert.equal(r.webAppUrl, "U");
  const put = JSON.parse(calls.find((c) => c.m === "PUT" && c.u.endsWith("/content"))!.b!);
  assert.deepEqual(put.files.map((x: { name: string }) => x.name), ["appsscript", "내코드", OUR_FILE, RUNNER_FILE]);
  assert.equal(JSON.parse(put.files[0].source).timeZone, "Asia/Tokyo");
  assert.ok(calls.some((c) => c.m === "PUT" && c.u.endsWith(`/deployments/${DEP}`)));
  await assert.rejects(registerScript({ ...base, scriptId: SCRIPT }, mk("다른시트ID_____________")), /다른 파일/);
});

test("사용자 코드에 doGet이 있으면 실행 URL은 만들지 않음", async () => {
  const calls: string[] = [];
  const f = (async (u: string, i: RequestInit = {}) => { calls.push((i.method ?? "GET") + " " + u); return u.endsWith("/projects") ? res(200, { scriptId: SCRIPT }) : res(200, {}); }) as unknown as typeof fetch;
  const r = await registerScript({ ...base, code: "function a(){} function doGet(){}" }, f);
  assert.equal(r.webAppUrl, undefined); assert.equal(r.notes.length, 1);
  assert.ok(!calls.some((c) => c.includes("/deployments")));
});

test("구글 오류는 한국어로", async () => {
  const f = (async () => res(403, { error: { message: "User has not enabled the Apps Script API." } })) as unknown as typeof fetch;
  await assert.rejects(registerScript(base, f), /Apps Script API 설정이 꺼져/);
});

test("단독 스크립트: parentId 없이 생성, 메뉴 없음 / 문서용 메뉴는 DocumentApp", async () => {
  const calls: { m: string; u: string; b?: string }[] = [];
  const f = (async (u: string, i: RequestInit = {}) => {
    const m = i.method ?? "GET"; calls.push({ m, u, b: i.body as string });
    if (m === "POST" && u.endsWith("/projects")) return res(200, { scriptId: SCRIPT });
    if (u.endsWith("/versions")) return res(200, { versionNumber: 1 });
    if (u.endsWith("/deployments")) return res(200, { deploymentId: DEP });
    return res(200, {});
  }) as unknown as typeof fetch;
  const v = validateInput({ sheetId: "standalone", kind: "standalone", code: "function a(){}", entry: "a" });
  const r = await registerScript({ ...v, token: "t" }, f);
  assert.equal(JSON.parse(calls[0].b!).parentId, undefined);
  assert.equal(r.menu, false);
  assert.throws(() => validateInput({ sheetId: SHEET, kind: "standalone", code: "function a(){}", entry: "a" }), /파일 주소/);
  assert.match(buildRunner({ entry: "a", web: false, menu: true, ui: "doc" }), /DocumentApp\.getUi\(\)/);
});

test("실행 도우미: 시트는 탭 고르기 버튼과 setActiveSheet, 오류 안내 포함", () => {
  const src = buildRunner({ entry: "deleteBlankRows", web: true, menu: true, ui: "sheet" });
  assert.ok(checkSyntax(src).ok);
  assert.match(src, /var SAH_SHEET = true/);
  assert.match(src, /setActiveSheet\(sh\)/);
  assert.match(src, /탭에서 실행/);
  assert.match(src, /sahHint_/);
  assert.match(buildRunner({ entry: "a", web: true, menu: false, ui: "doc" }), /var SAH_SHEET = false/);
});

test("실행 도우미: 시트를 쓰는 코드를 단독 등록하면 '시트에 연결되지 않음' 진단 화면", () => {
  const src = buildRunner({ entry: "deleteEmptyRows", web: true, menu: false, ui: "standalone", needsSheet: true });
  assert.ok(checkSyntax(src).ok);
  assert.match(src, /var SAH_NEEDS_SHEET = true/);
  assert.match(src, /어떤 구글 시트에도 연결되어 있지 않습니다/);
  assert.match(buildRunner({ entry: "a", web: true, menu: false, ui: "standalone" }), /var SAH_NEEDS_SHEET = false/);
});

test("설정값 넣기: 읽는 키 목록, 스스로 저장하는 키 구분, 예시 글자 저장은 사용자 입력값으로", async () => {
  const { propertyKeys } = await import("../lib/runner.ts");
  const code150 = "function saveSecret(){ PropertiesService.getScriptProperties().setProperty('MY_SECRET', '여기에-비밀값'); }\nfunction useSecret(){ return PropertiesService.getScriptProperties().getProperty('MY_SECRET'); }";
  assert.deepEqual(propertyKeys(code150), { keys: ["MY_SECRET"], selfKeys: [] });
  const counter = "function f(){ const p=PropertiesService.getScriptProperties(); const n=Number(p.getProperty('COUNT')||0); p.setProperty('COUNT', String(n+1)); return p.getProperty('CLAUDE_API_KEY'); }";
  assert.deepEqual(propertyKeys(counter), { keys: ["COUNT", "CLAUDE_API_KEY"], selfKeys: ["COUNT"] });
  const src = buildRunner({ entry: "useSecret", web: true, menu: true, ui: "sheet", keys: ["MY_SECRET"] });
  assert.ok(checkSyntax(src).ok);
  assert.match(src, /setup === '1'/);
  assert.match(src, /SAH_KEYS\.indexOf\(k\) < 0\) return/); // 목록 밖 이름은 저장 안 함
});

test("코드 분석: 입력값·필요한 탭(새로 만드는 탭 구분)·선택 칸·서비스", async () => {
  const { analyzeCode } = await import("../lib/runner.ts");
  const code = "function f(e, n = 1) { sheetByNameSafe_(ss, 'FAQ'); let s = ss.getSheetByName('기록'); if (!s) s = ss.insertSheet('기록'); MailApp.sendEmail('a','b','c'); UrlFetchApp.fetch('x'); }";
  const i = analyzeCode(code, "f");
  assert.deepEqual(i.params, ["e", "n"]);
  assert.deepEqual(i.tabs.sort(), ["FAQ", "기록"]);
  assert.deepEqual(i.createdTabs, ["기록"]);
  assert.equal(i.mail, true);
  assert.ok(i.services.includes("메일 보내기") && i.services.includes("외부 인터넷 주소(API 호출)"));
  assert.deepEqual(analyzeCode("function g(){ return 1; }", "g"), { params: [], tabs: [], createdTabs: [], selection: false, services: [], mail: false });
});

test("설정값 안내: 이름별 가져오는 곳, 모르는 이름은 일반 안내, 설정 화면에 표시", async () => {
  const { keyHelp, KEY_GUIDE } = await import("../lib/keyGuide.ts");
  assert.match(keyHelp("CLAUDE_API_KEY").how, /sk-ant-/);
  assert.equal(keyHelp("GEMINI_API_KEY").url, "https://aistudio.google.com/app/apikey");
  assert.match(keyHelp("REPORT_FOLDER_ID").how, /folders/);
  assert.ok(KEY_GUIDE.COUNT.skip);
  const src = buildRunner({ entry: "a", web: true, menu: false, ui: "sheet", keys: ["CLAUDE_API_KEY"], keyHelp: { CLAUDE_API_KEY: keyHelp("CLAUDE_API_KEY") } });
  assert.ok(checkSyntax(src).ok);
  assert.match(src, /platform\.claude\.com\/settings\/keys/);
});
