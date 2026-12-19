import Link from "next/link";

import SiteNav from "./SiteNav";

export const metadata = { title: "페이지를 찾을 수 없어요 · 기록 대시보드" };

/** 없는 주소로 왔을 때. 정적 배포(GitHub Pages)에서는 404.html 이 돼요. */
export default function NotFound() {
  return (
    <main>
      <SiteNav current="" />
      <header>
        <h1>페이지를 찾을 수 없어요</h1>
        <p className="lead">주소가 바뀌었거나 잘못 입력됐을 수 있어요. 아래에서 가려던 곳을 골라 주세요.</p>
      </header>
      <section className="card">
        <h2>이렇게 가 보세요</h2>
        <p className="intro-cta">
          <Link className="button primary" href="/dashboard">
            대시보드 보기 →
          </Link>
          <Link className="button" href="/notes">
            노트 목록
          </Link>
          <Link className="button" href="/">
            소개로
          </Link>
        </p>
      </section>
    </main>
  );
}
