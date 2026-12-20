"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { notesHref } from "@/lib/notes";
import { formatWeek, summarizeWeeks, type WeekRow } from "@/lib/period";

const moodColor = (i: number) => `var(--mood-${i + 1})`;
const PLOT_H = 120;

function trendText(recent: number, before: number | null): string {
  if (before === null) return `최근 4주 동안 한 주 평균 ${recent}개 썼어요.`;
  const diff = Math.round((recent - before) * 10) / 10;
  if (Math.abs(diff) < 0.5) return `최근 4주 평균 ${recent}개로, 그 앞 4주(${before}개)와 비슷해요.`;
  return `최근 4주 평균 ${recent}개로, 그 앞 4주(${before}개)보다 ${diff > 0 ? "늘었어요" : "줄었어요"}.`;
}

/**
 * 주별 추세: 기록 빈도(막대)와 기분 비율(100% 누적 막대). 두 값은 단위가 달라 차트를 나눴어요.
 * 막대에 마우스를 올리거나 키보드로 고르면 그 주 숫자가 떠요. 색만으로 구분하지 않도록 표로 보기도 둬요.
 */
export default function WeekTrends({ weeks, moods }: { weeks: WeekRow[]; moods: string[] }) {
  // 두 차트가 같은 주를 함께 강조하고, 말풍선은 마우스를 올린 차트에만 띄워요.
  const [hoverAt, setHoverAt] = useState<{ chart: "count" | "mood"; i: number } | null>(null);
  const hover = hoverAt?.i ?? null;
  if (weeks.length === 0) return null;

  const t = summarizeWeeks(weeks);
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const avg = weeks.reduce((s, w) => s + w.count, 0) / weeks.length;
  const labelEvery = weeks.length > 12 ? 2 : 1;
  const active = hover === null ? null : weeks[hover];

  const hoverProps = (chart: "count" | "mood", i: number) => ({
    onMouseEnter: () => setHoverAt({ chart, i }),
    onMouseLeave: () => setHoverAt(null),
    onFocus: () => setHoverAt({ chart, i }),
    onBlur: () => setHoverAt(null),
  });

  const tooltip = (chart: "count" | "mood", i: number, body: ReactNode) =>
    hoverAt?.chart === chart &&
    hoverAt.i === i && (
      <div className="wt-tip" role="tooltip" aria-hidden data-edge={i < 2 ? "start" : i > weeks.length - 3 ? "end" : undefined}>
        <strong>{formatWeek(weeks[i].from)}</strong>
        {body}
      </div>
    );

  return (
    <section className="card week-trends" id="trends">
      <h2>주별 추세</h2>
      <p className="takeaway">
        {trendText(t.recent, t.before)}
        {t.peak && (
          <>
            {" "}가장 많이 쓴 주는 <strong>{formatWeek(t.peak.from)}</strong>({t.peak.count}개)
            {t.emptyWeeks > 0 ? `, 한 줄도 없던 주는 ${t.emptyWeeks}번이에요.` : "이고, 빠진 주가 없어요."}
          </>
        )}
      </p>

      <h3>기록한 노트 수</h3>
      <div className="wt-plot" style={{ height: PLOT_H }} role="group" aria-label={`주별 노트 수, 평균 ${Math.round(avg * 10) / 10}개`}>
        <div className="wt-avg" style={{ bottom: `${(avg / max) * 100}%` }}>
          <span>평균 {Math.round(avg * 10) / 10}</span>
        </div>
        {weeks.map((w, i) => (
          <Link
            key={w.week}
            href={notesHref({ month: w.from.slice(0, 7) })}
            className={`wt-col${hover === i ? " on" : ""}`}
            {...hoverProps("count", i)}
          >
            <span className="sr-only">{`${formatWeek(w.from)} 노트 ${w.count}개, ${w.days}일 기록`}</span>
            {(w === t.peak || i === weeks.length - 1) && w.count > 0 && (
              <span className="wt-value" aria-hidden style={{ bottom: `${(w.count / max) * 100}%` }}>
                {w.count}
              </span>
            )}
            <span aria-hidden className={`wt-bar${w === t.peak ? " peak" : ""}`} style={{ height: `${(w.count / max) * 100}%` }} />
            {tooltip(
              "count",
              i,
              <span>
                노트 {w.count}개 · {w.days}일 기록
              </span>,
            )}
          </Link>
        ))}
      </div>
      <div className="wt-axis" aria-hidden>
        {weeks.map((w, i) => (
          <span key={w.week}>{i % labelEvery === 0 ? `${Number(w.from.slice(5, 7))}.${Number(w.from.slice(8, 10))}` : ""}</span>
        ))}
      </div>

      {moods.length > 0 && (
        <>
          <h3>기분 비율</h3>
          <div className="legend">
            {moods.map((m, i) => (
              <span key={m}>
                <span className="dot" style={{ background: moodColor(i) }} />
                {m}
              </span>
            ))}
          </div>
          <div className="wt-plot" style={{ height: PLOT_H }} role="group" aria-label="주별 기분 비율">
            {weeks.map((w, i) => {
              const total = moods.reduce((s, m) => s + (w.moods[m] ?? 0), 0);
              return (
                <div
                  key={w.week}
                  className={`wt-col${hover === i ? " on" : ""}`}
                  tabIndex={0}
                  role="img"
                  aria-label={`${formatWeek(w.from)} 기분 ${total ? moods.map((m) => `${m} ${w.moods[m] ?? 0}`).join(", ") : "기록 없음"}`}
                  {...hoverProps("mood", i)}
                >
                  <span className="wt-stack">
                    {total === 0 ? (
                      <span className="wt-empty" />
                    ) : (
                      moods.map((m, j) =>
                        w.moods[m] ? (
                          <span key={m} style={{ flexGrow: w.moods[m], background: moodColor(j) }} />
                        ) : null,
                      )
                    )}
                  </span>
                  {tooltip(
                    "mood",
                    i,
                    total === 0 ? (
                      <span>기분 기록 없음</span>
                    ) : (
                      moods
                        .filter((m) => w.moods[m])
                        .map((m) => (
                          <span key={m} className="wt-tip-row">
                            <span className="dot" style={{ background: moodColor(moods.indexOf(m)) }} />
                            {m} {w.moods[m]}
                          </span>
                        ))
                    ),
                  )}
                </div>
              );
            })}
          </div>
          <div className="wt-axis" aria-hidden>
            {weeks.map((w, i) => (
              <span key={w.week}>{i % labelEvery === 0 ? `${Number(w.from.slice(5, 7))}.${Number(w.from.slice(8, 10))}` : ""}</span>
            ))}
          </div>
        </>
      )}

      <p className="sr-only" aria-live="polite">
        {active ? `${formatWeek(active.from)} 노트 ${active.count}개, ${active.days}일 기록` : ""}
      </p>

      <details className="action-more">
        <summary>표로 보기</summary>
        <div className="wt-table-wrap" tabIndex={0} role="region" aria-label="주별 추세 표">
          <table className="wt-table">
            <thead>
              <tr>
                <th scope="col">주</th>
                <th scope="col">노트</th>
                <th scope="col">기록한 날</th>
                {moods.map((m) => (
                  <th key={m} scope="col">
                    {m}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.week}>
                  <th scope="row">{formatWeek(w.from)}</th>
                  <td>{w.count}</td>
                  <td>{w.days}</td>
                  {moods.map((m) => (
                    <td key={m}>{w.moods[m] ?? 0}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
