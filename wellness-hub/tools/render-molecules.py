#!/usr/bin/env python3
"""Ray-traces every compound as a studio photo of a physical model. Needs Blender's Python module (pip install bpy).

  python3 render-molecules.py molecules3d.json OUT_DIR [ids,comma,separated] [--px 1200] [--samples 96]

White or graphite carbon, red oxygen, blue nitrogen. Parts testosterone does not have are in the
edit colour; the methyl a 19-nor steroid is missing is clear glass. Backgrounds are transparent.
"""
import json, math, sys, os
import bpy
from mathutils import Vector, Matrix
A = [x for x in sys.argv[1:] if not x.startswith('--')]
def opt(n, d): return type(d)(sys.argv[sys.argv.index(n) + 1]) if n in sys.argv else d
vals = {sys.argv[sys.argv.index(n) + 1] for n in ('--px', '--samples', '--spin') if n in sys.argv}; A = [x for x in A if x not in vals]
DATA = json.load(open(A[0])); DATA.update({f'hero-{k}': DATA[k] for k in ('dht', 'nandrolone')});  # white carbon, for the blue hero
def beads(chains, per):
    """Chain hormones are too big for a ball-and-stick model: one bead per amino acid, second chain in the accent colour."""
    atoms, bonds, row = [], [], 0
    for c, n in enumerate(chains):
        first = len(atoms)
        for k in range(n):
            q, col = divmod(k, per); col = per - 1 - col if q % 2 else col; atoms.append(['C', col * .86, -(row + q) * .98, .16 * math.sin(k * .9), c])
            if len(atoms) - 1 > first: bonds.append([len(atoms) - 2, len(atoms) - 1, 1, c])
        row += math.ceil(n / per) + .55
    return {'atoms': atoms, 'bonds': bonds, 'ghost': None, 'steroid': False}
DATA['hcg'] = beads((92, 145), 23); DATA['hmg'] = beads((203, 213), 29)     # alpha + beta; FSH + LH
OUT = A[1]; IDS = A[2].split(',') if len(A) > 2 else list(DATA); PX = opt('--px', 1200); SPP = opt('--samples', 96); os.makedirs(OUT, exist_ok=True)

FAMILY = {'testosterone': 'test', 'methyltestosterone': 'test', 'hero-dht': 'test', 'hero-nandrolone': 'test', 'boldenone': 'test', 'methandrostenolone': 'test', 'fluoxymesterone': 'test',
          'drostanolone': 'dht', 'methenolone': 'dht', 'oxandrolone': 'dht', 'stanozolol': 'dht', 'oxymetholone': 'dht', 'dht': 'dht',
          'nandrolone': 'nor19', 'trenbolone': 'nor19', 'rad-140': 'sarm', 'lgd-4033': 'sarm', 'anastrozole': 'anc', 'enclomiphene': 'anc', 'gonadorelin': 'anc', 'hcg': 'anc', 'hmg': 'anc',
          'finasteride': 'med', 'tadalafil': 'med', 'minoxidil': 'derm'}
BG = {'test': '#2347D9', 'dht': '#FFC21A', 'nor19': '#D4145A', 'sarm': '#17B8A6', 'anc': '#B9ACF7', 'med': '#FF9E75', 'derm': '#FFB6D2', 'sup': '#B9DC54'}
TILT = tuple(map(float, os.environ.get('TILT', '36,20,-11').split(',')))
LIGHT = {'test', 'nor19'}           # families whose carbon is white; the rest are graphite
def lin(h): return tuple(((int(h[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i+2], 16) > 10 else int(h[i:i+2], 16) / 255 / 12.92 for i in (1, 3, 5)) + (1,)

def material(name, hexc, rough=.16, coat=1., sss=0., glow=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; c = lin(hexc)
    b.inputs['Base Color'].default_value = c; b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .04
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.12, .1, .09)
    if glow: b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = glow
    return m
def bubble(hexc):
    """The methyl that is not there: see-through, with a bright rim."""
    m = bpy.data.materials.new('bubble'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new
    o, mix, tr, gl, em, add, lw, ramp = N('ShaderNodeOutputMaterial'), N('ShaderNodeMixShader'), N('ShaderNodeBsdfTransparent'), N('ShaderNodeBsdfGlossy'), N('ShaderNodeEmission'), N('ShaderNodeAddShader'), N('ShaderNodeLayerWeight'), N('ShaderNodeMath')
    gl.inputs['Roughness'].default_value = .05; em.inputs['Color'].default_value = lin(hexc); em.inputs['Strength'].default_value = 1.25; lw.inputs['Blend'].default_value = .5; ramp.operation = 'POWER'; ramp.inputs[1].default_value = 1.15; L = t.links.new
    L(lw.outputs['Facing'], ramp.inputs[0]); L(ramp.outputs[0], mix.inputs[0]); L(tr.outputs[0], mix.inputs[1]); L(gl.outputs[0], add.inputs[0]); L(em.outputs[0], add.inputs[1]); L(add.outputs[0], mix.inputs[2]); L(mix.outputs[0], o.inputs[0]); return m

def build(k):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; d = DATA[k]; fam = FAMILY.get(k, 'sup'); white = fam in LIGHT
    edit = '#FFC21A' if white else '#1F46E8'
    M = {'C': material('C', '#F4F2F8', .2, 1, .25) if white else material('C', '#17161C', .22, 1), 'O': material('O', '#E3170F' if fam != 'nor19' else '#FF5A3C', .14), 'N': material('N', '#2B5BFF' if fam != 'dht' else '#7B2FE0', .14),
         'H': material('H', '#FFFFFF', .2, 1, .2), 'F': material('F', '#9BE564', .14), 'Cl': material('Cl', '#1FA64A', .14), 'S': material('S', '#FFD21F', .14),
         'edit': material('edit', edit, .14, 1, 0, .4 if white else .12), 'glass': bubble(edit)}
    R = {'C': .33, 'H': .21, 'O': .4, 'N': .39, 'F': .35, 'Cl': .46, 'S': .48}
    P = [Vector((x, y, z)) for _, x, y, z, _ in d['atoms']]; heavy = [p for a, p in zip(d['atoms'], P) if a[0] != 'H']
    root = bpy.data.objects.new('root', None); sc.collection.objects.link(root)
    ball = bpy.data.meshes.new('ball'); import bmesh
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=40, radius=1); [setattr(f, 'smooth', True) for f in bm.faces]; bm.to_mesh(ball)
    rod = bpy.data.meshes.new('rod'); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=40, radius1=1, radius2=1, depth=1); [setattr(f, 'smooth', len(f.verts) == 4) for f in bm.faces]; bm.to_mesh(rod)
    def add(mesh, mat, mw):
        o = bpy.data.objects.new('o', mesh); sc.collection.objects.link(o); o.parent = root; o.matrix_local = mw
        if not o.data.materials: o.data.materials.append(M['C'])
        o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = mat; return o
    def stick(p, q, r, mat):
        v = q - p; add(rod, mat, Matrix.Translation((p + q) / 2) @ v.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((r, r, v.length, 1)))
    def dot(p, r, mat): add(ball, mat, Matrix.Translation(p) @ Matrix.Diagonal((r, r, r, 1)))
    nb = {i: [] for i in range(len(P))}
    for i, j, *_ in d['bonds']: nb[i].append(j); nb[j].append(i)
    for (e, *_, new), p in zip(d['atoms'], P): dot(p, R[e] * (1.12 if new and e == 'C' else 1), M['edit'] if new and e == 'C' else M[e])
    for i, j, order, new in d['bonds']:
        mat = M['edit'] if new else M['C']; r = .135 if not new else .17
        if order == 1: stick(P[i], P[j], r, mat); continue
        axis = (P[j] - P[i]).normalized(); other = next((P[n] - P[i] for n in nb[i] if n != j), None) or next((P[n] - P[j] for n in nb[j] if n != i), Vector((0, 0, 1)))
        side = (other - other.project(axis)).normalized(); gap = .19 if order == 2 else .25; rr = r * (.74 if order == 2 else .6)
        for s in ((-1, 1) if order == 2 else (-1, 0, 1)): stick(P[i] + side * gap * s, P[j] + side * gap * s, rr, mat)
    if d['ghost']:
        a, q = d['ghost']; q = Vector(q); dot(q, R['C'] * 1.15, M['glass']); stick(P[a], q, .15, M['glass'])
    # Steroids share one framing so their rings line up from picture to picture.
    root.rotation_euler = (math.radians(TILT[0]), math.radians(TILT[1]), math.radians(TILT[2])) if d['steroid'] else (math.radians(-16), math.radians(12), 0)
    bpy.context.view_layer.update(); W = [root.matrix_world @ p for p in heavy]
    if d['steroid']: cx, cy, width = -.55, .1, 13.9
    else:
        xs, ys = [p.x for p in W], [p.y for p in W]; cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2; width = max(max(xs) - min(xs) + 1.9, (max(ys) - min(ys) + 1.7) / .6, 10.4)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 90; cam.data.sensor_width = 36; dist = width * 90 / 36
    cam.location = (cx, cy, dist); cam.data.dof.use_dof = True; cam.data.dof.focus_distance = dist - 1.0; cam.data.dof.aperture_fstop = .32 * 13.6 / width
    zmin = min(p.z for p in W)
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, zmin - 2.4)); wall = bpy.context.object; wall.is_shadow_catcher = True
    m = bpy.data.materials.new('wall'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = lin(BG[fam]); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9; wall.data.materials.append(m)
    def area(loc, size, power, col=(1, 1, 1), sy=None):
        l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size = size; l.size_y = sy or size; l.energy = power; l.color = col; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o)
        o.location = Vector(loc) * width / 13.6 + Vector((cx, cy, 0)); o.rotation_euler = (Vector((cx, cy, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler(); return o
    area((-9, 11, 13), 5, 3400, sy=7); area((13, 3, 7), 3, 1100, sy=11); area((2, -13, 8), 10, 260)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; c = lin(BG[fam]); bg.inputs[0].default_value = tuple(.45 + .55 * v for v in c[:3]) + (1,); bg.inputs[1].default_value = .34
    sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.cycles.max_bounces = 8; sc.cycles.transmission_bounces = 8; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = .02
    sc.render.film_transparent = True; sc.cycles.film_transparent_glass = True; sc.render.resolution_x = PX; sc.render.resolution_y = round(PX * .6); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    return sc, root, cam

if __name__ == '__main__':
    from bpy_extras.object_utils import world_to_camera_view
    spots = {}
    for k in IDS:
        sc, root, cam = build(k); bpy.context.view_layer.update(); d = DATA[k]
        see = lambda p: [round(v, 4) for v in (lambda q: (q.x, 1 - q.y))(world_to_camera_view(sc, cam, root.matrix_world @ Vector(p)))]
        mids = [[(d['atoms'][i][n] + d['atoms'][j][n]) / 2 for n in (1, 2, 3)] for i, j, _, new in d['bonds'] if new]
        spots[k] = {'atoms': [see(a[1:4]) for a in d['atoms']], 'edits': [see(m) for m in mids], 'ghost': see(d['ghost'][1]) if d['ghost'] else None}
        sc.render.filepath = os.path.join(OUT, k + '.png'); bpy.ops.render.render(write_still=True); print('DONE', k, flush=True)
    json.dump(spots, open(os.path.join(OUT, 'spots.json'), 'w'))
