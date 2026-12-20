/**
 * 관심 분야 카드 계산. 에이전트가 태그를 규칙(interests)대로 분야로 묶어 센 값을 받아,
 * 비중과 달별 구성, 최근 흐름을 정리해요.
 */
import { monthSpan } from "./period.ts";

export type InterestArea = { area: string; count: number; tags: { tag: string; count: number }[] };
export type Interests = {
  /** 분야를 하나라도 가진(비공개 아닌, 태그 있는) 노트 수 */
  tagged: number;
  areas: InterestArea[];
  byMonth: { month: string; counts: Record<string, number> }[];
};

export const OTHER_AREA = "기타";
/** 달별 그림에서 색을 주는 분야 수. 나머지는 회색 하나로 묶어요(색을 돌려 쓰지 않아요). */
export const MAX_COLORED = 4;
export const RECENT_MONTHS = 3;

export type InterestSummary = {
  areas: (InterestArea & { share: number })[];
  /** 달별 그림의 칸 이름. 마지막은 회색 칸(기타 또는 그 밖)일 수 있어요 */
  series: string[];
  restLabel: string | null;
  months: { month: string; values: number[]; total: number }[];
  /** 최근 석 달에 가장 많은 분야. 전체 1위와 다를 때만 */
  recentTop: { area: string; count: number } | null;
};

export function summarizeInterests(data: Interests): InterestSummary {
  const tagged = Math.max(1, data.tagged);
  const areas = data.areas.map((a) => ({ ...a, share: a.count / tagged }));
  const named = areas.filter((a) => a.area !== OTHER_AREA).map((a) => a.area);
  const colored = named.slice(0, MAX_COLORED);
  const hasRest = areas.some((a) => !colored.includes(a.area));
  const restLabel = hasRest ? (named.length > MAX_COLORED ? "그 밖" : OTHER_AREA) : null;
  const series = restLabel ? [...colored, restLabel] : colored;

  const byMonth = new Map(data.byMonth.map((r) => [r.month, r.counts]));
  const keys = [...byMonth.keys()].sort();
  const span = keys.length ? monthSpan(keys[0], keys[keys.length - 1]) : [];
  const months = span.map((month) => {
    const counts = byMonth.get(month) ?? {};
    const values = colored.map((a) => counts[a] ?? 0);
    if (restLabel) {
      values.push(
        Object.entries(counts)
          .filter(([a]) => !colored.includes(a))
          .reduce((s, [, n]) => s + n, 0),
      );
    }
    return { month, values, total: values.reduce((s, n) => s + n, 0) };
  });

  let recentTop: InterestSummary["recentTop"] = null;
  if (months.length > RECENT_MONTHS && areas[0]) {
    const recent = new Map<string, number>();
    for (const m of span.slice(-RECENT_MONTHS)) {
      for (const [a, n] of Object.entries(byMonth.get(m) ?? {})) {
        if (a !== OTHER_AREA) recent.set(a, (recent.get(a) ?? 0) + n);
      }
    }
    const [best] = [...recent.entries()].sort((p, q) => q[1] - p[1] || named.indexOf(p[0]) - named.indexOf(q[0]));
    if (best && best[1] > 0 && best[0] !== areas.find((a) => a.area !== OTHER_AREA)?.area) {
      recentTop = { area: best[0], count: best[1] };
    }
  }
  return { areas, series, restLabel, months, recentTop };
}
