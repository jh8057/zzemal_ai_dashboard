import Link from "next/link";

import SiteNav from "./SiteNav";
import { evalSummary, groupCases } from "@/lib/evaluation";
import { LEVEL_LABEL, loadStats, loadWeekly, type Level } from "@/lib/stats";
import WeeklyCard from "./WeeklyCard";

const LEVELS: Level[] = ["private", "summary", "public"];
const LEVEL_HINT: Record<Level, string> = {
  private: "숫자로만 세요",
  summary: "요약만 내보낼 수 있어요",
  public: "개인정보를 가린 뒤 공개할 수 있어요",
};
const MOOD_SLOTS = 5;

export default function Home() {
  const { stats, mode } = loadStats();
  const weekly = loadWeekly();
  const pct = (n: number) => (stats.total ? Math.round((n / stats.total) * 100) : 0);

  const moods = (stats.moods ?? []).slice(0, MOOD_SLOTS);
  const moodRows = stats.moodByMonth ?? [];
  const moodColor = (i: number) => `var(--mood-${i + 1})`;
  const tags = stats.tags ?? [];
  const topTags = tags.slice(0, 6);
  const links = (stats.tagLinks ?? []).slice(0, 8);
  const maxMonth = Math.max(1, ...stats.byMonth.map((m) => m.count));
  const busiest = stats.byMonth.reduce<{ month: string; count: number } | null>(
    (best, m) => (!best || m.count > best.count ? m : best),
    null,
  );
  const evalOk = evalSummary.leaks === 0 && evalSummary.piiMissed === 0;

  return (
    <main>
      <SiteNav current="/" />

      <header className="hero card">
        {mode.kind === "sample" && <span className="badge">데모 · 가짜 일기 데이터</span>}
        {mode.kind === "local" && <span className="badge local">로컬 모드 · 내 보관함 통계</span>}
        {mode.kind === "local-missing" && (
          <span className="badge warn">로컬 모드 · {mode.reason}, 가짜 데이터를 보여줘요</span>
        )}
        <h1>
          노트 {stats.total}개 중 <span className="hl">{stats.byLevel.public}개</span>만 공개 후보예요
        </h1>
        <p className="lead">
          원문은 내 컴퓨터를 떠나지 않아요. 로컬 에이전트가 경로와 속성만 보고 세 단계로 나눈 뒤, 숫자만 이곳에
          보내요. <Link href="/about">어떻게 지키나요?</Link>
        </p>

        <div className="level-bar" role="img" aria-label={LEVELS.map((l) => `${LEVEL_LABEL[l]} ${stats.byLevel[l]}개`).join(", ")}>
          {LEVELS.map((lvl) =>
            stats.byLevel[lvl] ? (
              <div
                key={lvl}
                title={`${LEVEL_LABEL[lvl]} ${stats.byLevel[lvl]}개 (${pct(stats.byLevel[lvl])}%)`}
                style={{ flexGrow: stats.byLevel[lvl], background: `var(--${lvl})` }}
              />
            ) : null,
          )}
        </div>
        <div className="level-keys">
          {LEVELS.map((lvl) => (
            <div key={lvl} className="level-key">
              <span className="level-name">
                <span className="dot" style={{ background: `var(--${lvl})` }} />
                {LEVEL_LABEL[lvl]}
              </span>
              <span className="level-num">
                {stats.byLevel[lvl]}
                <small>개 · {pct(stats.byLevel[lvl])}%</small>
              </span>
              <span className="level-hint">{LEVEL_HINT[lvl]}</span>
            </div>
          ))}
        </div>

        <a href="#verify" className={`verify-strip ${evalOk ? "ok" : "bad"}`}>
          <span aria-hidden>{evalOk ? "✓" : "!"}</span>
          {evalOk ? "검증 통과" : "검증 실패"} · 비공개 유출 {evalSummary.leaks}건 · 심어 둔 개인정보{" "}
          {evalSummary.piiPlanted - evalSummary.piiMissed}/{evalSummary.piiPlanted} 가림
          <span className="verify-note">정답을 붙인 가짜 보관함 {evalSummary.total}개로 매 PR마다 확인</span>
        </a>
      </header>

      {weekly && <WeeklyCard report={weekly.report} sample={weekly.sample} />}

      <div className="grid-2">
        <section className="card">
          <h2>언제 썼나</h2>
          <p className="takeaway">
            {busiest ? (
              <>
                가장 많이 쓴 달은 <strong>{busiest.month}</strong> ({busiest.count}개)
              </>
            ) : (
              "날짜가 있는 노트가 없어요"
            )}
          </p>
          <div className="months">
            {stats.byMonth.map((m) => (
              <div className="month" key={m.month} title={`${m.month} ${m.count}개`}>
                <span className="month-num">{m.count}</span>
                <div
                  className={`bar ${busiest?.month === m.month ? "peak" : ""}`}
                  style={{ height: `${(m.count / maxMonth) * 110}px` }}
                />
                <span>{m.month.slice(2).replace("-", ".")}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <h2>무엇을 썼나</h2>
          <p className="takeaway">
            {topTags[0] ? (
              <>
                가장 많은 주제는 <strong>#{topTags[0].tag}</strong> ({topTags[0].count}개 노트)
              </>
            ) : (
              "공개할 수 있는 태그가 없어요"
            )}
          </p>
          {topTags.map((t) => (
            <div className="row compact" key={t.tag} title={`#${t.tag} ${t.count}개 노트`}>
              <span>#{t.tag}</span>
              <div className="track">
                <div style={{ width: `${(t.count / topTags[0].count) * 100}%` }} />
              </div>
              <span className="num">{t.count}</span>
            </div>
          ))}
          <p className="note">비공개 노트의 태그와 두 번 미만 나온 태그는 빼요.</p>
        </section>
      </div>

      {moods.length > 0 && moodRows.length > 0 && (
        <section className="card">
          <h2>감정 흐름</h2>
          <p className="takeaway">일기 본문은 보지 않고, 일기에 적어 둔 기분(mood) 값만 월별로 세요.</p>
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
              </div>
            );
          })}
        </section>
      )}

      <section className="card" id="verify">
        <h2>검증: 비공개가 새지 않는지</h2>
        <p className="takeaway">
          정답을 붙인 가짜 보관함 {evalSummary.total}개로 분류기를 시험해요. 비공개 노트가 한 건이라도 더 넓게
          분류되면 CI가 실패해서 머지할 수 없어요.
        </p>
        <div className="mini-tiles">
          <div>
            <span className={`mini-value ${evalSummary.leaks === 0 ? "ok" : "bad"}`}>{evalSummary.leaks}</span>
            <span className="mini-label">비공개 유출</span>
          </div>
          <div>
            <span className="mini-value">{Math.round(evalSummary.accuracy * 1000) / 10}%</span>
            <span className="mini-label">정확도</span>
          </div>
          <div>
            <span className={`mini-value ${evalSummary.piiMissed === 0 ? "ok" : "bad"}`}>
              {evalSummary.piiPlanted - evalSummary.piiMissed}/{evalSummary.piiPlanted}
            </span>
            <span className="mini-label">심어 둔 개인정보 가림</span>
          </div>
          <div>
            <span className="mini-value">{stats.needsReview}</span>
            <span className="mini-label">사람이 확인할 노트</span>
          </div>
        </div>
      </section>

      <details className="card more">
        <summary>
          <h2>자세히 보기</h2>
          <span className="more-hint">폴더별 공개 범위, 함께 나온 태그, 분류 근거, 검증 케이스</span>
        </summary>

        <h3>폴더별 공개 범위</h3>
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
            <div className="segments">
              {LEVELS.map((lvl) =>
                f[lvl] ? (
                  <div
                    key={lvl}
                    title={`${f.folder} · ${LEVEL_LABEL[lvl]} ${f[lvl]}개`}
                    style={{ flexGrow: f[lvl], background: `var(--${lvl})` }}
                  />
                ) : null,
              )}
            </div>
            <span className="num">{f.total}</span>
          </div>
        ))}

        {links.length > 0 && (
          <>
            <h3>자주 함께 나온 태그</h3>
            {links.map((l) => (
              <div className="row" key={`${l.a}-${l.b}`}>
                <span>
                  #{l.a} · #{l.b}
                </span>
                <div className="track">
                  <div style={{ width: `${(l.count / links[0].count) * 100}%` }} />
                </div>
                <span className="num">{l.count}</span>
              </div>
            ))}
          </>
        )}

        <h3>분류 근거</h3>
        <div className="row">
          <span>frontmatter 없음</span>
          <div className="track">
            <div style={{ width: `${pct(stats.missingFrontmatter)}%` }} />
          </div>
          <span className="num">{stats.missingFrontmatter}</span>
        </div>
        <div className="row">
          <span>폴더 규칙만으로 분류</span>
          <div className="track">
            <div style={{ width: `${pct(stats.folderOnly)}%` }} />
          </div>
          <span className="num">{stats.folderOnly}</span>
        </div>
        <div className="row">
          <span title="폴더와 type 단계가 달라 더 엄격한 쪽을 고른 노트">더 엄격하게 둔 노트</span>
          <div className="track">
            <div style={{ width: `${pct(stats.conflicts)}%` }} />
          </div>
          <span className="num">{stats.conflicts}</span>
        </div>
        <div className="row">
          <span>
            {mode.kind === "local" ? <Link href="/review">확인 필요 목록</Link> : "확인 필요"}
          </span>
          <div className="track">
            <div style={{ width: `${pct(stats.needsReview)}%` }} />
          </div>
          <span className="num">{stats.needsReview}</span>
        </div>

        <h3>검증 케이스</h3>
        {groupCases(evalSummary.byCase).map((g) => (
          <div className="row" key={g.label} title={g.names.join(", ")}>
            <span>{g.label}</span>
            <div className="track">
              <div style={{ width: `${(g.correct / g.total) * 100}%` }} />
            </div>
            <span className="num">
              {g.correct}/{g.total}
            </span>
          </div>
        ))}
      </details>

      <footer>통계 생성 {stats.generatedAt.slice(0, 10)} · 숫자는 모두 가공된 집계예요.</footer>
    </main>
  );
}
