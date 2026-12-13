"""`vault-agent init`: 보관함의 폴더 이름만 보고 규칙 파일 초안을 만들어요.

- 파일은 열지 않아요. 디렉터리 이름(최상위와 그 아래 한 단계)만 봐요.
- 초안은 절대 public을 제안하지 않아요. 공개는 사람이 직접 고쳐서 정해요(기본 거부).
- 이름으로 짐작이 안 되는 폴더는 규칙을 만들지 않아요. 그러면 기본값(비공개)으로 가요.
- 결과는 화면에 찍거나 *.local.toml 로만 저장해요(커밋 제외).
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path

# (이름에 들어 있으면, 제안 단계, 이유). 위에서부터 먼저 맞는 것을 써요. 비공개 쪽을 먼저 둬요.
HINTS: list[tuple[tuple[str, ...], str, str]] = [
    (("daily", "diary", "journal", "일기", "일상", "하루"), "private", "일기"),
    (("finance", "money", "invest", "투자", "가계", "재테크", "돈"), "private", "돈"),
    (("health", "medical", "건강", "병원", "운동"), "private", "건강"),
    (("people", "family", "relationship", "가족", "사람", "연애", "인간관계"), "private", "사람"),
    (("inbox", "수신", "임시", "draft", "초안"), "private", "정리 전 메모"),
    (("writing", "글쓰기", "에세이", "essay"), "private", "개인 글"),
    (("portfolio", "career", "resume", "이력", "포트폴리오", "커리어"), "private", "경력 자료"),
    (("book", "reading", "독서", "독후감", "책", "review", "리뷰"), "summary", "감상"),
    (("project", "프로젝트", "결정"), "summary", "프로젝트"),
    (("dev", "개발", "code", "코드", "tech", "기술", "study", "공부", "til"), "summary", "기술 메모"),
]
EXCLUDE_HINTS = ("template", "templates", "템플릿", "attachments", "첨부", "assets", "archive", "보관")
# PARA처럼 이름 앞에 붙는 번호와 기호는 떼고 봐요: "01-Daily", "1. Projects", "_inbox"
PREFIX_NOISE = re.compile(r"^[\s\d._\-)]+")


@dataclass(frozen=True)
class Proposal:
    prefix: str
    level: str | None  # None 이면 제외(exclude), reason이 UNKNOWN이면 규칙 없음(비공개로 감)
    reason: str


UNKNOWN = "짐작 안 됨"


def _tokens(name: str) -> str:
    return PREFIX_NOISE.sub("", unicodedata.normalize("NFC", name)).lower()


def guess(name: str) -> tuple[str | None, str] | None:
    """폴더 이름 하나에 대한 제안. 짐작이 안 되면 None."""
    t = _tokens(name)
    if any(h in t for h in EXCLUDE_HINTS):
        return None, "기록이 아닌 폴더"
    for words, level, reason in HINTS:
        if any(w in t for w in words):
            return level, reason
    return None


def _dirs(path: Path) -> list[Path]:
    return sorted(p for p in path.iterdir() if p.is_dir() and not p.name.startswith("."))


def propose(vault: Path) -> list[Proposal]:
    """최상위 폴더와, 최상위가 짐작이 안 될 때 그 아래 한 단계 폴더까지 봐요."""
    out: list[Proposal] = []
    for top in _dirs(vault):
        g = guess(top.name)
        top_prefix = unicodedata.normalize("NFC", top.name) + "/"
        if g is not None:
            out.append(Proposal(top_prefix, g[0], g[1]))
            # 최상위가 넓게 잡혔어도 아래에 더 엄격해야 할 폴더(예: 노트/투자 기록)는 따로 잡아요.
            for sub in _dirs(top):
                sg = guess(sub.name)
                if sg and sg[0] == "private" and g[0] != "private":
                    out.append(Proposal(top_prefix + unicodedata.normalize("NFC", sub.name) + "/", "private", sg[1]))
            continue
        found = False
        for sub in _dirs(top):
            sg = guess(sub.name)
            if sg is not None:
                found = True
                out.append(Proposal(top_prefix + unicodedata.normalize("NFC", sub.name) + "/", sg[0], sg[1]))
        if not found:
            out.append(Proposal(top_prefix, None, UNKNOWN))
    return out


def _q(s: str) -> str:
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'


def render(proposals: list[Proposal]) -> str:
    lines = [
        "# vault-agent init 이 폴더 이름만 보고 만든 초안이에요. 파일 내용은 읽지 않았어요.",
        "# 이 파일은 rules.local.toml 로 저장하고 커밋하지 마세요.",
        "# 초안은 public을 제안하지 않아요. 공개해도 되는 폴더만 직접 level = \"public\" 으로 바꿔요.",
        "# 고친 뒤에는 check-rules --rules rules.local.toml --vault <보관함 경로> 로 확인해요.",
        "",
        'default_level = "private"',
        "exclude_hidden = true",
        "exclude = [" + ", ".join(_q(p.prefix) for p in proposals if p.level is None and p.reason != UNKNOWN) + "]",
        'private_tags = ["private", "비공개"]',
        "",
        "# frontmatter type 을 쓰고 있다면 여기에 적어요. 예: Personal = \"private\"",
        "[frontmatter_type]",
        "",
    ]
    unknown = [p.prefix for p in proposals if p.reason == UNKNOWN]
    if unknown:
        lines += ["# 이름으로 짐작이 안 돼서 규칙을 만들지 않은 폴더예요. 그대로 두면 비공개로 가요:"]
        lines += [f"#   {u}" for u in unknown] + [""]
    for p in proposals:
        if p.level is None:
            continue
        lines += [f"# {p.reason}", "[[folder]]", f"prefix = {_q(p.prefix)}", f'level = "{p.level}"', ""]
    return "\n".join(lines)
