"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthProvider";
import { ScriptStore, type ScriptDoc } from "@/lib/scriptStore";
import { emptySettings, SETTINGS_FILE, type Settings } from "@/lib/driveStore";
import { sheetIdFromUrl } from "@/lib/google";
import { checkSyntax } from "@/lib/syntax";

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });
const editorUrl = (id: string) => `https://script.google.com/d/${id}/edit`;

/** 시트에 등록·재등록. 등록마다 OTP 확인이 필요하다(서버에서 검사). */
export default function RegisterPanel({ doc, dirty, onDoc }: { doc: ScriptDoc; dirty: boolean; onDoc: (d: ScriptDoc) => void }) {
  const { token, store, passUntil, otpReady, verifyOtp, clearPass } = useAuth();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [pick, setPick] = useState("");
  const [url, setUrl] = useState("");
  const [agree, setAgree] = useState(false);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; link?: string } | null>(null);
  const [target, setTarget] = useState<{ sheetId: string; sheetName: string; scriptId?: string } | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { store?.readJson<Settings>(SETTINGS_FILE, emptySettings()).then(setSettings).catch(() => setSettings(emptySettings())); }, [store]);

  const latest = doc.versions.at(-1)!;
  const warnings = useMemo(() => checkSyntax(latest.code).warnings, [latest.code]);
  const passOk = Boolean(passUntil && passUntil > now);

  function chooseNew() {
    const s = settings?.sheets.find((x) => x.id === pick);
    const id = s?.id ?? sheetIdFromUrl(url);
    if (!id) { setMsg({ ok: false, text: "시트를 고르거나 시트 주소를 붙여넣어 주세요." }); return; }
    const prev = doc.registrations.find((r) => r.sheetId === id);
    setTarget({ sheetId: id, sheetName: s?.name ?? prev?.sheetName ?? "직접 입력한 시트", scriptId: prev?.scriptId });
    setMsg(null); setAgree(false);
  }

  async function register() {
    if (!target || !token || !store) return;
    setBusy(true); setMsg(null);
    try {
      if (!passOk) {
        const err = await verifyOtp(otp.trim());
        setOtp("");
        if (err) { setMsg({ ok: false, text: err }); return; }
      }
      const r = await fetch("/api/register", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.access, sheetId: target.sheetId, scriptId: target.scriptId, title: `시트 자동화 도우미 - ${doc.name}`, code: latest.code }),
      });
      const b = (await r.json().catch(() => ({}))) as { ok?: boolean; scriptId?: string; editorUrl?: string; created?: boolean; error?: string; needOtp?: boolean };
      clearPass();
      if (!b.ok || !b.scriptId) { setMsg({ ok: false, text: b.error ?? "등록하지 못했습니다." }); return; }
      const d = await new ScriptStore(store).addRegistration(doc.id, {
        sheetId: target.sheetId, sheetName: target.sheetName, scriptId: b.scriptId, registeredAt: new Date().toISOString(), version: latest.v,
      });
      onDoc(d); setTarget(null); setAgree(false); setUrl(""); setPick("");
      setMsg({ ok: true, text: `${b.created ? "등록" : "재등록"}했습니다 (v${latest.v}). 편집기를 열어 실행할 함수를 고르고 ▶실행을 한 번 누른 뒤 권한을 허용하세요.`, link: b.editorUrl });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  }

  if (!otpReady) return <section className="panel"><h2>시트에 등록</h2><p className="msg msg-warn">서버 OTP 설정이 없어 등록할 수 없습니다.</p></section>;

  return (
    <section className="panel">
      <h2>시트에 등록</h2>
      {doc.registrations.length > 0 && (
        <ul className="plain reg-list">
          {doc.registrations.map((r) => (
            <li key={r.sheetId}>
              <div><b>{r.sheetName}</b> <span className={`tag ${r.version < latest.v ? "tag-warn" : ""}`}>v{r.version}{r.version < latest.v ? " · 최신 아님" : ""}</span>
                <div className="small-inline muted">{when(r.registeredAt)}</div></div>
              <div className="ver-btns">
                <a className="btn btn-sm" href={editorUrl(r.scriptId)} target="_blank" rel="noreferrer">편집기 열기</a>
                <a className="btn btn-sm" href={`https://docs.google.com/spreadsheets/d/${r.sheetId}/edit`} target="_blank" rel="noreferrer">시트 열기</a>
                <button className="btn btn-sm" onClick={() => { setTarget({ sheetId: r.sheetId, sheetName: r.sheetName, scriptId: r.scriptId }); setMsg(null); setAgree(false); }}>v{latest.v}로 재등록</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {dirty && <p className="msg msg-warn">저장 안 된 변경이 있습니다. 등록은 마지막으로 저장한 v{latest.v}로 합니다. 고친 내용을 올리려면 먼저 새 버전으로 저장하세요.</p>}

      {!target ? (
        <>
          <h3 className="sub">새 시트에 등록</h3>
          {settings && settings.sheets.length > 0 && (
            <label className="fld"><span className="fld-label">자주 쓰는 시트</span>
              <select value={pick} onChange={(e) => { setPick(e.target.value); setUrl(""); }}>
                <option value="">— 고르기 —</option>
                {settings.sheets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          )}
          <div className="row">
            <input className="inp" value={url} onChange={(e) => { setUrl(e.target.value); setPick(""); }} placeholder="또는 시트 주소 붙여넣기 https://docs.google.com/spreadsheets/d/…" aria-label="시트 주소" />
            <button className="btn btn-primary" onClick={chooseNew}>다음</button>
          </div>
          <p className="muted small">시트 목록은 <Link className="link" href="/settings">설정</Link>에서 관리합니다.</p>
        </>
      ) : (
        <div className="confirm">
          <h3 className="sub">{target.scriptId ? "재등록" : "등록"} 확인</h3>
          <dl className="kv">
            <dt>시트</dt><dd>{target.sheetName}</dd>
            <dt>올릴 버전</dt><dd>v{latest.v} {latest.note && <span className="muted">({latest.note})</span>}</dd>
            <dt>방식</dt><dd>{target.scriptId ? "기존 스크립트의 「시트자동화도우미」 파일만 교체(다른 파일은 그대로)" : "이 시트에 새 스크립트 프로젝트를 만듦"}</dd>
          </dl>
          {warnings.length > 0 && (
            <div className="msg msg-warn">
              <b>이 코드에서 확인할 점</b>
              <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              <label className="fld-bool"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>내용을 확인했고 등록합니다</span></label>
            </div>
          )}
          <div className="row">
            {passOk ? (
              <span className="tag">OTP 확인됨 · {Math.round((passUntil! - now) / 1000)}초 남음</span>
            ) : (
              <input className="inp inp-short otp" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="인증 앱 6자리" aria-label="OTP 6자리" />
            )}
            <button className="btn btn-primary" onClick={register} disabled={busy || (!passOk && otp.length !== 6) || (warnings.length > 0 && !agree)}>{busy ? "등록 중…" : target.scriptId ? "재등록" : "등록"}</button>
            <button className="btn" onClick={() => setTarget(null)} disabled={busy}>취소</button>
          </div>
        </div>
      )}
      {msg && (
        <p className={`msg ${msg.ok ? "msg-ok" : "msg-err"}`} role="status">
          {msg.text} {msg.link && <a className="link" href={msg.link} target="_blank" rel="noreferrer">편집기 열기</a>}
          {!msg.ok && /Apps Script API/.test(msg.text) && <> <a className="link" href="https://script.google.com/home/usersettings" target="_blank" rel="noreferrer">설정 열기</a> (켠 뒤 1~2분 기다렸다가 새 6자리로 다시 등록)</>}
        </p>
      )}
    </section>
  );
}
