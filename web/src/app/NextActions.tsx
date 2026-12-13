import Link from "next/link";

import { PRIORITY_LABEL, type NextAction } from "@/lib/actions";

const SHOWN = 3;

function ActionItem({ action }: { action: NextAction }) {
  return (
    <li className={`action ${action.priority}`}>
      <span className="action-tag">{PRIORITY_LABEL[action.priority]}</span>
      <div className="action-body">
        <strong>{action.title}</strong>
        <p>{action.why}</p>
        {action.how?.kind === "link" && <Link href={action.how.href}>{action.how.label} →</Link>}
        {action.how?.kind === "command" && <code className="action-cmd">{action.how.text}</code>}
      </div>
    </li>
  );
}

/** 대시보드 맨 위 "지금 할 일". 숫자를 보고 고른 다음 행동을 중요한 순서로 보여줘요. */
export default function NextActions({ actions, sample }: { actions: NextAction[]; sample: boolean }) {
  const top = actions.slice(0, SHOWN);
  const rest = actions.slice(SHOWN);
  return (
    <section className="card actions" aria-labelledby="actions-title">
      <h2 id="actions-title">
        지금 할 일
        {sample && <span className="badge">가짜 데이터 기준</span>}
      </h2>
      {actions.length === 0 ? (
        <p className="takeaway">지금은 할 일이 없어요. 오늘도 편하게 기록만 하면 돼요.</p>
      ) : (
        <>
          <p className="takeaway">아래 통계를 보고 고른 다음 행동이에요. 위에서부터 하나씩 하면 돼요.</p>
          <ol className="action-list">
            {top.map((a) => (
              <ActionItem key={a.id} action={a} />
            ))}
          </ol>
          {rest.length > 0 && (
            <details className="action-more">
              <summary>할 일 {rest.length}개 더 보기</summary>
              <ol className="action-list">
                {rest.map((a) => (
                  <ActionItem key={a.id} action={a} />
                ))}
              </ol>
            </details>
          )}
        </>
      )}
    </section>
  );
}
