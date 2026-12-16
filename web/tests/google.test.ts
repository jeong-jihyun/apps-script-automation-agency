import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApi, checkScriptApi, sheetIdFromUrl, isValidClientId } from "../lib/google.ts";
import { DriveStore } from "../lib/driveStore.ts";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

test("시트 주소에서 ID 추출", () => {
  assert.equal(sheetIdFromUrl("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit#gid=0"), "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789");
  assert.equal(sheetIdFromUrl("그냥 글자"), null);
  assert.ok(isValidClientId("123-abc.apps.googleusercontent.com"));
  assert.ok(!isValidClientId("abc"));
});

test("Apps Script API 점검: 꺼짐/켜짐 구분", async () => {
  const off = makeApi("t", async () => json(403, { error: { message: "User has not enabled the Apps Script API. Enable it by visiting https://script.google.com/home/usersettings then retry." } }));
  assert.equal((await checkScriptApi(off)).status, "user-off");
  const on = makeApi("t", async () => json(404, { error: { message: "Requested entity was not found." } }));
  assert.equal((await checkScriptApi(on)).status, "maybe");
});

test("드라이브 보관소: 폴더 만들고 파일 생성 후 수정", async () => {
  const calls: string[] = [];
  const files: Record<string, string> = {};
  const fake = async (url: string, init: RequestInit = {}) => {
    const m = init.method ?? "GET";
    calls.push(m + " " + url.split("?")[0]);
    if (m === "GET" && url.includes("files?q=")) return json(200, { files: decodeURIComponent(url).includes("settings.json") && files.s ? [{ id: "s" }] : [] });
    if (m === "POST" && !url.includes("upload")) return json(200, { id: "folder1", name: "시트 자동화 도우미" });
    if (m === "POST" && url.includes("upload")) { files.s = String(init.body).split("\r\n\r\n").pop()!.split("\r\n--")[0]; return json(200, { id: "s" }); }
    if (m === "PATCH") { files.s = String(init.body); return json(200, { id: "s" }); }
    if (m === "GET" && url.includes("alt=media")) return new Response(files.s, { status: 200 });
    return json(500, {});
  };
  const store = new DriveStore(makeApi("t", fake));
  assert.deepEqual(await store.readJson("settings.json", { a: 0 }), { a: 0 });
  await store.writeJson("settings.json", { a: 1 });
  assert.deepEqual(await store.readJson("settings.json", { a: 0 }), { a: 1 });
  await store.writeJson("settings.json", { a: 2 });
  assert.deepEqual(JSON.parse(files.s), { a: 2 });
  assert.ok(calls.includes("PATCH https://www.googleapis.com/upload/drive/v3/files/s"));
});

test("401은 다시 로그인 안내", async () => {
  const api = makeApi("t", async () => json(401, {}));
  await assert.rejects(api("https://x"), /다시 로그인/);
});
