"""Vessa's surface: the one who binds blood (docs/hero-overhaul/DIRECAO_ARTISTICA.md §3.3).

One upright line: a gown of wine brocade boned to the waist, a skirt in panels that opens over the left leg, a train; a fan of pleated bone-white
linen behind the head; long gloves of pale hide pricked along the arm; black hair braided tight to the skull and knotted, three pins through it; a
steel needle taller than the body. Crimson light only in the thread. Metres, z up, facing -y, left is +x. The skeleton, the clips and the frames of
skirt, train and thread are in heroes/vessa.py.
"""
from __future__ import annotations

import math

import numpy as np

from kzs import clay as C
from kzs import figure as G
from kzs import head as H
from kzs import part as S
from kzs.part import mix, noise, rgb, rough_noise, step

SKIN, SKIN_RED, LIP = rgb(0xb98268), rgb(0xb05f50), rgb(0xa62a42)
HAIR, HAIR_LIGHT = rgb(0x1d161c), rgb(0x5b4a58)
WINE, WINE_DARK, WINE_LIGHT = rgb(0x8e2439), rgb(0x4d101f), rgb(0xb8455a)
BLACK = rgb(0x2b1d25)
BONE, BONE_DARK = rgb(0xe4dac8), rgb(0x9a8a74)
CRIMSON = rgb(0xd0304d)
SILVER = rgb(0xe8e4e6)
STEEL, STEEL_DARK = rgb(0xc2c8d2), rgb(0x4d525d)
BOOT = rgb(0x3a2730)

HU = 0.0114
HEAD_AT = (0.0, -0.014, 1.650)
FACE = H.Face(smooth=True, skull=(6.75, 8.9, 7.5), face_w=4.95, cheek=(4.6, 8.9), cheek_out=1.0, hollow=0.24, flesh=0.8, chin=(0.42, 8.4, 1.15), chin_up=0.9, brow=0.20, brow_z=13.0,
              eye=(3.08, 11.05), eye_r=1.40, eye_y=-5.72, open=(1.80, 0.56, 0.42), tilt=0.32, nose=(0.38, 10.15, 8.05), nose_tip=0.70, nostril=0.88, mouth=(2.10, 5.0), lips=(0.60, 0.78), smile=0.20,
              ear=0.86, neck=3.05, cords=0.0, ear_x=6.75, holes=0.9, socket=0.80)
VESSA = G.Person(face=FACE, unit=HU, at=HEAD_AT, skin=SKIN, red=SKIN_RED, lip=LIP, hair=HAIR, tired=0.08, brow_weight=0.56, brow_arch=1.10, lash=1.0, iris=rgb(0x9c3f3c), iris_dark=rgb(0x2a0c10), veins=0.10, lid_shade=0.45, glint=True, crease=0.12)


# ------------------------------------------------------------------ head and hair
def head_paint(Q, N, b, c, rough, d):
    x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
    front = y < -4.5
    up = np.clip(N @ np.array([0.0, -0.35, 0.94]), 0, 1) ** 2
    c = mix(c, rgb(0xd8a894), up * 0.20)                                       # cool light on the tops of dark skin
    g = lambda cx, cz, rx, rz: np.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2)) * front
    c = mix(c, rgb(0xb0564c), 0.24 * g(4.2, 7.7, 1.9, 1.3))                    # warm cheeks
    light = np.clip(0.9 * g(4.7, 9.5, 1.3, 0.55) + 0.8 * g(0, 9.4, 0.26, 1.5) + 0.8 * g(0, 6.15, 0.35, 0.22) + 0.6 * g(3.4, 12.35, 1.5, 0.28), 0, 1)
    c = mix(c, rgb(0xf0c4a8), light * 0.42)                                    # a fine shimmer on the high places
    ex, ez = x - FACE.eye[0], z - FACE.eye[1]
    hi, lo = H._lid_line(FACE, ex)
    # Wine shade from the lashes to the crease, drawn out and up at the corner; a black line on the lashes that ends in a wing.
    shade = step(1.75, 0.25, ez - hi - 0.22 * np.clip(ex, 0, 3)) * step(-0.12, 0.05, ez - hi) * step(3.6, 2.2, np.abs(ex - 0.45)) * front
    c = mix(c, WINE_DARK * 0.9, shade * 0.55)
    wing = np.abs(ez - (FACE.tilt + 0.42 * (ex - FACE.open[0]))) - 0.20 * np.clip(1 - (ex - FACE.open[0]) / 1.35, 0, 1)
    c = mix(c, HAIR * 0.4, step(0.06, -0.03, wing) * (ex > FACE.open[0] - 0.35) * (ex < FACE.open[0] + 1.35) * front)
    mole = np.hypot(Q[:, 0] - 3.35, z - 6.5) < 0.15
    c = np.where((mole & front)[:, None], HAIR, c)
    gloss = np.exp(-(((x - 0.45) / 0.8) ** 2 + ((z - 4.45) / 0.17) ** 2)) * front
    c = mix(c, rgb(0xf0a8a4), gloss * 0.55)
    return c, np.clip(rough - 0.12 - 0.22 * gloss - 0.24 * light, 0.15, 1)


def head():
    return [G.head_part(VESSA, (5700, 1300), more=head_paint)] + G.eyes(VESSA)


KNOT = np.array([0.0, 5.6, 22.6])


def hair():
    """Swept off the brow to a peak, a plait laid over it like a crown, a wound plait high at the back held by three pins, loose locks at the temples."""
    skull = H.field(FACE)
    c0 = np.array([0.0, 0.6, 13.0])
    ax = (KNOT - c0) / np.linalg.norm(KNOT - c0)
    ex = np.array([1.0, 0, 0])
    ey = np.cross(ax, ex)

    def line(P):
        k = np.degrees(np.arctan2(np.abs(P[:, 0]), -(P[:, 1] - 0.9)))          # 0 in front, 180 at the nape
        z = np.interp(k, [0, 6, 16, 30, 44, 56, 66, 76, 88, 100, 118, 140, 180], [16.6, 17.0, 17.6, 17.3, 16.2, 14.6, 13.2, 12.2, 12.4, 11.4, 8.4, 5.6, 4.6])
        return P[:, 2] - z

    def comb(P):
        """The fine hairs: they start square to the hairline and gather at the knot."""
        Q = P - c0
        phi = np.arctan2(Q @ ey, Q @ ex)
        far = np.linalg.norm(P - KNOT, axis=1)
        w = 0.10 * np.sin(far * 0.55 + np.abs(P[:, 0]) * 0.4)
        return phi + w, far

    def ball_up(P):
        q = P - c0
        return q / np.linalg.norm(q, axis=1, keepdims=True)
    crown = G.Plait([(-7.7, 2.6, 12.9), (-7.9, 0.2, 16.0), (-6.7, -2.2, 19.6), (-3.8, -3.6, 22.0), (0, -4.1, 22.9), (3.8, -3.6, 22.0), (6.7, -2.2, 19.6), (7.9, 0.2, 16.0), (7.7, 2.6, 12.9)], 1.30, 6.5, ball_up,
                  n=110, taper=([0, 0.10, 0.9, 1], [0.7, 1, 1, 0.7]))
    q = np.linspace(0, 1, 40)
    th = q * 2 * math.pi * 2.35 + 0.6
    rr = np.interp(q, [0, 0.45, 1], [3.35, 2.75, 0.55])
    coil = np.stack([KNOT[0] + rr * np.cos(th), KNOT[1] + rr * np.sin(th) * 0.96, KNOT[2] + np.interp(q, [0, 0.45, 1], [-0.6, 1.5, 3.1])], 1)
    out_of = lambda P: (lambda q: q / np.linalg.norm(q, axis=1, keepdims=True))((P - (KNOT - [0, 0, 1.2])))
    bun = G.Plait(coil, 1.55, 9.5, out_of, n=120)

    def fld(P):
        l = line(P)
        phi, far = comb(P)
        thick = 0.05 + 0.62 * np.clip(l / 1.5, 0, 1) ** 0.7 + 0.55 * np.exp(-((l - 3.0) / 2.2) ** 2) * (P[:, 1] < 1)          # lifted a little off the brow
        s = skull(P) - thick - 0.13 * np.sin(phi * 17) * np.clip(l / 2.5, 0, 1) - 0.05 * np.sin(phi * 41)
        s = np.maximum(s, -l * 0.75)
        s = C.melt(s, C.limb(P, (0, 4.2, 19.5), tuple(KNOT + [0, 0, 0.6]), 3.5, 3.0), 0.9)
        s = C.melt(s, crown.near(P)[0], 0.16)
        return C.melt(s, bun.near(P)[0], 0.16)

    def paint(Q, N, b):
        dc, kc = crown.near(Q)
        db, kb = bun.near(Q)
        phi, far = comb(Q)
        l = line(Q)
        on_c, on_b = (dc < 0.22) & (dc < db), (db < 0.22) & (db <= dc)
        fc, fb = crown.strands(Q, kc)[0], bun.strands(Q, kb)[0]
        flat = 0.55 * np.sin(phi * 41) + 0.45 * np.sin(phi * 97 + 1.3)
        fine = np.where(on_c, fc, np.where(on_b, fb, flat))
        sheen = np.clip(N @ np.array([0.10, -0.42, 0.90]), 0, 1) ** 5
        ring = np.exp(-((far - 8.6) / 1.5) ** 2) * ~(on_c | on_b) * 0.8                    # the band of light across combed hair
        c = mix(np.repeat(HAIR[None], len(Q), 0), HAIR_LIGHT, np.clip((0.48 * sheen + 0.42 * ring) * (0.55 + 0.45 * fine) + b * 0.05, 0, 0.9))
        c = mix(c, WINE_DARK, np.clip(0.25 * fine, 0, 1) * 0.35)                               # a red light in the black
        c = c * (1 - 0.70 * np.clip(-b * 0.32, 0, 1))[:, None]
        soft = step(0.9, 0.1, l + 0.35 * np.sin(phi * 97)) * ~(on_c | on_b)
        c = mix(c, SKIN * 0.55, soft * 0.45)                                                # it starts thin at the skin
        hairs = lambda W: 0.045 * np.where(on_c, crown.strands(W, kc)[0], np.where(on_b, bun.strands(W, kb)[0], 0.55 * np.sin(comb(W)[0] * 41) + 0.45 * np.sin(comb(W)[0] * 97 + 1.3)))
        return dict(col=c, rough=0.40 + 0.08 * fine, metal=0.0, relief=hairs)
    keep = lambda m: skull(m.astype(np.float32)) > 0.02
    out = [S.clay_part('hair', fld, (-9.8, -10.5, 3.8), (9.8, 11.5, 28.4), 0.23, paint, 'head', (4900, 1000), keep_if=keep, scale=HU, at=HEAD_AT, smart=64, density=1.25)]
    for s in (1, -1):
        far = s < 0
        out.append(G.lock(VESSA, 'lock_a' + 'LR'[far], [(4.6 * s, -4.4, 18.2), (6.3 * s, -5.0, 15.8), (7.2 * s, -4.9, 12.0), (6.9 * s, -5.3, 8.0), (6.1 * s, -6.0, 4.4), (6.5 * s, -5.4, 0.8), (5.7 * s, -5.8, -2.6 + 1.2 * far)], 0.52, HAIR_LIGHT, th=0.5, seed=1 + far, sheen_at=0.30, density=1.0))
        out.append(G.lock(VESSA, 'lock_b' + 'LR'[far], [(5.6 * s, -2.8, 17.0), (7.2 * s, -3.0, 13.4), (7.6 * s, -3.4, 9.6), (7.0 * s, -4.0, 6.2), (7.5 * s, -3.3, 3.2)], 0.36, HAIR_LIGHT, th=0.5, lods=((6, 7), (4, 3)), seed=4 + far, sheen_at=0.34, density=0.9))

    pins = (((-6.6, 3.4, 26.6), (5.2, 7.0, 22.4)), ((-4.9, 9.6, 27.4), (3.8, 2.0, 22.2)), ((6.4, 3.0, 27.2), (-5.2, 8.2, 22.6)))

    def pin(P):
        s = np.full(len(P), 9.0, np.float32)
        for a, e in pins:
            a = np.array(a)
            d = (a - np.array(e)) / np.linalg.norm(a - np.array(e))
            s = np.minimum(s, C.limb(P, a, e, 0.22, 0.10))
            s = np.minimum(s, C.ball(P, a, 0.62))
            s = np.minimum(s, C.ball(P, a + d * 0.95, 0.36))
            s = np.minimum(s, C.ball(P, a - d * 0.85, 0.34))
        M = C.mirror(P)                                                        # at the ears: a steel needle hung by its eye, a red bead under it
        e = np.array([7.75, 0.4, 7.7])
        s = np.minimum(s, np.sqrt((np.hypot((M[:, 1] - e[1]) * 1.5, M[:, 2] - e[2]) - 0.42) ** 2 + (M[:, 0] - e[0]) ** 2) - 0.15)
        s = np.minimum(s, C.limb(M, e - [0, 0, 0.5], e - [0, 0, 4.2], 0.17, 0.05))
        return s

    def pp(Q, N, b):
        head_ = np.min([np.linalg.norm(Q - np.array(a), axis=1) for a, _ in pins], axis=0) < 1.5
        m, r = G.metal(Q * HU, b, 0.05, 24, STEEL, STEEL_DARK)
        c = np.where(head_[:, None], BONE * (1 - 0.3 * np.clip(-b * 0.2, 0, 1))[:, None], m)
        return dict(col=c, rough=np.where(head_, 0.28, r), metal=np.where(head_, 0.0, 0.95))
    out.append(S.clay_part('pins', pin, (-9.2, -0.8, 3.0), (9.2, 11.4, 29.2), 0.20, pp, 'head', (560, 150), scale=HU, at=HEAD_AT, density=1.0))
    # Drops of her own thread, set like stones: they shine by themselves. One at each ear, nine along the crown.
    stones = [(np.array([sx * 7.75, 0.4, 6.35]), 0.46, 0.60) for sx in (1, -1)]
    third = len(crown.at) // 3
    for k in range(9):
        i = int((0.14 + 0.72 * k / 8) * (third - 1))
        mid = (crown.at[i] + crown.at[i + third] + crown.at[i + 2 * third]) / 3
        size = 0.44 - 0.045 * abs(k - 4)
        stones.append((mid + crown.lift[i] * 1.02, size, size))
    for n, (c, w, h_) in enumerate(stones):
        out.append(gem(f'gem_{n}', np.array(HEAD_AT) + c * HU, w * HU, h_ * HU, 'head'))
    return out


def gem(name, c, w, h, weights, long=1.0):
    """A cut stone of light: eight sides, a point above and a longer one below."""
    def surf(u, v, fine):
        a = u * 2 * math.pi
        z = np.interp(v, [0, 0.42, 0.58, 1], [h, 0.18 * h, -0.10 * h, -h * long])
        q = np.interp(v, [0, 0.42, 0.58, 1], [0.02 * w, w, w, 0.02 * w])
        return np.asarray(c) + np.stack([np.sin(a) * q, np.cos(a) * q, z], 1)
    return S.sheet(name, surf, ((6, 3), (4, 2)), (0.01, 0.01), None, weights, closed=None, slot=1)


# ------------------------------------------------------------------ cloth
def damask(s, t, a=0.112, b=0.176):
    """The gown's weave: long pointed arches drawn by two crossing threads, a rose on its stem in each. 0..1, the same in relief and in color."""
    w = lambda k, o: ((k / o + 0.5) % 1 - 0.5) * o
    out = np.zeros(len(s))
    for k in (0, 1):
        for sign in (1, -1):
            mid = sign * a * 0.25 * (np.cos(2 * math.pi * t / b) + 0.16 * np.cos(6 * math.pi * t / b))
            d = np.abs(w(s - mid - k * a / 2, a))
            out = np.maximum(out, step(0.0034, 0.0020, d) + 0.75 * step(0.0012, 0.0005, np.abs(d - 0.0058)))
    for ds, dt in ((0, 0), (a / 2, b / 2)):
        x, y = w(s - ds - a / 4, a), w(t - dt - b / 4, b)
        q, th = np.hypot(x, y + 0.012), np.arctan2(x, -(y + 0.012))
        rose = np.zeros(len(s))
        for rad, n, o in ((0.0215, 6, 0.0), (0.0145, 5, 0.5), (0.0075, 4, 0.2)):                        # three rings of petals
            rose = np.maximum(rose * step(rad * 0.94, rad * 1.02, q) * 1.0, step(0.001, -0.001, q - rad * (0.86 + 0.14 * np.abs(np.cos(n * th / 2 + o)))) * step(rad - 0.0060, rad - 0.0045, q))
        rose = np.maximum(rose, step(0.0030, 0.0022, q))
        stem = step(0.0018, 0.0009, np.abs(x - 0.004 * np.sin(y * 90))) * (y > 0.008) * (y < 0.050)
        leaf = np.zeros(len(s))
        for sx, yy in ((1, 0.024), (-1, 0.034)):
            u, v_ = sx * x * 0.80 - (yy - y) * 0.60, sx * x * 0.60 + (yy - y) * 0.80
            leaf = np.maximum(leaf, step(0.05, -0.05, (u / 0.0050) ** 2 + ((v_ - 0.0125) / 0.0125) ** 2 - 1) * step(0.0004, 0.0010, np.abs(u)))
        out = np.maximum(out, np.maximum(rose, np.maximum(stem, leaf)))
    return np.clip(out, 0, 1)


def vine(s, t, tall=0.27, p=0.112):
    """Thorned briar embroidered up from a hem: `t` above the hem, `s` along it. Returns stem-and-leaves, and the buds."""
    k = np.floor(s / p)
    x = s - (k + 0.5) * p
    h = tall * (0.80 + 0.20 * np.where(k % 2 == 0, 1, 0))
    amp = 0.021 * (1 - 0.75 * np.clip(t / h, 0, 1))
    c = amp * np.sin(t / 0.062 * math.pi)
    d = np.abs(x - c)
    on = (t > 0) & (t < h)
    out = step(0.0024, 0.0012, d - 0.0008 * (1 - t / h)) * on
    for i in range(7):
        y = 0.022 + i * 0.031
        side = 1 if i % 2 else -1
        size = 1 - 0.09 * i
        cx = (0.021 * (1 - 0.75 * y / tall)) * math.sin(y / 0.062 * math.pi)
        X, Y = (x - cx) * side, t - y
        u, v_ = X * 0.86 - Y * 0.50, X * 0.50 + Y * 0.86                         # a leaf that leans away from the stem
        u, v_ = v_, u
        leaf = step(0.08, -0.08, (u / (0.0084 * size)) ** 2 * (1 + 0.6 * np.cos(np.clip(v_ / 0.024, 0, 1) * math.pi) * 0.4) + ((v_ - 0.0185 * size) / (0.0180 * size)) ** 2 - 1)
        out = np.maximum(out, leaf * step(0.0004, 0.0011, np.abs(u)) * (y < h - 0.02))
        thorn = step(0.0, -0.0010, np.abs(Y - 0.012) - 0.0032 + (-X) * 0.42) * (X < 0) * (X > -0.0085)
        out = np.maximum(out, thorn * (y < h - 0.02))
    cx = 0.021 * 0.25 * np.sin(h / 0.062 * math.pi)
    q = np.hypot((x - cx) * 1.25, t - h - 0.004)
    th = np.arctan2(x - cx, t - h - 0.004)
    bud = step(0.0135, 0.0125, q + 0.0016 * np.cos(5 * th)) * (1 - 0.75 * step(0.0011, 0.0005, np.abs((q + 0.0022 * np.sin(th * 2)) % 0.0046 - 0.0023)))
    return np.clip(out, 0, 1), np.clip(bud, 0, 1)


def lace(s, e, deep=0.030, p=0.026):
    """Needle lace along an edge: `e` in from it. Returns where there is thread (1) and holes (0)."""
    x = (s / p) % 1 - 0.5
    y = e / deep
    q = np.hypot(x * p, e - deep * 0.42)
    th = np.arctan2(x * p, e - deep * 0.42)
    flower = step(0.0004, -0.0004, np.abs(q - 0.0065 - 0.0014 * np.cos(6 * th)) - 0.0013) + step(0.0028, 0.0020, q)
    net = step(0.0010, 0.0005, np.minimum(np.abs(((s + e) / 0.0062) % 1 - 0.5), np.abs(((s - e) / 0.0062) % 1 - 0.5)) * 0.0062)
    rim = step(0.0030, 0.0022, np.abs(e - 0.0025)) + step(0.94, 0.98, y)
    return np.clip(np.maximum(np.maximum(flower, net * (q > 0.010)), rim), 0, 1)


def brocade(s, t, P, h, seed, base=WINE):
    """Two threads of one color: the ground dull, the figure bright."""
    d = damask(s, t)
    c = S.cloth(base, P, h, wear=0.35, dirt=0.35, seed=seed)
    return mix(c * 0.72, WINE_LIGHT if base is WINE else mix(base, BONE, 0.35), d * 0.50), 0.80 - 0.36 * d


def torso(J):
    """Neck, collarbones and shoulders above the gown."""
    def fld(P):
        M = C.mirror(P)
        s = C.ball(M, (0, 0.002, 1.410), (0.130, 0.084, 0.126))
        s = C.melt(s, C.limb(M, (0.050, 0.010, 1.485), (0.158, 0.004, 1.478), 0.046, 0.044), 0.05)
        s = C.melt(s, C.limb(M, (0.010, 0.018, 1.560), (0.118, 0.014, 1.500), 0.026, 0.030), 0.040)
        s = C.melt(s, C.limb(M, (0, 0.010, 1.47), (0, 0.000, 1.62), 0.0390, 0.0305), 0.030)
        s = C.melt(s, C.chain(M, ((0.014, -0.060, 1.492), (0.060, -0.054, 1.500), (0.128, -0.026, 1.512)), (0.0050, 0.0045, 0.0060), 0.004), 0.026)
        s = C.press(s, M, (0.072, -0.046, 1.522), (0.044, 0.022, 0.016), 0.004)
        s = C.press(s, M, (0, -0.052, 1.505), (0.018, 0.020, 0.018), 0.0035)
        return s

    def paint(Q, N, b):
        c = np.repeat(SKIN[None], len(Q), 0) * (1 + 0.08 * rough_noise(Q, 30, 31))[:, None]
        c = mix(c, rgb(0xb08a90), np.clip(N @ np.array([0, -0.4, 0.9]), 0, 1) ** 2 * 0.16)
        c = c * (1 - 0.4 * np.clip(-b * 0.010, 0, 1))[:, None]
        return dict(col=c, rough=0.58, metal=0.0)
    p = S.clay_part('torso', fld, (-0.235, -0.105, 1.340), (0.235, 0.105, 1.625), 0.0062, paint, [('chest', 1.0), ('neck', 1.0), ('clavicle_L', 0.8), ('clavicle_R', 0.8), ('upperarm_L', 0.8), ('upperarm_R', 0.8)],
                    (1200, 380), keep_if=lambda m: (m[:, 2] > 1.372) & (m[:, 2] < 1.590), smart=70, density=0.7)

    def ring(u, v, fine):                                                     # a ribbon at the throat, closed with one red stitch
        a, b = u * 2 * math.pi, v * 2 * math.pi
        o = np.stack([np.sin(a), np.cos(a), 0 * a], 1)
        cc = np.stack([np.sin(a) * 0.0400, np.cos(a) * 0.0400 + 0.0035, 1.588 + 0.010 * np.cos(a)], 1)
        return cc + o * (np.cos(b) * 0.0032)[:, None] + np.array([0, 0, 1.0]) * (np.sin(b) * 0.0125)[:, None]
    ring.out = -1.0

    def pr(u, v, P, n, h):
        c = S.cloth(BLACK, P, h, seed=33)
        x = np.stack([P[:, 0], P[:, 2] - 1.578], 1)
        st = (np.abs(np.abs(x[:, 0]) - np.abs(x[:, 1])) < 0.0016) * (np.abs(x[:, 0]) < 0.007) * (P[:, 1] < 0)
        edge = step(0.70, 0.85, np.abs(np.sin(v * 2 * math.pi)))
        c = mix(c, BONE * 0.9, edge * step(0.2, 0.5, np.abs(np.sin(u * math.pi * 44))))
        return dict(col=mix(c, CRIMSON, st * 1.0), rough=0.8, metal=0.0)
    return [p, S.sheet('ribbon', ring, ((24, 6), (12, 4)), (0.27, 0.05), pr, [('neck', 1.0), ('chest', 0.3)], closed=None, density=1.4)]


BODY = [(1.478, 0.140, 0.082, 0.006), (1.44, 0.140, 0.094, 0.002), (1.385, 0.137, 0.106, -0.006), (1.32, 0.128, 0.104, -0.006), (1.24, 0.111, 0.090, 0.0), (1.16, 0.102, 0.081, 0.004), (1.10, 0.110, 0.089, 0.004),
        (1.040, 0.131, 0.106, 0.005)]


def bodice():
    """Boned in twelve channels; the front is closed with crossed red stitches; a pale binding runs round the neckline."""
    CG, CT = 0.76, 0.45
    b0 = G.ring_base(BODY)

    def base(u, v):
        P = b0(u, v)
        f = np.minimum(np.abs(u - 0.5), 0.5)                                  # 0 at the middle of the front
        dip = 0.052 * np.exp(-(f / 0.055) ** 2) - 0.022 * np.exp(-((f - 0.095) / 0.05) ** 2) - 0.022 * step(0.20, 0.27, f) * step(0.36, 0.29, f) + 0.012 * step(0.38, 0.5, f)
        P[:, 2] -= dip * step(0.42, 0.0, v)
        bust = np.exp(-((f - 0.082) / 0.052) ** 2) * np.exp(-((P[:, 2] - 1.385) / 0.040) ** 2)
        P[:, 1] -= 0.013 * bust
        P[:, 2] -= 0.045 * step(0.80, 1.0, v) * np.exp(-(f / 0.06) ** 2)          # a point over the belly
        return P
    X = [(0.355 + 0.062 * i) for i in range(6)]

    def height(u, v, fine):
        s, t = u * CG, v * CT
        f = np.abs(u - 0.5)
        h = 0.0024 * np.maximum(0, np.cos(u * 2 * math.pi * 14)) ** 6 * step(0.02, 0.10, v)
        h += 0.0050 * step(0.030, 0.022, t) - 0.006 * step(0.006, 0.0, t)
        h -= 0.0050 * step(0.006, 0.0, f * CG)
        for z in X:
            y = t - z * 0.62 + 0.14
            on = (np.abs(np.abs(u - 0.5) * CG - np.abs(y)) < 0.0024) * (np.abs(y) < 0.013)
            h += 0.0034 * on
        if fine:
            h += 0.0009 * damask(s, t) - 0.0004 * noise(np.stack([s, t, 0 * s], 1), 900, 5)
        return h

    def paint(u, v, P, n, h):
        s, t = u * CG, v * CT
        f = np.abs(u - 0.5)
        c, r = brocade(s, t, P, h, 41)
        side = step(0.115, 0.125, f) * step(0.235, 0.225, f)
        c = mix(c, S.cloth(BLACK, P, h, seed=42), side * 0.92)                  # black panels at the sides draw the waist in
        stem, bud = vine((f - 0.175) * CG + 0.056, CT - 0.02 - t, tall=0.36, p=0.112)       # with a briar climbing each
        on = side * (np.abs(f - 0.175) < 0.048)
        c = mix(c, SILVER * (0.80 + 0.20 * np.sin((s + t) * 1900))[:, None], stem * on * 0.96)
        c = mix(c, CRIMSON * 0.8, bud * on)
        r = r * (1 - side) + 0.85 * side
        ridge = np.maximum(0, np.cos(u * 2 * math.pi * 14)) ** 6
        c = c * (1 - 0.35 * step(0.55, 0.15, ridge) * step(0.02, 0.15, ridge))[:, None]
        bind = step(0.030, 0.026, t)
        c = mix(c, S.cloth(BONE, P, h, seed=43), bind)
        c = c * (1 - 0.6 * step(0.005, 0.0, f * CG) * (1 - bind))[:, None]
        for z in X:
            y = t - z * 0.62 + 0.14
            on = (np.abs(f * CG - np.abs(y)) < 0.0021) * (np.abs(y) < 0.013)
            c = mix(c, CRIMSON, on * 1.0)
        return dict(col=c, rough=np.where(bind > 0.5, 0.8, np.where(stem * on > 0.5, 0.34, r)), metal=0.75 * (stem * on > 0.5))
    p = S.sheet('bodice', S.drape(base, height, 1.0), ((34, 17), (18, 8)), (CG * 0.9, CT), paint, [('chest', 1.0), ('spine', 1.0), ('hips', 0.7), ('clavicle_L', 0.3), ('clavicle_R', 0.3)], closed=True, density=1.35)
    return [p]


SKIRT_W = [('hips', 0.5), ('spine', 0.4), ('skirt_F', 1.0), ('skirt_L', 1.0), ('skirt_B', 1.0), ('skirt_R', 1.0)]


def skirt():
    """Panels cut to the hips and flared to the floor, the split over the left leg faced with pale silk."""
    rows = [(1.075, 0.106, 0.086, 0.004), (1.0, 0.142, 0.112, 0.006), (0.915, 0.168, 0.130, 0.008), (0.8, 0.180, 0.142, 0.010), (0.64, 0.192, 0.158, 0.012), (0.46, 0.208, 0.172, 0.014), (0.28, 0.230, 0.190, 0.016), (0.135, 0.256, 0.212, 0.018)]
    CG, CT = 1.35, 0.96
    turn = math.radians(24)
    R = S.rail(rows)
    gap = lambda v: 0.004 + math.radians(13) * step(0.46, 1.0, v)

    def ang(u, v):
        g = gap(v)
        return math.pi - turn + g + u * (2 * math.pi - 2 * g)

    def base(u, v):
        q = R(v)
        a = ang(u, v)
        low = step(0.30, 1.0, v)
        w = 1 + low * (0.060 * np.sin(a * 9 + 0.6) + 0.028 * np.sin(a * 17 + 1.9))
        P = np.stack([np.sin(a) * q[:, 1] * w, np.cos(a) * q[:, 2] * w + q[:, 3], q[:, 0]], 1)
        back = (1 + np.cos(a)) * 0.5
        P[:, 2] -= step(0.80, 1.0, v) * (0.038 * back ** 2)
        return P

    def height(u, v, fine):
        s, t = u * CG, v * CT
        e = np.minimum(np.minimum(u, 1 - u) * CG, (1 - v) * CT)
        top = step(0.40, 0.60, v) * 0 + 1
        h = -0.007 * step(0.008, 0.0, (1 - v) * CT) ** 2 + 0.0040 * step(0.060, 0.052, (1 - v) * CT)
        h -= 0.0020 * step(0.004, 0.0, np.abs((u * 8) % 1 - 0.5) * CG / 8) * top
        if fine:
            k = np.max(vine(s, (1 - v) * CT - 0.064), axis=0)
            h += 0.0009 * damask(s, t) * (1 - k) + 0.0016 * k
        return h

    def paint(u, v, P, n, h):
        s, t = u * CG, v * CT
        c, r = brocade(s, t, P, h, 51)
        a = ang(u, v)
        low = step(0.30, 1.0, v)
        fold = low * (0.75 * np.sin(a * 9 + 0.6) + 0.35 * np.sin(a * 17 + 1.9))
        c = c * (1 + 0.22 * fold)[:, None]
        c = c * (1 - 0.40 * step(0.005, 0.0, np.abs((u * 8) % 1 - 0.5) * CG / 8))[:, None]
        hem = (1 - v) * CT
        band = step(0.060, 0.056, hem)
        z = np.abs(((s / 0.034) % 1) - 0.5) * 2
        thorn = step(0.05, -0.05, np.abs(hem - 0.030) / 0.022 - z)
        stem, bud = vine(s, hem - 0.064)
        free = 1 - step(0.040, 0.030, np.minimum(u, 1 - u) * CG)
        c = mix(c, c * 0.62, step(0.33, 0.10, hem) * (1 - band) * 0.55)              # the cloth darkens under the embroidery
        c = mix(c, SILVER * (0.80 + 0.20 * np.sin((s + t) * 1900))[:, None], stem * free * 0.96)
        c = mix(c, CRIMSON * 0.85, bud * free)
        c = mix(c, S.cloth(BLACK, P, h, seed=53), band)
        c = mix(c, S.cloth(BONE, P, h, wear=0.3, seed=54), band * thorn * 0.95)
        edge = np.minimum(u, 1 - u) * CG
        slit = step(0.022, 0.018, edge) * step(0.44, 0.50, v)
        c = mix(c, S.cloth(BONE, P, h, wear=0.3, seed=55), slit)
        run = (np.abs(edge - 0.010) < 0.0016) * ((t * 60) % 1 < 0.55) * (v > 0.47)
        c = mix(c, CRIMSON, run * 1.0)
        c = c * (1 - 0.35 * step(0.90, 1.0, v) * np.clip(0.4 + rough_noise(P, 14, 56), 0, 1))[:, None]
        return dict(col=c, rough=np.where(np.maximum(band, slit) > 0.5, 0.82, np.where(stem * free > 0.5, 0.34, r)), metal=0.75 * (stem * free > 0.5) * (band < 0.5))
    surf = S.drape(base, height, 1.0)
    outer = S.sheet('skirt', surf, ((60, 22), (32, 10)), (CG * 0.95, CT), paint, SKIRT_W, density=0.95)

    def silk(u, v, P, n, h):
        return dict(col=S.cloth(WINE_DARK, P, h, seed=57) * (0.55 + 0.5 * v)[:, None], rough=0.55, metal=0.0)
    return [outer, G.lined(surf, 'skirt_in', 0.42, 0.010, ((36, 6), (22, 4)), (1.2, 0.5), silk, SKIRT_W, 0.012, density=0.35)]


def overskirt():
    """A second, darker skirt cut away in front, its points hanging at the hips, edged with needle lace."""
    rows = [(1.090, 0.112, 0.091, 0.004), (1.045, 0.137, 0.111, 0.005), (0.985, 0.160, 0.128, 0.007), (0.90, 0.186, 0.147, 0.010), (0.80, 0.204, 0.166, 0.012), (0.70, 0.219, 0.184, 0.014)]
    CG, CT = 0.98, 0.40
    R = S.rail(rows)

    def ang(u, v):
        half = np.radians(150 - 34 * v ** 1.5)                               # 0 at the back; it draws away from the front as it falls
        return (u * 2 - 1) * half

    def base(u, v):
        f = np.abs(u * 2 - 1)
        long = 0.60 + 0.40 * np.exp(-((f - 0.74) / 0.17) ** 2) - 0.16 * step(0.35, 0.0, f)       # a point over each hip
        w = v * long
        q = R(w)
        a = ang(u, v)
        k = 1 + 0.050 * step(0.15, 0.9, v) * np.sin(a * 11 + 0.4)
        return np.stack([np.sin(a) * q[:, 1] * k, np.cos(a) * q[:, 2] * k + q[:, 3], q[:, 0]], 1)

    def edge(u, v):
        return np.minimum(np.minimum(u, 1 - u) * CG, (1 - v) * CT * 0.75)

    def height(u, v, fine):
        e = edge(u, v)
        h = -0.003 * step(0.004, 0, e)
        if fine:
            h = h + np.where(e < 0.042, 0.0016 * lace(u * CG, e, 0.042, 0.032) - 0.0012, 0.0012 * damask(u * CG, v * CT))
        return h

    def paint(u, v, P, n, h):
        s, t, e = u * CG, v * CT, edge(u, v)
        c, r = brocade(s, t, P, h, 111, BLACK)
        fold = step(0.15, 0.9, v) * np.sin(ang(u, v) * 11 + 0.4)
        c = c * (1 + 0.28 * fold)[:, None]
        k = lace(s, e, 0.042, 0.032)
        on = step(0.043, 0.041, e)
        c = mix(c, mix(np.repeat(WINE_DARK[None] * 0.7, len(u), 0), S.cloth(BONE, P, h, wear=0.2, seed=112), k), on)
        c = mix(c, CRIMSON, (np.abs(e - 0.0475) < 0.0016) * (((s + t) * 95) % 1 < 0.55) * 1.0)
        return dict(col=c, rough=np.where(on > 0.5, 0.85, r), metal=0.0)
    surf = S.drape(base, height, 1.0)
    dark = lambda u, v, P, n, h: dict(col=S.cloth(WINE_DARK, P, h, seed=113) * 0.8, rough=0.7, metal=0.0)
    return [S.sheet('over', surf, ((44, 9), (22, 5)), (CG, CT), paint, SKIRT_W, density=1.15), G.lined(surf, 'over_in', 0.55, 0.005, ((26, 3), (14, 2)), (0.9, 0.2), dark, SKIRT_W, 0.012, density=0.25)]


def jewels(J):
    """What she carries as a trade: a brooch with a drop of blood in it, and at the hip a chatelaine with scissors, a reel and a cushion of pins."""
    out = []
    o = np.array([0, -0.0985, 1.391])

    def brooch(P):
        Q = P - o.astype(np.float32)
        s = np.sqrt((np.hypot(Q[:, 0] * 1.15, Q[:, 2]) - 0.0165) ** 2 + (Q[:, 1] * 0.9) ** 2) - 0.0042
        s = np.minimum(s, C.ball(Q, (0, -0.002, 0), (0.0125, 0.0075, 0.0145)))
        for k in range(8):
            a = k * math.pi / 4 + math.pi / 8
            s = C.melt(s, C.limb(Q, (math.sin(a) * 0.017, 0, math.cos(a) * 0.019), (math.sin(a) * 0.027, 0.003, math.cos(a) * 0.030), 0.0030, 0.0009), 0.002)
        s = np.minimum(s, C.limb(Q, (-0.037, 0.0035, 0.020), (0.037, 0.0035, -0.020), 0.0017, 0.0008))
        return np.minimum(s, C.ball(Q, (0, -0.001, -0.0390), (0.0050, 0.0050, 0.0085)))

    def stone(Q, N, b):
        q = Q - o
        red = (np.hypot(q[:, 0] * 1.15, q[:, 2]) < 0.0126) | (q[:, 2] < -0.0315)
        m, r = G.metal(Q, b, 0.0007, 121, STEEL, STEEL_DARK)
        glow = np.exp(-((q[:, 0] / 0.006) ** 2 + ((q[:, 2] + 0.004) / 0.006) ** 2))
        return dict(col=np.where(red[:, None], mix(np.repeat(CRIMSON[None] * 0.45, len(Q), 0), CRIMSON, glow), m), rough=np.where(red, 0.10, r), metal=np.where(red, 0.0, 0.95))
    out += [gem('gem_heart', o + [0, -0.0085, -0.001], 0.0095, 0.0120, 'chest'), gem('gem_drop', o + [0, -0.003, -0.036], 0.0058, 0.0070, 'chest', 1.7), gem('gem_throat', np.array([0, -0.0420, 1.556]), 0.0050, 0.0058, 'neck', 1.8)]
    out.append(S.clay_part('brooch', brooch, o - [0.040, 0.014, 0.050], o + [0.040, 0.010, 0.036], 0.0017, stone, 'chest', (460, 90), density=1.6))

    # The chatelaine. `u` out of the hip, `r` along it.
    a = math.radians(42)
    u, r_ = np.array([-math.sin(a), -math.cos(a), 0]), np.array([-math.cos(a), math.sin(a), 0])
    top = np.array([-math.sin(a) * 0.146, -math.cos(a) * 0.119 + 0.006, 1.006])
    R = np.stack([r_, u, np.array([0, 0, 1.0])], 1)                           # local: x along the hip, y outward, z up
    slope = lambda z: 0.012 + np.interp(-z, [0, 0.10, 0.25], [0, 0.026, 0.048])

    def local(P):
        L = (P - top) @ R
        return np.stack([L[:, 0], L[:, 1] - slope(L[:, 2]), L[:, 2]], 1).astype(np.float32)
    ends = ((-0.030, -0.070), (0.002, -0.105), (0.033, -0.058))

    def links(Q, x0, x1, z1):
        n = int(-z1 / 0.0105)
        s = np.full(len(Q), 9.0, np.float32)
        for i in range(n):
            t = (i + 0.5) / n
            c = np.array([x0 + (x1 - x0) * t, 0, z1 * t])
            q = Q - c.astype(np.float32)
            p_, w = (q[:, 0], q[:, 1]) if i % 2 else (q[:, 1], q[:, 0])
            s = np.minimum(s, np.sqrt((np.hypot(p_, q[:, 2] * 0.62) - 0.0036) ** 2 + w ** 2) - 0.0015)
        return s

    def chat(P):
        Q = local(P)
        s = np.maximum(C.ball(Q, (0, 0, 0.002), (0.0235, 0.0075, 0.0165)), -9)                 # the plate, cut like a thistle leaf
        s = C.melt(s, np.sqrt((np.hypot(Q[:, 0] * 0.72, Q[:, 2] - 0.002) - 0.0155) ** 2 + Q[:, 1] ** 2) - 0.0026, 0.002)
        for (x, z), x0 in zip(ends, (-0.015, 0.0, 0.015)):
            s = np.minimum(s, links(Q - np.array([0, 0, -0.010], np.float32), x0, x, z + 0.010))
        x, z = ends[0]                                                         # scissors, their points down
        q = Q - np.array([x, 0, z - 0.012], np.float32)
        for k in (1, -1):
            s = np.minimum(s, np.sqrt((np.hypot(q[:, 0] - 0.0085 * k, (q[:, 2]) * 0.85) - 0.0072) ** 2 + (q[:, 1] - 0.001 * k) ** 2) - 0.0021)
            s = np.minimum(s, C.limb(q, (0.0065 * k, 0.001 * k, -0.007), (-0.0035 * k, 0.001 * k, -0.058), 0.0030, 0.0009))
        s = np.minimum(s, C.ball(q, (0, 0, -0.026), (0.0036, 0.0045, 0.0036)))
        x, z = ends[1]                                                         # a reel of red thread
        q = Q - np.array([x, 0, z - 0.020], np.float32)
        rad = np.hypot(q[:, 0], q[:, 1])
        s = np.minimum(s, np.maximum(rad - 0.0100 - 0.0006 * np.sin(q[:, 2] * 1900), np.abs(q[:, 2]) - 0.0145))
        s = np.minimum(s, np.maximum(rad - 0.0135, np.abs(np.abs(q[:, 2]) - 0.0160) - 0.0022))
        x, z = ends[2]                                                         # a pincushion shaped like a heart
        q = Q - np.array([x, 0, z - 0.020], np.float32)
        s = np.minimum(s, C.melt(C.limb(q, (0.006, 0, 0.004), (0, 0, -0.012), 0.0095, 0.0040), C.limb(q, (-0.006, 0, 0.004), (0, 0, -0.012), 0.0095, 0.0040), 0.002))
        for i in range(5):
            an = -0.9 + i * 0.45
            t = np.array([math.sin(an) * 0.024, 0.004 * (i % 2), math.cos(an) * 0.017 + 0.008])
            s = np.minimum(s, C.ball(q, t, 0.0022))
            s = np.minimum(s, C.limb(q, t, t * 0.4, 0.0008, 0.0008))
        return s

    def trade(Q, N, b):
        L = local(Q)
        m, r = G.metal(Q, b, 0.0006, 124, STEEL, STEEL_DARK)
        x, z = ends[1]
        reel = (np.abs(L[:, 0] - x) < 0.0148) & (L[:, 2] < z - 0.0005) & (L[:, 2] > z - 0.040)
        thread_ = reel & (np.abs(L[:, 2] - z + 0.020) < 0.0136)
        x, z = ends[2]
        heart = (np.hypot(L[:, 0] - x, L[:, 2] - z + 0.020) < 0.0185) & (L[:, 2] < z - 0.0055)
        wood = np.repeat(BONE[None] * 0.85, len(Q), 0)
        c = np.where(reel[:, None], np.where(thread_[:, None], CRIMSON * (0.7 + 0.3 * np.sin(L[:, 2] * 1900))[:, None], wood), m)
        c = np.where(heart[:, None], S.cloth(WINE, Q, b * 0, seed=126), c)
        return dict(col=c, rough=np.where(reel | heart, 0.7, r), metal=np.where(reel | heart, 0.0, 0.95))
    pts = [top + R @ np.array([x, slope(np.array(z)) + d, z]) for x in (-0.050, 0.055) for z in (0.022, -0.150) for d in (-0.012, 0.016)]
    lo, hi = np.min(pts, 0), np.max(pts, 0)
    out.append(S.clay_part('chatelaine', chat, lo, hi, 0.0019, trade, [('hips', 0.6), ('skirt_F', 1.0), ('skirt_R', 1.0)], (1500, 260), density=1.3))
    return out


def train():
    """Out of the back seam, over the skirt and along the floor: plain silk down the middle, brocade borders."""
    path = np.array([(0, 0.128, 1.02), (0, 0.166, 0.80), (0, 0.206, 0.50), (0, 0.252, 0.14), (0, 0.318, 0.050), (0, 0.42, 0.034), (0, 0.55, 0.032), (0, 0.68, 0.032), (0, 0.745, 0.032)], float)
    wid = [0.085, 0.135, 0.172, 0.195, 0.205, 0.190, 0.160, 0.105, 0.030]
    R = S.rail([tuple(p) + (w,) for p, w in zip(path, wid)])
    W0, L0 = 0.36, 1.72

    def base(u, v):
        q = R(v)
        x = (u - 0.5) * 2
        up = np.clip((q[:, 2] - 0.10) / 0.92, 0, 1)
        P = np.stack([x * q[:, 3], q[:, 1] + 0.05 * (1 - x * x) * up, q[:, 2]], 1)
        fold = 0.011 * (np.sin(x * 7.5 + 0.7 + 1.2 * np.sin(v * 5)) + 1) * step(0.05, 0.25, v) * step(1.0, 0.88, v) * step(1.0, 0.82, np.abs(x))
        P[:, 1] += fold * up
        P[:, 2] += fold * (1 - up) * 1.1
        return P

    def height(u, v, fine):
        s, t = u * W0, v * L0
        e = np.minimum(u, 1 - u) * W0
        return -0.0015 * step(0.006, 0, e) + (0.0009 * damask(s, t) * step(0.062, 0.058, e) if fine else 0)

    def paint(u, v, P, n, h):
        s, t = u * W0, v * L0
        x = (u - 0.5) * 2
        e = np.minimum(np.minimum(u, 1 - u) * W0, (1 - v) * L0)
        fold = np.sin(x * 7.5 + 0.7 + 1.2 * np.sin(v * 5))
        silk = S.cloth(WINE * 0.92, P, h, wear=0.2, dirt=0.3, seed=61) * (1 + 0.24 * fold)[:, None]
        b, r = brocade(s, t, P, h, 62)
        k = step(0.062, 0.058, e)
        c = mix(silk, b, k)
        c = mix(c, S.cloth(BLACK, P, h, seed=63), step(0.0045, 0.002, np.abs(e - 0.060)))
        c = mix(c, S.cloth(BONE, P, h, wear=0.3, seed=64), step(0.014, 0.011, e))
        floor = step(0.62, 0.95, v)
        c = mix(c, rgb(0x5a4a40), floor * np.clip(0.2 + 0.8 * rough_noise(P, 12, 65), 0, 1) * 0.45)            # what the floors left on it
        return dict(col=c, rough=0.55 * (1 - k) + r * k, metal=0.0)
    W = [('hips', 1.0), ('train_01', 1.0), ('train_02', 1.0), ('train_03', 1.0)]
    surf = S.drape(base, height, 1.0)
    top = S.sheet('train', surf, ((12, 26), (7, 13)), (W0, L0), paint, W, adjacent=True, density=0.85)

    def under(u, v, fine):
        P = surf(u, v, False)
        return P - np.array([0, 0.007, 0.007])

    def dark(u, v, P, n, h):
        return dict(col=S.cloth(WINE_DARK, P, h, seed=66), rough=0.7, metal=0.0)
    return [top, S.flip(S.sheet('train_in', under, ((6, 14), (4, 8)), (0.3, 1.4), dark, W, adjacent=True, density=0.25))]


def collar():
    """A fan of bone-white linen, pleated and stiffened with cane, that opens behind the head like a hand of cards."""
    rows = [(1.470, 0.150, 0.092, 0.014), (1.515, 0.128, 0.090, 0.020), (1.58, 0.116, 0.096, 0.030), (1.65, 0.136, 0.114, 0.040), (1.72, 0.170, 0.138, 0.052), (1.80, 0.212, 0.164, 0.066)]
    b0 = G.open_base(rows, lambda v: np.radians(74 - 8 * v))
    N, CG, CT = 13, 0.62, 0.36

    def base(u, v):
        P = b0(u, v)
        f = np.abs(u * 2 - 1)                                                 # 0 at the nape, 1 at the two front edges
        k = np.abs(((u * N) % 1) - 0.5) * 2                                   # 0 on a cane, 1 between two
        P[:, 2] += v ** 2 * (0.055 * (1 - f) ** 0.8 - 0.030 * f ** 3) + step(0.75, 1.0, v) * 0.030 * (0.5 - k)
        q = P - np.array([0, 0.03, 0])
        q[:, 2] = 0
        q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)
        return P + q * ((0.5 - k) * 0.016 * step(0.15, 0.9, v))[:, None]

    def cane(u):
        return np.abs(((u * N) % 1) - 0.5) * CG / N

    def height(u, v, fine):
        e = np.minimum(np.minimum(u, 1 - u) * CG, (1 - v) * CT)
        h = 0.0042 * step(0.0055, 0.0018, cane(u)) * step(0.02, 0.06, v) + 0.0030 * step(0.014, 0.011, e)
        if fine:
            h -= 0.0010 * step(0.0024, 0, np.abs(e - 0.012))
        return h - 0.004 * step(0.004, 0, e)

    def paint(u, v, P, n, h):
        e = np.minimum(np.minimum(u, 1 - u) * CG, (1 - v) * CT)
        k = np.abs(((u * N) % 1) - 0.5) * 2
        c = S.cloth(BONE, P, h, wear=0.25, dirt=0.35, seed=71)
        c = c * (1 - 0.30 * step(0.5, 1.0, k) * step(0.1, 0.6, v))[:, None]
        c = mix(c, BONE_DARK, step(0.35, 0.0, v) * 0.45)
        for z in (0.045, ):
            run = (np.abs(e - z) < 0.0022) * (((u * 74 + v * 2) % 1) < 0.55) * (v > 0.25)
            c = mix(c, CRIMSON, run * 1.0)
        c = mix(c, WINE, step(0.0085, 0.0065, e) * (v > 0.1))
        return dict(col=c, rough=0.82, metal=0.0)
    W = [('chest', 1.0), ('neck', 0.5), ('collar_L', 1.2), ('collar_R', 1.2)]
    surf = S.drape(base, height, 1.0)
    out = S.flip(S.sheet('fan', surf, ((52, 8), (26, 4)), (CG, CT), paint, W, density=1.0))

    def inner(u, v, fine):
        P = surf(np.clip(u, 0.003, 0.997), np.clip(v, 0, 0.990), False)
        q = P - np.array([0, 0.03, 0])
        q[:, 2] = 0
        return P - q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9) * 0.0075

    def silk(u, v, P, n, h):
        k = np.abs(((u * N) % 1) - 0.5) * 2
        c, r = brocade(u * CG, v * CT, P, h, 72)
        c = c * (1 - 0.35 * step(0.45, 0.0, k))[:, None] * (0.45 + 0.55 * v)[:, None]
        return dict(col=mix(c, S.cloth(BONE, P, h, seed=73), step(0.955, 0.965, v)), rough=r, metal=0.0)
    return [out, S.sheet('fan_in', inner, ((52, 6), (26, 3)), (CG * 0.9, CT), silk, W, density=0.8)]


# ------------------------------------------------------------------ arms, legs
def arms(J):
    out, lacework = [], []
    for X in 'LR':
        s = 1 if X == 'L' else -1
        sh, el, wr = (np.array(J[k + '_' + X]) for k in ('shoulder', 'elbow', 'wrist'))
        d = (el - sh) / np.linalg.norm(el - sh)
        f = (wr - el) / np.linalg.norm(wr - el)
        n = np.array([J.palm_normal.x * s, J.palm_normal.y, J.palm_normal.z])
        path = [sh + [-0.030 * s, 0.004, 0.010], sh + d * 0.010 + [0, 0, 0.014], sh + d * 0.07, sh + d * 0.15, sh + d * 0.225]
        radii = [(0.050, 0.060), (0.061, 0.064), (0.055, 0.056), (0.047, 0.048), (0.047, 0.048)]
        L = float(np.linalg.norm(np.diff(np.array(path), axis=0), axis=1).sum())
        W = 0.34

        def height(u, v, fine, L=L):
            t = v * L
            gather = 0.0045 * np.sin(u * 2 * math.pi * 11) * np.exp(-((t - 0.045) / 0.035) ** 2)
            band = 0.0040 * step(L - 0.030, L - 0.025, t)
            return gather + band + 0.0050 * slash(u, t)[0] + (0.0008 * damask(u * W, t) if fine else 0)

        def slash(u, t):
            """The puff is cut in seven, and the silk under it swells through."""
            x = (((u * 7) % 1) - 0.5) * W / 7
            open_ = 0.0098 * np.clip(1 - ((t - 0.098) / 0.048) ** 2, 0, 1) ** 0.6
            return step(0.0, -0.004, np.abs(x) - open_) * (open_ > 0), step(0.0026, 0.0014, np.abs(np.abs(x) - open_ - 0.0012)) * (np.abs(t - 0.098) < 0.050)

        def paint(u, v, P, nn, h, L=L):
            c, r = brocade(u * W, v * L, P, h, 81)
            c = c * (1 + 0.20 * np.sin(u * 2 * math.pi * 11) * np.exp(-((v * L - 0.045) / 0.035) ** 2))[:, None]
            b = step(L - 0.030, L - 0.026, v * L)
            silk, seam = slash(u, v * L)
            c = mix(c, S.cloth(BONE, P, h, seed=86) * (0.86 + 0.14 * np.sin(u * 2 * math.pi * 70))[:, None], silk)
            c = mix(c, BLACK, seam * 0.9)
            return dict(col=mix(c, S.cloth(BLACK, P, h, seed=82), b), rough=r * (1 - b) + 0.8 * b, metal=0.0)
        out.append(G.tube_part('sleeve_' + X, path, radii, ((16, 9), (10, 5)), (0.32, L), paint, [('clavicle_' + X, 0.8), ('chest', 0.4), ('upperarm_' + X, 1.0)], height, hint=tuple(n), density=0.9))

        # Two falls of needle lace out of the sleeve, longer at the back of the arm.
        side = np.cross(d, n)
        side /= np.linalg.norm(side)
        front = np.cross(side, d)

        def fall(u, v, fine, sh=sh, d=d, side=side, front=front):
            a = u * 2 * math.pi
            k = np.sin(a * 9)
            lon = 0.050 + 0.026 * (0.5 - 0.5 * np.cos(a - 2.2)) + 0.004 * np.abs(np.sin(a * 9)) * v
            rad = 0.0475 + (0.034 * v ** 0.8) * (1 + 0.24 * k * v)
            return sh + d * (0.196 + lon * v)[:, None] + side * (np.sin(a) * rad)[:, None] + front * (np.cos(a) * rad)[:, None]

        def fall_in(u, v, fine, fall=fall, sh=sh, d=d):
            P = fall(u, v, fine)
            q = P - sh
            q = q - (q @ d)[:, None] * d
            return P - 0.003 * q / np.linalg.norm(q, axis=1, keepdims=True)

        fall_in.out = -1.0

        def fp(u, v, P, nn, h):
            s_, e_ = u * 0.40, (1 - v) * 0.066
            k = lace(s_, e_, 0.034, 0.0266)
            c = mix(np.repeat(BONE_DARK[None] * 0.42, len(u), 0), S.cloth(BONE, P, h, seed=87), np.where(e_ < 0.034, k, 1.0))
            c = c * (0.86 + 0.14 * np.sin(u * 2 * math.pi * 9))[:, None]
            return dict(col=mix(c, BLACK, step(0.004, 0.002, np.abs(e_ - 0.060))), rough=0.86, metal=0.0)
        LW = [('upperarm_' + X, 1.0), ('forearm_' + X, 0.5)]
        ruff = [S.sheet('lace_' + X, fall, ((27, 3), (14, 2)), (0.40, 0.066), fp, LW, closed=True, density=1.5, share='lace'),
                S.sheet('lace_in_' + X, fall_in, ((27, 2), (14, 1)), (0.38, 0.06), lambda u, v, P, nn, h: dict(col=S.cloth(BONE_DARK, P, h, seed=88) * 0.8, rough=0.9, metal=0.0), LW, closed=True, inside=True, density=0.4, share='lace_in')]
        lacework.append(ruff)

        # The glove: from above the elbow to the wrist, its edge turned down, pricked and laced along the back of the arm.
        path = [sh + d * 0.196, sh + d * 0.204, sh + d * 0.25, el, el + f * 0.07, el + f * 0.17, wr + f * 0.012]
        radii = [(0.049, 0.050), (0.053, 0.054), (0.045, 0.046), (0.0425, 0.044), (0.043, 0.042), (0.034, 0.032), (0.0285, 0.0255)]
        L2 = float(np.linalg.norm(np.diff(np.array(path), axis=0), axis=1).sum())
        W2 = 0.26
        e = float(np.linalg.norm(sh + d * 0.196 - el))
        F = S.Folds()
        for i, (u, dv, l, h) in enumerate(((0.0, -0.030, .10, .006), (0.02, 0.0, .11, .007), (0.0, 0.028, .10, .006), (0.5, -0.02, .08, .004), (0.05, L2 - e - 0.050, .09, .005), (0.5, L2 - e - 0.030, .10, .005), (0.0, L2 - e - 0.016, .10, .005))):
            F.add([(u * W2 - l * 0.6, e + dv - 0.010 * (1 if i % 2 else -1)), (u * W2, e + dv), (u * W2 + l * 0.6, e + dv + 0.010 * (1 if i % 2 else -1))], 0.012, h, 1.0, (0.4, 0.4))

        def lacing(u, t):
            """The lacing on the back of the arm: two rows of holes and a red cord across them."""
            x = (np.abs(u - 0.5)) * W2
            z = ((t - 0.055) / 0.026) % 1
            holes = np.hypot(x - 0.0095, (z - 0.5) * 0.026) < 0.0026
            cord = np.abs(x - 0.0095 * np.abs(2 * z - 1)) < 0.0017
            on = (t > 0.055) & (t < L2 - 0.045)
            return holes & on, cord & on & (x < 0.0100), (x < 0.0035) & on

        def height(u, v, fine, L=L2, F=F):
            t = v * L
            h = F(u * W2, t, wrap=W2) + 0.0040 * step(0.040, 0.034, t) - 0.003 * step(0.006, 0, t)
            if fine:
                a, b, c = lacing(u, t)
                h = h - 0.003 * a + 0.0018 * b - 0.002 * (c & ~b)
            return h

        def paint(u, v, P, nn, h, L=L2):
            t = v * L
            c = G.hide(BONE * 0.86, P, h, 83, 0.4, 0.6)
            c = mix(c, BONE_DARK, 0.35 * np.clip(rough_noise(P, 26, 84), 0, 1))
            c = mix(c, S.cloth(BONE, P, h, seed=85), step(0.040, 0.037, t))
            c = c * (1 - 0.4 * step(0.004, 0, np.abs(t - 0.042)))[:, None]
            a, b, g = lacing(u, t)
            c = np.where(g[:, None], WINE_DARK, c)
            c = np.where(a[:, None], BLACK * 0.6, c)
            return dict(col=np.where(b[:, None], CRIMSON, c), rough=0.55, metal=0.0)
        out.append(G.tube_part('glove_' + X, path, radii, ((16, 20), (10, 10)), (0.25, L2), paint, [('upperarm_' + X, 1.0), ('forearm_' + X, 1.0), ('hand_' + X, 0.6)], height, hint=tuple(n), density=1.25))
    out[2].share = out[0].share = 'sleeve'
    return out + [p for r in lacework for p in r]


def hand_parts(J):
    def paint(L, Q, N, b):
        c = G.hide(BONE * 0.86, Q, np.clip(b * 0.004, -0.4, 0.4), 90, 0.5, 0.7)
        c = mix(c, BONE_DARK * 0.8, 0.5 * step(0.150, 0.205, L[:, 0]) * np.clip(0.4 + rough_noise(Q, 60, 91), 0, 1))
        for off in (0.0140, -0.0050, -0.0232):                                  # three seams on the back of the hand
            c = mix(c, WINE_DARK, step(0.0013, 0.0006, np.abs(L[:, 1] - off)) * (N @ -np.array(J.palm_normal) > 0.35) * (L[:, 0] > 0.025) * (L[:, 0] < 0.085) * 0.8)
        dots = np.hypot(((L[:, 0] * 90) % 1) - 0.5, ((L[:, 1] - 0.0045) * 90)) < 0.0
        return dict(col=np.where(dots[:, None], BLACK, c), rough=0.55, metal=0.0)
    out = G.hands(J, paint, (1350, 500), density=1.05, k=1.0, wide=0.88, thick=0.92, slim=0.88, finger=1.04)
    # A silver thimble on the left forefinger.
    fld, w, d, n, R, K = G.hand_field(J, 1.0, 0.88, 0.92, 1.04, 0.88)
    q = lambda *a: w + R @ (K * np.array(a, np.float32))
    a, e = q(0.10 + 0.098 * 1.04 * 0.70, 0.0247, 0.0066), q(0.10 + 0.098 * 1.04 * 1.00, 0.0247, 0.0158)
    t = (e - a) / np.linalg.norm(e - a)

    def cup(P):
        s = C.limb(P, a + t * 0.004, e - t * 0.001, 0.0112, 0.0092)
        s = np.maximum(s, -((P - a.astype(np.float32)) @ t.astype(np.float32)))
        return C.melt(s, np.maximum(np.abs((P - a.astype(np.float32)) @ t.astype(np.float32) - 0.002) - 0.0016, C.limb(P, a - t * 0.01, a + t * 0.01, 0.0124, 0.0124)), 0.001)

    def silver(Q, N, b):
        c, r = G.metal(Q, b, 0.0005, 95, STEEL, STEEL_DARK)
        pits = step(-0.1, 0.5, np.sin(Q[:, 0] * 2600) * np.sin(Q[:, 2] * 2600))
        return dict(col=c * (1 - 0.35 * pits)[:, None], rough=r, metal=0.9)
    lo, hi = G.box_of([a, e], 0.017)
    out.append(S.clay_part('thimble', cup, lo, hi, 0.0017, silver, 'index_02_L', (220, 60), density=1.4))
    return out


def legs(J):
    def lace(s, Q):
        """A heel, a narrow toe."""
        x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]
        heel = np.maximum(np.hypot(x * 1.05, y - 0.036) - (0.028 + 0.10 * np.clip(z, 0, 0.05)), np.maximum(-z, z - 0.045))
        return C.melt(s, heel, 0.006)
    out = G.trousers(J, BLACK, [(0.074, 0.078), (0.074, 0.078), (0.061, 0.064), (0.048, 0.051), (0.047, 0.050), (0.040, 0.044)], lods=((12, 12), (8, 7)), density=0.35, low=0.19, bend=0.35, knee_wear=0.1)
    return out + G.boots(J, BOOT, rgb(0x120a0e), k=0.90, top=0.36, wide=0.80, budget=(760, 320), straps=((0.098, -0.010),), dust=rgb(0x5a4a44), more=lace, density=0.6)


# ------------------------------------------------------------------ the needle and the thread
def needle():
    from heroes import vessa as B
    g = np.array(B.GRIP_R)
    PL, EL, TL = B.POINT_LEN, B.EYE_LEN, B.TOP_LEN

    def fld(P):
        Q = P - g.astype(np.float32)
        x, a, z = Q[:, 0], -Q[:, 1], Q[:, 2]                                   # `a`: from the point (below 0) to the eye
        r = np.interp(a, [-PL, -PL + 0.05, -0.75, -0.16, 0.45, EL - 0.13, EL - 0.075], [0.0016, 0.0075, 0.0135, 0.0165, 0.0155, 0.0145, 0.0175])
        rad = np.hypot(x, z)
        th = np.arctan2(z, x)
        flute = 0.0020 * np.abs(np.sin(th * 3 + a * 9)) * step(0.18, 0.24, a) * step(EL - 0.12, EL - 0.18, a)
        s = np.maximum(rad - r + flute, np.maximum(-PL - a, a - EL + 0.060)) * 0.9
        wrap = np.maximum(rad - 0.0190 - 0.0014 * np.sin(a * 330 + th), np.abs(a) - 0.125)
        s = np.minimum(s, wrap)
        for y0, rr, w in ((0.140, 0.0255, 0.0085), (-0.142, 0.0235, 0.0080), (0.168, 0.0200, 0.0045), (EL - 0.085, 0.0215, 0.0060)):
            s = C.melt(s, np.maximum(rad - rr, np.abs(a - y0) - w), 0.004)
        e = np.sqrt((np.hypot(x / 0.36, a - EL) - 0.052) ** 2 * np.where(np.abs(x) > 0.010, 0.30, 1.0) + z ** 2) - 0.0086
        s = C.melt(s, e, 0.006)
        s = C.melt(s, C.limb(Q, (0, -EL - 0.050, 0), (0, -TL - 0.012, 0), 0.0135, 0.0040), 0.006)
        return s

    def paint(Q, N, b):
        q = Q - g
        a, rad = -q[:, 1], np.hypot(q[:, 0], q[:, 2])
        c, r = G.metal(Q, b, 0.0011, 101, STEEL, STEEL_DARK)
        th = np.arctan2(q[:, 2], q[:, 0])
        rune = (np.abs(np.sin(a * 95) - np.sin(th * 2 + a * 40)) < 0.16) * step(0.26, 0.30, a) * step(0.80, 0.76, a)
        c = mix(c, STEEL_DARK * 0.6, rune * 0.75)                              # what is engraved along the shaft
        old = step(-0.60, -0.98, a)
        c = mix(c, rgb(0x5a1a22), old * np.clip(0.3 + rough_noise(Q, 40, 102), 0, 1) * 0.55)                         # it has paid its debts
        wrap = np.abs(a) < 0.126
        ring = (np.abs(np.abs(a) - 0.141) < 0.0095) & (rad > 0.0185)
        c = np.where(wrap[:, None], G.hide(WINE, Q, 0 * b, 103, 0.4, 0.4) * (0.65 + 0.35 * np.sin(a * 330 + th))[:, None], c)
        c = np.where(ring[:, None], BONE * (1 - 0.25 * np.clip(-b * 0.002, 0, 1))[:, None], c)
        return dict(col=c, rough=np.where(wrap, 0.7, np.where(ring, 0.4, r * 0.85)), metal=np.where(wrap | ring, 0.0, 0.95))
    lo, hi = g + [-0.030, -TL - 0.022, -0.030], g + [0.030, PL + 0.006, 0.030]
    return [S.clay_part('needle', fld, lo, hi, 0.0040, paint, 'needle', (1600, 460), smart=62, density=0.9)]


def cord(name, pts, radii, weights, grid, closed_ring=False, **kw):
    base = S.tube(pts, radii, (0, 0, 1) if name != 'thread_tail' else (0, -1, 0))
    return S.sheet(name, lambda u, v, fine: base(u, v), grid, (0.03, 0.5), None, weights, closed=True, slot=1, **kw)


def thread():
    from heroes import vessa as B
    r = B.THREAD_R
    E, A, L, P = (np.array(x) for x in (B.EYE_REST, B.ANCHOR_R, B.ANCHOR_L, B.PINCH))
    out = [cord('thread_a', [E, (E * 2 + A) / 3, (E + A * 2) / 3, A], [r] * 4, 'thread_a', ((6, 6), (4, 3))),
           cord('thread_b', [L, (L * 2 + P) / 3, (L + P * 2) / 3, P], [r] * 4, 'thread_b', ((6, 6), (4, 3)))]

    def waist(k, tilt, off):
        def surf(u, v, fine):
            a, b = u * 2 * math.pi, v * 2 * math.pi
            o = np.stack([np.sin(a), np.cos(a), 0 * a], 1)
            cc = np.stack([np.sin(a) * (B.WAIST_R[0] + 0.010), np.cos(a) * (B.WAIST_R[1] + 0.010) + 0.004, B.WAIST_Z + off + tilt * np.sin(a + 1.0)], 1)
            return cc + o * (np.cos(b) * r * 1.1)[:, None] + np.array([0, 0, 1.0]) * (np.sin(b) * r * 1.1)[:, None]
        surf.out = -1.0
        return S.sheet(f'thread_waist_{k}', surf, ((28, 5), (16, 4)), (0.8, 0.03), None, 'hips', closed=None, slot=1)
    out += [waist(0, 0.004, 0.0), waist(1, -0.012, 0.012)]
    T = [np.array(p) for p in B.TAIL_PTS]
    out.append(cord('thread_tail', [T[0], (T[0] + T[1]) / 2, T[1], T[2], T[3]], [r, r, r * 0.9, r * 0.75, r * 0.5], [('thread_tail_01', 1.0), ('thread_tail_02', 1.0), ('thread_tail_03', 1.0)], ((6, 12), (4, 6)), adjacent=True))
    g = E + np.array([0, 0.012, 0])
    out.append(cord('thread_eye', [g + [-0.012, 0.0, -0.016], g + [0.012, 0.004, -0.012], g + [0.014, -0.004, 0.012], g + [-0.010, 0.0, 0.017], g + [-0.014, 0.004, -0.014]], [r * 0.9] * 5, 'needle', ((5, 10), (4, 5))))
    return out


def face():
    return head() + hair()


def hip():
    from heroes import vessa as B
    return bodice() + skirt() + overskirt() + jewels(B.J)


def bust():
    from heroes import vessa as B
    return head() + hair() + torso(B.J) + collar() + bodice() + arms(B.J) + jewels(B.J)[:1]


def body(J):
    return torso(J) + bodice() + jewels(J) + skirt() + overskirt() + train() + collar() + arms(J) + hand_parts(J) + legs(J) + needle() + thread()


def parts(J=None):
    from heroes import vessa as B
    J = J or B.J
    return head() + hair() + body(J)
