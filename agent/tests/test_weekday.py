"""요일별 기분 패턴: 가짜 기록으로만 확인해요."""

from pathlib import Path

from vault_agent.fake_vault import generate
from vault_agent.rules import Rules
from vault_agent.scan import build_stats, build_weekday_flow, scan

ROOT = Path(__file__).resolve().parent.parent
RULES = Rules.load(ROOT / "rules.example.toml")


def test_weekday_counts_by_month(tmp_path):
    # 2026-11-02 월, 11-03 화, 11-08 일, 12-07 월
    for name, mood in (("2026-11-02", "좋음"), ("2026-11-03", "좋음"), ("2026-11-08", "피곤"), ("2026-12-07", "피곤")):
        (tmp_path / f"{name}.md").write_text(f"---\nmood: {mood}\n---\n", encoding="utf-8")
    (tmp_path / "날짜없음.md").write_text("---\nmood: 좋음\n---\n", encoding="utf-8")
    rows = build_stats(scan(tmp_path, RULES), "sample")["weekdayByMonth"]
    assert [r["month"] for r in rows] == ["2026-11", "2026-12"]
    assert rows[0]["notes"] == [1, 1, 0, 0, 0, 0, 1]
    assert rows[0]["moods"] == {"좋음": [1, 1, 0, 0, 0, 0, 0], "피곤": [0, 0, 0, 0, 0, 0, 1]}
    assert rows[1]["notes"] == [1, 0, 0, 0, 0, 0, 0]
    assert rows[1]["moods"]["좋음"] == [0] * 7


def test_weekday_totals_match_months_and_moods_on_fake_vault(tmp_path):
    generate(tmp_path)
    stats = build_stats(scan(tmp_path, RULES), "sample")
    rows = stats["weekdayByMonth"]
    by_month = {m["month"]: m["count"] for m in stats["byMonth"]}
    assert {r["month"]: sum(r["notes"]) for r in rows} == by_month
    for r in rows:
        assert set(r["moods"]) == set(stats["moods"])
        assert all(len(v) == 7 for v in r["moods"].values())
    mood_total = sum(sum(sum(v) for v in r["moods"].values()) for r in rows)
    assert mood_total == sum(sum(r["counts"].values()) for r in stats["moodByMonth"])
    assert build_weekday_flow([], []) == []
