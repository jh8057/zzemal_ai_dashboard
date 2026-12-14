import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { MIN_MOOD_FOR_DAY, summarizeWeekdays, type MonthWeekday } from "../src/lib/period.ts";
import type { VaultStats } from "../src/lib/stats.ts";

const stats = JSON.parse(
  fs.readFileSync(new URL("../src/data/stats.sample.json", import.meta.url), "utf-8"),
) as VaultStats;

const rows: MonthWeekday[] = [
  { month: "2026-10", notes: [1, 0, 0, 0, 0, 2, 0], moods: { 좋음: [0, 0, 0, 0, 0, 2, 0], 피곤: [1, 0, 0, 0, 0, 0, 0] } },
  { month: "2026-11", notes: [3, 1, 0, 0, 0, 1, 0], moods: { 좋음: [0, 0, 0, 0, 0, 1, 0], 피곤: [3, 1, 0, 0, 0, 0, 0] } },
];

test("고른 달만 더하고 가장 많이 쓴 요일을 찾아요", () => {
  const all = summarizeWeekdays(rows, null, ["좋음", "피곤"]);
  assert.deepEqual(all.notes, [4, 1, 0, 0, 0, 3, 0]);
  assert.equal(all.busiest, 0);
  const oct = summarizeWeekdays(rows, { from: "2026-10", to: "2026-10" }, ["좋음", "피곤"]);
  assert.deepEqual(oct.notes, [1, 0, 0, 0, 0, 2, 0]);
  assert.equal(oct.busiest, 5);
  assert.equal(summarizeWeekdays(rows, { from: "2027-01", to: "2027-02" }, ["좋음"]).busiest, null);
});

test("기분이 자주 나오는 요일은 비율로, 드문 기분은 말하지 않아요", () => {
  const all = summarizeWeekdays(rows, null, ["좋음", "피곤"]);
  // 좋음 3번(4번 미만)은 빼고, 피곤 5번은 월요일 비율 4/4
  assert.ok(MIN_MOOD_FOR_DAY === 4);
  assert.deepEqual(all.moodPeaks, [{ mood: "피곤", day: 0, share: 1 }]);
});

test("샘플 통계의 요일 합계는 월별 합계와 같아요", () => {
  const sum = summarizeWeekdays(stats.weekdayByMonth ?? [], null, stats.moods ?? []);
  assert.equal(sum.notes.reduce((a, b) => a + b, 0), stats.byMonth.reduce((a, m) => a + m.count, 0));
  for (const p of sum.moodPeaks) assert.ok(p.share > 0 && p.share <= 1);
});
