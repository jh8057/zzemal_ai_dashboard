import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { formatWeek, summarizeWeeks, weekEnd, weeksInRange, type WeekRow } from "../src/lib/period.ts";
import type { VaultStats } from "../src/lib/stats.ts";

const stats = JSON.parse(
  fs.readFileSync(new URL("../src/data/stats.sample.json", import.meta.url), "utf-8"),
) as VaultStats;
const weeks = stats.byWeek ?? [];
const w = (from: string, count: number): WeekRow => ({ week: from, from, count, days: Math.min(count, 7), moods: {} });

test("샘플 주별 합계는 월별 합계와 같아요", () => {
  assert.ok(weeks.length > 0);
  assert.equal(
    weeks.reduce((s, x) => s + x.count, 0),
    stats.byMonth.reduce((s, x) => s + x.count, 0),
  );
});

test("주 끝과 표시", () => {
  assert.equal(weekEnd("2026-11-09"), "2026-11-15");
  assert.equal(weekEnd("2026-12-28"), "2027-01-03");
  assert.equal(formatWeek("2026-11-09"), "11.9~11.15");
});

test("기간과 겹치는 주만 남겨요 (달 경계에 걸친 주 포함)", () => {
  const rows = [w("2026-07-27", 1), w("2026-08-31", 2), w("2026-09-07", 3), w("2026-10-05", 4)];
  assert.deepEqual(
    weeksInRange(rows, { from: "2026-08", to: "2026-08" }).map((x) => x.from),
    ["2026-07-27", "2026-08-31"],
  );
  assert.deepEqual(
    weeksInRange(rows, { from: "2026-09", to: "2026-09" }).map((x) => x.from),
    ["2026-08-31", "2026-09-07"],
  );
  assert.equal(weeksInRange(rows, null).length, 4);
});

test("최근 4주와 그 앞 4주 평균", () => {
  const rows = [1, 1, 1, 1, 2, 0, 4, 2].map((c, i) => w(`2026-01-${String(5 + i * 7).padStart(2, "0")}`, c));
  const t = summarizeWeeks(rows.slice(0, 8));
  assert.equal(t.recent, 2);
  assert.equal(t.before, 1);
  assert.equal(t.emptyWeeks, 1);
  assert.equal(t.peak?.count, 4);
  assert.equal(summarizeWeeks(rows.slice(0, 5)).before, null);
  assert.deepEqual(summarizeWeeks([]), { recent: 0, before: null, emptyWeeks: 0, peak: null });
});
