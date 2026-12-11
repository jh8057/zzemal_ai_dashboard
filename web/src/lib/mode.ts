export type Env = Record<string, string | undefined>;

/**
 * 로컬 모드: VAULT_LOCAL=1 일 때만 켜져요. 배포 환경(Vercel 등)에서는 값과 상관없이 항상 꺼져요.
 * 실제 통계는 저장소 루트의 private/ (커밋 제외)에서만 읽어요.
 */
export function isLocalMode(env: Env = process.env): boolean {
  if (env.VERCEL || env.CI) return false;
  return env.VAULT_LOCAL === "1";
}
