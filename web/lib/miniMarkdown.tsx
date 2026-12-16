// 예제 README를 화면에 보여 주는 아주 작은 마크다운 표시기(HTML을 그대로 넣지 않아 안전).
import React from "react";

function inline(text: string, key: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[([^\]]+)\]\(([^)\s]+)\))/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<code key={key + i}>{m[1].slice(1, -1)}</code>);
    else if (m[2]) out.push(<b key={key + i}>{m[2].slice(2, -2)}</b>);
    else if (m[3]) {
      const href = m[5];
      out.push(/^https:\/\//.test(href) ? <a key={key + i} className="link" href={href} target="_blank" rel="noreferrer">{m[4]}</a> : <span key={key + i}>{m[4]}</span>);
    }
    last = re.lastIndex; i++;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function MiniMarkdown({ src }: { src: string }) {
  const lines = src.replace(/\r/g, "").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0, k = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) {
      const buf: string[] = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++; blocks.push(<pre key={k++} className="log">{buf.join("\n")}</pre>); continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(l);
    if (h) { const lvl = Math.min(h[1].length + 1, 4); blocks.push(React.createElement(`h${lvl}`, { key: k++, className: "md-h" }, inline(h[2], `h${k}`))); i++; continue; }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l);
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        const t = lines[i].replace(/^\s*([-*]|\d+\.)\s+/, "");
        const nested = /^\s{2,}/.test(lines[i]);
        items.push(<li key={i} className={nested ? "md-nested" : ""}>{inline(t, `li${i}`)}</li>); i++;
      }
      blocks.push(ordered ? <ol key={k++} className="md-list">{items}</ol> : <ul key={k++} className="md-list">{items}</ul>); continue;
    }
    if (/^\|/.test(l)) { while (i < lines.length && /^\|/.test(lines[i])) i++; continue; } // 표는 생략
    if (!l.trim()) { i++; continue; }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#|```|\s*([-*]|\d+\.)\s|\|)/.test(lines[i])) para.push(lines[i++]);
    blocks.push(<p key={k++}>{inline(para.join(" "), `p${k}`)}</p>);
  }
  return <div className="md">{blocks}</div>;
}
