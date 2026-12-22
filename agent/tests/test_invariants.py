"""무작위 입력 수천 개로 분류기와 통계의 불변식을 확인해요. 실제 자료는 쓰지 않아요.

예시 테스트는 "이 경우엔 이렇게"를 보지만, 여기서는 어떤 입력이 와도 깨지면 안 되는 성질을 봐요.
시드를 고정해서 실패하면 같은 입력으로 다시 재현할 수 있어요.
"""

import json
import random
from pathlib import Path

from vault_agent.levels import Level
from vault_agent.rules import Rules
from vault_agent.scan import build_stats, scan

RULES = Rules.load(Path(__file__).resolve().parent.parent / "rules.example.toml")
SEED = 20261212
CASES = 3000

TYPES = [*RULES.frontmatter_type, "Unknown", "dev", "", None, 3]
TAGS = ["dev", "python", "독서", "Private", "PRIVATE", "비공개", "일기", "여행"]
FOLDERS = [p for p, _, _ in RULES.folders] + ["Random/", "", "01-Daily-old/", "02-Notes/"]


def random_note(rng: random.Random) -> tuple[str, dict[str, object]]:
    path = f"{rng.choice(FOLDERS)}{rng.choice(['', '하위/', 'a/b/'])}note-{rng.randrange(10**6)}.md"
    fm: dict[str, object] = {}
    if rng.random() < 0.7:
        fm["type"] = rng.choice(TYPES)
    if rng.random() < 0.5:
        tags = rng.sample(TAGS, rng.randint(0, 3))
        fm["tags"] = tags if rng.random() < 0.8 else (tags[0] if tags else "")
    return path, fm


def signals(path: str, fm: dict[str, object]) -> tuple[Level | None, Level | None, bool]:
    """규칙 파일에서 직접 계산한 폴더 단계, type 단계, 비공개 태그 여부."""
    folder, ignore = None, False
    for prefix, level, ign in RULES.folders:  # 이미 긴 접두사 순
        if path.startswith(prefix):
            folder, ignore = level, ign
            break
    t = fm.get("type")
    ftype = RULES.frontmatter_type.get(t) if isinstance(t, str) and not ignore else None
    raw = fm.get("tags")
    tags = {raw.lower()} if isinstance(raw, str) else {x.lower() for x in raw} if isinstance(raw, list) else set()
    return folder, ftype, bool(tags & RULES.private_tags)


def test_classify_never_looser_than_any_signal():
    rng = random.Random(SEED)
    for _ in range(CASES):
        path, fm = random_note(rng)
        d = RULES.classify(path, fm)
        folder, ftype, private_tag = signals(path, fm)
        context = f"{path} {fm} -> {d}"
        if private_tag:
            assert d.level is Level.PRIVATE, context
            continue
        present = [lvl for lvl in (folder, ftype) if lvl is not None]
        if not present:
            # 아무 신호도 없으면 기본값(비공개)이고 확인 필요로 남아요.
            assert d.level is RULES.default_level is Level.PRIVATE and d.needs_review, context
        else:
            # 결과는 어떤 신호보다도 넓지 않고, 가장 엄격한 신호와 같아요.
            assert all(d.level <= lvl for lvl in present), context
            assert d.level == min(present), context
            assert not d.needs_review, context


def test_adding_private_tag_never_loosens():
    rng = random.Random(SEED + 1)
    for _ in range(CASES):
        path, fm = random_note(rng)
        before = RULES.classify(path, fm).level
        tagged = {**fm, "tags": [*(fm["tags"] if isinstance(fm.get("tags"), list) else []), "비공개"]}
        after = RULES.classify(path, tagged).level
        assert after is Level.PRIVATE and after <= before, (path, fm)


def test_frontmatter_can_only_tighten_a_folder_rule():
    """폴더 규칙이 있는 노트에 어떤 frontmatter를 붙여도 폴더 단계보다 넓어지지 않아요."""
    rng = random.Random(SEED + 2)
    for _ in range(CASES):
        path, fm = random_note(rng)
        folder, _, _ = signals(path, {})
        if folder is None:
            continue
        assert RULES.classify(path, fm).level <= folder, (path, fm)


def test_windows_paths_classify_the_same():
    rng = random.Random(SEED + 3)
    for _ in range(500):
        path, fm = random_note(rng)
        a = RULES.classify(path, fm)
        b = RULES.classify(path.replace("/", "\\"), fm)
        assert (a.level, a.needs_review, a.basis) == (b.level, b.needs_review, b.basis), path


def test_stats_never_contain_names_bodies_or_rare_values(tmp_path):
    """무작위 보관함을 만들어도 통계에 파일 이름·본문·드문 태그·비공개 노트 태그가 나오지 않아요."""
    rng = random.Random(SEED + 4)
    secrets, private_only_tag = [], "비밀태그"
    for i in range(300):
        path, fm = random_note(rng)
        token = f"tok{i:04d}x{rng.randrange(10**6)}"
        secrets.append(token)
        tags = fm.get("tags") if isinstance(fm.get("tags"), list) else []
        tags = [*tags, f"rare-{token}"]  # 노트마다 한 번만 나오는 태그
        folder, _, _ = signals(path, {})
        if folder is Level.PRIVATE:
            tags.append(private_only_tag)  # 비공개 폴더에서만, 여러 번 나오는 태그
        lines = ["---", f"type: {fm['type']}" if isinstance(fm.get("type"), str) and fm["type"] else "type: Note"]
        lines.append("tags: [" + ", ".join(tags) + "]")
        lines.append(f"mood: 기분-{token}")  # 한 번만 나오는 감정
        lines += ["---", f"본문 비밀 {token}"]
        file = tmp_path / path.replace(".md", f"-{token}.md")
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text("\n".join(lines) + "\n", encoding="utf-8")

    stats = build_stats(scan(tmp_path, RULES), "sample", RULES.private_tags)
    text = json.dumps(stats, ensure_ascii=False)
    assert stats["total"] > 0
    leaked = [t for t in secrets if t in text]
    assert not leaked, leaked[:5]
    assert ".md" not in text
    assert private_only_tag not in text
    shown = {t["tag"] for t in stats["tags"]} | {x for link in stats["tagLinks"] for x in (link["a"], link["b"])}
    assert not shown & RULES.private_tags
    assert all(t["count"] >= 2 for t in stats["tags"])
    # 달별 태그 수도 위에서 고른 태그만, 합이 전체 수를 넘지 않게
    by_month_tags = {t for row in stats["tagsByMonth"] for t in row["counts"]}
    assert by_month_tags <= {t["tag"] for t in stats["tags"]}
    assert stats["moods"] == []  # 감정은 모두 한 번씩만 나와서 전부 빠져요


def test_stats_have_no_day_level_dates(tmp_path):
    """통계에는 하루 단위 날짜가 없어요. 'YYYY-MM-DD'는 주별 흐름의 주 시작일(월요일)뿐이에요.

    '작동 방식' 화면의 "통계의 날짜는 월별·주별 합계와 달마다 요일별 합계까지만"을 지켜요.
    """
    import re
    from datetime import date

    from vault_agent.fake_vault import generate

    generate(tmp_path)
    stats = build_stats(scan(tmp_path, RULES), "sample", RULES.private_tags, RULES.interests)
    stats.pop("generatedAt", None)
    week_starts = {w["from"] for w in stats["byWeek"]}
    assert week_starts, "가짜 보관함에는 주별 흐름이 있어야 해요"
    assert all(date.fromisoformat(d).weekday() == 0 for d in week_starts)
    days = set(re.findall(r"\d{4}-\d{2}-\d{2}", json.dumps(stats, ensure_ascii=False)))
    assert days == week_starts
