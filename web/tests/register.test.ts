import { test } from "node:test";
import assert from "node:assert/strict";
import { registerScript, validateInput, OUR_FILE } from "../lib/register.ts";

const SHEET = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
const SCRIPT = "1ScriptIdAbCdEfGhIjKlMnOpQrStUvWx";
const res = (status: number, b: unknown) => new Response(JSON.stringify(b), { status });

test("입력 검사: 시트 ID·구문 오류", () => {
  assert.throws(() => validateInput({ sheetId: "x", code: "function a(){}" }), /시트 주소/);
  assert.throws(() => validateInput({ sheetId: SHEET, code: "function a( {" }), /구문 오류/);
  assert.equal(validateInput({ sheetId: SHEET, code: "function a(){}", title: "" }).title, "시트 자동화 도우미");
});

test("처음 등록: 프로젝트 생성 후 매니페스트+코드 업로드", async () => {
  const calls: { m: string; u: string; b?: string }[] = [];
  const f = (async (u: string, i: RequestInit = {}) => {
    calls.push({ m: i.method ?? "GET", u, b: i.body as string });
    if (i.method === "POST") return res(200, { scriptId: SCRIPT });
    return res(200, {});
  }) as unknown as typeof fetch;
  const r = await registerScript({ token: "t", sheetId: SHEET, title: "x", code: "function a(){}" }, f);
  assert.equal(r.created, true); assert.equal(r.scriptId, SCRIPT);
  assert.match(calls[0].b!, new RegExp(SHEET));
  const put = JSON.parse(calls[1].b!);
  assert.deepEqual(put.files.map((x: { name: string }) => x.name), ["appsscript", OUR_FILE]);
});

test("재등록: 다른 파일은 보존하고 우리 파일만 교체, 다른 시트 프로젝트는 거부", async () => {
  let put: { files: { name: string; source: string }[] } | null = null;
  const mk = (parent: string) => (async (u: string, i: RequestInit = {}) => {
    if (i.method === "PUT") { put = JSON.parse(i.body as string); return res(200, {}); }
    if (u.endsWith("/content")) return res(200, { files: [
      { name: "appsscript", type: "JSON", source: "{\"timeZone\":\"Asia/Tokyo\"}" },
      { name: "내코드", type: "SERVER_JS", source: "function mine(){}" },
      { name: OUR_FILE, type: "SERVER_JS", source: "old" } ] });
    return res(200, { parentId: parent });
  }) as unknown as typeof fetch;
  const r = await registerScript({ token: "t", sheetId: SHEET, title: "x", code: "function b(){}", scriptId: SCRIPT }, mk(SHEET));
  assert.equal(r.created, false);
  assert.deepEqual(put!.files.map((x) => x.name), ["appsscript", "내코드", OUR_FILE]);
  assert.equal(put!.files[0].source, "{\"timeZone\":\"Asia/Tokyo\"}");
  assert.equal(put!.files[2].source, "function b(){}");
  await assert.rejects(registerScript({ token: "t", sheetId: SHEET, title: "x", code: "function b(){}", scriptId: SCRIPT }, mk("다른시트ID_____________")), /다른 시트/);
});

test("구글 오류는 한국어로", async () => {
  const f = (async () => res(403, { error: { message: "User has not enabled the Apps Script API." } })) as unknown as typeof fetch;
  await assert.rejects(registerScript({ token: "t", sheetId: SHEET, title: "x", code: "function a(){}" }, f), /Apps Script API 설정이 꺼져/);
});
