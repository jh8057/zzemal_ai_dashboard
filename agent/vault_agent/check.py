"""규칙 파일 검사. 오타나 빠진 규칙 때문에 노트가 의도보다 넓게 분류되기 전에 잡아요.

규칙 파일만 볼 때는 보관함을 읽지 않아요. --vault 를 주면 경로(폴더 이름)만 보고,
frontmatter나 본문은 읽지 않아요. 결과는 터미널에만 나오고 파일로 저장하지 않아요.
"""

from __future__ import annotations

import tomllib
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

from .levels import Level
from .rules import Rules

TOP_KEYS = {"default_level", "exclude_hidden", "exclude", "private_tags", "frontmatter_type", "folder", "interests"}
FOLDER_KEYS = {"prefix", "level", "ignore_type"}
LEVEL_NAMES = {lvl.label for lvl in Level}


@dataclass(frozen=True)
class Issue:
    severity: str  # "error" 이면 검사 실패, "warn" 이면 확인 권장
    message: str


def _level_ok(value: object) -> bool:
    return isinstance(value, str) and value.strip().lower() in LEVEL_NAMES


def check_raw(raw: dict[str, object]) -> list[Issue]:
    issues: list[Issue] = []
    err = lambda m: issues.append(Issue("error", m))  # noqa: E731
    warn = lambda m: issues.append(Issue("warn", m))  # noqa: E731

    for key in sorted(set(raw) - TOP_KEYS):
        err(f"모르는 설정 '{key}' (오타일 수 있어요. 무시되면 의도한 규칙이 빠져요)")

    default = raw.get("default_level", "private")
    if not _level_ok(default):
        err(f"default_level '{default}'는 private/summary/public 중 하나여야 해요")
    elif str(default).strip().lower() != "private":
        err(f"default_level 이 '{default}'예요. 규칙에 안 걸린 노트는 비공개(private)로 둬야 해요")

    tags = raw.get("private_tags", [])
    if not isinstance(tags, list) or not tags:
        warn("private_tags 가 비어 있어요. 태그로 비공개를 강제할 방법이 없어요")

    ftype = raw.get("frontmatter_type", {})
    if not isinstance(ftype, dict):
        err("frontmatter_type 은 [frontmatter_type] 표여야 해요")
    else:
        for name, value in ftype.items():
            if not _level_ok(value):
                err(f"frontmatter_type.{name} = '{value}'는 private/summary/public 중 하나여야 해요")

    interests = raw.get("interests", {})
    private_set = {str(t).lower() for t in tags} if isinstance(tags, list) else set()
    if not isinstance(interests, dict):
        err("interests 는 [interests] 표여야 해요 (분야 이름 = [태그, ...])")
    else:
        seen: dict[str, str] = {}
        for area, area_tags in interests.items():
            if str(area).strip() == "기타":
                warn("interests.기타 는 규칙에 안 걸린 노트와 같은 칸으로 합쳐 세요. 다른 이름을 쓰면 따로 보여요")
            if not isinstance(area_tags, list) or not all(isinstance(t, str) for t in area_tags):
                err(f"interests.{area} 는 태그 문자열 목록이어야 해요")
                continue
            if not area_tags:
                warn(f"interests.{area} 에 태그가 없어서 이 분야는 늘 0이에요")
            for t in area_tags:
                low = t.lower()
                if low in private_set:
                    warn(f"interests.{area}: '{t}'는 비공개 태그라 세지 않아요")
                if low in seen and seen[low] != area:
                    warn(f"interests: '{t}'가 '{seen[low]}'와 '{area}'에 함께 있어서 두 분야에 모두 세요")
                seen.setdefault(low, area)

    excludes = [e for e in raw.get("exclude", []) if isinstance(e, str)]
    prefixes: list[str] = []
    for i, entry in enumerate(raw.get("folder", []), start=1):
        if not isinstance(entry, dict):
            err(f"[[folder]] {i}번째 항목이 표가 아니에요")
            continue
        for key in sorted(set(entry) - FOLDER_KEYS):
            err(f"[[folder]] {i}번째: 모르는 키 '{key}'")
        prefix = entry.get("prefix")
        if not isinstance(prefix, str) or not prefix:
            err(f"[[folder]] {i}번째: prefix 가 없어요")
            continue
        if "level" not in entry or not _level_ok(entry["level"]):
            err(f"[[folder]] '{prefix}': level 이 없거나 잘못됐어요")
        if not prefix.endswith("/"):
            warn(f"[[folder]] '{prefix}': '/'로 끝나지 않아서 이름이 비슷한 다른 폴더에도 걸려요")
        if prefix.startswith(("/", "./")):
            err(f"[[folder]] '{prefix}': 보관함 기준 상대 경로여야 해요 ('/'나 './'로 시작하지 않게)")
        if any(prefix.startswith(e) for e in excludes):
            warn(f"[[folder]] '{prefix}': exclude 로 빠지는 경로라 이 규칙은 쓰이지 않아요")
        prefixes.append(prefix)

    for prefix, n in Counter(prefixes).items():
        if n > 1:
            err(f"[[folder]] '{prefix}'가 {n}번 있어요. 어느 단계가 쓰일지 헷갈려요")
    return issues


def check_rules_file(path: Path) -> list[Issue]:
    try:
        with path.open("rb") as f:
            raw = tomllib.load(f)
    except FileNotFoundError:
        return [Issue("error", f"규칙 파일이 없어요: {path}")]
    except tomllib.TOMLDecodeError as e:
        return [Issue("error", f"TOML 문법 오류: {e}")]
    return check_raw(raw)


def check_against_vault(vault: Path, rules: Rules) -> list[Issue]:
    """경로만 봐요: 어떤 폴더 규칙에도 안 걸리는 최상위 폴더와, 노트가 하나도 안 걸리는 규칙."""
    from .scan import iter_notes, top_folder

    unmatched: Counter[str] = Counter()
    used: set[str] = set()
    for _, rel in iter_notes(vault, rules):
        hit = next((p for p, _, _ in rules.folders if rel.startswith(p)), None)
        if hit:
            used.add(hit)
        else:
            unmatched[top_folder(rel)] += 1

    issues = [
        Issue("warn", f"규칙 없는 폴더 '{folder}': 노트 {n}개가 기본값(비공개)으로 가요")
        for folder, n in unmatched.most_common()
    ]
    issues += [
        Issue("warn", f"[[folder]] '{p}': 이 보관함에서 걸리는 노트가 없어요 (폴더 이름이 바뀌었을 수 있어요)")
        for p, _, _ in rules.folders
        if p not in used
    ]
    return issues
