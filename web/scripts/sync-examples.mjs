// 예제 저장소(jeong-jihyun/google-app-script)를 읽어 웹에서 쓰는 JSON을 만든다.
// 사용: node web/scripts/sync-examples.mjs <예제 저장소 폴더> <출력 폴더: web/public/examples>
// 출력: index.json(목록, 가벼움) + <번호>.json(설명·코드)
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parse } from "acorn";

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error("사용: node sync-examples.mjs <src> <out>"); process.exit(1); }

const SOURCE_REPO = "https://github.com/jeong-jihyun/google-app-script";

function functionsOf(code) {
  try {
    const ast = parse(code, { ecmaVersion: 2022, sourceType: "script" });
    return ast.body.filter((n) => n.type === "FunctionDeclaration" && n.id).map((n) => n.id.name);
  } catch { return null; }
}

function container(code, readme) {
  if (/SpreadsheetApp\.(getActive|getUi)/.test(code)) return "sheet";
  if (/DocumentApp\.(getActive|getUi)/.test(code)) return "doc";
  if (/SlidesApp\.(getActive|getUi)/.test(code)) return "slides";
  if (/FormApp\.(getActive|getUi)/.test(code)) return "form";
  if (/sheets\.new|구글 시트(를|\(| 를)? ?(새로|열고|만듭)/.test(readme)) return "sheet";
  if (/docs\.new|구글 문서(를)? ?(새로|열고|만듭)/.test(readme)) return "doc";
  if (/slides\.new/.test(readme)) return "slides";
  if (/forms\.new/.test(readme)) return "form";
  return "standalone";
}

function kinds(code) {
  const k = [];
  if (/SpreadsheetApp/.test(code)) k.push("시트");
  if (/GmailApp|MailApp/.test(code)) k.push("메일");
  if (/DocumentApp/.test(code)) k.push("문서");
  if (/SlidesApp/.test(code)) k.push("슬라이드");
  if (/FormApp/.test(code)) k.push("폼");
  if (/DriveApp/.test(code)) k.push("드라이브");
  if (/CalendarApp/.test(code)) k.push("캘린더");
  if (/anthropic\.com|generativelanguage\.googleapis|openai\.com/.test(code)) k.push("AI");
  return k.length ? k : ["기타"];
}

function settingsNeeded(code) {
  const get = [...code.matchAll(/getProperty\(\s*['"]([A-Za-z0-9_]+)['"]\s*\)/g)].map((m) => m[1]);
  const set = new Set([...code.matchAll(/setProperty\(\s*['"]([A-Za-z0-9_]+)['"]/g)].map((m) => m[1]));
  const placeholder = new Set([...code.matchAll(/setProperty\(\s*['"]([A-Za-z0-9_]+)['"]\s*,\s*['"][^'"]*여기에/g)].map((m) => m[1]));
  return [...new Set(get)].filter((k) => !set.has(k) || placeholder.has(k));
}

// 예시 글자('여기에…')를 저장하는 함수는 그대로 실행하면 안 되므로 기본 실행 함수에서 뺀다.
function placeholderFns(code) {
  const out = new Set();
  for (const m of code.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/g))
    if (/setProperty\([^)]*여기에/.test(m[2])) out.add(m[1]);
  return out;
}

function entryOf(readme, fns, code) {
  const skip = placeholderFns(code);
  fns = fns.filter((f) => !skip.has(f));
  for (const m of readme.matchAll(/`([A-Za-z_$][\w$]*)`/g)) if (fns.includes(m[1])) return m[1];
  return fns.find((f) => !f.endsWith("_") && !/^(onOpen|onEdit|doGet|doPost|onFormSubmit)$/.test(f)) ?? fns[0] ?? "";
}

const dirs = readdirSync(src).filter((d) => /^\d{3}_/.test(d) && statSync(join(src, d)).isDirectory()).sort();
if (existsSync(out)) rmSync(out, { recursive: true });
mkdirSync(out, { recursive: true });

const index = [];
let skipped = 0;
for (const d of dirs) {
  const codePath = join(src, d, "code.gs"), mdPath = join(src, d, "README.md");
  if (!existsSync(codePath)) { skipped++; continue; }
  const code = readFileSync(codePath, "utf8");
  const readme = existsSync(mdPath) ? readFileSync(mdPath, "utf8") : "";
  const id = d.slice(0, 3);
  const fns = functionsOf(code);
  const title = (readme.match(/^#\s+(.+)$/m)?.[1] ?? d.slice(4).replace(/-/g, " "))
    .replace(/^\d{3}\.\s*/, "").replace(/\s*\((AI|일상).*?\)\s*$/, "").trim();
  const what = readme.split(/^##\s+/m).find((sec) => /^무엇을/.test(sec)) ?? "";
  const summary = what.split("\n").slice(1).map((l) => l.trim()).filter(Boolean).join(" ").slice(0, 160);
  const settings = settingsNeeded(code);
  const item = {
    id, slug: d, title, summary,
    kinds: kinds(code), container: container(code, readme),
    needsKey: settings.some((k) => /KEY|TOKEN|SECRET/.test(k)), settings,
    usesActiveSheet: /getActiveSheet\(\)/.test(code),
    needsSelection: /getActiveRange|getSelection|getActiveCell|getCurrentCell|getCursor/.test(code),
    syntaxOk: fns !== null, functions: fns ?? [], entry: fns ? entryOf(readme, fns, code) : "",
    source: `${SOURCE_REPO}/tree/main/${encodeURIComponent(d)}`,
  };
  index.push(item);
  writeFileSync(join(out, `${id}.json`), JSON.stringify({ ...item, readme, code }));
}

writeFileSync(join(out, "index.json"), JSON.stringify({ source: SOURCE_REPO, count: index.length, items: index }));
console.log(`예제 ${index.length}개 변환, 건너뜀 ${skipped}개, 문법 오류 ${index.filter((i) => !i.syntaxOk).length}개`);
