#!/usr/bin/env python3
"""Keep the site easy to index (hq#2760). Runs at the end of tools/build_blog.py.

A catalog publish replaces every page outside blog/, so what the blog knows and the
catalog build does not is put back here, each time:

- index.html links the newest blog posts, between the blog-shelf markers;
- the home, Learn and Printables pages name one address for themselves, the folder form
  (/learn/, not /learn/index.html), and sitemap.xml lists that same form;
- those pages name MC AI Studio LLC as the organization, and the home page describes it;
- llms.txt lists the site's pages for answer engines, from the pages themselves.

The catalog build in mpacarroll/ai-education writes the same addresses and organization,
so after a publish from it the second and third steps change nothing.
"""

from __future__ import annotations

import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://homeschoolaitutor.com"
SELLER = "MC AI Studio LLC"
BRAND = "HomeschoolAITutor"
OLD_ORG = "The 12-Week AI-Tutor Guides"
INDEX_PAGES = ("index.html", "learn/index.html", "printables/index.html")
SHELF_SIZE = 10
SHELF_START, SHELF_END = "<!-- blog-shelf -->", "<!-- /blog-shelf -->"
SHELF_RE = re.compile(re.escape(SHELF_START) + ".*?" + re.escape(SHELF_END), re.S)
LD_RE = re.compile(r"(<script type='application/ld\+json'>)(.*?)(</script>)", re.S)
INDEX_URL_RE = re.compile(re.escape(SITE) + r"/((?:[a-z0-9-]+/)*)index\.html")

PUBLISHER = {"@type": "Organization", "name": SELLER, "url": SITE + "/"}
ORGANIZATION = {
    **PUBLISHER,
    "@id": SITE + "/#organization",
    "brand": {"@type": "Brand", "name": BRAND},
    "email": "hello@homeschoolaitutor.com",
    "logo": {"@type": "ImageObject", "url": SITE + "/og.png"},
    "sameAs": [
        "https://www.etsy.com/shop/HomeschoolAITutor",
        "https://www.pinterest.com/homeschoolaitutor/",
    ],
}
WEBSITE = {
    "@type": "WebSite",
    "@id": SITE + "/#website",
    "name": BRAND,
    "alternateName": "Homeschool AI Tutor",
    "url": SITE + "/",
    "publisher": {"@id": SITE + "/#organization"},
}


def folder_urls(text: str) -> str:
    """/learn/index.html and /learn/ are the same page. Name it one way, /learn/."""
    return INDEX_URL_RE.sub(lambda match: f"{SITE}/{match.group(1)}", text)


def rename_org(node):
    """The seller is MC AI Studio LLC. A Product's Brand keeps the product line's name."""
    if isinstance(node, list):
        return [rename_org(item) for item in node]
    if isinstance(node, dict):
        out = {key: rename_org(value) for key, value in node.items()}
        if out.get("@type") == "Organization" and out.get("name") == OLD_ORG:
            out["name"] = SELLER
        return out
    return node


def page_ld(rel: str, raw: str) -> str:
    data = rename_org(json.loads(raw))
    if rel == "index.html":
        rest = [n for n in data["@graph"] if n.get("@type") not in ("Organization", "WebSite")]
        data["@graph"] = [ORGANIZATION, WEBSITE, *rest]
    return json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")


def fix_index_page(rel: str, text: str) -> str:
    text = folder_urls(text)
    return LD_RE.sub(lambda m: m.group(1) + page_ld(rel, m.group(2)) + m.group(3), text, count=1)


def blog_shelf(posts: list[dict]) -> str:
    # `shelf: no` in a post's front matter keeps it off the home page. It is still on /blog/.
    posts = [post for post in posts if post.get("shelf", "").lower() != "no"]
    items = "\n".join(
        f"<li><h3 style='margin:0'><a href='blog/{post['slug']}/'>{html.escape(post['title'], quote=False)}</a></h3></li>"
        for post in posts[:SHELF_SIZE]
    )
    return (
        f"{SHELF_START}<section class='bundles' id='blog'><div class='wrap'>"
        f"<h2 class='big'>From the blog</h2>"
        f"<p class='sub'>Study plans and how-to articles, free to read.</p>"
        f"<ul class='learn-list' style='grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))'>\n{items}\n</ul>"
        f"<a class='more' href='blog/'>All blog posts</a></div></section>{SHELF_END}"
    )


def add_blog_shelf(text: str, posts: list[dict]) -> str:
    text = SHELF_RE.sub("", text)
    if not posts:
        return text
    if text.count("</main>") != 1:
        raise ValueError("index.html needs one </main> to place the blog list")
    return text.replace("</main>", blog_shelf(posts) + "</main>")


def head(path: Path) -> tuple[str, str]:
    """A page's title and meta description, as text."""
    text = path.read_text(encoding="utf-8")
    title = re.search(r"<title>(.*?)</title>", text, re.S)
    desc = re.search(r"""<meta name=(['"])description\1 content=(['"])(.*?)\2""", text, re.S)
    if not title or not desc:
        raise ValueError(f"{path}: no title or description")
    return html.unescape(title.group(1)).strip(), html.unescape(desc.group(3)).strip()


def url_of(rel: str) -> str:
    return folder_urls(f"{SITE}/{rel}")


def llms_txt(posts: list[dict], root: Path = ROOT) -> str:
    def rows(rels: list[str]) -> list[str]:
        out = []
        for rel in rels:
            title, desc = head(root / rel)
            out.append(f"- [{title}]({url_of(rel)}): {desc}")
        return out

    def folder(name: str) -> list[str]:
        """Every page under a folder, its index first."""
        found = [p.relative_to(root).as_posix() for p in (root / name).rglob("*.html")]
        return sorted(found, key=lambda rel: (rel != f"{name}/index.html", rel))

    catalog = json.loads((root / "catalog.json").read_text(encoding="utf-8"))
    guides = []
    for item in catalog:
        price = f" ${item['price']} on Etsy." if item.get("etsy") and item.get("price") else ""
        guides.append(f"- [{item['title']}]({SITE}/{item['page']}): {item['meta'].replace(' · ', '; ')}.{price}")
    bundles = []
    for path in sorted((root / "packs").glob("bundle-*.html")):
        name = re.search(r"<h1>(.*?)</h1>", path.read_text(encoding="utf-8")).group(1)
        bundles.append(f"- [{html.unescape(name)}]({SITE}/packs/{path.name}): {head(path)[1]}")
    ages = sorted(folder("ages"), key=lambda rel: int(re.search(r"\d+", rel).group()))
    sections = [
        ("Start here", rows(["index.html", "start-here.html", "placement-checks.html"])),
        ("Guides by age", rows(ages)),
        ("Guides by subject", rows(folder("subjects"))),
        ("Second semester", rows(folder("second-semester"))),
        ("Learn: how to teach with an AI tutor", rows(folder("learn"))),
        ("Blog", rows(["blog/index.html"]) + [
            f"- [{post['title']}]({SITE}/blog/{post['slug']}/): {post['description']}" for post in posts]),
        ("Free printables", rows(folder("free"))),
        ("Free makers", rows(folder("make"))),
        ("Bundles", bundles),
        ("Every 12-week guide", guides),
        ("Printables", rows(folder("printables"))),
        ("About", rows(["privacy/index.html", "terms/index.html"])),
    ]
    out = [
        "# HomeschoolAITutor",
        "",
        f"> {len(catalog)} twelve-week guides that turn an AI chat assistant into a tutor that asks before "
        "it tells, for homeschool families, adults teaching themselves, and test prep.",
        "",
        f"The site is run by {SELLER}. Guides and printables are sold only on Etsy, in the shop "
        "HomeschoolAITutor, as instant downloads. Prices below are the prices shown on this site; the "
        "Etsy listing has the current one. The guides are written with AI help, and the buyer runs them "
        "with an AI assistant of their choice. The placement checks, Learn pages and blog are free to read.",
    ]
    for name, lines in sections:
        if lines:
            out += ["", f"## {name}", "", *lines]
    return "\n".join(out) + "\n"


def write(path: Path, text: str) -> None:
    if not path.exists() or path.read_text(encoding="utf-8") != text:
        path.write_text(text, encoding="utf-8")


def build(posts: list[dict], root: Path = ROOT) -> None:
    for rel in INDEX_PAGES:
        text = fix_index_page(rel, (root / rel).read_text(encoding="utf-8"))
        if rel == "index.html":
            text = add_blog_shelf(text, posts)
        write(root / rel, text)
    write(root / "sitemap.xml", folder_urls((root / "sitemap.xml").read_text(encoding="utf-8")))
    write(root / "llms.txt", llms_txt(posts, root))
