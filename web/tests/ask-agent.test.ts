// 실제 API는 부르지 않아요. 가짜 클라이언트와 가짜 fetch가 정해진 응답을 돌려줘요.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import {
  askVault,
  createGeminiClient,
  GeminiError,
  MAX_ANSWER_CHARS,
  MAX_STEPS,
  SYSTEM_PROMPT,
  toFunctionDeclaration,
  validateHistory,
  validateQuestion,
  type GeminiClient,
  type GeminiPart,
  type GeminiRequest,
} from "../src/lib/ask-agent.ts";
import { askGate, createRateLimiter, isAllowedHost, RATE_PER_CLIENT } from "../src/lib/ask-guard.ts";
import { ASK_TOOLS } from "../src/lib/ask-tools.ts";
import type { VaultStats } from "../src/lib/stats.ts";

const stats = JSON.parse(
  fs.readFileSync(new URL("../src/data/stats.sample.json", import.meta.url), "utf-8"),
) as VaultStats;

type Reply = { finishReason?: string; parts?: GeminiPart[]; blockReason?: string };

function fakeClient(replies: Reply[]) {
  const calls: GeminiRequest[] = [];
  const client: GeminiClient = {
    model: "fake-model",
    generate: async (body) => {
      calls.push(structuredClone(body));
      const r = replies[Math.min(calls.length - 1, replies.length - 1)];
      return {
        candidates: r.blockReason ? [] : [{ content: { role: "model", parts: r.parts ?? [] }, finishReason: r.finishReason ?? "STOP" }],
        ...(r.blockReason ? { promptFeedback: { blockReason: r.blockReason } } : {}),
      };
    },
  };
  return { client, calls };
}

const call = (name: string, args: Record<string, unknown> = {}, id = "c1"): GeminiPart => ({
  functionCall: { id, name, args },
  thoughtSignature: "sig",
});

test("도구를 부르고 결과를 돌려준 뒤 답을 받아요", async () => {
  const { client, calls } = fakeClient([
    { parts: [call("get_overview")] },
    { parts: [{ text: "생각", thought: true }, { text: "전체 노트는 몇 개예요." }] },
  ]);
  const out = await askVault(client, stats, "전체 몇 개야?");
  assert.equal(out.answer, "전체 노트는 몇 개예요.");
  assert.equal(out.model, "fake-model");
  assert.equal(out.trace.length, 1);
  assert.equal(out.trace[0].name, "get_overview");
  assert.equal(calls.length, 2);
  const declared = calls[0].tools[0].functionDeclarations.map((t) => t.name).sort();
  assert.deepEqual(declared, ["get_folders", "get_monthly_activity", "get_overview", "get_topics", "get_week"]);
  // 두 번째 요청: 모델 차례가 서명까지 그대로 들어가고, 그 뒤에 도구 결과가 들어가요.
  const contents = calls[1].contents;
  assert.equal(contents.at(-2)?.role, "model");
  assert.equal(contents.at(-2)?.parts[0].thoughtSignature, "sig");
  const result = contents.at(-1)!.parts[0].functionResponse!;
  assert.equal(result.id, "c1");
  assert.equal(result.name, "get_overview");
  assert.equal((result.response.output as { total: number }).total, stats.total);
});

test("모르는 도구 요청은 error 결과로 돌려줘요", async () => {
  const { client, calls } = fakeClient([
    { parts: [call("read_note", { path: "a.md" })] },
    { parts: [{ text: "볼 수 없어요." }] },
  ]);
  await askVault(client, stats, "노트 보여줘");
  const response = calls[1].contents.at(-1)!.parts[0].functionResponse!.response;
  assert.ok("error" in response);
  assert.equal("output" in response, false);
});

test("도구만 계속 부르면 MAX_STEPS에서 멈춰요", async () => {
  const { client, calls } = fakeClient([{ parts: [call("get_topics")] }]);
  const out = await askVault(client, stats, "계속");
  assert.equal(out.stopReason, "max_steps");
  assert.equal(calls.length, MAX_STEPS);
});

test("안전 필터에 막히면 짧은 안내로 바꿔요", async () => {
  const blocked = await askVault(fakeClient([{ blockReason: "SAFETY" }]).client, stats, "?");
  assert.equal(blocked.stopReason, "refusal");
  const safety = await askVault(fakeClient([{ finishReason: "SAFETY" }]).client, stats, "?");
  assert.equal(safety.stopReason, "refusal");
});

test("함수 선언에는 Gemini가 받지 않는 additionalProperties 가 없어요", () => {
  for (const tool of ASK_TOOLS) {
    const decl = toFunctionDeclaration(tool);
    assert.equal(JSON.stringify(decl).includes("additionalProperties"), false);
    assert.deepEqual((decl.parameters as { properties: unknown }).properties, tool.input_schema.properties);
  }
});

test("실제 클라이언트는 키를 URL이 아닌 헤더로 보내고, 오류는 상태 코드로 알려요", async () => {
  assert.throws(() => createGeminiClient({}), GeminiError);
  const seen: { url: string; headers: Record<string, string> }[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, headers: init.headers as Record<string, string> });
    return new Response(JSON.stringify({ error: { message: "quota" } }), { status: 429 });
  }) as unknown as typeof fetch;
  const client = createGeminiClient({ GEMINI_API_KEY: "test-key", GEMINI_MODEL: "m-1" }, fakeFetch);
  await assert.rejects(
    askVault(client, stats, "안녕"),
    (e: unknown) => e instanceof GeminiError && e.status === 429,
  );
  assert.match(seen[0].url, /\/models\/m-1:generateContent$/);
  assert.equal(seen[0].url.includes("test-key"), false);
  assert.equal(seen[0].headers["x-goog-api-key"], "test-key");
});

const okReply = () =>
  new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: "네" }] }, finishReason: "STOP" }] }));

test("붐빔(503)과 연결 실패는 다시 시도하고, 횟수를 넘기면 오류를 알려요", async () => {
  let n = 0;
  const flaky = (async () => {
    n++;
    if (n === 1) return new Response("busy", { status: 503 });
    if (n === 2) throw new TypeError("fetch failed");
    return okReply();
  }) as unknown as typeof fetch;
  const retried: number[] = [];
  const env = { GEMINI_API_KEY: "test-key" };
  const client = createGeminiClient(env, flaky, { retries: 2, backoffMs: 1, onRetry: (e) => retried.push(e.status) });
  assert.equal((await askVault(client, stats, "안녕")).answer, "네");
  assert.deepEqual(retried, [503, 0]);

  let calls = 0;
  const busy = (async () => (calls++, new Response("busy", { status: 503 }))) as unknown as typeof fetch;
  await assert.rejects(
    askVault(createGeminiClient(env, busy, { retries: 2, backoffMs: 1 }), stats, "안녕"),
    (e: unknown) => e instanceof GeminiError && e.status === 503,
  );
  assert.equal(calls, 3);
});

test("한도 초과(429)와 키 오류(401)는 다시 시도하지 않아요", async () => {
  for (const status of [401, 429]) {
    let calls = 0;
    const fail = (async () => (calls++, new Response("{}", { status }))) as unknown as typeof fetch;
    const client = createGeminiClient({ GEMINI_API_KEY: "test-key" }, fail, { retries: 3, backoffMs: 1 });
    await assert.rejects(askVault(client, stats, "안녕"), (e: unknown) => e instanceof GeminiError && e.status === status);
    assert.equal(calls, 1);
  }
});

test("답이 오지 않으면 제한 시간 뒤에 끊어요", async () => {
  const hang = ((_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      const alive = setTimeout(() => reject(new Error("끊기지 않았어요")), 2_000);
      init.signal!.addEventListener("abort", () => {
        clearTimeout(alive);
        reject(init.signal!.reason);
      });
    })) as unknown as typeof fetch;
  const client = createGeminiClient({ GEMINI_API_KEY: "test-key" }, hang, { timeoutMs: 20, retries: 0 });
  await assert.rejects(
    askVault(client, stats, "안녕"),
    (e: unknown) => e instanceof GeminiError && e.status === 0 && /초 안에/.test(e.message),
  );
});

test("질문 길이와 형식을 검사해요", () => {
  assert.equal(validateQuestion("  안녕 "), "안녕");
  assert.equal(validateQuestion(""), null);
  assert.equal(validateQuestion("가".repeat(301)), null);
  assert.equal(validateQuestion(42), null);
});

test("질문 창은 명시적으로 켜야 열리고, 로컬 통계는 한 번 더 켜야 해요", () => {
  assert.equal(askGate({}).ok, false);
  assert.equal(askGate({ ASK_ENABLED: "1" }).ok, false); // 키 없음
  assert.equal(askGate({ ASK_ENABLED: "1", GEMINI_API_KEY: " " }).ok, false);
  assert.equal(askGate({ ASK_ENABLED: "1", GEMINI_API_KEY: "x" }).ok, true);
  const local = askGate({ ASK_ENABLED: "1", GEMINI_API_KEY: "x", VAULT_LOCAL: "1" });
  assert.equal(local.ok, false);
  assert.equal(askGate({ ASK_ENABLED: "1", GEMINI_API_KEY: "x", VAULT_LOCAL: "1", VAULT_ASK_LOCAL: "1" }).ok, true);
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

test("지시문은 대시보드 문구와 같은 ~해요체로 답하라고 해요", () => {
  assert.match(SYSTEM_PROMPT, /해요"체/);
});

test("이어서 묻기: 앞 대화를 넣고 도구 결과는 서버가 다시 계산해요", async () => {
  const { client, calls } = fakeClient([{ parts: [{ text: "이어서 답해요." }] }]);
  const history = validateHistory([
    { question: "폴더 세 개 알려줘", answer: "가장 큰 폴더는 이거예요.", calls: [{ name: "get_folders", input: { limit: 3 } }] },
  ]);
  assert.ok(history);
  const out = await askVault(client, stats, "그 폴더들 공개 비율은?", null, history);
  assert.equal(out.answer, "이어서 답해요.");
  const contents = calls[0].contents;
  assert.deepEqual(
    contents.map((c) => c.role),
    ["user", "model", "user"],
  );
  assert.equal(contents[0].parts[0].text, "폴더 세 개 알려줘");
  assert.equal(contents[1].parts[0].text, "가장 큰 폴더는 이거예요.");
  const replay = contents[2].parts[0].text ?? "";
  assert.match(replay, /get_folders\({"limit":3}\)/);
  const top = [...stats.byFolder].sort((a, b) => b.total - a.total)[0];
  assert.ok(replay.includes(JSON.stringify(top.folder)), "다시 계산한 폴더 결과가 들어가요");
  assert.equal(contents[2].parts.at(-1)?.text, "그 폴더들 공개 비율은?");
});

test("history 검사: 최근 두 번만, 모르는 도구나 틀린 모양은 거절해요", () => {
  assert.deepEqual(validateHistory(undefined), []);
  assert.equal(validateHistory("x"), null);
  assert.equal(validateHistory([{ question: "", answer: "a" }]), null);
  assert.equal(validateHistory([{ question: "q", answer: "a", calls: [{ name: "read_note", input: {} }] }]), null);
  const many = [1, 2, 3].map((i) => ({ question: `q${i}`, answer: `a${i}`.repeat(1), calls: [] }));
  const kept = validateHistory(many);
  assert.deepEqual(kept?.map((t) => t.question), ["q2", "q3"]);
  const long = validateHistory([{ question: "q", answer: "가".repeat(MAX_ANSWER_CHARS + 50) }]);
  assert.equal(long?.[0].answer.length, MAX_ANSWER_CHARS);
  // 브라우저가 보낸 도구 결과(output)는 버리고 이름과 입력만 남겨요.
  const forged = validateHistory([
    { question: "q", answer: "a", calls: [{ name: "get_overview", input: {}, output: { total: 999999 } }] },
  ]);
  assert.deepEqual(forged?.[0].calls, [{ name: "get_overview", input: {} }]);
});

test("앞 대화가 없으면 질문 하나만 보내요", async () => {
  const { client, calls } = fakeClient([{ parts: [{ text: "답" }] }]);
  await askVault(client, stats, "몇 개야?");
  assert.deepEqual(calls[0].contents, [{ role: "user", parts: [{ text: "몇 개야?" }] }]);
});
