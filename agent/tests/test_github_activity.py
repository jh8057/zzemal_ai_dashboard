"""GitHub 활동: 가짜 gh 로만 확인하고 실제로 접속하지 않아요."""

import json
from datetime import date
from pathlib import Path

import pytest

from vault_agent import github_activity as gha
from vault_agent.cli import main
from vault_agent.fake_vault import generate

NOW, PREV = (date(2026, 12, 1), date(2026, 12, 31)), (date(2026, 11, 1), date(2026, 11, 30))


def fake_gh(calls=None):
    def gh(args):
        if calls is not None:
            calls.append(args)
        text = " ".join(args)
        if "user" in args:
            return "me\n"
        december = "2026-12-01T00:00:00" in text
        if "graphql" in args:
            rows = [("app", 9), ("idle", 0)] if december else [("app", 4), ("old", 2)]
            return "\n".join(json.dumps({"name": n, "n": c}) for n, c in rows)
        # 쪽마다 total_count 가 다시 나와요
        url = "https://api.github.com/repos/me/"
        return f"3\n{url}app\n{url}app\n3\n{url}lib\n" if december else "0\n"

    return gh


def test_counts_per_repo_and_skips_idle():
    calls = []
    assert gha.github_activity(NOW, PREV, fake_gh(calls)) == [("app", 2, 0, 9, 4), ("lib", 1, 0, 0, 0), ("old", 0, 0, 0, 2)]
    assert any("T23:59:59" in " ".join(c) for c in calls)


def test_too_many_results_is_an_error():
    with pytest.raises(gha.GitHubError):
        gha.github_activity(NOW, PREV, lambda a: "me" if "user" in a else "1001\n")


def test_report_has_table_and_failure_writes_nothing(tmp_path: Path, monkeypatch):
    vault = tmp_path / "fv"
    generate(vault)
    folder = "01-Daily/월간 보고"
    args = ["monthly-note", str(vault), "--folder", folder, "--month", "2026-12", "--today", "2027-01-01", "--github"]
    path = vault / folder / "2026-12 월간 보고.md"

    def broken(_args):
        raise gha.GitHubError("끊김")

    real = gha.github_activity
    monkeypatch.setattr(gha, "github_activity", lambda now, prev: real(now, prev, broken))
    assert main(args) == 1 and not path.exists()

    monkeypatch.setattr(gha, "github_activity", lambda now, prev: real(now, prev, fake_gh()))
    assert main(args) == 0
    text = path.read_text(encoding="utf-8")
    assert "| 저장소 | PR 12월 | PR 11월 | 커밋 12월 | 커밋 11월 |" in text and "| 전체 | 3 | 0 | 9 | 6 |" in text

    # 확정된 뒤에는 GitHub를 다시 부르지 않아요
    monkeypatch.setattr(gha, "github_activity", lambda now, prev: real(now, prev, broken))
    assert main(args) == 0 and path.read_text(encoding="utf-8") == text
