import assert from "node:assert/strict";
import { test } from "node:test";

import { layoutTagMap, neighbors } from "../src/lib/tagmap.ts";

const tags = [
  { tag: "dev", count: 30 },
  { tag: "ai", count: 20 },
  { tag: "rag", count: 8 },
  { tag: "web", count: 4 },
];
const links = [
  { a: "ai", b: "dev", count: 12 },
  { a: "dev", b: "rag", count: 6 },
  { a: "ai", b: "rag", count: 3 },
  { a: "dev", b: "gone", count: 9 },
];

test("고른 태그끼리의 선만 남기고 가장 많이 이어진 태그를 찾아요", () => {
  const m = layoutTagMap(tags, links);
  assert.equal(m.nodes.length, 4);
  assert.deepEqual(m.edges.map((e) => `${e.a}-${e.b}`), ["ai-dev", "dev-rag", "ai-rag"]);
  assert.equal(m.edges[0].weight, 1);
  assert.equal(m.hub?.tag, "dev");
  assert.equal(m.top?.count, 12);
  assert.equal(m.nodes.find((n) => n.tag === "web")?.degree, 0);
});

test("자리는 늘 같고 0~1 안이며, 많이 나온 태그가 더 커요", () => {
  const a = layoutTagMap(tags, links);
  const b = layoutTagMap(tags, links);
  assert.deepEqual(a, b);
  for (const n of a.nodes) {
    assert.ok(n.x - n.r >= 0 && n.x + n.r <= 1 && n.y >= 0 && n.y <= 1);
  }
  assert.equal(a.nodes[0].y < 0.5, true, "첫 태그는 위쪽");
  assert.ok(a.nodes[0].r > a.nodes[3].r);
});

test("이웃은 많이 나온 순, 선이 없으면 중심 태그도 없어요", () => {
  assert.deepEqual(neighbors(links, "rag"), [
    { tag: "dev", count: 6 },
    { tag: "ai", count: 3 },
  ]);
  assert.equal(layoutTagMap(tags, []).hub, null);
  assert.deepEqual(layoutTagMap([], []).nodes, []);
});

test("혼자 쓰인 태그가 상위를 차지해도 이어진 태그를 먼저 골라 선을 그려요", () => {
  const solo = Array.from({ length: 10 }, (_, i) => ({ tag: `solo${i}`, count: 50 - i }));
  const all = [...solo, { tag: "x", count: 5 }, { tag: "y", count: 4 }];
  const m = layoutTagMap(all, [{ a: "x", b: "y", count: 3 }]);
  assert.equal(m.nodes.length, 10);
  assert.deepEqual(m.edges.map((e) => `${e.a}-${e.b}`), ["x-y"]);
  // 그리는 순서는 노트 수 순 그대로
  assert.deepEqual(m.nodes.slice(-2).map((n) => n.tag), ["x", "y"]);
  assert.ok(!m.nodes.some((n) => n.tag === "solo9"));
});
