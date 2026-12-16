// 서버 전용: 사용자 구글 토큰으로 시트에 스크립트 프로젝트를 만들고(처음) 코드 파일을 올린다(재등록).
// 재등록 때는 같은 프로젝트의 다른 파일은 그대로 두고, 이 도구가 만든 파일만 바꾼다.
// 실행 URL: 매니페스트에 webapp(접근: 나만, 실행: 배포자)을 넣고 버전을 만든 뒤 배포를 만들거나(처음) 갱신(같은 URL 유지)한다.
import { checkSyntax } from "./syntax.ts";
import { analyzeCode, buildRunner, propertyKeys, runnerPlan, RUNNER_FILE, RUNNER_VERSION } from "./runner.ts";
import { keyHelp } from "./keyGuide.ts";

export const OUR_FILE = "시트자동화도우미";
const API = "https://script.googleapis.com/v1/projects";
const BASE_MANIFEST = { timeZone: "Asia/Seoul", exceptionLogging: "STACKDRIVER", runtimeVersion: "V8" };
const WEBAPP = { access: "MYSELF", executeAs: "USER_DEPLOYING" };

type GFile = { name: string; type: string; source: string };
export type RegisterInput = {
  token: string; sheetId: string; title: string; code: string;
  scriptId?: string; deploymentId?: string; entry: string; web: boolean; menu: boolean;
  kind: "sheet" | "doc" | "slides" | "form" | "standalone";
};
export type RegisterResult = {
  scriptId: string; editorUrl: string; created: boolean;
  deploymentId?: string; webAppUrl?: string; menu: boolean; notes: string[]; runnerVersion: number;
};

export class RegisterError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const ID = /^[a-zA-Z0-9_-]{20,}$/;
const IDENT = /^[A-Za-z_$][\w$]*$/;

function koMessage(status: number, msg: string) {
  if (/has not enabled the Apps Script API/i.test(msg)) return "내 구글 계정의 Apps Script API 설정이 꺼져 있습니다. 「설정 열기」에서 「Google Apps Script API」를 사용으로 바꿔 주세요.";
  if (/insufficient.*scope|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(msg)) return "실행 URL을 만들 권한이 없습니다. 설정 화면에서 「권한 다시 허용하기」를 눌러 주세요.";
  if (status === 404) return "시트 또는 스크립트를 찾을 수 없습니다. 시트 주소와 접근 권한을 확인하세요.";
  if (status === 403) return "이 시트에 스크립트를 넣을 권한이 없습니다. 내가 편집할 수 있는 시트인지 확인하세요.";
  if (status === 401) return "구글 로그인이 만료되었습니다. 다시 로그인해 주세요.";
  return msg || `구글 요청 실패 (${status})`;
}

const KINDS = ["sheet", "doc", "slides", "form", "standalone"] as const;

export function validateInput(b: Record<string, unknown>): RegisterInput {
  const kind = (KINDS as readonly string[]).includes(String(b.kind ?? "sheet")) ? (String(b.kind ?? "sheet") as RegisterInput["kind"]) : null;
  if (!kind) throw new RegisterError(400, "등록할 곳 종류가 올바르지 않습니다.");
  if (kind === "standalone" ? b.sheetId !== "standalone" : (typeof b.sheetId !== "string" || !ID.test(b.sheetId))) throw new RegisterError(400, "파일 주소가 올바르지 않습니다.");
  for (const k of ["scriptId", "deploymentId"] as const)
    if (b[k] !== undefined && b[k] !== null && (typeof b[k] !== "string" || !ID.test(b[k] as string))) throw new RegisterError(400, "스크립트 정보가 올바르지 않습니다.");
  if (typeof b.code !== "string" || !b.code.trim() || b.code.length > 200_000) throw new RegisterError(400, "코드가 비었거나 너무 깁니다.");
  const c = checkSyntax(b.code);
  if (!c.ok) throw new RegisterError(400, `구문 오류가 있어 등록하지 않았습니다 (${c.line ?? "?"}번째 줄: ${c.message}).`);
  const entry = String(b.entry ?? "");
  if (!IDENT.test(entry) || !c.functions.includes(entry)) throw new RegisterError(400, "실행할 함수를 코드에서 찾을 수 없습니다.");
  const title = String(b.title ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80) || "시트 자동화 도우미";
  return {
    token: String(b.token ?? ""), sheetId: b.sheetId as string, title, code: b.code, kind,
    scriptId: (b.scriptId as string) || undefined, deploymentId: (b.deploymentId as string) || undefined,
    entry, web: b.web !== false, menu: b.menu !== false,
  };
}

export async function registerScript(inp: RegisterInput, f: typeof fetch = fetch): Promise<RegisterResult> {
  const call = async <T>(url: string, init: RequestInit = {}): Promise<T> => {
    const r = await f(url, { ...init, headers: { Authorization: `Bearer ${inp.token}`, "Content-Type": "application/json" }, cache: "no-store" });
    const body = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; status?: string } };
    if (!r.ok) throw new RegisterError(r.status === 401 ? 401 : 502, koMessage(r.status, `${body.error?.message ?? ""} ${body.error?.status ?? ""}`.trim()));
    return body;
  };

  let scriptId = inp.scriptId;
  let created = false;
  let files: GFile[] = [];

  if (scriptId) {
    const meta = await call<{ parentId?: string }>(`${API}/${scriptId}`);
    const want = inp.kind === "standalone" ? undefined : inp.sheetId;
    if ((meta.parentId ?? undefined) !== want && !(meta.parentId === undefined && want === undefined)) {
      if (meta.parentId && meta.parentId !== want) throw new RegisterError(400, "이 스크립트는 다른 파일에 연결되어 있습니다.");
      if (!meta.parentId && want) throw new RegisterError(400, "이 스크립트는 파일에 연결되지 않은 단독 스크립트입니다.");
    }
    files = (await call<{ files?: GFile[] }>(`${API}/${scriptId}/content`)).files ?? [];
  } else {
    const body = inp.kind === "standalone" ? { title: inp.title } : { title: inp.title, parentId: inp.sheetId };
    scriptId = (await call<{ scriptId: string }>(API, { method: "POST", body: JSON.stringify(body) })).scriptId;
    created = true;
  }

  // 사용자 코드(다른 파일 포함)에 doGet/onOpen이 이미 있으면 실행 도우미에서 그 기능을 뺀다.
  const others = files.filter((x) => ![OUR_FILE, RUNNER_FILE, "appsscript"].includes(x.name));
  const userFns = [inp.code, ...others.filter((x) => x.type === "SERVER_JS").map((x) => x.source)]
    .flatMap((src) => { const c = checkSyntax(src); return c.ok ? c.functions : []; });
  const plan = runnerPlan(userFns, { web: inp.web, menu: inp.menu && inp.kind !== "standalone" });

  let manifest: Record<string, unknown> = { ...BASE_MANIFEST };
  const old = files.find((x) => x.name === "appsscript");
  if (old) { try { manifest = JSON.parse(old.source); } catch { /* 깨진 매니페스트는 기본값으로 */ } }
  if (plan.web) manifest.webapp = WEBAPP;

  const next: GFile[] = [
    { name: "appsscript", type: "JSON", source: JSON.stringify(manifest, null, 2) },
    ...others,
    { name: OUR_FILE, type: "SERVER_JS", source: inp.code },
  ];
  if (plan.web || plan.menu) next.push({ name: RUNNER_FILE, type: "SERVER_JS", source: buildRunner({ entry: inp.entry, web: plan.web, menu: plan.menu, ui: inp.kind, needsSheet: /SpreadsheetApp\.getActive/.test(inp.code), ...propertyKeys(inp.code), info: analyzeCode(inp.code, inp.entry), keyHelp: Object.fromEntries(propertyKeys(inp.code).keys.map((k) => [k, keyHelp(k)])) }) });
  await call(`${API}/${scriptId}/content`, { method: "PUT", body: JSON.stringify({ files: next }) });

  let deploymentId = inp.deploymentId;
  let webAppUrl: string | undefined;
  if (plan.web) {
    const ver = await call<{ versionNumber: number }>(`${API}/${scriptId}/versions`, {
      method: "POST", body: JSON.stringify({ description: `시트 자동화 도우미 ${new Date().toISOString()}` }),
    });
    const config = { versionNumber: ver.versionNumber, manifestFileName: "appsscript", description: "시트 자동화 도우미 실행 URL(나만)" };
    type Dep = { deploymentId: string; entryPoints?: { entryPointType: string; webApp?: { url?: string } }[] };
    const dep: Dep = deploymentId
      ? await call<Dep>(`${API}/${scriptId}/deployments/${deploymentId}`, { method: "PUT", body: JSON.stringify({ deploymentConfig: config }) })
      : await call<Dep>(`${API}/${scriptId}/deployments`, { method: "POST", body: JSON.stringify(config) });
    deploymentId = dep.deploymentId;
    webAppUrl = dep.entryPoints?.find((e) => e.entryPointType === "WEB_APP")?.webApp?.url
      ?? `https://script.google.com/macros/s/${deploymentId}/exec`;
  }

  return { scriptId: scriptId!, editorUrl: `https://script.google.com/d/${scriptId}/edit`, created, deploymentId, webAppUrl, menu: plan.menu, notes: plan.notes, runnerVersion: RUNNER_VERSION };
}
