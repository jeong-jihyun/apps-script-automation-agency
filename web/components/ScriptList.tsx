"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";
import RequireOwner from "./RequireOwner";
import { ScriptStore, MAX_CODE, type IndexItem } from "@/lib/scriptStore";
import { getTask } from "@/lib/tasks";
import { checkSyntax } from "@/lib/syntax";

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });

function List() {
  const { store } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<IndexItem[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const ss = store ? new ScriptStore(store) : null;

  const load = useCallback(async () => {
    if (!store) return;
    try { setItems(await new ScriptStore(store).list()); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); setItems([]); }
  }, [store]);
  useEffect(() => { load(); }, [load]);

  async function importFile(f: File) {
    if (!ss) return;
    setMsg(null);
    if (!/\.(gs|js|txt)$/i.test(f.name)) { setMsg({ ok: false, text: ".gs 또는 .js 파일만 가져올 수 있습니다." }); return; }
    if (f.size > MAX_CODE * 3) { setMsg({ ok: false, text: "파일이 너무 큽니다." }); return; }
    const code = await f.text();
    const c = checkSyntax(code);
    setBusy(true);
    try {
      const d = await ss.create({ name: f.name.replace(/\.(gs|js|txt)$/i, ""), taskId: "custom", config: null, code, note: "파일에서 가져옴" });
      setMsg({ ok: true, text: c.ok ? "가져왔습니다." : `가져왔습니다. 단, ${c.line ?? "?"}번째 줄에 구문 오류가 있습니다.` });
      router.push(`/scripts/edit?id=${d.id}`);
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  }

  return (
    <div className="builder">
      <section className="panel">
        <div className="toolbar" style={{ marginTop: 0 }}>
          <Link className="btn btn-primary" href="/#tasks">새로 만들기</Link>
          <button className="btn" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? "가져오는 중…" : ".gs 파일 가져오기"}</button>
          <input ref={fileRef} type="file" accept=".gs,.js,.txt,text/plain" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importFile(f); }} />
        </div>
        {msg && <p className={`msg ${msg.ok ? "msg-ok" : "msg-err"}`} role="status">{msg.text}</p>}
        {items === null ? <p className="muted">불러오는 중…</p> : items.length === 0 ? (
          <p className="muted">아직 저장한 스크립트가 없습니다. 작업을 골라 코드를 만든 뒤 「내 스크립트로 저장」을 누르세요.</p>
        ) : (
          <ul className="plain script-list">
            {items.map((it) => (
              <li key={it.id}>
                <Link href={`/scripts/edit?id=${it.id}`} className="script-item">
                  <span className="script-ic" aria-hidden>{getTask(it.taskId)?.icon ?? "📄"}</span>
                  <span className="card-body">
                    <strong>{it.name}</strong>
                    <small>{getTask(it.taskId)?.name ?? "가져온 코드"} · v{it.latest} · 버전 {it.versions}개 · {when(it.updatedAt)}</small>
                  </span>
                  {it.registered > 0 ? <span className="tag">등록 {it.registered}</span> : <span className="tag tag-mute">미등록</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function ScriptList() {
  return <RequireOwner><List /></RequireOwner>;
}
