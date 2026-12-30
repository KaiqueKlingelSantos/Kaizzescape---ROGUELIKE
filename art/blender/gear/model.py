"""The game's models of weapons and equipment, made from the very scenes that paint them.

A scene is read as it stands: every form in it is cut down to its share of triangles, its two tones, the shade other forms cast on it
and the wear of its edges are written on its corners, and it is set in the game's frame (metres, y up, face to +z). A weapon is held at
the origin and points along +y, as long as the blows of its class need.
"""
import math
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

from sigils import studio

V = Vector
AO_RAYS, AO_REACH = 40, 0.7
CREASE = math.cos(math.radians(38))
_rnd = random.Random(11)
_DIRS = [V((math.sqrt(1 - u * u) * math.cos(a), math.sqrt(1 - u * u) * math.sin(a), u)) for u, a in ((math.sqrt((k + 0.5) / AO_RAYS), k * 2.39996) for k in range(AO_RAYS))]


def forms(skip=(), posed=True, groups=None):
    """Every form of the scene but the wall, in the order it was made: (its matter, mesh with its modifiers, world matrix). `posed` False
    takes back the turn of the painting; `groups` keeps only forms of those groups."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    pose = bpy.context.scene.get('pose')
    back = Matrix.Identity(4) if posed or pose is None else Matrix([list(pose)[i * 4:i * 4 + 4] for i in range(4)]).inverted()
    out = []
    for ob in bpy.context.scene.collection.all_objects:
        if groups is not None and ob.get('group', '') not in groups:
            continue
        if ob.type not in ('MESH', 'CURVE') or ob.data.name.startswith('wall') or not ob.data.materials:
            continue
        m = ob.data.materials[0]
        if m is None or 'kind' not in m or m.name.split('.')[0] in skip:
            continue
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
        me.transform(back @ ob.matrix_world)
        out.append((m, me, back @ ob.matrix_world))
    return out


def _tris(me):
    me.calc_loop_triangles()
    return len(me.loop_triangles)


def _cut(me, target):
    """The mesh with at most `target` triangles."""
    n = _tris(me)
    if n <= target:
        return me
    ob = bpy.data.objects.new('cut', me)
    bpy.context.scene.collection.objects.link(ob)
    w = ob.modifiers.new('w', 'WELD')
    w.merge_threshold = 1e-4
    d = ob.modifiers.new('d', 'DECIMATE')
    d.ratio = max(0.0005, target / n)
    d.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    bpy.data.objects.remove(ob)
    return out


def _size(me):
    p = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', p)
    p = p.reshape(-1, 3)
    return p.max(0) - p.min(0)


def share(meshes, budget, floor=10):
    """Triangles for each form: by the surface it shows, but small ones keep enough to be what they are."""
    weight = []
    for me in meshes:
        s = np.sort(_size(me))[::-1]
        weight.append(math.sqrt(max(s[0], 0.02) * max(s[1], 0.02)))
    k = sum(weight)
    left = budget - floor * len(meshes)
    return [int(floor + left * w / k) for w in weight]


def _tone(m, p):
    """The color matter has at `p` (its own space) and how much light it gives."""
    s = m['stretch']
    q = V((p.x * s[0], p.y * s[1], p.z * s[2])) * m['scale'] * 0.55
    k = noise.fractal(q, 0.7, 2.0, 3) * 0.5 + 0.5
    k = min(1, max(0, (k - 0.25) / 0.5))
    k = k * k * (3 - 2 * k)
    a, b = m['dark'], m['light']
    if m['kind'] == 'ember':
        hot = max(0.0, noise.noise(q * 1.7) * 1.6 - 0.1)
        hot = min(1, hot)
        return [a[i] + (b[i] - a[i]) * hot for i in range(3)], hot * 0.9
    lift = METAL_LIFT if m['metal'] > 0.4 else 1.0
    c = [min(1.0, (a[i] + (b[i] - a[i]) * k) * lift) for i in range(3)]
    return c, {'light': 1.0, 'glass': 0.3}.get(m['kind'], 0.0)


def both_sides(me):
    """A skin with no thickness, seen from behind too."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    d = bmesh.ops.duplicate(bm, geom=list(bm.faces))
    bmesh.ops.reverse_faces(bm, faces=[f for f in d['geom'] if isinstance(f, bmesh.types.BMFace)])
    bm.to_mesh(me)
    bm.free()
    return me


THIN = ('scale',)                                                              # matter made as a single skin
METAL_LIFT = 1.3                                                               # the paintings light metal with a studio; the game has one sun


def build(parts, budget):
    """Forms made one model: arrays of position, normal, color, glow and triangles, in the scene's space."""
    parts = [p for p in parts if _tris(p[1])]
    cut = [(m, _cut(me, t), M) for (m, me, M), t in zip(parts, share([p[1] for p in parts], budget))]
    cut = [(m, both_sides(me) if m.name.split('.')[0] in THIN else me, M) for m, me, M in cut if _tris(me)]
    allv, allt, bounds = [], [], []
    for m, me, M in cut:
        base = len(allv)
        allv += [v.co.copy() for v in me.vertices]
        allt += [tuple(base + i for i in t.vertices) for t in me.loop_triangles]
        bounds.append((base, len(allv)))
    tree = BVHTree.FromPolygons(allv, allt, epsilon=0.0)
    pos, nor, col, glo, idx = [], [], [], [], []
    for (m, me, M), (base, _) in zip(cut, bounds):
        inv = M.inverted_safe()
        tris = [tuple(t.vertices) for t in me.loop_triangles]
        co = [v.co for v in me.vertices]
        fn = [(co[b] - co[a]).cross(co[c] - co[a]) for a, b, c in tris]
        at = [[] for _ in co]
        for i, t in enumerate(tris):
            for v in t:
                at[v].append(i)
        unit = [n.normalized() for n in fn]
        seen, tone = {}, {}
        for i, t in enumerate(tris):
            if fn[i].length_squared < 1e-14:
                continue
            tri = []
            for v in t:
                n = V((0, 0, 0))
                for j in at[v]:
                    if unit[i].dot(unit[j]) > CREASE:
                        n += fn[j]
                n = n.normalized() if n.length_squared > 1e-16 else unit[i]
                key = (v, round(n.x * 12), round(n.y * 12), round(n.z * 12))
                if key not in seen:
                    if v not in tone:
                        c, g = _tone(m, inv @ co[v])
                        # Edges that stick out are worn pale; that is what lets a small thing read.
                        ring = {w for j in at[v] for w in tris[j]} - {v}
                        mean = sum((unit[j] for j in at[v]), V((0, 0, 0))).normalized()
                        out = -sum((co[w] - co[v]).normalized().dot(mean) for w in ring) / max(1, len(ring))
                        wear = min(1, max(0, out * 2.2)) * (0.55 if m['metal'] > 0.4 else 0.22)
                        tone[v] = ([x + (max(m['light'][k] * 1.25, x) - x) * wear for k, x in enumerate(c)], g)
                    c, g = tone[v]
                    ao = 1.0
                    if g < 0.9:
                        z = n
                        x = z.orthogonal().normalized()
                        y = z.cross(x)
                        o = co[v] + n * 0.012
                        hit = sum(1 for d in _DIRS if tree.ray_cast(o, x * d.x + y * d.y + z * d.z, AO_REACH)[0] is not None)
                        ao = 0.28 + 0.72 * (1 - hit / AO_RAYS)
                    seen[key] = len(pos)
                    pos.append(tuple(co[v])); nor.append(tuple(n)); col.append([x * ao for x in c]); glo.append(g)
                tri.append(seen[key])
            idx.append(tri)
    return dict(pos=np.array(pos, np.float32), nor=np.array(nor, np.float32), col=np.array(col, np.float32), glow=np.array(glo, np.float32), idx=np.array(idx, np.uint16))


def turn(g, M):
    """The model through a matrix (no shear)."""
    A = np.array(M, np.float32)
    g['pos'] = g['pos'] @ A[:3, :3].T + A[:3, 3]
    R = A[:3, :3] / np.cbrt(np.linalg.det(A[:3, :3]))
    g['nor'] = g['nor'] @ R.T
    return g


# Scene (x right, z up, the eye at -y) to game (x right, y up, the eye at +z).
GAME = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
