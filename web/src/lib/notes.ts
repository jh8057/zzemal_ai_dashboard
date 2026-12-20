/**
 * 노트 목록 화면(/notes)의 거르기. 대시보드 숫자를 누르면 같은 조건의 노트만 보여 줘요.
 * 다른 모듈을 런타임에 가져오지 않아서 node --test 로 바로 시험해요.
 */
import type { Level } from "./stats";

/** agent/vault_agent/scan.py build_note_index 결과 한 줄. 본문·제목은 없어요. */
export type NoteEntry = {
  path: string;
  folder: string;
  level: Level;
  day: string | null;
  month: string | null;
  mood: string | null;
  tags: string[];
  /** 관심 분야(규칙 interests). 비공개 노트는 늘 빈 목록이에요. 예전 목록에는 없을 수 있어요. */
  areas?: string[];
  review: "needs_review" | "conflict" | null;
  hasFrontmatter: boolean;
};

/** 확인 종류: 확인 필요, 더 엄격하게 둔 노트, frontmatter 없음 */
export type ReviewFilter = "needs_review" | "conflict" | "no-frontmatter";

export type NoteFilter = {
  level?: Level;
  folder?: string;
  month?: string;
  mood?: string;
  tag?: string;
  area?: string;
  review?: ReviewFilter;
};

export const FILTER_KEYS = ["level", "folder", "month", "mood", "tag", "area", "review"] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

const LEVELS: Level[] = ["private", "summary", "public"];
const REVIEWS: ReviewFilter[] = ["needs_review", "conflict", "no-frontmatter"];

export const REVIEW_LABEL: Record<ReviewFilter, string> = {
  needs_review: "확인 필요",
  conflict: "더 엄격하게 둔 노트",
  "no-frontmatter": "frontmatter 없음",
};

type Params = { get(name: string): string | null };

/** 주소의 ?level=…&month=… 를 읽어요. 모르는 값은 버려요. */
export function parseFilter(params: Params): NoteFilter {
  const f: NoteFilter = {};
  const level = params.get("level");
  if (level && (LEVELS as string[]).includes(level)) f.level = level as Level;
  const review = params.get("review");
  if (review && (REVIEWS as string[]).includes(review)) f.review = review as ReviewFilter;
  const month = params.get("month");
  if (month && /^\d{4}-\d{2}$/.test(month)) f.month = month;
  for (const key of ["folder", "mood", "tag", "area"] as const) {
    const v = params.get(key)?.trim();
    if (v) f[key] = v;
  }
  return f;
}

export function matches(n: NoteEntry, f: NoteFilter): boolean {
  if (f.level && n.level !== f.level) return false;
  if (f.folder && n.folder !== f.folder) return false;
  if (f.month && n.month !== f.month) return false;
  if (f.mood && n.mood !== f.mood) return false;
  if (f.tag && !n.tags.includes(f.tag)) return false;
  if (f.area && !(n.areas ?? []).includes(f.area)) return false;
  if (f.review === "no-frontmatter" && n.hasFrontmatter) return false;
  if ((f.review === "needs_review" || f.review === "conflict") && n.review !== f.review) return false;
  return true;
}

export function filterNotes(notes: NoteEntry[], f: NoteFilter): NoteEntry[] {
  return notes.filter((n) => matches(n, f));
}

/** /notes?… 주소. 링크는 next/link 가 basePath 를 붙여요. */
export function notesHref(f: NoteFilter): string {
  const q = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const v = f[key];
    if (v) q.set(key, v);
  }
  const s = q.toString();
  return s ? `/notes?${s}` : "/notes";
}

/** 조건 하나를 뺀 조건. 칩의 × 버튼에 써요. */
export function without(f: NoteFilter, key: FilterKey): NoteFilter {
  const next = { ...f };
  delete next[key];
  return next;
}

export function isEmptyFilter(f: NoteFilter): boolean {
  return FILTER_KEYS.every((k) => !f[k]);
}
