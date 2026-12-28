"""The page for the 14 AP exam countdowns: free/ap-exam-2027-countdown/ (hq#2902).

build_free.py calls this, and build_blog.py calls that. Dates and weeks are in
tools/free/ap_countdown.py; the PDFs are drawn by tools/free/make_pdfs.py.
"""

from __future__ import annotations

import html
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "free"))
import ap_countdown as ap  # noqa: E402

META = {
    "slug": ap.FOLDER,
    "name": "AP exam countdowns for May 2027",
    "title": "AP Exam Dates 2027 and a Free 12-Week Countdown (PDF)",
    "description": "May 2027 dates for 14 AP exams, the Monday to start by, and a free dated 12-week countdown PDF for each one. US Letter, no email needed.",
    "lede": "A dated two-page plan for each of 14 AP exams, counted back from its May 2027 date.",
}
PREVIEW = f"{ap.EXAMS[1]['slug']}-2027-countdown"
POST = "../../blog/ap-exam-study-plan-january-to-may/"
SUBJECT_ANCHOR = "</p></div><div class='subjects'>"
SUBJECT_LINK = f"</p><p>Free: <a href='../free/{ap.FOLDER}/'>May 2027 exam dates and a dated 12-week countdown PDF for each exam</a>."


def pack(p: dict) -> str:
    return f"packs/{p['slug']}-12wk.html"


def check(p: dict) -> str:
    return f"diagnostics/{p['slug']}-placement-diagnostic.html"


def table(exams: list[dict]) -> str:
    body = ""
    for p in exams:
        plan = ap.plan(p)
        body += (
            f"<tr><td><strong>{p['name']}</strong><br><a href=\"{ap.file_name(p)}.pdf\" aria-label=\"Countdown PDF, {p['name']}\">Countdown PDF</a> &middot; "
            f"<a href=\"../../{pack(p)}\" aria-label=\"Guide, {p['name']}\">Guide</a> &middot; <a href=\"../../{check(p)}\" aria-label=\"Free check, {p['name']}\">Free check</a></td>"
            f"<td><time datetime=\"{p['exam'].isoformat()}\">{ap.short(p['exam'], True)}</time><br>{ap.session(p)}</td>"
            f"<td><time datetime=\"{plan['start'].isoformat()}\">{ap.short(plan['start'], True)}</time></td></tr>"
        )
    return f"<table><thead><tr><th>Exam</th><th>Exam date</th><th>Start by</th></tr></thead><tbody>{body}</tbody></table>"


def main(picture, size: tuple[int, int]) -> str:
    one = [p for p in ap.EXAMS if p["exam"].day < 8]
    two = [p for p in ap.EXAMS if p["exam"].day > 8]
    cover = picture(f"{PREVIEW}-1.webp", "Page 1 of the AP Biology countdown: twelve dated weeks with boxes to tick, two timed practice dates and a full rehearsal", size)
    second = picture(f"{PREVIEW}-2.webp", "Page 2 of the AP Biology countdown: exam sections and times, a record for timed sittings, free official sources and a checklist", size, True)
    return f"""<div class="wrap"><div class="product">
<div>{cover}</div>
<div><p class="crumbs"><a href="../../printables/index.html">Printables</a> / <a href="../">Free</a></p>
<h1>AP exam dates for May 2027, with a free 12-week countdown for each</h1>
<p>{META["lede"]} Print it, tick the boxes, and always know which week you are in.</p>
<p><a class="cta" href="#exams">Pick your exam</a></p>
<p class="crumbs">Free. 14 PDFs, 2 pages each, US Letter. No email or account needed.</p></div>
</div>
<div class="prose">
<h2 id="exams">Exams from May 3 to 7, 2027</h2>
{table(one)}
<h2>Exams from May 10 to 14, 2027</h2>
{table(two)}
<p>Session 1 starts at 8 a.m. local time and Session 2 at 12 p.m. at most schools, including all of the lower 48 states, Hawaii and Washington, D.C. Some places differ, and Alaska starts an hour earlier. Your AP coordinator has the time for your school.</p>
<p>These are the 14 exams we have a guide for. College Board's <a href="{ap.DATES_URL}">2027 AP Exam Dates page</a> lists every exam, and the late-testing dates of May 17 to 21.</p>
<h2>What is on each sheet</h2>
<ul><li><strong>Page 1: twelve dated weeks.</strong> Each week has one job and four boxes to tick, one for each study session. Two timed practice dates and one full rehearsal are marked, all on Saturdays.</li>
<li><strong>Page 2: a practice record.</strong> The exam's sections and times, a place to log each timed sitting, where to find free official questions, and a short list for exam week.</li></ul>
<div class="bgrid"><div>{second}<p class="crumbs">Page 2, shown for AP Biology</p></div></div>
<h2>How the dates are counted</h2>
<p>Weeks run Monday to Sunday. Week 12 always leaves at least two clear days before the exam, so the rehearsal is never right before it. For a Monday or Tuesday exam, that means starting a week earlier.</p>
<p>The start date is the latest one that fits all twelve weeks. Starting in January is better, because it leaves room for a sick week. Our <a href="{POST}">AP study plan from January to May</a> shows how to use the spare weeks, and what to cut if you start late.</p>
<h2>What you need</h2>
<p>You can do the whole plan without buying anything from us. College Board publishes recent free-response questions with scoring guidelines for each exam, and a Course and Exam Description that lists every topic. Its Bluebook app has free test previews. For multiple-choice practice, use AP Classroom if your school gives you access, or a current review book from the library.</p>
<p>You do need a seat. Homeschooled students take AP exams at a school that agrees to host them, so settle that first. The main ordering deadline was November 13, 2026, but a school can still add a homeschooled student until <strong>March 12, 2027</strong>. The <a href="{POST}">study plan</a> covers how.</p>
<h2>If you want the lessons too</h2>
<p>The sheet says what each week is for. Our <a href="../../subjects/ap-exams.html">AP guides</a> are the paid version: twelve weeks in the same order, with the AI tutor prompts written out and a check at the end of each week. Try the free check first. It shows which week to start with.</p>
<h2>Printing</h2>
<p>Print on US Letter paper at 100 percent, or "Actual size". Put page 1 on the wall and keep page 2 in a folder.</p>
<h2>Where the dates come from</h2>
<p>We read the exam dates, sessions and section times on College Board's pages by web search on December 28, 2026: the dates page linked above, and each exam's own page. Dates can change. Check with your AP coordinator before you plan around one.</p>
<p><em>{ap.DISCLAIMER.format("These sheets are")} They promise no score. They were made with AI help.</em></p>
</div></div>"""


def structured(site: str, org: dict, url: str) -> list[dict]:
    """The page and its breadcrumb. Each PDF is a free work; the exams are not ours to mark up as events."""
    works = [
        {
            "@type": "CreativeWork",
            "name": f"{p['name']} 12-week countdown, May 2027",
            "url": url,
            "isAccessibleForFree": True,
            "inLanguage": "en-US",
            "publisher": org,
            "encoding": {"@type": "MediaObject", "contentUrl": f"{url}{ap.file_name(p)}.pdf", "encodingFormat": "application/pdf"},
        }
        for p in ap.EXAMS
    ]
    trail = [("Printables", site + "/printables/index.html"), ("Free printables", site + "/free/"), (META["name"], url)]
    crumbs = [{"@type": "ListItem", "position": n, "name": name, "item": link} for n, (name, link) in enumerate(trail, 1)]
    page = {"@type": "CollectionPage", "name": META["name"], "description": META["description"], "url": url, "publisher": org, "hasPart": works}
    return [page, {"@type": "BreadcrumbList", "itemListElement": crumbs}]


def card(picture, size: tuple[int, int]) -> str:
    cover = picture(f"{ap.FOLDER}/{PREVIEW}-1.webp", "", size)
    return (
        f'<article><a href="{ap.FOLDER}/" tabindex="-1" aria-hidden="true">{cover}</a>'
        f'<h2><a href="{ap.FOLDER}/">{html.escape(META["name"])}</a></h2><p>{META["lede"]}</p></article>'
    )


def copy_files(files: Path, folder: Path) -> None:
    for name in [*(f"{ap.file_name(p)}.pdf" for p in ap.EXAMS), f"{PREVIEW}-1.webp", f"{PREVIEW}-2.webp"]:
        shutil.copyfile(files / name, folder / name)


def link_from_subject(root: Path) -> None:
    """A catalog publish rewrites subjects/ap-exams.html, so the way in is put back each time."""
    path = root / "subjects" / "ap-exams.html"
    text = path.read_text(encoding="utf-8")
    if SUBJECT_LINK in text:
        return
    if text.count(SUBJECT_ANCHOR) != 1:
        raise SystemExit("could not add the AP countdown line to subjects/ap-exams.html")
    path.write_text(text.replace(SUBJECT_ANCHOR, SUBJECT_LINK + SUBJECT_ANCHOR), encoding="utf-8")
