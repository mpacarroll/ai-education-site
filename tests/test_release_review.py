"""Faults the independent review of the homeschool release found (hq#2915)."""

from __future__ import annotations

import re
import sys
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "free"))

import ap_countdown  # noqa: E402

# Read on College Board's 2027 AP Exam Dates page, opened directly on December 28, 2026.
OFFICIAL = {
    "ap-human-geography": (3, 1), "ap-biology": (3, 2), "ap-us-government": (4, 1),
    "ap-english-literature": (5, 1), "ap-physics-1": (5, 2), "ap-world-history": (6, 1),
    "ap-chemistry": (6, 2), "ap-us-history": (7, 1), "ap-calculus-ab": (10, 1),
    "ap-statistics": (11, 2), "ap-english-language": (12, 1), "ap-spanish-language": (13, 1),
    "ap-environmental-science": (13, 2), "ap-psychology": (14, 2),
}


def post(slug: str) -> str:
    return (ROOT / "posts" / f"{slug}.md").read_text(encoding="utf-8")


class ReleaseReview(unittest.TestCase):
    def test_exam_dates_match_the_official_page(self):
        ours = {p["slug"]: (p["exam"], p["session"]) for p in ap_countdown.EXAMS}
        self.assertEqual(ours, {k: (date(2027, 5, d), s) for k, (d, s) in OFFICIAL.items()})

    def test_pet_trial_reminders_stop_on_the_day_the_rule_says(self):
        text = post("is-your-child-ready-for-a-pet")
        self.assertIn("You remind them for the first three days", text)
        days = re.findall(r"^\| (\w+day) \| (.+?) \|$", text, re.M)
        names = [d for d, _ in days]
        first = next(i for i, (_, what) in enumerate(days) if "Day 1 of the trial" in what)
        quiet = next(i for i, (_, what) in enumerate(days) if "no reminders" in what)
        self.assertEqual(quiet - first, 3, names)

    def test_the_string_experiment_keeps_the_length_the_same(self):
        # Between two fingers a band gets longer as it gets tighter, and the note barely moves.
        text = post("answer-your-childs-science-questions")
        self.assertIn("around an open box", text)
        self.assertIn("tighter but no longer", text)

    def test_american_words(self):
        pages = [*ROOT.glob("posts/*.md"), *ROOT.glob("make/*/index.html"), *ROOT.glob("free/*/index.html")]
        pages += ROOT.glob("make/*/*.js")
        bad = re.compile(r"\btick (?:the|who|at least)\b|\bboxes to tick\b|\bjunctions\b|\blose the marks\b", re.I)
        found = [f"{p.relative_to(ROOT)}: {m[0]}" for p in pages for m in bad.finditer(p.read_text(encoding="utf-8"))]
        self.assertEqual(found, [])


if __name__ == "__main__":
    unittest.main()
