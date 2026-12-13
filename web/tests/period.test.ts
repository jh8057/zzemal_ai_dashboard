import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { formatMonth, fullRange, inRange, lastMonths, normalizeRange, summarizePeriod } from "../src/lib/period.ts";
import type { VaultStats } from "../src/lib/stats.ts";

const stats = JSON.parse(
  fs.readFileSync(new URL("../src/data/stats.sample.json", import.meta.url), "utf-8"),
) as VaultStats;
const months = stats.byMonth.map((m) => m.month);

test("전체 범위는 첫 달부터 마지막 달까지", () => {
  const r = fullRange(months)!;
  assert.equal(r.from, [...months].sort()[0]);
  assert.equal(r.to, [...months].sort().at(-1));
  assert.equal(fullRange([]), null);
});

test("최근 n개월은 마지막 달 기준, 달이 모자라면 전체", () => {
  const r = lastMonths(["2026-08", "2026-09", "2026-10", "2026-11"], 2)!;
  assert.deepEqual(r, { from: "2026-10", to: "2026-11" });
  assert.deepEqual(lastMonths(["2026-08"], 6), { from: "2026-08", to: "2026-08" });
});

test("거꾸로 고른 범위는 바로잡아요", () => {
  assert.deepEqual(normalizeRange({ from: "2026-10", to: "2026-08" }), { from: "2026-08", to: "2026-10" });
  assert.equal(inRange(stats.byMonth, { from: "2026-10", to: "2026-08" }).length, inRange(stats.byMonth, { from: "2026-08", to: "2026-10" }).length);
});

test("전체 범위 합계는 월별 합계와 같고, 범위를 좁히면 줄어요", () => {
  const all = summarizePeriod(stats.byMonth, stats.moodByMonth ?? [], fullRange(months));
  assert.equal(all.total, stats.byMonth.reduce((a, m) => a + m.count, 0));
  assert.equal(all.months, stats.byMonth.length);
  const one = summarizePeriod(stats.byMonth, stats.moodByMonth ?? [], { from: months[0], to: months[0] });
  assert.equal(one.total, stats.byMonth[0].count);
  assert.equal(one.busiest?.month, months[0]);
  assert.ok(one.total <= all.total);
});

test("감정 합계는 기간 안의 달만 더해요", () => {
  const first = stats.moodByMonth![0];
  const s = summarizePeriod(stats.byMonth, stats.moodByMonth!, { from: first.month, to: first.month });
  assert.equal(s.moodTotals.reduce((a, m) => a + m.count, 0), Object.values(first.counts).reduce((a, b) => a + b, 0));
  for (let i = 1; i < s.moodTotals.length; i++) assert.ok(s.moodTotals[i - 1].count >= s.moodTotals[i].count);
});

test("formatMonth", () => {
  assert.equal(formatMonth("2026-09"), "2026년 9월");
});
