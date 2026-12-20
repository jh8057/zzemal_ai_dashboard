"use client";

import Link from "next/link";
import { useState } from "react";

import { notesHref } from "@/lib/notes";
import { formatMonth, type MonthCount, type MonthMoods } from "@/lib/period";

/**
 * '언제 썼나' 월별 막대. 마우스를 올리거나 키보드로 고르면 그 달 숫자와 가장 많이 적은 기분이 떠요.
 * 막대 높이만으로 읽지 않도록 표로 보기도 둬요.
 */
export default function MonthBars({
  months,
  moodRows,
  busiest,
}: {
  months: MonthCount[];
  moodRows: MonthMoods[];
  busiest: string | null;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...months.map((m) => m.count));
  const topMood = (month: string) => {
    const counts = moodRows.find((r) => r.month === month)?.counts ?? {};
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    return best && best[1] > 0 ? best : null;
  };

  if (months.length === 0) {
    return <p className="empty-state">날짜(파일 이름이나 frontmatter의 date·created)가 있는 노트가 생기면 달별 막대가 나와요.</p>;
  }

  return (
    <>
      <div className="months">
        {months.map((m, i) => {
          const mood = topMood(m.month);
          return (
            <Link
              className={`month${hover === i ? " on" : ""}`}
              key={m.month}
              href={notesHref({ month: m.month })}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
            >
              <span className="month-num" aria-hidden>
                {m.count}
              </span>
              <div className={`bar ${busiest === m.month ? "peak" : ""}`} style={{ height: `${(m.count / max) * 110}px` }} />
              <span aria-hidden>{m.month.slice(2).replace("-", ".")}</span>
              <span className="sr-only">
                {`${formatMonth(m.month)} 노트 ${m.count}개${mood ? `, 가장 많은 기분 ${mood[0]}` : ""} · 눌러서 노트 보기`}
              </span>
              {hover === i && (
                <div
                  className="wt-tip month-tip"
                  role="tooltip"
                  aria-hidden
                  data-edge={i === 0 ? "start" : i === months.length - 1 ? "end" : undefined}
                >
                  <strong>{formatMonth(m.month)}</strong>
                  <span>노트 {m.count}개</span>
                  {mood && (
                    <span>
                      가장 많은 기분 {mood[0]} {mood[1]}번
                    </span>
                  )}
                  <span className="tip-hint">눌러서 노트 보기</span>
                </div>
              )}
            </Link>
          );
        })}
      </div>
      <details className="action-more">
        <summary>표로 보기</summary>
        <div className="wt-table-wrap" tabIndex={0} role="region" aria-label="달별 노트 수 표">
          <table className="wt-table">
            <thead>
              <tr>
                <th scope="col">달</th>
                <th scope="col">노트</th>
                <th scope="col">가장 많은 기분</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => {
                const mood = topMood(m.month);
                return (
                  <tr key={m.month}>
                    <th scope="row">{formatMonth(m.month)}</th>
                    <td>{m.count}</td>
                    <td>{mood ? `${mood[0]} ${mood[1]}` : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
