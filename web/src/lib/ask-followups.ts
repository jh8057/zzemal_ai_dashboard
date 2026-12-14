/**
 * 답 아래에 보여줄 이어서 물을 질문 칩. 이번 답에서 부른 도구를 보고, 아직 안 본 쪽을 묻는 질문을 골라요.
 * 질문은 모두 도구 5개로 답할 수 있는 것만 둬요.
 */
import type { AskToolName } from "./ask-tools.ts";

const NEXT: Record<AskToolName, string[]> = {
  get_overview: ["폴더별로 나누면 비공개가 가장 많은 곳은 어디야?", "이 숫자가 최근 석 달 동안 어떻게 바뀌었어?"],
  get_folders: ["방금 폴더들의 공개 비율을 비교해 줘", "자주 함께 나오는 주제는 뭐야?"],
  get_monthly_activity: ["기록이 가장 많았던 달과 가장 적었던 달을 알려줘", "이번 주는 지난주보다 많이 썼어?"],
  get_topics: ["그 주제들이 나온 시기에 기록이 늘었어?", "전체 노트 중 공개할 수 있는 비율은 얼마나 돼?"],
  get_week: ["이번 주에 새로 나온 주제는 뭐야?", "최근 석 달 흐름과 비교하면 이번 주는 어때?"],
};

// 도구를 하나도 안 불렀으면(알 수 없다고 답한 경우 등) 통계 전체를 보는 질문부터 권해요.
const FALLBACK = ["전체 노트 중 공개할 수 있는 비율은 얼마나 돼?", "최근 석 달 동안 기록이 늘었어 줄었어?"];

export const MAX_FOLLOW_UPS = 3;
// 이어서 묻기에서 서버로 넘기는 앞 질문 수. 화면(AskBox)과 서버(ask-agent) 양쪽이 이 값을 써요.
export const MAX_HISTORY_TURNS = 2;

/** 이번 답의 도구 순서대로 다음 질문을 모으고, 이미 물은 질문은 빼요. */
export function suggestFollowUps(toolNames: string[], asked: string[] = []): string[] {
  const seen = new Set(asked.map((q) => q.trim()));
  const pool = toolNames.length
    ? [...new Set(toolNames)].flatMap((n) => NEXT[n as AskToolName] ?? [])
    : FALLBACK;
  const out: string[] = [];
  for (const q of pool.length ? pool : FALLBACK) {
    if (seen.has(q) || out.includes(q)) continue;
    out.push(q);
    if (out.length === MAX_FOLLOW_UPS) break;
  }
  return out;
}
