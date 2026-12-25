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

import { GAP_DAYS, nudgeNow } from "../src/lib/actions.ts";
import type { NudgeReport } from "../src/lib/stats.ts";

const nudgeSample = read<NudgeReport>("nudge.sample.json");
const nudge = (over: Partial<NudgeReport>): NudgeReport => ({
  today: "2026-12-10",
  lastDay: "2026-12-09",
  gapDays: 1,
  streak: 0,
  lowMoodRun: 0,
  lowMoods: [],
  nudge: false,
  messages: [],
  ...over,
});
const at = new Date("2026-12-10T12:00:00");

test("기록이 오래 비면 '지금' 할 일로 오늘 한 줄을 올려요", () => {
  const actions = buildActions({ ...base, nudge: nudge({ gapDays: GAP_DAYS + 1 }), now: at });
  const w = actions.find((a) => a.id === "write-today")!;
  assert.equal(w.priority, "now");
  assert.match(w.why, /4일 전/);
  assert.equal(actions[0].id, "write-today");
  // 주간 회고 기준 '오늘 한 줄'과 겹치지 않아요
  assert.equal(actions.filter((a) => a.id === "write-today").length, 1);
});

test("연속 기록은 어제까지 이어졌을 때만, 파일이 오래되면 다시 계산해요", () => {
  const n = nudge({ gapDays: 1, streak: 4 });
  assert.ok(ids({ nudge: n, now: at }).includes("keep-streak"));
  assert.deepEqual(nudgeNow(n, new Date("2026-12-13T12:00:00")), { gap: 4, streak: 0 });
  const later = buildActions({ ...base, nudge: n, now: new Date("2026-12-13T12:00:00") });
  assert.ok(!later.some((a) => a.id === "keep-streak"));
  assert.equal(later.find((a) => a.id === "write-today")?.priority, "now");
  assert.ok(!ids({ nudge: nudge({ gapDays: 0, streak: 5 }), now: at }).includes("keep-streak"));
});

test("힘든 기분이 이어지면 쉬어 가자고 해요", () => {
  const a = buildActions({ ...base, nudge: nudge({ lowMoodRun: 3, lowMoods: ["우울", "피곤"] }), now: at });
  assert.match(a.find((x) => x.id === "take-rest")!.why, /우울\/피곤/);
  assert.ok(!ids({ nudge: nudge({ lowMoodRun: 2 }), now: at }).includes("take-rest"));
});

test("로컬 모드에서 알림 파일이 없으면 만드는 명령을 알려줘요", () => {
  assert.ok(ids({ mode: "local", nudge: null, now: new Date(stats.generatedAt) }).includes("make-nudge"));
  assert.ok(!ids({ mode: "sample", nudge: null }).includes("make-nudge"));
});

test("샘플 알림 파일은 통계 생성일 기준이라 데모에서도 맞게 보여요", () => {
  // 날짜만 써요. 시각까지 쓰면 한국 시간에서는 다음 날로 넘어가 하루가 더 세어져요.
  const n = nudgeNow(nudgeSample, new Date(`${stats.generatedAt.slice(0, 10)}T12:00:00`));
  assert.equal(n.gap, nudgeSample.gapDays);
});
