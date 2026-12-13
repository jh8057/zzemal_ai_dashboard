"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import {
  formatMonth,
  fullRange,
  inRange,
  lastMonths,
  normalizeRange,
  summarizePeriod,
  summarizeWeekdays,
  type MonthCount,
  type MonthMoods,
  type MonthWeekday,
  type Range,
  type WeekRow,
  weeksInRange,
} from "@/lib/period";
import { notesHref } from "@/lib/notes";
import WeekTrends from "./WeekTrends";
import WeekdayCard from "./WeekdayCard";

type Props = {
  byMonth: MonthCount[];
  moodByMonth: MonthMoods[];
  byWeek: WeekRow[];
  /** 달마다 요일별 노트·기분 개수. 없으면(예전 통계) 카드를 숨겨요. */
  weekdayByMonth?: MonthWeekday[];
  /** 범례 순서와 색이 기간에 따라 바뀌지 않게, 전체 기간 기준 감정 목록을 받아요. */
  moods: string[];
  /** 태그는 월별 집계가 없어서 전체 기간 카드 그대로 받아요. */
  tagsCard: ReactNode;
};

const PRESETS = [
  { label: "전체", months: 0 },
  { label: "최근 3개월", months: 3 },
  { label: "최근 6개월", months: 6 },
];

const sameRange = (a: Range | null, b: Range | null) => a?.from === b?.from && a?.to === b?.to;
const moodColor = (i: number) => `var(--mood-${i + 1})`;

export default function PeriodCards({ byMonth, moodByMonth, byWeek, weekdayByMonth = [], moods, tagsCard }: Props) {
  const allMonths = byMonth.map((m) => m.month).sort();
  const all = fullRange(allMonths);
  const [range, setRange] = useState<Range | null>(all);
  const r = range ? normalizeRange(range) : null;

  const months = inRange(byMonth, r);
  const moodRows = inRange(moodByMonth, r);
  const summary = summarizePeriod(byMonth, moodByMonth, r);
  const maxMonth = Math.max(1, ...months.map((m) => m.count));
  // 프리셋 중 통계 달 수보다 긴 것은 '전체'와 같아서 빼요.
  const presets = PRESETS.filter((p) => p.months === 0 || p.months < allMonths.length);

  return (
    <>
      {all && (
        <div className="period card" role="group" aria-label="기간 선택">
          <div className="period-presets">
            {presets.map((p) => {
              const target = p.months ? lastMonths(allMonths, p.months) : all;
              return (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={sameRange(r, target)}
                  onClick={() => setRange(target)}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <label>
            시작
            <select value={r?.from} onChange={(e) => setRange({ from: e.target.value, to: r?.to ?? all.to })}>
              {allMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonth(m)}
                </option>
              ))}
            </select>
          </label>
          <label>
            끝
            <select value={r?.to} onChange={(e) => setRange({ from: r?.from ?? all.from, to: e.target.value })}>
              {allMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonth(m)}
                </option>
              ))}
            </select>
          </label>
          <span className="period-total" aria-live="polite">
            이 기간 노트 <strong>{summary.total}개</strong> · {summary.months}개월
          </span>
        </div>
      )}

      <div className="grid-2">
        <section className="card" id="when">
          <h2>언제 썼나</h2>
          <p className="takeaway">
            {summary.busiest ? (
              <>
                이 기간 가장 많이 쓴 달은 <strong>{formatMonth(summary.busiest.month)}</strong> ({summary.busiest.count}개)
              </>
            ) : (
              "이 기간에는 날짜가 있는 노트가 없어요"
            )}
          </p>
          <div className="months">
            {months.map((m) => (
              <Link
                className="month"
                key={m.month}
                href={notesHref({ month: m.month })}
                title={`${formatMonth(m.month)} ${m.count}개 · 눌러서 노트 보기`}
              >
                <span className="month-num">{m.count}</span>
                <div
                  className={`bar ${summary.busiest?.month === m.month ? "peak" : ""}`}
                  style={{ height: `${(m.count / maxMonth) * 110}px` }}
                />
                <span>{m.month.slice(2).replace("-", ".")}</span>
              </Link>
            ))}
          </div>
        </section>
        {tagsCard}
      </div>

      {moods.length > 0 && moodByMonth.length > 0 && (
        <section className="card" id="moods">
          <h2>감정 흐름</h2>
          <p className="takeaway">
            일기 본문은 보지 않고, 일기에 적어 둔 기분(mood) 값만 월별로 세요.
            {summary.moodTotals[0] && (
              <>
                {" "}이 기간에 가장 많이 적은 기분은 <strong>{summary.moodTotals[0].mood}</strong> ({summary.moodTotals[0].count}번)이에요.
              </>
            )}
          </p>
          <div className="legend">
            {moods.map((m, i) => (
              <Link key={m} className="drill" href={notesHref({ mood: m })}>
                <span className="dot" style={{ background: moodColor(i) }} />
                {m}
              </Link>
            ))}
          </div>
          {moodRows.length === 0 && <p className="note">이 기간에는 기분 기록이 없어요.</p>}
          {moodRows.map((row) => {
            const total = moods.reduce((sum, m) => sum + (row.counts[m] ?? 0), 0);
            return (
              <Link className="row" key={row.month} href={notesHref({ month: row.month })}>
                <span>{row.month}</span>
                <div className="segments">
                  {moods.map((m, i) =>
                    row.counts[m] ? (
                      <div
                        key={m}
                        title={`${row.month} ${m} ${row.counts[m]}개`}
                        style={{ flexGrow: row.counts[m], background: moodColor(i) }}
                      />
                    ) : null,
                  )}
                </div>
                <span className="num">{total}</span>
              </Link>
            );
          })}
        </section>
      )}

      <WeekTrends weeks={weeksInRange(byWeek, r)} moods={moods} />

      {weekdayByMonth.length > 0 && <WeekdayCard summary={summarizeWeekdays(weekdayByMonth, r, moods)} moods={moods} />}
    </>
  );
}
