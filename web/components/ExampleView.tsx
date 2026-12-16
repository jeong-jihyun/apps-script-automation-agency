"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import CodeEditor from "./CodeEditor";
import SaveToMine from "./SaveToMine";
import { MiniMarkdown } from "@/lib/miniMarkdown";
import { KIND_LABEL } from "@/lib/google";
import type { ExampleDetail } from "@/lib/examples";
import { analyzeCode, propertyKeys } from "@/lib/runner";

export default function ExampleView() {
  const id = (useSearchParams().get("id") ?? "").replace(/\D/g, "").slice(0, 3);
  const [ex, setEx] = useState<ExampleDetail | null | undefined>(undefined);
  const [code, setCode] = useState("");
  useEffect(() => {
    if (!id) { setEx(null); return; }
    fetch(`/examples/${id}.json`).then((r) => (r.ok ? r.json() : null)).then((d: ExampleDetail | null) => { setEx(d); if (d) setCode(d.code); }).catch(() => setEx(null));
  }, [id]);
  if (ex === undefined) return <p className="muted">불러오는 중…</p>;
  if (!ex) return <section className="panel"><p>예제를 찾을 수 없습니다.</p><Link className="link" href="/examples">예제 모음</Link></section>;

  const info = analyzeCode(ex.code, ex.entry);
  const pk = propertyKeys(ex.code);
  const keys = pk.keys.filter((k) => !pk.selfKeys.includes(k));
  const needTabs = info.tabs.filter((t) => !info.createdTabs.includes(t));
  return (
    <>
      <Link href="/examples" className="back">‹ 예제 모음</Link>
      <h1><span className="ex-no-inline">{ex.id}</span> {ex.title}</h1>
      <p className="tags">
        <span className="tag">붙일 곳: {KIND_LABEL[ex.container]}</span>
        {ex.kinds.map((k) => <span key={k} className="tag tag-mute">{k}</span>)}
        {ex.entry && <span className="tag tag-mute">실행 함수 {ex.entry}</span>}
      </p>
      <div className="builder">
        <section className="panel">
          <h2>실행하면</h2>
          <dl className="kv">
            <dt>📥 요청되는 값</dt>
            <dd>
              설정값: {keys.length ? keys.join(", ") : "없음"}<br />
              필요한 탭: {needTabs.length ? needTabs.map((t) => `「${t}」`).join(", ") : "없음"}<br />
              선택한 칸: {info.selection ? "필요(PC에서 「자동화」 메뉴로 실행)" : "없음"}<br />
              함수 입력값: {info.params.length ? info.params.join(", ") : "없음"}
            </dd>
            <dt>📍 적용되는 위치</dt>
            <dd>{info.services.length ? info.services.join(", ") : "없음"}{info.createdTabs.length ? ` (없으면 새 탭: ${info.createdTabs.map((t) => `「${t}」`).join(", ")})` : ""}</dd>
            <dt>📤 응답값</dt>
            <dd>실행 URL 결과 화면에 함수가 돌려준 값·실행 기록·바뀐 곳(줄 수 변화, 보낸 메일 수)이 표시됩니다.</dd>
          </dl>
        </section>
        {(ex.needsSelection || ex.usesActiveSheet) && (
          <section className="panel warn">
            <h2>실행 방법 주의</h2>
            {ex.needsSelection
              ? <p>이 예제는 <b>시트에서 칸을 선택한 뒤</b> 실행하는 코드입니다. 실행 URL에는 선택한 칸이 없으니, 등록 후 PC에서 파일을 열고 위쪽 <b>「자동화」 메뉴</b>로 실행하세요.</p>
              : <p>이 예제는 <b>열려 있는 탭</b>을 기준으로 동작합니다. 실행 URL을 열면 <b>실행할 탭을 고르는 버튼</b>이 나옵니다.</p>}
          </section>
        )}
        {ex.settings.length > 0 && (
          <section className="panel warn">
            <h2>먼저 넣어야 할 값</h2>
            <ul className="plain">{ex.settings.map((s) => <li key={s}><span className="tag tag-warn">스크립트 속성</span> <code>{s}</code></li>)}</ul>
            <p className="small">저장·등록한 뒤 「내 스크립트」의 <b>🔑 설정값 넣기</b> 버튼(또는 실행 URL 첫 화면의 링크)으로 넣으세요. 값은 구글 안 「스크립트 속성」에만 저장되고, 이 사이트·드라이브에는 남지 않습니다. 코드에 직접 적지 마세요.</p>
          </section>
        )}
        <section className="panel">
          <h2>코드</h2>
          <CodeEditor value={code} onChange={setCode} extra={
            <SaveToMine taskId={`example:${ex.id}`} config={{ exampleId: ex.id, entry: ex.entry, container: ex.container }} code={code} defaultName={`${ex.id} ${ex.title}`.slice(0, 60)} />
          } />
          <p className="muted small">저장한 뒤 「내 스크립트」에서 {KIND_LABEL[ex.container]}{ex.container === "standalone" ? "" : "에"} 등록하면 나만 여는 실행 URL이 생깁니다. 예제 코드는 원본 그대로이며 구글 환경에서 실행해 보지 않았습니다.</p>
        </section>
        <section className="panel">
          <h2>설명 <a className="link small-link" href={ex.source} target="_blank" rel="noreferrer">원본 보기</a></h2>
          <MiniMarkdown src={ex.readme.replace(/^#\s+.*\n/, "")} />
        </section>
      </div>
    </>
  );
}
