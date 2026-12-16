"use client";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "./AuthProvider";
import { ScriptStore } from "@/lib/scriptStore";
import { getTask } from "@/lib/tasks";

/** 지금 코드를 '내 스크립트'(드라이브)에 새로 저장하는 버튼. */
export default function SaveToMine({ taskId, config, code, defaultName }: { taskId: string; config: Record<string, unknown> | null; code: string; defaultName?: string }) {
  const { token, allowed, store } = useAuth();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(defaultName ?? getTask(taskId)?.name ?? "내 스크립트");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; id?: string } | null>(null);

  if (!token || allowed !== true || !store) {
    return <Link className="btn btn-ghost" href="/settings">로그인하고 저장</Link>;
  }
  async function save() {
    setBusy(true); setMsg(null);
    try {
      const d = await new ScriptStore(store!).create({ name, taskId, config, code });
      setMsg({ ok: true, text: "내 스크립트에 저장했습니다.", id: d.id }); setOpen(false);
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  }
  return (
    <>
      <button className="btn btn-primary" onClick={() => setOpen((o) => !o)} disabled={!code}>내 스크립트로 저장</button>
      {open && (
        <div className="row save-row">
          <input className="inp" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="스크립트 이름" placeholder="스크립트 이름" />
          <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? "저장 중…" : "저장"}</button>
        </div>
      )}
      {msg && (
        <p className={`msg ${msg.ok ? "msg-ok" : "msg-err"} save-row`} role="status">
          {msg.text} {msg.id && <Link className="link" href={`/scripts/edit?id=${msg.id}`}>열기</Link>}
        </p>
      )}
    </>
  );
}
