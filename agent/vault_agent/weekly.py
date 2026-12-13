"""주간 회고: 이번 주에 얼마나, 어떤 기분으로, 어떤 주제로 썼는지를 숫자로만 모아요.

- 본문은 읽지 않아요. scan()이 이미 모은 날짜, 기분(mood), 태그, 분류 결과만 써요.
- 태그는 대시보드 태그 지도와 같은 규칙을 따라요: 비공개 노트와 비공개 태그는 빼요.
- 실제 보관함 결과는 private/weekly.local.json 에만 저장해요(커밋 제외).
"""

from __future__ import annotations

from collections import Counter
from datetime import date, datetime, timedelta, timezone

from .levels import Level
from .scan import NoteRecord

LOOKBACK_WEEKS = 4  # '새로 늘어난 주제'를 판단할 때 비교하는 지난 주 수
TOP = 5


def week_bounds(any_day: date) -> tuple[date, date]:
    """월요일~일요일."""
    start = any_day - timedelta(days=any_day.weekday())
    return start, start + timedelta(days=6)


def _in(records: list[NoteRecord], start: date, end: date) -> list[NoteRecord]:
    out = []
    for r in records:
        if not r.day:
            continue
        try:
            d = date.fromisoformat(r.day)
        except ValueError:
            continue
        if start <= d <= end:
            out.append(r)
    return out


def _tags(records: list[NoteRecord], private_tags: set[str]) -> Counter:
    return Counter(
        t for r in records if r.decision.level is not Level.PRIVATE for t in r.tags if t not in private_tags
    )


def build_weekly(records: list[NoteRecord], any_day: date, private_tags: set[str] = frozenset()) -> dict[str, object]:
    start, end = week_bounds(any_day)
    this = _in(records, start, end)
    prev = _in(records, start - timedelta(days=7), start - timedelta(days=1))
    before = _in(records, start - timedelta(days=7 * LOOKBACK_WEEKS), start - timedelta(days=1))

    moods_now = Counter(r.mood for r in this if r.mood)
    moods_prev = Counter(r.mood for r in prev if r.mood)
    tags_now = _tags(this, private_tags)
    tags_before = _tags(before, private_tags)
    iso = start.isocalendar()

    return {
        "week": f"{iso.year}-W{iso.week:02d}",
        "from": start.isoformat(),
        "to": end.isoformat(),
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "notes": len(this),
        "prevNotes": len(prev),
        "daysWritten": len({r.day for r in this}),
        # 월~일 중 기록한 날 (1) / 안 한 날 (0)
        "dayFlags": [int((start + timedelta(days=i)).isoformat() in {r.day for r in this}) for i in range(7)],
        "byLevel": {lvl.label: sum(1 for r in this if r.decision.level is lvl) for lvl in Level},
        "moods": [
            {"mood": m, "count": n, "prev": moods_prev.get(m, 0)}
            for m, n in sorted(moods_now.items(), key=lambda kv: (-kv[1], kv[0]))
        ],
        "topTags": [{"tag": t, "count": n} for t, n in sorted(tags_now.items(), key=lambda kv: (-kv[1], kv[0]))[:TOP]],
        # 지난 LOOKBACK_WEEKS주에는 없다가 이번 주에 나온 주제
        "newTags": sorted(t for t in tags_now if t not in tags_before)[:TOP],
    }


def describe(report: dict[str, object]) -> list[str]:
    """터미널과 대시보드에 쓰는 짧은 문장들."""
    notes, prev = report["notes"], report["prevNotes"]
    diff = notes - prev
    trend = "지난주와 같아요" if diff == 0 else f"지난주보다 {abs(diff)}개 {'많아요' if diff > 0 else '적어요'}"
    lines = [f"{report['from']}~{report['to']}: 노트 {notes}개, {report['daysWritten']}일 기록했어요. {trend}."]
    moods = report["moods"]
    if moods:
        top = moods[0]
        lines.append(f"가장 많이 적은 기분은 '{top['mood']}' {top['count']}번이에요(지난주 {top['prev']}번).")
    if report["newTags"]:
        lines.append("새로 나온 주제: " + ", ".join(f"#{t}" for t in report["newTags"]))
    return lines


# ---- 월간 회고 ----
MONTH_LOOKBACK = 3  # '새로 나온 주제'를 판단할 때 비교하는 지난 달 수


def month_bounds(any_day: date) -> tuple[date, date]:
    """그 달 1일~말일."""
    start = any_day.replace(day=1)
    nxt = (start + timedelta(days=32)).replace(day=1)
    return start, nxt - timedelta(days=1)


def _prev_month_start(start: date, n: int = 1) -> date:
    d = start
    for _ in range(n):
        d = (d - timedelta(days=1)).replace(day=1)
    return d


def _longest_streak(days: set[str]) -> int:
    best = run = 0
    prev: date | None = None
    for d in sorted(date.fromisoformat(x) for x in days):
        run = run + 1 if prev is not None and d - prev == timedelta(days=1) else 1
        best = max(best, run)
        prev = d
    return best


def build_monthly(records: list[NoteRecord], any_day: date, private_tags: set[str] = frozenset()) -> dict[str, object]:
    """이번 달 vs 지난달. 날짜 목록은 내보내지 않고 개수(기록한 날, 가장 길게 이어 쓴 날, 요일별 수)만 담아요."""
    start, end = month_bounds(any_day)
    prev_start = _prev_month_start(start)
    this = _in(records, start, end)
    prev = _in(records, prev_start, start - timedelta(days=1))
    before = _in(records, _prev_month_start(start, MONTH_LOOKBACK), start - timedelta(days=1))

    days_now = {r.day for r in this}
    moods_now = Counter(r.mood for r in this if r.mood)
    moods_prev = Counter(r.mood for r in prev if r.mood)
    tags_now = _tags(this, private_tags)
    tags_before = _tags(before, private_tags)
    weekdays = [0] * 7
    for r in this:
        weekdays[date.fromisoformat(r.day).weekday()] += 1

    return {
        "month": start.strftime("%Y-%m"),
        "from": start.isoformat(),
        "to": end.isoformat(),
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "notes": len(this),
        "prevNotes": len(prev),
        "daysWritten": len(days_now),
        "prevDaysWritten": len({r.day for r in prev}),
        "daysInMonth": end.day,
        "longestStreak": _longest_streak(days_now),
        "byWeekday": weekdays,
        "byLevel": {lvl.label: sum(1 for r in this if r.decision.level is lvl) for lvl in Level},
        "moods": [
            {"mood": m, "count": n, "prev": moods_prev.get(m, 0)}
            for m, n in sorted(moods_now.items(), key=lambda kv: (-kv[1], kv[0]))
        ],
        "topTags": [{"tag": t, "count": n} for t, n in sorted(tags_now.items(), key=lambda kv: (-kv[1], kv[0]))[:TOP]],
        # 지난 MONTH_LOOKBACK달에는 없다가 이번 달에 나온 주제
        "newTags": sorted(t for t in tags_now if t not in tags_before)[:TOP],
    }


def describe_monthly(report: dict[str, object]) -> list[str]:
    notes, prev = report["notes"], report["prevNotes"]
    diff = notes - prev
    trend = "지난달과 같아요" if diff == 0 else f"지난달보다 {abs(diff)}개 {'많아요' if diff > 0 else '적어요'}"
    lines = [
        f"{report['month']}: 노트 {notes}개, {report['daysInMonth']}일 중 {report['daysWritten']}일 기록했어요. {trend}.",
        f"가장 길게 이어 쓴 날은 {report['longestStreak']}일이에요.",
    ]
    if report["moods"]:
        top = report["moods"][0]
        lines.append(f"가장 많이 적은 기분은 '{top['mood']}' {top['count']}번이에요(지난달 {top['prev']}번).")
    if report["newTags"]:
        lines.append("새로 나온 주제: " + ", ".join(f"#{t}" for t in report["newTags"]))
    return lines
