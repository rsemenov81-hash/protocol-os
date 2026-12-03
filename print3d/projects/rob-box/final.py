"""Final per-filament STLs for Rob's box, colourway 4 Stone & Red (Roman 2026-12-02: "4").
Run after model.py:  python final.py   -> final/*.stl in print pose (body upright, lid top face down in front).
Load all of them in Bambu Studio as ONE object with multiple parts and assign:
  red      (Scarlet Red PLA Matte, tool 9): body-red (outer shell), lid-red (helix + underline)
  ivory    (Ivory White PLA Matte, tool 4): body-ivory (inner tray)
  charcoal (Charcoal PLA Matte, tool 6):    body-charcoal (fin panels), lid-charcoal (letters, R O B, pinstripe, lip)
  ash      (Ash Gray PLA Matte, tool 7):    lid-ash (lid)
"""
import shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent
MAP = {"body-shell": "body-red", "body-tray": "body-ivory", "body-panels": "body-charcoal",
       "lid-main": "lid-ash", "lid-art": "lid-charcoal", "lid-accent": "lid-red"}
out = HERE / "final"
out.mkdir(exist_ok=True)
for src, dst in MAP.items():
    shutil.copy(HERE / "plate" / f"{src}.stl", out / f"{dst}.stl")
    print("final/" + dst + ".stl")
