#!/usr/bin/env python3
"""Every published page can be found and read by a search engine (hq#2760)."""

from __future__ import annotations

import json
import re
import sys
import unittest
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build_blog  # noqa: E402
import build_search  # noqa: E402

SITE = "https://homeschoolaitutor.com/"


class Page(HTMLParser):
    def __init__(self, path: Path):
        super().__init__()
        rel = path.relative_to(ROOT).as_posix()
        self.rel = rel
        self.url = SITE + (rel[: -len("index.html")] if rel.endswith("index.html") else rel)
        self.meta, self.canonical, self.links, self.ld = {}, [], set(), []
        self.title, self.text, self.inside = "", "", None
        self.feed(path.read_text(encoding="utf-8"))
        self.nodes = [n for block in self.ld for n in walk(json.loads(block))]
        self.noindex = "noindex" in self.meta.get("robots", "")

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta":
            self.meta[a.get("name") or a.get("property") or ""] = a.get("content", "")
        elif tag == "link" and a.get("rel") == "canonical":
            self.canonical.append(a["href"])
        elif tag == "a" and a.get("href"):
            self.links.add(a["href"])
        elif tag in ("title", "script", "style"):
            self.inside = (tag, a.get("type"))

    def handle_endtag(self, tag):
        if self.inside and self.inside[0] == tag:
            self.inside = None

    def handle_data(self, data):
        if not self.inside:
            self.text += data
        elif self.inside[0] == "title":
            self.title += data
        elif self.inside[1] == "application/ld+json":
            self.ld.append(data)

    def targets(self) -> set[str]:
        """Site pages this one links to, each by its one address."""
        out = set()
        for href in self.links:
            url = urljoin(self.url, href).split("#")[0].split("?")[0]
            if url.startswith(SITE):
                out.add(url[: -len("index.html")] if url.endswith("/index.html") else url)
        return out


def walk(node):
    if isinstance(node, dict):
        yield node
        node = list(node.values())
    if isinstance(node, list):
        for item in node:
            yield from walk(item)


def squash(text: str) -> str:
    return re.sub(r"\s+", "", text)


class SearchIndexTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        found = [p for p in sorted(ROOT.rglob("*.html"))
                 if p.relative_to(ROOT).parts[0] not in ("tools", "tests", "node_modules")
                 and not p.relative_to(ROOT).parts[0].startswith(".")]
        cls.pages = {page.url: page for page in map(Page, found)}
        cls.indexed = {url: page for url, page in cls.pages.items() if not page.noindex}
        cls.posts = build_blog.load_posts()
        # Posts marked `shelf: no` are on /blog/ but not on the home page.
        cls.on_shelf = [post for post in cls.posts if post.get("shelf", "").lower() != "no"]

    def test_robots_and_sitemap_cover_every_page_once(self):
        robots = (ROOT / "robots.txt").read_text(encoding="utf-8")
        self.assertIn(f"Sitemap: {SITE}sitemap.xml", robots)
        self.assertNotIn("Disallow: /\n", robots + "\n")
        locs = re.findall(r"<loc>(.*?)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))
        self.assertEqual([loc for loc, n in Counter(locs).items() if n > 1], [])
        self.assertEqual(set(locs) ^ set(self.indexed), set())

    def test_every_page_names_its_own_address(self):
        for url, page in self.indexed.items():
            self.assertEqual(page.canonical, [url], page.rel)
            self.assertEqual(page.meta.get("og:url"), url, page.rel)

    def test_titles_are_unique_and_previews_complete(self):
        titles = Counter(page.title for page in self.indexed.values())
        self.assertEqual([t for t, n in titles.items() if n > 1 or not t.strip()], [])
        for page in self.indexed.values():
            for key in ("description", "og:title", "og:description", "og:image", "og:type"):
                self.assertTrue(page.meta.get(key), f"{page.rel}: {key}")

    def test_no_orphans_and_no_dead_internal_links(self):
        linked = set()
        for page in self.pages.values():
            for url in page.targets():
                if url in self.pages:
                    if url != page.url:
                        linked.add(url)
                else:
                    self.assertTrue((ROOT / url[len(SITE):]).is_file(), f"{page.rel}: {url}")
        self.assertEqual(set(self.indexed) - linked, set())

    def test_offers_and_faqs_match_the_page(self):
        offers = 0
        for page in self.indexed.values():
            text = squash(page.text)
            for node in page.nodes:
                self.assertNotIn(node.get("@type"), ("Review", "AggregateRating"), page.rel)
                self.assertFalse({"review", "aggregateRating"} & set(node), page.rel)
                if node.get("@type") == "Offer":
                    offers += 1
                    price = str(node["price"])
                    price = price[:-3] if price.endswith(".00") else price
                    self.assertIn(f"${price}", text, page.rel)
                    listing = re.search(r"/listing/(\d+)", node["url"]).group(1)
                    self.assertTrue(any(listing in href for href in page.links), page.rel)
                if node.get("@type") == "Question":
                    self.assertIn(squash(node["name"]), text, page.rel)
                    answer = re.sub(r"<[^>]+>", "", node["acceptedAnswer"]["text"])
                    self.assertIn(squash(answer), text, page.rel)
        self.assertGreater(offers, 100)

    def test_seller_is_named_on_the_home_page_and_blog(self):
        home = self.pages[SITE]
        org = [n for n in home.nodes if n.get("@id") == SITE + "#organization" and "name" in n]
        self.assertEqual([n["name"] for n in org], ["MC AI Studio LLC"])
        self.assertEqual([n["name"] for n in home.nodes if n.get("@type") == "WebSite"], ["HomeschoolAITutor"])
        for url, page in self.pages.items():
            if url == SITE or url.startswith(SITE + "blog/"):
                names = {n["name"] for n in page.nodes if n.get("@type") == "Organization"}
                self.assertEqual(names, {"MC AI Studio LLC"}, page.rel)

    def test_home_links_the_newest_posts(self):
        links = self.pages[SITE].targets()
        self.assertGreaterEqual(len(self.on_shelf), build_search.SHELF_SIZE)
        for post in self.on_shelf[: build_search.SHELF_SIZE]:
            self.assertIn(f"{SITE}blog/{post['slug']}/", links)

    def test_llms_txt_lists_live_pages(self):
        text = (ROOT / "llms.txt").read_text(encoding="utf-8")
        urls = set(re.findall(r"\]\((https://homeschoolaitutor\.com/[^)]*)\)", text))
        self.assertEqual(urls - set(self.indexed), set())
        # Placement checks are listed by their hub page; every other indexed page is listed itself.
        left_out = {u for u in set(self.indexed) - urls if not u.startswith(SITE + "diagnostics/")}
        self.assertEqual(left_out, set())
        self.assertNotRegex(text, "[\u2013\u2014!]")
        self.assertIn("MC AI Studio LLC", text)

    def test_build_repairs_a_fresh_catalog_page(self):
        """A publish brings back the catalog build's home page: no blog list, old names."""
        old = (
            "<head><link rel='canonical' href='https://homeschoolaitutor.com/index.html'>"
            "<script type='application/ld+json'>{\"@context\": \"https://schema.org\", \"@graph\": ["
            "{\"@type\": \"Organization\", \"name\": \"The 12-Week AI-Tutor Guides\"}, "
            "{\"@type\": \"CollectionPage\", \"name\": \"The 12-Week AI-Tutor Guides\"}]}</script></head>"
            "<main>shop</main>"
        )
        once = build_search.add_blog_shelf(build_search.fix_index_page("index.html", old), self.posts)
        twice = build_search.add_blog_shelf(build_search.fix_index_page("index.html", once), self.posts)
        self.assertEqual(once, twice)
        self.assertIn("href='https://homeschoolaitutor.com/'", once)
        self.assertIn(f"blog/{self.on_shelf[0]['slug']}/", once)
        graph = json.loads(re.search(r"json'>(.*?)</script>", once).group(1))["@graph"]
        self.assertEqual([n["@type"] for n in graph], ["Organization", "WebSite", "CollectionPage"])
        self.assertEqual(graph[2]["name"], "The 12-Week AI-Tutor Guides")
        self.assertEqual(
            build_search.folder_urls("https://homeschoolaitutor.com/learn/index.html"),
            "https://homeschoolaitutor.com/learn/",
        )


if __name__ == "__main__":
    unittest.main()
