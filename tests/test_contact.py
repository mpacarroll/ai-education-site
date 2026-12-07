#!/usr/bin/env python3
"""The brand mailbox is on every page's footer and on both legal pages (hq#1569).

Reads the committed HTML as it is served, so a page that loses
hello@homeschoolaitutor.com (a catalog republish from an older build, a new
template) fails here. Also checks the blog build puts the line back."""

from __future__ import annotations

import re
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build_blog  # noqa: E402

EMAIL = "hello@homeschoolaitutor.com"
MAILTO = f'href="mailto:{EMAIL}"'


def site_pages() -> list[Path]:
    skip = {".git", "tests", "tools", "posts"}
    return sorted(
        path for path in ROOT.rglob("*.html")
        if not skip.intersection(path.relative_to(ROOT).parts)
    )


def footer_of(text: str) -> str:
    match = re.search(r"<footer\b.*?</footer>", text, flags=re.S)
    return match.group(0) if match else ""


class ContactTest(unittest.TestCase):
    def test_every_page_footer_has_the_mailbox(self):
        pages = site_pages()
        self.assertGreater(len(pages), 100)
        missing = []
        for path in pages:
            text = path.read_text(encoding="utf-8")
            if "<html" not in text.lower():
                continue
            if MAILTO not in footer_of(text):
                missing.append(str(path.relative_to(ROOT)))
        self.assertEqual(missing, [], "footer lacks " + EMAIL)

    def test_legal_pages_list_the_mailbox_and_keep_their_policy(self):
        for name, heading, section in (
            ("privacy", "Privacy policy", "Your rights"),
            ("terms", "Terms of use", "Disputes"),
        ):
            text = (ROOT / name / "index.html").read_text(encoding="utf-8")
            body = text.split("<footer", 1)[0]
            self.assertIn(f"<h1>{heading}</h1>", body, name)
            self.assertIn(section, body, name)
            self.assertGreater(len(re.sub(r"<[^>]+>", " ", body).split()), 300, name)
            self.assertIn(MAILTO, body, f"{name} contact line")
        privacy = (ROOT / "privacy" / "index.html").read_text(encoding="utf-8")
        rights = privacy.split("Your rights", 1)[1].split("</p>", 1)[0]
        self.assertIn(MAILTO, rights)
        terms = (ROOT / "terms" / "index.html").read_text(encoding="utf-8")
        self.assertRegex(terms, r"<p>Questions: email <a href=\"mailto:" + re.escape(EMAIL))

    def test_blog_build_restores_a_dropped_line(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "blog").mkdir()
            shutil.copy(ROOT / "index.html", root / "index.html")
            page = root / "index.html"
            stripped = page.read_text(encoding="utf-8").replace(build_blog.CONTACT_LINE + "\n", "")
            self.assertNotIn(EMAIL, footer_of(stripped))
            page.write_text(stripped, encoding="utf-8")
            with mock.patch.object(build_blog, "ROOT", root):
                build_blog.patch_chrome()
            self.assertIn(MAILTO, footer_of(page.read_text(encoding="utf-8")))

    def test_blog_template_carries_the_line(self):
        index = (ROOT / "blog" / "index.html").read_text(encoding="utf-8")
        self.assertIn(build_blog.CONTACT_LINE, footer_of(index))


if __name__ == "__main__":
    unittest.main()
