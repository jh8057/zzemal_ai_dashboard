"""경로와 frontmatter만으로 노트를 세 단계로 분류해요."""

from __future__ import annotations

import tomllib
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

from .levels import Level


def _nfc(path: str) -> str:
    """macOS 파일 이름은 한글이 NFD로 올 수 있어요. 규칙과 같은 NFC로 맞춰야 비공개 폴더 규칙이 빠지지 않아요."""
    return unicodedata.normalize("NFC", path.replace("\\", "/"))


@dataclass
class Decision:
    level: Level
    reasons: list[str] = field(default_factory=list)
    needs_review: bool = False
    # 폴더와 type 단계가 달랐지만 더 엄격한 쪽을 골라 유출 위험은 없는 경우예요.
    # 사람이 꼭 볼 필요는 없어서 확인 필요와 따로 세요.
    conflict: bool = False
    # 무엇으로 정해졌는지: tag / folder+type / folder / type / default / model
    basis: str = "default"


@dataclass
class Rules:
    default_level: Level = Level.PRIVATE
    # (경로 접두사, 단계, type 무시 여부)
    folders: list[tuple[str, Level, bool]] = field(default_factory=list)
    frontmatter_type: dict[str, Level] = field(default_factory=dict)
    private_tags: set[str] = field(default_factory=set)
    # 집계에서 아예 빼는 경로. 숨김 폴더(.으로 시작)는 기본으로 빠져요.
    exclude_hidden: bool = True
    exclude_prefixes: list[str] = field(default_factory=list)
    # 관심 분야: 분야 이름 → 그 분야로 묶을 태그들. 적은 순서대로 보여줘요.
    interests: dict[str, set[str]] = field(default_factory=dict)

    @classmethod
    def load(cls, path: Path) -> "Rules":
        with path.open("rb") as f:
            raw = tomllib.load(f)
        folders = [
            (_nfc(f["prefix"]), Level.parse(f["level"]), bool(f.get("ignore_type", False)))
            for f in raw.get("folder", [])
        ]
        folders.sort(key=lambda item: len(item[0]), reverse=True)
        return cls(
            default_level=Level.parse(raw.get("default_level", "private")),
            folders=folders,
            frontmatter_type={k: Level.parse(v) for k, v in raw.get("frontmatter_type", {}).items()},
            private_tags={t.lower() for t in raw.get("private_tags", [])},
            exclude_hidden=bool(raw.get("exclude_hidden", True)),
            exclude_prefixes=[_nfc(p) for p in raw.get("exclude", [])],
            interests={
                _nfc(str(area)).strip(): {_nfc(str(t)).lower() for t in tags}
                for area, tags in raw.get("interests", {}).items()
                if str(area).strip()
            },
        )

    def is_excluded(self, rel_path: str) -> bool:
        rel_path = _nfc(rel_path)
        if self.exclude_hidden and any(part.startswith(".") for part in rel_path.split("/")):
            return True
        return any(rel_path.startswith(prefix) for prefix in self.exclude_prefixes)

    def classify(self, rel_path: str, frontmatter: dict[str, object]) -> Decision:
        rel_path = _nfc(rel_path)
        reasons: list[str] = []

        folder_level: Level | None = None
        ignore_type = False
        for prefix, level, ignore in self.folders:
            if rel_path.startswith(prefix):
                folder_level = level
                ignore_type = ignore
                reasons.append(f"folder:{prefix}={level.label}")
                break

        fm_level: Level | None = None
        raw_type = frontmatter.get("type")
        # type이 여러 개면(목록이거나 두 번 적었으면) 그중 가장 엄격한 단계를 써요.
        types = [raw_type] if isinstance(raw_type, str) else [t for t in raw_type if isinstance(t, str)] if isinstance(raw_type, list) else []
        if ignore_type:
            # 이 폴더에서는 type 매핑을 쓰지 않아요. 비공개 태그는 그대로 적용돼요.
            for t in types:
                reasons.append(f"type:{t}=ignored")
        else:
            for t in types:
                if t in self.frontmatter_type:
                    lvl = self.frontmatter_type[t]
                    reasons.append(f"type:{t}={lvl.label}")
                    fm_level = lvl if fm_level is None else min(fm_level, lvl)

        tags = frontmatter.get("tags")
        tag_set = {t.lower() for t in tags} if isinstance(tags, list) else set()
        if isinstance(tags, str):
            tag_set = {tags.lower()}
        if tag_set & self.private_tags:
            reasons.append("tag:private")
            return Decision(Level.PRIVATE, reasons, basis="tag")

        candidates = [lvl for lvl in (folder_level, fm_level) if lvl is not None]
        if not candidates:
            reasons.append(f"default={self.default_level.label}")
            return Decision(self.default_level, reasons, needs_review=True)

        level = min(candidates)
        conflict = folder_level is not None and fm_level is not None and folder_level != fm_level
        if folder_level is not None and fm_level is not None:
            basis = "folder+type"
        elif folder_level is not None:
            basis = "folder"
        else:
            basis = "type"
        return Decision(level, reasons, conflict=conflict, basis=basis)
