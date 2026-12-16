import type { Metadata } from "next";
import ExampleList from "@/components/ExampleList";
export const metadata: Metadata = { title: "예제 모음 — 시트 자동화 도우미" };
export default function Page() {
  return (
    <article className="detail">
      <h1>예제 모음</h1>
      <p className="lead">구글 앱스 스크립트 예제를 골라 설명과 코드를 보고, 내 스크립트로 저장해 바로 등록할 수 있습니다. 새 예제는 매일 자동으로 추가됩니다.</p>
      <ExampleList />
    </article>
  );
}
