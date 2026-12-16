// 구글 로그인(Google Identity Services 토큰 방식)과 API 호출 도우미. 토큰은 이 탭(sessionStorage)에만 둔다.
export const SCOPES = [
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/drive.file", // 이 앱이 만든 파일만 접근
  "https://www.googleapis.com/auth/script.projects", // 스크립트 등록(5단계)
  "https://www.googleapis.com/auth/script.deployments", // 나만 여는 실행 URL 배포
];

const CID_KEY = "gas.clientId";
const TOKEN_KEY = "gas.token";

// 클라이언트 ID는 Vercel 환경변수를 쓰지 않고 설정 화면에서 관리한다(사용자 결정 2026-12-16).
// 로그인 전에 필요하므로 이 브라우저에 저장하고, 로그인 후 드라이브 settings.json에도 기록한다.
export type ClientIdInfo = { value: string; source: "local" | "none" };

export function getClientId(): ClientIdInfo {
  let local = "";
  try { local = localStorage.getItem(CID_KEY) ?? ""; } catch { /* 저장소 사용 불가 */ }
  return local ? { value: local, source: "local" } : { value: "", source: "none" };
}
export function setLocalClientId(v: string) {
  try { v ? localStorage.setItem(CID_KEY, v.trim()) : localStorage.removeItem(CID_KEY); } catch { /* 무시 */ }
}
export const isValidClientId = (v: string) => /^[\w-]+\.apps\.googleusercontent\.com$/.test(v.trim());

export type Token = { access: string; exp: number; scope: string };

export function loadToken(): Token | null {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? "null") as Token | null;
    return t && t.exp > Date.now() + 60_000 ? t : null;
  } catch { return null; }
}
export function saveToken(t: Token | null) {
  try { t ? sessionStorage.setItem(TOKEN_KEY, JSON.stringify(t)) : sessionStorage.removeItem(TOKEN_KEY); } catch { /* 무시 */ }
}

type TokenResponse = { access_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string };
type GIS = {
  accounts: { oauth2: {
    initTokenClient: (c: { client_id: string; scope: string; prompt?: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string; message?: string }) => void }) => { requestAccessToken: (o?: { prompt?: string }) => void };
    revoke: (token: string, cb?: () => void) => void;
  } };
};
declare global { interface Window { google?: GIS } }

let gisPromise: Promise<GIS> | null = null;
function loadGis(): Promise<GIS> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google);
  gisPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => (window.google ? resolve(window.google) : reject(new Error("구글 로그인 도구를 불러오지 못했습니다.")));
    s.onerror = () => { gisPromise = null; reject(new Error("구글 로그인 도구를 불러오지 못했습니다. 인터넷 연결이나 광고 차단 프로그램을 확인하세요.")); };
    document.head.appendChild(s);
  });
  return gisPromise;
}

export async function signIn(clientId: string, consent = false): Promise<Token> {
  const g = await loadGis();
  return new Promise((resolve, reject) => {
    const client = g.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES.join(" "),
      callback: (r) => {
        if (!r.access_token) return reject(new Error(r.error_description || r.error || "로그인하지 못했습니다."));
        const t = { access: r.access_token, exp: Date.now() + (r.expires_in ?? 3600) * 1000, scope: r.scope ?? "" };
        saveToken(t);
        resolve(t);
      },
      error_callback: (e) => reject(new Error(e.type === "popup_closed" ? "로그인 창이 닫혔습니다." : e.type === "popup_failed_to_open" ? "팝업이 막혀 있습니다. 이 사이트의 팝업을 허용해 주세요." : e.message || "로그인하지 못했습니다.")),
    });
    client.requestAccessToken({ prompt: consent ? "consent" : "" });
  });
}

export async function signOut(t: Token | null) {
  saveToken(null);
  if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t.access);
}

export const missingScopes = (t: Token) => SCOPES.filter((s) => !t.scope.split(" ").includes(s));

export class GoogleError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** 토큰을 붙여 구글 API를 부르고, 오류는 한국어로 바꿔 던진다. */
export function makeApi(token: string, f: Fetcher = (u, i) => fetch(u, i)) {
  return async function api<T = unknown>(url: string, init: RequestInit = {}, raw = false): Promise<T> {
    const res = await f(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
    if (!res.ok) {
      let msg = "";
      try { msg = ((await res.json()) as { error?: { message?: string } }).error?.message ?? ""; } catch { /* 본문 없음 */ }
      if (res.status === 401) throw new GoogleError(401, "로그인이 만료되었습니다. 다시 로그인해 주세요.");
      throw new GoogleError(res.status, msg || `구글 요청 실패 (${res.status})`);
    }
    if (raw) return (await res.text()) as T;
    return (res.status === 204 ? null : await res.json()) as T;
  };
}

export type ApiStatus = "on" | "maybe" | "user-off" | "project-off" | "unknown";

/** 사용자의 'Google Apps Script API' 설정이 켜져 있는지 점검(가짜 ID로 조회해 오류 문구를 본다). */
export async function checkScriptApi(api: ReturnType<typeof makeApi>): Promise<{ status: ApiStatus; detail: string }> {
  try {
    await api("https://script.googleapis.com/v1/projects/0000000000000000000000000000000000000000000000000000000");
    return { status: "maybe", detail: "" };
  } catch (e) {
    const err = e as GoogleError;
    if (/has not enabled the Apps Script API/i.test(err.message)) return { status: "user-off", detail: err.message };
    if (/(has not been used|is disabled|SERVICE_DISABLED)/i.test(err.message)) return { status: "project-off", detail: err.message };
    // 구글은 없는 프로젝트를 물으면 사용자 설정이 꺼져 있어도 404를 줄 수 있어 '켜짐'으로 단정하지 않는다.
    if (err.status === 404 || err.status === 400 || (err.status === 403 && /permission/i.test(err.message))) return { status: "maybe", detail: "" };
    if (err.status === 401) throw err;
    return { status: "unknown", detail: err.message };
  }
}

export const sheetIdFromUrl = (u: string) => /\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/.exec(u)?.[1] ?? (/^[a-zA-Z0-9_-]{30,}$/.test(u.trim()) ? u.trim() : null);

export type TargetKind = "sheet" | "doc" | "slides" | "form" | "standalone";
const KIND_BY_PATH: Record<string, TargetKind> = { spreadsheets: "sheet", document: "doc", presentation: "slides", forms: "form" };
export const KIND_LABEL: Record<TargetKind, string> = { sheet: "시트", doc: "문서", slides: "슬라이드", form: "설문지", standalone: "단독 스크립트" };
/** 구글 시트·문서·슬라이드·설문지 주소에서 종류와 ID를 읽는다(설문지 응답 주소 /e/ 는 편집 주소가 아니라 거부). */
export function parseTargetUrl(u: string): { kind: TargetKind; id: string } | null {
  const m = /docs\.google\.com\/(spreadsheets|document|presentation|forms)\/d\/([a-zA-Z0-9_-]{20,})/.exec(u);
  if (m) return { kind: KIND_BY_PATH[m[1]], id: m[2] };
  const id = sheetIdFromUrl(u);
  return id ? { kind: "sheet", id } : null;
}
export function openFileUrl(kind: TargetKind | undefined, id: string) {
  switch (kind ?? "sheet") {
    case "doc": return `https://docs.google.com/document/d/${id}/edit`;
    case "slides": return `https://docs.google.com/presentation/d/${id}/edit`;
    case "form": return `https://docs.google.com/forms/d/${id}/edit`;
    case "standalone": return "";
    default: return `https://docs.google.com/spreadsheets/d/${id}/edit`;
  }
}
