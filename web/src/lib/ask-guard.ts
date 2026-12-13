/**
 * 질문 창을 열어도 되는지와 요청 횟수 제한.
 * 공개 배포에서 남이 API 비용을 쓰지 못하게 기본은 꺼져 있어요.
 */
import { isLocalMode, type Env } from "./mode.ts";

export type Gate = { ok: true } | { ok: false; status: number; reason: string };

export function askGate(env: Env = process.env): Gate {
  if (env.ASK_ENABLED !== "1") {
    return { ok: false, status: 503, reason: "질문 창이 꺼져 있어요 (ASK_ENABLED=1 필요)." };
  }
  // 키는 web/.env.local(커밋 제외)의 GEMINI_API_KEY 에서만 읽어요.
  if (!env.GEMINI_API_KEY?.trim()) {
    return { ok: false, status: 503, reason: "Gemini API 키가 없어요. web/.env.local 에 GEMINI_API_KEY 를 넣어 주세요." };
  }
  // 로컬 모드의 실제 통계를 외부 API로 보내는 건 따로 한 번 더 켜야 해요.
  if (isLocalMode(env) && env.VAULT_ASK_LOCAL !== "1") {
    return { ok: false, status: 403, reason: "로컬 통계로 질문하려면 VAULT_ASK_LOCAL=1 을 켜야 해요." };
  }
  return { ok: true };
}

/**
 * 기본은 이 컴퓨터에서 연 요청만 받아요(localhost). 키를 둔 서버가 바깥에 열려도
 * 다른 사람이 내 요금으로 질문하지 못하게 하려는 것이에요. 바깥에 열려면 ASK_PUBLIC=1.
 */
export function isAllowedHost(host: string | null, env: Env = process.env): boolean {
  if (env.ASK_PUBLIC === "1") return true;
  const name = (host ?? "").replace(/:\d+$/, "").toLowerCase();
  return name === "localhost" || name === "127.0.0.1" || name === "[::1]";
}

export const RATE_WINDOW_MS = 10 * 60 * 1000;
export const RATE_PER_CLIENT = 5;
export const RATE_GLOBAL_PER_DAY = 200;

/**
 * 메모리 안 카운터라 서버 인스턴스마다 따로 세요. 서버리스에서는 대략적인 제한이고,
 * 정확한 상한은 Google AI Studio·Cloud 콘솔의 사용 한도와 결제 예산으로 걸어요.
 */
export function createRateLimiter(now: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  let day = Math.floor(now() / 86_400_000);
  let dayCount = 0;
  return (clientKey: string): boolean => {
    const t = now();
    const today = Math.floor(t / 86_400_000);
    if (today !== day) {
      day = today;
      dayCount = 0;
    }
    if (dayCount >= RATE_GLOBAL_PER_DAY) return false;
    const recent = (hits.get(clientKey) ?? []).filter((x) => t - x < RATE_WINDOW_MS);
    if (recent.length >= RATE_PER_CLIENT) {
      hits.set(clientKey, recent);
      return false;
    }
    recent.push(t);
    hits.set(clientKey, recent);
    dayCount++;
    return true;
  };
}
