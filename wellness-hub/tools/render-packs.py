#!/usr/bin/env python3
"""Ray-traces the empty packs a compound comes in: glass vial, amber bottle, tub and pump bottle.

  python3 render-packs.py OUT_DIR [kind-tone,...] [--px 420] [--samples 96]

Labels are left blank; the app prints the compound's name on them. Needs Blender's Python module (pip install bpy).
"""
import math, os, sys
import bpy, bmesh
from mathutils import Vector
A = [x for x in sys.argv[1:] if not x.startswith('--')]
def opt(n, d): return type(d)(sys.argv[sys.argv.index(n) + 1]) if n in sys.argv else d
vals = {sys.argv[sys.argv.index(n) + 1] for n in ('--px', '--samples') if n in sys.argv}; A = [x for x in A if x not in vals]
OUT = A[0]; PX = opt('--px', 420); SPP = opt('--samples', 96); os.makedirs(OUT, exist_ok=True)
TONE = {'test': '#2347D9', 'dht': '#FFC21A', 'nor19': '#D4145A', 'sarm': '#17B8A6', 'anc': '#9C88F2', 'peptides': '#6CC3FF', 'supplements': '#A6CF35', 'medications': '#FF8A5B', 'derm': '#FF9CC4', 'ink': '#1B1547'}
ALL = [f'{k}-{t}' for k, ts in {'vial': ['test', 'dht', 'nor19', 'anc', 'peptides', 'sarm', 'ink'], 'bottle': ['test', 'dht', 'nor19', 'sarm', 'anc', 'medications', 'ink'], 'jar': ['supplements', 'ink'], 'pump': ['dht', 'test', 'derm', 'ink']}.items() for t in ts]
IDS = A[1].split(',') if len(A) > 1 else ALL
def lin(h): return tuple(((int(h[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i+2], 16) > 10 else int(h[i:i+2], 16) / 255 / 12.92 for i in (1, 3, 5)) + (1,)
def mat(name, col='#FFFFFF', rough=.4, metal=0., coat=0., trans=0., ior=1.45, sss=0., spec=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; I = b.inputs
    I['Base Color'].default_value = lin(col); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal; I['Coat Weight'].default_value = coat; I['Transmission Weight'].default_value = trans; I['IOR'].default_value = ior; I['Specular IOR Level'].default_value = spec
    if sss: I['Subsurface Weight'].default_value = sss; I['Subsurface Radius'].default_value = (.3, .3, .3)
    if trans:  # let light through to what is inside
        t = m.node_tree; N = t.nodes.new; L = t.links.new; mix, tr, lp, out = N('ShaderNodeMixShader'), N('ShaderNodeBsdfTransparent'), N('ShaderNodeLightPath'), t.nodes['Material Output']
        tr.inputs[0].default_value = tuple(.35 + .6 * v for v in lin(col)[:3]) + (1,); L(lp.outputs['Is Shadow Ray'], mix.inputs[0]); L(b.outputs[0], mix.inputs[1]); L(tr.outputs[0], mix.inputs[2]); L(mix.outputs[0], out.inputs[0])
    return m
def soften(pts, r, n=6):
    """Rounds every corner of a profile. A point is (radius, height[, corner radius])."""
    out = []
    for i, p in enumerate(pts):
        c = p[2] if len(p) > 2 else r; v = Vector(p[:2])
        if i in (0, len(pts) - 1) or c == 0: out.append(tuple(v)); continue
        a, b = Vector(pts[i-1][:2]) - v, Vector(pts[i+1][:2]) - v; c = min(c, a.length * .49, b.length * .49); s, e = v + a.normalized() * c, v + b.normalized() * c
        for k in range(n + 1): t = k / n; out.append(tuple(s * (1-t) ** 2 + v * 2 * t * (1-t) + e * t * t))
    return out
def lathe(name, pts, material, r=.04, seg=128, ridges=0, depth=.0, arc=None):
    pts = soften(pts, r); bm = bmesh.new(); rows = []; n = seg if not arc else seg + 1
    for rad, z in pts:
        ring = []
        for k in range(n):
            t = 2 * math.pi * k / seg if not arc else arc[0] + (arc[1] - arc[0]) * k / seg
            q = rad + (depth * (.5 + .5 * math.cos(t * ridges)) if ridges and rad > .2 else 0); ring.append(bm.verts.new((q * math.cos(t), q * math.sin(t), z)))
        rows.append(ring)
    for a, b in zip(rows, rows[1:]):
        for k in range(seg if arc else n): bm.faces.new((a[k], a[(k+1) % n], b[(k+1) % n], b[k]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces: f.smooth = True
    me = bpy.data.meshes.new(name); bm.to_mesh(me); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(material); return o
def box(name, loc, dim, material, bevel=.05):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.scale = dim; bpy.ops.object.transform_apply(scale=True); m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 5; o.data.materials.append(material); [setattr(f, 'use_smooth', True) for f in o.data.polygons]; return o

LABELS = {}
def vial(c):
    glass, metal, cap = mat('glass', '#F4F8FF', 0, trans=1, ior=1.47), mat('alu', '#D9DBE2', .28, metal=1), mat('cap', c, .32, coat=.5)
    lathe('glass', [(0, 0, 0), (.98, 0, .1), (1, .08, .08), (1, 2.35, .3), (.52, 2.86, .22), (.5, 3.12, .05), (.63, 3.16, .04), (.63, 3.42, .04), (.36, 3.42, 0), (.36, 2.86, .2), (.9, 2.3, .3), (.9, .16, .14), (0, .2, 0)], glass, .05)
    lathe('fluid', [(0, .21, 0), (.89, .17, .12), (.895, 1.98, 0), (.86, 1.955, 0), (0, 1.94, 0)], mat('fluid', '#FFF1CF', 0, trans=1, ior=1.34), .02)
    lathe('stopper', [(0, 2.9, 0), (.35, 2.9, .03), (.35, 3.43, 0), (.6, 3.43, .03), (.6, 3.58, .03), (0, 3.58, 0)], mat('rubber', '#5E6068', .7), .02)
    lathe('crimp', [(.5, 3.1, 0), (.655, 3.12, .03), (.665, 3.6, .05), (.4, 3.62, 0)], metal, .03)
    lathe('cap', [(0, 3.61, 0), (.7, 3.61, .03), (.715, 3.84, .07), (.6, 3.86, .04), (0, 3.85, 0)], cap, .05); return 1.004, .42, 1.92, 3.9
def bottle(c):
    amber, cap = mat('amber', '#E08A2C', .02, trans=1, ior=1.5), mat('cap', c, .38, coat=.25)
    lathe('glass', [(0, 0, 0), (1.03, 0, .14), (1.06, .1, .1), (1.06, 2.5, .34), (.74, 2.92, .2), (.74, 3.2, 0), (.64, 3.2, 0), (.64, 2.88, .2), (.97, 2.45, .3), (.97, .14, .12), (0, .14, 0)], amber, .05)
    import random; random.seed(3); pill = mat('pill', '#F7F3EA', .45, sss=.1)   # tablets inside
    for n in range(70):
        a, r = random.uniform(0, 6.28), .72 * math.sqrt(random.random()); bpy.ops.mesh.primitive_cylinder_add(radius=.2, depth=.11, location=(r*math.cos(a), r*math.sin(a), .3 + 1.75 * n / 70), rotation=(random.uniform(-1.2, 1.2), random.uniform(-1.2, 1.2), 0)); o = bpy.context.object; o.data.materials.append(pill); m = o.modifiers.new('b', 'BEVEL'); m.width = .035; m.segments = 3
    lathe('cap', [(0, 3.86, 0), (.84, 3.86, .1), (.87, 3.74, .05), (.87, 3.0, .04), (.8, 3.0, 0)], cap, .05, seg=480, ridges=60, depth=.024); return 1.064, .42, 1.98, 3.9
def jar(c):
    body, cap = mat('tub', '#F3F2F6', .34, coat=.35, sss=.08), mat('cap', c, .4, coat=.2)
    lathe('tub', [(0, 0, 0), (1.38, 0, .16), (1.44, .1, .12), (1.44, 2.02, .26), (1.26, 2.26, .1), (1.26, 2.5, 0), (0, 2.5, 0)], body, .05)
    lathe('cap', [(0, 3.02, 0), (1.36, 3.02, .13), (1.4, 2.88, .06), (1.4, 2.34, .03), (1.3, 2.34, 0)], cap, .05, seg=480, ridges=80, depth=.024); return 1.444, .36, 1.74, 3.06
def pump(c):
    body, cap, tube = mat('body', '#F1F0F5', .3, coat=.5, sss=.08), mat('cap', c, .28, coat=.5), mat('stem', '#E8E8EE', .3)
    lathe('body', [(0, 0, 0), (.9, 0, .16), (.95, .1, .1), (.95, 2.5, .36), (.5, 2.78, .1), (.5, 2.86, 0), (0, 2.86, 0)], body, .05)
    lathe('collar', [(0, 2.82, 0), (.56, 2.82, .03), (.56, 3.16, .05), (.3, 3.2, .04), (0, 3.2, 0)], cap, .04, seg=360, ridges=44, depth=.018)
    lathe('stem', [(.14, 3.1, 0), (.14, 3.46, 0), (0, 3.46, 0)], tube, .01)
    lathe('head', [(0, 3.42, 0), (.33, 3.42, .05), (.35, 3.76, .1), (0, 3.8, 0)], cap, .05); box('nozzle', (-.48, 0, 3.66), (.86, .22, .17), cap, .07); box('tip', (-.86, 0, 3.58), (.12, .18, .2), cap, .05); return .954, .42, 2.02, 3.86

def render(id_):
    kind, tone = id_.split('-'); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    rad, z0, z1, top = {'vial': vial, 'bottle': bottle, 'jar': jar, 'pump': pump}[kind](TONE[tone])
    front = -math.pi / 2; span = 1.42                       # paper label, wrapped round the front
    paper = mat('paper', '#FDFCFA', .62, spec=.25); lab = lathe('label', [(rad, z0, 0), (rad, z1, 0)], paper, 0, arc=(front - span, front + span)); so = lab.modifiers.new('s', 'SOLIDIFY'); so.thickness = .012; so.offset = 1
    lathe('band', [(rad + .013, z1 - .2, 0), (rad + .013, z1, 0)], mat('band', TONE[tone], .5), 0, arc=(front - span, front + span))
    H = 4.36; W = 3.4
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 135; cam.data.sensor_width = 36; d = H * 135 / 36 / 1.0
    cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36; cam.location = (0, -d, 2.5); cam.rotation_euler = (Vector((0, 0, 1.95)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.mesh.primitive_plane_add(size=60); fl = bpy.context.object; fl.is_shadow_catcher = True; fl.data.materials.append(mat('floor', '#F2F1F8', .5))
    def area(loc, sx, sy, power, at=(0, 0, 1.9)):
        l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy = sx, sy, power; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler(); return o
    area((-4.6, -4.4, 4.2), 1.5, 5, 215); area((5, -2.2, 3), .9, 5.5, 85); area((0, -1, 8), 5, 4, 80); area((0, 6.5, 2.4), 7, 5, 170)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.93, .94, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .3
    # dark cards at the edges give clear glass its outline
    if kind in ('vial', 'bottle'):
        for s in (-1, 1): c = box('card', (s * 3.1, 1.2, 2), (.05, 2.2, 6), mat('card', '#14131C', .9), .01); c.visible_camera = False; c.visible_shadow = False; c.visible_diffuse = False
    sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.samples = SPP; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 16; cy.transmission_bounces = 14; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.caustics_refractive = False; cy.caustics_reflective = False
    sc.render.film_transparent = True; cy.film_transparent_glass = True; cy.film_transparent_roughness = .1; sc.render.resolution_x = PX; sc.render.resolution_y = round(PX * H / W); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Standard'
    from bpy_extras.object_utils import world_to_camera_view as see
    bpy.context.view_layer.update(); a, b = see(sc, cam, Vector((-rad * .78, -rad * .62, z1 - .2))), see(sc, cam, Vector((rad * .78, -rad * .62, z0))); LABELS[kind] = [round(v * 100, 2) for v in (a.x, 1 - a.y, b.x - a.x, a.y - b.y)]
    base = see(sc, cam, Vector((0, -rad, 0))); LABELS[kind].append(round(100 * base.y, 2))
    sc.render.filepath = os.path.join(OUT, id_ + '.png'); bpy.ops.render.render(write_still=True); print('DONE', id_, LABELS[kind], flush=True)

if __name__ == '__main__':
    for i in IDS: render(i)
