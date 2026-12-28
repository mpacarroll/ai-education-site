#!/usr/bin/env python3
"""The free makers keep their choices, and say what the rest of the site says (hq#2857)."""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class MakersTest(unittest.TestCase):
    def test_back_button_cannot_show_choices_the_sheet_does_not_have(self):
        sheet = (ROOT / "make/math-sheet/index.html").read_text(encoding="utf-8")
        self.assertRegex(sheet, r'id="ms-form"[^>]*autocomplete="off"')
        bingo = (ROOT / "make/reading-bingo/index.html").read_text(encoding="utf-8")
        for tag in re.findall(r'<(?:input type="radio"|select|input type="checkbox")[^>]*>', bingo):
            self.assertIn('autocomplete="off"', tag)

    def test_bingo_does_not_promise_a_shelf_to_color(self):
        self.assertNotIn("shelf to color", (ROOT / "make/reading-bingo/index.html").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
