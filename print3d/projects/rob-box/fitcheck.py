"""Fit check in the assembled pose: every content item vs the body and the closed lid must be 0 mm3."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import model as M
import estimate as E

P = M.HERE / "parts"
body = E.load(P / "body-frame.stl") + E.load(P / "body-panels.stl")
lid = E.load(P / "lid-main.stl") + E.load(P / "lid-art.stl") + E.load(P / "lid-accent.stl")
ok = True
for c in ("pen", "syringes", "pads", "vials3", "vials10"):
    m = E.load(P / f"content-{c}.stl")
    vb, vl = (m ^ body).volume(), (m ^ lid).volume()
    top = m.bounding_box()[5]
    print(f"{c:9s} vs body {vb:7.3f} mm3   vs lid {vl:7.3f} mm3   top z {top:5.1f} (lid ceiling {M.CEIL})")
    ok &= vb < 0.05 and vl < 0.05
print(f"lid vs body {(lid ^ body).volume():.3f} mm3")
print("FIT OK" if ok else "FIT FAIL")
