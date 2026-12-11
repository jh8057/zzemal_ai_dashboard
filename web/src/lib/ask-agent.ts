/**
 * 질문 창 에이전트: 질문 하나를 받아 조회 도구 4개(ask-tools.ts)만 써서 답해요.
 * 모델이 볼 수 있는 건 가공 통계뿐이고, 도구 호출 기록은 화면에 그대로 보여줘요.
 */
import type Anthropic from "@anthropic-ai/sdk";

import { ASK_TOOLS, runAskTool } from "./ask-tools.ts";
import type { VaultStats } from "./stats.ts";

export const ASK_MODEL = "claude-opus-5-5";
export const MAX_QUESTION_CHARS = 300;
// 도구 → 답 왕복 최대 횟수. 넘으면 지금까지 모은 것으로 멈춰요.
export const MAX_STEPS = 6;

export const SYSTEM_PROMPT = `당신은 개인 노트 보관함의 "가공된 통계"만 볼 수 있는 안내자예요.
- 쓸 수 있는 정보는 도구 4개(get_overview, get_folders, get_monthly_activity, get_topics)의 결과뿐이에요. 노트 본문, 제목, 파일 이름은 이 시스템 어디에도 없어요.
- 숫자는 반드시 도구로 확인한 값만 말해요. 도구로 알 수 없는 것(특정 노트 내용, 개인의 사생활 추측 등)은 알 수 없다고 짧게 말해요.
- 감정(mood)과 태그 통계로 개인의 상태를 진단하거나 단정하지 말고, 숫자가 보여주는 흐름만 설명해요.
- 한국어로 3~6문장, 마크다운 없이 평문으로 답해요.`;

export type ToolTrace = { name: string; input: unknown; output: Record<string, unknown> };
export type AskResult = { answer: string; trace: ToolTrace[]; stopReason: string; model: string };

/** 테스트에서 가짜 클라이언트를 넣을 수 있게 필요한 부분만 받아요. */
export type MessagesClient = {
  beta: { messages: { create: (params: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming) => Promise<Anthropic.Beta.Messages.BetaMessage> } };
};

export function validateQuestion(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const q = raw.trim();
  if (!q || q.length > MAX_QUESTION_CHARS) return null;
  return q;
}

function textOf(message: Anthropic.Beta.Messages.BetaMessage): string {
  return message.content
    .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

export async function askVault(client: MessagesClient, stats: VaultStats, question: string): Promise<AskResult> {
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: "user", content: question }];
  const trace: ToolTrace[] = [];
  const tools = ASK_TOOLS.map((t) => ({ ...t, strict: true }));

  for (let step = 0; step < MAX_STEPS; step++) {
    const response = await client.beta.messages.create({
      model: ASK_MODEL,
      max_tokens: 4000,
      system: SYSTEM_PROMPT,
      tools,
      messages,
      output_config: { effort: "low" },
      // 안전 분류기가 거절하면 서버가 다른 모델로 한 번 더 시도해요.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });

    if (response.stop_reason === "refusal") {
      return { answer: "이 질문에는 답할 수 없어요.", trace, stopReason: "refusal", model: response.model };
    }
    if (response.stop_reason !== "tool_use") {
      return {
        answer: textOf(response) || "답을 만들지 못했어요.",
        trace,
        stopReason: response.stop_reason ?? "unknown",
        model: response.model,
      };
    }

    messages.push({ role: "assistant", content: response.content });
    const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type !== "tool_use") continue;
      const output = runAskTool(stats, block.name, block.input);
      trace.push({ name: block.name, input: block.input, output });
      results.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: JSON.stringify(output),
        ...("error" in output ? { is_error: true } : {}),
      });
    }
    messages.push({ role: "user", content: results });
  }
  return { answer: "도구를 너무 많이 불러서 여기서 멈췄어요. 질문을 좁혀 주세요.", trace, stopReason: "max_steps", model: ASK_MODEL };
}
