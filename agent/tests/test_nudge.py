"""기록 공백 알림: 가짜 기록으로만 확인해요."""

from datetime import date
from pathlib import Path

from vault_agent.cli import main
from vault_agent.fake_vault import generate
from vault_agent.levels import Level
from vault_agent.nudge import build_nudge, osascript_args
from vault_agent.rules import Decision
from vault_agent.scan import NoteRecord

TODAY = date(2026, 11, 20)


def rec(day, mood=None, level=Level.PRIVATE):
    return NoteRecord(f"x/{day}.md", Decision(level), day[:7], True, mood=mood, day=day)


def test_gap_message_after_three_days():
    r = build_nudge([rec("2026-11-15"), rec("2026-11-16")], TODAY)
    assert r["gapDays"] == 4 and r["streak"] == 0 and r["nudge"]
    assert "4일 전" in r["messages"][0]


def test_streak_counts_up_to_yesterday_and_ignores_future_notes():
    days = ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-25"]
    r = build_nudge([rec(d) for d in days], TODAY)
    assert r["lastDay"] == "2026-11-19" and r["gapDays"] == 1
    assert r["streak"] == 4
    assert "4일 연속" in r["messages"][0]


def test_low_mood_run_breaks_on_other_mood_and_skips_days_without_mood():
    records = [
        rec("2026-11-14", "좋음"),
        rec("2026-11-16", "피곤"),
        rec("2026-11-17"),  # 기분 없음: 건너뛰어요
        rec("2026-11-18", "우울"),
        rec("2026-11-19", "피곤"),
        rec("2026-11-19", "피곤"),
    ]
    r = build_nudge(records, TODAY)
    assert r["lowMoodRun"] == 3
    assert r["lowMoods"] == ["우울", "피곤"]
    assert any("쉬어 가도" in m for m in r["messages"])


def test_mixed_day_is_not_low_and_custom_low_moods():
    records = [rec(d, "피곤") for d in ("2026-11-17", "2026-11-18")] + [rec("2026-11-19", "피곤"), rec("2026-11-19", "좋음")]
    assert build_nudge(records, TODAY)["lowMoodRun"] == 0
    assert build_nudge([rec(d, "보통") for d in ("2026-11-17", "2026-11-18", "2026-11-19")], TODAY, low_moods={"보통"})["lowMoodRun"] == 3


def test_quiet_when_nothing_to_say_and_empty_vault():
    r = build_nudge([rec("2026-11-19", "좋음")], TODAY)
    assert not r["nudge"] and r["messages"]
    empty = build_nudge([], TODAY)
    assert empty["lastDay"] is None and empty["nudge"]


def test_osascript_quotes_are_escaped():
    args = osascript_args('제목 "a"', '본문 \\ "b"')
    assert args[:2] == ["osascript", "-e"]
    assert '\\"b\\"' in args[2] and "\\\\" in args[2]


def test_cli_on_fake_vault_prints_and_writes_nothing(tmp_path: Path, capsys):
    vault = tmp_path / "fv"
    generate(vault)
    before = sorted(p.relative_to(tmp_path) for p in tmp_path.rglob("*"))
    assert main(["nudge", str(vault), "--today", "2026-12-13", "--json"]) == 0
    out = capsys.readouterr().out
    assert '"gapDays"' in out
    assert sorted(p.relative_to(tmp_path) for p in tmp_path.rglob("*")) == before
    assert main(["nudge", str(vault), "--today", "bad"]) == 2


def test_cli_out_is_local_only_and_sample_matches(tmp_path: Path):
    import json

    vault = tmp_path / "fv"
    generate(vault)
    assert main(["nudge", str(vault), "--today", "2026-12-10", "--out", str(tmp_path / "n.json")]) == 2
    out = tmp_path / "n.sample.json"
    assert main(["nudge", str(vault), "--today", "2026-12-10", "--out", str(out)]) == 0
    committed = Path(__file__).resolve().parents[2] / "web/src/data/nudge.sample.json"
    assert json.loads(out.read_text(encoding="utf-8")) == json.loads(committed.read_text(encoding="utf-8"))


def test_macmini_templates_have_no_real_paths_and_parse():
    import plistlib
    import re

    root = Path(__file__).resolve().parents[2] / "scripts" / "macmini"
    plist = (root / "com.vault-agent.daily.plist.example").read_text(encoding="utf-8")
    script = (root / "run-daily.sh").read_text(encoding="utf-8")
    for text in (plist, script):
        assert "/Users/" not in text
    data = plistlib.loads(plist.replace("__REPO__", "/r").replace("__VAULT__", "/v").encode())
    assert data["EnvironmentVariables"]["VAULT"] == "/v"
    assert data["StandardOutPath"].startswith("/r/private/")
    # 스크립트는 결과를 private/ 에만 써요
    outs = set(re.findall(r"--(?:out|review-out|notes-out) (\S+)", script))
    assert outs <= {
        "../private/stats.local.json",
        "../private/review.local.json",
        "../private/notes.local.json",
        "../private/weekly.local.json",
        "../private/monthly.local.json",
        "../private/nudge.local.json",
    }
    # 매일 실행이 노트 목록(/notes)도 새로 만들어요
    assert "../private/notes.local.json" in outs
