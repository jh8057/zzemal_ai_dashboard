import type { NextConfig } from "next";

// GitHub Pages용 정적 빌드: STATIC_EXPORT=1 일 때만 켜져요(.github/workflows/pages.yml).
// 정적 파일만 올라가서 샘플 통계만 보이고, 서버가 필요한 /api/ask 는 빌드에서 빠져요.
const staticExport = process.env.STATIC_EXPORT === "1";
const basePath = process.env.PAGES_BASE_PATH ?? "";

const nextConfig: NextConfig = staticExport
  ? {
      output: "export",
      basePath,
      trailingSlash: true,
      images: { unoptimized: true },
      // 정적 내보내기는 Cache Components / Partial Prefetching 을 아직 지원하지 않아요.
      cacheComponents: false,
      partialPrefetching: false,
      env: { NEXT_PUBLIC_STATIC_EXPORT: "1" },
    }
  : {
      cacheComponents: true,
      partialPrefetching: true,
    };

export default nextConfig;
