/**
 * 대시보드 "지금 할 일". 통계·주간 회고·검증 숫자만 보고 다음 행동을 골라요.
 * 다른 모듈을 런타임에 가져오지 않아서 node --test 로 바로 시험해요.
 */
import type { NudgeReport, VaultStats, WeeklyReport } from "./stats";

export type Priority = "now" | "soon" | "later";

export type ActionHow = { kind: "link"; href: string; label: string } | { kind: "command"; text: string };

export type NextAction = {
  id: string;
  priority: Priority;
  title: string;
  /** 왜 이 일을 해야 하는지, 숫자로 */
  why: string;
  how?: ActionHow;
};

export type ActionInput = {
  mode: "sample" | "local" | "local-missing";
  stats: VaultStats;
  weekly: WeeklyReport | null;
  /** 기록 알림(vault-agent nudge). 없으면 주간 회고만 보고 판단해요. */
  nudge?: NudgeReport | null;
  evalLeaks: number;
  now: Date;
};

export const PRIORITY_LABEL: Record<Priority, string> = { now: "지금", soon: "이번 주", later: "여유 있을 때" };

/** 통계가 이보다 오래되면 다시 만들라고 해요(로컬 모드만). */
export const STALE_DAYS = 7;
/** 마지막 기록 뒤 이만큼 비면 '지금' 할 일로 올려요. */
export const GAP_DAYS = 3;
/** 이만큼 연속으로 썼으면 이어 가자고 해요. */
export const STREAK_DAYS = 3;
/** 힘든 기분이 이만큼 이어지면 쉬어 가자고 해요. */
export const LOW_RUN_DAYS = 3;
/** 일주일에 이만큼은 기록하자는 기준이에요. */
export const WEEKLY_GOAL_DAYS = 4;

const ORDER: Record<Priority, number> = { now: 0, soon: 1, later: 2 };
const VAULT = "~/path/to/vault";

function daysBetween(iso: string, now: Date): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Infinity : Math.floor((now.getTime() - t) / 86_400_000);
}

/**
 * 알림 파일을 만든 날과 지금 사이에 지난 날을 더해서, 지금 기준 공백과 연속 기록을 다시 계산해요.
 * 파일이 오래돼도 "어제까지 연속"을 오늘 그대로 믿지 않게 해요.
 */
export function nudgeNow(n: NudgeReport, now: Date): { gap: number | null; streak: number } {
  if (n.gapDays === null) return { gap: null, streak: 0 };
  const passed = Math.max(0, daysBetween(`${n.today}T00:00:00`, now));
  const gap = Number.isFinite(passed) ? n.gapDays + passed : n.gapDays;
  return { gap, streak: gap <= 1 ? n.streak : 0 };
}

export function buildActions({ mode, stats, weekly, nudge = null, evalLeaks, now }: ActionInput): NextAction[] {
  const out: NextAction[] = [];
  const local = mode === "local";

  if (evalLeaks > 0) {
    out.push({
      id: "fix-leaks",
      priority: "now",
      title: "분류 규칙부터 고치기",
      why: `검증에서 비공개 노트 ${evalLeaks}건이 더 넓게 분류됐어요. 고치기 전에는 아무것도 내보내지 마세요.`,
      how: { kind: "command", text: "cd agent && python3 -m vault_agent.cli eval /tmp/fake-vault" },
    });
  }

  if (mode === "local-missing") {
    out.push({
      id: "make-stats",
      priority: "now",
      title: "내 보관함 통계 만들기",
      why: "로컬 모드인데 통계 파일이 없어서 가짜 데이터를 보여주고 있어요.",
      how: {
        kind: "command",
        text: `python3 -m vault_agent.cli stats ${VAULT} --rules rules.local.toml --out ../private/stats.local.json --review-out ../private/review.local.json --notes-out ../private/notes.local.json`,
      },
    });
  }

  if (local) {
    const age = daysBetween(stats.generatedAt, now);
    if (age >= STALE_DAYS) {
      out.push({
        id: "refresh-stats",
        priority: "soon",
        title: "통계 새로 만들기",
        why: Number.isFinite(age) ? `마지막 통계가 ${age}일 전이에요. 그 뒤에 쓴 노트는 빠져 있어요.` : "통계 생성 날짜를 읽지 못했어요.",
        how: {
          kind: "command",
          text: `python3 -m vault_agent.cli stats ${VAULT} --rules rules.local.toml --out ../private/stats.local.json --review-out ../private/review.local.json --notes-out ../private/notes.local.json`,
        },
      });
    }
  }

  if (stats.needsReview > 0) {
    out.push({
      id: "review-notes",
      priority: "soon",
      title: `확인 필요 노트 ${stats.needsReview}개 정리하기`,
      why: "규칙에 안 걸려 비공개로 둔 노트예요. 폴더 규칙을 하나 더 쓰면 다음부터 자동으로 분류돼요.",
      how: local
        ? { kind: "link", href: "/review", label: "확인 필요 목록 열기" }
        : { kind: "link", href: "/notes?review=needs_review", label: "확인 필요 노트 보기" },
    });
  }

  const n = nudge ? nudgeNow(nudge, now) : null;
  if (n && n.gap !== null && n.gap >= GAP_DAYS) {
    out.push({
      id: "write-today",
      priority: "now",
      title: "오늘 한 줄 기록하기",
      why: `마지막 기록이 ${n.gap}일 전이에요. 길게 쓰지 않아도 돼요.`,
    });
  } else if (n && n.gap === 1 && n.streak >= STREAK_DAYS) {
    out.push({
      id: "keep-streak",
      priority: "soon",
      title: `${n.streak + 1}일째 이어 쓰기`,
      why: `어제까지 ${n.streak}일 연속으로 기록했어요. 오늘도 쓰면 ${n.streak + 1}일이에요.`,
    });
  }
  if (nudge && nudge.lowMoodRun >= LOW_RUN_DAYS) {
    out.push({
      id: "take-rest",
      priority: "soon",
      title: "오늘은 쉬어 가기",
      why: `최근 기분을 적은 ${nudge.lowMoodRun}일이 연달아 '${nudge.lowMoods.join("/")}'였어요. 기록보다 쉬는 게 먼저예요.`,
    });
  }
  if (local && !nudge) {
    out.push({
      id: "make-nudge",
      priority: "later",
      title: "기록 알림 켜기",
      why: "기록 공백과 연속 기록을 보려면 알림 파일이 필요해요. 맥미니 자동 실행(run-daily.sh)에도 들어 있어요.",
      how: { kind: "command", text: `python3 -m vault_agent.cli nudge ${VAULT} --rules rules.local.toml --out ../private/nudge.local.json` },
    });
  }

  if (weekly && !out.some((a) => a.id === "write-today")) {
    const left = WEEKLY_GOAL_DAYS - weekly.daysWritten;
    if (left > 0) {
      out.push({
        id: "write-today",
        priority: "soon",
        title: "오늘 한 줄 기록하기",
        why: `이번 주 7일 중 ${weekly.daysWritten}일 기록했어요. 주 ${WEEKLY_GOAL_DAYS}일까지 ${left}일 남았어요.`,
      });
    }
  } else if (!weekly && local) {
    out.push({
      id: "make-weekly",
      priority: "soon",
      title: "주간 회고 만들기",
      why: "이번 주 기록 현황이 없어서 기록 습관을 봐 드릴 수 없어요.",
      how: { kind: "command", text: `python3 -m vault_agent.cli weekly ${VAULT} --rules rules.local.toml --out ../private/weekly.local.json` },
    });
  }

  if (stats.missingFrontmatter > 0) {
    out.push({
      id: "add-frontmatter",
      priority: "later",
      title: `속성 없는 노트 ${stats.missingFrontmatter}개에 type 붙이기`,
      why: "frontmatter가 없으면 폴더만 보고 분류해요. type을 적으면 더 정확해져요.",
      how: { kind: "link", href: "/notes?review=no-frontmatter", label: "속성 없는 노트 보기" },
    });
  }

  if (stats.conflicts > 0) {
    out.push({
      id: "align-rules",
      priority: "later",
      title: `폴더와 type이 다른 노트 ${stats.conflicts}개 맞추기`,
      why: "더 엄격한 쪽으로 둬서 새지는 않지만, 공개해도 될 노트가 묶여 있을 수 있어요.",
      how: local
        ? { kind: "link", href: "/review", label: "목록 보기" }
        : { kind: "link", href: "/notes?review=conflict", label: "노트 보기" },
    });
  }

  if (stats.byLevel.public > 0) {
    const topic = weekly?.newTags[0] ?? stats.tags?.[0]?.tag;
    out.push({
      id: "publish-one",
      priority: "later",
      title: "공개 후보 하나를 글로 다듬기",
      why: `공개 후보 노트가 ${stats.byLevel.public}개 있어요.${topic ? ` #${topic} 주제부터 골라 보세요.` : ""}`,
    });
  }

  return out.sort((a, b) => ORDER[a.priority] - ORDER[b.priority]);
}
