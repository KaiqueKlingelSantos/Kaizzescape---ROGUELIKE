"""Kaizz's surface: the sculpture behind the reference hero (docs/hero-overhaul/DIRECAO_ARTISTICA.md §4.1).

An improviser: a pointed hood whose tail trails behind, a coat of indigo wool mended three times and longer on the left, raw linen at the
throat, wrapped shins, a loom frame of waxed wood and old brass strapped to the left forearm. Light only on the warp and the bobbin.
Metres, z up, facing -y, left is +x. The skeleton and the clips are in heroes/kaizz.py.
"""
from __future__ import annotations

import math

import numpy as np

from kzs import clay as C
from kzs import head as H
from kzs import part as S
from kzs.part import mix, noise, rgb, rough_noise, step

SKIN, SKIN_RED, LIP = rgb(0xcfa386), rgb(0xb87a64), rgb(0xa2685a)
HAIR, HAIR_LIGHT = rgb(0x33262f), rgb(0x6e5866)
INDIGO, INDIGO_DARK, LINING = rgb(0x4d5e85), rgb(0x2e3a57), rgb(0x5a3f4a)
LINEN, LINEN_DARK = rgb(0xcdbf9f), rgb(0x8d7c60)
TUNIC, TROUSER = rgb(0x6b6257), rgb(0x48464a)
LEATHER, LEATHER_DARK = rgb(0x6d4629), rgb(0x382317)
WOOD, WOOD_DARK, BRASS, BRASS_DARK = rgb(0x8a5f38), rgb(0x4c2f1b), rgb(0xb8924a), rgb(0x54401f)
PATCHES = (rgb(0x8592aa), rgb(0x84503f), rgb(0x8a8468))
THREAD = rgb(0xa39678)

HU = 0.0120                                   # metres to a unit of the head (23 units from chin to crown)
HEAD_AT = np.array([0.0, -0.012, 1.583])

FACE = H.Face(skull=(7.1, 9.0, 7.5), face_w=5.1, cheek=(4.5, 9.2), cheek_out=0.95, hollow=0.1, flesh=1.0, jaw=(4.2, 4.6), jaw_r=1.35,
              chin=(0.7, 8.2, 1.4), brow=0.55, brow_z=12.75, eye=(3.2, 11.1), eye_r=1.55, open=(1.80, 0.66, 0.46), tilt=0.30, nose=(0.5, 11.0, 7.6), nose_tip=0.86,
              nostril=1.1, mouth=(1.95, 4.5), lips=(0.46, 0.64), smile=0.12, neck=3.3, temple=0.35)
HOOD_W = [('head', 1.0), ('neck', 0.9), ('chest', 1.0), ('clavicle_L', 0.8), ('clavicle_R', 0.8)]
COAT_W = [('spine', 1.0), ('chest', 1.0), ('hips', 1.0), ('thigh_L', 0.7), ('thigh_R', 0.7), ('clavicle_L', 0.6), ('clavicle_R', 0.6)]


def braid(s, e, width, P, seed):
    """The woven tape Kaizz edges everything with: raw linen with a running figure in brick and slate. `s` along it, `e` across from 0."""
    k = (s / 0.034) % 1.0
    y = np.clip(e / width, 0, 1)
    zig = np.abs(np.abs(k - 0.5) * 2 - np.abs(y - 0.5) * 2)
    c = S.cloth(LINEN * 0.80, P, np.zeros(len(s)), seed=seed)
    c = mix(c, PATCHES[1] * 0.85, step(0.24, 0.12, zig))
    dot = np.hypot((((s / 0.034) + 0.5) % 1 - 0.5) * 0.034, (y - 0.5) * width)
    c = mix(c, INDIGO_DARK, step(0.0036, 0.0022, dot))
    c = mix(c, PATCHES[1] * 0.6, step(0.13, 0.07, np.minimum(y, 1 - y)))
    return c * (0.86 + 0.14 * np.sin(s * 2400))[:, None]


def head_part():
    f = FACE
    fld = H.field(f)

    def paint(Q, N, b):
        x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
        n = rough_noise(Q, 0.35, 3)
        c = np.repeat(SKIN[None], len(Q), 0) * (1 + 0.10 * n)[:, None]
        blob = lambda cx, cy, cz, r: np.exp(-(((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r)))
        red = 0.45 * blob(4.4, -6.2, 8.2, 2.2) + 0.5 * blob(0, -11, 7.6, 1.5) + 0.6 * blob(7.6, 1, 10.5, 2.2) + 0.2 * blob(0.6, -8.4, 1.4, 1.5)
        c = mix(c, SKIN_RED, np.clip(red, 0, 0.6))
        tired = 0.24 * blob(3.2, -8.2, 9.75, 1.15) * (z < 10.6)
        c = mix(c, SKIN * np.array([0.52, 0.42, 0.50]), tired)
        ex = x - f.eye[0]
        hi, lo = H._lid_line(f, ex)
        near = (np.abs(ex) < f.open[0] + 0.25) & (y < f.eye_y)
        lash = near * step(0.42, 0.10, np.abs(z - f.eye[1] - hi - 0.08))
        c = mix(c, HAIR * 0.7, lash * 0.95)
        c = mix(c, SKIN * 0.42, near * step(0.3, 0.08, np.abs(z - f.eye[1] - lo + 0.05)) * 0.55)
        # Lips, the line between them.
        mw, mz = f.mouth
        t = x / mw
        lift = f.smile * t * t
        dz = z - mz - lift
        lips = (t < 1.02) * (y < -6.6) * step(1.02, 0.80, np.abs(t)) * step(0.95, 0.72, np.where(dz > 0, dz / 0.98, -dz / 1.22))
        c = mix(c, LIP * (1 + 0.12 * noise(Q, 3.0, 4))[:, None], lips * 0.85)
        c = mix(c, rgb(0x2a1214), step(0.16, 0.03, np.abs(dz)) * (t < 1.02) * (y < -6.6))
        c = mix(c, rgb(0x2a1214), step(0.62, 0.35, np.sqrt(((x - 0.68) / 0.75) ** 2 + (z - 6.55) ** 2)) * (y > -10.6) * (y < -7.6) * (N[:, 2] < 0.1))
        # Brows: hairs that rise from the nose and turn down at the temple.
        u = (x - 1.15) / 4.2
        bz = f.brow_z - 0.2 + 1.25 * np.clip(u, 0, 1) ** 0.8 - 1.5 * np.clip(u - 0.55, 0, 1) ** 1.4
        bw = 0.60 * np.clip(1.15 - u, 0.15, 1) * step(-0.06, 0.12, u) * step(1.05, 0.9, u)
        hair = step(1.0, 0.45, np.abs(z - bz) / np.maximum(bw, 1e-3)) * (y < -3.5)
        strand = 0.75 + 0.25 * np.sin((x * 1.1 - z * 2.1) * 9)
        c = mix(c, HAIR * 0.75, hair * strand * (bw > 0.05))
        # A pale old cut over the bridge of the nose, and the shorn scalp under the hood.
        cut = step(0.17, 0.05, np.abs((z - 9.7) - (Q[:, 0] - 0.6) * 0.38)) * (np.abs(Q[:, 0] - 0.6) < 1.7) * (y < -7.4)
        c = mix(c, SKIN * 1.45, cut * 0.7)
        line = 17.6 - 0.10 * x ** 2 + 0.35 * noise(Q, 0.9, 8)
        scalp = np.maximum(step(-0.5, 0.5, z - line) * (y < 3), step(2.2, 3.6, y) * step(3.0, 5.5, z)) * (np.hypot(x - 7.5, y - 1.2) > 1.6)
        c = mix(c, HAIR, scalp)
        c = c * (1 - 0.35 * np.clip(-b * 0.5, 0, 1))[:, None] * (1 + 0.10 * np.clip(b * 0.5, 0, 1))[:, None]
        rough = 0.70 - 0.16 * np.clip(blob(0, -11, 8, 2.2) + lips, 0, 1) + 0.15 * scalp
        relief = lambda W: 0.012 * noise(W, 4.0, 11)
        return dict(col=c, rough=rough, metal=0.0, relief=relief)

    def dense(V):
        d = np.exp(-(((np.abs(V[:, 0]) - 2.0) / 3.4) ** 2 + ((V[:, 1] + 8.2) / 2.6) ** 2 + ((V[:, 2] - 8.5) / 6.0) ** 2))
        ey = np.exp(-(((np.abs(V[:, 0]) - 3.2) / 2.2) ** 2 + ((V[:, 1] + 8.2) / 1.6) ** 2 + ((V[:, 2] - 11.1) / 1.5) ** 2))
        return np.clip(0.06 + 0.55 * d + 0.7 * ey, 0, 1)

    return S.clay_part('head', fld, (-9.6, -13, -6.5), (9.6, 11.5, 24), 0.22, paint, [('head', 1.0), ('neck', 1.0), ('chest', 0.6)], (6400, 1500),
                       dense=dense, roll=lambda v, q: S.rolled(v, q, -0.5 * HU), keys=lambda V: H.expressions(f, V), scale=HU, at=HEAD_AT, density=1.9, soak=0.45, mid=0.5)


def eyes():
    f = FACE
    out = []
    r = f.eye_r * HU
    ring_out = -1.0                                                           # u and v run the other way round an eyeball
    for s, X in ((1, 'L'), (-1, 'R')):
        c = HEAD_AT + np.array([s * f.eye[0], f.eye_y, f.eye[1]]) * HU
        # The gaze: a touch inward, so that both eyes look at one place.
        a = math.radians(-3.0) * s

        def ball(u, v, fine, c=c, a=a):
            t, p = v * 1.45, u * 2 * math.pi
            d = np.stack([np.sin(t) * np.cos(p), -np.cos(t), np.sin(t) * np.sin(p)], 1)
            return c + r * np.stack([d[:, 0] * math.cos(a) - d[:, 1] * math.sin(a), d[:, 0] * math.sin(a) + d[:, 1] * math.cos(a), d[:, 2]], 1)

        def paint(u, v, P, n, h):
            t = v * 1.45
            p = u * 2 * math.pi
            col = np.repeat(rgb(0xd9d2c4)[None], len(u), 0)
            col = mix(col, rgb(0xb9897a), step(0.6, 1.1, t) * 0.5)
            iris = rgb(0x2f8f9c)[None] * (0.75 + 0.45 * np.sin(p * 17) * 0.4 + 0.3 * np.cos(p * 31) * 0.3)[:, None]
            col = np.where((t < 0.56)[:, None], mix(iris, rgb(0x0d2c33), step(0.42, 0.56, t)), col)
            col = np.where((t < 0.24)[:, None], rgb(0x05070a), col)
            z = np.sin(t) * np.sin(p)
            col = col * (1 - 0.6 * step(0.05, 0.55, z))[:, None]
            spark = step(0.13, 0.06, np.hypot(np.sin(t) * np.cos(p) - 0.2, z - 0.26))
            return dict(col=mix(col, np.ones(3), spark), rough=0.18, metal=0.0)
        ball.out = ring_out
        out.append(S.sheet('eye_' + X, ball, ((16, 7), (10, 4)), (0.055, 0.02), paint, 'head', closed=True, density=3.2))
        # A thin ring of thread-light in the iris: the only part of the eye that shines by itself.

        def ring(u, v, fine, c=c, a=a):
            t, p = 0.36 + 0.07 * v, u * 2 * math.pi
            d = np.stack([np.sin(t) * np.cos(p), -np.cos(t), np.sin(t) * np.sin(p)], 1) * 1.012
            return c + r * np.stack([d[:, 0] * math.cos(a) - d[:, 1] * math.sin(a), d[:, 0] * math.sin(a) + d[:, 1] * math.cos(a), d[:, 2]], 1)
        ring.out = ring_out
        out.append(S.sheet('iris_' + X, ring, ((18, 1), (8, 1)), (0.03, 0.004), None, 'head', closed=True, slot=2))
    return out


def lock(name, pts, w, th=0.42, lods=((8, 9), (5, 4)), seed=0, twist=0.0):
    """A lock of hair: a flat, tapering strand with a ridge of finer strands on it. Points in head units."""
    P = HEAD_AT + np.asarray(pts, float) * HU
    n = len(P)
    radii = [(w * HU * k, w * HU * k * th) for k in [0.55, 1.0, 1.0, 0.85, 0.55, 0.08][:6]]
    radii = [tuple(x) for x in S.rail(radii)(np.linspace(0, 1, n))]
    mid = P[n // 2] - (HEAD_AT + np.array([0, 0.8, 13]) * HU)
    base = S.tube(P, radii, mid)
    L = float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum())

    def height(u, v, fine):
        return w * HU * (0.10 * np.sin(u * 2 * math.pi * 5 + v * 2 + seed) + (0.05 * np.sin(u * 2 * math.pi * 13 + seed * 2 + 3 * np.sin(v * 5)) if fine else 0)) * step(0, 0.1, v)

    def paint(u, v, P, nn, h):
        s = np.sin(u * 2 * math.pi * 13 + seed * 2 + 3 * np.sin(v * 5)) * 0.5 + 0.5
        sheen = np.exp(-((v - 0.36) / 0.17) ** 2)
        c = mix(np.repeat(HAIR[None], len(u), 0), HAIR_LIGHT, np.clip(0.18 * s + sheen * (0.25 + 0.4 * s), 0, 1))
        return dict(col=c * (0.65 + 0.35 * step(0, 0.3, v))[:, None], rough=0.45 + 0.1 * s, metal=0.0)
    return S.sheet(name, S.drape(base, height), lods, (2 * math.pi * w * HU * 0.8, L), paint, 'head', closed=True, density=1.3, soak=0.6)


LOCKS = (
    # Over the right eye: the heavy fringe, then what escapes to both sides of the face.
    ([(1.6, -4.6, 21.6), (-0.6, -8.4, 20.6), (-2.9, -10.4, 17.6), (-4.3, -10.2, 14.2), (-4.7, -9.7, 11.6)], 1.75),
    ([(0.6, -4.2, 22.0), (-2.4, -7.6, 20.6), (-5.0, -9.0, 17.2), (-6.1, -8.2, 13.4), (-5.9, -7.6, 10.0)], 1.7),
    ([(1.9, -5.0, 21.5), (0.6, -9.0, 20.0), (-1.1, -10.9, 17.4), (-2.0, -11.2, 15.1), (-1.9, -11.3, 13.4)], 1.25),
    ([(2.0, -4.8, 21.6), (2.4, -8.6, 20.0), (2.7, -10.1, 17.6), (3.6, -10.0, 15.6), (4.7, -9.2, 14.4)], 1.35),
    ([(1.8, -4.2, 21.9), (4.0, -7.4, 20.3), (5.7, -8.2, 17.4), (6.5, -7.2, 14.4), (6.4, -6.6, 11.6)], 1.55),
    ([(3.0, -3.4, 21.4), (5.8, -5.6, 19.4), (7.2, -6.0, 16.0), (7.4, -5.6, 12.2), (6.7, -5.6, 8.4)], 1.45),
    ([(-2.4, -3.4, 21.6), (-5.6, -5.8, 19.6), (-7.3, -6.0, 16.0), (-7.6, -5.4, 11.8), (-6.7, -5.4, 7.6)], 1.55),
    ([(1.4, -5.0, 21.7), (1.5, -9.2, 20.3), (0.9, -11.3, 18.0), (0.7, -11.9, 16.3), (1.1, -12.2, 15.1)], 0.8),
    ([(0.0, -4.6, 21.9), (-1.6, -8.4, 20.8), (-3.6, -10.8, 17.9), (-5.4, -10.9, 15.2), (-6.4, -10.4, 13.6)], 0.8),
)


def hair():
    return [lock(f'lock_{i}', p, w, lods=((8, 9), (5, 4)) if i < 7 else ((6, 7), None), seed=i * 1.7) for i, (p, w) in enumerate(LOCKS)]


# ------------------------------------------------------------------ hood and its tail
def hood():
    """One cloth from the edge around the face to the tip of the tail: `v` runs back, `u` around (0 = above)."""
    # y or arc, centre (y, z), half width, up, down.
    rows = [
        (-0.112, 1.705, 0.098, 0.176, 0.176), (-0.085, 1.707, 0.116, 0.186, 0.180), (-0.035, 1.708, 0.127, 0.188, 0.180), (0.025, 1.705, 0.127, 0.182, 0.172),
        (0.080, 1.700, 0.112, 0.164, 0.146), (0.128, 1.698, 0.084, 0.140, 0.110), (0.172, 1.690, 0.060, 0.104, 0.075), (0.212, 1.640, 0.048, 0.062, 0.050),
        (0.245, 1.545, 0.043, 0.036, 0.034), (0.272, 1.420, 0.039, 0.027, 0.026), (0.295, 1.290, 0.034, 0.021, 0.020), (0.312, 1.160, 0.026, 0.015, 0.015),
        (0.322, 1.050, 0.006, 0.004, 0.004),
    ]
    R = S.rail(rows)
    mids = R(np.linspace(0, 1, 200))
    seg = np.concatenate([[0], np.cumsum(np.hypot(np.diff(mids[:, 0]), np.diff(mids[:, 1])))])
    L = float(seg[-1])
    along = lambda v: np.interp(v, np.linspace(0, 1, 200), seg)

    def base(u, v):
        q = R(v)
        e = 2e-3
        t = R(np.minimum(v + e, 1))[:, :2] - R(np.maximum(v - e, 0))[:, :2]
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
        a = u * 2 * math.pi
        up = np.where(np.cos(a) > 0, q[:, 3], q[:, 4])
        # A peak over the brow and a crease down the crown rather than a round cap.
        ridge = np.abs(np.cos(a)) ** 1.0 * np.sign(np.cos(a))
        x = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.88 * q[:, 2]
        z = ridge * up
        lean = np.where(np.cos(a) > 0, -0.030 * np.cos(a) ** 2, 0.052 * np.cos(a) ** 2) * step(0.42, 0.0, v)
        return np.stack([x, q[:, 0] + lean - z * t[:, 1], q[:, 1] + z * t[:, 0]], 1)
    F = S.Folds()
    W = 0.80                                                                  # metres around, as far as the folds are concerned
    for s in (1, -1):
        o = 0.0 if s > 0 else W
        F.add([(o + s * 0.09, 0.02), (o + s * 0.11, 0.12), (o + s * 0.10, 0.23), (o + s * 0.06, 0.33)], 0.020, 0.010)
        F.add([(o + s * 0.20, 0.05), (o + s * 0.20, 0.14), (o + s * 0.15, 0.25), (o + s * 0.08, 0.36)], 0.018, 0.011)
        F.add([(o + s * 0.29, 0.02), (o + s * 0.29, 0.10), (o + s * 0.24, 0.20), (o + s * 0.13, 0.33)], 0.022, 0.012)
        F.add([(o + s * 0.35, 0.10), (o + s * 0.31, 0.19), (o + s * 0.20, 0.32)], 0.016, 0.009)
    F.add([(0.05, 0.30), (0.09, 0.45), (0.05, 0.62), (0.08, 0.80)], 0.022, 0.007).add([(W - 0.06, 0.34), (W - 0.02, 0.52), (W - 0.07, 0.70)], 0.024, 0.007)
    F.add([(0.40, 0.36), (0.44, 0.52), (0.38, 0.72)], 0.022, 0.007)

    def height(u, v, fine):
        s, t = u * W, along(v)
        h = F(s, t, wrap=W) * (0.75 if not fine else 1.0)
        h += 0.0045 * step(0.012, 0.004, np.abs(t - 0.010))                    # the hem around the face, rolled over a cord
        h -= 0.020 * step(0.008, 0.0, t) ** 2
        if fine:
            h -= 0.0020 * step(0.006, 0.0, np.abs(t - 0.030))
            seam = np.abs(((u + 0.5) % 1) - 0.5) * W
            h += 0.0022 * step(0.007, 0.002, seam) * (t > 0.03)
            h += 0.0012 * S.dashes(s, t, [(0, 0.032), (W, 0.032)], 0.0125, 0.55, 0.0010)
        return h

    def paint(u, v, P, n, h):
        s, t = u * W, along(v)
        c = S.cloth(INDIGO, P, h, seed=2)
        c = c * (1 - 0.35 * step(0.55, 1.0, v))[:, None]
        c = np.where(((t > 0.004) & (t < 0.028))[:, None], braid(s, t - 0.004, 0.024, P, 5), c)
        th = np.maximum(S.dashes(s, t, [(0, 0.032), (W, 0.032)], 0.0125, 0.55, 0.0010), 0)
        for s0 in (0.012, W - 0.012):
            th = np.maximum(th, S.dashes(s, t, [(s0, 0.05), (s0, 0.40)], 0.017, 0.5, 0.0011))
        c = mix(c, THREAD, th * 0.7)
        return dict(col=c, rough=0.92 - 0.06 * np.clip(h, 0, 1), metal=0.0)
    parts = [S.sheet('hood', S.drape(base, height, 1.0), ((38, 34), (22, 19)), (0.72, L), paint,
                     [('head', 1.0), ('cowl_tail_01', 1.0), ('cowl_tail_02', 1.0), ('cowl_tail_03', 1.0)], closed=True, adjacent=True)]
    # The inside of the hood around the face: dark, so that the face sits in its own shade.

    def inner(u, v, fine):
        return base(u, 0.004 + v * 0.44) * np.array([0.94, 1.0, 1.0]) + np.array([0, 0.004, 0]) - np.array([0, 0, 1.707]) * 0.0

    def dark(u, v, P, n, h):
        return dict(col=np.repeat((LINING * 0.55)[None], len(u), 0) * (1 - 0.6 * v)[:, None], rough=0.95, metal=0.0)
    parts.append(S.flip(S.sheet('hood_in', inner, ((26, 7), (16, 4)), (0.5, 0.2), dark, 'head', closed=True, density=0.5)))
    return parts


def ring_base(rows):
    """A garment around the body: rows of (z, half width, half depth, y of the middle). `u` from the back (0) over the left (0.25) to the front (0.5)."""
    R = S.rail(rows)

    def base(u, v):
        q = R(v)
        a = u * 2 * math.pi
        return np.stack([np.sin(a) * q[:, 1], np.cos(a) * q[:, 2] + q[:, 3], q[:, 0]], 1)
    return base


def mantle():
    """The cowl's shoulders: a short cape of the same wool that falls lower on the left, over a scarf of raw linen."""
    rows = [(1.520, 0.086, 0.086, 0.010), (1.545, 0.104, 0.102, 0.006), (1.535, 0.130, 0.116, 0.004), (1.510, 0.172, 0.124, 0.006), (1.474, 0.216, 0.130, 0.008), (1.425, 0.246, 0.136, 0.008),
            (1.372, 0.252, 0.140, 0.008)]
    base0 = ring_base(rows)
    G, T = 1.25, 0.27
    F = S.Folds()
    for i, (u, l, w, h) in enumerate(((0.03, .22, .030, .013), (0.10, .20, .026, .012), (0.16, .24, .030, .014), (0.225, .19, .022, .010), (0.29, .24, .030, .013), (0.36, .22, .026, .013), (0.43, .25, .028, .015),
                                      (0.50, .20, .022, .010), (0.57, .25, .030, .015), (0.64, .21, .024, .011), (0.71, .24, .030, .013), (0.775, .19, .022, .010), (0.84, .23, .030, .014), (0.91, .20, .026, .012), (0.97, .24, .024, .010))):
        k = 0.02 * math.sin(i * 2.3)
        F.add([(u * G + k, 0.02), (u * G, 0.10), (u * G - k, l), (u * G - k * 1.4, l + 0.05)], w * 0.78, h * 1.75, 1.6, (0.35, 0.05))
    F.add([(0.40 * G, 0.03), (0.47 * G, 0.055), (0.54 * G, 0.03)], 0.016, 0.012).add([(0.35 * G, 0.01), (0.46 * G, 0.09), (0.58 * G, 0.02)], 0.018, 0.011)

    def fall(u):
        a = u * 2 * math.pi
        left = np.clip(np.sin(a), 0, 1)
        front = np.clip(-np.cos(a), 0, 1) ** 3
        ragged = 0.010 * np.sin(a * 7 + 1) + 0.008 * np.sin(a * 13 + 2) + 0.006 * np.sin(a * 23)
        return 0.050 * front + 0.055 * left * left - 0.03 * np.clip(-np.sin(a), 0, 1) ** 2 + ragged + 0.02 * np.clip(np.cos(a), 0, 1)

    def base(u, v):
        P = base0(u, v)
        P[:, 2] -= fall(u) * step(0.35, 1.0, v)
        return P

    def height(u, v, fine):
        s, t = u * G, v * T
        h = F(s, t, wrap=G)
        h -= 0.012 * step(0.97, 1.0, v) ** 2
        if fine:
            h += 0.0024 * step(0.032, 0.029, (1 - v) * T)
        return h

    def paint(u, v, P, n, h):
        s, t = u * G, v * T
        c = S.cloth(INDIGO, P, h, seed=5)
        th = S.dashes(s, t, [(0, T - 0.036), (G, T - 0.036)], 0.0125, 0.55, 0.0010)
        c = mix(c, rgb(0x6a5a45), step(0.80, 1.0, v) * (0.35 + 0.35 * rough_noise(P, 26, 9)) * 0.5)
        c = mix(c, THREAD, th * 0.6)
        # A mend on the right shoulder.
        poly = [(0.70 * G, 0.10), (0.80 * G, 0.095), (0.815 * G, 0.20), (0.72 * G, 0.215)]
        d = S.inside(s, t, poly)
        c = np.where((d > 0)[:, None], S.cloth(PATCHES[1], P, h, seed=6), c)
        c = mix(c, LINEN, S.dashes(s, t, [(0.707 * G, 0.106), (0.793 * G, 0.102), (0.806 * G, 0.194), (0.726 * G, 0.207)], 0.022, 0.6, 0.002, True))
        e = T - t
        c = np.where(((e < 0.030) & (e > 0.004))[:, None], braid(s, e - 0.004, 0.026, P, 4), c)
        return dict(col=c, rough=0.92, metal=0.0)
    m = S.sheet('mantle', S.drape(base, height, 1.0), ((56, 13), (30, 7)), (1.1, T), paint, [('chest', 1.0), ('clavicle_L', 1.0), ('clavicle_R', 1.0), ('neck', 0.8), ('upperarm_L', 0.55), ('upperarm_R', 0.55)], closed=True)

    # The scarf: two turns of linen, not quite level.
    def turn(k):
        def path(u, v, fine):
            a, b = u * 2 * math.pi, v * 2 * math.pi
            r = 0.031 + 0.005 * np.sin(a * 3 + k * 2)
            tilt = 0.020 * np.cos(a + 0.7 + k * 1.9) + (-0.020 if k else 0.016)
            c = np.stack([np.sin(a) * (0.080 + 0.022 * k), np.cos(a) * (0.080 + 0.022 * k) - 0.006 - 0.012 * k, 1.552 + tilt], 1)
            o = np.stack([np.sin(a), np.cos(a), np.zeros(len(a))], 1)
            wr = 0.0048 * np.sin(b * 3 + a * 2 + k) + 0.0032 * np.sin(b * 5 - a * 3 + 2 * k) + (0.0015 * np.sin(b * 11 + a * 5) if fine else 0)
            return c + o * (np.cos(b) * (r * 0.75 + wr))[:, None] + np.array([0, 0, 1.0]) * (np.sin(b) * (r + wr))[:, None]
        return path

    def linen(u, v, P, n, h):
        c = S.cloth(LINEN, P, h, wear=0.2, dirt=0.75, seed=12)
        return dict(col=mix(c, LINEN_DARK, np.clip(0.35 + 0.5 * rough_noise(P, 14, 3), 0, 1) * 0.6), rough=0.95, metal=0.0)
    scarf = []
    for k in (0, 1):
        w = turn(k)
        w.out = -1.0
        scarf.append(S.sheet(f'scarf_{k}', w, ((30, 9), (14, 5)), (0.5, 0.17), linen, [('neck', 1.0), ('chest', 1.0)], closed=None))
    return [m] + scarf


def bust():
    return [head_part()] + eyes() + hair() + hood() + mantle()


# ------------------------------------------------------------------ coat, tunic
CG = 1.42                                     # the coat laid flat: metres around, metres down
CT = 0.98


def coat():
    """Indigo wool, wrapped left over right and held by the belt; open below it; a hand longer on the left; mended three times."""
    rows = [(1.500, 0.120, 0.090, 0.006), (1.455, 0.200, 0.112, 0.008), (1.36, 0.196, 0.126, 0.004), (1.22, 0.172, 0.120, 0.002), (1.10, 0.146, 0.106, 0.004), (1.045, 0.142, 0.104, 0.004),
            (0.97, 0.168, 0.124, 0.006), (0.84, 0.206, 0.158, 0.014), (0.69, 0.242, 0.190, 0.022), (0.545, 0.272, 0.214, 0.030)]
    R = S.rail(rows)
    TEARS = ((0.10, 0.010, 0.085), (0.335, 0.008, 0.06), (0.62, 0.012, 0.10), (0.80, 0.007, 0.05))

    def base(u, v):
        q = R(v)
        low = step(0.44, 0.75, v)
        g = np.radians(-13 + 15 * step(0.0, 0.42, v) * 0 + 44 * low)
        a = g + u * (2 * math.pi - 2 * g)
        over = 0.010 * step(0.10, 0.0, u) * (1 - low) - 0.006 * step(0.90, 1.0, u) * (1 - low)
        flute = low * (0.018 * np.sin(u * 2 * math.pi * 7 + 0.8 + 0.6 * np.sin(u * 9)) + 0.011 * np.sin(u * 2 * math.pi * 12 + 2)) * step(0.45, 1.0, v)
        rx, ry = q[:, 1] + over + flute, q[:, 2] + over + flute
        z = q[:, 0].copy()
        hem = step(0.62, 1.0, v)
        left = np.clip(np.sin(a), 0, 1)
        rx = rx + step(0.5, 1.0, v) * 0.050 * left                            # it swings wide on that side: the figure is never symmetric
        z -= hem * (0.185 * left ** 1.5 + 0.03 * (1 + np.cos(a)) * 0 + 0.05 * np.clip(-np.cos(a), 0, 1) + 0.008 * np.sin(a * 11) + 0.006 * np.sin(a * 19 + 1))
        for u0, w, d in TEARS:
            z += step(0.80, 1.0, v) * d * np.exp(-np.abs(u - u0) / w)
        return np.stack([np.sin(a) * rx, -np.cos(a) * ry + q[:, 3], z], 1)
    F = S.Folds()
    belt = 0.455 * CT
    for u, up, w, h in ((0.07, 0.24, .016, .010), (0.13, 0.17, .014, .008), (0.19, 0.27, .018, .011), (0.27, 0.16, .014, .008), (0.35, 0.22, .018, .009), (0.43, 0.26, .018, .010), (0.50, 0.18, .014, .008),
                        (0.57, 0.25, .018, .010), (0.65, 0.17, .016, .009), (0.73, 0.23, .016, .009), (0.81, 0.27, .018, .011), (0.88, 0.18, .014, .008), (0.94, 0.23, .016, .009)):
        lean = 0.05 * math.sin(u * 40)
        F.add([(u * CG, belt), (u * CG + lean * 0.5, belt - up * 0.5), (u * CG + lean, belt - up)], w, h, 1.3, (0.0, 0.7))
    for i in range(17):
        u = (i + 0.5) / 17 + 0.012 * math.sin(i * 2.9)
        l = 0.20 + 0.16 * abs(math.sin(i * 1.7))
        F.add([(u * CG, belt + 0.01), (u * CG + 0.02 * math.sin(i * 3.1), belt + l * 0.5), (u * CG + 0.03 * math.sin(i * 1.3), belt + l)], 0.018, 0.010 + 0.004 * math.sin(i * 4.1), 1.4, (0.0, 0.6))
    # Pull from the shoulders to the belt, and at the arms.
    for s in (0, 1):
        m = (lambda x: x) if s == 0 else (lambda x: 1 - x)
        F.add([(m(0.215) * CG, 0.13), (m(0.16) * CG, 0.22), (m(0.09) * CG, 0.33)], 0.020, 0.010, 1.0, (0.4, 0.5))
        F.add([(m(0.225) * CG, 0.17), (m(0.19) * CG, 0.27), (m(0.13) * CG, 0.38)], 0.018, 0.009, 1.0, (0.4, 0.5))
        F.add([(m(0.29) * CG, 0.15), (m(0.35) * CG, 0.22), (m(0.42) * CG, 0.27)], 0.020, 0.010, 1.0, (0.4, 0.6))

    MENDS = (([(0.120, 0.70), (0.205, 0.685), (0.212, 0.84), (0.128, 0.852)], 0), ([(0.655, 0.60), (0.735, 0.612), (0.728, 0.735), (0.648, 0.722)], 1),
             ([(0.420, 0.73), (0.520, 0.74), (0.515, 0.86), (0.428, 0.85)], 2))
    MENDS = [([(a * CG, b * CT) for a, b in m], k) for m, k in MENDS]

    def height(u, v, fine):
        s, t = u * CG, v * CT
        h = F(s, t)
        edge = np.minimum(np.minimum(u, 1 - u) * CG, (1 - v) * CT)
        h -= 0.010 * step(0.010, 0.0, edge) ** 2
        for poly, _ in MENDS:
            h += 0.0030 * step(-0.001, 0.004, S.inside(s, t, poly))
        if fine:
            h += 0.0024 * step(0.032, 0.029, edge)
            for poly, _ in MENDS:
                c = np.mean(poly, 0)
                h += 0.0022 * S.dashes(s, t, [tuple(c + (np.array(q) - c) * 0.90) for q in poly], 0.024, 0.6, 0.0022, True)
            for s0 in (0.245, 0.755):
                h -= 0.0022 * step(0.005, 0.0, np.abs(u - s0) * CG)
        return h

    def paint(u, v, P, n, h):
        s, t = u * CG, v * CT
        c = S.cloth(INDIGO * 0.82, P, h, wear=0.5, dirt=0.55, seed=1)
        edge = np.minimum(np.minimum(u, 1 - u) * CG, (1 - v) * CT)
        side = np.minimum(u, 1 - u) * CG
        tape = np.where(side < (1 - v) * CT, t, s)
        c = np.where(((edge < 0.030) & (edge > 0.004))[:, None], braid(tape, edge - 0.004, 0.026, P, 3) * (0.72 + 0.28 * step(1.0, 0.75, v))[:, None], c)
        c = c * (1 - 0.45 * step(0.004, 0.0, np.abs(edge - 0.031)))[:, None]
        for s0 in (0.245, 0.755):
            c = c * (1 - 0.35 * step(0.006, 0.0, np.abs(u - s0) * CG))[:, None]
        th = np.zeros(len(u))
        for poly, k in MENDS:
            d = S.inside(s, t, poly)
            c = np.where((d > 0)[:, None], S.cloth(PATCHES[k], P, h, wear=0.3, dirt=0.5, seed=20 + k), c)
            c = c * (1 - 0.4 * step(0.006, 0.0, np.abs(d + 0.003)))[:, None]
            m = np.mean(poly, 0)
            th = np.maximum(th, S.dashes(s, t, [tuple(m + (np.array(q) - m) * 0.90) for q in poly], 0.024, 0.6, 0.0022, True))
        for u0, w, d in TEARS:                                                # drawn together with three crossed stitches above each tear
            for j in range(3):
                y = (0.86 - 0.030 * j) * CT
                th = np.maximum(th, S.dashes(s, t, [(u0 * CG - 0.012, y - 0.006), (u0 * CG + 0.012, y + 0.006)], 1.0, 1.0, 0.0018))
        # Road dust climbing from the hem.
        dust = step(0.70, 1.0, v) * np.clip(0.55 + 0.7 * rough_noise(P, 18, 9), 0, 1)
        c = mix(c, rgb(0x75644c), dust * 0.55)
        return dict(col=mix(c, LINEN * 0.9, th * 0.9), rough=0.93, metal=0.0)
    surf = S.drape(base, height, -1.0)
    outer = S.sheet('coat', surf, ((60, 30), (36, 14)), (CG * 0.85, CT), paint, COAT_W)

    # Its lining, from the belt down: warm plum, seen when the skirts open.
    def inner(u, v, fine):
        w = 0.47 + 0.525 * v
        P = surf(np.clip(u, 0.002, 0.998), w, False)
        c = R(w)
        q = P - np.stack([np.zeros(len(u)), c[:, 3], P[:, 2]], 1)
        r = np.linalg.norm(q, axis=1, keepdims=True)
        return P - q / r * 0.011

    def plum(u, v, P, n, h):
        return dict(col=S.cloth(LINING, P, h, seed=30) * (0.65 + 0.35 * v)[:, None], rough=0.88, metal=0.0)
    return [outer, S.sheet('coat_in', inner, ((28, 5), (18, 4)), (1.1, 0.5), plum, COAT_W, density=0.6)]


def tunic():
    """Undyed linen under the coat, to mid-thigh, with a lapped front."""
    rows = [(1.50, 0.090, 0.082, 0.008), (1.40, 0.172, 0.104, 0.006), (1.22, 0.156, 0.104, 0.004), (1.05, 0.128, 0.092, 0.004), (0.95, 0.150, 0.110, 0.006), (0.84, 0.172, 0.132, 0.008), (0.715, 0.186, 0.148, 0.010)]
    base0 = ring_base(rows)
    F = S.Folds()
    for i in range(15):
        u = i / 15 + 0.01 * math.sin(i * 2.3)
        F.add([(u, 0.46), (u + 0.01 * math.sin(i), 0.62), (u + 0.02 * math.sin(i * 1.9), 0.80)], 0.013, 0.010, 1.4, (0.1, 0.05))

    def base(u, v):
        P = base0(u, v)
        P[:, 2] += step(0.8, 1, v) * (0.012 * np.sin(u * 2 * math.pi * 6) + 0.05 * np.exp(-np.abs(u - 0.5) / 0.02))
        return P

    def height(u, v, fine):
        h = F(u, v * 0.8, wrap=1.0) - 0.008 * step(0.98, 1, v)
        return h + (0.0016 * step(0.004, 0.0, np.abs(u - 0.515)) if fine else 0)

    def paint(u, v, P, n, h):
        c = S.cloth(LINEN * 0.72, P, h, wear=0.25, dirt=0.75, seed=40)
        c = mix(c, LINEN_DARK * 0.6, step(0.80, 1.0, v) * np.clip(0.5 + 0.6 * rough_noise(P, 20, 41), 0, 1) * 0.6)
        return dict(col=c, rough=0.95, metal=0.0)
    return [S.sheet('tunic', S.drape(base, height, 1.0), ((36, 13), (18, 7)), (0.95, 0.8), paint, [('spine', 1.0), ('chest', 1.0), ('hips', 1.0), ('thigh_L', 0.85), ('thigh_R', 0.85)], closed=True, density=0.75)]


# ------------------------------------------------------------------ arms
def sleeve(J, X):
    s = 1 if X == 'L' else -1
    sh, el, wr = (np.array(J[k + '_' + X]) for k in ('shoulder', 'elbow', 'wrist'))
    d = (wr - el) / np.linalg.norm(wr - el)
    if X == 'R':
        path = [sh - d * 0.055 + [0, 0, -0.012], sh + d * 0.02, sh + d * 0.15, el, el + d * 0.13, wr - d * 0.045, wr - d * 0.004]
        radii = [(0.050, 0.066), (0.064, 0.068), (0.060, 0.062), (0.055, 0.057), (0.054, 0.056), (0.050, 0.053), (0.052, 0.055)]
        turned = 0.0
    else:
        path = [sh - d * 0.055 + [0, 0, -0.012], sh + d * 0.02, sh + d * 0.15, el - d * 0.02, el + d * 0.030, el + d * 0.045]      # rolled up over the loom's strap
        radii = [(0.050, 0.066), (0.064, 0.068), (0.060, 0.062), (0.056, 0.058), (0.058, 0.060), (0.048, 0.050)]
        turned = 1.0
    base = S.tube(path, radii, (0, -1, 0))
    L = float(np.linalg.norm(np.diff(np.array(path), axis=0), axis=1).sum())
    W = 0.36
    F = S.Folds()
    e = float(np.linalg.norm(path[0] - el)) if X == 'R' else L - 0.05
    for i, (u, dv, l, h) in enumerate(((0.05, -0.050, .11, .010), (0.0, -0.018, .13, .012), (0.06, 0.016, .12, .011), (-0.02, 0.050, .10, .009), (0.5, -0.10, .10, .006), (0.42, -0.19, .11, .007), (0.62, -0.23, .10, .007),
                                       (0.25, -0.15, .09, .006), (0.80, -0.13, .10, .007), (0.12, -0.25, .09, .007))):
        t = min(e + dv, L - 0.01)
        F.add([(u * W - l * 0.6, t - 0.022 * (1 if i % 2 else -1)), (u * W, t), (u * W + l * 0.6, t + 0.018 * (1 if i % 2 else -1))], 0.012, h, 1.2, (0.4, 0.4))
    if X == 'R':
        for i in range(5):
            t = L - 0.055 - 0.022 * i
            F.add([((0.1 + 0.37 * i) % 1 * W, t - 0.008), ((0.3 + 0.37 * i) % 1 * W + (W if (0.3 + 0.37 * i) % 1 < (0.1 + 0.37 * i) % 1 else 0), t + 0.008)], 0.009, 0.008, 1.2, (0.3, 0.3))

    def height(u, v, fine):
        s_, t = u * W, v * L
        h = F(s_, t, wrap=W)
        if turned:
            h += 0.009 * step(L - 0.052, L - 0.046, t) - 0.012 * step(L - 0.006, L, t)
        else:
            h += 0.005 * step(L - 0.036, L - 0.030, t) - 0.010 * step(L - 0.005, L, t)
        return h

    def paint(u, v, P, n, h):
        s_, t = u * W, v * L
        c = S.cloth(INDIGO, P, h, wear=0.45, dirt=0.55, seed=50 + s)
        cuff = step(L - 0.052, L - 0.047, t) if turned else step(L - 0.036, L - 0.031, t)
        c = mix(c, S.cloth(LINING if turned else INDIGO_DARK, P, h, seed=53), cuff)
        c = c * (1 - 0.3 * step(0.005, 0.0, np.abs(u - 0.5) * W))[:, None]
        c = mix(c, THREAD, S.dashes(s_, t, [(0, L - 0.042 + (-0.018 if turned else 0)), (W, L - 0.042 + (-0.018 if turned else 0))], 0.0125, 0.55, 0.001) * 0.6)
        if not turned:                                                        # the elbow has been darned
            r = np.hypot((((u + 0.5) % 1) - 0.0 - 0.5) * W * 0.9 + 0, t - e)
            back = np.hypot((np.abs(u - 0.5)) * W, t - e)
            c = mix(c, S.cloth(PATCHES[0], P, h, seed=54), step(0.046, 0.042, back))
            ring = np.abs(back - 0.036)
            c = mix(c, LINEN, step(0.0016, 0.0006, ring) * ((np.arctan2(t - e, (u - 0.5) * W) * 2.6 % 1) < 0.6) * 0.9)
        return dict(col=c, rough=0.93, metal=0.0)
    return S.sheet('sleeve_' + X, S.drape(base, height, 1.0), ((20, 22), (12, 11)), (0.36, L), paint, [('clavicle_' + X, 0.8), ('chest', 0.45), ('upperarm_' + X, 1.0), ('forearm_' + X, 1.0), ('hand_' + X, 0.35)], closed=True)


def hand(J):
    """The left hand, open and a little curled, as the skeleton rests; the right one mirrors it."""
    d, n, f = (np.array(v) for v in (J.arm_dir, J.palm_normal, (0, -1, 0)))
    w, k = np.array(J['wrist_L']), np.array(J['knuckle_L'])
    R = np.stack([d, f, n], 1)                                                 # columns: along, to the thumb, out of the palm

    def fld(P):
        Q = (P - w.astype(np.float32)) @ R.astype(np.float32)
        s = C.limb(Q, (-0.045, 0, 0), (0.004, 0, 0), 0.0275, 0.0245, 0.78, (0, 0, 1))
        s = C.melt(s, C.limb(Q, (0.012, 0.010, 0), (0.092, 0.018, -0.002), 0.020, 0.0165, 0.86, (0, 0, 1)), 0.016)
        s = C.melt(s, C.limb(Q, (0.012, -0.010, 0.001), (0.086, -0.022, 0.001), 0.019, 0.0145, 0.86, (0, 0, 1)), 0.016)
        s = C.melt(s, C.ball(Q, (0.030, 0.020, 0.010), (0.028, 0.013, 0.013)), 0.012)       # the ball of the thumb
        s = C.press(s, Q, (0.055, -0.002, 0.024), (0.032, 0.020, 0.016), 0.004)
        for off, l, r in ((0.0235, 0.098, 0.0105), (0.0045, 0.106, 0.0110), (-0.0145, 0.098, 0.0104), (-0.0320, 0.080, 0.0092)):
            a, b, c, e = (0.092, off, -0.002), (0.10 + l * 0.44, off * 1.04, 0.0015), (0.10 + l * 0.75, off * 1.05, 0.0075), (0.10 + l * 0.96, off * 1.05, 0.0145)
            g = C.chain(Q, (a, b, c, e), (r * 1.08, r * 0.98, r * 0.90, r * 0.78), 0.003)
            for p in (b, c):
                g = C.melt(g, C.ball(Q, (p[0], p[1], p[2] - 0.0030), (0.0075, r * 0.86, r * 0.80)), 0.004)
            s = C.melt(s, g, 0.0055)
            s = C.melt(s, C.ball(Q, (0.094, off, -0.0085), (0.010, 0.0085, 0.0080)), 0.008)    # knuckle
        a = (0.020, 0.020, 0.010)
        t = np.array([0.55, 0.70, 0.30]) / np.linalg.norm([0.55, 0.70, 0.30])
        T = [tuple(np.array(a) + t * q + np.array([q * 0.25, -q * 0.05, 0]) * (q > 0.04)) for q in (0.0, 0.043, 0.066, 0.086)]
        s = C.melt(s, C.chain(Q, T, (0.0150, 0.0122, 0.0118, 0.0092), 0.004), 0.010)
        return s

    def paint(Q, N, b):
        L = (Q - w) @ R
        c = np.repeat(SKIN[None] * 0.78, len(Q), 0) * (1 + 0.10 * rough_noise(Q, 40, 60))[:, None]    # out in the light, where the face is under a hood
        tip = step(0.150, 0.200, L[:, 0])
        kn = np.exp(-((L[:, 0] - 0.095) / 0.010) ** 2) * (N @ n < -0.2)
        c = mix(c, SKIN_RED, 0.35 * tip + 0.35 * kn)
        c = c * (1 - 0.45 * np.clip(-b * 0.006, 0, 1))[:, None]
        # Linen wound round the palm and the wrist.
        x = L[:, 0] + 0.10 * L[:, 1] * 0.6
        band = step(-0.060, -0.050, x) * step(0.066, 0.061, x)
        edge = np.abs(((x / 0.0165) % 1) - 0.06)
        lin = S.cloth(LINEN * 0.8, Q, np.zeros(len(Q)), seed=61) * (1 - 0.55 * step(0.14, 0.0, edge))[:, None]
        c = mix(c, lin, band)
        return dict(col=c, rough=0.74 + 0.19 * band, metal=0.0)
    lo, hi = np.minimum(w, w + d * 0.22) - 0.075, np.maximum(w, w + d * 0.22) + 0.075
    dense = lambda V: np.clip(0.35 + 0.65 * step(0.08, 0.10, (V - w) @ d), 0, 1)
    W = [(b + '_L', 1.0) for b in ('forearm', 'hand', 'thumb_01', 'thumb_02', 'index_01', 'index_02', 'fingers_01', 'fingers_02')]
    p = S.clay_part('hand_L', fld, lo, hi, 0.0030, paint, W, (1560, 560), dense=dense, smart=66, adjacent=True, density=1.2)
    return [p, S.mirrored(p)]


def forearm(J):
    """The left forearm in linen under the loom's straps."""
    el, wr = np.array(J['elbow_L']), np.array(J['wrist_L'])
    d = (wr - el) / np.linalg.norm(wr - el)
    base = S.tube([el - d * 0.02, el + d * 0.08, wr - d * 0.09, wr - d * 0.02], [0.042, 0.043, 0.036, 0.030], (0, -1, 0))

    def turns(u, v):
        return (v * 9.5 + u + 0.10 * np.sin(v * 21)) % 1

    def height(u, v, fine):
        k = turns(u, v)
        return 0.0045 * k + (0.0008 * np.sin(k * 30) if fine else 0)

    def paint(u, v, P, n, h):
        k = turns(u, v)
        c = S.cloth(LINEN * 0.85, P, h, wear=0.1, dirt=0.3, seed=70) * (0.45 + 0.55 * step(0.0, 0.25, k))[:, None]
        return dict(col=c, rough=0.95, metal=0.0)
    return [S.sheet('forearm_L', S.drape(base, height, 1.0), ((16, 14), (8, 5)), (0.25, 0.24), paint, [('upperarm_L', 1.0), ('forearm_L', 1.0), ('hand_L', 1.0)], closed=True)]


# ------------------------------------------------------------------ legs
def leg(J):
    hip, kn, an = (np.array(J[k + '_L']) for k in ('hip', 'knee', 'ankle'))
    path = [hip + [0.0, 0.004, 0.04], hip + [0.002, 0.0, -0.08], (hip + kn) / 2 + [0.004, 0, 0], kn + [0.0, -0.004, 0.02], kn + [0, 0.006, -0.08], kn + [0, 0.012, -0.135]]
    base = S.tube(path, [(0.088, 0.092), (0.088, 0.094), (0.076, 0.082), (0.063, 0.070), (0.068, 0.072), (0.054, 0.058)], (0, -1, 0))
    L, W = 0.56, 0.48
    F = S.Folds()
    for i, (u, t, l, h) in enumerate(((0.0, 0.385, .10, .010), (0.08, 0.42, .10, .010), (-0.08, 0.45, .10, .012), (0.5, 0.40, .12, .012), (0.42, 0.43, .12, .012), (0.56, 0.46, .12, .012), (0.25, 0.48, .10, .012), (0.75, 0.485, .10, .012),
                                      (0.2, 0.22, .12, .008), (0.8, 0.26, .12, .008), (0.1, 0.14, .12, .008), (0.6, 0.16, .12, .008), (0.4, 0.30, .12, .008))):
        F.add([(u * W - l * 0.6, t + 0.022 * (1 if i % 2 else -1)), (u * W, t), (u * W + l * 0.6, t + 0.014 * (1 if i % 3 else -1))], 0.014, h, 1.1, (0.4, 0.4))

    def paint(u, v, P, n, h):
        c = S.cloth(TROUSER, P, h, wear=0.55, dirt=0.5, seed=80)
        knee = np.exp(-(((np.minimum(u, 1 - u)) * W / 0.05) ** 2 + ((v * L - 0.40) / 0.055) ** 2))
        c = mix(c, TROUSER * 2.0 + 0.01, knee * 0.5)
        return dict(col=c, rough=0.92, metal=0.0)
    trouser = S.sheet('leg_L', S.drape(base, lambda u, v, fine: F(u * W, v * L, wrap=W), 1.0), ((18, 16), (12, 9)), (0.42, 0.54), paint, [('hips', 1.0), ('thigh_L', 1.0), ('shin_L', 1.0)], closed=True, adjacent=True, density=0.7)

    # The shins: linen wound tight from the boot to under the knee, tied off with a cord.
    a, b = kn + [0, 0.008, -0.105], an + [0, 0.002, 0.064]
    wb = S.tube([a, a + (b - a) * 0.3 + [0, 0.006, 0], a + (b - a) * 0.7, b], [(0.056, 0.060), (0.058, 0.064), (0.049, 0.053), (0.045, 0.049)], (0, -1, 0))
    k0 = lambda u, v: (v * 8.5 + u + 0.12 * np.sin(v * 17 + u * 6.283)) % 1

    def wh(u, v, fine):
        k = k0(u, v)
        h = 0.0085 * k - 0.004 * step(0.04, 0.0, v)
        h += 0.007 * step(0.030, 0.012, np.abs(v - 0.075 + 0.012 * np.sin(u * 6.283)))
        return h + (0.0009 * np.sin(k * 28) if fine else 0)

    def wp(u, v, P, n, h):
        k = k0(u, v)
        c = S.cloth(LINEN * 0.82, P, np.zeros(len(u)), seed=82) * (0.38 + 0.62 * step(0.0, 0.3, k))[:, None]
        c = mix(c, rgb(0x6e5c44), step(0.45, 1.0, v) * np.clip(0.6 + 0.6 * rough_noise(P, 22, 83), 0, 1) * 0.65)
        cord = step(0.034, 0.024, np.abs(v - 0.075 + 0.012 * np.sin(u * 6.283)))
        return dict(col=mix(c, LEATHER_DARK * 1.4, cord), rough=0.95, metal=0.0)
    wraps = S.sheet('wrap_L', S.drape(wb, wh, 1.0), ((16, 18), (10, 8)), (0.33, 0.30), wp, [('thigh_L', 0.5), ('shin_L', 1.0), ('foot_L', 0.6)], closed=True, adjacent=True, density=0.8)

    # Boots: soft leather over a stitched sole.
    ball, toe = np.array(J['ball_L']), np.array(J['toe_L'])
    ax = an[0]

    def boot(P):
        x, y, z = P[:, 0] - ax, P[:, 1], P[:, 2]
        Q = np.stack([x, y, z], 1)
        s = C.limb(Q, (0, 0.006, 0.175), (0, 0.004, 0.085), 0.053, 0.047)
        s = C.melt(s, C.ball(Q, (0, 0.022, 0.050), (0.041, 0.050, 0.052)), 0.02)
        s = C.melt(s, C.limb(Q, (0, -0.010, 0.078), (0.004, -0.120, 0.040), 0.043, 0.034), 0.03)
        s = C.melt(s, C.ball(Q, (0.004, -0.150, 0.036), (0.045, 0.066, 0.034)), 0.02)
        s = np.maximum(s, 0.015 - z)
        s = C.melt(s, C.limb(Q, (0, 0.006, 0.168), (0, 0.006, 0.150), 0.060, 0.057), 0.004)            # the turned-down top
        for z0, y0 in ((0.098, -0.010), (0.064, -0.070)):                                             # two straps across the instep
            band = np.abs((z - z0) + (y - y0) * 0.55) - 0.010
            s = np.minimum(s, C.carve(np.maximum(s - 0.0035, band), band * 0 + 1.0, 0.001))
        sole = np.maximum(np.maximum(C.ball(Q * [1, 1, 0], (0, 0.018, 0), (0.046, 0.056, 1.0)), 0), 0)
        o = np.minimum(C.ball(np.stack([x, y, 0 * z], 1), (0.0, 0.020, 0), (0.046, 0.055, 0.05)), C.ball(np.stack([x, y, 0 * z], 1), (0.004, -0.140, 0), (0.051, 0.080, 0.05)))
        o = C.melt(o, C.limb(np.stack([x, y, 0 * z], 1), (0, 0.01, 0), (0.004, -0.13, 0), 0.036, 0.044), 0.02)
        slab = np.maximum(o, np.abs(z - 0.010) - 0.0095)
        return np.minimum(s, slab)

    def bp(Q, N, b):
        c = S.cloth(LEATHER * 0.62, Q, np.clip(b * 0.004, -0.4, 0.4), wear=0.8, dirt=0.8, seed=85)
        z = Q[:, 2]
        c = mix(c, LEATHER_DARK * 0.7, step(0.021, 0.018, z))
        c = mix(c, rgb(0x6e5c44), step(0.055, 0.0, z) * np.clip(0.5 + 0.6 * rough_noise(Q, 30, 86), 0, 1) * 0.55)
        top = step(0.146, 0.150, z)
        c = mix(c, S.cloth(LEATHER, Q, np.clip(b * 0.004, -0.4, 0.4), wear=0.6, seed=87), top)
        return dict(col=c, rough=0.62 + 0.2 * step(0.05, 0.0, z), metal=0.0)
    bt = S.clay_part('boot_L', boot, (ax - 0.075, -0.235, -0.006), (ax + 0.075, 0.095, 0.182), 0.0045, bp, [('shin_L', 1.0), ('foot_L', 1.0), ('toe_L', 1.0)], (1150, 440),
                     keep_if=lambda m: m[:, 2] < 0.176, smart=66, adjacent=True, density=0.9)
    return [trouser, S.mirrored(trouser), wraps, S.mirrored(wraps), bt, S.mirrored(bt)]


# ------------------------------------------------------------------ belt and what hangs from it
def belts():
    out = []

    def strap(name, z, tilt, rx, ry, half, col, turn, seed, lods):
        def base(u, v):
            a = u * 2 * math.pi
            w = (v - 0.5) * 2 * half
            return np.stack([np.sin(a) * rx, np.cos(a) * ry + 0.004, z + w + tilt * np.sin(a + turn)], 1)

        def height(u, v, fine):
            e = np.minimum(v, 1 - v)
            return 0.006 * step(0.0, 0.10, e) - 0.004 * step(0.10, 0.0, e) + 0.0015 * noise(np.stack([u * 40, v * 6, u * 0], 1), 1.0, seed) + (0.0012 * step(0.05, 0.02, np.abs(e - 0.17)) if fine else 0)

        def paint(u, v, P, n, h):
            e = np.minimum(v, 1 - v)
            c = S.cloth(col, P, h, wear=0.5, dirt=0.4, seed=seed)
            c = mix(c, col * 2.0 + 0.01, step(0.10, 0.03, e) * 0.5)
            return dict(col=c, rough=0.6, metal=0.0)
        return S.sheet(name, S.drape(base, height, -1.0), lods, (0.9, 0.06), paint, [('hips', 1.0), ('spine', 1.0)], closed=True)

    # A sash of brick-red cloth, wound twice, and the leather belt over it.
    def sash(u, v):
        a = u * 2 * math.pi
        return np.stack([np.sin(a) * 0.153, np.cos(a) * 0.115 + 0.004, 1.100 - 0.115 * v + 0.008 * np.sin(a + 0.6)], 1)

    def sh(u, v, fine):
        a = u * 2 * math.pi
        k = np.sin(v * 16 + 1.1 * np.sin(a + 1) + 0.5 * np.sin(a * 3)) * 0.5 + 0.5
        return 0.009 * k * step(0, 0.08, np.minimum(v, 1 - v)) - 0.008 * step(0.08, 0, np.minimum(v, 1 - v)) + 0.0025 * np.sin(a * 9 + v * 5)

    def sp(u, v, P, n, h):
        return dict(col=S.cloth(PATCHES[1] * 0.9, P, h * 1.5, wear=0.3, dirt=0.8, seed=90), rough=0.9, metal=0.0)
    out.append(S.sheet('sash', S.drape(sash, sh, 1.0), ((32, 8), (18, 3)), (0.9, 0.12), sp, [('spine', 1.0), ('hips', 1.0)], closed=True))
    out.append(strap('belt', 1.028, 0.016, 0.164, 0.126, 0.021, LEATHER * 0.8, 0.9, 91, ((36, 4), (18, 2))))
    return out


def metal(base, dark, Q, b, k, seed, rust=0.0):
    """Old metal: bright where hands rub it, dark in the corners."""
    n = rough_noise(Q, 45, seed)
    c = mix(np.repeat(base[None], len(Q), 0) * (1 + 0.18 * n)[:, None], dark, np.clip(0.30 + 0.5 * n - b * k, 0, 1) * 0.75)
    return c, 0.36 + 0.25 * np.clip(0.4 + n - b * k, 0, 1)


def wood(Q, axis, b, k, seed):
    g = Q * 1.0
    al = Q @ axis
    ring = noise(Q - np.outer(al, axis) * 0.92, 210, seed)
    c = mix(np.repeat(WOOD[None], len(Q), 0), WOOD_DARK, np.clip(0.42 + 0.55 * ring, 0, 1) * 0.8)
    c = mix(c, WOOD * 1.75, np.clip(b * k, 0, 0.6))
    return mix(c, WOOD_DARK * 0.5, np.clip(-b * k, 0, 0.7))


def bandolier(J):
    """A leather strap from the right shoulder to the left hip, with a sheath of bone needles."""
    pts = [(-0.128, -0.045, 1.478), (-0.108, -0.105, 1.42), (-0.060, -0.135, 1.33), (0.010, -0.137, 1.23), (0.085, -0.120, 1.135), (0.140, -0.070, 1.062), (0.158, -0.010, 1.045)]
    pb = [(-0.128, -0.045, 1.478), (-0.105, 0.030, 1.485), (-0.070, 0.112, 1.40), (0.0, 0.142, 1.28), (0.080, 0.130, 1.15), (0.140, 0.080, 1.065), (0.158, -0.010, 1.045)]
    out = []
    for k, line in enumerate((pts, pb)):
        c = S.rail(line)

        def base(u, v, c=c):
            P = c(v)
            t = c(np.minimum(v + 2e-3, 1)) - c(np.maximum(v - 2e-3, 0))
            t /= np.linalg.norm(t, axis=1, keepdims=True)
            o = P - np.stack([0 * v, 0 * v + 0.004, P[:, 2]], 1)
            o[:, 1] *= 1.6
            o /= np.linalg.norm(o, axis=1, keepdims=True)
            w = np.cross(t, o)
            w /= np.linalg.norm(w, axis=1, keepdims=True)
            return P + w * ((u - 0.5) * 0.036)[:, None] + o * 0.012

        def height(u, v, fine):
            e = np.minimum(u, 1 - u)
            return 0.003 * step(0, 0.12, e) - 0.010 * step(0.10, 0.0, e) + (0.0012 * step(0.04, 0.01, np.abs(e - 0.16)) if fine else 0)

        def paint(u, v, P, n, h, k=k):
            e = np.minimum(u, 1 - u)
            c_ = S.cloth(LEATHER * 0.85, P, h, wear=0.6, dirt=0.4, seed=120 + k)
            c_ = mix(c_, LEATHER * 2.0, step(0.12, 0.04, e) * 0.5)
            st = step(0.05, 0.02, np.abs(e - 0.18)) * ((v * 46 % 1) < 0.55)
            return dict(col=mix(c_, THREAD, st * 0.7), rough=0.62, metal=0.0)
        s = S.sheet(f'bandolier_{k}', S.drape(base, height, 1.0), ((5, 22), (2, 10)), (0.036, 0.62), paint, [('chest', 1.0), ('spine', 1.0), ('hips', 0.7), ('clavicle_R', 0.5)])
        out.append(s)
    # The needle case on the breast.
    m = np.array([-0.022, -0.156, 1.275])
    ax = np.array([0.075, 0.0, -0.098]); ax /= np.linalg.norm(ax)
    ot = np.array([0.0, -1.0, 0.0])
    R = np.stack([np.cross(ot, ax), ot, ax], 1).astype(np.float32)

    def case(P):
        Q = (P - m.astype(np.float32)) @ R
        s = C.box(Q, (0.021, 0.011, 0.044), 0.008)
        for i in range(4):
            x = (i - 1.5) * 0.0088
            s = np.minimum(s, C.limb(Q, (x, 0.004, -0.02), (x, 0.005, -0.060 - 0.006 * (i % 2)), 0.0030, 0.0022))
            s = np.minimum(s, C.ball(Q, (x, 0.005, -0.064 - 0.006 * (i % 2)), (0.0042, 0.0032, 0.0052)))
        return s

    def cp(Q, N, b):
        z = (Q - m) @ R[:, 2]
        c = S.cloth(LEATHER * 0.7, Q, np.clip(b * 0.004, -0.4, 0.4), wear=0.9, dirt=0.9, seed=125)
        c = np.where((z < -0.0445)[:, None], LINEN * 1.1, c)
        return dict(col=c, rough=0.55, metal=0.0)
    out.append(S.clay_part('needles', case, m - 0.085, m + 0.085, 0.0026, cp, [('chest', 1.0), ('spine', 1.0)], (420, 130)))
    return out


def hanging():
    """Buckle, a tool pouch at the right hip and three bobbins of ordinary thread at the left."""
    out = []
    bk = np.array([0.030, -0.128, 1.022])

    def buckle(P):
        Q = P - bk.astype(np.float32)
        s = C.box(Q, (0.026, 0.005, 0.027), 0.005)
        s = C.carve(s, C.box(Q, (0.017, 0.02, 0.018), 0.004), 0.002)
        return np.minimum(s, C.limb(Q, (-0.022, -0.004, 0), (0.022, -0.006, 0), 0.0032, 0.0026))

    def mp(Q, N, b):
        c, r = metal(BRASS, BRASS_DARK, Q, b, 0.0014, 92)
        return dict(col=c, rough=r, metal=0.9)
    out.append(S.clay_part('buckle', buckle, bk - [0.034, 0.016, 0.034], bk + [0.034, 0.016, 0.034], 0.0022, mp, 'hips', (300, 70)))

    a = math.radians(248)
    c0 = np.array([math.sin(a) * 0.168, -math.cos(a) * -0.128 * -1 + 0.0, 0.955])
    c0 = np.array([-0.158, -0.070, 0.950])
    yaw = math.atan2(-0.070, -0.158)
    ox, oy = np.array([math.cos(yaw), math.sin(yaw), 0]), np.array([-math.sin(yaw), math.cos(yaw), 0])
    R = np.stack([oy, ox, np.array([0, 0, 1.0])], 1).astype(np.float32)                        # across, outward, up

    def pouch(P):
        Q = (P - c0.astype(np.float32)) @ R
        w = 1 + 0.10 * np.clip(-Q[:, 2] / 0.05, -1, 1)
        s = C.box(Q / np.stack([w, w, w * 0 + 1], 1), (0.046, 0.026, 0.055), 0.020)
        flap = np.maximum(C.box(Q - np.float32([0, 0.004, 0.018]), (0.049, 0.030, 0.042), 0.020), -(Q[:, 2] + 0.018 - 0.30 * np.abs(Q[:, 0]) + 0.006))
        s = np.minimum(s, flap)
        s = C.melt(s, C.ball(Q, (0, 0.036, -0.012), (0.007, 0.005, 0.007)), 0.002)
        for x in (-0.026, 0.026):
            s = np.minimum(s, C.box(Q - np.float32([x, -0.012, 0.062]), (0.008, 0.017, 0.028), 0.004))
        return s

    def pp(Q, N, b):
        L = (Q - c0) @ R
        c = S.cloth(LEATHER, Q, np.clip(b * 0.004, -0.4, 0.4), wear=0.9, dirt=0.9, seed=95)
        peg = np.hypot(L[:, 0], L[:, 2] + 0.012) < 0.0085
        peg &= L[:, 1] > 0.03
        st = step(0.0022, 0.0008, np.abs(np.abs(L[:, 0]) - 0.040)) * ((L[:, 2] * 90 % 1) < 0.6) * (L[:, 1] > 0.0)
        c = mix(c, THREAD, st * 0.7)
        return dict(col=np.where(peg[:, None], BRASS * 0.8, c), rough=np.where(peg, 0.4, 0.62), metal=np.where(peg, 0.9, 0.0))
    out.append(S.clay_part('pouch', pouch, c0 - 0.085, c0 + [0.085, 0.085, 0.10], 0.0040, pp, [('hips', 1.0), ('thigh_R', 0.5)], (640, 220)))

    cols = (rgb(0x8c5a3a), rgb(0xb9ab86), rgb(0x5a7a6a))
    ctr = [np.array([0.158, -0.052, 0.965]), np.array([0.172, -0.006, 0.958]), np.array([0.166, 0.042, 0.966])]

    def bobs(P):
        s = np.full(len(P), 9.0, np.float32)
        for i, c in enumerate(ctr):
            Q = P - c.astype(np.float32)
            g = C.drum(Q, 0.0125 + 0.0018 * np.cos(Q[:, 2] * 90), 0.022, 0.003)
            for z in (0.026, -0.026):
                g = np.minimum(g, C.drum(Q - np.float32([0, 0, z]), 0.0165, 0.0045, 0.0025))
            g = np.minimum(g, C.limb(Q, (0, 0, 0.02), (-0.006, 0, 0.062), 0.0026, 0.0026))
            s = np.minimum(s, g)
        return s

    def bpaint(Q, N, b):
        c = wood(Q, np.array([0, 0, 1.0]), b, 0.002, 97)
        for i, q in enumerate(ctr):
            z = Q[:, 2] - q[2]
            on = (np.abs(z) < 0.0215) & (np.hypot(Q[:, 0] - q[0], Q[:, 1] - q[1]) < 0.03)
            c = np.where(on[:, None], cols[i] * (0.65 + 0.35 * np.sin(z * 2600))[:, None], c)
            c = np.where(((z > 0.032) & (np.hypot(Q[:, 0] - q[0], Q[:, 1] - q[1]) < 0.02))[:, None], LEATHER_DARK * 1.3, c)
        return dict(col=c, rough=0.8, metal=0.0)
    out.append(S.clay_part('bobbins', bobs, np.array([0.13, -0.08, 0.925]), np.array([0.20, 0.07, 1.035]), 0.0030, bpaint, [('hips', 1.0), ('thigh_L', 0.5)], (620, 180)))
    return out


# ------------------------------------------------------------------ the loom on the left forearm, the shuttle in the right hand
def loom(J):
    el, wr = np.array(J['elbow_L']), np.array(J['wrist_L'])
    d = (wr - el) / np.linalg.norm(wr - el)
    f = np.array([0, -1.0, 0])
    o = -np.array(J.palm_normal)
    L = float(np.linalg.norm(wr - el))
    R = np.stack([d, f, o], 1).astype(np.float32)                              # along the arm, to the front, off the back of the arm
    e32 = el.astype(np.float32)
    a0, a1 = 0.030, L + 0.022

    def frame(P):
        Q = (P - e32) @ R
        s = np.full(len(P), 9.0, np.float32)
        for y in (0.074, -0.074):                                              # side rails, bowed like a harp's
            bow = Q - np.stack([0 * Q[:, 0], np.sign(y) * 0.011 * np.sin(np.clip((Q[:, 0] - a0) / (a1 - a0), 0, 1) * math.pi) + y, 0 * Q[:, 0] + 0.066], 1)
            s = np.minimum(s, C.box(bow - np.float32([(a0 + a1) / 2, 0, 0]), ((a1 - a0) / 2 + 0.012, 0.0072, 0.0092), 0.0035))
        for x, h in ((a0, 0.012), (a1, 0.012)):                                # the two beams
            s = C.melt(s, C.limb(Q, (x, -0.086, 0.066), (x, 0.086, 0.066), h, h), 0.003)
            for y in (0.088, -0.088):
                s = np.minimum(s, C.ball(Q, (x, y, 0.066), (0.0135, 0.009, 0.0135)))
        comb = C.box(Q - np.float32([L * 0.50, 0, 0.077]), (0.0055, 0.080, 0.0065), 0.002)
        s = np.minimum(s, comb)
        for i in range(7):
            s = np.minimum(s, C.box(Q - np.float32([L * 0.50, (i - 3) * 0.0206, 0.066]), (0.0022, 0.0024, 0.011), 0.001))
        for x in (a0 + 0.034, a1 - 0.042):                                     # posts down to the straps
            for y in (0.034, -0.034):
                s = C.melt(s, C.limb(Q, (x, y * 2.0, 0.062), (x, y, 0.026), 0.0060, 0.0072), 0.003)
        return s

    def fp(Q, N, b):
        q = (Q - el) @ R
        w = wood(Q, d, b, 0.0014, 100)
        c, r = metal(BRASS, BRASS_DARK, Q, b, 0.0012, 101)
        caps = (np.abs(q[:, 1]) > 0.0815) | ((np.abs(q[:, 0] - L * 0.5) < 0.008)) | (q[:, 2] < 0.052)
        for x in (a0, a1):
            caps |= (np.abs(np.abs(q[:, 1]) - 0.054) < 0.0035) & (np.abs(q[:, 0] - x) < 0.016)
        return dict(col=np.where(caps[:, None], c, w), rough=np.where(caps, r, 0.55), metal=np.where(caps, 0.9, 0.0))
    ext = np.abs(R) @ np.array([(a1 - a0) / 2 + 0.035, 0.108, 0.044])
    mid = el + d * (a0 + a1) / 2 + o * 0.056
    out = [S.clay_part('loom', frame, mid - ext, mid + ext, 0.0032, fp, 'forearm_L', (1120, 560), smart=50, density=0.9)]
    for i, x in enumerate((a0 + 0.034, a1 - 0.042)):
        c = el + d * x
        base = S.tube([c - d * 0.013, c + d * 0.013], [(0.0465 - 0.006 * i, 0.0465 - 0.006 * i)] * 2, (0, -1, 0))

        def sp(u, v, P, n, h, seed=103 + i):
            e = np.minimum(v, 1 - v)
            return dict(col=mix(S.cloth(LEATHER * 0.75, P, h, seed=seed), LEATHER * 1.6, step(0.16, 0.05, e) * 0.5), rough=0.6, metal=0.0)
        out.append(S.sheet(f'loom_strap_{i}', S.drape(base, lambda u, v, fine: 0.004 * step(0, 0.15, np.minimum(v, 1 - v)) - 0.003 * step(0.15, 0, np.minimum(v, 1 - v)), 1.0), ((18, 4), (8, 1)), (0.28, 0.026), sp, 'forearm_L', closed=True))
    for i in range(6):
        y = (i - 2.5) * 0.0206
        p = [el + d * (a0 + 0.004) + o * 0.0755 + f * y, el + d * (a1 - 0.004) + o * 0.0755 + f * y]
        out.append(S.sheet(f'warp_{i}', (lambda b: lambda u, v, fine: b(u, v))(S.tube(p, [0.0021, 0.0021], (0, 0, 1))), ((4, 1), (3, 1) if i in (0, 2, 3, 5) else None), (0.01, 0.2), None, 'forearm_L', closed=True, slot=1))
    return out


def shuttle(J):
    m = lambda v: np.array([-v[0], v[1], v[2]])
    d, n = m(J.arm_dir), m(J.palm_normal)
    grip = np.array(J['wrist_R']) + d * (J.p.palm * 0.55) + n * 0.035
    s = np.array([0, -1.0, 0])
    a = grip - s * 0.12
    R = np.stack([s, d, n], 1).astype(np.float32)                              # along the shuttle, across, up out of the palm
    A = a.astype(np.float32)

    def fld(P):
        Q = (P - A) @ R
        t = np.clip(Q[:, 0] / 0.42, 0, 1)
        r = 0.0045 + 0.0245 * np.maximum(np.sin(t * math.pi), 0) ** 0.62
        q = np.stack([Q[:, 1] / 1.08, Q[:, 2] / 0.84], 1)
        hull = np.hypot(q[:, 0], q[:, 1]) - r
        hull = np.maximum(hull, np.abs(Q[:, 0] - 0.21) - 0.21) * 0.8
        well = C.box(Q - np.float32([0.245, 0, -0.014]), (0.066, 0.0165, 0.020), 0.010)            # the well the bobbin sits in, on the back of the hand
        hull = C.carve(hull, well, 0.004)
        for x in (0.098, 0.150):
            hull = C.melt(hull, np.maximum(np.hypot(q[:, 0], q[:, 1]) - r - 0.0022, np.abs(Q[:, 0] - x) - 0.0045), 0.002)
        return hull

    def pt(Q, N, b):
        q = (Q - a) @ R
        w = wood(Q, s, b, 0.0016, 110)
        c, r = metal(BRASS, BRASS_DARK, Q, b, 0.0012, 111)
        tip = (q[:, 0] < 0.045) | (q[:, 0] > 0.372) | (np.abs(q[:, 0] - 0.098) < 0.006) | (np.abs(q[:, 0] - 0.150) < 0.006)
        cord = (q[:, 0] > 0.104) & (q[:, 0] < 0.144)
        w = np.where(cord[:, None], S.cloth(LEATHER_DARK * 1.5, Q, 0 * b, seed=112) * (0.6 + 0.4 * np.sin(q[:, 0] * 1500))[:, None], w)
        return dict(col=np.where(tip[:, None], c, w), rough=np.where(tip, r, np.where(cord, 0.8, 0.5)), metal=np.where(tip, 0.9, 0.0))
    ext = np.abs(R) @ np.array([0.225, 0.042, 0.036])
    mid = a + s * 0.21
    out = [S.clay_part('shuttle', fld, mid - ext, mid + ext, 0.0034, pt, 'shuttle', (660, 320), smart=60)]
    c = a + s * 0.245 - n * 0.010

    def bob(u, v, fine):
        b = S.tube([c - s * 0.052, c - s * 0.046, c - s * 0.02, c + s * 0.02, c + s * 0.046, c + s * 0.052], [0.002, 0.009, 0.0135, 0.0135, 0.009, 0.002], tuple(-n))
        return b(u, v)
    out.append(S.sheet('bobbin', bob, ((10, 8), (6, 4)), (0.06, 0.1), None, 'shuttle', closed=True, slot=1))
    return out


def body(J):
    return coat() + tunic() + [sleeve(J, 'L'), sleeve(J, 'R')] + hand(J) + forearm(J) + leg(J) + belts() + bandolier(J) + hanging() + loom(J) + shuttle(J)


def parts(J=None):
    from kzs import rig
    if J is None:
        from heroes import kaizz
        J = rig.joints(kaizz.PROPORTIONS)
    return bust() + body(J)
