"use client";

import Link from "next/link";
import { useState } from "react";

import { notesHref } from "@/lib/notes";
import {
  layoutTagMap,
  neighbors,
  type TagCount,
  type TagLink,
} from "@/lib/tagmap";

/**
 * 태그 관계 지도: 많이 나온 태그를 원으로, 함께 나온 쌍을 선으로 이어요. 선이 굵을수록 자주 함께 나왔어요.
 * 태그에 마우스를 올리거나 Tab으로 고르면 이어진 태그만 진하게 보이고, 누르면 그 태그 노트 목록으로 가요.
 */
export default function TagMap({
  tags,
  links,
}: {
  tags: TagCount[];
  links: TagLink[];
}) {
  const [active, setActive] = useState<string | null>(null);
  const map = layoutTagMap(tags, links);
  if (links.length === 0) return null;
  // 지도에 그릴 선이 없어도(태그 목록 밖의 짝만 있을 때) 표는 남겨요.
  const drawable = map.nodes.length >= 2 && map.edges.length > 0;

  const pos = new Map(map.nodes.map((n) => [n.tag, n]));
  const near = active ? neighbors(map.edges, active) : [];
  const nearSet = new Set(near.map((n) => n.tag));
  const activeNode = active ? pos.get(active) : undefined;

  return (
    <section className="card" id="tag-map">
      <h2>태그 관계 지도</h2>
      <p className="takeaway">
        {!map.top && (
          <>
            가장 자주 함께 나온 짝은 <strong>#{links[0].a}</strong>와{" "}
            <strong>#{links[0].b}</strong>({links[0].count}번)예요.
          </>
        )}
        {map.top && (
          <>
            가장 자주 함께 나온 짝은 <strong>#{map.top.a}</strong>와{" "}
            <strong>#{map.top.b}</strong>({map.top.count}번)예요.
          </>
        )}
        {map.hub && (
          <>
            {" "}
            <strong>#{map.hub.tag}</strong> 태그가 다른 태그 {map.hub.degree}
            개와 이어져 가장 넓게 걸쳐 있어요.
          </>
        )}
      </p>

      {drawable && (
        <>
          <div
            className={`tm-plot${active ? " has-active" : ""}`}
            onMouseLeave={() => setActive(null)}
          >
            <svg
              className="tm-lines"
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              aria-hidden
            >
              {map.edges.map((e) => {
                const a = pos.get(e.a)!;
                const b = pos.get(e.b)!;
                const on =
                  active !== null && (e.a === active || e.b === active);
                return (
                  <line
                    key={`${e.a}-${e.b}`}
                    className={on ? "on" : undefined}
                    x1={a.x * 1000}
                    y1={a.y * 1000}
                    x2={b.x * 1000}
                    y2={b.y * 1000}
                    strokeWidth={1 + e.weight * 5}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
            </svg>
            {map.nodes.map((n) => {
              const state =
                active === n.tag ? " on" : nearSet.has(n.tag) ? " near" : "";
              return (
                <Link
                  key={n.tag}
                  href={notesHref({ tag: n.tag })}
                  className={`tm-node${state}`}
                  style={{ left: `${n.x * 100}%`, top: `${n.y * 100}%` }}
                  aria-label={`#${n.tag} 노트 ${n.count}개, 함께 나온 태그 ${n.degree}개 · 눌러서 노트 보기`}
                  onMouseEnter={() => setActive(n.tag)}
                  onFocus={() => setActive(n.tag)}
                  onBlur={() => setActive(null)}
                >
                  <span
                    className="tm-dot"
                    style={{
                      width: `${n.r * 2 * 100}cqw`,
                      height: `${n.r * 2 * 100}cqw`,
                    }}
                  />
                  <span className="tm-label">#{n.tag}</span>
                </Link>
              );
            })}
          </div>

          <p className="tm-info" aria-live="polite">
            {activeNode ? (
              <>
                <strong>#{activeNode.tag}</strong> 노트 {activeNode.count}개 ·
                함께 나온 태그{" "}
                {near.length
                  ? near.map((x) => `#${x.tag} ${x.count}번`).join(", ")
                  : "없음"}
              </>
            ) : (
              "태그에 마우스를 올리거나 Tab으로 고르면 함께 나온 태그가 보여요. 누르면 그 태그 노트 목록으로 가요."
            )}
          </p>
        </>
      )}
      <p className="note">
        비공개 노트의 태그와 두 번 미만 나온 태그·짝은 빼요. 지도에는 다른
        태그와 이어진 태그를 먼저 골라 {map.nodes.length}개까지 그리고, 표에는
        짝을 모두 보여요. 선이 굵을수록 자주 함께 나왔어요. 기간과 상관없이 전체
        기준이에요.
      </p>

      <details className="action-more">
        <summary>표로 보기</summary>
        <div className="wt-table-wrap" tabIndex={0} role="region" aria-label="태그 짝 표">
          <table className="wt-table">
            <thead>
              <tr>
                <th scope="col">태그 짝</th>
                <th scope="col">함께 나온 노트</th>
              </tr>
            </thead>
            <tbody>
              {links.map((e) => (
                <tr key={`${e.a}-${e.b}`}>
                  <th scope="row">
                    #{e.a} · #{e.b}
                  </th>
                  <td>{e.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
