"use client";

import Link from "next/link";
import { useState } from "react";

import { notesHref } from "@/lib/notes";
import { formatMonth, type MonthMoods } from "@/lib/period";

const moodColor = (i: number) => `var(--mood-${i + 1})`;
const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

/**
 * '감정 흐름' 월별 기분 막대. 줄에 마우스를 올리거나 키보드로 고르면 기분별 개수와 비율이 떠요.
 * 색만으로 구분하지 않도록 화면 읽기용 이름과 표로 보기를 함께 둬요.
 */
export default function MoodFlow({ rows, moods }: { rows: MonthMoods[]; moods: string[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (rows.length === 0) return null;

  return (
    <>
      {rows.map((row, i) => {
        const total = moods.reduce((sum, m) => sum + (row.counts[m] ?? 0), 0);
        const present = moods.filter((m) => row.counts[m]);
        return (
          <Link
            className={`row mood-row${hover === i ? " on" : ""}`}
            key={row.month}
            href={notesHref({ month: row.month })}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
          >
            <span aria-hidden>{row.month}</span>
            <span className="sr-only">
              {`${formatMonth(row.month)} 기분 ${present.map((m) => `${m} ${row.counts[m]}`).join(", ") || "기록 없음"} · 눌러서 노트 보기`}
            </span>
            <div className="mood-track" aria-hidden>
              <div className="segments">
                {moods.map((m, j) =>
                  row.counts[m] ? <div key={m} style={{ flexGrow: row.counts[m], background: moodColor(j) }} /> : null,
                )}
              </div>
              {hover === i && (
                <div className="wt-tip mood-tip" role="tooltip">
                  <strong>{formatMonth(row.month)} · 기분 {total}번</strong>
                  {present.map((m) => (
                    <span key={m} className="wt-tip-row">
                      <span className="dot" style={{ background: moodColor(moods.indexOf(m)) }} />
                      {m} {row.counts[m]} ({pct(row.counts[m], total)}%)
                    </span>
                  ))}
                </div>
              )}
            </div>
            <span className="num" aria-hidden>
              {total}
            </span>
          </Link>
        );
      })}
      <details className="action-more">
        <summary>표로 보기</summary>
        <div className="wt-table-wrap" tabIndex={0} role="region" aria-label="달별 기분 표">
          <table className="wt-table">
            <thead>
              <tr>
                <th scope="col">달</th>
                {moods.map((m) => (
                  <th key={m} scope="col">
                    {m}
                  </th>
                ))}
                <th scope="col">합계</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.month}>
                  <th scope="row">{formatMonth(row.month)}</th>
                  {moods.map((m) => (
                    <td key={m}>{row.counts[m] ?? 0}</td>
                  ))}
                  <td>{moods.reduce((s, m) => s + (row.counts[m] ?? 0), 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
