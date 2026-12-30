"""Parts of a painted hero: a light mesh with its place in the texture, and the true surface behind it.

A part answers two questions. *What does the game draw?* (`lod`: corners, faces, texture corners, weights, face shapes.) *What is really
there?* (`truth`: for points of the light mesh, the place, slope, color, roughness, metal and light of the sculpture.) The baker writes the
second into textures over the first. Two kinds: `clay_part` (a volume, `kzs/clay.py`) and `sheet` (cloth, straps, tubes: a surface given by
two numbers, with folds on it).

Metres, z up, the hero looks to -y.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field as dfield

import bmesh
import bpy
import numpy as np

from . import clay as C


@dataclass
class Mesh:
    v: np.ndarray
    f: list
    uv: list                               # per face: a (u, v) per corner, in metres of texture
    keys: dict = dfield(default_factory=dict)


@dataclass
class Part:
    name: str
    lods: list                             # [Mesh for close up, Mesh for play]; the second may be None (not drawn in play)
    truth: object                          # (P, N, UV) -> dict(pos, nor, col, rough, metal, glow)
    weights: object
    adjacent: bool = False
    density: float = 1.0                   # texture per metre, against the others
    slot: int = 0                          # material: 0 painted, 1 accent light, 2 eyes
    soak: float = 1.0                      # how much of the shade is painted into the color
    share: str | None = None               # parts of one share have one place in the texture
    size: tuple = (0, 0)
    origin: tuple = (0, 0)


# ------------------------------------------------------------------ noise (no randomness: a hash of the place)
def _hash(i, j, k, seed):
    n = (i * 374761393 + j * 668265263 + k * 2147483647 % 1000003 * 1274126177 + seed * 974711) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535.0


def noise(P, scale, seed=0):
    """Smooth noise in -1..1 with features of about 1 / scale."""
    Q = np.asarray(P, np.float64) * scale + 1000.0
    I = np.floor(Q).astype(np.int64)
    F = Q - I
    F = F * F * (3 - 2 * F)
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (F[:, 0] if a else 1 - F[:, 0]) * (F[:, 1] if b else 1 - F[:, 1]) * (F[:, 2] if c else 1 - F[:, 2])
                out = out + w * _hash(I[:, 0] + a, I[:, 1] + b, I[:, 2] + c, seed)
    return out * 2 - 1


def rough_noise(P, scale, seed=0, octaves=3):
    s, w, t = 0, 1.0, 0
    for o in range(octaves):
        s = s + w * noise(P, scale * 2 ** o, seed + o * 17)
        t += w
        w *= 0.5
    return s / t


# ------------------------------------------------------------------ color
def rgb(h):
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], float) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(a, b, t):
    t = np.clip(np.asarray(t, float), 0, 1)
    return a * (1 - t[:, None]) + b * t[:, None] if np.ndim(t) else a * (1 - t) + b * t


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ meshes
def tris(f):
    return sum(len(x) - 2 for x in f)


def _bm(v, f):
    me = bpy.data.meshes.new('t')
    me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(int(i) for i in q) for q in f])
    me.update()
    return me


def thin(v, f, target, dense=None):
    """The mesh cut down to about `target` triangles; `dense` (0..1 per corner) says where to keep them."""
    if tris(f) <= target:
        return np.asarray(v, float), [tuple(q) for q in f]
    ob = bpy.data.objects.new('t', _bm(v, f))
    bpy.context.scene.collection.objects.link(ob)
    d = ob.modifiers.new('d', 'DECIMATE')
    d.ratio = target / tris(f)
    if dense is not None:
        g = ob.vertex_groups.new(name='d')
        for i, w in enumerate(dense):
            g.add([i], float(1 - 0.8 * w), 'REPLACE')
        d.vertex_group = 'd'
        d.vertex_group_factor = 1.6
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    out = np.array([p.co for p in me.vertices], float).reshape(-1, 3), [tuple(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(ob)
    return out


def once(m):
    """The mesh without the doubled or collapsed faces a cut-down model can hold."""
    seen, f, uv = set(), [], []
    for q, u in zip(m.f, m.uv):
        k = frozenset(q)
        if len(k) == len(q) and k not in seen:
            seen.add(k)
            f.append(q)
            uv.append(u)
    m.f, m.uv = f, uv
    return m


def keep(v, f, test):
    """Only the faces whose middle passes; unused corners go."""
    v = np.asarray(v, float)
    if not len(f):
        return v, f
    mid = np.array([v[list(q)].mean(0) for q in f])
    ok = test(mid)
    f = [q for q, k in zip(f, ok) if k]
    used = sorted({i for q in f for i in q})
    at = {o: k for k, o in enumerate(used)}
    return v[used], [tuple(at[i] for i in q) for q in f]


def rolled(v, f, axis_y=0.0, slope=0.3, front=1.25, rest=0.35):
    """Texture corners for a head: rolled off a cone round the upright line through `axis_y`, cut down the back. `slope` gives the undersides
    of nose, brow and chin their room; past `front` radians from the face the turn is squeezed by `rest`. Never fails, never tears a face."""
    v = np.asarray(v, float)
    r = np.hypot(v[:, 0], v[:, 1] - axis_y)
    turn = np.arctan2(v[:, 0], -(v[:, 1] - axis_y))
    R = float(np.median(r))
    out = []
    for q in f:
        t = turn[list(q)]
        if t.max() - t.min() > math.pi:                                        # over the cut: all on the side of the first
            t = np.where(t < 0, t + 2 * math.pi, t)
        a = np.abs(t)
        t = np.sign(t) * (np.minimum(a, front) + np.maximum(a - front, 0) * rest)
        out.append([(R * t[i], v[k, 2] + slope * r[k]) for i, k in enumerate(q)])
    lo = np.min([c for u in out for c in u], 0)
    return [[(c[0] - lo[0], c[1] - lo[1]) for c in u] for u in out]


def unwrap(v, f, seam=None, smart=None):
    """Texture corners by angles, cut along `seam(mid_a, normal_a, mid_b, normal_b)` between neighbours, or by blocks (`smart` degrees).
    In metres: lengths on the texture are lengths on the hero."""
    me = _bm(v, f)
    ob = bpy.data.objects.new('u', me)
    bpy.context.scene.collection.objects.link(ob)
    if seam is not None:
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.normal_update()
        for e in bm.edges:
            if len(e.link_faces) == 2:
                a, b = e.link_faces
                e.seam = bool(seam(a.calc_center_median(), a.normal, b.calc_center_median(), b.normal))
        bm.to_mesh(me)
        bm.free()
    me.uv_layers.new(name='UVMap')
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    if smart is not None:
        bpy.ops.uv.smart_project(angle_limit=math.radians(smart), island_margin=0.02)
    else:
        bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.02)
        bpy.ops.uv.average_islands_scale()
        bpy.ops.uv.pack_islands(margin=0.02, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    lay = me.uv_layers.active.data
    uv = [[tuple(lay[i].uv) for i in p.loop_indices] for p in me.polygons]
    bpy.data.objects.remove(ob)
    v = np.asarray(v, float)
    s3 = s2 = 0.0
    for q, u in zip(f, uv):
        for i in range(1, len(q) - 1):
            s3 += np.linalg.norm(np.cross(v[q[i]] - v[q[0]], v[q[i + 1]] - v[q[0]]))
            s2 += abs((u[i][0] - u[0][0]) * (u[i + 1][1] - u[0][1]) - (u[i + 1][0] - u[0][0]) * (u[i][1] - u[0][1]))
    k = math.sqrt(s3 / max(s2, 1e-12))
    lo = np.min([c for u in uv for c in u], 0)
    return [[((c[0] - lo[0]) * k, (c[1] - lo[1]) * k) for c in u] for u in uv]


def reduced(m, target, dense=None):
    """A lighter copy that keeps the texture corners (Blender's decimate carries them along)."""
    if tris(m.f) <= target:
        return Mesh(m.v, m.f, m.uv)
    me = _bm(m.v, m.f)
    lay = me.uv_layers.new(name='UVMap').data
    for p, u in zip(me.polygons, m.uv):
        for i, c in zip(p.loop_indices, u):
            lay[i].uv = c
    ob = bpy.data.objects.new('r', me)
    bpy.context.scene.collection.objects.link(ob)
    d = ob.modifiers.new('d', 'DECIMATE')
    d.ratio = target / tris(m.f)
    if dense is not None:
        g = ob.vertex_groups.new(name='d')
        for i, w in enumerate(dense(m.v)):
            g.add([i], float(1 - 0.8 * w), 'REPLACE')
        d.vertex_group = 'd'
        d.vertex_group_factor = 1.6
    dg = bpy.context.evaluated_depsgraph_get()
    e = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    lay = e.uv_layers.active.data
    out = Mesh(np.array([p.co for p in e.vertices], float), [tuple(p.vertices) for p in e.polygons], [[tuple(lay[i].uv) for i in p.loop_indices] for p in e.polygons])
    bpy.data.objects.remove(ob)
    return out


# ------------------------------------------------------------------ clay
def clay_part(name, fld, lo, hi, step, paint, weights, budget, keep_if=None, dense=None, seam=None, roll=None, smart=None, mid=0.0, keys=None, e=None, scale=1.0, at=(0, 0, 0), **kw):
    """A volume. `fld` lives in its own units (`scale` metres each, its origin at `at`); `paint(Q, N, bend)` colors it in those units.
    `budget`: triangles close up and in play (0 = not drawn in play). `keys(V)`: face shapes, from the corners in its own units."""
    at = np.asarray(at, float)
    e = e or step * 0.35
    V, F = C.skin(fld, lo, hi, step)
    if keep_if:
        V, F = keep(V, F, keep_if)
    V, F = thin(V, F, budget[0], None if dense is None else dense(V))
    V = C.onto(fld, V.astype(np.float32), e, 3, step).astype(float)
    if smart is None and seam is None and roll is None:
        smart = 60
    m0 = Mesh(V * scale + at, F, roll(V * scale, F) if roll else unwrap(V * scale, F, seam, smart))
    if keys:
        m0.keys = {k: np.asarray(x, float) * scale + at for k, x in keys(V).items()}
    m1 = reduced(m0, budget[1], (lambda W: dense((W - at) / scale)) if dense else None) if budget[1] else None

    def truth(P, N, UV):
        Q = ((P - at) / scale).astype(np.float32)
        Q = C.onto(fld, Q, e, 4, step)
        n = C.facing(fld, Q, e)
        if mid:                                                               # a mirrored field has a crease along its middle: rounded over `mid`
            k = np.clip(np.abs(Q[:, 0]) / mid, 0, 1)
            n[:, 0] *= k * k * (3 - 2 * k)
            n /= np.linalg.norm(n, axis=1, keepdims=True)
        d = paint(Q, n, C.bend(fld, Q, e * 1.5))
        if 'relief' in d:                                                     # fine height over the clay (in its units): a slope added to the normal
            h = d.pop('relief')
            g = np.zeros_like(Q)
            for i in range(3):
                q = np.zeros(3, np.float32)
                q[i] = e * 0.5
                g[:, i] = (h(Q + q) - h(Q - q)) / e
            n = n - (g - n * (g * n).sum(1, keepdims=True))
            n /= np.linalg.norm(n, axis=1, keepdims=True)
        return dict(d, pos=Q * scale + at, nor=n)
    return Part(name, [once(m0), m1 and once(m1)], truth, weights, **kw)


# ------------------------------------------------------------------ sheets
def sheet(name, surf, grids, size, paint, weights, closed=False, inside=False, uvq=None, **kw):
    """A surface `surf(u, v, fine)` for u, v in 0..1 -> points; `fine` asks for what only the texture shows (weave, stitches). `grids`:
    (columns, rows) close up and in play; `size`: metres of texture along u and v; `paint(u, v, P, N, bend)`."""
    eps = 1e-3

    def grid(nu, nv):
        us, vs = np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)
        if uvq:
            us, vs = uvq(us, vs)
        U, W = np.meshgrid(us, vs)
        P = surf(U.ravel(), W.ravel(), False)
        cols = nu + 1
        ring = nu if closed else nu + 1
        ids = np.arange((nv + 1) * cols).reshape(nv + 1, cols)
        if closed:
            ids[:, -1] = ids[:, 0]
        used = [i for r in range(nv + 1) for i in range(r * cols, r * cols + ring)]
        new = {o: k for k, o in enumerate(used)}
        f, uv = [], []
        for r in range(nv):
            for c in range(nu):
                q = (ids[r, c], ids[r, c + 1], ids[r + 1, c + 1], ids[r + 1, c])
                f.append(tuple(new[i] for i in q))
                uv.append([(us[a] * size[0], vs[b] * size[1]) for a, b in ((c, r), (c + 1, r), (c + 1, r + 1), (c, r + 1))])
        return Mesh(P[used], f, uv)

    def truth(P, N, UV):
        u, v = np.clip(UV[:, 0] / size[0], 0, 1), np.clip(UV[:, 1] / size[1], 0, 1)
        X = surf(u, v, True)
        a, b = 0.0008 / size[0], 0.0008 / size[1]
        w = (lambda x: x % 1.0) if closed else (lambda x: x)
        du = surf(w(u + a), v, True) - surf(w(u - a), v, True)
        dv = surf(u, v + b, True) - surf(u, v - b, True)
        n = np.cross(du, dv)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        flip = np.sign((n * N).sum(1))
        n *= np.where(flip == 0, 1, flip)[:, None]
        # How it bends, seen a little wider than a thread: ridges catch light and wear, hollows keep dirt.
        A, B = 0.006 / size[0], 0.006 / size[1]
        mid = (surf(w(u + A), v, False) + surf(w(u - A), v, False) + surf(u, v + B, False) + surf(u, v - B, False)) / 4
        h = ((surf(u, v, False) - mid) * n).sum(1) / 0.006
        return dict(paint(u, v, X, n, h), pos=X, nor=n)
    lods = [grid(*g) if g else None for g in grids]
    part = Part(name, lods, truth, weights, **kw)
    if getattr(surf, 'out', 1) < 0:
        flip(part)
    if closed:
        _facing_out(part, inside)
    return part


def _facing_out(part, inside):
    """The game draws only the front of a face: a sleeve turned outside in would show its far wall. (Rings are judged around their own middle.)"""
    m = part.lods[0]
    v, s = m.v, 0.0
    ring = np.array([v[list(q)].mean(0) for q in m.f])
    rows = max(1, len(m.f) // max(1, len({round(u[0][0], 6) for u in m.uv})))
    mids = ring.reshape(rows, -1, 3).mean(1, keepdims=True)
    away = (ring.reshape(rows, -1, 3) - mids).reshape(-1, 3)
    for q, a in zip(m.f, away):
        p = v[list(q)]
        s += float(np.cross(p[2] - p[0], p[3] - p[1]) @ a)
    if (s < 0) != inside:
        raise ValueError(f'{part.name}: faces point {"in" if s < 0 else "out"}')


def flip(part):
    """The same part seen from its other side."""
    for m in part.lods:
        if m:
            m.f = [tuple(reversed(q)) for q in m.f]
            m.uv = [list(reversed(u)) for u in m.uv]
    return part


class Folds:
    """Folds on a sheet: each runs along a line of (s, t) points in metres, with a width, a height, and ends that die away."""

    def __init__(self):
        self.lines = []

    def add(self, pts, width, height, sharp=1.0, ends=(0.25, 0.5)):
        self.lines.append((np.asarray(pts, float), width, height, sharp, ends))
        return self

    def __call__(self, s, t, wrap=None):
        h = np.zeros(len(s))
        for pts, w, H, sharp, ends in self.lines:
            seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
            total = seg.sum()
            best = np.full(len(s), 1e9)
            along = np.zeros(len(s))
            side = np.zeros(len(s))
            run = 0.0
            for a, b, L in zip(pts, pts[1:], seg):
                d = (b - a) / L
                qs = s - a[0]
                if wrap:
                    qs = (qs + wrap / 2) % wrap - wrap / 2
                qt = t - a[1]
                k = np.clip(qs * d[0] + qt * d[1], 0, L)
                es, et = qs - k * d[0], qt - k * d[1]
                D = np.hypot(es, et)
                m = D < best
                best = np.where(m, D, best)
                along = np.where(m, (run + k) / total, along)
                side = np.where(m, np.sign(es * d[1] - et * d[0]), side)
                run += L
            grow = step(0, max(ends[0], 1e-3), along) * step(0, max(ends[1], 1e-3), 1 - along)
            # One side of a fold is steeper than the other, and the cloth sinks beside it.
            ww = w * (0.55 + 0.45 * grow) * np.where(side > 0, 1.0, 0.62)
            x = best / ww
            h += H * grow * (np.exp(-np.abs(x) ** (1.0 + 0.7 * sharp)) - 0.32 * np.exp(-(best / (2.3 * w)) ** 2))
        return h


# ------------------------------------------------------------------ cloth, straps, locks
def drape(base, height, out=1.0):
    """A sheet: a smooth base `base(u, v)` pushed out along its own normal by `height(u, v, fine)` metres. `out` is -1 where the cross
    product of u and v points into the body."""
    def surf(u, v, fine):
        P = base(u, v)
        e = 2e-3
        du = base(np.minimum(u + e, 1), v) - base(np.maximum(u - e, 0), v)
        dv = base(u, np.minimum(v + e, 1)) - base(u, np.maximum(v - e, 0))
        n = np.cross(du, dv)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        return P + n * (out * height(u, v, fine))[:, None]
    surf.out = out
    return surf


def rail(pts, n=64):
    """A smooth line through points (Catmull-Rom), as a function of 0..1 giving (N, k) values; also bends any per-point numbers."""
    p = np.asarray(pts, float)
    k = len(p) - 1
    ext = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])

    def at(t):
        x = np.clip(np.asarray(t, float), 0, 1) * k
        i = np.minimum(x.astype(int), k - 1)
        f = (x - i)[:, None]
        a, b, c, d = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
    return at


def tube(path, radii, hint, squash=None):
    """A closed sleeve along `path`: u runs around (0 = toward `hint`), v along. `radii`: per point, or (across, along the hint)."""
    c = rail(path)
    r = rail([x if np.ndim(x) else (x, x) for x in radii])
    hint = np.asarray(hint, float)

    def base(u, v):
        e = 1e-3
        P = c(v)
        t = c(np.minimum(v + e, 1)) - c(np.maximum(v - e, 0))
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-12)
        h = hint - t * (t @ hint)[:, None]
        h /= np.maximum(np.linalg.norm(h, axis=1, keepdims=True), 1e-12)
        s = np.cross(t, h)
        R = np.maximum(r(v), 1e-5)
        a = u * 2 * math.pi
        return P + s * (np.sin(a) * R[:, 0])[:, None] + h * (np.cos(a) * R[:, 1])[:, None]
    return base


def dashes(s, t, pts, pitch=0.014, length=0.62, width=0.0016, closed=False):
    """Stitches along a line in the sheet's metres: 0..1 where there is thread."""
    pts = [tuple(p) for p in pts] + ([tuple(pts[0])] if closed else [])
    out = np.zeros(len(s))
    run = 0.0
    for a, b in zip(pts, pts[1:]):
        a, b = np.asarray(a, float), np.asarray(b, float)
        L = float(np.linalg.norm(b - a))
        if L < 1e-9:
            continue
        d = (b - a) / L
        q = (s - a[0]) * d[0] + (t - a[1]) * d[1]
        w = np.abs((s - a[0]) * d[1] - (t - a[1]) * d[0])
        on = (((q + run) / pitch) % 1.0) < length
        out = np.maximum(out, np.where(on & (q >= 0) & (q <= L), step(width * 1.5, width * 0.6, w), 0))
        run += L
    return out


def inside(s, t, poly):
    """How deep inside a convex or concave outline, in metres (negative outside)."""
    p = np.asarray(poly, float)
    d = np.full(len(s), 1e9)
    odd = np.zeros(len(s), bool)
    for a, b in zip(p, np.roll(p, -1, 0)):
        e = b - a
        k = np.clip(((s - a[0]) * e[0] + (t - a[1]) * e[1]) / (e @ e), 0, 1)
        d = np.minimum(d, np.hypot(s - a[0] - k * e[0], t - a[1] - k * e[1]))
        c = (a[1] > t) != (b[1] > t)
        x = a[0] + (t - a[1]) * e[0] / (e[1] if abs(e[1]) > 1e-12 else 1e-12)
        odd ^= c & (s < x)
    return np.where(odd, d, -d)


def cloth(base, P, h, wear=0.35, dirt=0.4, seed=0, warm=(0.10, 0.03, -0.05)):
    """Old cloth: faded where it stands out, dark where it folds, uneven all over."""
    n = rough_noise(P, 9.0, seed)
    f = noise(P, 60.0, seed + 5)
    c = np.repeat(np.asarray(base, float)[None], len(P), 0) * (1 + 0.16 * n + 0.07 * f)[:, None]
    up = np.clip(h * 3.0, 0, 1)
    down = np.clip(-h * 3.0, 0, 1)
    pale = np.asarray(base, float) * 1.55 + 0.035
    c = c * (1 - wear * up)[:, None] + pale * (wear * up)[:, None]
    c = c * (1 - dirt * down)[:, None]
    return np.maximum(c * (1 + n[:, None] * np.array(warm) * 0.6), 0.002)


def mirrored(part, name=None, weights=None):
    """The same part on the hero's right, in the same place of the texture."""
    part.share = part.share or part.name
    X = np.array([-1.0, 1.0, 1.0])
    lods = [m and Mesh(m.v * X, [tuple(reversed(q)) for q in m.f], [list(reversed(u)) for u in m.uv], {k: v * X for k, v in m.keys.items()}) for m in part.lods]
    w = weights if weights is not None else part.weights
    if weights is None and isinstance(w, dict):
        w = {b[:-2] + '_R' if b.endswith('_L') else b: r for b, r in w.items()}
    elif weights is None and not isinstance(w, str):
        w = [(b[:-2] + '_R' if b.endswith('_L') else b, r) for b, r in w]
    elif weights is None and isinstance(w, str) and w.endswith('_L'):
        w = w[:-2] + '_R'
    return Part(name or part.name[:-2] + '_R', lods, part.truth, w, part.adjacent, part.density, slot=part.slot, soak=part.soak, share=part.share)
