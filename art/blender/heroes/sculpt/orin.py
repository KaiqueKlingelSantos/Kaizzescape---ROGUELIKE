"""Orin's surface: the one who forges stars (docs/hero-overhaul/DIRECAO_ARTISTICA.md §3.4).

A question mark: a stooped scholar under a tall velvet cap whose tip falls back, brass lenses pushed up on its brim, a short mantle on which the
constellations are embroidered and three of them burn, a violet robe with a chart of the sky down its front, instruments at the belt, ink on the
fingers, a star book open on one hand and an armillary sphere of flat graduated bands behind the shoulder. Lavender light only in the stars.
Metres, z up, facing -y, left is +x. The skeleton, the clips and the frames of sphere, lenses and book are in heroes/orin.py.
"""
from __future__ import annotations

import math

import numpy as np

from kzs import clay as C
from kzs import figure as G
from kzs import head as H
from kzs import part as S
from kzs.part import mix, noise, rgb, rough_noise, step

SKIN, SKIN_RED, LIP = rgb(0xc99c80), rgb(0xb96a58), rgb(0xa9655c)
HAIR, HAIR_LIGHT = rgb(0x3a2824), rgb(0x8a6048)
VIOLET, VIOLET_DARK, VIOLET_LIGHT = rgb(0x7154c4), rgb(0x2e2160), rgb(0xa890ee)
NIGHT, NIGHT_LIGHT = rgb(0x2f3c80), rgb(0x6474c8)
LINING = rgb(0x9c8cc8)
GOLD, GOLD_DARK = rgb(0xd8b06a), rgb(0x5a3f1c)
BRASS, BRASS_DARK = rgb(0xc39a58), rgb(0x4e3717)
LINEN = rgb(0xd9cfbd)
PAPER, INK = rgb(0xe9dcc0), rgb(0x2a2140)
TROUSER, BOOT, BOOT_DARK = rgb(0x3f3a5c), rgb(0x5a3d30), rgb(0x2c1d18)
LEATHER = rgb(0x6a4631)
STAR = rgb(0xdcc4ff)

HU = 0.0106
HEAD_AT = (0.0, -0.012, 1.456)
FACE = H.Face(smooth=True, skull=(6.8, 9.0, 7.6), face_w=4.95, cheek=(4.55, 9.0), cheek_out=0.95, hollow=0.30, flesh=0.55, chin=(0.6, 8.35, 1.2), chin_up=0.70, brow=0.26, brow_z=13.0,
              eye=(3.10, 11.05), eye_r=1.40, eye_y=-5.72, open=(1.76, 0.60, 0.42), tilt=0.12, nose=(0.42, 10.60, 7.85), nostril=0.94, mouth=(2.15, 4.85), lips=(0.46, 0.62), smile=0.20,
              ear=0.98, neck=3.20, cords=0.0, ear_x=6.75, holes=0.9, socket=0.85)
ORIN = G.Person(face=FACE, unit=HU, at=HEAD_AT, skin=SKIN, red=SKIN_RED, lip=LIP, hair=HAIR, tired=0.18, brow_weight=0.62, brow_arch=1.0, lash=0.9, freckles=0.28, iris=rgb(0x7f6bb8), iris_dark=rgb(0x1d1438),
                veins=0.12, lid_shade=0.45, glint=True, crease=0.12)


# ------------------------------------------------------------------ the sky, drawn in thread
def _h(i, j, k):
    return S._hash(i.astype(np.int64), j.astype(np.int64), np.zeros(len(i), np.int64), k)


def sky(s, t, a=0.085, seed=3):
    """Constellations on a sheet of (s, t) metres: a star in each square of `a`, some joined to a neighbour. Returns the stars, the lines."""
    i, j = np.floor(s / a), np.floor(t / a)
    star, line = np.zeros(len(s)), np.zeros(len(s))

    def at(p, q):
        return (p + 0.18 + 0.64 * _h(p, q, seed)) * a, (q + 0.18 + 0.64 * _h(p, q, seed + 1)) * a
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            p, q = i + di, j + dj
            x, y = at(p, q)
            big = 0.55 + 0.75 * _h(p, q, seed + 2)
            dx, dy = np.abs(s - x), np.abs(t - y)
            r = 0.0075 * big
            four = np.minimum(dx, dy) * 5.0 + np.maximum(dx, dy)                      # four long points, four short ones
            u, v = np.abs(s - x + t - y) * 0.7071, np.abs(s - x - t + y) * 0.7071
            short = np.minimum(u, v) * 5.0 + np.maximum(u, v)
            star = np.maximum(star, np.maximum(step(r * 1.05, r * 0.75, four), step(r * 0.62, r * 0.42, short)))
            for (ei, ej, k, share) in ((1, 0, 5, 0.52), (0, 1, 6, 0.40), (1, 1, 7, 0.20)):
                on = _h(p, q, seed + k) < share
                x1, y1 = at(p + ei, q + ej)
                ux, uy = x1 - x, y1 - y
                L = np.hypot(ux, uy) + 1e-9
                w = np.clip(((s - x) * ux + (t - y) * uy) / (L * L), 0.13, 0.87)
                line = np.maximum(line, on * step(0.0017, 0.0009, np.hypot(s - x - ux * w, t - y - uy * w)))
    return star, line


def moons(s, e, high=0.030, p=0.040):
    """A border: the moon from thin to full and back, between two threads. `e` in from the edge."""
    k = np.floor(s / p)
    x, y = s - (k + 0.5) * p, e - high * 0.5
    r = high * 0.33
    disc = step(0.0005, -0.0005, np.hypot(x, y) - r)
    ph = k % 6
    off = np.select([ph == 0, ph == 1, ph == 2, ph == 3, ph == 4], [0.55 * r, 1.0 * r, 3.0 * r, -1.0 * r, -0.55 * r], 0.0)
    cut = step(-0.0005, 0.0005, np.hypot(x - off, y) - r) * (ph != 5)
    full = np.where(ph == 5, step(0.0005, -0.0005, np.abs(np.hypot(x, y) - r * 0.8) - 0.0009), np.where(ph == 2, disc, disc * cut))
    dots = step(0.0018, 0.0010, np.hypot(np.abs(x) - p * 0.5, y))
    rim = step(0.0014, 0.0007, np.abs(e - 0.0035)) + step(0.0014, 0.0007, np.abs(e - high + 0.0035))
    return np.clip(full + dots + rim, 0, 1)


def velvet(base, P, n, h, seed):
    """Pile that drinks the light in front and gives it back on the turns."""
    c = S.cloth(base, P, h, wear=0.30, dirt=0.45, seed=seed)
    turn = np.clip(1 - np.abs(n[:, 1]), 0, 1) ** 2
    crushed = rough_noise(P, 16, seed + 9)
    return c * (0.82 + 0.42 * turn + 0.16 * crushed)[:, None]


def gold(s, t):
    return GOLD * (0.82 + 0.18 * np.sin((s + t) * 2100))[:, None]


gem = G.gem


# ------------------------------------------------------------------ head and hair
def head_paint(Q, N, b, c, rough, d):
    x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
    front = y < -4.5
    g = lambda cx, cz, rx, rz: np.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2)) * front
    c = mix(c, rgb(0xc4705c), 0.26 * g(4.0, 7.8, 1.8, 1.2) + 0.18 * g(0, 7.8, 0.9, 0.8))
    light = np.clip(0.35 * g(4.6, 9.0, 1.3, 0.5) + 0.7 * g(0, 9.4, 0.28, 1.5) + 0.7 * g(0, 6.2, 0.35, 0.22), 0, 1)
    c = mix(c, rgb(0xf4d4b8), light * 0.40)
    c = mix(c, SKIN * 0.62, 0.35 * step(0.32, 0.12, np.abs(np.hypot(x - 3.1, z - 11.0) - 2.75)) * g(1.2, 9.6, 1.2, 1.0))      # where the lenses have sat for years
    ex, ez = x - FACE.eye[0], z - FACE.eye[1]
    hi, lo = H._lid_line(FACE, ex)
    shade = step(1.4, 0.2, ez - hi) * step(-0.12, 0.05, ez - hi) * step(2.9, 1.8, np.abs(ex)) * front
    c = mix(c, rgb(0x7a4e5e), shade * 0.30)
    c = c * (1 - 0.34 * step(-0.75, -0.25, ez - lo) * step(0.10, 0.0, ez - lo) * step(2.6, 1.6, np.abs(ex)) * front)[:, None]     # the lower lid catches the light from above
    gloss = np.exp(-(((x - 0.4) / 0.8) ** 2 + ((z - 4.35) / 0.17) ** 2)) * front
    c = mix(c, rgb(0xe8b0a2), gloss * 0.35)
    return c, np.clip(rough - 0.10 - 0.18 * gloss - 0.18 * light, 0.2, 1)


def head():
    return [G.head_part(ORIN, (5300, 1250), more=head_paint)] + G.eyes(ORIN)


def hair():
    """Dark brown and never combed: it escapes from under the cap at the brow, over the ears and at the nape."""
    skull = H.field(FACE)

    def line(P):
        k = np.degrees(np.arctan2(np.abs(P[:, 0]), -(P[:, 1] - 0.9)))
        return P[:, 2] - np.interp(k, [0, 20, 40, 54, 66, 78, 90, 104, 122, 145, 180], [17.0, 16.8, 16.0, 13.8, 10.6, 9.4, 11.8, 9.6, 6.0, 3.2, 2.4])

    def wave(P):
        k = np.arctan2(P[:, 0], -(P[:, 1] - 0.9))
        return k * 13 + 1.5 * noise(P, 0.30, 5) + 0.9 * np.sin(P[:, 2] * 0.62 + 4 * noise(P, 0.18, 6))

    def fld(P):
        l = line(P)
        w = wave(P)
        low = step(12, 5, P[:, 2]) * step(1, 4, P[:, 1])
        s = skull(P) - (0.10 + 0.85 * np.clip(l / 1.6, 0, 1) ** 0.7 + 0.5 * low) - 0.26 * np.sin(w) * np.clip(l / 1.5, 0, 1) - 0.08 * np.sin(w * 2.7 + 1)
        return np.maximum(np.maximum(s, -l * 0.75), P[:, 2] - 19.5)

    def paint(Q, N, b):
        w = wave(Q)
        fine = 0.55 * np.sin(w * 5.1) + 0.45 * np.sin(w * 11 + 1.3)
        sheen = np.clip(N @ np.array([0.15, -0.45, 0.85]), 0, 1) ** 4
        c = mix(np.repeat(HAIR[None], len(Q), 0), HAIR_LIGHT, np.clip(0.55 * sheen * (0.6 + 0.4 * fine) + 0.10 * fine + b * 0.06, 0, 0.9))
        c = c * (1 - 0.65 * np.clip(-b * 0.35, 0, 1))[:, None]
        return dict(col=c, rough=0.46 + 0.08 * fine, metal=0.0, relief=lambda W: 0.05 * np.sin(wave(W) * 5.1))
    keep = lambda m: skull(m.astype(np.float32)) > 0.02
    out = [S.clay_part('hair', fld, (-9.4, -9.6, 1.4), (9.4, 11.4, 19.8), 0.26, paint, 'head', (1700, 420), keep_if=keep, scale=HU, at=HEAD_AT, smart=64, density=0.95)]
    big, small = ((7, 8), (4, 4)), ((6, 6), (4, 3))
    L = lambda n, pts, w, lods, k: out.append(G.lock(ORIN, n, pts, w, HAIR_LIGHT, th=0.46, lods=lods, seed=k, density=0.95, sheen_at=0.45))
    L('l0', [(1.6, -7.4, 18.4), (2.3, -8.9, 17.2), (3.7, -8.9, 15.5), (4.7, -8.3, 14.4), (4.9, -8.3, 13.6)], 0.95, big, 0)
    L('l1', [(-0.4, -7.8, 18.4), (-0.9, -9.3, 17.2), (-2.0, -9.4, 15.7), (-2.5, -9.2, 14.8)], 0.85, big, 1)
    L('l2', [(0.9, -7.6, 18.4), (1.0, -9.2, 17.3), (1.0, -9.7, 16.2), (0.4, -9.8, 15.3)], 0.60, small, 2)
    L('l3', [(-3.0, -6.8, 18.2), (-4.2, -8.0, 16.8), (-5.5, -7.4, 15.0), (-6.0, -6.8, 13.9), (-5.6, -7.0, 12.9)], 0.95, big, 3)
    L('l4', [(4.4, -5.6, 18.0), (6.3, -6.0, 15.8), (6.9, -5.0, 13.0), (6.6, -5.2, 10.6), (7.0, -5.0, 9.2)], 1.00, big, 4)
    for s in (1, -1):
        L('m0' + 'LR'[s < 0], [(6.0 * s, -3.2, 17.4), (7.6 * s, -3.0, 14.0), (7.5 * s, -3.0, 10.4), (6.9 * s, -3.6, 7.4), (7.4 * s, -3.6, 5.6)], 1.05, big, 5 + s)
        L('m1' + 'LR'[s < 0], [(6.6 * s, 2.2, 16.6), (8.4 * s, 3.2, 12.8), (7.9 * s, 3.8, 8.6), (6.6 * s, 3.2, 5.2), (6.9 * s, 3.8, 3.0)], 1.25, big, 8 + s)
        L('m2' + 'LR'[s < 0], [(4.6 * s, 6.6, 15.6), (6.2 * s, 8.4, 11.0), (5.2 * s, 7.4, 6.4), (3.9 * s, 5.2, 3.0), (4.3 * s, 5.4, 0.8)], 1.35, big, 11 + s)
    L('m3', [(0.4, 9.0, 15.0), (0.0, 10.0, 10.0), (0.6, 7.8, 5.0), (-0.3, 5.6, 1.8), (0.4, 6.0, -0.4)], 1.45, big, 14)
    return out


# ------------------------------------------------------------------ cap and lenses
def _cap_edge(a):
    """z of the brim round the head (a: 0 at the back, pi in front)."""
    return 1.618 - 0.024 * np.cos(a)


def cap():
    """Night velvet, tall, creased where it folds, its tip fallen back with a brass star on it; a turned-up brim edged with gold."""
    rows = [(1.600, 0.0815, 0.0980, 0.008, 0.0), (1.660, 0.0830, 0.0985, 0.010, 0.0), (1.715, 0.0790, 0.0920, 0.016, 0.0), (1.770, 0.0690, 0.0790, 0.026, 0.002), (1.825, 0.0555, 0.0620, 0.042, 0.005),
            (1.872, 0.0400, 0.0430, 0.066, 0.010), (1.900, 0.0250, 0.0260, 0.094, 0.016), (1.900, 0.0110, 0.0115, 0.118, 0.020), (1.889, 0.0010, 0.0010, 0.127, 0.022)]
    R = S.rail(rows)
    CG, CT = 0.50, 0.36

    def base(u, v):
        q = R(v)
        a = u * 2 * math.pi
        e = 2e-3
        t = R(np.minimum(v + e, 1)) - R(np.maximum(v - e, 0))                  # each ring stands square to the line of the cap, so that the tip can fall
        lean = np.arctan2(t[:, 3], np.maximum(t[:, 0], -1)) * step(0.45, 0.75, v)
        y = np.cos(a) * q[:, 2]
        z = q[:, 0] + (_cap_edge(a) - 1.600) * step(0.30, 0.0, v)
        return np.stack([np.sin(a) * q[:, 1] + q[:, 4], q[:, 3] + y * np.cos(lean), z - y * np.sin(lean)], 1)
    F = S.Folds()
    for u, t, l, h in ((0.02, 0.215, .10, .010), (0.10, 0.180, .10, .009), (-0.10, 0.185, .10, .009), (0.04, 0.262, .08, .010), (-0.05, 0.295, .07, .008), (0.52, 0.120, .16, .006), (0.30, 0.140, .12, .007), (0.72, 0.150, .12, .007), (0.45, 0.225, .10, .006)):
        F.add([(u * CG - l * .5, t + .010), (u * CG, t), (u * CG + l * .5, t + .012)], 0.013, h, 1.0, (0.4, 0.4))
    height = lambda u, v, fine: F(u * CG, v * CT, wrap=CG) * step(0.02, 0.15, v) * 0.9

    def paint(u, v, P, n, h):
        s, t = u * CG, v * CT
        c = velvet(NIGHT, P, n, h, 21)
        star, line = sky(s, t, 0.0625, 11)
        on = step(0.085, 0.100, t) * step(0.96, 0.86, v)
        k = np.maximum(star, line * 0.75) * on
        c = mix(c, gold(s, t), k)
        return dict(col=c, rough=0.88 - 0.52 * k, metal=0.85 * (k > 0.5))
    out = [S.sheet('cap', S.drape(base, height, -1.0), ((30, 19), (14, 9)), (CG, CT), paint, 'head', closed=True, density=1.7)]

    def band(name, v0, half, thick, col, lods, seed, moon=False, tilt=1.0):
        def surf(u, v, fine):
            a, b = u * 2 * math.pi, v * 2 * math.pi
            P = base(u, v0 + np.clip(np.sin(b), -1, 1) * half / CT)
            q = P - np.stack([0 * u, 0 * u + 0.010, P[:, 2]], 1)
            q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)
            return P + q * (thick * (0.35 + 0.65 * np.cos(b)))[:, None]
        surf.out = -1.0

        def pr(u, v, P, n, h):
            s, e = u * 0.56, (np.sin(v * 2 * math.pi) + 1) * half
            if moon:
                c = velvet(VIOLET, P, n, h, seed)
                k = moons(s, e, 2 * half, 0.56 / 18)
                c = mix(c, gold(s, e), k)
                return dict(col=c, rough=0.85 - 0.5 * k, metal=0.85 * (k > 0.5))
            c, r = G.metal(P, h * 90, 0.01, seed, GOLD, GOLD_DARK)
            twist = np.sin(u * 2 * math.pi * 64 + v * 2 * math.pi)
            return dict(col=c * (0.72 + 0.28 * twist)[:, None], rough=r, metal=0.9)
        return S.sheet(name, surf, lods, (0.56, half * 5), pr, 'head', closed=None, density=1.6)
    out += [band('brim', 0.082, 0.0185, 0.0105, VIOLET, ((30, 8), (14, 5)), 23, True), band('cord', 0.150, 0.0030, 0.0048, GOLD, ((26, 5), (12, 4)), 25), band('cord2', 0.600, 0.0030, 0.0085, GOLD, ((18, 5), (9, 3)), 26)]
    tip = np.array([0.022, 0.129, 1.866])
    link = S.tube([tip + [0, -0.002, 0.024], tip + [0, 0.001, 0.012], tip], [0.0016] * 3, (1, 0, 0))
    out.append(S.sheet('cap_link', S.drape(link, lambda u, v, f: 0 * u), ((5, 2), (4, 1)), (0.01, 0.02), lambda u, v, P, n, h: dict(col=np.repeat(GOLD[None], len(u), 0), rough=0.35, metal=0.9), 'head', closed=True))
    out.append(gem('gem_cap', tip - [0, 0, 0.012], 0.0095, 0.0135, 'head'))
    return out


def lenses():
    """Two round lenses in turned brass, a third, smaller one on a pivot, a riveted bridge, arms to the temples. Modelled over the eyes, then
    turned up onto the brim as the skeleton rests (heroes/orin.py turns them down)."""
    from heroes import orin as B
    hinge, up = np.array(B.HINGE), -math.radians(B.LENS_UP)
    eye = np.array(HEAD_AT) + np.array([FACE.eye[0], 0, FACE.eye[1]]) * HU
    Y = HEAD_AT[1] - 9.15 * HU
    R0 = 0.0215
    ca, sa = math.cos(up), math.sin(up)

    def down(P):                                                              # from where they rest to where they were modelled
        q = P - hinge.astype(np.float32)
        return np.stack([q[:, 0], q[:, 1] * ca + q[:, 2] * sa, -q[:, 1] * sa + q[:, 2] * ca], 1).astype(np.float32) + hinge.astype(np.float32)

    def raised(p):
        q = np.asarray(p, float) - hinge
        return hinge + np.array([q[0], q[1] * ca - q[2] * sa, q[1] * sa + q[2] * ca])
    pivot = np.array([B.PIVOT_X, hinge[1], hinge[2]])
    loupe = np.array([eye[0] + 0.0245, Y - 0.006, eye[2] + 0.0225])

    def ring(q, r, w, t):
        rad = np.hypot(q[:, 0], q[:, 2])
        return np.maximum(np.abs(rad - r) - w, np.abs(q[:, 1]) - t)

    def fld(P):
        Q = down(P)
        M = C.mirror(Q)
        q = M - np.float32([eye[0], Y, eye[2]])
        s = ring(q, R0, 0.0022, 0.0036)
        s = np.minimum(s, ring(q - np.float32([0, -0.0036, 0]), R0 + 0.0010, 0.0022, 0.0010))              # a flange, knurled in the paint
        s = np.minimum(s, C.chain(M, ((eye[0] + R0, Y + 0.001, eye[2] + 0.002), (eye[0] + R0 + 0.014, Y + 0.018, eye[2] + 0.010), tuple(pivot)), (0.0021, 0.0019, 0.0021), 0.0012))
        s = np.minimum(s, C.ball(M, pivot, (0.0052, 0.0052, 0.0052)))
        s = np.minimum(s, C.chain(M, ((eye[0] - R0, Y, eye[2] + 0.004), (0.006, Y - 0.003, eye[2] + 0.0105), (0, Y - 0.003, eye[2] + 0.0115)), (0.0021, 0.0019, 0.0019), 0.0012))
        l = Q - loupe.astype(np.float32)                                       # the third lens, on the left side only
        s = np.minimum(s, ring(l, 0.0118, 0.0018, 0.0028))
        s = np.minimum(s, C.limb(Q, tuple(loupe + [-0.007, 0.002, -0.0095]), (eye[0] + 0.0125, Y - 0.0015, eye[2] + 0.0170), 0.0017, 0.0022))
        return s

    def paint(P, N, b):
        c, r = G.metal(P, b, 0.0006, 31, BRASS, BRASS_DARK)
        M = C.mirror(down(P))
        a = np.arctan2(M[:, 0] - eye[0], M[:, 2] - eye[2])
        rim = np.abs(np.hypot(M[:, 0] - eye[0], M[:, 2] - eye[2]) - R0 - 0.0026) < 0.0014
        return dict(col=c * np.where(rim, 0.72 + 0.28 * np.sin(a * 46), 1)[:, None], rough=r * 0.85, metal=0.95)
    pts = [raised(p * np.array([k, 1, 1])) for p in (eye * [1, 0, 1] + [0.040, Y - 0.012, 0.040], eye * [1, 0, 1] + [0.040, Y + 0.006, -0.028], pivot + [0.008, 0.008, 0.008], pivot + [0.008, 0.008, -0.010]) for k in (1, -1)]
    lo, hi = G.box_of(pts, 0.004)
    out = [S.clay_part('lenses', fld, lo, hi, 0.0016, paint, 'lenses', (1500, 330), density=1.15, smart=62)]
    for k, (c, r) in enumerate(((eye * [1, 0, 1] + [0, Y, 0], R0 - 0.0026), (eye * [-1, 0, 1] + [0, Y, 0], R0 - 0.0026), (loupe, 0.0096))):
        def glint(u, v, fine, c=c, r=r):                                       # a crescent of light along the edge of the glass
            a = math.radians(-75) + u * math.radians(125)
            w = (v - 0.5) * 0.0030 * np.sin(np.clip(u, 0.02, 0.98) * math.pi) ** 0.7
            q = np.stack([c[0] + np.sin(a) * (r + w), 0 * a + c[1] - 0.0010, c[2] + np.cos(a) * (r + w)], 1) - hinge
            return hinge + np.stack([q[:, 0], q[:, 1] * ca - q[:, 2] * sa, q[:, 1] * sa + q[:, 2] * ca], 1)
        out.append(S.sheet(f'glint_{k}', glint, ((10, 1), None), (0.02, 0.004), None, 'lenses', slot=1))
    return out


# ------------------------------------------------------------------ robe, chart, mantle
ROWS = [(1.400, 0.058, 0.054, 0.013), (1.365, 0.100, 0.078, 0.012), (1.31, 0.134, 0.098, 0.010), (1.20, 0.134, 0.106, 0.010), (1.10, 0.127, 0.107, 0.012), (1.00, 0.128, 0.108, 0.012), (0.94, 0.137, 0.115, 0.012),
        (0.86, 0.153, 0.129, 0.013), (0.74, 0.174, 0.147, 0.015), (0.58, 0.197, 0.166, 0.018), (0.42, 0.217, 0.186, 0.022), (0.26, 0.236, 0.206, 0.028)]
ROBE_W = [('spine', 1.0), ('chest', 1.0), ('hips', 1.0), ('thigh_L', 0.7), ('thigh_R', 0.7), ('robe_L', 0.9), ('robe_R', 0.9)]


def robe():
    CG, CT = 1.22, 1.20
    gape = lambda v: np.radians(1.5 + 27 * step(0.42, 0.72, v))
    base0 = G.open_base(ROWS, gape)

    def base(u, v):
        P = base0(u, v)
        g = gape(v)
        a = math.pi + g + u * (2 * math.pi - 2 * g)
        low = step(0.42, 1.0, v)
        w = low * (0.013 * np.sin(u * 2 * math.pi * 7 + 0.4) + 0.007 * np.sin(u * 2 * math.pi * 13 + 1.1))
        P[:, 0] += np.sin(a) * w
        P[:, 1] += np.cos(a) * w
        P[:, 1] -= 0.010 * step(0.93, 0.985, u) * step(0.46, 0.40, v)          # the left front laps over the right
        P[:, 0] -= 0.026 * step(0.93, 1.0, u) * step(0.48, 0.38, v)
        P[:, 2] -= step(0.7, 1.0, v) * 0.050 * np.clip(np.cos(a), 0, 1)
        return P
    F = S.Folds()
    belt = 0.400 * CT
    for i in range(11):
        u = (i + 0.5) / 11 + 0.012 * math.sin(i * 2.3)
        F.add([(u * CG, belt - 0.01), (u * CG + 0.012 * math.sin(i * 5), belt - 0.07), (u * CG + 0.03 * math.sin(i * 4), belt - 0.12 - 0.03 * math.sin(i * 3))], 0.017, 0.008, 1.0, (0.0, 0.7))
        l = 0.24 + 0.16 * abs(math.sin(i * 1.9))
        F.add([(u * CG, belt + 0.02), (u * CG + 0.02 * math.sin(i * 3.1), belt + l * 0.5), (u * CG + 0.03 * math.sin(i * 1.3), belt + l)], 0.022, 0.011 + 0.003 * math.sin(i * 4.1), 1.0, (0.0, 0.6))
    KNOTS = [(0.972 * CG, y * CT) for y in (0.075, 0.135, 0.195, 0.255, 0.315)]

    def edge(u, v):
        return np.minimum(np.minimum(u, 1 - u) * CG, (1 - v) * CT)

    def height(u, v, fine):
        s, t, e = u * CG, v * CT, edge(u, v)
        h = F(s, t) - 0.006 * step(0.007, 0, e) ** 2 + 0.0026 * step(0.044, 0.040, e)
        if fine:
            star, line = sky(s, t)
            k = np.maximum(np.maximum(star, line * 0.7) * (e > 0.05), moons(np.where((1 - v) * CT < np.minimum(u, 1 - u) * CG, s, t), e, 0.040) * (e < 0.040))
            h = h + 0.0011 * k - 0.0011 * step(0.004, 0, np.abs(((u * 6) % 1) - 0.5) * CG / 6)
        return h

    def paint(u, v, P, n, h):
        s, t, e = u * CG, v * CT, edge(u, v)
        c = velvet(VIOLET, P, n, h, 41)
        c = c * (1 - 0.30 * step(0.005, 0, np.abs(((u * 6) % 1) - 0.5) * CG / 6))[:, None]
        star, line = sky(s, t)
        on = step(0.050, 0.054, e) * step(0.10, 0.30, v)
        k = np.maximum(star, line * 0.75) * on
        bord = step(0.0425, 0.0405, e)
        c = mix(c, velvet(NIGHT, P, n, h, 42), bord)
        k = np.maximum(k, moons(np.where((1 - v) * CT < np.minimum(u, 1 - u) * CG, s, t), e, 0.040) * bord)
        c = mix(c, gold(s, t), k)
        c = c * (1 - 0.35 * step(0.88, 1.0, v) * np.clip(0.3 + rough_noise(P, 14, 43), 0, 1) * (1 - k))[:, None]
        for x, y in KNOTS:                                                     # frogs of gold cord
            q = np.hypot((s - x), (t - y))
            arm = np.maximum(step(0.0022, 0.0012, np.abs(np.abs(t - y) - 0.0040 * np.sin(np.clip(np.abs(s - x) / 0.026, 0, 1) * math.pi))) * (np.abs(s - x) < 0.026), step(0.0060, 0.0048, q))
            c = mix(c, gold(s, t), arm)
            k = np.maximum(k, arm)
        return dict(col=c, rough=0.86 - 0.5 * k, metal=0.85 * (k > 0.5))
    surf = S.drape(base, height, 1.0)
    outer = S.sheet('robe', surf, ((44, 22), (26, 11)), (CG * 0.92, CT), paint, ROBE_W, density=1.0)

    def silk(u, v, P, n, h):
        return dict(col=S.cloth(LINING, P, h, seed=45) * (0.42 + 0.35 * v)[:, None], rough=0.6, metal=0.0)
    return [outer, G.lined(surf, 'robe_in', 0.44, 0.010, ((26, 6), (16, 4)), (1.1, 0.6), silk, ROBE_W, 0.016, density=0.35)]


def chart():
    """Down the front from the belt: a narrow panel with a map of the sky on it, split to let the legs pass."""
    G0, T0 = 0.215, 0.60

    def base(u, v):
        x = (u - 0.5) * 2
        split = step(0.55, 1.0, v) * np.exp(-np.abs(x) / 0.12)
        return np.stack([x * (0.072 + 0.036 * v) + np.sign(x) * 0.014 * split, -0.118 - 0.060 * v + 0.030 * x * x + 0.004 * np.sin(x * 6) * v, 0.955 - v * T0 - 0.022 * (1 - np.abs(x)) * v], 1)

    def edge(u, v):
        e = np.minimum(np.minimum(u, 1 - u) * G0, (1 - v) * T0)
        return np.where(v > 0.57, np.minimum(e, np.abs(u - 0.5) * G0), e)

    def drawn(u, v):
        s, t, e = (u - 0.5) * G0, v * T0, edge(u, v)
        thin = lambda d, w=0.0009: step(w, w * 0.45, np.abs(d))
        q, a = np.hypot(s, t - 0.200), np.arctan2(s, 0.200 - t)
        k = np.maximum.reduce([thin(q - 0.076, 0.0013), thin(q - 0.069), thin(q - 0.046), thin(q - 0.022), thin(np.hypot(s - 0.014, t - 0.186) - 0.040, 0.0011)])
        tick = thin((((a / (2 * math.pi) * 48) % 1) - 0.5) / 48 * 2 * math.pi * q) * (q > 0.069) * (q < 0.076)
        ray = thin((((a / (2 * math.pi) * 12) % 1) - 0.5) / 12 * 2 * math.pi * q) * (q > 0.022) * (q < 0.069) * 0.8
        k = np.maximum.reduce([k, tick, ray])
        sun = step(0.0010, -0.0010, q - 0.0125 - 0.0060 * np.abs(np.cos(a * 8)) ** 3)
        star, line = sky(s + 0.4, t + 0.03, 0.052, 31)
        k = np.maximum(k, np.maximum(star, line * 0.8) * np.where(q < 0.072, (q > 0.024) * (star > line), q > 0.082))
        return np.maximum(np.maximum(k, sun) * (e > 0.021), np.maximum(thin(e - 0.0185, 0.0012), thin(e - 0.0045, 0.0022)))

    def height(u, v, fine):
        e = edge(u, v)
        return -0.004 * step(0.005, 0, e) + (0.0010 * drawn(u, v) if fine else 0)

    def paint(u, v, P, n, h):
        c = velvet(NIGHT, P, n, h, 51) * 1.15
        k = drawn(u, v)
        c = mix(c, gold(u, v), k)
        return dict(col=c, rough=0.86 - 0.5 * k, metal=0.85 * (k > 0.5))
    W = [('hips', 1.0), ('thigh_L', 0.85), ('thigh_R', 0.85)]
    surf = S.drape(base, height, -1.0)
    inner = lambda u, v, fine: surf(np.clip(u, 0.01, 0.99), 0.15 + 0.84 * v, False) + np.array([0, 0.005, 0])
    back = lambda u, v, P, n, h: dict(col=S.cloth(LINING * 0.5, P, h, seed=52), rough=0.8, metal=0.0)
    out = [S.sheet('chart', surf, ((10, 13), (6, 7)), (G0, T0), paint, W, density=1.45), S.sheet('chart_in', inner, ((8, 5), (4, 3)), (0.2, 0.5), back, W, density=0.3)]
    p = base(np.array([0.5]), np.array([0.200 / T0]))[0]
    return out + [gem('gem_chart', p + [0, -0.005, 0], 0.0070, 0.0070, W)]


MROWS = [(1.452, 0.0560, 0.0530, 0.010), (1.418, 0.0640, 0.0600, 0.012), (1.392, 0.118, 0.092, 0.012), (1.355, 0.206, 0.128, 0.012), (1.305, 0.246, 0.152, 0.014), (1.24, 0.254, 0.168, 0.017), (1.185, 0.262, 0.175, 0.020), (1.145, 0.268, 0.180, 0.022)]
MANTLE_W = [('chest', 1.0), ('spine', 0.6), ('clavicle_L', 0.8), ('clavicle_R', 0.8), ('upperarm_L', 1.05), ('upperarm_R', 1.05)]
# Where the stars burn (azimuth from the front, + to the left; height): three in a line on the back, the rest scattered.
STARS = ((156, 1.215, 1.15), (180, 1.262, 1.4), (204, 1.310, 1.15), (124, 1.318, 0.8), (236, 1.215, 0.8), (98, 1.270, 0.75), (262, 1.330, 0.75), (44, 1.300, 0.95), (318, 1.262, 0.95), (62, 1.212, 0.7), (298, 1.318, 0.7), (28, 1.215, 0.6), (334, 1.330, 0.6))
JOIN = ((0, 1), (1, 2), (0, 3), (2, 4), (3, 5), (4, 6), (7, 9), (9, 5), (7, 11), (8, 10), (10, 6), (8, 12))


def mantle():
    CG, CT = 1.36, 0.42
    gape = lambda v: np.radians(10 + 20 * step(0.15, 1.0, v))
    base0 = G.open_base(MROWS, gape)

    def base(u, v):
        P = base0(u, v)
        g = gape(v)
        a = math.pi + g + u * (2 * math.pi - 2 * g)
        low = step(0.35, 1.0, v)
        w = low * (0.012 * np.sin(u * 2 * math.pi * 8 + 0.9) + 0.005 * np.sin(u * 2 * math.pi * 15))
        P[:, 0] += np.sin(a) * w
        P[:, 1] += np.cos(a) * w
        back = np.clip(np.cos(a), 0, 1)
        P[:, 2] -= 0.040 * step(0.10, 0.0, np.minimum(u, 1 - u)) * step(0.22, 0.0, v)       # the corners at the throat are cut round
        P[:, 2] -= step(0.5, 1.0, v) * (0.085 * back ** 3 + 0.020 * back)       # a point down the back
        return P

    def place(az, z):
        """u, v of a point of the mantle."""
        R = S.rail(MROWS)
        vv = np.linspace(0, 1, 500)
        v = float(vv[np.argmin(np.abs(R(vv)[:, 0] - z))])
        g = float(gape(np.array([v]))[0])
        a = (math.pi - math.radians(az)) % (2 * math.pi)                      # 0 at the back, as the garment counts
        k = (a - math.pi - g) % (2 * math.pi)
        return k / (2 * math.pi - 2 * g), v
    AT = [place(a, z) for a, z, _ in STARS]

    def edge(u, v):
        return np.minimum(np.minimum(u, 1 - u) * CG, (1 - v) * CT)

    def drawn(u, v):
        s, t = u * CG, v * CT
        k = np.zeros(len(u))
        for i, j in JOIN:
            (u0, v0), (u1, v1) = AT[i], AT[j]
            if abs(u1 - u0) > 0.5:
                continue
            p, d = np.array([u0 * CG, v0 * CT]), np.array([(u1 - u0) * CG, (v1 - v0) * CT])
            w = np.clip(((s - p[0]) * d[0] + (t - p[1]) * d[1]) / (d @ d), 0, 1)
            k = np.maximum(k, step(0.0017, 0.0009, np.hypot(s - p[0] - d[0] * w, t - p[1] - d[1] * w)))
        for (u0, v0), (_, _, m) in zip(AT, STARS):
            q, a = np.hypot(s - u0 * CG, t - v0 * CT), np.arctan2(s - u0 * CG, t - v0 * CT)
            k = np.maximum(k, step(0.0014, 0.0007, np.abs(q - 0.0165 * m)) + step(0.0006, -0.0006, q - 0.0085 * m - 0.0100 * m * np.abs(np.cos(a * 4)) ** 9))
        small, _ = sky(s, t, 0.040, 17)
        return np.clip(np.maximum(k, small * 0.75 * (rough_noise(np.stack([s, t, 0 * s], 1), 9, 5) > -0.1)), 0, 1)

    def height(u, v, fine):
        s, e = u * CG, edge(u, v)
        fr = step(0.040, 0.034, (1 - v) * CT)
        h = 0.0030 * step(0.075, 0.071, e) * (1 - fr) - 0.004 * step(0.004, 0, np.minimum(u, 1 - u) * CG)
        h = h + fr * (0.0035 * np.abs(np.sin(s * math.pi / 0.0105)) - 0.001)     # the fringe hangs in cords
        if fine:
            h = h + 0.0011 * drawn(u, v) * (e > 0.076) + 0.0009 * moons(s, e - 0.040, 0.030, 0.040) * (e > 0.040) * (e < 0.070)
        return h

    def paint(u, v, P, n, h):
        s, t, e = u * CG, v * CT, edge(u, v)
        low = (1 - v) * CT
        c = velvet(NIGHT, P, n, h, 61)
        c = mix(c, NIGHT_LIGHT, 0.45 * step(0.1, 0.8, rough_noise(P * np.array([1, 1, 1.4]), 7, 62)) * step(1.0, 0.3, v))      # the milky road, dyed in
        k = drawn(u, v) * (e > 0.078)
        bord = step(0.0745, 0.0725, e) * (low > 0.036)
        c = mix(c, velvet(VIOLET, P, n, h, 63), bord)
        k = np.maximum(k, moons(np.where(low < np.minimum(u, 1 - u) * CG, s, t), e - 0.040 * (low < np.minimum(u, 1 - u) * CG) - 0.020 * (low >= np.minimum(u, 1 - u) * CG), 0.032, 0.040) * bord)
        c = mix(c, gold(s, t), k)
        fr = step(0.037, 0.0355, low)
        cord = np.abs(np.sin(s * math.pi / 0.0105))
        c = mix(c, GOLD * (0.35 + 0.75 * cord * (0.85 + 0.15 * np.sin(t * 2600 + s * 900)))[:, None], fr)
        return dict(col=c, rough=0.86 - 0.45 * np.maximum(k, fr * 0.6), metal=np.maximum(0.85 * (k > 0.5), 0.55 * fr))
    surf = S.drape(base, height, 1.0)
    outer = S.sheet('mantle', surf, ((50, 10), (30, 5)), (CG * 0.95, CT), paint, MANTLE_W, density=1.25)
    silk = lambda u, v, P, n, h: dict(col=S.cloth(LINING, P, h, seed=65) * 0.6, rough=0.6, metal=0.0)
    out = [outer, G.lined(surf, 'mantle_in', 0.35, 0.007, ((34, 4), (20, 2)), (1.2, 0.25), silk, MANTLE_W, 0.014, density=0.3)]
    for i, ((u0, v0), (_, _, m)) in enumerate(zip(AT, STARS)):
        p = surf(np.array([u0]), np.array([v0]), False)[0]
        o = p - np.array([0, 0.016, p[2] - 0.05])
        o /= np.linalg.norm(o)
        g = gem(f'gem_m{i}', p + o * 0.0015, 0.0105 * m, 0.0070 * m, MANTLE_W, lean=o)
        if i > 6:
            g.lods[1] = None
        out.append(g)
    return out


def collar():
    """A pale shirt that shows at the throat, the mantle's clasp: a brass sun with a star in it, a chain on each side."""
    rows = [(1.402, 0.056, 0.055, 0.010), (1.430, 0.0475, 0.0475, 0.006), (1.462, 0.0465, 0.0465, 0.003), (1.474, 0.0510, 0.0510, 0.002)]
    b0 = G.open_base(rows, lambda v: np.radians(2 + 16 * v))

    def paint(u, v, P, n, h):
        c = S.cloth(LINEN, P, h, wear=0.2, dirt=0.5, seed=71)
        e = np.minimum(1 - v, np.minimum(u, 1 - u) * 3)
        return dict(col=mix(c, GOLD, step(0.03, 0.015, np.abs(e - 0.10)) * 0.9), rough=0.9, metal=0.0)
    W = [('neck', 1.0), ('chest', 0.7)]
    surf = S.drape(b0, lambda u, v, f: 0.0015 * np.sin(u * 40) * (1 - v), 1.0)
    shirt = S.flip(S.sheet('shirt', surf, ((20, 5), (12, 3)), (0.30, 0.08), paint, W, density=1.0))
    inside = S.sheet('shirt_in', lambda u, v, f: surf(u, 0.3 + 0.69 * v, False) * np.array([0.93, 0.93, 1]), ((14, 2), (8, 1)), (0.25, 0.05), paint, W, density=0.4)
    o = np.array([0.0, -0.0760, 1.3985])

    def fld(P):
        Q = P - o.astype(np.float32)
        Q = np.stack([Q[:, 0], Q[:, 1] * 0.88 + Q[:, 2] * 0.47, Q[:, 2] * 0.88 - Q[:, 1] * 0.47], 1)
        a = np.arctan2(Q[:, 0], Q[:, 2])
        r = np.hypot(Q[:, 0], Q[:, 2])
        s = np.maximum(r - 0.0165 - 0.0075 * np.abs(np.cos(a * 6)) ** 4, np.abs(Q[:, 1]) - 0.0030)
        s = C.melt(s, np.sqrt((r - 0.0125) ** 2 + (Q[:, 1] + 0.003) ** 2) - 0.0022, 0.0015)
        M = C.mirror(P - o.astype(np.float32))
        for i in range(9):                                                     # links to the edges of the mantle
            t = (i + 0.5) / 9
            c = np.float32([0.018 + 0.052 * t, 0.012 * t ** 2 + 0.010 * t, 0.004 - 0.030 * math.sin(t * math.pi) * 0.75])
            q = M - c
            p, w = (q[:, 0], q[:, 1]) if i % 2 else (q[:, 0], q[:, 2])
            other = q[:, 2] if i % 2 else q[:, 1]
            s = np.minimum(s, np.sqrt((np.hypot(p * 0.72, other) - 0.0034) ** 2 + w ** 2) - 0.0013)
        return s

    def brass(P, N, b):
        c, r = G.metal(P, b, 0.0007, 72, GOLD, GOLD_DARK)
        return dict(col=c, rough=r * 0.8, metal=0.95)
    return [shirt, inside, S.clay_part('clasp', fld, o - [0.080, 0.018, 0.036], o + [0.080, 0.034, 0.030], 0.0019, brass, [('chest', 1.0), ('clavicle_L', 0.3), ('clavicle_R', 0.3)], (760, 160), density=1.3),
            gem('gem_clasp', o + [0, -0.0045, 0.0015], 0.0080, 0.0085, 'chest')]


def belt(J):
    """Leather with a star-shaped buckle; from it hang dividers, a small lens, a roll of charts and a bag of brass weights."""
    z, rx, ry, cy = 0.948, 0.139, 0.1195, 0.012
    out = [G.belt('belt', z, rx, ry, cy, 0.017, LEATHER, 81, ((30, 4), (16, 2)), thick=0.006, size=(0.82, 0.05), stitch=GOLD)]
    at = lambda az, dz, off=0.010: np.array([math.sin(math.radians(az)) * (rx + off), -math.cos(math.radians(az)) * (ry + off) + cy, z + dz])
    div, glass, roll, bag = at(-46, -0.030, 0.014), at(40, -0.028, 0.014), at(-88, -0.030, 0.034), at(74, -0.056, 0.026)
    buckle = at(0, 0, 0.007)
    fr = lambda az: np.stack([[math.cos(math.radians(az)), math.sin(math.radians(az)), 0], [math.sin(math.radians(az)), -math.cos(math.radians(az)), 0], [0, 0, 1.0]], 1).astype(np.float32)
    Rd, Rg, Rr, Rb = fr(-46), fr(40), fr(-88), fr(74)
    ax = np.array([0.55, 0.10, -0.82]) / np.linalg.norm([0.55, 0.10, -0.82])

    def bits(P):
        """Distances to brass, leather, paper."""
        P = P.astype(np.float32)
        q = P - buckle.astype(np.float32)
        a, r = np.arctan2(q[:, 0], q[:, 2]), np.hypot(q[:, 0], q[:, 2])
        m = np.maximum(np.abs(r - 0.0165 - 0.0060 * np.abs(np.cos(a * 4)) ** 3) - 0.0035, np.abs(q[:, 1]) - 0.0036)
        m = np.minimum(m, C.limb(q, (-0.018, -0.003, 0), (0.018, -0.003, 0), 0.0020, 0.0014))
        q = (P - div.astype(np.float32)) @ Rd                                   # dividers: two legs from a hinge
        slope = lambda d: 0.10 * d
        q[:, 1] -= slope(-q[:, 2])
        m = np.minimum(m, C.ball(q, (0, 0, 0.004), (0.0080, 0.0050, 0.0080)))
        m = np.minimum(m, C.limb(q, (0, 0, 0.010), (0, -0.002, 0.026), 0.0028, 0.0020))
        for k in (1, -1):
            m = np.minimum(m, C.chain(q, ((0.003 * k, 0, 0), (0.0115 * k, 0, -0.045), (0.0105 * k, 0, -0.082), (0.0085 * k, 0, -0.112)), (0.0040, 0.0036, 0.0026, 0.0007), 0.001))
        m = np.minimum(m, np.sqrt((np.hypot(q[:, 0], q[:, 2] + 0.030) - 0.022) ** 2 + q[:, 1] ** 2) - 0.0013 + 9 * np.clip(-q[:, 2] - 0.030 - 0.022 - 0.004, 0, 1) + 9 * np.clip(q[:, 2] + 0.040, 0, 1))      # the graduated arc between them
        q = (P - glass.astype(np.float32)) @ Rg                                 # a lens in a ring, on a cord
        q[:, 1] -= slope(-q[:, 2])
        m = np.minimum(m, C.limb(q, (0, -0.002, 0.026), (0, 0, -0.010), 0.0016, 0.0016))
        m = np.minimum(m, np.maximum(np.abs(np.hypot(q[:, 0], q[:, 2] + 0.032) - 0.0205) - 0.0026, np.abs(q[:, 1]) - 0.0038))
        lens = C.ball(q, (0, 0, -0.032), (0.0192, 0.0030, 0.0192))
        q = (P - roll.astype(np.float32)) @ Rr                                  # charts, rolled, in two straps
        along = q @ ax.astype(np.float32)
        rad = np.linalg.norm(q - np.outer(along, ax).astype(np.float32), axis=1)
        paper = np.minimum(np.maximum(rad - 0.0205, np.abs(along) - 0.105), np.maximum(np.linalg.norm(q - np.outer(along, ax).astype(np.float32) - np.float32([0.0, 0.026, 0.012]), axis=1) - 0.0150, np.abs(along + 0.008) - 0.088))
        lea = np.maximum(np.abs(rad - 0.0215) - 0.0022, np.abs(np.abs(along) - 0.050) - 0.0075)
        m = np.minimum(m, np.maximum(rad - 0.0070, np.abs(np.abs(along) - 0.110) - 0.010))
        q = (P - bag.astype(np.float32)) @ Rb                                  # the bag
        w = 0.0022 * np.sin(np.arctan2(q[:, 0], q[:, 1]) * 9)
        b = C.ball(q, (0, 0, -0.012), (0.034, 0.024, 0.036)) + w * step(-0.03, 0.02, q[:, 2])
        b = C.melt(b, C.limb(q, (0, -0.004, 0.012), (0, -0.008, 0.034), 0.0125, 0.0165) + w, 0.006)
        lea = np.minimum(lea, b)
        m = np.minimum(m, np.sqrt((np.hypot(q[:, 0], q[:, 1] + 0.005) - 0.0145) ** 2 + (q[:, 2] - 0.020) ** 2) - 0.0026)
        m = np.minimum(m, C.ball(q, (0.004, 0.0165, 0.010), 0.0045))
        return m, lea, paper, lens

    def fld(P):
        return np.minimum.reduce(bits(P))

    def paint(P, N, b):
        d = np.stack(bits(P))
        k = d.argmin(0)
        mc, mr = G.metal(P, b, 0.0007, 82, BRASS, BRASS_DARK)
        lc = G.hide(LEATHER, P, np.clip(b * 0.004, -0.4, 0.4), 83, 0.7, 0.7)
        pc = S.cloth(PAPER, P, np.clip(b * 0.004, -0.4, 0.4), wear=0.3, dirt=0.6, seed=84)
        ends = np.abs(((P - roll) @ Rr) @ ax) > 0.0985
        rr = np.linalg.norm(np.cross((P - roll) @ Rr, ax), axis=1)
        pc = np.where(ends[:, None], pc * (0.55 + 0.45 * np.sin(rr * 2600))[:, None], pc)
        gc = mix(np.repeat(rgb(0x6f6aa8)[None], len(P), 0), STAR, np.clip(0.3 + 14 * (P[:, 2] - glass[2] + 0.030), 0, 1))
        col = np.where((k == 0)[:, None], mc, np.where((k == 1)[:, None], lc, np.where((k == 2)[:, None], pc, gc)))
        return dict(col=col, rough=np.select([k == 0, k == 1, k == 2], [mr * 0.85, 0.6, 0.85], 0.06), metal=np.where(k == 0, 0.95, 0.0))
    W = [('hips', 1.0), ('spine', 0.4), ('thigh_L', 0.35), ('thigh_R', 0.35)]
    # Four small volumes instead of one wide, mostly empty one.
    for name, c, lo, hi, budget in (('buckle', buckle, (-0.028, -0.010, -0.027), (0.028, 0.010, 0.027), (420, 90)), ('dividers', div, (-0.034, -0.040, -0.120), (0.034, 0.030, 0.034), (620, 130)),
                                    ('loupe', glass, (-0.034, -0.032, -0.060), (0.034, 0.026, 0.032), (480, 110)), ('charts', roll, (-0.060, -0.110, -0.120), (0.044, 0.110, 0.120), (620, 170)),
                                    ('bag', bag, (-0.046, -0.050, -0.056), (0.046, 0.050, 0.044), (560, 150))):
        st = 0.0021 if name != 'charts' else 0.0034
        out.append(S.clay_part(name, fld, c + lo, c + hi, st, paint, W if name != 'buckle' else [('hips', 1.0), ('spine', 1.0)], budget, density=1.1 if name != 'charts' else 0.8, smart=62))
    return out


# ------------------------------------------------------------------ arms and legs
def arms(J):
    out = []
    for X in 'LR':
        sh, el, wr = (np.array(J[k + '_' + X]) for k in ('shoulder', 'elbow', 'wrist'))
        d = (wr - el) / np.linalg.norm(wr - el)
        path = [sh - d * 0.055 + [0, 0, -0.008], sh + d * 0.03, sh + d * 0.13, el - d * 0.045, el - d * 0.018]
        radii = [(0.036, 0.046), (0.050, 0.055), (0.060, 0.062), (0.058, 0.060), (0.050, 0.052)]
        L = float(np.linalg.norm(np.diff(np.array(path), axis=0), axis=1).sum())
        W = 0.39
        F = S.Folds()
        for i, (u, t, l, h) in enumerate(((0.05, 0.13, .12, .010), (0.0, 0.165, .13, .011), (0.55, 0.15, .12, .009), (0.45, 0.19, .12, .010), (0.25, 0.10, .11, .008), (0.78, 0.11, .11, .008), (0.7, 0.20, .10, .009))):
            F.add([(u * W - l * 0.6, t - 0.020 * (1 if i % 2 else -1)), (u * W, t), (u * W + l * 0.6, t + 0.016 * (1 if i % 2 else -1))], 0.015, h, 1.0, (0.4, 0.4))

        def paint(u, v, P, n, h, L=L):
            s, t = u * W, v * L
            c = velvet(VIOLET, P, n, h, 91)
            star, line = sky(s, t + 0.02, 0.078, 41)
            k = np.maximum(star, line * 0.75) * step(0.3, 0.4, v)
            return dict(col=mix(c, gold(s, t), k), rough=0.86 - 0.5 * k, metal=0.85 * (k > 0.5))
        out.append(G.tube_part('sleeve_' + X, path, radii, ((18, 13), (11, 6)), (W, L), paint, [('clavicle_' + X, 0.8), ('chest', 0.4), ('upperarm_' + X, 1.0)], lambda u, v, fine, F=F, L=L: F(u * W, v * L, wrap=W), density=0.9))

        def cuff(u, v, fine, el=el, d=d, X=X):                                 # rolled back twice: a soft roll with the lining outside
            a, b = u * 2 * math.pi, v * 2 * math.pi
            f = np.array([0, -1.0, 0])
            f = f - d * (f @ d)
            f /= np.linalg.norm(f)
            s = np.cross(d, f)
            o = np.outer(np.cos(a), f) + np.outer(np.sin(a), s)
            r = 0.0535 + 0.0022 * np.sin(a * 5 + 1) + 0.0010 * np.sin(a * 11)
            w = 0.0100 + 0.0022 * np.cos(b * 2 + 0.5) + 0.0012 * np.sin(a * 7 + b)
            return el - d * 0.034 + o * (r + np.cos(b) * w)[:, None] + np.outer(np.sin(b) * 0.024 + 0.003 * np.sin(a * 3), d)

        def pc(u, v, P, n, h):
            c = S.cloth(LINING, P, h, seed=93)
            k = step(0.030, 0.018, np.abs(v - 0.10)) + step(0.012, 0.006, np.abs(v - 0.05)) + step(0.012, 0.006, np.abs(v - 0.15))
            return dict(col=mix(c, gold(u, v), k), rough=0.7 - 0.3 * np.clip(k, 0, 1), metal=0.8 * (k > 0.5))
        sign = S.sheet('probe', cuff, ((8, 6), None), (0.1, 0.1), None, 'head')
        v0, fc = sign.lods[0].v, sign.lods[0].f
        mid = el - d * 0.034
        turn = sum(float(np.cross(v0[q[2]] - v0[q[0]], v0[q[3]] - v0[q[1]]) @ ((v0[list(q)].mean(0) - mid) - d * ((v0[list(q)].mean(0) - mid) @ d))) * (np.linalg.norm((v0[list(q)].mean(0) - mid) - d * ((v0[list(q)].mean(0) - mid) @ d)) - 0.0535) for q in fc)
        cuff.out = 1.0 if turn > 0 else -1.0
        out.append(S.sheet('cuff_' + X, cuff, ((18, 8), (10, 5)), (0.36, 0.11), pc, [('upperarm_' + X, 1.0), ('forearm_' + X, 0.45)], closed=None, density=0.85))
        out[-2].share, out[-1].share = 'sleeve', 'cuff'
    return out


def hands(J):
    """Bare from the elbow, long-fingered, ink to the second knuckle."""
    fld, w, d, n, R, K = G.hand_field(J, k=0.92, wide=0.94, thick=0.94, finger=1.10, slim=0.90)
    el = np.array(J['elbow_L'])
    f = np.array([0, -1.0, 0])

    def arm(P):
        s = fld(P)
        a = C.limb(P, tuple(el - d * 0.050), tuple(w + d * 0.004), 0.0345, 0.0235, 0.92, tuple(n))
        a = C.melt(a, C.limb(P, tuple(el + d * 0.012 - n * 0.004 + f * 0.007), tuple(el + d * 0.105 + f * 0.002), 0.0315, 0.0225), 0.020)
        return C.melt(s, a, 0.012)

    def paint(Q, N, b):
        L = (Q - w) @ R / K
        c = G.bare(ORIN, L, N, n=n, b=b, dark=0.96)
        c = mix(c, SKIN_RED, 0.12 * step(0.10, -0.10, L[:, 0]) * np.clip(rough_noise(Q, 30, 5), 0, 1))
        ink = step(0.142, 0.176, L[:, 0] + 0.020 * rough_noise(Q, 90, 101)) * step(-0.060, -0.030, L[:, 1])
        spot = step(0.35, 0.55, rough_noise(Q, 120, 102)) * step(0.05, 0.12, L[:, 0])
        c = mix(c, INK, np.clip(0.80 * ink + 0.55 * spot, 0, 0.88))
        nail = step(0.0, 0.3, -(N @ n)) * step(0.186, 0.192, L[:, 0])
        return dict(col=mix(c, SKIN * 1.1, nail * 0.35), rough=0.60 - 0.15 * nail, metal=0.0)
    lo, hi = np.minimum(el, w + d * 0.23) - 0.060, np.maximum(el, w + d * 0.23) + 0.060
    dense = lambda V: np.clip(0.18 + 0.82 * step(0.05, 0.09, (V - w) @ d), 0, 1)
    W = [(b + '_L', 1.0) for b in ('upperarm', 'forearm', 'hand', 'thumb_01', 'thumb_02', 'index_01', 'index_02', 'fingers_01', 'fingers_02')]
    p = S.clay_part('hand_L', arm, lo, hi, 0.0031, paint, W, (1650, 560), dense=dense, smart=66, adjacent=True, density=1.1, keep_if=lambda m: (m - el) @ d > -0.036)
    return [p, S.mirrored(p)]


def legs(J):
    return G.trousers(J, TROUSER, [(0.078, 0.086), (0.076, 0.083), (0.064, 0.070), (0.056, 0.060), (0.056, 0.058), (0.041, 0.043)], seed=95, low=0.305, density=0.55) + \
        G.boots(J, BOOT, BOOT_DARK, k=0.93, top=0.190, wide=0.94, straps=((0.112, -0.010), (0.064, -0.070)), seed=97, density=0.8)


# ------------------------------------------------------------------ the book and the sphere
def book():
    """Bound in ink-blue hide with brass corners; a star map drawn over both pages, lit where it matters; a ribbon."""
    from heroes import orin as B
    c0, dl, nl = (np.array(v) for v in (B.BOOK_C, B._DL, B._NL))
    half, long = B.BOOK_HALF, B.BOOK_LEN
    out = []
    for s in (1, -1):
        bone = 'book_cover' if s > 0 else 'book'
        u_, w_ = (np.array(v) for v in B._book_half(s))
        M = np.stack([u_, dl, w_], 1).astype(np.float32)                       # out of the spine, along it, off the page
        back = lambda P, M=M: ((P - c0) @ M).astype(np.float32)

        def parts_(Q):
            board = C.box(Q - np.float32([half / 2, 0, 0.002]), (half / 2 + 0.002, long / 2, 0.0030), 0.0012)
            x = Q[:, 0]
            top = 0.0085 + 0.0165 * np.sin(np.clip((x - 0.004) / (half - 0.014), 0.0, 1) ** 0.55 * math.pi * 0.62)                       # the pages rise from the fold and fall to the edge
            page = np.maximum(np.maximum(np.abs(x - half / 2 + 0.002) - half / 2 + 0.006, np.abs(Q[:, 1]) - long / 2 + 0.007), np.maximum(Q[:, 2] - top, 0.004 - Q[:, 2]))
            brass = np.full(len(Q), 9.0, np.float32)
            for k in (1, -1):
                q = Q - np.float32([half - 0.002, k * (long / 2 - 0.004), 0.002])
                tri = (-(q[:, 0]) - k * q[:, 1]) * 0.7071 - 0.022
                brass = np.minimum(brass, np.maximum(np.maximum(tri, np.abs(q[:, 2]) - 0.0044), np.maximum(q[:, 0] - 0.0035, k * q[:, 1] - 0.0035)))
            brass = np.minimum(brass, C.ball(Q, (half * 0.5, 0, -0.001), (0.020, 0.020, 0.0035)))
            return board, page, brass

        def fld(P, back=back):
            return np.minimum.reduce(parts_(back(P)))

        def paint(P, N, b, back=back, s=s):
            Q = back(P)
            k = np.stack(parts_(Q)).argmin(0)
            x, y = Q[:, 0], Q[:, 1]
            lea = G.hide(INK * 1.9, P, np.clip(b * 0.003, -0.4, 0.4), 111, 0.6, 0.5)
            pap = S.cloth(PAPER, P, 0 * b, wear=0, dirt=0, seed=112) * (1 - 0.35 * step(0.022, 0.0, x))[:, None]
            up = N @ M[:, 2] > 0.45 if s > 0 else N @ M_[:, 2] > 0.45
            pap = np.where(up[:, None], pap, pap * (0.70 + 0.30 * np.sin(Q[:, 2] * 3400))[:, None])
            thin = lambda d, w=0.0008: step(w, w * 0.4, np.abs(d))
            cx, cy = half * 0.52, 0.012 * s
            q, a = np.hypot(x - cx, y - cy), np.arctan2(x - cx, y - cy)
            draw = np.maximum.reduce([thin(q - 0.054, 0.0012), thin(q - 0.049), thin(q - 0.030), thin(np.hypot(x - cx - 0.010, y - cy + 0.006) - 0.036), thin((((a / 6.2832 * 36) % 1) - 0.5) / 36 * 6.2832 * q) * (q > 0.049) * (q < 0.054),
                                      thin(np.abs(x - half / 2) - half / 2 + 0.014, 0.0007), thin(np.abs(y) - long / 2 + 0.014, 0.0007)])
            st, li = sky(x + 0.3 + s, y + 0.5, 0.030, 51)
            draw = np.maximum(draw, np.maximum(st, li * 0.8) * (q < 0.049))
            words = (np.abs(((y / 0.0062) % 1) - 0.5) < 0.16) * (noise(np.stack([x * 1.0, np.floor(y / 0.0062) * 0.05, 0 * x], 1), 420, 113) > -0.25) * (np.abs(y - cy) > 0.062) * (x > 0.022) * (x < half - 0.026) * (np.abs(y) < long / 2 - 0.020)
            pap = mix(pap, INK * 1.4, np.where(up, np.maximum(draw * 0.9, words * 0.75), 0) * (x > 0.012))
            pap = mix(pap, VIOLET_LIGHT, np.where(up, st * (q < 0.049), 0))
            mc, mr = G.metal(P, b, 0.0008, 114, BRASS, BRASS_DARK)
            col = np.where((k == 0)[:, None], lea, np.where((k == 1)[:, None], pap, mc))
            return dict(col=col, rough=np.select([k == 0, k == 1], [0.55, 0.88], mr), metal=np.where(k == 2, 0.95, 0))
        M_ = M
        cor = np.array([c0 + M @ np.array([x, y, z]) for x in (-0.004, half + 0.006) for y in (-long / 2 - 0.005, long / 2 + 0.005) for z in (-0.007, 0.030)])
        lo, hi = cor.min(0) - 0.002, cor.max(0) + 0.002
        out.append(S.clay_part('book' + 'ab'[s < 0], fld, lo, hi, 0.0026, paint, bone, (760, 170), smart=50, density=1.45))
        top = c0 + w_ * 0.026
        for i, (a, b) in enumerate(B.PAGE_STARS[s]):
            g = gem(f'gem_p{s}{i}', top + u_ * a + dl * b * 0.8, 0.0042, 0.0042, bone)
            g.lods[1] = None
            out.append(g)

    def spine(P):
        q = (P - c0.astype(np.float32))
        y, z, x = q @ dl.astype(np.float32), q @ nl.astype(np.float32), q @ np.cross(dl, nl).astype(np.float32)
        s = np.maximum(np.hypot(x * 0.85, z + 0.000) - 0.0095, np.abs(y) - long / 2)
        for k in (-0.075, -0.030, 0.030, 0.075):
            s = np.minimum(s, np.maximum(np.hypot(x * 0.85, z) - 0.0112, np.abs(y - k) - 0.0030))
        return s

    def sp(P, N, b):
        y = (P - c0) @ dl
        k = np.min([np.abs(y - q) for q in (-0.075, -0.030, 0.030, 0.075)], axis=0) < 0.0032
        mc, mr = G.metal(P, b, 0.0008, 116, BRASS, BRASS_DARK)
        return dict(col=np.where(k[:, None], mc, G.hide(INK * 1.9, P, 0 * b, 115, 0.6, 0.5)), rough=np.where(k, mr, 0.55), metal=np.where(k, 0.95, 0))
    e = np.abs(dl) * long / 2 + 0.013
    out.append(S.clay_part('book_spine', spine, c0 - e, c0 + e, 0.0026, sp, 'book', (260, 70), density=1.0))
    rib = S.tube([c0 + nl * 0.010 - dl * 0.08, c0 + nl * 0.013 + dl * 0.09, c0 + dl * 0.125 + nl * 0.004, c0 + dl * 0.150 - nl * 0.030], [(0.0060, 0.0011)] * 4, nl)
    out.append(S.sheet('book_ribbon', S.drape(rib, lambda u, v, f: 0 * u), ((4, 7), None), (0.02, 0.24), lambda u, v, P, n, h: dict(col=S.cloth(VIOLET_LIGHT, P, h, seed=117), rough=0.6, metal=0.0), 'book', closed=True, density=0.5))
    return out


def sphere():
    """Flat bands of turned brass, graduated and engraved: a horizon, two meridians, the tropics, the leaning ring of the year, a star for a sun."""
    from heroes import orin as B
    c = np.array(B.SPHERE_C)
    rx = lambda a: np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    rz = lambda a: np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1.0]])
    out = []

    def hoop(name, R, half, thick, rot, bone, lods, n, seed, at=0.0, base=BRASS, stars=False):
        """A band `2 * half` wide and `2 * thick` thick, `at` up its own axis, with `n` divisions on it."""
        def surf(u, v, fine):
            a, b = u * 2 * math.pi, v * 2 * math.pi
            cb, sb = np.cos(b), np.sin(b)
            r = R + thick * np.sign(cb) * np.abs(cb) ** 0.45
            z = at + half * np.sign(sb) * np.abs(sb) ** 0.45
            return c + np.stack([np.cos(a) * r, np.sin(a) * r, z], 1) @ rot.T

        def paint(u, v, P, nn, h):
            m, r = G.metal(P, 0 * u, 0.0, seed, base, BRASS_DARK)
            side = np.abs(np.cos(v * 2 * math.pi)) > 0.35
            z = np.sin(v * 2 * math.pi)
            k = np.abs(((u * n) % 1) - 0.5) * 2 / n * math.pi * R
            five = np.abs(((u * n / 5) % 1) - 0.5) * 2 / (n / 5) * math.pi * R
            cut = np.maximum(step(0.0009, 0.0004, k) * (z < -0.1), step(0.0014, 0.0007, five) * (z < 0.45)) * side
            cut = np.maximum(cut, step(0.12, 0.05, np.abs(np.abs(z) - 0.80)) * side)
            if stars:
                st, li = sky(u * 2 * math.pi * R, z * half + 0.5, 0.017, 71)
                cut = np.maximum(cut * (np.abs(z) > 0.6), np.maximum(st, li) * side * (np.abs(z) < 0.7))
            return dict(col=mix(m * 1.05, BRASS_DARK * 0.5, cut * 0.9), rough=r * 0.75 + 0.25 * cut, metal=0.95)
        mid = S.sheet('t', surf, ((12, 8), None), (0.1, 0.1), None, 'head').lods[0]
        t = 0.0
        for q in mid.f:
            p = mid.v[list(q)]
            m = (p.mean(0) - c) @ rot
            ring = np.array([m[0], m[1], 0]) / np.hypot(m[0], m[1]) * R + np.array([0, 0, at])
            t += float(np.cross(p[2] - p[0], p[3] - p[1]) @ (rot @ (m - ring)))
        surf.out = 1.0 if t > 0 else -1.0
        out.append(S.sheet(name, surf, lods, (2 * math.pi * R * 0.8, (half + thick) * 4), paint, bone, closed=None, density=0.95))
    I = np.eye(3)
    hoop('horizon', 0.168, 0.0085, 0.0030, I, 'sphere_01', ((34, 6), (18, 4)), 72, 121, base=GOLD)
    for k in (0, 1):
        hoop(f'meridian_{k}', 0.1535, 0.0062, 0.0026, rz(k * math.pi / 2) @ rx(math.pi / 2), 'sphere_02', ((32, 6), (16, 4)), 72, 122 + k)
    for k, z in enumerate((0.064, -0.064)):
        hoop(f'tropic_{k}', math.sqrt(0.1500 ** 2 - z * z), 0.0036, 0.0020, I, 'sphere_02', ((26, 4), None), 48, 124 + k, at=z)
    tilt = rx(math.radians(28))
    hoop('ecliptic', 0.108, 0.0120, 0.0026, tilt, 'sphere_03', ((30, 6), (16, 4)), 60, 126, base=GOLD, stars=True)
    hoop('orbit', 0.064, 0.0026, 0.0018, tilt @ rx(math.radians(62)), 'sphere_03', ((22, 4), (10, 3)), 36, 127)

    def axis(P):
        q = P - c.astype(np.float32)
        r = np.hypot(q[:, 0], q[:, 1])
        s = C.limb(q, (0, 0, -0.182), (0, 0, 0.190), 0.0034, 0.0034)
        s = np.minimum(s, np.minimum(C.ball(q, (0, 0, 0.198), (0.0115, 0.0115, 0.0140)), C.ball(q, (0, 0, -0.184), (0.0100, 0.0100, 0.0110))))
        for z, rr, h in ((0.172, 0.0125, 0.0030), (-0.172, 0.0110, 0.0028), (0.181, 0.0080, 0.0030)):
            s = np.minimum(s, np.maximum(r - rr, np.abs(q[:, 2] - z) - h))
        s = np.minimum(s, C.limb(q, (0, 0, 0.206), (0, 0, 0.232), 0.0040, 0.0008))
        return s

    def ap(P, N, b):
        m, r = G.metal(P, b, 0.0008, 128, GOLD, GOLD_DARK)
        return dict(col=m, rough=r * 0.8, metal=0.95)
    out.append(S.clay_part('sphere_axis', axis, c - [0.016, 0.016, 0.200], c + [0.016, 0.016, 0.236], 0.0024, ap, 'sphere_01', (440, 110), density=0.9))
    # The sun of it: a small stone with long rays, all light.
    out.append(gem('core', c, 0.026, 0.032, 'sphere_02'))
    for i, v in enumerate(((1, 0, 0), (0, 1, 0), (0.7, 0.7, 0), (0.7, -0.7, 0), (0, 0, 1))):
        out.append(gem(f'ray_{i}', c, 0.0075, 0.052 if i != 4 else 0.060, 'sphere_02', lean=v))
        if i in (2, 3):
            out[-1].lods[1] = None
    for i, (a, w) in enumerate(((40, 0.0120), (160, 0.0095), (280, 0.0105))):
        q = c + tilt @ np.array([math.cos(math.radians(a)) * 0.108, math.sin(math.radians(a)) * 0.108, 0])
        out.append(gem(f'planet_{i}', q, w, w, 'sphere_03'))
    return out


def face():
    return head() + hair() + cap() + lenses()


def bust():
    return face() + collar() + mantle()


def body(J):
    return robe() + chart() + mantle() + collar() + belt(J) + arms(J) + hands(J) + legs(J) + book() + sphere()


def parts(J=None):
    from heroes import orin as B
    J = J or B.J
    return face() + body(J)
