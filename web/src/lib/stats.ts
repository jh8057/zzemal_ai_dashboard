import fs from "node:fs";
import path from "node:path";

import sample from "@/data/stats.sample.json";

export type Level = "private" | "summary" | "public";

export type VaultStats = {
  source: string;
  generatedAt: string;
  total: number;
  byLevel: Record<Level, number>;
  byFolder: ({ folder: string; total: number } & Record<Level, number>)[];
  byMonth: { month: string; count: number }[];
  needsReview: number;
  conflicts: number;
  missingFrontmatter: number;
  folderOnly: number;
  // frontmatter mood 값만, 월별 개수로만 (agent/scan.py build_mood_flow)
  moods?: string[];
  moodByMonth?: { month: string; counts: Record<string, number> }[];
  // 비공개가 아닌 노트의 태그만, 2번 이상 나온 것만 (agent/scan.py build_tag_map)
  tags?: { tag: string; count: number }[];
  tagLinks?: { a: string; b: string; count: number }[];
};

export type DataMode =
  | { kind: "sample" }
  | { kind: "local" }
  // 로컬 모드를 켰지만 파일이 없거나 읽지 못해 샘플로 돌아간 경우
  | { kind: "local-missing"; reason: string };

/**
 * 로컬 모드: VAULT_LOCAL=1 일 때만 켜져요. 배포 환경(Vercel 등)에서는 값과 상관없이 항상 꺼져요.
 * 실제 통계는 저장소 루트의 private/ (커밋 제외)에서만 읽어요.
 */
export function isLocalMode(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.VERCEL || env.CI) return false;
  return env.VAULT_LOCAL === "1";
}

export function privateDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.VAULT_PRIVATE_DIR ?? path.join(process.cwd(), "..", "private");
}

export function loadStats(env: NodeJS.ProcessEnv = process.env): { stats: VaultStats; mode: DataMode } {
  if (!isLocalMode(env)) {
    return { stats: sample as VaultStats, mode: { kind: "sample" } };
  }
  const file = path.join(privateDir(env), "stats.local.json");
  try {
    const stats = JSON.parse(fs.readFileSync(file, "utf-8")) as VaultStats;
    return { stats, mode: { kind: "local" } };
  } catch {
    return {
      stats: sample as VaultStats,
      mode: { kind: "local-missing", reason: "private/stats.local.json 을 찾지 못했어요" },
    };
  }
}

export type ReviewItem = {
  path: string;
  level: Level;
  kind: "needs_review" | "conflict";
  reasons: string[];
};

/** 확인 필요 목록은 실제 경로가 들어 있어서 로컬 모드에서만 읽어요. 아니면 null 이에요. */
export function loadReviewList(env: NodeJS.ProcessEnv = process.env): ReviewItem[] | null {
  if (!isLocalMode(env)) return null;
  try {
    const raw = fs.readFileSync(path.join(privateDir(env), "review.local.json"), "utf-8");
    return JSON.parse(raw) as ReviewItem[];
  } catch {
    return [];
  }
}

export const LEVEL_LABEL: Record<Level, string> = {
  private: "비공개",
  summary: "요약만",
  public: "공개 후보",
};
