"""월보고: 대시보드의 수치를 그달 기준으로 모아 노트 한 장으로 만들고 보관함에 넣어요.

- 본문은 읽지 않아요. scan()이 모은 날짜, 폴더, 태그만 써요.
- 이 명령만 보관함에 파일을 써요. 다른 노트는 건드리지 않고, 보고서 폴더는 규칙의 exclude 에 있어야 해요
  (보고서가 다음 통계에 노트로 세어지지 않게).
- 폴더 이름과 실제 숫자가 들어 있으니 보관함 밖이나 저장소에 저장하지 않아요. frontmatter 에 export: false 를 넣어요.
- 사용자가 적은 답은 지우지 않아요. 새로 쓸 때도 표시(START~END) 안쪽만 바꿔요.
  달이 끝나기 전에 만든 보고서는 다시 돌리면 새로 쓰고, 확정된 보고서는 rewrite 를 줄 때만 새로 써요.
"""

from __future__ import annotations

import os
from collections import Counter
from datetime import date, timedelta
from itertools import combinations
from pathlib import Path

from .levels import Level
from .scan import NoteRecord, build_note_index, build_stats, note_areas, top_folder
from .weekly import MONTH_LOOKBACK, _in, _longest_streak, _prev_month_start, month_bounds

TOP = 3
ROWS = 20  # 표 하나에 보여 줄 최대 줄 수 (통계의 태그 수와 같아요)
PAIRS = 10
TREND_MONTHS = 6
BAR = 12  # 가장 긴 막대의 칸 수
WEEKDAYS = "월화수목금토일"
# 문서 종류나 영역을 나타내는 태그. 거의 모든 노트에 붙어 있어서 '주제'와 섞지 않고 따로 보여 줘요.
STRUCTURAL_TAGS = ("journal/", "system/", "area/")

START_PARTIAL = "%% vault-agent:start 진행 중 %%"
START_FINAL = "%% vault-agent:start 확정 %%"
END = "%% vault-agent:end %%"


LEVELS = (Level.PRIVATE, Level.SUMMARY, Level.PUBLIC)
LEVEL_LABEL = ("비공개", "요약만", "공개 후보")
BASIS = (
    ("확인 필요", lambda r: r.decision.needs_review),
    ("더 엄격하게 둔 노트", lambda r: r.decision.conflict),
    ("폴더 규칙만으로 분류", lambda r: r.decision.basis == "folder"),
    ("frontmatter 없음", lambda r: not r.has_frontmatter),
)


def _levels(records: list[NoteRecord]) -> list[int]:
    return [sum(r.decision.level is lvl for r in records) for lvl in LEVELS]


def previous_month(today: date) -> date:
    return _prev_month_start(today.replace(day=1))


def note_name(month: date) -> str:
    return f"{month:%Y-%m} 월간 보고.md"


def _topics(records: list[NoteRecord], private_tags: set[str], structural: bool = False) -> Counter:
    """비공개 노트와 비공개 태그는 다른 통계와 똑같이 빼요."""
    return Counter(
        t
        for r in records
        if r.decision.level is not Level.PRIVATE
        for t in r.tags
        if t not in private_tags and t.startswith(STRUCTURAL_TAGS) is structural
    )


def _place(rel_path: str) -> str:
    """'02-Notes/개발/a.md' → '02-Notes/개발'. 두 단계까지만 봐요."""
    return "/".join(rel_path.split("/")[:-1][:2]) or "(루트)"


def _ranked(counts: Counter, n: int = TOP) -> list[tuple[str, int]]:
    return sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:n]


def _weeks(records: list[NoteRecord], start: date, through: date) -> list[tuple[date, date, int, int]]:
    """그달에 걸친 주(월요일 시작)별 노트 수와 기록한 날. 다른 달에 속한 날은 빼요."""
    out = []
    d = start
    while d <= through:
        last = min(d + timedelta(days=6 - d.weekday()), through)
        week = _in(records, d, last)
        out.append((d, last, len(week), len({r.day for r in week})))
        d = last + timedelta(days=1)
    return out


def _pairs(records: list[NoteRecord], private_tags: set[str]) -> Counter:
    pairs: Counter = Counter()
    for r in records:
        pairs.update(combinations(sorted(_topics([r], private_tags)), 2))
    return Counter({p: n for p, n in pairs.items() if n >= 2})


def build_report(
    records: list[NoteRecord],
    month: date,
    today: date,
    private_tags: set[str] = frozenset(),
    interests: dict[str, set[str]] | None = None,
) -> dict[str, object]:
    """달이 안 끝났으면 오늘까지만 세고, 지난달도 같은 날짜까지만 비교해요."""
    start, end = month_bounds(month)
    if today < start:
        raise ValueError("아직 시작하지 않은 달이에요.")
    through = min(end, today)
    final = today > end
    prev_start = _prev_month_start(start)
    prev_end = start - timedelta(days=1)
    if not final:
        prev_end = min(prev_end, prev_start + timedelta(days=through.day - 1))

    now = _in(records, start, through)
    prev = _in(records, prev_start, prev_end)
    before = _in(records, _prev_month_start(start, MONTH_LOOKBACK), start - timedelta(days=1))
    days = {r.day for r in now}
    topics, prev_topics = _topics(now, private_tags), _topics(prev, private_tags)
    before_topics = _topics(before, private_tags)
    places, prev_places = (Counter(_place(r.rel_path) for r in part) for part in (now, prev))
    areas, prev_areas = (Counter(a for r in part for a in note_areas(r, interests or {}, private_tags)) for part in (now, prev))
    weekdays, prev_weekdays = (Counter(date.fromisoformat(r.day).weekday() for r in part) for part in (now, prev))
    trend = [_prev_month_start(start, n) for n in range(TREND_MONTHS - 1, 0, -1)]
    months = [(m, _in(records, *month_bounds(m))) for m in trend] + [(start, now)]
    per_day = Counter(r.day for r in now)
    kinds, prev_kinds = (_topics(part, private_tags, structural=True) for part in (now, prev))
    drops = Counter({t: n - topics[t] for t, n in prev_topics.items() if n - topics[t] >= 2})
    return {
        "month": start,
        "through": through,
        "final": final,
        "span": (start, through),
        "prevSpan": (prev_start, prev_end),
        "notes": len(now),
        "prevNotes": len(prev),
        "days": len(days),
        "prevDays": len({r.day for r in prev}),
        "spanDays": through.day,
        "streak": _longest_streak(days),
        "months": [(m, len(part), len({r.day for r in part})) for m, part in months],
        "prevStreak": _longest_streak({r.day for r in prev}),
        "weeks": _weeks(now, start, through),
        "daily": [(d, per_day[d.isoformat()]) for d in (start + timedelta(days=i) for i in range(end.day))],
        "weekdays": [(weekdays[i], prev_weekdays[i]) for i in range(7)],
        "places": [(p, n, prev_places[p]) for p, n in _ranked(places, ROWS)],
        "topics": [(t, n, prev_topics[t]) for t, n in _ranked(topics, ROWS)],
        "topicMonths": [(t, [_topics(part, private_tags)[t] for _, part in months]) for t, _ in _ranked(topics, ROWS)],
        "kinds": [(t, n, prev_kinds[t]) for t, n in _ranked(kinds, ROWS)],
        "pairs": _ranked(_pairs(now, private_tags), PAIRS),
        "areas": [(a, n, prev_areas[a]) for a, n in _ranked(areas, ROWS)],
        "hasInterests": bool(interests),
        "levels": _levels(now),
        "prevLevels": _levels(prev),
        "basis": [(label, sum(map(test, now)), sum(map(test, prev))) for label, test in BASIS],
        # 아래는 그달이 아니라 보고서를 만든 날의 보관함 전체예요.
        "today": today,
        "vault": {
            "total": len(records),
            "levels": _levels(records),
            "folders": [
                (f, *_levels([r for r in records if top_folder(r.rel_path) == f]))
                for f, _ in _ranked(Counter(top_folder(r.rel_path) for r in records), ROWS)
            ],
        },
        # HTML에만 쓰는 것: 대시보드와 같은 전체 통계, 그달 노트 목록, 손볼 노트 목록(경로가 들어 있어요)
        "stats": build_stats(records, "local", private_tags, interests),
        "noteList": build_note_index(now, interests, private_tags),
        "fixList": [n for n in build_note_index(records, interests, private_tags) if n["review"] == "needs_review" or not n["hasFrontmatter"]],
        "newTopics": [t for t, _ in _ranked(Counter({t: n for t, n in topics.items() if t not in before_topics}))],
        "fewerTopics": [(t, prev_topics[t], topics[t]) for t, _ in _ranked(drops)],
    }


def _name(tag: str) -> str:
    """'topic/performance' → 'performance'. '#'을 붙이면 보고서에 진짜 태그가 생겨서 이름만 적어요."""
    return tag.rsplit("/", 1)[-1]


def _diff(now: int, prev: int, unit: str, final: bool) -> str:
    base = "지난달" if final else "지난달 이맘때"
    if now == prev:
        return f"{base}와 같아요" if not final else f"{base}과 같아요"
    return f"{base}보다 {abs(now - prev)}{unit} {'많아요' if now > prev else '적어요'}"


def question(r: dict[str, object]) -> str:
    """답을 한 줄 적을 질문 하나. 가장 많이 쓴 곳에서 골라요."""
    if not r["notes"]:
        return "이번 달은 기록이 없었어요. 다음 달에 한 줄이라도 남기고 싶은 일이 있나요?"
    place, n, _ = r["places"][0]
    return f"'{_name(place)}'에 가장 많이 썼어요({n}개). 이번 달에 가장 큰 진전은 무엇이었나요?"


def _bar(n: int, top: int) -> str:
    return "█" * max(1, round(n / top * BAR)) if n else ""


def _grid(title: str, head: list[str], rows: list[tuple]) -> list[str]:
    """막대 없이 숫자만 있는 표."""
    return [
        "",
        f"## {title}",
        "",
        "| " + " | ".join(head) + " |",
        "| --- |" + " ---: |" * (len(head) - 1),
        *("| " + " | ".join([str(row[0]).replace("|", "\\|"), *map(str, row[1:])]) + " |" for row in rows),
    ]


def _table(title: str, head: tuple[str, ...], rows: list[tuple]) -> list[str]:
    """rows: (이름, 이번 수, 지난 수...). 마지막 칸에 이번 수만큼 막대를 그려요."""
    top = max((row[1] for row in rows), default=0)
    if not top:
        return []
    cells = [[str(row[0]).replace("|", "\\|"), *map(str, row[1:]), _bar(row[1], top)] for row in rows]
    return [
        "",
        f"## {title}",
        "",
        "| " + " | ".join((*head, "")) + " |",
        "| --- |" + " ---: |" * (len(head) - 1) + " --- |",
        *("| " + " | ".join(c) + " |" for c in cells),
    ]


def render_block(r: dict[str, object]) -> str:
    final, through = r["final"], r["through"]
    now = f"{r['month'].month}월"
    prev = f"{_prev_month_start(r['month']).month}월"
    lines = [START_FINAL if final else START_PARTIAL]
    if not final:
        prev += " 이맘때"
        lines += [f"> {through.month}월 {through.day}일까지의 중간 결과예요. 달이 끝난 뒤 다시 돌리면 새로 써요.", ""]
    lines += [
        "## 한눈에 보기",
        f"- {r['spanDays']}일 중 {r['days']}일 기록했어요. {_diff(r['days'], r['prevDays'], '일', final)}.",
        f"- 노트는 {r['notes']}개예요. {_diff(r['notes'], r['prevNotes'], '개', final)}.",
    ]
    if r["days"]:
        lines += [
            f"- 가장 길게는 {r['streak']}일 이어서 썼어요({prev} {r['prevStreak']}일).",
            f"- 기록한 날에는 하루 평균 {r['notes'] / r['days']:.1f}개를 썼어요.",
        ]
    if "html" in r:
        # 자세한 수치는 HTML에 있으니 노트에는 요약과 답할 칸만 남겨요.
        if r.get("github"):
            pr, commit = (sum(row[i] for row in r["github"]) for i in (1, 3))
            lines.append(f"- GitHub에서 PR {pr}개를 merge했고, 커밋은 {commit}개예요.")
        lines += ["", f"[그래프로 보기](<{r['html']}>)", "", "## 한 줄 질문", question(r), END]
        return "\n".join(lines)
    if "github" in r:
        rows = r["github"]
        pr, prev_pr, commit, prev_commit = (sum(row[i] for row in rows) for i in range(1, 5))
        lines += _grid(
            "개발 (GitHub)",
            ["저장소", f"PR {now}", f"PR {prev}", f"커밋 {now}", f"커밋 {prev}"],
            [*rows, ("전체", pr, prev_pr, commit, prev_commit)],
        )
        lines += ["", "PR은 merge된 것만, 커밋은 기본 브랜치에 들어간 것(merge 커밋 포함)을 세요."]
    lines += _table("월별 흐름", ("달", "노트", "기록한 날"), [(f"{m:%Y-%m}", n, d) for m, n, d in r["months"]])
    lines += _table(
        "주별 흐름",
        ("주", "노트", "기록한 날"),
        [(f"{a.month}/{a.day}" + (f"~{b.month}/{b.day}" if b > a else ""), n, d) for a, b, n, d in r["weeks"]],
    )
    lines += _table("요일별", ("요일", now, prev), [(w, *n) for w, n in zip(WEEKDAYS, r["weekdays"])])
    lines += _table("많이 쓴 곳", ("폴더", now, prev), r["places"])
    if r["hasInterests"]:
        lines += _table("관심 분야", ("분야", now, prev), r["areas"])
    lines += _table("주제", ("태그", now, prev), [(_name(t), n, p) for t, n, p in r["topics"]])
    notes = []
    if r["newTopics"]:
        notes.append(f"- 최근 {MONTH_LOOKBACK}달에 없다가 나온 태그: " + ", ".join(_name(t) for t in r["newTopics"]))
    if r["fewerTopics"]:
        notes.append("- 줄어든 태그: " + ", ".join(f"{_name(t)} {p}개 → {n}개" for t, p, n in r["fewerTopics"]))
    if r["pairs"]:
        notes.append("- 함께 나온 태그: " + ", ".join(f"{_name(a)} + {_name(b)} {n}개" for (a, b), n in r["pairs"]))
    if notes:
        lines += ["", *notes]
    if r["topicMonths"]:
        lines += _grid("주제 흐름", ["태그", *(f"{m.month}월" for m, *_ in r["months"])], [(_name(t), *n) for t, n in r["topicMonths"]])
    lines += _table("영역과 기록 종류", ("태그", now, prev), r["kinds"])
    lines += _table("공개 단계", ("단계", now, prev), list(zip(LEVEL_LABEL, r["levels"], r["prevLevels"])))
    lines += _table("분류 상태", ("상태", now, prev), r["basis"])
    v = r["vault"]
    lines += _grid(
        f"보관함 전체 ({r['today'].month}월 {r['today'].day}일 기준)",
        ["폴더", *LEVEL_LABEL, "합계"],
        [*((f, *n, sum(n)) for f, *n in v["folders"]), ("전체", *v["levels"], v["total"])],
    )
    lines += ["", "## 한 줄 질문", question(r), END]
    return "\n".join(lines)


def render_note(r: dict[str, object]) -> str:
    m = r["month"]
    return (
        "---\ntype: Personal\nstatus: active\ntags:\n  - area/life\nexport: false\nsource: vault-agent\n---\n\n"
        f"# {m.year}년 {m.month}월 보고\n\n{render_block(r)}\n\n답: \n"
    )


def needs_write(path: Path, rewrite: bool = False) -> bool:
    """이미 확정된 보고서면 False. 매일 도는 자동 실행이 GitHub를 괜히 부르지 않게 해요."""
    return rewrite or not path.exists() or START_PARTIAL in path.read_text(encoding="utf-8")


def write_note(path: Path, r: dict[str, object], rewrite: bool = False) -> str:
    """결과: created / updated / kept. 표시가 없는 파일은 늘 그대로 두고, 확정된 보고서는 rewrite 때만 새로 써요."""
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("x", encoding="utf-8") as f:
            f.write(render_note(r))
        return "created"
    text = path.read_text(encoding="utf-8")
    marker = START_FINAL if rewrite and START_FINAL in text else START_PARTIAL
    head, start, rest = text.partition(marker)
    _, end, tail = rest.partition(END)
    if not start or not end:
        return "kept"
    new = head + render_block(r) + tail
    if new == text:
        return "kept"
    # 쓰다가 멈춰도 사용자가 적은 답이 사라지지 않게 옆에 쓰고 바꿔 끼워요.
    tmp = path.with_name(f".{path.name}.tmp")
    tmp.write_text(new, encoding="utf-8")
    os.replace(tmp, path)
    return "updated"
