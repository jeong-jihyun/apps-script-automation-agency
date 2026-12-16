import { test } from "node:test";
import assert from "node:assert/strict";
import { ScriptStore, diffLines, gsFileName, MAX_VERSIONS } from "../lib/scriptStore.ts";
import type { JsonStore } from "../lib/driveStore.ts";

class Mem implements JsonStore {
  files = new Map<string, string>();
  async readJson<T>(n: string, f: T) { return this.files.has(n) ? (JSON.parse(this.files.get(n)!) as T) : f; }
  async writeJson(n: string, d: unknown) { this.files.set(n, JSON.stringify(d)); }
  async remove(n: string) { this.files.delete(n); }
}

test("만들기·버전 저장·같은 내용 건너뛰기·되돌리기·삭제", async () => {
  const m = new Mem(); const s = new ScriptStore(m);
  const d = await s.create({ name: "  주문 정리 ", taskId: "dedupe", config: { a: 1 }, code: "function a(){}" });
  assert.equal(d.name, "주문 정리");
  assert.equal((await s.saveVersion(d.id, "function a(){}")).saved, false);
  const r = await s.saveVersion(d.id, "function a(){ return 1; }", "수정");
  assert.equal(r.doc.versions.length, 2);
  await s.restore(d.id, 1);
  const g = (await s.get(d.id))!;
  assert.equal(g.versions.at(-1)!.code, "function a(){}");
  assert.equal(g.versions.at(-1)!.v, 3);
  const list = await s.list();
  assert.equal(list[0].latest, 3); assert.equal(list[0].versions, 3);
  await s.rename(d.id, "새 이름");
  assert.equal((await s.list())[0].name, "새 이름");
  await s.remove(d.id);
  assert.equal((await s.list()).length, 0);
  assert.equal(await s.get(d.id), null);
});

test("버전은 최대 개수까지만 보관, 빈 이름·빈 코드 거부, 잘못된 id 거부", async () => {
  const s = new ScriptStore(new Mem());
  const d = await s.create({ name: "x", taskId: "", config: null, code: "1" });
  for (let i = 2; i <= MAX_VERSIONS + 5; i++) await s.saveVersion(d.id, String(i));
  const g = (await s.get(d.id))!;
  assert.equal(g.versions.length, MAX_VERSIONS); assert.equal(g.versions[0].v, 6);
  assert.equal(g.taskId, "custom");
  await assert.rejects(s.create({ name: " ", taskId: "x", config: null, code: "a" }), /이름/);
  await assert.rejects(s.saveVersion(d.id, "  "), /빈 코드/);
  assert.equal(await s.get("../settings"), null);
});

test("등록 기록은 시트마다 최신 1개", async () => {
  const s = new ScriptStore(new Mem());
  const d = await s.create({ name: "x", taskId: "dedupe", config: null, code: "a" });
  await s.addRegistration(d.id, { sheetId: "S1", sheetName: "a", scriptId: "P1", registeredAt: "t1", version: 1 });
  await s.addRegistration(d.id, { sheetId: "S1", sheetName: "a", scriptId: "P1", registeredAt: "t2", version: 2 });
  const g = (await s.get(d.id))!;
  assert.equal(g.registrations.length, 1); assert.equal(g.registrations[0].version, 2);
  assert.equal((await s.list())[0].registered, 1);
});

test("줄 비교와 파일 이름", () => {
  const d = diffLines("a\nb\nc", "a\nc\nd")!;
  assert.deepEqual(d.map((x) => x.t + x.text), ["samea", "delb", "samec", "addd"]);
  assert.equal(gsFileName('주문/정리 "1"', 3), "주문정리 1 v3.gs");
});
