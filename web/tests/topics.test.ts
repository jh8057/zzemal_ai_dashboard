import assert from "node:assert/strict";
import { test } from "node:test";

import { summarizeTopics, type MonthTags } from "../src/lib/period.ts";

const months = ["2026-01", "2026-02", "2026-03", "2026-04"];
const rows: MonthTags[] = [
  { month: "2026-01", counts: { dev: 3, book: 1 } },
  { month: "2026-03", counts: { dev: 1, book: 2, run: 1 } },
  { month: "2026-04", counts: { book: 3, run: 1, once: 1 } },
];

test("기간 안에서 많이 나온 태그를 고르고 빈 달은 0으로 채워요", () => {
  const s = summarizeTopics(rows, months, { from: "2026-01", to: "2026-04" });
  assert.deepEqual(s.months, months);
  assert.deepEqual(
    s.topics.map((t) => [t.tag, t.total]),
    [
      ["book", 6],
      ["dev", 4],
      ["run", 2],
    ],
  );
  assert.deepEqual(s.topics[0].counts, [1, 0, 2, 3]);
  assert.equal(s.max, 3);
  assert.deepEqual(s.rising, { tag: "book", early: 1, late: 5 });
});

test("기간을 좁히면 그 기간 합으로 다시 세고, 2번 미만은 빼요", () => {
  const s = summarizeTopics(rows, months, { from: "2026-04", to: "2026-04" });
  assert.deepEqual(s.topics.map((t) => t.tag), ["book"]);
  assert.equal(s.rising, null, "한 달이면 늘었는지 비교하지 않아요");
});

test("자료가 없으면 빈 결과예요", () => {
  const s = summarizeTopics([], months, null);
  assert.deepEqual(s.topics, []);
  assert.equal(s.rising, null);
});
