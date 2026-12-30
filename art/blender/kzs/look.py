"""Quick pictures of a sculpture while it is made (Cycles, few samples): never part of a build."""
from __future__ import annotations

import math

import bpy
import numpy as np
from mathutils import Matrix, Vector


def scene(w, h, samples=20, sky=(0.05, 0.055, 0.065)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    s.render.resolution_x, s.render.resolution_y = w, h
    s.view_settings.view_transform = 'AgX'
    wd = bpy.data.worlds.new('w')
    wd.use_nodes = True
    wd.node_tree.nodes['Background'].inputs[0].default_value = (*sky, 1)
    wd.node_tree.nodes['Background'].inputs[1].default_value = 3.0
    s.world = wd
    for loc, e, size, col in (((-2.0, -3.0, 4.2), 170, 1.2, (1, 0.93, 0.84)), ((3.0, -2.0, 2.2), 45, 2.5, (0.7, 0.82, 1)), ((1.5, 3.0, 3.2), 110, 1.0, (0.75, 0.85, 1))):
        li = bpy.data.lights.new('l', 'AREA')
        li.energy, li.size, li.color = e, size, col
        o = bpy.data.objects.new('l', li)
        o.location = loc
        o.rotation_euler = (Vector((0, 0, 1.4)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
    return s


def add(V, F, color=None, rough=0.6, metal=0.0, shift=(0, 0, 0), yaw=0.0, smooth=True, normals=None):
    me = bpy.data.meshes.new('m')
    me.from_pydata([tuple(v) for v in V], [], [tuple(int(i) for i in f) for f in F])
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    if normals is not None:
        me.normals_split_custom_set_from_vertices([tuple(n) for n in normals])
    m = bpy.data.materials.new('m')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    if color is None:
        b.inputs['Base Color'].default_value = (0.5, 0.45, 0.4, 1)
    elif np.ndim(color) == 1:
        b.inputs['Base Color'].default_value = (*color, 1)
    else:
        at = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', np.concatenate([color, np.ones((len(color), 1))], 1).astype(np.float32).ravel())
        n = m.node_tree.nodes.new('ShaderNodeVertexColor')
        n.layer_name = 'c'
        m.node_tree.links.new(n.outputs[0], b.inputs['Base Color'])
    me.materials.append(m)
    o = bpy.data.objects.new('m', me)
    o.matrix_world = Matrix.Translation(shift) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
    bpy.context.scene.collection.objects.link(o)
    return o


def shoot(path, at, tall, pitch=4.0, yaw=0.0):
    s = bpy.context.scene
    c = bpy.data.cameras.new('c')
    c.type = 'ORTHO'
    c.ortho_scale = tall * max(1, s.render.resolution_x / s.render.resolution_y)
    o = bpy.data.objects.new('c', c)
    p, y = math.radians(pitch), math.radians(yaw)
    d = Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p)))
    o.location = Vector(at) + d * 8
    o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    s.collection.objects.link(o)
    s.camera = o
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
