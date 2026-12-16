// 내 스크립트 보관: 드라이브에 목록(scripts.json) + 스크립트별 파일(script-<id>.json, 버전 기록 포함).
import type { JsonStore } from "./driveStore";

export const INDEX_FILE = "scripts.json";
export const MAX_VERSIONS = 50; // 버전이 이보다 많으면 가장 오래된 것부터 지운다
export const MAX_CODE = 200_000; // 한 버전 코드 최대 글자 수

export type Version = { v: number; savedAt: string; note: string; code: string };
export type Registration = {
  sheetId: string; sheetName: string; scriptId: string; registeredAt: string; version: number;
  entry?: string; deploymentId?: string; webAppUrl?: string; menu?: boolean;
  /** 붙인 곳 종류(없으면 시트). 단독 스크립트는 sheetId = "standalone" */
  kind?: "sheet" | "doc" | "slides" | "form" | "standalone";
  /** 등록할 때 넣은 실행 도우미 판 번호(없으면 예전 판) */
  runnerVersion?: number;
};
export type ScriptDoc = {
  id: string;
  name: string;
  taskId: string; // 작업 종류 id, 가져온 파일은 "custom"
  config: Record<string, unknown> | null;
  versions: Version[];
  registrations: Registration[]; // 5단계에서 채움
  createdAt: string;
  updatedAt: string;
};
export type IndexItem = { id: string; name: string; taskId: string; latest: number; versions: number; updatedAt: string; registered: number };
type Index = { version: 1; items: IndexItem[] };

const fileOf = (id: string) => `script-${id}.json`;
const nowIso = () => new Date().toISOString();
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function cleanName(n: string) {
  const t = n.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60);
  if (!t) throw new Error("이름을 적어 주세요.");
  return t;
}
function checkCode(code: string) {
  if (!code.trim()) throw new Error("빈 코드는 저장할 수 없습니다.");
  if (code.length > MAX_CODE) throw new Error(`코드가 너무 깁니다(최대 ${MAX_CODE.toLocaleString()}자).`);
}
const toItem = (d: ScriptDoc): IndexItem => ({
  id: d.id, name: d.name, taskId: d.taskId, latest: d.versions.at(-1)?.v ?? 0,
  versions: d.versions.length, updatedAt: d.updatedAt, registered: d.registrations.length,
});

export class ScriptStore {
  private s: JsonStore;
  constructor(s: JsonStore) { this.s = s; }

  async list(): Promise<IndexItem[]> {
    const idx = await this.s.readJson<Index>(INDEX_FILE, { version: 1, items: [] });
    return [...idx.items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string): Promise<ScriptDoc | null> {
    if (!/^[a-z0-9]{6,20}$/.test(id)) return null;
    return this.s.readJson<ScriptDoc | null>(fileOf(id), null);
  }

  private async putIndex(doc: ScriptDoc | null, removeId?: string) {
    const idx = await this.s.readJson<Index>(INDEX_FILE, { version: 1, items: [] });
    let items = idx.items.filter((i) => i.id !== (doc?.id ?? removeId));
    if (doc) items = [toItem(doc), ...items];
    await this.s.writeJson(INDEX_FILE, { version: 1, items });
  }

  async create(p: { name: string; taskId: string; config: Record<string, unknown> | null; code: string; note?: string }): Promise<ScriptDoc> {
    checkCode(p.code);
    const t = nowIso();
    const doc: ScriptDoc = {
      id: newId(), name: cleanName(p.name), taskId: p.taskId || "custom", config: p.config,
      versions: [{ v: 1, savedAt: t, note: p.note?.slice(0, 100) || "처음 저장", code: p.code }],
      registrations: [], createdAt: t, updatedAt: t,
    };
    await this.s.writeJson(fileOf(doc.id), doc);
    await this.putIndex(doc);
    return doc;
  }

  /** 새 버전으로 저장. 바로 앞 버전과 내용이 같으면 저장하지 않는다. */
  async saveVersion(id: string, code: string, note = ""): Promise<{ doc: ScriptDoc; saved: boolean }> {
    checkCode(code);
    const doc = await this.get(id);
    if (!doc) throw new Error("스크립트를 찾을 수 없습니다.");
    const last = doc.versions.at(-1);
    if (last && last.code === code) return { doc, saved: false };
    const v = (last?.v ?? 0) + 1;
    doc.versions.push({ v, savedAt: nowIso(), note: note.slice(0, 100), code });
    if (doc.versions.length > MAX_VERSIONS) doc.versions = doc.versions.slice(-MAX_VERSIONS);
    doc.updatedAt = nowIso();
    await this.s.writeJson(fileOf(id), doc);
    await this.putIndex(doc);
    return { doc, saved: true };
  }

  /** 예전 버전 내용을 새 버전으로 다시 저장(기록은 지우지 않음). */
  async restore(id: string, v: number) {
    const doc = await this.get(id);
    const old = doc?.versions.find((x) => x.v === v);
    if (!doc || !old) throw new Error("되돌릴 버전을 찾을 수 없습니다.");
    return this.saveVersion(id, old.code, `${v}번 버전으로 되돌림`);
  }

  async rename(id: string, name: string) {
    const doc = await this.get(id);
    if (!doc) throw new Error("스크립트를 찾을 수 없습니다.");
    doc.name = cleanName(name);
    doc.updatedAt = nowIso();
    await this.s.writeJson(fileOf(id), doc);
    await this.putIndex(doc);
    return doc;
  }

  /** 5단계: 시트에 등록한 기록을 남긴다(같은 시트는 최신 기록으로 교체). */
  async addRegistration(id: string, r: Registration) {
    const doc = await this.get(id);
    if (!doc) throw new Error("스크립트를 찾을 수 없습니다.");
    doc.registrations = [r, ...doc.registrations.filter((x) => x.sheetId !== r.sheetId)];
    doc.updatedAt = nowIso();
    await this.s.writeJson(fileOf(id), doc);
    await this.putIndex(doc);
    return doc;
  }

  async remove(id: string) {
    if (!/^[a-z0-9]{6,20}$/.test(id)) return;
    await this.s.remove(fileOf(id));
    await this.putIndex(null, id);
  }
}

/** 줄 단위 비교(LCS). 너무 긴 코드는 비교를 생략한다. */
export type DiffLine = { t: "same" | "add" | "del"; text: string };
export function diffLines(a: string, b: string): DiffLine[] | null {
  const x = a.split("\n"), y = b.split("\n");
  if (x.length * y.length > 4_000_000) return null;
  const n = x.length, m = y.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { out.push({ t: "same", text: x[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: "del", text: x[i++] });
    else out.push({ t: "add", text: y[j++] });
  }
  while (i < n) out.push({ t: "del", text: x[i++] });
  while (j < m) out.push({ t: "add", text: y[j++] });
  return out;
}

/** .gs 내보내기용 파일 이름(한글 유지, 쓸 수 없는 글자 제거). */
export const gsFileName = (name: string, v: number) => `${name.replace(/[\\/:*?"<>|#&'%]/g, "").replace(/\s+/g, " ").trim() || "script"} v${v}.gs`;
