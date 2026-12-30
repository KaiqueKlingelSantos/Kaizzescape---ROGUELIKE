"""Writes the sculpture into the light model's textures: color, relief, and one picture with shade, roughness and metal.

For every texel that a triangle covers: its place and slope on the light mesh, then the part's `truth` for the same spot. The relief is the
true slope seen from the light mesh's own frame, as glTF wants it (green up). The shade is counted with rays against the whole hero.
"""
from __future__ import annotations

import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

PAD = 3


def pack(parts, size):
    """Gives every part its rectangle. Returns texels per metre."""
    items = []
    seen = {}
    for p in parts:
        if p.slot:
            continue
        if p.share and p.share in seen:
            continue
        seen[p.share or id(p)] = p
        c = np.array([c for m in p.lods if m for u in m.uv for c in u])
        lo, hi = c.min(0), c.max(0)
        p.lo = lo
        items.append((p, (hi - lo) * p.density))
    lo, hi = 10.0, 6000.0
    for _ in range(24):
        k = (lo + hi) / 2
        lo, hi = (k, hi) if _place(items, k, size) else (lo, k)
    if not _place(items, lo, size):
        raise ValueError('nothing fits')
    for p in parts:
        if p.share and seen[p.share] is not p:
            q = seen[p.share]
            p.lo, p.origin, p.rot, p.density = q.lo, q.origin, q.rot, q.density
    return lo


def _place(items, k, size):
    """Shelves of a skyline: tall ones first, each in the lowest place it fits."""
    sky = [(0, 0, size)]                                                       # x, y, width
    order = sorted(items, key=lambda it: (-max(it[1]), it[0].name))
    for p, wh in order:
        w, h = (int(math.ceil(x * k)) + 2 * PAD for x in wh)
        best = None
        for rot in (False, True):
            a, b = (h, w) if rot else (w, h)
            for i, (x, _, _) in enumerate(sky):
                if x + a > size:
                    continue
                y, j, left = 0, i, a
                while left > 0:
                    y = max(y, sky[j][1])
                    left -= sky[j][2]
                    j += 1
                if y + b <= size and (best is None or (y + b, x) < best[0]):
                    best = ((y + b, x), x, y, a, b, rot)
        if best is None:
            return False
        _, x, y, a, b, rot = best
        p.origin, p.rot = (x + PAD, y + PAD), rot
        new = []
        for sx, sy, sw in sky:
            if sx + sw <= x or sx >= x + a:
                new.append((sx, sy, sw))
                continue
            if sx < x:
                new.append((sx, sy, x - sx))
            if sx + sw > x + a:
                new.append((x + a, sy, sx + sw - x - a))
        new.append((x, y + b, a))
        sky = sorted(new)
    return True


def texel(p, k, c):
    """From a part's own texture metres to texels (x right, y down)."""
    d = (np.asarray(c, float) - p.lo) * p.density * k
    if p.rot:
        d = d[..., ::-1]
    return d + np.asarray(p.origin, float)


def back(p, k, t):
    d = (t - np.asarray(p.origin, float)) / (p.density * k)
    if p.rot:
        d = d[..., ::-1]
    return d + p.lo


def normals(v, f):
    """The very normals the file will carry (Blender's own), so that relief and mesh agree."""
    me = bpy.data.meshes.new('n')
    me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(int(i) for i in q) for q in f])
    me.update()
    n = np.zeros(len(v) * 3, np.float32)
    me.vertex_normals.foreach_get('vector', n)
    bpy.data.meshes.remove(me)
    return n.reshape(-1, 3).astype(float)


def _raster(p, k, m, size):
    """Texels covered by the part's mesh: index, place, normal, tangent and bitangent (along +x and +y of the texture)."""
    N = normals(m.v, m.f)
    out = {}
    X, PP, NN, TT, BB = [], [], [], [], []
    for q, u in zip(m.f, m.uv):
        t = texel(p, k, u)
        for i in range(1, len(q) - 1):
            ids = (q[0], q[i], q[i + 1])
            a, b, c = t[0], t[i], t[i + 1]
            det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(det) < 1e-9:
                continue
            lo = np.floor(np.minimum(np.minimum(a, b), c) - 1).astype(int)
            hi = np.ceil(np.maximum(np.maximum(a, b), c) + 1).astype(int)
            xs, ys = np.meshgrid(np.arange(max(lo[0], 0), min(hi[0], size)), np.arange(max(lo[1], 0), min(hi[1], size)))
            x, y = xs.ravel() + 0.5, ys.ravel() + 0.5
            w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det
            w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det
            w0 = 1 - w1 - w2
            # A little over the edge, so that filtering never meets the empty ground.
            slack = 1.2 * max(abs(b - a).max(), abs(c - a).max(), abs(c - b).max()) / abs(det)
            ok = (w0 > -slack) & (w1 > -slack) & (w2 > -slack)
            if not ok.any():
                continue
            W = np.stack([w0, w1, w2], 1)[ok]
            inside = (W >= 0).all(1)
            P3 = m.v[list(ids)]
            e1, e2 = P3[1] - P3[0], P3[2] - P3[0]
            T = (e1 * (c[1] - a[1]) - e2 * (b[1] - a[1])) / det
            B = (e2 * (b[0] - a[0]) - e1 * (c[0] - a[0])) / det
            ix = ys.ravel()[ok] * size + xs.ravel()[ok]
            X.append(np.stack([ix, inside], 1))
            PP.append(W @ P3)
            NN.append(W @ N[list(ids)])
            TT.append(np.repeat(T[None], len(W), 0))
            BB.append(np.repeat(B[None], len(W), 0))
    X = np.concatenate(X)
    order = np.argsort(X[:, 1], kind='stable')                                 # those truly inside win over the margins
    last = {}
    ix = X[order, 0]
    _, first = np.unique(ix[::-1], return_index=True)
    pick = order[len(ix) - 1 - first]
    g = lambda L: np.concatenate(L)[pick]
    return X[pick, 0], g(PP), g(NN), g(TT), g(BB)


def _unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-12)


def shade(tree, P, N, rays=28, reach=0.16):
    """How open the place is to light, 0..1."""
    dirs = []
    for i in range(rays):
        r, a = math.sqrt((i + 0.5) / rays), i * 2.39996
        dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r)))
    out = np.ones(len(P))
    for i in range(len(P)):
        n = Vector(N[i])
        t = n.orthogonal().normalized()
        b = n.cross(t)
        o = Vector(P[i]) + n * 0.004
        s = 0.0
        for x, y, z in dirs:
            h = tree.ray_cast(o, t * x + b * y + n * z, reach)
            if h[0] is not None:
                s += 1 - (h[3] / reach) ** 1.5
        out[i] = 1 - s / rays
    return out


def _spread(a, x, y, size, n):
    """Values known once per `n` texels, run into each other over the same part's texels."""
    s, w = np.zeros((size, size)), np.zeros((size, size))
    s[y, x], w[y, x] = a, 1.0
    for _ in range(2):
        for ax in (0, 1):
            for g in (s, w):
                c = np.cumsum(np.concatenate([np.zeros_like(np.take(g, [0], ax)), g], ax), ax)
                k = np.arange(size)
                hi, lo = np.minimum(k + n // 2 + 1, size), np.maximum(k - n // 2, 0)
                g[...] = np.take(c, hi, ax) - np.take(c, lo, ax)
    return s[y, x] / np.maximum(w[y, x], 1e-9)


def painted(p, k, size, tree, shade_every=4):
    """A part's texels: which, its paint, how open each is to light, and the slope over the light model as a picture keeps it."""
    ix, P, N, T, B = _raster(p, k, p.lods[0], size)
    N = _unit(N)
    x, y = ix % size, ix // size
    d = p.truth(P, N, back(p, k, np.stack([x, y], 1) + 0.5))
    nor = d['nor']
    bad = (nor * N).sum(1) < 0.15                                              # the far side of something thin: keep the light mesh's own
    nor = np.where(bad[:, None], N, nor)
    T = _unit(T - N * (T * N).sum(1, keepdims=True))
    B = _unit(B - N * (B * N).sum(1, keepdims=True))
    # Light: every few texels, spread over the gap.
    cell = (y // shade_every) * size + x // shade_every
    _, first, inv = np.unique(cell, return_index=True, return_inverse=True)
    ao = _spread(shade(tree, P[first], _unit(nor[first] + N[first]))[inv], x, y, size, shade_every)
    ao = np.maximum(ao, d.get('least', 0.0))
    return ix, d, ao, np.stack([(nor * T).sum(1), -(nor * B).sum(1), (nor * N).sum(1)], 1) * 0.5 + 0.5


def shaded(p, col, ao):
    """The shade is painted too: warm and deep in the hollows, never plain black."""
    open_ = 1 - (1 - ao ** 0.8) * p.soak
    return np.clip(np.asarray(col, float) * (0.42 + 0.58 * open_)[:, None] * (1 + (1 - open_)[:, None] * np.array([0.10, -0.02, -0.02])), 0, 1)


def settled(color, others, full, size):
    """The pictures ready to keep, first row on top: color in sRGB, and the empty ground in its neighbours' paint, for the smaller copies."""
    shape = lambda a, c=3: a.reshape(size, size, c)
    color = shape(np.where(color <= 0.0031308, color * 12.92, 1.055 * np.maximum(color, 1e-9) ** (1 / 2.4) - 0.055))
    others, full = [shape(a) for a in others], full.reshape(size, size)
    for _ in range(6):
        grow = np.zeros_like(full)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = np.roll(full, (dy, dx), (0, 1)) & ~full & ~grow
            for a in (color, *others):
                a[s] = np.roll(a, (dy, dx), (0, 1))[s]
            grow |= s
        full = full | grow
    color[~full] = color[full].mean(0)
    return color, *others


def bake(parts, size=1024, small=512, shade_every=4, say=print):
    """Returns (color, relief, surface) as arrays of size x size x 3 (color in sRGB 0..1), first row on top."""
    k = pack(parts, size)
    say(f'  {k:.0f} texels per metre')
    V, F, n = [], [], 0
    for p in parts:
        m = p.lods[0]
        V += [tuple(map(float, x)) for x in m.v]
        F += [tuple(int(i) + n for i in q) for q in m.f]
        n += len(m.v)
    tree = BVHTree.FromPolygons(V, F)
    color = np.zeros((size * size, 3))
    relief = np.tile(np.array([0.5, 0.5, 1.0]), (size * size, 1))
    surf = np.tile(np.array([1.0, 0.8, 0.0]), (size * size, 1))
    full = np.zeros(size * size, bool)
    seen = set()
    for p in parts:
        if p.slot or (p.share and p.share in seen):
            continue
        seen.add(p.share)
        ix, d, ao, slope = painted(p, k, size, tree, shade_every)
        ones = np.ones(len(ix))
        color[ix] = shaded(p, d['col'], ao)
        relief[ix] = slope
        surf[ix] = np.stack([ao, np.broadcast_to(d['rough'], ones.shape), np.broadcast_to(d.get('metal', 0.0), ones.shape)], 1)
        full[ix] = True
        say(f'  {p.name}: {len(ix)} texels')
    color, relief, surf = settled(color, [relief, surf], full, size)
    q = size // small
    surf = surf.reshape(small, q, small, q, 3).mean((1, 3))
    return color, relief, surf


def image(name, a, srgb):
    """A Blender picture from an array whose first row is on top."""
    h, w = a.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = a[::-1]
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img
