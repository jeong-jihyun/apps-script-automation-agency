// 내 구글 드라이브의 '시트 자동화 도우미' 폴더에 JSON 파일로 보관한다(drive.file: 이 앱이 만든 파일만 접근).
export const FOLDER_NAME = "시트 자동화 도우미";
const DRIVE = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

type Api = <T = unknown>(url: string, init?: RequestInit, raw?: boolean) => Promise<T>;
type FileRef = { id: string; name: string; webViewLink?: string; modifiedTime?: string };

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

/** 스크립트 보관 로직이 쓰는 최소 기능(시험에서 가짜로 바꿀 수 있게). */
export interface JsonStore {
  readJson<T>(name: string, fallback: T): Promise<T>;
  writeJson(name: string, data: unknown): Promise<void>;
  remove(name: string): Promise<void>;
}

export class DriveStore implements JsonStore {
  private folder: FileRef | null = null;
  private ids = new Map<string, string>();
  private api: Api;
  constructor(api: Api) { this.api = api; }

  async ensureFolder(): Promise<FileRef> {
    if (this.folder) return this.folder;
    const q = `name='${esc(FOLDER_NAME)}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    const r = await this.api<{ files: FileRef[] }>(`${DRIVE}?q=${encodeURIComponent(q)}&fields=files(id,name,webViewLink)&spaces=drive`);
    this.folder = r.files[0] ?? (await this.api<FileRef>(`${DRIVE}?fields=id,name,webViewLink`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
    }));
    return this.folder;
  }

  private async findId(name: string): Promise<string | null> {
    if (this.ids.has(name)) return this.ids.get(name)!;
    const f = await this.ensureFolder();
    const q = `name='${esc(name)}' and '${f.id}' in parents and trashed=false`;
    const r = await this.api<{ files: FileRef[] }>(`${DRIVE}?q=${encodeURIComponent(q)}&fields=files(id,name)&spaces=drive`);
    const id = r.files[0]?.id ?? null;
    if (id) this.ids.set(name, id);
    return id;
  }

  async readJson<T>(name: string, fallback: T): Promise<T> {
    const id = await this.findId(name);
    if (!id) return fallback;
    const text = await this.api<string>(`${DRIVE}/${id}?alt=media`, {}, true);
    try { return JSON.parse(text) as T; } catch { throw new Error(`드라이브의 ${name} 파일 내용이 손상되었습니다.`); }
  }

  /** 「시트 자동화 도우미」 폴더에 빈 구글 시트·문서·슬라이드·설문지를 새로 만든다(등록할 곳 자동 생성). */
  async createGoogleFile(kind: "sheet" | "doc" | "slides" | "form", name: string): Promise<{ id: string; name: string }> {
    const MIME = { sheet: "spreadsheet", doc: "document", slides: "presentation", form: "form" } as const;
    const f = await this.ensureFolder();
    return this.api<{ id: string; name: string }>(`${DRIVE}?fields=id,name`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.slice(0, 100), mimeType: `application/vnd.google-apps.${MIME[kind]}`, parents: [f.id] }),
    });
  }

  /** 파일을 드라이브 휴지통으로 보낸다(30일 안에 드라이브에서 되살릴 수 있음). */
  async remove(name: string): Promise<void> {
    const id = await this.findId(name);
    if (!id) return;
    await this.api(`${DRIVE}/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trashed: true }) });
    this.ids.delete(name);
  }

  async writeJson(name: string, data: unknown): Promise<void> {
    const body = JSON.stringify(data, null, 2);
    const id = await this.findId(name);
    if (id) {
      await this.api(`${UPLOAD}/${id}?uploadType=media`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body });
      return;
    }
    const f = await this.ensureFolder();
    const boundary = "gasb" + Math.random().toString(36).slice(2);
    const multipart =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
      JSON.stringify({ name, parents: [f.id], mimeType: "application/json" }) +
      `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
    const r = await this.api<FileRef>(`${UPLOAD}?uploadType=multipart&fields=id`, {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body: multipart,
    });
    this.ids.set(name, r.id);
  }
}

// 설정 파일(settings.json) 형식
export type SavedSheet = { name: string; id: string; url: string };
export type Settings = { version: 1; account: string; clientId: string; sheets: SavedSheet[]; updatedAt: string };
export const emptySettings = (): Settings => ({ version: 1, account: "", clientId: "", sheets: [], updatedAt: "" });
export const SETTINGS_FILE = "settings.json";
