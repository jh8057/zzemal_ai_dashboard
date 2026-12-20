import assert from "node:assert/strict";
import { test } from "node:test";

import { groupCases } from "../src/lib/eval-groups.ts";

test("케이스를 앞 글자로 묶고 합계를 더해요", () => {
  const groups = groupCases([
    { case: "normal", total: 10, correct: 9, leaks: 0 },
    { case: "pii:전화", total: 2, correct: 2, leaks: 0 },
    { case: "pii:이메일", total: 3, correct: 2, leaks: 1 },
    { case: "trap:root-file", total: 1, correct: 1, leaks: 0 },
    { case: "custom:x", total: 1, correct: 0, leaks: 0 },
  ]);
  assert.deepEqual(groups, [
    { label: "일반 노트", total: 10, correct: 9, leaks: 0, names: [] },
    { label: "개인정보 심은 노트", total: 5, correct: 4, leaks: 1, names: ["전화", "이메일"] },
    { label: "함정 케이스", total: 1, correct: 1, leaks: 0, names: ["root-file"] },
    { label: "custom", total: 1, correct: 0, leaks: 0, names: ["x"] },
  ]);
});
