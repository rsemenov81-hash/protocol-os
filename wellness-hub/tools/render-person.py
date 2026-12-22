#!/usr/bin/env python3
"""Ray-traces the man on the side-effects map. The person does not exist: he is built from MakeHuman's mesh.

  npm pack makehuman-data && tar xzf makehuman-data-*.tgz
  python3 render-person.py package/ OUT.png [--px 900] [--samples 160]

Also prints where each part of the body lands in the picture, for the tap areas in visuals.js.
Needs Blender's Python module (pip install bpy). MakeHuman's data stays out of this repository; only the picture is kept.
"""
import json, math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector
A = [x for x in sys.argv[1:] if not x.startswith('--')]
def opt(n, d): return type(d)(sys.argv[sys.argv.index(n) + 1]) if n in sys.argv else d
ROOT, OUT = A[0], A[1]; PX = opt('--px', 900); SPP = opt('--samples', 160); D = os.path.join(ROOT, 'public/data')
BUILD = {  # morphs and how strongly each is applied
  'macrodetails/caucasian-male-young': .72, 'macrodetails/african-male-young': .28, 'macrodetails/universal-male-young-maxmuscle-averageweight': .95, 'macrodetails/universal-male-young-averagemuscle-averageweight': .05,
  'torso/torso-vshape-more': .5, 'torso/torso-muscle-pectoral-incr': .5, 'torso/torso-muscle-dorsi-incr': .6, 'stomach/stomach-tone-incr': .6,
  **{f'armslegs/{s}-{part}-muscle-incr': w for s in 'lr' for part, w in (('upperleg', .55), ('lowerleg', .5), ('upperarm', .4), ('lowerarm', .3), ('upperarm-shoulder', .5))}, 'head/head-oval': .25}
RACE = {'macrodetails/caucasian-male-young', 'macrodetails/african-male-young'}

def faces(d):
    f = d['faces']; i = 0; out = []
    while i < len(f):
        t = f[i]; i += 1; n = 4 if t & 1 else 3; v = f[i:i+n]; i += n; m = None; uv = None
        if t & 2: m = f[i]; i += 1
        if t & 4: i += 1
        if t & 8: uv = f[i:i+n]; i += n
        if t & 16: i += 1
        if t & 32: i += n
        if t & 64: i += 1
        if t & 128: i += n
        out.append((v, uv, m))
    return out
base = json.load(open(f'{D}/models/human_full_size.json')); V = np.array(base['vertices'], float).reshape(-1, 3); NV = len(V)
index = json.load(open(f'{ROOT}/src/json/targets/target-list.json'))['targets']; paths = sorted(index); bank = np.memmap(f'{D}/targets/targets.bin', dtype='<i2', mode='r').reshape(len(paths), NV, 3)
for name, w in BUILD.items():
    p = f'data/targets/{name}.target'
    if p not in index: print('no morph', name); continue
    V = V + bank[paths.index(p)] * 1e-3 * w

# ---- lower the arms: rotate each arm about its shoulder, blending by the mesh's own bone weights
bones = base['bones']; names = [b['name'] for b in bones]; parent = [b['parent'] for b in bones]
SI = np.array(base['skinIndices']).reshape(NV, -1); SW = np.array(base['skinWeights'], float).reshape(NV, -1); SW = SW / np.maximum(SW.sum(1, keepdims=True), 1e-9)
joints = base['metadata']['joint_pos_idxs']; joint = lambda n: V[joints[n]].mean(0)
def under(root):
    r = names.index(root); s = {r}
    for i, p in enumerate(parent):
        q = i
        while q != -1 and q is not None and q >= 0:
            if q == r: s.add(i); break
            q = parent[q]
    return s
def turn(root, axis, deg, about=None):
    global V
    s = under(root); w = (np.isin(SI, list(s)) * SW).sum(1); c = joint((about or root) + '____head'); a = math.radians(deg); axis = axis or (lambda d: d / np.linalg.norm(d))(joint(root + '____tail') - c); x, y, z = axis; K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); R = np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
    V = V * (1 - w[:, None]) + ((V - c) @ R.T + c) * w[:, None]
TWIST = float(os.environ.get('TWIST', 22))
for side, s in (('L', 1), ('R', -1)):
    turn(f'shoulder01.{side}', (0, 0, 1), -6 * s); turn(f'upperarm01.{side}', (0, 0, 1), -29 * s); turn(f'lowerarm01.{side}', (0, 0, 1), -9 * s); turn(f'lowerarm02.{side}', None, TWIST * s); turn(f'wrist.{side}', None, TWIST * .6 * s); turn(f'upperleg01.{side}', (0, 0, 1), -5.5 * s); turn(f'foot.{side}', (0, 0, 1), 4 * s)

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
up = lambda p: (p[0], -p[2], p[1])      # MakeHuman is y-up
def mesh(name, verts, fs, uvs, material, sub=0):
    used = sorted({i for f, _ in fs for i in f}); idx = {v: i for i, v in enumerate(used)}
    me = bpy.data.meshes.new(name); me.from_pydata([up(verts[i]) for i in used], [], [[idx[i] for i in f] for f, _ in fs])
    if uvs:
        lay = me.uv_layers.new(); k = 0
        for f, uv in fs:
            for j in uv: lay.data[k].uv = (uvs[2*j], uvs[2*j+1]); k += 1
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(material)
    if sub: m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = sub
    return o
def tex(m, path, color=True):
    t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.abspath(path)); t.interpolation = 'Cubic'
    if not color: t.image.colorspace_settings.name = 'Non-Color'
    return t
def principled(name, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    for a, v in k.items(): b.inputs[a.replace('_', ' ')].default_value = v
    return m, b

# ---- skin: scanned colour, softened, with pores, veins of colour and wet highlights added
skin, b = principled('skin', Roughness=.46, Subsurface_Weight=.16, Subsurface_Scale=.09, Subsurface_Radius=(1, .32, .16), Specular_IOR_Level=.5, Coat_Weight=.12, Coat_Roughness=.32)
N, L = skin.node_tree.nodes.new, skin.node_tree.links.new
t = tex(skin, f'{D}/skins/young_caucasian_male/textures/young_lightskinned_male_diffuse.png'); t2 = tex(skin, f'{D}/skins/young_african_male/textures/young_darkskinned_male_diffuse.png')
mix = N('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['Factor'].default_value = .24; L(t.outputs[0], mix.inputs['A']); L(t2.outputs[0], mix.inputs['B'])
co = N('ShaderNodeTexCoord'); n1 = N('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 5; n1.inputs['Detail'].default_value = 8; L(co.outputs['Object'], n1.inputs['Vector'])
hue = N('ShaderNodeMix'); hue.data_type = 'RGBA'; hue.blend_type = 'MULTIPLY'; hue.inputs['Factor'].default_value = .35; rmp = N('ShaderNodeValToRGB'); rmp.color_ramp.elements[0].color = (.86, .66, .6, 1); rmp.color_ramp.elements[1].color = (1, 1, 1, 1); rmp.color_ramp.elements[0].position = .3; rmp.color_ramp.elements[1].position = .62
L(n1.outputs['Fac'], rmp.inputs[0]); L(mix.outputs['Result'], hue.inputs['A']); L(rmp.outputs[0], hue.inputs['B']); L(hue.outputs['Result'], b.inputs['Base Color'])
v = N('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 95; L(co.outputs['Object'], v.inputs['Vector']); n2 = N('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 28; n2.inputs['Detail'].default_value = 10; L(co.outputs['Object'], n2.inputs['Vector'])
bp = N('ShaderNodeBump'); bp.inputs['Strength'].default_value = .16; bp.inputs['Distance'].default_value = .012; L(v.outputs['Distance'], bp.inputs['Height']); bp2 = N('ShaderNodeBump'); bp2.inputs['Strength'].default_value = .22; bp2.inputs['Distance'].default_value = .03; L(n2.outputs['Fac'], bp2.inputs['Height']); L(bp.outputs[0], bp2.inputs['Normal']); L(bp2.outputs[0], b.inputs['Normal'])

mats = [m['DbgName'] for m in base['materials']]; F = faces(base); UV = base['uvs'][0]
body = [(f, uv) for f, uv, m in F if mats[m] == 'body']; man = mesh('body', V, body, UV, skin, 2)

# ---- training shorts, cut from MakeHuman's clothing guide surface
cloth, cb = principled('cloth', Base_Color=(.011, .008, .055, 1), Roughness=.72, Sheen_Weight=.35, Sheen_Roughness=.4)
N, L = cloth.node_tree.nodes.new, cloth.node_tree.links.new; co = N('ShaderNodeTexCoord'); w = N('ShaderNodeTexNoise'); w.inputs['Scale'].default_value = 90; w.inputs['Detail'].default_value = 3; bmpc = N('ShaderNodeBump'); bmpc.inputs['Strength'].default_value = .3; bmpc.inputs['Distance'].default_value = .01; L(co.outputs['Object'], w.inputs['Vector']); L(w.outputs[0], bmpc.inputs['Height']); L(bmpc.outputs[0], cb.inputs['Normal'])
hip, knee = joint('upperleg01.L____head')[1], joint('lowerleg01.L____head')[1]; top = hip + (joint('spine03____head')[1] - hip) * .62; low = hip - (hip - knee) * .56
arm = (np.isin(SI, list(under('shoulder01.L') | under('shoulder01.R'))) * SW).sum(1)
tights = [(f, uv) for f, uv, m in F if mats[m] == 'helper-tights' and low < np.mean([V[i][1] for i in f]) < top and max(arm[i] for i in f) < .5]
S = V.copy(); axisx = abs(joint('upperleg01.L____head')[0])   # hang the cloth off the body, looser towards the hem
for i in {i for f, _ in tights for i in f}:
    x, y, z = V[i]; k = min(1, max(0, (top - y) / (top - low))); leg = joint('upperleg01.L____head' if x > 0 else 'upperleg01.R____head'); knee_ = joint('lowerleg01.L____head' if x > 0 else 'lowerleg01.R____head'); q = min(1, max(0, (leg[1] - y) / (leg[1] - knee_[1]))); cx, cz = leg[0] + (knee_[0] - leg[0]) * q, leg[2] + (knee_[2] - leg[2]) * q
    dv = np.array([x - cx * min(1, k * 1.6), 0, z - cz]); dv /= max(np.linalg.norm(dv), 1e-6); S[i] = V[i] + dv * (.05 + .2 * k ** 1.5)
sh = mesh('shorts', S, tights, None, cloth, 0)
m = sh.modifiers.new('sm', 'LAPLACIANSMOOTH'); m.iterations = 2; m.lambda_factor = .6; m.lambda_border = .6
m = sh.modifiers.new('sub', 'SUBSURF'); m.levels = m.render_levels = 3
t_ = bpy.data.textures.new('fold', 'CLOUDS'); t_.noise_scale = .8; t_.noise_depth = 1; emp = bpy.data.objects.new('foldspace', None); emp.scale = (.9, .9, 3.6); emp.rotation_euler = (0, .25, 0); sc.collection.objects.link(emp); m = sh.modifiers.new('fold', 'DISPLACE'); m.texture = t_; m.strength = .2; m.mid_level = .5; m.texture_coords = 'OBJECT'; m.texture_coords_object = emp
m = sh.modifiers.new('wrap', 'SHRINKWRAP'); m.target = man; m.wrap_method = 'NEAREST_SURFACEPOINT'; m.wrap_mode = 'OUTSIDE'; m.offset = .045
m = sh.modifiers.new('thick', 'SOLIDIFY'); m.thickness = .05

# ---- eyes, brows, lashes, hair: fitted to the morphed face the way MakeHuman does it
def fitted(kind, name, png, sub=0, tint=None, rough=.5):
    d = json.load(open(f'{D}/proxies/{kind}/{name}/{name}.json')); M = d['metadata']; ref, wt, off = np.array(M['ref_vIdxs']), np.array(M['weights'], float), np.array(M['offsets'], float)
    P = (V[ref] * wt[:, :, None]).sum(1) + off; mt, bb = principled(name, Roughness=rough); im = tex(mt, f'{D}/proxies/{kind}/{name}/textures/{png}'); Ln = mt.node_tree.links.new
    if tint: mx = mt.node_tree.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1; mx.inputs['B'].default_value = tint; Ln(im.outputs[0], mx.inputs['A']); Ln(mx.outputs['Result'], bb.inputs['Base Color'])
    else: Ln(im.outputs[0], bb.inputs['Base Color'])
    Ln(im.outputs[1], bb.inputs['Alpha'])
    if kind == 'eyes': bb.inputs['Coat Weight'].default_value = 1; bb.inputs['Coat Roughness'].default_value = .02
    return mesh(name, P, [(f, uv) for f, uv, _ in faces(d)], d['uvs'][0], mt, sub)
fitted('eyes', 'HighPolyEyes', 'brown_eye.png', 1, rough=.2)
fitted('eyebrows', 'eyebrow001', 'eyebrow001.png', tint=(.35, .28, .24, 1)); fitted('eyelashes', 'Eyelashes01', [f for f in os.listdir(f'{D}/proxies/eyelashes/Eyelashes01/textures')][0], tint=(.2, .16, .14, 1))

def scalp():
    d = json.load(open(f'{D}/proxies/hair/short02/short02.json')); M = d['metadata']; P = (V[np.array(M['ref_vIdxs'])] * np.array(M['weights'], float)[:, :, None]).sum(1) + np.array(M['offsets'], float)
    from mathutils.kdtree import KDTree
    k = KDTree(len(P)); [k.insert(Vector(p), i) for i, p in enumerate(P)]; k.balance(); eye = joint('eye.L____head'); hd = joint('head____head')
    keep = []
    for f, _ in body:
        c = V[list(f)].mean(0)
        if c[1] < hd[1]: continue
        ear = abs(c[0]) > .62 and abs(c[2] - hd[2]) < .5 and c[1] < eye[1] + .12
        near = k.find(Vector(c))[2]
        if near < .3 and not ear and not (c[2] > eye[2] - .62 and c[1] < eye[1] + .6) and not (c[2] > eye[2] - .95 and c[1] < eye[1] + .1): keep.append(f)
    return keep, eye, hd
def strands(n, length=.3):
    rng = np.random.default_rng(4); keep, eye, hd = scalp(); tri = [(V[f[0]], V[f[i]], V[f[i+1]]) for f in keep for i in range(1, len(f) - 1)]; T = np.array(tri); nrm = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); area_ = np.linalg.norm(nrm, axis=1); nrm /= area_[:, None]
    ctr = T.mean(1); crown = np.array([0, hd[1] + .9, hd[2] - .1]); flip = ((ctr - np.array([0, eye[1], hd[2]])) * nrm).sum(1) < 0; nrm[flip] *= -1
    pick = rng.choice(len(T), n, p=area_ / area_.sum()); u = rng.random((n, 2)); m_ = u.sum(1) > 1; u[m_] = 1 - u[m_]; root = T[pick, 0] + (T[pick, 1] - T[pick, 0]) * u[:, :1] + (T[pick, 2] - T[pick, 0]) * u[:, 1:]; no = nrm[pick]
    topness = np.clip((root[:, 1] - eye[1] - .15) / .9, 0, 1); L_ = length * (.22 + 1.0 * topness ** 1.3) * rng.uniform(.75, 1.15, n)
    comb = np.stack([.45 + 0 * topness, .1 + 0 * topness, .75 + 0 * topness], 1); side = np.stack([0 * topness, -1 + 0 * topness, -.25 + 0 * topness], 1); g = comb * topness[:, None] + side * (1 - topness[:, None]); clump = np.sin(root[:, :1] * 21 + root[:, 2:] * 13) * .22
    g = g + rng.normal(0, .16, (n, 3)) + clump * np.array([1, .2, .3]); K = 6; pts = np.zeros((n, K, 3)); p = root - no * .01; d_ = no * .95 + g * .35
    for i in range(K):
        pts[:, i] = p; q = d_ / np.linalg.norm(d_, axis=1, keepdims=True); p = p + q * (L_ / (K - 1))[:, None]; d_ = d_ + g * .42 - no * .12
    cu = bpy.data.hair_curves.new('hair'); cu.add_curves([K] * n); flat = np.stack([pts[..., 0], -pts[..., 2], pts[..., 1]], -1).reshape(-1); cu.attributes['position'].data.foreach_set('vector', flat.astype('f'))
    rad = np.tile(np.linspace(.0042, .0012, K), n); (cu.attributes.get('radius') or cu.attributes.new('radius', 'FLOAT', 'POINT')).data.foreach_set('value', rad.astype('f'))
    hm = bpy.data.materials.new('hair'); hm.use_nodes = True; t = hm.node_tree; t.nodes.clear(); o_, h = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeBsdfHairPrincipled'); h.parametrization = 'MELANIN'
    for k_, v_ in (('Melanin', .83), ('Melanin Redness', .45), ('Roughness', .34), ('Radial Roughness', .5), ('Random Color', .3), ('Random Roughness', .2)):
        if k_ in h.inputs: h.inputs[k_].default_value = v_
    t.links.new(h.outputs[0], o_.inputs[0]); cu.materials.append(hm); ob = bpy.data.objects.new('hair', cu); sc.collection.objects.link(ob); print('hair faces', len(keep))
strands(int(os.environ.get('STRANDS', 60000)))

# ---- studio: one big key from the left, hard rims from behind, dark room
ys = [V[i][1] for f, _ in body for i in f]; lo, hi = min(ys), max(ys) + .28; H = hi - lo; W = H * 200 / 440 * 1.03; mid = (lo + hi) / 2
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 100; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36; dist = H * 1.035 * 100 / 36; cam.location = (0, -dist, mid); cam.rotation_euler = (math.pi / 2, 0, 0)
def area(loc, sx, sy, power, col=(1, 1, 1), at=None):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy, l.color = sx, sy, power, col; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(at or (0, 0, mid + 1)) - o.location).to_track_quat('-Z', 'Y').to_euler()
area((-10, -9.5, mid + 13), 4, 5, 3300, (1, .95, .89)); area((11, -9, mid + 3), 4, 12, 420, (.82, .87, 1)); area((-9.5, 9, mid + 4), 2.4, 17, 900, (.72, .8, 1)); area((9.5, 9, mid + 4), 2.4, 17, 1100, (.86, .8, 1)); area((0, -4, mid + 17), 7, 4, 700); area((-5, -15, lo + 3), 6, 5, 1000, (1, .95, .9), (0, 0, lo + 4))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .34, .6, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .1
sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = SPP; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.transparent_max_bounces = 32; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
sc.render.film_transparent = True; sc.render.resolution_y = PX; sc.render.resolution_x = round(PX * 200 / 440); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
if '--face' in sys.argv: cam.data.lens = 520; cam.location = (0, -dist, hi - 1.6); sc.render.resolution_x = PX
bpy.context.view_layer.update()
from bpy_extras.object_utils import world_to_camera_view as see
def at(n, dx=0, dy=0, dz=0): p = joint(n + '____head') + np.array([dx, dy, dz]); q = see(sc, cam, Vector(up(p))); return [round(q.x * 200, 1), round((1 - q.y) * 440, 1)]
print('SPOTS', json.dumps({k: at(k) for k in ('head', 'neck01', 'upperarm01.L', 'upperarm01.R', 'lowerarm01.L', 'lowerarm01.R', 'wrist.L', 'wrist.R', 'spine01', 'spine02', 'spine03', 'spine04', 'spine05', 'breast.L', 'breast.R', 'upperleg01.L', 'upperleg01.R', 'lowerleg01.L', 'lowerleg01.R', 'eye.L', 'eye.R') if k + '____head' in joints}))
sc.render.filepath = os.path.abspath(OUT); bpy.ops.render.render(write_still=True); print('DONE')
