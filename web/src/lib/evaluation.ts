import sample from "@/data/eval.sample.json";

/** 가짜 보관함(정답이 붙은 평가 세트)으로 잰 분류기 성적. 실제 자료와는 상관없어요. */
export type EvalSummary = {
  total: number;
  accuracy: number;
  leaks: number;
  overStrict: number;
  reviewRate: number;
  piiLeftInPublic: number;
  piiPlanted: number;
  piiMissed: number;
  byCase: { case: string; total: number; correct: number; leaks: number }[];
};

export const evalSummary = sample as EvalSummary;

const GROUP_LABEL: Record<string, string> = { normal: "일반 노트", pii: "개인정보 심은 노트", trap: "함정 케이스" };

/** "pii:전화", "trap:root-file" 같은 케이스를 앞 글자로 묶어요. */
export function groupCases(byCase: EvalSummary["byCase"]) {
  const groups = new Map<string, { label: string; total: number; correct: number; leaks: number; names: string[] }>();
  for (const c of byCase) {
    const cut = c.case.indexOf(":");
    const key = cut < 0 ? c.case : c.case.slice(0, cut);
    const name = cut < 0 ? "" : c.case.slice(cut + 1);
    const g = groups.get(key) ?? { label: GROUP_LABEL[key] ?? key, total: 0, correct: 0, leaks: 0, names: [] };
    g.total += c.total;
    g.correct += c.correct;
    g.leaks += c.leaks;
    if (name) g.names.push(name);
    groups.set(key, g);
  }
  return [...groups.values()];
}
