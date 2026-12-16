"""Mesh building blocks for the hero scripts (pure data until `assemble`).

A hero is a list of `Piece`s: vertices, faces, one palette cell per face, a material slot, a weight rule
and a gradient rule. Pieces are built here in plain Python (with `mathutils` vectors), or by evaluating a
temporary Blender object with modifiers (Skin, Subdivision, Solidify) and reading the result back. They
are only turned into one Blender mesh per LOD at the end (`assemble`), so shape keys and weights can be
computed per piece with known vertex ranges.

Conventions (docs/characters/CHARACTER_ASSET_PIPELINE.md §4): metres, Z up, the hero faces -Y, left is +X.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Callable, Sequence

import bpy
import bmesh
from mathutils import Matrix, Vector

Vec3 = Sequence[float]

MAT_BODY = 0
MAT_ACCENT = 1
MAT_EYES = 2


@dataclass
class Piece:
    """One part of a hero mesh.

    weights: a bone name (rigid) or a list of (bone, multiplier) pairs for distance weighting.
    grad: per-vertex 0..1 position in the palette cell's gradient (1 = light top), or None for the piece's
          own height range.
    smooth: smooth shading (organic) or flat (hard-surface edges).
    keys: shape key name -> full list of vertex positions for this piece (LOD0 faces).
    adjacent: weight mode, see kzs/weights.py.
    """
    name: str
    verts: list
    faces: list
    cells: list
    mat: int = MAT_BODY
    weights: object = None
    smooth: bool = True
    grad: list | None = None
    keys: dict = field(default_factory=dict)
    adjacent: bool = False

    def transform(self, m: Matrix) -> "Piece":
        self.verts = [m @ v for v in self.verts]
        return self

    def set_cell(self, cell: int) -> "Piece":
        self.cells = [cell] * len(self.faces)
        return self


def piece(name: str, verts, faces, cell: int, **kw) -> Piece:
    return Piece(name, [Vector(v) for v in verts], [tuple(f) for f in faces], [cell] * len(faces), **kw)


# ----------------------------------------------------------------------------------------- frames
def basis_from(axis: Vector, hint: Vector = Vector((0, 0, 1))) -> tuple[Vector, Vector, Vector]:
    """An orthonormal frame (u, w, axis) with `axis` normalized; u avoids being parallel to `hint`."""
    a = axis.normalized()
    h = hint if abs(a.dot(hint)) < 0.95 else Vector((1, 0, 0))
    u = a.cross(h).normalized()
    w = a.cross(u).normalized()
    return u, w, a


# ----------------------------------------------------------------------------------------- primitives
def _canonical_face(f: tuple) -> tuple:
    """The same face starting at its lowest vertex index (the winding, so the normal, is kept)."""
    i = f.index(min(f))
    return f[i:] + f[:i]


def ellipsoid(name: str, center: Vec3, radii: Vec3, cell: int, segs: int = 16, rings: int = 10, **kw) -> Piece:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    verts = [Vector((v.co.x * radii[0], v.co.y * radii[1], v.co.z * radii[2])) + Vector(center) for v in bm.verts]
    # create_uvsphere gives the same vertices and faces in every process, but not in the same face order
    # (Blender 5.3): sorting canonical faces keeps the exported file byte-identical between builds.
    faces = sorted(_canonical_face(tuple(v.index for v in f.verts)) for f in bm.faces)
    bm.free()
    return piece(name, verts, faces, cell, **kw)


def loft(name: str, points: Sequence[Vec3], radii: Sequence, cell: int, segs: int = 8, caps: bool = True,
         hint: Vec3 = (0, 0, 1), twist: float = 0.0, **kw) -> Piece:
    """A tube along `points` (parallel-transport frames). `radii[i]` is a number or an (ru, rw) pair."""
    pts = [Vector(p) for p in points]
    n = len(pts)
    verts: list[Vector] = []
    faces: list[tuple] = []
    tangent = (pts[1] - pts[0]).normalized()
    u, w, _ = basis_from(tangent, Vector(hint))
    for i in range(n):
        if i > 0:
            t_new = ((pts[min(i + 1, n - 1)] - pts[i - 1])).normalized()
            rot = tangent.rotation_difference(t_new)
            u = rot @ u
            w = rot @ w
            tangent = t_new
        r = radii[i]
        ru, rw = (r, r) if isinstance(r, (int, float)) else r
        for k in range(segs):
            a = 2 * math.pi * k / segs + twist
            verts.append(pts[i] + u * (math.cos(a) * ru) + w * (math.sin(a) * rw))
    for i in range(n - 1):
        for k in range(segs):
            a, b = i * segs + k, i * segs + (k + 1) % segs
            faces.append((a, b, b + segs, a + segs))
    if caps:
        c0 = len(verts)
        verts.append(pts[0].copy())
        c1 = len(verts)
        verts.append(pts[-1].copy())
        last = (n - 1) * segs
        for k in range(segs):
            faces.append((c0, (k + 1) % segs, k))
            faces.append((c1, last + k, last + (k + 1) % segs))
    return piece(name, verts, faces, cell, **kw)


def lathe(name: str, profile: Sequence[tuple], cell: int, segs: int = 24, gap: float = 0.0, gap_below: float = 99.0,
          center: Vec3 = (0, 0, 0), cap_top: float | None = None, **kw) -> Piece:
    """Rings of ellipses stacked along Z. profile rows: (z, rx, ry[, dy]) with optional front offset dy.

    gap (radians) opens the front (around -Y) for rows whose z is below `gap_below`; above it the ring is
    closed. Faces whose four corners would straddle the gap are skipped, leaving an open front edge.
    cap_top (a height) closes the first row with a fan to a point at that height. Faces always point
    away from the axis, whichever way the rows run.
    """
    c = Vector(center)
    verts: list[Vector] = []
    faces: list[tuple] = []
    angles = [2 * math.pi * k / segs for k in range(segs)]
    for row in profile:
        z, rx, ry = row[0], row[1], row[2]
        dy = row[3] if len(row) > 3 else 0.0
        for a in angles:
            # a = 0 at the front (-Y), growing toward +X (the hero's left).
            verts.append(c + Vector((math.sin(a) * rx, -math.cos(a) * ry + dy, z)))

    def in_gap(k: int) -> bool:
        a = angles[k]
        d = min(a, 2 * math.pi - a)
        return d < gap / 2

    for i in range(len(profile) - 1):
        lower = min(profile[i][0], profile[i + 1][0])
        for k in range(segs):
            k2 = (k + 1) % segs
            if gap > 0 and lower < gap_below and (in_gap(k) or in_gap(k2)):
                continue
            a, b = i * segs + k, i * segs + k2
            faces.append((a, b, b + segs, a + segs))
    if cap_top is not None:
        top = len(verts)
        dy0 = profile[0][3] if len(profile[0]) > 3 else 0.0
        verts.append(c + Vector((0, dy0, cap_top)))
        for k in range(segs):
            faces.append((top, (k + 1) % segs, k))   # shares edge k -> k+1 with the first quads, reversed
    # Orientation: the quads above wind outward only when the rows run upward; flip if they point inward.
    score = 0.0
    for f in faces:
        vs = [verts[i] for i in f]
        n = (vs[1] - vs[0]).cross(vs[-1] - vs[0])
        fc = sum(vs, Vector()) / len(vs)
        score += n.dot(Vector((fc.x - c.x, fc.y - c.y, 0.0)))
    if score < 0:
        faces = [tuple(reversed(f)) for f in faces]
    return piece(name, verts, faces, cell, **kw)


def subset(p: Piece, keep) -> Piece:
    """The piece with only the faces whose centroid passes `keep(centroid)`; unused vertices are dropped."""
    kept = [(f, c) for f, c in zip(p.faces, p.cells) if keep(sum((p.verts[i] for i in f), Vector()) / len(f))]
    used = sorted({i for f, _ in kept for i in f})
    remap = {o: k for k, o in enumerate(used)}
    p.verts = [p.verts[i] for i in used]
    p.faces = [tuple(remap[i] for i in f) for f, _ in kept]
    p.cells = [c for _, c in kept]
    if p.grad is not None:
        p.grad = [p.grad[i] for i in used]
    p.keys = {k: [vs[i] for i in used] for k, vs in p.keys.items()}
    return p


def box(name: str, center: Vec3, size: Vec3, cell: int, rot: Matrix | None = None, bevel: float = 0.0, **kw) -> Piece:
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES', profile=0.5)
    m = Matrix.Translation(Vector(center)) @ (rot.to_4x4() if rot is not None else Matrix.Identity(4))
    verts = [m @ v.co for v in bm.verts]
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    kw.setdefault('smooth', False)
    return piece(name, verts, faces, cell, **kw)


def torus(name: str, center: Vec3, r_major: Vec3 | float, r_minor: float, cell: int, segs: int = 24, tube_segs: int = 6,
          arc: float = 2 * math.pi, start: float = 0.0, rot: Matrix | None = None, **kw) -> Piece:
    """A torus in the XY plane (elliptic major radius allowed), optionally an open arc."""
    rx, ry = (r_major, r_major) if isinstance(r_major, (int, float)) else (r_major[0], r_major[1])
    closed = arc >= 2 * math.pi - 1e-6
    n = segs if closed else segs + 1
    pts = []
    for k in range(n):
        a = start + arc * k / segs
        pts.append(Vector((math.cos(a) * rx, math.sin(a) * ry, 0)))
    verts: list[Vector] = []
    faces: list[tuple] = []
    for k in range(n):
        p = pts[k]
        tangent = (pts[(k + 1) % n] - pts[k - 1]) if closed else (pts[min(k + 1, n - 1)] - pts[max(k - 1, 0)])
        outward = Vector((p.x / max(rx, 1e-6), p.y / max(ry, 1e-6), 0)).normalized()
        up = Vector((0, 0, 1))
        for j in range(tube_segs):
            b = 2 * math.pi * j / tube_segs
            verts.append(p + outward * (math.cos(b) * r_minor) + up * (math.sin(b) * r_minor))
    rings = n if closed else n - 1
    for k in range(rings):
        k2 = (k + 1) % n
        for j in range(tube_segs):
            j2 = (j + 1) % tube_segs
            faces.append((k * tube_segs + j, k2 * tube_segs + j, k2 * tube_segs + j2, k * tube_segs + j2))
    m = Matrix.Translation(Vector(center)) @ (rot.to_4x4() if rot is not None else Matrix.Identity(4))
    return piece(name, [m @ v for v in verts], faces, cell, **kw)


# ----------------------------------------------------------------------------------------- modifiers
def _temp_object(verts, edges, faces, cells=None):
    me = bpy.data.meshes.new('kzs_tmp')
    me.from_pydata([tuple(v) for v in verts], edges, faces)
    if cells is not None:
        for p, c in zip(me.polygons, cells):
            p.material_index = c
    ob = bpy.data.objects.new('kzs_tmp', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _read_back(ob) -> tuple[list, list, list]:
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    verts = [v.co.copy() for v in me.vertices]
    faces = [tuple(p.vertices) for p in me.polygons]
    cells = [p.material_index for p in me.polygons]
    bpy.data.meshes.remove(me)
    src = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(src)
    return verts, faces, cells


def with_modifiers(p: Piece, mods: Sequence[tuple]) -> Piece:
    """Applies Blender modifiers to a piece: ('SOLIDIFY', {...}), ('SUBSURF', {...}), ('BEVEL', {...})."""
    ob = _temp_object(p.verts, [], p.faces, p.cells)
    for kind, params in mods:
        m = ob.modifiers.new(kind.lower(), kind)
        for k, v in params.items():
            setattr(m, k, v)
    p.verts, p.faces, p.cells = _read_back(ob)
    p.grad = None
    return p


def skin(name: str, nodes: Sequence[tuple], edges: Sequence[tuple], levels: int, region: Callable[[Vector], int], **kw) -> Piece:
    """A body from Blender's Skin modifier: nodes are (position, (rx, ry)); `region` picks each face's cell
    from its centroid. Subdivided `levels` times (smooth, closed, branching at joints)."""
    ob = _temp_object([n[0] for n in nodes], list(edges), [])
    sk = ob.modifiers.new('skin', 'SKIN')
    sk.use_smooth_shade = True
    sk.branch_smoothing = 0.6
    for d, n in zip(ob.data.skin_vertices[0].data, nodes):
        d.radius = n[1]
    ob.data.skin_vertices[0].data[0].use_root = True
    if levels > 0:
        sub = ob.modifiers.new('sub', 'SUBSURF')
        sub.levels = levels
        sub.render_levels = levels
    verts, faces, _ = _read_back(ob)
    cells = []
    for f in faces:
        c = Vector((0, 0, 0))
        for i in f:
            c += verts[i]
        cells.append(region(c / len(f)))
    return Piece(name, verts, faces, cells, **kw)


# ----------------------------------------------------------------------------------------- helpers
def mirror_x(p: Piece, name: str | None = None) -> Piece:
    """A left/right mirror copy (faces flipped to keep outward normals); weight bones swap _L/_R."""
    def swap(b: str) -> str:
        return b[:-2] + ('_R' if b.endswith('_L') else '_L') if b.endswith(('_L', '_R')) else b
    w = p.weights
    if isinstance(w, str):
        w = swap(w)
    elif isinstance(w, list):
        w = [(swap(b), m) for b, m in w]
    keys = {k: [Vector((-v.x, v.y, v.z)) for v in vs] for k, vs in p.keys.items()}
    return Piece(name or p.name + '_m', [Vector((-v.x, v.y, v.z)) for v in p.verts], [tuple(reversed(f)) for f in p.faces],
                 list(p.cells), p.mat, w, p.smooth, list(p.grad) if p.grad else None, keys, p.adjacent)


def bend(p: Piece, fn: Callable[[Vector], Vector]) -> Piece:
    p.verts = [fn(v.copy()) for v in p.verts]
    return p


def tri_count(pieces: Sequence[Piece]) -> int:
    return sum(len(f) - 2 for p in pieces for f in p.faces)
