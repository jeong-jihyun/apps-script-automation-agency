import type { Metadata } from "next";
import SettingsView from "@/components/SettingsView";

export const metadata: Metadata = { title: "설정 — 시트 자동화 도우미" };

export default function SettingsPage() {
  return (
    <article className="detail">
      <h1>설정</h1>
      <p className="lead">구글 연결과 보관 장소를 관리합니다. 설정·스크립트는 내 구글 드라이브의 「시트 자동화 도우미」 폴더에만 저장됩니다.</p>
      <SettingsView />
    </article>
  );
}
