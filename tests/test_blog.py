#!/usr/bin/env python3
"""Checks for the static blog build."""

from __future__ import annotations

import csv
import json
import re
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build_blog  # noqa: E402
import listing_coverage  # noqa: E402

POST = ROOT / "blog" / "homeschool-psat-prep-12-week-plan" / "index.html"
SEWING = ROOT / "blog" / "homeschool-sewing-curriculum-guide" / "index.html"
SOURCE = ROOT / "posts" / "homeschool-psat-prep-12-week-plan.md"
ETSY = "https://homeschoolaitutor.etsy.com/listing/4587938543"
SEWING_LISTING = "https://homeschoolaitutor.etsy.com/listing/4588033952"
SHOP = "https://homeschoolaitutor.etsy.com"


# hq#2831: one post for each of eight listings that no article led to: (free check, listing).
LISTING_POSTS = {
    "teach-a-foreign-language-you-dont-speak": ("language-immersion", "4587720924"),
    "help-your-teen-study-for-the-permit-test": ("driving-theory", "4587927494"),
    "gardening-with-kids-in-winter": ("gardening-for-kids", "4587768090"),
    "help-your-child-memorize-things": ("memory-for-kids", "4587747714"),
    "is-your-child-ready-for-a-pet": ("pet-care-for-kids", "4587779842"),
    "photography-lessons-for-kids-with-a-phone": ("photography-for-kids", "4587779543"),
    "teach-your-child-to-use-tools": ("handy-kid", "4587770520"),
    "winter-nature-study-for-kids": ("outdoors-for-kids", "4587771069"),
    # hq#2867: eight more. The timeline kit has no check of its own, so it uses the history one.
    "how-to-teach-word-problems": ("isee-ssat", "4587947086"),
    "how-to-teach-literary-analysis": ("ap-english-literature", "4587969070"),
    "how-to-teach-sentence-structure": ("how-sentences-work", "4588102021"),
    "how-to-teach-paraphrasing": ("clep-college-composition", "4587924484"),
    "free-body-diagrams-for-homeschool-physics": ("ap-physics-1", "4587976204"),
    "answer-your-childs-science-questions": ("everyday-physics", "4588103328"),
    "how-to-make-a-history-timeline": ("history-inquiry", "4616714770"),
    "make-a-short-film-with-kids": ("filmmaking-for-kids", "4587759521"),
}

# hq#3033: a study plan for each exam whose guide is on sale: (free check, listing).
EXAM_POSTS = {
    "ged-study-plan-12-weeks": ("ged", "4587931304"),
    "asvab-study-plan-for-the-afqt": ("asvab", "4587918446"),
    "act-study-plan-for-the-april-2027-test": ("act", "4587909671"),
    "how-to-study-for-the-accuplacer": ("accuplacer", "4587912670"),
    "isee-or-ssat-which-test-and-how-to-prepare": ("isee-ssat", "4587947086"),
    "clep-college-composition-study-plan": ("clep-college-composition", "4587924484"),
    "us-citizenship-test-study-plan": ("citizenship", "4587921576"),
    # hq#3039: the last six exam guides that no article led to.
    "gre-study-plan-12-weeks": ("gre", "4587933800"),
    "lsat-study-plan-april-or-june-2027": ("lsat", "4587941914"),
    "toefl-study-plan-new-format": ("toefl", "4587956120"),
    "ielts-study-plan-8-weeks": ("ielts", "4587931125"),
    "ap-us-government-study-plan-may-2027": ("ap-us-government", "4587983027"),
    "ap-spanish-language-study-plan-may-2027": ("ap-spanish-language", "4587981378"),
}

# hq#3040: January posts for courses that no article led to: (free check, listing).
JANUARY_COURSE_POSTS = {
    "family-habits-that-last-past-january": ("science-of-habit", "4588068161"),
    "learn-to-run-together-parent-and-teen": ("running-form", "4588064773"),
    "reset-your-teens-sleep-schedule": ("science-of-sleep", "4588074318"),
    "first-resume-for-a-homeschooled-teen": ("job-search", "4588090197"),
    "declutter-your-homeschool-room": ("home-organizing", "4588022154"),
    "life-skills-checklist-for-homeschool-teens": ("life-skills", "4588107121"),
}
# hq#3053: high school paperwork. No course goes with these, so each leads to a free page and names one printable.
RECORDS_POSTS = {
    "homeschool-high-school-credits": "4616712994",
    "homeschool-course-descriptions-for-college": "4616712994",
    "homeschool-counselor-letter-and-school-profile": "4616712994",
    "fafsa-for-homeschoolers-2027-28": "4616712994",
    "homeschool-year-end-portfolio": "4616708768",
}
ONE_LISTING_POSTS = {**LISTING_POSTS, **EXAM_POSTS, **JANUARY_COURSE_POSTS}

# Listings whose own page is not packs/<check name>-12wk.html.
LISTING_PAGES = {
    "4588090197": "packs/resume-and-interview-12wk.html",
    "4587931304": "packs/ged-prep-12wk.html",
    "4587918446": "packs/asvab-prep-12wk.html",
    "4587909671": "packs/act-prep-12wk.html",
    "4587921576": "packs/citizenship-test-12wk.html",
    "4587947086": "packs/isee-ssat-prep-12wk.html",
    "4587933800": "packs/gre-prep-12wk.html",
    "4587941914": "packs/lsat-prep-12wk.html",
    "4587956120": "packs/toefl-prep-12wk.html",
    "4587931125": "packs/ielts-prep-12wk.html",
    "4616714770": "printables/history-timeline-and-century-book.html",
}


class BlogBuildTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        build_blog.build()

    def test_word_count_and_voice(self):
        posts = {post["slug"]: post for post in build_blog.load_posts()}
        self.assertIn("homeschool-psat-prep-12-week-plan", posts)
        self.assertIn("homeschool-sewing-curriculum-guide", posts)
        for post in posts.values():
            count = build_blog.word_count(post["body"])
            self.assertGreaterEqual(count, 1200, post["slug"])
            self.assertLessEqual(count, 1600, post["slug"])
            self.assertNotIn("!", post["body"])
            self.assertNotIn("\u2014", post["body"])
            self.assertNotIn("\u2013", post["body"])
            visible = re.sub(r"\[[^\]]*\]\([^)]*\)", " ", post["body"])
            visible = re.sub(r"<[^>]+>", " ", visible)
            self.assertNotRegex(visible, r"diagnostic")
            self.assertLessEqual(len(post["description"]), 170, post["slug"])
            self.assertGreaterEqual(len(post["description"]), 50, post["slug"])

    def test_pages_and_seo(self):
        index = (ROOT / "blog" / "index.html").read_text(encoding="utf-8")
        post = POST.read_text(encoding="utf-8")
        self.assertIn("<h1>Blog</h1>", index)
        self.assertIn('<a href="../printables/index.html">Printables</a>', index)
        self.assertIn("homeschool-psat-prep-12-week-plan/", index)
        self.assertIn('rel="canonical" href="https://homeschoolaitutor.com/blog/"', index)
        self.assertIn(
            'rel="canonical" href="https://homeschoolaitutor.com/blog/homeschool-psat-prep-12-week-plan/"',
            post,
        )
        self.assertIn('meta property="og:type" content="article"', post)
        self.assertIn('meta name="description"', post)
        self.assertEqual(post.count(ETSY), 2)
        self.assertIn("/diagnostics/psat-placement-diagnostic.html", post)
        self.assertIn("PSAT placement check", post)
        raw = re.search(r'<script type="application/ld\+json">(.*?)</script>', post).group(1)
        data = json.loads(raw)
        article = next(node for node in data["@graph"] if node["@type"] == "Article")
        self.assertEqual(article["headline"], "Homeschool PSAT Prep: A 12-Week Study Plan")
        self.assertEqual(article["datePublished"], "2026-11-10")
        self.assertIn("publisher", article)
        self.assertIn("<table>", post)
        self.assertIn("<time datetime=\"2026-11-10\">", post)
        sewing = SEWING.read_text(encoding="utf-8")
        self.assertIn("homeschool-sewing-curriculum-guide/", index)
        self.assertIn(
            'rel="canonical" href="https://homeschoolaitutor.com/blog/homeschool-sewing-curriculum-guide/"',
            sewing,
        )
        self.assertEqual(sewing.count(SEWING_LISTING), 2)
        self.assertEqual(sewing.count(f'<a href="{SHOP}">HomeschoolAITutor shop</a>'), 1)
        self.assertIn("/diagnostics/sewing-and-mending-placement-diagnostic.html", sewing)
        self.assertIn("sewing placement check", sewing)
        self.assertIn("<time datetime=\"2026-11-12\">", sewing)
        sewing_ld = re.search(r'<script type="application/ld\+json">(.*?)</script>', sewing).group(1)
        sewing_article = next(
            node for node in json.loads(sewing_ld)["@graph"] if node["@type"] == "Article"
        )
        self.assertEqual(
            sewing_article["headline"],
            "Homeschool Sewing Curriculum: Teaching Kids to Sew at Home",
        )
        self.assertEqual(sewing_article["datePublished"], "2026-11-12")

    def test_sitemap_and_nav(self):
        sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
        self.assertIn("<loc>https://homeschoolaitutor.com/blog/</loc>", sitemap)
        self.assertEqual(
            sitemap.count("<loc>https://homeschoolaitutor.com/blog/homeschool-psat-prep-12-week-plan/</loc>"),
            1,
        )
        self.assertEqual(
            sitemap.count("<loc>https://homeschoolaitutor.com/blog/homeschool-sewing-curriculum-guide/</loc>"),
            1,
        )
        self.assertEqual(
            sitemap.count("<loc>https://homeschoolaitutor.com/blog/how-to-let-your-homeschooler-use-chatgpt/</loc>"),
            1,
        )
        self.assertEqual(sitemap.count("<loc>https://homeschoolaitutor.com/blog/"), 54)
        home = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn('href="blog/index.html">Blog</a>', home)
        nested = (ROOT / "packs" / "psat-prep-12wk.html").read_text(encoding="utf-8")
        self.assertIn('href="../blog/index.html">Blog</a>', nested)
        missing = [
            str(path.relative_to(ROOT))
            for path in ROOT.rglob("*.html")
            if ">Blog</a>" not in path.read_text(encoding="utf-8")
        ]
        self.assertEqual(missing, [])

    def test_markdown_and_drafts(self):
        html_out = build_blog.render_markdown(
            "See **this** and [the plan](https://example.com/a).\n\n- one\n- two\n"
        )
        self.assertIn("<strong>this</strong>", html_out)
        self.assertIn('href="https://example.com/a"', html_out)
        self.assertIn("<li>one</li>", html_out)
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "draft.md").write_text(
                "---\ntitle: Draft\ndescription: d\ndate: 2026-11-01\n"
                "slug: draft-post\nsummary: s\ndraft: true\n---\n\nHidden.\n",
                encoding="utf-8",
            )
            (folder / "live.md").write_text(
                "---\ntitle: Live\ndescription: d\ndate: 2026-10-01\n"
                "slug: live-post\nsummary: s\n---\n\nShown.\n",
                encoding="utf-8",
            )
            posts = build_blog.load_posts(folder)
            self.assertEqual([post["slug"] for post in posts], ["live-post"])

    def test_rebuild_is_stable(self):
        before = POST.read_text(encoding="utf-8")
        build_blog.build()
        self.assertEqual(POST.read_text(encoding="utf-8"), before)
        sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
        self.assertEqual(sitemap.count("/blog/"), 54)

    def test_january_posts_link_real_pages_and_recorded_listings(self):
        # hq#2573. Every internal link opens a page that exists, and each post offers a next step.
        listings = set()
        for page in [*ROOT.glob("packs/*.html"), *ROOT.glob("subjects/*.html"), *ROOT.glob("printables/*.html"), ROOT / "index.html"]:
            listings |= set(re.findall(r"etsy\.com/listing/(\d+)", page.read_text(encoding="utf-8")))
        for slug in (
            "homeschool-second-semester-reset",
            "start-homeschooling-mid-year",
            "ap-exam-study-plan-january-to-may",
            "catch-up-in-math-second-semester",
            "teach-middle-schooler-how-to-study",
            # hq#2644
            "reading-comprehension-questions-for-any-book",
            "help-a-reluctant-writer-at-home",
            "teach-fractions-at-home-with-paper-strips",
            "teach-your-child-to-edit-their-own-writing",
            "why-your-coffee-tastes-sour-or-bitter",
            *LISTING_POSTS,
            *EXAM_POSTS,
            *JANUARY_COURSE_POSTS,
            *RECORDS_POSTS,
        ):
            src = (ROOT / "posts" / f"{slug}.md").read_text(encoding="utf-8")
            for path in re.findall(r"(?:\]\(|href=\")(/[^)\"]*)", src):
                target = ROOT / path.strip("/")
                target = target / "index.html" if path.endswith("/") else target
                self.assertTrue(target.is_file(), f"{slug}: {path}")
            for listing in re.findall(r"etsy\.com/listing/(\d+)", src):
                self.assertIn(listing, listings, slug)
            self.assertIn('class="cta"', src, slug)

    def test_listing_posts_help_first_and_link_one_listing(self):
        for slug, (pack, listing) in ONE_LISTING_POSTS.items():
            src = (ROOT / "posts" / f"{slug}.md").read_text(encoding="utf-8")
            link = f"https://homeschoolaitutor.etsy.com/listing/{listing}"
            self.assertEqual(re.findall(r"https?://[a-z.]*etsy\.com[^)\"]*", src), [link], slug)
            self.assertEqual(src.count(f"/diagnostics/{pack}-placement-diagnostic.html"), 1, slug)
            # The listing is the one that product's own page sells, and it comes late.
            page = LISTING_PAGES.get(listing, f"packs/{pack}-12wk.html")
            self.assertIn(listing, (ROOT / page).read_text(encoding="utf-8"))
            self.assertGreater(src.index(link) / len(src), 0.75, slug)

    def test_records_posts_help_first_and_date_what_they_quote(self):
        for slug, listing in RECORDS_POSTS.items():
            src = (ROOT / "posts" / f"{slug}.md").read_text(encoding="utf-8")
            link = f"https://homeschoolaitutor.etsy.com/listing/{listing}"
            self.assertEqual(re.findall(r"https?://[a-z.]*etsy\.com[^)\"]*", src), [link], slug)
            self.assertGreater(src.index(link) / len(src), 0.75, slug)
            # A page that quotes an official source says when it was read.
            official = re.findall(r"\]\((https://[^)]*\.(?:gov|edu)/[^)]*)\)", src)
            if official:
                self.assertIn("December 30, 2026", src, slug)
            # Each post links to another in the set, so a reader can go on.
            others = [s for s in RECORDS_POSTS if s != slug and f"/blog/{s}/" in src]
            self.assertTrue(others, slug)

    def test_listing_coverage_finds_the_posts(self):
        # The report is a dated list, not a gate: `listing_coverage.py --check` says if it is stale.
        rows = listing_coverage.coverage()
        self.assertTrue(all(row["id"] for row in rows))
        reached = {row["id"] for row in rows if row["articles"]}
        for slug, (_, listing) in ONE_LISTING_POSTS.items():
            self.assertIn(listing, reached, slug)

    def test_exam_posts_say_what_was_read_and_promise_nothing(self):
        for slug in EXAM_POSTS:
            src = (ROOT / "posts" / f"{slug}.md").read_text(encoding="utf-8")
            note = src.strip().splitlines()[-1]
            self.assertIn("not affiliated", note, slug)
            self.assertIn("read on", note, slug)
            self.assertIn("December 29, 2026", note, slug)
            self.assertRegex(src, r"promises? (no|a pass|a score|a placement)", slug)
            self.assertNotRegex(src.lower(), r"guaranteed|you will pass|real test questions", slug)

    def test_exam_posts_leave_the_home_shelf_to_family_posts(self):
        home = (ROOT / "index.html").read_text(encoding="utf-8")
        index = (ROOT / "blog" / "index.html").read_text(encoding="utf-8")
        for slug in [*EXAM_POSTS, *JANUARY_COURSE_POSTS]:
            self.assertNotIn(f"blog/{slug}/", home, slug)
            self.assertIn(f"{slug}/", index, slug)
        self.assertIn("blog/start-homeschooling-mid-year/", home)

    def test_act_plan_weeks_end_on_the_test(self):
        # Test dates as listed on act.org, read December 29, 2026. Week 12 ends on the test Saturday.
        src = (ROOT / "posts" / "act-study-plan-for-the-april-2027-test.md").read_text(encoding="utf-8")
        for test, start in (((4, 10), (1, 18)), ((6, 12), (3, 22)), ((7, 10), (4, 19))):
            day, first = date(2027, *test), date(2027, *start)
            self.assertEqual((first.weekday(), (day - first).days), (0, 82))
            row = next(line for line in src.splitlines() if line.startswith(f"| {day:%B} {day.day}, 2027 |"))
            self.assertTrue(row.endswith(f"| {first:%B} {first.day} |"), row)

    def test_lsat_and_ap_plans_fit_their_dates(self):
        # hq#3039. Dates as listed on lsac.org and College Board, read December 29, 2026.
        posts = {slug: (ROOT / "posts" / f"{slug}.md").read_text(encoding="utf-8") for slug in EXAM_POSTS}
        lsat = posts["lsat-study-plan-april-or-june-2027"]
        for row, start, last in (
            ("| April 2027 | April 8 to 10 | February 25 | January 18 | April 28 |", (1, 18), (4, 10)),
            ("| June 2027 | June 9 to 12 | April 29 | March 22 | June 30 |", (3, 22), (6, 12)),
        ):
            self.assertIn(row, lsat)
            self.assertEqual(date(2027, *start).weekday(), 0)
            self.assertEqual((date(2027, *last) - date(2027, *start)).days, 82)
        # Every dated block of weeks starts on a Monday, ends on a Sunday and follows the one before.
        months = {"January": 1, "February": 2, "March": 3, "April": 4, "May": 5}
        for slug, first, weeks, exam in (
            ("ap-us-government-study-plan-may-2027", (2, 1), 12, (5, 4)),
            ("ap-spanish-language-study-plan-may-2027", (1, 25), 15, (5, 13)),
        ):
            expected, done = date(2027, *first), 0
            blocks = re.findall(
                r"^## Weeks? (\d+)(?: (?:and|to) (\d+))?:.*\n\n(\w+) (\d+) to (?:(\w+) )?(\d+)\.", posts[slug], re.M
            )
            for start, end, month, day, end_month, end_day in blocks:
                begins = date(2027, months[month], int(day))
                ends = date(2027, months[end_month or month], int(end_day))
                self.assertEqual((begins, int(start)), (expected, done + 1), slug)
                done = int(end or start)
                self.assertEqual((ends - begins).days + 1, 7 * (done - int(start) + 1), slug)
                expected = date.fromordinal(ends.toordinal() + 1)
            self.assertEqual(done, weeks, slug)
            self.assertLessEqual(expected, date(2027, *exam), slug)

    def test_ap_government_lists_are_complete(self):
        # Course and exam description for fall 2026: 13 documents, 14 cases.
        src = (ROOT / "posts" / "ap-us-government-study-plan-may-2027.md").read_text(encoding="utf-8")
        table = src.split("| What it turns on | Cases |")[1].split("\n\n")[0]
        self.assertEqual(table.count(" v. "), 14)
        for name in ("Emancipation Proclamation", "Gettysburg Address", "Federalist No. 39", "The Wealth of Nations"):
            self.assertIn(name, src.split("**Already on the list:**")[0])
        points = [int(n) for n in re.findall(r"^\| Question \d: [^|]*, (\d) points", src, re.M)]
        self.assertEqual(points, [3, 4, 4, 6])

    def test_january_course_posts_say_who_the_course_is_for(self):
        # hq#3040. The courses are written for adults, and the posts are for families.
        for slug in JANUARY_COURSE_POSTS:
            src = (ROOT / "posts" / f"{slug}.md").read_text(encoding="utf-8")
            pitch = next(par for par in src.split("\n\n") if "etsy.com/listing/" in par)
            self.assertRegex(pitch, r"\badults?\b", slug)
            self.assertRegex(pitch, r"(does not|promises no|cannot)", slug)
        for slug in ("learn-to-run-together-parent-and-teen", "reset-your-teens-sleep-schedule"):
            src = (ROOT / "posts" / f"{slug}.md").read_text(encoding="utf-8")
            self.assertIn("not medical advice", src, slug)

    def test_january_tables_add_up(self):
        def read(slug):
            return (ROOT / "posts" / f"{slug}.md").read_text(encoding="utf-8")

        # Couch to 5K, week 1, as printed on nhs.uk: 28 minutes 30 seconds, 8 of them running.
        run = read("learn-to-run-together-parent-and-teen")
        seconds = 0
        for minutes, extra in re.findall(r"^\| (?:Warm up|Main part.*?|Last run|Cool down) \|.*\| (\d+) minutes?(?: (\d+) seconds)? \|$", run, re.M):
            seconds += int(minutes) * 60 + int(extra or 0)
        self.assertEqual(seconds, 28 * 60 + 30)
        # The sleep table moves half an hour a day and always leaves nine hours in bed.
        rows = re.findall(r"^\| (\d) \| (\d+):(\d+) \| (\d+):(\d+) \|$", read("reset-your-teens-sleep-schedule"), re.M)
        self.assertEqual(len(rows), 7)
        ups = []
        for _, up_h, up_m, out_h, out_m in rows:
            up, out = int(up_h) * 60 + int(up_m), int(out_h) % 12 * 60 + int(out_m)
            out -= 720 if out >= 600 else 0  # 10:00 to 11:59 is the evening before
            self.assertEqual(up - out, 9 * 60)
            ups.append(up)
        self.assertEqual([a - b for a, b in zip(ups, ups[1:])], [30, 30, 30, 30, 30, 0])
        # The checklist says thirty.
        listed = [int(n) for n in re.findall(r"^(\d+)\. ", read("life-skills-checklist-for-homeschool-teens"), re.M)]
        self.assertEqual(listed, list(range(1, 31)))

    def test_pin_text_for_the_january_course_posts(self):
        with (ROOT / "tools" / "pins" / "january-course-posts.csv").open(encoding="utf-8", newline="") as handle:
            pins = list(csv.DictReader(handle))
        self.assertEqual(len({pin["title"] for pin in pins}), 12)
        for slug in JANUARY_COURSE_POSTS:
            self.assertEqual(sum(f"/blog/{slug}/" in pin["link"] for pin in pins), 2, slug)
        for pin in pins:
            self.assertTrue(pin["status"].startswith("hold"), pin["pin_id"])
            self.assertEqual(pin["date"], "", pin["pin_id"])
            self.assertLessEqual(len(pin["title"]), 100, pin["pin_id"])
            self.assertLessEqual(len(pin["description"]), 500, pin["pin_id"])
            self.assertNotRegex(pin["title"] + pin["description"], "[!\u2013\u2014\u2018\u2019\u201c\u201d]")

    def test_pin_text_for_the_listing_posts(self):
        with (ROOT / "tools" / "pins" / "listing-posts.csv").open(encoding="utf-8", newline="") as handle:
            pins = list(csv.DictReader(handle))
        for slug in LISTING_POSTS:
            self.assertEqual(sum(f"/blog/{slug}/" in pin["link"] for pin in pins), 2, slug)
        self.assertEqual(len(pins), 32)
        self.assertEqual(len({pin["title"] for pin in pins}), 32)
        for pin in pins:
            self.assertLessEqual(len(pin["title"]), 100, pin["pin_id"])
            self.assertLessEqual(len(pin["description"]), 500, pin["pin_id"])
            self.assertNotRegex(pin["title"] + pin["description"], "[!\u2013\u2014\u2018\u2019\u201c\u201d]")

    def test_a_split_list_keeps_counting(self):
        # hq#2644. The post refers to its questions by number.
        page = (ROOT / "blog" / "reading-comprehension-questions-for-any-book" / "index.html").read_text(encoding="utf-8")
        starts = [int(n) for n in re.findall(r'<ol start="(\d+)">', page)]
        self.assertEqual(starts, [4, 9, 13, 18, 21, 24])
        for built in (ROOT / "blog").glob("*/index.html"):
            self.assertNotIn("<p>&gt; ", built.read_text(encoding="utf-8"), built.parent.name)

    def test_etsy_links_are_share_and_save(self) -> None:
        """Etsy refunds part of its fee only on orders that arrive through the shop's own address."""
        for page in [*(ROOT / "posts").glob("*.md"), *(ROOT / "blog").rglob("*.html")]:
            self.assertNotIn("www.etsy.com", page.read_text(encoding="utf-8"), str(page))

    def test_chatgpt_rules_post_links(self):
        page = (ROOT / "blog" / "how-to-let-your-homeschooler-use-chatgpt" / "index.html").read_text(
            encoding="utf-8"
        )
        for listing in ("4584501192", "4584638124", "4584491357", "4584484645"):
            self.assertIn(f"https://homeschoolaitutor.etsy.com/listing/{listing}", page)
        self.assertIn("/diagnostics/math-placement-diagnostic.html", page)
        self.assertIn("Rules for you as my tutor", page)


if __name__ == "__main__":
    unittest.main()
