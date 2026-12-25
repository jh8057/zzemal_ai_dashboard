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
