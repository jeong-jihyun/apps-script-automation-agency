import Link from "next/link";
import { notFound } from "next/navigation";
import { TASKS, getTask } from "@/lib/tasks";

export function generateStaticParams() {
  return TASKS.map((t) => ({ id: t.id }));
}

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = getTask(id);
  if (!t) notFound();
  return (
    <article className="detail">
      <Link href="/#tasks" className="back">‹ 작업 목록</Link>
      <h1><span aria-hidden>{t.icon}</span> {t.name}</h1>
      <p className="lead">{t.summary}</p>
      <p className="muted">예: {t.example}</p>

      <section className="panel">
        <h2>필요한 권한</h2>
        <ul className="plain">
          {t.scopes.map((s) => (
            <li key={s.url}><span className="tag">권한</span> {s.label}</li>
          ))}
        </ul>
      </section>

      <section className="panel warn">
        <h2>적용 전 확인</h2>
        <ul className="plain">
          {t.caution.map((c) => (<li key={c}><span className="tag tag-warn">주의</span> {c}</li>))}
        </ul>
      </section>

      <section className="panel soon">
        <h2>코드 만들기</h2>
        <p className="muted">설정 입력과 코드 생성은 2단계에서 열립니다.</p>
      </section>
    </article>
  );
}
