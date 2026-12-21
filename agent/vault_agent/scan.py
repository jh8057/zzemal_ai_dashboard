"""보관함을 훑어 통계만 만들어요. 본문은 읽지 않고 경로, 파일 이름, frontmatter만 써요."""

from __future__ import annotations

import re
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from .frontmatter import read_frontmatter
from .levels import Level
from .rules import Decision, Rules

DATE_IN_NAME = re.compile(r"(20\d{2})-(\d{2})-(\d{2})")


@dataclass
class NoteRecord:
    rel_path: str
    decision: Decision
    month: str | None
    has_frontmatter: bool
    mood: str | None = None
    tags: tuple[str, ...] = ()
    # YYYY-MM-DD, 파일 이름이나 frontmatter date/created 에서 (주간 회고용)
    day: str | None = None


# 태그 지도에 올리는 조건: 비공개가 아닌 노트의 태그만, 최소 이만큼 나온 태그만 (드문 태그는 사람을 특정할 수 있어요)
TAG_MIN_COUNT = 2
TAG_TOP = 20
# 관심 분야 규칙의 어느 태그에도 안 걸린(태그는 있는) 노트
OTHER_AREA = "기타"
AREA_TAGS_SHOWN = 5


def note_areas(rec: "NoteRecord", interests: dict[str, set[str]], private_tags: set[str] = frozenset()) -> list[str]:
    """노트가 속한 관심 분야. 비공개 노트와 태그 없는 노트는 빈 목록, 규칙에 안 걸리면 '기타'예요."""
    if not interests or rec.decision.level is Level.PRIVATE:
        return []
    usable = {t for t in rec.tags if t not in private_tags}
    if not usable:
        return []
    return [area for area, tags in interests.items() if tags & usable] or [OTHER_AREA]


def build_interests(
    records: list["NoteRecord"], interests: dict[str, set[str]], private_tags: set[str] = frozenset()
) -> dict[str, object]:
    """관심 분야별 노트 수와 달별 흐름. 규칙(interests)이 없으면 아무것도 내보내지 않아요.

    한 노트가 여러 분야에 걸리면 각 분야에 하나씩 세요. 노트 수가 적은 분야와 드문 태그는 빼요.
    """
    if not interests:
        return {}
    counts: Counter = Counter()
    per_month: dict[str, Counter] = defaultdict(Counter)
    tag_counts: dict[str, Counter] = defaultdict(Counter)
    tagged = 0
    for r in records:
        areas = note_areas(r, interests, private_tags)
        if not areas:
            continue
        tagged += 1
        usable = {t for t in r.tags if t not in private_tags}
        for area in areas:
            counts[area] += 1
            if r.month:
                per_month[r.month][area] += 1
            for t in usable & interests.get(area, set()):
                tag_counts[area][t] += 1
    # 규칙에 "기타" 분야가 있으면 규칙 밖 노트와 한 칸으로 합쳐요(이름이 두 번 나오지 않게).
    order = [a for a in dict.fromkeys([*interests, OTHER_AREA]) if counts[a] >= TAG_MIN_COUNT]
    # 많이 나온 순, 기타는 맨 끝
    order.sort(key=lambda a: (a == OTHER_AREA, -counts[a]))
    return {
        "interests": {
            "tagged": tagged,
            "areas": [
                {
                    "area": a,
                    "count": counts[a],
                    "tags": [
                        {"tag": t, "count": n}
                        # 같은 수면 이름 순: 집합 순서(실행마다 달라요)에 기대지 않아요.
                        for t, n in sorted(tag_counts[a].items(), key=lambda kv: (-kv[1], kv[0]))[:AREA_TAGS_SHOWN]
                        if n >= TAG_MIN_COUNT
                    ],
                }
                for a in order
            ],
            "byMonth": [{"month": m, "counts": {a: per_month[m][a] for a in order}} for m in sorted(per_month)],
        }
    }


def note_tags(fm: dict[str, object]) -> tuple[str, ...]:
    raw = fm.get("tags")
    if isinstance(raw, str):
        raw = [raw]
    if not isinstance(raw, list):
        return ()
    return tuple(sorted({str(t).strip().lower() for t in raw if str(t).strip()}))


def iter_notes(vault: Path, rules: Rules):
    for path in sorted(vault.rglob("*.md")):
        # 집계와 규칙 비교는 NFC 이름으로 해요 (macOS는 한글 파일 이름을 NFD로 줄 수 있어요).
        rel = unicodedata.normalize("NFC", path.relative_to(vault).as_posix())
        if rules.is_excluded(rel):
            continue
        yield path, rel


def note_day(rel_path: str, fm: dict[str, object]) -> str | None:
    m = DATE_IN_NAME.search(Path(rel_path).name)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
    for key in ("date", "created"):
        value = fm.get(key)
        if isinstance(value, str):
            m = DATE_IN_NAME.search(value)
            if m:
                return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
    return None


def note_month(rel_path: str, fm: dict[str, object]) -> str | None:
    day = note_day(rel_path, fm)
    return day[:7] if day else None


def scan(vault: Path, rules: Rules, classifier=None) -> list[NoteRecord]:
    """classifier를 주면 규칙에 안 걸린 노트만 로컬 모델로 다시 분류해요 (llm.refine)."""
    records = []
    for path, rel in iter_notes(vault, rules):
        fm = read_frontmatter(path)
        decision = rules.classify(rel, fm)
        if classifier is not None:
            from .llm import refine

            decision = refine(path, decision, classifier)
        mood = fm.get("mood")
        mood = mood.strip() if isinstance(mood, str) and mood.strip() else None
        day = note_day(rel, fm)
        records.append(
            NoteRecord(rel, decision, day[:7] if day else None, bool(fm), mood=mood, tags=note_tags(fm), day=day)
        )
    return records


def top_folder(rel_path: str) -> str:
    parts = rel_path.split("/")
    return parts[0] if len(parts) > 1 else "(루트)"


# 감정 흐름: frontmatter mood 값만 써요(본문은 안 봐요). 하루 단위가 아니라 월별 개수로만 내보내고,
# 전체에서 두 번 미만 나온 mood 값은 빼요.
MOOD_MIN_COUNT = 2


def build_mood_flow(records: list[NoteRecord]) -> dict[str, list]:
    with_mood = [r for r in records if r.mood and r.month]
    totals = Counter(r.mood for r in with_mood)
    moods = [m for m, n in totals.most_common() if n >= MOOD_MIN_COUNT]
    keep = set(moods)
    per_month: dict[str, Counter] = defaultdict(Counter)
    for r in with_mood:
        if r.mood in keep:
            per_month[r.month][r.mood] += 1
    return {
        "moods": moods,
        "moodByMonth": [
            {"month": m, "counts": {mood: per_month[m].get(mood, 0) for mood in moods}}
            for m in sorted(per_month)
        ],
    }


def build_weekday_flow(records: list[NoteRecord], moods: list[str]) -> list[dict[str, object]]:
    """달마다 요일별(월=0 ... 일=6) 노트 수와 기분 개수. 날짜 자체는 내보내지 않고 달 단위로만 묶어요.

    대시보드 기간 필터가 달 단위라서 달별로 나눠 두고, 화면에서 고른 기간만 더해요.
    기분은 build_mood_flow 가 고른 값(두 번 이상 나온 것)만 세요.
    """
    keep = set(moods)
    notes: dict[str, list[int]] = {}
    mood_counts: dict[str, dict[str, list[int]]] = {}
    for r in records:
        if not r.day:
            continue
        try:
            d = date.fromisoformat(r.day)
        except ValueError:
            continue
        month = r.day[:7]
        wd = d.weekday()
        notes.setdefault(month, [0] * 7)[wd] += 1
        if r.mood in keep:
            mood_counts.setdefault(month, {m: [0] * 7 for m in moods})[r.mood][wd] += 1
    return [
        {"month": m, "notes": notes[m], "moods": mood_counts.get(m, {mood: [0] * 7 for mood in moods})}
        for m in sorted(notes)
    ]


def build_week_flow(records: list[NoteRecord], moods: list[str]) -> list[dict[str, object]]:
    """주별 기록 빈도와 기분. 첫 주부터 마지막 주까지 빈 주도 0으로 채워요(쉰 주가 보이게).

    주는 월요일 시작(ISO)이에요. 대시보드 기간 필터는 기간과 하루라도 겹치는 주를 보여 줘요.
    기분은 build_mood_flow 가 고른 값(두 번 이상 나온 것)만 세요.
    """
    days = [date.fromisoformat(r.day) for r in records if r.day]
    if not days:
        return []
    keep = set(moods)
    notes: Counter = Counter()
    written: dict[date, set] = defaultdict(set)
    mood_counts: dict[date, Counter] = defaultdict(Counter)
    for r in records:
        if not r.day:
            continue
        d = date.fromisoformat(r.day)
        monday = d - timedelta(days=d.weekday())
        notes[monday] += 1
        written[monday].add(d)
        if r.mood in keep:
            mood_counts[monday][r.mood] += 1
    first = min(days)
    monday = first - timedelta(days=first.weekday())
    last = max(days)
    out = []
    while monday <= last:
        y, w, _ = monday.isocalendar()
        out.append(
            {
                "week": f"{y}-W{w:02d}",
                "from": monday.isoformat(),
                "count": notes.get(monday, 0),
                "days": len(written.get(monday, ())),
                "moods": {m: mood_counts[monday].get(m, 0) for m in moods},
            }
        )
        monday += timedelta(days=7)
    return out


def build_tag_map(records: list[NoteRecord], private_tags: set[str] = frozenset()) -> dict[str, list]:
    """비공개가 아닌 노트의 태그 빈도, 함께 나온 태그 쌍, 달별 태그 수. 비공개 태그와 드문 태그는 빼요."""
    public = [r for r in records if r.decision.level is not Level.PRIVATE]
    usable = [[t for t in r.tags if t not in private_tags] for r in public]
    counts = Counter(t for tags in usable for t in tags)
    top = [t for t, n in counts.most_common() if n >= TAG_MIN_COUNT][:TAG_TOP]
    keep = set(top)
    pairs: Counter = Counter()
    for tags in usable:
        kept = sorted(t for t in tags if t in keep)
        for i, a in enumerate(kept):
            for b in kept[i + 1 :]:
                pairs[(a, b)] += 1
    # 주제 흐름: 위에서 고른 태그만 달별로 세요. 날짜는 달 단위까지만 나가요.
    per_month: dict[str, Counter] = defaultdict(Counter)
    for r, tags in zip(public, usable):
        if r.month:
            for t in set(tags) & keep:
                per_month[r.month][t] += 1
    return {
        "tags": [{"tag": t, "count": counts[t]} for t in top],
        "tagsByMonth": [
            {"month": m, "counts": {t: per_month[m][t] for t in top}} for m in sorted(per_month)
        ],
        "tagLinks": [
            {"a": a, "b": b, "count": n} for (a, b), n in pairs.most_common() if n >= TAG_MIN_COUNT
        ],
    }


def build_stats(
    records: list[NoteRecord],
    source: str,
    private_tags: set[str] = frozenset(),
    interests: dict[str, set[str]] | None = None,
) -> dict[str, object]:
    """웹으로 나가는 유일한 데이터예요. 경로는 최상위 폴더 이름까지만 담아요."""
    by_level = Counter(r.decision.level.label for r in records)
    folders: dict[str, Counter] = defaultdict(Counter)
    for r in records:
        folders[top_folder(r.rel_path)][r.decision.level.label] += 1
    months = Counter(r.month for r in records if r.month)
    return {
        "source": source,
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "total": len(records),
        "byLevel": {lvl.label: by_level.get(lvl.label, 0) for lvl in Level},
        "byFolder": [
            {"folder": name, "total": sum(c.values()), **{lvl.label: c.get(lvl.label, 0) for lvl in Level}}
            for name, c in sorted(folders.items())
        ],
        "byMonth": [{"month": m, "count": months[m]} for m in sorted(months)],
        "needsReview": sum(1 for r in records if r.decision.needs_review),
        "conflicts": sum(1 for r in records if r.decision.conflict),
        "missingFrontmatter": sum(1 for r in records if not r.has_frontmatter),
        # frontmatter 신호 없이 폴더 규칙만으로 정해진 노트 수
        "folderOnly": sum(1 for r in records if r.decision.basis == "folder"),
        **(flow := build_mood_flow(records)),
        "byWeek": build_week_flow(records, flow["moods"]),
        "weekdayByMonth": build_weekday_flow(records, flow["moods"]),
        **build_tag_map(records, private_tags),
        **build_interests(records, interests or {}, private_tags),
    }


def build_review_list(records: list[NoteRecord]) -> list[dict[str, object]]:
    """사용자 확인용 목록이에요. 경로가 들어 있으니 로컬에만 저장하고 웹으로 보내지 않아요."""
    return [
        {
            "path": r.rel_path,
            "level": r.decision.level.label,
            "kind": "needs_review" if r.decision.needs_review else "conflict",
            "reasons": r.decision.reasons,
        }
        for r in records
        if r.decision.needs_review or r.decision.conflict
    ]


def build_note_index(
    records: list[NoteRecord],
    interests: dict[str, set[str]] | None = None,
    private_tags: set[str] = frozenset(),
) -> list[dict[str, object]]:
    """대시보드에서 숫자를 눌렀을 때 보여 줄 노트 목록이에요.

    경로가 들어 있으니 실제 보관함 결과는 private/ 에만 저장하고 웹으로 배포하지 않아요.
    본문·제목·요약은 담지 않고, 통계와 같은 재료(경로, 단계, 날짜, mood, 태그)만 담아요.
    """
    out = []
    for r in sorted(records, key=lambda r: (r.day or "", r.rel_path), reverse=True):
        review = "needs_review" if r.decision.needs_review else "conflict" if r.decision.conflict else None
        out.append(
            {
                "path": r.rel_path,
                "folder": top_folder(r.rel_path),
                "level": r.decision.level.label,
                "day": r.day,
                "month": r.month,
                "mood": r.mood,
                "tags": list(r.tags),
                "areas": note_areas(r, interests or {}, private_tags),
                "review": review,
                "hasFrontmatter": r.has_frontmatter,
            }
        )
    return out
