/**
 * 대시보드 기간 필터. 월별 집계만 다루고, 다른 모듈을 가져오지 않아서 클라이언트와 node --test 양쪽에서 써요.
 */
export type MonthCount = { month: string; count: number };
export type MonthMoods = { month: string; counts: Record<string, number> };
export type Range = { from: string; to: string };

/** 통계에 있는 달들(정렬)로 '전체' 범위를 만들어요. 달이 없으면 null. */
export function fullRange(months: string[]): Range | null {
  const sorted = [...months].sort();
  return sorted.length ? { from: sorted[0], to: sorted[sorted.length - 1] } : null;
}

/** 마지막 달부터 거꾸로 n개월. 통계 달이 n개보다 적으면 전체예요. */
export function lastMonths(months: string[], n: number): Range | null {
  const sorted = [...months].sort();
  if (!sorted.length) return null;
  return { from: sorted[Math.max(0, sorted.length - n)], to: sorted[sorted.length - 1] };
}

/** from > to 로 골랐으면 서로 바꿔요. */
export function normalizeRange(r: Range): Range {
  return r.from <= r.to ? r : { from: r.to, to: r.from };
}

export function inRange<T extends { month: string }>(rows: T[], r: Range | null): T[] {
  if (!r) return rows;
  const { from, to } = normalizeRange(r);
  return rows.filter((row) => row.month >= from && row.month <= to);
}

export type PeriodSummary = {
  total: number;
  months: number;
  busiest: MonthCount | null;
  /** 기간 안 감정별 합계, 많은 순 */
  moodTotals: { mood: string; count: number }[];
};

export function summarizePeriod(byMonth: MonthCount[], moodByMonth: MonthMoods[], r: Range | null): PeriodSummary {
  const months = inRange(byMonth, r);
  const busiest = months.reduce<MonthCount | null>((best, m) => (!best || m.count > best.count ? m : best), null);
  const totals = new Map<string, number>();
  for (const row of inRange(moodByMonth, r)) {
    for (const [mood, n] of Object.entries(row.counts)) totals.set(mood, (totals.get(mood) ?? 0) + n);
  }
  return {
    total: months.reduce((sum, m) => sum + m.count, 0),
    months: months.length,
    busiest,
    moodTotals: [...totals].map(([mood, count]) => ({ mood, count })).sort((a, b) => b.count - a.count || a.mood.localeCompare(b.mood)),
  };
}

export function formatMonth(month: string): string {
  const [y, m] = month.split("-");
  return `${y}년 ${Number(m)}월`;
}

export type WeekRow = { week: string; from: string; count: number; days: number; moods: Record<string, number> };

const DAY = 86_400_000;

/** 주의 마지막 날(일요일) YYYY-MM-DD */
export function weekEnd(from: string): string {
  return new Date(Date.parse(`${from}T00:00:00Z`) + 6 * DAY).toISOString().slice(0, 10);
}

/** 기간(달)과 하루라도 겹치는 주만 남겨요. */
export function weeksInRange(weeks: WeekRow[], r: Range | null): WeekRow[] {
  if (!r) return weeks;
  const { from, to } = normalizeRange(r);
  return weeks.filter((w) => weekEnd(w.from).slice(0, 7) >= from && w.from.slice(0, 7) <= to);
}

export type WeekTrend = {
  /** 최근 n주 평균 노트 수 */
  recent: number;
  /** 그 앞 n주 평균. 앞 주가 모자라면 null */
  before: number | null;
  /** 기록이 하나도 없던 주 수 */
  emptyWeeks: number;
  /** 노트가 가장 많은 주 */
  peak: WeekRow | null;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** 마지막 n주와 그 앞 n주의 주 평균을 비교해요. */
export function summarizeWeeks(weeks: WeekRow[], n = 4): WeekTrend {
  const avg = (rows: WeekRow[]) => round1(rows.reduce((s, w) => s + w.count, 0) / rows.length);
  const recentRows = weeks.slice(-n);
  const beforeRows = weeks.slice(-2 * n, -n);
  return {
    recent: recentRows.length ? avg(recentRows) : 0,
    before: beforeRows.length === n ? avg(beforeRows) : null,
    emptyWeeks: weeks.filter((w) => w.count === 0).length,
    peak: weeks.reduce<WeekRow | null>((best, w) => (!best || w.count > best.count ? w : best), null),
  };
}

/** "11.9~11.15" */
export function formatWeek(from: string): string {
  const short = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;
  return `${short(from)}~${short(weekEnd(from))}`;
}

/** 달마다 요일별(월~일) 노트 수와 기분 개수 (agent/scan.py build_weekday_flow) */
export type MonthWeekday = { month: string; notes: number[]; moods: Record<string, number[]> };

export const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"] as const;

export type WeekdaySummary = {
  /** 요일별 노트 수 (월~일) */
  notes: number[];
  /** 요일별 기분 개수: moods 순서대로 */
  moods: Record<string, number[]>;
  /** 노트가 가장 많은 요일 번호, 노트가 없으면 null */
  busiest: number | null;
  /** 기분마다 비율이 가장 높은 요일 (그 기분이 MIN_MOOD_FOR_DAY번 이상일 때만) */
  moodPeaks: { mood: string; day: number; share: number }[];
};

/** 이보다 적게 나온 기분은 '자주 나오는 요일'을 말하지 않아요(우연일 수 있어서). */
export const MIN_MOOD_FOR_DAY = 4;

/** 고른 기간(달)의 요일 패턴을 더해요. */
export function summarizeWeekdays(rows: MonthWeekday[], r: Range | null, moods: string[]): WeekdaySummary {
  const notes = Array(7).fill(0) as number[];
  const moodSums: Record<string, number[]> = Object.fromEntries(moods.map((m) => [m, Array(7).fill(0) as number[]]));
  for (const row of inRange(rows, r)) {
    row.notes.forEach((n, i) => (notes[i] += n));
    for (const m of moods) (row.moods[m] ?? []).forEach((n, i) => (moodSums[m][i] += n));
  }
  const busiest = notes.some((n) => n > 0) ? notes.indexOf(Math.max(...notes)) : null;
  // 요일마다 기분을 적은 개수 (비율의 분모)
  const dayMoodTotals = notes.map((_, i) => moods.reduce((s, m) => s + moodSums[m][i], 0));
  const moodPeaks = moods
    .filter((m) => moodSums[m].reduce((a, b) => a + b, 0) >= MIN_MOOD_FOR_DAY)
    .map((m) => {
      const shares = moodSums[m].map((n, i) => (dayMoodTotals[i] ? n / dayMoodTotals[i] : 0));
      const day = shares.indexOf(Math.max(...shares));
      return { mood: m, day, share: Math.round(shares[day] * 100) / 100 };
    });
  return { notes, moods: moodSums, busiest, moodPeaks };
}

// ---- 주제 흐름: 태그별 월간 추이 ----
export type MonthTags = { month: string; counts: Record<string, number> };
export type TopicLine = { tag: string; total: number; counts: number[] };
export type TopicSummary = {
  /** 기간 안의 모든 달(통계에 없는 달도 0으로 채워요) */
  months: string[];
  /** 기간 안에서 많이 나온 태그, 2번 미만은 빼요 */
  topics: TopicLine[];
  /** 기간 앞쪽 절반보다 뒤쪽 절반에 더 많이 나온 태그 중 가장 많이 는 것 */
  rising: { tag: string; early: number; late: number } | null;
  /** 모든 칸에서 가장 큰 값. 작은 차트들이 같은 높이 기준을 쓰게 해요 */
  max: number;
};

export const TOPIC_LIMIT = 5;

/** from~to(YYYY-MM, 포함) 사이의 모든 달. */
export function monthSpan(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}
export const TOPIC_MIN = 2;

export function summarizeTopics(rows: MonthTags[], months: string[], r: Range | null, limit = TOPIC_LIMIT): TopicSummary {
  // 노트가 없는 달도 0으로 채워야 앞뒤 절반 비교가 달력 기준으로 맞아요.
  const present = inRange(
    months.map((month) => ({ month })),
    r,
  )
    .map((m) => m.month)
    .sort();
  const inside = present.length ? monthSpan(present[0], present[present.length - 1]) : [];
  const byMonth = new Map(inRange(rows, r).map((row) => [row.month, row.counts]));
  const totals = new Map<string, number>();
  for (const counts of byMonth.values()) {
    for (const [tag, n] of Object.entries(counts)) totals.set(tag, (totals.get(tag) ?? 0) + n);
  }
  const topics = [...totals]
    .filter(([, n]) => n >= TOPIC_MIN)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([tag, total]) => ({ tag, total, counts: inside.map((m) => byMonth.get(m)?.[tag] ?? 0) }));

  let rising: TopicSummary["rising"] = null;
  if (inside.length >= 2) {
    const half = Math.floor(inside.length / 2);
    for (const t of topics) {
      const early = t.counts.slice(0, half).reduce((s, n) => s + n, 0);
      const late = t.counts.slice(inside.length - half).reduce((s, n) => s + n, 0);
      if (late > early && (!rising || late - early > rising.late - rising.early)) rising = { tag: t.tag, early, late };
    }
  }
  return { months: inside, topics, rising, max: Math.max(1, ...topics.flatMap((t) => t.counts)) };
}
