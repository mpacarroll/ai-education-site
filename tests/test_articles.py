#!/usr/bin/env python3
"""No "A 8-page PDF" on any page, meta tag, JSON-LD block, post or feed (hq#2893).

The choice of "a" or "an" follows the sound, so "8", "11" and "18" take "an"
and "one", "unit" and "useful" take "a". Initials such as SAT or MC can be read
two ways, so they are left alone.

The catalog pages are published from the private ai-education repo. A finding
in one of them must be fixed at its source there too.
"""

from __future__ import annotations

import re
import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKIP_DIRS = {"tools", "tests", "node_modules"}
SUFFIXES = {".html", ".md", ".txt", ".xml", ".json"}
INLINE = {"a", "abbr", "b", "code", "em", "i", "mark", "q", "small", "span", "strong", "u"}
READ_ATTRS = {"content", "alt", "title", "aria-label", "placeholder"}

# 8, 80 to 89, 800, 8,000; 11 and 18; 11,000 and 18,000; 1800s and 1850.
AN_NUMBER = re.compile(r"(8\d*|1[18](\d\d)?)(?!\d)")
SOUNDS_LIKE_Y_OR_W = re.compile(
    r"(one|once|eu|ewe|ubiq|uni(?!n|m)|uri|us(e|a|u)|ut[ei]|ukulele)", re.I)
SILENT_H = re.compile(r"(heir|honest|honor|hour)", re.I)
# "a" as a letter, not an article: "a and b", "a is 3".
AFTER_LETTER_A = {"and", "as", "are", "at", "in", "into", "is", "if", "of", "on", "or", "equals"}
PAIR = re.compile(r"(?<![\w&'’./-])(a|an|A|An)\s+[\"'“‘(\[*_]*([A-Za-z]+|\d[\d,]*)")


def wants_an(word: str) -> bool | None:
    """True for "an", False for "a", None when it depends on the reader."""
    if word[0].isdigit():
        return bool(AN_NUMBER.match(word))
    if len(word) == 1 or not (word.islower() or word.istitle()):
        return None
    if SOUNDS_LIKE_Y_OR_W.match(word):
        return False
    return word[0].lower() in "aeiou" or bool(SILENT_H.match(word))


def mistakes(text: str) -> list[str]:
    found = []
    for m in PAIR.finditer(text):
        article, word = m.groups()
        before = text[:m.start()].rstrip(" \t")
        if article == "A" and before and (before[-1].isalnum() or before[-1] in ",&"):
            continue  # a letter: "Section A includes", "Q and A into"
        if article.lower() == "a" and word in AFTER_LETTER_A:
            continue
        want = wants_an(word)
        if want is not None and want != (article.lower() == "an"):
            found.append(m.group(0))
    return found


class Reader(HTMLParser):
    """Visible text and JSON-LD, plus the attributes people and search engines read."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.attrs: list[str] = []
        self.skip = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("script", "style"):
            self.skip = attrs.get("type") != "application/ld+json"
        if tag not in INLINE:
            self.parts.append("\n.\n")
        self.attrs += [v for k, v in attrs.items() if k in READ_ATTRS and v]

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip = False
        if tag not in INLINE:
            self.parts.append("\n.\n")

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def page_mistakes(text: str) -> list[str]:
    reader = Reader()
    reader.feed(text)
    reader.close()
    return [m for part in ["".join(reader.parts), *reader.attrs] for m in mistakes(part)]


class ArticleTest(unittest.TestCase):
    def test_every_page_post_and_feed(self):
        checked, found = 0, []
        for path in sorted(ROOT.rglob("*")):
            rel = path.relative_to(ROOT)
            if rel.parts[0] in SKIP_DIRS or rel.parts[0].startswith(".") or path.suffix not in SUFFIXES:
                continue
            checked += 1
            found += [f"{rel}: {m!r}" for m in page_mistakes(path.read_text(encoding="utf-8"))]
        self.assertGreater(checked, 100)
        self.assertEqual(found, [], "\n" + "\n".join(found))

    def test_it_catches_the_mistake_wherever_it_is(self):
        for text in (
            "<li>A 8-page PDF</li>", "<li>A 11-page PDF</li>", "<p>a 18-week plan</p>",
            "<p>a 85 percent score</p>", "<p>a <b>800</b> score</p>", "<p>a 8,000 word essay</p>",
            "<p>a 1850s map</p>", "<p>an 10-page PDF</p>", "<p>an 110-page book</p>",
            "<p>a hour</p>", "<p>a easy week</p>", "<p>an useful list</p>", "<p>a unimportant step</p>",
            "<meta name='description' content='A 8-page PDF'>", "<img alt='Cover of a 11-page planner'>",
            "<script type='application/ld+json'>{\"description\": \"A 8-page PDF\"}</script>",
        ):
            self.assertEqual(len(page_mistakes(text)), 1, text)

    def test_it_leaves_correct_lines_alone(self):
        for text in (
            "An 8-page PDF", "an 11-page PDF", "an 18-week plan", "an 80 percent score", "an 1850s map",
            "A 10-page PDF", "a 100-page book", "a 110-page book", "a 180-day year", "a 12-week guide",
            "a one-hour plan", "a unit", "a useful list", "a European map", "a US map", "an SAT score",
            "an hour", "an honest answer", "an uninvited guest", "Section A includes both", "a and b",
            "<h2>Q and A</h2><p>Into the woods</p>", "<script>var x = 'a 8';</script>",
        ):
            self.assertEqual(page_mistakes(text), [], text)


if __name__ == "__main__":
    unittest.main()
