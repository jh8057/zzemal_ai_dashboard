"""월보고 HTML: 가짜 기록으로만 확인해요."""

import re
from datetime import date

from vault_agent.levels import Level
from vault_agent.monthly_html import render_html
from vault_agent.monthly_note import build_report
from vault_agent.rules import Decision
from vault_agent.scan import NoteRecord


def rec(day, folder="02-Notes/개발", tags=(), level=Level.PUBLIC):
    return NoteRecord(f"{folder}/{day}.md", Decision(level), day[:7], True, tags=tuple(tags), day=day)


def test_self_contained_and_escaped():
    records = [rec("2026-12-01", "<script>x", ['a"><img onerror=x>']), rec("2026-12-01"), rec("2026-12-31", tags=["비밀"], level=Level.PRIVATE)]
    r = build_report(records, date(2026, 12, 1), date(2027, 1, 1))
    r["github"] = [("<b>repo", 2, 0, 5, 1)]
    page = render_html(r)
    assert "<script>x" not in page and "<img" not in page and "<b>repo" not in page
    assert not re.search(r"https?://|src=|@import|url\(", page)  # 바깥을 부르지 않아요
    assert "비밀" not in page
    assert "12월 1일 노트 2개" in page and page.count('class="day ') == 31


def test_empty_month_and_partial_month_render():
    empty = render_html(build_report([], date(2026, 12, 1), date(2027, 1, 1)))
    assert "이번 달은 기록이 없었어요" in empty and "개발" not in empty
    part = render_html(build_report([rec("2026-12-02")], date(2026, 12, 1), date(2026, 12, 10)))
    assert part.count("day later") == 21 and "중간 결과" in part


def test_cli_writes_html_and_short_note(tmp_path, capsys):
    from vault_agent.cli import main
    from vault_agent.fake_vault import generate

    vault, pages = tmp_path / "fv", tmp_path / "out"
    generate(vault)
    args = ["monthly-note", str(vault), "--folder", "01-Daily/월간 보고", "--today", "2026-12-01", "--html-dir", str(pages)]
    assert main(args) == 0
    page = (pages / "2026-11.local.html").read_text(encoding="utf-8")
    for card in ("언제 썼나", "할 일", "폴더별 공개 범위", "함께 나온 태그", "분류기 검증", "주마다 (전체)", "관심 분야", "11월 노트 18개 목록"):
        assert card in page, card
    assert not re.search(r"https?://|src=|@import|url\(", page)
    note = (vault / "01-Daily/월간 보고/2026-11 월간 보고.md").read_text(encoding="utf-8")
    assert "2026-11.local.html" in note and "답:" in note and "| ---" not in note
    # 확정된 뒤에는 HTML도 다시 쓰지 않아요
    (pages / "2026-11.local.html").write_text("그대로", encoding="utf-8")
    assert main(args) == 0 and (pages / "2026-11.local.html").read_text(encoding="utf-8") == "그대로"
    capsys.readouterr()
    assert main([*args, "--rewrite"]) == 0 and "새로 썼어요" in capsys.readouterr().out
    assert "언제 썼나" in (pages / "2026-11.local.html").read_text(encoding="utf-8")
