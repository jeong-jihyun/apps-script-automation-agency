import type { Metadata } from "next";
import ScriptList from "@/components/ScriptList";
export const metadata: Metadata = { title: "내 스크립트 — 시트 자동화 도우미" };
export default function Page() {
  return (
    <article className="detail">
      <h1>내 스크립트</h1>
      <p className="lead">저장한 코드를 관리합니다. 모두 내 구글 드라이브 「시트 자동화 도우미」 폴더에 보관됩니다.</p>
      <ScriptList />
    </article>
  );
}
