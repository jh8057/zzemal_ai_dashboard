import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "기록 대시보드 · 개인 데이터 에이전트",
  description: "원문은 로컬에 두고, 에이전트가 가공한 통계만 보여주는 개인 기록 대시보드",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
