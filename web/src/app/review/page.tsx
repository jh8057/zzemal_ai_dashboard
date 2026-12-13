import Link from "next/link";
import { notFound } from "next/navigation";

import { LEVEL_LABEL, loadReviewList, type ReviewItem } from "@/lib/stats";

export const metadata = { title: "확인 필요 목록 · 로컬 모드" };

function ItemRow({ item }: { item: ReviewItem }) {
  return (
    <li className="review-item">
      <code>{item.path}</code>
      <span className="review-meta">
        <span className="dot" style={{ background: `var(--${item.level})` }} />
        {LEVEL_LABEL[item.level]} · {item.reasons.join(", ")}
      </span>
    </li>
  );
}

export default function ReviewPage() {
  // 로컬 모드가 아니면(배포판 포함) 이 화면은 없는 페이지예요.
  const items = loadReviewList();
  if (items === null) notFound();

  const needsReview = items.filter((i) => i.kind === "needs_review");
  const conflicts = items.filter((i) => i.kind === "conflict");

  return (
    <main>
      <header>
        <span className="badge local">로컬 모드 · 이 화면은 내 컴퓨터에서만 열려요</span>
        <h1>확인 필요 목록</h1>
        <p className="lead">
          규칙에 안 걸려 기본값(비공개)으로 간 노트예요. <code>rules.local.toml</code>에 폴더 규칙을 추가하면
          줄어들어요. <Link href="/dashboard">대시보드로</Link>
        </p>
      </header>

      <section className="card">
        <h2>확인 필요 {needsReview.length}개</h2>
        {needsReview.length === 0 ? (
          <p className="lead">확인할 노트가 없어요.</p>
        ) : (
          <ul className="review-list">
            {needsReview.map((item) => (
              <ItemRow key={item.path} item={item} />
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <details>
          <summary>
            <h2>폴더와 type이 달라 더 엄격하게 둔 노트 {conflicts.length}개</h2>
          </summary>
          <p className="lead">이미 더 엄격한 쪽으로 분류돼 유출 위험은 없어요. 너무 엄격하면 규칙을 조정해요.</p>
          <ul className="review-list">
            {conflicts.map((item) => (
              <ItemRow key={item.path} item={item} />
            ))}
          </ul>
        </details>
      </section>
    </main>
  );
}
