"""Sefa's surface: the one who fell upward (docs/hero-overhaul/DIRECAO_ARTISTICA.md §3.5).

Everything soft on her obeys the other gravity. The skirt over her habit opens upward round the waist like the petals of a water lily, the ends of
the sash and the scarf climb, and on the cloth embroidered rain rises from the hem. Under it a small athletic body, bare arms, wrapped shins, bare
feet that point at a floor they do not touch. A shaved head with a line of gold dots, a calm smile, a broken ring of cut stones over it whose marks
are her only light; an anchor hangs upside down beside her, its iron furred with barnacles, its chain floating. Metres, z up, facing -y, left is +x.
The skeleton, the clips and the orbits are in heroes/sefa.py.
"""
from __future__ import annotations

import math

import numpy as np

from kzs import clay as C
from kzs import figure as G
from kzs import head as H
from kzs import part as S
from kzs.part import mix, noise, rgb, rough_noise, step

SKIN, SKIN_RED, LIP = rgb(0xb98868), rgb(0xab5746), rgb(0xa23a48)
SLATE, SLATE_DARK, SLATE_LIGHT = rgb(0x59628c), rgb(0x262b48), rgb(0x98a2c8)
SAND, SAND_DARK = rgb(0xd6c49e), rgb(0x8d7a56)
SCARF, SCARF_LIGHT = rgb(0xaab4ea), rgb(0xe2e6ff)
SILVER = rgb(0xdfe4f6)
GOLD, GOLD_DARK = rgb(0xdcb468), rgb(0x5e421c)
ROPE = rgb(0xb59a68)
IRON, IRON_DARK = rgb(0x5c6680), rgb(0x1c2030)
STONE, STONE_DARK = rgb(0x8790ac), rgb(0x3c425a)
WOOD, WOOD_DARK = rgb(0x8a5a38), rgb(0x3a2214)
SHELL = rgb(0xd8d2c4)

HU = 0.0102
HEAD_AT = (0.0, -0.012, 1.5205)
FACE = H.Face(smooth=True, dome=True, skull=(6.75, 8.9, 7.8), face_w=5.00, cheek=(4.7, 9.0), cheek_out=1.05, hollow=0.20, flesh=0.85, chin=(0.46, 8.35, 1.2), chin_up=0.85, brow=0.18, brow_z=13.05,
              eye=(3.12, 11.05), eye_r=1.41, eye_y=-5.72, open=(1.86, 0.57, 0.41), tilt=0.36, nose=(0.44, 10.15, 7.95), nose_tip=0.76, nostril=0.95, mouth=(2.10, 4.95), lips=(0.66, 0.86), smile=0.34,
              ear=0.98, neck=3.05, cords=0.0, ear_x=6.75, holes=0.9, socket=0.80)
SEFA = G.Person(face=FACE, unit=HU, at=HEAD_AT, skin=SKIN, red=SKIN_RED, lip=LIP, hair=rgb(0x2c1c1a), tired=0.05, brow_weight=0.46, brow_arch=0.86, lash=1.0, iris=rgb(0x6f8ae6), iris_dark=rgb(0x141a3c), veins=0.08,
                lid_shade=0.5, glint=True, crease=0.12, clear=0.92)


def _h(i, j, k):
    return S._hash(i.astype(np.int64), j.astype(np.int64), np.zeros(len(i), np.int64), k)


def rain(s, t, a=0.030, seed=3, much=1.0):
    """Drops that rise: round heads up, tails trailing below them. `t` runs down the cloth."""
    j = np.floor(t / (a * 1.5))
    k = np.zeros(len(s))
    for dj in (-1, 0, 1):
        q = j + dj
        x_ = s + (q % 2) * a * 0.5
        i = np.floor(x_ / a)
        big = 0.55 + 0.6 * _h(i, q, seed)
        cx, cy = (i + 0.5 + 0.30 * (_h(i, q, seed + 1) - 0.5)) * a, (q + 0.35 + 0.4 * _h(i, q, seed + 2)) * a * 1.5
        x, y = np.abs(x_ - cx), t - cy
        r = 0.0033 * big * (_h(i, q, seed + 4) < much)
        head = step(0.0004, -0.0004, np.hypot(x, y) - r) * (r > 0)
        tail = step(0.0003, -0.0003, x - r * np.clip(1 - y / (a * 0.80 * big), 0, 1) ** 1.8) * (y > 0) * (r > 0) * (y < a * 0.80 * big)
        k = np.maximum(k, np.maximum(head, tail))
    return k


def waves(s, e, high=0.034, p=0.046):
    """A border of the sea turned over: rows of nested arcs between two threads. `e`: in from the edge."""
    k = np.zeros(len(s))
    x = (s / p) % 1 - 0.5
    r = np.hypot(x * p, e - 0.006)
    for q in (0.021, 0.015, 0.009, 0.0035):
        k = np.maximum(k, step(0.0012, 0.0006, np.abs(r - q)))
    x2 = ((s / p) + 0.5) % 1 - 0.5
    r2 = np.hypot(x2 * p, e - 0.018)
    for q in (0.012, 0.007):
        k = np.maximum(k, step(0.0011, 0.0005, np.abs(r2 - q)) * (r > 0.0225))
    k = np.maximum(k * (e > 0.006) * (e < high - 0.003), np.maximum(step(0.0014, 0.0007, np.abs(e - 0.004)), step(0.0014, 0.0007, np.abs(e - high))))
    return k


def thread(c, k, col=SILVER):
    return mix(c, col, k)


def cloth(base, P, n, h, seed, light):
    """Thick cotton dyed in a vat: paler where it stands out, with the light sliding on its turns."""
    c = S.cloth(base, P, h, wear=0.45, dirt=0.35, seed=seed)
    turn = np.clip(1 - np.abs(n[:, 1]), 0, 1) ** 2
    c = c * (0.90 + 0.28 * turn + 0.12 * rough_noise(P, 10, seed + 5))[:, None]
    return mix(c, light, 0.10 * turn)


gem = G.gem


# ------------------------------------------------------------------ head
def head_paint(Q, N, b, c, rough, d):
    x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
    front = y < -4.5
    g = lambda cx, cz, rx, rz: np.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2)) * front
    # A shaved scalp: the shadow of the hair that would grow, its edge high on the brow and before the ears.
    az = np.degrees(np.arctan2(x, -(y - 0.9)))
    edge = np.interp(az, [0, 25, 45, 60, 75, 88, 100, 125, 150, 180], [17.4, 17.6, 16.6, 13.8, 11.2, 10.6, 12.6, 7.0, 4.2, 3.4])
    scalp = step(-1.5, 1.9, z - edge + 0.2 * rough_noise(Q, 1.2, 8)) * (np.hypot(x - 7.2, z - 10.4) > 2.4)
    c = mix(c, SKIN * np.array([0.40, 0.40, 0.52]), scalp * (0.66 + 0.16 * noise(Q, 5.0, 9) + 0.10 * noise(Q * np.array([1, 1, 0.5]), 9.0, 10)))
    shine = np.clip(N @ np.array([0.10, -0.35, 0.93]), 0, 1) ** 10
    c = mix(c, rgb(0xf0cfae), 0.22 * shine * scalp)
    c = mix(c, rgb(0xc05c48), 0.15 * g(4.2, 7.9, 1.8, 1.1) + 0.16 * g(0, 7.9, 0.9, 0.8))
    light = np.clip(0.55 * g(4.5, 9.3, 1.3, 0.55) + 0.7 * g(0, 9.4, 0.26, 1.5) + 0.8 * g(0, 6.3, 0.35, 0.22), 0, 1)
    c = mix(c, rgb(0xf2cfa8), light * 0.40)
    ex, ez = x - FACE.eye[0], z - FACE.eye[1]
    hi, lo = H._lid_line(FACE, ex)
    near = step(2.6, 1.7, np.abs(ex)) * front
    shade = step(1.5, 0.2, ez - hi) * step(-0.12, 0.05, ez - hi) * near
    c = mix(c, rgb(0x4f4a86), shade * 0.36)                                    # a dusk-blue on the lids
    c = mix(c, GOLD, 0.8 * step(0.13, 0.05, np.abs(ez - hi - 0.42 + 0.03 * ex)) * step(0.0, 0.8, ex) * step(2.1, 1.7, ex) * front)
    gloss = np.exp(-(((x - 0.4) / 0.8) ** 2 + ((z - 4.35) / 0.19) ** 2)) * front
    c = mix(c, rgb(0xf0b4a4), gloss * 0.34)
    # The dots: a line from the brow to the crown, a wheel of them on top.
    k = np.zeros(len(x))
    top = z > 15
    for i in range(7):
        a = math.radians(24 + 11.5 * i)
        p = np.array([0, 0.9 - math.cos(a) * 9.6, 13.4 + math.sin(a) * 9.6])
        r = 0.20 + 0.055 * i
        k = np.maximum(k, step(r + 0.05, r - 0.05, np.sqrt(x ** 2 + ((y - p[1]) * math.sin(a) + 0 * z) ** 2 + ((z - p[2]) * math.cos(a)) ** 2)) * (y < 0.5) * (z > 14))
    q, a = np.hypot(Q[:, 0], y - 1.6), np.arctan2(Q[:, 0], y - 1.6)
    for R, n, r in ((3.3, 12, 0.27), (4.7, 24, 0.17)):
        w = (((a / (2 * math.pi) * n) % 1) - 0.5) / n * 2 * math.pi * R
        k = np.maximum(k, step(r + 0.05, r - 0.05, np.hypot(q - R, w)) * top)
    k = np.maximum(k, step(0.10, 0.04, np.abs(q - 2.35)) * top)
    for cx, cz, r in ((5.35, 9.75, 0.17), (5.75, 9.05, 0.14), (6.05, 8.35, 0.11)):   # and three under the corner of each eye
        k = np.maximum(k, step(r + 0.05, r - 0.05, np.hypot(x - cx, z - cz)) * (y < -1.5))
    c = mix(c, GOLD * 1.12, k)
    return c, np.clip(rough - 0.12 - 0.20 * gloss - 0.18 * light - 0.14 * scalp - 0.34 * k, 0.2, 1)


def head():
    out = [G.head_part(SEFA, (5500, 1300), more=head_paint, dense_at=(((0, 0, 20), (6, 6, 4), 0.10),), lo=(-9.6, -13, -8.5))] + G.eyes(SEFA)
    at = np.array(HEAD_AT)
    for s in (1, -1):                                                         # a gold ring through each ear, and a moonstone under it
        o = at + np.array([7.55 * s, 0.2, 7.5]) * HU

        def fld(P, o=o):
            q = P - o.astype(np.float32)
            r = np.sqrt((np.hypot(q[:, 1], q[:, 2] + 0.004) - 0.0095) ** 2 + q[:, 0] ** 2) - 0.0014
            r = np.minimum(r, C.limb(q, (0, 0, -0.0135), (0, 0, -0.0185), 0.0015, 0.0012))
            return np.minimum(r, np.sqrt((np.hypot(q[:, 0], q[:, 2] + 0.0255) - 0.0062) ** 2 + (q[:, 1] * 0.9) ** 2) - 0.0014)

        def paint(P, N, b):
            c, r = G.metal(P, b, 0.0006, 21, GOLD, GOLD_DARK)
            return dict(col=c, rough=r * 0.8, metal=0.95)
        out.append(S.clay_part('earring_' + 'LR'[s < 0], fld, o - [0.010, 0.014, 0.036], o + [0.010, 0.014, 0.010], 0.0011, paint, 'head', (190, 50), density=1.2, share='earring'))
        out.append(gem('gem_ear_' + 'LR'[s < 0], o + [0, 0, -0.0255], 0.0046, 0.0052, 'head'))
    return out


def ring():
    """Nine cut stones that keep the shape of a ring they once were. Each has a mark of light on its outer face."""
    from heroes import sefa as B
    c, R0 = np.array(B.RING_C) + [0, 0, 0.016], 0.092
    T = np.array(B.RING_TILT)
    n = 9
    ang = [(i + 0.5) / n * 2 * math.pi for i in range(n)]
    size = [1.0, 0.86, 1.1, 0.92, 1.05, 0.82, 1.08, 0.95, 1.0]
    lift = [0.000, 0.004, -0.003, 0.002, -0.004, 0.005, 0.001, -0.003, 0.003]

    def fld(P):
        q = (P - c.astype(np.float32)) @ T.astype(np.float32)
        a, r = np.arctan2(q[:, 1], q[:, 0]), np.hypot(q[:, 0], q[:, 1])
        s = np.full(len(P), 9.0, np.float32)
        for t, k, l in zip(ang, size, lift):
            w = (a - t + math.pi) % (2 * math.pi) - math.pi
            z = q[:, 2] - l
            along = np.abs(w) * R0 - 0.0245 * k
            box = np.maximum(np.maximum(np.abs(r - R0) - 0.0115 * k, np.abs(z) - 0.0125 * k), along)
            cut = np.maximum(np.maximum((np.abs(r - R0) + np.abs(z)) * 0.7071 - 0.0128 * k, (np.abs(z) + along + 0.0245 * k) * 0.7071 - 0.0230 * k), (np.abs(r - R0) + along + 0.0245 * k) * 0.7071 - 0.0222 * k)
            s = np.minimum(s, np.maximum(box, cut))
        return s + 0.0006 * noise(P, 130, 5)

    def paint(P, N, b):
        c_ = mix(np.repeat(STONE[None], len(P), 0) * (1 + 0.25 * rough_noise(P, 60, 31))[:, None], STONE_DARK, np.clip(0.35 - b * 0.0016 + 0.4 * rough_noise(P, 25, 32), 0, 0.8))
        vein = step(0.06, 0.02, np.abs(noise(P, 38, 33)))
        c_ = mix(c_, SILVER, vein * 0.6)
        return dict(col=c_, rough=0.42 - 0.12 * vein, metal=0.0)
    e = np.array([R0 + 0.020, R0 + 0.020, R0 * 0.72 + 0.016])
    out = [S.clay_part('ring', fld, c - e, c + e, 0.0032, paint, 'head', (900, 230), smart=40, density=0.9)]
    for i, (t, k, l) in enumerate(zip(ang, size, lift)):
        def mark(u, v, fine, t=t, k=k, l=l, i=i):                              # a lozenge in every stone, a bar beside it in every third
            a = t + (u - 0.5) * 0.30 * k
            z = l + (v - 0.5) * 0.0135 * k * (1 - np.abs(u - 0.5) * 2 * (0.95 if i % 3 else 0.35))
            r = R0 + 0.0123 * k
            return c + np.stack([np.cos(a) * r, np.sin(a) * r, z], 1) @ T.T
        G.seen_from(mark, lambda P: P - c, (3, 2))
        out.append(S.sheet(f'rune_{i}', mark, ((3, 2), (2, 1)), (0.03, 0.015), None, 'head', closed=None, slot=1))
    return out


# ------------------------------------------------------------------ habit
ROWS = [(1.455, 0.050, 0.048, 0.008), (1.432, 0.098, 0.074, 0.008), (1.402, 0.150, 0.090, 0.008), (1.36, 0.170, 0.101, 0.007), (1.30, 0.172, 0.112, 0.006), (1.20, 0.163, 0.112, 0.006), (1.11, 0.137, 0.101, 0.006), (1.035, 0.110, 0.088, 0.004), (0.97, 0.119, 0.094, 0.004),
        (0.88, 0.146, 0.113, 0.003), (0.76, 0.143, 0.112, -0.002), (0.64, 0.143, 0.114, -0.008), (0.52, 0.146, 0.118, -0.012)]
HABIT_W = [('hips', 1.0), ('spine', 1.0), ('chest', 1.0), ('thigh_L', 0.9), ('thigh_R', 0.9), ('shin_L', 0.4), ('shin_R', 0.4), ('clavicle_L', 0.5), ('clavicle_R', 0.5), ('neck', 0.25)]
SASH_Z = 1.012


def habit():
    CG, CT = 0.94, 1.02
    base = G.ring_base(ROWS)
    F = S.Folds()
    top = 0.44
    for i in range(12):
        u = (i + 0.5) / 12 + 0.012 * math.sin(i * 2.3)
        l = 0.10 + 0.07 * abs(math.sin(i * 1.9))
        F.add([(u * CG, top - 0.015), (u * CG + 0.012 * math.sin(i * 5), top - 0.015 - l * 0.5), (u * CG + 0.03 * math.sin(i * 4), top - 0.015 - l)], 0.017, 0.010, 1.0, (0.0, 0.7))
        l = 0.22 + 0.18 * abs(math.sin(i * 2.7))
        F.add([(u * CG, top + 0.02), (u * CG + 0.03 * math.sin(i * 3.1), top + l * 0.5), (u * CG + 0.06 * math.sin(i * 1.3), top + l)], 0.020, 0.010, 1.0, (0.0, 0.6))
    for u, t, l, h in ((0.5, 0.80, .16, .010), (0.42, 0.86, .14, .010), (0.58, 0.72, .14, .010), (0.08, 0.84, .16, .009), (0.93, 0.76, .14, .009)):
        F.add([(u * CG - l * .6, t + 0.03), (u * CG, t), (u * CG + l * .6, t + 0.02)], 0.018, h, 1.0, (0.4, 0.4))

    def lines(P):
        """Where the two fronts cross: distances from the edge of the left one, the right one; the shirt seen between."""
        d = 1.455 - P[:, 2]
        L = (P[:, 0] - (0.050 - 0.325 * d)) * 0.95
        R = ((-0.050 + 0.36 * d) - P[:, 0]) * 0.94
        on = (P[:, 1] < 0.0) * (P[:, 2] > 1.0)
        return np.where(on, L, 9.0), np.where(on, R, 9.0), on

    def height(u, v, fine):
        s, t = u * CG, v * CT
        L, R, on = lines(base(u, v))
        h = F(s, t, wrap=CG) * step(0.03, 0.12, v)
        over = step(0.0, 0.004, L) * on
        under = step(0.0, 0.004, R) * on * (1 - over)
        h = h + 0.0055 * over + 0.0020 * under + 0.0022 * (over * step(0.026, 0.024, L) + under * step(0.026, 0.024, R))
        if fine:
            e = (1 - v) * CT
            h = h + 0.0009 * np.maximum(rain(s, t, much=0.10 + 0.95 * v ** 1.3), waves(s, e, 0.034, CG / 20) * (e < 0.036))
        return h

    def paint(u, v, P, n, h):
        s, t, e = u * CG, v * CT, (1 - v) * CT
        L, R, on = lines(P)
        c = cloth(SLATE, P, n, h, 41, SLATE_LIGHT)
        shirt = on & (L < 0) & (R < 0)
        c = np.where(shirt[:, None], cloth(SAND * 1.08, P, n, h, 42, SILVER) * 0.8, c)
        near = np.where(L >= 0, L, R)
        band = on * (near >= 0) * step(0.0255, 0.0240, near)
        c = mix(c, cloth(SAND, P, n, h, 43, SILVER), band)
        zig = step(0.0012, 0.0006, np.abs(near - 0.0125 - 0.0035 * np.sin((P[:, 2] - P[:, 0]) * 2 * math.pi / 0.016))) + step(0.0010, 0.0005, np.abs(near - 0.0035)) + step(0.0010, 0.0005, np.abs(near - 0.0215))
        c = mix(c, SLATE_DARK, np.clip(zig, 0, 1) * band * 0.85)
        k = rain(s, t, much=0.10 + 0.95 * v ** 1.3) * step(0.030, 0.045, near) * (~shirt) * step(0.10, 0.14, v) * np.where(np.abs(P[:, 2] - SASH_Z) < 0.05, 0, 1)
        low = step(0.0375, 0.0360, e)
        c = mix(c, cloth(SLATE_DARK, P, n, h, 44, SLATE), low)
        k = np.maximum(k * (e > 0.05), waves(s, e, 0.034, CG / 20) * low)
        c = thread(c, k * 0.92)
        return dict(col=c, rough=0.86 - 0.42 * k, metal=0.35 * (k > 0.5))
    surf = S.drape(base, height, 1.0)
    outer = S.sheet('habit', surf, ((44, 26), (24, 13)), (CG, CT), paint, HABIT_W, closed=True, density=1.15)

    def dark(u, v, P, n, h):
        return dict(col=S.cloth(SLATE_DARK * 0.6, P, h, seed=46), rough=0.9, metal=0.0)

    def inside(u, v, fine=False):
        P = surf(u, 0.80 + 0.195 * v, False)
        q = P - np.array([0, -0.006, 0]) * [1, 1, 1]
        q[:, 2] = 0
        return P - q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9) * 0.006
    out = [outer, S.flip(S.sheet('habit_in', S.drape(inside, lambda u, v, f: 0 * u, 1.0), ((26, 3), (16, 2)), (0.8, 0.2), dark, HABIT_W, closed=True, density=0.35))]
    return out


def petals():
    """The skirt over the habit. It should hang from the sash; it stands round her like an open flower."""
    out = []
    R = S.rail(ROWS)
    vv = np.linspace(0, 1, 400)
    zz = R(vv)[:, 0]
    Wp = [('spine', 1.0), ('hips', 0.75), ('chest', 0.55)]
    #           azimuth from the front (+ left), half width, tip height, how far it leans out, layer
    for i, (az, half, tip, lean, lay) in enumerate(((180, 42, 1.345, 0.150, 0.010), (120, 38, 1.320, 0.165, 0.004), (-120, 38, 1.320, 0.165, 0.004), (150, 34, 1.270, 0.200, 0.022), (-150, 34, 1.270, 0.200, 0.022),
                                                     (70, 34, 1.235, 0.150, 0.014), (-70, 34, 1.235, 0.150, 0.014))):
        def base(u, v, az=az, half=half, tip=tip, lean=lean, lay=lay):
            x = (u - 0.5) * 2
            wide = np.interp(v, [0, .15, .35, .6, .8, .93, 1], [.62, .84, 1.0, .92, .62, .30, .02])
            z = SASH_Z - 0.012 + (tip - SASH_Z + 0.012) * v
            q = R(np.interp(-z, -zz, vv))
            a = np.radians(az + x * half * wide)
            off = 0.010 + lay * step(0, 0.2, v) + lean * v ** 1.45 - 0.026 * np.abs(x) ** 2 * wide * step(0.1, 0.5, v) + 0.030 * step(0.82, 1.0, v)
            rx, ry = np.minimum(q[:, 1], 0.150) + off, np.minimum(q[:, 2], 0.112) + off
            z = z - 0.030 * step(0.8, 1.0, v) - 0.010 * np.abs(x) * v
            return np.stack([np.sin(a) * rx, -np.cos(a) * ry + q[:, 3], z], 1)
        W_, H_ = 0.27, tip - SASH_Z + 0.05

        def height(u, v, fine, W_=W_):
            x = (u - 0.5) * 2
            h = 0.0045 * np.sin(x * 9 + 0.6) * step(0.05, 0.4, v) * step(1.0, 0.6, np.abs(x)) + 0.004 * np.exp(-(x / 0.10) ** 2)
            return h

        def edge(u, v, W_=W_, H_=H_):
            wide = np.interp(v, [0, .15, .35, .6, .8, .93, 1], [.62, .84, 1.0, .92, .62, .30, .02])
            return np.minimum((0.5 - np.abs(u - 0.5)) * W_ * wide, (1 - v) * H_ * 0.8)

        def outer(u, v, P, n, h, i=i, edge=edge, W_=W_, H_=H_):
            e = edge(u, v)
            c = cloth(SLATE, P, n, h, 51 + i, SLATE_LIGHT)
            wide = np.interp(v, [0, .15, .35, .6, .8, .93, 1], [.62, .84, 1.0, .92, .62, .30, .02])
            k = rain((u - 0.5) * W_ * wide + 0.4, -v * H_ + 2.0, 0.026, 9, 0.9 - 0.7 * v) * (e > 0.020)
            rim = step(0.0135, 0.0125, e)
            c = mix(c, cloth(SAND, P, n, h, 53, SILVER), rim)
            st = step(0.0012, 0.0006, np.abs(e - 0.0165))
            c = mix(c, SILVER, np.maximum(k, st) * 0.9)
            return dict(col=c, rough=0.86 - 0.40 * k, metal=0.35 * (k > 0.5))

        def lining(u, v, P, n, h, i=i, edge=edge):
            e = edge(u, v)
            x = (u - 0.5) * 2
            c = cloth(SCARF, P, n, h, 61 + i, SCARF_LIGHT)
            c = mix(c, SLATE, 0.75 * step(0.75, 0.05, v))
            vein = np.maximum(step(0.030, 0.012, np.abs(x)), step(0.022, 0.010, np.abs((v * 9 - np.abs(x) * 2.2) % 1 - 0.5) * (0.35 + 0.5 * np.abs(x))) * (np.abs(x) < 0.86))
            c = mix(c, SILVER, vein * 0.55 * step(0.1, 0.4, v))
            c = mix(c, cloth(SAND, P, n, h, 53, SILVER), step(0.0135, 0.0125, e))
            return dict(col=c, rough=0.62, metal=0.0)
        a = math.radians(az)
        out_dir = np.array([math.sin(a), -math.cos(a), 0])
        front = S.drape(base, height, 1.0)
        f1 = lambda u, v, fine, front=front: front(u, v, fine)
        f2 = lambda u, v, fine, front=front, base=base: front(u, v, False) - 0.0040 * (np.array([1, 1, 0]) * base(u, v)) / 0.18 + np.array([0, 0, 0.0010])
        G.seen_from(f1, lambda P, o=out_dir: np.repeat(o[None], len(P), 0))
        G.seen_from(f2, lambda P, o=out_dir: np.repeat(-o[None], len(P), 0))
        nm = ['back', 'sideL', 'sideR', 'midL', 'midR', 'frontL', 'frontR'][i]
        sh = ['pb', 'ps', 'ps', 'pm', 'pm', 'pf', 'pf'][i]
        out.append(S.sheet('petal_' + nm, f1, ((8, 8), (4, 4)), (W_, H_), outer, Wp, closed=None, density=1.0, share=sh))
        out.append(S.sheet('petal_in_' + nm, f2, ((8, 8), (4, 4)), (W_, H_), lining, Wp, closed=None, density=1.0, share=sh + 'i'))
    # The hem of the habit has turned up too: a ring of small petals.
    n = 9
    lobe = lambda u: np.abs(np.cos(u * n * math.pi)) ** 0.55

    def hem(u, v, side):
        a = u * 2 * math.pi
        z = 0.508 + v * (0.045 + 0.075 * lobe(u))
        off = 0.004 + 0.046 * v ** 1.3 * (0.55 + 0.45 * lobe(u)) - 0.004 * side
        q = R(np.interp(-np.minimum(z, 0.60), -zz, vv))
        return np.stack([np.sin(a) * (q[:, 1] + off), np.cos(a) * (q[:, 2] + off) + q[:, 3], z + 0.001 * side], 1)
    Wh = [('thigh_L', 0.9), ('thigh_R', 0.9), ('hips', 0.9), ('shin_L', 0.35), ('shin_R', 0.35)]
    HW, HH = 0.95, 0.125

    def rim(u, v):
        return (1 - v) * (0.045 + 0.075 * lobe(u)) * 0.95

    def hem_out(u, v, P, nn, h):
        c = cloth(SLATE_DARK, P, nn, h, 71, SLATE)
        k = rain(u * HW, -v * HH + 1.0, 0.021, 15, 0.7) * (rim(u, v) > 0.016)
        c = mix(c, cloth(SAND, P, nn, h, 53, SILVER), step(0.0095, 0.0085, rim(u, v)))
        return dict(col=mix(c, SILVER, k * 0.9), rough=0.85 - 0.4 * k, metal=0.3 * (k > 0.5))

    def hem_in(u, v, P, nn, h):
        c = mix(cloth(SCARF, P, nn, h, 72, SCARF_LIGHT), SLATE, 0.8 * step(0.8, 0.0, v))
        vein = step(0.16, 0.06, np.abs((u * n + 0.5) % 1 - 0.5) * 2)
        c = mix(c, SILVER, vein * 0.4 * v)
        return dict(col=mix(c, cloth(SAND, P, nn, h, 53, SILVER), step(0.0095, 0.0085, rim(u, v))), rough=0.65, metal=0.0)
    away = lambda P: P * [1, 1, 0] - [0, -0.012, 0]
    h1, h2 = (lambda u, v, fine: hem(u, v, 0)), (lambda u, v, fine: hem(u, v, 1))
    G.seen_from(h1, away, (24, 3))
    G.seen_from(h2, lambda P: -away(P), (24, 3))
    out.append(S.sheet('hem', h1, ((36, 4), (18, 2)), (HW, HH), hem_out, Wh, closed=None, density=1.0))
    out.append(S.sheet('hem_in', h2, ((36, 4), (18, 2)), (HW, HH), hem_in, Wh, closed=None, density=0.8))
    return out


def sash():
    """Wide cloth wound twice, a rope over it, a knot on her left whose ends climb."""
    base = G.ring_base([(SASH_Z + 0.036, 0.120, 0.096, 0.004), (SASH_Z + 0.018, 0.1215, 0.0980, 0.004), (SASH_Z - 0.018, 0.1240, 0.0995, 0.004), (SASH_Z - 0.038, 0.1260, 0.1000, 0.004)])
    CG, CT = 0.76, 0.078

    def height(u, v, fine):
        s = u * 2 * math.pi
        k = v * 4.0 + 0.55 * np.sin(s + 0.4) + 0.25 * np.sin(2 * s)
        return 0.0050 * np.abs(np.sin(k * math.pi)) ** 0.7 + 0.004 * np.sin(np.clip(v, 0, 1) * math.pi)

    def paint(u, v, P, n, h):
        c = cloth(SAND, P, n, h, 71, SILVER)
        k = v * 4.0 + 0.55 * np.sin(u * 2 * math.pi + 0.4) + 0.25 * np.sin(4 * math.pi * u)
        c = c * (0.55 + 0.45 * np.abs(np.sin(k * math.pi)) ** 0.5)[:, None]
        return dict(col=c, rough=0.88, metal=0.0)
    W = [('hips', 1.0), ('spine', 1.0)]
    out = [S.sheet('sash', S.drape(base, height, 1.0), ((30, 6), (18, 3)), (CG, CT), paint, W, closed=True, density=1.0)]

    def rope(name, z, tilt, r, lods):
        def surf(u, v, fine):
            a, b = u * 2 * math.pi, v * 2 * math.pi
            w = r * (1 + (0.16 * np.abs(np.sin(u * 2 * math.pi * 34 + b)) if fine else 0))
            return np.stack([np.sin(a) * (0.1290 + w * np.cos(b)), np.cos(a) * (0.1045 + w * np.cos(b)) + 0.004, z + tilt * np.sin(a) + w * np.sin(b)], 1)

        def pr(u, v, P, n, h):
            k = np.abs(np.sin(u * 2 * math.pi * 34 + v * 2 * math.pi))
            return dict(col=S.cloth(ROPE, P, h, seed=73) * (0.45 + 0.65 * k ** 0.6)[:, None], rough=0.9, metal=0.0)

        def axis(P):
            q = P - np.array([0, 0.004, 0])
            a = np.arctan2(q[:, 0], q[:, 1])
            return P - np.stack([np.sin(a) * 0.1290, np.cos(a) * 0.1045 + 0.004, z + tilt * np.sin(a)], 1)
        G.seen_from(surf, axis, (20, 6))
        return S.sheet(name, surf, lods, (0.80, r * 6.3), pr, W, closed=None, density=1.0)
    out += [rope('rope_a', SASH_Z + 0.010, 0.010, 0.0062, ((30, 5), (16, 3))), rope('rope_b', SASH_Z - 0.008, -0.008, 0.0062, ((30, 5), None))]
    az = math.radians(24)
    k0 = np.array([math.sin(az) * 0.134, -math.cos(az) * 0.110 + 0.004, SASH_Z + 0.002])
    o = np.array([math.sin(az), -math.cos(az), 0])
    r_ = np.array([math.cos(az), math.sin(az), 0])

    def fld(P):
        q = P - k0.astype(np.float32)
        s = C.chain(q, [tuple(r_ * x + o * y + [0, 0, z]) for x, y, z in ((-0.022, 0.0, -0.012), (-0.010, 0.012, 0.010), (0.010, 0.012, -0.010), (0.022, 0.0, 0.012))], (0.0115, 0.0125, 0.0125, 0.0115), 0.004)
        s = C.melt(s, C.chain(q, [tuple(r_ * x + o * y + [0, 0, z]) for x, y, z in ((0.018, 0.002, -0.014), (0.002, 0.017, 0.0), (-0.018, 0.002, 0.014))], (0.0105, 0.0115, 0.0105), 0.004), 0.003)
        return s

    def kp(P, N, b):
        return dict(col=S.cloth(SAND, P, np.clip(b * 0.003, -0.4, 0.4), wear=0.4, dirt=0.8, seed=74), rough=0.88, metal=0.0)
    out.append(S.clay_part('knot', fld, k0 - 0.040, k0 + 0.040, 0.0030, kp, W, (260, 70), density=0.9))
    We = [('spine', 1.0), ('chest', 0.7), ('hips', 0.5)]
    for i, (dx, top, w) in enumerate(((0.030, 1.245, 0.019), (-0.016, 1.190, 0.017))):
        pts = [k0 + o * 0.010, k0 + o * 0.040 + r_ * dx * 0.3 + [0, 0, 0.050], k0 + o * 0.056 + r_ * dx * 1.0 + [0, 0, 0.11], k0 + o * (0.050 + 0.02 * i) + r_ * dx * 1.6 + [0, 0, (top - SASH_Z) * 0.8], k0 + o * (0.070 + 0.02 * i) + r_ * dx * 2.3 + [0, 0, top - SASH_Z]]
        t = S.tube(pts, [(0.008, 0.005), (w * 0.8, 0.0026), (w, 0.0022), (w * 1.05, 0.0022), (w * 1.15, 0.0020)], o)
        L = top - SASH_Z + 0.04

        def pe(u, v, P, n, h, L=L):
            c = cloth(SAND, P, n, h, 75, SILVER)
            e = (1 - v) * L
            k = np.maximum.reduce([step(0.0012, 0.0006, np.abs(e - q)) for q in (0.022, 0.028, 0.040)])
            c = mix(c, SLATE, np.maximum(k, step(0.040, 0.0395, e) * step(0.028, 0.0285, e)) * 0.9)
            fr = step(0.017, 0.016, e)
            return dict(col=c * (1 - 0.5 * fr * (np.sin(u * 2 * math.pi * 14) < 0))[:, None], rough=0.88, metal=0.0)
        out.append(S.sheet(f'sash_end_{i}', S.drape(t, lambda u, v, f: 0 * u, 1.0), ((6, 9), (4, 4)), (0.085, L), pe, We, closed=True, density=0.9))
    return out


SHAWL = [(1.482, 0.068, 0.062, 0.012), (1.462, 0.096, 0.080, 0.012), (1.440, 0.142, 0.098, 0.010), (1.415, 0.192, 0.112, 0.008), (1.380, 0.226, 0.126, 0.006), (1.335, 0.245, 0.138, 0.004), (1.285, 0.254, 0.146, 0.002)]


def shawl():
    """The widest turn of the scarf, spread over the shoulders: tide lines, a border of waves, a row of small silver weights."""
    CG, CT = 1.24, 0.30
    gape = lambda v: np.radians(20 + 24 * np.asarray(v, float))
    base0 = G.open_base(SHAWL, gape)
    W = [('chest', 1.0), ('clavicle_L', 0.9), ('clavicle_R', 0.9), ('upperarm_L', 1.35), ('upperarm_R', 1.35), ('neck', 0.5)]

    def base(u, v):
        P = base0(u, v)
        g = gape(v)
        a = math.pi + g + u * (2 * math.pi - 2 * g)
        w = step(0.3, 1.0, v) * (0.010 * np.sin(u * 2 * math.pi * 7 + 0.4) + 0.004 * np.sin(u * 2 * math.pi * 13))
        P[:, 0] += np.sin(a) * w
        P[:, 1] += np.cos(a) * w
        back = np.clip(np.cos(a), 0, 1)
        P[:, 2] += v ** 1.5 * (0.030 * np.sin(a) ** 2 - 0.050 * back ** 3)
        return P

    def folds(u, v):
        return np.abs(np.sin(u * math.pi * 9 + 2.2 * v + 0.7 * np.sin(u * 14))) ** 0.7 * (0.010 * (1 - v) + 0.005) + 0.004 * np.sin(v * 15 + 3 * np.sin(u * 9)) * (1 - v)

    def edge(u, v):
        return np.minimum(np.minimum(u, 1 - u) * CG * (0.55 + 0.45 * v), (1 - v) * CT)

    def paint(u, v, P, n, h):
        s, e = u * CG, edge(u, v)
        c = cloth(SCARF, P, n, h, 91, SCARF_LIGHT)
        c = mix(c, SLATE, 0.42 * step(0.45, 1.0, v) ** 1.3)                         # dipped: the dye climbs from the hem
        t = np.where((1 - v) * CT <= np.minimum(u, 1 - u) * CG * (0.55 + 0.45 * v), s, v * CT)
        k = np.zeros(len(u))
        for i, (o, m) in enumerate(((0.012, 0.0045), (0.021, 0.0055), (0.032, 0.0050))):
            k = np.maximum(k, step(0.0020, 0.0010, np.abs(e - o - m * np.sin(t / 0.052 * 2 * math.pi + i * 1.3))))
        k = np.maximum(k, step(0.0036, 0.0028, e))
        dot = step(0.0032, 0.0024, np.hypot(((t / 0.026) % 1 - 0.5) * 0.026, e - 0.046))
        k = np.maximum(k, dot)
        k = np.maximum(k, rain(s, v * CT + 3, 0.030, 21, 0.55 * step(0.2, 0.7, v)) * (e > 0.056) * 0.8)
        return dict(col=mix(c, SILVER, k), rough=0.68 - 0.34 * k, metal=0.35 * (k > 0.6))
    surf = S.drape(base, lambda u, v, fine: folds(u, v), 1.0)
    inside_ = lambda u, v, P, n, h: dict(col=S.cloth(SLATE, P, h, seed=92) * 0.8, rough=0.75, metal=0.0)
    return [S.sheet('shawl', surf, ((46, 11), (26, 5)), (CG * 0.95, CT), paint, W, density=1.15),
            G.lined(surf, 'shawl_in', 0.45, 0.006, ((30, 4), (16, 2)), (1.1, 0.16), inside_, W, 0.012, density=0.25)]


def scarf():
    """Wound loosely at the throat, then up: two tails that stream from the nape toward the sky."""
    from heroes import sefa as B
    out = []
    W0 = [('neck', 1.0), ('chest', 0.8)]
    ctr = np.array([0, 0.010, 1.478])

    def wrap(name, R, r, z, tilt, turn, lods, seed):
        def surf(u, v, fine):
            a, b = u * 2 * math.pi, v * 2 * math.pi
            lump = 1 + 0.12 * np.sin(a * 3 + turn) + 0.07 * np.sin(a * 7 + 2 * turn)
            fold = 0.0042 * np.sin(b * 3 + a * 2 + turn) + 0.0020 * np.sin(b * 7 - a * 3)
            w = r * lump + fold
            return ctr + np.stack([np.sin(a) * (R[0] + w * np.cos(b)), np.cos(a) * (R[1] + w * np.cos(b)), z + tilt * np.cos(a + turn) + w * 0.92 * np.sin(b)], 1)

        def axis(P):
            q = P - ctr
            a = np.arctan2(q[:, 0], q[:, 1])
            return q - np.stack([np.sin(a) * R[0], np.cos(a) * R[1], z + tilt * np.cos(a + turn)], 1)
        G.seen_from(surf, axis, (20, 8))

        def paint(u, v, P, n, h):
            c = cloth(SCARF, P, n, h, seed, SCARF_LIGHT)
            k = step(0.030, 0.012, np.abs(((v + u * 0.5) * 5) % 1 - 0.5) * 0.5)
            c = mix(c, SILVER, k * 0.6)
            return dict(col=c, rough=0.66 - 0.2 * k, metal=0.0)
        return S.sheet(name, surf, lods, (0.46, r * 6.5), paint, W0, closed=None, density=1.1)
    out += [wrap('scarf_a', (0.060, 0.058), 0.0270, -0.010, 0.010, 0.3, ((26, 9), (14, 5)), 81), wrap('scarf_b', (0.053, 0.054), 0.0270, 0.026, 0.010, 2.4, ((26, 8), (14, 4)), 82)]
    out += shawl()
    P0 = [np.array(p) for p in B.SCARF_PTS]
    Wt = [('neck', 0.45), ('scarf_01', 1.0), ('scarf_02', 1.0), ('scarf_03', 1.0)]
    for i, (dx, end, w, ph) in enumerate(((0.012, 1.0, 0.052, 0.0), (-0.034, 0.74, 0.040, 1.9))):
        c = S.rail(P0)
        L = 0.56 * end

        def base(u, v, dx=dx, end=end, w=w, ph=ph, c=c):
            t = v * end
            P = c(t)
            x = (u - 0.5) * 2
            half = w * np.interp(v, [0, .12, .4, .8, 1], [.30, .62, .95, 1.1, 1.18])
            sway = 0.020 * np.sin(v * 5.2 + ph) * step(0.05, 0.4, v)
            P[:, 0] += dx * step(0, 0.3, v) + sway + x * half
            P[:, 1] += 0.016 * np.sin(x * 2.4 + v * 7 + ph) * step(0.05, 0.35, v) + 0.012 * i
            P[:, 2] += 0.010 * np.sin(x * 3 + ph) * v
            return P

        def height(u, v, fine):
            x = (u - 0.5) * 2
            return 0.0045 * np.sin(x * 8 + v * 5) * step(1, 0.7, np.abs(x))

        def paint(u, v, P, n, h, L=L, w=w):
            e = np.minimum((0.5 - np.abs(u - 0.5)) * 2.2 * w, 9)
            top = (1 - v) * L
            c = cloth(SCARF, P, n, h, 83, SCARF_LIGHT)
            c = mix(c, SLATE, 0.45 * step(0.4, 0.0, v))
            k = np.maximum(step(0.0014, 0.0007, np.abs(e - 0.006)) * (top > 0.020), waves(u * 2.2 * w, top - 0.022, 0.034, 2.2 * w / 3) * (top > 0.022) * (top < 0.058))
            k = np.maximum(k, rain(u * 2.2 * w + 0.3, v * L + 1, 0.028, 13, 0.2 + 0.7 * v) * (top > 0.075) * (e > 0.012))
            c = mix(c, SILVER, k * 0.9)
            fr = step(0.021, 0.020, top)
            c = mix(c, SILVER * (0.35 + 0.65 * (np.sin(u * 2 * math.pi * 11) > -0.2))[:, None], fr)
            return dict(col=c, rough=0.66 - 0.28 * k, metal=0.3 * (k > 0.5))
        for s in (1, -1):
            f = S.drape(base, lambda u, v, fine, s=s: height(u, v, fine) + 0.0007 * s, 1.0)
            g = lambda u, v, fine, f=f: f(u, v, fine)
            G.seen_from(g, lambda P, s=s: np.repeat([[0, float(s), 0]], len(P), 0))
            out.append(S.sheet(f'tail_{i}' + 'ab'[s < 0], g, ((5, 13), (3, 6)), (2.2 * w, L), paint, Wt, closed=None, density=0.9, share=f'tail{i}'))
    return out


def necklace():
    """Wooden beads on the shirt, and a flat stone with a hole in it."""
    pts = [np.array([0.052 * math.sin(a), -0.0745 - 0.030 * math.cos(a) ** 2 * 1.0, 1.4300 - 0.062 * math.cos(a)]) for a in np.linspace(-1.25, 1.25, 17)]
    o = np.array([0, -0.1090, 1.352])

    def fld(P):
        s = np.minimum.reduce([C.ball(P, tuple(p), 0.0049) for p in pts])
        q = P - o.astype(np.float32)
        r = np.hypot(q[:, 0], q[:, 2])
        return np.minimum(s, C.melt(np.maximum(np.abs(r - 0.0095) - 0.0052, np.abs(q[:, 1]) - 0.0034), 0 * r + 9, 0.001))

    def paint(P, N, b):
        st = np.linalg.norm(P - o, axis=1) < 0.0165
        w = G.wood(P, (0, 0, 1), b, 0.0008, 91, WOOD, WOOD_DARK)[0]
        c = mix(np.repeat(STONE[None], len(P), 0), SILVER, step(0.12, 0.04, np.abs(noise(P, 90, 92))) * 0.7)
        return dict(col=np.where(st[:, None], c, w), rough=np.where(st, 0.30, 0.45), metal=0.0)
    return [S.clay_part('necklace', fld, (-0.062, -0.122, 1.330), (0.062, -0.066, 1.418), 0.0019, paint, [('chest', 1.0), ('neck', 0.3)], (620, 120), density=1.1)]


# ------------------------------------------------------------------ arms
def sleeves(J):
    """Wide sleeves; the opening bells and its cloth billows upward."""
    out = []
    for X in 'LR':
        s = 1 if X == 'L' else -1
        sh, el, wr = (np.array(J[k + '_' + X]) for k in ('shoulder', 'elbow', 'wrist'))
        d = (wr - el) / np.linalg.norm(wr - el)
        up = np.array([-d[2] * s, 0, abs(d[0])]) * [s, 1, 1]
        up = np.array([abs(d[2]) * s, 0, abs(d[0])])
        end = el + (wr - el) * 0.42
        pts = [sh - d * 0.052 + [0, 0, -0.022], sh - d * 0.032 + [0, 0, -0.016], sh + d * 0.020 + [0, 0, -0.006], (sh + el) / 2, el - d * 0.02 + up * 0.006, (el + end) / 2 + up * 0.016, end + up * 0.032]
        radii = [(0.004, 0.004), (0.032, 0.040), (0.0490, 0.055), (0.055, 0.058), (0.063, 0.066), (0.076, 0.082), (0.092, 0.102)]
        L = float(np.linalg.norm(np.diff(np.array(pts), axis=0), axis=1).sum())
        W = 0.46
        F = S.Folds()
        for i, (u, t, l, h) in enumerate(((0.05, 0.10, .13, .009), (0.5, 0.13, .14, .010), (0.3, 0.17, .12, .009), (0.75, 0.16, .12, .009), (0.02, 0.21, .13, .010), (0.6, 0.23, .13, .010))):
            F.add([(u * W - l * 0.6, t - 0.02 * (1 if i % 2 else -1)), (u * W, t), (u * W + l * 0.6, t + 0.016 * (1 if i % 2 else -1))], 0.016, h, 1.0, (0.4, 0.4))
        for i in range(7):
            u = (i + 0.5) / 7
            F.add([(u * W, L), (u * W + 0.01 * math.sin(i * 3), L - 0.06), (u * W + 0.02 * math.sin(i * 5), L - 0.12 - 0.04 * math.sin(i * 2))], 0.018, 0.009, 1.0, (0.0, 0.8))
        b0 = S.tube(pts, radii, (0, -1, 0))
        hgt = lambda u, v, fine, F=F, L=L: F(u * W, v * L, wrap=W)
        surf = S.drape(b0, hgt, 1.0)

        def paint(u, v, P, n, h, L=L):
            s_, t, e = u * W, v * L, (1 - v) * L
            c = cloth(SLATE, P, n, h, 101, SLATE_LIGHT)
            k = rain(s_, t + 0.02, much=v ** 1.5) * step(0.15, 0.25, v) * (e > 0.052)
            low = step(0.0415, 0.0405, e)
            c = mix(c, cloth(SAND, P, n, h, 102, SILVER), low)
            w = waves(s_, e - 0.003, 0.034, W / 9) * low
            c = mix(mix(c, SILVER, k * 0.92), SLATE_DARK, w * 0.85)
            return dict(col=c, rough=0.86 - 0.42 * k, metal=0.35 * (k > 0.5))
        Ws = [('clavicle_' + X, 0.8), ('chest', 0.4), ('upperarm_' + X, 1.0), ('forearm_' + X, 0.8)]
        out.append(S.sheet('sleeve_' + X, surf, ((20, 14), (12, 7)), (W, L), paint, Ws, closed=True, density=0.95, share='sleeve'))
        radii_in = [(a - 0.006, b - 0.006) for a, b in radii]
        b1 = S.tube(pts, radii_in, (0, -1, 0))
        inner = lambda u, v, fine, b1=b1, hgt=hgt: S.drape(b1, hgt, 1.0)(u, 0.45 + 0.548 * v, False)
        silk = lambda u, v, P, n, h: dict(col=mix(cloth(SCARF, P, n, h, 103, SCARF_LIGHT) * (0.35 + 0.6 * v)[:, None], cloth(SAND, P, n, h, 102, SILVER), step(0.93, 0.94, v)), rough=0.66, metal=0.0)
        out.append(S.flip(S.sheet('sleeve_in_' + X, inner, ((18, 5), (10, 3)), (0.42, L * 0.55), silk, Ws, closed=True, density=0.5, share='sleeve_in')))
    return out


def hands(J):
    fld, w, d, n, R, K = G.hand_field(J, k=0.88, wide=0.90, thick=0.90, finger=1.10, slim=0.86)
    el = np.array(J['elbow_L'])
    f = np.array([0, -1.0, 0])

    def arm(P):
        s = fld(P)
        a = C.limb(P, tuple(el - d * 0.060), tuple(w + d * 0.004), 0.0330, 0.0212, 0.92, tuple(n))
        a = C.melt(a, C.limb(P, tuple(el + d * 0.012 - n * 0.004 + f * 0.007), tuple(el + d * 0.105 + f * 0.002), 0.0300, 0.0205), 0.020)
        return C.melt(s, a, 0.012)

    def paint(Q, N, b):
        L = (Q - w) @ R / K
        c = G.bare(SEFA, L, N, n=n, b=b, dark=0.98)
        # The same gold dots on the back of the hand.
        q = np.hypot(L[:, 0] - 0.058, L[:, 1])
        a = np.arctan2(L[:, 1], L[:, 0] - 0.058)
        out_ = (N @ n) < -0.3
        wq = (((a / (2 * math.pi) * 8) % 1) - 0.5) / 8 * 2 * math.pi * 0.0135
        k = np.maximum(step(0.0022, 0.0014, np.hypot(q - 0.0135, wq)), step(0.0036, 0.0028, q)) * out_
        nail = step(0.0, 0.3, -(N @ n)) * step(0.186, 0.192, L[:, 0])
        c = mix(mix(c, rgb(0xe0b494), nail * 0.5), GOLD * 1.1, k)
        return dict(col=c, rough=0.56 - 0.18 * nail - 0.2 * k, metal=0.0)
    lo, hi = np.minimum(el, w + d * 0.22) - 0.060, np.maximum(el, w + d * 0.22) + 0.060
    dense = lambda V: np.clip(0.18 + 0.82 * step(0.05, 0.09, (V - w) @ d), 0, 1)
    W = [(b + '_L', 1.0) for b in ('upperarm', 'forearm', 'hand', 'thumb_01', 'thumb_02', 'index_01', 'index_02', 'fingers_01', 'fingers_02')]
    p = S.clay_part('hand_L', arm, lo, hi, 0.0031, paint, W, (1800, 620), dense=dense, smart=66, adjacent=True, density=1.0, keep_if=lambda m: (m - el) @ d > -0.046)
    out = [p, S.mirrored(p)]
    # Beads round the left wrist, their tassel floating up the arm.
    c0 = w - d * 0.016
    e1 = f - d * (f @ d)
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(d, e1)
    beads = [(c0 + (e1 * math.cos(a) + e2 * math.sin(a)) * 0.0265 + d * 0.005 * math.sin(2 * a)) for a in np.linspace(0, 2 * math.pi, 17)[:-1]]
    tie = c0 + e1 * 0.030 - d * 0.004

    def bf(P):
        s = np.minimum.reduce([C.ball(P, tuple(q), 0.0056) for q in beads])
        s = np.minimum(s, C.ball(P, tuple(tie), 0.0078))
        return np.minimum(s, C.limb(P, tuple(tie), tuple(tie - d * 0.034 + e1 * 0.008), 0.0040, 0.0072))

    def bp(P, N, b):
        far = ((P - tie) @ -d) > 0.007
        c = G.wood(P, tuple(d), b, 0.0008, 111, WOOD, WOOD_DARK)[0]
        c = np.where((far & (np.linalg.norm(P - tie, axis=1) < 0.045))[:, None], S.cloth(SCARF, P, 0 * b, seed=112) * (0.7 + 0.3 * np.sin((P @ e2) * 5200))[:, None], c)
        return dict(col=c, rough=0.42, metal=0.0)
    e = np.array([0.046, 0.050, 0.046])
    out.append(S.clay_part('beads', bf, c0 - e, c0 + e, 0.0024, bp, 'forearm_L', (560, 110), density=0.9))
    return out


# ------------------------------------------------------------------ legs
def legs(J):
    """Shins wound in sand linen, a cord round them, and bare feet, made with care: they are what one sees of her when she floats."""
    kn, an = np.array(J['knee_L']), np.array(J['ankle_L'])
    ax = float(an[0])
    path = [kn + [0, -0.004, 0.066], kn + [0, -0.006, 0.006], kn + [0.001, 0.007, -0.085], kn + [0.001, 0.007, -0.170], [ax, 0.003, 0.190], [ax, 0.001, 0.112]]
    radii = [(0.046, 0.048), (0.0465, 0.049), (0.0465, 0.050), (0.0430, 0.046), (0.0325, 0.0345), (0.0300, 0.0320)]
    base = S.tube(path, radii, (0, -1, 0))
    L = float(np.linalg.norm(np.diff(np.array(path), axis=0), axis=1).sum())
    W, pitch = 0.28, 0.030
    t0 = L * 0.255

    def turns(u, v):
        t = v * L
        k = (t - t0) / pitch + 0.55 * np.sin(u * 2 * math.pi + 0.5 + np.floor((t - t0) / pitch) * 0) + 0.12 * np.sin(4 * math.pi * u)
        return k, step(-0.02, 0.02, k)

    def height(u, v, fine):
        k, on = turns(u, v)
        q = k % 1
        return on * (0.0025 + 0.0036 * (1 - q) * step(0, 0.08, q))

    def paint(u, v, P, n, h):
        k, on = turns(u, v)
        q = k % 1
        skin = np.repeat(SKIN[None], len(u), 0) * (0.95 + 0.08 * rough_noise(P, 30, 121))[:, None]
        skin = mix(skin, SKIN_RED, 0.22 * np.exp(-((v - 0.17) / 0.07) ** 2) * (n[:, 1] < 0))
        c = cloth(SAND, P, n, h, 122, SILVER) * (0.45 + 0.55 * step(0.0, 0.13, q))[:, None]
        c = mix(c, SLATE, step(0.055, 0.03, np.abs(q - 0.84)) * 0.7)
        cord = np.abs(((v * L - t0) / 0.085 + (u if True else 0)) % 1 - 0.5) < 0.030
        cord2 = np.abs(((v * L - t0) / 0.085 - u) % 1 - 0.5) < 0.030
        tw = 0.6 + 0.4 * np.sin((u * 40 + v * 90) * 2 * math.pi)
        c = np.where(((cord | cord2) & (k > 0.3))[:, None], ROPE * 0.8 * tw[:, None], c)
        return dict(col=np.where((on > 0.5)[:, None], c, skin), rough=np.where(on > 0.5, 0.9, 0.55), metal=0.0)
    leg = S.sheet('leg_L', S.drape(base, height, 1.0), ((18, 20), (12, 10)), (W, L), paint, [('thigh_L', 1.0), ('shin_L', 1.0), ('foot_L', 0.7)], closed=True, adjacent=True, density=1.0)

    def foot(P):
        Q = np.stack([P[:, 0] - ax, P[:, 1], P[:, 2]], 1).astype(np.float32)
        s = C.limb(Q, (0, 0.001, 0.135), (0, 0.003, 0.074), 0.0290, 0.0275)
        s = C.melt(s, C.ball(Q, (0, 0.022, 0.030), (0.0245, 0.0300, 0.0285)), 0.022)
        s = C.melt(s, C.limb(Q, (0, 0.034, 0.110), (0, 0.040, 0.050), 0.0095, 0.0120), 0.016)             # the tendon of the heel
        for x, y in ((-0.0245, -0.004), (0.0245, 0.004)):
            s = C.melt(s, C.ball(Q, (x, y, 0.074), (0.0085, 0.0100, 0.0100)), 0.012)                       # ankle bones
        s = C.melt(s, C.limb(Q, (-0.002, -0.006, 0.066), (-0.004, -0.096, 0.032), 0.0275, 0.0195), 0.024)
        s = C.melt(s, C.limb(Q, (0.012, 0.004, 0.022), (0.020, -0.094, 0.016), 0.0175, 0.0150), 0.020)      # the outer edge, that takes the ground; the arch is left open inside
        s = C.melt(s, C.ball(Q, (-0.010, -0.106, 0.021), (0.0225, 0.0245, 0.0175)), 0.016)
        s = C.melt(s, C.ball(Q, (0.016, -0.100, 0.018), (0.0190, 0.0230, 0.0145)), 0.014)
        toes = C.chain(Q, ((-0.0165, -0.118, 0.019), (-0.0165, -0.142, 0.0195), (-0.0150, -0.163, 0.0135)), (0.0110, 0.0098, 0.0102), 0.004)
        for x, y0, y1, r in ((0.0015, -0.121, -0.1650, 0.0074), (0.0135, -0.118, -0.1580, 0.0070), (0.0245, -0.112, -0.1480, 0.0066), (0.0345, -0.102, -0.1350, 0.0064)):
            m = (y0 + y1) / 2
            toes = np.minimum(toes, C.chain(Q, ((x * 0.93, y0, 0.018), (x, m, 0.0205), (x * 1.02, y1, 0.0115)), (r * 1.10, r * 0.95, r * 1.05), 0.003))
        s = C.melt(s, toes, 0.0045)
        return np.maximum(s, 0.0045 - P[:, 2])

    def fp(P, N, b):
        x, y, z = P[:, 0] - ax, P[:, 1], P[:, 2]
        c = np.repeat(SKIN[None], len(P), 0) * (0.97 + 0.08 * rough_noise(P, 40, 125))[:, None]
        c = mix(c, SKIN_RED, 0.34 * step(-0.125, -0.160, y) + 0.30 * step(0.030, 0.050, y) * step(0.06, 0.03, z) + 0.25 * step(0.012, 0.004, z))
        nail = np.zeros(len(P))
        for q, y1, r in ((-0.0150, -0.163, 0.0066), (0.0015, -0.1650, 0.0042), (0.0138, -0.1580, 0.0040), (0.0250, -0.1480, 0.0038), (0.0352, -0.1350, 0.0036)):
            nail = np.maximum(nail, step(1.1, 0.9, np.sqrt(((x - q) / r) ** 2 + ((y - y1 + 0.001) / (r * 1.3)) ** 2)) * (N[:, 2] > 0.25))
        c = mix(c, rgb(0xe4b89a), nail * 0.75)
        c = c * (1 - 0.6 * np.clip(-b * 0.0035, 0, 1))[:, None]
        # An anklet of gold dots over the instep.
        k = step(0.0024, 0.0016, np.hypot(y + 0.050, ((x / 0.0085) % 1 - 0.5) * 0.0085)) * (N[:, 2] > 0.1) * (np.abs(x) < 0.022)
        return dict(col=mix(c, GOLD * 1.1, k), rough=0.55 - 0.2 * nail - 0.2 * k, metal=0.0)
    ft = S.clay_part('foot_L', foot, (ax - 0.050, -0.185, 0.0), (ax + 0.058, 0.066, 0.140), 0.0029, fp, [('shin_L', 1.0), ('foot_L', 1.0), ('toe_L', 1.0)], (1700, 520), adjacent=True, smart=66, density=1.0,
                     keep_if=lambda m: m[:, 2] < 0.128, dense=lambda V: 0.15 + 0.85 * step(-0.085, -0.115, V[:, 1]))
    return [leg, S.mirrored(leg), ft, S.mirrored(ft)]


# ------------------------------------------------------------------ what orbits
def anchor():
    """A small ship's anchor, upside down as it now thinks it must hang: rust, rope, barnacles, a band of old gilding."""
    from heroes import sefa as B
    A = np.array(B.ANCHOR_C)
    shells = [(0.0135, 0.004, 0.045, 0.0050), (-0.010, -0.010, 0.060, 0.0042), (0.006, 0.013, 0.071, 0.0046), (0.052, -0.010, 0.085, 0.0048), (0.060, 0.006, 0.092, 0.0036), (-0.074, -0.009, 0.066, 0.0050), (-0.066, 0.008, 0.077, 0.0040), (0.030, 0.010, 0.106, 0.0042), (-0.012, 0.006, 0.030, 0.0036)]

    def core(P):
        q = (P - A.astype(np.float32)).astype(np.float32)
        s = C.limb(q, (0, 0, -0.140), (0, 0, 0.100), 0.0125, 0.0145)
        s = np.minimum(s, np.maximum(np.maximum(np.abs(q[:, 0]), np.abs(q[:, 1])) - 0.0150, np.abs(q[:, 2] + 0.100) - 0.0150))      # the collar the stock goes through
        M = C.mirror(q)
        pts = [(math.sin(math.radians(t)) * 0.104, 0, 0.002 + math.cos(math.radians(t)) * 0.104) for t in (0, 16, 32, 48, 62, 74)]
        s = C.melt(s, C.chain(M, pts, (0.0165, 0.0155, 0.0140, 0.0125, 0.0115, 0.0100), 0.002), 0.008)
        s = C.melt(s, C.ball(q, (0, 0, 0.112), (0.020, 0.0160, 0.016)), 0.006)
        t = math.radians(74)
        o, a_ = np.array(pts[-1]), np.array([math.cos(t), 0, -math.sin(t)])                         # a fluke: a pointed shield square to the arm
        w = np.array([math.sin(t), 0, math.cos(t)])
        R = np.stack([a_, np.array([0, 1.0, 0]), w], 1).astype(np.float32)
        f = (M - o.astype(np.float32)) @ R
        x = f[:, 0]
        half = np.interp(x, [-0.030, -0.016, 0.004, 0.030, 0.050], [0.010, 0.0185, 0.0185, 0.0100, 0.0008])
        s = C.melt(s, np.maximum(np.maximum(np.abs(f[:, 1]) - half, np.abs(f[:, 2]) - 0.0050 + 0.10 * np.abs(f[:, 1])), np.maximum(-0.030 - x, x - 0.050)) * 0.8, 0.003)
        s = np.minimum(s, C.limb(q, (-0.082, 0, -0.100), (0.082, 0, -0.100), 0.0082, 0.0082))
        s = np.minimum(s, C.ball(M, (0.086, 0, -0.100), (0.0135, 0.0135, 0.0135)))
        s = np.minimum(s, np.sqrt((np.hypot(q[:, 0], q[:, 2] + 0.160) - 0.0245) ** 2 + q[:, 1] ** 2) - 0.0066)
        return s, q, M

    def coil(q):
        a = np.arctan2(q[:, 0], q[:, 1]) / (2 * math.pi)
        z = ((q[:, 2] + 0.052) / 0.0098 - a + 0.5) % 1 - 0.5
        return np.maximum(np.sqrt((np.hypot(q[:, 0], q[:, 1]) - 0.0168) ** 2 + (z * 0.0098) ** 2) - 0.0050, np.abs(q[:, 2] + 0.034) - 0.029)

    def bits(P):
        s, q, M = core(P)
        r = coil(q)
        b = np.full(len(P), 9.0, np.float32)
        for x, y, z, k in shells:
            v = q - np.float32([x, y, z])
            d = np.linalg.norm(v, axis=1)
            b = np.minimum(b, np.maximum(d - k, k * 0.45 - np.linalg.norm(v - np.float32([x * 0.0, y, 0]) / max(abs(y), 1e-6) * k * 0.95, axis=1)))
        return s + 0.0008 * noise(P, 90, 131), r, b

    def paint(P, N, b):
        d = np.stack(bits(P))
        k = d.argmin(0)
        q = P - A
        m, r = G.metal(P, b, 0.0010, 132, IRON, IRON_DARK, 0.55, rgb(0x8a4a26))
        gilt = (np.abs(np.abs(q[:, 2] - 0.022) - 0.011) < 0.0022) | (np.abs(np.abs(q[:, 0]) - 0.040) < 0.0025) & (q[:, 2] < -0.08) | (np.abs(np.abs(q[:, 0]) - 0.060) < 0.0018) & (q[:, 2] < -0.08)
        m = np.where(gilt[:, None], GOLD * (0.7 + 0.3 * np.clip(0.5 + b * 0.001, 0, 1))[:, None], m)
        weed = step(0.25, 0.6, rough_noise(P, 22, 133)) * step(0.0, 0.10, q[:, 2])
        m = mix(m, rgb(0x4c6a58), weed * 0.45)
        rp = S.cloth(ROPE, P, np.clip(b * 0.003, -0.4, 0.4), wear=0.4, dirt=0.8, seed=134) * (0.65 + 0.35 * np.sin((q[:, 2] * 2 + np.arctan2(q[:, 0], q[:, 1]) * 0.012) * 1400))[:, None]
        sh = np.repeat(SHELL[None], len(P), 0) * (0.72 + 0.28 * np.sin(np.arctan2(q[:, 0] * 90 % 1 - 0.5, q[:, 2] * 90 % 1 - 0.5) * 9))[:, None]
        return dict(col=np.where((k == 0)[:, None], m, np.where((k == 1)[:, None], rp, sh)), rough=np.select([k == 0, k == 1], [np.where(gilt, 0.3, r), 0.92], 0.7), metal=np.where(k == 0, 0.9 - 0.5 * weed, 0))
    out = [S.clay_part('anchor', lambda P: np.minimum.reduce(bits(P)), A - [0.118, 0.024, 0.192], A + [0.118, 0.024, 0.134], 0.0030, paint, 'anchor', (2300, 520), smart=58, density=1.15)]
    foot, n = np.array(B.RING_FOOT), 12
    pitch = 3 * B.CHAIN_LINK / n
    for k in range(n):
        s = (k + 0.5) * pitch
        c = foot + [0, 0, -s]
        fl = k % 2

        def link(u, v, fine, c=c, fl=fl):
            a, b = u * 2 * math.pi, v * 2 * math.pi
            r = 0.0044
            sx, cz = np.sin(a) * 0.0108, np.cos(a) * 0.0108 + np.sign(np.cos(a)) * 0.0085 * np.abs(np.cos(a)) ** 0.5
            nx, nz = np.sin(a), np.cos(a)
            x, z, y = sx + nx * r * np.cos(b), cz + nz * r * np.cos(b), r * np.sin(b)
            return c + (np.stack([x, y, z], 1) if fl else np.stack([y, x, z], 1))

        def axis(P, c=c, fl=fl):
            q = P - c
            x, z = (q[:, 0], q[:, 2]) if fl else (q[:, 1], q[:, 2])
            a = np.arctan2(x, z * 0.56)
            sx, cz = np.sin(a) * 0.0108, np.cos(a) * 0.0108 + np.sign(np.cos(a)) * 0.0085 * np.abs(np.cos(a)) ** 0.5
            o = np.stack([sx, 0 * a, cz], 1) if fl else np.stack([0 * a, sx, cz], 1)
            return q - o
        G.seen_from(link, axis, (16, 8))

        def lp(u, v, P, nn, h):
            m, r = G.metal(P, 0 * u, 0.0, 135, IRON * 1.25, IRON_DARK, 0.5, rgb(0x8a4a26))
            return dict(col=m, rough=r, metal=0.9)
        p = S.sheet(f'link_{k}', link, ((9, 4), (5, 3) if fl else None), (0.06, 0.028), lp, f'chain_0{min(3, int(s / B.CHAIN_LINK) + 1)}', closed=None, density=0.7, share='link' + str(fl))
        out.append(p)
    return out


def pebbles():
    from heroes import sefa as B
    out = []
    for i, (c, r) in enumerate(((B.PEBBLE_1, B.PEBBLE_R[0]), (B.PEBBLE_2, B.PEBBLE_R[1]))):
        c = np.array(c)

        def fld(P, c=c, r=r, i=i):
            q = P - c.astype(np.float32)
            return C.ball(q, (0, 0, 0), (r * 1.10, r * 0.98, r * 0.80)) + 0.0016 * np.sin(q[:, 0] * 97 + i) * np.cos(q[:, 1] * 83)

        def paint(P, N, b, c=c, i=i):
            q = (P - c) @ np.array([0.35, 0.25 - 0.5 * i, 0.9])
            k = np.maximum(step(0.0030, 0.0020, np.abs(q - 0.004 + 0.0015 * noise(P, 70, 141))), step(0.0016, 0.0009, np.abs(q + 0.006)))
            col = np.repeat((STONE_DARK if i == 0 else rgb(0x5a6a70))[None], len(P), 0) * (1 + 0.25 * rough_noise(P, 80, 142 + i))[:, None]
            return dict(col=mix(col, SILVER, k * 0.9), rough=0.28, metal=0.0)
        out.append(S.clay_part(f'pebble_{i + 1}', fld, c - r * 1.25, c + r * 1.25, r / 9, paint, f'pebble_{i + 1}', (170, 60), density=1.0))
    return out


def face():
    return head() + ring()


def bust():
    return face() + scarf() + habit() + necklace()


def body(J):
    return habit() + petals() + sash() + scarf() + necklace() + sleeves(J) + hands(J) + legs(J) + anchor() + pebbles()


def parts(J=None):
    from heroes import sefa as B
    J = J or B.J
    return face() + body(J)
