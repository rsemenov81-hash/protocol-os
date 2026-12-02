"""Rob's kit box: Vitae Lab kit box in the style of Jamal's (2026-11-27), sized for Rob's kit.

Same shell as Jamal's/Sean's: 3.2 walls, 2.4 floor, frame + inset "Emerge" fin relief panels on all four sides,
12 mm magnet cap lid with a locating lip, 4 corner magnet posts, lid art inlaid flush 1.0 deep (Vitae Lab mark,
helix accent, "R O B" + underline), seam pinstripe on the lid.

Holds: 4 x 3 mL vials, 2 x 10 mL vials, 1 pen injector, 6 x 1 mL syringes, ~12 square alcohol pads on edge,
a needle cell and a spare cell.

Built with manifold3d (the fin relief is a height-field mesh, so there is no STEP; STLs are the parts).
Run:  python model.py        -> parts/*.stl (assembled pose) + plate/*.stl (print pose) + report
Coordinates: X = length, Y = depth (front = -Y), Z up, body bottom at z = 0.
"""
from pathlib import Path
import sys

import numpy as np
import manifold3d as m3d
import trimesh
from PIL import Image
from skimage import measure
from matplotlib.textpath import TextPath
from matplotlib.font_manager import FontProperties

HERE = Path(__file__).resolve().parent
LOGO = HERE / "assets/vitae-logo.png"  # copy of jamal/assets/vitae-logo.png, kept here so the folder builds anywhere
M, CS = m3d.Manifold, m3d.CrossSection
m3d.set_circular_segments(64)

# ---------------- contents (mm) ----------------
PEN_L, PEN_D = 160.0, 18.0          # Roman's pen (as Jamal's); ASSUMED no pocket clip
PEN_END, PEN_W = 2.5, 19.6          # channel = PEN_L + 2*PEN_END long, PEN_W wide
SYRINGE_L, SYR_FLANGE = 135.0, 18.0 # 1 mL syringe with cap: ASSUMED 135 (as Jamal's)
SYRINGES_ACROSS, SYR_PITCH = 2, 9.0
PAD, PAD_T, PADS = 51.0, 1.8, 12    # square alcohol pads: ASSUMED 51 x 51 x 1.8 (as Jamal's)
V3_D, V3_H = 17.0, 41.0             # 3 mL serum vial, flip-off cap on (Wheaton/Kimble 16.75-17 x 37.7 + cap)
V10_D, V10_H = 24.5, 53.0           # 10 mL serum vial, flip-off cap on: ASSUMED 24.5 x 53 (glass 24-24.5 x ~50)
W3, W10 = V3_D + 1.0, V10_D + 1.1   # well diameters (0.5 / 0.55 a side)
N3, N10 = 4, 2

# ---------------- shell ----------------
WALL, FLOOR, DIV = 3.2, 2.4, 1.6
H = 48.0                            # body height (Jamal's 46 + 2 for the 10 mL vials)
LID_H, LID_TOP = 12.0, 2.4          # lid cap; closed height H + LID_H
LIP_D, LIP_T, LIP_GAP = 3.0, 1.6, 0.3
LIP_CLEAR = LIP_GAP + LIP_T + 0.5   # keep tall contents this far off the inner walls (lip hangs to H - LIP_D)
INNER_TOP = H - LIP_D               # dividers and fills stop here so the lip seats
R_OUT = 6.0
POST_IN, POST_R = 1.6, 4.3          # post centre 1.6 inside the inner walls; reaches 5.9 into the cavity
MAG_D, MAG_H = 6.2, 2.2             # pocket for a 6 x 2 magnet (on order: 100); a 6 x 3 needs MAG_H 3.1
RECESS, BORDER, ZB, ZT = 2.0, 9.0, 7.0, H - 8.0   # relief window: depth, end border, bottom, top
ART_D = 1.0                         # lid art inlay depth
CHAMFER = 0.4                       # bottom-edge chamfer (elephant's foot)

# ---------------- layout (interior) ----------------
SYR_W = 4.0 + SYR_FLANGE + SYR_PITCH * (SYRINGES_ACROSS - 1)  # 31
PAD_SLOT = PADS * PAD_T + 1.5                                  # 23.1
PAD_X0 = 6.0                                                   # pad slot starts this far from the left inner wall
V_PITCH3 = W3 + 2.0
ROW3_USE = 2 * V_PITCH3 + 0.6                                  # 3 mL 2 x 2 grid sets the back row depth
ROW3 = ROW3_USE + LIP_CLEAR
IW = SYR_W + DIV + PEN_W + DIV + ROW3
IL = PEN_L + 2 * PEN_END + 1.0
OL, OW = IL + 2 * WALL, IW + 2 * WALL
xi0, xi1, yi0, yi1 = -IL / 2, IL / 2, -IW / 2, IW / 2

y_syr0, y_syr1 = yi0, yi0 + SYR_W
y_pen0 = y_syr1 + DIV
y_pen1 = y_pen0 + PEN_W
y3 = y_pen1 + DIV
y3u = yi1 - LIP_CLEAR                                          # usable back edge of the back row
PEN_TOP = INNER_TOP - 1.0
PEN_ZC = PEN_TOP - PEN_D / 2
SYR_X1 = xi0 + 2.0 + SYRINGE_L + 6.0                           # trough end
PAD_X1 = xi0 + PAD_X0 + PAD + 3.0
PAD_Y1 = y3u
PAD_Y0 = PAD_Y1 - PAD_SLOT
NEEDLE_FLOOR = 22.0
VZ_X0 = PAD_X1 + DIV                                           # vial zone start
VY = (y3 + y3u) / 2
X10 = [VZ_X0 + 0.8 + W10 / 2 + i * (W10 + 2.0) for i in range(N10)]
X3_0 = X10[-1] + W10 / 2 + 2.0 + W3 / 2
X3 = [X3_0, X3_0 + V_PITCH3]
WELLS3 = [(x, VY + s * V_PITCH3 / 2) for x in X3 for s in (-1, 1)]
WELLS10 = [(x, VY) for x in X10]
V3_Z0 = H + 6.0 - V3_H                                         # 3 mL tops stand 6 mm above the rim
V10_Z0 = FLOOR                                                 # 10 mL stand on the floor
POSTS = [(sx * (IL / 2 - POST_IN), sy * (IW / 2 - POST_IN)) for sx in (-1, 1) for sy in (-1, 1)]
CEIL = H + LID_H - LID_TOP


def rrect(w, d, r):
    r = min(r, w / 2 - 0.01, d / 2 - 0.01)
    return CS.square([w - 2 * r, d - 2 * r], center=True).offset(r, m3d.JoinType.Round, 2.0, 64)


def box(x0, x1, y0, y1, z0, z1):
    return M.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])


def cyl(x, y, z0, z1, d):
    return M.cylinder(z1 - z0, d / 2).translate([x, y, z0])


def union(parts):
    return M.batch_boolean(list(parts), m3d.OpType.Add)


def chamfered_slab(cs_outline, z1, ch):
    """Prism of the outline from 0 to z1 with a 45 deg chamfer of `ch` on the bottom edge (convex outline)."""
    top = cs_outline.extrude(z1 - ch).translate([0, 0, ch])
    bot = cs_outline.offset(-ch, m3d.JoinType.Round, 2.0, 64).extrude(0.01)
    return M.batch_hull([top.slice(ch + 0.001).extrude(0.01).translate([0, 0, ch]), bot]) + top


# ---------------- relief panels ("Emerge" fins) ----------------
def relief_height(u, v):
    """Fin height (mm, 0.5 .. 1.8) at position u along the wall, v up the wall."""
    bend = 1.6 * np.sin(2 * np.pi * v / 30.0 + u / 22.0)
    rib = (0.5 + 0.5 * np.cos(2 * np.pi * (u + bend) / 2.2)) ** 0.7
    amp = 0.55 + 0.45 * np.sin(2 * np.pi * u / 70.0 + 2 * np.pi * v / 45.0)
    return 0.5 + 1.3 * rib * amp


def heightfield(Lw, z0, z1, du=0.22, dv=0.8):
    """Closed mesh: u in [-Lw/2, Lw/2], z in [z0, z1], thickness w = relief_height (w along +Y local)."""
    us = np.linspace(-Lw / 2, Lw / 2, int(Lw / du) + 1)
    vs = np.linspace(z0, z1, int((z1 - z0) / dv) + 1)
    U, V = np.meshgrid(us, vs, indexing="ij")
    Wt = relief_height(U, V)
    nu, nv = U.shape
    top = np.stack([U, Wt, V], -1).reshape(-1, 3)
    bot = np.stack([U, np.zeros_like(U), V], -1).reshape(-1, 3)
    verts = np.vstack([top, bot])
    idx = np.arange(nu * nv).reshape(nu, nv)
    off = nu * nv
    f = []
    a, b, c, d = idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]
    f += [np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)]
    f += [np.stack([a + off, c + off, b + off], -1).reshape(-1, 3), np.stack([a + off, d + off, c + off], -1).reshape(-1, 3)]
    for e in (idx[0, :], idx[-1, :], idx[:, 0], idx[:, -1]):
        p, q = e[:-1], e[1:]
        f += [np.stack([p, q, q + off], -1), np.stack([p, q + off, p + off], -1)]
    tm = trimesh.Trimesh(verts, np.vstack(f), process=True)
    trimesh.repair.fix_normals(tm)
    assert tm.is_watertight, "relief panel not watertight"
    return M(m3d.Mesh(vert_properties=np.asarray(tm.vertices, np.float32), tri_verts=np.asarray(tm.faces, np.uint32)))


def panels():
    """Four panels filling the recess windows exactly (back face on the recess floor)."""
    out = []
    Lx, Ly = OL - 2 * BORDER, OW - 2 * BORDER
    # front (outward -Y): local +Y (thickness) -> -Y; panel back face at y = -OW/2 + RECESS
    p = heightfield(Lx, ZB, ZT)
    out.append(p.mirror([0, 1, 0]).translate([0, -OW / 2 + RECESS, 0]))
    out.append(heightfield(Lx, ZB, ZT).translate([0, OW / 2 - RECESS, 0]))
    q = heightfield(Ly, ZB, ZT)                        # u along local X -> rotate to run along Y
    out.append(q.rotate([0, 0, 90]).translate([-OL / 2 + RECESS, 0, 0]))   # local +Y -> -X
    out.append(q.rotate([0, 0, -90]).translate([OL / 2 - RECESS, 0, 0]))   # local +Y -> +X
    return union(out)


# ---------------- body ----------------
def body_frame():
    outline = rrect(OL, OW, R_OUT)
    b = chamfered_slab(outline, H, CHAMFER)
    b -= rrect(IL, IW, R_OUT - WALL).extrude(H).translate([0, 0, FLOOR])
    fill = []
    # dividers (full length) and pen cradle
    fill.append(box(xi0, xi1, y_syr1, y_pen0, 0, INNER_TOP))
    fill.append(box(xi0, xi1, y_pen1, y3, 0, INNER_TOP))
    fill.append(box(xi0, xi1, y_pen0 - 0.01, y_pen1 + 0.01, 0, PEN_ZC))
    # syringe trough end + spare cell (raised floor)
    fill.append(box(SYR_X1, SYR_X1 + DIV, yi0, y_syr1, 0, INNER_TOP))
    fill.append(box(SYR_X1, xi1, yi0, y_syr1, 0, 20.0))
    # back row: strip under the lip, needle cell floor, pad/needle divider, end divider, vial block
    fill.append(box(xi0, xi1, y3u, yi1, 0, INNER_TOP))
    fill.append(box(xi0, PAD_X1, y3, PAD_Y0 - DIV, 0, NEEDLE_FLOOR))
    fill.append(box(xi0, PAD_X1, PAD_Y0 - DIV, PAD_Y0, 0, INNER_TOP))
    fill.append(box(xi0, xi0 + PAD_X0, PAD_Y0, PAD_Y1, 0, INNER_TOP))
    fill.append(box(PAD_X1, xi1, y3, yi1, 0, INNER_TOP))
    fill += [cyl(x, y, 0, H, 2 * POST_R) for x, y in POSTS]
    b += union(fill) ^ rrect(IL + 1, IW + 1, R_OUT).extrude(H)   # posts trimmed to the outline
    # pen channel: half-round cradle + open above
    pen_x0, pen_x1 = xi0 + 0.5, xi0 + 0.5 + PEN_L + 2 * PEN_END
    yc = (y_pen0 + y_pen1) / 2
    ch = M.cylinder(pen_x1 - pen_x0, PEN_W / 2).rotate([0, 90, 0]).translate([pen_x0, yc, PEN_ZC])
    b -= ch + box(pen_x0, pen_x1, y_pen0, y_pen1, PEN_ZC, H + 1)
    # finger notch through the syringe/pen divider at the pen's middle
    xm = (pen_x0 + pen_x1) / 2
    b -= box(xm - 12, xm + 12, y_syr1 - 0.1, yc, PEN_ZC - 3, H + 1)
    # wells
    for x, y in WELLS10:
        b -= cyl(x, y, V10_Z0, H + 1, W10)
    for x, y in WELLS3:
        b -= cyl(x, y, V3_Z0, H + 1, W3)
    # magnet pockets
    for x, y in POSTS:
        b -= cyl(x, y, H - MAG_H, H + 1, MAG_D)
    # relief windows
    win = [box(-OL / 2 + BORDER, OL / 2 - BORDER, -OW / 2 - 1, -OW / 2 + RECESS, ZB, ZT),
           box(-OL / 2 + BORDER, OL / 2 - BORDER, OW / 2 - RECESS, OW / 2 + 1, ZB, ZT),
           box(-OL / 2 - 1, -OL / 2 + RECESS, -OW / 2 + BORDER, OW / 2 - BORDER, ZB, ZT),
           box(OL / 2 - RECESS, OL / 2 + 1, -OW / 2 + BORDER, OW / 2 - BORDER, ZB, ZT)]
    b -= union(win)
    return b


# ---------------- lid art ----------------
def logo_sections(width):
    """Vitae Lab logo (VL mark + wordmark, tagline dropped) traced from jamal/assets/vitae-logo.png.
    Returns (main, accent) CrossSections centred on the origin, `width` mm wide. main = VL + 'Vitae Lab',
    accent = helix."""
    im = np.array(Image.open(LOGO).convert("RGBA")).astype(float)
    a = im[..., 3] > 100
    teal = a & (im[..., 1] > im[..., 0] + 40)
    cream = a & ~teal
    cream[125:, 165:] = False                                   # tagline
    teal[125:, 165:] = False
    ys, xs = np.where(cream | teal)
    x0, x1, y0, y1 = xs.min() - 2, xs.max() + 3, ys.min() - 2, ys.max() + 3
    s = width / (x1 - x0)

    def trace(mask):
        sub = mask[y0:y1, x0:x1].astype(float)
        up = 4
        img = Image.fromarray((sub * 255).astype(np.uint8)).resize((sub.shape[1] * up, sub.shape[0] * up), Image.LANCZOS)
        arr = np.pad(np.array(img) / 255.0, 2)
        polys = []
        for c in measure.find_contours(arr, 0.5):
            c = measure.approximate_polygon(c, 0.6)
            if len(c) < 4:
                continue
            px = (c[:, 1] - 2) / up * s - width / 2
            py = -((c[:, 0] - 2) / up * s) + (y1 - y0) * s / 2
            polys.append(np.stack([px, py], 1))
        return CS(polys, m3d.FillRule.EvenOdd)

    return trace(cream), trace(teal), (y1 - y0) * s


def text_section(text, height, font, spacing):
    """Text as a CrossSection; capital height ~ `height`; letters spaced by `spacing` (mm, extra)."""
    fp = FontProperties(fname=font)
    polys, x = [], 0.0
    cap = TextPath((0, 0), "H", size=100, prop=fp).get_extents().height
    size = 100 * height / cap
    for ch in text:
        if ch == " ":
            x += size * 0.25 + spacing
            continue
        tp = TextPath((x, 0), ch, size=size, prop=fp)
        for p in tp.to_polygons():
            polys.append(np.asarray(p))
        x = tp.get_extents().x1 + spacing
    cs = CS(polys, m3d.FillRule.EvenOdd)
    (bx0, by0, bx1, by1) = cs.bounds()
    return cs.translate([-(bx0 + bx1) / 2, -(by0 + by1) / 2])


FONT = "/usr/share/fonts/truetype/freefont/FreeSerif.ttf"
NAME = "ROB"


def lid_art():
    """(art, accent) CrossSections on the lid top, in assembled (top view) orientation."""
    lw = 96.0                                           # logo width; its height follows (~30 mm)
    main, helix, lh = logo_sections(lw)
    ly = OW / 2 - 10.0 - lh / 2
    main, helix = main.translate([0, ly]), helix.translate([0, ly])
    name = text_section(" ".join(NAME), 22.0, FONT, 0.0).offset(0.08, m3d.JoinType.Round, 2.0, 16)
    nb0 = name.bounds()
    name_top = ly - lh / 2 - 8.0                        # 8 mm under the logo
    name = name.translate([0, name_top - nb0[3]])
    nb = name.bounds()
    ul = CS.square([nb[2] - nb[0] + 16, 1.0], center=True).translate([0, nb[1] - 4.5])
    return main + name, helix + ul


# ---------------- lid ----------------
def lid_parts():
    """Assembled pose (sits on the body rim). Returns dict of Manifolds: main, art, accent."""
    outline = rrect(OL, OW, R_OUT)
    shell = outline.extrude(LID_H - CHAMFER).translate([0, 0, H])
    topc = M.batch_hull([outline.extrude(0.01).translate([0, 0, H + LID_H - CHAMFER - 0.01]),
                         outline.offset(-CHAMFER, m3d.JoinType.Round, 2.0, 64).extrude(0.01).translate([0, 0, H + LID_H - 0.01])])
    lid = shell + topc
    lid -= rrect(IL, IW, R_OUT - WALL).extrude(LID_H - LID_TOP).translate([0, 0, H - 0.01])
    lid += union([cyl(x, y, H, CEIL + 0.01, 2 * POST_R) for x, y in POSTS]) ^ outline.extrude(LID_H).translate([0, 0, H])
    for x, y in POSTS:
        lid -= cyl(x, y, H - 1, H + MAG_H, MAG_D)
    # locating lip (art colour), cut clear of the body posts
    lo = rrect(IL - 2 * LIP_GAP, IW - 2 * LIP_GAP, R_OUT - WALL)
    li = rrect(IL - 2 * (LIP_GAP + LIP_T), IW - 2 * (LIP_GAP + LIP_T), max(R_OUT - WALL - LIP_T, 0.5))
    lip = (lo - li).extrude(LIP_D + 0.4).translate([0, 0, H - LIP_D])
    lip -= union([cyl(x, y, H - LIP_D - 1, H + 1, 2 * (POST_R + 0.4)) for x, y in POSTS])
    lid -= lip            # the lip overlaps the lid's inner face by 0.4: give that volume to the lip
    # seam pinstripe at the lid's bottom edge, 0.8 deep, 1.2 tall
    stripe = (outline - outline.offset(-0.8, m3d.JoinType.Round, 2.0, 64)).extrude(1.2).translate([0, 0, H])
    lid -= stripe
    art_cs, acc_cs = lid_art()
    zt = H + LID_H
    art = art_cs.extrude(ART_D).translate([0, 0, zt - ART_D]) ^ lid
    acc = (acc_cs - art_cs).extrude(ART_D).translate([0, 0, zt - ART_D]) ^ lid
    lid = lid - art - acc
    return {"main": lid, "art": art + lip + stripe, "accent": acc}


# ---------------- contents (for fit checks and renders) ----------------
def contents():
    yc = (y_pen0 + y_pen1) / 2
    pen_x0 = xi0 + 0.5 + PEN_END
    pen = M.cylinder(PEN_L, PEN_D / 2).rotate([0, 90, 0]).translate([pen_x0, yc, PEN_ZC + 0.1])
    syr = []
    for i in range(6):
        col, lay = i % SYRINGES_ACROSS, i // SYRINGES_ACROSS
        y = yi0 + 2.0 + SYR_FLANGE / 2 + col * SYR_PITCH
        z = FLOOR + 0.1 + 4.5 + lay * 8.8
        x0 = xi0 + 2.0 if (i % 2 == 0) else xi0 + 2.0 + 6.0
        bar = M.cylinder(SYRINGE_L - 6, 4.3).rotate([0, 90, 0]).translate([x0 + 3, y, z])
        fl = box(x0, x0 + 1.5, y - SYR_FLANGE / 2, y + SYR_FLANGE / 2, z - 1.0, z + 1.0) if col == 0 else \
            box(x0 + SYRINGE_L - 4.5, x0 + SYRINGE_L - 3, y - 4.3, y + 4.3, z - 4.3, z + 4.3)
        syr.append(bar)
    syr = union(syr)
    px0 = xi0 + PAD_X0 + 1.5
    pads = box(px0, px0 + PAD, PAD_Y0 + 0.75, PAD_Y0 + 0.75 + PADS * PAD_T, FLOOR + 0.05, FLOOR + 0.05 + PAD)
    v3 = union([cyl(x, y, V3_Z0 + 0.05, V3_Z0 + 0.05 + V3_H, V3_D) for x, y in WELLS3])
    v10 = union([cyl(x, y, V10_Z0 + 0.05, V10_Z0 + 0.05 + V10_H, V10_D) for x, y in WELLS10])
    return {"pen": pen, "syringes": syr, "pads": pads, "vials3": v3, "vials10": v10}


def to_tm(mf):
    mesh = mf.to_mesh()
    return trimesh.Trimesh(np.asarray(mesh.vert_properties)[:, :3], np.asarray(mesh.tri_verts), process=False)


def clean(mf):
    """Drop zero-volume slivers left by coincident faces and merge near-degenerate triangles."""
    keep = [p for p in mf.decompose() if p.volume() > 1.0]
    return union(keep).simplify(0.005) if keep else mf


def save(mf, path, strict=True):
    """Export STL; float32 rounding can collapse a few sliver triangles, so drop those after the round trip."""
    t = to_tm(mf)
    t.export(path)
    t = trimesh.load(path)
    t.update_faces(t.nondegenerate_faces(height=1e-6))
    t.remove_unreferenced_vertices()
    t.merge_vertices()
    assert t.is_watertight or not strict, f"{path.name} not watertight"
    t.export(path)


def plate_pose_lid(mf):
    """Lid top face down on the bed, placed in front of the body (-Y)."""
    return mf.rotate([180, 0, 0]).translate([0, -(OW + 15.0), H + LID_H])


def build():
    out, plate = HERE / "parts", HERE / "plate"
    out.mkdir(exist_ok=True)
    plate.mkdir(exist_ok=True)
    frame = body_frame()
    pan = panels()
    lid = lid_parts()
    # two-colour body option: outer shell (walls + floor) and the inner tray (dividers, cradle, vial block, posts)
    inner = rrect(IL, IW, R_OUT - WALL).extrude(H + 1).translate([0, 0, FLOOR])
    parts = {"body-frame": frame, "body-shell": frame - inner, "body-tray": frame ^ inner, "body-panels": pan,
             "lid-main": lid["main"], "lid-art": lid["art"], "lid-accent": lid["accent"]}
    parts = {k: clean(v) for k, v in parts.items()}
    for k, v in parts.items():
        assert not v.is_empty(), k
        save(v, out / f"{k}.stl")
        pv = plate_pose_lid(v) if k.startswith("lid") else v
        save(pv, plate / f"{k}.stl")
    for k, v in contents().items():
        save(v, out / f"content-{k}.stl", strict=False)
    return parts


if __name__ == "__main__":
    parts = build()
    print(f"outside {OL:.1f} x {OW:.1f} x {H:.0f} body, {H + LID_H:.0f} closed")
    print(f"interior {IL:.1f} x {IW:.1f}; rows: syringes {SYR_W:.1f}, pen {PEN_W:.1f}, back {ROW3:.1f}")
    print(f"wells 10 mL {WELLS10}, 3 mL {WELLS3}")
    for k, v in parts.items():
        print(f"{k:12s} vol {v.volume() / 1000:7.1f} cm3  genus {v.genus()}  pieces {len(v.decompose())}")
