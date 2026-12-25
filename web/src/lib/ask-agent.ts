/**
 * 질문 창 에이전트: 질문 하나를 받아 조회 도구 5개(ask-tools.ts)만 써서 답해요.
 * 모델이 볼 수 있는 건 가공 통계뿐이고, 도구 호출 기록은 화면에 그대로 보여줘요.
 *
 * 모델은 Gemini API(generateContent, 함수 호출)를 써요. SDK 없이 fetch로 REST를 불러서
 * Next와 Node 테스트(node --test) 양쪽에서 그대로 돌고, 테스트는 가짜 클라이언트만 써요.
 */
import { MAX_HISTORY_TURNS } from "./ask-followups.ts";
import { ASK_TOOLS, runAskTool, type AskToolDef } from "./ask-tools.ts";

export { MAX_HISTORY_TURNS };
import type { Env } from "./mode.ts";
import type { VaultStats, WeeklyReport } from "./stats.ts";

// 기본 모델. 바꾸려면 web/.env.local 에 GEMINI_MODEL 을 적어요.
export const DEFAULT_ASK_MODEL = "gemini-3.8-flash";
export const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
export const MAX_QUESTION_CHARS = 300;
// 도구 → 답 왕복 최대 횟수. 넘으면 지금까지 모은 것으로 멈춰요.
export const MAX_STEPS = 6;

export const SYSTEM_PROMPT = `당신은 개인 노트 보관함의 "가공된 통계"만 볼 수 있는 안내자예요.
- 쓸 수 있는 정보는 도구 5개(get_overview, get_folders, get_monthly_activity, get_topics, get_week)의 결과뿐이에요. "이번 주"나 "지난주"를 물으면 get_week를 써요. 노트 본문, 제목, 파일 이름은 이 시스템 어디에도 없어요.
- 숫자는 반드시 도구로 확인한 값만 말해요. 도구로 알 수 없는 것(특정 노트 내용, 개인의 사생활 추측 등)은 알 수 없다고 짧게 말해요.
- 감정(mood)과 태그 통계로 개인의 상태를 진단하거나 단정하지 말고, 숫자가 보여주는 흐름만 설명해요.
- 앞 질문과 답이 함께 오면 그 흐름을 이어서 답해요. 앞 답의 도구 결과는 서버가 지금 통계로 다시 계산한 값이에요. 앞 답 문장에 나온 숫자는 그대로 믿지 말고 도구 결과로 확인해요.
- 한국어 "~해요"체로 3~6문장, 마크다운 없이 평문으로 답해요. "~합니다"체는 쓰지 않아요.`;

// 이어서 묻기: 앞 대화는 최근 몇 번만, 길이를 잘라서 넘겨요.
export const MAX_ANSWER_CHARS = 1200;
export const MAX_CALLS_PER_TURN = MAX_STEPS * 2;
const MAX_REPLAY_CHARS = 1500;

/** round: 모델에게 몇 번째로 물었을 때 부른 도구인지(1부터). 같은 round 는 한 번에 함께 부른 거예요. */
export type ToolTrace = { round: number; name: string; input: unknown; output: Record<string, unknown> };
export type AskResult = { answer: string; trace: ToolTrace[]; stopReason: string; model: string };

/** Gemini 요청·응답 중 여기서 쓰는 부분만. */
export type GeminiPart = {
  text?: string;
  thought?: boolean;
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
  [key: string]: unknown; // thoughtSignature 등은 받은 그대로 돌려보내요.
};
export type GeminiContent = { role: "user" | "model"; parts: GeminiPart[] };
export type GeminiRequest = {
  systemInstruction: { parts: { text: string }[] };
  contents: GeminiContent[];
  tools: { functionDeclarations: { name: string; description: string; parameters: unknown }[] }[];
  toolConfig: { functionCallingConfig: { mode: "AUTO" } };
  generationConfig: { maxOutputTokens: number };
};
export type GeminiResponse = {
  candidates?: { content?: { role?: string; parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  modelVersion?: string;
};

/** 테스트에서 가짜 클라이언트를 넣을 수 있게 요청 하나만 받는 함수로 둬요. */
export type GeminiClient = { model: string; generate: (body: GeminiRequest) => Promise<GeminiResponse> };

/** API 키 문제, 요청 한도, 그 밖의 오류를 라우트에서 구분하려고 상태 코드를 실어요. */
export class GeminiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "GeminiError";
    this.status = status;
  }
}

export function geminiApiKey(env: Env = process.env): string | undefined {
  return env.GEMINI_API_KEY?.trim() || undefined;
}

export type RetryOptions = {
  /** 요청 한 번을 기다리는 시간. 넘으면 끊어요. */
  timeoutMs?: number;
  /** 처음 요청이 실패한 뒤 다시 해 보는 횟수. */
  retries?: number;
  /** 첫 재시도 전 대기 시간. 다음부터 두 배씩 늘어요. */
  backoffMs?: number;
  onRetry?: (error: GeminiError, attempt: number) => void;
};

// 질문 창에서 기다릴 만한 시간. 명령줄 스크립트는 SCRIPT_RETRY 로 더 오래 버텨요.
const DEFAULT_RETRY = { timeoutMs: 30_000, retries: 1, backoffMs: 1_000 };
export const SCRIPT_RETRY: RetryOptions = {
  timeoutMs: 60_000,
  retries: 4,
  backoffMs: 2_000,
  onRetry: (error, attempt) => console.error(`  다시 시도 ${attempt}: ${error.message}`),
};

/** 잠깐 뒤 풀릴 수 있는 오류만 다시 해요. 0은 연결 실패와 시간 초과, 429(한도)는 바로 알려요. */
const RETRYABLE = new Set([0, 500, 502, 503, 504]);

/** 실제 Gemini REST 클라이언트. 키는 URL이 아니라 헤더(x-goog-api-key)로만 보내요. */
export function createGeminiClient(
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch,
  options: RetryOptions = {},
): GeminiClient {
  const key = geminiApiKey(env);
  if (!key) throw new GeminiError(401, "GEMINI_API_KEY 가 없어요.");
  const model = env.GEMINI_MODEL?.trim() || DEFAULT_ASK_MODEL;
  const { timeoutMs, retries, backoffMs } = { ...DEFAULT_RETRY, ...options };

  async function send(body: GeminiRequest): Promise<GeminiResponse> {
    try {
      const res = await fetchImpl(`${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key! },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return (await res.json()) as GeminiResponse;
      let detail = "";
      try {
        detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? "";
      } catch {
        // 본문이 JSON이 아니면 상태 코드만 알려요.
      }
      throw new GeminiError(res.status, detail || `HTTP ${res.status}`);
    } catch (error) {
      if (error instanceof GeminiError) throw error;
      const timedOut = (error as Error)?.name === "TimeoutError";
      throw new GeminiError(
        0,
        timedOut ? `Gemini API가 ${timeoutMs / 1000}초 안에 답하지 않았어요.` : "Gemini API에 연결하지 못했어요.",
      );
    }
  }

  return {
    model,
    async generate(body) {
      for (let attempt = 1; ; attempt++) {
        try {
          return await send(body);
        } catch (error) {
          if (!(error instanceof GeminiError) || !RETRYABLE.has(error.status) || attempt > retries) throw error;
          options.onRetry?.(error, attempt);
          await new Promise((resolve) => setTimeout(resolve, backoffMs * 2 ** (attempt - 1)));
        }
      }
    },
  };
}

/** Gemini 함수 선언은 OpenAPI 부분집합이라 additionalProperties 를 빼고 보내요. */
export function toFunctionDeclaration(tool: AskToolDef) {
  const { properties, required } = tool.input_schema;
  const parameters: Record<string, unknown> = { type: "object", properties };
  if (required?.length) parameters.required = required;
  return { name: tool.name, description: tool.description, parameters };
}

export function validateQuestion(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const q = raw.trim();
  if (!q || q.length > MAX_QUESTION_CHARS) return null;
  return q;
}

/** 앞 질문 하나. 도구 결과는 보내지 않고 이름과 입력만 보내면 서버가 다시 계산해요. */
export type AskTurn = { question: string; answer: string; calls: { name: string; input: Record<string, unknown> }[] };

/**
 * 브라우저가 보낸 history 를 검사해요. 없으면 빈 배열, 모양이 틀리면 null.
 * 도구 결과를 브라우저에서 받지 않는 건, 조작된 숫자가 모델에 들어가지 않게 하려는 거예요.
 */
export function validateHistory(raw: unknown): AskTurn[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) return null;
  const turns: AskTurn[] = [];
  for (const item of raw.slice(-MAX_HISTORY_TURNS)) {
    if (!item || typeof item !== "object") return null;
    const t = item as Record<string, unknown>;
    const question = validateQuestion(t.question);
    if (!question || typeof t.answer !== "string") return null;
    const answer = t.answer.trim().slice(0, MAX_ANSWER_CHARS);
    if (!answer) return null;
    const rawCalls = t.calls ?? [];
    if (!Array.isArray(rawCalls)) return null;
    const calls: AskTurn["calls"] = [];
    for (const c of rawCalls.slice(0, MAX_CALLS_PER_TURN)) {
      const call = c as { name?: unknown; input?: unknown };
      if (!call || typeof call.name !== "string" || !ASK_TOOLS.some((tool) => tool.name === call.name)) return null;
      const input = call.input && typeof call.input === "object" && !Array.isArray(call.input) ? call.input : {};
      calls.push({ name: call.name, input: input as Record<string, unknown> });
    }
    turns.push({ question, answer, calls });
  }
  return turns;
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…(잘림)` : text;
}

/** 앞 대화를 Gemini contents 로 바꿔요. 도구 결과는 지금 통계로 다시 계산해서 이번 질문 앞에 붙여요. */
export function historyContents(
  stats: VaultStats,
  history: AskTurn[],
  question: string,
  weekly?: WeeklyReport | null,
): GeminiContent[] {
  const contents: GeminiContent[] = [];
  for (const turn of history) {
    contents.push({ role: "user", parts: [{ text: turn.question }] });
    contents.push({ role: "model", parts: [{ text: turn.answer }] });
  }
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const call of history.flatMap((t) => t.calls)) {
    const key = `${call.name}(${JSON.stringify(call.input)})`;
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(`- ${key} → ${clip(JSON.stringify(runAskTool(stats, call.name, call.input, weekly)), MAX_REPLAY_CHARS)}`);
  }
  const parts: GeminiPart[] = [];
  if (lines.length) {
    parts.push({ text: `[앞 답에서 부른 도구를 지금 통계로 다시 계산한 결과]\n${lines.join("\n")}` });
  }
  parts.push({ text: question });
  contents.push({ role: "user", parts });
  return contents;
}

function textOf(parts: GeminiPart[]): string {
  return parts
    .filter((p) => typeof p.text === "string" && !p.thought)
    .map((p) => p.text)
    .join("\n")
    .trim();
}

// 안전 필터 등으로 막힌 응답. 짧은 안내로 바꿔요.
const BLOCKED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"]);

export async function askVault(
  client: GeminiClient,
  stats: VaultStats,
  question: string,
  weekly?: WeeklyReport | null,
  history: AskTurn[] = [],
): Promise<AskResult> {
  const contents = historyContents(stats, history, question, weekly);
  const trace: ToolTrace[] = [];
  const tools = [{ functionDeclarations: ASK_TOOLS.map(toFunctionDeclaration) }];

  for (let step = 0; step < MAX_STEPS; step++) {
    const response = await client.generate({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents,
      tools,
      toolConfig: { functionCallingConfig: { mode: "AUTO" } },
      generationConfig: { maxOutputTokens: 4000 },
    });
    const model = response.modelVersion || client.model;
    const candidate = response.candidates?.[0];
    const reason = response.promptFeedback?.blockReason ?? candidate?.finishReason ?? "unknown";
    if (response.promptFeedback?.blockReason || BLOCKED.has(reason)) {
      return { answer: "이 질문에는 답할 수 없어요.", trace, stopReason: "refusal", model };
    }

    const parts = candidate?.content?.parts ?? [];
    const calls = parts.flatMap((p) => (p.functionCall ? [p.functionCall] : []));
    if (calls.length === 0) {
      return { answer: textOf(parts) || "답을 만들지 못했어요.", trace, stopReason: reason, model };
    }

    // 모델 차례는 받은 그대로(thoughtSignature 포함) 다시 넣어야 다음 요청이 이어져요.
    contents.push({ role: "model", parts });
    const results: GeminiPart[] = [];
    for (const call of calls) {
      const input = call.args ?? {};
      const output = runAskTool(stats, call.name, input, weekly);
      trace.push({ round: step + 1, name: call.name, input, output });
      results.push({
        functionResponse: {
          ...(call.id ? { id: call.id } : {}),
          name: call.name,
          response: "error" in output ? { error: output } : { output },
        },
      });
    }
    contents.push({ role: "user", parts: results });
  }
  return {
    answer: "도구를 너무 많이 불러서 여기서 멈췄어요. 질문을 좁혀 주세요.",
    trace,
    stopReason: "max_steps",
    model: client.model,
  };
}
