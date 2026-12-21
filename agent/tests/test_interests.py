"""관심 분야 묶기: 가짜 보관함과 손으로 만든 노트만 써요."""

from pathlib import Path

from vault_agent.check import check_raw
from vault_agent.fake_vault import generate
from vault_agent.rules import Rules
from vault_agent.scan import OTHER_AREA, build_note_index, build_stats, scan

RULES = Rules.load(Path(__file__).resolve().parent.parent / "rules.example.toml")


def _note(root: Path, rel: str, fm: str) -> None:
    p = root / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(f"---\n{fm}\n---\n본문\n", encoding="utf-8")


def test_example_rules_load_interests():
    assert "독서" in RULES.interests
    assert "book" in RULES.interests["독서"]


def test_areas_match_note_index(tmp_path):
    generate(tmp_path)
    records = scan(tmp_path, RULES)
    stats = build_stats(records, "sample", RULES.private_tags, RULES.interests)
    notes = build_note_index(records, RULES.interests, RULES.private_tags)
    block = stats["interests"]
    assert block["areas"], "가짜 보관함에는 분야가 있어야 해요"
    for a in block["areas"]:
        # 대시보드 숫자와 노트 목록(분야로 거르기)이 같아요
        assert sum(1 for n in notes if a["area"] in n["areas"]) == a["count"]
    assert block["tagged"] == sum(1 for n in notes if n["areas"])
    for row in block["byMonth"]:
        for area, n in row["counts"].items():
            assert sum(1 for x in notes if x["month"] == row["month"] and area in x["areas"]) == n
    # 비공개 노트는 어느 분야에도 들지 않아요
    assert all(not n["areas"] for n in notes if n["level"] == "private")


def test_private_tags_rare_areas_and_other(tmp_path):
    rules = Rules.load(Path(__file__).resolve().parent.parent / "rules.example.toml")
    rules.interests = {"독서": {"book"}, "운동": {"run"}}
    for i in range(3):
        _note(tmp_path, f"06-Book-Reviews/b{i}.md", "type: Like\ntags: [book]")
    # 비공개 태그만 있는 노트는 분야 없음
    _note(tmp_path, "06-Book-Reviews/secret.md", "type: Like\ntags: [private]")
    # 운동은 한 번뿐이라 빠져요
    _note(tmp_path, "02-Notes/개발/r.md", "type: Dev\ntags: [run]")
    # 규칙에 없는 태그는 기타
    _note(tmp_path, "02-Notes/개발/x1.md", "type: Dev\ntags: [misc]")
    _note(tmp_path, "02-Notes/개발/x2.md", "type: Dev\ntags: [misc2]")
    block = build_stats(scan(tmp_path, rules), "sample", rules.private_tags, rules.interests)["interests"]
    names = [a["area"] for a in block["areas"]]
    assert names == ["독서", OTHER_AREA]  # 기타는 늘 맨 끝
    other = block["areas"][1]
    assert other["count"] == 2 and other["tags"] == []
    assert block["tagged"] == 6


def test_no_interests_rule_means_no_block(tmp_path):
    generate(tmp_path)
    rules = Rules.load(Path(__file__).resolve().parent.parent / "rules.example.toml")
    rules.interests = {}
    assert "interests" not in build_stats(scan(tmp_path, rules), "sample", rules.private_tags, rules.interests)


def test_check_rules_interests():
    issues = check_raw({"private_tags": ["private"], "interests": {"A": ["x", "private"], "B": ["x"], "C": "y"}})
    text = " ".join(i.message for i in issues)
    assert "비공개 태그" in text
    assert "두 분야" in text
    assert "문자열 목록" in text
    assert check_raw({"private_tags": ["p"], "interests": []})[0].severity == "error"


def test_configured_other_area_is_not_duplicated(tmp_path):
    rules = Rules.load(Path(__file__).resolve().parent.parent / "rules.example.toml")
    rules.interests = {"독서": {"book"}, OTHER_AREA: {"misc"}}
    for i in range(2):
        _note(tmp_path, f"06-Book-Reviews/b{i}.md", "type: Like\ntags: [book]")
        _note(tmp_path, f"02-Notes/개발/m{i}.md", "type: Dev\ntags: [misc]")
        _note(tmp_path, f"02-Notes/개발/u{i}.md", "type: Dev\ntags: [unmatched]")
    block = build_stats(scan(tmp_path, rules), "sample", rules.private_tags, rules.interests)["interests"]
    names = [a["area"] for a in block["areas"]]
    assert names == ["독서", OTHER_AREA]
    assert block["areas"][1]["count"] == 4
    assert any("기타" in i.message for i in check_raw({"private_tags": ["p"], "interests": {"기타": ["x"]}}))


def test_tied_tags_sorted_by_name(tmp_path):
    """같은 수의 태그는 이름 순이라, 실행할 때마다(해시 순서가 달라도) 결과가 같아요."""
    rules = Rules.load(Path(__file__).resolve().parent.parent / "rules.example.toml")
    rules.interests = {"웹": {"web", "nextjs", "css", "a11y"}}
    for i in range(2):
        _note(tmp_path, f"02-Notes/개발/w{i}.md", "type: Dev\ntags: [web, nextjs, css, a11y]")
    block = build_stats(scan(tmp_path, rules), "sample", rules.private_tags, rules.interests)["interests"]
    assert [t["tag"] for t in block["areas"][0]["tags"]] == ["a11y", "css", "nextjs", "web"]
