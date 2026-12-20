import fs from "node:fs";
import path from "node:path";

import sample from "@/data/stats.sample.json";
import notesSample from "@/data/notes.sample.json";
import nudgeSample from "@/data/nudge.sample.json";
import monthlySample from "@/data/monthly.sample.json";
import weeklySample from "@/data/weekly.sample.json";

import type { Interests } from "./interests";
import { isLocalMode } from "./mode";
import type { NoteEntry } from "./notes";

export { isLocalMode };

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
  // 주별 노트 수·기록한 날 수·기분 개수, 빈 주는 0 (agent/scan.py build_week_flow)
  byWeek?: { week: string; from: string; count: number; days: number; moods: Record<string, number> }[];
  // 달마다 요일별(월~일) 노트 수와 기분 개수, 날짜는 담지 않아요 (agent/scan.py build_weekday_flow)
  weekdayByMonth?: { month: string; notes: number[]; moods: Record<string, number[]> }[];
  // 비공개가 아닌 노트의 태그만, 2번 이상 나온 것만 (agent/scan.py build_tag_map)
  tags?: { tag: string; count: number }[];
  tagLinks?: { a: string; b: string; count: number }[];
  // 위 tags에 든 태그만 달별로 센 수 (agent/scan.py build_tag_map)
  tagsByMonth?: { month: string; counts: Record<string, number> }[];
  /** 관심 분야. 규칙에 [interests] 가 없으면 빠져요. */
  interests?: Interests;
};

export type DataMode =
  | { kind: "sample" }
  | { kind: "local" }
  // 로컬 모드를 켰지만 파일이 없거나 읽지 못해 샘플로 돌아간 경우
  | { kind: "local-missing"; reason: string };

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

/** agent/vault_agent/weekly.py build_weekly 결과. 날짜·기분·태그 개수만 담겨요. */
export type WeeklyReport = {
  week: string;
  from: string;
  to: string;
  generatedAt: string;
  notes: number;
  prevNotes: number;
  daysWritten: number;
  dayFlags: number[];
  byLevel: Record<Level, number>;
  moods: { mood: string; count: number; prev: number }[];
  topTags: { tag: string; count: number }[];
  newTags: string[];
};

/**
 * 주간 회고. 로컬 모드면 private/weekly.local.json 을 읽고, 없으면 카드를 숨겨요(null).
 * 로컬 모드가 아니면 가짜 보관함으로 만든 샘플 한 주를 보여줘요.
 */
export function loadWeekly(env: NodeJS.ProcessEnv = process.env): { report: WeeklyReport; sample: boolean } | null {
  if (!isLocalMode(env)) return { report: weeklySample as WeeklyReport, sample: true };
  try {
    const raw = fs.readFileSync(path.join(privateDir(env), "weekly.local.json"), "utf-8");
    return { report: JSON.parse(raw) as WeeklyReport, sample: false };
  } catch {
    return null;
  }
}

/** agent/vault_agent/weekly.py build_monthly 결과. 날짜 목록 없이 개수만 담겨요. */
export type MonthlyReport = {
  month: string;
  from: string;
  to: string;
  generatedAt: string;
  notes: number;
  prevNotes: number;
  daysWritten: number;
  prevDaysWritten: number;
  daysInMonth: number;
  longestStreak: number;
  byWeekday: number[];
  byLevel: Record<Level, number>;
  moods: { mood: string; count: number; prev: number }[];
  topTags: { tag: string; count: number }[];
  newTags: string[];
};

/**
 * 월간 회고. 로컬 모드면 private/monthly.local.json 을 읽고, 없으면 카드를 숨겨요(null).
 * 로컬 모드가 아니면 가짜 보관함으로 만든 샘플 한 달을 보여줘요.
 */
export function loadMonthly(env: NodeJS.ProcessEnv = process.env): { report: MonthlyReport; sample: boolean } | null {
  if (!isLocalMode(env)) return { report: monthlySample as MonthlyReport, sample: true };
  try {
    const raw = fs.readFileSync(path.join(privateDir(env), "monthly.local.json"), "utf-8");
    return { report: JSON.parse(raw) as MonthlyReport, sample: false };
  } catch {
    return null;
  }
}

/** agent/vault_agent/nudge.py build_nudge 결과. 기록 공백·연속 기록·힘든 기분 흐름. */
export type NudgeReport = {
  /** 계산한 날 YYYY-MM-DD */
  today: string;
  lastDay: string | null;
  gapDays: number | null;
  streak: number;
  lowMoodRun: number;
  lowMoods: string[];
  nudge: boolean;
  messages: string[];
};

/**
 * 기록 알림. 로컬 모드면 private/nudge.local.json 을 읽고, 없으면 null 이에요.
 * 로컬 모드가 아니면 가짜 보관함으로 만든 샘플을 보여줘요.
 */
export function loadNudge(env: NodeJS.ProcessEnv = process.env): { report: NudgeReport; sample: boolean } | null {
  if (!isLocalMode(env)) return { report: nudgeSample as NudgeReport, sample: true };
  try {
    const raw = fs.readFileSync(path.join(privateDir(env), "nudge.local.json"), "utf-8");
    return { report: JSON.parse(raw) as NudgeReport, sample: false };
  } catch {
    return null;
  }
}

export const LEVEL_LABEL: Record<Level, string> = {
  private: "비공개",
  summary: "요약만",
  public: "공개 후보",
};

/**
 * 노트 목록(/notes). 로컬 모드면 private/notes.local.json 을 읽고, 없으면 null 이에요.
 * 로컬 모드가 아니면 가짜 보관함 노트 목록을 보여줘요.
 */
export function loadNotes(env: NodeJS.ProcessEnv = process.env): { notes: NoteEntry[]; sample: boolean } | null {
  if (!isLocalMode(env)) return { notes: notesSample as NoteEntry[], sample: true };
  try {
    const raw = fs.readFileSync(path.join(privateDir(env), "notes.local.json"), "utf-8");
    return { notes: JSON.parse(raw) as NoteEntry[], sample: false };
  } catch {
    return null;
  }
}
