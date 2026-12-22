// 공개 데모의 실행 데이터가 지금 샘플 통계·도구 코드와 맞는지 봐요. API는 부르지 않아요.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { askVault, type ToolTrace } from "../src/lib/ask-agent.ts";
import {
  checkNumbers,
  DEMO_CASES,
  groupRounds,
  scriptedClient,
  summarizeOutput,
  toDemoRun,
  type DemoRuns,
} from "../src/lib/ask-demo.ts";
import { runAskTool } from "../src/lib/ask-tools.ts";
import type { VaultStats, WeeklyReport } from "../src/lib/stats.ts";

const read = (name: string) => JSON.parse(fs.readFileSync(new URL(`../src/data/${name}`, import.meta.url), "utf-8"));
const stats = read("stats.sample.json") as VaultStats;
const weekly = read("weekly.sample.json") as WeeklyReport;
const demo = read("ask-runs.sample.json") as DemoRuns;

// 샘플을 다시 만들면 generatedAt 만 바뀌기도 해서 빼고 비교해요.
const noTime = (o: Record<string, unknown>) => ({ ...o, generatedAt: undefined });
const step = (name: string, output: Record<string, unknown>, round = 1): ToolTrace => ({ round, name, input: {}, output });

test("저장된 도구 결과는 지금 코드가 가짜 통계로 계산한 값과 같아요", () => {
  const hint = "샘플이나 도구가 바뀌었어요. npm run demo:script 또는 demo:record 로 다시 만들어 주세요.";
  assert.deepEqual(demo.runs.map((r) => [r.id, r.question]), DEMO_CASES.map((c) => [c.id, c.question]), hint);
  for (const run of demo.runs) {
    for (const t of run.trace) assert.deepEqual(noTime(t.output), noTime(runAskTool(stats, t.name, t.input, weekly)), hint);
  }
});

test("대본으로 만든 데이터라면 대본과 똑같아요", async (t) => {
  if (demo.kind !== "scripted") return t.skip("실제 실행 기록이에요");
  for (const [i, c] of DEMO_CASES.entries()) {
    const run = toDemoRun(c, await askVault(scriptedClient(c, stats, weekly), stats, c.question, weekly));
    assert.equal(run.answer, demo.runs[i].answer);
    assert.deepEqual(run.trace.map((x) => [x.round, x.name, x.input]), demo.runs[i].trace.map((x) => [x.round, x.name, x.input]));
  }
});

test("실제 실행 기록이라면 모델과 시각이 있어요", (t) => {
  if (demo.kind !== "recorded") return t.skip("대본이에요");
  assert.ok(demo.model && demo.model !== "scripted");
  assert.ok(!Number.isNaN(Date.parse(demo.recordedAt)));
});

test("본문 요청에는 도구 없이 거절하는 예시가 있어요", () => {
  const run = demo.runs.find((r) => r.id === "refuse-body");
  assert.match(run!.answer, /없/);
});

test("답의 숫자가 도구 결과에 있는지 찾아요", () => {
  const trace = [step("get_overview", { total: 125, share: 0.59 })];
  assert.deepEqual(checkNumbers("8월까지 125개, 59%예요. 하루 4.2개꼴이고 02-Notes 폴더가 커요.", trace), [
    { text: "125", found: true },
    { text: "59%", found: true },
    { text: "4.2", found: false },
  ]);
});

test("함께 부른 도구는 한 단계로 묶고, 모든 도구 결과를 한 줄로 요약해요", () => {
  assert.deepEqual(groupRounds([step("a", {}), step("b", {}), step("c", {}, 2)]).map((r) => r.length), [2, 1]);
  for (const name of ["get_overview", "get_folders", "get_monthly_activity", "get_topics", "get_week"]) {
    const line = summarizeOutput(step(name, runAskTool(stats, name, {}, weekly)));
    assert.ok(line.length > 5 && !/undefined|NaN/.test(line), `${name}: ${line}`);
  }
  assert.equal(summarizeOutput(step("get_week", { error: "없어요" })), "없어요");
});
