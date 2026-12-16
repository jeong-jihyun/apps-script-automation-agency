"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { KIND_FILTERS, type ExampleIndex } from "@/lib/examples";
import { KIND_LABEL } from "@/lib/google";

export default function ExampleList() {
  const [data, setData] = useState<ExampleIndex | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [noKey, setNoKey] = useState(false);
  useEffect(() => {
    fetch("/examples/index.json").then((r) => r.json()).then(setData).catch(() => setErr("예제 목록을 불러오지 못했습니다."));
  }, []);
  const items = useMemo(() => {
    if (!data) return [];
    const t = q.trim().toLowerCase();
    return data.items.filter((i) =>
      (!kind || i.kinds.includes(kind)) && (!noKey || !i.needsKey) &&
      (!t || `${i.id} ${i.title} ${i.summary}`.toLowerCase().includes(t)))
      .sort((a, b) => b.id.localeCompare(a.id));
  }, [data, q, kind, noKey]);

  if (err) return <p className="msg msg-err">{err}</p>;
  if (!data) return <p className="muted">불러오는 중…</p>;
  return (
    <>
      <section className="panel">
        <input className="inp" style={{ width: "100%" }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="찾기 (예: 빈 줄, 메일, 041)" aria-label="예제 찾기" />
        <div className="chips">
          <button className={`chip ${!kind ? "on" : ""}`} onClick={() => setKind("")}>전체</button>
          {KIND_FILTERS.map((k) => <button key={k} className={`chip ${kind === k ? "on" : ""}`} onClick={() => setKind(kind === k ? "" : k)}>{k}</button>)}
          <button className={`chip ${noKey ? "on" : ""}`} onClick={() => setNoKey(!noKey)}>키 없이 되는 것</button>
        </div>
        <p className="muted small">{items.length}개 / 전체 {data.count}개 · 출처 <a className="link" href={data.source} target="_blank" rel="noreferrer">google-app-script</a></p>
      </section>
      <ul className="plain script-list">
        {items.map((i) => (
          <li key={i.id}>
            <Link href={`/examples/view?id=${i.id}`} className="script-item">
              <span className="script-ic ex-no" aria-hidden>{i.id}</span>
              <span className="card-body">
                <strong>{i.title}</strong>
                <small>{i.summary}</small>
                <span className="tags">
                  <span className="tag tag-mute">{KIND_LABEL[i.container]}</span>
                  {i.kinds.filter((k) => k !== "AI" && k !== KIND_LABEL[i.container]).map((k) => <span key={k} className="tag tag-mute">{k}</span>)}
                  {i.needsKey && <span className="tag tag-warn">AI · 키 필요</span>}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
