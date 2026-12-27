#!/usr/bin/env python3
"""Ray-traces the oak shelf the packs stand on.  python3 render-shelf.py OUT.png"""
import math, sys
import bpy
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def mat(name, col, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = col; b.inputs['Roughness'].default_value = rough; return m, b
wall, _ = mat('wall', (.885, .875, .945, 1), .95); wood, b = mat('oak', (1, 1, 1, 1), .42)
t = wood.node_tree; N, L = t.nodes.new, t.links.new; co, mp, n1, wv, rp, bp = N('ShaderNodeTexCoord'), N('ShaderNodeMapping'), N('ShaderNodeTexNoise'), N('ShaderNodeTexNoise'), N('ShaderNodeValToRGB'), N('ShaderNodeBump')
mp.inputs['Scale'].default_value = (.35, 5, 9); n1.inputs['Scale'].default_value = 1.6; n1.inputs['Detail'].default_value = 9; n1.inputs['Distortion'].default_value = .7; e = rp.color_ramp.elements
e[0].color, e[0].position = (.23, .115, .05, 1), .3; e[1].color, e[1].position = (.56, .35, .19, 1), .68; L(co.outputs['Object'], mp.inputs[0]); L(mp.outputs[0], n1.inputs['Vector']); L(n1.outputs[0], rp.inputs[0]); L(rp.outputs[0], b.inputs['Base Color']); bp.inputs['Strength'].default_value = .12; L(n1.outputs[0], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 1.15, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(wall)
for z in (0, 4.4, -4.4):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, z - .14)); o = bpy.context.object; o.scale = (60, 2.3, .28); bpy.ops.object.transform_apply(scale=True); m = o.modifiers.new('b', 'BEVEL'); m.width = .03; m.segments = 4; o.data.materials.append(wood)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 26.6667; a = math.radians(7.5); cam.location = (0, -20 * math.cos(a), 20 * math.sin(a)); cam.rotation_euler = (math.pi / 2 - a, 0, 0)
l = bpy.data.lights.new('k', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy = 40, 4, 5200; o = bpy.data.objects.new('k', l); sc.collection.objects.link(o); o.location = (0, -9, 9); o.rotation_euler = (Vector((0, 0, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.95, .94, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
sc.render.engine = 'CYCLES'; sc.cycles.samples = 64; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1600, 264; sc.view_settings.view_transform = 'Standard'; sc.render.filepath = sys.argv[1]; bpy.ops.render.render(write_still=True)
