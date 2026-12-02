"""Slicer-style gram estimate per part: 4 walls (1.68 mm), 5 top / 3 bottom shell layers at 0.2 mm, 15 % infill.
PLA 1.24 g/cm3. Reads plate/*.stl (print pose)."""
import sys
from pathlib import Path
import numpy as np
import manifold3d as m3d
import trimesh

HERE = Path(__file__).resolve().parent
LH, WALLS, TOP, BOT, INFILL, RHO = 0.2, 1.68, 5, 3, float(sys.argv[1]) if len(sys.argv) > 1 else 0.15, 1.24


def load(p):
    t = trimesh.load(p)
    return m3d.Manifold(m3d.Mesh(vert_properties=np.asarray(t.vertices, np.float32), tri_verts=np.asarray(t.faces, np.uint32)))


def grams(mf):
    z0, z1 = mf.bounding_box()[2], mf.bounding_box()[5]
    zs = np.arange(z0 + LH / 2, z1, LH)
    sl = [mf.slice(z) for z in zs]
    empty = m3d.CrossSection()
    tot = 0.0
    for i, cs in enumerate(sl):
        a = cs.area()
        if a <= 0:
            continue
        core = cs.offset(-WALLS, m3d.JoinType.Miter)
        for j in list(range(i + 1, i + TOP + 1)) + list(range(i - BOT, i)):
            core = core ^ (sl[j] if 0 <= j < len(sl) else empty)
        ci = core.area()
        tot += ((a - ci) + INFILL * ci) * LH
    return tot / 1000 * RHO


if __name__ == "__main__":
    res = {}
    for p in sorted((HERE / "plate").glob("*.stl")):
        g = grams(load(p))
        res[p.stem] = g
        print(f"{p.stem:12s} {g:6.1f} g")
    print(f"total {sum(res.values()):.0f} g")
