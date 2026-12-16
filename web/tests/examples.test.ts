import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { checkSyntax } from "../lib/syntax.ts";
import { parseTargetUrl } from "../lib/google.ts";

const idx = JSON.parse(readFileSync(new URL("../public/examples/index.json", import.meta.url), "utf8"));

test("예제 목록: 개수·파일·필수 항목", () => {
  assert.ok(idx.count >= 150);
  const files = readdirSync(new URL("../public/examples/", import.meta.url)).filter((f: string) => /^\d{3}\.json$/.test(f));
  assert.equal(files.length, idx.count);
  for (const i of idx.items) {
    assert.match(i.id, /^\d{3}$/); assert.ok(i.title); assert.ok(i.entry, `${i.id} 실행 함수 없음`);
    assert.ok(["sheet", "doc", "slides", "form", "standalone"].includes(i.container));
  }
});

test("예제 코드 전부 구문 검사 통과, 실행 함수가 코드에 있음", () => {
  for (const i of idx.items) {
    const d = JSON.parse(readFileSync(new URL(`../public/examples/${i.id}.json`, import.meta.url), "utf8"));
    const c = checkSyntax(d.code);
    assert.ok(c.ok, `${i.id}: ${c.message}`);
    assert.ok(c.functions.includes(i.entry), `${i.id}: ${i.entry}`);
  }
});

test("등록 주소 종류 읽기", () => {
  const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
  assert.deepEqual(parseTargetUrl(`https://docs.google.com/document/d/${id}/edit`), { kind: "doc", id });
  assert.deepEqual(parseTargetUrl(`https://docs.google.com/presentation/d/${id}/edit`), { kind: "slides", id });
  assert.deepEqual(parseTargetUrl(`https://docs.google.com/forms/d/${id}/edit`), { kind: "form", id });
  assert.deepEqual(parseTargetUrl(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`), { kind: "sheet", id });
  assert.equal(parseTargetUrl("아무 글자"), null);
});
