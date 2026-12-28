"""Every course page shows part of its Week 1 before the list of what you get (hq#2969).

These pages are written by tools/build_site.py in the private catalog repo, whose
tests/test_see_inside.py proves each word comes from that course's own guide. This one keeps
a hand edit or a partial publish here from dropping the section or showing too much.

    python3 tests/test_see_inside.py
"""
import html
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
COURSES = sorted((ROOT / "packs").glob("*-12wk.html"))
SECTION = re.compile(r"<section aria-labelledby='see-inside'>.*?</section>", re.S)


class SeeInside(unittest.TestCase):
    def test_every_course_page(self):
        self.assertGreater(len(COURSES), 130)
        for page in COURSES:
            with self.subTest(page.stem):
                t = page.read_text()
                self.assertEqual(len(SECTION.findall(t)), 1)
                s = SECTION.search(t).group(0)
                self.assertLess(t.index('class="buybox"'), t.index(s))
                self.assertLess(t.index(s), t.index("<h2>", t.index("<div class='prose'>")))
                self.assertIn("Part of the Week 1 prompt. The rest is in the guide.", s)
                shown = html.unescape(re.sub(r"<[^>]+>", " ", s))
                self.assertLess(len(shown.split()), 190)   # at most 150 of the guide, plus labels
                self.assertNotRegex(shown, r"\b[A-Z0-9]{2,4}-[A-Z0-9]{4}-[A-Z0-9]{4}\b")   # a practice room code
                self.assertNotIn("practice room", shown.lower())
                links = re.findall(r'<a class="buy"[^>]*href="([^"]+)"', t)
                self.assertEqual((len(links), len(set(links))), (3, 1))

    def test_ap_biology_does_not_claim_an_hour_a_week(self):
        t = (ROOT / "packs/ap-biology-12wk.html").read_text()
        self.assertIn('"courseWorkload": "PT3H"', t)
        self.assertNotIn('"PT12H"', t)


if __name__ == "__main__":
    unittest.main()
