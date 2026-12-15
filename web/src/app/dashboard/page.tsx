import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import NextActions from "../NextActions";
import PeriodCards from "../PeriodCards";
import SiteNav from "../SiteNav";
import { buildActions } from "@/lib/actions";
import { isLocalMode } from "@/lib/mode";
import { notesHref } from "@/lib/notes";
import { evalSummary, groupCases } from "@/lib/evaluation";
import { LEVEL_LABEL, loadMonthly, loadNudge, loadStats, loadWeekly, type Level } from "@/lib/stats";
import MonthlyCard from "../MonthlyCard";
import WeeklyCard from "../WeeklyCard";

const LEVELS: Level[] = ["private", "summary", "public"];
const LEVEL_HINT: Record<Level, string> = {
  private: "숫자로만 세요",
  summary: "요약만 내보낼 수 있어요",
  public: "개인정보를 가린 뒤 공개할 수 있어요",
};
const MOOD_SLOTS = 5;
const STATS_CMD =
  "python3 -m vault_agent.cli stats ~/path/to/vault --rules rules.local.toml --out ../private/stats.local.json";

export default function Page() {
  // 데모(샘플)는 빌드 때 다 그려 두고, 로컬 모드만 요청 때 그리면서 잠깐 로딩 자리를 보여줘요.
  if (!isLocalMode()) return <Home />;
  return (
    <Suspense fallback={<DashboardLoading />}>
      <Home />
    </Suspense>
  );
}

/** 로컬 모드에서 통계 파일을 읽는 동안 잠깐 보이는 자리. 데모에서는 쓰지 않아요. */
function DashboardLoading() {
  return (
    <main>
      <SiteNav current="/dashboard" />
      <section className="card" aria-busy="true">
        <p className="loading-text" role="status">
          통계를 불러오는 중이에요…
        </p>
        <div className="skeleton-line" />
        <div className="skeleton-line short" />
      </section>
    </main>
  );
}

async function Home() {
  const { stats, mode } = loadStats();
  // 로컬 모드는 지금 시각으로 오래됨을 판단해서, 미리 그리지 않고 요청 때 그려요.
  if (mode.kind === "local") await connection();
  const weekly = loadWeekly();
  const monthly = loadMonthly();
  const nudge = loadNudge();
  const empty = stats.total === 0;
  const pct = (n: number) => (stats.total ? Math.round((n / stats.total) * 100) : 0);

  const moods = (stats.moods ?? []).slice(0, MOOD_SLOTS);
  const moodRows = stats.moodByMonth ?? [];
  const tags = stats.tags ?? [];
  const topTags = tags.slice(0, 6);
  const links = (stats.tagLinks ?? []).slice(0, 8);
  const evalOk = evalSummary.leaks === 0 && evalSummary.piiMissed === 0;
  const actions = buildActions({
    mode: mode.kind,
    stats,
    weekly: weekly?.report ?? null,
    nudge: nudge?.report ?? null,
    evalLeaks: evalSummary.leaks,
    // 오래됨 판단은 로컬 모드에서만 써요. 데모(정적 빌드)는 통계 생성 시각을 기준으로 둬요.
    now: mode.kind === "local" ? new Date() : new Date(stats.generatedAt),
  });

  return (
    <main>
      <SiteNav current="/dashboard" />

      <NextActions actions={actions} sample={mode.kind !== "local"} />

      <header className="hero card" id="levels">
        {mode.kind === "sample" && <span className="badge">데모 · 가짜 일기 데이터</span>}
        {mode.kind === "local" && <span className="badge local">로컬 모드 · 내 보관함 통계</span>}
        {mode.kind === "local-missing" && (
          <span className="badge warn">로컬 모드 · {mode.reason}, 가짜 데이터를 보여줘요</span>
        )}
        {empty ? (
          <>
            <h1>아직 센 노트가 없어요</h1>
            <p className="lead">
              통계 파일은 읽었지만 노트가 0개예요. 보관함 경로가 맞는지, 규칙 파일이 노트를 모두 건너뛰지 않는지
              확인한 뒤 통계를 다시 만들어 주세요. 노트가 생기면 아래 카드들이 채워져요.
            </p>
            <code className="action-cmd empty-cmd">{STATS_CMD}</code>
          </>
        ) : (
          <>
            <h1>
              노트 {stats.total}개 중 <span className="hl">{stats.byLevel.public}개</span>만 공개 후보예요
            </h1>
            <p className="lead">
              원문은 내 컴퓨터를 떠나지 않아요. 로컬 에이전트가 경로와 속성만 보고 세 단계로 나눈 뒤, 숫자만 이곳에
              보내요. <Link href="/about">어떻게 지키나요?</Link>
            </p>
          </>
        )}

        {!empty && (
          <>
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
              <Link key={lvl} className="level-key drill" href={notesHref({ level: lvl })}>
                <span className="level-name">
                  <span className="dot" style={{ background: `var(--${lvl})` }} />
                  {LEVEL_LABEL[lvl]}
                </span>
                <span className="level-num">
                  {stats.byLevel[lvl]}
                  <small>개 · {pct(stats.byLevel[lvl])}%</small>
                </span>
                <span className="level-hint">{LEVEL_HINT[lvl]}</span>
              </Link>
            ))}
          </div>
          </>
        )}

        <a href="#verify" className={`verify-strip ${evalOk ? "ok" : "bad"}`}>
          <span aria-hidden>{evalOk ? "✓" : "!"}</span>
          {evalOk ? "검증 통과" : "검증 실패"} · 비공개 유출 {evalSummary.leaks}건 · 심어 둔 개인정보{" "}
          {evalSummary.piiPlanted - evalSummary.piiMissed}/{evalSummary.piiPlanted} 가림
          <span className="verify-note">정답을 붙인 가짜 보관함 {evalSummary.total}개로 매 PR마다 확인</span>
        </a>
      </header>

      {weekly && <WeeklyCard report={weekly.report} sample={weekly.sample} />}
      {monthly && <MonthlyCard report={monthly.report} sample={monthly.sample} />}

      <PeriodCards
        byMonth={stats.byMonth}
        moodByMonth={moodRows}
        byWeek={stats.byWeek ?? []}
        weekdayByMonth={stats.weekdayByMonth ?? []}
        tagsByMonth={stats.tagsByMonth ?? []}
        moods={moods}
        tagsCard={
            <section className="card" id="topics">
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
                <Link className="row compact" key={t.tag} href={notesHref({ tag: t.tag })} title={`#${t.tag} ${t.count}개 노트`}>
                  <span>#{t.tag}</span>
                  <div className="track">
                    <div style={{ width: `${(t.count / topTags[0].count) * 100}%` }} />
                  </div>
                  <span className="num">{t.count}</span>
                </Link>
              ))}
              <p className="note">이 순위는 기간과 상관없이 전체 기준이에요. 기간별 변화는 아래 주제 흐름에서 봐요.</p>
            </section>
        }
      />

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
          <Link className="drill" href={notesHref({ review: "needs_review" })}>
            <span className="mini-value">{stats.needsReview}</span>
            <span className="mini-label">사람이 확인할 노트 →</span>
          </Link>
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
          <Link className="row" key={f.folder} href={notesHref({ folder: f.folder })}>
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
          </Link>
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
        <Link className="row" href={notesHref({ review: "no-frontmatter" })}>
          <span>frontmatter 없음</span>
          <div className="track">
            <div style={{ width: `${pct(stats.missingFrontmatter)}%` }} />
          </div>
          <span className="num">{stats.missingFrontmatter}</span>
        </Link>
        <div className="row">
          <span>폴더 규칙만으로 분류</span>
          <div className="track">
            <div style={{ width: `${pct(stats.folderOnly)}%` }} />
          </div>
          <span className="num">{stats.folderOnly}</span>
        </div>
        <Link className="row" href={notesHref({ review: "conflict" })}>
          <span title="폴더와 type 단계가 달라 더 엄격한 쪽을 고른 노트">더 엄격하게 둔 노트</span>
          <div className="track">
            <div style={{ width: `${pct(stats.conflicts)}%` }} />
          </div>
          <span className="num">{stats.conflicts}</span>
        </Link>
        <Link className="row" href={notesHref({ review: "needs_review" })}>
          <span>확인 필요</span>
          <div className="track">
            <div style={{ width: `${pct(stats.needsReview)}%` }} />
          </div>
          <span className="num">{stats.needsReview}</span>
        </Link>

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
