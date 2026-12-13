import { Suspense } from "react";

import SiteNav from "../SiteNav";
import NoteList from "./NoteList";
import { loadNotes } from "@/lib/stats";

export const metadata = { title: "노트 목록 · 기록 대시보드" };

export default function NotesPage() {
  const data = loadNotes();
  return (
    <main>
      <SiteNav current="/notes" />
      {data ? (
        // 거르기 조건은 주소(?level=…)에 있어서, 브라우저에서 읽도록 Suspense 로 감싸요(정적 빌드도 같아요).
        <Suspense fallback={<section className="card">노트 목록을 불러오는 중이에요…</section>}>
          <NoteList notes={data.notes} sample={data.sample} />
        </Suspense>
      ) : (
        <section className="card">
          <h1 className="page-title">노트 목록</h1>
          <p className="lead">
            로컬 모드인데 <code>private/notes.local.json</code>이 없어요. 통계를 만들 때 <code>--notes-out</code>을 붙여 주세요.
          </p>
          <code className="action-cmd">
            python3 -m vault_agent.cli stats ~/path/to/vault --rules rules.local.toml --out ../private/stats.local.json
            --notes-out ../private/notes.local.json
          </code>
        </section>
      )}
    </main>
  );
}
