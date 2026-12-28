#!/usr/bin/env python3
"""Which Etsy listings does no article lead to? (hq#2831)

    python3 tools/listing_coverage.py            print the counts
    python3 tools/listing_coverage.py --write    also write tools/listing-coverage.md
    python3 tools/listing_coverage.py --check    fail if that file is out of date

The listings are the ones this site sells: every course in catalog.json, every bundle
page in packs/ and every kit page in printables/. The three are read from the committed
pages, so nothing is fetched.

An article is a page in learn/ or a post in blog/. It leads to a listing when its own
text (between <main> and </main>) links the Etsy listing, or that product's page here.
The product page, the subject and age lists, the printables index and the home page
name everything, so they do not count as leading anybody to it.
"""

from __future__ import annotations

import argparse
import json
import posixpath
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPORT = ROOT / "tools" / "listing-coverage.md"
LISTING_RE = re.compile(r"etsy\.com/listing/(\d+)")
HREF_RE = re.compile(r"""href=["']([^"'#?]+)""")
H1_RE = re.compile(r"<h1[^>]*>(.*?)</h1>", re.S)
KINDS = ("course", "bundle", "printable kit")


def main_of(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    start, end = text.find("<main"), text.find("</main>")
    return text[start:end] if start != -1 and end != -1 else text


def heading(path: Path) -> str:
    match = H1_RE.search(main_of(path))
    return re.sub(r"<[^>]+>", "", match.group(1)).strip() if match else path.stem


def listings(root: Path = ROOT) -> list[dict]:
    rows = []
    for item in json.loads((root / "catalog.json").read_text(encoding="utf-8")):
        match = LISTING_RE.search(item.get("etsy") or "")
        rows.append({"kind": "course", "title": item["title"], "page": item["page"],
                     "id": match.group(1) if match else ""})
    pages = [("bundle", p) for p in sorted((root / "packs").glob("bundle-*.html"))]
    pages += [("printable kit", p) for p in sorted((root / "printables").glob("*.html"))
              if p.name != "index.html"]
    for kind, path in pages:
        # The product's own buy button comes first on its page; related cards follow.
        match = LISTING_RE.search(main_of(path))
        rows.append({"kind": kind, "title": heading(path),
                     "page": path.relative_to(root).as_posix(),
                     "id": match.group(1) if match else ""})
    return rows


def local_target(page: str, href: str) -> str:
    href = href.replace("https://homeschoolaitutor.com/", "/")
    if href.startswith("/"):
        return href.lstrip("/")
    if "://" in href or href.startswith("mailto:"):
        return ""
    return posixpath.normpath(posixpath.join(posixpath.dirname(page), href))


def coverage(root: Path = ROOT) -> list[dict]:
    rows = listings(root)
    for row in rows:
        row["articles"] = []
    articles = [p for p in sorted((root / "learn").glob("*.html")) if p.name != "index.html"]
    articles += sorted((root / "blog").glob("*/index.html"))
    for path in articles:
        page = path.relative_to(root).as_posix()
        text = main_of(path)
        ids = set(LISTING_RE.findall(text))
        targets = {local_target(page, href) for href in HREF_RE.findall(text)}
        for row in rows:
            if (row["id"] and row["id"] in ids) or row["page"] in targets:
                row["articles"].append(page.removesuffix("/index.html"))
    return rows


def summary(rows: list[dict]) -> list[tuple[str, int, int]]:
    out = []
    for kind in KINDS:
        group = [row for row in rows if row["kind"] == kind]
        out.append((kind, len(group), sum(not row["articles"] for row in group)))
    out.append(("all", len(rows), sum(not row["articles"] for row in rows)))
    return out


def cell(text: str) -> str:
    return text.replace("|", "\\|").replace("&#x27;", "'").replace("&amp;", "&")


def render(rows: list[dict]) -> str:
    lines = ["# Which listings have an article that leads to them", "",
             "Written by `python3 tools/listing_coverage.py --write`. Do not edit by hand.",
             "An article is a page in `learn/` or a post in `blog/`. Product, subject, age and home pages do not count.",
             "", "| Kind | Listings | With no article |", "| --- | --- | --- |"]
    lines += [f"| {kind} | {total} | {bare} |" for kind, total, bare in summary(rows)]
    for kind in KINDS:
        bare = [row for row in rows if row["kind"] == kind and not row["articles"]]
        lines += ["", f"## No article: {kind} ({len(bare)})", ""]
        lines += [f"- {cell(row['title'])}, listing {row['id'] or 'none on the page'}, `{row['page']}`"
                  for row in sorted(bare, key=lambda r: r["page"])] or ["None."]
    lines += ["", "## Has an article", "", "| Listing | Page | Articles |", "| --- | --- | --- |"]
    lines += [f"| {cell(row['title'])} ({row['id']}) | `{row['page']}` | {', '.join(row['articles'])} |"
              for row in sorted(rows, key=lambda r: r["page"]) if row["articles"]]
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    rows = coverage()
    report = render(rows)
    for kind, total, bare in summary(rows):
        print(f"{kind}: {total} listings, {bare} with no article")
    if args.write:
        REPORT.write_text(report, encoding="utf-8")
        print(f"wrote {REPORT.relative_to(ROOT)}")
    if args.check and (not REPORT.exists() or REPORT.read_text(encoding="utf-8") != report):
        print("tools/listing-coverage.md is out of date; run with --write", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
