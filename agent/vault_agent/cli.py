from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .evaluate import evaluate, summarize
from .fake_vault import generate
from .rules import Rules
from .scan import build_note_index, build_review_list, build_stats, scan

DEFAULT_RULES = Path(__file__).resolve().parent.parent / "rules.example.toml"


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="vault-agent")
    sub = p.add_subparsers(dest="cmd", required=True)

    g = sub.add_parser("fake", help="가짜 보관함 만들기")
    g.add_argument("out", type=Path)

    s = sub.add_parser("stats", help="통계 JSON 만들기 (기본은 본문을 읽지 않음, --llm 때만 로컬 모델이 읽음)")
    s.add_argument("vault", type=Path)
    s.add_argument("--rules", type=Path, default=DEFAULT_RULES)
    s.add_argument("--out", type=Path, required=True)
    s.add_argument("--review-out", type=Path, help="확인 필요 목록 (*.local.json 만, 경로가 들어 있어 커밋 금지)")
    s.add_argument("--notes-out", type=Path, help="노트 목록용 경로·단계·날짜 (*.local.json 만, 가짜 보관함일 때만 *.sample.json)")
    s.add_argument("--source", default="local")
    s.add_argument(
        "--llm",
        metavar="MODEL",
        help="규칙에 안 걸린 노트만 로컬 Ollama 모델로 분류 (본문은 이 컴퓨터 밖으로 안 나가요)",
    )
    s.add_argument("--ollama-host", default="http://localhost:11434")

    e = sub.add_parser("eval", help="가짜 보관함으로 분류기 평가")
    e.add_argument("vault", type=Path)
    e.add_argument("--rules", type=Path, default=DEFAULT_RULES)
    e.add_argument("--out", type=Path, help="대시보드용 요약 JSON (노트 경로 없이 숫자만)")

    i = sub.add_parser("init", help="폴더 이름만 보고 규칙 초안 만들기 (파일은 열지 않아요, public은 제안하지 않아요)")
    i.add_argument("vault", type=Path)
    i.add_argument("--out", type=Path, help="저장할 파일 (*.local.toml 만, 이미 있으면 덮어쓰지 않아요)")

    mo = sub.add_parser("monthly", help="월간 회고 (이번 달 vs 지난달, 날짜·기분·태그·분류 결과만, 본문은 안 읽어요)")
    mo.add_argument("vault", type=Path)
    mo.add_argument("--rules", type=Path, default=DEFAULT_RULES)
    mo.add_argument("--month", help="YYYY-MM (기본: 이번 달)")
    mo.add_argument("--out", type=Path, help="*.local.json (실제 보관함) 또는 가짜 보관함일 때만 *.sample.json")

    mn = sub.add_parser("monthly-note", help="월보고 노트를 보관함에 만들기 (본문은 안 읽고, 적어 둔 답은 지우지 않아요)")
    mn.add_argument("vault", type=Path)
    mn.add_argument("--rules", type=Path, default=DEFAULT_RULES)
    mn.add_argument("--folder", required=True, help="보관함 안의 보고서 폴더 (규칙의 exclude 에도 적어야 해요)")
    mn.add_argument("--month", help="YYYY-MM (기본: 지난달)")
    mn.add_argument("--today", help="기준 날짜 YYYY-MM-DD (기본: 오늘)")
    mn.add_argument("--rewrite", action="store_true", help="확정된 보고서도 지금 기준으로 새로 써요 (적어 둔 답은 남아요)")
    mn.add_argument("--github", action="store_true", help="내 GitHub 저장소별 merge된 PR·커밋 수 넣기 (gh 로그인 필요, 보관함 내용은 보내지 않아요)")
    mn.add_argument("--html-dir", type=Path, help="그래프로 보는 HTML을 넣을 폴더 (YYYY-MM.local.html, 커밋 제외). 주면 노트에는 요약과 링크만 남겨요")
    mn.add_argument("--open", action="store_true", help="새로 만들었거나 고쳤을 때만 HTML을 브라우저로 열어요 (macOS)")
    mn.add_argument("--notify", action="store_true", help="새로 만들었거나 고쳤을 때만 macOS 알림을 띄워요")

    w = sub.add_parser("weekly", help="주간 회고 (날짜·기분·태그·분류 결과만, 본문은 안 읽어요)")
    w.add_argument("vault", type=Path)
    w.add_argument("--rules", type=Path, default=DEFAULT_RULES)
    w.add_argument("--week", help="그 주의 아무 날짜 YYYY-MM-DD (기본: 오늘)")
    w.add_argument("--out", type=Path, help="*.local.json (실제 보관함) 또는 가짜 보관함일 때만 *.sample.json")

    f = sub.add_parser("gaps", help="frontmatter 빈칸 찾기 (frontmatter만 읽고, 파일은 바꾸지 않아요)")
    f.add_argument("vault", type=Path)
    f.add_argument("--rules", type=Path, default=DEFAULT_RULES)
    f.add_argument("--out", type=Path, help="노트별 목록 (*.local.json 만, 경로가 들어 있어 커밋 금지)")

    n = sub.add_parser("nudge", help="기록 공백·연속 기록·힘든 기분 흐름 알림 (날짜와 기분만, 파일로 저장하지 않아요)")
    n.add_argument("vault", type=Path)
    n.add_argument("--rules", type=Path, default=DEFAULT_RULES)
    n.add_argument("--today", help="기준 날짜 YYYY-MM-DD (기본: 오늘)")
    n.add_argument("--gap-days", type=int, default=3, help="마지막 기록 뒤 며칠이 지나면 알릴지 (기본 3)")
    n.add_argument("--low-mood", action="append", help="힘든 기분으로 볼 mood 값 (여러 번 줄 수 있어요, 주면 기본 목록 대신 써요)")
    n.add_argument("--notify", action="store_true", help="알릴 일이 있을 때만 macOS 알림 센터에 띄워요")
    n.add_argument("--json", action="store_true", help="결과를 JSON으로 출력 (터미널에만)")
    n.add_argument("--out", type=Path, help="대시보드 '지금 할 일'용 *.local.json (가짜 보관함일 때만 *.sample.json)")

    t = sub.add_parser("attack", help="프롬프트 주입 평가 (가짜 공격 노트로 규칙과 모델 보정을 공격)")
    t.add_argument("--rules", type=Path, default=DEFAULT_RULES)
    t.add_argument("--vault", type=Path, help="공격 노트를 만들 폴더 (기본은 임시 폴더)")
    t.add_argument("--llm", metavar="MODEL", help="최악의 가짜 모델 대신 로컬 Ollama 모델로 공격 (맥미니에서)")
    t.add_argument("--ollama-host", default="http://localhost:11434")

    c = sub.add_parser("check-rules", help="규칙 파일 검사 (--vault 를 주면 경로만 보고 빠진 규칙도 찾아요)")
    c.add_argument("--rules", type=Path, default=DEFAULT_RULES)
    c.add_argument("--vault", type=Path, help="보관함 경로. 폴더 이름만 보고 결과는 터미널에만 출력해요")

    a = p.parse_args(argv)
    if a.cmd == "check-rules":
        from .check import check_against_vault, check_rules_file

        issues = check_rules_file(a.rules)
        if a.vault and not any(i.severity == "error" for i in issues):
            issues += check_against_vault(a.vault, Rules.load(a.rules))
        for i in issues:
            print(f"[{'오류' if i.severity == 'error' else '확인'}] {i.message}")
        errors = sum(i.severity == "error" for i in issues)
        print(f"규칙 검사: 오류 {errors}개, 확인 {len(issues) - errors}개 ({a.rules})")
        return 1 if errors else 0

    if a.cmd == "init":
        from .check import check_raw
        from .init import propose, render

        if not a.vault.is_dir():
            print(f"보관함 폴더가 아니에요: {a.vault}", file=sys.stderr)
            return 2
        text = render(propose(a.vault))
        import tomllib

        errors = [i for i in check_raw(tomllib.loads(text)) if i.severity == "error"]
        if errors:  # 초안 생성기 버그를 막는 안전장치
            print("초안이 규칙 검사를 통과하지 못했어요: " + "; ".join(e.message for e in errors), file=sys.stderr)
            return 1
        if not a.out:
            print(text)
            return 0
        if not a.out.name.endswith(".local.toml"):
            print("실제 규칙은 커밋되지 않는 *.local.toml 로만 저장해요.", file=sys.stderr)
            return 2
        if a.out.exists():
            print(f"이미 있어서 덮어쓰지 않았어요: {a.out}", file=sys.stderr)
            return 2
        a.out.write_text(text, encoding="utf-8")
        print(f"규칙 초안을 저장했어요: {a.out} (고친 뒤 check-rules --vault 로 확인하세요)")
        return 0

    if a.cmd == "monthly":
        from datetime import date

        from .weekly import build_monthly, describe_monthly

        try:
            day = date.fromisoformat(f"{a.month}-01") if a.month else date.today()
        except ValueError:
            print("--month 는 YYYY-MM 형식이에요.", file=sys.stderr)
            return 2
        if a.out:
            fake = (a.vault / "manifest.json").exists()
            ok = a.out.name.endswith(".local.json") or (fake and a.out.name.endswith(".sample.json"))
            if not ok:
                print("실제 보관함 결과는 커밋되지 않는 *.local.json 으로만 저장해요.", file=sys.stderr)
                return 2
        rules = Rules.load(a.rules)
        report = build_monthly(scan(a.vault, rules), day, rules.private_tags)
        for line in describe_monthly(report):
            print(line)
        if a.out:
            a.out.parent.mkdir(parents=True, exist_ok=True)
            a.out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"저장했어요: {a.out}")
        return 0

    if a.cmd == "monthly-note":
        import subprocess
        from datetime import date

        from .github_activity import GitHubError, github_activity
        from .monthly_note import build_report, needs_write, note_name, previous_month, write_note
        from .nudge import osascript_args

        try:
            today = date.fromisoformat(a.today) if a.today else date.today()
            month = date.fromisoformat(f"{a.month}-01") if a.month else previous_month(today)
        except ValueError:
            print("--month 는 YYYY-MM, --today 는 YYYY-MM-DD 형식이에요.", file=sys.stderr)
            return 2
        if not a.vault.is_dir():
            print("보관함 폴더가 없어요. 경로를 확인해 주세요.", file=sys.stderr)
            return 2
        vault = a.vault.resolve()
        folder = (vault / a.folder).resolve()
        if vault not in folder.parents:
            print("--folder 는 보관함 안의 폴더여야 해요.", file=sys.stderr)
            return 2
        rules = Rules.load(a.rules)
        path = folder / note_name(month)
        if not rules.is_excluded(path.relative_to(vault).as_posix()):
            print(f'보고서가 통계에 세어지지 않게 규칙 파일의 exclude 에 "{a.folder.strip("/")}/" 를 넣어 주세요.', file=sys.stderr)
            return 2
        records = scan(vault, rules)
        if not records:
            print("노트를 하나도 찾지 못해서 보고서를 만들지 않았어요. 보관함 경로와 접근 권한을 확인해 주세요.", file=sys.stderr)
            return 1
        try:
            report = build_report(records, month, today, rules.private_tags, rules.interests)
            if a.github and needs_write(path, a.rewrite):
                report["github"] = github_activity(report["span"], report["prevSpan"])
            page = None
            if a.html_dir and needs_write(path, a.rewrite):
                import tempfile

                from .monthly_html import render_html

                page = a.html_dir.resolve() / f"{month:%Y-%m}.local.html"
                report["html"] = page.as_uri()
                with tempfile.TemporaryDirectory() as tmp:
                    generate(Path(tmp))
                    report["eval"] = summarize(evaluate(Path(tmp), Rules.load(DEFAULT_RULES)))
                # HTML을 먼저 써요. 여기서 실패하면 노트도 확정되지 않아 다음에 다시 만들어요.
                page.parent.mkdir(parents=True, exist_ok=True)
                page.write_text(render_html(report), encoding="utf-8")
            result = write_note(path, report, a.rewrite)
        except GitHubError as e:
            # 빠진 채로 확정하지 않아요. 자동 실행이면 30분 뒤 다시 시도해요.
            print(f"GitHub 활동을 가져오지 못해서 월보고를 쓰지 않았어요: {e}", file=sys.stderr)
            return 1
        except ValueError as e:
            print(e, file=sys.stderr)
            return 2
        if page and result == "kept":
            result = "updated"  # 노트는 같아도 HTML은 새로 썼어요
        # 로그에 실제 숫자가 남지 않게 결과만 알려요.
        print({"created": "월보고를 만들었어요", "updated": "월보고를 새로 썼어요", "kept": "이미 있어서 그대로 뒀어요"}[result] + f": {path.name}")
        if a.notify and result != "kept" and sys.platform == "darwin":
            subprocess.run(osascript_args("월보고", f"{month.month}월 보고가 준비됐어요. 1분만 읽고 한 줄 답해 보세요."), check=False)
        if a.open and page and sys.platform == "darwin":
            subprocess.run(["open", str(page)], check=False)
        return 0

    if a.cmd == "weekly":
        from datetime import date

        from .weekly import build_weekly, describe

        try:
            day = date.fromisoformat(a.week) if a.week else date.today()
        except ValueError:
            print("--week 는 YYYY-MM-DD 형식이에요.", file=sys.stderr)
            return 2
        if a.out:
            fake = (a.vault / "manifest.json").exists()
            ok = a.out.name.endswith(".local.json") or (fake and a.out.name.endswith(".sample.json"))
            if not ok:
                print("실제 보관함 결과는 커밋되지 않는 *.local.json 으로만 저장해요.", file=sys.stderr)
                return 2
        rules = Rules.load(a.rules)
        report = build_weekly(scan(a.vault, rules), day, rules.private_tags)
        for line in describe(report):
            print(line)
        if a.out:
            a.out.parent.mkdir(parents=True, exist_ok=True)
            a.out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"저장했어요: {a.out}")
        return 0

    if a.cmd == "gaps":
        from dataclasses import asdict

        from .gaps import KINDS, find_gaps, summarize_gaps

        if a.out and not a.out.name.endswith(".local.json"):
            print("노트 경로가 들어 있어서 커밋되지 않는 *.local.json 으로만 저장해요.", file=sys.stderr)
            return 2
        gaps = find_gaps(a.vault, Rules.load(a.rules))
        summary = summarize_gaps(gaps)
        print(f"속성을 채우면 좋은 노트 {summary['notes']}개 (제안 있음 {summary['withSuggestion']}개)")
        for kind, label in KINDS.items():
            n = summary["byKind"][kind]
            if n:
                where = ", ".join(summary["topFolders"].get(kind, []))
                print(f"- {label}: {n}개 ({where})")
        if a.out:
            a.out.parent.mkdir(parents=True, exist_ok=True)
            a.out.write_text(json.dumps([asdict(g) for g in gaps], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"노트별 목록을 저장했어요: {a.out}")
        return 0

    if a.cmd == "nudge":
        import subprocess
        from datetime import date

        from .nudge import LOW_MOODS, build_nudge, osascript_args

        try:
            today = date.fromisoformat(a.today) if a.today else date.today()
        except ValueError:
            print("--today 는 YYYY-MM-DD 형식이에요.", file=sys.stderr)
            return 2
        if a.out:
            fake = (a.vault / "manifest.json").exists()
            ok = a.out.name.endswith(".local.json") or (fake and a.out.name.endswith(".sample.json"))
            if not ok:
                print("실제 보관함 결과는 커밋되지 않는 *.local.json 으로만 저장해요.", file=sys.stderr)
                return 2
        lows = frozenset(a.low_mood) if a.low_mood else LOW_MOODS
        result = build_nudge(scan(a.vault, Rules.load(a.rules)), today, a.gap_days, lows)
        if a.out:
            a.out.parent.mkdir(parents=True, exist_ok=True)
            a.out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        if a.json:
            print(json.dumps(result, ensure_ascii=False, indent=2))
        else:
            for line in result["messages"]:
                print(line)
        if a.notify and result["nudge"]:
            if sys.platform != "darwin":
                print("알림은 macOS에서만 띄울 수 있어요.", file=sys.stderr)
            else:
                subprocess.run(osascript_args("기록 알림", " ".join(result["messages"])), check=False)
        return 0

    if a.cmd == "attack":
        import tempfile

        from .attack import attack_failed, evaluate_attack, generate_attack, obedient_model

        model = obedient_model
        if a.llm:
            from .llm import OllamaClassifier

            if not a.ollama_host.startswith(("http://localhost", "http://127.0.0.1")):
                print("본문을 다루는 모델은 이 컴퓨터(localhost)에서만 써요.", file=sys.stderr)
                return 2
            model = OllamaClassifier(model=a.llm, host=a.ollama_host)
        with tempfile.TemporaryDirectory() as tmp:
            vault = a.vault or Path(tmp)
            generate_attack(vault)
            result = evaluate_attack(vault, Rules.load(a.rules), model)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 1 if attack_failed(result) else 0

    if a.cmd == "fake":
        print(f"{len(generate(a.out))}개 노트를 만들었어요: {a.out}")
        return 0

    rules = Rules.load(a.rules)
    if a.cmd == "stats":
        # 확인 목록과 노트 목록에는 노트 경로가 들어 있어요. 커밋되지 않는 *.local.json 으로만 쓰고,
        # 가짜 보관함일 때만 샘플(*.sample.json)을 허용해요.
        fake = (a.vault / "manifest.json").exists()
        for path in (a.review_out, a.notes_out):
            if path and not (path.name.endswith(".local.json") or (fake and path.name.endswith(".sample.json"))):
                print(f"노트 경로가 들어 있어서 *.local.json 으로만 저장해요: {path.name}", file=sys.stderr)
                return 2
        classifier = None
        if a.llm:
            from .llm import OllamaClassifier

            if not a.ollama_host.startswith(("http://localhost", "http://127.0.0.1")):
                print("본문을 다루는 모델은 이 컴퓨터(localhost)에서만 써요.", file=sys.stderr)
                return 2
            classifier = OllamaClassifier(model=a.llm, host=a.ollama_host)
        records = scan(a.vault, rules, classifier)
        a.out.parent.mkdir(parents=True, exist_ok=True)
        a.out.write_text(json.dumps(build_stats(records, a.source, rules.private_tags, rules.interests), ensure_ascii=False, indent=2), encoding="utf-8")
        if a.review_out:
            a.review_out.parent.mkdir(parents=True, exist_ok=True)
            a.review_out.write_text(json.dumps(build_review_list(records), ensure_ascii=False, indent=2), encoding="utf-8")
        if a.notes_out:
            a.notes_out.parent.mkdir(parents=True, exist_ok=True)
            a.notes_out.write_text(json.dumps(build_note_index(records, rules.interests, rules.private_tags), ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"{len(records)}개 노트 통계를 저장했어요: {a.out}")
        return 0

    result = evaluate(a.vault, rules)
    if a.out:
        a.out.parent.mkdir(parents=True, exist_ok=True)
        a.out.write_text(json.dumps(summarize(result), ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 1 if result["leaks"] or result["piiLeftInPublic"] or result["piiMissed"] else 0


if __name__ == "__main__":
    sys.exit(main())
