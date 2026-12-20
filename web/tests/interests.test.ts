import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { filterNotes, notesHref, parseFilter, type NoteEntry } from "../src/lib/notes.ts";
import { MAX_COLORED, OTHER_AREA, summarizeInterests, type Interests } from "../src/lib/interests.ts";

const load = <T>(name: string): T =>
  JSON.parse(fs.readFileSync(new URL(`../src/data/${name}`, import.meta.url), "utf-8")) as T;

test("샘플 통계의 분야 숫자는 노트 목록의 분야 거르기와 같아요", () => {
  const stats = load<{ interests: Interests }>("stats.sample.json");
  const notes = load<NoteEntry[]>("notes.sample.json");
  assert.ok(stats.interests.areas.length > 0);
  for (const a of stats.interests.areas) {
    assert.equal(filterNotes(notes, { area: a.area }).length, a.count, a.area);
  }
  assert.ok(filterNotes(notes, { area: stats.interests.areas[0].area }).every((n) => n.level !== "private"));
});

test("분야 거르기 주소를 읽고 만들어요", () => {
  assert.deepEqual(parseFilter(new URLSearchParams("area=웹 개발&month=2026-09")), { month: "2026-09", area: "웹 개발" });
  assert.equal(notesHref({ area: "독서" }), `/notes?area=${encodeURIComponent("독서")}`);
});

const base: Interests = {
  tagged: 10,
  areas: [
    { area: "A", count: 6, tags: [] },
    { area: OTHER_AREA, count: 3, tags: [] },
    { area: "B", count: 2, tags: [] },
  ],
  byMonth: [
    { month: "2026-01", counts: { A: 3, [OTHER_AREA]: 1, B: 0 } },
    { month: "2026-02", counts: { A: 2, [OTHER_AREA]: 1, B: 0 } },
    // 3월은 비어 있어도 칸이 생겨요
    { month: "2026-04", counts: { A: 1, [OTHER_AREA]: 1, B: 2 } },
  ],
};

test("비중, 빈 달 채우기, 기타는 회색 칸 맨 끝", () => {
  const s = summarizeInterests(base);
  assert.equal(s.areas[0].share, 0.6);
  assert.deepEqual(s.series, ["A", "B", OTHER_AREA]);
  assert.deepEqual(s.months.map((m) => m.month), ["2026-01", "2026-02", "2026-03", "2026-04"]);
  assert.deepEqual(s.months[2].values, [0, 0, 0]);
  assert.deepEqual(s.months[3].values, [1, 2, 1]);
  // 최근 석 달(2~4월): A 3, B 2 → 전체 1위와 같아서 따로 말하지 않아요
  assert.equal(s.recentTop, null);
});

test("최근 석 달 1위가 바뀌면 알려줘요", () => {
  const s = summarizeInterests({
    ...base,
    byMonth: [...base.byMonth, { month: "2026-05", counts: { A: 0, [OTHER_AREA]: 0, B: 3 } }],
  });
  assert.deepEqual(s.recentTop, { area: "B", count: 5 });
});

test("색 있는 분야가 넘치면 나머지와 기타를 '그 밖'으로 묶어요", () => {
  const names = ["A", "B", "C", "D", "E"];
  const s = summarizeInterests({
    tagged: 20,
    areas: [...names.map((area, i) => ({ area, count: 10 - i, tags: [] })), { area: OTHER_AREA, count: 2, tags: [] }],
    byMonth: [{ month: "2026-01", counts: { A: 1, B: 1, C: 1, D: 1, E: 4, [OTHER_AREA]: 2 } }],
  });
  assert.equal(s.series.length, MAX_COLORED + 1);
  assert.equal(s.restLabel, "그 밖");
  assert.equal(s.months[0].values.at(-1), 6);
});
