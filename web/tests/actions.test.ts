import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { buildActions, STALE_DAYS, WEEKLY_GOAL_DAYS, type ActionInput } from "../src/lib/actions.ts";
import type { VaultStats, WeeklyReport } from "../src/lib/stats.ts";

const read = <T,>(name: string) =>
  JSON.parse(fs.readFileSync(new URL(`../src/data/${name}`, import.meta.url), "utf-8")) as T;
const stats = read<VaultStats>("stats.sample.json");
const weekly = read<WeeklyReport>("weekly.sample.json");

const base: ActionInput = { mode: "sample", stats, weekly, evalLeaks: 0, now: new Date(stats.generatedAt) };
const ids = (input: Partial<ActionInput>) => buildActions({ ...base, ...input }).map((a) => a.id);

test("샘플 데이터는 확인 필요 노트와 기록 습관부터 안내해요", () => {
  const actions = buildActions(base);
  assert.ok(actions.length > 0);
  assert.equal(actions[0].priority, "soon");
  assert.ok(ids({}).includes("review-notes"));
  assert.deepEqual(actions.find((a) => a.id === "review-notes")!.how, {
    kind: "link",
    href: "/notes?review=needs_review",
    label: "확인 필요 노트 보기",
  });
});

test("유출이 있으면 무엇보다 먼저 규칙을 고치라고 해요", () => {
  assert.equal(ids({ evalLeaks: 1 })[0], "fix-leaks");
});

test("로컬 모드인데 통계가 없으면 통계 만들기가 맨 앞이에요", () => {
  assert.equal(ids({ mode: "local-missing" })[0], "make-stats");
});

test("오래된 통계는 로컬 모드에서만 다시 만들라고 해요", () => {
  const later = new Date(Date.parse(stats.generatedAt) + STALE_DAYS * 86_400_000);
  assert.ok(ids({ mode: "local", now: later }).includes("refresh-stats"));
  assert.ok(!ids({ mode: "sample", now: later }).includes("refresh-stats"));
  assert.ok(!ids({ mode: "local" }).includes("refresh-stats"));
});

test("로컬 모드에서 확인 필요는 목록 화면으로 연결해요", () => {
  const review = buildActions({ ...base, mode: "local" }).find((a) => a.id === "review-notes")!;
  assert.deepEqual(review.how, { kind: "link", href: "/review", label: "확인 필요 목록 열기" });
});

test("주 목표만큼 기록했으면 기록하라고 하지 않아요", () => {
  assert.ok(!ids({ weekly: { ...weekly, daysWritten: WEEKLY_GOAL_DAYS } }).includes("write-today"));
  assert.ok(ids({ weekly: { ...weekly, daysWritten: 1 } }).includes("write-today"));
});

test("로컬 모드에 주간 회고가 없으면 만들라고 해요", () => {
  assert.ok(ids({ mode: "local", weekly: null }).includes("make-weekly"));
  assert.ok(!ids({ mode: "sample", weekly: null }).includes("make-weekly"));
});

test("정리할 게 없으면 빈 목록이에요", () => {
  const clean: VaultStats = {
    ...stats,
    needsReview: 0,
    conflicts: 0,
    missingFrontmatter: 0,
    byLevel: { private: stats.total, summary: 0, public: 0 },
  };
  assert.deepEqual(ids({ stats: clean, weekly: { ...weekly, daysWritten: 7 } }), []);
});

test("우선순위 순서(지금 → 이번 주 → 여유 있을 때)를 지켜요", () => {
  const order = { now: 0, soon: 1, later: 2 };
  const ps = buildActions({ ...base, evalLeaks: 2 }).map((a) => order[a.priority]);
  assert.deepEqual(ps, [...ps].sort((a, b) => a - b));
});
