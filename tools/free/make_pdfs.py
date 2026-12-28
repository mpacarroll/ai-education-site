#!/usr/bin/env python3
"""Draw the free printables: HTML and CSS in, PDFs and preview images out.

    python3 tools/free/make_pdfs.py            all of them
    python3 tools/free/make_pdfs.py reading-log

Writes tools/free/files/<slug>.pdf and <slug>-1.webp, -2.webp ... (one per page; the AP
countdowns get preview images for one exam only).
Needs Node with Playwright and its Chromium, poppler (pdftoppm) and Pillow. The
results are committed, so the site build (tools/build_free.py) needs none of these.
Run tools/build_blog.py afterward to copy them into free/.
"""

from __future__ import annotations

import calendar
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import ap_countdown as ap  # noqa: E402

OUT = HERE / "files"
FONTS = (ROOT / "fonts").as_uri()
YEAR, MONTH = 2027, 1
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def nth_weekday(year: int, month: int, weekday: int, n: int) -> date:
    first = date(year, month, 1).weekday()
    return date(year, month, 1 + (weekday - first) % 7 + 7 * (n - 1))


def january_holidays(year: int) -> dict[date, str]:
    """The January federal holidays in 5 U.S.C. 6103: January 1 and the third Monday."""
    return {
        date(year, 1, 1): "New Year's Day",
        nth_weekday(year, 1, 0, 3): "Martin Luther King Jr. Day",
    }


CSS = f"""
@font-face{{font-family:D;font-weight:500 800;src:url({FONTS}/BricolageGrotesque-normal-500-800.woff2)}}
@font-face{{font-family:B;font-weight:400;src:url({FONTS}/AtkinsonHyperlegible-normal-400.woff2)}}
@font-face{{font-family:B;font-weight:700;src:url({FONTS}/AtkinsonHyperlegible-normal-700.woff2)}}
*{{box-sizing:border-box;margin:0;padding:0}}
:root{{--board:#20392F;--pencil:#F2B33D;--pale:#FDF3DC;--rule:#A9B2AB;--soft:#D5DAD4;--text:#24282C;--muted:#545C56}}
body{{font-family:B;color:var(--text);font-size:10.5pt;line-height:1.3;-webkit-print-color-adjust:exact}}
.sheet{{padding:.5in;display:flex;flex-direction:column;overflow:hidden;break-after:page}}
.sheet:last-child{{break-after:auto}}
.land .sheet{{width:11in;height:8.5in}} .port .sheet{{width:8.5in;height:11in}}
header{{display:flex;align-items:flex-end;justify-content:space-between;gap:.3in;padding-bottom:.09in;border-bottom:5pt solid var(--pencil);margin-bottom:.13in}}
h1{{font:800 27pt/1 D;color:var(--board);letter-spacing:-.02em;white-space:nowrap}}
h2{{font:700 11.5pt/1.2 D;color:var(--board)}}
.fill{{display:flex;gap:.22in;flex:1;justify-content:flex-end;font-size:10.5pt}}
.fill span{{display:flex;align-items:flex-end;gap:.07in;white-space:nowrap}}
.fill i{{display:block;border-bottom:1pt solid var(--rule);width:1.6in;height:.2in}}
.fill i.s{{width:.95in}}
footer{{display:flex;justify-content:space-between;align-items:center;margin-top:.11in;font-size:8.5pt;color:var(--muted)}}
.pencil{{width:1.05in;height:.13in;display:block}}
footer span{{white-space:nowrap}}
table{{border-collapse:collapse;width:100%;table-layout:fixed;flex:1}}
th,td{{border:1pt solid var(--rule);vertical-align:top;text-align:left;padding:.05in .07in}}
th{{font:700 10.5pt/1.2 D;color:var(--board);background:var(--pale)}}
.box{{border:1pt solid var(--rule);border-radius:6pt;padding:.09in .12in;display:flex;flex-direction:column;min-height:0}}
.box small,td small,th small{{font:400 8.5pt/1.25 B;color:var(--muted)}}
.lines{{flex:1;display:flex;flex-direction:column}}
.lines b{{flex:1;border-bottom:.8pt solid var(--soft)}}
.tick b{{display:flex;align-items:flex-end;padding-bottom:3pt}}
.tick b::before{{content:"";width:9pt;height:9pt;border:1pt solid var(--rule);border-radius:2pt}}
.row{{display:flex;gap:.14in;flex:1;min-height:0}} .row>.box{{flex:1}}
.gap{{height:.14in;flex:none}}
/* calendar */
.cal th{{height:.27in;text-align:center;vertical-align:middle}}
.cal td{{padding:.05in .08in}} .cal tbody tr{{height:.9in}}
.cal .n{{font:700 15pt/1 D;color:var(--board)}}
.cal .we{{background:#FBFBF9}}
.cal .hol{{background:var(--pale)}}
.cal .hol em{{display:block;font:700 8.5pt/1.2 B;margin-top:3pt}}
.cal .note h2{{font-size:10.5pt}}
.track th,.track td{{padding:0;text-align:center;vertical-align:middle;font-size:9pt}}
.track th:first-child,.track td:first-child{{width:2.15in}}
.track th:last-child,.track td:last-child{{width:.55in}}
.track thead th small{{display:block;font-size:8.5pt}}
.track .we{{background:#EDEFEA}}
/* reading */
.log td{{vertical-align:middle}} .log th{{height:.34in;vertical-align:middle}}
.c{{text-align:center!important}}
.bx{{display:inline-block;width:11pt;height:11pt;border:1pt solid var(--rule);border-radius:2pt;vertical-align:middle}}
.st{{width:13pt;height:13pt;vertical-align:middle;margin:0 1pt}}
.num{{font:700 10pt D;color:var(--board)}}
/* AP countdown */
.exam{{display:flex;gap:.12in;margin-bottom:.1in}}
.exam div{{flex:1;background:var(--pale);border-radius:6pt;padding:.06in .11in}}
.exam div:first-child{{flex:1.35;background:var(--board);color:#fff}}
.exam small{{display:block;font-size:8.5pt;color:var(--muted)}} .exam div:first-child small{{color:#DDE5DE}}
.exam b{{font:700 12.5pt/1.2 D}}
.ap td{{padding:.035in .07in;vertical-align:middle;font-size:9.2pt;line-height:1.24}} .ap th{{height:.25in;padding:0 .07in;vertical-align:middle;font-size:9.5pt}}
.ap td b{{display:block;font:700 10pt/1.2 D;color:var(--board)}}
.ap .when{{white-space:nowrap;font-size:9pt}} .ap .when em{{display:block;font:700 9pt/1.25 B;color:var(--board)}}
.ap .key td{{background:var(--pale)}}
.ap .bx{{margin:0 1.3pt}} .ap td:last-child{{padding:0;white-space:nowrap}}
.ap .day td{{background:var(--board);color:#fff}} .ap .day b{{color:#fff}} .ap .day .bx{{background:#fff}}
.kmt{{margin-top:.08in;font-size:8.8pt;line-height:1.35}}
.tall td{{height:.42in}} .two{{flex:none}} .two.tall{{flex:1;max-height:4in}} .two td,.two th{{font-size:9.5pt;vertical-align:middle}}
.plain{{list-style:none;font-size:9.6pt;line-height:1.35}} .plain li{{margin-top:.045in;padding-left:.2in;position:relative}}
.plain .bx{{position:absolute;left:0;top:1.5pt;width:9pt;height:9pt}}
.src li{{padding-left:0}}
.legal{{font-size:8.5pt;line-height:1.35;color:var(--muted);margin-top:.12in}}
h2.t{{margin:.15in 0 .06in}}
"""

PENCIL = (
    '<svg class="pencil" viewBox="0 0 105 13" aria-hidden="true"><rect x="0" y="1" width="9" height="11" rx="2" fill="#D5564B"/>'
    '<rect x="9" y="1" width="6" height="11" fill="#A9B2AB"/><rect x="15" y="1" width="72" height="11" fill="#F2B33D"/>'
    '<path d="M15 4.7h72M15 8.3h72" stroke="#D79A24" stroke-width=".8"/><path d="M87 1l17 5.5L87 12z" fill="#EBD3A6"/>'
    '<path d="M98.500 4.700l5.500 1.800-5.500 1.800z" fill="#24282C"/></svg>'
)
STAR = (
    '<svg class="st" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500l2.900 6.200 6.800.8-5 4.700 1.300 6.700-6-3.300-6 3.300'
    ' 1.300-6.700-5-4.700 6.800-.8z" fill="#fff" stroke="#8B958D" stroke-width="1.500" stroke-linejoin="round"/></svg>'
)


def sheet(title: str, fill: str, body: str, note: str) -> str:
    return (
        f'<section class="sheet"><header><h1>{title}</h1><div class="fill">{fill}</div></header>{body}'
        f"<footer><span>{note}</span>{PENCIL}<span>homeschoolaitutor.com</span></footer></section>"
    )


def blank(label: str, short: bool = False) -> str:
    return f"<span>{label} <i{' class=s' if short else ''}></i></span>"


def lines(n: int, tick: bool = False) -> str:
    return f'<div class="lines{" tick" if tick else ""}">' + "<b></b>" * n + "</div>"


def box(title: str, hint: str, n: int, tick: bool = False, grow: float = 1) -> str:
    small = f"<small>{hint}</small>" if hint else ""
    return f'<div class="box" style="flex:{grow}"><h2>{title}</h2>{small}{lines(n, tick)}</div>'


def month_table(first: int) -> str:
    """The month as a grid. `first` is the first column's weekday (0 Monday, 6 Sunday)."""
    holidays = january_holidays(YEAR)
    weeks = calendar.Calendar(first).monthdatescalendar(YEAR, MONTH)
    order = [day.weekday() for day in weeks[0]]
    out = ["<table class=cal><thead><tr>" + "".join(f"<th>{DAYS[d]}</th>" for d in order) + "</tr></thead><tbody>"]
    for week in weeks:
        inside = [day for day in week if day.month == MONTH]
        gap = 7 - len(inside)
        spare = ""
        if gap:
            head = "This month we want to" if inside[0].day == 1 else "Coming up in February"
            spare = f'<td class=note colspan={gap}><h2>{head}</h2></td>'
        cells = ""
        for day in inside:
            name = holidays.get(day)
            kind = "hol" if name else "we" if day.weekday() > 4 else ""
            extra = f"<em>{name}</em>" if name else ""
            cells += f'<td class="{kind}"><span class=n>{day.day}</span>{extra}</td>'
        out.append("<tr>" + (spare + cells if inside[0].day == 1 else cells + spare) + "</tr>")
    return "".join(out) + "</tbody></table>"


def tracker() -> str:
    days = [date(YEAR, MONTH, d) for d in range(1, calendar.monthrange(YEAR, MONTH)[1] + 1)]
    letters = ["M", "T", "W", "T", "F", "S", "S"]
    weekend = ["", "", "", "", "", " class=we", " class=we"]
    head = "".join(f"<th{weekend[d.weekday()]}><small>{letters[d.weekday()]}</small>{d.day}</th>" for d in days)
    row = "<tr><td></td>" + "".join(f"<td{weekend[d.weekday()]}></td>" for d in days) + "<td></td></tr>"
    return (
        f"<table class=track><thead><tr style='height:.42in'><th>Subject, habit or child</th>{head}<th>Total</th></tr></thead>"
        f"<tbody>{row * 14}</tbody></table>"
    )


def january_calendar() -> str:
    note = "Named days are US federal holidays."
    return "".join(
        [
            sheet("January 2027", blank("Name"), month_table(6), note + " Weeks start on Sunday."),
            sheet("January 2027", blank("Name"), month_table(0), note + " Weeks start on Monday."),
            sheet(
                "January 2027 tracker", blank("Name"), tracker(),
                "Write one thing per row. Check or color a box each day you do it.",
            ),
        ]
    )


def weekly_planner() -> str:
    head = "<thead><tr style='height:.3in'><th style='width:1.35in'>{}</th>" + "".join(f"<th>{d}</th>" for d in DAYS[:5]) + "</tr></thead>"
    subjects = ["Math", "Reading", "Writing", "Science", "History", "", ""]
    by_subject = "<table>" + head.format("Subject") + "<tbody>" + "".join(
        f"<tr style='height:.8in'><th>{s}</th>" + "<td></td>" * 5 + "</tr>" for s in subjects
    ) + "</tbody></table>"
    by_child = "<table>" + head.format("Child") + "<tbody>" + (
        "<tr style='height:1.2in'><th><small>Name</small></th>" + "<td></td>" * 5 + "</tr>"
    ) * 4 + "<tr style='height:.8in'><th>Together</th>" + "<td></td>" * 5 + "</tr></tbody></table>"
    fill = blank("Week of") + blank("Name")
    rest = (
        '<div class="row">' + box("Get ready", "Print, borrow, buy or set out", 7, True)
        + box("Appointments and outings", "Day, time and place", 7) + box("Read aloud", "Book and where we stopped", 7)
        + '</div><div class="gap"></div><div class="row">' + box("What went well", "", 6) + box("What to change", "", 6)
        + box("Carry over to next week", "Unfinished work, no hurry", 6, True) + "</div>"
    )
    return "".join(
        [
            sheet("Our week by subject", fill, by_subject, "Two rows are blank for your own subjects."),
            sheet("Our week by child", blank("Week of"), by_child, "Use Together for the work everyone shares."),
            sheet("The rest of the week", blank("Week of"), rest, "Fill in the top on the weekend and the bottom on Friday."),
        ]
    )


def reading_log() -> str:
    tick = "<td class=c><span class=bx></span></td>"
    daily = (
        "<table class=log><thead><tr><th style='width:.75in'>Date</th><th>Book</th><th class=c style='width:.95in'>Pages or minutes</th>"
        "<th class=c style='width:.68in'>On my own</th><th class=c style='width:.76in'>Together</th><th class=c style='width:.78in'>Listened</th></tr></thead><tbody>"
        + ("<tr><td></td><td></td><td></td>" + tick * 3 + "</tr>") * 22 + "</tbody></table>"
    )
    finished = (
        "<table class=log><thead><tr><th class=c style='width:.4in'></th><th>Title</th><th style='width:1.9in'>Author</th>"
        "<th style='width:.85in'>Finished</th><th class=c style='width:1.35in'>Color the stars</th></tr></thead><tbody>"
        + "".join(f"<tr><td class='c num'>{n}</td><td></td><td></td><td></td><td class=c>{STAR * 5}</td></tr>" for n in range(1, 21))
        + "</tbody></table>"
    )
    big = STAR.replace('class="st"', 'class="st" style="width:24pt;height:24pt"')
    page = (
        '<div class="box" style="flex:none;height:1.05in"><h2>Title and author</h2>' + lines(2) + "</div>"
        '<div class="gap"></div><div class="box" style="flex:1"><h2>Draw a part you want to remember</h2></div><div class="gap"></div>'
        '<div class="row" style="flex:none;height:2in">' + box("Who was in it", "", 4) + box("New words I met", "", 4) + "</div>"
        '<div class="gap"></div><div class="row" style="flex:none;height:1.7in">' + box("I would tell a friend", "", 3, grow=2)
        + f'<div class="box" style="align-items:center;justify-content:space-evenly"><h2>My stars</h2><div>{big * 5}</div></div></div>'
    )
    return "".join(
        [
            sheet("Reading log", blank("Name") + blank("Month", True), daily, "One line per sitting. Any book counts, and so does the same book again."),
            sheet("Books I finished", blank("Name") + blank("Year", True), finished, "Twenty books to a page. Print another when it is full."),
            sheet("My book page", blank("Name") + blank("Date", True), page, "Younger readers can draw, and a grown-up can write."),
        ]
    )


BX = "<span class=bx></span>"


def ap_countdown(p: dict) -> str:
    """Page 1 is the twelve dated weeks. Page 2 has the sections, a practice record and the free sources."""
    plan = ap.plan(p)
    exam = f"{ap.long(p['exam'])}"
    strip = (
        f"<div class=exam><div><small>Exam day</small><b>{exam}, 2027</b></div>"
        f"<div><small>{ap.session(p)}</small><b>{ap.usual_start(p)} at most schools</b></div>"
        f"<div><small>Start by</small><b>{ap.long(plan['start'])}</b></div></div>"
    )
    marks = dict(zip(p["timed"], plan["timed"])) | {12: plan["rehearsal"]}
    body = ""
    for n, ((first, last), (title, todo)) in enumerate(zip(plan["weeks"], ap.rows(p)), start=1):
        special = marks.get(n)
        on = f"<em>{ap.short(special, True)}</em>" if special else ""
        due = "".join(f" <strong>{ap.short(d, True)}: outline due.</strong>" for d in p["extra"] if first <= d <= last)
        body += (
            f"<tr{' class=key' if special else ''}><td class='c num'>{n}</td><td class=when>{ap.short(first)} to {ap.short(last)}{on}</td>"
            f"<td><b>{title}</b>{todo}{due}</td><td class=c>{BX * 4}</td></tr>"
        )
    a, b = plan["last"]
    body += f"<tr><td></td><td class=when>{ap.short(a)} to {ap.short(b)}</td><td><b>Last days</b>{ap.LAST_DAYS}</td><td class=c>{BX}</td></tr>"
    body += f"<tr class=day><td></td><td class=when>{ap.short(p['exam'], True)}</td><td><b>Exam day</b></td><td class=c>{BX}</td></tr>"
    weeks = (
        "<table class=ap><thead><tr><th class=c style='width:.36in'>Wk</th><th style='width:1.14in'>Dates</th><th>12-week countdown: what to do</th>"
        f"<th class=c style='width:.92in'>Sessions</th></tr></thead><tbody>{body}</tbody></table>"
        "<p class=kmt><strong>K, M or T:</strong> K, I did not know it. M, I knew it and made a mistake. T, I ran out of time. "
        "<strong>Sessions:</strong> plan four a week of 45 to 75 minutes, and tick a box for each. Dates in bold are timed sittings. Move them if you must, but keep them.</p>"
    )
    name = p["name"]
    size = "26pt" if len(name) < 26 else "19pt" if len(name) < 36 else "16.5pt"
    head = f'<span style="font-size:{size}">{name}</span>'
    return "".join([
        sheet(head, blank("Name"), strip + weeks, "Free 12-week countdown for May 2027."),
        sheet("Practice record", f"<span>{name}</span>", ap_record(p, plan), "Free 12-week countdown for May 2027."),
    ])


def ap_record(p: dict, plan: dict) -> str:
    total = sum(m for _, _, m in p["sections"])
    parts = "".join(f"<tr><td>{name}</td><td>{what}</td><td>{minutes} minutes</td></tr>" for name, what, minutes in p["sections"])
    about = "about " if p["slug"] == "ap-spanish-language" else ""
    how = "Answers are typed or recorded in Bluebook, College Board's testing app." if about else (
        "The whole exam is taken in Bluebook, College Board's testing app." if p["typed"]
        else "Multiple choice is taken in Bluebook, College Board's testing app. Free response is handwritten on paper.")
    if about:
        total = 150
    note = f" <strong>Watch for this:</strong> {p['note']}" if p["note"] else ""
    sat = [("Timed practice 1", plan["timed"][0]), ("Timed practice 2", plan["timed"][1]), ("Full rehearsal", plan["rehearsal"])]
    record = "".join(f"<tr><td><strong>{n}</strong><br>{ap.short(d, True)}</td>" + "<td></td>" * 5 + "</tr>" for n, d in sat)
    record += ("<tr><td></td>" + "<td></td>" * 5 + "</tr>") * (1 if len(p["sections"]) > 4 else 2)
    course = ap.COURSES.removeprefix("https://") + p["course"]
    links = "".join(f"<li>{x}</li>" for x in [
        f"<strong>Past free-response questions from recent years, with scoring guidelines:</strong><br>{course}/exam",
        f"<strong>Course and Exam Description</strong> (topics, weights, sample questions):<br>{course}",
        "<strong>AP test preview:</strong> in the Bluebook app, bluebook.collegeboard.org. It has no clock and no score.",
        "<strong>Multiple-choice sets:</strong> AP Classroom if your school gives you access, or a current review book from the library.",
    ])
    ask = [f"<strong>{ap.short(d, True)}:</strong> {text}" for d, text in p["extra"].items()] + [
        "My seat is confirmed with a school that gives this exam.",
        "I know the room, the arrival time and what to bring, from the coordinator.",
        "Bluebook is installed and opens on the device I will use.",
        "I have done one timed sitting at the same time of day as the exam.",
    ]
    return (
        "<h2>What the exam looks like</h2><p style='font-size:9.6pt;margin:.03in 0 .07in'>"
        f"Testing time is {about}{ap.clock(total)}. {how}{note}</p>"
        f"<table class=two><thead><tr><th>Section</th><th>What is in it</th><th style='width:1.5in'>Time</th></tr></thead><tbody>{parts}</tbody></table>"
        "<h2 class=t>My timed sittings</h2><table class='two tall'><thead><tr><th style='width:1.45in'>Sitting</th><th style='width:.95in'>Points</th>"
        "<th class=c style='width:.5in'>K</th><th class=c style='width:.5in'>M</th><th class=c style='width:.5in'>T</th><th>What I will fix next</th></tr></thead>"
        f"<tbody>{record}</tbody></table>"
        f"<h2 class=t>Free, and from the source</h2><ul class='plain src'>{links}</ul>"
        "<h2 class=t>Before exam week</h2><ul class=plain>" + "".join(f"<li>{BX}{x}</li>" for x in ask) + "</ul>"
        + f"<p class=legal style='margin-top:auto;padding-top:.12in'>{ap.DISCLAIMER.format('This sheet is')} It promises no score. Exam date, session and section times come from College Board's pages, "
        f"checked by web search on December 28, 2026. Start times differ in some places. Your AP coordinator's word comes first. Made with AI help.</p>"
    )


# slug: (PDF title, orientation, page count, body)
SHEETS = {
    "january-2027-calendar": ("January 2027 Calendar", "land", 3, january_calendar),
    "homeschool-weekly-planner": ("Weekly Homeschool Planner", "land", 3, weekly_planner),
    "reading-log": ("Reading Log", "port", 3, reading_log),
}
AP_SHEETS = {ap.file_name(p): (f"{p['name']} Countdown, May 2027", "port", 2, lambda p=p: ap_countdown(p)) for p in ap.EXAMS}
ALL = SHEETS | AP_SHEETS
AP_PREVIEW = ap.file_name(next(p for p in ap.EXAMS if p["slug"] == "ap-biology"))  # the one shown on the page

PRINT_JS = """
const {chromium}=require('playwright');
(async()=>{const [,src,out,w,h]=process.argv;const b=await chromium.launch();const p=await b.newPage();
await p.goto('file://'+src);await p.evaluate(()=>document.fonts.ready);
const over=await p.evaluate(()=>[...document.querySelectorAll('.sheet,.box,td,th,header')].filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1).map(e=>e.className+' '+e.textContent.slice(0,40)));
if(over.length){console.error('content does not fit:',over);process.exit(1)}
await p.pdf({path:out,width:w,height:h,printBackground:true,tagged:true});await b.close()})();
"""


def document(slug: str) -> str:
    title, side, _, body = ALL[slug]
    return f'<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>{title}</title><style>{CSS}</style><body class="{side}">{body()}</body></html>'


def make(slug: str) -> None:
    from PIL import Image

    OUT.mkdir(exist_ok=True)
    _, side, pages, _ = ALL[slug]
    size = ("11in", "8.5in") if side == "land" else ("8.5in", "11in")
    pdf = OUT / f"{slug}.pdf"
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / f"{slug}.html"
        src.write_text(document(slug), encoding="utf-8")
        subprocess.run(["node", "-e", PRINT_JS, str(src), str(pdf), *size], check=True)
        subprocess.run(["pdftoppm", "-r", "110", "-png", str(pdf), f"{tmp}/p"], check=True)
        shots = sorted(Path(tmp).glob("p-*.png"))
        if len(shots) != pages:
            raise SystemExit(f"{slug}: {len(shots)} pages, expected {pages}")
        for n, shot in enumerate(shots if slug in SHEETS or slug == AP_PREVIEW else [], start=1):
            Image.open(shot).convert("RGB").save(OUT / f"{slug}-{n}.webp", quality=82, method=6)
    print(f"{slug}: {pages} pages, {pdf.stat().st_size // 1024} KB")


if __name__ == "__main__":
    for name in sys.argv[1:] or ALL:
        make(name)
