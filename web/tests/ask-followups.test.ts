import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_FOLLOW_UPS, suggestFollowUps } from "../src/lib/ask-followups.ts";

test("부른 도구에 맞춰 이어서 물을 질문을 최대 세 개 골라요", () => {
  const out = suggestFollowUps(["get_folders", "get_folders", "get_monthly_activity"]);
  assert.equal(out.length, MAX_FOLLOW_UPS);
  assert.equal(out[0], "방금 폴더들의 공개 비율을 비교해 줘");
  assert.equal(new Set(out).size, out.length);
});

test("이미 물은 질문은 빼고, 도구를 안 불렀으면 기본 질문을 줘요", () => {
  const asked = ["폴더별로 나누면 비공개가 가장 많은 곳은 어디야?"];
  assert.ok(!suggestFollowUps(["get_overview"], asked).includes(asked[0]));
  assert.ok(suggestFollowUps([]).length > 0);
  assert.ok(suggestFollowUps(["unknown_tool"]).length > 0);
});
