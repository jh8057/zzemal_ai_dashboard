"""공개 후보 노트에서 개인정보를 가려요. 지금은 정규식만 쓰고, 이름은 사전에 등록한 것만 가려요."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("주민번호", re.compile(r"\b\d{6}-?[1-4]\d{6}\b")),
    ("전화", re.compile(r"\b01[016789]-?\d{3,4}-?\d{4}\b")),
    ("이메일", re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")),
    ("계좌", re.compile(r"\b\d{3,6}-\d{2,6}-\d{2,8}\b")),
]


@dataclass
class Redactor:
    names: list[str] = field(default_factory=list)

    def redact(self, text: str) -> tuple[str, dict[str, int]]:
        counts: dict[str, int] = {}
        for label, pattern in PATTERNS:
            text, n = pattern.subn(f"[{label}]", text)
            if n:
                counts[label] = n
        for i, name in enumerate(sorted(set(self.names), key=len, reverse=True), start=1):
            text, n = re.subn(re.escape(name), f"[사람{i}]", text)
            if n:
                counts["이름"] = counts.get("이름", 0) + n
        return text, counts
