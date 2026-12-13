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
