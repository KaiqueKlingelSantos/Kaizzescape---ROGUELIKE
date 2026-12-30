"""Sculpting with volumes: a form is a function that gives, for many points at once, how far each is outside its surface.

Volumes melt into each other the way clay does (`melt`), are cut (`carve`) and pressed (`press`), so a cheek runs into a jaw instead of
meeting it at a seam. The same function later answers, for any point of the light model, where the true surface is and which way it
faces (`onto`, `facing`): that is what the baker (`kzs/bake.py`) writes into the textures. Everything is plain numpy, no randomness.
"""
from __future__ import annotations

import numpy as np

A = lambda *v: np.asarray(v, np.float32)


# ------------------------------------------------------------------ volumes
def ball(P, c, r):
    """A sphere, or an ellipsoid when `r` has three radii (near its surface the distance is right to first order)."""
    q = P - A(*c)
    if np.isscalar(r):
        return np.sqrt((q * q).sum(1)) - r
    r = A(*r)
    k0 = np.sqrt(((q / r) ** 2).sum(1))
    k1 = np.sqrt(((q / (r * r)) ** 2).sum(1))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def turned(P, c, R):
    """The points in the frame of something standing at `c` and turned by the 3x3 matrix `R` (columns = its axes)."""
    return (P - A(*c)) @ np.asarray(R, np.float32)


def limb(P, a, b, ra, rb, flat=1.0, up=None):
    """A tapering limb from `a` to `b`. `flat` squeezes it across `up` (1 = round)."""
    a, b = A(*a), A(*b)
    d = b - a
    L2 = float(d @ d)
    q = P - a
    if flat != 1.0:
        n = A(*up) - d * (float(A(*up) @ d) / L2)
        n = n / np.linalg.norm(n)
        q = q + np.outer(q @ n, n) * (1.0 / flat - 1.0)
    t = np.clip(q @ d / L2, 0, 1)
    v = q - np.outer(t, d)
    return np.sqrt((v * v).sum(1)) - (ra + (rb - ra) * t)


def chain(P, pts, rs, k):
    """Limbs one after the other, melted at the joints."""
    out = None
    for a, b, ra, rb in zip(pts, pts[1:], rs, rs[1:]):
        d = limb(P, a, b, ra, rb)
        out = d if out is None else melt(out, d, k)
    return out


def box(P, half, r=0.0):
    """A box about the origin, its edges rounded by `r`."""
    q = np.abs(P) - (A(*half) - r)
    return np.sqrt((np.maximum(q, 0) ** 2).sum(1)) + np.minimum(q.max(1), 0) - r


def drum(P, r, h, e=0.0):
    """A cylinder about z, half as tall as `2h`, edges rounded by `e`."""
    q = np.stack([np.hypot(P[:, 0], P[:, 1]) - (r - e), np.abs(P[:, 2]) - (h - e)], 1)
    return np.minimum(q.max(1), 0) + np.sqrt((np.maximum(q, 0) ** 2).sum(1)) - e


def hoop(P, R, r, squash=1.0):
    """A ring about z."""
    q = np.stack([np.hypot(P[:, 0], P[:, 1]) - R, P[:, 2] / squash], 1)
    return np.sqrt((q * q).sum(1)) - r


# ------------------------------------------------------------------ joining
def melt(a, b, k):
    """Both forms, run together over about `k`."""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def carve(a, b, k):
    """`a` without `b`, the edge of the cut softened over `k`."""
    return -melt(-a, b, k)


def press(d, P, c, r, depth):
    """Pushes the surface in (or, with a negative depth, pulls it out) around `c`, dying away at `r`."""
    r3 = A(*(r if not np.isscalar(r) else (r, r, r)))
    t = np.clip(1 - (((P - A(*c)) / r3) ** 2).sum(1), 0, 1)
    return d + depth * t * t


def mirror(P):
    """Points folded onto the left half (x > 0), for forms the same on both sides."""
    Q = P.copy()
    Q[:, 0] = np.abs(Q[:, 0])
    return Q


# ------------------------------------------------------------------ surface
def facing(field, P, e):
    """The way the surface faces near `P`: the slope of the field."""
    P = P.astype(np.float32)
    n = np.empty_like(P)
    for i in range(3):
        d = np.zeros(3, np.float32)
        d[i] = e
        n[:, i] = field(P + d) - field(P - d)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def onto(field, P, e, steps=4, reach=None):
    """The points moved onto the surface along its slope."""
    Q = P.astype(np.float32).copy()
    for _ in range(steps):
        m = field(Q)
        Q -= facing(field, Q, e) * (m if reach is None else np.clip(m, -reach, reach))[:, None]
    return Q


def bend(field, P, e):
    """How the surface bends at `P`: above 0 on an edge, below 0 in a crease, in 1 / units."""
    s = -6 * field(P)
    for i in range(3):
        d = np.zeros(3, np.float32)
        d[i] = e
        s += field(P + d) + field(P - d)
    return s / (e * e)


def skin(field, lo, hi, step, relax=2):
    """The surface as quads, by surface nets: one corner to every cell the surface passes through. Returns (corners, quads)."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    n = np.ceil((hi - lo) / step).astype(int) + 1
    ax = [np.float32(lo[i] + step * np.arange(n[i])) for i in range(3)]
    D = np.empty(tuple(n), np.float32)
    yy, zz = np.meshgrid(ax[1], ax[2], indexing='ij')
    flat = np.stack([np.zeros(yy.size, np.float32), yy.ravel(), zz.ravel()], 1)
    rows = max(1, 400_000 // max(1, yy.size))
    for i in range(0, n[0], rows):
        part = ax[0][i:i + rows]
        P = np.tile(flat, (len(part), 1))
        P[:, 0] = np.repeat(part, yy.size)
        D[i:i + rows] = field(P).reshape(len(part), n[1], n[2])
    inside = D < 0
    corner = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cells = tuple(n - 1)
    count = np.zeros(cells, np.int8)
    for i, j, k in corner:
        count += inside[i:i + cells[0], j:j + cells[1], k:k + cells[2]]
    act = (count > 0) & (count < 8)
    idx = np.full(cells, -1, np.int64)
    at = np.argwhere(act)
    idx[act] = np.arange(len(at))
    acc, num = np.zeros((len(at), 3)), np.zeros(len(at))
    for a in range(3):
        o = [x for x in range(3) if x != a]
        for u in (0, 1):
            for v in (0, 1):
                c0 = at.copy()
                c0[:, o[0]] += u
                c0[:, o[1]] += v
                c1 = c0.copy()
                c1[:, a] += 1
                d0, d1 = D[tuple(c0.T)], D[tuple(c1.T)]
                hit = (d0 < 0) != (d1 < 0)
                t = d0[hit] / (d0[hit] - d1[hit])
                p = c0[hit].astype(float)
                p[:, a] += t
                acc[hit] += p
                num[hit] += 1
    V = lo + step * acc / num[:, None]
    quads = []
    for a in range(3):
        o1, o2 = (a + 1) % 3, (a + 2) % 3
        s = [slice(None)] * 3
        s0, s1 = list(s), list(s)
        s0[a], s1[a] = slice(0, -1), slice(1, None)
        cross = inside[tuple(s0)] != inside[tuple(s1)]
        e = np.argwhere(cross)
        e = e[(e[:, o1] > 0) & (e[:, o2] > 0) & (e[:, o1] < n[o1] - 1) & (e[:, o2] < n[o2] - 1)]
        ring = []
        for du, dv in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
            c = e.copy()
            c[:, o1] += du
            c[:, o2] += dv
            ring.append(idx[tuple(c.T)])
        q = np.stack(ring, 1)
        back = ~inside[tuple(e.T)]
        q[back] = q[back][:, ::-1]
        quads.append(q)
    Q = np.concatenate(quads)
    Q = Q[(Q >= 0).all(1)]
    if relax:
        V = onto(field, V.astype(np.float32), step * 0.25, relax, step)
    return np.asarray(V, float), Q
