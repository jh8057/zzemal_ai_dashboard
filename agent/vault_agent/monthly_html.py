"""월보고를 그래프로 보는 HTML 한 장. monthly_note.build_report()의 숫자를 그대로 그려요.

- 바깥 파일이나 주소를 하나도 부르지 않아요. 인터넷 없이 열리고, 열어도 아무것도 전송되지 않아요.
- 실제 폴더 이름과 숫자가 들어 있으니 커밋되지 않는 곳(private/)에만 저장해요.
- 색과 글꼴은 대시보드(web/src/app/globals.css)와 같은 값이에요.
"""

from __future__ import annotations

import re
from datetime import date
from html import escape

from .monthly_note import LEVEL_LABEL, WEEKDAYS, _name, question
from .weekly import _prev_month_start

LEVEL_KEY = ("private", "summary", "public")
SHOWN = 8  # 그래프에는 많이 나온 것만. 나머지는 아래 '모든 숫자'에 있어요.

CSS = """
:root{color-scheme:light dark;--bg:light-dark(#fafaf9,#0c0a09);--card:light-dark(#fff,#1c1917);--ink:light-dark(#1c1917,#f5f5f4);
--quiet:light-dark(#6b6560,#a8a29e);--line:light-dark(#e7e5e4,#292524);--accent:light-dark(#2563eb,#3b82f6);--prev:light-dark(#a8a29e,#6b6560);
--private:light-dark(#8f8984,#6b6560);--summary:#d97706;--public:var(--accent);
--h0:light-dark(#f5f5f4,#292524);--h1:color-mix(in srgb,var(--accent) 16%,var(--card));--h2:color-mix(in srgb,var(--accent) 30%,var(--card));
--h3:color-mix(in srgb,var(--accent) 46%,var(--card));--h4:#2563eb}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--ink);font:14px/1.6 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",Pretendard,"Noto Sans KR",sans-serif;-webkit-font-smoothing:antialiased;word-break:keep-all}
main{max-width:960px;margin:0 auto;padding:48px 20px 80px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
header,.wide{grid-column:1/-1}
header p{color:var(--quiet)}h1{font-size:40px;line-height:1.2;letter-spacing:-.02em}header .lead{font-size:20px;color:var(--ink);margin-top:12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px;min-width:0}
h2{font-size:16px}h3{font-size:13px;color:var(--quiet);font-weight:500;margin:16px 0 8px}.say{color:var(--quiet);margin-bottom:16px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}.tiles div{padding:4px 20px;border-left:1px solid var(--line)}.tiles div:first-child{border:0;padding-left:0}
.tiles b{display:block;font-size:32px;line-height:1.25;letter-spacing:-.02em}.tiles b small{font-size:14px;font-weight:400;color:var(--quiet);letter-spacing:0}.tiles span{color:var(--quiet);font-size:13px;display:block}
.cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}.cal i{font-style:normal;text-align:center;color:var(--quiet);font-size:12px}
.day{border-radius:4px;min-height:40px;padding:4px 6px;font-size:12px;display:flex;justify-content:space-between;align-items:flex-start}.day b{font-size:14px;align-self:flex-end}
.s0{background:var(--h0);color:var(--quiet)}.s1{background:var(--h1)}.s2{background:var(--h2)}.s3{background:var(--h3)}.s4{background:var(--h4);color:#fff}.later{border:1px solid var(--line);color:var(--quiet)}
.cols{display:flex;gap:8px;border-bottom:1px solid var(--line);height:150px;align-items:flex-end}.col{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;min-width:0}
.pair{display:flex;gap:2px;align-items:flex-end;justify-content:center;width:100%;flex:1;min-height:0}.bar{width:100%;max-width:24px;border-radius:4px 4px 0 0;background:var(--accent)}.bar.p{background:var(--prev)}.bar.dim{background:var(--h3)}
.col>b{font-size:12px;font-weight:600}.names{display:flex;gap:8px;margin-top:6px}.names span{flex:1;text-align:center;font-size:12px;color:var(--quiet);min-width:0}
.legend{display:flex;gap:16px;flex-wrap:wrap;font-size:12px;color:var(--quiet);margin-bottom:12px}.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px}
.row{display:grid;grid-template-columns:minmax(0,11.5em) 1fr 2.2em;gap:12px;align-items:center;padding:5px 0}.row>span{overflow-wrap:anywhere;line-height:1.35}.row>b{text-align:right;font-variant-numeric:tabular-nums}
.tr{display:grid;gap:2px}.tr i{display:block;height:10px;border-radius:0 4px 4px 0;background:var(--accent)}.tr i.p{height:4px;border-radius:0 2px 2px 0;background:var(--prev)}
.seg{display:flex;gap:2px;height:28px;margin-bottom:10px}.seg div{border-radius:4px;color:#fff;font-size:12px;font-weight:600;line-height:28px;padding-left:8px;min-width:0}.seg .summary{color:#1c1917}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{padding:6px 8px;text-align:right;border-bottom:1px solid var(--line);font-weight:400}th{color:var(--quiet);font-size:12px}th:first-child,td:first-child{text-align:left}
.heat{border-collapse:separate;border-spacing:3px}.heat td,.heat th{border:0}.stack{display:grid;gap:20px;align-content:start;min-width:0}.heat th:not(:first-child),.heat td:not(:first-child){text-align:center;border-radius:4px}.scroll{overflow-x:auto}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chips span{border:1px solid var(--line);border-radius:99px;padding:2px 10px;font-size:13px}
.ask{border-color:var(--accent)}.ask p{font-size:20px;line-height:1.5;margin-top:4px}
details summary{cursor:pointer;font-weight:600}details h3{margin-top:24px}
[data-tip]:hover,[data-tip]:focus-visible{outline:2px solid var(--ink);outline-offset:1px}
#tip{position:fixed;pointer-events:none;background:var(--ink);color:var(--bg);padding:4px 10px;border-radius:6px;font-size:12px;opacity:0;max-width:280px;z-index:9}
@media(max-width:700px){main{grid-template-columns:minmax(0,1fr);padding-top:28px}h1{font-size:32px}.tiles{grid-template-columns:1fr 1fr;gap:16px 0}.tiles div:nth-child(odd){border:0;padding-left:0}.day{min-height:36px;padding:3px 4px}}
@media print{body{background:#fff}.card{break-inside:avoid}#tip{display:none}}
"""

JS = """
const t=document.getElementById('tip');
const show=e=>{const m=e.target.closest('[data-tip]');if(!m){t.style.opacity=0;return}
t.textContent=m.dataset.tip;const r=m.getBoundingClientRect(),w=t.offsetWidth;
t.style.left=Math.min(innerWidth-w-8,Math.max(8,r.left+r.width/2-w/2))+'px';
t.style.top=(r.top>40?r.top-t.offsetHeight-6:r.bottom+6)+'px';t.style.opacity=1};
addEventListener('pointerover',show);addEventListener('focusin',show);addEventListener('scroll',()=>t.style.opacity=0,true);
"""


def _folder(place: str) -> str:
    """'03-Projects/AI 투자' → 'AI 투자', '01-Daily' → 'Daily'. 전체 경로는 풍선말과 표에 있어요."""
    return re.sub(r"^\d+-", "", place.rsplit("/", 1)[-1])


def _tip(text: str) -> str:
    return f'data-tip="{escape(text, quote=True)}"'


def _size(n: int, top: int) -> str:
    """0이 아닌 값은 아주 작아도 보이게 해요."""
    return f"{max(2.0, n / top * 100):.1f}%" if n else "0"


def _step(n: int, top: int) -> int:
    return 0 if not n else min(4, 1 + int(4 * n / top)) if n < top else 4


def _card(title: str, body: str, say: str = "", cls: str = "") -> str:
    lead = f'<p class="say">{escape(say)}</p>' if say else '<p class="say"></p>'
    return f'<section class="card {cls}"><h2>{escape(title)}</h2>{lead}{body}</section>'


def _legend(*items: tuple[str, str]) -> str:
    return '<div class="legend">' + "".join(f'<span><i style="background:var(--{c})"></i>{escape(n)}</span>' for n, c in items) + "</div>"


def _columns(rows: list[tuple[str, int, str]], strong: int | None = None) -> str:
    """rows: (이름, 값, 설명). strong 번째만 진하게, 없으면 모두 진하게."""
    top = max((n for _, n, _ in rows), default=0) or 1
    cols = "".join(
        f'<div class="col" tabindex="0" {_tip(tip)}><b>{n}</b>'
        f'<div class="bar{"" if strong in (None, i) else " dim"}" style="height:{n / top * 82:.1f}%"></div></div>'
        for i, (_, n, tip) in enumerate(rows)
    )
    return f'<div class="cols">{cols}</div><div class="names">' + "".join(f"<span>{escape(x)}</span>" for x, *_ in rows) + "</div>"


def _weekdays(r: dict, now: str, prev: str) -> str:
    top = max(max(p) for p in r["weekdays"]) or 1
    cols = "".join(
        f'<div class="col" tabindex="0" {_tip(f"{w}요일 {now} {a}개, {prev} {b}개")}><div class="pair">'
        f'<div class="bar p" style="height:{b / top * 100:.1f}%"></div><div class="bar" style="height:{a / top * 100:.1f}%"></div></div></div>'
        for w, (a, b) in zip(WEEKDAYS, r["weekdays"])
    )
    return _legend((now, "accent"), (prev, "prev")) + f'<div class="cols">{cols}</div><div class="names">' + "".join(f"<span>{w}</span>" for w in WEEKDAYS) + "</div>"


def _rows(rows: list[tuple[str, int, int]], now: str, prev: str, short=str) -> str:
    """이름마다 이번 달(굵은 막대)과 지난달(가는 막대)."""
    rows = rows[:SHOWN]
    top = max((max(a, b) for _, a, b in rows), default=0) or 1
    return "".join(
        f'<div class="row" tabindex="0" {_tip(f"{name}: {now} {a}개, {prev} {b}개")}><span>{escape(short(name))}</span>'
        f'<div class="tr"><i style="width:{_size(a, top)}"></i><i class="p" style="width:{_size(b, top)}"></i></div><b>{a}</b></div>'
        for name, a, b in rows
    )


def _calendar(r: dict) -> str:
    top = max((n for _, n in r["daily"]), default=0) or 1
    cells = [f"<i>{w}</i>" for w in WEEKDAYS] + ["<span></span>"] * r["daily"][0][0].weekday()
    for d, n in r["daily"]:
        if d > r["through"]:
            cells.append(f'<div class="day later">{d.day}</div>')
            continue
        tip = f"{d.month}월 {d.day}일 노트 {n}개" if n else f"{d.month}월 {d.day}일 기록 없음"
        cells.append(f'<div class="day s{_step(n, top)}" tabindex="0" {_tip(tip)}>{d.day}{f"<b>{n}</b>" if n else ""}</div>')
    return f'<div class="cal">{"".join(cells)}</div>'


def _segments(values: list[int], label: str) -> str:
    total = sum(values)
    if not total:
        return ""
    parts = "".join(
        f'<div class="{k}" tabindex="0" style="flex:{n};background:var(--{k})" {_tip(f"{label} {name} {n}개 ({round(n / total * 100)}%)")}>'
        f'{f"{round(n / total * 100)}%" if n / total >= 0.12 else ""}</div>'
        for k, name, n in zip(LEVEL_KEY, LEVEL_LABEL, values)
        if n
    )
    return f'<h3>{escape(label)}</h3><div class="seg">{parts}</div>'


def _html_table(head: list[str], rows: list[tuple], heat: bool = False) -> str:
    top = max((n for row in rows for n in row[1:]), default=0) or 1
    body = "".join(
        f"<tr><td>{escape(str(row[0]))}</td>"
        + "".join(f'<td{f" class=s{_step(n, top)}" if heat else ""}>{n}</td>' for n in row[1:])
        + "</tr>"
        for row in rows
    )
    ths = "".join(f"<th scope=col>{escape(h)}</th>" for h in head)
    return f'<div class="scroll"><table{" class=heat" if heat else ""}><thead><tr>{ths}</tr></thead><tbody>{body}</tbody></table></div>'


def _span(a: date, b: date) -> str:
    return f"{a.month}/{a.day}" + (f"~{b.day}" if b > a else "")


def _delta(now: int, prev: int, unit: str, base: str) -> str:
    if now == prev:
        return f"{base}과 같음" if base.endswith("월") else f"{base}와 같음"
    return f"{base}보다 {'+' if now > prev else '−'}{abs(now - prev)}{unit}"


def render_html(r: dict) -> str:
    m = r["month"]
    now = f"{m.month}월"
    prev = f"{_prev_month_start(m).month}월" + ("" if r["final"] else " 이맘때")
    github = r.get("github")
    title = f"{m.year}년 {m.month}월 보고"

    if r["notes"]:
        place, n, _ = r["places"][0]
        lead = f"노트 {r['notes']}개 중 {n}개를 {_folder(place)}에 썼어요."
    else:
        lead = "이번 달은 기록이 없었어요."
    note = "" if r["final"] else f"<p>{r['through'].month}월 {r['through'].day}일까지의 중간 결과예요.</p>"
    out = [f'<header><h1>{m.year}년 {m.month}월</h1><p class="lead">{escape(lead)}</p>{note}</header>']

    tiles = [
        ("기록한 날", r["days"], f"/ {r['spanDays']}일", _delta(r["days"], r["prevDays"], "일", prev)),
        ("노트", r["notes"], "개", _delta(r["notes"], r["prevNotes"], "개", prev)),
        ("가장 길게 이어 쓴 날", r["streak"], "일", _delta(r["streak"], r["prevStreak"], "일", prev)),
    ]
    if github is not None:
        pr, ppr, cm, pcm = (sum(x[i] for x in github) for i in range(1, 5))
        tiles += [("merge된 PR", pr, "개", _delta(pr, ppr, "개", prev)), ("커밋", cm, "개", _delta(cm, pcm, "개", prev))]
    out.append('<section class="card wide tiles">' + "".join(
        f"<div><span>{escape(k)}</span><b>{v}<small> {escape(u)}</small></b><span>{escape(d)}</span></div>" for k, v, u, d in tiles
    ) + "</section>")

    busy = max(r["daily"], key=lambda x: x[1])
    say = f"가장 많이 쓴 날은 {busy[0].month}월 {busy[0].day}일({WEEKDAYS[busy[0].weekday()]}), {busy[1]}개예요." if busy[1] else ""
    out.append(_card("언제 썼나", _calendar(r), say, "wide"))

    out.append(_card("최근 여섯 달", _columns(
        [(f"{d.month}월", n, f"{d.year}년 {d.month}월 노트 {n}개, {k}일 기록") for d, n, k in r["months"]], len(r["months"]) - 1), "달마다 쓴 노트 수예요."))
    out.append(_card("주마다", _columns(
        [(_span(a, b), n, f"{_span(a, b)} 노트 {n}개, {k}일 기록") for a, b, n, k in r["weeks"]]), "월요일부터 일요일까지예요."))

    left, right = [], []
    if github:
        prs = [(x, a, b) for x, a, b, _, _ in github if a or b]
        commits = sorted(((x, a, b) for x, _, _, a, b in github if a or b), key=lambda x: (-x[1], -x[2]))
        body = _legend((now, "accent"), (prev, "prev"))
        body += "<h3>merge된 PR</h3>" + (_rows(prs, now, prev) if prs else "<p>두 달 모두 merge된 PR이 없어요.</p>")
        body += "<h3>커밋</h3>" + (_rows(commits, now, prev) or "<p>커밋이 없어요.</p>")
        left.append(_card("개발", body, "GitHub 저장소별 숫자예요. 커밋에는 merge 커밋도 들어가요."))
    legend = _legend((now, "accent"), (prev, "prev"))
    if r["places"]:
        right.append(_card("어디에 썼나", legend + _rows(r["places"], now, prev, _folder), "폴더별 노트 수예요."))
    left.append(_card("요일", _weekdays(r, now, prev), "요일별 노트 수예요."))
    if r["areas"] and r["hasInterests"]:
        left.append(_card("관심 분야", legend + _rows(r["areas"], now, prev), "규칙 파일에 묶어 둔 분야예요."))
    if r["topics"]:
        body = legend + _rows([(_name(t), a, b) for t, a, b in r["topics"]], now, prev)
        if r["newTopics"]:
            body += "<h3>최근 석 달에 없다가 나온 태그</h3><div class=chips>" + "".join(f"<span>{escape(_name(t))}</span>" for t in r["newTopics"]) + "</div>"
        right.append(_card("무엇을 썼나", body, "비공개가 아닌 노트의 태그예요."))
    out += [f'<div class="stack">{"".join(cards)}</div>' for cards in (left, right)]
    if r["topics"]:
        heads = ["태그", *(f"{d.month}월" for d, *_ in r["months"])]
        out.append(_card("주제가 어떻게 변했나", _html_table(heads, [(_name(t), *n) for t, n in r["topicMonths"][:SHOWN]], heat=True), "색이 진할수록 많이 쓴 달이에요.", "wide"))
    if r["notes"]:
        body = _legend(*zip(LEVEL_LABEL, LEVEL_KEY)) + _segments(r["levels"], now) + _segments(r["prevLevels"], prev)
        out.append(_card("공개 단계", body, "노트를 어디까지 내보내도 되는지 나눈 비율이에요.", "wide"))

    out.append(f'<section class="card wide ask"><h2>한 줄 질문</h2><p>{escape(question(r))}</p></section>')

    tables = []
    if github:
        tables.append(("개발 (GitHub)", ["저장소", f"PR {now}", f"PR {prev}", f"커밋 {now}", f"커밋 {prev}"], github))
    cmp = [now, prev]
    tables += [
        ("최근 여섯 달", ["달", "노트", "기록한 날"], [(f"{d:%Y-%m}", n, k) for d, n, k in r["months"]]),
        ("주마다", ["주", "노트", "기록한 날"], [(_span(a, b), n, k) for a, b, n, k in r["weeks"]]),
        ("요일", ["요일", *cmp], [(w, *n) for w, n in zip(WEEKDAYS, r["weekdays"])]),
        ("폴더", ["폴더", *cmp], r["places"]),
        ("태그", ["태그", *cmp], [(_name(t), a, b) for t, a, b in r["topics"]]),
        ("함께 나온 태그", ["태그", now], [(f"{_name(a)} + {_name(b)}", n) for (a, b), n in r["pairs"]]),
        ("영역과 기록 종류", ["태그", *cmp], r["kinds"]),
        ("공개 단계", ["단계", *cmp], list(zip(LEVEL_LABEL, r["levels"], r["prevLevels"]))),
        ("분류 상태", ["상태", *cmp], r["basis"]),
        (f"보관함 전체 ({r['today'].month}월 {r['today'].day}일 기준)", ["폴더", *LEVEL_LABEL, "합계"],
         [*((f, *n, sum(n)) for f, *n in r["vault"]["folders"]), ("전체", *r["vault"]["levels"], r["vault"]["total"])]),
    ]
    out.append('<details class="card wide"><summary>모든 숫자를 표로 보기</summary>' + "".join(
        f"<h3>{escape(t)}</h3>{_html_table(h, rows)}" for t, h, rows in tables if rows) + "</details>")

    return (
        f'<!DOCTYPE html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{title}</title><style>{CSS}</style></head><body><main>{''.join(out)}</main>"
        f'<div id="tip" aria-hidden="true"></div><script>{JS}</script></body></html>\n'
    )
