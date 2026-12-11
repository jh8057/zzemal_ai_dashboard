// 실제 API는 부르지 않아요. 가짜 클라이언트가 정해진 응답을 돌려줘요.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { askVault, MAX_STEPS, validateQuestion, type MessagesClient } from "../src/lib/ask-agent.ts";
import { askGate, createRateLimiter, isAllowedHost, RATE_PER_CLIENT } from "../src/lib/ask-guard.ts";
import type { VaultStats } from "../src/lib/stats.ts";

const stats = JSON.parse(
  fs.readFileSync(new URL("../src/data/stats.sample.json", import.meta.url), "utf-8"),
) as VaultStats;

type Reply = { stop_reason: string; content: unknown[] };

function fakeClient(replies: Reply[]) {
  const calls: { messages: unknown[]; tools: { name: string }[] }[] = [];
  const client = {
    beta: {
      messages: {
        create: async (params: { messages: unknown[]; tools: { name: string }[] }) => {
          calls.push({ messages: structuredClone(params.messages), tools: params.tools });
          const r = replies[Math.min(calls.length - 1, replies.length - 1)];
          return { ...r, model: "fake-model" };
        },
      },
    },
  } as unknown as MessagesClient;
  return { client, calls };
}

test("도구를 부르고 결과를 돌려준 뒤 답을 받아요", async () => {
  const { client, calls } = fakeClient([
    { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "get_overview", input: {} }] },
    { stop_reason: "end_turn", content: [{ type: "text", text: "전체 노트는 몇 개예요." }] },
  ]);
  const out = await askVault(client, stats, "전체 몇 개야?");
  assert.equal(out.answer, "전체 노트는 몇 개예요.");
  assert.equal(out.trace.length, 1);
  assert.equal(out.trace[0].name, "get_overview");
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].tools.map((t) => t.name).sort(), ["get_folders", "get_monthly_activity", "get_overview", "get_topics"]);
  // 두 번째 요청에는 도구 결과가 들어가요.
  const last = calls[1].messages.at(-1) as { content: { type: string; content: string }[] };
  assert.equal(last.content[0].type, "tool_result");
  assert.equal(JSON.parse(last.content[0].content).total, stats.total);
});

test("모르는 도구 요청은 is_error 결과로 돌려줘요", async () => {
  const { client, calls } = fakeClient([
    { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "read_note", input: { path: "a.md" } }] },
    { stop_reason: "end_turn", content: [{ type: "text", text: "볼 수 없어요." }] },
  ]);
  await askVault(client, stats, "노트 보여줘");
  const last = calls[1].messages.at(-1) as { content: { is_error?: boolean }[] };
  assert.equal(last.content[0].is_error, true);
});

test("도구만 계속 부르면 MAX_STEPS에서 멈춰요", async () => {
  const { client, calls } = fakeClient([
    { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t", name: "get_topics", input: {} }] },
  ]);
  const out = await askVault(client, stats, "계속");
  assert.equal(out.stopReason, "max_steps");
  assert.equal(calls.length, MAX_STEPS);
});

test("거절은 짧은 안내로 바꿔요", async () => {
  const { client } = fakeClient([{ stop_reason: "refusal", content: [] }]);
  const out = await askVault(client, stats, "?");
  assert.equal(out.stopReason, "refusal");
});

test("질문 길이와 형식을 검사해요", () => {
  assert.equal(validateQuestion("  안녕 "), "안녕");
  assert.equal(validateQuestion(""), null);
  assert.equal(validateQuestion("가".repeat(301)), null);
  assert.equal(validateQuestion(42), null);
});

test("질문 창은 명시적으로 켜야 열리고, 로컬 통계는 한 번 더 켜야 해요", () => {
  assert.equal(askGate({}).ok, false);
  // 키는 SDK가 환경 변수나 로그인 정보에서 찾으니 게이트는 켜짐 여부만 봐요.
  assert.equal(askGate({ ASK_ENABLED: "1" }).ok, true);
  assert.equal(askGate({ ASK_ENABLED: "1", ANTHROPIC_API_KEY: "x" }).ok, true);
  const local = askGate({ ASK_ENABLED: "1", ANTHROPIC_API_KEY: "x", VAULT_LOCAL: "1" });
  assert.equal(local.ok, false);
  assert.equal(askGate({ ASK_ENABLED: "1", ANTHROPIC_API_KEY: "x", VAULT_LOCAL: "1", VAULT_ASK_LOCAL: "1" }).ok, true);
});

test("요청 횟수 제한은 창이 지나면 풀려요", () => {
  let now = 0;
  const allow = createRateLimiter(() => now);
  for (let i = 0; i < RATE_PER_CLIENT; i++) assert.ok(allow("a"));
  assert.equal(allow("a"), false);
  assert.ok(allow("b"));
  now += 11 * 60 * 1000;
  assert.ok(allow("a"));
});

test("질문 창은 기본으로 localhost 요청만 받아요", () => {
  assert.ok(isAllowedHost("localhost:3000", {}));
  assert.ok(isAllowedHost("127.0.0.1:3000", {}));
  assert.equal(isAllowedHost("jh.github.io", {}), false);
  assert.equal(isAllowedHost(null, {}), false);
  assert.ok(isAllowedHost("example.com", { ASK_PUBLIC: "1" }));
});
