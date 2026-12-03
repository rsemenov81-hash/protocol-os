"""Option boards and previews for Rob's box. Renders with three.js in headless Chromium (render dir holds
index.html, shoot.mjs, three.module.js from npm three@0.160.0, and a `parts` link to ./parts).
Run: python preview.py <render-dir> options|final <colourway-number>"""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
HEX = dict(orange="#F99963", marine="#0B4F8C", ivory="#F2EEDF", cyan="#00A6E0", charcoal="#3A3B3C",
           ash="#9B9EA0", red="#C8102E", black="#111111")
NAMES = dict(orange="Mandarin Orange", marine="Marine Blue", ivory="Ivory White", cyan="Cyan", charcoal="Charcoal",
             ash="Ash Gray", red="Scarlet Red")
# (name, shell, tray, panels, lid, letters, accent, blurb)
CW = [
    ("1 Navy & Orange", "orange", "orange", "marine", "marine", "ivory", "orange",
     "Orange box, navy fins and lid, ivory lettering."),
    ("2 Vitae Ocean", "cyan", "ivory", "marine", "marine", "ivory", "cyan",
     "Cyan outside, ivory inside, navy fins and lid."),
    ("3 Coral Reef", "orange", "orange", "cyan", "cyan", "charcoal", "orange",
     "Orange box, cyan fins and lid, charcoal lettering."),
    ("4 Stone & Red", "red", "ivory", "charcoal", "ash", "charcoal", "red",
     "Jamal's look: red outside, ivory inside, dark fins, grey lid."),
]
CONTENT = {"content-pen": "#46505c", "content-syringes": "#f4f4f2", "content-pads": "#fbfbf8",
           "content-vials3": "#d9e6ea", "content-vials10": "#d9e6ea"}
CAMS = {
    "closed": {"pos": [250, -380, 300], "at": [0, 0, 22], "fov": 26},
    "open": {"pos": [230, -300, 360], "at": [0, 4, 18], "fov": 27},
    "top": {"pos": [0, 0, 560], "at": [0, 0, 0], "fov": 22, "up": [0, 1, 0]},
    "side": {"pos": [70, -175, 52], "at": [25, -52, 26], "fov": 30},
}
SERIF = "/usr/share/fonts/truetype/freefont/FreeSerif.ttf"


def parts_for(cw, view):
    _, shell, tray, pan, lid, art, acc, _ = cw
    p = {"body-shell": HEX[shell], "body-tray": HEX[tray], "body-panels": HEX[pan]}
    if view in ("closed", "side"):
        p.update({"lid-main": HEX[lid], "lid-art": HEX[art], "lid-accent": HEX[acc]})
    else:
        p.update(CONTENT)
    return p


def shoot(rdir, jobs):
    jf = Path(rdir) / "jobs.json"
    jf.write_text(json.dumps(jobs))
    subprocess.run(["node", "shoot.mjs", str(jf)], cwd=rdir, check=True)


def board(title, cells, cols, out, cw_px=1000, ch_px=760):
    pad, cap, top = 24, 64, 96
    rows = (len(cells) + cols - 1) // cols
    W = cols * cw_px + (cols + 1) * pad
    Hh = top + rows * (ch_px + cap + pad)
    im = Image.new("RGB", (W, Hh), "#f4f1ea")
    d = ImageDraw.Draw(im)
    d.text((pad, 24), title, fill="#222", font=ImageFont.truetype(SERIF, 54))
    f = ImageFont.truetype(SERIF, 34)
    for i, (png, text) in enumerate(cells):
        r, c = divmod(i, cols)
        x, y = pad + c * (cw_px + pad), top + r * (ch_px + cap + pad)
        im.paste(Image.open(png).convert("RGB").resize((cw_px, ch_px)), (x, y))
        d.text((x + 14, y + ch_px + 12), text, fill="#333", font=f)
    im.save(out)
    print("wrote", out)


def main():
    rdir, mode = sys.argv[1], sys.argv[2]
    tmp = HERE / "options" / "_shots"
    tmp.mkdir(parents=True, exist_ok=True)
    if mode == "options":
        jobs, cells = [], []
        for i, cw in enumerate(CW):
            for v in ("closed", "open"):
                o = tmp / f"cw{i + 1}-{v}.png"
                jobs.append({"w": 1000, "h": 760, "parts": parts_for(cw, v), "cam": CAMS[v], "out": str(o)})
                cells.append((o, f"{cw[0]}: {cw[7]}" if v == "closed" else
                              f"lid {NAMES[cw[4]]}, letters {NAMES[cw[5]]}"))
        shoot(rdir, jobs)
        board("Rob's kit box: four colour schemes, all from spools on the printer", cells, 2,
              HERE / "options" / "colours.png")
    else:
        k = int(sys.argv[3]) - 1
        cw = CW[k]
        caps = {"closed": "Closed: 172 x 103 x 60 mm",
                "open": "Open: syringes, pen, pads, needle cell, 2 x 10 mL + 4 x 3 mL",
                "top": "From above", "side": "Side: 3D fins in the frame, magnet lid"}
        jobs, cells = [], []
        for v in ("closed", "open", "top", "side"):
            o = tmp / f"final-{v}.png"
            jobs.append({"w": 1000, "h": 760, "parts": parts_for(cw, v), "cam": CAMS[v], "out": str(o)})
            cells.append((o, caps[v]))
        shoot(rdir, jobs)
        board(f"Rob's kit box: {cw[0][2:]}", cells, 2, HERE / "preview.png")


if __name__ == "__main__":
    main()
