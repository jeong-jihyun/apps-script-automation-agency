import { test } from "node:test";
import assert from "node:assert/strict";
import { GENERATORS } from "../lib/generators.ts";
import { checkSyntax } from "../lib/syntax.ts";
import { runMock } from "../lib/mockGas.ts";

for (const [id, g] of Object.entries(GENERATORS)) {
  test(`${id}: 기본 설정 코드가 문법 검사를 통과하고 모의 실행에 성공`, () => {
    assert.deepEqual(g.validate(g.defaults), []);
    const code = g.generate(g.defaults);
    assert.match(code, /구글 환경에서 실행해 보지 않은 초안/);
    const c = checkSyntax(code);
    assert.ok(c.ok, c.message);
    const s = g.sample(g.defaults);
    assert.ok(c.functions.includes(s.entry));
    const r = runMock({ code, entry: s.entry, sheets: s.sheets, triggers: s.triggers, event: s.event });
    assert.ok(r.ok, r.error);
  });
}

test("dedupe: 중복 2행 삭제 + 백업 시트 생성", () => {
  const g = GENERATORS.dedupe; const s = g.sample(g.defaults);
  const r = runMock({ code: g.generate(g.defaults), entry: s.entry, sheets: s.sheets });
  assert.equal(r.sheets["고객명단"].length, 4);
  assert.ok(Object.keys(r.sheets).some((k) => k.startsWith("고객명단_백업_")));
});

test("summary_mail: 시험 모드는 메일을 보내지 않고, 끄면 1통", () => {
  const g = GENERATORS.summary_mail; const s = g.sample(g.defaults);
  const r1 = runMock({ code: g.generate(g.defaults), entry: s.entry, sheets: s.sheets });
  assert.equal(r1.mails.length, 0);
  assert.match(r1.logs.join(), /합계: 59,000/);
  const r2 = runMock({ code: g.generate({ ...g.defaults, dryRun: false }), entry: s.entry, sheets: s.sheets });
  assert.equal(r2.mails.length, 1);
  assert.equal(r2.mails[0].to, "me@example.com");
});

test("daily_trigger: 다른 예약은 남기고 같은 함수 예약만 교체", () => {
  const g = GENERATORS.daily_trigger; const s = g.sample(g.defaults);
  const r = runMock({ code: g.generate(g.defaults), entry: s.entry, sheets: s.sheets, triggers: s.triggers });
  assert.deepEqual(r.triggers.map((t) => t.handler).sort(), ["main", "otherJob"]);
});

test("form_to_sheet: 시트를 만들고 응답 1줄 기록", () => {
  const g = GENERATORS.form_to_sheet; const s = g.sample(g.defaults);
  const r = runMock({ code: g.generate(g.defaults), entry: s.entry, sheets: s.sheets, event: s.event });
  assert.equal(r.sheets["접수목록"].length, 2);
  assert.equal(r.sheets["접수목록"][1][1], "홍길동");
});

test("문법 오류는 줄 번호를 알려 준다", () => {
  const c = checkSyntax("function a() {\n  const x = ;\n}");
  assert.equal(c.ok, false);
  assert.equal(c.line, 2);
});

test("모의 실행 오류는 줄 번호와 미지원 기능을 알려 준다", () => {
  const r = runMock({ code: "function f() {\n  const x = 1;\n  SpreadsheetApp.getActiveSpreadsheet().getSheetByName('a').foo();\n}", entry: "f", sheets: { a: [[1]] } });
  assert.equal(r.ok, false);
  assert.match(r.error!, /지원하지 않는 기능.*Sheet\.foo/);
  assert.equal(r.errorLine, 3);
});

test("외부 호출은 막혀 있다", () => {
  const r = runMock({ code: "function f(){ UrlFetchApp.fetch('https://x'); }", entry: "f", sheets: {} });
  assert.equal(r.ok, false);
});

test("위험 코드 경고", () => {
  const c = checkSyntax("function f(){ ScriptApp.getProjectTriggers().forEach(function(t){ ScriptApp.deleteTrigger(t); }); }");
  assert.ok(c.warnings.some((w) => /모든 트리거/.test(w)));
});
