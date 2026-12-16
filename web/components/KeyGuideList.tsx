import { keyHelp } from "@/lib/keyGuide";

/** 설정값 이름 목록과 '어디서 가져오나' 안내 */
export default function KeyGuideList({ keys }: { keys: string[] }) {
  return (
    <ul className="plain key-guide">
      {keys.map((k) => {
        const h = keyHelp(k);
        return (
          <li key={k}>
            <div><code>{k}</code> <span className="muted small-inline">{h.label}</span></div>
            <div className="small-inline">{h.how}{h.url && <> · <a className="link" href={h.url} target="_blank" rel="noreferrer">바로가기</a></>}</div>
          </li>
        );
      })}
    </ul>
  );
}
