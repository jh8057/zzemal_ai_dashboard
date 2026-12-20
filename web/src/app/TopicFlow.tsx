"use client";

import Link from "next/link";
import { useState } from "react";

import { notesHref } from "@/lib/notes";
import { formatMonth, type TopicSummary } from "@/lib/period";

const ROW_H = 40;
const shortMonth = (m: string) => `${Number(m.slice(5, 7))}월`;

/**
 * 주제 흐름: 기간 안에서 많이 나온 태그 몇 개를 달별 작은 막대로 나란히 보여줘요.
 * 모든 줄이 같은 높이 기준(max)을 써서 줄끼리 크기를 비교할 수 있어요. 칸을 누르면 그 달 그 태그 노트 목록으로 가요.
 */
export default function TopicFlow({ summary }: { summary: TopicSummary }) {
  const [hover, setHover] = useState<{ tag: string; i: number } | null>(null);
  const { months, topics, rising, max } = summary;
  const labelEvery = months.length > 12 ? 2 : 1;

  return (
    <section className="card" id="topic-flow">
      <h2>주제 흐름</h2>
      <p className="takeaway">
        {topics[0] ? (
          <>
            이 기간 가장 많이 나온 주제는 <strong>#{topics[0].tag}</strong>({topics[0].total}번)이에요.
            {rising ? (
              <>
                {" "}기간 뒤쪽으로 갈수록 <strong>#{rising.tag}</strong> 태그가 늘었어요 (앞쪽 {rising.early}번 → 뒤쪽 {rising.late}번).
              </>
            ) : months.length >= 2 ? (
              " 뒤쪽으로 갈수록 눈에 띄게 는 주제는 없어요."
            ) : null}
          </>
        ) : (
          "이 기간에는 두 번 이상 나온 태그가 없어요."
        )}
      </p>

      {topics.length > 0 && (
        <div className="tf-grid">
          {topics.map((t) => (
            <div className="tf-row" key={t.tag}>
              <Link className="tf-label drill" href={notesHref({ tag: t.tag })}>
                #{t.tag}
              </Link>
              <div className="wt-plot tf-plot" style={{ height: ROW_H }} role="group" aria-label={`#${t.tag} 달별 ${t.counts.join(", ")}번`}>
                {months.map((m, i) => {
                  const n = t.counts[i];
                  const on = hover?.tag === t.tag && hover.i === i;
                  return (
                    <Link
                      key={m}
                      href={notesHref({ tag: t.tag, month: m })}
                      className={`wt-col${on ? " on" : ""}`}
                      aria-label={`${formatMonth(m)} #${t.tag} ${n}번`}
                      onMouseEnter={() => setHover({ tag: t.tag, i })}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover({ tag: t.tag, i })}
                      onBlur={() => setHover(null)}
                    >
                      {n > 0 ? <span className="wt-bar" style={{ height: `${(n / max) * 100}%` }} /> : <span className="tf-zero" />}
                      {on && (
                        <div className="wt-tip" role="tooltip" data-edge={i < 1 ? "start" : i > months.length - 2 ? "end" : undefined}>
                          <strong>{formatMonth(m)}</strong>
                          <span>
                            #{t.tag} {n}번
                          </span>
                        </div>
                      )}
                    </Link>
                  );
                })}
              </div>
              <span className="num">{t.total}</span>
            </div>
          ))}
          <div className="tf-row tf-axis-row" aria-hidden>
            <span />
            <div className="wt-axis">
              {months.map((m, i) => (
                <span key={m}>{i % labelEvery === 0 ? shortMonth(m) : ""}</span>
              ))}
            </div>
            <span />
          </div>
        </div>
      )}

      <p className="note">비공개 노트의 태그와 전체에서 두 번 미만 나온 태그는 빼요. 막대 높이는 모든 줄이 같은 기준이에요.</p>

      {topics.length > 0 && (
        <details className="action-more">
          <summary>표로 보기</summary>
          <div className="wt-table-wrap" tabIndex={0} role="region" aria-label="주제 흐름 표">
            <table className="wt-table">
              <thead>
                <tr>
                  <th scope="col">달</th>
                  {topics.map((t) => (
                    <th key={t.tag} scope="col">
                      #{t.tag}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {months.map((m, i) => (
                  <tr key={m}>
                    <th scope="row">{formatMonth(m)}</th>
                    {topics.map((t) => (
                      <td key={t.tag}>{t.counts[i]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
