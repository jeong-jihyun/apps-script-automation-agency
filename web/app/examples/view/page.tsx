import type { Metadata } from "next";
import { Suspense } from "react";
import ExampleView from "@/components/ExampleView";
export const metadata: Metadata = { title: "예제 — 시트 자동화 도우미" };
export default function Page() {
  return <article className="detail"><Suspense fallback={<p className="muted">불러오는 중…</p>}><ExampleView /></Suspense></article>;
}
