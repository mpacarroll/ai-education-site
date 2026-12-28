#!/usr/bin/env python3
"""The list of free makers at make/ says only what is in the repo (hq#2873)."""

from __future__ import annotations

import json
import re
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build_make  # noqa: E402

SITE = "https://homeschoolaitutor.com/"
MAKERS = json.loads((ROOT / "tools" / "makers.json").read_text(encoding="utf-8"))
SLUGS = [maker["slug"] for maker in MAKERS]


def listed(page: str) -> list[str]:
    return re.findall(r'<a class="cta" href="([a-z-]+)/">', page)


class MakeTest(unittest.TestCase):
    def sample(self, slugs: list[str]) -> Path:
        """A folder with these makers in it, and nothing else."""
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        for folder in ("tools", "make/pictures"):
            (root / folder).mkdir(parents=True)
        (root / "tools" / "makers.json").write_text(json.dumps(MAKERS), encoding="utf-8")
        for slug in slugs:
            (root / "make" / slug).mkdir()
            (root / "make" / slug / "index.html").write_text("a maker", encoding="utf-8")
            (root / "make" / "pictures" / f"{slug}.webp").write_bytes(b"")
        return root

    def test_the_list_matches_the_folders(self):
        page = ROOT / "make" / "index.html"
        want = build_make.render()
        fix = "run python3 tools/build_make.py and commit make/index.html"
        if want is None:
            self.assertFalse(page.exists(), f"no maker is in the repo, so the list must not be there: {fix}")
        else:
            self.assertTrue(page.is_file(), fix)
            self.assertTrue(page.read_text(encoding="utf-8") == want, f"the list is out of date: {fix}")

    def test_only_makers_with_a_page_are_named(self):
        self.assertIsNone(build_make.render(self.sample([])))
        for slugs in (SLUGS[2:3], SLUGS[1:3], SLUGS):
            page = build_make.render(self.sample(slugs))
            self.assertEqual(listed(page), slugs)
            for maker in MAKERS:
                for words in (maker["slug"], maker["name"], maker["makes"]):
                    self.assertEqual(words in page, maker["slug"] in slugs, words)

    def test_an_undescribed_maker_or_a_lost_picture_stops_the_build(self):
        root = self.sample(SLUGS[:1])
        (root / "make" / "pictures" / f"{SLUGS[0]}.webp").unlink()
        with self.assertRaisesRegex(ValueError, "no picture"):
            build_make.render(root)
        with self.assertRaisesRegex(ValueError, "makers.json: new-one"):
            build_make.render(self.sample(["new-one"]))

    def test_no_page_links_to_a_maker_that_is_not_there(self):
        files = [p for p in ROOT.rglob("*.html") if not p.relative_to(ROOT).parts[0].startswith((".", "tests", "tools"))]
        self.assertGreater(len(files), 100)
        for path in [*files, ROOT / "sitemap.xml", ROOT / "llms.txt"]:
            if not path.is_file():
                continue
            rel = path.relative_to(ROOT).as_posix()
            text = path.read_text(encoding="utf-8")
            links = re.findall(r"""href=["']([^"'#?]+)""", text) if path.suffix == ".html" else []
            links += re.findall(re.escape(SITE) + r"[^\s\"'<>)#?]*", text)
            for link in links:
                url = urljoin(SITE + rel, link)
                if not re.match(re.escape(SITE) + r"make(/|$)", url):
                    continue
                target = ROOT / url[len(SITE):]
                target = target / "index.html" if target.is_dir() else target
                self.assertTrue(target.is_file(), f"{rel} links to {url}, which is not in the repo")

    def test_every_maker_names_the_seller_as_publisher(self):
        """A catalog publish does not rebuild these pages, so an old name here would stay."""
        for path in sorted((ROOT / "make").rglob("index.html")):
            names = re.findall(r'"@type": ?"Organization", ?"name": ?"([^"]*)"', path.read_text(encoding="utf-8"))
            self.assertEqual(set(names), {"MC AI Studio LLC"}, path.parent.name)

    def test_every_test_file_has_a_name_the_workflow_runs(self):
        """unittest passes over a Python file with any other kind of name, without a word."""
        for path in (ROOT / "tests").rglob("*.py"):
            self.assertRegex(path.relative_to(ROOT / "tests").as_posix(), r"^test_\w+\.py$")


if __name__ == "__main__":
    unittest.main()
