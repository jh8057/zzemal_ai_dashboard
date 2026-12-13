import type { Metadata } from "next";
import "./globals.css";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";

// 링크를 카카오톡·슬랙·링크드인 등에 붙여넣으면 뜨는 미리보기(Open Graph) 정보예요.
// 이미지 주소는 절대 경로여야 해서 배포 주소를 써요. 다른 주소로 배포하면 SITE_URL 로 바꿔요.
const SITE_URL = (process.env.SITE_URL ?? "https://jh8057.github.io/zzemal_ai_dashboard").replace(/\/$/, "");
const TITLE = "기록 대시보드 · 개인 데이터 에이전트";
const DESCRIPTION = "일기는 내 컴퓨터에, 숫자만 웹으로. 로컬 에이전트가 노트 본문을 읽지 않고 분류해 통계만 보여줘요.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: `${SITE_URL}/`,
    siteName: "기록 대시보드",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: `${SITE_URL}/og.png`, width: 1200, height: 630, alt: "일기는 내 컴퓨터에, 숫자만 웹으로" }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [`${SITE_URL}/og.png`],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // 저장된 테마를 첫 그림 전에 html 에 붙여서, 서버 HTML 과 data-theme 이 달라도 괜찮다고 알려요.
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
