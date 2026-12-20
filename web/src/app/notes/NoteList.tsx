"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import {
  FILTER_KEYS,
  REVIEW_LABEL,
  filterNotes,
  isEmptyFilter,
  notesHref,
  parseFilter,
  without,
  type FilterKey,
  type NoteEntry,
  type NoteFilter,
} from "@/lib/notes";
import type { Level } from "@/lib/stats";

// stats.ts 는 서버 파일을 읽어서 여기서 가져오지 않고 이름표만 다시 적어요.
const LEVEL_LABEL: Record<Level, string> = { private: "비공개", summary: "요약만", public: "공개 후보" };
const LEVELS: Level[] = ["private", "summary", "public"];
const PAGE = 50;

function chipLabel(key: FilterKey, f: NoteFilter): string {
  switch (key) {
    case "level":
      return LEVEL_LABEL[f.level!];
    case "review":
      return REVIEW_LABEL[f.review!];
    case "month": {
      const [y, m] = f.month!.split("-");
      return `${y}년 ${Number(m)}월`;
    }
    case "tag":
      return `#${f.tag}`;
    case "area":
      return `분야 ${f.area}`;
    case "mood":
      return `기분 ${f.mood}`;
    case "folder":
      return `폴더 ${f.folder}`;
  }
}

/** 노트 목록. 주소의 조건으로 거르고, 본문 없이 경로·단계·날짜·기분·태그만 보여 줘요. */
export default function NoteList({ notes, sample }: { notes: NoteEntry[]; sample: boolean }) {
  const params = useSearchParams();
  const filter = parseFilter(params);
  const shown = filterNotes(notes, filter);
  // 단계 칩의 숫자는 단계 조건만 뺀 나머지 조건 기준이에요.
  const sameButLevel = filterNotes(notes, without(filter, "level"));
  const byLevel = Object.fromEntries(LEVELS.map((l) => [l, sameButLevel.filter((n) => n.level === l).length]));
  const [limit, setLimit] = useState(PAGE);
  const active = FILTER_KEYS.filter((k) => filter[k]);

  return (
    <>
      <header className="card notes-head">
        {sample ? (
          <span className="badge">데모 · 가짜 보관함 노트</span>
        ) : (
          <span className="badge local">로컬 모드 · 이 목록은 내 컴퓨터에서만 보여요</span>
        )}
        <h1 className="page-title">
          노트 {shown.length}개
          {!isEmptyFilter(filter) && <small> / 전체 {notes.length}개</small>}
        </h1>
        <p className="lead small">
          대시보드 숫자를 누르면 같은 조건의 노트가 여기에 모여요. 본문은 읽지 않고 경로와 속성만 보여 줘요.
        </p>

        <div className="chips" aria-label="거르는 조건">
          {active.map((k) => (
            <Link key={k} className="chip on" href={notesHref(without(filter, k))} aria-label={`${chipLabel(k, filter)} 조건 빼기`}>
              {chipLabel(k, filter)} <span aria-hidden>×</span>
            </Link>
          ))}
          {active.length > 1 && (
            <Link className="chip" href="/notes">
              모두 지우기
            </Link>
          )}
        </div>

        <div className="chips" aria-label="공개 단계로 거르기">
          {LEVELS.map((l) => (
            <Link
              key={l}
              className="chip"
              aria-current={filter.level === l ? "true" : undefined}
              href={notesHref(filter.level === l ? without(filter, "level") : { ...filter, level: l })}
            >
              <span className="dot" style={{ background: `var(--${l})` }} />
              {LEVEL_LABEL[l]} {byLevel[l]}
            </Link>
          ))}
          {(Object.keys(REVIEW_LABEL) as (keyof typeof REVIEW_LABEL)[]).map((r) => (
            <Link
              key={r}
              className="chip"
              aria-current={filter.review === r ? "true" : undefined}
              href={notesHref(filter.review === r ? without(filter, "review") : { ...filter, review: r })}
            >
              {REVIEW_LABEL[r]}
            </Link>
          ))}
        </div>
      </header>

      <section className="card">
        {shown.length === 0 ? (
          <p className="lead">이 조건에 맞는 노트가 없어요.</p>
        ) : (
          <ul className="note-list">
            {shown.slice(0, limit).map((n) => (
              <li key={n.path} className="note-row">
                <span className="note-day">{n.day ? n.day.slice(2).replaceAll("-", ".") : "날짜 없음"}</span>
                <div className="note-main">
                  <code className="note-path">{n.path}</code>
                  <span className="note-meta">
                    <Link href={notesHref({ ...filter, level: n.level })} className="note-level">
                      <span className="dot" style={{ background: `var(--${n.level})` }} />
                      {LEVEL_LABEL[n.level]}
                    </Link>
                    {n.review && <span className="note-flag">{REVIEW_LABEL[n.review]}</span>}
                    {!n.hasFrontmatter && <span className="note-flag">frontmatter 없음</span>}
                    {n.mood && <Link href={notesHref({ ...filter, mood: n.mood })}>기분 {n.mood}</Link>}
                    {(n.areas ?? []).map((a) => (
                      <Link key={`area-${a}`} href={notesHref({ ...filter, area: a })} className="note-area">
                        분야 {a}
                      </Link>
                    ))}
                    {n.tags.map((t) => (
                      <Link key={t} href={notesHref({ ...filter, tag: t })}>
                        #{t}
                      </Link>
                    ))}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {shown.length > limit && (
          <button type="button" className="more-button" onClick={() => setLimit(limit + PAGE)}>
            {Math.min(PAGE, shown.length - limit)}개 더 보기 ({shown.length - limit}개 남음)
          </button>
        )}
        {filter.area && (
          <p className="note">관심 분야는 비공개가 아닌 노트만 묶어요. 그래서 이 조건에는 비공개 노트가 나오지 않아요.</p>
        )}
        {filter.tag && (
          <p className="note">대시보드의 태그 숫자는 비공개 노트를 빼고 세요. 이 목록은 비공개 노트까지 모두 보여 줘요.</p>
        )}
      </section>
    </>
  );
}
