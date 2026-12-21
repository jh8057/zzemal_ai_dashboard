/**
 * 질문 창 에이전트가 쓸 수 있는 조회 도구 5개.
 * 모두 이미 가공된 통계(VaultStats)만 읽어요. 노트 본문, 파일 이름, 경로는 여기 없어서 꺼낼 수도 없어요.
 * 이 파일은 Next와 Node 테스트(node --test) 양쪽에서 쓰여서 타입 말고는 다른 모듈을 가져오지 않아요.
 */
import type { Level, VaultStats, WeeklyReport } from "./stats.ts";

export type AskToolName = "get_overview" | "get_folders" | "get_monthly_activity" | "get_topics" | "get_week";

export type AskToolDef = {
  name: AskToolName;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required?: string[];
    additionalProperties: false;
  };
};

const LEVELS: Level[] = ["private", "summary", "public"];
const MONTH = /^\d{4}-\d{2}$/;

export const ASK_TOOLS: AskToolDef[] = [
  {
    name: "get_overview",
    description:
      "보관함 전체 요약. 전체 노트 수, 공개 단계별(private/summary/public) 개수와 비율, 확인 필요 수, 규칙 충돌 수, frontmatter 없는 노트 수, 폴더 규칙만으로 정해진 노트 수, 통계를 만든 시각을 돌려줘요.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_folders",
    description:
      "최상위 폴더별 노트 수와 공개 단계별 개수. folder를 주면 그 폴더 하나만, 없으면 노트가 많은 순으로 최대 limit개를 돌려줘요.",
    input_schema: {
      type: "object",
      properties: {
        folder: { type: "string", description: "최상위 폴더 이름 (예: 01-Dev-Notes). 없으면 전체." },
        limit: { type: "integer", description: "돌려줄 폴더 수, 1~30. 기본 10." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_monthly_activity",
    description:
      "월별로 쓴 노트 수와, 있으면 월별 감정(mood) 개수. from/to는 YYYY-MM 형식이고 둘 다 포함해요.",
    input_schema: {
      type: "object",
      properties: {
        from: { type: "string", description: "시작 월 YYYY-MM (포함)" },
        to: { type: "string", description: "끝 월 YYYY-MM (포함)" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_topics",
    description:
      "비공개가 아닌 노트에서 자주 나온 태그와 자주 함께 나온 태그 쌍, 전체 감정(mood) 종류, 태그를 큰 관심 분야로 묶은 분야별 노트 수와 비중(규칙에 분야가 있을 때만). 드물거나 비공개인 태그는 이미 빠져 있어요.",
    input_schema: {
      type: "object",
      properties: {
        limit: { type: "integer", description: "돌려줄 태그 수, 1~20. 기본 10." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_week",
    description:
      "가장 최근 주간 회고(월~일). 그 주 노트 수와 지난주 노트 수, 기록한 날 수와 요일, 기분(mood)별 개수와 지난주 개수, 많이 나온 태그, 지난 4주에 없다가 새로 나온 태그를 돌려줘요. 주간 회고를 아직 만들지 않았으면 error를 돌려줘요.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
];

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
  return Math.min(max, Math.max(min, n));
}

function monthArg(value: unknown): string | undefined {
  return typeof value === "string" && MONTH.test(value) ? value : undefined;
}

function pct(n: number, total: number): number {
  return total ? Math.round((n / total) * 1000) / 10 : 0;
}

/** 도구 하나를 실행해요. 모르는 도구나 이상한 입력은 예외 대신 error 필드로 돌려줘요. */
export function runAskTool(
  stats: VaultStats,
  name: string,
  input: unknown,
  weekly?: WeeklyReport | null,
): Record<string, unknown> {
  const args = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  switch (name) {
    case "get_overview":
      return {
        source: stats.source,
        generatedAt: stats.generatedAt,
        total: stats.total,
        byLevel: Object.fromEntries(
          LEVELS.map((l) => [l, { count: stats.byLevel[l], percent: pct(stats.byLevel[l], stats.total) }]),
        ),
        needsReview: stats.needsReview,
        conflicts: stats.conflicts,
        missingFrontmatter: stats.missingFrontmatter,
        folderOnly: stats.folderOnly,
      };
    case "get_folders": {
      const sorted = [...stats.byFolder].sort((a, b) => b.total - a.total);
      if (typeof args.folder === "string" && args.folder) {
        const hit = sorted.find((f) => f.folder === args.folder);
        return hit
          ? { folders: [hit] }
          : { folders: [], error: `폴더 '${args.folder}'는 통계에 없어요.`, known: sorted.map((f) => f.folder) };
      }
      return { folders: sorted.slice(0, clampInt(args.limit, 1, 30, 10)), totalFolders: sorted.length };
    }
    case "get_monthly_activity": {
      const from = monthArg(args.from);
      const to = monthArg(args.to);
      const inRange = (m: string) => (!from || m >= from) && (!to || m <= to);
      const moods = new Map((stats.moodByMonth ?? []).map((r) => [r.month, r.counts]));
      const months = stats.byMonth
        .filter((m) => inRange(m.month))
        .map((m) => ({ month: m.month, notes: m.count, ...(moods.has(m.month) ? { moods: moods.get(m.month) } : {}) }));
      const warnings = [
        ...(args.from !== undefined && !from ? ["from은 YYYY-MM 형식이 아니라서 무시했어요."] : []),
        ...(args.to !== undefined && !to ? ["to는 YYYY-MM 형식이 아니라서 무시했어요."] : []),
      ];
      return { months, ...(warnings.length ? { warnings } : {}) };
    }
    case "get_topics": {
      const limit = clampInt(args.limit, 1, 20, 10);
      return {
        tags: (stats.tags ?? []).slice(0, limit),
        tagPairs: (stats.tagLinks ?? []).slice(0, limit),
        moods: stats.moods ?? [],
        // 관심 분야: 한 노트가 여러 분야에 걸리면 각각 세요. share는 태그 있는 노트 중 비율(0~1)이에요.
        ...(stats.interests
          ? {
              interests: {
                taggedNotes: stats.interests.tagged,
                areas: stats.interests.areas.map((a) => ({
                  area: a.area,
                  notes: a.count,
                  share: Math.round((a.count / Math.max(1, stats.interests!.tagged)) * 100) / 100,
                  tags: a.tags.map((t) => t.tag),
                })),
              },
            }
          : {}),
      };
    }
    case "get_week": {
      if (!weekly) {
        return { error: "주간 회고가 아직 없어요. 맥미니에서 vault-agent weekly 를 실행하면 생겨요." };
      }
      const { generatedAt, ...rest } = weekly;
      const weekdays = ["월", "화", "수", "목", "금", "토", "일"];
      return {
        ...rest,
        daysWrittenNames: weekdays.filter((_, i) => weekly.dayFlags?.[i]),
        generatedAt,
      };
    }
    default:
      return { error: `알 수 없는 도구예요: ${name}` };
  }
}
