import Link from "next/link";

import { evalSummary, groupCases } from "@/lib/evaluation";
import { LEVEL_LABEL, loadStats, type Level } from "@/lib/stats";

const LEVELS: Level[] = ["private", "summary", "public"];

export default function Home() {
  const { stats, mode } = loadStats();
  const pct = (n: number) => (stats.total ? Math.round((n / stats.total) * 100) : 0);
  const moods = (stats.moods ?? []).slice(0, 6);
  const moodRows = stats.moodByMonth ?? [];
  const moodColor = (i: number) => `var(--mood-${(i % 6) + 1})`;
  const tags = stats.tags ?? [];
  const maxTag = Math.max(1, ...tags.map((t) => t.count));
  const links = (stats.tagLinks ?? []).slice(0, 8);
  const maxMonth = Math.max(1, ...stats.byMonth.map((m) => m.count));

  return (
    <main>
      <header>
        {mode.kind === "sample" && <span className="badge">데모 · 가짜 일기 데이터</span>}
        {mode.kind === "local" && <span className="badge local">로컬 모드 · 내 보관함 통계</span>}
        {mode.kind === "local-missing" && (
          <span className="badge warn">로컬 모드 · {mode.reason}, 가짜 데이터를 보여줘요</span>
        )}
        <h1>기록 대시보드</h1>
        <p className="lead">
          원문 노트는 내 컴퓨터를 떠나지 않아요. 로컬 에이전트가 경로와 속성만 보고 분류한 뒤, 통계만 이곳에
          보내요. <Link href="/about">작동 방식</Link> · <Link href="/ask">통계에 질문하기</Link>
        </p>
      </header>

      <section className="tiles">
        <div className="card tile">
          <div className="value">{stats.total}</div>
          <div className="label">전체 노트</div>
        </div>
        {LEVELS.map((lvl) => (
          <div className="card tile" key={lvl}>
            <div className="value">{stats.byLevel[lvl]}</div>
            <div className="label">
              <span className="dot" style={{ background: `var(--${lvl})` }} />
              {LEVEL_LABEL[lvl]}
            </div>
          </div>
        ))}
        <div className="card tile">
          <div className="value">{stats.needsReview}</div>
          <div className="label">
            {mode.kind === "local" ? <Link href="/review">확인 필요 목록 보기</Link> : "확인 필요"}
          </div>
        </div>
      </section>

      <section className="card">
        <h2>분류 근거</h2>
        <div className="row">
          <span>frontmatter 없음</span>
          <div className="stack">
            <div style={{ width: `${pct(stats.missingFrontmatter)}%`, background: "var(--summary)" }} />
          </div>
          <span className="num">{stats.missingFrontmatter}개</span>
        </div>
        <div className="row">
          <span>폴더 규칙만으로 분류</span>
          <div className="stack">
            <div style={{ width: `${pct(stats.folderOnly)}%`, background: "var(--summary)" }} />
          </div>
          <span className="num">{stats.folderOnly}개</span>
        </div>
      </section>

      <section className="card">
        <h2>월별 기록량</h2>
        <div className="months">
          {stats.byMonth.map((m) => (
            <div className="month" key={m.month}>
              <span>{m.count}</span>
              <div className="bar" style={{ height: `${(m.count / maxMonth) * 120}px` }} />
              <span>{m.month}</span>
            </div>
          ))}
        </div>
      </section>

      {moods.length > 0 && moodRows.length > 0 && (
        <section className="card">
          <h2>감정 흐름</h2>
          <p className="lead small">일기 본문은 보지 않고, 일기 속성(mood) 값만 월별로 세요.</p>
          <div className="legend">
            {moods.map((m, i) => (
              <span key={m}>
                <span className="dot" style={{ background: moodColor(i) }} />
                {m}
              </span>
            ))}
          </div>
          {moodRows.map((row) => {
            const total = moods.reduce((sum, m) => sum + (row.counts[m] ?? 0), 0);
            return (
              <div className="row" key={row.month}>
                <span>{row.month}</span>
                <div className="stack">
                  {moods.map((m, i) =>
                    row.counts[m] ? (
                      <div
                        key={m}
                        title={`${m} ${row.counts[m]}`}
                        style={{ width: `${(row.counts[m] / total) * 100}%`, background: moodColor(i) }}
                      />
                    ) : null,
                  )}
                </div>
                <span className="num">{total}</span>
              </div>
            );
          })}
        </section>
      )}

      {tags.length > 0 && (
        <section className="card">
          <h2>태그와 주제 지도</h2>
          <p className="lead small">비공개 노트의 태그와 두 번 미만 나온 태그는 빼고 보여줘요.</p>
          <div className="tag-cloud">
            {tags.map((t) => (
              <span
                key={t.tag}
                className="tag-chip"
                title={`${t.count}개 노트`}
                style={{ fontSize: `${12 + Math.round((t.count / maxTag) * 12)}px` }}
              >
                #{t.tag}
                <span className="tag-count">{t.count}</span>
              </span>
            ))}
          </div>
          {links.length > 0 && (
            <>
              <h3>자주 함께 나온 태그</h3>
              {links.map((l) => (
                <div className="row" key={`${l.a}-${l.b}`}>
                  <span>
                    #{l.a} · #{l.b}
                  </span>
                  <div className="stack">
                    <div style={{ width: `${(l.count / links[0].count) * 100}%`, background: "var(--public)" }} />
                  </div>
                  <span className="num">{l.count}</span>
                </div>
              ))}
            </>
          )}
        </section>
      )}

      <section className="card">
        <h2>폴더별 공개 범위</h2>
        <div className="legend">
          {LEVELS.map((lvl) => (
            <span key={lvl}>
              <span className="dot" style={{ background: `var(--${lvl})` }} />
              {LEVEL_LABEL[lvl]}
            </span>
          ))}
        </div>
        {stats.byFolder.map((f) => (
          <div className="row" key={f.folder}>
            <span>{f.folder}</span>
            <div className="stack">
              {LEVELS.map((lvl) =>
                f[lvl] ? (
                  <div
                    key={lvl}
                    title={`${LEVEL_LABEL[lvl]} ${f[lvl]}`}
                    style={{ width: `${(f[lvl] / f.total) * 100}%`, background: `var(--${lvl})` }}
                  />
                ) : null,
              )}
            </div>
            <span className="num">{f.total}</span>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>검증: 비공개가 새지 않는지</h2>
        <p className="lead small">
          정답을 붙인 가짜 보관함 {evalSummary.total}개로 분류기를 매번 시험해요. PR마다 CI가 다시 돌리고, 비공개
          노트가 한 건이라도 더 넓게 분류되면 실패해요.
        </p>
        <div className="tiles eval-tiles">
          <div className="tile">
            <div className={`value ${evalSummary.leaks === 0 ? "ok" : "bad"}`}>{evalSummary.leaks}</div>
            <div className="label">비공개 유출</div>
          </div>
          <div className="tile">
            <div className="value">{Math.round(evalSummary.accuracy * 1000) / 10}%</div>
            <div className="label">정확도</div>
          </div>
          <div className="tile">
            <div className={`value ${evalSummary.piiMissed === 0 ? "ok" : "bad"}`}>
              {evalSummary.piiPlanted - evalSummary.piiMissed}/{evalSummary.piiPlanted}
            </div>
            <div className="label">심어 둔 개인정보 가림</div>
          </div>
          <div className="tile">
            <div className="value">{Math.round(evalSummary.reviewRate * 1000) / 10}%</div>
            <div className="label">확인 필요 비율</div>
          </div>
        </div>
        {groupCases(evalSummary.byCase).map((g) => (
          <div className="row" key={g.label} title={g.names.join(", ")}>
            <span>{g.label}</span>
            <div className="stack">
              <div style={{ width: `${(g.correct / g.total) * 100}%`, background: "var(--public)" }} />
            </div>
            <span className="num">
              {g.correct}/{g.total}
            </span>
          </div>
        ))}
      </section>

      <footer>
        생성 시각 {stats.generatedAt} · 폴더와 type이 달라 더 엄격하게 둔 노트{" "}
        {stats.conflicts}개
      </footer>
    </main>
  );
}
