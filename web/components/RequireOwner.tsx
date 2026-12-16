"use client";
import Link from "next/link";
import { useAuth } from "./AuthProvider";

/** 소유자 로그인 전에는 안내만 보여 준다. */
export default function RequireOwner({ children }: { children: React.ReactNode }) {
  const { ready, token, allowed } = useAuth();
  if (!ready) return null;
  if (!token) return (
    <section className="panel"><p>내 스크립트는 내 구글 드라이브에 보관됩니다. 먼저 로그인해 주세요.</p>
      <Link className="btn btn-primary" href="/settings">설정에서 로그인</Link></section>
  );
  if (allowed !== true) return <section className="panel"><p className="muted">소유자 계정인지 확인하는 중…</p></section>;
  return <>{children}</>;
}
