"""A parent can get from a placement check to the course that fits it (hq#2954).

These pages are written by tools/build_site.py in the private catalog repo, which has the
fuller test. This one keeps a hand edit or a partial publish here from losing the steps.

    python3 tests/test_parent_walk.py
"""
import html
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHECKS = sorted((ROOT / "diagnostics").glob("*.html"))
COURSES = sorted((ROOT / "packs").glob("*-12wk.html"))


class ParentWalk(unittest.TestCase):
    def test_there_are_pages(self):
        self.assertGreater(len(CHECKS), 130)
        self.assertGreater(len(COURSES), 130)

    def test_a_check_leads_to_its_course(self):
        for page in CHECKS:
            with self.subTest(page.stem):
                t = page.read_text()
                order = [t.index(x) for x in ('id="cbtn"', 'id="next"', 'id="proto"', "About this check")]
                self.assertEqual(order, sorted(order))
                step = t[order[1]:order[2]]
                prompt = html.unescape(t[order[2]:t.index("</pre>", order[2])])
                report = re.findall(r"homeschoolaitutor\.com/packs/([a-z0-9-]+)\.html", prompt)
                self.assertTrue(report)
                for slug in report:
                    self.assertTrue((ROOT / "packs" / f"{slug}.html").exists(), slug)
                if len(report) == 1:
                    self.assertIn(f'href="../packs/{report[0]}.html"', step)

    def test_a_course_page_answers_before_the_button(self):
        for page in COURSES:
            with self.subTest(page.stem):
                t = page.read_text()
                top = t[t.index("class='product'"):t.index('class="buy"')]
                self.assertIn("12 weekly sessions, about ", top)
                self.assertIn("A free AI account is enough.", top)
                self.assertNotIn("browser copy", top)   # the course download has none

    def test_ap_pages_link_the_exam_dates(self):
        self.assertTrue((ROOT / "free/ap-exam-2027-countdown/index.html").exists())
        dates = (ROOT / "free/ap-exam-2027-countdown/index.html").read_text()
        for page in (p for p in COURSES if p.stem.startswith("ap-")):
            with self.subTest(page.stem):
                self.assertIn("/free/ap-exam-2027-countdown/", page.read_text())
                self.assertIn(f"packs/{page.name}", dates)

    def test_start_here_goes_somewhere(self):
        t = (ROOT / "start-here.html").read_text()
        self.assertIn("href='https://chatgpt.com'", t)
        self.assertIn("href='placement-checks.html'", t[t.index("Now try it, free"):])


if __name__ == "__main__":
    unittest.main()
