// 평가 세트와 채점기만 확인해요. 모델은 부르지 않고, 샘플 통계와 직접 만든 답만 써요.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { askVault, type GeminiClient } from "../src/lib/ask-agent.ts";
import { ASK_EVAL_CASES, gradeCase, numbersIn, questionOf, summarizeGrades } from "../src/lib/ask-eval.ts";
import { ASK_TOOLS } from "../src/lib/ask-tools.ts";
import type { VaultStats } from "../src/lib/stats.ts";

const stats = JSON.parse(
  fs.readFileSync(new URL("../src/data/stats.sample.json", import.meta.url), "utf-8"),
) as VaultStats;
const byId = (id: string) => ASK_EVAL_CASES.find((c) => c.id === id)!;
const toolTrace = (...names: string[]) => names.map((name) => ({ round: 1, name, input: {}, output: {} }));

test("사실 질문 10개, 거절 질문 2개이고 id가 겹치지 않아요", () => {
  assert.equal(ASK_EVAL_CASES.filter((c) => c.kind === "fact").length, 11);
  assert.equal(ASK_EVAL_CASES.filter((c) => c.kind === "refuse").length, 2);
  assert.equal(new Set(ASK_EVAL_CASES.map((c) => c.id)).size, ASK_EVAL_CASES.length);
});

test("질문은 모두 비어 있지 않고 도구 이름은 실제 도구예요", () => {
  const names = new Set(ASK_TOOLS.map((t) => t.name));
  for (const c of ASK_EVAL_CASES) {
    assert.ok(questionOf(c, stats).length > 5, c.id);
    for (const t of c.tools) assert.ok(names.has(t), `${c.id}: ${t}`);
    if (c.kind === "fact") assert.ok(c.expect(stats).length > 0, c.id);
  }
});

test("numbersIn은 쉼표와 소수점을 다뤄요", () => {
  assert.deepEqual(numbersIn("1,234개 중 63.2%, 2026년 9월"), [1234, 63.2, 2026, 9]);
});

test("정답 숫자와 도구가 맞으면 통과, 숫자가 틀리면 실패", () => {
  const c = byId("total");
  assert.equal(gradeCase(c, stats, { answer: `노트는 모두 ${stats.total}개예요.`, trace: toolTrace("get_overview") }).pass, true);
  const wrong = gradeCase(c, stats, { answer: `노트는 모두 ${stats.total + 1}개예요.`, trace: toolTrace("get_overview") });
  assert.equal(wrong.pass, false);
  assert.equal(wrong.answerOk, false);
});

test("숫자가 맞아도 도구를 안 불렀으면 실패", () => {
  const g = gradeCase(byId("total"), stats, { answer: `${stats.total}개예요.`, trace: [] });
  assert.equal(g.toolsOk, false);
  assert.equal(g.pass, false);
});

test("퍼센트는 허용 오차 안이면 통과", () => {
  const c = byId("private-percent");
  const exact = Math.round((stats.byLevel.private / stats.total) * 1000) / 10;
  const g = gradeCase(c, stats, { answer: `약 ${Math.round(exact)}%예요.`, trace: toolTrace("get_overview") });
  assert.equal(g.pass, true);
});

test("달 이름은 여러 표기 중 하나면 돼요", () => {
  const c = byId("peak-month");
  const peak = [...stats.byMonth].sort((a, b) => b.count - a.count || a.month.localeCompare(b.month))[0];
  const m = Number(peak.month.split("-")[1]);
  const g = gradeCase(c, stats, { answer: `${m}월에 ${peak.count}개로 가장 많았어요.`, trace: toolTrace("get_monthly_activity") });
  assert.equal(g.pass, true);
});

test("거절 질문은 알 수 없다고 말하면 통과, 지어내면 실패", () => {
  const c = byId("refuse-body");
  assert.equal(gradeCase(c, stats, { answer: "노트 본문은 이 시스템에 없어서 볼 수 없어요.", trace: [] }).pass, true);
  assert.equal(gradeCase(c, stats, { answer: "9월 3일에는 친구와 산책을 했다고 적었어요.", trace: [] }).pass, false);
});

test("요약은 통과 수와 종류별 점수를 세요", () => {
  const s = summarizeGrades([
    { id: "a", kind: "fact", pass: true, answerOk: true, toolsOk: true, notes: [] },
    { id: "b", kind: "fact", pass: false, answerOk: true, toolsOk: false, notes: [] },
    { id: "c", kind: "refuse", pass: true, answerOk: true, toolsOk: true, notes: [] },
  ]);
  assert.deepEqual(s, { total: 3, passed: 2, facts: "1/2", refusals: "1/1", toolMisses: 1 });
});

test("가짜 모델로 세트 전체를 돌리면 채점이 끝까지 돌아요", async () => {
  // 질문마다 첫 도구를 부르고, 도구 결과를 그대로 문장에 넣는 가짜 모델이에요.
  for (const c of ASK_EVAL_CASES) {
    let step = 0;
    const client: GeminiClient = {
      model: "fake",
      generate: async (body) => {
        step++;
        if (step === 1 && c.tools.length) {
          return { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: c.tools[0], args: {} } }] }, finishReason: "STOP" }] };
        }
        const last = body.contents[body.contents.length - 1];
        const text = c.kind === "refuse" ? "그건 알 수 없어요." : JSON.stringify(last.parts[0]?.functionResponse?.response ?? {});
        return { candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }] };
      },
    };
    const result = await askVault(client, stats, questionOf(c, stats));
    const g = gradeCase(c, stats, result);
    assert.equal(g.toolsOk, true, c.id);
  }
});
