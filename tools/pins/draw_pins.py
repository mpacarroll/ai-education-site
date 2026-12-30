#!/usr/bin/env python3
"""Draw the pins in the CSV files named in SETS (hq#3046, hq#3047): images/<pin_id>.jpg, 1000 by 1500.

pictures.json holds the words on each picture. The look is this site's, as in the January and February
pins. No people, no generated pictures and no price. The script also fills in alt_text and image_file in
those CSV files, so the words on a picture and its alt text cannot drift apart.

Usage: python3 tools/pins/draw_pins.py [pin_id ...]
       With no ids it draws all of them and the contact sheets. Needs Pillow and Chromium (CHROME).
"""
import csv
import html
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

HERE = pathlib.Path(__file__).resolve().parent
FONTS = HERE.parents[1] / "fonts"
CHROME = os.environ.get("CHROME", "/opt/pw-browsers/chromium")
SETS = ("listing-posts.csv", "january-course-posts.csv", "exam-study-plans.csv")
BOARD, CHALK, PENCIL, INK, GRAPHITE, RED = "#20392F", "#EEF1EA", "#F2B33D", "#2A2108", "#24282C", "#B23A30"
# background, text, headline
THEMES = {
    "dark": (BOARD, CHALK, PENCIL), "sage": ("#DCE4DA", GRAPHITE, GRAPHITE), "paper": ("#E9E7DE", GRAPHITE, GRAPHITE),
    "pencil": (PENCIL, INK, INK), "pink": ("#F6E7E4", GRAPHITE, GRAPHITE), "blue": ("#DFE5EE", GRAPHITE, GRAPHITE),
    "cream": ("#F3E9DC", GRAPHITE, GRAPHITE), "green": ("#E6EDDC", GRAPHITE, GRAPHITE),
}
CSS = f"""
@font-face{{font-family:D;font-weight:500 800;src:url(file://{FONTS}/BricolageGrotesque-normal-500-800.woff2)}}
@font-face{{font-family:B;font-weight:400;src:url(file://{FONTS}/AtkinsonHyperlegible-normal-400.woff2)}}
@font-face{{font-family:B;font-weight:700;src:url(file://{FONTS}/AtkinsonHyperlegible-normal-700.woff2)}}
*{{box-sizing:border-box;margin:0;padding:0}}
body{{width:1000px;height:1500px;overflow:hidden;font-family:B;line-height:1.25;padding:58px 64px 42px;display:flex;flex-direction:column}}
.k{{font-weight:700;font-size:36px}}
h1{{font-family:D;font-weight:800;font-size:108px;line-height:1.02;letter-spacing:-.02em;margin-top:18px;text-wrap:balance}}
main{{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:20px;margin:34px 0 26px;font-size:46px}}
.c{{background:#fff;color:{GRAPHITE};border-radius:18px;padding:.55em .8em;display:flex;align-items:center;gap:.7em}}
.b{{font-family:D;font-weight:800;line-height:1.1}}
.s{{font-size:.84em;margin-top:.22em}}
.hot{{background:{PENCIL};color:{INK}}} .dk{{background:{BOARD};color:{CHALK}}} .bad{{border-left:18px solid {RED}}} .bad .l{{color:{RED}}}
.n{{font-family:D;font-weight:800;font-size:1.25em;color:{RED};min-width:.75em}} .hot .n{{color:{INK}}}
.l{{font-weight:700;font-size:.8em;margin-bottom:.3em}}
table{{width:100%;border-collapse:collapse;background:#fff;color:{GRAPHITE};border-radius:18px;overflow:hidden}}
td,th{{padding:.5em .7em;text-align:left;border-bottom:3px solid #D5DAD3;vertical-align:middle}} tr:last-child td{{border-bottom:0}}
th{{background:{PENCIL};color:{INK};font-size:.8em}} td:first-child{{font-family:D;font-weight:800;line-height:1.1}}
.poem{{background:#fff;border-radius:18px;padding:.7em 1em;font-size:1.12em;line-height:1.42}} .poem div:nth-child(5){{margin-top:.6em}}
.box{{width:.95em;height:.95em;border:5px solid {BOARD};border-radius:9px;display:inline-block;flex:none}}
svg{{background:#fff;border-radius:18px;width:100%;flex:none}} svg text{{font-family:D;font-weight:800;fill:{GRAPHITE}}}
.a{{font-size:44px;font-weight:700;line-height:1.24}} .note{{font-size:30px;margin-top:20px}}
footer{{font-size:34px;font-weight:700;display:flex;justify-content:space-between;margin-top:22px}}
"""
# Shrink the list, then the headline, until everything fits. The title records a picture that never does.
FIT = """<script>document.fonts.ready.then(()=>{const m=document.querySelector('main'),h=document.querySelector('h1');
let f=46,t=108;const over=()=>m.scrollHeight>m.clientHeight+1||m.scrollWidth>m.clientWidth+1||h.scrollWidth>h.clientWidth+1||
[...m.children].some(e=>e.getBoundingClientRect().top<m.getBoundingClientRect().top-1);
while(over()&&t>84){t-=4;h.style.fontSize=t+'px'}while(over()&&f>33){f-=1;m.style.fontSize=f+'px'}while(over()&&t>68){t-=4;h.style.fontSize=t+'px'}
document.title=over()?'OVERFLOW':'fits '+f+' '+t;});</script>"""


def esc(text):
    return html.escape(text, quote=False)


def short(text):
    """Table text, with "55 minutes" or "April 30" kept on one line."""
    return re.sub(r"^(\d+|[A-Z][a-z]+) (minutes|percent|\d+)$", "\\1&nbsp;\\2", esc(text))


def cell(row):
    small = f"<div class='s'>{esc(row[1])}</div>" if len(row) > 1 else ""
    return f"<div><div class='b'>{esc(row[0])}</div>{small}</div>"


def arrow(x1, y1, x2, y2, color, width=16):
    """A straight arrow along one axis, head included."""
    dx, dy = (x2 > x1) - (x2 < x1), (y2 > y1) - (y2 < y1)
    bx, by = x2 - dx * 34, y2 - dy * 34
    head = f"{x2},{y2} {bx - dy * 26},{by - dx * 26} {bx + dy * 26},{by + dx * 26}"
    return (f"<line x1='{x1}' y1='{y1}' x2='{bx}' y2='{by}' stroke='{color}' stroke-width='{width}'/>"
            f"<polygon points='{head}' fill='{color}'/>")


def twigs(rows):
    def bud(x, y, side):
        return (f"<ellipse cx='{x + side * 34}' cy='{y - 14}' rx='15' ry='27' fill='{RED}' "
                f"transform='rotate({side * 38} {x + side * 34} {y - 14})'/>")
    out = ""
    for x, offset in ((218, 0), (654, 50)):
        out += f"<path d='M{x} 440V70' stroke='#7A5230' stroke-width='20' stroke-linecap='round'/>"
        out += f"<ellipse cx='{x}' cy='52' rx='16' ry='28' fill='{RED}'/>"
        for y in (160, 270, 380):
            out += bud(x, y, -1) + bud(x, y - offset, 1)
    cards = "".join(f"<div class='c' style='flex:1'>{cell(r)}</div>" for r in rows)
    return f"<svg viewBox='0 0 872 460'>{out}</svg><div style='display:flex;gap:20px'>{cards}</div>"


def forces(rows):
    up, earth, hand = rows
    out = arrow(436, 330, 436, 45, BOARD) + arrow(416, 330, 416, 520, RED) + arrow(456, 330, 456, 425, "#3E6FA3")
    out += "<circle cx='436' cy='330' r='30' fill='#24282C'/>"
    for x, y, anchor, row in ((490, 120, "start", up), (376, 470, "end", earth), (500, 420, "start", hand)):
        out += (f"<text x='{x}' y='{y}' font-size='42' text-anchor='{anchor}'>{esc(row[0])}</text>"
                f"<text x='{x}' y='{y + 48}' font-size='34' text-anchor='{anchor}' style='font-weight:500'>{esc(row[1])}</text>")
    return f"<svg viewBox='0 0 872 560'>{out}</svg>"


def motion(rows):
    fake, friction = rows
    out = arrow(436, 210, 790, 210, "#A9AFA8") + arrow(436, 210, 230, 210, BOARD)
    out += f"<path d='M560 130L700 290M700 130L560 290' stroke='{RED}' stroke-width='18' stroke-linecap='round'/>"
    out += "<circle cx='436' cy='210' r='30' fill='#24282C'/>"
    out += f"<text x='628' y='95' font-size='42' text-anchor='middle'>{esc(fake[0])}</text>"
    out += f"<text x='628' y='350' font-size='32' text-anchor='middle' style='fill:{RED}'>{esc(fake[1])}</text>"
    out += f"<text x='215' y='130' font-size='42' text-anchor='middle'>{esc(friction[0])}</text>"
    out += f"<text x='215' y='300' font-size='34' text-anchor='middle' style='font-weight:500'>{esc(friction[1])}</text>"
    return f"<svg viewBox='0 0 872 400'>{out}</svg>"


def timeline(rows):
    left, inch = 56, 47.5
    out = f"<line x1='{left}' y1='200' x2='{left + 16 * inch}' y2='200' stroke='{BOARD}' stroke-width='10'/>"
    for i in range(9):
        x = left + 2 * i * inch
        out += (f"<line x1='{x}' y1='172' x2='{x}' y2='228' stroke='{BOARD}' stroke-width='6'/>"
                f"<text x='{x}' y='272' font-size='32' text-anchor='middle'>{1950 + 10 * i}</text>")
    for at in (7.4, 13.2):
        out += f"<path d='M{left + at * inch} 194l-20-46h40z' fill='{RED}'/>"
    out += f"<text x='{left + 7.4 * inch}' y='125' font-size='40' text-anchor='middle'>1987</text>"
    out += f"<text x='{left + 13.2 * inch}' y='125' font-size='40' text-anchor='middle'>2016</text>"
    return f"<svg viewBox='0 0 872 330'>{out}</svg>" + "".join(f"<div class='c'>{cell(r)}</div>" for r in rows)


def body(pic):
    kind, rows = pic["kind"], pic["rows"]
    if kind in ("list", "steps"):
        hot = pic.get("hot", 0 if kind == "list" else len(rows) - 1)
        return "".join(f"<div class='c{' hot' if i == hot and pic['theme'] != 'pencil' else ''}'>"
                       + (f"<span class='n'>{i + 1}</span>" if kind == "steps" else "") + cell(r) + "</div>"
                       for i, r in enumerate(rows))
    if kind == "table":
        out = ""
        for i, r in enumerate(rows):
            tag = "th" if i == 0 and pic.get("header") else "td"
            style = " style='width:66%;font-family:B;font-weight:400;line-height:1.25'" if pic.get("wide") else ""
            last = " style='font-family:D;font-weight:800'" if pic.get("wide") else ""
            out += "<tr>" + "".join(f"<{tag}{style if j == 0 else last}>{short(c)}</{tag}>" for j, c in enumerate(r)) + "</tr>"
        return f"<table>{out}</table>"
    if kind == "compare":
        tone = {"good": "", "bad": " bad", "dark": " dk" if pic["theme"] != "dark" else " hot", "quote": " hot" if pic["theme"] != "pencil" else ""}
        return "".join(f"<div class='c{tone[t]}'><div>" + (f"<div class='l'>{esc(label)}</div>" if label else "")
                       + f"<div class='b' style='font-size:1.15em'>{esc(text)}</div></div></div>" for t, label, text in rows)
    if kind == "poem":
        return "<div class='poem'>" + "".join(f"<div>{esc(r[0])}</div>" for r in rows) + "</div>"
    if kind == "checks":
        head = "<tr><th>Skill</th><th>Alone</th><th>Helped</th><th>Never</th></tr>"
        box = "<td><span class='box'></span></td>" * 3
        return "<table>" + head + "".join(f"<tr><td>{esc(r[0])}</td>{box}</tr>" for r in rows) + "</table>"
    return {"twigs": twigs, "forces": forces, "motion": motion, "timeline": timeline}[kind](rows)


def page(pic):
    bg, fg, head = THEMES[pic["theme"]]
    after = f"<div class='a'>{esc(pic['after'])}</div>" if pic["after"] else ""
    note = f"<div class='note'>{esc(pic['note'])}</div>" if pic["note"] else ""
    return (f"<!DOCTYPE html><html><head><meta charset='utf-8'><style>{CSS}body{{background:{bg};color:{fg}}}h1{{color:{head}}}</style></head>"
            f"<body><div class='k'>{esc(pic['kick'])}</div><h1>{esc(pic['head'])}</h1><main>{body(pic)}</main>{after}{note}"
            f"<footer><span>homeschoolaitutor.com</span><span>Free to read</span></footer>{FIT}</body></html>")


def alt(pic):
    """What the picture says, in reading order, inside Pinterest's 500 characters."""
    rows = []
    for i, row in enumerate(pic["rows"]):
        cells = [c for c in (row[1:] if pic["kind"] == "compare" else row) if c]
        first = cells[0].rstrip(".")
        rows.append("Columns: " + ", ".join(cells) if i == 0 and pic.get("header") else
                    first + ": " + ", ".join(cells[1:]) if len(cells) > 1 else cells[0])
    lead = {"checks": "A checklist with boxes for Alone, Helped and Never", "twigs": "Two drawn twigs", "poem": "The whole poem",
            "forces": "A dot with three arrows", "motion": "A dot with one arrow left and one crossed out",
            "timeline": "A timeline from 1950 to 2030"}.get(pic["kind"], "")
    text = f"{pic['kick']}. {pic['head']} " + (lead + ". " if lead else "")
    for row in rows:
        part = row if row[-1] in ".?" or row.endswith(('."', '?"')) else row + "."
        if len(text) + len(part) > 455:
            return text + "The list goes on."
        text += part + " "
    if len(text) + len(pic["after"]) <= 495:
        text += pic["after"]
    return text.strip()


def draw(pin_id, pic):
    from PIL import Image
    with tempfile.TemporaryDirectory() as tmp:
        src, png = pathlib.Path(tmp) / "p.html", pathlib.Path(tmp) / "p.png"
        src.write_text(page(pic), encoding="utf-8")
        flags = [CHROME, "--headless", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--allow-file-access-from-files",
                 f"--user-data-dir={tmp}/u", "--virtual-time-budget=4000", "--window-size=1000,1700"]
        dom = subprocess.run([*flags, "--dump-dom", src.as_uri()], capture_output=True, text=True, timeout=90, check=True).stdout
        fits = dom.split("<title>")[1].split("</title>")[0] if "<title>" in dom else "no script"
        if not fits.startswith("fits"):
            raise SystemExit(f"{pin_id}: the words do not fit ({fits})")
        subprocess.run([*flags, f"--screenshot={png}", src.as_uri()], capture_output=True, timeout=90, check=True)
        Image.open(png).convert("RGB").crop((0, 0, 1000, 1500)).save(HERE / "images" / f"{pin_id}.jpg", quality=86, optimize=True)
    return f"{pin_id} {fits}"


def sheet(name, ids):
    from PIL import Image
    cols, w, h = 6, 300, 450
    out = Image.new("RGB", (cols * (w + 14) + 14, -(-len(ids) // cols) * (h + 14) + 14), "white")
    for i, pin_id in enumerate(ids):
        im = Image.open(HERE / "images" / f"{pin_id}.jpg").resize((w, h), Image.LANCZOS)
        out.paste(im, (14 + i % cols * (w + 14), 14 + i // cols * (h + 14)))
    out.save(HERE / name, quality=84, optimize=True)


def main():
    pics = json.loads((HERE / "pictures.json").read_text(encoding="utf-8"))
    ids = sys.argv[1:] or list(pics)
    (HERE / "images").mkdir(exist_ok=True)
    with ThreadPoolExecutor(4) as pool:
        for line in pool.map(lambda i: draw(i, pics[i]), ids):
            print(line)
    for name in SETS:
        path = HERE / name
        with path.open(encoding="utf-8", newline="") as handle:
            rows = list(csv.DictReader(handle))
        for row in rows:
            row["alt_text"], row["image_file"] = alt(pics[row["pin_id"]]), f"tools/pins/images/{row['pin_id']}.jpg"
            row["status"] = "hold: post not live"
        with path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, rows[0].keys(), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
        sheet(f"contact-sheet-{name.removesuffix('.csv')}.jpg", [r["pin_id"] for r in rows])


if __name__ == "__main__":
    main()
