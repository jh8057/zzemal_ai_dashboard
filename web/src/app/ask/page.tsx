import SiteNav from "../SiteNav";

import AskBox from "./AskBox";

export const metadata = { title: "질문 창 · 기록 대시보드" };

export default function AskPage() {
  return (
    <main>
      <SiteNav current="/ask" />
      <header>
        <h1>질문 창</h1>
        <p className="lead">
          Claude가 가공된 통계만 조회하는 도구 4개로 답해요. 노트 본문과 파일 이름은 이 서버에 없어서 모델도 볼 수
          없어요. 어떤 도구를 불렀는지 답 아래에서 그대로 확인할 수 있어요.
        </p>
      </header>
      <AskBox />
    </main>
  );
}
