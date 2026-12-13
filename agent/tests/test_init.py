"""vault-agent init: 폴더 이름만 보고 만든 초안이 안전한지 확인해요. 가짜 폴더만 써요."""

import tomllib
from pathlib import Path

import pytest

from vault_agent.check import check_raw
from vault_agent.cli import main
from vault_agent.init import guess, propose, render
from vault_agent.levels import Level
from vault_agent.rules import Rules


def make_vault(root: Path) -> Path:
    for d in [
        "01-Daily",
        "02-Notes/개발",
        "02-Notes/투자 기록",
        "03-Projects/가짜 게임",
        "06-Book-Reviews",
        "Dev-Journal",
        "Templates",
        "00-Inbox",
        "알수없는폴더/하위",
        ".obsidian/plugins",
    ]:
        (root / d).mkdir(parents=True)
    (root / "01-Daily/2026-01-01.md").write_text("---\ntype: Dev\n---\n가짜 일기", encoding="utf-8")
    return root


def draft_rules(tmp_path: Path) -> tuple[str, Rules]:
    text = render(propose(make_vault(tmp_path / "vault")))
    f = tmp_path / "draft.local.toml"
    f.write_text(text, encoding="utf-8")
    return text, Rules.load(f)


def test_guess_strips_numbering_and_prefers_private():
    assert guess("01-Daily") == ("private", "일기")
    assert guess("1. 투자 기록") == ("private", "돈")
    assert guess("_Templates") == (None, "기록이 아닌 폴더")
    assert guess("06-Book-Reviews")[0] == "summary"
    assert guess("무작위") is None


def test_draft_passes_rules_check_and_never_proposes_public(tmp_path):
    text, rules = draft_rules(tmp_path)
    assert [i for i in check_raw(tomllib.loads(text)) if i.severity == "error"] == []
    assert all(level is not Level.PUBLIC for _, level, _ in rules.folders)
    assert all("public" not in line for line in text.splitlines() if not line.startswith("#"))


def test_draft_classifies_conservatively(tmp_path):
    _, rules = draft_rules(tmp_path)
    assert rules.classify("01-Daily/x.md", {"type": "Dev"}).level is Level.PRIVATE
    assert rules.classify("02-Notes/투자 기록/x.md", {}).level is Level.PRIVATE
    assert rules.classify("02-Notes/개발/x.md", {}).level is Level.SUMMARY
    assert rules.classify("알수없는폴더/하위/x.md", {}).level is Level.PRIVATE
    assert rules.is_excluded("Templates/t.md")
    assert rules.is_excluded(".obsidian/plugins/x.md")


def test_init_never_opens_files(tmp_path, monkeypatch):
    vault = make_vault(tmp_path / "vault")

    def boom(*_a, **_k):
        raise AssertionError("init이 파일을 열었어요")

    monkeypatch.setattr(Path, "open", boom)
    monkeypatch.setattr(Path, "read_text", boom)
    monkeypatch.setattr(Path, "read_bytes", boom)
    assert propose(vault)


def test_cli_writes_only_local_toml_and_never_overwrites(tmp_path, capsys):
    vault = make_vault(tmp_path / "vault")
    assert main(["init", str(vault), "--out", str(tmp_path / "rules.toml")]) == 2
    out = tmp_path / "rules.local.toml"
    assert main(["init", str(vault), "--out", str(out)]) == 0
    first = out.read_text(encoding="utf-8")
    assert main(["init", str(vault), "--out", str(out)]) == 2
    assert out.read_text(encoding="utf-8") == first
    assert main(["init", str(tmp_path / "없음")]) == 2


@pytest.mark.parametrize("name", ["Daily archive", "투자 템플릿"])
def test_exclude_hint_wins_over_level(name):
    # 템플릿·보관 폴더는 집계에서 빼요. 빠진 노트는 어디로도 나가지 않아요.
    assert guess(name) == (None, "기록이 아닌 폴더")
