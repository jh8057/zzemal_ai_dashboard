"""월보고: 지난달 기록을 1분 안에 읽을 노트 한 장으로 만들어 보관함에 넣어요.

- 본문은 읽지 않아요. scan()이 모은 날짜, 폴더, 기분(mood), 태그만 써요.
- 이 명령만 보관함에 파일을 써요. 다른 노트는 건드리지 않고, 보고서 폴더는 규칙의 exclude 에 있어야 해요
  (보고서가 다음 통계에 노트로 세어지지 않게).
- 폴더 이름과 실제 숫자가 들어 있으니 보관함 밖이나 저장소에 저장하지 않아요. frontmatter 에 export: false 를 넣어요.
- 사용자가 적은 답은 지우지 않아요. 달이 끝나기 전에 만든 보고서만 표시(START~END) 안쪽을 새로 써요.
"""

from __future__ import annotations

import os
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

from .levels import Level
from .scan import NoteRecord
from .weekly import MONTH_LOOKBACK, _in, _longest_streak, _prev_month_start, month_bounds

TOP = 3
# 문서 종류나 영역을 나타내는 태그. 거의 모든 노트에 붙어 있어서 '주제'로 보여 주면 뻔한 말이 돼요.
STRUCTURAL_TAGS = ("journal/", "system/", "area/")

START_PARTIAL = "%% vault-agent:start 진행 중 %%"
START_FINAL = "%% vault-agent:start 확정 %%"
END = "%% vault-agent:end %%"


def previous_month(today: date) -> date:
    return _prev_month_start(today.replace(day=1))


def note_name(month: date) -> str:
    return f"{month:%Y-%m} 월간 보고.md"


def _topics(records: list[NoteRecord], private_tags: set[str]) -> Counter:
    """비공개 노트와 비공개 태그는 다른 통계와 똑같이 빼요."""
    return Counter(
        t
        for r in records
        if r.decision.level is not Level.PRIVATE
        for t in r.tags
        if t not in private_tags and not t.startswith(STRUCTURAL_TAGS)
    )


def _place(rel_path: str) -> str:
    """'02-Notes/개발/a.md' → '02-Notes/개발'. 두 단계까지만 봐요."""
    return "/".join(rel_path.split("/")[:-1][:2]) or "(루트)"


def _ranked(counts: Counter, n: int = TOP) -> list[tuple[str, int]]:
    return sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:n]


def build_report(
    records: list[NoteRecord], month: date, today: date, private_tags: set[str] = frozenset()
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
    moods, prev_moods = Counter(r.mood for r in now if r.mood), Counter(r.mood for r in prev if r.mood)
    drops = Counter({t: n - topics[t] for t, n in prev_topics.items() if n - topics[t] >= 2})
    return {
        "month": start,
        "through": through,
        "final": final,
        "notes": len(now),
        "prevNotes": len(prev),
        "days": len(days),
        "prevDays": len({r.day for r in prev}),
        "spanDays": through.day,
        "streak": _longest_streak(days),
        "places": _ranked(Counter(_place(r.rel_path) for r in now)),
        "moods": [(m, n, prev_moods[m]) for m, n in _ranked(moods)],
        "topics": _ranked(topics),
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
    """답을 한 줄 적을 질문 하나. 그달에 가장 눈에 띄는 변화에서 골라요."""
    if not r["notes"]:
        return "이번 달은 기록이 없었어요. 다음 달에 한 줄이라도 남기고 싶은 일이 있나요?"
    if r["newTopics"]:
        return f"새로 나온 주제 중 '{_name(r['newTopics'][0])}', 다음 달에도 이어 갈 건가요?"
    if r["fewerTopics"]:
        return f"'{_name(r['fewerTopics'][0][0])}' 기록이 줄었어요. 끝난 건가요, 잠깐 쉬는 건가요?"
    if r["days"] < r["prevDays"]:
        return "기록한 날이 줄었어요. 바빴나요, 아니면 적을 필요가 없었나요?"
    return "이번 달에 가장 잘한 일 하나는 무엇인가요?"


def render_block(r: dict[str, object]) -> str:
    lines = [START_FINAL if r["final"] else START_PARTIAL]
    if not r["final"]:
        t = r["through"]
        lines += [f"> {t.month}월 {t.day}일까지의 중간 결과예요. 달이 끝나면 새로 써요.", ""]
    lines += [
        "## 기록",
        f"- {r['spanDays']}일 중 {r['days']}일 기록했어요. {_diff(r['days'], r['prevDays'], '일', r['final'])}.",
        f"- 노트는 {r['notes']}개예요. {_diff(r['notes'], r['prevNotes'], '개', r['final'])}.",
    ]
    if r["streak"] > 1:
        lines.append(f"- 가장 길게는 {r['streak']}일 이어서 썼어요.")
    if r["places"]:
        lines.append("- 많이 쓴 곳: " + ", ".join(f"{p} {n}개" for p, n in r["places"]))
    if r["moods"]:
        lines += ["", "## 기분", "- " + ", ".join(f"{m} {n}번(지난달 {p}번)" for m, n, p in r["moods"])]
    topics = []
    if r["topics"]:
        topics.append("- 많이 다룬 주제: " + ", ".join(f"{_name(t)} {n}개" for t, n in r["topics"]))
    if r["newTopics"]:
        topics.append("- 새로 나온 주제: " + ", ".join(_name(t) for t in r["newTopics"]))
    if r["fewerTopics"]:
        topics.append("- 줄어든 주제: " + ", ".join(f"{_name(t)} {p}개 → {n}개" for t, p, n in r["fewerTopics"]))
    if topics:
        lines += ["", "## 주제", *topics]
    lines += ["", "## 한 줄 질문", question(r), END]
    return "\n".join(lines)


def render_note(r: dict[str, object]) -> str:
    m = r["month"]
    return (
        "---\ntype: Personal\nstatus: active\ntags:\n  - area/life\nexport: false\nsource: vault-agent\n---\n\n"
        f"# {m.year}년 {m.month}월 보고\n\n{render_block(r)}\n\n답: \n"
    )


def write_note(path: Path, r: dict[str, object]) -> str:
    """결과: created / updated / kept. 확정된 보고서와 표시가 없는 파일은 그대로 둬요."""
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("x", encoding="utf-8") as f:
            f.write(render_note(r))
        return "created"
    text = path.read_text(encoding="utf-8")
    head, start, rest = text.partition(START_PARTIAL)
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
