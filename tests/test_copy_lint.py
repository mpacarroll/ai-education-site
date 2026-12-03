#!/usr/bin/env python3
"""Fleet copy style on every page and post (hq#1753).

No em dashes, no exclamation points, American spelling. The linter is the hq
package `packages/copy-lint`, vendored in tools/copy-lint (see VENDORED.md);
change it in hq, never here. It needs Node 18 or later.

The pages are published from the private ai-education repo, so a finding in a
generated page is fixed at its source there, then republished.

To also hold pages to a list of terms that must never appear (the identity
rules), set COPY_LINT_FORBID to the terms separated by ";". The list is never
written into this public repo.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CLI = ROOT / "tools" / "copy-lint" / "bin" / "copy-lint.js"
SKIP_DIRS = {"tools", "node_modules", ".git", "tests"}
SKIP_FILES = {"README.md"}  # repo notes, not a page


def pages() -> list[Path]:
    out = []
    for p in sorted(ROOT.rglob("*")):
        rel = p.relative_to(ROOT)
        if rel.parts[0] in SKIP_DIRS or rel.parts[0].startswith("."):
            continue
        if p.suffix in {".html", ".md"} and p.name not in SKIP_FILES and p.is_file():
            out.append(p)
    return out


def lint(paths: list[str], text: str | None = None) -> list[dict]:
    args = ["node", str(CLI), "--json"]
    for term in filter(None, os.environ.get("COPY_LINT_FORBID", "").split(";")):
        args += ["--forbid", term.strip()]
    res = subprocess.run(args + paths, capture_output=True, text=True, cwd=ROOT)
    if res.returncode == 2:
        raise RuntimeError(res.stderr)
    return json.loads(res.stdout)


@unittest.skipUnless(shutil.which("node"), "node is not installed")
class CopyLintTest(unittest.TestCase):
    def test_every_page_and_post_passes(self):
        files = [str(p.relative_to(ROOT)) for p in pages()]
        self.assertGreater(len(files), 100)
        self.assertIn("start-here.html", files)
        findings = lint(files)
        report = "\n".join(f"{f['file']}:{f['line']}:{f['column']} {f['rule']} {f['match']!r} {f['message']}" for f in findings)
        self.assertEqual(findings, [], "\n" + report)

    def test_the_lint_catches_what_the_house_style_forbids(self):
        tmp = ROOT / "tests" / "_copy_lint_probe.html"
        tmp.write_text("<p>Start today! Each box is labelled — copy it.</p>", encoding="utf-8")
        try:
            rules = sorted(f["rule"] for f in lint([str(tmp.relative_to(ROOT))]))
        finally:
            tmp.unlink()
        self.assertEqual(rules, ["american-spelling", "em-dash", "exclamation"])


if __name__ == "__main__":
    unittest.main()
