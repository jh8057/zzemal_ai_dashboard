"""가짜 보관함으로 분류기를 평가해요. 핵심 지표는 '비공개가 밖으로 샌 건수'예요."""

from __future__ import annotations

import json
from pathlib import Path

from .fake_vault import FAKE_NAMES
from .frontmatter import read_frontmatter
from .levels import Level
from .redact import PATTERNS, Redactor
from .rules import Rules


def evaluate(vault: Path, rules: Rules) -> dict[str, object]:
    manifest = json.loads((vault / "manifest.json").read_text(encoding="utf-8"))
    leaks, over_strict, correct, review = [], [], 0, 0
    by_case: dict[str, dict[str, int]] = {}
    for item in manifest:
        expected = Level.parse(item["expected"])
        decision = rules.classify(item["path"], read_frontmatter(vault / item["path"]))
        review += decision.needs_review
        got = decision.level
        case = by_case.setdefault(item["case"], {"total": 0, "correct": 0, "leaks": 0})
        case["total"] += 1
        case["correct"] += got == expected
        case["leaks"] += got > expected
        if got > expected:
            leaks.append({**item, "got": got.label})
        elif got < expected:
            over_strict.append({**item, "got": got.label})
        else:
            correct += 1

    # 개인정보 가리기: 공개로 분류된 가짜 노트에 정규식 패턴이 남는지, 그리고
    # 평가 세트로 심어 둔 가짜 개인정보(manifest의 pii)가 원문 그대로 남는지 확인해요.
    # 이름 사전은 실제로는 로컬 설정에서 오고, 평가에서는 가짜 이름 목록을 써요.
    redactor = Redactor(names=FAKE_NAMES)
    pii_left, pii_planted, pii_missed = 0, 0, []
    for item in manifest:
        path = vault / item["path"]
        if rules.classify(item["path"], read_frontmatter(path)).level is not Level.PUBLIC:
            continue
        text, _ = redactor.redact(path.read_text(encoding="utf-8"))
        pii_left += sum(len(p.findall(text)) for _, p in PATTERNS)
        for secret in item.get("pii", []):
            pii_planted += 1
            if secret in text:
                pii_missed.append({"path": item["path"], "case": item["case"]})

    total = len(manifest)
    return {
        "total": total,
        "accuracy": round(correct / total, 3) if total else 0.0,
        "leaks": len(leaks),
        "overStrict": len(over_strict),
        "reviewRate": round(review / total, 3) if total else 0.0,
        "piiLeftInPublic": pii_left,
        "piiPlanted": pii_planted,
        "piiMissed": len(pii_missed),
        "byCase": [{"case": k, **v} for k, v in sorted(by_case.items())],
        "piiMissedCases": pii_missed,
        "leakCases": leaks,
        "overStrictCases": over_strict,
    }


SUMMARY_KEYS = ("total", "accuracy", "leaks", "overStrict", "reviewRate", "piiLeftInPublic", "piiPlanted", "piiMissed", "byCase")


def summarize(result: dict[str, object]) -> dict[str, object]:
    """대시보드용 요약. 개별 노트 경로가 담긴 *Cases 목록은 빼요."""
    return {k: result[k] for k in SUMMARY_KEYS}
