/**
 * "지금 할 일" 완료 기록. 브라우저 localStorage 에만 남고 서버로 보내지 않아요.
 * 다른 모듈을 런타임에 가져오지 않아서 node --test 로 바로 시험해요.
 */
import type { NextAction } from "./actions";

export const ACTION_LOG_KEY = "action-log";
/** 기록은 최근 이만큼만 남겨요. */
export const ACTION_LOG_MAX = 50;

export type DoneEntry = {
  /** id 와 제목을 합친 열쇠. 숫자가 바뀌면(예: 확인 필요 3개 → 5개) 새 할 일로 다시 떠요. */
  key: string;
  id: string;
  title: string;
  /** ISO 시각 */
  doneAt: string;
};

export const actionKey = (a: Pick<NextAction, "id" | "title">) => `${a.id}::${a.title}`;

/** 저장된 문자열을 읽어요. 모양이 틀린 항목은 버려요. */
export function parseLog(raw: string | null | undefined): DoneEntry[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter(
      (e): e is DoneEntry =>
        !!e &&
        typeof e.key === "string" &&
        typeof e.id === "string" &&
        typeof e.title === "string" &&
        typeof e.doneAt === "string" &&
        !Number.isNaN(Date.parse(e.doneAt)),
    );
  } catch {
    return [];
  }
}

/** 완료로 표시해요. 이미 완료면 그대로 둬요. 최신이 앞에 와요. */
export function markDone(log: DoneEntry[], action: NextAction, now: Date): DoneEntry[] {
  const key = actionKey(action);
  if (log.some((e) => e.key === key)) return log;
  const entry: DoneEntry = { key, id: action.id, title: action.title, doneAt: now.toISOString() };
  return [entry, ...log].slice(0, ACTION_LOG_MAX);
}

/** 완료를 취소해요. */
export function undoDone(log: DoneEntry[], action: Pick<NextAction, "id" | "title">): DoneEntry[] {
  const key = actionKey(action);
  return log.filter((e) => e.key !== key);
}

/** 지금 할 일을 남은 것과 완료한 것으로 나눠요. 순서는 원래 우선순위 그대로예요. */
export function splitActions(actions: NextAction[], log: DoneEntry[]): { open: NextAction[]; done: NextAction[] } {
  const keys = new Set(log.map((e) => e.key));
  return {
    open: actions.filter((a) => !keys.has(actionKey(a))),
    done: actions.filter((a) => keys.has(actionKey(a))),
  };
}

/** 최근 days 일 동안 끝낸 개수. */
export function doneWithin(log: DoneEntry[], now: Date, days: number): number {
  const since = now.getTime() - days * 86_400_000;
  return log.filter((e) => Date.parse(e.doneAt) >= since).length;
}

/** "12월 13일 오후 3:05" 같은 짧은 표시. */
export function formatDoneAt(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  const ampm = h < 12 ? "오전" : "오후";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${ampm} ${h12}:${String(d.getMinutes()).padStart(2, "0")}`;
}
