---
name: verify
description: Test a change to this site end to end before calling it ready. Runs the Python tests, checks that the committed pages match the blog builder, and walks the site as a visitor on a phone and a desktop. Use before any READY claim, and after changing a post, a page, the sitemap or a tool.
---

# Verify the site

The site is static HTML served as committed, so what you test locally is what visitors get.

## Set up

Python 3 with no packages, and Node with Playwright and Chromium for the walk.

```
export NODE_PATH=$(npm root -g)
WORK=$(mktemp -d)
```

## 1. Tests and generated pages

```
python3 -m unittest discover -s tests
git status --short
```

Pass: `OK`, and `git status` lists only files you meant to change. The tests rebuild the blog, so an
extra changed page means the committed HTML was out of date: commit it with your change. If `tests/`
holds `.js` files, run `node --test` on them too.

## 2. The site, as a visitor uses it

```
python3 -m http.server 8124 --bind 127.0.0.1 >/dev/null 2>&1 & SERVER=$!
sleep 1; mkdir -p $WORK/shots
node .claude/skills/verify/walk.js http://127.0.0.1:8124 $WORK/shots
kill $SERVER
```

Pass: `phone: 10 steps passed` and `desktop: 10 steps passed`. The walk searches the guides, opens a
course, checks its buy buttons, copies a free placement check, and opens Start here, Learn,
Printables, Privacy, the blog and its first post. It fails on a script error, a missing file or a page that
scrolls sideways, and blocks every request off this machine. Look at the screenshots, then open the
page you changed.

## Edge cases worth trying

- A new post: it is on `blog/index.html` and in `sitemap.xml`, and a post marked `draft: true` is in
  neither.
- Every link in the page you changed opens, at 390 pixels wide and in dark mode.
- A catalog page edited by hand: it is generated elsewhere, so the edit will be overwritten.

## What this cannot check

A real phone, an Etsy page, the newsletter form, or the live site after a merge.

## The line a READY claim carries

`Verified with .claude/skills/verify at <sha>: <tests run, failed>; walk 10 of 10 on phone and desktop. Not checked: <list>.`
