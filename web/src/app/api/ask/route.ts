import { askVault, createGeminiClient, GeminiError, validateHistory, validateQuestion } from "@/lib/ask-agent";
import { askGate, createRateLimiter, isAllowedHost } from "@/lib/ask-guard";
import { loadStats, loadWeekly } from "@/lib/stats";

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
  const history = validateHistory((body as { history?: unknown })?.history);
  if (!history) return Response.json({ error: "앞 대화(history) 형식이 올바르지 않아요." }, { status: 400 });

  if (!allow(clientKey(request))) {
    return Response.json({ error: "잠시 뒤에 다시 물어봐 주세요 (요청 횟수 제한)." }, { status: 429 });
  }

  const { stats, mode } = loadStats();
  try {
    const result = await askVault(createGeminiClient(), stats, question, loadWeekly()?.report ?? null, history);
    return Response.json({ ...result, data: mode.kind === "local" ? "local" : "sample" });
  } catch (error) {
    if (!(error instanceof GeminiError)) throw error;
    if (error.status === 429) {
      return Response.json({ error: "Gemini API 요청 한도에 걸렸어요. 잠시 뒤 다시 시도해 주세요." }, { status: 429 });
    }
    if (error.status === 401 || error.status === 403 || /api key/i.test(error.message)) {
      return Response.json(
        { error: "Gemini API 키가 없거나 올바르지 않아요. web/.env.local 의 GEMINI_API_KEY 를 확인해 주세요." },
        { status: 503 },
      );
    }
    if (error.status === 404) {
      return Response.json(
        { error: "Gemini 모델을 찾지 못했어요. web/.env.local 의 GEMINI_MODEL 을 확인해 주세요." },
        { status: 502 },
      );
    }
    if (error.status === 0 || error.status === 503) {
      return Response.json(
        { error: "Gemini가 지금 붐비거나 연결이 안 돼요. 잠시 뒤 다시 시도해 주세요." },
        { status: 503 },
      );
    }
    // 오류 본문에는 키가 들어가지 않지만, 화면에는 상태 코드만 보여줘요.
    return Response.json({ error: `Gemini API 오류 (${error.status})` }, { status: 502 });
  }
}
