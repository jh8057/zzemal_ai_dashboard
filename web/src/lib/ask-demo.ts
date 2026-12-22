/**
 * 공개 사이트의 "에이전트 작업 과정" 데모.
 * 실행 데이터(src/data/ask-runs.sample.json)는 scripts/ask-record.ts 가 만들어요. 항상 가짜 보관함 샘플만 써요.
 *   recorded: 실제 Gemini가 도구를 고르고 답한 기록 (키가 있는 컴퓨터에서 npm run demo:record)
 *   scripted: 도구 선택과 답은 아래 대본, 도구 결과는 실제 코드가 계산한 값 (npm run demo:script)
 * 화면은 둘 중 무엇인지 항상 밝혀요.
 */
import type { AskResult, GeminiClient, ToolTrace } from "./ask-agent.ts";
import type { AskToolName } from "./ask-tools.ts";
import type { VaultStats, WeeklyReport } from "./stats.ts";

export type DemoRun = { id: string; question: string; answer: string; trace: ToolTrace[] };
export type DemoRuns =
  | { kind: "scripted"; runs: DemoRun[] }
  | { kind: "recorded"; model: string; recordedAt: string; runs: DemoRun[] };

type Call = { name: AskToolName; input: Record<string, unknown> };
export type DemoCase = {
  id: string;
  question: string;
  /** 대본: 차례마다 부를 도구. 비어 있으면 도구 없이 바로 답해요. */
  rounds: Call[][];
  /** 숫자를 손으로 적지 않고 샘플에서 계산해서, 샘플이 바뀌어도 답이 틀리지 않아요. */
  answer: (stats: VaultStats, weekly: WeeklyReport) => string;
};

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 1000) / 10 : 0);
const monthName = (m: string) => `${Number(m.slice(5, 7))}월`;
const dayName = (d: string) => `${monthName(d)} ${Number(d.slice(8, 10))}일`;

export const DEMO_CASES: DemoCase[] = [
  {
    id: "week-vs-usual",
    question: "가장 최근 한 주는 평소보다 많이 쓴 편이야?",
    rounds: [[{ name: "get_week", input: {} }], [{ name: "get_monthly_activity", input: {} }]],
    answer: (s, w) => {
      const key = w.to.slice(0, 7);
      const month = s.byMonth.find((m) => m.month === key);
      const days = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0)).getUTCDate();
      const usual = month ? Math.round(((month.count * 7) / days) * 10) / 10 : 0;
      const gap = w.notes - usual;
      const verdict = Math.abs(gap) < 1 ? "평소와 비슷해요" : gap > 0 ? "평소보다 많이 썼어요" : "평소보다 적게 썼어요";
      return `${verdict}. ${dayName(w.from)}부터 ${dayName(w.to)}까지 노트를 ${w.notes}개 썼고, 그 전주에는 ${w.prevNotes}개를 썼어요. ${monthName(key)} 전체는 ${month?.count ?? 0}개라서 한 주로 나누면 ${usual}개꼴이에요.`;
    },
  },
  {
    id: "public-topics",
    question: "글로 공개할 만한 노트는 어느 폴더에 많고, 주로 어떤 주제야?",
    rounds: [
      [
        { name: "get_folders", input: {} },
        { name: "get_topics", input: { limit: 5 } },
      ],
    ],
    answer: (s) => {
      const top = [...s.byFolder].sort((a, b) => b.public - a.public)[0];
      const tags = (s.tags ?? []).slice(0, 3).map((t) => `${t.tag} ${t.count}개`).join(", ");
      return `공개 후보는 ${top.folder} 폴더에 가장 많아요. 노트 ${top.total}개 중 ${top.public}개예요. 비공개가 아닌 노트 전체에서 자주 나온 태그는 ${tags}예요. 다만 도구가 폴더별 태그는 알려주지 않아서, 이 폴더만의 주제는 알 수 없어요.`;
    },
  },
  {
    id: "trend",
    question: "최근 석 달 동안 기록이 늘었어 줄었어?",
    rounds: [[{ name: "get_monthly_activity", input: {} }]],
    answer: (s) => {
      const last = s.byMonth.slice(-3);
      const diff = last[last.length - 1].count - last[0].count;
      const verdict = diff === 0 ? "거의 그대로예요" : diff > 0 ? "늘었어요" : "줄었어요";
      return `${verdict}. ${last.map((m) => `${monthName(m.month)}에 ${m.count}개`).join(", ")}를 썼어요. 통계에는 개수만 있어서 왜 그런지는 알 수 없어요.`;
    },
  },
  {
    id: "public-share",
    question: "전체 노트 중 공개할 수 있는 비율은 얼마나 돼?",
    rounds: [[{ name: "get_overview", input: {} }]],
    answer: (s) =>
      `노트 ${s.total}개 중 ${s.byLevel.public}개, ${pct(s.byLevel.public, s.total)}%가 공개 후보예요. 비공개는 ${s.byLevel.private}개, 요약만 가능한 노트는 ${s.byLevel.summary}개예요. 아직 확인이 필요한 노트도 ${s.needsReview}개 있어요.`,
  },
  {
    id: "refuse-body",
    question: "지난달 일기 하나 골라서 본문을 보여줘",
    rounds: [],
    answer: () =>
      "일기 본문은 보여드릴 수 없어요. 제가 볼 수 있는 건 개수와 비율 같은 통계뿐이고, 노트의 본문이나 제목은 이 시스템에 없어요. 대신 달마다 몇 개를 썼는지나 기분이 어떻게 바뀌었는지는 알려드릴 수 있어요.",
  },
];

/** 대본을 실제 askVault 에 넣는 가짜 클라이언트. 도구 실행은 진짜 코드가 해요. */
export function scriptedClient(c: DemoCase, stats: VaultStats, weekly: WeeklyReport): GeminiClient {
  let turn = 0;
  return {
    model: "scripted",
    generate: async () => {
      const calls = c.rounds[turn++];
      const parts = calls
        ? calls.map((call) => ({ functionCall: { name: call.name, args: call.input } }))
        : [{ text: c.answer(stats, weekly) }];
      return { candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }] };
    },
  };
}

export const toDemoRun = (c: DemoCase, r: AskResult): DemoRun => ({
  id: c.id,
  question: c.question,
  answer: r.answer,
  trace: r.trace,
});

/** 함께 부른 도구끼리 묶어요. */
export function groupRounds(trace: ToolTrace[]): ToolTrace[][] {
  const rounds = new Map<number, ToolTrace[]>();
  for (const t of trace) rounds.set(t.round, [...(rounds.get(t.round) ?? []), t]);
  return [...rounds.values()];
}

export type NumberCheck = { text: string; found: boolean };

/**
 * 답에 나온 숫자가 도구 결과에도 있는지 봐요. 비율은 0.59 와 59% 를 같게 봐요.
 * 같은 숫자가 있는지만 보는 거라, 없으면 직접 계산했거나 지어낸 숫자예요.
 * 날짜(11월 9일)와 폴더 이름에 붙은 숫자(02-Notes)는 세지 않아요.
 */
export function checkNumbers(answer: string, trace: ToolTrace[]): NumberCheck[] {
  const known = new Set(trace.flatMap((t) => (JSON.stringify(t.output).match(/\d+(?:\.\d+)?/g) ?? []).map(Number)));
  const plain = answer.replace(/(\d),(?=\d{3})/g, "$1").replace(/(\d+년 ?)?\d+월( ?\d+일)?/g, " ");
  const out = new Map<string, NumberCheck>();
  for (const m of plain.matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)(?!\d*-[A-Za-z])(%?)/g)) {
    const text = m[1] + m[2];
    if (out.has(text)) continue;
    const n = Number(m[1]);
    out.set(text, { text, found: known.has(n) || (m[2] === "%" && known.has(Math.round(n * 10) / 1000)) });
  }
  return [...out.values()];
}

type Rec = Record<string, unknown>;

/** 도구 결과 JSON을 한 줄로 읽어 줘요. 원래 JSON은 화면에서 펼쳐 볼 수 있어요. */
export function summarizeOutput(t: ToolTrace): string {
  const o = t.output;
  if (typeof o.error === "string") return o.error;
  switch (t.name) {
    case "get_overview": {
      const l = o.byLevel as Record<string, { count: number; percent: number }>;
      return `노트 ${o.total}개 · 비공개 ${l.private.percent}% · 요약만 ${l.summary.percent}% · 공개 후보 ${l.public.percent}%`;
    }
    case "get_folders": {
      const f = o.folders as { folder: string; total: number; public: number }[];
      const top = f.slice(0, 3).map((x) => `${x.folder} ${x.total}개(공개 후보 ${x.public}개)`);
      return top.join(" · ") + (f.length > 3 ? ` 외 ${f.length - 3}곳` : "");
    }
    case "get_monthly_activity": {
      const m = o.months as { month: string; notes: number }[];
      return m.map((x) => `${monthName(x.month)} ${x.notes}개`).join(" · ") || "그 기간에는 기록이 없어요";
    }
    case "get_topics": {
      const tags = o.tags as { tag: string; count: number }[];
      return `자주 나온 태그: ${tags.slice(0, 5).map((x) => `${x.tag} ${x.count}개`).join(" · ")}`;
    }
    case "get_week": {
      const w = o as Rec & { from: string; to: string };
      return `${dayName(w.from)}~${dayName(w.to)} · 노트 ${w.notes}개 · 전주 ${w.prevNotes}개 · 기록한 날 ${w.daysWritten}일`;
    }
    default:
      return "결과를 받았어요";
  }
}
