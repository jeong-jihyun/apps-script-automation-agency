"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "./AuthProvider";
import RequireOwner from "./RequireOwner";
import CodeEditor from "./CodeEditor";
import { ScriptStore, diffLines, gsFileName, type ScriptDoc, type Version } from "@/lib/scriptStore";
import { getTask } from "@/lib/tasks";

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Detail() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { store } = useAuth();
  const [doc, setDoc] = useState<ScriptDoc | null | undefined>(undefined);
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [cmp, setCmp] = useState<Version | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ss = store ? new ScriptStore(store) : null;

  const load = useCallback(async () => {
    if (!store) return;
    try {
      const d = await new ScriptStore(store).get(id);
      setDoc(d);
      if (d) { setCode(d.versions.at(-1)?.code ?? ""); setName(d.name); }
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); setDoc(null); }
  }, [store, id]);
  useEffect(() => { load(); }, [load]);

  if (doc === undefined) return <p className="muted">불러오는 중…</p>;
  if (doc === null) return <section className="panel"><p>스크립트를 찾을 수 없습니다.</p><Link className="link" href="/scripts">내 스크립트 목록</Link></section>;

  const latest = doc.versions.at(-1)!;
  const dirty = code !== latest.code;

  async function act(fn: () => Promise<void>) {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  }
  const save = () => act(async () => {
    const r = await ss!.saveVersion(doc.id, code, note);
    setDoc(r.doc); setNote(""); setCmp(null);
    setMsg({ ok: true, text: r.saved ? `v${r.doc.versions.at(-1)!.v}로 저장했습니다.` : "바뀐 내용이 없어 저장하지 않았습니다." });
  });
  const restore = (v: Version) => act(async () => {
    if (!confirm(`v${v.v} 내용으로 되돌릴까요? 지금 버전은 기록에 그대로 남습니다.`)) return;
    const r = await ss!.restore(doc.id, v.v);
    setDoc(r.doc); setCode(v.code); setCmp(null);
    setMsg({ ok: true, text: `v${v.v} 내용을 새 버전 v${r.doc.versions.at(-1)!.v}로 저장했습니다.` });
  });
  const rename = () => act(async () => { const d = await ss!.rename(doc.id, name); setDoc(d); setRenaming(false); });
  const remove = () => act(async () => {
    if (!confirm(`「${doc.name}」을(를) 삭제할까요? 드라이브 휴지통으로 이동합니다.`)) return;
    await ss!.remove(doc.id); router.push("/scripts");
  });

  const diff = cmp ? diffLines(cmp.code, code) : null;

  return (
    <>
      <Link href="/scripts" className="back">‹ 내 스크립트</Link>
      {renaming ? (
        <div className="row">
          <input className="inp" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="이름" />
          <button className="btn btn-primary" onClick={rename} disabled={busy}>저장</button>
          <button className="btn" onClick={() => { setRenaming(false); setName(doc.name); }}>취소</button>
        </div>
      ) : (
        <h1>{getTask(doc.taskId)?.icon ?? "📄"} {doc.name} <button className="link small-link" onClick={() => setRenaming(true)}>이름 바꾸기</button></h1>
      )}
      <p className="muted">{getTask(doc.taskId)?.name ?? "가져온 코드"} · 최신 v{latest.v} · {when(doc.updatedAt)}</p>

      <div className="builder">
        <section className="panel">
          <h2>코드 {dirty && <span className="tag tag-warn">저장 안 된 변경</span>}</h2>
          <CodeEditor value={code} onChange={setCode} extra={
            <button className="btn" onClick={() => download(gsFileName(doc.name, latest.v), code)}>.gs 내보내기</button>
          } />
          <div className="row">
            <input className="inp" value={note} onChange={(e) => setNote(e.target.value)} maxLength={100} placeholder="변경 메모 (선택, 예: 받는 사람 추가)" aria-label="변경 메모" />
            <button className="btn btn-primary" onClick={save} disabled={busy || !dirty}>{busy ? "저장 중…" : "새 버전으로 저장"}</button>
          </div>
          {msg && <p className={`msg ${msg.ok ? "msg-ok" : "msg-err"}`} role="status">{msg.text}</p>}
        </section>

        <section className="panel">
          <h2>버전 기록 <small className="muted">(최대 50개 보관)</small></h2>
          <ul className="plain ver-list">
            {[...doc.versions].reverse().map((v) => (
              <li key={v.v} className={cmp?.v === v.v ? "on" : ""}>
                <div><b>v{v.v}</b> <span className="muted small-inline">{when(v.savedAt)}</span>{v.note && <div className="small-inline">{v.note}</div>}</div>
                <div className="ver-btns">
                  <button className="btn btn-sm" onClick={() => setCmp(cmp?.v === v.v ? null : v)}>{cmp?.v === v.v ? "비교 닫기" : "지금과 비교"}</button>
                  {v.v !== latest.v && <button className="btn btn-sm" onClick={() => restore(v)} disabled={busy}>되돌리기</button>}
                  <button className="btn btn-sm" onClick={() => download(gsFileName(doc.name, v.v), v.code)}>내려받기</button>
                </div>
              </li>
            ))}
          </ul>
          {cmp && (
            <div className="diff-wrap">
              <h3>v{cmp.v} → 지금 편집 중인 코드</h3>
              {!diff ? <p className="muted">코드가 너무 길어 비교를 생략했습니다.</p> : diff.every((d) => d.t === "same") ? <p className="msg">차이가 없습니다.</p> : (
                <pre className="diff">{diff.map((d, i) => <div key={i} className={`d-${d.t}`}>{d.t === "add" ? "+ " : d.t === "del" ? "- " : "  "}{d.text}</div>)}</pre>
              )}
            </div>
          )}
        </section>

        <section className="panel">
          <h2>등록 상태</h2>
          {doc.registrations.length === 0 ? <p className="muted">아직 시트에 등록하지 않았습니다. (시트 등록은 5단계에서 열립니다)</p> : (
            <ul className="plain">{doc.registrations.map((r) => <li key={r.sheetId}><span className="tag">v{r.version}</span> {r.sheetName} · {when(r.registeredAt)}</li>)}</ul>
          )}
        </section>

        <section className="panel">
          <button className="btn btn-danger" onClick={remove} disabled={busy}>이 스크립트 삭제</button>
          <p className="muted small">삭제하면 드라이브 휴지통으로 이동하며, 30일 안에 드라이브에서 되살릴 수 있습니다.</p>
        </section>
      </div>
    </>
  );
}

export default function ScriptDetail() {
  return <RequireOwner><Detail /></RequireOwner>;
}
