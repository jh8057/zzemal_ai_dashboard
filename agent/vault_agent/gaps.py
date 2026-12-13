"""frontmatter 빈칸 찾기: 분류와 회고가 더 정확해지도록, 속성이 빠졌거나 잘못 적힌 노트를 알려줘요.

- frontmatter만 읽어요(닫는 '---'에서 멈춤). 본문은 읽지 않아요.
- 노트 경로가 담긴 목록은 *.local.json 으로만 저장해요(커밋 제외). 터미널에는 종류별 개수와 최상위 폴더 이름만 찍어요.
- 고치는 건 사람이 해요. 이 명령은 파일을 바꾸지 않아요.
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from difflib import get_close_matches
from pathlib import Path

from .frontmatter import read_frontmatter
from .levels import Level
from .rules import Rules
from .scan import iter_notes, note_day, top_folder

KINDS = {
    "no_frontmatter": "frontmatter가 없어요",
    "no_type": "type이 없어요",
    "unknown_type": "규칙에 없는 type이에요(오타일 수 있어요)",
    "no_date": "같은 폴더 노트는 대부분 날짜가 있는데 이 노트만 없어요",
    "no_mood": "같은 폴더 노트는 대부분 mood가 있는데 이 노트만 없어요",
}


@dataclass
class Gap:
    path: str
    kinds: list[str] = field(default_factory=list)
    # 고칠 때 참고할 제안. 예: {"type": "Personal"}
    suggest: dict[str, str] = field(default_factory=dict)


def _types_for(level: Level, rules: Rules) -> list[str]:
    return sorted(t for t, lvl in rules.frontmatter_type.items() if lvl is level)


# 폴더 안 노트 중 이 비율 이상이 날짜·mood를 갖고 있으면, 없는 노트를 빈칸으로 봐요.
# 주제 노트처럼 원래 날짜가 없는 폴더까지 시끄럽게 알리지 않으려는 거예요.
MAJORITY = 0.7


def _parent(rel: str) -> str:
    return rel.rsplit("/", 1)[0] if "/" in rel else ""


def find_gaps(vault: Path, rules: Rules) -> list[Gap]:
    known = list(rules.frontmatter_type)
    notes = [(rel, read_frontmatter(path)) for path, rel in iter_notes(vault, rules)]
    per_dir: dict[str, Counter] = {}
    for rel, fm in notes:
        c = per_dir.setdefault(_parent(rel), Counter())
        c["total"] += 1
        c["dated"] += note_day(rel, fm) is not None
        c["mood"] += isinstance(fm.get("mood"), str) and bool(fm["mood"].strip())

    def usual(rel: str, key: str) -> bool:
        c = per_dir[_parent(rel)]
        return c["total"] >= 3 and c[key] / c["total"] >= MAJORITY

    gaps: list[Gap] = []
    for rel, fm in notes:
        gap = Gap(rel)
        folder_level = next((lvl for p, lvl, _ in rules.folders if rel.startswith(p)), None)

        if not fm:
            gap.kinds.append("no_frontmatter")
        raw_type = fm.get("type")
        types = [raw_type] if isinstance(raw_type, str) else [t for t in raw_type if isinstance(t, str)] if isinstance(raw_type, list) else []
        if not types:
            if fm:
                gap.kinds.append("no_type")
            # 폴더 단계와 같은 단계의 type을 제안해요. 없으면 제안하지 않아요.
            if folder_level is not None:
                options = _types_for(folder_level, rules)
                if len(options) == 1:
                    gap.suggest["type"] = options[0]
        else:
            unknown = [t for t in types if t not in rules.frontmatter_type]
            if unknown:
                gap.kinds.append("unknown_type")
                close = get_close_matches(unknown[0], known, n=1, cutoff=0.6) or [
                    k for k in known if k.lower() == unknown[0].lower()
                ]
                if close:
                    gap.suggest["type"] = close[0]
        if note_day(rel, fm) is None and usual(rel, "dated"):
            gap.kinds.append("no_date")
        if not (isinstance(fm.get("mood"), str) and fm["mood"].strip()) and usual(rel, "mood"):
            gap.kinds.append("no_mood")
        if gap.kinds:
            gaps.append(gap)
    return gaps


def summarize_gaps(gaps: list[Gap]) -> dict[str, object]:
    """터미널용: 종류별 개수와, 종류별로 많이 나온 최상위 폴더. 경로는 넣지 않아요."""
    by_kind = Counter(k for g in gaps for k in g.kinds)
    folders: dict[str, Counter] = {}
    for g in gaps:
        for k in g.kinds:
            folders.setdefault(k, Counter())[top_folder(g.path)] += 1
    return {
        "notes": len(gaps),
        "byKind": {k: by_kind.get(k, 0) for k in KINDS},
        "topFolders": {k: [f for f, _ in c.most_common(3)] for k, c in folders.items()},
        "withSuggestion": sum(1 for g in gaps if g.suggest),
    }
