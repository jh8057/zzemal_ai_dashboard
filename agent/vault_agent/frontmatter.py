"""frontmatter만 읽어요. 닫는 '---'를 만나면 바로 멈추고, 본문은 절대 읽지 않아요."""

from __future__ import annotations

from pathlib import Path

MAX_FRONTMATTER_LINES = 60


def read_frontmatter(path: Path) -> dict[str, object]:
    with path.open("r", encoding="utf-8", errors="replace") as f:
        first = f.readline()
        if first.strip() != "---":
            return {}
        lines: list[str] = []
        for _ in range(MAX_FRONTMATTER_LINES):
            line = f.readline()
            if not line or line.strip() == "---":
                break
            lines.append(line.rstrip("\n"))
        else:
            # 닫는 줄을 못 찾으면 본문일 수 있으니 버려요.
            return {}
    return parse_simple_yaml(lines)


def parse_simple_yaml(lines: list[str]) -> dict[str, object]:
    """Obsidian frontmatter에서 쓰는 단순한 형태만 지원해요: key: value, key: [a, b], key:\n  - a"""
    data: dict[str, object] = {}
    current_list_key: str | None = None
    for raw in lines:
        if not raw.strip() or raw.lstrip().startswith("#"):
            continue
        stripped = raw.strip()
        if stripped.startswith("- ") and current_list_key:
            value = data.setdefault(current_list_key, [])
            if isinstance(value, list):
                value.append(_clean(stripped[2:]))
            continue
        if ":" not in raw:
            continue
        key, _, value = raw.partition(":")
        key = key.strip()
        value = value.strip()
        if not value:
            data[key] = []
            current_list_key = key
            continue
        current_list_key = None
        if value.startswith("[") and value.endswith("]"):
            data[key] = [_clean(v) for v in value[1:-1].split(",") if v.strip()]
        else:
            data[key] = _clean(value)
    return data


def _clean(value: str) -> str:
    return value.strip().strip("'\"").lstrip("#")
