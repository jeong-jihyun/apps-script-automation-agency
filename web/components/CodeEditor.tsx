"use client";
import { useEffect, useRef, useState } from "react";
import { checkSyntax, type CheckResult } from "@/lib/syntax";

type Props = {
  value: string;
  onChange: (v: string) => void;
  /** 오류 줄을 빨갛게 표시 (모의 실행 오류 등 바깥에서 알려 줄 때) */
  errorLine?: number;
  /** {line, n}: n이 바뀔 때마다 그 줄로 이동 */
  jump?: { line: number; n: number } | null;
  extra?: React.ReactNode;
  readOnly?: boolean;
  label?: string;
};

/** 줄 번호 편집기 + 구문 검사 + 코드 정렬 + 복사. */
export default function CodeEditor({ value, onChange, errorLine, jump, extra, readOnly, label = "앱스 스크립트 코드" }: Props) {
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [fmtMsg, setFmtMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const gutterRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const lines = value.split("\n").length;
  const errLine = check && !check.ok ? check.line : errorLine;

  function goto(line: number) {
    const ta = taRef.current;
    if (!ta) return;
    const pos = value.split("\n").slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
    ta.focus();
    ta.setSelectionRange(pos, pos);
    ta.scrollTop = Math.max(0, (line - 4) * 21);
  }
  useEffect(() => { if (jump) goto(jump.line); }, [jump?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  function doCheck() { setCheck(checkSyntax(value)); setFmtMsg(""); }
  async function doFormat() {
    setFmtMsg("정리하는 중…");
    const { formatCode } = await import("@/lib/format");
    const r = await formatCode(value);
    if (r.ok) { onChange(r.code); setFmtMsg("코드 모양을 정리했습니다."); setCheck(checkSyntax(r.code)); }
    else { setFmtMsg(r.message + (r.line ? ` (${r.line}번째 줄)` : "")); setCheck(checkSyntax(value)); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(value); }
    catch { taRef.current?.select(); document.execCommand("copy"); }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <>
      <div className="toolbar">
        <button className="btn" onClick={doCheck}>구문 검사</button>
        {!readOnly && <button className="btn" onClick={doFormat}>코드 정렬</button>}
        <button className="btn" onClick={copy} disabled={!value}>{copied ? "복사됨 ✓" : "코드 복사"}</button>
        {extra}
      </div>
      <div className="editor">
        <div className="gutter" ref={gutterRef} aria-hidden>
          {Array.from({ length: lines }, (_, i) => (
            <div key={i} className={errLine === i + 1 ? "ln ln-err" : "ln"}>{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={taRef}
          value={value}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-label={label}
          onScroll={(e) => { if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop; }}
          onChange={(e) => { onChange(e.target.value); setCheck(null); }}
          onKeyDown={(e) => {
            if (e.key === "Tab" && !readOnly) {
              e.preventDefault();
              const t = e.currentTarget, s = t.selectionStart, en = t.selectionEnd;
              onChange(value.slice(0, s) + "  " + value.slice(en));
              requestAnimationFrame(() => t.setSelectionRange(s + 2, s + 2));
            }
          }}
        />
      </div>
      {fmtMsg && <p className="msg">{fmtMsg}</p>}
      {check && (check.ok ? (
        <div className="msg msg-ok" role="status">
          <b>구문 오류 없음</b> · 함수 {check.functions.length}개: {check.functions.join(", ") || "없음"}
          {check.warnings.length > 0 && <ul>{check.warnings.map((w) => <li key={w}>⚠ {w}</li>)}</ul>}
        </div>
      ) : (
        <div className="msg msg-err" role="alert">
          <b>구문 오류</b>{check.line ? ` · ${check.line}번째 줄 ${check.column}번째 칸` : ""}: {check.message}
          {check.line && <> <button className="link" onClick={() => goto(check.line!)}>해당 줄로 이동</button></>}
        </div>
      ))}
    </>
  );
}
