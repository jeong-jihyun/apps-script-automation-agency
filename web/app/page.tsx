import Link from "next/link";
import { TASKS } from "@/lib/tasks";

export default function Home() {
  return (
    <>
      <section className="hero">
        <p className="eyebrow">구글 시트 · 앱스 스크립트</p>
        <h1>
          반복 업무, <em>코드 한 장</em>으로 끝내세요
        </h1>
        <p className="lead">
          하고 싶은 작업을 고르고 시트 이름만 넣으면, 붙여넣어 바로 쓸 수 있는 앱스 스크립트 코드와
          필요한 권한·주의사항을 함께 알려 드립니다.
        </p>
        <ol className="steps">
          <li><b>1</b> 작업 고르기</li>
          <li><b>2</b> 설정 입력</li>
          <li><b>3</b> 코드 복사·붙여넣기</li>
        </ol>
      </section>

      <section id="tasks" className="section">
        <h2>어떤 일을 자동화할까요?</h2>
        <div className="grid">
          {TASKS.map((t) => (
            <Link key={t.id} href={`/tasks/${t.id}`} className="card">
              <span className="card-ic" aria-hidden>{t.icon}</span>
              <span className="card-body">
                <strong>{t.name}</strong>
                <span>{t.summary}</span>
                <small>예: {t.example}</small>
              </span>
              <span className="chev" aria-hidden>›</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
