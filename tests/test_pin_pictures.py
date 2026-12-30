"""The 70 blog post pins (hq#3046, hq#3047): each line on a picture comes from its article."""
import csv
import importlib.util
import json
import re
import struct
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PINS = ROOT / "tools" / "pins"
PICS = json.loads((PINS / "pictures.json").read_text(encoding="utf-8"))
ROWS = {}
for name in ("listing-posts.csv", "january-course-posts.csv", "exam-study-plans.csv"):
    with (PINS / name).open(encoding="utf-8", newline="") as handle:
        ROWS.update({row["pin_id"]: row for row in csv.DictReader(handle)})
LETTERS = re.compile(r"[^\W_]+")


def words(text):
    return {w for w in LETTERS.findall(text.lower()) if len(w) > 3 or w.isdigit()}


def blocks(pin_id):
    """The article's paragraphs, list items and table rows, each with the line before it."""
    text = (ROOT / ROWS[pin_id]["evidence"]).read_text(encoding="utf-8").split("\n---\n", 1)[1]
    text = re.sub(r"<[^>]+>", " ", text)
    lines = [line for line in text.splitlines() if line.strip()]
    return [words(a + " " + b) for a, b in zip([""] + lines, lines)]


def size(path):
    data, i = path.read_bytes(), 2
    while data[i + 1] not in (0xC0, 0xC1, 0xC2):
        i += 2 + struct.unpack(">H", data[i + 2:i + 4])[0]
    height, width = struct.unpack(">HH", data[i + 5:i + 9])
    return width, height


class PinPictures(unittest.TestCase):
    def test_every_line_is_in_the_article(self):
        for pin_id, pic in PICS.items():
            article = blocks(pin_id)
            cells = [c for row in pic["rows"] for c in (row[1:] if pic["kind"] == "compare" else row) if c]
            for text in cells + [s for s in re.split(r"(?<=[.?]) ", pic["after"]) if s]:
                need = words(text)
                best = min((need - block for block in article), key=len)
                self.assertFalse(best, f"{pin_id}: no one passage of the article has all of {text!r}; missing {sorted(best)}")

    def test_the_check_can_fail(self):
        self.assertTrue(all(words("Sixty phrases in Portuguese") - block for block in blocks("lp01")))

    def test_each_pin_has_a_picture_alt_text_and_is_on_hold(self):
        self.assertEqual(set(PICS), set(ROWS))
        self.assertEqual(len(PICS), 70)
        self.assertEqual({p.stem for p in (PINS / "images").glob("*.jpg")}, set(PICS))
        spec = importlib.util.spec_from_file_location("draw_pins", PINS / "draw_pins.py")
        draw = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(draw)
        for pin_id, row in ROWS.items():
            self.assertEqual(row["image_file"], f"tools/pins/images/{pin_id}.jpg")
            self.assertEqual(size(ROOT / row["image_file"]), (1000, 1500), pin_id)
            self.assertEqual(row["alt_text"], draw.alt(PICS[pin_id]), f"{pin_id}: run tools/pins/draw_pins.py")
            self.assertLessEqual(len(row["alt_text"]), 500, pin_id)
            self.assertTrue(row["status"].startswith("hold"), pin_id)

    def test_house_style(self):
        for pin_id, pic in PICS.items():
            text = json.dumps(pic, ensure_ascii=False)
            self.assertNotRegex(text, "[!\u2013\u2014\u2018\u2019\u201c\u201d]", pin_id)
            self.assertNotRegex(text, r"(?i)guarantee|\bfree trial\b|\$19", pin_id)


if __name__ == "__main__":
    unittest.main()
