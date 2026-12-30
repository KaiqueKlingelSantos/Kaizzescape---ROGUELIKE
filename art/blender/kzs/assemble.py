"""Turns a hero's pieces into one skinned Blender mesh per LOD (one object, up to three material slots)."""
from __future__ import annotations

import bpy
from mathutils import Vector

from . import palette, weights
from .mesh import Piece


def _grad(p: Piece) -> list[float]:
    if p.grad is not None:
        return p.grad
    zs = [v.z for v in p.verts]
    lo, hi = min(zs), max(zs)
    span = max(hi - lo, 1e-6)
    return [(z - lo) / span for z in zs]


def assemble(name: str, pieces: list[Piece], materials: list, rig_ob, segs: dict) -> tuple[bpy.types.Object, dict]:
    """Builds the mesh, UVs (palette cells), material slots, weights, shape keys and the armature binding.

    Returns the object and a report (triangles, vertices, pieces).
    """
    verts: list[Vector] = []
    faces: list[tuple] = []
    face_mat: list[int] = []
    face_smooth: list[bool] = []
    face_cell: list[int] = []
    vert_grad: list[float] = []
    ranges = []
    for p in pieces:
        start = len(verts)
        verts.extend(p.verts)
        vert_grad.extend(_grad(p))
        for f, c in zip(p.faces, p.cells):
            faces.append(tuple(start + i for i in f))
            face_mat.append(p.mat)
            face_smooth.append(p.smooth)
            face_cell.append(c)
        ranges.append((start, len(p.verts), p.verts, p.weights, p.adjacent))

    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate(clean_customdata=False)
    if len(me.polygons) != len(faces) or len(me.vertices) != len(verts):
        raise ValueError(f'{name}: invalid geometry ({len(faces) - len(me.polygons)} faces dropped by validate)')
    for m in materials:
        me.materials.append(m)
    uv = me.uv_layers.new(name='UVMap')
    for poly, mat, smooth, cell in zip(me.polygons, face_mat, face_smooth, face_cell):
        poly.material_index = mat
        poly.use_smooth = smooth
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            uv.data[li].uv = palette.cell_uv(cell, vert_grad[vi])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    weights.apply(ob, ranges, segs)
    ob.parent = rig_ob
    mod = ob.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig_ob

    key_names: list[str] = []
    for p in pieces:
        for k in p.keys:
            if k not in key_names:
                key_names.append(k)
    if key_names:
        ob.shape_key_add(name='Basis', from_mix=False)
        for k in key_names:
            sk = ob.shape_key_add(name=k, from_mix=False)
            sk.value = 0.0  # Blender 5 adds keys at full weight; glTF exports it as the mesh's default weight.
            for (start, count, _, _, _), p in zip(ranges, pieces):
                if k in p.keys:
                    for i, v in enumerate(p.keys[k]):
                        sk.data[start + i].co = v

    tris = sum(len(f) - 2 for f in faces)
    return ob, {'triangles': tris, 'vertices': len(verts), 'pieces': len(pieces), 'shape_keys': key_names}


def assemble_parts(name: str, parts: list, lod: int, k: float, size: int, materials: list, rig_ob, segs: dict) -> tuple[bpy.types.Object, dict]:
    """A sculpted hero's model (`kzs/part.py`): the same skinned object, its texture corners those the baker painted (`k` texels a metre)."""
    from . import bake
    verts, faces, face_mat, uvs, ranges, keyed = [], [], [], [], [], []
    for p in parts:
        m = p.lods[lod]
        if m is None:
            continue
        start = len(verts)
        vs = [Vector(tuple(float(c) for c in v)) for v in m.v]
        verts.extend(vs)
        for f, u in zip(m.f, m.uv):
            faces.append(tuple(start + int(i) for i in f))
            face_mat.append(p.slot)
            uvs.append([(0.5, 0.5)] * len(f) if p.slot else [(c[0] / size, 1 - c[1] / size) for c in bake.texel(p, k, u)])
        ranges.append((start, len(vs), vs, p.weights, p.adjacent))
        if m.keys:
            keyed.append((start, m.keys))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    if me.validate(clean_customdata=False) or len(me.polygons) != len(faces):
        raise ValueError(f'{name}: invalid geometry')
    for mat in materials:
        me.materials.append(mat)
    layer = me.uv_layers.new(name='UVMap').data
    for poly, mat, uv in zip(me.polygons, face_mat, uvs):
        poly.material_index = mat
        poly.use_smooth = True
        for li, c in zip(poly.loop_indices, uv):
            layer[li].uv = c
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    weights.apply(ob, ranges, segs)
    ob.parent = rig_ob
    ob.modifiers.new('Armature', 'ARMATURE').object = rig_ob
    names = [k_ for _, keys in keyed for k_ in keys]
    if names:
        ob.shape_key_add(name='Basis', from_mix=False)
        for n in dict.fromkeys(names):
            sk = ob.shape_key_add(name=n, from_mix=False)
            sk.value = 0.0
            for start, keys in keyed:
                for i, v in enumerate(keys.get(n, ())):
                    sk.data[start + i].co = v
    return ob, {'triangles': sum(len(f) - 2 for f in faces), 'vertices': len(verts), 'pieces': len(ranges), 'shape_keys': list(dict.fromkeys(names))}
