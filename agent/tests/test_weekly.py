"""주간 회고: 가짜 기록으로만 확인해요."""

import json
from datetime import date
from pathlib import Path

from vault_agent.cli import main
from vault_agent.fake_vault import generate
from vault_agent.levels import Level
from vault_agent.rules import Decision, Rules
from vault_agent.scan import NoteRecord, note_day, scan
from vault_agent.weekly import build_weekly, describe, week_bounds

ROOT = Path(__file__).resolve().parent.parent
RULES = Rules.load(ROOT / "rules.example.toml")


def rec(day, level=Level.PUBLIC, mood=None, tags=()):
    return NoteRecord(f"x/{day}.md", Decision(level), day[:7], True, mood=mood, tags=tuple(tags), day=day)


def test_week_bounds_monday_to_sunday():
    assert week_bounds(date(2026, 11, 12)) == (date(2026, 11, 9), date(2026, 11, 15))
    assert week_bounds(date(2026, 11, 9))[0] == date(2026, 11, 9)


def test_note_day_from_name_or_frontmatter():
    assert note_day("01-Daily/2026-11-03.md", {}) == "2026-11-03"
    assert note_day("a/메모.md", {"created": "2026-10-01T09:00"}) == "2026-10-01"
    assert note_day("a/메모.md", {}) is None


def test_counts_prev_week_and_day_flags():
    records = [
        rec("2026-11-09", mood="좋음"),
        rec("2026-11-09", mood="좋음"),
        rec("2026-11-11", mood="피곤"),
        rec("2026-11-03", mood="좋음"),
        rec("2026-11-20"),
    ]
    w = build_weekly(records, date(2026, 11, 12))
    assert (w["from"], w["to"], w["week"]) == ("2026-11-09", "2026-11-15", "2026-W46")
    assert w["notes"] == 3 and w["prevNotes"] == 1 and w["daysWritten"] == 2
    assert w["dayFlags"] == [1, 0, 1, 0, 0, 0, 0]
    assert w["moods"][0] == {"mood": "좋음", "count": 2, "prev": 1}
    assert "지난주보다 2개 많아요" in describe(w)[0]


def test_private_notes_and_private_tags_never_reach_tags():
    records = [
        rec("2026-11-10", level=Level.PRIVATE, tags=["가족", "새주제"]),
        rec("2026-11-10", tags=["private", "dev", "nextjs"]),
        rec("2026-10-20", tags=["dev"]),
    ]
    w = build_weekly(records, date(2026, 11, 10), {"private"})
    shown = {t["tag"] for t in w["topTags"]} | set(w["newTags"])
    assert shown == {"dev", "nextjs"}
    assert w["newTags"] == ["nextjs"]


def test_cli_refuses_non_local_output_for_real_vault(tmp_path):
    (tmp_path / "vault" / "01-Daily").mkdir(parents=True)
    assert main(["weekly", str(tmp_path / "vault"), "--out", str(tmp_path / "w.json")]) == 2
    assert main(["weekly", str(tmp_path / "vault"), "--out", str(tmp_path / "w.sample.json")]) == 2
    assert main(["weekly", str(tmp_path / "vault"), "--out", str(tmp_path / "w.local.json")]) == 0
    assert main(["weekly", str(tmp_path / "vault"), "--week", "11/12"]) == 2


def test_web_sample_matches_fake_vault(tmp_path):
    generate(tmp_path)
    fresh = build_weekly(scan(tmp_path, RULES), date(2026, 11, 9), RULES.private_tags)
    committed = json.loads((ROOT.parent / "web/src/data/weekly.sample.json").read_text(encoding="utf-8"))
    for d in (fresh, committed):
        d.pop("generatedAt")
    assert fresh == committed, "weekly.sample.json이 오래됐어요. README의 weekly 명령으로 다시 만들어 주세요."
