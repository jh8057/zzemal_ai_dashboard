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
