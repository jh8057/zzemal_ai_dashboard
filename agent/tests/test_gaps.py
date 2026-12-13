"""frontmatter 빈칸 찾기. 가짜 노트만 써요."""

from pathlib import Path

from vault_agent.cli import main
from vault_agent.gaps import find_gaps, summarize_gaps
from vault_agent.rules import Rules

RULES = Rules.load(Path(__file__).resolve().parent.parent / "rules.example.toml")


def write(root: Path, rel: str, text: str) -> None:
    p = root / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding="utf-8")


def make(root: Path) -> Path:
    for d in range(1, 5):
        write(root, f"01-Daily/2026-11-0{d}.md", "---\ntype: Personal\nmood: 좋음\n---\n가짜 일기\n")
    write(root, "01-Daily/2026-11-05.md", "---\ntype: Personal\n---\nmood: 본문에 적은 건 세지 않아요\n")
    write(root, "01-Daily/2026-11-06.md", "---\ntype: personal\nmood: 보통\n---\n")
    write(root, "01-Daily/2026-11-07.md", "---\nmood: 보통\n---\n")
    for name in ["캐시", "상태 관리", "재시도"]:
        write(root, f"02-Notes/개발/{name}.md", "---\ntype: Dev\n---\n")
    write(root, "Random/메모.md", "frontmatter 없음\n")
    return root


def by_path(gaps):
    return {g.path: g for g in gaps}


def test_finds_each_kind_and_suggests(tmp_path):
    gaps = by_path(find_gaps(make(tmp_path), RULES))
    assert gaps["01-Daily/2026-11-05.md"].kinds == ["no_mood"]
    typo = gaps["01-Daily/2026-11-06.md"]
    assert typo.kinds == ["unknown_type"] and typo.suggest == {"type": "Personal"}
    missing = gaps["01-Daily/2026-11-07.md"]
    assert missing.kinds == ["no_type"] and missing.suggest == {"type": "Personal"}
    assert gaps["Random/메모.md"].kinds == ["no_frontmatter"]


def test_topic_folders_without_dates_are_not_flagged(tmp_path):
    gaps = by_path(find_gaps(make(tmp_path), RULES))
    assert not any(p.startswith("02-Notes/개발/") for p in gaps)
    assert "01-Daily/2026-11-01.md" not in gaps


def test_summary_has_counts_and_folder_names_only(tmp_path):
    s = summarize_gaps(find_gaps(make(tmp_path), RULES))
    assert s["notes"] == 4
    assert s["byKind"]["no_mood"] == 1 and s["byKind"]["unknown_type"] == 1
    assert ".md" not in str(s)


def test_cli_prints_no_paths_and_saves_only_local_json(tmp_path, capsys):
    vault = make(tmp_path / "v")
    assert main(["gaps", str(vault)]) == 0
    out = capsys.readouterr().out
    assert ".md" not in out and "01-Daily" in out
    assert main(["gaps", str(vault), "--out", str(tmp_path / "gaps.json")]) == 2
    assert main(["gaps", str(vault), "--out", str(tmp_path / "gaps.local.json")]) == 0
    assert (tmp_path / "gaps.local.json").exists()


def test_gaps_never_changes_files(tmp_path):
    vault = make(tmp_path)
    before = {p: p.read_bytes() for p in vault.rglob("*.md")}
    find_gaps(vault, RULES)
    assert before == {p: p.read_bytes() for p in vault.rglob("*.md")}
