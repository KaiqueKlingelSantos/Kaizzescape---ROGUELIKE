"""Brann's surface: the jailer who wears his own chains (docs/hero-overhaul/DIRECAO_ARTISTICA.md §3.2).

A block: shoulders twice the head, a coat of thick waxed leather with a raised collar, an apron of the same hide, lames of hammered iron with
rust in their joints, a chain he forged himself with a padlock at each end, a half helm whose visor is pushed up, a short grey beard.
Gold light only in the lantern. Metres, z up, facing -y, left is +x. The skeleton and the clips are in heroes/brann.py.
"""
from __future__ import annotations

import math

import numpy as np

from kzs import clay as C
from kzs import figure as G
from kzs import head as H
from kzs import part as S
from kzs.part import mix, noise, rgb, rough_noise, step

SKIN, SKIN_RED, LIP = rgb(0xb98a6c), rgb(0xa35f4b), rgb(0x8f5c4c)
HAIR, GREY, WHITE = rgb(0x50463c), rgb(0x958b7c), rgb(0xd2c9b8)
COAT, COAT_DARK, LINING = rgb(0x83725d), rgb(0x3a2a1c), rgb(0x4c4740)
APRON, TRIM = rgb(0x5e412c), rgb(0x4a3d31)
SHIRT, TROUSER = rgb(0x7a766e), rgb(0x55514b)
IRON, IRON_DARK, BRASS, BRASS_DARK = rgb(0x868b95), rgb(0x2c2f35), rgb(0xa98543), rgb(0x4b3718)
GLOVE, BOOT = rgb(0x57422f), rgb(0x4d3c2d)
THREAD = rgb(0x9a8a68)

HU = 0.0127
HEAD_AT = (0.0, -0.016, 1.652)
FACE = H.Face(smooth=True, skull=(7.1, 9.2, 7.5), face_w=5.50, cheek=(4.7, 8.9), cheek_out=0.95, hollow=0.20, flesh=0.7, chin=(1.2, 8.3, 1.6), chin_up=0.45, brow=0.52, brow_z=12.85,
              eye=(3.16, 11.05), eye_r=1.38, eye_y=-5.72, open=(1.62, 0.47, 0.38), tilt=-0.10, nose=(0.56, 10.75, 7.75), nostril=1.12, hump=0.35, mouth=(2.35, 4.75), lips=(0.36, 0.52), smile=-0.04,
              ear=1.10, neck=4.7, cords=0.0, ear_x=7.0, holes=1.05, socket=1.0)
BRANN = G.Person(face=FACE, unit=HU, at=HEAD_AT, skin=SKIN, red=SKIN_RED, lip=LIP, hair=GREY * 0.75, tired=0.34, brow_weight=0.98, brow_arch=0.70, lash=0.55, iris=rgb(0x8a6a34), iris_dark=rgb(0x2c1c0a), veins=0.5, glint=True, crease=0.30)


# ------------------------------------------------------------------ head, beard, helm
def _off_ear(P):
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    return 1 - step(5.9, 6.5, x) * step(7.0, 8.2, z) * step(-1.9, -0.9, y)


def beard_depth(P):
    """How thick the beard stands at a place of the face, in head units: short on the cheeks, fuller on the chin; bare under the lower lip's middle."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    rag = 0.22 * np.sin(P[:, 0] * 6.1 + 2 * noise(P, 0.6, 35)) + 0.35 * noise(P, 0.9, 36)
    line = 5.5 + 0.30 * np.clip(x - 2.6, 0, 9) ** 1.9 + rag                      # its upper edge hangs in a bow from the corner of the mouth to the ear
    low = step(-0.9, 0.9, z - 0.50 * np.clip(y + 5, 0, 6))                      # and it ends under the jaw
    side = step(line + 0.9, line - 1.1, z) * low * step(2.6, 0.4, y)
    mouth = step(1.30, 0.92, np.hypot(x / 2.30, (z - 4.62) / 0.92))
    side = side * (1 - mouth)
    top = 6.45 - 0.16 * x - 0.10 * np.clip(x - 1.6, 0, 4) ** 2                       # the moustache falls from under the nose over the corners of the mouth
    foot = 5.32 - 0.06 * x - 0.42 * np.clip(x - 1.5, 0, 4) ** 1.6
    lip = step(top + 0.25, top - 0.25, z) * step(foot - 0.25, foot + 0.2, z) * step(3.7, 2.7, x) * (y < -5.0)
    chin = np.exp(-((x / 3.4) ** 2 + ((z - 1.2) / 2.5) ** 2)) * step(-1.0, -4.0, y)
    burn = step(5.0, 5.9, x) * step(15.2, 13.4, z) * step(5.5, 7.5, z) * step(1.2, 0.0, y) * step(-4.2, -2.8, y)
    return np.maximum(np.maximum(side * (0.42 + 1.15 * chin), lip * 0.62), burn * 0.35) * _off_ear(P)


def strands(P, fine=False):
    """Hair by hair: ridges that run down and gather in tufts."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.arctan2(x, -y - 1.0) * 8.0
    w = 0.9 * noise(P, 0.35, 31) + 0.35 * noise(P, 0.9, 32)
    s = 0.6 * np.sin((a + w + 0.10 * z * np.sign(x)) * 2.1) + 0.4 * np.sin((a * 1.7 - w * 1.3 + z * 0.3) * 2.6)
    if fine:
        s = 0.55 * s + 0.45 * np.sin((a + 0.7 * w) * 9.0 + 0.8 * np.sin(z * 1.7))
    return s


def head_shape(raw):
    def fld(P):
        Q = P.copy()
        # Broken once: the bridge leans to his right, the tip comes back.
        k = np.exp(-((P[:, 2] - 9.7) / 1.5) ** 2) * step(-6.8, -8.4, P[:, 1])
        Q[:, 0] = P[:, 0] + 0.26 * k
        d = raw(Q)
        t = beard_depth(P)
        # Bags under the eyes, a furrow between the brows, lines from the nose to the mouth.
        M = C.mirror(Q)
        d = C.press(d, M, (3.2, -7.4, 9.65), (1.5, 1.6, 0.55), -0.16)
        d = C.press(d, M, (3.3, -7.4, 9.10), (1.7, 1.6, 0.40), 0.10)
        d = C.press(d, M, (0.55, -8.6, 12.9), (0.30, 1.6, 0.9), 0.14)
        for i in range(3):
            d = C.press(d, M, (0, -8.4, 15.0 + i * 0.95), (4.2, 2.6, 0.30), 0.07)
        g = np.clip((M[:, 2] - 4.6) / 3.0, 0, 1)
        d = d + 0.10 * np.exp(-((M[:, 0] - (3.1 - 1.2 * g)) / 0.45) ** 2) * (M[:, 2] > 4.6) * (M[:, 2] < 7.6) * (P[:, 1] < -6)
        d = d - t * (1.0 + 0.30 * strands(P))
        # Under the helm the head is a little smaller, so that nothing of it comes through the iron.
        return np.where(P[:, 2] > 15.4, np.maximum(d, C.ball(P, (0, 0.95, 14.6), (7.7, 9.3, 7.6))), d)
    return fld


def head_paint(Q, N, b, c, rough, d):
    x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
    t = beard_depth(Q)
    s = strands(Q, True) * 0.5 + 0.5
    on = step(0.01, 0.11, t + 0.05 * (s - 0.5))
    white = np.clip(np.exp(-((x / 2.6) ** 2 + ((z - 1.0) / 3.2) ** 2)) * 0.9 + 0.35 * step(0.55, 0.9, np.sin(np.arctan2(Q[:, 0], -y) * 23 + noise(Q, 0.5, 41) * 2)), 0, 1)
    hair = mix(mix(np.repeat(HAIR[None], len(Q), 0), GREY, 0.25 + 0.6 * s), WHITE * 0.85, white * (0.35 + 0.65 * s))
    c = mix(c, hair, on)
    # The scar that parts the left brow, weathered cheeks, cropped sides under the helm.
    q0 = Q[:, 0]
    cut = step(0.26, 0.06, np.abs((q0 - 4.1) - (z - 12.9) * 0.32)) * step(2.4, 1.5, np.abs(z - 12.9)) * step(0.0, 0.5, np.abs(z - 11.2)) * (y < -4)
    c = mix(c, SKIN * 1.45, cut * 0.9)
    c = mix(c, SKIN_RED * 0.8, 0.28 * step(0.2, 0.7, noise(Q, 1.6, 44)) * np.exp(-(((x - 4.0) / 2.4) ** 2 + ((z - 8.6) / 2.0) ** 2)) * (1 - on))
    crop = np.maximum(step(-0.4, 0.8, z - 15.4 + 0.3 * x) * (y < 2), step(1.6, 2.6, y) * step(1.0, 3.0, z)) * (np.hypot(x - 7.7, y - 1.2) > 1.7)
    c = mix(c, HAIR * (0.7 + 0.6 * s)[:, None], crop)
    d['relief'] = lambda W: 0.012 * noise(W, 4.0, 11) + 0.10 * step(0.04, 0.24, beard_depth(W)) * strands(W, True)
    return c, rough + 0.12 * on


def bust_head():
    return [G.head_part(BRANN, (5200, 1450), shape=head_shape, more=head_paint, dense_at=(((2.5, -7.5, 3.0), (4.5, 3.5, 4.0), 0.25), ((5.4, -4.0, 9.0), (1.6, 3.0, 4.5), 0.3)))] + G.eyes(BRANN)


def helm():
    """Half a helm, raised from one sheet: a comb over the crown, a riveted band, the visor pushed up on its two pins."""
    c0, r0 = (0, 0.95, 14.6), np.array([8.55, 10.15, 8.5])
    edge = lambda y: 15.5 - 3.4 * step(-4.5, 1.5, y) - 1.2 * step(4.0, 9.0, y)
    # The visor's own frame: turned up about its pins.
    a = math.radians(37)
    ca, sa = math.cos(a), math.sin(a)
    pin = (0.6, 14.4)

    def tip(P):
        y, z = P[:, 1] - pin[0], P[:, 2] - pin[1]
        return np.stack([P[:, 0], y * ca - z * sa, y * sa + z * ca], 1)

    def fld(P):
        M = C.mirror(P)
        x, y, z = M[:, 0], M[:, 1], M[:, 2]
        dent = 0.10 * noise(P, 0.55, 51) + 0.05 * noise(P, 1.3, 52)
        s = C.ball(M, c0, r0) + dent
        s = C.melt(s, C.ball(M, (0, 0.95, 16.0), (0.75, 10.6, 8.6)), 0.8)                      # the comb
        s = np.maximum(s, edge(y) - z)
        band = np.maximum(C.ball(M, c0, r0 + 0.42), np.maximum(edge(y) - z, z - edge(y) - 1.5))
        s = np.minimum(s, C.melt(band, band + 0.3, 0.1))
        q = tip(M)
        shell = np.maximum(C.ball(q, (0, 0.2, 0.2), (9.55, 11.4, 9.6)), -C.ball(q, (0, 0.2, 0.2), (8.95, 10.8, 9.0)))
        # A muzzle's keel in front, a slot to look through, breath holes under it.
        keel = 0.55 * np.exp(-(q[:, 0] / 1.1) ** 2)
        shell = shell - keel * (q[:, 1] < -6)
        lower = -3.4 + 1.6 * np.clip(q[:, 0] / 9, 0, 1) ** 2
        vis = np.maximum(shell, np.maximum(q[:, 1] + 0.4, np.maximum(lower - q[:, 2], q[:, 2] - 3.6 + 0.10 * q[:, 0])))
        slot = C.box(np.stack([q[:, 0] - 3.6, 0 * q[:, 1], q[:, 2] - 1.15], 1), (2.5, 9.0, 0.36), 0.25)
        slot = np.maximum(slot, q[:, 1] + 3)
        vis = C.carve(vis, slot, 0.15)
        for i in range(3):
            for j in range(2):
                vis = C.carve(vis, np.maximum(np.hypot(q[:, 0] - 1.7 - i * 1.25, q[:, 2] + 0.9 + j * 1.15) - 0.27, q[:, 1] + 3), 0.1)
        s = np.minimum(s, vis)
        arm = C.box(np.stack([x - 9.35, q[:, 1] + 1.6, q[:, 2]], 1), (0.38, 2.3, 0.95), 0.3)                 # the visor's arm to its pin
        s = np.minimum(s, arm)
        s = np.minimum(s, C.ball(M, (9.75, pin[0], pin[1]), (0.75, 1.25, 1.25)))
        for t in np.linspace(-1.05, 2.5, 8):                                                      # rivets along the band
            p = np.array([math.cos(t - 0.5 * math.pi + 1.05), 0, 0])
            ang = -math.pi / 2 + (t + 1.05) * 0.86
            yy = c0[1] + (r0[1] + 0.3) * math.sin(ang)
            zz = float(edge(np.array([yy]))[0]) + 0.75
            k = math.sqrt(max(0.05, 1 - ((zz - c0[2]) / (r0[2] + 0.42)) ** 2))
            s = np.minimum(s, C.ball(M, ((r0[0] + 0.42) * math.cos(ang) * k, c0[1] + (r0[1] + 0.42) * math.sin(ang) * k, zz), 0.36))
        return s

    def paint(Q, N, b):
        c, r = G.metal(Q * HU, b, 0.09, 53, IRON, IRON_DARK, 0.55)
        hammer = noise(Q, 1.5, 54)
        c = c * (1 + 0.13 * hammer)[:, None]
        q = tip(C.mirror(Q))
        dark = (C.ball(q, (0, 0.2, 0.2), (9.05, 10.9, 9.1)) < 0.0) & (C.ball(Q, c0, r0 + 0.30) > 0.05)
        c = np.where(dark[:, None], c * 0.25, c)
        return dict(col=c, rough=r, metal=0.9, relief=lambda W: 0.05 * np.abs(noise(W, 1.5, 54)) + 0.02 * noise(W, 5, 55))
    keep = lambda m: C.ball(m.astype(np.float32), c0, r0 * 0.9) > 0
    return [S.clay_part('helm', fld, (-11.2, -13.5, 9.5), (11.2, 12.2, 26.5), 0.26, paint, 'head', (2500, 1230), keep_if=keep, scale=HU, at=HEAD_AT, smart=58, density=1.15)]


# ------------------------------------------------------------------ coat, collar, apron
COAT_W = [('spine', 1.0), ('chest', 1.0), ('hips', 1.0), ('thigh_L', 0.7), ('thigh_R', 0.7), ('clavicle_L', 0.6), ('clavicle_R', 0.6), ('coat_tail_L', 0.9), ('coat_tail_R', 0.9)]
CG, CT = 1.95, 1.20
ROWS = [(1.605, 0.120, 0.095, 0.012), (1.555, 0.230, 0.140, 0.010), (1.47, 0.270, 0.172, 0.004), (1.36, 0.268, 0.190, -0.004), (1.23, 0.264, 0.202, -0.014), (1.10, 0.258, 0.204, -0.016), (1.00, 0.248, 0.186, -0.006),
        (0.90, 0.264, 0.196, 0.004), (0.76, 0.292, 0.218, 0.018), (0.60, 0.318, 0.242, 0.028), (0.42, 0.338, 0.262, 0.036)]


def coat():
    R = S.rail(ROWS)
    gape = lambda v: np.radians(3 + 27 * step(0.50, 0.80, v))

    base0 = G.open_base(ROWS, gape)

    def base(u, v):
        P = base0(u, v)
        a = math.pi + gape(v) + u * (2 * math.pi - 2 * gape(v))
        low = step(0.52, 1.0, v)
        flute = low * (0.020 * np.sin(u * 2 * math.pi * 6 + 0.5) + 0.010 * np.sin(u * 2 * math.pi * 11 + 1.3))
        P[:, 0] += np.sin(a) * flute
        P[:, 1] += np.cos(a) * flute
        # The left front laps over the right down to the belt.
        lap = 0.014 * step(0.90, 0.97, u) * step(0.60, 0.50, v)
        P[:, 1] -= lap
        P[:, 0] -= 0.060 * step(0.88, 1.0, u) * step(0.60, 0.46, v) * step(0.06, 0.16, v)
        back = np.clip(np.cos(a), 0, 1)
        P[:, 2] -= step(0.7, 1.0, v) * (0.055 * back + 0.008 * np.sin(a * 9)) - 0.13 * step(0.72, 1.0, v) * np.exp(-np.abs(u - 0.5) / 0.012)
        return P
    F = S.Folds()
    belt = 0.52 * CT
    for i, (u, up, w, h) in enumerate(((0.06, .18, .026, .012), (0.14, .13, .022, .010), (0.21, .22, .028, .013), (0.30, .14, .024, .010), (0.39, .20, .028, .012), (0.50, .24, .030, .012), (0.61, .19, .028, .012), (0.70, .14, .024, .010),
                                       (0.79, .22, .028, .013), (0.87, .13, .022, .010))):
        F.add([(u * CG, belt), (u * CG + 0.02 * math.sin(u * 40), belt - up * 0.5), (u * CG + 0.05 * math.sin(u * 40), belt - up)], w, h, 1.0, (0.0, 0.7))
    for i in range(11):
        u = (i + 0.5) / 11 + 0.010 * math.sin(i * 2.9)
        l = 0.26 + 0.14 * abs(math.sin(i * 1.7))
        F.add([(u * CG, belt + 0.02), (u * CG + 0.02 * math.sin(i * 3.1), belt + l * 0.5), (u * CG + 0.03 * math.sin(i * 1.3), belt + l)], 0.030, 0.015 + 0.004 * math.sin(i * 4.1), 1.0, (0.0, 0.6))
    for s in (0, 1):                                                          # creases that pull from the arm to the chain and the back
        m = (lambda x: x) if s == 0 else (lambda x: 1 - x)
        F.add([(m(0.215) * CG, 0.20), (m(0.15) * CG, 0.28), (m(0.08) * CG, 0.36)], 0.026, 0.012, 1.0, (0.4, 0.5))
        F.add([(m(0.22) * CG, 0.26), (m(0.17) * CG, 0.36), (m(0.12) * CG, 0.46)], 0.022, 0.010, 1.0, (0.4, 0.5))
        F.add([(m(0.29) * CG, 0.20), (m(0.36) * CG, 0.28), (m(0.44) * CG, 0.33)], 0.026, 0.012, 1.0, (0.4, 0.6))
    BUTTONS = [(0.955 * CG, y * CT) for y in (0.14, 0.24, 0.34, 0.44)]

    def height(u, v, fine):
        s, t = u * CG, v * CT
        h = F(s, t) * 0.95
        edge = np.minimum(np.minimum(u, 1 - u) * CG, (1 - v) * CT)
        h -= 0.012 * step(0.012, 0.0, edge) ** 2
        h += 0.0060 * step(0.050, 0.044, edge)                                 # a doubled border, as thick hide needs
        yoke = 0.215 + 0.02 * np.cos(u * 2 * math.pi * 2)
        h += 0.0050 * step(yoke + 0.004, yoke - 0.004, t)                      # the shoulder piece laid over
        for b0, t0 in BUTTONS:
            h += 0.010 * step(0.017, 0.010, np.hypot(s - b0, t - t0))
        if fine:
            for s0 in (0.25, 0.5, 0.75):
                h -= 0.0030 * step(0.006, 0.0, np.abs(u - s0) * CG) * (t > 0.215)
            h -= 0.0016 * step(0.0035, 0.0, np.abs(edge - 0.030)) * ((s + t) * 80 % 1 < 0.6)
            h -= 0.0016 * step(0.0035, 0.0, np.abs(t - yoke + 0.012)) * (s * 80 % 1 < 0.6)
        return h

    def paint(u, v, P, n, h):
        s, t = u * CG, v * CT
        c = G.hide(COAT, P, h, 1, 0.75, 0.75)
        edge = np.minimum(np.minimum(u, 1 - u) * CG, (1 - v) * CT)
        c = mix(c, COAT * 1.45, step(0.012, 0.003, edge) * np.clip(0.6 + 0.6 * rough_noise(P, 25, 7), 0, 1) * 0.6)
        c = c * (1 - 0.40 * step(0.006, 0.0, np.abs(edge - 0.051)))[:, None]
        yoke = 0.215 + 0.02 * np.cos(u * 2 * math.pi * 2)
        dark = np.maximum(step(yoke + 0.003, yoke - 0.003, t), step(0.052, 0.046, edge) * (t > 0.2))    # shoulder piece and border: older, darker hide
        c = mix(c, G.hide(TRIM, P, h, 5, 0.9, 0.5), dark)
        c = c * (1 - 0.45 * step(0.010, 0.0, np.abs(t - yoke - 0.006)))[:, None]
        for s0 in (0.25, 0.5, 0.75):
            c = c * (1 - 0.35 * step(0.007, 0.0, np.abs(u - s0) * CG) * (t > 0.215))[:, None]
        st = np.maximum(step(0.0022, 0.0010, np.abs(edge - 0.030)) * ((s + t) * 80 % 1 < 0.6), step(0.0022, 0.0010, np.abs(t - yoke + 0.012)) * (s * 80 % 1 < 0.6))
        c = mix(c, THREAD * 0.8, st * 0.8)
        c = mix(c, COAT_DARK * 0.8, step(0.72, 1.0, v) * np.clip(0.4 + 0.9 * rough_noise(P, 9, 8), 0, 1) * 0.55)        # wet climbing from the hem
        met, ro = np.zeros(len(u)), np.full(len(u), 0.60)
        for b0, t0 in BUTTONS:
            on = step(0.015, 0.012, np.hypot(s - b0, t - t0))
            mc, mr = G.metal(P, h * 100, 0.01, 9, IRON, IRON_DARK, 0.5)
            c, ro, met = mix(c, mc, on), ro * (1 - on) + mr * on, np.maximum(met, 0.9 * on)
        return dict(col=c, rough=ro, metal=met)
    surf = S.drape(base, height, 1.0)
    outer = S.sheet('coat', surf, ((50, 26), (34, 14)), (CG * 0.80, CT), paint, COAT_W, density=0.92)

    def felt(u, v, P, n, h):
        return dict(col=S.cloth(LINING, P, h, seed=30) * (0.45 + 0.35 * v)[:, None], rough=0.95, metal=0.0)
    return [outer, G.lined(surf, 'coat_in', 0.50, 0.016, ((26, 5), (18, 4)), (1.2, 0.6), felt, COAT_W, 0.02, density=0.5)]


def collar():
    """Raised at the nape, open at the throat, its edge rolled; a grey shirt and a knotted cloth inside it."""
    rows = [(1.548, 0.158, 0.122, 0.010), (1.60, 0.146, 0.126, 0.014), (1.665, 0.150, 0.140, 0.020), (1.725, 0.170, 0.160, 0.028)]
    base0 = G.open_base(rows, lambda v: np.radians(24 + 16 * v))

    def base(u, v):
        P = base0(u, v)
        front = np.minimum(u, 1 - u)
        P[:, 2] += 0.030 * v * step(0.18, 0.5, front) - 0.035 * v * step(0.10, 0.0, front)
        return P

    def height(u, v, fine):
        e = np.minimum(np.minimum(u, 1 - u) * 0.8, (1 - v) * 0.19)
        return 0.010 * step(0, 0.020, e) + 0.004 * noise(np.stack([u * 9, v * 3, 0 * u], 1), 1.0, 61) + (-0.002 * step(0.003, 0.0, np.abs(e - 0.016)) if fine else 0)

    def paint(u, v, P, n, h):
        e = np.minimum(np.minimum(u, 1 - u) * 0.8, (1 - v) * 0.19)
        c = G.hide(TRIM, P, h, 62, 0.9, 0.6)
        c = mix(c, COAT * 1.8, step(0.012, 0.002, e) * 0.6)
        return dict(col=mix(c, THREAD * 0.8, step(0.002, 0.001, np.abs(e - 0.016)) * (u * 70 % 1 < 0.6) * 0.8), rough=0.58, metal=0.0)
    surf = S.drape(base, height, 1.0)
    W = [('chest', 1.0), ('neck', 0.7)]
    outside = S.flip(S.sheet('collar', surf, ((34, 6), (18, 3)), (0.8, 0.19), paint, W))

    def inner(u, v, fine):
        P = surf(u, np.clip(v, 0, 0.995), False)
        q = P - np.stack([0 * u, 0 * u + 0.014, P[:, 2]], 1)
        return P - q / np.linalg.norm(q, axis=1, keepdims=True) * 0.012

    def felt(u, v, P, n, h):
        return dict(col=S.cloth(LINING * 0.9, P, h, seed=63) * (0.35 + 0.65 * v)[:, None], rough=0.95, metal=0.0)
    ins = S.sheet('collar_in', inner, ((24, 4), (14, 2)), (0.7, 0.16), felt, W, density=0.6)

    def wrap(u, v, fine):                                                     # the cloth at the throat
        a, b = u * 2 * math.pi, v * 2 * math.pi
        r = 0.026 + 0.004 * np.sin(a * 3 + 1)
        cc = np.stack([np.sin(a) * 0.098, np.cos(a) * 0.092 + 0.002, 1.602 - 0.030 * np.cos(a) * -1 + 0.006 * np.sin(a * 2)], 1)
        o = np.stack([np.sin(a), np.cos(a), 0 * a], 1)
        wr = 0.0045 * np.sin(b * 3 + a * 2) + 0.003 * np.sin(b * 5 - a * 4) + (0.0012 * np.sin(b * 11 + a * 6) if fine else 0)
        return cc + o * (np.cos(b) * (r + wr))[:, None] + np.array([0, 0, 1.0]) * (np.sin(b) * (r * 1.15 + wr))[:, None]
    wrap.out = -1.0

    def grey(u, v, P, n, h):
        return dict(col=S.cloth(SHIRT, P, h, wear=0.4, dirt=0.8, seed=64), rough=0.95, metal=0.0)
    scarf = S.sheet('scarf', wrap, ((26, 8), (14, 5)), (0.6, 0.16), grey, [('neck', 0.9), ('chest', 1.0)], closed=None, density=0.8)
    return [outside, ins, scarf]


def apron():
    """The jailer's apron: one hide from the belt to under the knee, split up the middle so that he can walk, riveted at the corners."""
    G0, T0 = 0.42, 0.56

    def base(u, v):
        x = (u - 0.5) * 2
        z = 1.005 - v * T0
        spread = 0.150 + 0.050 * v
        y = -0.196 - 0.036 * v + 0.075 * x * x * (1 - 0.15 * v) - 0.006 * np.sin(x * 5) * v
        split = step(0.34, 1.0, v) * np.exp(-np.abs(x) / 0.10)
        return np.stack([x * spread + np.sign(x) * 0.018 * split, y + 0.012 * split, z + 0.020 * x * x * v + 0.012 * np.sin(x * 6 + 1) * v ** 2], 1)
    F = S.Folds()
    for u, l, h in ((0.12, .34, .010), (0.27, .22, .008), (0.42, .30, .009), (0.60, .32, .010), (0.76, .20, .008), (0.90, .36, .010)):
        F.add([(u * G0, 0.02), (u * G0 + 0.01, l * 0.5), (u * G0 - 0.008, l)], 0.020, h, 1.0, (0.0, 0.6))
    F.add([(0.05, 0.40), (0.14, 0.36), (0.20, 0.39)], 0.020, 0.007).add([(0.25, 0.42), (0.33, 0.38), (0.40, 0.42)], 0.020, 0.007)
    RIV = [(0.05, 0.03), (0.95, 0.03), (0.05, 0.95), (0.95, 0.95), (0.45, 0.95), (0.55, 0.95), (0.5, 0.33)]

    def edge(u, v):
        e = np.minimum(np.minimum(u, 1 - u) * G0, (1 - v) * T0)
        return np.where(v > 0.36, np.minimum(e, np.abs(u - 0.5) * G0), e)

    def height(u, v, fine):
        s, t = u * G0, v * T0
        e = edge(u, v)
        h = F(s, t) - 0.008 * step(0.010, 0, e) ** 2 + 0.0035 * step(0.028, 0.024, e)
        for a, b in RIV:
            h += 0.006 * step(0.010, 0.005, np.hypot(s - a * G0, t - b * T0))
        return h

    def paint(u, v, P, n, h):
        s, t = u * G0, v * T0
        e = edge(u, v)
        c = G.hide(APRON, P, h, 71, 0.9, 0.6)
        c = mix(c, APRON * 2.1, step(0.012, 0.002, e) * 0.55)
        for x0, y0, r in ((0.13, 0.30, 0.030), (0.29, 0.20, 0.022), (0.33, 0.44, 0.035)):             # burns from the forge
            k = np.hypot(s - x0, (t - y0) * 0.8) + 0.010 * noise(P, 60, 72)
            c = mix(c, APRON * 0.25, step(r, r * 0.4, k) * 0.8)
        for x0, a0 in ((0.20, 0.5), (0.24, 0.45), (0.09, -0.3)):                                        # old cuts, pale
            c = mix(c, APRON * 2.4, step(0.0022, 0.0008, np.abs((s - x0) - (t - 0.16) * a0)) * step(0.05, 0.04, np.abs(t - 0.16)) * 0.7)
        c = mix(c, THREAD * 0.8, step(0.0022, 0.0010, np.abs(e - 0.017)) * ((s + t) * 80 % 1 < 0.6) * 0.8)
        met, ro = np.zeros(len(u)), np.full(len(u), 0.55)
        for a, b in RIV:
            on = step(0.0085, 0.0065, np.hypot(s - a * G0, t - b * T0))
            c, met, ro = mix(c, BRASS * 0.8, on), np.maximum(met, 0.9 * on), np.where(on > 0.5, 0.4, ro)
        return dict(col=c, rough=ro, metal=met)
    W = [('hips', 1.0), ('thigh_L', 0.85), ('thigh_R', 0.85)]
    surf = S.drape(base, height, -1.0)
    front = S.sheet('apron', surf, ((18, 13), (10, 7)), (G0, T0), paint, W, density=1.0)

    def inner(u, v, fine):
        return surf(np.clip(u, 0.004, 0.996), 0.3 + 0.69 * v, False) + np.array([0, 0.008, 0])

    def back(u, v, P, n, h):
        return dict(col=G.hide(APRON * 0.6, P, h, 73, 0.3, 0.5), rough=0.8, metal=0.0)
    return [front, S.sheet('apron_in', inner, ((10, 4), (6, 3)), (0.4, 0.4), back, W, density=0.4)]


# ------------------------------------------------------------------ iron
def pauldron(J):
    """Three lames over each shoulder, the upper one largest, riveted at the ends, each edge rolled."""
    sh = np.array(J['shoulder_L'])
    o = sh + np.array([0.012, 0.0, -0.012])
    lames = (((0.136, 0.158, 0.124), 14, 128), ((0.124, 0.146, 0.116), -20, 34), ((0.114, 0.134, 0.110), -50, 0))

    def lame(i):
        r, a1, a2 = lames[i]

        def fld(P):
            Q = P - o.astype(np.float32)
            ang = np.degrees(np.arctan2(Q[:, 2], Q[:, 0] + 0.03))                # 90 on top, 0 at the side, falling to the arm
            out = C.ball(Q, (0, 0, 0), r) + 0.0016 * noise(P, 28, 81)
            if i == 0:                                                        # a keel over the crown of the top lame
                out = out - 0.007 * np.exp(-(Q[:, 1] / 0.012) ** 2) * step(20, 60, ang)
            lip = 0.0065 * np.exp(-((ang - a1 - 3.5) / 3.0) ** 2)               # the rolled edge
            wide = 0.142 - 0.012 * i - 0.55 * np.clip(0.02 - Q[:, 0], 0, 0.2)
            plate = np.maximum(np.maximum(out - lip, -(out + 0.013)), np.maximum((a1 - ang) * 0.0022, (ang - a2) * 0.0022))
            s = np.maximum(plate, np.abs(Q[:, 1]) - wide)
            for y in (0.104 - 0.010 * i, -0.104 + 0.010 * i):
                t = math.radians(a1 + 11)
                k = math.sqrt(max(0.0, 1 - (y / r[1]) ** 2))
                s = np.minimum(s, C.ball(Q, (math.cos(t) * r[0] * k, y, math.sin(t) * r[2] * k), 0.0095))
            return s
        return fld

    def paint(Q, N, b):
        c, r = G.metal(Q, b, 0.0012, 82, IRON, IRON_DARK, 0.75)
        c = c * (1 + 0.16 * noise(Q, 95, 83))[:, None]
        q = Q - o
        ang = np.degrees(np.arctan2(q[:, 2], q[:, 0] + 0.03))
        for a in (14, -20, -50):                                                # rust runs out from under each lame
            w = step(9, 0, a - ang) * (ang < a) + step(3, 0, ang - a) * (ang >= a) * 0.6
            c = mix(c, rgb(0x5a2f18), np.clip(w * (0.35 + 0.8 * rough_noise(Q, 32, 84)), 0, 0.8))
        for x0, a0 in ((0.02, 0.9), (0.05, 0.7), (-0.03, -0.5)):                # blows it took
            c = mix(c, IRON * 1.8, step(0.0022, 0.0006, np.abs((q[:, 1] - x0) - (q[:, 2] - 0.06) * a0)) * step(0.045, 0.03, np.abs(q[:, 2] - 0.07)) * 0.7)
        return dict(col=c, rough=r, metal=0.9, relief=lambda W: 0.0011 * np.abs(noise(W, 95, 83)))
    e = np.array([0.158, 0.172, 0.146])
    inside = lambda m: C.ball((m - o).astype(np.float32), (0, 0, 0), (0.102, 0.122, 0.098)) > 0
    # Each lame is stiff and follows the arm more than the one above it, so that they slide under one another and never bend.
    out = []
    for i, (w, budget) in enumerate((({'clavicle_L': 0.75, 'upperarm_L': 0.25}, (680, 200)), ({'clavicle_L': 0.35, 'upperarm_L': 0.65}, (420, 130)), ('upperarm_L', (350, 110)))):
        p = S.clay_part(f'lame_{i}_L', lame(i), o - e, o + e, 0.0042, paint, w, budget, keep_if=inside, smart=62, density=0.95)
        out += [p, S.mirrored(p)]
    return out


def chain_path(t):
    a, b = np.array([0.205, -0.10, 1.475]), np.array([-0.232, -0.055, 1.015])
    R = S.rail(ROWS)
    z = np.linspace(1.60, 0.42, 400)
    v = np.linspace(0, 1, 400)
    rz = R(v)
    p = a + (b - a) * t
    k = np.argmin(np.abs(rz[:, 0] - (p[2] - 0.022 * math.sin(t * math.pi))))
    _, rx, ry, cy = rz[k]
    x = p[0]
    y = cy - ry * math.sqrt(max(0.05, 1 - min(0.97, abs(x) / (rx + 0.01)) ** 2)) - 0.026
    return np.array([x, y, p[2] - 0.022 * math.sin(t * math.pi)])


def chain():
    """Across the chest, link by link, a padlock at each end and one that hangs from the middle, all three shut."""
    n = 13
    pts = [chain_path((i + 0.5) / n) for i in range(n)]
    fr = []
    for i, p in enumerate(pts):
        t = chain_path(min(1, (i + 0.9) / n)) - chain_path(max(0, (i + 0.1) / n))
        t /= np.linalg.norm(t)
        o = np.array([p[0] * 0.7, -1.0, 0.0])
        o -= t * (o @ t)
        o /= np.linalg.norm(o)
        s = np.cross(t, o)
        if i % 2:                                                             # every second link stands on edge, a little tilted
            o, s = s * 0.94 + o * 0.34, -(o * 0.94 - s * 0.34)
        fr.append((p.astype(np.float32), np.stack([t, s, o], 1).astype(np.float32)))
    locks = [(pts[0] + [0.012, -0.012, -0.030], 1.0), (pts[-1] + [0.010, -0.018, -0.030], 1.0), (pts[7] + [0.006, -0.022, -0.046], 1.15)]

    def link(Q, hl=0.0150, r=0.0135, w=0.0052):
        q = np.stack([np.maximum(np.abs(Q[:, 0]) - hl, 0), Q[:, 1], Q[:, 2]], 1)
        return np.sqrt((np.hypot(q[:, 0], q[:, 1]) - r) ** 2 + q[:, 2] ** 2) - w

    def padlock(Q):
        s = C.box(Q, (0.021, 0.0095, 0.019), 0.006)
        s = C.melt(s, C.ball(Q, (0, -0.008, -0.002), (0.010, 0.005, 0.010)), 0.002)
        s = C.carve(s, C.box(Q - np.float32([0, -0.014, -0.004]), (0.0016, 0.006, 0.006), 0.001), 0.001)
        up = Q - np.float32([0, 0, 0.019])
        bow = np.sqrt((np.hypot(up[:, 0], np.maximum(up[:, 2] - 0.007, 0)) - 0.0125) ** 2 + up[:, 1] ** 2) - 0.0040
        return np.minimum(s, np.maximum(bow, -up[:, 2] - 0.004))

    def fld(P):
        s = np.full(len(P), 9.0, np.float32)
        for p, R in fr:
            s = np.minimum(s, link((P - p) @ R))
        for c, k in locks:
            s = np.minimum(s, padlock((P - c.astype(np.float32)) / k) * k)
        return s

    def paint(Q, N, b):
        c, r = G.metal(Q, b, 0.0009, 91, IRON * 0.85, IRON_DARK, 0.6)
        for q, k in locks:
            on = (np.abs(Q[:, 0] - q[0]) < 0.025 * k) & (np.abs(Q[:, 2] - q[2]) < 0.0195 * k) & (np.abs(Q[:, 1] - q[1]) < 0.02)
            bc, br = G.metal(Q, b, 0.0009, 92, BRASS, BRASS_DARK, 0.2)
            c, r = np.where(on[:, None], bc, c), np.where(on, br, r)
        return dict(col=c, rough=r, metal=0.9)
    lo, hi = G.box_of(pts + [q for q, _ in locks], 0.036)
    lo[2] -= 0.012
    return [S.clay_part('chain', fld, lo, hi, 0.0030, paint, [('chest', 1.0), ('spine', 1.0), ('hips', 0.8), ('clavicle_L', 0.6)], (2500, 800), smart=70, density=0.8)]


def sleeves(J):
    out = []
    for X in 'LR':
        sh, el, wr = (np.array(J[k + '_' + X]) for k in ('shoulder', 'elbow', 'wrist'))
        d = (wr - el) / np.linalg.norm(wr - el)
        path = [sh - d * 0.06 + [0, 0, -0.012], sh + d * 0.03, sh + d * 0.17, el, el + d * 0.075, el + d * 0.10]
        radii = [(0.066, 0.088), (0.086, 0.092), (0.080, 0.084), (0.074, 0.077), (0.074, 0.076), (0.062, 0.064)]
        L = float(np.linalg.norm(np.diff(np.array(path), axis=0), axis=1).sum())
        W = 0.48
        e = float(np.linalg.norm(path[0] - el))
        F = S.Folds()
        for i, (u, dv, l, h) in enumerate(((0.05, -0.060, .14, .013), (0.0, -0.022, .16, .015), (0.06, 0.018, .15, .014), (0.5, -0.09, .12, .008), (0.42, -0.17, .13, .009), (0.62, -0.20, .12, .009), (0.25, -0.14, .12, .008), (0.80, -0.12, .12, .009))):
            t = min(e + dv, L - 0.01)
            F.add([(u * W - l * 0.6, t - 0.026 * (1 if i % 2 else -1)), (u * W, t), (u * W + l * 0.6, t + 0.020 * (1 if i % 2 else -1))], 0.018, h, 1.0, (0.4, 0.4))

        def paint(u, v, P, n, h, L=L, W=W):
            c = G.hide(COAT, P, h, 100, 0.8, 0.75)
            c = c * (1 - 0.35 * step(0.006, 0.0, np.abs(u - 0.5) * W))[:, None]
            return dict(col=c, rough=0.60, metal=0.0)
        out.append(G.tube_part('sleeve_' + X, path, radii, ((20, 18), (12, 9)), (0.46, L), paint, [('clavicle_' + X, 0.8), ('chest', 0.45), ('upperarm_' + X, 1.0), ('forearm_' + X, 1.0)], lambda u, v, fine, F=F, W=W, L=L: F(u * W, v * L, wrap=W), density=0.75))
    out[1].share = out[0].share = 'sleeve'                                       # the right one wears the left one's paint
    return out


def vambrace(J):
    """Iron from under the elbow to the wrist: two halves, three straps on the inner side, a flared cuff; a plate over the knuckles."""
    el, wr, kn = (np.array(J[k + '_L']) for k in ('elbow', 'wrist', 'knuckle'))
    d, n = np.array(J.arm_dir), np.array(J.palm_normal)
    L = float(np.linalg.norm(wr - el))
    R = np.stack([d, [0, -1.0, 0], -n], 1).astype(np.float32)                    # along, front, off the back of the arm
    e32 = el.astype(np.float32)

    def fld(P):
        Q = (P - e32) @ R
        x = Q[:, 0]
        t = np.clip((x - 0.05) / (L - 0.05), 0, 1)
        r = 0.074 - 0.018 * t + 0.016 * step(0.80, 1.05, (x - 0.05) / (L - 0.05)) + 0.004 * np.exp(-((x - 0.058) / 0.006) ** 2)
        q = np.hypot(Q[:, 1], Q[:, 2] * 1.04) - r + 0.0012 * noise(P, 40, 111)
        q = q - 0.0035 * np.exp(-(Q[:, 1] / 0.006) ** 2) * (Q[:, 2] > 0)            # a keel along the back
        s = np.maximum(q, np.maximum(0.05 - x, x - L - 0.012))
        for a in (0.085, 0.150, 0.215):
            band = np.maximum(np.hypot(Q[:, 1], Q[:, 2] * 1.04) - r - 0.0045, np.abs(x - a) - 0.0085)
            s = np.minimum(s, band)
            for y in (0.9, -0.9):
                rr = 0.074 - 0.018 * (a - 0.05) / (L - 0.05) + 0.004
                s = np.minimum(s, C.ball(Q, (a, math.cos(y) * rr * (1 if y > 0 else -1), abs(math.sin(y)) * rr), 0.0062))
        # Knuckle plate, hinged on the cuff.
        k = Q - np.float32([L + 0.066, 0.0, 0.034])
        plate = C.box(k, (0.040, 0.043, 0.0060), 0.004)
        plate = np.maximum(plate, -(k[:, 2] + 0.010 - 0.0) - 0.02)
        s = np.minimum(s, plate)
        for y in (-0.030, -0.010, 0.010, 0.030):
            s = np.minimum(s, C.melt(C.ball(k, (0.030, y, 0.004), (0.013, 0.009, 0.009)), plate, 0.003))
        return s

    def paint(Q, N, b):
        q = (Q - el) @ R
        c, r = G.metal(Q, b, 0.0011, 112, IRON * 0.95, IRON_DARK, 0.55)
        strap = np.zeros(len(Q), bool)
        for a in (0.085, 0.150, 0.215):
            strap |= (np.abs(q[:, 0] - a) < 0.0088)
        rivet = (np.abs(np.arctan2(q[:, 2], np.abs(q[:, 1])) - 0.9) < 0.10)
        lea = G.hide(GLOVE * 1.2, Q, np.clip(b * 0.004, -0.4, 0.4), 113, 0.7, 0.7)
        on = strap & ~rivet
        return dict(col=np.where(on[:, None], lea, c), rough=np.where(on, 0.6, r), metal=np.where(on, 0.0, 0.9))
    lo, hi = G.box_of([el + d * 0.05, kn + d * 0.02], 0.098)
    core = lambda m: ((m - el) @ R[:, 0] < 0.055) | (np.hypot((m - el) @ R[:, 1], (m - el) @ R[:, 2]) > 0.040) | ((m - el) @ R[:, 0] > L)
    p = S.clay_part('vambrace_L', fld, lo, hi, 0.0040, paint, [('forearm_L', 1.0), ('hand_L', 1.0)], (1300, 400), keep_if=core, smart=60, adjacent=True, density=0.85)
    return [p, S.mirrored(p)]


def gloves(J):
    def paint(L, Q, N, b):
        c = G.hide(GLOVE, Q, np.clip(b * 0.004, -0.4, 0.4), 120, 0.9, 0.9)
        seam = step(0.0022, 0.0008, np.abs(L[:, 1] - 0.020 - 0.004 * np.sin(L[:, 0] * 60))) * (L[:, 0] < 0.09) * (L[:, 0] > 0)
        return dict(col=mix(c, THREAD * 0.7, seam * ((L[:, 0] * 160 % 1) < 0.6) * 0.7), rough=0.62, metal=0.0)
    return G.hands(J, paint, (1150, 480), density=0.95, k=1.12, wide=1.12, thick=1.22, slim=1.14)


# ------------------------------------------------------------------ belt, keys, lantern, the warden's key
def belts(J):
    out = [G.belt('belt', 1.005, 0.266, 0.208, -0.008, 0.032, rgb(0x54391f), 130, ((38, 4), (20, 2)), tilt=0.004, thick=0.008, size=(1.1, 0.09), stitch=THREAD)]
    bk = np.array([0.0, -0.228, 1.005])

    def buckle(P):
        Q = P - bk.astype(np.float32)
        s = C.box(Q, (0.043, 0.007, 0.040), 0.007)
        s = C.carve(s, C.box(Q, (0.028, 0.03, 0.025), 0.005), 0.002)
        s = np.minimum(s, C.limb(Q, (-0.034, -0.004, 0), (0.036, -0.008, 0), 0.0050, 0.0040))
        for x in (-0.036, 0.036):
            for z in (-0.032, 0.032):
                s = np.minimum(s, C.ball(Q, (x, -0.007, z), 0.0055))
        return s

    def iron(Q, N, b):
        c, r = G.metal(Q, b, 0.0012, 131, IRON, IRON_DARK, 0.4)
        return dict(col=c, rough=r, metal=0.9)
    out.append(S.clay_part('buckle', buckle, bk - [0.052, 0.022, 0.048], bk + [0.052, 0.016, 0.048], 0.0032, iron, 'hips', (420, 110)))

    # One broken key for each prisoner he has freed.
    rc = np.array([-0.282, -0.050, 0.925])
    keys = ((-0.70, 0.085), (-0.35, 0.060), (0.0, 0.095), (0.35, 0.055), (0.70, 0.078))
    ends = []
    for a, l in keys:
        top = rc + np.array([0.0, math.sin(a) * 0.046, -math.cos(a) * 0.046])
        dv = np.array([-0.10 * math.cos(a * 5), math.sin(a) * 0.45, -1.0])
        ends.append((top, top + dv / np.linalg.norm(dv) * l))

    def ring(P):
        Q = P - rc.astype(np.float32)
        s = np.sqrt((np.hypot(Q[:, 1], Q[:, 2]) - 0.048) ** 2 + Q[:, 0] ** 2) - 0.0048
        s = np.minimum(s, C.box(Q - np.float32([0.006, 0, 0.058]), (0.010, 0.013, 0.026), 0.004))
        for i, (a, e) in enumerate(ends):
            s = np.minimum(s, C.limb(P, a, e, 0.0052, 0.0046))
            s = np.minimum(s, np.abs(C.ball(P, a + (e - a) * 0.14, (0.0045, 0.0125, 0.0125))) - 0.0022)
            if i % 2 == 0:
                s = np.minimum(s, C.box(P - (e + np.array([0, 0.011, 0.010])).astype(np.float32), (0.0030, 0.0095, 0.0085), 0.001))
        return s

    def kp(Q, N, b):
        c, r = G.metal(Q, b, 0.0009, 133, BRASS, BRASS_DARK, 0.2)
        i, ri = G.metal(Q, b, 0.0009, 134, IRON, IRON_DARK, 0.9)
        q = Q - rc
        far = np.abs(np.hypot(q[:, 1], q[:, 2]) - 0.048) > 0.0062
        strap = q[:, 2] > 0.056
        c, r = np.where(far[:, None], i, c), np.where(far, ri, r)
        return dict(col=np.where(strap[:, None], GLOVE * 1.2, c), rough=np.where(strap, 0.6, r), metal=np.where(strap, 0.0, 0.9))
    lo, hi = G.box_of([rc] + [e for _, e in ends] + [rc + [0, 0, 0.085]], 0.018)
    lo[1], hi[1] = min(lo[1], rc[1] - 0.06), max(hi[1], rc[1] + 0.06)
    out.append(S.clay_part('broken_keys', ring, lo, hi, 0.0028, kp, [('hips', 1.0), ('thigh_R', 0.35)], (760, 240), smart=66))
    return out


def yoke():
    from heroes import brann as B
    h = np.array(B.HOOK)
    path = [(0.085, 0.215, 1.18), (0.125, 0.222, 1.40), (0.185, 0.215, 1.72), (0.262, 0.160, 2.02), (0.312, 0.062, 2.145), (0.332, -0.020, 2.160), (h[0], h[1] - 0.004, 2.128)]
    radii = [0.0165, 0.0170, 0.0165, 0.0155, 0.0140, 0.0115, 0.0075]

    def height(u, v, fine):
        tw = 0.0024 * np.sin(u * 2 * math.pi * 4 + v * 60) * step(0.20, 0.26, v) * step(0.62, 0.56, v)      # twisted iron in the middle
        return tw - 0.006 * step(0.97, 1.0, v)

    def paint(u, v, P, n, h_):
        c, r = G.metal(P, h_ * 90, 0.01, 140, IRON * 0.8, IRON_DARK, 0.6)
        return dict(col=c, rough=r, metal=0.9)
    rod = G.tube_part('yoke', path, radii, ((10, 26), (6, 12)), (0.10, 1.05), paint, 'chest', height, hint=(-1, 0, 0), density=0.8)
    # The harness that carries it: a plate on the back and two straps over it.
    m = np.array([0.075, 0.212, 1.36])

    def plate(P):
        Q = P - m.astype(np.float32)
        s = C.box(Q - np.float32([0.018, -0.012, 0]), (0.062, 0.016, 0.115), 0.010)
        for z in (0.075, -0.075):
            s = np.minimum(s, C.box(Q - np.float32([0.028, 0.006, z]), (0.045, 0.022, 0.014), 0.005))
        for x in (-0.030, 0.066):
            for z in (0.075, -0.075, 0.0):
                s = np.minimum(s, C.ball(Q, (x, 0.006, z), 0.0075))
        return s

    def pp(Q, N, b):
        q = Q - m
        iron = (np.abs(np.abs(q[:, 2]) - 0.075) < 0.0145) & (q[:, 1] > 0.004)
        c, r = G.metal(Q, b, 0.0012, 142, IRON, IRON_DARK, 0.6)
        return dict(col=np.where(iron[:, None], c, G.hide(rgb(0x54391f), Q, np.clip(b * 0.004, -0.4, 0.4), 143, 0.8, 0.7)), rough=np.where(iron, r, 0.6), metal=np.where(iron, 0.9, 0.0))
    return [rod, S.clay_part('yoke_plate', plate, m - [0.055, 0.045, 0.13], m + [0.095, 0.045, 0.13], 0.0045, pp, 'chest', (560, 150))]


def lantern():
    """Six bars of iron round a glass chimney, a smoke hood with a scalloped edge, a brass foot. The glass is the light."""
    from heroes import brann as B
    c = np.array(B.LANTERN_C)
    hk = np.array(B.HOOK)

    def fld(P):
        Q = P - c.astype(np.float32)
        a = np.arctan2(Q[:, 1], Q[:, 0])
        r = np.hypot(Q[:, 0], Q[:, 1])
        z = Q[:, 2]
        s = C.drum(Q - np.float32([0, 0, -0.070]), 0.064, 0.0105, 0.004)                         # foot
        s = C.melt(s, C.drum(Q - np.float32([0, 0, -0.088]), 0.040, 0.0085, 0.004), 0.006)
        s = np.minimum(s, C.ball(Q, (0, 0, -0.104), 0.0125))
        s = np.minimum(s, C.drum(Q - np.float32([0, 0, 0.066]), 0.062, 0.0075, 0.003))
        cone = np.maximum((r - (0.074 - 0.90 * np.clip(z - 0.072, 0, 0.05) - 0.25 * np.clip(z - 0.122, 0, 1))) * 0.75, np.maximum(0.072 - 0.004 * np.cos(a * 12) - z, z - 0.140))
        s = np.minimum(s, cone)
        s = np.minimum(s, C.drum(Q - np.float32([0, 0, 0.143]), 0.026, 0.0055, 0.003))           # the smoke cap
        s = np.minimum(s, C.ball(Q, (0, 0, 0.152), (0.017, 0.017, 0.011)))
        b = (a + math.pi / 6) % (math.pi / 3) - math.pi / 6
        bar = np.hypot(r * np.cos(b) - 0.057, r * np.sin(b)) - 0.0050
        s = np.minimum(s, np.maximum(bar, np.abs(z) - 0.070))
        s = np.minimum(s, np.maximum(np.hypot(r - 0.057, z + 0.004) - 0.0042, 0 * r - 1))         # a hoop round the bars
        return s

    def paint(Q, N, b):
        q = Q - c
        i, ri = G.metal(Q, b, 0.0011, 151, IRON * 0.8, IRON_DARK, 0.5)
        g, rg = G.metal(Q, b, 0.0011, 152, BRASS, BRASS_DARK, 0.1)
        gold = (q[:, 2] < -0.058) | ((q[:, 2] > 0.058) & (q[:, 2] < 0.0735)) | (q[:, 2] > 0.1365)
        col = np.where(gold[:, None], g, i)
        soot = step(0.075, 0.13, q[:, 2]) * 0.5
        glow = step(0.064, 0.030, np.hypot(q[:, 0], q[:, 1])) * 0.0
        return dict(col=mix(col, rgb(0x120d08), soot), rough=np.where(gold, rg, ri), metal=0.9)
    out = [S.clay_part('lantern', fld, c - [0.082, 0.082, 0.120], c + [0.082, 0.082, 0.170], 0.0036, paint, 'lantern_02', (1600, 860), smart=60, density=0.95)]
    glass = lambda u, v, fine: S.tube([c + [0, 0, -0.060], c + [0, 0, -0.054], c + [0, 0, -0.020], c + [0, 0, 0.025], c + [0, 0, 0.054], c + [0, 0, 0.060]], [0.018, 0.036, 0.046, 0.042, 0.032, 0.020], (0, -1, 0))(u, v)
    out.append(S.sheet('lantern_glass', glass, ((14, 7), (12, 5)), (0.2, 0.12), None, 'lantern_02', closed=True, slot=1))

    def link(P):
        s = np.full(len(P), 9.0, np.float32)
        for i, z in enumerate((2.108, 2.092)):
            Q = P - np.float32([hk[0], hk[1], z - 0.004])
            x, y = (Q[:, 0], Q[:, 1]) if i else (Q[:, 1], Q[:, 0])
            s = np.minimum(s, np.sqrt((np.hypot(x, np.maximum(np.abs(Q[:, 2]) - 0.006, 0)) - 0.0105) ** 2 + y ** 2) - 0.0034)
        return s

    def ip(Q, N, b):
        i, ri = G.metal(Q, b, 0.0009, 153, IRON * 0.8, IRON_DARK, 0.5)
        return dict(col=i, rough=ri, metal=0.9)
    out.append(S.clay_part('lantern_link', link, (hk[0] - 0.02, hk[1] - 0.02, 2.064), (hk[0] + 0.02, hk[1] + 0.02, 2.130), 0.0024, ip, 'lantern_01', (260, 70)))
    return out


def key(J):
    """The old warden's key: a trefoil bow worn by one hand, a collar of brass, a shaft as thick as a thumb, a bit cut for a door that is gone."""
    from heroes import brann as B
    g = np.array(B.GRIP_R)
    KL = B.KEY_LEN

    def fld(P):
        Q = P - g.astype(np.float32)
        y, x, z = Q[:, 1], Q[:, 0], Q[:, 2]
        q = np.stack([x, z], 1)
        r = 0.0135 + 0.0012 * np.sin(y * 210) * (np.abs(y) < 0.062)                              # the cord of the grip
        s = np.maximum(np.hypot(x, z) - r, np.maximum(-0.085 - y, y - KL))
        for y0, a, b in ((-0.080, 0.0235, 0.0065), (-0.066, 0.0195, 0.005), (0.072, 0.0205, 0.0060), (0.52, 0.0175, 0.005), (KL - 0.125, 0.0195, 0.006)):
            s = C.melt(s, np.maximum(np.hypot(x, z) - a, np.abs(y - y0) - b), 0.004)
        for y0, z0 in ((-0.128, 0.034), (-0.128, -0.034), (-0.178, 0.0)):                          # the bow: three rings
            s = C.melt(s, np.sqrt((np.hypot(y - y0, z - z0) - 0.0285) ** 2 + (x * 0.9) ** 2) - 0.0098, 0.006)
        s = C.melt(s, C.ball(Q, (0, -0.140, 0), (0.013, 0.014, 0.014)), 0.006)
        bit = C.box(Q - np.float32([0, KL - 0.060, -0.050]), (0.0105, 0.046, 0.042), 0.003)
        for y0, z0, a, b in ((KL - 0.082, -0.092, 0.0075, 0.022), (KL - 0.040, -0.092, 0.0075, 0.030), (KL - 0.012, -0.050, 0.012, 0.007), (KL - 0.062, -0.040, 0.007, 0.010)):
            bit = C.carve(bit, C.box(Q - np.float32([0, y0, z0]), (0.05, a, b), 0.001), 0.0015)
        s = C.melt(s, bit, 0.003)
        return np.minimum(s, C.ball(Q, (0, KL + 0.002, 0), (0.0165, 0.014, 0.0165)))

    def paint(Q, N, b):
        q = Q - g
        c, r = G.metal(Q, b, 0.0012, 161, IRON * 0.95, IRON_DARK, 0.55)
        bc, br = G.metal(Q, b, 0.0012, 162, BRASS, BRASS_DARK, 0.1)
        gold = ((np.abs(q[:, 1] + 0.080) < 0.0075) | (np.abs(q[:, 1] - 0.072) < 0.007) | (np.abs(q[:, 1] - KL + 0.125) < 0.007)) & (np.hypot(q[:, 0], q[:, 2]) > 0.0150)
        cord = np.abs(q[:, 1]) < 0.0605
        c, r = np.where(gold[:, None], bc, c), np.where(gold, br, r)
        lea = G.hide(GLOVE * 1.1, Q, 0 * b, 163, 0.5, 0.5) * (0.62 + 0.38 * np.sin(q[:, 1] * 210 * 2))[:, None]
        return dict(col=np.where(cord[:, None], lea, c), rough=np.where(cord, 0.7, r), metal=np.where(cord, 0.0, 0.9))
    return [S.clay_part('key', fld, g + [-0.030, -0.222, -0.100], g + [0.030, KL + 0.022, 0.078], 0.0036, paint, 'key', (1450, 480), smart=62, density=0.85)]


def bust():
    from heroes import brann as B
    return bust_head() + helm() + collar() + pauldron(B.J)


def body(J):
    k = J
    return (coat() + apron() + chain() + sleeves(k) + vambrace(k) + gloves(k) + belts(k)
            + G.trousers(k, TROUSER, [(0.108, 0.112), (0.108, 0.112), (0.094, 0.098), (0.078, 0.084), (0.082, 0.086), (0.072, 0.076)], lods=((16, 14), (10, 8)), density=0.45, low=0.19)
            + G.boots(k, BOOT, rgb(0x1c140e), k=1.16, top=0.330, wide=1.10, budget=(1050, 420), cap=IRON * 0.8, density=0.65)
            + yoke() + lantern() + key(k))


def parts(J=None):
    from heroes import brann as B
    J = J or B.J
    return bust() + body(J)
