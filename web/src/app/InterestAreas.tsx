"use client";

import Link from "next/link";
import { useState } from "react";

import { OTHER_AREA, summarizeInterests, type Interests } from "@/lib/interests";
import { notesHref } from "@/lib/notes";
import { formatMonth } from "@/lib/period";

const PLOT_H = 140;
const pct = (v: number) => Math.round(v * 100);
/** 색은 분야 순서대로 고정하고(돌려 쓰지 않아요), 기타·그 밖은 회색이에요. */
const areaColor = (i: number, label: string, restLabel: string | null) =>
  label === restLabel ? "var(--line-strong)" : `var(--area-${i + 1})`;

/**
 * 관심 분야: 태그를 규칙의 [interests] 대로 큰 분야로 묶어, 어떤 분야에 관심을 많이 두었는지와
 * 달별로 그 구성이 어떻게 바뀌었는지 보여줘요. 분야를 누르면 그 분야 노트 목록으로 가요.
 */
export default function InterestAreas({ data }: { data: Interests }) {
  const [hover, setHover] = useState<number | null>(null);
  const s = summarizeInterests(data);
  if (s.areas.length === 0) return null;

  const top = s.areas.find((a) => a.area !== OTHER_AREA) ?? s.areas[0];
  // 기타는 늘 맨 끝이라 첫 줄이 가장 크다고 볼 수 없어요.
  const max = Math.max(1, ...s.areas.map((a) => a.count));
  const colorOf = (area: string) => {
    const i = s.series.indexOf(area);
    return i < 0 ? "var(--line-strong)" : areaColor(i, area, s.restLabel);
  };
  const labelEvery = s.months.length > 12 ? 2 : 1;

  return (
    <section className="card" id="interests">
      <h2>관심 분야</h2>
      <p className="takeaway">
        태그가 붙은 노트 {data.tagged}개 중 <strong>{top.area}</strong> 분야가 {top.count}개({pct(top.share)}%)로 가장 많아요.
        {s.recentTop && (
          <>
            {" "}최근 석 달에는 <strong>{s.recentTop.area}</strong> 분야가 가장 많았어요({s.recentTop.count}개).
          </>
        )}
      </p>

      <div className="ia-list">
        {s.areas.map((a) => (
          <div className="ia-item" key={a.area}>
            <Link className="row ia-row" href={notesHref({ area: a.area })}>
              <span className="ia-name">
                <span className="dot" style={{ background: colorOf(a.area) }} aria-hidden />
                {a.area}
              </span>
              <span className="track" aria-hidden>
                <span style={{ width: `${(a.count / max) * 100}%`, background: colorOf(a.area) }} />
              </span>
              <span className="num">
                {a.count}
                <small> · {pct(a.share)}%</small>
              </span>
              <span className="sr-only"> 노트, 눌러서 노트 보기</span>
            </Link>
            {a.tags.length > 0 && (
              <p className="ia-tags">
                {a.tags.map((t) => (
                  <Link key={t.tag} href={notesHref({ tag: t.tag })}>
                    #{t.tag} <span className="num">{t.count}</span>
                  </Link>
                ))}
              </p>
            )}
          </div>
        ))}
      </div>

      {s.months.length >= 2 && (
        <>
          <h3>달별 구성</h3>
          <div className="legend">
            {s.series.map((name, i) => (
              <span key={name}>
                <span className="dot" style={{ background: areaColor(i, name, s.restLabel) }} />
                {name}
              </span>
            ))}
          </div>
          <div className="wt-plot" style={{ height: PLOT_H }} role="group" aria-label="달별 관심 분야 구성">
            {s.months.map((m, i) => (
              <div
                key={m.month}
                className={`wt-col${hover === i ? " on" : ""}`}
                tabIndex={0}
                role="img"
                aria-label={`${formatMonth(m.month)} ${
                  m.total ? s.series.map((name, j) => `${name} ${m.values[j]}`).join(", ") : "기록 없음"
                }`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              >
                <span className="wt-stack">
                  {m.total === 0 ? (
                    <span className="wt-empty" />
                  ) : (
                    s.series.map((name, j) =>
                      m.values[j] ? (
                        <span key={name} style={{ flexGrow: m.values[j], background: areaColor(j, name, s.restLabel) }} />
                      ) : null,
                    )
                  )}
                </span>
                {hover === i && (
                  <div
                    className="wt-tip"
                    aria-hidden
                    data-edge={i < 1 ? "start" : i > s.months.length - 2 ? "end" : undefined}
                  >
                    <strong>{formatMonth(m.month)}</strong>
                    {m.total === 0 ? (
                      <span>분야 노트 없음</span>
                    ) : (
                      s.series
                        .map((name, j) => ({ name, j, n: m.values[j] }))
                        .filter((x) => x.n)
                        .map((x) => (
                          <span key={x.name} className="wt-tip-row">
                            <span className="dot" style={{ background: areaColor(x.j, x.name, s.restLabel) }} />
                            {x.name} {x.n} ({pct(x.n / m.total)}%)
                          </span>
                        ))
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="wt-axis" aria-hidden>
            {s.months.map((m, i) => (
              <span key={m.month}>{i % labelEvery === 0 ? `${Number(m.month.slice(5, 7))}월` : ""}</span>
            ))}
          </div>
        </>
      )}

      <p className="note">
        기간 필터와 상관없이 전체 기준이에요. 비공개 노트와 비공개 태그는 세지 않아요. 한 노트가 두 분야에 걸리면 둘 다 세서, 비중을 더하면 100%가 넘을 수 있어요.
        분야 묶음은 규칙 파일의 <code>[interests]</code>에서 바꿔요.
      </p>

      <details className="action-more">
        <summary>표로 보기</summary>
        <div className="wt-table-wrap" tabIndex={0} role="region" aria-label="달별 관심 분야 표">
          <table className="wt-table">
            <thead>
              <tr>
                <th scope="col">달</th>
                {s.series.map((name) => (
                  <th key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.months.map((m) => (
                <tr key={m.month}>
                  <th scope="row">{formatMonth(m.month)}</th>
                  {m.values.map((v, j) => (
                    <td key={s.series[j]}>{v}</td>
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
