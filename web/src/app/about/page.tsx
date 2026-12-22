import SiteNav from "../SiteNav";

export const metadata = { title: "작동 방식 · 기록 대시보드" };

const REPO = "https://github.com/jh8057/zzemal_ai_dashboard";

const STEPS = [
  {
    where: "내 컴퓨터",
    title: "Obsidian 보관함",
    body: "일기와 노트 원문. 이 단계 밖으로는 나가지 않아요.",
  },
  {
    where: "내 컴퓨터",
    title: "로컬 분류 에이전트",
    body: "경로와 frontmatter만 읽고 노트마다 비공개·요약만·공개 후보를 정해요. 본문은 읽지 않아요.",
  },
  {
    where: "내 컴퓨터 → 저장소",
    title: "stats.json",
    body: "개수와 비율 같은 숫자만 담겨요. 파일 이름, 제목, 본문은 없어요.",
  },
  {
    where: "웹",
    title: "대시보드 · 질문 창",
    body: "숫자로 그래프를 그리고, Gemini가 조회 도구 5개로 그 숫자에 대해서만 답해요.",
  },
];

const GUARANTEES: { rule: string; how: string; check: string }[] = [
  {
    rule: "본문을 읽지 않아요",
    how: "frontmatter는 닫는 --- 에서 멈추고 60줄을 넘기지 않아요.",
    check: "pytest: frontmatter가 본문 앞에서 멈추는지",
  },
  {
    rule: "애매하면 비공개",
    how: "규칙에 안 걸린 노트는 기본값 private, 비공개 태그는 무조건 private.",
    check: "pytest + 함정 케이스 7종",
  },
  {
    rule: "신호가 엇갈리면 더 엄격한 쪽",
    how: "폴더 규칙과 type 규칙 중 min()으로 더 좁은 단계를 골라요.",
    check: "pytest: 충돌 케이스",
  },
  {
    rule: "비공개가 새면 머지하지 않아요",
    how: "정답을 붙인 가짜 보관함으로 매번 평가하고 leaks가 0이 아니면 실패해요.",
    check: "GitHub Actions: 유출 평가",
  },
  {
    rule: "사람을 특정할 수 있는 숫자는 빼요",
    how: "태그·감정은 2번 미만이면 버리고, 비공개 노트의 태그는 쓰지 않고, 통계의 날짜는 월별·주별 합계와 달마다 요일별 합계까지만(하루 단위 날짜는 없어요).",
    check: "pytest: 태그 지도, 감정 흐름, 하루 단위 날짜 없음",
  },
  {
    rule: "모델은 요약까지만",
    how: "로컬 모델(Ollama)이 정해도 '요약만'이 최대이고, 답이 이상하면 비공개.",
    check: "pytest: 항상 public이라 답하는 가짜 모델",
  },
  {
    rule: "질문 창은 숫자만 봐요",
    how: "질문 창 모델(Gemini)이 쓸 수 있는 건 가공 통계를 읽는 도구 5개뿐이고, 내 컴퓨터(localhost)에서만 열려요.",
    check: "npm test: 도구 결과에 경로가 없는지",
  },
];

export default function AboutPage() {
  return (
    <main>
      <SiteNav current="/about" />
      <header>
        <h1>작동 방식</h1>
        <p className="lead">
          일기가 많은 개인 보관함을, 원문을 밖으로 내보내지 않고 대시보드로 만드는 개인 데이터 에이전트예요.
         
        </p>
      </header>

      <section className="card">
        <h2>데이터 흐름</h2>
        <ol className="flow">
          {STEPS.map((s, i) => (
            <li key={s.title} className={i < 2 ? "flow-step local" : "flow-step"}>
              <span className="flow-where">{s.where}</span>
              <strong>{s.title}</strong>
              <span className="flow-body">{s.body}</span>
            </li>
          ))}
        </ol>
        <p className="lead small">점선 상자 안(내 컴퓨터)에 있는 것만 원문을 볼 수 있어요. 이 사이트의 숫자는 가짜 보관함으로 만든 데모예요.</p>
      </section>

      <section className="card">
        <h2>지키는 것과 확인하는 방법</h2>
        {GUARANTEES.map((g) => (
          <div className="guarantee" key={g.rule}>
            <strong>{g.rule}</strong>
            <span>{g.how}</span>
            <span className="guarantee-check">{g.check}</span>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>만든 것</h2>
        <ul className="stack-list">
          <li>로컬 에이전트: Python 표준 라이브러리만 사용, 규칙(TOML) + 선택적 로컬 모델(Ollama)</li>
          <li>평가: 정답과 함정·개인정보를 심은 가짜 보관함 생성기, 유출·정확도·가림 누락 지표</li>
          <li>웹: Next.js, 질문 창은 Gemini API 함수 호출(조회 도구 5개, 호출 기록 공개)</li>
          <li>운영: GitHub Actions(테스트·유출 평가·빌드), GitHub Pages 배포</li>
        </ul>
        <p className="lead small">
          코드: <a href={REPO}>{REPO.replace("https://", "")}</a>
        </p>
      </section>
    </main>
  );
}
