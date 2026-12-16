"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthProvider";
import { ScriptStore, type ScriptDoc } from "@/lib/scriptStore";
import { emptySettings, SETTINGS_FILE, type Settings } from "@/lib/driveStore";
import { KIND_LABEL, missingScopes, openFileUrl, parseTargetUrl, type TargetKind } from "@/lib/google";
import { DEFAULT_ENTRY, propertyKeys, runnableFunctions, RUNNER_VERSION } from "@/lib/runner";
import { getTask } from "@/lib/tasks";
import CopyButton from "./CopyButton";
import KeyGuideList from "./KeyGuideList";
import { checkSyntax } from "@/lib/syntax";

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });
const editorUrl = (id: string) => `https://script.google.com/d/${id}/edit`;

/** 시트에 등록·재등록. 등록마다 OTP 확인이 필요하다(서버에서 검사). */
export default function RegisterPanel({ doc, dirty, onDoc }: { doc: ScriptDoc; dirty: boolean; onDoc: (d: ScriptDoc) => void }) {
  const { token, store, passUntil, otpReady, verifyOtp, clearPass, login } = useAuth();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [pick, setPick] = useState("");
  const [url, setUrl] = useState("");
  const [agree, setAgree] = useState(false);
  const [agreeKind, setAgreeKind] = useState(false);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; link?: string } | null>(null);
  const [target, setTarget] = useState<{ sheetId: string; sheetName: string; kind: TargetKind; scriptId?: string; deploymentId?: string } | null>(null);
  const [entry, setEntry] = useState("");
  const [web, setWeb] = useState(true);
  const [menu, setMenu] = useState(true);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { store?.readJson<Settings>(SETTINGS_FILE, emptySettings()).then(setSettings).catch(() => setSettings(emptySettings())); }, [store]);

  const latest = doc.versions.at(-1)!;
  const syn = useMemo(() => checkSyntax(latest.code), [latest.code]);
  const warnings = syn.warnings;
  const fns = useMemo(() => runnableFunctions(syn.functions), [syn.functions]);
  const userKeys = useMemo(() => { const p = propertyKeys(latest.code); return p.keys.filter((k) => !p.selfKeys.includes(k)); }, [latest.code]);
  const lacking = token ? missingScopes(token) : [];
  useEffect(() => {
    const prev = doc.registrations.find((r) => r.sheetId === target?.sheetId);
    const want = prev?.entry ?? DEFAULT_ENTRY[doc.taskId] ?? (doc.config?.entry as string | undefined);
    setEntry(want && fns.includes(want) ? want : fns[0] ?? "");
  }, [target, fns, doc.taskId, doc.registrations]);
  const passOk = Boolean(passUntil && passUntil > now);
  // 붙일 곳 추천: 예제는 예제 정보, 작업 8종은 모두 시트용
  const hint = (doc.config?.container as TargetKind | undefined) ?? (getTask(doc.taskId) ? "sheet" : null);
  const mismatch = Boolean(target && hint && target.kind !== hint);

  function chooseNew() {
    const s = settings?.sheets.find((x) => x.id === pick);
    const t = s ? { kind: "sheet" as TargetKind, id: s.id } : parseTargetUrl(url);
    if (!t) { setMsg({ ok: false, text: "시트를 고르거나 구글 시트·문서·슬라이드·설문지 주소를 붙여넣어 주세요." }); return; }
    pickTarget(t.kind, t.id, s?.name);
  }
  // 붙일 파일을 직접 만들 필요 없이, 내 드라이브에 새로 만들어 바로 등록 확인으로 넘어간다.
  async function createAndPick() {
    if (!store) return;
    const kind: TargetKind = hint && hint !== "standalone" ? hint : "sheet";
    setBusy(true); setMsg(null);
    try {
      const name = `${doc.name} (자동 생성 ${KIND_LABEL[kind]})`;
      const f = await store.createGoogleFile(kind as "sheet" | "doc" | "slides" | "form", name);
      if (kind === "sheet" && settings) {
        const next = { ...settings, sheets: [...settings.sheets, { name: f.name, id: f.id, url: openFileUrl("sheet", f.id) }], updatedAt: new Date().toISOString() };
        await store.writeJson(SETTINGS_FILE, next).catch(() => undefined);
        setSettings(next);
      }
      pickTarget(kind, f.id, f.name);
      setMsg({ ok: true, text: `내 드라이브 「시트 자동화 도우미」 폴더에 ${KIND_LABEL[kind]} 「${f.name}」을(를) 만들었습니다. 아래에서 인증 앱 6자리를 넣고 등록하세요.` });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  }

  function pickTarget(kind: TargetKind, id: string, name?: string) {
    const prev = doc.registrations.find((r) => r.sheetId === id);
    setTarget({ sheetId: id, kind, sheetName: name ?? prev?.sheetName ?? (kind === "standalone" ? "단독 스크립트" : `직접 입력한 ${KIND_LABEL[kind]}`), scriptId: prev?.scriptId, deploymentId: prev?.deploymentId });
    setAgreeKind(false);
    setMsg(null); setAgree(false); setAgreeKind(false);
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
        body: JSON.stringify({ token: token.access, sheetId: target.sheetId, scriptId: target.scriptId, deploymentId: target.deploymentId, kind: target.kind, title: `시트 자동화 도우미 - ${doc.name}`, code: latest.code, entry, web, menu }),
      });
      const b = (await r.json().catch(() => ({}))) as { ok?: boolean; scriptId?: string; editorUrl?: string; created?: boolean; error?: string; needOtp?: boolean; deploymentId?: string; webAppUrl?: string; menu?: boolean; notes?: string[]; runnerVersion?: number };
      clearPass();
      if (!b.ok || !b.scriptId) { setMsg({ ok: false, text: b.error ?? "등록하지 못했습니다." }); return; }
      const d = await new ScriptStore(store).addRegistration(doc.id, {
        sheetId: target.sheetId, sheetName: target.sheetName, scriptId: b.scriptId, registeredAt: new Date().toISOString(), version: latest.v,
        entry, deploymentId: b.deploymentId, webAppUrl: b.webAppUrl, menu: b.menu, kind: target.kind, runnerVersion: b.runnerVersion,
      });
      onDoc(d); setTarget(null); setAgree(false); setUrl(""); setPick("");
      const how = b.webAppUrl ? "위 「▶ 실행 URL」 버튼으로 열고 ▶ 실행을 누르세요. 처음 한 번은 구글 권한 허용 화면이 나옵니다." : "편집기를 열어 ▶실행을 한 번 누른 뒤 권한을 허용하세요.";
      setMsg({ ok: true, text: `${b.created ? "등록" : "재등록"}했습니다 (v${latest.v}). ${how}${b.notes?.length ? " " + b.notes.join(" ") : ""}`, link: b.webAppUrl ? undefined : b.editorUrl });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  }

  if (!otpReady) return <section className="panel"><h2>구글 파일에 등록</h2><p className="msg msg-warn">서버 OTP 설정이 없어 등록할 수 없습니다.</p></section>;

  return (
    <section className="panel">
      <h2>구글 파일에 등록</h2>
      {hint && <p className="muted small">이 코드는 <b>{KIND_LABEL[hint]}</b>{hint === "standalone" ? "(파일 없이)" : "에 붙여"} 쓰는 예제입니다.</p>}
      {doc.registrations.length > 0 && (
        <ul className="plain reg-list">
          {doc.registrations.map((r) => (
            <li key={r.sheetId}>
              <div><b>{r.sheetName}</b> <span className={`tag ${hint && (r.kind ?? "sheet") !== hint ? "tag-warn" : "tag-mute"}`}>{KIND_LABEL[r.kind ?? "sheet"]}{hint && (r.kind ?? "sheet") !== hint ? ` · ${KIND_LABEL[hint]}용 코드라 실행 안 됨` : ""}</span> <span className={`tag ${r.version < latest.v ? "tag-warn" : ""}`}>v{r.version}{r.version < latest.v ? " · 최신 아님" : ""}</span>
                <div className="small-inline muted">{when(r.registeredAt)}{r.entry ? ` · 실행 함수 ${r.entry}` : ""}{r.menu ? " · 메뉴 있음" : ""}</div>
                {(r.runnerVersion ?? 0) < RUNNER_VERSION && (
                  <div className="small-inline old-runner">예전 방식으로 등록됨 — 재등록하면 {userKeys.length > 0 ? "🔑 설정값 넣기, " : ""}요청 값·응답값·적용 위치 표시가 생깁니다.{" "}
                    <button className="btn btn-sm btn-primary" onClick={() => { setTarget({ sheetId: r.sheetId, sheetName: r.sheetName, kind: r.kind ?? "sheet", scriptId: r.scriptId, deploymentId: r.deploymentId }); setMsg(null); setAgree(false); setAgreeKind(false); }}>🔄 새 기능 받기(재등록)</button>
                  </div>
                )}</div>
              <div className="ver-btns">
                {r.webAppUrl && <a className="btn btn-sm btn-primary" href={r.webAppUrl} target="_blank" rel="noreferrer">▶ 실행 URL</a>}
                {r.webAppUrl && userKeys.length > 0 && (r.runnerVersion ?? 0) >= RUNNER_VERSION && <a className="btn btn-sm" href={`${r.webAppUrl}?setup=1`} target="_blank" rel="noreferrer">🔑 설정값 넣기</a>}
                {r.webAppUrl && <CopyButton text={r.webAppUrl} label="URL 복사" />}
                <a className="btn btn-sm" href={editorUrl(r.scriptId)} target="_blank" rel="noreferrer">편집기 열기</a>
                {r.kind !== "standalone" && <a className="btn btn-sm" href={openFileUrl(r.kind, r.sheetId)} target="_blank" rel="noreferrer">{KIND_LABEL[r.kind ?? "sheet"]} 열기</a>}
                <button className="btn btn-sm" onClick={() => { setTarget({ sheetId: r.sheetId, sheetName: r.sheetName, kind: r.kind ?? "sheet", scriptId: r.scriptId, deploymentId: r.deploymentId }); setMsg(null); setAgree(false); }}>{r.webAppUrl ? `v${latest.v}로 재등록` : `v${latest.v}로 재등록 + 실행 URL`}</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {userKeys.length > 0 && (
        <div className="msg msg-warn">이 코드는 설정값이 필요합니다. 등록한 뒤 <b>🔑 설정값 넣기</b>를 눌러 넣으세요. 값은 구글 안에만 저장되고 이 사이트·드라이브에는 남지 않습니다. 코드에 직접 적지 마세요.
          <KeyGuideList keys={userKeys} />
        </div>
      )}
      {dirty && <p className="msg msg-warn">저장 안 된 변경이 있습니다. 등록은 마지막으로 저장한 v{latest.v}로 합니다. 고친 내용을 올리려면 먼저 새 버전으로 저장하세요.</p>}

      {!target ? (
        <>
          <h3 className="sub">새로 등록</h3>
          {hint !== "standalone" && (
            <div className="auto-create">
              <button className="btn btn-primary" onClick={createAndPick} disabled={busy}>
                {busy ? "만드는 중…" : `✨ 새 ${KIND_LABEL[hint ?? "sheet"]} 자동으로 만들어 등록`}
              </button>
              <p className="muted small">추천: 붙일 파일을 직접 만들거나 주소를 복사할 필요가 없습니다. 내 드라이브 「시트 자동화 도우미」 폴더에 만들어집니다.</p>
            </div>
          )}
          <p className="muted small">또는 이미 있는 파일에 붙이기:</p>
          {settings && settings.sheets.length > 0 && (
            <label className="fld"><span className="fld-label">자주 쓰는 시트</span>
              <select value={pick} onChange={(e) => { setPick(e.target.value); setUrl(""); }}>
                <option value="">— 고르기 —</option>
                {settings.sheets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          )}
          <div className="row">
            <input className="inp" value={url} onChange={(e) => { setUrl(e.target.value); setPick(""); }} placeholder="또는 구글 시트·문서·슬라이드·설문지 주소 붙여넣기" aria-label="시트 주소" />
            <button className="btn btn-primary" onClick={chooseNew}>다음</button>
          </div>
          {(!hint || hint === "standalone") && !doc.registrations.some((r) => r.kind === "standalone") && (
            <p><button className="btn btn-sm" onClick={() => pickTarget("standalone", "standalone")}>파일 없이 단독 스크립트로 등록</button> <span className="muted small">메일·드라이브·캘린더 예제용</span></p>
          )}
          <p className="muted small">자주 쓰는 시트 목록은 <Link className="link" href="/settings">설정</Link>에서 관리합니다.</p>
        </>
      ) : (
        <div className="confirm">
          <h3 className="sub">{target.scriptId ? "재등록" : "등록"} 확인</h3>
          <dl className="kv">
            <dt>붙일 곳</dt><dd>{target.sheetName} <span className="tag tag-mute">{KIND_LABEL[target.kind]}</span></dd>
            <dt>올릴 버전</dt><dd>v{latest.v} {latest.note && <span className="muted">({latest.note})</span>}</dd>
            <dt>방식</dt><dd>{target.scriptId ? "기존 스크립트의 「시트자동화도우미」 파일만 교체(다른 파일은 그대로)" : target.kind === "standalone" ? "파일 없는 새 스크립트 프로젝트를 만듦" : `이 ${KIND_LABEL[target.kind]}에 새 스크립트 프로젝트를 만듦`}</dd>
          </dl>
          <label className="fld"><span className="fld-label">실행 URL·메뉴로 실행할 함수</span>
            <select value={entry} onChange={(e) => setEntry(e.target.value)}>
              {fns.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <label className="fld-bool"><input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} /><span>나만 여는 실행 URL 만들기</span></label>
          {target.kind !== "standalone" && <label className="fld-bool"><input type="checkbox" checked={menu} onChange={(e) => setMenu(e.target.checked)} /><span>{KIND_LABEL[target.kind]} 위쪽에 「자동화」 메뉴 넣기 (PC·브라우저에서 보임)</span></label>}
          {web && lacking.length > 0 && (
            <p className="msg msg-warn">실행 URL을 만들려면 권한을 한 번 더 허용해야 합니다. <button className="link" onClick={() => login(true)}>권한 다시 허용하기</button></p>
          )}
          {mismatch && (
            <div className="msg msg-err">
              <b>붙일 곳이 맞지 않습니다.</b> 이 코드는 <b>{KIND_LABEL[hint!]}</b>용인데 <b>{KIND_LABEL[target.kind]}</b>에 등록하려고 합니다. 이대로 등록하면 실행할 때 「연결되어 있지 않습니다」 오류가 납니다.
              <label className="fld-bool"><input type="checkbox" checked={agreeKind} onChange={(e) => setAgreeKind(e.target.checked)} /><span>그래도 등록합니다</span></label>
            </div>
          )}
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
            <button className="btn btn-primary" onClick={register} disabled={busy || !entry || (!passOk && otp.length !== 6) || (warnings.length > 0 && !agree) || (web && lacking.length > 0) || (mismatch && !agreeKind)}>{busy ? "등록 중…" : target.scriptId ? "재등록" : "등록"}</button>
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
