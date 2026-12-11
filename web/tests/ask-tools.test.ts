// 가짜 보관함으로 만든 stats.sample.json만 써요.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { ASK_TOOLS, runAskTool } from "../src/lib/ask-tools.ts";
import type { VaultStats } from "../src/lib/stats.ts";

const stats = JSON.parse(
  fs.readFileSync(new URL("../src/data/stats.sample.json", import.meta.url), "utf-8"),
) as VaultStats;

test("도구는 정확히 4개이고 이름이 겹치지 않아요", () => {
  assert.equal(ASK_TOOLS.length, 4);
  assert.equal(new Set(ASK_TOOLS.map((t) => t.name)).size, 4);
  for (const t of ASK_TOOLS) assert.equal(t.input_schema.additionalProperties, false);
});

test("get_overview는 단계별 개수 합이 전체와 같아요", () => {
  const out = runAskTool(stats, "get_overview", {}) as { total: number; byLevel: Record<string, { count: number }> };
  const sum = Object.values(out.byLevel).reduce((a, b) => a + b.count, 0);
  assert.equal(sum, out.total);
  assert.equal(out.total, stats.total);
});

test("get_folders는 많은 순, limit 범위를 지켜요", () => {
  const out = runAskTool(stats, "get_folders", { limit: 3 }) as { folders: { total: number }[] };
  assert.equal(out.folders.length, 3);
  assert.ok(out.folders[0].total >= out.folders[1].total);
  const big = runAskTool(stats, "get_folders", { limit: 999 }) as { folders: unknown[] };
  assert.ok(big.folders.length <= 30);
  const missing = runAskTool(stats, "get_folders", { folder: "없는-폴더" }) as { error?: string };
  assert.ok(missing.error);
});

test("get_monthly_activity는 기간을 거르고 잘못된 형식은 무시해요", () => {
  const months = stats.byMonth.map((m) => m.month).sort();
  const last = months[months.length - 1];
  const out = runAskTool(stats, "get_monthly_activity", { from: last }) as { months: { month: string }[] };
  assert.deepEqual(out.months.map((m) => m.month), [last]);
  const bad = runAskTool(stats, "get_monthly_activity", { from: "지난달" }) as { months: unknown[]; warnings?: string[] };
  assert.equal(bad.months.length, stats.byMonth.length);
  assert.ok(bad.warnings?.length);
});

test("get_topics는 통계에 있는 태그만 돌려줘요", () => {
  const out = runAskTool(stats, "get_topics", { limit: 5 }) as { tags: { tag: string }[] };
  const known = new Set((stats.tags ?? []).map((t) => t.tag));
  assert.ok(out.tags.length <= 5);
  for (const t of out.tags) assert.ok(known.has(t.tag));
});

test("도구 결과에는 통계에 없는 값(경로, 본문)이 생기지 않아요", () => {
  const allowed = JSON.stringify(stats);
  for (const t of ASK_TOOLS) {
    const out = JSON.stringify(runAskTool(stats, t.name, {}));
    for (const s of out.match(/"[^"]*\/[^"]*\.md"/g) ?? []) assert.fail(`경로처럼 보이는 값: ${s}`);
    for (const tag of (stats.tags ?? []).map((x) => x.tag)) if (out.includes(`"${tag}"`)) assert.ok(allowed.includes(tag));
  }
});

test("모르는 도구는 예외 없이 error를 돌려줘요", () => {
  assert.ok((runAskTool(stats, "read_note", { path: "a.md" }) as { error?: string }).error);
});
