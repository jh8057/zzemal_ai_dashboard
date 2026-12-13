import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ACTION_LOG_MAX,
  actionKey,
  doneWithin,
  formatDoneAt,
  markDone,
  parseLog,
  splitActions,
  undoDone,
} from "../src/lib/action-log.ts";
import type { NextAction } from "../src/lib/actions.ts";

const a = (id: string, title = id): NextAction => ({ id, title, priority: "soon", why: "" });
const now = new Date("2026-12-13T03:00:00Z");

test("완료 표시와 취소", () => {
  let log = markDone([], a("x"), now);
  assert.equal(log.length, 1);
  assert.equal(log[0].doneAt, now.toISOString());
  assert.equal(markDone(log, a("x"), now), log, "두 번 눌러도 하나만");
  log = undoDone(log, a("x"));
  assert.deepEqual(log, []);
});

test("남은 일과 끝낸 일 나누기: 원래 순서 유지", () => {
  const actions = [a("1"), a("2"), a("3")];
  const log = markDone(markDone([], actions[2], now), actions[0], now);
  const { open, done } = splitActions(actions, log);
  assert.deepEqual(open.map((x) => x.id), ["2"]);
  assert.deepEqual(done.map((x) => x.id), ["1", "3"]);
});

test("숫자가 바뀐 같은 할 일은 다시 떠요", () => {
  const log = markDone([], a("review", "확인 필요 노트 2개 정리하기"), now);
  const { open } = splitActions([a("review", "확인 필요 노트 5개 정리하기")], log);
  assert.equal(open.length, 1);
});

test("기록은 최근 것만 남겨요", () => {
  let log = parseLog(null);
  for (let i = 0; i < ACTION_LOG_MAX + 5; i++) log = markDone(log, a(`a${i}`), now);
  assert.equal(log.length, ACTION_LOG_MAX);
  assert.equal(log[0].id, `a${ACTION_LOG_MAX + 4}`);
});

test("깨진 저장값은 버려요", () => {
  assert.deepEqual(parseLog("not json"), []);
  assert.deepEqual(parseLog('{"a":1}'), []);
  const ok = { key: actionKey(a("x")), id: "x", title: "x", doneAt: now.toISOString() };
  assert.deepEqual(parseLog(JSON.stringify([ok, { key: 1 }, { ...ok, doneAt: "어제" }])), [ok]);
});

test("최근 7일 완료 수", () => {
  const old = { key: "o", id: "o", title: "o", doneAt: "2026-12-01T00:00:00Z" };
  const log = [...markDone([], a("x"), now), old];
  assert.equal(doneWithin(log, now, 7), 1);
});

test("시각 표시", () => {
  assert.match(formatDoneAt(new Date(2026, 11, 13, 15, 5).toISOString()), /^12월 13일 오후 3:05$/);
  assert.match(formatDoneAt(new Date(2026, 11, 13, 0, 0).toISOString()), /오전 12:00$/);
});
