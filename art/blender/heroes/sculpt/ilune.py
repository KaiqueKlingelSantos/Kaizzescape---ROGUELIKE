"""Ilunë's surface: the First Weaver (docs/hero-overhaul/DIRECAO_ARTISTICA.md §3.6).

No face, by design: silk has settled over one. What one sees is the cloth that rests on a brow, two closed lids, a nose, a mouth, and falls from the
chin in long folds; the thread of light frames it and runs down to the hem. Over the veil a circlet with a lace-maker's pins; from under it two gold
plaits. A bodice woven like a warp, three skirts one over another, each with its woven hem, and a train on which the plan of the prison is drawn in
gold. A girdle of ivory reels. Four long arms in silk, hands gloved in dark brown with a gold thread along every finger; the lower pair holds two
shuttles and the light between them. Behind her head a loom's wheel: oak with ivory teeth, turned spokes, and in it a cloth not yet finished.
Metres, z up, facing -y, left is +x. The skeleton, the clips and the way the skirts keep clear of the knees are in heroes/ilune.py.
"""
from __future__ import annotations

import math

import numpy as np

from kzs import clay as C
from kzs import figure as G
from kzs import head as H
from kzs import part as S
from kzs.part import mix, noise, rgb, rough_noise, step

PEARL, PEARL_SHADE, PEARL_LIGHT = rgb(0xc9bfda), rgb(0x7f739a), rgb(0xf2ecfa)
LILAC, LILAC_DARK = rgb(0xa397c0), rgb(0x55496e)
GOLD, GOLD_DARK = rgb(0xe0b25c), rgb(0x5f4118)
WOOD, WOOD_DARK = rgb(0x5c3f2c), rgb(0x24150d)
IVORY = rgb(0xe6dcc6)
GLOVE = rgb(0x4a342c)
HAIR, HAIR_LIGHT = rgb(0xb98a3c), rgb(0xf6dc9a)

HU = 0.01174
HEAD_AT = np.array([0.0, -0.010, 1.760])
FACE = H.Face(smooth=True, dome=True, skull=(6.75, 8.9, 7.7), face_w=4.95, cheek=(4.65, 9.0), cheek_out=1.0, hollow=0.18, flesh=0.8, chin=(0.44, 8.35, 1.2), chin_up=0.88, brow=0.20, brow_z=13.0, eye=(3.10, 11.0), eye_y=-5.72,
              nose=(0.42, 10.45, 7.95), nose_tip=0.72, nostril=0.90, mouth=(2.10, 4.95), lips=(0.62, 0.82), smile=0.16, ear=0.5, neck=3.05, cords=0.0, ear_x=6.0, holes=0.2, socket=0.95)


def ribbon(s, e, high, p=None):
    """A woven band: between two cords, lozenges with an eye, and the crossings of the threads between them."""
    p = p or high * 1.15
    x, y = ((s / p) % 1 - 0.5) * p, e - high / 2
    r = np.abs(x) / 0.62 + np.abs(y) / 0.70
    k = np.maximum(step(0.0011, 0.0005, np.abs(r - high * 0.52) * 0.62), step(0.0011, 0.0005, np.abs(r - high * 0.34) * 0.62))
    k = np.maximum(k, step(high * 0.115, high * 0.085, np.hypot(x, y)))
    x2 = (((s / p) + 0.5) % 1 - 0.5) * p
    k = np.maximum(k, step(0.0010, 0.0005, np.abs(np.abs(x2) - np.abs(y)) * 0.7) * (np.hypot(x2, y) < high * 0.26))
    k = k * (np.abs(y) < high * 0.40)
    return np.maximum(k, step(0.0016, 0.0009, np.abs(np.abs(y) - high * 0.455)))


def silk(base, P, n, h, seed, light=PEARL_LIGHT):
    """Long-fibred silk: it goes from shade to light over a fold like water."""
    c = S.cloth(base, P, h, wear=0.12, dirt=0.30, seed=seed)
    turn = np.clip(1 - np.abs(n[:, 1]), 0, 1)
    c = mix(c, light, np.clip(0.16 * turn + 0.55 * np.clip(h, 0, 0.5), 0, 0.5))
    return mix(c, PEARL_SHADE * 0.6, np.clip(-h * 1.1, 0, 0.55)) * (1 + 0.030 * noise(P * np.array([1, 1, 0.12]), 130, seed + 3))[:, None]


def gold(s, t):
    return GOLD * (0.84 + 0.16 * np.sin((s + t) * 2300))[:, None]


# ------------------------------------------------------------------ the veil over the face
S0 = 0.17                                    # the dome's share of the veil, from the crown to the brow
Z0, Z1 = 1.925, 1.475
# Under the chin: (z, half width, half depth, y of the middle). The head above it is the face's own.
FALL = [(1.96, 0.050, 0.050, 0.002), (1.80, 0.062, 0.062, 0.004), (1.755, 0.078, 0.080, 0.008), (1.70, 0.100, 0.098, 0.012), (1.655, 0.160, 0.122, 0.016), (1.61, 0.212, 0.142, 0.018), (1.565, 0.238, 0.153, 0.020), (1.52, 0.253, 0.158, 0.022), (1.475, 0.262, 0.163, 0.024)]
VEIL_W = [('head', 1.0), ('neck', 0.8), ('chest', 0.9), ('clavicle_L', 0.8), ('clavicle_R', 0.8), ('upperarm_L', 1.0), ('upperarm_R', 1.0), ('veil', 0.8)]


def under():
    """What the silk lies on: a head with closed eyes, and hair wound low at the back."""
    f = H.field(FACE, ears=False, eyes=False)

    def d(P):
        s = f(P)
        M = C.mirror(P)
        s = C.melt(s, C.ball(M, (3.10, -5.95, 10.9), (1.62, 1.35, 1.22)), 0.45)
        s = C.carve(s, C.chain(M, ((1.55, -7.15, 10.75), (2.3, -7.55, 10.35), (3.2, -7.55, 10.18), (4.1, -7.1, 10.35), (4.75, -6.4, 10.75)), (0.10, 0.16, 0.18, 0.16, 0.08), 0.1), 0.25)
        return C.melt(s, C.ball(P, (0, 7.6, 13.6), (5.0, 4.4, 4.6)), 2.0)
    return d


def rows(s):
    """Where the threads of the veil start from (y, z on the axis) and which way they look (level, up), for `s` from the crown to the hem."""
    phi = np.clip(s / S0, 0, 1) * math.pi / 2
    z = Z0 - np.clip((s - S0) / (1 - S0), 0, 1) * (Z0 - Z1)
    f = np.array(FALL)[::-1]
    return np.interp(z, f[:, 0], f[:, 3]), z, np.sin(phi), np.cos(phi)


_GRID = {}


def _grid():
    if _GRID:
        return _GRID['r']
    NA, NV = 288, 300
    a, s = np.linspace(0, 2 * math.pi, NA, endpoint=False), np.linspace(0, 1, NV)
    y0, z0, lev, up = rows(s)
    A, V = np.meshgrid(a, np.arange(NV))
    A, V = A.ravel(), V.ravel()
    D = np.stack([np.sin(A) * lev[V], -np.cos(A) * lev[V], up[V]], 1)
    O = np.stack([0 * A, y0[V], z0[V]], 1)
    fld = under()
    r = np.full(len(A), 0.21)
    for _ in range(26):
        Q = ((O + D * r[:, None] - HEAD_AT) / HU).astype(np.float32)
        r = np.clip(r - 0.8 * (fld(Q) - 0.16) * HU, 0.02, 0.4)
    r = r.reshape(NV, NA)
    f = np.array(FALL)[::-1]
    rx, ry = np.interp(z0, f[:, 0], f[:, 1]), np.interp(z0, f[:, 0], f[:, 2])

    def blur(x, sv, sa):
        kv, ka = (np.exp(-0.5 * (np.arange(-3 * int(q + 1), 3 * int(q + 1) + 1) / q) ** 2) for q in (sv, sa))
        kv, ka = kv / kv.sum(), ka / ka.sum()
        n, m = len(kv) // 2, len(ka) // 2
        y = np.pad(x, ((n, n), (0, 0)), 'edge')
        x = np.stack([np.convolve(y[:, i], kv, 'valid') for i in range(NA)], 1)
        y = np.concatenate([x[:, -m:], x, x[:, :m]], 1)
        return np.stack([np.convolve(q, ka, 'valid') for q in y], 0)
    r = np.maximum(r, blur(r, 7, 6) - 0.0028)                                   # cloth does not follow into a hollow: it bridges it
    oval = 1 / np.sqrt((np.sin(a)[None] / rx[:, None]) ** 2 + (np.cos(a)[None] / ry[:, None]) ** 2)
    low = step(1.80, 1.74, z0)[:, None]
    r = r * (1 - low) + np.maximum(r, oval) * low
    dz = z0[:-1] - z0[1:]
    for i in range(1, NV):                                                      # from the lips down it hangs from what is above it
        if z0[i] < 1.800:
            r[i] = np.maximum(r[i], r[i - 1] - 0.42 * dz[i - 1])
    r = blur(r, 1.5, 1.3)
    # Finer, by smooth curves, so that no facet of the grid shows in the light.

    def finer(x, k, wrap):
        n = x.shape[0]
        t = np.linspace(0, n if wrap else n - 1, n * k, endpoint=not wrap)
        i = np.floor(t).astype(int)
        q = (t - i)[:, None]
        g = (lambda j: x[j % n]) if wrap else (lambda j: x[np.clip(j, 0, n - 1)])
        p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
        return 0.5 * (2 * p1 + (p2 - p0) * q + (2 * p0 - 5 * p1 + 4 * p2 - p3) * q ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * q ** 3)
    _GRID['r'] = finer(finer(r, 4, False).T, 4, True).T
    return _GRID['r']


def drape_z(z, a):
    """The hem is no level ring: it rides up over the arms and falls longest at the back."""
    t = np.clip((1.70 - z) / (1.70 - Z1), 0, 1)
    back = np.maximum(0, -np.cos(a))
    return t * (0.085 * np.sin(a) ** 2 - 0.07 * back ** 2)


def veil_at(a, s, lift=0.0, folds=True):
    r_ = _grid()
    n, m = r_.shape
    x, y = (a / (2 * math.pi) % 1) * m, np.clip(s, 0, 1) * (n - 1)
    i, j = np.floor(x).astype(int), np.minimum(np.floor(y).astype(int), n - 2)
    p, q = x - i, y - j
    i1, i = (i + 1) % m, i % m
    r = (r_[j, i] * (1 - p) + r_[j, i1] * p) * (1 - q) + (r_[j + 1, i] * (1 - p) + r_[j + 1, i1] * p) * q
    y0, z, lev, up = rows(s)
    b = (a + math.pi) % (2 * math.pi) - math.pi                                 # 0 in front
    if folds:
        side = step(0.75, 1.35, np.abs(b))
        amp = np.maximum(step(1.79, 1.60, z), 0.55 * side * step(1.93, 1.80, z))
        w = 8.5 * b + 1.1 * np.sin(2.3 * b + 0.6) + 3.0 * (1.9 - z) * np.sin(b * 1.7)
        f = 0.0075 * np.abs(np.sin(w * 0.5 + 0.35)) ** 0.8 + 0.0035 * np.sin(w * 1.9 + 1.0)
        r = r + amp * (f - 0.003)
        sweep = np.exp(-(((np.abs(b) - 0.62 - 1.4 * (1.80 - z)) / 0.075) ** 2)) * step(1.845, 1.79, z) * step(1.66, 1.72, z)      # the fold that leaves the cheekbone
        r = r + 0.0045 * sweep
    r = r + lift
    P = np.stack([np.sin(a) * lev * r, y0 - np.cos(a) * lev * r, z + up * r], 1)
    P[:, 2] += drape_z(z, a) * (lev >= 1)
    return P


def on_veil(a, z, lift=0.003):
    """The veil's point straight at azimuth `a` (0 in front, + left) and height `z`."""
    ss = np.linspace(0.02, 1, 500)
    P = veil_at(np.full(500, a), ss, lift)
    return P[np.argmin(np.abs(P[:, 2] - z))]


def veil():
    CG, CT = 1.05, 0.72
    ease = lambda t, k: t - k * np.sin(2 * math.pi * t) / (2 * math.pi)
    warp = lambda us, vs: (0.5 + (us - 0.5) * (0.46 + 0.54 * np.abs(2 * us - 1) ** 1.6), np.interp(vs, [0, 0.10, 0.20, 0.66, 1], [0, 0.10, 0.22, 0.52, 1]))
    surf = lambda u, v, fine: veil_at((u - 0.5) * 2 * math.pi, v)
    surf.out = -1.0

    def paint(u, v, P, n, h):
        a = (u - 0.5) * 2 * math.pi
        c = silk(PEARL, P, n, h, 11)
        # Where the cloth touches, the warmth under it comes through a little.
        q = (P - HEAD_AT) / HU
        x, z = np.abs(q[:, 0]), q[:, 2]
        g = lambda cx, cz, rx, rz: np.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2)) * (q[:, 1] < -4)
        c = mix(c, rgb(0xd6a49c), np.clip(0.42 * g(0, 4.9, 1.9, 0.75) + 0.24 * g(0, 7.9, 0.8, 0.7) + 0.22 * g(4.2, 8.3, 1.6, 1.2) + 0.16 * g(3.1, 10.9, 1.4, 0.7), 0, 0.5))
        c = mix(c, PEARL_SHADE * 0.55, 0.62 * np.exp(-(((x - 3.15) / 1.55) ** 4)) * step(0.26, 0.05, np.abs(z - 10.20 - 0.16 * (x - 3.1) ** 2)) * (q[:, 1] < -4))       # the shadow of the lashes
        c = mix(c, PEARL_SHADE * 0.55, 0.45 * step(0.16, 0.03, np.abs(z - 4.95 - 0.16 * (x / 2.1) ** 2)) * step(2.2, 1.7, x) * (q[:, 1] < -4))
        e, s = (1 - v) * CT * 0.76, u * CG * 1.35
        k = ribbon(s, e - 0.010, 0.034, CG * 1.35 / 38) * (e > 0.010) * (e < 0.044)
        dot = step(0.0018, 0.0011, np.hypot(((s / 0.0145) % 1 - 0.5) * 0.0145, e - 0.050 - 0.0035 * np.sin(s / 0.0145 * math.pi)))
        # Small stars sown over the fall, closer together toward the hem.
        i, j = np.floor(s / 0.040), np.floor(e / 0.040)
        hx, hy = S._hash(i.astype(np.int64), j.astype(np.int64), 0 * i.astype(np.int64), 5), S._hash(i.astype(np.int64), j.astype(np.int64), 0 * i.astype(np.int64), 6)
        dx, dy = np.abs((s / 0.040 - i - 0.2 - 0.6 * hx) * 0.040), np.abs((e / 0.040 - j - 0.2 - 0.6 * hy) * 0.040)
        star = step(0.0042, 0.0032, np.minimum(dx, dy) * 5 + np.maximum(dx, dy)) * (e > 0.062) * (e < 0.30) * (hx * 0.9 + e * 1.6 < 0.8) * ((np.abs(a) > 0.95) | (P[:, 2] < 1.70))
        k = np.maximum.reduce([k, dot, star * 0.9])
        edge = step(0.0095, 0.0085, e)
        c = mix(c, gold(s, e), np.maximum(k, edge * (0.6 + 0.4 * np.sin(s * 900))))
        return dict(col=c, rough=0.50 - 0.18 * k, metal=0.85 * (k > 0.5))
    out = [S.sheet('veil', surf, ((48, 46), (22, 20)), (CG, CT), paint, VEIL_W, closed=True, uvq=warp, density=1.6)]
    inner = lambda u, v, fine: veil_at((u - 0.5) * 2 * math.pi, 0.80 + 0.197 * v, -0.0025 - 0.012 * (1 - v))
    dark = lambda u, v, P, n, h: dict(col=S.cloth(PEARL_SHADE, P, h, seed=13) * 0.55, rough=0.8, metal=0.0)
    inner.out = -1.0
    out.append(S.flip(S.sheet('veil_in', inner, ((24, 5), (14, 3)), (1.2, 0.2), dark, VEIL_W, closed=True, density=0.3)))
    # The thread: from the circlet round the face, together again under the chin, down to the hem.
    ways = [[(0.0, 1.952), (0.42, 1.944), (0.82, 1.916), (1.02, 1.868), (0.96, 1.815), (0.70, 1.768), (0.34, 1.735), (0.0, 1.712)]]
    ways.append([(-a, z) for a, z in ways[0]])
    ways.append([(0.0, z) for z in (1.712, 1.67, 1.63, 1.585, 1.54, 1.495)])
    for i, w in enumerate(ways):
        fine_ = S.rail(w)(np.linspace(0, 1, 13 if i < 2 else 8))
        pts = [on_veil(a, z, 0.0022) for a, z in fine_]
        t = S.tube(pts, [0.0030] * len(pts), (0, -1, 0))
        out.append(S.sheet(f'thread_{i}', S.drape(t, lambda u, v, f: 0 * u, 1.0), ((4, 18 if i < 2 else 9), (3, 9 if i < 2 else 5)), (0.02, 0.4), None, VEIL_W, closed=True, slot=2))
    k0 = on_veil(0.0, 1.712, 0.004)
    out.append(G.gem('gem_chin', k0, 0.0070, 0.0085, VEIL_W, 1.5, slot=2))
    return out


def circlet():
    """A gold band with the pins a lace-maker sets her work with, their heads of pearl."""
    A = np.linspace(-math.pi, math.pi, 121)
    ring = np.array([on_veil(a, 1.953 - 0.006 * math.cos(a), 0.0030) for a in A])
    at = S.rail([tuple(p) for p in ring[::3]])

    def surf(u, v, fine):
        P = at(u)
        b = v * 2 * math.pi
        o = P - np.array([0, 0.0, 0])
        o[:, 2] = 0
        o /= np.linalg.norm(o, axis=1, keepdims=True)
        w = 0.0030 * np.cos(b)
        return P + o * w[:, None] + np.outer(0.0068 * np.sin(b), [0, 0, 1.0])

    def axis(P):
        d = ((P[:, None] - ring[None]) ** 2).sum(2)
        return P - ring[d.argmin(1)]
    G.seen_from(surf, axis, (20, 6))

    def paint(u, v, P, n, h):
        c, r = G.metal(P, 0 * u, 0.0, 21, GOLD, GOLD_DARK)
        x = (u * 48) % 1 - 0.5
        y = np.sin(v * 2 * math.pi)
        k = step(0.10, 0.04, np.abs(np.abs(x) * 1.6 + np.abs(y) * 0.8 - 0.5)) * (np.cos(v * 2 * math.pi) > 0)
        return dict(col=mix(c * 1.05, GOLD_DARK, 0.75 * k), rough=r * 0.7, metal=0.95)
    out = [S.sheet('circlet', surf, ((34, 6), (18, 4)), (0.70, 0.028), paint, 'head', closed=None, density=1.2)]
    pins = []
    for a, l in ((0.0, 0.082), (0.24, 0.066), (0.48, 0.075), (0.72, 0.058), (0.96, 0.066), (1.20, 0.050)):
        for s in ((1,) if a == 0 else (1, -1)):
            p = on_veil(a * s, 1.950, 0.0025)
            q = np.array([math.sin(a * s) * 0.62, -math.cos(a) * 0.30 + 0.10, 0.95])
            pins.append((p, p + q / np.linalg.norm(q) * l))

    def fld(P):
        s = np.full(len(P), 9.0, np.float32)
        for p, q in pins:
            s = np.minimum(s, C.limb(P, tuple(p), tuple(q), 0.0019, 0.0013))
            s = np.minimum(s, C.ball(P, tuple(q), 0.0056))
            m = p + (q - p) * 0.80
            s = np.minimum(s, C.ball(P, tuple(m), (0.0032, 0.0032, 0.0022)))
        return s

    def pp(P, N, b):
        d = np.min([np.linalg.norm(P - q, axis=1) for _, q in pins], axis=0)
        c, r = G.metal(P, b, 0.0004, 22, GOLD, GOLD_DARK)
        w = d < 0.0060
        return dict(col=np.where(w[:, None], IVORY * 1.02, c), rough=np.where(w, 0.16, r * 0.7), metal=np.where(w, 0.0, 0.95))
    lo, hi = G.box_of([p for x in pins for p in x], 0.008)
    out.append(S.clay_part('pins', fld, lo, hi, 0.0021, pp, 'head', (900, 190), density=0.9))
    out.append(G.gem('gem_brow', on_veil(0.0, 1.950, 0.0075), 0.0080, 0.0050, 'head', lean=(0, -1, 0.15), slot=2))
    return out


def plaits():
    """Two gold plaits from under the veil, bound in thread, that end in ivory bobbins."""
    path = [(0.090, -0.078, 1.600), (0.099, -0.106, 1.535), (0.100, -0.130, 1.450), (0.088, -0.128, 1.360), (0.082, -0.124, 1.280), (0.084, -0.134, 1.200), (0.088, -0.146, 1.130)]
    k = 100.0                                                                  # the plait works in centimetres
    ahead = lambda P: np.repeat([[0.1, -1.0, 0.0]], len(P), 0)
    pl = G.Plait([tuple(np.array(p) * k) for p in path], 1.75, 6.5, ahead, n=120, taper=([0, 0.2, 0.85, 1], [0.95, 1, 0.80, 0.55]))
    end = np.array(path[-1]) * k

    def fld(P):
        s = pl.near(P)[0]
        for t in (0.86, 0.90, 0.94):
            c = np.array(S.rail(path)(np.array([t]))[0]) * k
            s = C.melt(s, C.ball(P, tuple(c), (1.05, 0.95, 0.30)), 0.15)
        s = np.minimum(s, C.limb(P, tuple(end), tuple(end + [0.1, -0.2, -1.5]), 0.42, 0.42))
        for z, r in ((-0.6, 0.95), (-1.0, 0.75), (-2.6, 0.62), (-3.4, 0.85), (-4.2, 0.42)):
            s = C.melt(s, C.ball(P, tuple(end + [0.1, -0.2, z]), (r, r, 0.42)), 0.35)
        return s

    def paint(Q, N, b):
        d, i = pl.near(Q)
        s, a = pl.strands(Q, i)
        c = mix(np.repeat(HAIR[None], len(Q), 0), HAIR_LIGHT, np.clip(0.42 + 0.16 * s + 0.35 * np.clip(N @ np.array([0.1, -0.6, 0.7]), 0, 1) ** 3, 0, 1))
        c = c * (1 - 0.35 * np.clip(-b * 0.35, 0, 1))[:, None]
        z = Q[:, 2] - end[2]
        bob = z < -0.25
        c = np.where(bob[:, None], IVORY * (0.9 + 0.1 * np.sin(z * 9))[:, None], c)
        tie = (d > 0.10) & ~bob
        c = np.where(tie[:, None], gold(Q[:, 2] * 0.01, 0 * z), c)
        return dict(col=c, rough=np.where(bob, 0.28, np.where(tie, 0.35, 0.56)), metal=np.where(tie, 0.8, 0.0))
    P = np.array(path) * k
    lo, hi = P.min(0) - [2.4, 2.2, 5.0], P.max(0) + [2.4, 2.2, 1.6]
    W = [('chest', 1.0), ('spine', 0.8), ('neck', 0.3)]
    p = S.clay_part('plait_L', fld, lo, hi, 0.17, paint, W, (1450, 300), scale=1 / k, density=1.1, smart=80)
    return [p, S.mirrored(p)]


# ------------------------------------------------------------------ body and skirts
BROWS = [(1.655, 0.052, 0.050, 0.012), (1.615, 0.098, 0.066, 0.010), (1.570, 0.132, 0.083, 0.006), (1.50, 0.132, 0.098, 0.000), (1.44, 0.126, 0.099, 0.000), (1.36, 0.110, 0.086, 0.003), (1.29, 0.103, 0.081, 0.004), (1.225, 0.110, 0.089, 0.005)]


def bodice():
    CG, CT = 0.74, 0.44
    base = G.ring_base(BROWS)
    seams = (0.09, 0.27, 0.41, 0.59, 0.73, 0.91)

    def height(u, v, fine):
        d = np.min([np.abs((u - q + 0.5) % 1 - 0.5) for q in seams], axis=0) * CG
        h = -0.0022 * step(0.006, 0, d) + 0.0018 * step(0.012, 0.007, d) * step(0.002, 0.005, d)
        if fine:
            h = h + 0.0006 * np.sin(u * 2 * math.pi * 120)
        return h

    def paint(u, v, P, n, h):
        s, t = u * CG, v * CT
        c = silk(PEARL, P, n, h, 31)
        d = np.min([np.abs((u - q + 0.5) % 1 - 0.5) for q in seams], axis=0) * CG
        front = np.abs(u - 0.5) * CG
        # A stomacher strung like a loom: warp threads, and the weft that has climbed half way up it.
        w = 0.030 + 0.075 * np.clip(1 - v * 1.05, 0, 1) ** 0.8
        on = step(0.0008, -0.0008, front - w)
        c = mix(c, silk(LILAC_DARK, P, n, h, 32, LILAC), on)
        warp = step(0.0009, 0.0004, np.abs(((s / 0.0085) % 1 - 0.5) * 0.0085))
        weft = step(0.0011, 0.0005, np.abs(((t / 0.0062 + 0.5 * (np.floor(s / 0.0085) % 2)) % 1 - 0.5) * 0.0062)) * step(0.50, 0.56, v)
        k = np.maximum(warp * 0.85, weft) * on
        k = np.maximum(k, step(0.0024, 0.0016, np.abs(front - w)))
        k = np.maximum(k, step(0.0011, 0.0005, np.abs(d - 0.009)))
        zig = step(0.0010, 0.0005, np.abs(front - w - 0.008 - 0.0030 * np.sin(t / 0.013 * 2 * math.pi)))
        k = np.maximum(k, zig)
        c = mix(c, gold(s, t), k)
        return dict(col=c, rough=0.52 - 0.18 * k, metal=0.85 * (k > 0.5))
    W = [('chest', 1.0), ('spine', 1.0), ('neck', 0.4), ('clavicle_L', 0.5), ('clavicle_R', 0.5), ('hips', 0.5)]
    out = [S.sheet('bodice', S.drape(base, height, 1.0), ((30, 13), (16, 7)), (CG, CT), paint, W, closed=True, density=1.0)]
    out.append(G.gem('gem_heart', np.array([0, -0.1030, 1.452]), 0.0085, 0.0115, 'chest', 1.5, slot=2))
    return out


def _gown(u, z, off):
    from heroes import ilune as B
    g = np.array(B.GOWN_PROFILE)[::-1]
    a = u * 2 * math.pi
    rx, ry, dy = (np.interp(z, g[:, 0], g[:, i]) for i in (1, 2, 3))
    return np.stack([np.sin(a) * (rx + off), np.cos(a) * (ry + off) + dy, z], 1)


def pleats(u, v, n, seed):
    a = u * 2 * math.pi
    w = n * a + 1.3 * np.sin(3 * a + seed) + 0.8 * np.sin(5 * a + 2 * seed) + 0.9 * np.sin(v * 3 + seed)
    return (0.5 + 0.5 * np.sin(w)) ** 1.4


def skirts():
    """The gown to the floor; over it a skirt to the shin; over that one open in front, longer behind. Pearl over lilac over dusk."""
    W = [('hips', 0.5), ('spine', 0.4), ('skirt_F', 1.0), ('skirt_L', 1.0), ('skirt_B', 1.0), ('skirt_R', 1.0)]
    out = []

    def layer(name, top, hem, off, flare, n, tone, light, band, lods, seed, gape=None, dens=0.75):
        L = float(top - 0.5 * (hem(np.array([0.0]))[0] + hem(np.array([0.5]))[0]))
        CG = 1.40

        def wide(u, v):
            if gape is None:
                return u
            g = gape(v) / (2 * math.pi)
            return (0.5 + g + u * (1 - 2 * g)) % 1.0

        def base(u, v):
            q = wide(u, v)
            return _gown(q, top - (top - hem(q)) * v, off + flare * v)

        def height(u, v, fine):
            h = pleats(wide(u, v), v, n, seed) * (0.0015 + 0.0165 * v ** 0.8)
            e = (1 - v) * L
            return h + 0.0016 * step(band + 0.004, band, e)

        def paint(u, v, P, nn, h):
            q = wide(u, v)
            s, e = q * CG, (1 - v) * L
            c = silk(tone, P, nn, h, seed, light)
            on = step(band + 0.0006, band - 0.0006, e)
            c = mix(c, silk(LILAC_DARK, P, nn, h, seed + 1, LILAC), on)
            k = ribbon(s, e, band, CG / round(CG / (band * 1.1))) * on
            for x in (band + 0.012, band + 0.018):
                k = np.maximum(k, step(0.0011, 0.0005, np.abs(e - x)))
            tip = ((s / (band * 1.1)) % 1 - 0.5) * band * 1.1                      # a lace of points above the band
            k = np.maximum(k, step(0.0011, 0.0005, np.abs(e - band - 0.020 - 0.60 * np.maximum(band * 0.5 - np.abs(tip) * 1.0, 0))))
            k = np.maximum(k, step(0.0030, 0.0022, np.hypot(tip, e - band - 0.034 - band * 0.30)))
            thr = step(0.0010, 0.0005, np.abs(((s / (CG / 60)) % 1 - 0.5) * CG / 60)) * (e > band + 0.05 + band * 0.4) * 0.35 * step(0.02, 0.2, v)
            c = mix(c, gold(s, e), np.maximum(k, thr))
            if gape is not None:
                x = np.minimum(u, 1 - u) * CG * 0.85
                kk = np.maximum(step(0.0026, 0.0016, np.abs(x - 0.004)), step(0.0011, 0.0005, np.abs(x - 0.012)))
                c, k = mix(c, gold(s, e), kk), np.maximum(k, kk)
            return dict(col=c, rough=0.52 - 0.18 * k, metal=0.85 * (k > 0.5))
        f = S.drape(base, height, 1.0)
        if gape is None:
            return S.sheet(name, f, lods, (CG * 0.85, L), paint, W, closed=True, density=dens)
        g = lambda u, v, fine: f(u, v, fine)
        G.seen_from(g, lambda P: P * [1, 1, 0] - [0, 0.012, 0], (24, 6))
        return S.sheet(name, g, lods, (CG * 0.85, L), paint, W, closed=None, density=dens)
    back = lambda u: 0.5 + 0.5 * np.cos(u * 2 * math.pi)                         # 1 at the back
    out.append(layer('gown', 0.52, lambda u: 0.085 - 0.022 * back(u) ** 2, 0.0, 0.0, 13, LILAC, PEARL, 0.066, ((52, 11), (26, 6)), 41))
    out.append(layer('skirt_mid', 0.90, lambda u: 0.335 - 0.03 * back(u), 0.006, 0.010, 12, PEARL * 0.45 + LILAC * 0.50, PEARL_LIGHT, 0.044, ((48, 11), (24, 6)), 44))
    out.append(layer('skirt_top', 1.245, lambda u: 0.640 - 0.150 * back(u) ** 1.5, 0.010, 0.020, 11, PEARL, PEARL_LIGHT, 0.038, ((46, 13), (24, 7)), 47, gape=lambda v: np.radians(4 + 24 * np.asarray(v) ** 1.2), dens=0.9))
    # What shows in the opening of the top one.
    out.append(layer('skirt_in', 1.245, lambda u: 0.86 + 0 * u, 0.002, 0.004, 12, PEARL * 0.80, PEARL, 0.020, ((22, 4), (14, 2)), 49, dens=0.45))
    return out


def girdle():
    """A gold girdle with a shuttle for a clasp; reels of ivory hang round it, each with its own thread."""
    z = 1.236
    CG = 0.74
    W = [('hips', 1.0), ('spine', 1.0)]

    def base(u, v):
        a, t = u * 2 * math.pi, (v - 0.5) * 2
        r = 0.0045 * (1 - t ** 4)
        return np.stack([np.sin(a) * (0.1275 + r), np.cos(a) * (0.1045 + r) + 0.0044, z - 0.018 * t - 0.012 * np.clip(-np.cos(a), 0, 1) ** 3 * 1.0], 1)

    def paint(u, v, P, n, h):
        s, e = u * CG, v * 0.036
        c, r = G.metal(P, 0 * u, 0.0, 51, GOLD, GOLD_DARK)
        k = ribbon(s, e, 0.036, CG / 20)
        return dict(col=mix(LILAC_DARK * np.ones((len(u), 1)), c * 1.1, np.maximum(k, step(0.0055, 0.0045, np.minimum(e, 0.036 - e)))), rough=np.where(k > 0.5, r * 0.7, 0.55), metal=0.95 * k)
    out = [S.sheet('girdle', S.drape(base, lambda u, v, f: 0 * u, 1.0), ((32, 4), (18, 2)), (CG, 0.036), paint, W, closed=True, density=1.35)]
    o = np.array([0, -0.1140, z - 0.012])

    def clasp(P):
        q = P - o.astype(np.float32)
        x = np.abs(q[:, 0])
        half = np.interp(x, [0, 0.025, 0.045, 0.062], [0.0145, 0.0130, 0.0075, 0.0012])
        s = np.maximum(np.sqrt(q[:, 2] ** 2 + (q[:, 1] * 1.4) ** 2) - half, x - 0.064) * 0.85
        s = np.maximum(s, -(np.maximum(np.maximum(x - 0.026, np.abs(q[:, 2]) - 0.0070), q[:, 1] + 0.004)))
        s = np.minimum(s, C.limb(q, (-0.024, -0.004, 0), (0.024, -0.004, 0), 0.0058, 0.0058))
        return s

    def cp(P, N, b):
        q = P - o
        wound = (np.abs(q[:, 0]) < 0.0245) & (np.abs(q[:, 2]) < 0.0062)
        tip = np.abs(q[:, 0]) > 0.048
        c = G.wood(P, (1, 0, 0), b, 0.0007, 52, WOOD * 1.3, WOOD_DARK)
        m, mr = G.metal(P, b, 0.0006, 53, GOLD, GOLD_DARK)
        c = np.where(tip[:, None], m, np.where(wound[:, None], GOLD * (0.75 + 0.25 * np.sin(q[:, 0] * 3600))[:, None], c))
        return dict(col=c, rough=np.where(tip, mr * 0.8, np.where(wound, 0.4, 0.35)), metal=np.where(tip | wound, 0.8, 0.0))
    out.append(S.clay_part('clasp', clasp, o - [0.067, 0.016, 0.018], o + [0.067, 0.014, 0.018], 0.0023, cp, W, (420, 100), density=1.2))
    tones = (rgb(0xe0b25c), rgb(0x8d6fc0), rgb(0xf0e8fa), rgb(0xb0506a), rgb(0x5f86b8), rgb(0xe0b25c))
    for i, (az, dz) in enumerate(((44, -0.075), (70, -0.090), (100, -0.078), (-44, -0.080), (-70, -0.092), (-100, -0.076))):
        a = math.radians(az)
        c0 = np.array([math.sin(a) * 0.170, -math.cos(a) * 0.146 + 0.006, z + dz])
        out_ = np.array([math.sin(a), -math.cos(a), 0])
        along = np.array([math.cos(a), math.sin(a), 0]) * 0.18 + np.array([0, 0, 1.0])
        along /= np.linalg.norm(along)
        hang = np.array([math.sin(a) * 0.1330, -math.cos(a) * 0.110 + 0.0044, z - 0.010])

        def reel(P, c0=c0, along=along, hang=hang):
            q = P - c0.astype(np.float32)
            t = q @ along.astype(np.float32)
            r = np.sqrt(np.maximum((q * q).sum(1) - t * t, 0))
            s = np.maximum(r - 0.0125 - 0.0020 * np.cos(np.clip(t / 0.017, -1, 1) * math.pi / 2), np.abs(t) - 0.018)
            for k in (1, -1):
                s = np.minimum(s, np.maximum(r - 0.0165, np.abs(t - 0.0200 * k) - 0.0032))
                s = np.minimum(s, np.maximum(r - 0.0090, np.abs(t - 0.0250 * k) - 0.0030))
            return np.minimum(s, C.limb(P, tuple(c0 + along * 0.026), tuple(hang), 0.0020, 0.0020))

        def rp(P, N, b, c0=c0, along=along, i=i):
            q = P - c0
            t = q @ along
            r = np.sqrt(np.maximum((q * q).sum(1) - t * t, 0))
            wound = (np.abs(t) < 0.0169) & (r < 0.0152)
            cord = t > 0.0285
            c = IVORY * (0.86 + 0.14 * np.sin(r * 2400))[:, None] * (1 - 0.4 * np.clip(-b * 0.0012, 0, 1))[:, None]
            c = np.where(wound[:, None], tones[i] * (0.62 + 0.38 * np.sin(t * 3300))[:, None], np.where(cord[:, None], GOLD * 0.9, c))
            return dict(col=c, rough=np.where(wound, 0.42, 0.26), metal=0.0)
        lo, hi = G.box_of([c0 - along * 0.030, c0 + along * 0.030, hang], 0.019)
        out.append(S.clay_part(f'reel_{i}', reel, lo, hi, 0.0030, rp, [('hips', 1.0), ('spine', 0.4)], (210, 60), density=0.8))
    return out


def train():
    """It follows her over the floor, and on it, in gold, the plan of the prison she wove: three walls, six gates, a wheel in the middle."""
    from heroes import ilune as B
    path = np.array([tuple(p) for p in B.TRAIN_PATH])
    L = float(np.linalg.norm(np.diff(path, axis=0), axis=1).sum())
    way = S.rail([tuple(p) for p in path])
    tt = np.linspace(0, 1, 400)
    Pt = way(tt)
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Pt, axis=0), axis=1))])
    kn = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    mid = float(np.interp(0.565, Pt[200:, 1], arc[200:]))
    W = [('hips', 1.0), ('train_01', 1.0), ('train_02', 1.0), ('train_03', 1.0)]
    away = lambda z: 0.046 * step(0.07, 0.24, z) * step(1.12, 0.80, z)          # clear of the skirts' folds
    out = []
    for name, end, share, lift, tone, light, lods in (('train', 1.0, 1.0, 0.0, PEARL * 0.92, PEARL_LIGHT, ((14, 20), (8, 10))), ('train_top', 0.70, 0.62, 0.011, PEARL, PEARL_LIGHT, ((10, 12), (6, 7)))):
        def half(v, end=end, share=share):
            w = np.interp(v * end * arc[-1], kn, B.TRAIN_WIDTHS) * share
            return w * np.sqrt(np.clip((1 - v) / 0.10, 0.02, 1)) if end < 1 else np.maximum(w, 0.10 * np.sqrt(np.clip((1 - v) / 0.09, 0.0004, 1)))

        def base(u, v, end=end, lift=lift, half=half):
            x = (u - 0.5) * 2
            P = way(np.interp(v * end * arc[-1], arc, tt))
            up = np.clip((P[:, 2] - 0.1) / 1.0, 0, None)
            Q = np.stack([x * half(v), P[:, 1] + 0.06 * (1 - x * x) * up + lift + 0.010 * up + away(P[:, 2]), P[:, 2] + lift * (P[:, 2] < 0.10)], 1)
            return Q

        def height(u, v, fine, end=end):
            x = (u - 0.5) * 2
            z = way(np.interp(v * end * arc[-1], arc, tt))[:, 2]
            hang = step(0.06, 0.30, z)
            return (0.5 + 0.5 * np.sin(x * 11 + 0.8 * np.sin(v * 9))) * (0.003 + 0.010 * hang) * step(1, 0.85, np.abs(x))

        def paint(u, v, P, n, h, end=end, half=half, tone=tone, light=light, name=name):
            x, t = (u - 0.5) * 2 * half(v), v * end * arc[-1]
            e = np.minimum(half(v) - np.abs(x), (1 - v) * end * arc[-1])
            c = silk(tone, P, n, h, 61, light)
            k = np.maximum(ribbon(t, e, 0.026, 0.030) * (e < 0.026), step(0.0012, 0.0006, np.abs(e - 0.031)))
            if name == 'train':
                q, a = np.hypot(x, t - mid), np.arctan2(x, t - mid)
                thin = lambda d, w=0.0014: step(w, w * 0.5, np.abs(d))
                w6 = (a / (2 * math.pi) * 6) % 1 - 0.5
                gate = np.abs(w6) * 2 * math.pi / 6
                plan = np.zeros(len(u))
                for R, g, w in ((0.150, 0.075, 0.0022), (0.105, 0.0, 0.0014), (0.098, 0.0, 0.0011), (0.058, 0.12, 0.0018)):
                    plan = np.maximum(plan, thin(q - R, w) * ((gate * R > 0.012) if g else 1))
                w6b = ((a / (2 * math.pi) * 6 + 0.5) % 1 - 0.5) * 2 * math.pi / 6 * q
                plan = np.maximum(plan, thin(w6b, 0.0018) * (q > 0.105) * (q < 0.150))
                w12 = ((a / (2 * math.pi) * 12) % 1 - 0.5) * 2 * math.pi / 12 * q
                plan = np.maximum(plan, thin(w12, 0.0010) * (q > 0.014) * (q < 0.058))
                plan = np.maximum(plan, thin(np.hypot(np.abs(w6) * 2 * math.pi / 6 * 0.127, q - 0.127) - 0.012, 0.0012))
                plan = np.maximum(plan, step(0.0110, 0.0100, q) * step(0.0050, 0.0060, q))
                run = thin(np.abs(x) - 0.045 - 0.018 * np.sin(t * 26), 0.0011) * (t < mid - 0.165)
                k = np.maximum(k, np.maximum(plan, run) * (e > 0.034))
            else:
                k = np.maximum(k, step(0.0011, 0.0005, np.abs(((x / 0.020) % 1 - 0.5) * 0.020)) * 0.5 * (e > 0.036))
            c = mix(c, gold(x, t), k)
            return dict(col=c, rough=0.52 - 0.18 * k, metal=0.85 * (k > 0.5))
        f = S.drape(base, height, 1.0)
        g = lambda u, v, fine, f=f: f(u, v, fine)
        G.seen_from(g, lambda P: np.repeat([[0, 0.7, 0.7]], len(P), 0), (6, 24))
        out.append(S.sheet(name, g, lods, (0.46 if end == 1 else 0.28, L * end), paint, W, closed=None, adjacent=True, density=1.0 if end == 1 else 0.6))

    def out_base(u, v):
        x = (u - 0.5) * 2
        P = way(np.interp(v * arc[-1], arc, tt))
        up = np.clip((P[:, 2] - 0.1) / 1.0, 0, None)
        w = np.maximum(np.interp(v * arc[-1], kn, B.TRAIN_WIDTHS), 0.10 * np.sqrt(np.clip((1 - v) / 0.09, 0.0004, 1))) * 0.985
        return np.stack([x * w, P[:, 1] + 0.06 * (1 - x * x) * up - 0.004 * (up > 0) + away(P[:, 2]), P[:, 2] - 0.006 * (P[:, 2] < 0.10)], 1)
    b0 = lambda u, v, fine: out_base(u, v)
    G.seen_from(b0, lambda P: np.repeat([[0, -0.7, -0.7]], len(P), 0), (4, 24))
    out.append(S.sheet('train_in', b0, ((4, 12), (3, 6)), (0.3, L * 0.6), lambda u, v, P, n, h: dict(col=S.cloth(LILAC_DARK, P, h, seed=66), rough=0.8, metal=0.0), W, closed=None, adjacent=True, density=0.3))
    return out


# ------------------------------------------------------------------ arms
def sleeves(J):
    from heroes import ilune as B
    out = []
    sets = [('up', np.array(J['shoulder_L']), np.array(J['elbow_L']), np.array(J['wrist_L']), (0.047, 0.041, 0.033, 0.0285), 0.044, [('clavicle_L', 0.8), ('chest', 0.4), ('upperarm_L', 1.0), ('forearm_L', 1.0)], 'forearm_L'),
            ('low', np.array(B.SHOULDER2), np.array(B.ELBOW2), np.array(B.WRIST2), (0.041, 0.036, 0.030, 0.0260), 0.034, [('spine', 0.8), ('chest', 0.3), ('upperarm2_L', 1.0), ('forearm2_L', 1.0)], 'forearm2_L')]
    for name, sh, el, wr, (r0, r1, r2, r3), inset, W, fore in sets:
        d = (el - sh) / np.linalg.norm(el - sh)
        d2 = (wr - el) / np.linalg.norm(wr - el)
        path = [sh - d * inset, sh - d * inset * 0.60, sh + d * 0.02, (sh + el) / 2, el, el + (wr - el) * 0.5, wr - d2 * 0.018]
        radii = [(0.004, 0.004), (r0 * 0.80, r0 * 0.86), (r0, r0 * 1.04), (r1, r1), (r2 * 1.06, r2 * 1.10), (r2 * 0.96, r2), (r3, r3)]
        L = float(np.linalg.norm(np.diff(np.array(path), axis=0), axis=1).sum())
        CG = 0.22
        F = S.Folds()
        kel = 0.52 * L
        for i, (u, t, l, h) in enumerate(((0.5, kel, .09, .006), (0.42, kel + 0.02, .09, .006), (0.58, kel - 0.02, .09, .006), (0.0, kel + 0.03, .07, .004), (0.1, 0.10, .08, .005), (0.6, 0.13, .08, .005), (0.3, 0.17, .07, .004), (0.8, 0.20, .07, .004), (0.2, kel + 0.10, .06, .003), (0.7, kel + 0.14, .06, .003))):
            F.add([(u * CG - l * 0.6, t + 0.014 * (1 if i % 2 else -1)), (u * CG, t), (u * CG + l * 0.6, t - 0.010 * (1 if i % 2 else -1))], 0.011, h, 1.0, (0.4, 0.4))

        def paint(u, v, P, n, h, L=L, kel=kel):
            s, t = u * CG, v * L
            c = silk(PEARL, P, n, h, 71)
            k = np.zeros(len(u))
            for z in (0.30 * L, kel + 0.045):                                     # bands above and below the elbow
                e = t - z
                k = np.maximum(k, ribbon(s, e, 0.024, CG / 9) * (e > 0) * (e < 0.024))
            x = np.abs((u - 0.25 + 0.5) % 1 - 0.5) * CG                             # a row of small buttons to the wrist
            k = np.maximum(k, step(0.0030, 0.0022, np.hypot(x, ((t / 0.0135) % 1 - 0.5) * 0.0135)) * (t > kel + 0.085))
            helix = step(0.0010, 0.0005, np.abs((((t / 0.055) + u) % 1 - 0.5) * 0.055)) * (t < 0.29 * L) * step(0.05, 0.10, t)
            k = np.maximum(k, helix * 0.8)
            return dict(col=mix(c, gold(s, t), k), rough=0.52 - 0.18 * k, metal=0.85 * (k > 0.5))
        p = G.tube_part(f'sleeve_{name}_L', path, radii, ((13, 14), (8, 7)), (CG, L), paint, W, lambda u, v, fine, F=F, L=L: F(u * CG, v * L, wrap=CG), density=0.85)
        out += [p, S.mirrored(p)]
        a0, a1 = wr - d2 * 0.044, wr - d2 * 0.006
        cr = r3 + 0.0040

        def cp(u, v, P, n, h):
            c, r = G.metal(P, 0 * u, 0.0, 72, GOLD, GOLD_DARK)
            k = ribbon(u * 0.21, v * 0.040, 0.040, 0.21 / 6)
            rim = step(0.12, 0.10, np.minimum(v, 1 - v))
            return dict(col=c * (0.42 + 0.63 * np.maximum(k, rim))[:, None], rough=r * 0.75, metal=0.95)
        q = G.tube_part(f'cuff_{name}_L', [a0, a0 + d2 * 0.004, (a0 + a1) / 2, a1 - d2 * 0.004, a1], [cr * 0.90, cr * 1.06, cr, cr * 1.08, cr * 0.90], ((14, 6), (9, 3)), (0.21, 0.044), cp, [(fore, 1.0)], density=1.0)
        out += [q, S.mirrored(q)]
    return out


def hands(J):
    """Long hands in dark gloves; along the back of every finger a gold thread."""
    from heroes import ilune as B
    out = []
    ups = dict(k=1.05, wide=0.84, thick=0.84, finger=1.30, slim=0.84)
    lows = dict(k=0.86, wide=0.90, thick=0.90, finger=1.25, slim=0.86, frame=(tuple(B.WRIST2), tuple(B.D2), tuple(B.N2), tuple(B.E2)), curl=0.85)
    for name, kw, W, budget in (('hand_L', ups, [(b + '_L', 1.0) for b in ('forearm', 'hand', 'thumb_01', 'thumb_02', 'index_01', 'index_02', 'fingers_01', 'fingers_02')], (1750, 560)),
                                ('hand2_L', lows, [('hand2_L', 1.0), ('forearm2_L', 0.5)], (1250, 380))):
        fld, w, d, n, R, K = G.hand_field(J, **kw)

        def paint(Q, N, b, w=w, R=R, K=K, n=n):
            L = (Q - w) @ R / K
            c = G.hide(GLOVE, Q, np.clip(b * 0.003, -0.4, 0.4), 81, 0.5, 0.5)
            back = step(-0.25, -0.55, N @ n)
            y = L[:, 1]
            near = np.min([np.abs(y - q * 1.03) for q in (0.0235, 0.0045, -0.0145, -0.0320)], axis=0)
            k = step(0.0016, 0.0009, near) * back * (L[:, 0] > 0.050)
            q = np.hypot(L[:, 0] - 0.045, y + 0.004)
            k = np.maximum(k, np.maximum(step(0.0014, 0.0007, np.abs(q - 0.0135)), step(0.0045, 0.0035, q)) * back)
            for x in (0.118, 0.150):
                k = np.maximum(k, step(0.0022, 0.0014, np.abs(L[:, 0] - x)))
            return dict(col=mix(c, gold(L[:, 0], y), k), rough=0.48 - 0.14 * k, metal=0.85 * (k > 0.5))
        reach = 0.28 if name == 'hand_L' else 0.20
        lo, hi = np.minimum(w, w + d * reach) - 0.085, np.maximum(w, w + d * reach) + 0.085
        dense = lambda V, w=w, d=d: np.clip(0.30 + 0.70 * step(0.07, 0.10, (V - w) @ d), 0, 1)
        p = S.clay_part(name, fld, lo, hi, 0.0031, paint, W, budget, dense=dense, smart=66, adjacent=True, density=0.95, keep_if=lambda m, w=w, d=d: (m - w) @ d > -0.032)
        out += [p, S.mirrored(p)]
    return out


def shuttles():
    """Two shuttles of dark wood tipped with gold, and the weft between them: one strong line of light, two fine ones."""
    from heroes import ilune as B
    c0, e2, n2 = np.array(B.SHUTTLE_L), np.array(B.E2), np.array(B.N2)
    d2 = np.cross(e2, n2)
    R = np.stack([e2, d2, n2], 1).astype(np.float32)

    def fld(P):
        q = (P - c0.astype(np.float32)) @ R
        x = np.abs(q[:, 0])
        half = np.interp(x, [0, 0.030, 0.055, 0.075, 0.084], [0.0155, 0.0145, 0.0095, 0.0032, 0.0008])
        s = np.maximum(np.sqrt(q[:, 1] ** 2 + (q[:, 2] * 1.35) ** 2) - half, x - 0.086) * 0.85
        s = np.maximum(s, -(np.maximum(np.maximum(x - 0.032, np.abs(q[:, 1]) - 0.0080), -q[:, 2] - 0.030)))
        return np.minimum(s, C.limb(q, (-0.031, 0, 0), (0.031, 0, 0), 0.0070, 0.0070))

    def paint(P, N, b):
        q = (P - c0) @ R
        x = np.abs(q[:, 0])
        wound = (x < 0.0300) & (np.hypot(q[:, 1], q[:, 2]) < 0.0076)
        tip = x > 0.060
        inlay = np.abs(x - 0.046) < 0.0018
        c = G.wood(P, tuple(e2), b, 0.0007, 91, WOOD * 1.25, WOOD_DARK)
        m, mr = G.metal(P, b, 0.0006, 92, GOLD, GOLD_DARK)
        c = np.where((tip | inlay)[:, None], m, np.where(wound[:, None], GOLD * (0.7 + 0.3 * np.sin(q[:, 0] * 3300))[:, None], c))
        return dict(col=c, rough=np.where(tip | inlay, mr * 0.8, 0.34), metal=np.where(tip | inlay, 0.95, 0.0))
    lo, hi = G.box_of([c0 - e2 * 0.090, c0 + e2 * 0.090], 0.020)
    p = S.clay_part('shuttle_L', fld, lo, hi, 0.0030, paint, 'hand2_L', (360, 90), density=1.0)
    out = [p, S.mirrored(p)]
    a, b = np.array(B.SHUTTLE_L), np.array(B.SHUTTLE_R)
    for i, (y, r) in enumerate(((0.0, 0.0044), (0.013, 0.0018), (-0.013, 0.0018))):
        t = S.tube([a + [0, y, 0], (a + b) / 2 + [0, y * 0.3, 0], b + [0, y, 0]], [r] * 3, (0, 0, 1))
        out.append(S.sheet(f'weft_{i}', S.drape(t, lambda u, v, f: 0 * u, 1.0), ((5 if i == 0 else 3, 2), (4 if i == 0 else 3, 1)), (0.02, 0.4), None, 'weft', closed=True, slot=1))
    return out


# ------------------------------------------------------------------ the wheel
def wheel():
    from heroes import ilune as B
    c, R0 = np.array(B.HALO_C), B.HALO_R
    out = []
    ang = lambda k, n, o=0.0: math.radians(90 + o + 360.0 / n * k)
    at = lambda a, r, y=0.0: c + np.array([math.cos(a) * r, y, math.sin(a) * r])

    def rim(P):
        q = P - c.astype(np.float32)
        r, a, y = np.hypot(q[:, 0], q[:, 2]), np.arctan2(q[:, 2], q[:, 0]), np.abs(q[:, 1])
        s = np.maximum(np.maximum(np.abs(r - R0) - 0.0165, y - 0.0130), (np.abs(r - R0) + y) * 0.7071 - 0.0168)
        s = np.minimum(s, np.maximum(np.abs(r - R0) - 0.0060, y - 0.0155))
        n = 24
        w = ((a / (2 * math.pi) * n) % 1 - 0.5) * 2 * math.pi / n * R0
        tooth = np.maximum(np.maximum(np.abs(w) - 0.0125 + 0.32 * (r - R0 - 0.012), y - 0.0085), np.maximum(r - R0 - 0.0330, R0 - r))
        s = np.minimum(s, tooth)
        for k in range(6):                                                       # bosses that hold the lights
            s = np.minimum(s, C.limb(P, tuple(at(ang(k, 6, 30), R0, -0.017)), tuple(at(ang(k, 6, 30), R0, 0.010)), 0.0185, 0.0185) - 0.0)
        return s

    def rp(P, N, b):
        q = P - c
        r, a = np.hypot(q[:, 0], q[:, 2]), np.arctan2(q[:, 2], q[:, 0])
        s = a * R0
        w = G.wood(P, (0, 1, 0), b, 0.0010, 101, WOOD, WOOD_DARK)
        seam = step(0.0016, 0.0008, np.abs(((a / (2 * math.pi) * 6 + 0.25) % 1 - 0.5) * 2 * math.pi / 6 * R0))
        w = w * (1 - 0.7 * seam)[:, None]
        m, mr = G.metal(P, b, 0.0008, 102, GOLD, GOLD_DARK)
        ivory = r > R0 + 0.0150
        inlay = np.abs(r - R0) < 0.0062
        eng = step(0.0019, 0.0010, np.abs(np.abs(((s / 0.0380) % 1 - 0.5) * 0.0380) * 0.42 - np.abs(r - R0)))
        edge = np.abs(np.abs(r - R0) - 0.0112) < 0.0014
        boss = np.min([np.linalg.norm((P - at(ang(k, 6, 30), R0)) * [1, 0, 1], axis=1) for k in range(6)], axis=0) < 0.0195
        col = np.where(ivory[:, None], IVORY * (0.80 + 0.20 * np.clip(0.5 + b * 0.001, 0, 1))[:, None], w)
        gild = (inlay | edge | boss) & ~(ivory & ~boss)
        col = np.where(gild[:, None], m * (1 - 0.6 * eng * inlay * ~boss)[:, None], col)
        return dict(col=col, rough=np.where(gild, mr * 0.8, np.where(ivory, 0.32, 0.5)), metal=np.where(gild, 0.95, 0.0))
    e = np.array([R0 + 0.036, 0.040, R0 + 0.036])
    out.append(S.clay_part('rim', rim, c - e, c + e, 0.0050, rp, 'halo', (2900, 700), smart=50, density=0.95))
    for k in range(6):
        out.append(G.gem(f'light_{k}', at(ang(k, 6, 30), R0, -0.0370), 0.0125, 0.0105, 'halo', lean=(0, -1, 0), slot=2, n=8))

    def lathe(name, a, r0, r1, prof, lods, paint, weights='halo', dens=0.8):
        p = [at(a, r0 + (r1 - r0) * t) for t in np.linspace(0, 1, len(prof))]
        return G.tube_part(name, p, prof, lods, (0.06, r1 - r0), paint, weights, hint=(0, -1, 0), density=dens)

    def turned(u, v, P, n, h):
        w = G.wood(P, (0, 0, 1), 0 * u, 0.001, 104, WOOD * 1.25, WOOD_DARK)
        m = G.metal(P, 0 * u, 0.0, 105, GOLD, GOLD_DARK)[0]
        k = np.max([step(0.018, 0.012, np.abs(v - q)) for q in (0.10, 0.30, 0.70, 0.90)], axis=0)
        return dict(col=mix(w, m, k), rough=0.42 - 0.1 * k, metal=0.9 * (k > 0.5))
    prof = [0.0085, 0.0110, 0.0070, 0.0125, 0.0085, 0.0075, 0.0085, 0.0125, 0.0070, 0.0105, 0.0085]
    for k in range(6):
        q = lathe(f'spoke_{k}', ang(k, 6), 0.040, R0 - 0.012, prof, ((7, 14), (5, 5)), turned)
        q.share = 'spoke'
        out.append(q)
    thread = lambda u, v, P, n, h: dict(col=gold(v * 0.2, u * 0.01), rough=0.35, metal=0.8)
    for k in range(24):
        if k % 4 == 0:
            continue
        q = lathe(f'warp_{k}', ang(k, 24), 0.046, R0 - 0.014, [0.0016, 0.0016], ((3, 1), (3, 1) if k % 2 == 0 else None), thread, dens=0.3)
        q.share = 'warp'
        out.append(q)
    # The cloth begun in it: rounds of weft, each one shorter than the last.
    for i, (r, a0, a1) in enumerate(((0.066, 0, 360), (0.082, 0, 360), (0.098, 0, 360), (0.114, 20, 340), (0.130, 40, 320), (0.146, 70, 290), (0.162, 105, 260), (0.178, 140, 215))):
        n = max(4, int((a1 - a0) / 15))
        p = [at(math.radians(90 + t), r, 0.0022 * (1 if j % 2 else -1)) for j, t in enumerate(np.linspace(a0, a1, n + 1))]
        t = S.tube(p, [0.0028] * len(p), (0, -1, 0))
        out.append(S.sheet(f'round_{i}', S.drape(t, lambda u, v, f: 0 * u, 1.0), ((3, n), (3, max(3, n // 2)) if i % 2 == 0 else None), (0.02, r * math.radians(a1 - a0)), lambda u, v, P, nn, h, i=i: dict(col=np.where((i % 3 == 1), LILAC, GOLD) * (0.75 + 0.25 * np.sin(v * 900))[:, None], rough=0.45, metal=0.4), 'halo', closed=True, density=0.35))

    def hub(P):
        q = P - c.astype(np.float32)
        r, y = np.hypot(q[:, 0], q[:, 2]), q[:, 1]
        half = np.interp(y, [-0.044, -0.036, -0.026, -0.016, 0.016, 0.028, 0.040], [0.012, 0.022, 0.026, 0.050, 0.050, 0.030, 0.022])
        a = np.arctan2(q[:, 2], q[:, 0])
        return np.maximum(r - half - 0.0018 * np.cos(a * 12) * (r > 0.035), np.maximum(-0.044 - y, y - 0.040)) * 0.7

    def hp(P, N, b):
        q = P - c
        r, a = np.hypot(q[:, 0], q[:, 2]), np.arctan2(q[:, 2], q[:, 0])
        w = G.wood(P, (0, 1, 0), b, 0.0010, 106, WOOD * 1.2, WOOD_DARK)
        m, mr = G.metal(P, b, 0.0008, 107, GOLD, GOLD_DARK)
        k = (r < 0.029) | (np.abs(r - 0.043) < 0.0022)
        petal = step(0.0012, 0.0006, np.abs(r - 0.034 - 0.004 * np.cos(a * 6)))
        return dict(col=np.where(k[:, None], m, mix(w, m, petal)), rough=np.where(k, mr * 0.8, 0.42), metal=np.where(k, 0.95, 0.9 * (petal > 0.5)))
    out.append(S.clay_part('hub', hub, c - [0.056, 0.048, 0.056], c + [0.056, 0.044, 0.056], 0.0036, hp, 'halo', (460, 120), density=1.1))
    out.append(G.gem('gem_hub', c + [0, -0.047, 0], 0.0135, 0.0110, 'halo', lean=(0, -1, 0), slot=2, n=8))
    # The mast that carries it.
    mast = [(0, 0.118, 1.235), (0, 0.2, 1.29), (0, 0.252, 1.4), (0, 0.266, 1.58), (0, 0.262, 1.78), (0, 0.254, 1.93)]
    Lm = 0.80

    def knops(u, v, fine):
        return np.sum([a * np.exp(-((v - q) / 0.014) ** 2) for q, a in ((0.10, .006), (0.30, .005), (0.34, .008), (0.38, .005), (0.62, .005), (0.66, .008), (0.70, .005), (0.93, .006))], axis=0)

    def mp(u, v, P, n, h):
        w = G.wood(P, (0, 0, 1), 0 * u, 0.001, 108, WOOD, WOOD_DARK)
        m = G.metal(P, 0 * u, 0.0, 109, GOLD, GOLD_DARK)[0]
        k = np.max([step(0.011, 0.007, np.abs(v - q)) for q in (0.10, 0.34, 0.66, 0.93)], axis=0)
        return dict(col=mix(w, m, k), rough=0.45, metal=0.9 * (k > 0.5))
    out.append(G.tube_part('mast', mast, [0.0140, 0.0135, 0.0130, 0.0125, 0.0120, 0.0130], ((8, 26), (5, 9)), (0.085, Lm), mp, [('spine', 1.0), ('chest', 1.0)], knops, hint=(1, 0, 0), density=0.7))
    s0 = np.array([0, 0.122, 1.235])

    def sock(P):
        q = P - s0.astype(np.float32)
        return np.minimum(C.box(q, (0.026, 0.015, 0.027), 0.005), C.limb(P, (0, 0.128, 1.240), (0, 0.166, 1.268), 0.0205, 0.0185))

    def sp(P, N, b):
        m, r = G.metal(P, b, 0.0008, 110, GOLD, GOLD_DARK)
        return dict(col=m, rough=r, metal=0.95)
    out.append(S.clay_part('socket', sock, s0 - [0.032, 0.022, 0.034], s0 + [0.032, 0.066, 0.056], 0.0036, sp, [('hips', 1.0), ('spine', 1.0)], (170, 50), density=0.7))
    return out


def feet(J):
    """Under all that, stockings and silk slippers: seen when she runs, kneels or falls."""
    return G.trousers(J, LILAC_DARK, [(0.070, 0.074), (0.066, 0.070), (0.052, 0.056), (0.046, 0.050), (0.047, 0.050), (0.032, 0.034)], lods=((9, 8), (7, 5)), seed=111, knee_wear=0.0, density=0.3, bend=0.3, low=0.40) + \
        G.boots(J, LILAC, GOLD_DARK, k=1.0, top=0.150, wide=0.86, straps=((0.110, -0.010),), budget=(560, 220), dust=LILAC_DARK, seed=112, density=0.45)


def face():
    return veil() + circlet()


def bust():
    return face() + plaits() + bodice()


def body(J):
    return plaits() + bodice() + skirts() + girdle() + train() + sleeves(J) + hands(J) + shuttles() + wheel() + feet(J)


def parts(J=None):
    from heroes import ilune as B
    J = J or B.J
    return face() + body(J)
