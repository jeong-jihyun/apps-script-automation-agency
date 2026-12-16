import type { Metadata } from "next";
import Link from "next/link";
import { KEY_GUIDE } from "@/lib/keyGuide";

export const metadata: Metadata = { title: "사용 안내 — 시트 자동화 도우미" };

const FIRST = [
  ["구글 클라우드 로그인 설정", "처음 한 번. 클라이언트 ID를 만들어 「설정」에 붙여넣습니다. (이미 끝났다면 건너뜀)"],
  ["구글로 로그인", "「설정」 → 구글로 로그인. 소유자 계정만 쓸 수 있고, 다른 계정은 자동으로 로그아웃됩니다."],
  ["Apps Script API 켜기", "script.google.com/home/usersettings 에서 「Google Apps Script API」를 사용으로. 켠 뒤 1~2분 기다립니다."],
  ["인증 앱 등록", "Google Authenticator에 「시트자동화도우미」를 추가해 6자리 숫자가 나오게 합니다."],
];
const EVERY = [
  ["작업 고르기", "첫 화면에서 하고 싶은 자동화를 고릅니다."],
  ["설정 입력·모의 실행", "시트 이름·열을 넣고, 가짜 시트로 모의 실행해 결과를 미리 봅니다. 메일·예약은 실제로 일어나지 않습니다."],
  ["내 스크립트로 저장", "드라이브 「시트 자동화 도우미」 폴더에 저장됩니다. 고칠 때마다 새 버전으로 쌓입니다."],
  ["시트에 등록", "내 스크립트 → 구글 파일에 등록 → 「✨ 새 시트 자동으로 만들어 등록」(시트를 직접 만들 필요 없음) → 인증 앱 6자리 → 등록. 이미 있는 시트에 붙이려면 주소를 붙여넣으세요. 다시 올릴 땐 「재등록」(같은 실행 URL 유지)."],
  ["실행", "「▶ 실행 URL」을 열고 ▶ 실행. 처음 한 번은 구글 권한 허용 화면이 나옵니다(「…앱으로 이동」 → 허용). PC에서는 시트 위 「자동화」 메뉴로도 실행됩니다."],
  ["매일 자동 실행(필요할 때)", "예약 기능이 있는 작업은 실행 함수를 install…Trigger로 골라 한 번 실행하면 그다음부터 구글이 알아서 돌립니다."],
];
const FAQ = [
  ["「Google에서 인증하지 않은 앱」이 나와요", "내가 만든 앱이라 정상입니다. 「계속」 또는 빨간 상자 안 「…앱으로 이동」을 누르세요. 파란 「안전한 환경으로 돌아가기」를 누르면 취소됩니다."],
  ["「Apps Script API 설정이 꺼져 있습니다」", "usersettings에서 켠 뒤 1~2분 기다렸다가 새 6자리로 다시 등록하세요."],
  ["「시트를 찾을 수 없습니다: ○○」", "시트 아래 탭 이름이 설정한 이름과 똑같아야 합니다. 탭 이름을 바꾸거나 설정을 고쳐 다시 등록하세요."],
  ["「자동화」 메뉴가 안 보여요", "휴대폰 시트 앱에서는 메뉴가 보이지 않습니다. 실행 URL을 쓰거나 PC·브라우저에서 시트를 여세요."],
  ["실행 URL이 「파일을 열 수 없습니다」라고 해요", "브라우저에 구글 계정이 여러 개 로그인돼 있으면 생길 수 있습니다. 소유자 계정 하나로만 로그인된 창(시크릿 창 등)에서 여세요."],
  ["OTP 숫자가 맞지 않대요", "숫자는 30초마다 바뀝니다. 새 숫자가 나온 직후에 넣으세요. 5번 틀리면 5분 동안 잠깁니다."],
  ["잘못 올렸어요", "내 스크립트 → 버전 기록에서 예전 버전으로 되돌린 뒤 「재등록」하세요. 시트 안의 내가 만든 다른 코드는 건드리지 않습니다."],
];

export default function Guide() {
  return (
    <article className="detail guide">
      <h1>사용 안내</h1>
      <p className="lead">구글 시트 반복 업무를 코드로 만들고, 내 시트에 등록해, 나만 여는 주소로 실행합니다.</p>
      <section className="panel"><h2>처음 한 번만</h2><ol className="steps-list">{FIRST.map(([t, d]) => <li key={t}><b>{t}</b><span>{d}</span></li>)}</ol>
        <p className="small"><Link className="link" href="/settings">설정 열기</Link></p></section>
      <section className="panel"><h2>쓸 때마다</h2><ol className="steps-list">{EVERY.map(([t, d]) => <li key={t}><b>{t}</b><span>{d}</span></li>)}</ol>
        <p className="small"><Link className="link" href="/#tasks">작업 고르러 가기</Link> · <Link className="link" href="/scripts">내 스크립트</Link></p></section>
      <section className="panel"><h2>설정값(API 키 등) 어디서 가져오나</h2>
        <p className="small">값은 내 스크립트 → 등록 줄의 <b>🔑 설정값 넣기</b>(또는 실행 URL 첫 화면 링크)에서 넣습니다. 이름은 대소문자까지 똑같아야 합니다.</p>
        <div className="tbl-wrap"><table className="tbl key-tbl"><tbody>
          {Object.entries(KEY_GUIDE).map(([k, h]) => (
            <tr key={k}><th scope="row"><code>{k}</code></th><td>{h.how}{h.url && <> · <a className="link" href={h.url} target="_blank" rel="noreferrer">바로가기</a></>}</td></tr>
          ))}
        </tbody></table></div>
      </section>
      <section className="panel"><h2>자주 생기는 일</h2>
        {FAQ.map(([q, a]) => <details key={q} className="faq"><summary>{q}</summary><p>{a}</p></details>)}</section>
      <section className="panel warn"><h2>알아 둘 한계</h2>
        <ul className="plain">
          <li><span className="tag tag-warn">주의</span> 만들어 주는 코드는 시작용 초안입니다. 중요한 시트는 사본에서 먼저 시험하세요.</li>
          <li><span className="tag tag-warn">주의</span> 모의 실행은 자주 쓰는 기능만 흉내 냅니다. 권한·한도·실제 시트 구조는 구글에서 실행해야 확인됩니다.</li>
          <li><span className="tag tag-warn">주의</span> 메일 작업은 계정별 하루 발송 한도가 있습니다. 처음엔 시험 모드로 확인하세요.</li>
          <li><span className="tag tag-warn">주의</span> 웹에서 스크립트를 지워도 시트에 등록된 코드는 남습니다. 구글 편집기에서 직접 지우세요.</li>
        </ul></section>
    </article>
  );
}
