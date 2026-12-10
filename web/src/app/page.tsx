import Link from "next/link";

import { LEVEL_LABEL, loadStats, type Level } from "@/lib/stats";

const LEVELS: Level[] = ["private", "summary", "public"];

export default function Home() {
  const { stats, mode } = loadStats();
  const pct = (n: number) => (stats.total ? Math.round((n / stats.total) * 100) : 0);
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
          보내요.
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

      <footer>
        생성 시각 {stats.generatedAt} · 폴더와 type이 달라 더 엄격하게 둔 노트{" "}
        {stats.conflicts}개
      </footer>
    </main>
  );
}
