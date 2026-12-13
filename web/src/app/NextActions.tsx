"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

import {
  ACTION_LOG_KEY,
  doneWithin,
  formatDoneAt,
  markDone,
  parseLog,
  splitActions,
  undoDone,
  type DoneEntry,
} from "@/lib/action-log";
import { PRIORITY_LABEL, type NextAction } from "@/lib/actions";

const SHOWN = 3;
const HISTORY_SHOWN = 10;

// ---- localStorage 에 둔 완료 기록 (탭 사이에도 맞춰요) ----
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedLog: DoneEntry[] = [];
const EMPTY: DoneEntry[] = [];

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function readLog(): DoneEntry[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(ACTION_LOG_KEY);
  } catch {
    // 저장이 막힌 브라우저
  }
  // 같은 문자열이면 같은 배열을 돌려줘야 다시 그리기가 멈춰요.
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedLog = parseLog(raw);
  }
  return cachedLog;
}

function writeLog(log: DoneEntry[]) {
  try {
    localStorage.setItem(ACTION_LOG_KEY, JSON.stringify(log));
  } catch {
    // 저장이 막히면 기록은 남지 않아요.
  }
  listeners.forEach((l) => l());
}

function ActionItem({ action, done, onToggle }: { action: NextAction; done: boolean; onToggle: () => void }) {
  return (
    <li className={`action ${action.priority}${done ? " done" : ""}`}>
      <span className="action-tag">{PRIORITY_LABEL[action.priority]}</span>
      <div className="action-body">
        <strong>{action.title}</strong>
        {!done && (
          <>
            <p>{action.why}</p>
            {action.how?.kind === "link" && <Link href={action.how.href}>{action.how.label} →</Link>}
            {action.how?.kind === "command" && <code className="action-cmd">{action.how.text}</code>}
          </>
        )}
      </div>
      <button
        type="button"
        className="action-check"
        aria-pressed={done}
        onClick={onToggle}
        aria-label={done ? `${action.title} 완료 취소` : `${action.title} 완료로 표시`}
        title={done ? "완료 취소" : "완료로 표시"}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 8.5 6.5 12 13 4.5" />
        </svg>
      </button>
    </li>
  );
}

/**
 * 대시보드 맨 위 "지금 할 일". 숫자를 보고 고른 다음 행동을 중요한 순서로 보여줘요.
 * 끝낸 일은 체크하면 아래로 내려가고, 언제 끝냈는지 이 브라우저에만 기록해요.
 */
export default function NextActions({ actions, sample }: { actions: NextAction[]; sample: boolean }) {
  const log = useSyncExternalStore(subscribe, readLog, () => EMPTY);
  const { open, done } = splitActions(actions, log);
  const top = open.slice(0, SHOWN);
  const rest = open.slice(SHOWN);
  // 서버에서 미리 그릴 때는 기록이 비어 있어서 현재 시각을 읽지 않아요.
  const weekDone = log.length ? doneWithin(log, new Date(), 7) : 0;

  const toggle = (a: NextAction, isDone: boolean) =>
    writeLog(isDone ? undoDone(readLog(), a) : markDone(readLog(), a, new Date()));
  const item = (a: NextAction, isDone: boolean) => (
    <ActionItem key={a.id} action={a} done={isDone} onToggle={() => toggle(a, isDone)} />
  );

  return (
    <section className="card actions" id="actions" aria-labelledby="actions-title">
      <h2 id="actions-title">
        지금 할 일
        {sample && <span className="badge">가짜 데이터 기준</span>}
        {weekDone > 0 && <span className="actions-streak">최근 7일 {weekDone}개 끝냄</span>}
      </h2>
      {actions.length === 0 ? (
        <p className="takeaway">지금은 할 일이 없어요. 오늘도 편하게 기록만 하면 돼요.</p>
      ) : (
        <>
          <p className="takeaway">
            {open.length === 0
              ? "오늘 고른 일을 모두 끝냈어요."
              : "아래 통계를 보고 고른 다음 행동이에요. 끝낸 일은 오른쪽 체크를 눌러 주세요."}
          </p>
          {top.length > 0 && <ol className="action-list">{top.map((a) => item(a, false))}</ol>}
          {rest.length > 0 && (
            <details className="action-more">
              <summary>할 일 {rest.length}개 더 보기</summary>
              <ol className="action-list">{rest.map((a) => item(a, false))}</ol>
            </details>
          )}
          {done.length > 0 && (
            <div className="action-done">
              <h3>끝낸 일 {done.length}개</h3>
              <ol className="action-list">{done.map((a) => item(a, true))}</ol>
            </div>
          )}
        </>
      )}
      {log.length > 0 && (
        <details className="action-more action-history">
          <summary>완료 기록 {log.length}개</summary>
          <ul>
            {log.slice(0, HISTORY_SHOWN).map((e) => (
              <li key={e.key}>
                <time dateTime={e.doneAt}>{formatDoneAt(e.doneAt)}</time>
                <span>{e.title}</span>
              </li>
            ))}
          </ul>
          <p className="note">기록은 이 브라우저에만 남아요. 최근 50개까지 보관해요.</p>
        </details>
      )}
    </section>
  );
}
