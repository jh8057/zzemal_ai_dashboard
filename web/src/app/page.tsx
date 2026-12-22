import Link from "next/link";

import SiteNav from "./SiteNav";
import { evalSummary } from "@/lib/evaluation";
import { loadStats } from "@/lib/stats";

const PAINS = [
  {
    title: "쓰기만 하고 돌아보지 않아요",
    body: "일기와 메모는 수백 개 쌓였는데, 언제 많이 썼는지, 요즘 기분이 어땠는지는 한눈에 보이지 않아요.",
  },
  {
    title: "무엇을 꺼내도 될지 매번 고민해요",
    body: "개발 노트는 글로 다듬어 공개하고 싶지만, 일기와 섞여 있어서 하나씩 열어 보며 골라야 해요.",
  },
  {
    title: "일기를 통째로 AI에 넘기긴 싫어요",
    body: "요약과 질문은 AI에 맡기고 싶어요. 하지만 원문을 외부 서비스로 보내는 건 내키지 않아요.",
  },
];

const STEPS = [
  { where: "Obsidian", title: "평소처럼 써요", body: "날짜 이름의 일기, frontmatter의 mood·tags·type. 따로 입력할 건 없어요." },
  {
    where: "내 컴퓨터",
    title: "에이전트가 세기만 해요",
    body: "vault-agent가 경로와 frontmatter만 보고 노트를 비공개·요약만·공개 후보로 나눈 뒤 개수만 세요. 본문은 열지 않아요.",
  },
  {
    where: "웹",
    title: "숫자로 돌아봐요",
    body: "대시보드는 그 숫자만 받아서 습관, 기분, 주제, 다음 할 일을 보여 줘요.",
  },
];

/** 대시보드의 각 카드가 어떤 재료로, 왜 있는지 */
const DATA = [
  {
    anchor: "levels",
    name: "공개 단계",
    from: "폴더 규칙 + frontmatter type + 비공개 태그",
    why: "어떤 노트를 글로 꺼내도 되는지 먼저 알려고요. 애매하면 언제나 비공개예요.",
  },
  {
    anchor: "when",
    name: "언제 썼나 · 주별 추세",
    from: "파일 이름이나 frontmatter의 날짜",
    why: "기록 습관이 끊기는 시기를 알아채려고요. 한 줄도 없던 주도 0으로 보여 줘요.",
  },
  {
    anchor: "moods",
    name: "감정 흐름",
    from: "frontmatter의 mood 값 (본문 감정 분석은 하지 않아요)",
    why: "내가 스스로 적어 둔 기분이 달·주마다 어떻게 바뀌는지 보려고요.",
  },
  {
    anchor: "topics",
    name: "무엇을 썼나",
    from: "공개·요약 노트의 tags (2번 미만, 비공개 태그는 빼요)",
    why: "요즘 관심사를 보고, 글로 다듬을 주제를 고르려고요.",
  },
  {
    anchor: "actions",
    name: "지금 할 일",
    from: "위 숫자 전부와 검증 결과",
    why: "숫자를 보고 끝나지 않게, 다음 행동 하나를 골라 줘요. 끝내면 체크해요.",
  },
  {
    anchor: "verify",
    name: "검증",
    from: "정답을 붙인 가짜 보관함 평가",
    why: "비공개 노트가 한 건이라도 새면 코드를 머지하지 않는다는 약속을 숫자로 보여 줘요.",
  },
];

const FEATURES = [
  { href: "/dashboard", title: "대시보드", body: "공개 단계, 기록 습관, 기분 흐름, 주제, 이번 주 회고를 한 화면에." },
  { href: "/notes", title: "노트 목록", body: "숫자를 누르면 그 조건의 노트로. 로컬에서만 실제 경로가 보여요." },
  { href: "/ask", title: "질문 창", body: "에이전트가 도구를 고르고 답하는 과정을 단계별로 봐요. 직접 묻기는 내 컴퓨터에서만 열려요." },
  { href: "/about", title: "작동 방식", body: "무엇을 지키고, 어떻게 매번 확인하는지." },
];

/** 첫 화면: 이 서비스가 무엇이고, 대시보드의 숫자가 어디서 왜 왔는지 먼저 알려 줘요. */
export default function Landing() {
  const { stats, mode } = loadStats();
  const local = mode.kind === "local";
  const months = stats.byMonth.length;
  const evalOk = evalSummary.leaks === 0;

  return (
    <main className="landing">
      <SiteNav current="/" />

      <header className="intro">
        <span className="badge">개인 기록 대시보드 · 로컬 에이전트</span>
        <h1>
          일기는 내 컴퓨터에,
          <br />
          <span className="hl">숫자만</span> 웹으로.
        </h1>
        <p className="intro-lead">
          Obsidian에 쓴 일기와 메모를 로컬 에이전트가 <strong>본문을 읽지 않고</strong> 분류해요. 그 결과로 기록 습관, 기분
          흐름, 공개해도 될 노트를 숫자로만 보여 주는 개인 대시보드예요.
        </p>
        <div className="intro-cta">
          <Link className="button primary" href="/dashboard">
            {local ? "내 대시보드 열기" : "데모 대시보드 보기"} →
          </Link>
          <Link className="button" href="/about">
            어떻게 지키나요?
          </Link>
          <Link className="button" href="/ask">
            {local ? "질문하기" : "에이전트가 답하는 과정 보기"}
          </Link>
        </div>

        <dl className="intro-proof" aria-label={local ? "내 보관함 요약" : "데모 데이터 요약"}>
          <div>
            <dt>{local ? "내 보관함 노트" : "데모 노트"}</dt>
            <dd>{stats.total}개</dd>
          </div>
          <div>
            <dt>기록한 기간</dt>
            <dd>{months}개월</dd>
          </div>
          <div>
            <dt>웹으로 온 원문</dt>
            <dd>0줄</dd>
          </div>
          <div>
            <dt>비공개 유출 검사</dt>
            <dd className={evalOk ? "ok" : "bad"}>{evalOk ? "통과" : `${evalSummary.leaks}건`}</dd>
          </div>
        </dl>
        {!local && <p className="note">이 사이트의 숫자는 가짜 일기 {stats.total}개로 만든 데모예요. 실제 기록은 내 컴퓨터에서만 봐요.</p>}
      </header>

      <section className="landing-section">
        <h2>왜 만들었나</h2>
        <div className="pain-grid">
          {PAINS.map((p) => (
            <article key={p.title} className="card pain">
              <h3>{p.title}</h3>
              <p>{p.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2>어떻게 동작하나</h2>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card step">
              <span className="step-num" aria-hidden>
                {i + 1}
              </span>
              <span className="step-where">{s.where}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing-section">
        <h2>대시보드의 숫자는 어디서 왔나</h2>
        <p className="section-lead">
          모든 카드는 노트 본문이 아니라 이름·날짜·속성에서 나와요. 카드마다 재료와 이유를 적었어요. 누르면 해당 카드로 가요.
        </p>
        <div className="data-list">
          {DATA.map((d) => (
            <Link key={d.anchor} href={`/dashboard#${d.anchor}`} className="data-row">
              <strong>{d.name}</strong>
              <span className="data-from">{d.from}</span>
              <span className="data-why">{d.why}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2>둘러보기</h2>
        <div className="feature-grid">
          {FEATURES.map((f) => (
            <Link key={f.href} href={f.href} className="card feature">
              <h3>{f.title} →</h3>
              <p>{f.body}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="card outro">
        <h2>숫자부터 보고 싶다면</h2>
        <p>공개 단계부터 이번 주 기록까지, 한 화면에서 시작해요.</p>
        <Link className="button primary" href="/dashboard">
          {local ? "내 대시보드 열기" : "데모 대시보드 보기"} →
        </Link>
      </section>

      <footer>
        Python 로컬 에이전트 · Next.js · Gemini 질문 창 · GitHub Actions 유출 평가.{" "}
        <a href="https://github.com/jh8057/zzemal_ai_dashboard">코드 보기</a>
      </footer>
    </main>
  );
}
