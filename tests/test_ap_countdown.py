#!/usr/bin/env python3
"""Checks for the AP exam countdowns (hq#2902): dates, weeks, the page and the 14 PDFs."""

from __future__ import annotations

import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "tools"), str(ROOT / "tools" / "free")]
import ap_countdown as ap  # noqa: E402
import build_ap  # noqa: E402

FOLDER = ROOT / "free" / ap.FOLDER
# Typed out a second time on purpose, weekday included, so a slip in the builder fails here.
SCHEDULE = {
    "ap-human-geography": ("Mon, May 3", 1), "ap-biology": ("Mon, May 3", 2),
    "ap-us-government": ("Tue, May 4", 1), "ap-english-literature": ("Wed, May 5", 1),
    "ap-physics-1": ("Wed, May 5", 2), "ap-world-history": ("Thu, May 6", 1),
    "ap-chemistry": ("Thu, May 6", 2), "ap-us-history": ("Fri, May 7", 1),
    "ap-calculus-ab": ("Mon, May 10", 1), "ap-statistics": ("Tue, May 11", 2),
    "ap-english-language": ("Wed, May 12", 1), "ap-spanish-language": ("Thu, May 13", 1),
    "ap-environmental-science": ("Thu, May 13", 2), "ap-psychology": ("Fri, May 14", 2),
}
# Total testing time in minutes, from each exam's College Board page. Spanish is given as "about".
TOTAL = {
    "ap-human-geography": 135, "ap-biology": 180, "ap-us-government": 180, "ap-english-literature": 180,
    "ap-physics-1": 180, "ap-world-history": 195, "ap-chemistry": 195, "ap-us-history": 195,
    "ap-calculus-ab": 190, "ap-statistics": 180, "ap-english-language": 195,
    "ap-environmental-science": 160, "ap-psychology": 160,
}


def run(*args: str) -> str:
    return subprocess.run(args, capture_output=True, text=True, check=True).stdout


def flat(text: str) -> str:
    return re.sub(r"\s+", " ", text)


class PlanTest(unittest.TestCase):
    def test_dates_and_sessions(self):
        self.assertEqual({p["slug"]: (ap.short(p["exam"], True), p["session"]) for p in ap.EXAMS}, SCHEDULE)
        self.assertEqual({p["exam"].year for p in ap.EXAMS}, {2027})

    def test_every_ap_guide_in_the_shop_has_one(self):
        guides = {path.name.removesuffix("-12wk.html") for path in (ROOT / "packs").glob("ap-*-12wk.html")}
        self.assertEqual({p["slug"] for p in ap.EXAMS}, guides)

    def test_twelve_weeks_end_before_the_exam(self):
        for p in ap.EXAMS:
            plan = ap.plan(p)
            weeks = plan["weeks"]
            self.assertEqual((len(weeks), len(ap.rows(p))), (12, 12), p["slug"])
            self.assertEqual(plan["start"], weeks[0][0])
            for n, (first, last) in enumerate(weeks):
                self.assertEqual((first.strftime("%A"), last.strftime("%A")), ("Monday", "Sunday"))
                self.assertEqual(first, plan["start"] + timedelta(weeks=n))
            clear = (p["exam"] - weeks[-1][1]).days - 1
            self.assertTrue(2 <= clear <= 8, (p["slug"], clear))
            self.assertEqual(plan["last"], (weeks[-1][1] + timedelta(days=1), p["exam"] - timedelta(days=1)))
            self.assertTrue(date(2027, 2, 1) <= plan["start"] <= date(2027, 2, 15))

    def test_two_timed_dates_and_a_rehearsal_fall_in_the_weeks_that_say_so(self):
        for p in ap.EXAMS:
            plan, rows = ap.plan(p), ap.rows(p)
            timed = [n for n, (title, _) in enumerate(rows, 1) if title.startswith("Timed practice")]
            self.assertEqual(timed, list(p["timed"]), p["slug"])
            self.assertEqual(rows[11][0], "Full rehearsal")
            for n, day in [*zip(p["timed"], plan["timed"]), (12, plan["rehearsal"])]:
                self.assertEqual(day.strftime("%A"), "Saturday")
                self.assertTrue(plan["weeks"][n - 1][0] <= day <= plan["weeks"][n - 1][1])

    def test_section_times_add_up(self):
        for p in ap.EXAMS:
            total = sum(minutes for _, _, minutes in p["sections"])
            if p["slug"] in TOTAL:
                self.assertEqual(total, TOTAL[p["slug"]], p["slug"])
            else:
                self.assertAlmostEqual(total, 150, delta=10)

    def test_copy(self):
        text = (FOLDER / "index.html").read_text(encoding="utf-8").split("<main>")[1].split("</main>")[0]
        words = re.sub(r"<[^>]+>", " ", text) + repr([(p["weeks"], p["note"], p["extra"]) for p in ap.EXAMS]) + ap.REHEARSAL + ap.LAST_DAYS
        self.assertNotRegex(words, "[!\u2013\u2014\u2018\u2019\u201c\u201d]")
        self.assertNotRegex(words, r"(?i)guarantee|score a 5|proven|raise your score")


class PageTest(unittest.TestCase):
    def setUp(self):
        self.text = (FOLDER / "index.html").read_text(encoding="utf-8")

    def test_table_matches_the_plan_and_links_resolve(self):
        rows = re.findall(r"<tr><td><strong>.*?</tr>", self.text)
        self.assertEqual(len(rows), 14)
        for p, row in zip(ap.EXAMS, rows):
            self.assertIn(f"<strong>{p['name']}</strong>", row)
            exam, start = (date.fromisoformat(x) for x in re.findall(r'datetime="([\d-]+)"', row))
            self.assertEqual((exam, start), (p["exam"], ap.plan(p)["start"]))
            for day in (exam, start):
                self.assertIn(f">{day.strftime('%a, %b')} {day.day}<", row)
            self.assertIn(ap.session(p), row)
            links = re.findall(r'href="([^"]+)"', row)
            self.assertEqual(links, [f"{ap.file_name(p)}.pdf", f"../../{build_ap.pack(p)}", f"../../{build_ap.check(p)}"])
            for link in links:
                self.assertTrue((FOLDER / link).resolve().is_file(), link)

    def test_source_date_and_disclaimer(self):
        self.assertIn(ap.DATES_URL, self.text)
        self.assertIn("on December 28, 2026", self.text)
        self.assertIn("not affiliated with, endorsed by", self.text)

    def test_ways_in(self):
        post = (ROOT / "blog/ap-exam-study-plan-january-to-may/index.html").read_text(encoding="utf-8")
        self.assertIn(f"/free/{ap.FOLDER}/", post)
        self.assertIn(build_ap.POST, self.text)
        for page in ("subjects/ap-exams.html", "printables/index.html", "free/index.html", "llms.txt", "sitemap.xml"):
            self.assertIn(f"{ap.FOLDER}/", (ROOT / page).read_text(encoding="utf-8"), page)


@unittest.skipUnless(shutil.which("pdfinfo"), "poppler is not installed")
class PdfTest(unittest.TestCase):
    def test_two_letter_pages_with_the_right_dates(self):
        for p in ap.EXAMS:
            pdf, plan = str(FOLDER / f"{ap.file_name(p)}.pdf"), ap.plan(p)
            info = run("pdfinfo", pdf)
            self.assertRegex(info, r"Pages:\s+2\n")
            self.assertRegex(info, r"Page size:\s+612 x 792")
            self.assertIn(f"{p['name']} Countdown, May 2027", info)
            one, two = (flat(run("pdftotext", "-layout", "-f", n, "-l", n, pdf, "-")) for n in "12")
            self.assertIn(f"{ap.long(p['exam'])}, 2027", one)
            self.assertIn(ap.long(plan["start"]), one)
            self.assertIn(ap.usual_start(p), one)
            for first, last in plan["weeks"]:
                self.assertIn(f"{ap.short(first)} to {ap.short(last)}", one, p["slug"])
            for title, _ in ap.rows(p):
                self.assertIn(title, one, p["slug"])
            for day in [*plan["timed"], plan["rehearsal"]]:
                self.assertIn(ap.short(day, True), one)
                self.assertIn(ap.short(day, True), two)
            for _, what, minutes in p["sections"]:
                self.assertIn(f"{minutes} minutes", two)
                self.assertIn(what, two)
            self.assertIn("not affiliated with, endorsed by", two)
            self.assertNotRegex(one + two, "[!\u2013\u2014\ufffd]")

    def test_fonts_are_embedded_and_ours(self):
        for p in ap.EXAMS:
            rows = run("pdffonts", str(FOLDER / f"{ap.file_name(p)}.pdf")).splitlines()[2:]
            self.assertTrue(rows)
            for row in rows:
                self.assertRegex(row, r"Bricolage|Atkinson", p["slug"])
                self.assertEqual(row.split()[-5], "yes", row)

    def test_nothing_is_printed_in_the_margin(self):
        with tempfile.TemporaryDirectory() as tmp:
            for p in ap.EXAMS:
                run("pdftoppm", "-r", "50", "-gray", str(FOLDER / f"{ap.file_name(p)}.pdf"), f"{tmp}/{p['slug']}")
            shots = sorted(Path(tmp).glob("*.pgm"))
            self.assertEqual(len(shots), 28)
            for shot in shots:
                data = shot.read_bytes()
                head = re.match(rb"P5\s+(\d+)\s+(\d+)\s+255\s", data)
                w, h, edge = int(head.group(1)), int(head.group(2)), 20
                rows = [data[head.end() + y * w : head.end() + (y + 1) * w] for y in range(h)]
                self.assertLess(min(map(min, rows)), 100, shot.name)
                self.assertEqual(min(b"".join(rows[:edge] + rows[-edge:] + [r[:edge] + r[-edge:] for r in rows])), 255, shot.name)


if __name__ == "__main__":
    unittest.main()
