// 서버 전용: 사용자 구글 토큰으로 시트에 스크립트 프로젝트를 만들고(처음) 코드 파일을 올린다(재등록).
// 재등록 때는 같은 프로젝트의 다른 파일은 그대로 두고, 이 도구가 만든 파일만 바꾼다.
import { checkSyntax } from "./syntax.ts";

export const OUR_FILE = "시트자동화도우미";
const API = "https://script.googleapis.com/v1/projects";
const MANIFEST = JSON.stringify({ timeZone: "Asia/Seoul", exceptionLogging: "STACKDRIVER", runtimeVersion: "V8" }, null, 2);

type GFile = { name: string; type: string; source: string };
export type RegisterInput = { token: string; sheetId: string; title: string; code: string; scriptId?: string };
export type RegisterResult = { scriptId: string; editorUrl: string; created: boolean };

export class RegisterError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const ID = /^[a-zA-Z0-9_-]{20,}$/;

function koMessage(status: number, msg: string) {
  if (/has not enabled the Apps Script API/i.test(msg)) return "내 구글 계정의 Apps Script API 설정이 꺼져 있습니다. 「설정 열기」에서 「Google Apps Script API」를 사용으로 바꿔 주세요.";
  if (status === 404) return "시트 또는 스크립트를 찾을 수 없습니다. 시트 주소와 접근 권한을 확인하세요.";
  if (status === 403) return "이 시트에 스크립트를 넣을 권한이 없습니다. 내가 편집할 수 있는 시트인지 확인하세요.";
  if (status === 401) return "구글 로그인이 만료되었습니다. 다시 로그인해 주세요.";
  return msg || `구글 요청 실패 (${status})`;
}

export function validateInput(b: Partial<RegisterInput>): RegisterInput {
  if (typeof b.sheetId !== "string" || !ID.test(b.sheetId)) throw new RegisterError(400, "시트 주소가 올바르지 않습니다.");
  if (b.scriptId !== undefined && (typeof b.scriptId !== "string" || !ID.test(b.scriptId))) throw new RegisterError(400, "스크립트 ID가 올바르지 않습니다.");
  if (typeof b.code !== "string" || !b.code.trim() || b.code.length > 200_000) throw new RegisterError(400, "코드가 비었거나 너무 깁니다.");
  const c = checkSyntax(b.code);
  if (!c.ok) throw new RegisterError(400, `구문 오류가 있어 등록하지 않았습니다 (${c.line ?? "?"}번째 줄: ${c.message}).`);
  const title = String(b.title ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80) || "시트 자동화 도우미";
  return { token: String(b.token ?? ""), sheetId: b.sheetId, title, code: b.code, scriptId: b.scriptId };
}

export async function registerScript(inp: RegisterInput, f: typeof fetch = fetch): Promise<RegisterResult> {
  const call = async <T>(url: string, init: RequestInit = {}): Promise<T> => {
    const r = await f(url, { ...init, headers: { Authorization: `Bearer ${inp.token}`, "Content-Type": "application/json" }, cache: "no-store" });
    const body = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
    if (!r.ok) throw new RegisterError(r.status === 401 ? 401 : 502, koMessage(r.status, body.error?.message ?? ""));
    return body;
  };

  let scriptId = inp.scriptId;
  let created = false;
  let files: GFile[] = [];

  if (scriptId) {
    const cur = await call<{ files?: GFile[] }>(`${API}/${scriptId}/content`);
    files = cur.files ?? [];
    // 다른 시트의 프로젝트에 잘못 올리는 것을 막는다.
    const meta = await call<{ parentId?: string }>(`${API}/${scriptId}`);
    if (meta.parentId && meta.parentId !== inp.sheetId) throw new RegisterError(400, "이 스크립트는 다른 시트에 연결되어 있습니다.");
  } else {
    const p = await call<{ scriptId: string }>(API, { method: "POST", body: JSON.stringify({ title: inp.title, parentId: inp.sheetId }) });
    scriptId = p.scriptId;
    created = true;
  }

  const others = files.filter((x) => x.name !== OUR_FILE && x.name !== "appsscript");
  const manifest = files.find((x) => x.name === "appsscript") ?? { name: "appsscript", type: "JSON", source: MANIFEST };
  const next: GFile[] = [manifest, ...others, { name: OUR_FILE, type: "SERVER_JS", source: inp.code }];
  await call(`${API}/${scriptId}/content`, { method: "PUT", body: JSON.stringify({ files: next }) });

  return { scriptId: scriptId!, editorUrl: `https://script.google.com/d/${scriptId}/edit`, created };
}
