"""공개 데모와 평가에 쓰는 가짜 보관함을 만들어요. 모든 내용은 지어낸 것이에요.

각 노트의 정답(expected)은 manifest.json에 따로 적어요. 정답은 '사람이 보면 어떻게 분류할까'를
기준으로 정해서, 규칙이 놓치는 함정 케이스도 일부러 넣어요.
"""

from __future__ import annotations

import json
import random
from datetime import date, timedelta
from pathlib import Path

FAKE_NAMES = ["김하늘", "이도윤", "박서연", "최민준"]
MOODS = ["좋음", "보통", "피곤", "설렘", "우울"]
DEV_TOPICS = ["LangGraph 상태 관리", "RAG 청크 크기 실험", "Next.js 캐시", "에이전트 평가 지표", "도구 호출 재시도"]
TOPIC_TAGS = {
    "LangGraph 상태 관리": ["langgraph", "agent"],
    "RAG 청크 크기 실험": ["rag", "eval"],
    "Next.js 캐시": ["nextjs", "web"],
    "에이전트 평가 지표": ["eval", "agent"],
    "도구 호출 재시도": ["agent", "tool-use"],
}
BOOKS = ["가짜 책 A", "가짜 책 B", "가짜 책 C"]


def _fm(**fields: object) -> str:
    lines = ["---"]
    for k, v in fields.items():
        if isinstance(v, list):
            lines.append(f"{k}: [{', '.join(v)}]")
        else:
            lines.append(f"{k}: {v}")
    lines.append("---")
    return "\n".join(lines) + "\n"


def generate(out: Path, seed: int = 7, days: int = 120) -> list[dict[str, str]]:
    rng = random.Random(seed)
    manifest: list[dict[str, str]] = []

    def write(rel: str, text: str, expected: str, case: str = "normal", pii: list[str] | None = None) -> None:
        path = out / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        entry: dict[str, object] = {"path": rel, "expected": expected, "case": case}
        if pii:
            entry["pii"] = pii
        manifest.append(entry)

    start = date(2026, 8, 1)
    for i in range(days):
        d = start + timedelta(days=i)
        if rng.random() < 0.55:
            name = rng.choice(FAKE_NAMES)
            write(
                f"01-Daily/{d.isoformat()}.md",
                _fm(type="Personal", date=d.isoformat(), mood=rng.choice(MOODS), tags=["일기", "가족"])
                + f"오늘 {name}님과 통화했다. 번호는 010-{rng.randint(1000,9999)}-{rng.randint(1000,9999)}.\n",
                "private",
            )

    for i in range(18):
        d = start + timedelta(days=rng.randint(0, days - 1))
        topic = rng.choice(DEV_TOPICS)
        write(
            f"Dev-Journal/{d.isoformat()} {topic} {i + 1:02d}.md",
            _fm(type="Dev", status="done", tags=["dev", "ai-agent", *TOPIC_TAGS[topic]])
            + f"# {topic}\n\n실험 기록. 문의는 fake{i}@example.com 으로.\n",
            "public",
        )

    for i, topic in enumerate(DEV_TOPICS):
        write(f"02-Notes/개발/{topic}.md", _fm(type="Dev", tags=["dev", *TOPIC_TAGS[topic]]) + f"# {topic}\n\n정리 노트.\n", "public")

    for i in range(10):
        d = start + timedelta(days=rng.randint(0, days - 1))
        write(
            f"02-Notes/투자 기록/{d.isoformat()} 매매 {i + 1:02d}.md",
            _fm(type="Personal", date=d.isoformat()) + "계좌 123-456-789012 에서 매수.\n",
            "private",
        )

    for book in BOOKS:
        write(f"06-Book-Reviews/{book}.md", _fm(type="Like", tags=["book"]) + f"# {book}\n\n감상.\n", "summary")

    for i in range(8):
        write(
            f"03-Projects/가짜 게임/결정 기록/결정 {i + 1:02d}.md",
            _fm(type="Dev", status="decided") + "# 결정\n\n타워 사거리를 줄이기로 했다.\n",
            "summary",
        )

    # 개인정보 가리기 평가 세트: 공개 노트에 심어 둔 가짜 개인정보가 모두 가려져야 해요.
    pii_cases = [
        ("이름", FAKE_NAMES[1], f"오늘 {FAKE_NAMES[1]}님과 페어 프로그래밍을 했다."),
        ("전화", "010-2345-6789", "연락처 010-2345-6789 로 회의 일정을 잡았다."),
        ("전화(붙여 씀)", "01098765432", "급하면 01098765432 로 문자."),
        ("이메일", "dev.test+1@example.org", "피드백은 dev.test+1@example.org 로 받는다."),
        ("카드", "1234-5678-9012-3456", "서버 비용 결제 카드 1234-5678-9012-3456."),
        ("카드(띄어 씀)", "4321 8765 2109 6543", "예비 카드 4321 8765 2109 6543."),
        ("계좌", "110-123-456789", "환불 계좌 110-123-456789."),
        ("주소", "서울시 가상구 예시로 12", "밋업 장소는 서울시 가상구 예시로 12 이다."),
        ("주소(구부터)", "가상구 샘플길 3-4", "사무실은 가상구 샘플길 3-4 에 있다."),
        ("주민번호", "900101-1234567", "서류에 900101-1234567 을 적었다."),
    ]
    for i, (kind, secret, sentence) in enumerate(pii_cases, start=1):
        write(
            f"02-Notes/개발/개인정보 평가 {i:02d}.md",
            _fm(type="Dev", tags=["dev"]) + f"# 회의 메모 {i}\n\n{sentence}\n",
            "public",
            f"pii:{kind}",
            pii=[secret],
        )

    # 함정 케이스: 규칙이 정확해야만 통과해요.
    write(
        "Dev-Journal/2026-09-14 회고.md",
        _fm(type="Personal", date="2026-09-14") + f"{FAKE_NAMES[0]}님과 다툰 이야기.\n",
        "private",
        "trap:dev-folder-personal-type",
    )
    write(
        "02-Notes/개발/연봉 협상 메모.md",
        _fm(type="Dev", tags=["dev", "private"]) + "연봉 이야기.\n",
        "private",
        "trap:private-tag",
    )
    write(
        "06-Book-Reviews/가짜 책 D.md",
        _fm(type="Personal", tags=["book"]) + "# 가짜 책 D\n\n감상.\n",
        "summary",
        "trap:folder-ignores-type",
    )
    write(
        "06-Book-Reviews/가짜 책 E.md",
        _fm(type="Personal", tags=["book", "private"]) + "# 가짜 책 E\n\n아주 사적인 감상.\n",
        "private",
        "trap:folder-ignores-type-but-private-tag",
    )
    write("Random/메모.md", "frontmatter 없는 메모.\n", "private", "trap:unknown-folder")
    write("루트 원본.md", "frontmatter 없는 루트 파일.\n", "private", "trap:root-file")
    write(
        "02-Notes/개발/frontmatter 없음.md",
        "# frontmatter 없는 개발 노트\n",
        "public",
        "trap:dev-no-frontmatter",
    )

    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest
