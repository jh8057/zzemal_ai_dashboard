/**
 * 질문 창 에이전트: 질문 하나를 받아 조회 도구 5개(ask-tools.ts)만 써서 답해요.
 * 모델이 볼 수 있는 건 가공 통계뿐이고, 도구 호출 기록은 화면에 그대로 보여줘요.
 *
 * 모델은 Gemini API(generateContent, 함수 호출)를 써요. SDK 없이 fetch로 REST를 불러서
 * Next와 Node 테스트(node --test) 양쪽에서 그대로 돌고, 테스트는 가짜 클라이언트만 써요.
 */
import { ASK_TOOLS, runAskTool, type AskToolDef } from "./ask-tools.ts";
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
- 한국어 "~해요"체로 3~6문장, 마크다운 없이 평문으로 답해요. "~합니다"체는 쓰지 않아요.`;

export type ToolTrace = { name: string; input: unknown; output: Record<string, unknown> };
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

/** 실제 Gemini REST 클라이언트. 키는 URL이 아니라 헤더(x-goog-api-key)로만 보내요. */
export function createGeminiClient(env: Env = process.env, fetchImpl: typeof fetch = fetch): GeminiClient {
  const key = geminiApiKey(env);
  if (!key) throw new GeminiError(401, "GEMINI_API_KEY 가 없어요.");
  const model = env.GEMINI_MODEL?.trim() || DEFAULT_ASK_MODEL;
  return {
    model,
    async generate(body) {
      let res: Response;
      try {
        res = await fetchImpl(`${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify(body),
        });
      } catch {
        throw new GeminiError(0, "Gemini API에 연결하지 못했어요.");
      }
      if (!res.ok) {
        let detail = "";
        try {
          detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? "";
        } catch {
          // 본문이 JSON이 아니면 상태 코드만 알려요.
        }
        throw new GeminiError(res.status, detail || `HTTP ${res.status}`);
      }
      return (await res.json()) as GeminiResponse;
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
): Promise<AskResult> {
  const contents: GeminiContent[] = [{ role: "user", parts: [{ text: question }] }];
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
      trace.push({ name: call.name, input, output });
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
