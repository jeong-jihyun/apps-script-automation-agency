import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { AuthProvider, HeaderAuth } from "@/components/AuthProvider";

export const metadata: Metadata = {
  title: "시트 자동화 도우미 — 앱스 스크립트 코드 만들기",
  description: "구글 시트 반복 업무를 앱스 스크립트 코드로 직접 만들어 쓰는 무료 도구",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#172B3A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <AuthProvider>
        <header className="top">
          <div className="wrap top-in">
            <Link href="/" className="brand">
              <span className="logo" aria-hidden>⚙</span>
              <span>시트 자동화 도우미</span>
            </Link>
            <nav className="nav">
              <Link href="/#tasks">작업</Link>
              <Link href="/examples">예제</Link>
              <Link href="/scripts">내 스크립트</Link>
              <Link href="/settings">설정</Link>
              <HeaderAuth />
            </nav>
          </div>
        </header>
        <main className="wrap main">{children}</main>
        <footer className="foot">
          <div className="wrap">
            <p>만들어 주는 코드는 시작용 초안이며, 구글 환경에서 실행해 보지 않았습니다. 꼭 사본 시트에서 먼저 시험하세요.</p>
            <p>설정·스크립트는 이 브라우저와 내 구글 드라이브에만 저장되며, 이 사이트의 서버에는 저장하지 않습니다.</p>
            <p><Link className="link" href="/guide">사용 안내</Link></p>
          </div>
        </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
