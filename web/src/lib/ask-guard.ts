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
  if (!env.ANTHROPIC_API_KEY && !env.ANTHROPIC_AUTH_TOKEN) {
    return { ok: false, status: 503, reason: "Claude API 키가 설정되지 않았어요." };
  }
  // 로컬 모드의 실제 통계를 외부 API로 보내는 건 따로 한 번 더 켜야 해요.
  if (isLocalMode(env) && env.VAULT_ASK_LOCAL !== "1") {
    return { ok: false, status: 403, reason: "로컬 통계로 질문하려면 VAULT_ASK_LOCAL=1 을 켜야 해요." };
  }
  return { ok: true };
}

export const RATE_WINDOW_MS = 10 * 60 * 1000;
export const RATE_PER_CLIENT = 5;
export const RATE_GLOBAL_PER_DAY = 200;

/**
 * 메모리 안 카운터라 서버 인스턴스마다 따로 세요. 서버리스에서는 대략적인 제한이고,
 * 정확한 상한은 Anthropic 콘솔의 사용 한도로 걸어요.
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
