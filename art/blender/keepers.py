"""The faces of the Hearth's two keepers, for their screens: Garrow Vane, the Threadsmith, and Sel Marrow, the Echo Peddler.

    .venv-blender/bin/python art/blender/keepers.py [garrow] [sel] [--out DIR] [--size 512] [--samples 96]

Busts in the clay of the heroes (kzs/): only pictures come out of here (public/portraits/garrow.png, sel.png); in the world the two are the
small figures of src/render/hearthView.ts, whose colors these follow (src/data/artDirection.ts, `garrow` and `sel`).
Metres, z up, facing -y, left is +x; a head is 23 units from chin to crown.
"""
from __future__ import annotations

import argparse
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402
import numpy as np  # noqa: E402

from kzs import clay as C  # noqa: E402
from kzs import figure as G  # noqa: E402
from kzs import head as H  # noqa: E402
from kzs import look as L  # noqa: E402
from kzs import part as S  # noqa: E402
from kzs.part import mix, noise, rgb, rough_noise, step  # noqa: E402

AT = np.array([0.0, -0.014, 1.650])


class Bust:
    """Forms and lines put straight into the scene, painted corner by corner: a picture needs no light model and no texture."""

    def __init__(self, unit):
        self.u, self.objects = unit, []

    def clay(self, fld, lo, hi, cell, paint, scale=1.0, at=(0, 0, 0), keep=None, seam=0.0):
        V, F = C.skin(fld, lo, hi, cell)
        if keep:
            V, F = S.keep(V, F, keep)
        V = C.onto(fld, V.astype(np.float32), cell * 0.35, 3, cell).astype(np.float32)
        N = C.facing(fld, V, cell * 0.35)
        if seam:                                                               # a mirrored form has a crease along its middle
            k = np.clip(np.abs(V[:, 0]) / seam, 0, 1)
            N[:, 0] *= k * k * (3 - 2 * k)
        d = paint(V, N, C.bend(fld, V, cell * 0.6))
        if 'relief' in d:
            h, e = d['relief'], cell * 0.4
            g = np.stack([(h(V + q) - h(V - q)) / (2 * e) for q in np.eye(3, dtype=np.float32) * e], 1)
            N = N - (g - N * (g * N).sum(1, keepdims=True))
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        self._put(V * scale + np.asarray(at, float), F, d, N)

    def head(self, person, shape=None, more=None):
        """The head of the heroes' kit, as it is painted there."""
        kept = {}
        real = S.clay_part
        S.clay_part = lambda name, fld, lo, hi, cell, paint, *a, **k: kept.update(fld=fld, paint=paint)
        try:
            G.head_part(person, (0, 0), shape=shape, more=more, keys=False)
        finally:
            S.clay_part = real
        self.clay(kept['fld'], (-9.6, -13, -6.5), (9.6, 11.5, 24), 0.095, kept['paint'], self.u, person.at, seam=0.5)
        for p in G.eyes(person):
            self.part(p, None if p.name.startswith('eye') else np.ones(3) * 3.0)

    def part(self, p, glow=None):
        m = p.lods[0]
        uv = np.zeros((len(m.v), 2))
        for f, c in zip(m.f, m.uv):
            uv[list(f)] = c
        if glow is not None:
            return self.light(m.v, m.f, glow, 1.0)
        q = p.truth(np.asarray(m.v, float), np.tile([0.0, -1, 0], (len(m.v), 1)), uv)
        self._put(m.v, m.f, q, None)

    def sheet(self, surf, paint, nu, nv, size):
        """A surface of two numbers, closed round u, at the density of its paint."""
        self.part(S.sheet('s', surf, ((nu, nv), None), size, paint, 'x', closed=True))

    def rope(self, path, radius, color, rough=0.7, metal=0.0, glow=None, around=8, along=48):
        base = S.tube(path, [radius] * len(path), (0.05, -1, 0.02))
        U, V = np.meshgrid(np.arange(around) / around, np.linspace(0, 1, along), indexing='xy')
        P = base(U.ravel(), V.ravel())
        F = [(j * around + i, j * around + (i + 1) % around, (j + 1) * around + (i + 1) % around, (j + 1) * around + i) for j in range(along - 1) for i in range(around)]
        if glow is not None:
            return self.light(P, F, color, glow)
        c = np.repeat(np.asarray(color)[None], len(P), 0) * (0.82 + 0.18 * np.sin(V.ravel() * 260 + U.ravel() * 6.28))[:, None]
        self._put(P, F, dict(col=c, rough=rough, metal=metal), None)

    def light(self, V, F, color, strength):
        o = L.add(V, F, np.asarray(color, float), 0.4)
        b = o.data.materials[0].node_tree.nodes['Principled BSDF']
        b.inputs['Emission Color'].default_value = (*[float(x) for x in np.clip(color, 0, 1)], 1)
        b.inputs['Emission Strength'].default_value = strength
        return o

    def glass(self, V, F, tint):
        o = L.add(V, F, np.asarray(tint, float), 0.05)
        b = o.data.materials[0].node_tree.nodes['Principled BSDF']
        b.inputs['Transmission Weight'].default_value = 1.0
        b.inputs['IOR'].default_value = 1.12
        return o

    def _put(self, V, F, d, N):
        flat = lambda x: float(np.median(np.broadcast_to(x, (len(V),))))
        L.add(V, F, np.clip(d['col'], 0, 1), flat(d['rough']), flat(d['metal']), normals=N)


def off_ear(P):
    return step(1.7, 2.7, np.hypot((P[:, 1] - 1.2) / 1.2, (P[:, 2] - 10.0) / 1.55)) * step(-9.2, -7.4, -np.abs(P[:, 0]) - 0.0) + (np.abs(P[:, 0]) < 5.8)


# ------------------------------------------------------------------ Garrow Vane
G_SKIN, G_RED, G_LIP = rgb(0xb07a5c), rgb(0xa3563f), rgb(0x8c5546)
G_HAIR, G_GREY = rgb(0x33251f), rgb(0x6d625a)
APRON, SHIRT = rgb(0x4d3426), rgb(0x9a8a74)
STEEL, STEEL_DARK = rgb(0x7a7f8a), rgb(0x24262c)
BRASS, BRASS_DARK = rgb(0xb8924c), rgb(0x4b3718)
THREAD = rgb(0xb49cff)

GARROW = G.Person(face=H.Face(smooth=True, dome=True, skull=(7.35, 9.3, 7.6), face_w=5.65, cheek=(4.8, 8.9), cheek_out=1.0, hollow=0.12, flesh=0.95, chin=(1.35, 8.35, 1.7), chin_up=0.4, brow=0.60, brow_z=12.9,
                              eye=(3.20, 11.05), eye_r=1.38, eye_y=-5.72, open=(1.62, 0.44, 0.36), tilt=-0.04, nose=(0.72, 10.5, 7.7), nose_tip=1.12, nostril=1.32, hump=0.15, mouth=(2.35, 4.75),
                              lips=(0.34, 0.52), smile=0.30, ear=1.12, neck=5.1, cords=0.0, ear_x=7.2, holes=1.0, socket=0.95),
                  unit=0.0129, at=tuple(AT), skin=G_SKIN, red=G_RED, lip=G_LIP, hair=G_HAIR, tired=0.26, brow_weight=1.12, brow_arch=0.62, lash=0.5, iris=rgb(0x6a4a2a), iris_dark=rgb(0x1c1008), veins=0.35, glint=True, crease=0.26)


def comb(P, k=1.0):
    """Hair by hair, gathered in tufts, falling from the middle of the face."""
    a = np.arctan2(P[:, 0], -P[:, 1] - 1.0) * 8.0
    w = 0.9 * noise(P, 0.35, 31) + 0.35 * noise(P, 0.9, 32)
    s = 0.6 * np.sin((a + w + 0.10 * P[:, 2] * np.sign(P[:, 0])) * 2.1) + 0.4 * np.sin((a * 1.7 - w * 1.3 + P[:, 2] * 0.3) * 2.6)
    return s + k * 0.35 * np.sin((a + 0.7 * w) * 9.0)


def g_beard(P):
    """How deep the beard stands: full, square, cut by the heat of the forge, a clean upper cheek."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    line = 6.1 + 0.26 * np.clip(x - 2.6, 0, 9) ** 1.9 + 0.35 * noise(P, 0.9, 36)
    side = step(line + 0.9, line - 1.1, z) * step(2.8, 0.6, y) * step(-5.5, -3.0, z + 0.4 * np.clip(y + 7, 0, 9) * -1 + 6 * (y > -2))
    mouth = step(1.30, 0.92, np.hypot(x / 2.25, (z - 4.70) / 0.86))
    top = 6.55 - 0.16 * x - 0.10 * np.clip(x - 1.6, 0, 4) ** 2
    foot = 5.36 - 0.06 * x - 0.42 * np.clip(x - 1.5, 0, 4) ** 1.6
    lip = step(top + 0.25, top - 0.25, z) * step(foot - 0.25, foot + 0.2, z) * step(3.9, 2.8, x) * (y < -5.0)
    chin = np.exp(-((x / 3.9) ** 2 + ((z - 0.4) / 3.0) ** 2)) * step(-0.5, -4.0, y)
    return np.maximum(side * (1 - mouth) * (0.55 + 2.2 * chin), lip * 0.80) * np.clip(off_ear(P), 0, 1)


def g_scalp(P):
    """Hair pulled back from a high brow into a short tail: its depth over the skull."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    edge = 17.9 - 0.10 * x ** 1.5 - 1.15 * np.clip(y + 4.2, 0, 3.2) - 3.6 * step(-0.5, 2.4, y)
    burn = step(5.2, 6.0, x) * step(9.0, 10.5, z) * step(-3.8, -2.8, y) * step(0.4, -0.6, y)
    return np.maximum(step(edge - 0.35, edge + 1.30, z + 0.45 * np.sin(np.arctan2(x, 6.0) * 46 + 2 * noise(P, 0.6, 71)) + 0.25 * noise(P, 1.2, 71)), burn * 0.6) * np.clip(off_ear(P), 0, 1)


def g_shape(raw):
    def fld(P):
        d = raw(P)
        M = C.mirror(P)
        d = C.press(d, M, (3.2, -7.4, 9.65), (1.5, 1.6, 0.55), -0.13)
        d = C.press(d, M, (3.3, -7.4, 9.10), (1.7, 1.6, 0.40), 0.08)
        for i in range(3):
            d = C.press(d, M, (0, -8.4, 14.7 + i * 0.95), (4.4, 2.6, 0.28), 0.08)
        d = C.press(d, M, (0.6, -8.6, 12.9), (0.30, 1.6, 0.8), 0.12)
        for i, (dx, dz) in enumerate(((0.0, 0.35), (0.15, 0.0), (0.0, -0.35))):  # the corners of eyes that have squinted at embers for years
            d = C.press(d, M, (5.35 + dx, -5.2, 10.9 + dz), (0.9, 1.4, 0.13), 0.09)
        back = np.sin((np.arctan2(M[:, 0], M[:, 2] - 13) * 9 + 0.8 * noise(P, 0.5, 72)) * 2.2)
        d = d - g_beard(P) * (1.0 + 0.24 * comb(P)) - g_scalp(P) * (0.75 + 0.16 * back)
        return d
    return fld


def g_paint(Q, N, b, c, rough, d):
    x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
    beard, top = g_beard(Q), g_scalp(Q)
    s = comb(Q) * 0.36 + 0.5
    back = 0.5 + 0.5 * np.sin((np.arctan2(x, z - 13) * 9 + 0.8 * noise(Q, 0.5, 72)) * 6.6 + noise(Q, 1.5, 73))
    # Soot where a forearm wipes the brow, the red of the fire on nose and cheeks.
    soot = np.clip(1.5 * rough_noise(Q, 0.55, 74) + 0.05, 0, 1) * (np.exp(-(((Q[:, 0] - 3.4) / 2.6) ** 2 + ((z - 15.6) / 1.3) ** 2)) + 0.75 * np.exp(-(((Q[:, 0] + 4.6) / 1.7) ** 2 + ((z - 8.9) / 1.5) ** 2))) * (y < -3)
    c = mix(c, G_SKIN * 0.24, soot)
    c = mix(c, G_RED, 0.20 * np.exp(-(((x - 4.1) / 2.0) ** 2 + ((z - 8.6) / 1.5) ** 2)) * (y < -4))
    burn = np.hypot((Q[:, 0] + 3.9) / 0.9, (z - 14.6) / 0.35) < 1                                # an old spark's mark over the right brow
    c = np.where((burn & (y < -4))[:, None], mix(c, G_SKIN * 1.35, 0.6), c)
    grey = np.exp(-(((x - 2.6) / 1.0) ** 2 + ((z - 1.6) / 3.0) ** 2)) * 0.75 + 0.30 * step(6.0, 7.0, x) * step(13.5, 11.0, z)
    hair = mix(G_HAIR * (0.45 + 0.95 * s)[:, None], G_GREY * (0.5 + 0.8 * s)[:, None], grey)
    c = mix(c, hair, step(0.04, 0.22, beard + 0.05 * (s - 0.5)))
    c = mix(c, G_HAIR * (0.45 + 0.95 * back)[:, None], step(0.06, 0.34, top))
    d['relief'] = lambda W: 0.012 * noise(W, 4.0, 11) + 0.09 * step(0.04, 0.24, g_beard(W)) * comb(W)
    return c, rough


def torso(P, wide, deep, slope, chest):
    M = P.copy()
    M[:, 0] = np.sqrt(P[:, 0] ** 2 + 0.018 ** 2)                               # mirrored without a crease down the breastbone
    d = C.ball(M, (0, 0.022, 1.300), (wide * 0.92, deep, 0.300))
    d = C.melt(d, C.limb(M, (0.04, 0.026, 1.545), (wide * 0.92, 0.030, 1.545 - slope), 0.070, 0.100), 0.09)
    d = C.melt(d, C.limb(M, (wide * 0.92, 0.030, 1.545 - slope), (wide * 1.16, 0.020, 1.20), 0.098, 0.084), 0.05)
    return C.melt(d, C.ball(M, (chest[0], chest[1], 1.395), (0.115, 0.085, 0.095)), 0.07)


def garrow():
    B = Bust(GARROW.unit)
    B.head(GARROW, g_shape, g_paint)
    # The shirt: heavy undyed linen, open at the throat, its folds pulled from the neck to the arms.
    body = lambda P: torso(P, 0.285, 0.165, 0.085, (0.105, -0.075))

    def folds(P):
        a = np.arctan2(P[:, 0], 1.60 - P[:, 2])
        return 0.0045 * np.sin(a * 17 + 1.6 * noise(P, 9, 81)) * step(0.05, 0.16, np.abs(P[:, 0])) + 0.004 * noise(P, 16, 82) + 0.0055 * np.sin(P[:, 2] * 75 + 5 * noise(P, 7, 83)) * step(0.27, 0.34, np.abs(P[:, 0]))

    def shirt(P):
        d = body(P) - 0.012 - folds(P)
        vee = np.maximum(np.abs(P[:, 0]) - 0.052 * step(1.425, 1.56, P[:, 2]) - 0.006, 1.425 - P[:, 2])
        d = C.carve(d, np.maximum(vee, P[:, 1] - 0.02), 0.012)
        return np.maximum(d, C.ball(P, (0, 0.012, 1.60), (0.076, 0.082, 0.090)) * -1)
    B.clay(shirt, (-0.46, -0.24, 1.18), (0.46, 0.24, 1.68), 0.0036,
           lambda Q, N, b: dict(col=S.cloth(SHIRT, Q, b * 0.012, wear=0.35, dirt=0.75, seed=84), rough=0.95, metal=0.0, relief=lambda W: 0.0005 * np.sin(W[:, 0] * 1500) * np.sin(W[:, 2] * 1500)))
    # The skin of the throat under it.
    B.clay(lambda P: C.melt(body(P) - 0.004, C.limb(P, (0, 0.012, 1.50), (0, 0.004, 1.66), 0.070, 0.062), 0.05), (-0.16, -0.20, 1.38), (0.16, 0.14, 1.64), 0.005,
           lambda Q, N, b: dict(col=G_SKIN * (0.86 + 0.10 * rough_noise(Q, 20, 85))[:, None], rough=0.7, metal=0.0))
    # The band of the neck, turned and undone.
    def band(P):
        q = P - np.array([0, 0.014, 1.578], np.float32)
        q[:, 2] -= 0.30 * q[:, 1]
        r = np.hypot(q[:, 0] / 0.084, q[:, 1] / 0.088)
        d = np.maximum((np.abs(r - 1 - 2.2 * np.clip(q[:, 2], -1, 1)) - 0.050) * 0.084, np.abs(q[:, 2]) - 0.021)
        gap = np.maximum(np.abs(P[:, 0]) - 0.047 - 0.5 * np.clip(P[:, 2] - 1.55, -1, 1), P[:, 1] + 0.02)
        return C.carve(d, gap, 0.008) - 0.0022 * noise(P, 26, 86) - 0.002
    B.clay(band, (-0.15, -0.14, 1.51), (0.15, 0.15, 1.66), 0.0028, lambda Q, N, b: dict(col=S.cloth(SHIRT * 1.05, Q, b * 0.010, seed=87), rough=0.95, metal=0.0))

    # The apron: one hide over the chest, a doubled edge, two straps with brass rivets.
    def bib(P):
        shell = np.abs(body(P) - 0.023 - 0.5 * folds(P)) - 0.0045
        return shell
    def cut(P):
        x, z = np.abs(P[:, 0]), P[:, 2]
        top = 1.452 - 0.6 * np.clip(x - 0.10, 0, 1) ** 1.2
        panel = np.maximum(x - (0.135 + 0.55 * np.clip(1.40 - z, 0, 1)), z - top)
        strap = np.abs(x - 0.118 - 0.10 * np.clip(z - 1.45, 0, 1)) - 0.020
        return np.minimum(np.maximum(panel, P[:, 1] - 0.02), np.maximum(strap, 1.40 - z)), panel
    def apron(P):
        k, panel = cut(P)
        d = np.maximum(bib(P), k)
        rim = np.maximum(bib(P) - 0.0022, np.maximum(panel, -panel - 0.012))
        d = np.minimum(d, np.maximum(rim, P[:, 1] - 0.02))
        M = C.mirror(P)
        for p in ((0.118, 1.430), (0.128, 1.32)):
            y = -0.17
            r = np.hypot(M[:, 0] - p[0], M[:, 2] - p[1])
            d = np.minimum(d, np.maximum(np.maximum(bib(P) - 0.006, r - 0.0095), P[:, 1] - 0.0))
        return d
    def leather(Q, N, b):
        c = G.hide(APRON, Q, b * 0.010, 88, 0.8, 0.7)
        M = C.mirror(Q)
        _, panel = cut(Q)
        stitch = step(0.0014, 0.0007, np.abs(panel + 0.016)) * (np.sin((Q[:, 2] + Q[:, 0]) * 620) > -0.2)
        c = mix(c, rgb(0xb79c6c), stitch * (Q[:, 1] < 0) * 0.8)
        r = np.minimum(np.hypot(M[:, 0] - 0.118, M[:, 2] - 1.430), np.hypot(M[:, 0] - 0.128, M[:, 2] - 1.32))
        m, _ = G.metal(Q, b, 0.003, 89, BRASS, BRASS_DARK, 0.1)
        return dict(col=np.where(((r < 0.0098) & (Q[:, 1] < 0))[:, None], m * 1.2, c), rough=0.58, metal=0.0)
    B.clay(apron, (-0.30, -0.24, 1.18), (0.30, 0.16, 1.68), 0.0028, leather)

    # A hank of prison thread over his left shoulder: many turns, alive with the light of the Loom.
    rng = np.random.default_rng(7)
    for i in range(26):
        a, r = rng.uniform(0, 6.283), 0.017 * math.sqrt(rng.uniform(0, 1))
        dx, dz = r * math.cos(a), r * math.sin(a)
        j = lambda k: rng.normal(0, 0.0016)
        path = [(0.205 + dx + j(0), -0.215 + 0.4 * dz, 1.17), (0.195 + dx, -0.212 + 0.4 * dz + j(0), 1.30 + j(0)), (0.180 + dx + j(0), -0.180 + dz, 1.43), (0.172 + dx, -0.110 + dz, 1.545 + 0.5 * dz), (0.172 + dx, 0.0 + j(0), 1.608 + dz), (0.180 + dx, 0.13, 1.56 + dz)]
        warm = 0.30 + 0.70 * rng.uniform()
        B.rope(path, 0.0026, THREAD * warm, glow=0.10 + 0.55 * rng.uniform() ** 2, along=60)
    for z in (1.445,):                                                        # the cord that ties it
        ring = [(0.183 + 0.026 * math.cos(t), -0.182 + 0.024 * math.sin(t), z + 0.004 * math.sin(t)) for t in np.linspace(0, 6.6, 14)]
        B.rope(ring, 0.0042, rgb(0x8a6a42))

    # His hammer, on the right shoulder: square face, straight peen, a handle dark with use.
    e = np.array([-0.120, -0.330, 1.10]), np.array([-0.268, 0.020, 1.735])
    axis = (e[1] - e[0]) / np.linalg.norm(e[1] - e[0])
    X = np.cross(axis, [0, 1, 0]); X /= np.linalg.norm(X)
    Y = np.cross(axis, X)
    R = np.stack([X, Y, axis], 1)
    top = e[1]

    def hammer(P):
        q = C.turned(P, top, R)
        d = C.box(q * np.array([1, 1, 1], np.float32), (0.036, 0.074, 0.034), 0.007)
        face = C.box(q - np.array([0, -0.082, 0], np.float32), (0.042, 0.014, 0.040), 0.006)
        peen = np.maximum(C.box(q - np.array([0, 0.095, 0], np.float32), (0.036, 0.034, 0.034), 0.004), (np.abs(q[:, 2]) + 0.80 * (q[:, 1] - 0.075) - 0.034) * 0.75)
        return np.minimum(np.minimum(d, face), peen) + 0.0010 * noise(P, 60, 91)

    def iron(Q, N, b):
        c, r = G.metal(Q, b, 0.0022, 92, STEEL, STEEL_DARK, 0.35)
        return dict(col=c, rough=0.42, metal=0.85, relief=lambda W: 0.0007 * noise(W, 160, 93))
    B.clay(hammer, top - 0.15, top + 0.15, 0.0030, iron)

    def haft(P):
        q = C.turned(P, top, R)
        t = np.clip(-q[:, 2] / 0.6, 0, 1)
        return np.maximum(np.hypot(q[:, 0] / 1.0, q[:, 1] / 1.25) - (0.0150 + 0.004 * np.sin(t * 5)), np.abs(q[:, 2] + 0.33) - 0.38)
    B.clay(haft, (-0.32, -0.36, 1.08), (-0.08, 0.10, 1.80), 0.0032, lambda Q, N, b: dict(col=G.wood(Q, axis, b, 0.004, 94, rgb(0x7a5232), rgb(0x3a2214)), rough=0.55, metal=0.0))
    return dict(at=(-0.018, -0.02, 1.690), tall=0.680, yaw=24, key=(1.0, 0.86, 0.70))


# ------------------------------------------------------------------ Sel Marrow
S_SKIN, S_RED, S_LIP = rgb(0xb58c74), rgb(0xa65e52), rgb(0x9a4c50)
S_HAIR, S_LIGHT = rgb(0x8d8792), rgb(0xe6e0ea)
ROBE, ROBE_IN, HAT = rgb(0x6d5578), rgb(0x9a8668), rgb(0x4a3d56)
JAR = rgb(0xcdbcff)

SEL = G.Person(face=H.Face(smooth=True, skull=(6.75, 8.9, 7.5), face_w=4.90, cheek=(4.7, 9.1), cheek_out=1.15, hollow=0.46, flesh=0.35, chin=(0.50, 8.6, 1.2), chin_up=0.75, brow=0.26, brow_z=13.05,
                           eye=(3.10, 11.05), eye_r=1.40, eye_y=-5.72, open=(1.74, 0.46, 0.36), tilt=0.28, nose=(0.42, 10.7, 7.75), nose_tip=0.78, nostril=0.95, hump=0.30, mouth=(2.15, 4.85),
                           lips=(0.42, 0.60), smile=0.42, ear=0.92, neck=3.1, cords=0.25, ear_x=6.8, holes=0.9, socket=1.0),
               unit=0.0112, at=tuple(AT), skin=S_SKIN, red=S_RED, lip=S_LIP, hair=rgb(0x6d6672), tired=0.20, brow_weight=0.55, brow_arch=1.20, lash=0.85, iris=rgb(0x8f7fd0), iris_dark=rgb(0x241a46), veins=0.15, lid_shade=0.5, glint=True, crease=0.24)


def s_shape(raw):
    def fld(P):
        d = raw(P)
        M = C.mirror(P)
        d = C.press(d, M, (3.2, -7.4, 9.70), (1.4, 1.6, 0.50), -0.10)
        g = np.clip((M[:, 2] - 4.6) / 3.0, 0, 1)                               # the lines of a mouth that smiles at every bargain
        d = d + 0.10 * np.exp(-((M[:, 0] - (3.2 - 1.2 * g)) / 0.32) ** 2) * (M[:, 2] > 4.4) * (M[:, 2] < 7.7) * (P[:, 1] < -5.5)
        for dz in (0.40, 0.02, -0.36):
            d = C.press(d, M, (5.15, -5.0, 11.05 + dz), (0.9, 1.4, 0.12), 0.08)
        return d
    return fld


def s_paint(Q, N, b, c, rough, d):
    x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
    front = y < -4.5
    g = lambda cx, cz, rx, rz: np.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2)) * front
    c = mix(c, rgb(0xb0605a), 0.22 * g(4.1, 7.9, 1.8, 1.2))
    ex, ez = x - SEL.face.eye[0], z - SEL.face.eye[1]
    hi, lo = H._lid_line(SEL.face, ex)
    c = mix(c, rgb(0x5a3f6c), step(1.5, 0.2, ez - hi) * step(-0.12, 0.05, ez - hi) * step(3.0, 1.8, np.abs(ex - 0.2)) * front * 0.50)      # plum on the lids, like her robe
    # Three dots of silver under the left eye: the mark of those who trade in echoes.
    for i in range(3):
        p = np.hypot(Q[:, 0] - 3.1 - 0.62 * i, z - 8.95 - 0.16 * i * i) - (0.17 - 0.02 * i)
        c = mix(c, rgb(0xe8e2ff), step(0.05, -0.04, p) * front)
    c = mix(c, rgb(0xf2cdb6), np.clip(0.6 * g(4.7, 9.6, 1.2, 0.5) + 0.7 * g(0, 9.4, 0.24, 1.6), 0, 1) * 0.35)
    return c, rough - 0.06


def jar(B, at, k=1.0, cord=None):
    """A little glass with a cork and a voice in it, on a cord."""
    x, y, z = at
    if cord is not None:
        B.rope([(x, y, z + 0.028 * k), (x + 0.001, y, z + (cord - z) * 0.5), (x, y, cord)], 0.0013, rgb(0xa88a58), along=8, around=6)
    def lathe(prof, n=28):
        prof = np.asarray(prof, float) * k
        a = np.arange(n) / n * 2 * math.pi
        V = np.concatenate([np.stack([r * np.cos(a) + x, r * np.sin(a) + y, np.full(n, h) + z], 1) for r, h in prof])
        F = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)]
        return V, F
    V, F = lathe([(0.0005, -0.026), (0.015, -0.026), (0.0185, -0.021), (0.0190, 0.004), (0.0165, 0.011), (0.0110, 0.015), (0.0110, 0.020)])
    B.glass(V, F, rgb(0xe6defa))
    V, F = lathe([(0.0005, 0.013), (0.0098, 0.013), (0.0104, 0.027), (0.0005, 0.028)])
    L.add(V, F, rgb(0x8a6440), 0.9)
    V, F = lathe([(0.0118, 0.0155), (0.0126, 0.0165), (0.0126, 0.0185), (0.0118, 0.0195)])
    L.add(V, F, BRASS, 0.35, 0.9)
    # The echo: a curl of light that rises and turns on itself.
    t = np.linspace(0, 1, 12)
    B.rope([(x + 0.0105 * k * (1 - 0.55 * s) * math.cos(9 * s + x * 60), y + 0.0105 * k * (1 - 0.55 * s) * math.sin(9 * s + x * 60), z + k * (-0.021 + 0.030 * s)) for s in t], 0.0019 * k, JAR * 0.95, glow=1.5, along=40)


def sel():
    B = Bust(SEL.unit)
    B.head(SEL, s_shape, s_paint)
    U = SEL.unit
    # Hair: grey, parted, drawn down under the hat; a long plait over her left shoulder.
    def hood(P):
        M = C.mirror(P)
        d = C.ball(M, (0, 1.0, 14.3), (7.75, 9.6, 8.6))
        d = C.melt(d, C.limb(M, (6.3, -0.8, 14.0), (5.9, 1.8, 5.5), 1.9, 1.5), 1.6)
        edge = 16.9 - 0.62 * np.clip(M[:, 0], 0, 9) - 0.030 * M[:, 0] ** 2          # falls from the parting over the temples
        face = np.maximum(M[:, 1] + 2.4 - 0.42 * np.clip(M[:, 0] - 4.0, 0, 5), M[:, 2] - edge)
        d = C.carve(d, face, 0.5)
        a = M[:, 0] * 1.1 + 0.30 * M[:, 2] * np.sign(M[:, 0]) + 0.5 * noise(P, 0.5, 101)
        return d - 0.10 * np.sin(a * 5.0) - 0.05 * np.sin(a * 12)
    def hair_paint(Q, N, b):
        x = np.abs(Q[:, 0])
        a = x * 1.1 + 0.30 * Q[:, 2] + 0.5 * noise(Q, 0.5, 101)
        s = 0.5 + 0.5 * np.sin(a * 22 + noise(Q, 1.3, 102) * 2)
        c = mix(S_HAIR * (0.45 + 0.6 * s)[:, None], S_LIGHT, (0.20 + 0.45 * s) * (0.5 + 0.5 * noise(Q, 0.45, 103)))
        return dict(col=c * (1 - 0.5 * np.clip(-b * 0.35, 0, 1))[:, None], rough=0.5, metal=0.0)
    B.clay(hood, (-10, -11, 1), (10, 12, 22), 0.16, hair_paint, U, AT)
    way = [(5.9, 1.2, 7.5), (7.6, 0.4, 3.0), (8.8, -3.2, -2.5), (9.6, -8.2, -8.0), (9.4, -11.8, -14.5), (8.9, -13.0, -22.0), (8.7, -13.0, -31.0)]
    P0 = G.Plait(way, 3.3, 3.4, lambda P: np.stack([P[:, 0] * 0 + 0.5, P[:, 1] * 0 - 1.0, P[:, 0] * 0 + 0.25], 1))
    def plait(P):
        d, k = P0.near(P)
        s, _ = P0.strands(P, k)
        return d - 0.10 * s
    def plait_paint(Q, N, b):
        d, k = P0.near(Q)
        s, a = P0.strands(Q, k)
        f = 0.5 + 0.5 * np.sin(a * 24 + P0.t[k] * 90)
        c = mix(S_HAIR * (0.5 + 0.6 * f)[:, None], S_LIGHT, 0.15 + 0.5 * f * (0.5 + 0.5 * s))
        return dict(col=c * step(1.5, -0.3, d + 0.9)[:, None] * (1 - 0.55 * np.clip(-b * 0.25, 0, 1))[:, None], rough=0.5, metal=0.0)
    B.clay(plait, (3, -17, -33), (14, 4, 9), 0.17, plait_paint, U, AT)

    # The hat: wide felt, its brim dipping at the sides, a crown that folds back, a band of raw linen with a brass pin.
    brim_z = lambda r, a: 16.4 + 1.1 * np.cos(a) ** 2 * (r / 24) ** 2 * 3.0 - 2.0 * np.sin(a) ** 2 * (r / 24) ** 2 + 0.35 * np.sin(a * 3 + 0.8) * (r / 24)
    def hat(P):
        q = P - np.array([0, 1.0, 0], np.float32)
        r, a = np.hypot(q[:, 0], q[:, 1] * 0.96), np.arctan2(q[:, 0], q[:, 1])
        z = q[:, 2] - brim_z(r, a)
        t = np.clip((r - 21.5) / 2.0, 0, 1)
        brim = (np.hypot(np.maximum(np.abs(z) - 0.10 - 0.16 * t, 0), np.maximum(r - 23.2, 0)) - 0.24) * 0.9
        # the crown: rings that lean back as they rise
        h = np.clip((q[:, 2] - 15.5) / 18.0, 0, 1)
        cy = 2.0 * h + 11.5 * h ** 3
        cr = 10.4 * (1 - h) ** 0.62 + 0.4 + 0.55 * np.sin(h * 19 + 0.8) * step(0.18, 0.4, h)
        crown = np.maximum((np.hypot(q[:, 0], q[:, 1] - cy) - cr) * 0.72, np.maximum(15.2 - q[:, 2], q[:, 2] - 33.4))
        d = C.melt(brim, crown, 1.1)
        inside = np.maximum(np.hypot(q[:, 0], q[:, 1]) - 8.7 + 1.1 * np.clip(q[:, 2] - 17.5, 0, 9), q[:, 2] - 22.0)
        return C.carve(d, np.maximum(inside, 10 - q[:, 2]), 0.2) - 0.10 * noise(P, 0.45, 111)
    def felt(Q, N, b):
        q = Q - np.array([0, 1.0, 0], np.float32)
        r = np.hypot(q[:, 0], q[:, 1])
        c = S.cloth(HAT, Q * U, b * 0.5, wear=0.55, dirt=0.6, seed=112)
        c = mix(c, HAT * 2.3, step(22.4, 23.3, r) * 0.55)
        c = c * (1 - 0.45 * (N[:, 2] < -0.3))[:, None]
        return dict(col=c, rough=0.95, metal=0.0, relief=lambda W: 0.03 * noise(W, 5, 113))
    B.clay(hat, (-25, -24.5, 11), (25, 26.5, 38), 0.26, felt, U, AT)
    def band(P):
        q = P - np.array([0, 1.35, 0], np.float32)
        h = (q[:, 2] - 18.55) / 1.45 + 0.14 * np.sin(np.arctan2(q[:, 0], q[:, 1]) * 2)
        d = np.maximum(np.abs(np.hypot(q[:, 0], q[:, 1]) - 10.45 + 0.45 * h) - 0.45, (np.abs(h) - 1) * 1.45)
        return (d - 0.12 * np.sin(h * 7 + 3 * noise(P, 0.25, 114))) * 0.85
    B.clay(band, (-12, -11, 16), (12, 13, 21.5), 0.17, lambda Q, N, b: dict(col=S.cloth(ROBE_IN, Q * U, b * 0.4, seed=115), rough=0.95, metal=0.0), U, AT)
    # A brass moon on the band, and the jars under the brim.
    def pin(P):
        q = P - np.array([4.2, -8.55, 18.6], np.float32)
        q = np.stack([q[:, 0] * 0.90 + q[:, 1] * 0.42, -q[:, 0] * 0.42 + q[:, 1] * 0.90, q[:, 2]], 1)
        disc = np.maximum(np.hypot(q[:, 0], q[:, 2]) - 1.9, np.abs(q[:, 1]) - 0.42)
        return C.carve(disc, np.hypot(q[:, 0] - 0.95, q[:, 2] - 0.55) - 1.55, 0.12)
    B.clay(pin, (0, -11, 15), (8, -4, 22), 0.10, lambda Q, N, b: dict(zip(('col', 'rough', 'metal'), (G.metal(Q * U, b, 0.1, 116, BRASS, BRASS_DARK)[0] * 1.2, 0.35, 0.95))), U, AT)
    for a, l, k in ((-2.55, 4.6, 1.0), (-2.08, 7.4, 0.86), (-1.62, 5.0, 1.05), (2.10, 4.4, 1.02), (1.62, 7.6, 0.88)):
        r = 20.6
        x, y = r * math.sin(a), r * math.cos(a) / 0.96
        z = float(brim_z(np.array([r]), np.array([a]))[0]) - 0.2
        p = AT + np.array([x, y + 1.0, z - l]) * U
        jar(B, tuple(p), k, AT[2] + z * U)

    # Robes: two layers of plum over raw linen, a high wrapped collar.
    body = lambda P: torso(P, 0.172, 0.116, 0.112, (0.070, -0.048))

    def neck(P):
        return C.limb(P, (0, 0.012, 1.50), (0, 0.002, 1.655), 0.044, 0.038)
    B.clay(lambda P: C.melt(body(P) - 0.002, neck(P), 0.05), (-0.12, -0.16, 1.40), (0.12, 0.12, 1.65), 0.0045, lambda Q, N, b: dict(col=S_SKIN * (0.84 + 0.08 * rough_noise(Q, 20, 121))[:, None], rough=0.7, metal=0.0))
    drapes = lambda P: 0.0050 * np.sin(np.arctan2(P[:, 0], 1.62 - P[:, 2]) * 15 + 1.8 * noise(P, 7, 122)) + 0.004 * noise(P, 13, 123)
    def linen(P):
        d = body(P) - 0.012 - 0.7 * drapes(P)
        return np.maximum(d, -np.maximum(C.ball(P, (0, -0.030, 1.575), (0.052, 0.095, 0.075)), -1))
    B.clay(linen, (-0.24, -0.20, 1.18), (0.24, 0.20, 1.62), 0.0036, lambda Q, N, b: dict(col=S.cloth(ROBE_IN, Q, b * 0.012, seed=124), rough=0.95, metal=0.0, relief=lambda W: 0.0005 * np.sin(W[:, 0] * 1500) * np.sin(W[:, 2] * 1500)))
    opening = lambda P: np.maximum(np.abs(P[:, 0] + 0.010) - (0.030 + 0.42 * np.clip(P[:, 2] - 1.335, 0, 1)), P[:, 1] - 0.01)
    def robe(P):
        shell = np.abs(body(P) - 0.027 - drapes(P) * 1.5) - 0.006
        o = opening(P)
        hem = np.maximum(shell - 0.0040, np.abs(o - 0.010) - 0.010)
        d = np.minimum(np.maximum(shell, -o), hem)
        return np.maximum(d, -C.ball(P, (0, -0.006, 1.60), (0.062, 0.080, 0.070)))
    def plum(Q, N, b):
        c = S.cloth(ROBE, Q, b * 0.012, wear=0.45, dirt=0.6, seed=125)
        o = opening(Q)
        s = Q[:, 2] * 1.0
        edge = step(0.0215, 0.0195, o) * (Q[:, 1] < 0.03)
        c = mix(c, ROBE * 0.42, edge)
        wave = np.abs(o - 0.010 - 0.0052 * np.sin(s * 210)) - 0.0011                     # a wave of thread along the hem, crossed by its echo
        echo = np.abs(o - 0.010 + 0.0052 * np.sin(s * 210)) - 0.0008
        c = mix(c, rgb(0xd8b878), np.maximum(step(0.0006, -0.0004, wave), 0.6 * step(0.0006, -0.0004, echo)) * edge)
        return dict(col=c, rough=0.92, metal=0.0)
    B.clay(robe, (-0.36, -0.22, 1.18), (0.36, 0.22, 1.64), 0.0029, plum)
    def wrap(P):
        q = P - np.array([0, 0.002, 1.582], np.float32)
        q[:, 2] -= 0.16 * q[:, 1]
        r = np.hypot(q[:, 0] / 0.074, q[:, 1] / 0.080)
        d = np.maximum((np.abs(r - 1 - 1.6 * np.clip(0.02 - q[:, 2], 0, 1) * 2) - 0.15) * 0.074, np.abs(q[:, 2]) - 0.046)
        return d - 0.0042 * np.sin(q[:, 2] * 210 + 2.2 * np.sin(np.arctan2(q[:, 0], q[:, 1]) + 0.6) + noise(P, 14, 126)) - 0.004
    B.clay(wrap, (-0.14, -0.14, 1.50), (0.14, 0.15, 1.67), 0.0026, lambda Q, N, b: dict(col=S.cloth(rgb(0xb7a486), Q, b * 0.010, seed=127), rough=0.95, metal=0.0))
    # One jar worn close, on a cord round her neck.
    B.rope([(-0.066, -0.060, 1.555), (-0.050, -0.128, 1.480), (-0.012, -0.186, 1.392), (0.030, -0.140, 1.470), (0.062, -0.070, 1.552)], 0.0018, rgb(0x5a4632))
    jar(B, (-0.012, -0.196, 1.352), 1.15)
    return dict(at=(0.012, -0.02, 1.745), tall=0.700, yaw=22, key=(1.0, 0.92, 0.84))


# ------------------------------------------------------------------ the picture
def shoot(name, view, out, size, samples):
    s = bpy.context.scene
    s.render.resolution_x = s.render.resolution_y = size
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.cycles.sample_clamp_indirect = 3.0
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Standard'
    s.render.image_settings.color_mode = 'RGBA'
    L.shoot(os.path.join(out, name + '.png'), view['at'], view['tall'], pitch=3.0, yaw=view['yaw'])


def lights(yaw, key):
    """A fire low in front, on the side the face turns to; cold light of the Weave behind."""
    from mathutils import Vector
    s = bpy.context.scene
    for o in [o for o in s.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.20, 0.17, 0.24, 1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    for turn, high, far, energy, size, color in ((yaw - 38, 1.70, 1.9, 34, 0.7, key), (yaw + 40, 1.45, 2.4, 13, 1.6, (1.0, 0.72, 0.50)), (yaw + 150, 2.25, 1.6, 48, 0.6, (0.72, 0.66, 1.0)), (yaw - 140, 2.0, 1.7, 22, 0.6, (0.85, 0.80, 1.0))):
        a = math.radians(turn)
        li = bpy.data.lights.new('l', 'AREA')
        li.energy, li.size, li.color = energy, size, color
        o = bpy.data.objects.new('l', li)
        o.location = (math.sin(a) * far, -math.cos(a) * far, high)
        o.rotation_euler = (Vector((0, 0, 1.66)) - o.location).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)


KEEPERS = dict(garrow=garrow, sel=sel)

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('names', nargs='*', default=list(KEEPERS))
    ap.add_argument('--out', default=os.path.join(HERE, '..', '..', 'public', 'portraits'))
    ap.add_argument('--size', type=int, default=512)
    ap.add_argument('--samples', type=int, default=96)
    a = ap.parse_args()
    for n in a.names or KEEPERS:
        L.scene(a.size, a.size, a.samples)
        view = KEEPERS[n]()
        lights(view['yaw'], view['key'])
        shoot(n, view, os.path.abspath(a.out), a.size, a.samples)
        print('done', n, flush=True)
