import Anthropic from "@anthropic-ai/sdk";

import { askVault, validateQuestion } from "@/lib/ask-agent";
import { askGate, createRateLimiter, isAllowedHost } from "@/lib/ask-guard";
import { loadStats } from "@/lib/stats";

const allow = createRateLimiter();

function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

const NOT_LOCAL = "질문 창은 이 컴퓨터(localhost)에서 열었을 때만 써요.";

export async function GET(request: Request) {
  if (!isAllowedHost(request.headers.get("host"))) return Response.json({ enabled: false, reason: NOT_LOCAL });
  const gate = askGate();
  return Response.json(gate.ok ? { enabled: true } : { enabled: false, reason: gate.reason });
}

export async function POST(request: Request) {
  if (!isAllowedHost(request.headers.get("host"))) return Response.json({ error: NOT_LOCAL }, { status: 403 });
  const gate = askGate();
  if (!gate.ok) return Response.json({ error: gate.reason }, { status: gate.status });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON 본문이 필요해요." }, { status: 400 });
  }
  const question = validateQuestion((body as { question?: unknown })?.question);
  if (!question) return Response.json({ error: "질문은 1~300자로 보내 주세요." }, { status: 400 });

  if (!allow(clientKey(request))) {
    return Response.json({ error: "잠시 뒤에 다시 물어봐 주세요 (요청 횟수 제한)." }, { status: 429 });
  }

  const { stats, mode } = loadStats();
  try {
    const result = await askVault(new Anthropic(), stats, question);
    return Response.json({ ...result, data: mode.kind === "local" ? "local" : "sample" });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return Response.json({ error: "Claude API 요청 한도에 걸렸어요. 잠시 뒤 다시 시도해 주세요." }, { status: 429 });
    }
    if (error instanceof Anthropic.AuthenticationError) {
      return Response.json({ error: "Claude API 키가 없거나 올바르지 않아요. web/.env.local 의 ANTHROPIC_API_KEY 를 확인해 주세요." }, { status: 503 });
    }
    if (error instanceof Anthropic.APIError) {
      return Response.json({ error: `Claude API 오류 (${error.status ?? "연결"})` }, { status: 502 });
    }
    throw error;
  }
}
