import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { filterNotes, isEmptyFilter, notesHref, parseFilter, without, type NoteEntry } from "../src/lib/notes.ts";
import type { VaultStats } from "../src/lib/stats.ts";

const read = <T,>(name: string) =>
  JSON.parse(fs.readFileSync(new URL(`../src/data/${name}`, import.meta.url), "utf-8")) as T;
const notes = read<NoteEntry[]>("notes.sample.json");
const stats = read<VaultStats>("stats.sample.json");
const q = (s: string) => parseFilter(new URLSearchParams(s));

test("주소 읽기: 모르는 값은 버려요", () => {
  assert.deepEqual(q("level=public&month=2026-09&tag=dev"), { level: "public", month: "2026-09", tag: "dev" });
  assert.deepEqual(q("level=secret&month=9월&review=all&folder=%20"), {});
  assert.deepEqual(q("review=no-frontmatter"), { review: "no-frontmatter" });
});

test("주소 만들기와 다시 읽기", () => {
  const f = { level: "summary" as const, tag: "ai agent", folder: "03-Projects" };
  const href = notesHref(f);
  assert.ok(href.startsWith("/notes?"));
  assert.deepEqual(parseFilter(new URLSearchParams(href.split("?")[1])), f);
  assert.equal(notesHref({}), "/notes");
  assert.deepEqual(without(f, "tag"), { level: "summary", folder: "03-Projects" });
  assert.ok(isEmptyFilter({}));
});

test("샘플 노트 목록의 개수는 대시보드 숫자와 같아요", () => {
  assert.equal(notes.length, stats.total);
  for (const lvl of ["private", "summary", "public"] as const) {
    assert.equal(filterNotes(notes, { level: lvl }).length, stats.byLevel[lvl]);
  }
  for (const m of stats.byMonth) assert.equal(filterNotes(notes, { month: m.month }).length, m.count);
  for (const f of stats.byFolder) assert.equal(filterNotes(notes, { folder: f.folder }).length, f.total);
  assert.equal(filterNotes(notes, { review: "needs_review" }).length, stats.needsReview);
  assert.equal(filterNotes(notes, { review: "conflict" }).length, stats.conflicts);
  assert.equal(filterNotes(notes, { review: "no-frontmatter" }).length, stats.missingFrontmatter);
  for (const row of stats.moodByMonth ?? []) {
    for (const [mood, n] of Object.entries(row.counts)) {
      assert.equal(filterNotes(notes, { month: row.month, mood }).length, n);
    }
  }
});

test("태그는 목록에 모든 노트 기준이라 대시보드(비공개 제외) 이상이에요", () => {
  for (const t of stats.tags ?? []) {
    assert.ok(filterNotes(notes, { tag: t.tag }).length >= t.count);
    assert.equal(filterNotes(notes, { tag: t.tag }).filter((n) => n.level !== "private").length, t.count);
  }
});
