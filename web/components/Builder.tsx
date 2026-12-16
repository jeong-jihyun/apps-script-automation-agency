"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { GENERATORS, type Config } from "@/lib/generators";
import { checkSyntax, type CheckResult } from "@/lib/syntax";
import type { Cell, Grid, MockResult } from "@/lib/mockGas";

const TIMEOUT_MS = 3000;

function cellText(v: Cell) {
  if (v instanceof Date) return v.toLocaleString("ko-KR");
  return String(v ?? "");
}
function gridToCsv(g: Grid) {
  return g.map((r) => r.map(cellText).join(",")).join("\n");
}
function csvToGrid(s: string): Grid {
  return s.split(/\r?\n/).filter((l) => l.trim() !== "").map((l) =>
    l.split(",").map((x) => (x.trim() !== "" && !isNaN(Number(x)) && !/^0\d/.test(x.trim()) ? Number(x) : x))
  );
}

function Table({ g }: { g: Grid }) {
  if (!g.length) return <p className="muted">(빈 시트)</p>;
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <tbody>
          {g.map((r, i) => (
            <tr key={i}>
              <th scope="row">{i + 1}</th>
              {r.map((v, j) => <td key={j}>{cellText(v)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Builder({ taskId }: { taskId: string }) {
  const gen = GENERATORS[taskId];
  const [cfg, setCfg] = useState<Config>(gen.defaults);
  const errors = gen.validate(cfg);
  const generated = useMemo(() => (errors.length ? "" : gen.generate(cfg)), [cfg, errors.length, gen]);
  const [code, setCode] = useState(generated);
  const [edited, setEdited] = useState(false);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [fmtMsg, setFmtMsg] = useState("");
  const [copied, setCopied] = useState(false);

  const sample = useMemo(() => gen.sample(cfg), [cfg, gen]);
  const firstSheet = Object.keys(sample.sheets)[0];
  const [csv, setCsv] = useState(gridToCsv(sample.sheets[firstSheet]));
  const [entry, setEntry] = useState(sample.entry);
  const [run, setRun] = useState<MockResult | null>(null);
  const [running, setRunning] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  // 설정을 바꾸면(직접 고치지 않았을 때) 코드와 예제를 새로 만든다.
  useEffect(() => {
    if (!edited && generated) setCode(generated);
  }, [generated, edited]);
  useEffect(() => {
    setCsv(gridToCsv(sample.sheets[firstSheet]));
    setEntry(sample.entry);
  }, [sample, firstSheet]);
  useEffect(() => () => workerRef.current?.terminate(), []);

  const lines = code.split("\n").length;
  const errLine = check && !check.ok ? check.line : run && !run.ok ? run.errorLine : undefined;
  const funcs = useMemo(() => checkSyntax(code).functions, [code]);

  const set = (k: string, v: string | number | boolean) => setCfg((c) => ({ ...c, [k]: v }));

  function doCheck() {
    setCheck(checkSyntax(code));
    setFmtMsg("");
  }
  async function doFormat() {
    setFmtMsg("정리하는 중…");
    const { formatCode } = await import("@/lib/format");
    const r = await formatCode(code);
    if (r.ok) {
      setCode(r.code);
      setEdited(true);
      setFmtMsg("코드 모양을 정리했습니다.");
      setCheck(checkSyntax(r.code));
    } else {
      setFmtMsg(r.message + (r.line ? ` (${r.line}번째 줄)` : ""));
      setCheck(checkSyntax(code));
    }
  }
  function resetCode() {
    setEdited(false);
    setCode(generated);
    setCheck(null);
    setFmtMsg("");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      taRef.current?.select();
      document.execCommand("copy");
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }
  function jump(line: number) {
    const ta = taRef.current;
    if (!ta) return;
    const pos = code.split("\n").slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
    ta.focus();
    ta.setSelectionRange(pos, pos);
    ta.scrollTop = Math.max(0, (line - 4) * 21);
  }
  function doRun() {
    const c = checkSyntax(code);
    setCheck(c);
    if (!c.ok) return;
    workerRef.current?.terminate();
    const w = new Worker(new URL("../lib/mock.worker.ts", import.meta.url));
    workerRef.current = w;
    setRunning(true);
    setRun(null);
    const timer = setTimeout(() => {
      w.terminate();
      setRunning(false);
      setRun({ ok: false, error: `${TIMEOUT_MS / 1000}초 안에 끝나지 않아 멈췄습니다. 끝나지 않는 반복이 있는지 확인하세요.`, logs: [], mails: [], triggers: [], sheets: {}, ms: TIMEOUT_MS });
    }, TIMEOUT_MS);
    w.onmessage = (e: MessageEvent<MockResult>) => {
      clearTimeout(timer);
      setRun(e.data);
      setRunning(false);
      w.terminate();
    };
    w.postMessage({ code, entry, sheets: { ...sample.sheets, [firstSheet]: csvToGrid(csv) }, triggers: sample.triggers, event: sample.event });
  }

  return (
    <div className="builder">
      <section className="panel">
        <h2><span className="num">1</span> 설정 입력</h2>
        <div className="form">
          {gen.fields.map((f) => (
            <label key={f.key} className={f.type === "bool" ? "fld fld-bool" : "fld"}>
              {f.type === "bool" ? (
                <>
                  <input type="checkbox" checked={Boolean(cfg[f.key])} onChange={(e) => set(f.key, e.target.checked)} />
                  <span>{f.label}</span>
                </>
              ) : (
                <>
                  <span className="fld-label">{f.label}</span>
                  <input
                    type={f.type === "number" ? "number" : "text"}
                    inputMode={f.type === "number" ? "numeric" : undefined}
                    min={f.type === "number" ? f.min : undefined}
                    max={f.type === "number" ? f.max : undefined}
                    value={String(cfg[f.key] ?? "")}
                    placeholder={f.type === "text" ? f.placeholder : undefined}
                    onChange={(e) => set(f.key, f.type === "number" ? Number(e.target.value) : e.target.value)}
                  />
                </>
              )}
              {f.help && <small className="help">{f.help}</small>}
            </label>
          ))}
        </div>
        {errors.length > 0 && (
          <ul className="msg msg-err" role="alert">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        )}
        {edited && (
          <p className="msg msg-warn">코드를 직접 고친 상태라 설정을 바꿔도 코드가 바뀌지 않습니다. <button className="link" onClick={resetCode}>설정대로 다시 만들기</button></p>
        )}
      </section>

      <section className="panel">
        <h2><span className="num">2</span> 코드 확인·수정</h2>
        <div className="toolbar">
          <button className="btn" onClick={doCheck}>구문 검사</button>
          <button className="btn" onClick={doFormat}>코드 정렬</button>
          <button className="btn btn-primary" onClick={copy} disabled={!code}>{copied ? "복사됨 ✓" : "코드 복사"}</button>
        </div>
        <div className="editor">
          <div className="gutter" ref={gutterRef} aria-hidden>
            {Array.from({ length: lines }, (_, i) => (
              <div key={i} className={errLine === i + 1 ? "ln ln-err" : "ln"}>{i + 1}</div>
            ))}
          </div>
          <textarea
            ref={taRef}
            value={code}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label="앱스 스크립트 코드"
            onScroll={(e) => { if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop; }}
            onChange={(e) => { setCode(e.target.value); setEdited(true); setCheck(null); }}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                e.preventDefault();
                const t = e.currentTarget, s = t.selectionStart, en = t.selectionEnd;
                const v = code.slice(0, s) + "  " + code.slice(en);
                setCode(v); setEdited(true);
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
            {check.line && <> <button className="link" onClick={() => jump(check.line!)}>해당 줄로 이동</button></>}
          </div>
        ))}
        <p className="muted small">구문 검사는 문법만 봅니다. 시트 이름이 맞는지, 권한이 있는지는 실제 구글 환경에서만 확인할 수 있습니다.</p>
      </section>

      <section className="panel">
        <h2><span className="num">3</span> 가짜 시트로 모의 실행</h2>
        <p className="muted small">브라우저 안 예제 표로만 돌려 봅니다. 구글 계정에 연결하지 않고, 메일·예약은 실제로 보내거나 걸지 않고 기록만 보여 줍니다.</p>
        <label className="fld">
          <span className="fld-label">예제 시트 「{firstSheet}」 내용 (쉼표로 칸 구분)</span>
          <textarea className="csv" value={csv} onChange={(e) => setCsv(e.target.value)} rows={Math.min(8, csv.split("\n").length + 1)} spellCheck={false} />
        </label>
        <div className="toolbar">
          <label className="fld fld-inline">
            <span className="fld-label">실행할 함수</span>
            <select value={entry} onChange={(e) => setEntry(e.target.value)}>
              {(funcs.length ? funcs : [entry]).map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <button className="btn btn-primary" onClick={doRun} disabled={running || !code}>{running ? "실행 중…" : "모의 실행"}</button>
        </div>
        {sample.event !== undefined && entry === sample.entry && (
          <p className="muted small">설문 응답 예시: {JSON.stringify((sample.event as { namedValues: unknown }).namedValues)}</p>
        )}

        {run && (
          <div className="result">
            {run.ok ? (
              <p className="msg msg-ok"><b>모의 실행 완료</b> · {run.ms}ms</p>
            ) : (
              <p className="msg msg-err" role="alert">
                <b>실행 중 오류</b>{run.errorLine ? ` · ${run.errorLine}번째 줄` : ""}: {run.error}
                {run.errorLine && <> <button className="link" onClick={() => jump(run.errorLine!)}>해당 줄로 이동</button></>}
              </p>
            )}
            {run.logs.length > 0 && (
              <>
                <h3>실행 기록</h3>
                <pre className="log">{run.logs.join("\n")}</pre>
              </>
            )}
            {run.mails.length > 0 && (
              <>
                <h3>보냈을 메일 (실제로 보내지 않음)</h3>
                {run.mails.map((m, i) => (
                  <div key={i} className="mail"><b>받는 사람</b> {m.to}<br /><b>제목</b> {m.subject}<pre>{m.body}</pre></div>
                ))}
              </>
            )}
            {(run.triggers.length > 0 || sample.triggers) && (
              <>
                <h3>예약 목록 (실제로 걸지 않음)</h3>
                <ul className="plain">
                  {run.triggers.map((t) => <li key={t.id}><span className="tag">{t.handler}</span> {t.kind} {t.detail}</li>)}
                  {run.triggers.length === 0 && <li className="muted">예약 없음</li>}
                </ul>
              </>
            )}
            {Object.entries(run.sheets).map(([name, g]) => (
              <div key={name}>
                <h3>실행 후 시트 「{name}」</h3>
                <Table g={g} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
