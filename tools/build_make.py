#!/usr/bin/env python3
"""Build make/index.html, the list of free makers (hq#2873).

    python3 tools/build_make.py

A maker is listed only when make/<slug>/index.html is in the repo. Its words are in
tools/makers.json, in page order, and its picture is make/pictures/<slug>.webp.
With no maker in the repo there is no list page: an old one is removed.
Run this after a maker is added or removed. tests/test_make.py fails until you do.
"""

from __future__ import annotations

import html
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_blog  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
URL = build_blog.SITE + "/make/"
TITLE = "Free Homeschool Makers: Pick One and Use It Today"
BLOG_NOTE = "<!-- Built by tools/build_blog.py from posts/. Edit the Markdown, then rebuild. -->"
NOTE = "<!-- Built by tools/build_make.py from tools/makers.json. Edit that, then rebuild. -->"


def split(root: Path = ROOT) -> tuple[list[dict], list[str]]:
    """The makers whose page is in the repo, and the slugs still waiting for one."""
    known = json.loads((root / "tools" / "makers.json").read_text(encoding="utf-8"))
    folders = {page.parent.name for page in (root / "make").glob("*/index.html")}
    unknown = folders - {maker["slug"] for maker in known}
    if unknown:
        raise ValueError(f"add to tools/makers.json: {', '.join(sorted(unknown))}")
    here = [maker for maker in known if maker["slug"] in folders]
    for maker in here:
        if not (root / "make" / "pictures" / f"{maker['slug']}.webp").is_file():
            raise ValueError(f"no picture: make/pictures/{maker['slug']}.webp")
    return here, [maker["slug"] for maker in known if maker["slug"] not in folders]


def item(maker: dict, first: bool) -> str:
    m = {key: html.escape(value) for key, value in maker.items()}
    lazy = "" if first else ' loading="lazy"'
    return f"""<li>
<img src="pictures/{m['slug']}.webp" width="880" height="660"{lazy} alt="{m['alt']}">
<div><h2>{m['today']}</h2>
<dl><dt>What you get</dt><dd>{m['get']}</dd>
<dt>Who it suits</dt><dd>{m['suits']}</dd>
<dt>How long it takes</dt><dd>{m['time']}</dd></dl>
<p class="mk-go"><a class="cta" href="{m['slug']}/">{m['name']}</a></p></div>
</li>"""


def render(root: Path = ROOT) -> str | None:
    """The page, or None when there is nothing to list."""
    makers, _ = split(root)
    if not makers:
        return None
    names = [maker["makes"] for maker in makers]
    listed = " and ".join([", ".join(names[:-1]), names[-1]] if len(names) > 1 else names)
    description = f"Make your own {listed}. Free, in your browser, with no sign-up."
    ld = json.dumps({
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": TITLE,
        "description": description,
        "url": URL,
        "publisher": {"@type": "Organization", "name": build_blog.ORG, "url": build_blog.SITE + "/"},
        "mainEntity": {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": n, "name": maker["name"], "url": f"{URL}{maker['slug']}/"}
            for n, maker in enumerate(makers, 1)
        ]},
    })
    items = "\n".join(item(maker, n == 0) for n, maker in enumerate(makers))
    main = f"""<div class="wrap"><article class="article mk">
<p class="crumbs"><a href="../index.html">Home</a></p>
<h1>What do you need today?</h1>
<p class="lede">Make your own {listed}. Every maker here is free, with no sign-up.</p>
<p class="mk-note">What you type on a maker's page stays in your browser. It is not sent to us, and we do not keep it. The times are our guesses for a first try, before printing.</p>
<ul class="mk-list">
{items}
</ul>
<p class="mk-more">Would you rather have pages already laid out? We sell <a href="../printables/index.html">homeschool printables</a> on Etsy. Not sure what level to begin at? The <a href="../placement-checks.html">placement checks</a> are free.</p>
</article></div>"""
    css = '<link rel="stylesheet" href="make.css">\n'
    page = build_blog.chrome(ROOT / "make" / "index.html", TITLE, description, URL, ld, main, "website", css)
    return page.replace(BLOG_NOTE, NOTE)


def main() -> int:
    page = ROOT / "make" / "index.html"
    try:
        text = render()
        makers, waiting = split()
    except ValueError as exc:
        print(exc, file=sys.stderr)
        return 1
    if text is None:
        page.unlink(missing_ok=True)
        print("no maker is in the repo, so there is no make/index.html")
    else:
        page.write_text(text, encoding="utf-8")
        print(f"make/index.html lists {len(makers)}: {', '.join(maker['slug'] for maker in makers)}")
    if waiting:
        print(f"left out, no page in the repo: {', '.join(waiting)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
