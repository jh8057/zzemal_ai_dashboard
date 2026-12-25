"""월보고 노트: 가짜 기록으로만 확인해요."""

from datetime import date
from pathlib import Path

from vault_agent.cli import main
from vault_agent.fake_vault import generate
from vault_agent.levels import Level
from vault_agent.monthly_note import START_FINAL, build_report, note_name, previous_month, render_note, write_note
from vault_agent.rules import Decision
from vault_agent.scan import NoteRecord

FOLDER = "01-Daily/월간 보고"


def rec(day, path="02-Notes/개발", level=Level.PUBLIC, mood=None, tags=()):
    return NoteRecord(f"{path}/{day}.md", Decision(level), day[:7], True, mood=mood, tags=tuple(tags), day=day)


def test_previous_month_crosses_year():
    assert previous_month(date(2027, 1, 1)) == date(2026, 12, 1)
    assert note_name(date(2026, 12, 1)) == "2026-12 월간 보고.md"


def test_partial_month_compares_same_days_only():
    records = [rec("2026-11-02"), rec("2026-11-05"), rec("2026-11-28"), rec("2026-12-03"), rec("2026-12-20")]
    part = build_report(records, date(2026, 12, 1), date(2026, 12, 10))
    assert (part["final"], part["notes"], part["prevNotes"], part["spanDays"]) == (False, 1, 2, 10)
    full = build_report(records, date(2026, 12, 1), date(2027, 1, 1))
    assert (full["final"], full["notes"], full["prevNotes"], full["spanDays"]) == (True, 2, 3, 31)
    # 말일 당일은 아직 하루가 안 끝났어요
    assert build_report(records, date(2026, 12, 1), date(2026, 12, 31))["final"] is False
    # 지난달이 더 짧아도 지난달 말일을 넘지 않아요
    march = build_report([rec("2026-02-28"), rec("2026-03-01")], date(2026, 3, 1), date(2026, 3, 30))
    assert (march["notes"], march["prevNotes"]) == (1, 1)


def test_topics_skip_private_and_structural_tags():
    records = [
        rec("2026-12-01", tags=["topic/ai", "journal/dev", "area/life", "private-ish"]),
        rec("2026-12-02", tags=["비밀주제"], level=Level.PRIVATE),
        *[rec(f"2026-11-0{i}", tags=["topic/web"]) for i in (1, 2, 3)],
    ]
    r = build_report(records, date(2026, 12, 1), date(2027, 1, 1), private_tags={"private-ish"})
    assert r["topics"] == [("topic/ai", 1, 0)] and r["newTopics"] == ["topic/ai"]
    assert r["fewerTopics"] == [("topic/web", 3, 0)]
    text = render_note(r)
    assert "비밀주제" not in text and "#ai" not in text and "export: false" in text
    assert [t for t, *_ in r["kinds"]] == ["area/life", "journal/dev"]


def test_partial_is_refreshed_final_and_answers_are_kept(tmp_path: Path):
    path = tmp_path / FOLDER / "2026-12 월간 보고.md"
    records = [rec("2026-12-03", mood="좋음")]
    dec = date(2026, 12, 1)
    assert write_note(path, build_report(records, dec, date(2026, 12, 10))) == "created"
    path.write_text(path.read_text(encoding="utf-8").replace("답: ", "답: 계속할래요"), encoding="utf-8")
    records.append(rec("2026-12-20"))
    assert write_note(path, build_report(records, dec, date(2027, 1, 1))) == "updated"
    text = path.read_text(encoding="utf-8")
    assert "답: 계속할래요" in text and START_FINAL in text and "중간 결과" not in text and "31일 중 2일" in text
    # 확정된 뒤에는 다시 돌려도 그대로예요
    records.append(rec("2026-12-21"))
    assert write_note(path, build_report(records, dec, date(2027, 1, 2))) == "kept"
    assert path.read_text(encoding="utf-8") == text
    assert [p.name for p in path.parent.iterdir()] == [path.name]


def test_rewrite_refreshes_final_report_but_keeps_answers(tmp_path: Path):
    path = tmp_path / "2026-12 월간 보고.md"
    dec, today = date(2026, 12, 1), date(2027, 1, 1)
    write_note(path, build_report([rec("2026-12-03")], dec, today))
    path.write_text(path.read_text(encoding="utf-8").replace("답: ", "답: 내 답"), encoding="utf-8")
    more = build_report([rec("2026-12-03"), rec("2026-12-04")], dec, today)
    assert write_note(path, more) == "kept"
    assert write_note(path, more, rewrite=True) == "updated"
    text = path.read_text(encoding="utf-8")
    assert "31일 중 2일" in text and "답: 내 답" in text and text.count(START_FINAL) == 1


def test_dashboard_numbers_add_up():
    records = [
        rec("2026-12-01", tags=["topic/ai", "topic/web"]),  # 화
        rec("2026-12-07", tags=["topic/ai", "topic/web"]),  # 월
        rec("2026-12-31", path="01-Daily", level=Level.PRIVATE, tags=["topic/ai", "topic/비밀"]),
        rec("2026-11-30"),
        rec("2027-01-01"),
    ]
    r = build_report(records, date(2026, 12, 1), date(2027, 1, 5), interests={"AI": {"topic/ai"}})
    assert sum(n for _, _, n, _ in r["weeks"]) == sum(n for n, _ in r["weekdays"]) == sum(r["levels"]) == r["notes"] == 3
    assert r["weeks"][0][:2] == (date(2026, 12, 1), date(2026, 12, 6))
    assert r["weeks"][-1][:2] == (date(2026, 12, 28), date(2026, 12, 31))
    assert r["months"][-2:] == [(date(2026, 11, 1), 1, 1), (date(2026, 12, 1), 3, 3)] and len(r["months"]) == 6
    assert r["pairs"] == [(("topic/ai", "topic/web"), 2)]
    assert r["areas"] == [("AI", 2, 0)]
    assert dict(r["topicMonths"])["topic/ai"] == [0, 0, 0, 0, 0, 2]
    assert r["vault"]["total"] == 5 and sum(map(sum, (f[1:] for f in r["vault"]["folders"]))) == 5
    assert "비밀" not in render_note(r)


def test_moods_are_never_shown():
    text = render_note(build_report([rec("2026-12-01", mood="좋음")], date(2026, 12, 1), date(2027, 1, 1)))
    assert "좋음" not in text and "기분" not in text


def test_file_without_markers_is_never_touched(tmp_path: Path):
    path = tmp_path / "2026-12 월간 보고.md"
    path.write_text("내가 직접 쓴 글", encoding="utf-8")
    assert write_note(path, build_report([], date(2026, 12, 1), date(2027, 1, 1)), rewrite=True) == "kept"
    assert path.read_text(encoding="utf-8") == "내가 직접 쓴 글"


def test_cli_writes_only_the_report_and_guards_folder(tmp_path: Path, capsys):
    vault = tmp_path / "fv"
    generate(vault)
    before = {p: p.read_bytes() for p in vault.rglob("*") if p.is_file()}
    base = ["monthly-note", str(vault), "--today", "2026-12-01"]
    assert main([*base, "--folder", "../밖"]) == 2
    assert main([*base, "--folder", "."]) == 2
    assert main([*base, "--folder", "02-Notes"]) == 2  # exclude 에 없는 폴더
    assert "exclude" in capsys.readouterr().err
    assert main([*base, "--folder", FOLDER, "--month", "2027-01"]) == 2
    assert {p for p in vault.rglob("*") if p.is_file()} == set(before)

    assert main([*base, "--folder", FOLDER]) == 0
    after = {p: p.read_bytes() for p in vault.rglob("*") if p.is_file()}
    assert {p.relative_to(vault).as_posix() for p in set(after) - set(before)} == {f"{FOLDER}/2026-11 월간 보고.md"}
    assert all(after[p] == b for p, b in before.items())
    assert main([*base, "--folder", FOLDER]) == 0
    assert "그대로" in capsys.readouterr().out


def test_launchd_template_runs_on_first_day_and_login():
    import plistlib

    root = Path(__file__).resolve().parents[2] / "scripts/macmini"
    text = (root / "com.vault-agent.monthly.plist.example").read_text(encoding="utf-8")
    installer = (root / "install-monthly.sh").read_text(encoding="utf-8")
    assert "/Users/" not in text and "/Users/" not in installer
    data = plistlib.loads(text.replace("__APP__", "/a/월보고.app").encode())
    assert data["ProgramArguments"] == ["/usr/bin/open", "-g", "/a/월보고.app"]
    assert data["StartCalendarInterval"] == {"Day": 1, "Hour": 9, "Minute": 0} and data["RunAtLoad"] is True
    assert "scripts/local.sh report --notify --open" in installer and "private/monthly-note.log" in installer


def test_cli_makes_no_empty_report_when_vault_is_unreadable(tmp_path: Path):
    assert main(["monthly-note", str(tmp_path), "--folder", FOLDER]) == 1
    assert main(["monthly-note", str(tmp_path / "없음"), "--folder", FOLDER]) == 2
    assert not list(tmp_path.iterdir())
