#!/usr/bin/env python3
"""Build the free printables pages: free/index.html and free/<slug>/index.html.

    python3 tools/build_blog.py     (runs this too; it is the one command to remember)
    python3 tools/build_free.py     this part alone

Everything the pages need lives in tools/free/: make_pdfs.py draws the PDFs and preview
images, and tools/free/files/ holds the results. This script copies them into free/, writes
the pages, adds their sitemap entries and links them from printables/index.html. The AP exam
countdown page is in build_ap.py. It uses the
standard library only, so a catalog publish that clears free/ gets it all back from
build_blog.py without a browser.
"""

from __future__ import annotations

import html
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_ap  # noqa: E402
import build_blog as blog  # noqa: E402

ROOT = blog.ROOT
SITE = blog.SITE
FILES = ROOT / "tools" / "free" / "files"
LASTMOD = "2026-12-28"
SHOP = "https://homeschoolaitutor.etsy.com/listing/"
LAND, PORT = (1210, 935), (935, 1210)

HUB = {
    "title": "Free homeschool printables: planner, log, AP plans",
    "description": "Free homeschool printables as PDFs: a January 2027 calendar, a weekly planner, a reading log and AP exam countdowns. No email needed.",
}
PRINTABLES = [
    {
        "slug": "january-2027-calendar",
        "name": "January 2027 calendar",
        "title": "Free printable January 2027 calendar (PDF)",
        "description": "Free January 2027 calendar to print: one page starting Sunday, one starting Monday, and a daily tracker. US Letter PDF, no email needed.",
        "lede": "A one-page month with room to write, in two versions, plus a tracker for the days you do school.",
        "size": LAND,
        "pages": [
            ("Weeks start on Sunday", "January 2027 calendar page with Sunday as the first column"),
            ("Weeks start on Monday", "January 2027 calendar page with Monday as the first column"),
            ("Daily tracker", "January 2027 tracker with a row for each subject and a column for each day"),
        ],
        "inside": [
            "<strong>Two versions of the month.</strong> Print the one that matches how your family thinks about a week. January 1 is a Friday, so the empty days at the start of the month hold a box for what you want to do.",
            "<strong>The two US federal holidays in January.</strong> New Year's Day is Friday, January 1. Martin Luther King Jr. Day is Monday, January 18.",
            "<strong>A tracker with 14 rows and 31 days.</strong> Write a subject, a habit or a child's name on each row and check off the days. Weekends are shaded, and the last column is for a total.",
        ],
        "use": "Print the month page and put it where everyone passes it. Write in appointments and days off first, then the school days that are left. Keep the tracker in a folder and fill it in at the end of each day.",
        "paid": [("Spring 2027 Term Planner", "4616709395"), ("Attendance and Hours Log", "4616719958")],
        "paid_note": "These are paid printables from our Etsy shop. The term planner covers March to June 2027.",
    },
    {
        "slug": "homeschool-weekly-planner",
        "name": "Weekly homeschool planner",
        "title": "Free printable weekly homeschool planner (PDF)",
        "description": "Free weekly homeschool planner to print: plan by subject or by child, with a page for errands, outings and what to carry over. No email needed.",
        "lede": "Three undated pages: the week by subject, the week by child, and everything around it.",
        "size": LAND,
        "pages": [
            ("By subject", "Weekly planner page with a row for each subject and a column for each weekday"),
            ("By child", "Weekly planner page with rows for four children and one for work done together"),
            ("The rest of the week", "Planner page with boxes for supplies, outings, read alouds and what to carry over"),
        ],
        "inside": [
            "<strong>Our week by subject.</strong> Monday to Friday across the top, with rows for math, reading, writing, science and history, and two rows left blank for your own subjects.",
            "<strong>Our week by child.</strong> The same five days with rows for up to four children, and a Together row for the work everyone shares.",
            "<strong>The rest of the week.</strong> Things to get ready, appointments and outings, the read aloud, what went well, what to change, and what to carry over.",
        ],
        "use": "Pick one of the first two pages, whichever fits how you plan, and print the third on the back. Nothing is dated, so you can start in any week and print it again for the next one.",
        "paid": [("Homeschool Weekly Planner 2026-27", "4616690291"), ("Year Curriculum Map", "4616711802")],
    },
    {
        "slug": "reading-log",
        "name": "Reading log",
        "title": "Free printable reading log for kids (PDF)",
        "description": "Free reading log to print: a daily log, a list of finished books with stars to color, and a page to draw and write about one book. No email needed.",
        "lede": "A daily log, a list of finished books, and a page for one book your child wants to remember.",
        "size": PORT,
        "pages": [
            ("Daily log", "Reading log page with columns for date, book, pages or minutes, and who read"),
            ("Books I finished", "Numbered list for twenty finished books with five stars to color beside each"),
            ("My book page", "Page with a large box to draw in and lines to write about one book"),
        ],
        "inside": [
            "<strong>A daily log with 22 lines.</strong> Date, book, and pages or minutes, with a box to check for reading alone, reading together or listening.",
            "<strong>Books I finished.</strong> Twenty numbered lines for title, author and date, and five stars to color for each book.",
            "<strong>My book page.</strong> A big box for a drawing, with space for who was in the book, new words, and what your child would tell a friend.",
        ],
        "use": "Give each child their own log. Audiobooks, read alouds and the same picture book for the tenth time all get a line. Save My book page for the books your child wants to talk about.",
        "paid": [("Reading Tracker and Book Log", "4616703972"), ("Narration and Literature Pages", "4616711148")],
    },
]

INDEX_ANCHOR = "</p></div><div class='subjects'>"
INDEX_LINK = "</p><p>Three are free, with no email needed: <a href='../free/january-2027-calendar/'>a January 2027 calendar</a>, <a href='../free/homeschool-weekly-planner/'>a weekly planner</a> and <a href='../free/reading-log/'>a reading log</a>. There is also <a href='../free/ap-exam-2027-countdown/'>a dated 12-week countdown for each of 14 AP exams</a>. You can also <a href='../make/'>make your own</a> math sheets, schedules, bingo cards and copywork."


def url(slug: str = "") -> str:
    return f"{SITE}/free/{slug}/" if slug else f"{SITE}/free/"


def structured(item: dict | None) -> str:
    org = {"@type": "Organization", "name": blog.ORG, "url": SITE + "/"}
    trail = [("Printables", SITE + "/printables/index.html"), ("Free printables", url())]

    def work(p: dict) -> dict:
        base = url(p["slug"])
        return {
            "@type": "CreativeWork",
            "name": p["name"],
            "description": p["description"],
            "url": base,
            "image": f"{base}{p['slug']}-1.webp",
            "isAccessibleForFree": True,
            "inLanguage": "en-US",
            "publisher": org,
            "encoding": {
                "@type": "MediaObject",
                "contentUrl": f"{base}{p['slug']}.pdf",
                "encodingFormat": "application/pdf",
            },
        }

    if item:
        trail.append((item["name"], url(item["slug"])))
        main = work(item)
    else:
        main = {
            "@type": "CollectionPage",
            "name": "Free homeschool printables",
            "description": HUB["description"],
            "url": url(),
            "publisher": org,
            "hasPart": [*(work(p) for p in PRINTABLES), {"@type": "CollectionPage", "name": build_ap.META["name"], "url": url(build_ap.META["slug"])}],
        }
    crumbs = [{"@type": "ListItem", "position": n, "name": name, "item": link} for n, (name, link) in enumerate(trail, 1)]
    return blog.json_ld({"@context": "https://schema.org", "@graph": [main, {"@type": "BreadcrumbList", "itemListElement": crumbs}]})


def page(path: Path, meta: dict, canonical: str, ld: str, main: str) -> None:
    text = blog.chrome(path, meta["title"], meta["description"], canonical, ld, main, "website")
    text = text.replace(
        "<!-- Built by tools/build_blog.py from posts/. Edit the Markdown, then rebuild. -->",
        "<!-- Built by tools/build_free.py. Edit it there, then run tools/build_blog.py. -->",
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def picture(src: str, alt: str, size: tuple[int, int], lazy: bool = False) -> str:
    extra = ' loading="lazy"' if lazy else ""
    return (
        f'<img src="{src}" alt="{html.escape(alt, quote=True)}" width="{size[0]}" height="{size[1]}"'
        f' style="border:1px solid var(--line)"{extra}>'
    )


def landing(p: dict) -> str:
    slug = p["slug"]
    size_kb = round((FILES / f"{slug}.pdf").stat().st_size / 1024)
    button = f'<p><a class="cta" href="{slug}.pdf">Download the free PDF</a></p>'
    rest = "".join(
        "<div>" + picture(f"{slug}-{n}.webp", alt, p["size"], True) + f'<p class="crumbs">Page {n}: {label}</p></div>'
        for n, (label, alt) in enumerate(p["pages"], 1)
        if n > 1
    )
    inside = "".join(f"<li>{line}</li>" for line in p["inside"])
    paid = "".join(f'<li><a href="{SHOP}{listing}">{name} on Etsy</a></li>' for name, listing in p["paid"])
    others = "".join(f'<li><a href="../{o["slug"]}/">{o["name"]}</a></li>' for o in PRINTABLES if o is not p)
    cover = picture(f"{slug}-1.webp", p["pages"][0][1], p["size"])
    return f"""<div class="wrap"><div class="product">
<div>{cover}</div>
<div><p class="crumbs"><a href="../../printables/index.html">Printables</a> / <a href="../">Free</a></p>
<h1>{p["name"]}</h1>
<p>{p["lede"]}</p>
{button}
<p class="crumbs">Free. {len(p["pages"])} pages, US Letter, {size_kb} KB. No email or account needed.</p></div>
</div>
<div class="prose">
<h2>What is in it</h2>
<ul>{inside}</ul>
<div class="bgrid">{rest}</div>
<h2>How to use it</h2>
<p>{p["use"]}</p>
<h2>Printing</h2>
<p>Print on US Letter paper at 100 percent, or "Actual size". Every page keeps half an inch clear at the edges. The color is light, and the pages read just as well in black and white. Print as many copies as your family needs.</p>
<p>These pages were made with AI help.</p>
{button}
<h2>If you want a full kit</h2>
<p>{p.get("paid_note", "These are paid printables from our Etsy shop.")}</p>
<ul>{paid}</ul>
<h2>More free printables</h2>
<ul>{others}</ul>
</div></div>"""


def hub() -> str:
    cards = ""
    for p in PRINTABLES:
        slug = p["slug"]
        cover = picture(f"{slug}/{slug}-1.webp", "", p["size"])
        cards += (
            f'<article><a href="{slug}/" tabindex="-1" aria-hidden="true">{cover}</a>'
            f'<h2><a href="{slug}/">{p["name"]}</a></h2><p>{p["lede"]}</p></article>'
        )
    cards += build_ap.card(picture, PORT)
    return f"""<div class="wrap"><div class="sub-hero">
<p class="crumbs"><a href="../printables/index.html">Printables</a></p>
<h1>Free homeschool printables</h1>
<p>PDFs to print at home. US Letter, no email or account needed.</p></div>
<div class="bgrid" style="padding-block:10px 40px">{cards}</div>
<div class="prose" style="padding-bottom:40px"><h2>Make your own</h2>
<p>The <a href="../make/">free makers</a> print math sheets, bingo cards, copywork and a weekly schedule from what you choose.</p></div></div>"""


def update_sitemap() -> None:
    path = ROOT / "sitemap.xml"
    lines = [line for line in path.read_text(encoding="utf-8").splitlines() if f"<loc>{SITE}/free/" not in line and f"<loc>{SITE}/make/" not in line]
    makers = sorted(f"{SITE}/{p.parent.relative_to(ROOT).as_posix()}/" for p in (ROOT / "make").rglob("index.html"))
    for loc in [url(), *sorted(url(p["slug"]) for p in [*PRINTABLES, build_ap.META]), *makers]:
        after = (
            n for n, line in enumerate(lines)
            if line.strip() == "</urlset>" or ("<loc>" in line and line.split("<loc>", 1)[1].split("</loc>", 1)[0] > loc)
        )
        spot = next(after, None)
        if spot is None:
            raise SystemExit("sitemap.xml has no urlset close tag")
        lines.insert(spot, blog.sitemap_line(loc, LASTMOD))
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def link_from_printables() -> None:
    path = ROOT / "printables" / "index.html"
    text = path.read_text(encoding="utf-8")
    if INDEX_LINK in text:
        return
    if text.count(INDEX_ANCHOR) != 1:
        raise SystemExit("could not add the free printables line to printables/index.html")
    path.write_text(text.replace(INDEX_ANCHOR, INDEX_LINK + INDEX_ANCHOR), encoding="utf-8")


def build_ap_page(folder: Path) -> None:
    meta, base = build_ap.META, url(build_ap.META["slug"])
    org = {"@type": "Organization", "name": blog.ORG, "url": SITE + "/"}
    ld = blog.json_ld({"@context": "https://schema.org", "@graph": build_ap.structured(SITE, org, base)})
    page(folder / "index.html", meta, base, ld, build_ap.main(picture, PORT))
    build_ap.copy_files(FILES, folder)


def build() -> None:
    out = ROOT / "free"
    shutil.rmtree(out, ignore_errors=True)
    page(out / "index.html", HUB, url(), structured(None), hub())
    for p in PRINTABLES:
        folder = out / p["slug"]
        page(folder / "index.html", p, url(p["slug"]), structured(p), landing(p))
        for name in [f"{p['slug']}.pdf", *(f"{p['slug']}-{n}.webp" for n in range(1, len(p["pages"]) + 1))]:
            shutil.copyfile(FILES / name, folder / name)
    build_ap_page(out / build_ap.META["slug"])
    update_sitemap()
    link_from_printables()
    build_ap.link_from_subject(ROOT)
    print(f"built {len(PRINTABLES) + 1} free printable page(s)")


if __name__ == "__main__":
    build()
