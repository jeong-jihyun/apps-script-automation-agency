"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ScriptStore, type IndexItem } from "@/lib/scriptStore";
import { useAuth } from "./AuthProvider";
import { checkScriptApi, getClientId, isValidClientId, missingScopes, setLocalClientId, sheetIdFromUrl, type ApiStatus, type ClientIdInfo } from "@/lib/google";
import { emptySettings, SETTINGS_FILE, type Settings } from "@/lib/driveStore";

const mask = (v: string) => (v.length > 24 ? v.slice(0, 10) + "…" + v.slice(-28) : v);
const SRC: Record<ClientIdInfo["source"], string> = { local: "이 브라우저 (로그인 후 드라이브 설정 파일에도 기록)", none: "없음 — 아래에 넣어 주세요" };

function ClientIdPanel() {
  const [info, setInfo] = useState<ClientIdInfo>({ value: "", source: "none" });
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => setInfo(getClientId()), []);
  const save = () => {
    if (!isValidClientId(input)) { setMsg("형식이 맞지 않습니다. 「…apps.googleusercontent.com」으로 끝나는 값을 넣어 주세요."); return; }
    setLocalClientId(input); setInfo(getClientId()); setInput(""); setMsg("이 브라우저에 저장했습니다.");
  };
  return (
    <section className="panel">
      <h2>앱 로그인 설정값</h2>
      <dl className="kv">
        <dt>클라이언트 ID</dt><dd>{info.value ? <code>{mask(info.value)}</code> : <span className="tag tag-warn">없음</span>}</dd>
        <dt>보관 위치</dt><dd>{SRC[info.source]}</dd>
      </dl>
      <p className="muted small">구글 클라우드에서 만든 「OAuth 클라이언트 ID」입니다. 비밀번호가 아니라 공개되어도 되는 값입니다. 로그인 전에 필요해서 이 브라우저에 저장하며, 다른 기기에서는 한 번 더 넣어야 합니다(로그인 후 드라이브 설정 파일에서 확인 가능).</p>
      <p className="msg msg-warn small">⚠ 모르는 사람이 알려 준 값은 넣지 마세요. 내가 구글 클라우드에서 직접 만든 값만 넣어야 합니다.</p>
      <div className="row">
        <input className="inp" value={input} onChange={(e) => setInput(e.target.value)} placeholder="1234-abcd.apps.googleusercontent.com" aria-label="클라이언트 ID" />
        <button className="btn" onClick={save}>저장</button>
        {info.source === "local" && <button className="btn" onClick={() => { setLocalClientId(""); setInfo(getClientId()); setMsg("이 브라우저에서 지웠습니다."); }}>지우기</button>}
      </div>
      {msg && <p className="msg">{msg}</p>}
    </section>
  );
}

const API_TEXT: Record<ApiStatus, { cls: string; text: string }> = {
  on: { cls: "msg-ok", text: "켜져 있습니다. 스크립트 등록을 할 수 있습니다." },
  maybe: { cls: "msg-warn", text: "꺼져 있다는 신호는 없지만 확실하지 않습니다. 처음이라면 아래 링크에서 「Google Apps Script API」가 사용으로 되어 있는지 한 번 확인하세요. (켠 뒤 1~2분 후 반영)" },
  "user-off": { cls: "msg-err", text: "꺼져 있습니다. 아래 링크에서 「Google Apps Script API」를 켜고 다시 점검하세요." },
  "project-off": { cls: "msg-err", text: "앱 쪽(구글 클라우드 프로젝트)에서 Apps Script API가 꺼져 있습니다. 관리자 설정이 필요합니다." },
  unknown: { cls: "msg-warn", text: "확인하지 못했습니다." },
};

function ConnectionPanel() {
  const { ready, token, email, busy, error, login, logout, api, store, allowed } = useAuth();
  const [folder, setFolder] = useState<{ link?: string; err?: string } | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [apiRes, setApiRes] = useState<{ status: ApiStatus; detail: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [sheetName, setSheetName] = useState("");
  const [sheetUrl, setSheetUrl] = useState("");
  const [sheetMsg, setSheetMsg] = useState("");
  const [saving, setSaving] = useState(false);

  const loadStore = useCallback(async () => {
    if (!store) return;
    try {
      const f = await store.ensureFolder();
      setFolder({ link: f.webViewLink });
      const s = { ...emptySettings(), ...(await store.readJson<Settings>(SETTINGS_FILE, emptySettings())) };
      setSettings(s);
      const cid = getClientId().value;
      if (cid && s.clientId !== cid) {
        const next = { ...s, clientId: cid, updatedAt: new Date().toISOString() };
        await store.writeJson(SETTINGS_FILE, next);
        setSettings(next);
      }
    } catch (e) { setFolder({ err: (e as Error).message }); }
  }, [store]);
  useEffect(() => { setFolder(null); setSettings(null); setApiRes(null); loadStore(); }, [loadStore]);

  async function persist(next: Settings) {
    if (!store) return;
    setSaving(true);
    try {
      const s = { ...next, account: email || next.account, clientId: getClientId().value || next.clientId, updatedAt: new Date().toISOString() };
      await store.writeJson(SETTINGS_FILE, s);
      setSettings(s); setSheetMsg("드라이브에 저장했습니다.");
    } catch (e) { setSheetMsg((e as Error).message); }
    finally { setSaving(false); }
  }
  function addSheet() {
    const id = sheetIdFromUrl(sheetUrl);
    if (!id) { setSheetMsg("구글 시트 주소를 그대로 붙여넣어 주세요. (docs.google.com/spreadsheets/d/… 형태)"); return; }
    if (!settings) return;
    if (settings.sheets.some((s) => s.id === id)) { setSheetMsg("이미 등록된 시트입니다."); return; }
    persist({ ...settings, sheets: [...settings.sheets, { name: sheetName.trim() || "이름 없는 시트", id, url: `https://docs.google.com/spreadsheets/d/${id}/edit` }] });
    setSheetName(""); setSheetUrl("");
  }
  async function check() {
    if (!api) return;
    setChecking(true);
    try { setApiRes(await checkScriptApi(api)); }
    catch (e) { setApiRes({ status: "unknown", detail: (e as Error).message }); }
    finally { setChecking(false); }
  }

  if (!ready) return null;
  const missing = token ? missingScopes(token) : [];
  return (
    <section className="panel">
      <h2>내 연결 정보</h2>
      {!token ? (
        <>
          <p>구글 계정으로 로그인하면 설정과 스크립트를 내 드라이브에 보관할 수 있습니다.</p>
          <button className="btn btn-primary" onClick={() => login()} disabled={busy}>{busy ? "로그인 중…" : "구글로 로그인"}</button>
          {error && <p className="msg msg-err" role="alert">{error}</p>}
        </>
      ) : allowed !== true ? (
        <p className="muted">소유자 계정인지 서버에서 확인하는 중…</p>
      ) : (
        <>
          <dl className="kv">
            <dt>계정</dt><dd>{email || "확인 중…"} <span className="tag">소유자 확인됨</span></dd>
            <dt>보관소</dt>
            <dd>{folder?.err ? <span className="err-text">{folder.err}</span> : folder ? <>드라이브 「시트 자동화 도우미」 폴더 {folder.link && <a className="link" href={folder.link} target="_blank" rel="noreferrer">열기</a>}</> : "연결 중…"}</dd>
          </dl>
          {missing.length > 0 && (
            <p className="msg msg-warn">일부 권한이 허용되지 않았습니다. <button className="link" onClick={() => login(true)}>권한 다시 허용하기</button></p>
          )}
          <div className="toolbar">
            <button className="btn" onClick={check} disabled={checking}>{checking ? "점검 중…" : "Apps Script API 켜짐 점검"}</button>
            <button className="btn" onClick={logout}>로그아웃</button>
          </div>
          {apiRes && (
            <div className={`msg ${API_TEXT[apiRes.status].cls}`} role="status">
              <b>Apps Script API</b>: {API_TEXT[apiRes.status].text}
              {(apiRes.status === "user-off" || apiRes.status === "maybe") && <> <a className="link" href="https://script.google.com/home/usersettings" target="_blank" rel="noreferrer">설정 열기</a></>}
              {apiRes.detail && apiRes.status !== "user-off" && <div className="small">{apiRes.detail}</div>}
            </div>
          )}

          <h3 className="sub">자주 쓰는 시트</h3>
          {settings === null ? <p className="muted">불러오는 중…</p> : settings.sheets.length === 0 ? <p className="muted">아직 없습니다. 아래에 시트 주소를 넣어 주세요.</p> : (
            <ul className="plain sheet-list">
              {settings.sheets.map((s) => (
                <li key={s.id}>
                  <a className="link" href={s.url} target="_blank" rel="noreferrer">{s.name}</a>
                  <button className="btn btn-sm" disabled={saving} onClick={() => persist({ ...settings, sheets: settings.sheets.filter((x) => x.id !== s.id) })}>삭제</button>
                </li>
              ))}
            </ul>
          )}
          <div className="row">
            <input className="inp inp-short" value={sheetName} onChange={(e) => setSheetName(e.target.value)} placeholder="이름 (예: 주문 관리)" aria-label="시트 이름" />
            <input className="inp" value={sheetUrl} onChange={(e) => setSheetUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" aria-label="시트 주소" />
            <button className="btn btn-primary" onClick={addSheet} disabled={saving || settings === null}>추가</button>
          </div>
          {sheetMsg && <p className="msg">{sheetMsg}</p>}
        </>
      )}
    </section>
  );
}

function OtpPanel() {
  const { token, allowed, otpReady, passUntil, verifyOtp } = useAuth();
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!token || allowed !== true) return null;
  const left = passUntil ? Math.max(0, Math.round((passUntil - now) / 1000)) : 0;
  async function submit() {
    setBusy(true);
    const err = await verifyOtp(code.trim());
    setBusy(false); setCode("");
    setMsg(err ? { ok: false, text: err } : { ok: true, text: "확인되었습니다." });
  }
  return (
    <section className="panel">
      <h2>OTP 보안 확인</h2>
      {!otpReady ? (
        <p className="msg msg-warn">서버에 OTP 설정이 아직 없습니다. 관리자 설정이 끝나면 사용할 수 있습니다.</p>
      ) : (
        <>
          <p className="muted small">시트에 스크립트를 등록·재등록할 때마다 인증 앱의 6자리를 확인합니다. 확인하면 5분 동안 등록할 수 있습니다. 숫자는 서버에서만 확인합니다.</p>
          <p>{left > 0 ? <span className="tag">등록 가능 · {Math.floor(left / 60)}분 {left % 60}초 남음</span> : <span className="tag tag-warn">잠김 — 등록하려면 OTP 확인 필요</span>}</p>
          <div className="row">
            <input className="inp inp-short otp" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="6자리 숫자" aria-label="OTP 6자리" />
            <button className="btn btn-primary" onClick={submit} disabled={busy || code.length !== 6}>{busy ? "확인 중…" : "확인"}</button>
          </div>
          {msg && <p className={`msg ${msg.ok ? "msg-ok" : "msg-err"}`} role="status">{msg.text}</p>}
        </>
      )}
    </section>
  );
}

function RegisteredPanel() {
  const { store, allowed } = useAuth();
  const [items, setItems] = useState<IndexItem[] | null>(null);
  useEffect(() => { if (store) new ScriptStore(store).list().then((l) => setItems(l.filter((i) => i.registered > 0))).catch(() => setItems([])); }, [store]);
  if (allowed !== true) return null;
  return (
    <section className="panel">
      <h2>등록한 스크립트</h2>
      {items === null ? <p className="muted">불러오는 중…</p> : items.length === 0 ? <p className="muted">아직 시트에 등록한 스크립트가 없습니다. 내 스크립트에서 등록할 수 있습니다.</p> : (
        <ul className="plain sheet-list">
          {items.map((i) => <li key={i.id}><Link className="link" href={`/scripts/edit?id=${i.id}`}>{i.name}</Link><span className="tag">시트 {i.registered}곳</span></li>)}
        </ul>
      )}
      <p className="muted small">스크립트 ID·등록 시각·버전은 드라이브의 스크립트 파일에 함께 보관됩니다.</p>
    </section>
  );
}

export default function SettingsView() {
  return (
    <div className="builder">
      <ClientIdPanel />
      <ConnectionPanel />
      <OtpPanel />
      <RegisteredPanel />
    </div>
  );
}
