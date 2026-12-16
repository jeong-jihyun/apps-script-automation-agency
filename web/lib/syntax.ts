// 문법 검사: acorn으로 코드를 읽어 오류 위치와 함수 목록을 돌려준다(실행하지 않음).
import { parse } from "acorn";

export type CheckResult = {
  ok: boolean;
  message?: string;
  line?: number;
  column?: number;
  functions: string[];
  warnings: string[];
};

const KO: [RegExp, string][] = [
  [/^Unexpected token/, "예상하지 못한 기호가 있습니다"],
  [/^Unterminated string constant/, "따옴표가 닫히지 않았습니다"],
  [/^Unterminated template/, "` 따옴표가 닫히지 않았습니다"],
  [/^Unexpected character/, "쓸 수 없는 글자가 있습니다"],
  [/^Identifier '(.+)' has already been declared/, "같은 이름이 두 번 선언되었습니다: $1"],
  [/^Assigning to rvalue/, "값을 넣을 수 없는 곳에 대입했습니다"],
  [/^'return' outside of function/, "함수 밖에서 return을 썼습니다"],
];

function toKorean(msg: string) {
  const base = msg.replace(/\s*\(\d+:\d+\)$/, "");
  for (const [re, ko] of KO) if (re.test(base)) return base.replace(re, ko);
  return base;
}

type Node = { type: string; id?: { name: string }; body?: unknown; declarations?: { id: { name: string }; init?: { type: string } }[] };

export function checkSyntax(code: string): CheckResult {
  const warnings: string[] = [];
  try {
    const ast = parse(code, { ecmaVersion: 2020, sourceType: "script", locations: true }) as unknown as { body: Node[] };
    const functions: string[] = [];
    for (const n of ast.body) {
      if (n.type === "FunctionDeclaration" && n.id) functions.push(n.id.name);
      if (n.type === "VariableDeclaration")
        for (const d of n.declarations ?? []) if (d.init && /Function/.test(d.init.type)) functions.push(d.id.name);
    }
    if (functions.length === 0) warnings.push("실행할 수 있는 함수가 없습니다. 앱스 스크립트는 함수 단위로 실행합니다.");
    if (/ScriptApp\.getProjectTriggers\(\)[\s\S]{0,80}deleteTrigger\(/.test(code) && !/getHandlerFunction\(\)/.test(code))
      warnings.push("모든 트리거를 지우는 코드가 있습니다. 다른 자동 실행까지 사라질 수 있습니다.");
    if (/MailApp\.sendEmail|GmailApp\.sendEmail/.test(code) && !/DRY_RUN/.test(code))
      warnings.push("메일을 바로 보내는 코드입니다. 받는 사람과 한도를 확인하세요.");
    if (/UrlFetchApp\./.test(code)) warnings.push("외부 인터넷 주소로 데이터를 보내거나 받는 코드(UrlFetchApp)가 있습니다. 어디로 보내는지 꼭 확인하세요.");
    if (/GmailApp\./.test(code)) warnings.push("내 Gmail을 읽거나 보내는 코드(GmailApp)가 있습니다.");
    if (/DriveApp\./.test(code)) warnings.push("내 드라이브 파일에 접근하는 코드(DriveApp)가 있습니다.");
    if (/\beval\s*\(|new\s+Function\s*\(/.test(code)) warnings.push("글자를 코드로 바꿔 실행하는 부분(eval)이 있습니다. 남이 준 코드라면 등록하지 마세요.");
    if (/\.clear(Contents)?\(\)/.test(code)) warnings.push("시트 내용을 지우는 코드가 있습니다. 사본에서 먼저 시험하세요.");
    return { ok: true, functions, warnings };
  } catch (e) {
    const err = e as Error & { loc?: { line: number; column: number } };
    return { ok: false, message: toKorean(err.message), line: err.loc?.line, column: err.loc ? err.loc.column + 1 : undefined, functions: [], warnings };
  }
}
