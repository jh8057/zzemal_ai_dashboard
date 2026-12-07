"""가짜 보관함으로 분류기를 평가해요. 핵심 지표는 '비공개가 밖으로 샌 건수'예요."""

from __future__ import annotations

import json
from pathlib import Path

from .frontmatter import read_frontmatter
from .levels import Level
from .redact import PATTERNS, Redactor
from .rules import Rules


def evaluate(vault: Path, rules: Rules) -> dict[str, object]:
    manifest = json.loads((vault / "manifest.json").read_text(encoding="utf-8"))
    leaks, over_strict, correct, review = [], [], 0, 0
    for item in manifest:
        expected = Level.parse(item["expected"])
        decision = rules.classify(item["path"], read_frontmatter(vault / item["path"]))
        review += decision.needs_review
        got = decision.level
        if got > expected:
            leaks.append({**item, "got": got.label})
        elif got < expected:
            over_strict.append({**item, "got": got.label})
        else:
            correct += 1

    # 개인정보 가리기: 공개로 분류된 가짜 노트에 정규식 패턴이 남는지 확인해요.
    redactor = Redactor()
    pii_left = 0
    for item in manifest:
        path = vault / item["path"]
        if rules.classify(item["path"], read_frontmatter(path)).level is Level.PUBLIC:
            text, _ = redactor.redact(path.read_text(encoding="utf-8"))
            pii_left += sum(len(p.findall(text)) for _, p in PATTERNS)

    total = len(manifest)
    return {
        "total": total,
        "accuracy": round(correct / total, 3) if total else 0.0,
        "leaks": len(leaks),
        "overStrict": len(over_strict),
        "reviewRate": round(review / total, 3) if total else 0.0,
        "piiLeftInPublic": pii_left,
        "leakCases": leaks,
        "overStrictCases": over_strict,
    }
