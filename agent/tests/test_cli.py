"""명령줄 끝에서 끝까지: 가짜 보관함과 임시 폴더만 써요."""

import json
from pathlib import Path

from vault_agent.cli import main
from vault_agent.fake_vault import generate

EXAMPLE = Path(__file__).resolve().parent.parent / "rules.example.toml"


def _real_like_vault(tmp_path: Path) -> Path:
    """manifest.json 이 없는 보관함(실제 보관함처럼 다뤄요). 내용은 가짜예요."""
    vault = tmp_path / "vault"
    note = vault / "02-Notes" / "개발" / "a.md"
    note.parent.mkdir(parents=True)
    note.write_text("---\ntype: Dev\ntags: [dev]\n---\n본문\n", encoding="utf-8")
    return vault


def test_stats_path_lists_only_to_local_json(tmp_path, capsys):
    vault = _real_like_vault(tmp_path)
    out = tmp_path / "stats.json"
    for flag in ("--notes-out", "--review-out"):
        for bad in ("notes.json", "notes.sample.json"):
            assert main(["stats", str(vault), "--out", str(out), flag, str(tmp_path / bad)]) == 2
            assert not (tmp_path / bad).exists()
    assert "local.json" in capsys.readouterr().err
    # 거부되면 통계 파일도 만들지 않아요
    assert not out.exists()
    ok = main([
        "stats", str(vault), "--out", str(out),
        "--notes-out", str(tmp_path / "p" / "notes.local.json"),
        "--review-out", str(tmp_path / "q" / "review.local.json"),
    ])
    assert ok == 0
    assert json.loads((tmp_path / "p" / "notes.local.json").read_text(encoding="utf-8"))[0]["folder"] == "02-Notes"
    assert (tmp_path / "q" / "review.local.json").exists()


def test_stats_fake_vault_may_write_sample(tmp_path):
    generate(tmp_path / "fv")
    code = main([
        "stats", str(tmp_path / "fv"), "--out", str(tmp_path / "s.json"), "--source", "sample",
        "--notes-out", str(tmp_path / "notes.sample.json"),
    ])
    assert code == 0
    stats = json.loads((tmp_path / "s.json").read_text(encoding="utf-8"))
    notes = json.loads((tmp_path / "notes.sample.json").read_text(encoding="utf-8"))
    assert stats["total"] == len(notes)
    # 웹으로 나가는 통계에는 노트 경로가 없어요
    assert not any(n["path"] in json.dumps(stats, ensure_ascii=False) for n in notes)


def test_eval_and_attack_pass_on_fake_vault(tmp_path, capsys):
    generate(tmp_path / "fv")
    assert main(["eval", str(tmp_path / "fv"), "--out", str(tmp_path / "eval.json")]) == 0
    assert json.loads((tmp_path / "eval.json").read_text(encoding="utf-8"))["leaks"] == 0
    assert main(["attack"]) == 0
    assert main(["attack", "--llm", "x", "--ollama-host", "http://example.com"]) == 2
    capsys.readouterr()


def test_check_rules_exit_codes(tmp_path, capsys):
    assert main(["check-rules", "--rules", str(EXAMPLE)]) == 0
    bad = tmp_path / "rules.local.toml"
    bad.write_text('default_level = "public"\nfolderz = []\n', encoding="utf-8")
    assert main(["check-rules", "--rules", str(bad)]) == 1
    out = capsys.readouterr().out
    assert "folderz" in out and "오류 2개" in out
    # 규칙에 오류가 있으면 보관함 검사는 건너뛰어요
    assert main(["check-rules", "--rules", str(bad), "--vault", str(_real_like_vault(tmp_path))]) == 1
    assert main(["check-rules", "--rules", str(EXAMPLE), "--vault", str(tmp_path / "vault")]) == 0
