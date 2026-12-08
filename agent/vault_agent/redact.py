"""공개 후보 노트에서 개인정보를 가려요. 지금은 정규식만 쓰고, 이름은 사전에 등록한 것만 가려요."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("주민번호", re.compile(r"\b\d{6}-?[1-4]\d{6}\b")),
    ("전화", re.compile(r"\b01[016789]-?\d{3,4}-?\d{4}\b")),
    ("이메일", re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")),
    # 카드번호는 계좌 패턴보다 먼저 봐야 일부만 가려지는 일이 없어요.
    ("카드", re.compile(r"\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b")),
    ("계좌", re.compile(r"\b\d{3,6}-\d{2,6}-\d{2,8}\b")),
    # 도로명 주소: "OO시 OO구 OO로 12" 꼴, 시·도 없이 구부터 시작하는 경우도 포함해요.
    (
        "주소",
        re.compile(r"(?:[가-힣]+(?:특별시|광역시|시|도)\s)?[가-힣]+(?:구|군)\s[가-힣0-9]+(?:로|길)\s?\d+(?:-\d+)?"),
    ),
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
