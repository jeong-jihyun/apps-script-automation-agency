import type { Metadata } from "next";
import { Suspense } from "react";
import ScriptDetail from "@/components/ScriptDetail";
export const metadata: Metadata = { title: "스크립트 편집 — 시트 자동화 도우미" };
export default function Page() {
  return (
    <article className="detail">
      <Suspense fallback={<p className="muted">불러오는 중…</p>}><ScriptDetail /></Suspense>
    </article>
  );
}
