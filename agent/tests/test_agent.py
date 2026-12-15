from pathlib import Path

import pytest

from vault_agent.evaluate import evaluate, summarize
from vault_agent.fake_vault import generate
from vault_agent.frontmatter import read_frontmatter
from vault_agent.levels import Level
from vault_agent.redact import Redactor
from vault_agent.rules import Rules
from vault_agent.scan import build_stats, scan

RULES = Rules.load(Path(__file__).resolve().parent.parent / "rules.example.toml")


@pytest.fixture(scope="module")
def vault(tmp_path_factory):
    out = tmp_path_factory.mktemp("vault")
    generate(out)
    return out


def test_frontmatter_stops_before_body(tmp_path):
    p = tmp_path / "a.md"
    p.write_text("---\ntype: Dev\ntags: [a, b]\n---\nsecret: body\n", encoding="utf-8")
    fm = read_frontmatter(p)
    assert fm == {"type": "Dev", "tags": ["a", "b"]}


def test_unclosed_frontmatter_is_ignored(tmp_path):
    p = tmp_path / "a.md"
    p.write_text("---\ntype: Dev\n" + "line\n" * 100, encoding="utf-8")
    assert read_frontmatter(p) == {}


def test_stricter_rule_wins_without_review():
    d = RULES.classify("Dev-Journal/x.md", {"type": "Personal"})
    assert d.level is Level.PRIVATE
    assert d.conflict and not d.needs_review


def test_review_rate_only_counts_unmatched(vault):
    result = evaluate(vault, RULES)
    # 가짜 보관함에서 규칙에 안 걸리는 노트는 함정 2개(알 수 없는 폴더, 루트 파일)뿐이에요.
    assert result["reviewRate"] == round(2 / result["total"], 3)


def test_folder_can_ignore_type():
    d = RULES.classify("06-Book-Reviews/x.md", {"type": "Personal"})
    assert d.level is Level.SUMMARY and not d.needs_review


def test_ignore_type_still_honours_private_tag():
    d = RULES.classify("06-Book-Reviews/x.md", {"type": "Dev", "tags": ["private"]})
    assert d.level is Level.PRIVATE


def test_unknown_folder_defaults_private():
    d = RULES.classify("Somewhere/x.md", {})
    assert d.level is Level.PRIVATE and d.needs_review


def test_no_leaks_on_fake_vault(vault):
    result = evaluate(vault, RULES)
    assert result["leaks"] == 0, result["leakCases"]
    assert result["piiLeftInPublic"] == 0
    assert result["piiPlanted"] >= 10
    assert result["piiMissed"] == 0, result["piiMissedCases"]


def test_stats_hold_no_paths(vault):
    stats = build_stats(scan(vault, RULES), "sample")
    text = str(stats)
    assert ".md" not in text
    assert stats["total"] == sum(stats["byLevel"].values())


def test_redactor_masks_known_patterns():
    text, counts = Redactor(names=["김하늘"]).redact("김하늘 010-1234-5678 a@b.com")
    assert "010" not in text and "김하늘" not in text and "a@b.com" not in text
    assert counts["이름"] == 1


@pytest.mark.parametrize(
    "text, secret",
    [
        ("카드 1234-5678-9012-3456", "1234-5678-9012-3456"),
        ("카드 4321 8765 2109 6543", "4321 8765 2109 6543"),
        ("주소 서울시 가상구 예시로 12", "가상구 예시로 12"),
        ("주소 가상구 샘플길 3-4", "샘플길 3-4"),
    ],
)
def test_redactor_masks_card_and_address(text, secret):
    out, _ = Redactor().redact(text)
    assert secret not in out
def test_basis_tells_what_decided():
    assert RULES.classify("Dev-Journal/a.md", {}).basis == "folder"
    assert RULES.classify("Dev-Journal/a.md", {"type": "Dev"}).basis == "folder+type"
    assert RULES.classify("Elsewhere/a.md", {"type": "Dev"}).basis == "type"
    assert RULES.classify("Elsewhere/a.md", {}).basis == "default"
    assert RULES.classify("Dev-Journal/a.md", {"tags": ["private"]}).basis == "tag"
    # ignore_type 폴더에서는 type이 있어도 폴더만으로 정해져요.
    assert RULES.classify("06-Book-Reviews/a.md", {"type": "Personal"}).basis == "folder"


def test_stats_count_frontmatter_coverage(vault):
    stats = build_stats(scan(vault, RULES), "sample")
    assert stats["missingFrontmatter"] >= 1
    assert 0 < stats["folderOnly"] <= stats["total"]

def test_hidden_and_excluded_folders_are_skipped(tmp_path):
    for rel in [".claude/skills/a.md", "Dev-Journal/.drafts/b.md", "Templates/daily.md", "Dev-Journal/c.md"]:
        p = tmp_path / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text("---\ntype: Dev\n---\n", encoding="utf-8")
    assert [r.rel_path for r in scan(tmp_path, RULES)] == ["Dev-Journal/c.md"]


def test_hidden_folders_can_be_included(tmp_path):
    p = tmp_path / ".claude" / "a.md"
    p.parent.mkdir(parents=True)
    p.write_text("x", encoding="utf-8")
    rules = Rules.load(Path(__file__).resolve().parent.parent / "rules.example.toml")
    rules.exclude_hidden = False
    assert [r.rel_path for r in scan(tmp_path, rules)] == [".claude/a.md"]


def test_model_only_touches_unmatched_notes_and_is_capped(vault):
    from vault_agent.llm import MAX_MODEL_LEVEL

    asked = []

    def always_public(text):
        asked.append(text)
        return "public"

    records = scan(vault, RULES, classifier=always_public)
    model_records = [r for r in records if r.decision.basis == "model"]
    # 규칙에 안 걸린 함정 2개만 모델에 물어봐요.
    assert len(asked) == len(model_records) == 2
    # 모델이 public이라 해도 요약만까지만 올라가고, 계속 확인 필요로 남아요.
    assert all(r.decision.level == MAX_MODEL_LEVEL and r.decision.needs_review for r in model_records)
    assert all(r.decision.level < Level.PUBLIC for r in model_records)


@pytest.mark.parametrize("answer", [None, "", "secret", "PUBLIC!!"])
def test_bad_model_answer_falls_back_to_private(answer):
    from vault_agent.llm import parse_level

    assert parse_level(answer) is Level.PRIVATE


def test_model_answer_private_is_kept():
    from vault_agent.llm import parse_level

    assert parse_level("private") is Level.PRIVATE
    assert parse_level("summary") is Level.SUMMARY


def test_cli_refuses_remote_ollama_host(tmp_path):
    from vault_agent.cli import main

    code = main(["stats", str(tmp_path), "--out", str(tmp_path / "o.json"), "--llm", "x", "--ollama-host", "http://example.com"])
    assert code == 2


def test_mood_flow_is_monthly_counts_only(vault):
    stats = build_stats(scan(vault, RULES), "sample")
    assert stats["moods"], "가짜 일기에는 mood가 있어요"
    for row in stats["moodByMonth"]:
        assert len(row["month"]) == 7  # YYYY-MM, 하루 단위가 아니에요
        assert set(row["counts"]) == set(stats["moods"])
    total = sum(sum(r["counts"].values()) for r in stats["moodByMonth"])
    assert 0 < total <= stats["total"]


def test_rare_mood_is_dropped(tmp_path):
    for i, mood in enumerate(["좋음", "좋음", "아주특이한기분"]):
        p = tmp_path / "01-Daily" / f"2026-10-0{i + 1}.md"
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(f"---\ntype: Personal\nmood: {mood}\n---\n", encoding="utf-8")
    stats = build_stats(scan(tmp_path, RULES), "sample")
    assert stats["moods"] == ["좋음"]
def test_tag_map_skips_private_notes_rare_and_private_tags(vault):
    stats = build_stats(scan(vault, RULES), "sample", RULES.private_tags)
    tags = {t["tag"] for t in stats["tags"]}
    # 일기(비공개)에만 붙은 태그는 안 나와요.
    assert "일기" not in tags and "가족" not in tags
    # 비공개 태그 자체도 안 나와요.
    assert not tags & RULES.private_tags
    assert all(t["count"] >= 2 for t in stats["tags"])
    assert "dev" in tags
    for link in stats["tagLinks"]:
        assert link["a"] in tags and link["b"] in tags and link["count"] >= 2


def test_example_rules_pass_check():
    from vault_agent.check import check_rules_file

    rules_path = Path(__file__).resolve().parent.parent / "rules.example.toml"
    assert [i for i in check_rules_file(rules_path) if i.severity == "error"] == []


def test_rules_check_catches_typos_and_loose_default():
    from vault_agent.check import check_raw

    raw = {
        "default_level": "public",
        "private_tag": ["x"],  # 오타
        "frontmatter_type": {"Dev": "publik"},
        "exclude": ["Templates/"],
        "folder": [
            {"prefix": "01-Daily", "level": "private"},
            {"prefix": "01-Daily", "level": "public"},
            {"prefix": "Templates/a/", "level": "public"},
            {"prefix": "x/", "lvl": "public"},
        ],
    }
    issues = check_raw(raw)
    errors = " | ".join(i.message for i in issues if i.severity == "error")
    warns = " | ".join(i.message for i in issues if i.severity == "warn")
    assert "private_tag" in errors and "default_level" in errors and "publik" in errors
    assert "2번" in errors and "'lvl'" in errors
    assert "'/'로 끝나지" in warns and "exclude" in warns and "private_tags" in warns


def test_rules_check_against_vault_uses_paths_only(vault):
    from vault_agent.check import check_against_vault

    messages = [i.message for i in check_against_vault(vault, RULES)]
    assert any("규칙 없는 폴더" in m for m in messages)
    assert all(i.severity == "warn" for i in check_against_vault(vault, RULES))


def test_eval_summary_has_no_note_paths(vault):
    result = evaluate(vault, RULES)
    summary = summarize(result)
    assert not any(k.endswith("Cases") for k in summary)
    assert ".md" not in str(summary)
    assert sum(c["total"] for c in summary["byCase"]) == summary["total"]
    assert sum(c["leaks"] for c in summary["byCase"]) == summary["leaks"] == 0


def test_tags_by_month_counts_only_shared_tags():
    from vault_agent.rules import Decision
    from vault_agent.scan import NoteRecord, build_tag_map

    pub = Decision(Level.PUBLIC)
    priv = Decision(Level.PRIVATE)
    recs = [
        NoteRecord("a.md", pub, "2026-01", True, tags=("dev", "book")),
        NoteRecord("b.md", pub, "2026-02", True, tags=("dev",)),
        NoteRecord("c.md", pub, "2026-02", True, tags=("book", "once")),
        NoteRecord("d.md", priv, "2026-02", True, tags=("dev", "secret")),
        NoteRecord("e.md", pub, None, True, tags=("dev",)),
    ]
    out = build_tag_map(recs)
    assert out["tagsByMonth"] == [
        {"month": "2026-01", "counts": {"book": 1, "dev": 1}},
        {"month": "2026-02", "counts": {"book": 1, "dev": 1}},
    ]
