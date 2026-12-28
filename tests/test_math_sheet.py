#!/usr/bin/env python3
"""The math sheet maker at make/math-sheet/ (hq#2823).

Runs the Node tests of its math and codes, and checks what the page says about
two other pages against those pages, so a new price or page count there fails here.
"""

from __future__ import annotations

import re
import shutil
import subprocess
import unittest
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "make" / "math-sheet" / "index.html"


def words(path: Path) -> str:
    text = path.read_text(encoding="utf-8").split("<main", 1)[1].split("</main>", 1)[0]
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", text)))


class MathSheetTest(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "node is not installed")
    def test_problems_answers_and_codes(self):
        res = subprocess.run(["node", "--test", "tests/math_sheet.test.js"], capture_output=True, text=True, cwd=ROOT)
        self.assertEqual(res.returncode, 0, res.stdout[-4000:] + res.stderr[-2000:])

    def test_claims_match_the_pages_they_describe(self):
        here = words(PAGE)
        tracker = words(ROOT / "printables" / "math-fluency-and-practice-tracker.html")
        self.assertIn("a 9-page US Letter PDF with addition, subtraction, multiplication and division fact grids to color in, a practice sheet and a practice log. $6.99 on Etsy", here)
        # The kit has no run log or "facts I own" chart (hq#2800). The kit's own page is corrected
        # at the next catalog publish, so only facts that are the same before and after are read there.
        for wrong in ("timed-run", "facts-I-own"):
            self.assertNotIn(wrong, here)
        for said in ("9 pages", "US Letter PDF", "$6.99", "Buy on Etsy"):
            self.assertIn(said, tracker)
        check = words(ROOT / "diagnostics" / "math-placement-diagnostic.html")
        self.assertIn("about fifteen minutes", here)
        for said in ("Where's Your Math?", "about fifteen minutes", "score out of 100", "fractions", "ratios", "word problem", "Run it now, free"):
            self.assertIn(said, check)

    def test_local_links_and_ids_exist(self):
        text = PAGE.read_text(encoding="utf-8")
        for link in re.findall(r"""(?:href|src)=["']([^"'#:]+)["'#]""", text):
            target = PAGE.parent / link
            self.assertTrue(target.exists(), link)
        ids = re.findall(r"""\bid=["']([^"']+)["']""", text)
        self.assertEqual(len(ids), len(set(ids)))
        for ref in re.findall(r"""(?:for|aria-labelledby|aria-describedby)=["']([^"']+)["']""", text):
            for one in ref.split():
                self.assertIn(one, ids)


if __name__ == "__main__":
    unittest.main()
