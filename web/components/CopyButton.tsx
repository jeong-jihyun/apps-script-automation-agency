"use client";
import { useState } from "react";
export default function CopyButton({ text, label = "복사" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button className="btn btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); } catch { prompt("복사해서 쓰세요", text); } }}>
      {ok ? "복사됨 ✓" : label}
    </button>
  );
}
