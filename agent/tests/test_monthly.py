"""월간 회고: 가짜 기록으로만 확인해요."""

import json
from datetime import date
from pathlib import Path

from vault_agent.cli import main
from vault_agent.fake_vault import generate
from vault_agent.levels import Level
from vault_agent.rules import Decision
from vault_agent.scan import NoteRecord
from vault_agent.weekly import build_monthly, describe_monthly, month_bounds


def rec(day, level=Level.PUBLIC, mood=None, tags=()):
    return NoteRecord(f"x/{day}.md", Decision(level), day[:7], True, mood=mood, tags=tuple(tags), day=day)


def test_month_bounds_handle_lengths():
    assert month_bounds(date(2026, 2, 14)) == (date(2026, 2, 1), date(2026, 2, 28))
    assert month_bounds(date(2026, 12, 31)) == (date(2026, 12, 1), date(2026, 12, 31))


def test_counts_streak_weekdays_and_prev_month():
    records = [
        rec("2026-11-02", mood="좋음"),  # 월
        rec("2026-11-03", mood="좋음"),
        rec("2026-11-04"),
        rec("2026-11-04"),
        rec("2026-11-10", mood="피곤"),
        rec("2026-10-31", mood="좋음"),
        rec("2026-12-01"),
    ]
    r = build_monthly(records, date(2026, 11, 20))
    assert (r["month"], r["from"], r["to"]) == ("2026-11", "2026-11-01", "2026-11-30")
    assert r["notes"] == 5 and r["prevNotes"] == 1
    assert r["daysWritten"] == 4 and r["prevDaysWritten"] == 1 and r["daysInMonth"] == 30
    assert r["longestStreak"] == 3
    assert r["byWeekday"] == [1, 2, 2, 0, 0, 0, 0]
    assert r["moods"][0] == {"mood": "좋음", "count": 2, "prev": 1}
    assert "지난달보다 4개 많아요" in describe_monthly(r)[0]


def test_new_tags_skip_private_and_recent_months():
    records = [
        rec("2026-11-05", tags=["rag", "새주제"]),
        rec("2026-11-06", tags=["비밀"], level=Level.PRIVATE),
        rec("2026-09-01", tags=["rag"]),
        rec("2026-07-01", tags=["새주제"]),  # 3달보다 전이라 비교에서 빠져요
    ]
    r = build_monthly(records, date(2026, 11, 1), private_tags={"private"})
    assert r["newTags"] == ["새주제"]
    assert all(t["tag"] != "비밀" for t in r["topTags"])


def test_cli_guards_output_and_sample_matches(tmp_path: Path, capsys):
    vault = tmp_path / "fv"
    generate(vault)
    assert main(["monthly", str(vault), "--month", "2026-11", "--out", str(tmp_path / "m.json")]) == 2
    assert main(["monthly", str(vault), "--month", "bad"]) == 2
    out = tmp_path / "m.sample.json"
    assert main(["monthly", str(vault), "--month", "2026-11", "--out", str(out)]) == 0
    fresh = json.loads(out.read_text(encoding="utf-8"))
    committed = json.loads((Path(__file__).resolve().parents[2] / "web/src/data/monthly.sample.json").read_text(encoding="utf-8"))
    for d in (fresh, committed):
        d.pop("generatedAt")
    assert fresh == committed
