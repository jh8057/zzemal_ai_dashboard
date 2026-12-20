from pathlib import Path

from vault_agent.fake_vault import generate
from vault_agent.rules import Rules
from vault_agent.scan import build_note_index, build_stats, scan

RULES = Rules.load(Path(__file__).resolve().parent.parent / "rules.example.toml")


def test_note_index_matches_stats(tmp_path):
    generate(tmp_path)
    records = scan(tmp_path, RULES)
    notes = build_note_index(records)
    stats = build_stats(records, "sample")

    assert len(notes) == stats["total"]
    for level, n in stats["byLevel"].items():
        assert sum(1 for x in notes if x["level"] == level) == n
    for m in stats["byMonth"]:
        assert sum(1 for x in notes if x["month"] == m["month"]) == m["count"]
    assert sum(1 for x in notes if x["review"] == "needs_review") == stats["needsReview"]
    assert sum(1 for x in notes if x["review"] == "conflict") == stats["conflicts"]
    assert sum(1 for x in notes if not x["hasFrontmatter"]) == stats["missingFrontmatter"]


def test_note_index_has_no_body(tmp_path):
    note = tmp_path / "일기" / "2026-11-02.md"
    note.parent.mkdir()
    note.write_text("---\nmood: 좋음\ntags: [a]\n---\n본문 비밀 문장\n", encoding="utf-8")
    [entry] = build_note_index(scan(tmp_path, RULES))
    assert "비밀" not in str(entry)
    assert entry["day"] == "2026-11-02"
    assert entry["mood"] == "좋음"
    assert set(entry) == {"path", "folder", "level", "day", "month", "mood", "tags", "areas", "review", "hasFrontmatter"}


def test_note_index_newest_first(tmp_path):
    for name in ("2026-01-01.md", "2026-03-01.md", "nodate.md"):
        (tmp_path / name).write_text("x", encoding="utf-8")
    days = [n["day"] for n in build_note_index(scan(tmp_path, RULES))]
    assert days == ["2026-03-01", "2026-01-01", None]


def test_week_flow_fills_gaps_and_matches_months(tmp_path):
    from vault_agent.scan import build_week_flow

    generate(tmp_path)
    records = scan(tmp_path, RULES)
    stats = build_stats(records, "sample")
    weeks = stats["byWeek"]
    assert sum(w["count"] for w in weeks) == sum(m["count"] for m in stats["byMonth"])
    froms = [w["from"] for w in weeks]
    assert froms == sorted(froms) and len(set(froms)) == len(froms)
    assert all(0 <= w["days"] <= 7 and w["days"] <= w["count"] for w in weeks)
    mood_total = sum(sum(w["moods"].values()) for w in weeks)
    assert mood_total == sum(sum(r["counts"].values()) for r in stats["moodByMonth"])
    assert build_week_flow([], []) == []


def test_week_flow_zero_weeks(tmp_path):
    for name in ("2026-11-02.md", "2026-11-03.md", "2026-11-20.md"):
        (tmp_path / name).write_text("---\nmood: 좋음\n---\n", encoding="utf-8")
    weeks = build_stats(scan(tmp_path, RULES), "sample")["byWeek"]
    assert [(w["week"], w["count"], w["days"]) for w in weeks] == [
        ("2026-W45", 2, 2),
        ("2026-W46", 0, 0),
        ("2026-W47", 1, 1),
    ]
    assert weeks[0]["moods"] == {"좋음": 2}
