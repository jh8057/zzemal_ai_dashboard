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
};

// 지금은 가짜 보관함 통계만 읽어요. 실제 보관함 통계는 로컬에서만 연결해요.
export function loadStats(): VaultStats {
  return sample as VaultStats;
}

export const LEVEL_LABEL: Record<Level, string> = {
  private: "비공개",
  summary: "요약만",
  public: "공개 후보",
};
