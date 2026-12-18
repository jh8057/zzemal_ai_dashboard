/**
 * 태그 관계 지도 배치. 많이 나온 태그를 타원 위에 고르게 놓고, 함께 나온 쌍을 선으로 이어요.
 * 무작위나 물리 시뮬레이션 없이 늘 같은 자리에 놓아서 서버와 브라우저 그림이 같아요.
 */
export type TagCount = { tag: string; count: number };
export type TagLink = { a: string; b: string; count: number };
export type MapNode = TagCount & { x: number; y: number; r: number; degree: number };
export type MapEdge = TagLink & { weight: number };
export type TagMap = { nodes: MapNode[]; edges: MapEdge[]; hub: MapNode | null; top: TagLink | null };

export const MAP_LIMIT = 10;
const R_MIN = 0.018;
const R_MAX = 0.045;

/** 0~1 좌표. x는 가로 비율, y는 세로 비율이에요. */
export function layoutTagMap(tags: TagCount[], links: TagLink[], limit = MAP_LIMIT): TagMap {
  const picked = pickTags(tags, links, limit);
  const names = new Set(picked.map((t) => t.tag));
  const edgesRaw = links.filter((l) => names.has(l.a) && names.has(l.b));
  const maxLink = Math.max(1, ...edgesRaw.map((l) => l.count));
  const maxTag = Math.max(1, ...picked.map((t) => t.count));
  const degree = new Map<string, number>();
  for (const l of edgesRaw) {
    degree.set(l.a, (degree.get(l.a) ?? 0) + 1);
    degree.set(l.b, (degree.get(l.b) ?? 0) + 1);
  }
  const n = picked.length;
  const nodes = picked.map((t, i) => {
    // 맨 위(12시)에서 시작해 시계 방향으로 놓아요. 한 개뿐이면 가운데.
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, n);
    const x = n === 1 ? 0.5 : 0.5 + 0.38 * Math.cos(angle);
    const y = n === 1 ? 0.5 : 0.5 + 0.36 * Math.sin(angle);
    const r = R_MIN + (R_MAX - R_MIN) * Math.sqrt(t.count / maxTag);
    return { ...t, x: round(x), y: round(y), r: round(r), degree: degree.get(t.tag) ?? 0 };
  });
  const edges = edgesRaw.map((l) => ({ ...l, weight: round(l.count / maxLink) }));
  const hub = nodes.reduce<MapNode | null>(
    (best, nd) => (!best || nd.degree > best.degree || (nd.degree === best.degree && nd.count > best.count) ? nd : best),
    null,
  );
  return { nodes, edges, hub: hub && hub.degree > 0 ? hub : null, top: edgesRaw[0] ?? null };
}

/**
 * 그릴 태그 고르기. 다른 태그와 함께 나온 태그를 먼저(많이 나온 순) 넣고, 자리가 남으면 나머지 많이 나온 태그로 채워요.
 * 많이 나왔지만 혼자 쓰인 태그가 상위를 차지해 선이 하나도 없는 지도가 되는 걸 막아요. 그리는 순서는 노트 수 순이에요.
 */
export function pickTags(tags: TagCount[], links: TagLink[], limit = MAP_LIMIT): TagCount[] {
  const known = new Set(tags.map((t) => t.tag));
  const linked = new Set<string>();
  for (const l of links) {
    if (known.has(l.a) && known.has(l.b)) {
      linked.add(l.a);
      linked.add(l.b);
    }
  }
  const first = tags.filter((t) => linked.has(t.tag)).slice(0, limit);
  const rest = tags.filter((t) => !linked.has(t.tag)).slice(0, Math.max(0, limit - first.length));
  const chosen = new Set([...first, ...rest].map((t) => t.tag));
  return tags.filter((t) => chosen.has(t.tag));
}

/** 태그 하나와 함께 나온 태그들, 많이 나온 순 */
export function neighbors(edges: TagLink[], tag: string): { tag: string; count: number }[] {
  return edges
    .filter((e) => e.a === tag || e.b === tag)
    .map((e) => ({ tag: e.a === tag ? e.b : e.a, count: e.count }))
    .sort((p, q) => q.count - p.count || p.tag.localeCompare(q.tag));
}

const round = (v: number) => Math.round(v * 1000) / 1000;
