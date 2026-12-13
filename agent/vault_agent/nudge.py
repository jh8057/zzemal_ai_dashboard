"""기록 공백·흐름 알림: 마지막 기록 뒤 며칠이 지났는지, 며칠 연속 썼는지, 힘든 기분이 이어지는지만 봐요.

- 본문은 읽지 않아요. scan()이 모은 날짜(day)와 기분(mood)만 써요.
- 결과는 터미널이나 이 컴퓨터의 알림으로만 보여 주고 파일로 저장하지 않아요.
- 맥미니 자동 실행(launchd)에서 하루 한 번 부르는 용도예요. scripts/macmini/ 참고.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta

from .scan import NoteRecord

GAP_DAYS = 3  # 마지막 기록 뒤 이만큼 지나면 알려요
STREAK_MIN = 3  # 이만큼 연속이면 칭찬해요
LOW_RUN_MIN = 3  # 힘든 기분이 이만큼 이어지면 알려요
LOW_MOODS = frozenset({"우울", "피곤", "힘듦", "슬픔", "불안", "짜증"})


def _days(records: list[NoteRecord], today: date) -> dict[date, set[str]]:
    """기록한 날 -> 그날 적은 기분들. 오늘 이후 날짜(미리 만든 노트)는 빼요."""
    out: dict[date, set[str]] = defaultdict(set)
    for r in records:
        if not r.day:
            continue
        try:
            d = date.fromisoformat(r.day)
        except ValueError:
            continue
        if d > today:
            continue
        out[d]  # 기분이 없어도 기록한 날이에요
        if r.mood:
            out[d].add(r.mood)
    return out


def build_nudge(
    records: list[NoteRecord],
    today: date,
    gap_days: int = GAP_DAYS,
    low_moods: frozenset[str] | set[str] = LOW_MOODS,
) -> dict[str, object]:
    days = _days(records, today)
    if not days:
        return {
            "today": today.isoformat(),
            "lastDay": None,
            "gapDays": None,
            "streak": 0,
            "lowMoodRun": 0,
            "lowMoods": [],
            "nudge": True,
            "messages": ["날짜가 있는 노트가 아직 없어요. 파일 이름이나 date 에 날짜를 넣으면 흐름을 볼 수 있어요."],
        }

    last = max(days)
    gap = (today - last).days

    # 마지막 기록일부터 거꾸로 이어진 날 수. 어제까지 이어졌으면 아직 끊긴 게 아니에요.
    streak = 0
    if gap <= 1:
        d = last
        while d in days:
            streak += 1
            d -= timedelta(days=1)

    # 기분을 적은 날만 최근부터 거꾸로 보면서, 힘든 기분만 적은 날이 몇 번 이어졌는지 세요.
    low_run, seen = 0, set()
    for d in sorted((d for d, m in days.items() if m), reverse=True):
        moods = days[d]
        if not moods <= low_moods:
            break
        low_run += 1
        seen |= moods

    messages = []
    if gap >= gap_days:
        messages.append(f"마지막 기록이 {gap}일 전이에요. 오늘 한 줄만 남겨 볼까요?")
    elif streak >= STREAK_MIN:
        messages.append(f"{streak}일 연속으로 기록하고 있어요. 좋은 흐름이에요.")
    if low_run >= LOW_RUN_MIN:
        names = "/".join(sorted(seen))
        messages.append(f"최근 기분을 적은 {low_run}일이 연달아 '{names}'였어요. 오늘은 쉬어 가도 괜찮아요.")

    return {
        "today": today.isoformat(),
        "lastDay": last.isoformat(),
        "gapDays": gap,
        "streak": streak,
        "lowMoodRun": low_run,
        "lowMoods": sorted(seen) if low_run >= LOW_RUN_MIN else [],
        # 알림을 띄울 만한 일이 있는지 (자동 실행에서 조용히 넘어갈지 정할 때 써요)
        "nudge": bool(messages),
        "messages": messages or [f"마지막 기록은 {gap}일 전이에요. 특별히 알릴 건 없어요."],
    }


def osascript_args(title: str, text: str) -> list[str]:
    """macOS 알림 센터에 띄우는 명령. 따옴표는 AppleScript 문자열 규칙에 맞게 바꿔요."""

    def q(s: str) -> str:
        return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'

    return ["osascript", "-e", f"display notification {q(text)} with title {q(title)}"]
