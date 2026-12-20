"use client";

import Link from "next/link";
import { useState } from "react";

import { notesHref } from "@/lib/notes";
import { MIN_MOOD_FOR_DAY, WEEKDAYS, type WeekdaySummary } from "@/lib/period";

const moodColor = (i: number) => `var(--mood-${i + 1})`;

/**
 * 요일 패턴: 요일마다 몇 개 썼는지(막대 길이)와 어떤 기분을 적었는지(막대 안 색 비율).
 * 날짜 자체는 통계에 없고, 달마다 요일별 개수만 받아서 고른 기간만 더해요.
 * 색만으로 구분하지 않도록 말풍선, 화면 읽기용 이름, 표로 보기를 함께 둬요.
 */
export default function WeekdayCard({ summary, moods }: { summary: WeekdaySummary; moods: string[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const { notes, busiest, moodPeaks } = summary;
  const total = notes.reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  const max = Math.max(1, ...notes);

  return (
    <section className="card weekday" id="weekdays">
      <h2>요일 패턴</h2>
      <p className="takeaway">
        {busiest !== null && (
          <>
            이 기간 가장 많이 쓴 요일은 <strong>{WEEKDAYS[busiest]}요일</strong>({notes[busiest]}개)이에요.
          </>
        )}{" "}
        {notes.some((n) => n === 0) && `${WEEKDAYS.filter((_, i) => notes[i] === 0).join("·")}요일에는 쓴 노트가 없어요.`}
      </p>

      {moods.length > 0 && (
        <div className="legend">
          {moods.map((m, i) => (
            <span key={m}>
              <span className="dot" style={{ background: moodColor(i) }} />
              {m}
            </span>
          ))}
          <span>
            <span className="dot weekday-none" />
            기분 없음·드문 기분
          </span>
        </div>
      )}

      <div className="weekday-rows">
        {WEEKDAYS.map((d, i) => {
          const counts = moods.map((m) => summary.moods[m]?.[i] ?? 0);
          const withMood = counts.reduce((a, b) => a + b, 0);
          const label = `${d}요일 노트 ${notes[i]}개${withMood ? `, ${moods.filter((_, j) => counts[j]).map((m) => `${m} ${counts[moods.indexOf(m)]}`).join(", ")}` : ""}`;
          return (
            <div
              key={d}
              className={`row weekday-row${hover === i ? " on" : ""}`}
              tabIndex={0}
              aria-label={label}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
            >
              <span className={busiest === i ? "weekday-peak" : undefined}>{d}</span>
              <div className="weekday-track">
                <div className="segments" style={{ width: `${(notes[i] / max) * 100}%` }}>
                  {counts.map((n, j) =>
                    n ? <div key={moods[j]} style={{ flexGrow: n, background: moodColor(j) }} /> : null,
                  )}
                  {notes[i] - withMood > 0 && <div className="weekday-none" style={{ flexGrow: notes[i] - withMood }} />}
                </div>
                {hover === i && (
                  <div className="wt-tip weekday-tip" role="tooltip">
                    <strong>{d}요일 · 노트 {notes[i]}개</strong>
                    {moods.map((m, j) =>
                      counts[j] ? (
                        <span key={m} className="wt-tip-row">
                          <span className="dot" style={{ background: moodColor(j) }} />
                          {m} {counts[j]}
                        </span>
                      ) : null,
                    )}
                    {notes[i] - withMood > 0 && <span className="wt-tip-row">기분 없음·드문 기분 {notes[i] - withMood}</span>}
                  </div>
                )}
              </div>
              <span className="num">{notes[i]}</span>
            </div>
          );
        })}
      </div>

      {moodPeaks.length > 0 && (
        <div className="chips" aria-label="기분마다 가장 자주 나온 요일">
          {moodPeaks.map((p) => (
            <Link key={p.mood} className="chip" href={notesHref({ mood: p.mood })} title={`${p.mood} 노트 보기`}>
              <span className="dot" style={{ background: moodColor(moods.indexOf(p.mood)) }} />
              {p.mood} · {WEEKDAYS[p.day]}요일에 자주 ({Math.round(p.share * 100)}%)
            </Link>
          ))}
        </div>
      )}
      <p className="note">
        회색은 기분을 안 적었거나 전체에서 2번 미만 나온 기분이에요(감정 흐름과 같은 규칙). 기분이 자주 나온 요일은 그 요일에 적은 기분 중 비율이 가장 높은 곳이에요. {MIN_MOOD_FOR_DAY}번 미만 나온 기분은 빼요.
      </p>

      <details className="action-more">
        <summary>표로 보기</summary>
        <div className="wt-table-wrap" tabIndex={0} role="region" aria-label="요일 패턴 표">
          <table className="wt-table">
            <thead>
              <tr>
                <th scope="col">요일</th>
                <th scope="col">노트</th>
                {moods.map((m) => (
                  <th key={m} scope="col">
                    {m}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {WEEKDAYS.map((d, i) => (
                <tr key={d}>
                  <th scope="row">{d}</th>
                  <td>{notes[i]}</td>
                  {moods.map((m) => (
                    <td key={m}>{summary.moods[m]?.[i] ?? 0}</td>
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
