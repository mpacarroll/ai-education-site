#!/usr/bin/env python3
"""Checks for the free printables: the pages in free/, their PDFs and the January dates."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "tools"), str(ROOT / "tools" / "free")]
import build_blog  # noqa: E402
import build_ap  # noqa: E402
import build_free  # noqa: E402
import make_pdfs  # noqa: E402

FREE = ROOT / "free"
SLUGS = [p["slug"] for p in build_free.PRINTABLES]
AP = build_ap.META["slug"]
MARGIN = 0.4  # inches


class Page(HTMLParser):
    def __init__(self, path: Path):
        super().__init__()
        self.tags: list[tuple[str, dict]] = []
        self.text = path.read_text(encoding="utf-8")
        self.feed(self.text)

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

    def all(self, tag: str) -> list[dict]:
        return [attrs for name, attrs in self.tags if name == tag]

    def meta(self, key: str) -> str:
        return next(m["content"] for m in self.all("meta") if key in (m.get("name"), m.get("property")))


def pages() -> dict[str, Path]:
    return {"": FREE / "index.html", **{slug: FREE / slug / "index.html" for slug in [*SLUGS, AP]}}


def run(*args: str) -> str:
    return subprocess.run(args, capture_output=True, text=True, check=True).stdout


def snapshot() -> dict[str, bytes]:
    files = [p for p in FREE.rglob("*") if p.is_file()]
    return {str(p.relative_to(ROOT)): p.read_bytes() for p in [*files, ROOT / "sitemap.xml", ROOT / "printables/index.html", ROOT / "subjects/ap-exams.html"]}


class FreePagesTest(unittest.TestCase):
    def test_committed_pages_match_the_builder(self):
        before = snapshot()
        build_free.build()
        self.assertEqual(snapshot(), before)

    def test_blog_build_restores_everything_after_a_catalog_publish(self):
        # A publish deletes free/ and replaces sitemap.xml, printables/index.html and subjects/ap-exams.html.
        before = snapshot()
        shutil.rmtree(FREE)
        sitemap = ROOT / "sitemap.xml"
        sitemap.write_text("".join(x for x in before["sitemap.xml"].decode().splitlines(True) if "/free/" not in x), encoding="utf-8")
        index = ROOT / "printables" / "index.html"
        index.write_text(before["printables/index.html"].decode().replace(build_free.INDEX_LINK, ""), encoding="utf-8")
        subject = ROOT / "subjects" / "ap-exams.html"
        subject.write_text(before["subjects/ap-exams.html"].decode().replace(build_ap.SUBJECT_LINK, ""), encoding="utf-8")
        try:
            build_blog.build()
            self.assertEqual(snapshot(), before)
        finally:
            for name, data in before.items():
                (ROOT / name).parent.mkdir(parents=True, exist_ok=True)
                (ROOT / name).write_bytes(data)

    def test_head(self):
        titles, descriptions = set(), set()
        for slug, path in pages().items():
            page = Page(path)
            title = re.search(r"<title>(.*?)</title>", page.text).group(1)
            description = page.meta("description")
            self.assertLess(len(title), 60, slug)
            self.assertLess(len(description), 155, slug)
            titles.add(title)
            descriptions.add(description)
            self.assertEqual(len(page.all("h1")), 1, slug)
            canonical = build_free.url(slug)
            self.assertEqual([x["href"] for x in page.all("link") if x.get("rel") == "canonical"], [canonical])
            self.assertEqual(page.meta("og:url"), canonical)
            self.assertEqual(page.meta("og:title"), title)
            self.assertEqual(page.meta("og:description"), description)
            self.assertTrue(page.meta("og:image"))
        self.assertEqual((len(titles), len(descriptions)), (5, 5))

    def test_every_link_and_file_resolves_inside_the_site(self):
        for slug, path in pages().items():
            page = Page(path)
            refs = [a["href"] for a in page.all("a") + page.all("link")] + [x["src"] for x in page.all("img") + page.all("script") if "src" in x]
            self.assertGreater(len(refs), 20)
            for ref in refs:
                link = urlsplit(ref)
                if link.scheme == "mailto" or (link.netloc and link.netloc != "homeschoolaitutor.com"):
                    continue
                base = ROOT if link.netloc or link.path.startswith("/") else path.parent
                target = (base / link.path.lstrip("/")).resolve() if link.path else path
                target = target / "index.html" if target.is_dir() else target
                self.assertTrue(target.is_file(), f"{slug}: {ref}")
                self.assertTrue(target.is_relative_to(ROOT), f"{slug}: {ref}")
            for img in page.all("img"):
                self.assertIn("alt", img)

    def test_download_is_direct_and_ungated(self):
        for slug in SLUGS:
            page = Page(FREE / slug / "index.html")
            buttons = [a["href"] for a in page.all("a") if a.get("class") == "cta"]
            self.assertEqual(buttons, [f"{slug}.pdf"] * 2)
            main = page.text.split("<main>")[1].split("</main>")[0]
            self.assertNotIn("<form", main)
            self.assertNotIn("<input", main)

    def test_etsy_links_are_recorded_listings_under_the_right_name(self):
        for p in build_free.PRINTABLES:
            main = (FREE / p["slug"] / "index.html").read_text(encoding="utf-8").split("<main>")[1].split("</main>")[0]
            links = re.findall(r'href="(https?://[^"]+)">([^<]*)<', main)
            self.assertEqual(len(links), 2, p["slug"])
            for href, words in links:
                self.assertRegex(href, r"^https://homeschoolaitutor\.etsy\.com/listing/\d+$")
                name = words.removesuffix(" on Etsy")
                source = [f.read_text(encoding="utf-8") for f in (ROOT / "printables").glob("*.html") if f"<h1>{name}</h1>" in f.read_text(encoding="utf-8")]
                self.assertEqual(len(source), 1, name)
                self.assertIn(f"class='cta' href='{href}'", source[0], name)

    def test_structured_data(self):
        for slug, path in pages().items():
            page = Page(path)
            raw = re.findall(r'<script type="application/ld\+json">(.*?)</script>', page.text)
            self.assertEqual(len(raw), 1)
            main, crumbs = json.loads(raw[0])["@graph"]
            self.assertEqual(main["url"], build_free.url(slug))
            self.assertNotRegex(raw[0], r"[Rr]ating|[Rr]eview|Offer")
            for work in main.get("hasPart", [main]):
                if work["@type"] == "CollectionPage":
                    self.assertEqual(work["url"], build_free.url(AP))
                    continue
                self.assertIs(work["isAccessibleForFree"], True)
                for link in filter(None, (work.get("image"), work["encoding"]["contentUrl"])):
                    self.assertTrue((ROOT / urlsplit(link).path.lstrip("/")).is_file(), link)
            for n, crumb in enumerate(crumbs["itemListElement"], 1):
                self.assertEqual(crumb["position"], n)
            self.assertEqual(crumbs["itemListElement"][-1]["item"], build_free.url(slug))

    def test_sitemap_and_way_in(self):
        locs = re.findall(r"<loc>(.*?)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))
        for slug in pages():
            self.assertEqual(locs.count(build_free.url(slug)), 1, slug)
        self.assertEqual(sum("/free/" in loc for loc in locs), 5)
        index = (ROOT / "printables" / "index.html").read_text(encoding="utf-8")
        self.assertEqual(index.count(build_free.INDEX_LINK), 1)

    def test_scripts_are_only_the_ones_every_page_has(self):
        usual = {s.get("src", "").split("/")[-1] for s in Page(ROOT / "blog" / "index.html").all("script")}
        for path in pages().values():
            self.assertEqual({s.get("src", "").split("/")[-1] for s in Page(path).all("script")}, usual)


class CalendarTest(unittest.TestCase):
    def test_january_2027(self):
        self.assertEqual(date(2027, 1, 1).strftime("%A"), "Friday")
        self.assertEqual(
            make_pdfs.january_holidays(2027),
            {date(2027, 1, 1): "New Year's Day", date(2027, 1, 18): "Martin Luther King Jr. Day"},
        )
        self.assertEqual(date(2027, 1, 18).strftime("%A"), "Monday")


@unittest.skipUnless(shutil.which("pdfinfo"), "poppler is not installed")
class PdfTest(unittest.TestCase):
    def test_letter_pages_and_real_text(self):
        for slug, (title, side, count, _) in make_pdfs.SHEETS.items():
            pdf = str(FREE / slug / f"{slug}.pdf")
            info = run("pdfinfo", "-l", "99", pdf)
            self.assertEqual(int(re.search(r"Pages:\s+(\d+)", info).group(1)), count, slug)
            sizes = re.findall(r"Page +\d+ size: +([\d.]+) x ([\d.]+)", info)
            want = (792.0, 612.0) if side == "land" else (612.0, 792.0)
            self.assertEqual([tuple(map(float, s)) for s in sizes], [want] * count, slug)
            self.assertRegex(info, rf"Title:\s+{title}")
            for n in range(1, count + 1):
                words = run("pdftotext", "-f", str(n), "-l", str(n), pdf, "-")
                self.assertIn("homeschoolaitutor.com", words)
                self.assertNotRegex(words, "[!\u2013\u2014\ufffd]")

    def test_fonts_are_embedded_and_ours(self):
        for slug in SLUGS:
            rows = run("pdffonts", str(FREE / slug / f"{slug}.pdf")).splitlines()[2:]
            self.assertTrue(rows)
            for row in rows:
                self.assertRegex(row, r"Bricolage|Atkinson", slug)
                self.assertEqual(row.split()[-5], "yes", row)  # emb

    def test_nothing_is_printed_inside_the_margin(self):
        dpi = 100
        edge = int(MARGIN * dpi)
        with tempfile.TemporaryDirectory() as tmp:
            for slug in SLUGS:
                run("pdftoppm", "-r", str(dpi), "-gray", str(FREE / slug / f"{slug}.pdf"), f"{tmp}/{slug}")
            shots = sorted(Path(tmp).glob("*.pgm"))
            self.assertEqual(len(shots), 9)
            for shot in shots:
                data = shot.read_bytes()
                head = re.match(rb"P5\s+(\d+)\s+(\d+)\s+255\s", data)
                w, h = int(head.group(1)), int(head.group(2))
                rows = [data[head.end() + y * w : head.end() + (y + 1) * w] for y in range(h)]
                self.assertLess(min(map(min, rows)), 100, shot.name)  # not a blank page
                border = b"".join(rows[:edge] + rows[-edge:] + [r[:edge] + r[-edge:] for r in rows])
                self.assertEqual(min(border), 255, shot.name)

    def test_printed_dates_sit_under_the_right_weekday(self):
        pdf = str(FREE / "january-2027-calendar" / "january-2027-calendar.pdf")
        for n in (1, 2):
            boxes = run("pdftotext", "-bbox", "-f", str(n), "-l", str(n), pdf, "-")
            words = [
                ((float(a) + float(b)) / 2, float(y), text)
                for a, y, b, text in re.findall(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)"[^>]*>([^<]*)<', boxes)
            ]
            columns = {text: x for x, _, text in words if text in make_pdfs.DAYS}
            self.assertEqual(len(columns), 7)
            self.assertEqual(min(columns, key=columns.get), ["Sunday", "Monday"][n - 1])
            days = [(x, y, int(text)) for x, y, text in words if text.isdigit() and int(text) < 32]
            self.assertEqual([d for _, _, d in days], list(range(1, 32)))
            width = (max(columns.values()) - min(columns.values())) / 6
            for x, _, d in days:
                left = {name: x - (center - width / 2) for name, center in columns.items()}
                name = next(k for k, v in left.items() if 0 <= v < width)
                self.assertEqual(name, date(2027, 1, d).strftime("%A"), f"page {n}, January {d}")
            day_x = {d: x for x, _, d in days}
            for word, d in (("Year's", 1), ("Luther", 18)):
                x, y = next((x, y) for x, y, text in words if text.replace("\u2019", "'").replace("&#39;", "'").replace("&apos;", "'") == word)
                self.assertLess(abs(x - day_x[d]), width)

    def test_tracker_weekday_letters(self):
        pdf = str(FREE / "january-2027-calendar" / "january-2027-calendar.pdf")
        boxes = run("pdftotext", "-bbox", "-f", "3", "-l", "3", pdf, "-")
        words = [((float(a) + float(b)) / 2, t) for a, b, t in re.findall(r'<word xMin="([\d.]+)"[^>]*xMax="([\d.]+)"[^>]*>([^<]*)<', boxes)]
        letters = sorted((x, t) for x, t in words if re.fullmatch("[MTWFS]", t))
        days = sorted((x, int(t)) for x, t in words if t.isdigit() and int(t) < 32)
        self.assertEqual([d for _, d in days], list(range(1, 32)))
        self.assertEqual([t for _, t in letters], [date(2027, 1, d).strftime("%A")[0] for d in range(1, 32)])


if __name__ == "__main__":
    unittest.main()
