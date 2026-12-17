"""Ilunë, the First Weaver (docs/characters/CHARACTER_ROSTER.md §2.6; Stage 5, CHARACTER_ASSET_PIPELINE.md §13).

The tallest hero. A long pearl gown with a gold hem and two thin gold rings above it, fitted to a gold girdle, over a
layered train that lies on the floor behind; long sleeves and dark loom-wood gloves. Faceless by design: a smooth lilac
veil covers the head, held by a thin gold circlet, and falls over the shoulders in a soft drape that hangs longer at the
back than at the front, with one gold thread hanging from the circlet down its front (the `ilune_eyes` material, which
carries her expressions, pipeline §13.2). Behind the head turns a loom wheel: a dark wooden rim with six spokes and
twelve gold warp threads strung to an inner ring, mounted on a wooden mast that rises from the back of her girdle, so it
reads as loom machinery and not as a halo of light; six small beads on the rim share the veil thread's glow. Four
arms: the upper pair casts; the lower pair, which comes from the lower ribs (`spine`), holds two wooden shuttles with
a glowing gold weft taut between them, and passes it back and forth like a loom's shuttle.

Similarity mitigations (design guidelines §8): no lotus, no mudras, no deity attributes. The hands keep plain working
shapes (relaxed, cradling, open palms up); no raised palm faces the viewer. The wheel has six spokes (not eight, so it
is not a wheel-of-teaching emblem), a dark wooden rim and a visible mast; its glow is six small beads. The veil's crown
is round, never pointed, and its drape hangs soft and uneven (no hood point, no short cape with a level edge), so the
veiled head reads as a weaver's veil and not as a penitent's hood.

`post_pass` keys, on every frame of the base clips: the four skirt panels and the three train bones (the method of
Vessa's file: the gown follows the legs and gathers on the floor instead of passing through it; here, besides, points
along each thigh and shin push each panel open, about its hinge at the waist, until they lie inside the gown's rest
shape, with a smooth hand-over between panels and a slow settle, so knees and shins never show through the cloth when
she runs, dashes or kneels), the weft (aimed from
the left shuttle to the right one and stretched along its length), the wheel's spin and the veil's back drape. Every
number here is the hero's data; the shared tools are in art/blender/kzs/.

Conventions: metres, Z up, the hero faces -Y, left is +X (CHARACTER_ASSET_PIPELINE.md §4).
"""
from __future__ import annotations

import math

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

from kzs import anim, mesh, rig
from kzs.anim import add, hips, over, pose, side, sym
from kzs.mesh import MAT_ACCENT, MAT_EYES, Piece

NAME = 'ilune'

# ------------------------------------------------------------------ palette (cell -> sRGB)
# Solidify gives an inner shell the next cell: each X -> X_IN pair must stay consecutive.
(PEARL, PEARL_IN, VEIL, VEIL_IN, GOLD, GOLD_DARK, SHADE, SHADE_IN, WOOD, WOOD_LIGHT, GLOVE, SLIPPER) = range(12)
PALETTE = {
    PEARL: 0xd9d0e6, PEARL_IN: 0x8a809e, VEIL: 0xc3b8d6, VEIL_IN: 0x7f7596, GOLD: 0xd3a54c, GOLD_DARK: 0x8f6a2c,
    SHADE: 0xb9aecb, SHADE_IN: 0x7a708f, WOOD: 0x4a3426, WOOD_LIGHT: 0x6f4f37, GLOVE: 0x5b4239, SLIPPER: 0x3e2d25,
}
# Accent (the weft) and the glow material (the veil thread and the wheel's beads) come from src/data/characters.ts
# (accent 0xffd27a).
ACCENT = 0xffd27a

FRONT = Vector((0, -1, 0))
UP = Vector((0, 0, 1))
ANKLE_Z = 0.095


def _mx(v) -> tuple:
    """A left-side point or direction mirrored to the right side."""
    return (-v[0], v[1], v[2])


# The lower arms: from the lower ribs (`spine`), hanging down, out and a little forward in the rest pose. Each lower
# hand holds a shuttle across its palm; the weft runs from the left shuttle to the right one.
UA2, FA2, HAND2 = 0.27, 0.25, 0.085
SHOULDER2 = Vector((0.138, -0.004, 1.33))
D2 = Vector((0.606, -0.177, -0.776)).normalized()
_n2 = Vector((-0.788, 0.0, -0.616))
N2 = (_n2 - D2 * _n2.dot(D2)).normalized()          # out of the lower palm (down and inward at rest)
E2 = N2.cross(D2).normalized()
if E2.y > 0:
    E2 = -E2                                         # across the palm, toward the front (the thumb's side)
ELBOW2 = SHOULDER2 + D2 * UA2
WRIST2 = ELBOW2 + D2 * FA2
KNUCKLE2 = WRIST2 + D2 * HAND2
SHUTTLE_L = WRIST2 + D2 * 0.058 + N2 * 0.040
SHUTTLE_R = Vector(_mx(SHUTTLE_L))
WEFT_REST = (SHUTTLE_R - SHUTTLE_L).length
SHUTTLE_LEN = 0.15

# The loom wheel: centred behind the head; its bone's Y axis is the axle (front to back), so a turn about Y spins it.
HALO_C = Vector((0.0, 0.215, 1.93))
HALO_R = 0.29
SPOKES = 6
VEIL_HEAD = Vector((0.0, 0.105, 1.80))
VEIL_TAIL = Vector((0.0, 0.165, 1.52))

# Gown: four skirt bones from the hips to the hem and three train bones from the back of the hips to the floor.
SKIRT = (('skirt_F', (0, -0.118, 1.06), (0, -0.22, 0.09), (0, -1, 0)),
         ('skirt_L', (0.150, 0.006, 1.06), (0.262, 0.02, 0.09), (1, 0, 0)),
         ('skirt_B', (0, 0.128, 1.06), (0, 0.235, 0.07), (0, 1, 0)),
         ('skirt_R', (-0.150, 0.006, 1.06), (-0.262, 0.02, 0.09), (-1, 0, 0)))
TRAIN = (('train_01', (0, 0.135, 1.05), (0, 0.245, 0.40)),
         ('train_02', (0, 0.245, 0.40), (0, 0.33, 0.05)),
         ('train_03', (0, 0.33, 0.05), (0, 0.86, 0.034)))

PROPORTIONS = rig.Proportions(
    hips_z=1.08, spine_z=1.19, chest_z=1.39, neck_z=1.645, head_z=1.76, head_top=2.03,
    clavicle_x=0.032, shoulder=(0.172, 1.60), arm_down_deg=40.0, upperarm=0.325, forearm=0.295, palm=0.105,
    finger=(0.056, 0.05), hip=(0.09, 1.02), knee_z=0.57, ankle_z=ANKLE_Z, foot=(0.14, 0.032), toe=0.08,
    socket_back=(0.0, 0.16, 1.47), socket_head_up=0.06, socket_hip=(-0.21, 0.0, 1.05),
    extras=[
        ('upperarm2_L', tuple(SHOULDER2), tuple(ELBOW2), 'spine', (0, -1, 0)),
        ('forearm2_L', tuple(ELBOW2), tuple(WRIST2), 'upperarm2_L', (0, -1, 0)),
        ('hand2_L', tuple(WRIST2), tuple(KNUCKLE2), 'forearm2_L', tuple(N2)),
        ('upperarm2_R', _mx(SHOULDER2), _mx(ELBOW2), 'spine', (0, -1, 0)),
        ('forearm2_R', _mx(ELBOW2), _mx(WRIST2), 'upperarm2_R', (0, -1, 0)),
        ('hand2_R', _mx(WRIST2), _mx(KNUCKLE2), 'forearm2_R', _mx(N2)),
        ('weft', tuple(SHUTTLE_L), tuple(SHUTTLE_R), 'hand2_L', (0, -1, 0)),
        ('halo', tuple(HALO_C), tuple(HALO_C + Vector((0, 0.1, 0))), 'chest', (0, 0, 1)),
        ('veil', tuple(VEIL_HEAD), tuple(VEIL_TAIL), 'head', (0, 1, 0)),
        ('train_01', TRAIN[0][1], TRAIN[0][2], 'hips', (1, 0, 0)),
        ('train_02', TRAIN[1][1], TRAIN[1][2], 'train_01', (1, 0, 0)),
        ('train_03', TRAIN[2][1], TRAIN[2][2], 'train_02', (1, 0, 0)),
    ] + [(name, h, t, 'hips', roll) for name, h, t, roll in SKIRT],
)
J = rig.joints(PROPORTIONS)
LOWER_BONES = ('upperarm2_L', 'forearm2_L', 'hand2_L', 'upperarm2_R', 'forearm2_R', 'hand2_R')


def _arm(s: str) -> tuple[Vector, Vector]:
    """Upper arm direction and palm normal of side `s` in the rest A-pose."""
    d, n = J.arm_dir, J.palm_normal
    if s == 'R':
        return Vector((-d.x, d.y, d.z)), Vector((-n.x, n.y, n.z))
    return d.copy(), n.copy()


def _low(s: str) -> tuple[Vector, Vector, Vector]:
    """Lower arm direction, palm normal and across-the-palm direction of side `s` in the rest pose."""
    if s == 'R':
        return Vector(_mx(D2)), Vector(_mx(N2)), Vector(_mx(E2))
    return D2.copy(), N2.copy(), E2.copy()


def _lp(v: Vector, s: str) -> Vector:
    return v.copy() if s == 'L' else Vector(_mx(v))


PALM_L = J['wrist_L'] + J.arm_dir * 0.055 + J.palm_normal * 0.025
PALM_R = Vector(_mx(PALM_L))

# The veil's shape: the head under it (no head mesh: the veil is the head's surface).
HEAD_C = Vector((0, -0.004, 1.885))


def mesh_seg(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-12)))
    return (a + ab * t - p).length


# ------------------------------------------------------------------ body (Skin modifier)
# Heel node drop below the ankle per LOD, so the rest sole sits a few millimetres above the floor.
HEEL_DROP = (-0.092, -0.079)
BODY_BONES = [b for b in rig.SHARED_BONES if b != 'root'] + list(LOWER_BONES)


def body(lod: int) -> Piece:
    d, n, f = J.arm_dir, J.palm_normal, FRONT
    nodes: list[tuple] = []
    edges: list[tuple] = []

    def node(p, r) -> int:
        nodes.append((Vector(p), r if isinstance(r, tuple) else (r, r)))
        return len(nodes) - 1

    def link(a, b):
        edges.append((a, b))

    pelvis = node(J['pelvis'] + Vector((0, 0, -0.01)), (0.118, 0.092))
    spine = node(Vector((0, 0.006, 1.19)), (0.09, 0.072))
    ribs = node(Vector((0, 0.004, 1.30)), (0.104, 0.08))
    chest = node(Vector((0, 0.0, 1.42)), (0.118, 0.088))
    upper = node(Vector((0, 0.006, 1.53)), (0.10, 0.074))
    neck = node(Vector((0, 0.012, 1.645)), 0.046)
    neck_top = node(Vector((0, 0.014, 1.785)), 0.042)
    for a, b in ((pelvis, spine), (spine, ribs), (ribs, chest), (chest, upper), (upper, neck), (neck, neck_top)):
        link(a, b)
    for s in (1, -1):
        X = 'L' if s > 0 else 'R'
        ds = Vector((d.x * s, d.y, d.z))
        ns = Vector((n.x * s, n.y, n.z))
        sh = node(J['shoulder_' + X], 0.048)
        link(upper, sh)
        el = node(J['elbow_' + X], 0.038)
        link(sh, el)
        wr = node(J['wrist_' + X], 0.03)
        link(el, wr)
        palm = node(J['wrist_' + X] + ds * 0.05, 0.028)
        link(wr, palm)
        kn = node(J['knuckle_' + X], 0.027)
        link(palm, kn)
        # Long fingers: index at the front, then middle, ring, little; slightly curled toward the palm.
        for off, length in ((0.021, 0.104), (0.0, 0.112), (-0.018, 0.104), (-0.033, 0.086)):
            base = J['knuckle_' + X] + f * off
            mid = base + ds * (length * 0.52) + ns * 0.004
            tip = base + ds * length + ns * 0.012
            b0 = node(base, 0.0105)
            b1 = node(mid, 0.0095)
            b2 = node(tip, 0.0078)
            link(kn, b0)
            link(b0, b1)
            link(b1, b2)
        tb = J['wrist_' + X] + ds * 0.025 + f * 0.021 + ns * 0.012
        tdir = (ds * 0.55 + f * 0.7 + ns * 0.3).normalized()
        t0 = node(tb, 0.013)
        t1 = node(tb + tdir * 0.046, 0.011)
        t2 = node(tb + tdir * 0.086, 0.0088)
        link(palm, t0)
        link(t0, t1)
        link(t1, t2)
        # The lower arm: a slimmer sleeve and a mitten-like gloved hand curled round the shuttle.
        d2, n2, e2 = _low(X)
        sh2 = node(_lp(SHOULDER2, X), 0.044)
        link(ribs, sh2)
        el2 = node(_lp(ELBOW2, X), 0.036)
        link(sh2, el2)
        wr2 = node(_lp(WRIST2, X), 0.03)
        link(el2, wr2)
        palm2 = node(_lp(WRIST2, X) + d2 * 0.045, 0.029)
        link(wr2, palm2)
        kn2 = node(_lp(KNUCKLE2, X), 0.025)
        link(palm2, kn2)
        c1 = node(_lp(KNUCKLE2, X) + d2 * 0.02 + n2 * 0.02, 0.019)
        c2 = node(_lp(KNUCKLE2, X) + d2 * 0.002 + n2 * 0.046, 0.016)
        link(kn2, c1)
        link(c1, c2)
        tb2 = _lp(WRIST2, X) + d2 * 0.028 + e2 * 0.024 + n2 * 0.012
        td2 = (d2 * 0.5 + e2 * 0.3 + n2 * 0.7).normalized()
        u0 = node(tb2, 0.013)
        u1 = node(tb2 + td2 * 0.04, 0.0105)
        link(palm2, u0)
        link(u0, u1)
        # The legs (hidden under the gown) and soft slippers.
        hip = node(J['hip_' + X], 0.056)
        link(pelvis, hip)
        knee = node(J['knee_' + X], 0.042)
        link(hip, knee)
        calf = node(J['knee_' + X].lerp(J['ankle_' + X], 0.35) + Vector((0, 0.011, 0)), 0.04)
        link(knee, calf)
        ankle = node(J['ankle_' + X], 0.035)
        link(calf, ankle)
        heel = node(J['ankle_' + X] + Vector((0, 0.034, HEEL_DROP[lod])), 0.032)
        link(ankle, heel)
        ball = node(J['ball_' + X] + Vector((0, 0, 0.003)), (0.044, 0.031))
        link(ankle, ball)
        toe = node(J['toe_' + X] + Vector((0, -0.004, 0.009)), 0.026)
        link(ball, toe)

    regions = [
        (J['neck'], J['head_top'], PEARL_IN),
        (J['pelvis'], J['neck'], PEARL),
    ]
    for X in 'LR':
        regions += [
            (J['shoulder_' + X], J['elbow_' + X], PEARL),
            (J['elbow_' + X], J['wrist_' + X], PEARL),
            (J['wrist_' + X], J['knuckle_' + X] + (J['knuckle_' + X] - J['wrist_' + X]), GLOVE),
            (_lp(SHOULDER2, X), _lp(ELBOW2, X), PEARL),
            (_lp(ELBOW2, X), _lp(WRIST2, X), PEARL),
            (_lp(WRIST2, X), _lp(KNUCKLE2, X) + _low(X)[0] * 0.04, GLOVE),
            (J['hip_' + X], J['knee_' + X], PEARL_IN),
            (J['knee_' + X], J['ankle_' + X], PEARL_IN),
            (J['ankle_' + X], J['toe_' + X], SLIPPER),
        ]

    def region(c: Vector) -> int:
        if c.z < 0.15:
            return SLIPPER
        return min(regions, key=lambda r: mesh_seg(c, r[0], r[1]))[2]

    return mesh.skin('body', nodes, edges, levels=1 if lod == 0 else 0, region=region,
                     weights=[(b, 1.0) for b in BODY_BONES], adjacent=True)


def cuffs(lod: int) -> list[Piece]:
    """Gold cuffs at the four wrists (they hide the sleeve-to-glove seam)."""
    out: list[Piece] = []
    for s in 'LR':
        d, _ = _arm(s)
        el, wr = J['elbow_' + s], J['wrist_' + s]
        rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix()
        out.append(mesh.torus('cuff', el.lerp(wr, 0.9), 0.036, 0.009, GOLD, segs=12 if lod == 0 else 8, tube_segs=4,
                              rot=rot, weights=[('forearm_' + s, 1.0), ('hand_' + s, 0.4)]))
        d2, _, _ = _low(s)
        rot2 = Vector((0, 0, 1)).rotation_difference(d2).to_matrix()
        out.append(mesh.torus('cuff2', _lp(ELBOW2, s).lerp(_lp(WRIST2, s), 0.9), 0.033, 0.008, GOLD, segs=12 if lod == 0 else 8,
                              tube_segs=4, rot=rot2, weights=[('forearm2_' + s, 1.0), ('hand2_' + s, 0.4)]))
    return out


# ------------------------------------------------------------------ the veil
# Rows (z, rx, ry, dy) from the crown down: a round dome over the head (no point), the head's sides, a soft fall over the
# neck, then the drape over the shoulders. Below VEIL_DRAPE_Z every column is stretched by its azimuth: the sides ride
# up over the upper arms, the back falls longest; so the hem is a curve, never a level ring.
VEIL_PROFILE = [
    (2.032, 0.046, 0.05, 0.0), (2.008, 0.078, 0.086, 0.0), (1.97, 0.1, 0.111, -0.002), (1.92, 0.112, 0.124, -0.003),
    (1.865, 0.115, 0.128, -0.002), (1.81, 0.11, 0.124, 0.0), (1.755, 0.106, 0.119, 0.006), (1.70, 0.12, 0.122, 0.012),
    (1.655, 0.17, 0.132, 0.016), (1.61, 0.215, 0.144, 0.018), (1.565, 0.24, 0.153, 0.02), (1.52, 0.255, 0.158, 0.022),
    (1.475, 0.262, 0.162, 0.024),
]
VEIL_TOP = 2.045
VEIL_DRAPE_Z = 1.70
VEIL_SIDE_RAISE = 0.085   # the hem at the sides rides this much higher (over the upper arms)
VEIL_BACK_DROP = 0.07     # and at the back hangs this much lower
VEIL_W = [('head', 1.0), ('neck', 0.8), ('chest', 0.9), ('clavicle_L', 0.8), ('clavicle_R', 0.8), ('upperarm_L', 0.65),
          ('upperarm_R', 0.65), ('veil', 0.8)]
CIRCLET_Z = 1.95
THREAD_R = 0.006


def _veil_row(z: float) -> tuple[float, float, float]:
    rows = VEIL_PROFILE
    for (z0, rx0, ry0, dy0), (z1, rx1, ry1, dy1) in zip(rows, rows[1:]):
        if z1 <= z <= z0:
            t = (z0 - z) / (z0 - z1)
            return rx0 + (rx1 - rx0) * t, ry0 + (ry1 - ry0) * t, dy0 + (dy1 - dy0) * t
    return rows[-1][1], rows[-1][2], rows[-1][3]


def _drape(z: float, a: float) -> float:
    """Height change of a drape vertex at height `z` and azimuth `a` (0 at the front, growing toward the left)."""
    if z >= VEIL_DRAPE_Z:
        return 0.0
    t = (VEIL_DRAPE_Z - z) / (VEIL_DRAPE_Z - VEIL_PROFILE[-1][0])
    back = max(0.0, -math.cos(a))
    return t * (VEIL_SIDE_RAISE * math.sin(a) ** 2 - VEIL_BACK_DROP * back * back)


def veil(lod: int) -> list[Piece]:
    segs = 28 if lod == 0 else 16
    rows = VEIL_PROFILE if lod == 0 else [VEIL_PROFILE[i] for i in (0, 2, 4, 6, 7, 9, 10, 12)]
    p = mesh.lathe('veil', rows, VEIL, segs=segs, cap_top=VEIL_TOP, weights=VEIL_W)
    for i, row in enumerate(rows):
        for k in range(segs):
            p.verts[i * segs + k].z += _drape(row[0], 2 * math.pi * k / segs)
    mesh.with_modifiers(p, [('SOLIDIFY', {'thickness': 0.008, 'offset': -1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                          'use_even_offset': True})])
    out = [p]
    # The circlet: a thin gold band round the head at the brow, holding the veil.
    rx, ry, dy = _veil_row(CIRCLET_Z)
    out.append(mesh.torus('circlet', (0, dy, CIRCLET_Z), (rx + 0.004, ry + 0.004), 0.0062, GOLD, segs=28 if lod == 0 else 14,
                          tube_segs=3, weights='head'))
    # The gold thread, hanging from the circlet's front down the veil to the hem.
    zs = [CIRCLET_Z, 1.92, 1.865, 1.81, 1.755, 1.70, 1.655, 1.61, 1.565, 1.52, 1.48]
    if lod == 1:
        zs = zs[::2]
    pts = []
    for z in zs:
        _, ry, dy = _veil_row(z)
        pts.append(Vector((0.0, -ry + dy - 0.0045, z)))
    out.append(mesh.loft('veil_thread', pts, [THREAD_R] * len(pts), 0, segs=5 if lod == 0 else 4, caps=True, mat=MAT_EYES,
                         weights=VEIL_W))
    if lod == 0:
        # The knot where the thread hangs from the circlet.
        _, ry, dy = _veil_row(CIRCLET_Z)
        out.append(mesh.ellipsoid('thread_knot', (0.0, -ry + dy - 0.008, CIRCLET_Z), (0.011, 0.008, 0.011), GOLD, segs=8,
                                  rings=4, weights='head'))
    return out


# ------------------------------------------------------------------ gown, girdle, train
GOWN_PROFILE = [   # (z, rx, ry, dy) from the waist down to the hem
    (1.25, 0.118, 0.096, 0.004), (1.17, 0.136, 0.11, 0.006), (1.08, 0.155, 0.124, 0.008), (0.96, 0.17, 0.136, 0.01),
    (0.80, 0.183, 0.148, 0.012), (0.62, 0.199, 0.162, 0.014), (0.44, 0.216, 0.178, 0.016), (0.27, 0.236, 0.195, 0.018),
    (0.15, 0.252, 0.209, 0.02), (0.085, 0.262, 0.217, 0.02),
]
GOWN_RINGS = ((0.236, 0.222), (0.204, 0.19))   # two thin gold rings above the hem band (top, bottom of each)
GOWN_W = [('hips', 0.5), ('spine', 0.4), ('skirt_F', 1.0), ('skirt_L', 1.0), ('skirt_B', 1.0), ('skirt_R', 1.0)]


def _gown_rows(lod: int) -> list[tuple]:
    """The gown's profile; LOD0 inserts the edges of the two gold rings (interpolated on the profile)."""
    rows = GOWN_PROFILE if lod == 0 else [GOWN_PROFILE[i] for i in (0, 2, 4, 6, 7, 8, 9)]
    if lod != 0:
        return list(rows)
    extra = [z for ring in GOWN_RINGS for z in ring]
    out = list(rows)
    for z in extra:
        for r0, r1 in zip(GOWN_PROFILE, GOWN_PROFILE[1:]):
            if r1[0] <= z <= r0[0]:
                t = (r0[0] - z) / (r0[0] - r1[0])
                out.append(tuple([z] + [r0[j] + (r1[j] - r0[j]) * t for j in (1, 2, 3)]))
                break
    return sorted(out, key=lambda r: -r[0])


def gown(lod: int) -> Piece:
    """The gown: fitted at the waist, a long A-line to the floor, closed all round; a gold hem band and, above it (LOD0),
    two thin gold rings."""
    segs = 28 if lod == 0 else 16
    rows = _gown_rows(lod)
    p = mesh.lathe('gown', rows, PEARL, segs=segs, weights=GOWN_W)
    nb = len(rows) - 1
    rings = [ring for ring in GOWN_RINGS]
    for i in range(nb):
        top, bottom = rows[i][0], rows[i + 1][0]
        gold = i == nb - 1 or any(abs(top - r[0]) < 1e-6 and abs(bottom - r[1]) < 1e-6 for r in rings)
        if gold:
            for k in range(segs):
                p.cells[i * segs + k] = GOLD
    last = nb * segs
    for k in range(segs):
        v = p.verts[last + k]
        a = 2 * math.pi * k / segs
        back = (1 - math.cos(a)) * 0.5
        v.z -= 0.025 * back ** 2
    mesh.with_modifiers(p, [('SOLIDIFY', {'thickness': 0.01, 'offset': -1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                          'use_even_offset': True})])
    return p


def girdle(lod: int) -> list[Piece]:
    hb = [('hips', 1.0), ('spine', 1.0)]
    out = [mesh.torus('girdle', (0, 0.0044, 1.235), (0.127, 0.104), 0.011, GOLD, segs=24 if lod == 0 else 14, tube_segs=4,
                      weights=hb)]
    if lod == 0:
        # A small wooden shuttle as the girdle's clasp.
        a, b = Vector((-0.032, -0.11, 1.235)), Vector((0.032, -0.11, 1.235))
        out.append(mesh.loft('girdle_clasp', [a, a.lerp(b, 0.25), a.lerp(b, 0.5), a.lerp(b, 0.75), b],
                             [(0.002, 0.002), (0.009, 0.007), (0.011, 0.008), (0.009, 0.007), (0.002, 0.002)], WOOD_LIGHT,
                             segs=6, hint=(0, -1, 0), weights=hb))
    return out


TRAIN_PATH = [Vector((0, 0.128, 1.12)), Vector((0, 0.162, 0.88)), Vector((0, 0.205, 0.55)), Vector((0, 0.255, 0.16)),
              Vector((0, 0.33, 0.045)), Vector((0, 0.48, 0.03)), Vector((0, 0.64, 0.028)), Vector((0, 0.80, 0.028)),
              Vector((0, 0.88, 0.028))]
TRAIN_WIDTHS = [0.11, 0.16, 0.2, 0.23, 0.25, 0.24, 0.21, 0.15, 0.04]
TRAIN_W = [('hips', 1.0), ('train_01', 1.0), ('train_02', 1.0), ('train_03', 1.0)]


TRAIN_TRIM = 0.03     # length of the gold band at the train's end (metres along the path)


def _panel(name: str, path: list, widths: list, us: list, cell: int, lift: float) -> Piece:
    """A tapering cloth panel along `path` (one row of vertices per point, at the given half-widths; `us` are the column
    positions across, -1..1). Gold trims: a short band at the end and, where it lies on the floor, a narrow border."""
    seg = path[-1] - path[-2]
    cut = min(TRAIN_TRIM, seg.length * 0.5)
    path = list(path[:-1]) + [path[-1] - seg.normalized() * cut, path[-1]]
    widths = list(widths[:-1]) + [widths[-1] + (widths[-2] - widths[-1]) * cut / seg.length, widths[-1]]
    cols = len(us)
    verts: list[Vector] = []
    faces: list[tuple] = []
    cells: list[int] = []
    for pt, w in zip(path, widths):
        for u in us:
            # Curls round the gown's back high up, lies flat on the floor below.
            curl = 0.06 * (1 - u * u) * max(0.0, (pt.z - 0.1) / 1.0)
            verts.append(Vector((u * w, pt.y + curl + lift, pt.z + (lift if pt.z < 0.06 else 0.0))))
    rows = len(path)
    for i in range(rows - 1):
        floor = path[i].z < 0.06 and path[i + 1].z < 0.06
        for j in range(cols - 1):
            a, b = i * cols + j, i * cols + j + 1
            faces.append((a, a + cols, b + cols, b))
            edge = floor and (j == 0 or j == cols - 2)
            cells.append(GOLD if (i == rows - 2 or edge) else cell)
    p = Piece(name, verts, faces, cells, weights=TRAIN_W, adjacent=True)
    mesh.with_modifiers(p, [('SOLIDIFY', {'thickness': 0.008, 'offset': 1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                          'use_even_offset': True})])
    return p


def train(lod: int) -> list[Piece]:
    """The train: a long tapering panel from the back of the waist down over the gown and out along the floor, and (LOD0)
    a shorter second layer over it; both with a narrow gold border where they lie on the floor and a gold end band."""
    path, widths = TRAIN_PATH, TRAIN_WIDTHS
    if lod == 1:
        keep = (0, 2, 3, 4, 5, 7, 8)
        path = [path[i] for i in keep]
        widths = [widths[i] for i in keep]
    us = [-1.0, -0.93, -0.6, -0.3, 0.0, 0.3, 0.6, 0.93, 1.0] if lod == 0 else [-1.0, -0.88, 0.0, 0.88, 1.0]
    out = [_panel('train', path, widths, us, PEARL, 0.0)]
    if lod == 0:
        n = 7
        out.append(_panel('train_layer', TRAIN_PATH[:n], [w * 0.8 for w in TRAIN_WIDTHS[:n - 1]] + [0.06],
                          [-1.0, -0.92, -0.5, 0.0, 0.5, 0.92, 1.0], SHADE, 0.012))
    return out


# ------------------------------------------------------------------ lower hands: shuttles and weft
def shuttles(lod: int) -> list[Piece]:
    out: list[Piece] = []
    for s in 'LR':
        _, _, e2 = _low(s)
        c = SHUTTLE_L if s == 'L' else SHUTTLE_R
        a, b = c - e2 * (SHUTTLE_LEN / 2), c + e2 * (SHUTTLE_LEN / 2)
        pts = [a, a.lerp(b, 0.2), a.lerp(b, 0.5), a.lerp(b, 0.8), b]
        _, n2, _ = _low(s)
        out.append(mesh.loft('shuttle', pts, [(0.003, 0.0025), (0.013, 0.01), (0.016, 0.012), (0.013, 0.01), (0.003, 0.0025)],
                             WOOD_LIGHT, segs=6 if lod == 0 else 4, hint=tuple(n2), weights='hand2_' + s, smooth=lod == 0))
        if lod == 0:
            # The wound weft (the bobbin) showing in the shuttle's open middle.
            out.append(mesh.ellipsoid('bobbin', c - n2 * 0.006, (0.012, 0.012, 0.012), GOLD, segs=8, rings=4,
                                      weights='hand2_' + s))
    return out


def weft(lod: int) -> list[Piece]:
    """The glowing weft: one straight thread from the left shuttle to the right one on the `weft` bone, which the post
    pass aims and stretches every frame."""
    return [mesh.loft('weft', [SHUTTLE_L, SHUTTLE_R], [0.007, 0.007], 0, segs=6 if lod == 0 else 4, caps=True,
                      mat=MAT_ACCENT, weights='weft')]


# ------------------------------------------------------------------ the loom wheel
def wheel(lod: int) -> list[Piece]:
    c = HALO_C
    up_plane = Matrix.Rotation(math.pi / 2, 3, 'X')     # the torus builder's XY plane -> the XZ plane (axle along Y)
    seg = 36 if lod == 0 else 18
    out = [
        mesh.torus('wheel_rim', c, HALO_R, 0.016, WOOD, segs=seg, tube_segs=6 if lod == 0 else 4, rot=up_plane, weights='halo'),
        mesh.torus('wheel_ring', c, HALO_R - 0.034, 0.0055, GOLD, segs=seg, tube_segs=4, rot=up_plane, weights='halo'),
        mesh.ellipsoid('wheel_hub', c, (0.048, 0.034, 0.048), WOOD_LIGHT, segs=12 if lod == 0 else 8, rings=6 if lod == 0 else 4,
                       weights='halo'),
        mesh.ellipsoid('wheel_cap', c + Vector((0, -0.03, 0)), (0.02, 0.012, 0.02), GOLD, segs=8, rings=4, weights='halo'),
    ]

    def radial(a_deg: float, r: float, y: float = 0.0) -> Vector:
        a = math.radians(a_deg)
        return c + Vector((math.cos(a) * r, y, math.sin(a) * r))

    for k in range(SPOKES):
        a = 90.0 + 360.0 / SPOKES * k
        out.append(mesh.loft('wheel_spoke', [radial(a, 0.04), radial(a, HALO_R - 0.008)], [0.0085, 0.0075], WOOD_LIGHT,
                             segs=6 if lod == 0 else 4, caps=False, hint=(0, 1, 0), weights='halo'))
        # A glow bead on the rim between two spokes (shares the veil thread's glow).
        out.append(mesh.ellipsoid('wheel_bead', radial(a + 30.0, HALO_R - 0.002, -0.012), (0.012, 0.01, 0.012), 0, segs=6, rings=3,
                                  mat=MAT_EYES, weights='halo', smooth=False))
    if lod == 0:
        for k in range(12):
            a = 105.0 + 30.0 * k
            out.append(mesh.loft('wheel_warp', [radial(a, 0.046), radial(a, HALO_R - 0.034)], [0.0026, 0.0026], GOLD, segs=4,
                                 caps=False, hint=(0, 1, 0), weights='halo'))
        for k in range(18):
            a = math.radians(20.0 * k + 10.0)
            ctr = radial(math.degrees(a), HALO_R + 0.02)
            rot = Matrix.Rotation(-a, 3, 'Y')
            out.append(mesh.box('wheel_peg', ctr, (0.012, 0.016, 0.024), WOOD_LIGHT, rot=rot, weights='halo'))
    # The mast: from a socket on the back of the girdle, out behind the veil's drape and up to the hub's back. It bends
    # with the back (spine below, chest above), so its foot stays in the socket and its top on the hub.
    mast = [Vector((0, 0.118, 1.235)), Vector((0, 0.2, 1.29)), Vector((0, 0.252, 1.4)), Vector((0, 0.266, 1.58)),
            Vector((0, 0.262, 1.78)), Vector((0, 0.254, 1.93))]
    mw = [('spine', 1.0), ('chest', 1.0)]
    out.append(mesh.loft('wheel_mast', mast, [0.016, 0.0155, 0.015, 0.0145, 0.014, 0.015], WOOD, segs=8 if lod == 0 else 5,
                         hint=(1, 0, 0), weights=mw))
    out.append(mesh.box('wheel_socket', (0, 0.118, 1.235), (0.05, 0.03, 0.05), WOOD, weights=[('hips', 1.0), ('spine', 1.0)],
                        bevel=0.004 if lod == 0 else 0.0))
    return out


# ------------------------------------------------------------------ assembly
def pieces(lod: int) -> list[Piece]:
    out: list[Piece] = [body(lod)]
    out += cuffs(lod)
    out += veil(lod)
    out.append(gown(lod))
    out += girdle(lod)
    out += train(lod)
    out += shuttles(lod)
    out += weft(lod)
    out += wheel(lod)
    return out


# ------------------------------------------------------------------ posing helpers that need the built rig
def _rig_ob():
    for ob in bpy.data.objects:
        if ob.type == 'ARMATURE':
            return ob
    raise RuntimeError('ilune: the rig must exist before the clips are written')


def _apply(rig_ob, p: dict) -> None:
    for pb in rig_ob.pose.bones:
        x, y, z = p.get(pb.name, (0.0, 0.0, 0.0))
        pb.rotation_euler = (math.radians(x), math.radians(y), math.radians(z))
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    rig_ob.pose.bones['hips'].location = p.get(anim.HIPS_LOC, (0.0, 0.0, 0.0))
    bpy.context.view_layer.update()


def _frame(rig_ob, name: str, mats: dict | None = None) -> Matrix:
    """Armature-space matrix of bone `name` before its own pose (its parent's pose applied). `mats` overrides the
    pose matrices of bones computed in this pass."""
    b = rig_ob.data.bones[name]
    if b.parent is None:
        return b.matrix_local.copy()
    pm = (mats or {}).get(b.parent.name)
    if pm is None:
        pm = rig_ob.pose.bones[b.parent.name].matrix
    return pm @ b.parent.matrix_local.inverted() @ b.matrix_local


def _point(rig_ob, bone: str, rest_point: Vector) -> Vector:
    """Where a rest-pose point carried rigidly by `bone` is in the current pose."""
    pb = rig_ob.pose.bones[bone]
    return pb.matrix @ rig_ob.data.bones[bone].matrix_local.inverted() @ Vector(rest_point)


def _deg(m, compat: Euler | None = None) -> tuple:
    e = m.to_euler('XYZ', compat) if compat is not None else m.to_euler('XYZ')
    return (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z))


def _eu(d) -> Euler:
    return Euler([math.radians(a) for a in d], 'XYZ')


def _frame3(y_dir, z_dir) -> Matrix:
    """A rotation whose Y axis is `y_dir` and whose Z axis is `z_dir` made perpendicular to it."""
    y = Vector(y_dir).normalized()
    z = Vector(z_dir)
    z = (z - y * z.dot(y)).normalized()
    return Matrix((y.cross(z), y, z)).transposed()


ARM_LEN = {'': (PROPORTIONS.upperarm, PROPORTIONS.forearm), '2': (UA2, FA2)}


def place_hand(p: dict, s: str, point: Vector, target, hand_dir, palm, pole, arm: str = '', twist_share: float = 0.6) -> dict:
    """Arm rotations that put `point` (a rest-pose point carried by hand `s` of the upper arms, or of the lower arms with
    `arm='2'`) on `target` with the hand's axis along `hand_dir` and its palm facing `palm` (rig space), the elbow toward
    `pole`. The elbow bends about the upper arm's X axis only; part of the wrist's twist goes to the forearm (pronation),
    the rest stays in the hand."""
    rig_ob = _rig_ob()
    ua, fa, hd = f'upperarm{arm}_{s}', f'forearm{arm}_{s}', f'hand{arm}_{s}'
    M = _frame3(hand_dir, palm)
    hb = rig_ob.data.bones[hd]
    off = hb.matrix_local.inverted() @ Vector(point)
    W = Vector(target) - M @ off
    _apply(rig_ob, p)
    F = _frame(rig_ob, ua)
    S = F.translation.copy()
    l1, l2 = ARM_LEN[arm]
    dvec = W - S
    d = min(max(dvec.length, abs(l1 - l2) + 1e-4), (l1 + l2) * 0.9995)
    u = dvec.normalized()
    pv = Vector(pole).normalized()
    v = pv - u * pv.dot(u)
    v = v.normalized() if v.length > 1e-6 else Vector((0, 0, 1)).cross(u).normalized()
    a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h = math.sqrt(max(l1 * l1 - a * a, 0.0))
    E = S + u * a + v * h
    yu = (E - S).normalized()
    f = (S + u * d - E).normalized()
    z = f - yu * f.dot(yu)
    z = z.normalized() if z.length > 1e-6 else v
    R = Matrix((yu.cross(z), yu, z)).transposed()
    uq = _deg(F.to_3x3().normalized().inverted() @ R)
    bend = math.degrees(yu.angle(f))
    out = {ua: uq, fa: (bend, 0.0, 0.0)}

    def hand_local(armp: dict) -> Matrix:
        _apply(rig_ob, pose(p, armp))
        return _frame(rig_ob, hd).to_3x3().normalized().inverted() @ M

    q = hand_local(out).to_quaternion()
    tw = 2 * math.atan2(q.y, q.w)
    tw = (tw + math.pi) % (2 * math.pi) - math.pi
    fq = Quaternion((1, 0, 0), math.radians(bend)) @ Quaternion((0, 1, 0), tw * twist_share)
    out[fa] = _deg(fq.to_matrix())
    out[hd] = _deg(hand_local(out))
    _apply(rig_ob, {})
    return out


def probe(p: dict) -> dict:
    """Rig-space points of pose `p` (for authoring)."""
    rig_ob = _rig_ob()
    _apply(rig_ob, p)
    out = {
        'palm_l': _point(rig_ob, 'hand_L', PALM_L), 'palm_r': _point(rig_ob, 'hand_R', PALM_R),
        'shuttle_l': _point(rig_ob, 'hand2_L', SHUTTLE_L), 'shuttle_r': _point(rig_ob, 'hand2_R', SHUTTLE_R),
        'head': _point(rig_ob, 'head', HEAD_C), 'halo': _point(rig_ob, 'halo', HALO_C),
    }
    _apply(rig_ob, {})
    return out


# ------------------------------------------------------------------ the per-frame pass: gown, train, weft, wheel, veil
SKIRT_BONES = tuple(b[0] for b in SKIRT)
SKIRT_LEN = tuple((Vector(t) - Vector(h)).length for _, h, t, _ in SKIRT)
SKIRT_CLEAR = 0.065      # bone tails stay this high: the hem between two bones and the cloth's thickness stay clear too
SKIRT_FLARE = 55.0       # degrees below the horizontal a skirt bone may open to before it gathers (shortens) instead
SKIRT_OUT = 0.12         # how strongly a gathering skirt bone opens toward its own side (see `_gather`)
# The most a panel turns with the legs: walking turns them far less; kneeling or sitting turns the thighs a quarter turn
# and more, where the front drapes over the knees but the back and sides must not swing in under the body.
SKIRT_MAX_TURN = {'skirt_F': 90.0, 'skirt_L': 40.0, 'skirt_B': 25.0, 'skirt_R': 40.0}
SKIRT_FOLLOW = {'skirt_F': 0.7, 'skirt_L': 0.6, 'skirt_B': 0.6, 'skirt_R': 0.6}
LEAD_BLEND = 0.3         # difference in forwardness of the thighs over which the front hands over from one to the other
# The legs push the gown out: points along each thigh and shin (fraction along the bone, the leg's radius there) must
# stay inside the gown's inner shell; a panel opens outward (about its hinge at the waist) until they do.
LEG_SAMPLES = (('thigh', 0.35, 0.052), ('thigh', 0.6, 0.048), ('thigh', 0.82, 0.045), ('thigh', 1.0, 0.042),
               ('shin', 0.2, 0.041), ('shin', 0.4, 0.04), ('shin', 0.6, 0.038), ('shin', 0.85, 0.036))
GOWN_INNER = 0.03    # the inner shell (solidify 0.01), plus room for the panels blending with their neighbours and the hips
PUSH_SPAN = 60.0     # degrees either side of a panel's outward direction in which a leg point pushes that panel
PUSH_MAX = 80.0      # the most a panel opens for the legs (degrees)
PUSH_FADE = 20.0     # degrees inside the span's edge over which a point's demand fades in
PUSH_SETTLE = 4.0    # degrees per frame at most that a pushed panel falls back (cloth settles; it is pushed at once)
PUSH_SKEW = 1.5      # extra opening (fraction) for a point at the edge of the span, where the panel shares the cloth with
                     # its neighbour and carries less of it
WEFT_SNAP = {'death': (0.14, 0.4)}   # clip: (start, end) in seconds of the weft running back into its shuttle
TRAIN_BONES = ('train_01', 'train_02', 'train_03')
TRAIN_LEN = tuple((Vector(t) - Vector(h)).length for _, h, t in TRAIN)
TRAIN_CLEAR = 0.034
TRAIN_HANG = 78.0
VEIL_LEN = (VEIL_TAIL - VEIL_HEAD).length
VEIL_CLEAR = 0.06
# Per clip: (train lift deg, train sway deg, veil trail): sways run at the clip's loop period; the veil trail is how far
# the back drape leans back from plumb (a fraction of the drop).
MOTION = {
    'idle': (0.0, 1.5, 0.18), 'idle_flourish': (0.0, 2.0, 0.2), 'run': (16.0, 6.0, 0.3), 'dash': (24.0, 4.0, 0.34),
    'death': (0.0, 0.0, 0.2), 'entrance': (2.0, 3.0, 0.24), 'select': (2.0, 4.0, 0.24), 'victory': (0.0, 2.5, 0.24),
    'defeat': (0.0, 1.0, 0.2),
}


def _ease_out(u: float) -> float:
    u = min(1.0, max(0.0, u))
    return 1 - (1 - u) ** 2


def _smooth(u: float) -> float:
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


def _halo_spin(name: str, t: float, length: float) -> float:
    """The wheel's turn (degrees) at time t of clip `name`. The wheel repeats every 60 degrees (six spokes, six beads,
    twelve warps, eighteen pegs), so the loops turn 60 degrees and wrap without a seam; the other clips end on whole
    turns, so a clip that follows starting at zero blends without the wheel swinging back."""
    u = t / length
    if name == 'idle':
        return 60.0 * u                      # a slow turn
    if name == 'run':
        return 60.0 * u
    if name == 'idle_flourish':
        return 360.0 * _smooth(u)
    if name == 'entrance':
        return 720.0 * _smooth(u)            # spins up, then settles
    if name == 'select':
        return 360.0 * _smooth(u)            # turns once
    if name == 'victory':
        return 360.0 * _ease_out(u * 1.3)
    if name == 'death':
        return 360.0 * _ease_out(u * 1.25)   # winds down and stops
    if name == 'defeat':
        return 360.0 * _ease_out(u * 1.6)    # stops early
    return 0.0


def _aim_q(F: Matrix, direction: Vector, twist: float = 0.0) -> Quaternion:
    v = (F.to_3x3().normalized().inverted() @ direction).normalized()
    return Vector((0, 1, 0)).rotation_difference(v) @ Quaternion((0, 1, 0), math.radians(twist))


def _q_to_m(q: Quaternion, scale_y: float = 1.0) -> Matrix:
    return q.to_matrix().to_4x4() @ Matrix.Diagonal((1.0, scale_y, 1.0, 1.0))


def _reach(F: Matrix, length: float, direction: Vector, clear: float, back: Vector) -> Quaternion:
    """A bone pointing along `direction` from its head, bent up as needed (keeping its heading, or `back` when it points
    straight down) so its tail stays at or above `clear`."""
    h = F.translation
    d = direction.normalized()
    if h.z + d.z * length < clear:
        s = max(-1.0, min(1.0, (h.z - clear) / length))
        flat = Vector((d.x, d.y, 0.0)) + back * SKIRT_OUT   # nudged toward `back`: no flip when it points straight down
        flat = flat.normalized() if flat.length > 1e-3 else back
        d = flat * math.sqrt(1 - s * s) - UP * s
    return _aim_q(F, d)


def _train_dir(back: Vector, angle_deg: float, side_deg: float) -> Vector:
    b = Matrix.Rotation(math.radians(side_deg), 3, 'Z') @ back
    a = math.radians(angle_deg)
    return b * math.cos(a) - UP * math.sin(a)


def _back(rig_ob) -> Vector:
    m = rig_ob.pose.bones['hips'].matrix.to_3x3()
    b = m @ Vector((0, 0, -1))
    b.z = 0.0
    return b.normalized() if b.length > 1e-3 else Vector((0, 1, 0))


def _key(pb, q: Quaternion, frame: int, scale_y: float | None = None) -> None:
    prev = pb.rotation_euler.copy()
    pb.rotation_euler = q.to_euler('XYZ', prev)
    pb.keyframe_insert('rotation_euler', frame=frame, group=pb.name)
    if scale_y is not None:
        pb.scale = (1.0, scale_y, 1.0)
        pb.keyframe_insert('scale', frame=frame, group=pb.name)


LEVEL_FULL, LEVEL_NONE = 0.6, 0.9   # |vertical component| of a train bone up to which it is levelled fully / at all


def _level(F: Matrix, q: Quaternion, prev: float | None = None) -> tuple[Quaternion, float]:
    """`q` turned about the bone's own axis so its local Z (the train panel's width) lies level, for a bone lying near
    the floor; a bone hanging nearly plumb keeps the turn of its aim (its width has no level to find there, and the
    turn that levels it swings wildly with small changes of direction), with a smooth blend between. Of the two
    levelling turns half a turn apart, the one nearest the previous frame's (`prev`) is kept, so the panel never flips
    over between two frames. Returns the rotation and the full levelling turn (for the next frame)."""
    m = F.to_3x3().normalized() @ q.to_matrix()
    xw, yw, zw = m.col[0], m.col[1], m.col[2]
    a = math.atan2(-zw.z, xw.z)
    if prev is not None:
        a = min((a + k * math.pi for k in (-2, -1, 0, 1, 2)), key=lambda c: abs(c - prev))
    elif a > math.pi / 2:
        a -= math.pi
    elif a < -math.pi / 2:
        a += math.pi
    frac = 1.0 - _smooth((abs(yw.z) - LEVEL_FULL) / (LEVEL_NONE - LEVEL_FULL))
    return q @ Quaternion((0, 1, 0), a * frac), a


_LEVEL_PREV: dict = {}   # per train bone, its full levelling turn on the previous frame of the clip being keyed


def _chain(rig_ob, bones, lengths, dirs, back: Vector, clear: float, level: bool = False) -> list[Quaternion]:
    mats: dict = {}
    qs = []
    for b, L, d in zip(bones, lengths, dirs):
        F = _frame(rig_ob, b, mats)
        q = _reach(F, L, d, clear, back)
        if level:
            q, _LEVEL_PREV[b] = _level(F, q, _LEVEL_PREV.get(b))
        mats[b] = F @ _q_to_m(q)
        qs.append(q)
    return qs


def _thigh_turns(rig_ob) -> dict:
    """Per side, the thigh's rotation (rig space) beyond what the hips alone give it, and how far forward it points."""
    hips_r = (rig_ob.pose.bones['hips'].matrix @ rig_ob.data.bones['hips'].matrix_local.inverted()).to_3x3().normalized()
    fwd = hips_r @ FRONT
    out = {}
    for s in 'LR':
        rb = rig_ob.data.bones['thigh_' + s]
        rest = (hips_r @ (rb.tail_local - rb.head_local)).normalized()
        pb = rig_ob.pose.bones['thigh_' + s]
        now = (pb.tail - pb.head).normalized()
        out[s] = (rest.rotation_difference(now), now.dot(fwd))
    return out


def _gather(F: Matrix, length: float, direction: Vector, clear: float, back: Vector) -> tuple[Quaternion, float]:
    """A skirt bone pointing along `direction`, its tail kept at or above `clear`: it opens outward down to SKIRT_FLARE
    below the horizontal, then shortens, as cloth gathers on the floor. Returns the rotation and the length scale."""
    h = F.translation
    d = direction.normalized()
    if h.z + d.z * length >= clear:
        return _aim_q(F, d), 1.0
    # Which way it opens: the cloth's own heading without any part that points in under the body (cloth gathers
    # round the body, never beneath it), nudged toward its panel's outward side (`back` here), so a bone pointing
    # almost straight down opens outward instead of flipping between headings from one frame to the next.
    flat = Vector((d.x, d.y, 0.0))
    inward = flat.dot(back)
    if inward < 0:
        flat -= back * inward
    flat += back * SKIRT_OUT
    flat = flat.normalized() if flat.length > 1e-3 else back
    room = max(h.z - clear, 0.0)
    # Never steeper than asked: a panel the legs pushed out flatter than SKIRT_FLARE keeps that slope and shortens.
    steep = math.asin(max(-1.0, min(1.0, -d.z)))
    a = max(math.asin(min(room / length, 1.0)), min(math.radians(SKIRT_FLARE), steep))
    scale = 1.0 if room >= length * math.sin(a) else max(room / (length * math.sin(a)), 0.05)
    return _aim_q(F, flat * math.cos(a) - UP * math.sin(a)), scale


def _gown_at(z: float) -> tuple[float, float, float]:
    """The rest gown's section (rx, ry, dy) at height z, held at the profile's ends."""
    rows = GOWN_PROFILE
    if z >= rows[0][0]:
        return rows[0][1:]
    for r0, r1 in zip(rows, rows[1:]):
        if r1[0] <= z <= r0[0]:
            t = (r0[0] - z) / (r0[0] - r1[0])
            return tuple(r0[j] + (r1[j] - r0[j]) * t for j in (1, 2, 3))
    return rows[-1][1:]


def _reach_out(p: Vector, outward: Vector) -> float:
    """How far the rest gown reaches along `outward` (a panel's direction: one of the four axes) at the height of `p`
    and at `p`'s offset across that direction, from the waist's axis; never less than 0.3 of its full reach, so a
    point far off to the side asks a smooth, bounded opening of this panel and leaves the rest to its neighbour."""
    rx, ry, dy = _gown_at(p.z)
    if abs(outward.x) > abs(outward.y):
        semi, across, centre, off = rx, ry, 0.0, p.y - dy
    else:
        semi, across, centre, off = ry, rx, dy * outward.y, p.x
    return centre + semi * math.sqrt(max(1.0 - (off / across) ** 2, 0.09))


def _inside(p: Vector, margin: float, outward: Vector) -> bool:
    """Whether a ball of radius `margin` at `p` (hips rest space) lies inside the rest gown's inner shell along
    `outward`."""
    return p.dot(outward) + margin + GOWN_INNER <= _reach_out(p, outward)


def _push(head: Vector, outward: Vector, pts: list[tuple[Vector, float]]) -> float:
    """How far (degrees) a panel hinged at `head` must open toward `outward` so that the leg points around that
    direction lie inside the gown it carries (all in hips rest space; the panel taken as rigid). A point's demand fades
    in over the edge of PUSH_SPAN and grows toward it (PUSH_SKEW), where the panel shares the cloth with its neighbour;
    every demand is continuous in the point's position, so the opening never jumps between frames."""
    axis = (-UP).cross(outward).normalized()
    cos_span = math.cos(math.radians(PUSH_SPAN))
    cos_full = math.cos(math.radians(PUSH_SPAN - PUSH_FADE))
    need = 0.0
    for p, r in pts:
        flat = Vector((p.x, p.y, 0.0))
        if flat.length < 1e-4 or p.z > head.z - 0.03:
            continue
        c = flat.normalized().dot(outward)
        if c <= cos_span or _inside(p, r, outward):
            continue
        q = p - head

        def ok(deg: float) -> bool:
            return _inside(head + Quaternion(axis, -math.radians(deg)) @ q, r, outward)

        lo, hi = 0.0, PUSH_MAX
        for k in range(2, int(PUSH_MAX) + 1, 2):
            if ok(float(k)):
                hi = float(k)
                break
            lo = float(k)
        for _ in range(6):
            mid = 0.5 * (lo + hi)
            lo, hi = (lo, mid) if ok(mid) else (mid, hi)
        fade = _smooth((c - cos_span) / (cos_full - cos_span))
        skew = 1.0 + PUSH_SKEW * (1.0 - c) / (1.0 - cos_span)
        need = max(need, min(hi * skew, PUSH_MAX) * fade)
    return need


_OPEN_PREV: dict = {}   # per skirt panel, how far the legs held it open on the previous frame of the clip being keyed


def _skirt(rig_ob, back: Vector) -> list[tuple[Quaternion, float]]:
    turns = _thigh_turns(rig_ob)
    avg = turns['L'][0].slerp(turns['R'][0], 0.5)
    # The front follows the leading leg, the back the trailing one (handing over smoothly as the legs pass each other),
    # each side its own leg (so a knee swinging forward carries the side of the gown with it instead of pushing
    # through it).
    lead_l = _smooth(0.5 + (turns['L'][1] - turns['R'][1]) / LEAD_BLEND)
    lead = turns['R'][0].slerp(turns['L'][0], lead_l)
    trail = turns['L'][0].slerp(turns['R'][0], lead_l)
    leg_turn = {'skirt_F': avg.slerp(lead, 0.5), 'skirt_L': avg.slerp(turns['L'][0], 0.6),
                'skirt_B': avg.slerp(trail, 0.5), 'skirt_R': avg.slerp(turns['R'][0], 0.6)}
    # Hips rest space: the gown's own frame, where its rest profile holds.
    D = rig_ob.pose.bones['hips'].matrix @ rig_ob.data.bones['hips'].matrix_local.inverted()
    Di = D.inverted()
    D3 = D.to_3x3().normalized()
    legs = []
    for s in 'LR':
        for bone, t, r in LEG_SAMPLES:
            pb = rig_ob.pose.bones[f'{bone}_{s}']
            legs.append((Di @ pb.head.lerp(pb.tail, t), r))
    out = []
    for b, L in zip(SKIRT_BONES, SKIRT_LEN):
        F = _frame(rig_ob, b)
        rest = F.to_3x3().normalized() @ Vector((0, 1, 0))
        turn = Quaternion().slerp(leg_turn[b], SKIRT_FOLLOW[b])
        if turn.w < 0:
            turn = -turn
        cap = math.radians(SKIRT_MAX_TURN[b])
        if turn.angle > cap:
            turn = Quaternion(turn.axis, cap)
        outward = Vector((rest.x, rest.y, 0.0))
        outward = outward.normalized() if outward.length > 1e-3 else back
        # Then the legs push it open: the leg points taken back through the follow turn, in the gown's rest frame.
        rb = rig_ob.data.bones[b]
        head = rb.head_local.copy()
        d0 = (rb.tail_local - rb.head_local).normalized()
        o0 = Vector((d0.x, d0.y, 0.0)).normalized()
        tl = (D3.inverted() @ turn.to_matrix() @ D3).to_quaternion()
        tli = tl.inverted()
        pts = [(head + tli @ (p - head), r) for p, r in legs]
        opened = _push(head, o0, pts)
        prev = _OPEN_PREV.get(b)
        if prev is not None:
            opened = max(opened, prev - PUSH_SETTLE)
        _OPEN_PREV[b] = opened
        d = turn @ (D3 @ (Quaternion((-UP).cross(o0).normalized(), math.radians(opened)) @ d0))
        out.append(_gather(F, L, d, SKIRT_CLEAR, outward))
    return out


def _weft(rig_ob) -> tuple[Quaternion, float]:
    """The weft aimed from the left shuttle to the right one, and its stretch."""
    a = _point(rig_ob, 'hand2_L', SHUTTLE_L)
    b = _point(rig_ob, 'hand2_R', SHUTTLE_R)
    F = _frame(rig_ob, 'weft')
    d = b - a
    return _aim_q(F, d), max(d.length, 0.01) / WEFT_REST


def _veil_q(rig_ob, trail: float, back: Vector) -> Quaternion:
    """The veil's back drape: halfway between where the head carries it and hanging plumb, leaning back by `trail`."""
    F = _frame(rig_ob, 'veil')
    carried_dir = F.to_3x3().normalized() @ Vector((0, 1, 0))
    plumb = (-UP + back * trail).normalized()
    return _reach(F, VEIL_LEN, carried_dir.lerp(plumb, 0.6), VEIL_CLEAR, back)


def _base_frame(rig_ob, name: str, f: int, n: int, loop: bool, length: float) -> None:
    lift, sway, trail = MOTION.get(name, (0.0, 0.0, 0.2))
    ph = 2 * math.pi * f / max(n, 1)
    wave = math.sin(ph) if loop else math.sin(ph * 0.5)
    back = _back(rig_ob)
    sk = _skirt(rig_ob, back)
    for b, (q, sc) in zip(SKIRT_BONES, sk):
        _key(rig_ob.pose.bones[b], q, f, sc)
    Fb = _frame(rig_ob, 'skirt_B')
    along = (Fb.to_3x3().normalized() @ sk[2][0].to_matrix()) @ Vector((0, 1, 0))
    lifted = -lift * (0.7 + 0.3 * math.sin(2 * ph))
    tr = _chain(rig_ob, TRAIN_BONES, TRAIN_LEN,
                (along, _train_dir(back, TRAIN_HANG, sway * 0.4 * wave), _train_dir(back, lifted, sway * wave)),
                back, TRAIN_CLEAR, level=True)
    for b, q in zip(TRAIN_BONES, tr):
        _key(rig_ob.pose.bones[b], q, f)
    q, s = _weft(rig_ob)
    snap = WEFT_SNAP.get(name)
    if snap is not None:   # the weave breaks: the weft runs back into the left shuttle and stays gone
        s *= max(1.0 - _smooth((f / anim.FPS - snap[0]) / (snap[1] - snap[0])), 0.002)
    _key(rig_ob.pose.bones['weft'], q, f, s)
    _key(rig_ob.pose.bones['veil'], _veil_q(rig_ob, trail, back), f)
    pb = rig_ob.pose.bones['halo']
    pb.rotation_euler = (0.0, math.radians(_halo_spin(name, f / anim.FPS, length)), 0.0)
    pb.keyframe_insert('rotation_euler', frame=f, group='halo')


def post_pass(rig_ob, clip_list: list[tuple[str, float, bool, bool]]) -> dict:
    """Called by the build after the clips are written: keys the skirt, the train, the weft, the veil's drape and the
    wheel on every frame of each base clip from the evaluated pose. The overlays leave the lower arms alone (they move
    only with the spine, rigidly), so the weft needs no overlay keys."""
    scene = bpy.context.scene
    report = {}
    for name, length, loop, overlay in clip_list:
        if overlay:
            continue
        act = bpy.data.actions[name]
        n = round(length * anim.FPS)
        rig_ob.animation_data.action = act
        _LEVEL_PREV.clear()
        _OPEN_PREV.clear()
        if loop:   # a loop starts with the gown as the end of a cycle left it, so the seam does not jump
            for f in range(0, n + 1):
                scene.frame_set(f)
                bpy.context.view_layer.update()
                _skirt(rig_ob, _back(rig_ob))
        for f in range(0, n + 1):
            scene.frame_set(f)
            bpy.context.view_layer.update()
            _base_frame(rig_ob, name, f, n, loop, length)
        rig_ob.animation_data.action = None
        report[name] = n + 1
    for pb in rig_ob.pose.bones:
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)
    scene.frame_set(0)
    return report


# ------------------------------------------------------------------ clips (CHARACTER_ANIMATION_GUIDELINES.md §3)
# Degrees from the rest A-pose in each bone's local axes (+X bends forward, +Z raises an arm sideways, the knee bends
# with -X, +X on a foot lifts the toes). Written in left-side terms; `sym`/`side` mirror the right side. Both pairs of
# hands are posed by `place_hand` from where the palms (upper) and the shuttles (lower) should be.
RELAX = pose(sym('fingers_01', x=8), sym('fingers_02', x=10), sym('index_01', x=4), sym('index_02', x=6),
             sym('thumb_01', x=4), sym('thumb_02', x=4))
OPEN = pose(sym('fingers_01', x=-4), sym('fingers_02', x=-2), sym('index_01', x=-6), sym('index_02', x=-2),
            sym('thumb_01', x=-12), sym('thumb_02', x=-6))
SOLE_CLEARANCE = 0.004
HIP_TO_ANKLE = J['hip_L'].z - ANKLE_Z

TALL = {'spine': (-2.0, 0.0, 0.0), 'chest': (-3.0, 0.0, 0.0), 'neck': (2.0, 0.0, 0.0), 'head': (5.0, 0.0, 0.0)}
# The signature pose: the upper hands hover palm-down over the weft the lower hands hold taut in front of the waist.
UP_AT = (0.17, -0.36, 1.30)
UP_DIR, UP_PALM, UP_POLE = (-0.3, -1.0, -0.2), (-0.15, -0.1, -1.0), (1.0, 0.4, -0.5)
LOW_AT = (0.14, -0.28, 0.99)
LOW_DIR, LOW_PALM, LOW_POLE = (-0.2, -1.0, 0.05), (-0.25, 0.0, 1.0), (1.0, 0.6, 0.1)


def _uppers(b: dict, l_at, r_at, hand_dir=UP_DIR, palm=UP_PALM, pole=UP_POLE, fingers=RELAX, r_dir=None, r_palm=None) -> dict:
    """Both upper hands: palm centres at `l_at` and `r_at` (rig space); directions in left-side terms, mirrored for the
    right hand unless given."""
    rd = r_dir if r_dir is not None else _mx(hand_dir)
    rp = r_palm if r_palm is not None else _mx(palm)
    return pose(place_hand(b, 'L', PALM_L, l_at, hand_dir, palm, pole), place_hand(b, 'R', PALM_R, r_at, rd, rp, _mx(pole)),
                fingers)


def _lowers(b: dict, l_at, r_at, hand_dir=LOW_DIR, palm=LOW_PALM, pole=LOW_POLE) -> dict:
    """Both lower hands: shuttle centres at `l_at` and `r_at` (rig space)."""
    return pose(place_hand(b, 'L', SHUTTLE_L, l_at, hand_dir, palm, pole, arm='2'),
                place_hand(b, 'R', SHUTTLE_R, r_at, _mx(hand_dir), _mx(palm), _mx(pole), arm='2'))


def _stance_body() -> dict:
    return pose(TALL, sym('thigh', z=2.0), sym('foot', z=0.0), hips(0.0, 0.0, 0.0))


_STANCE: dict = {}


def stance() -> dict:
    if not _STANCE:
        b = _stance_body()
        _STANCE.update(pose(b, _uppers(b, UP_AT, _mx(UP_AT)), _lowers(b, LOW_AT, _mx(LOW_AT))))
    return dict(_STANCE)


def _weight_shift(d: float) -> dict:
    """Hips `d` metres toward the left (+X) with the thighs counter-rotated so the feet stay planted."""
    a = math.degrees(math.atan2(d, HIP_TO_ANKLE))
    return pose(hips(d, 0.0, 0.0), side('thigh', 'L', z=2.0 - a), side('thigh', 'R', z=2.0 + a))


def _planted(s: str, up: float, fwd: float, ankle_fwd: float, spread: float = 2.0) -> dict:
    return pose(anim.leg_ik(J, s, up, fwd, ankle_fwd, ANKLE_Z + SOLE_CLEARANCE, 0.0, spread=spread), side('toe', s, x=0.0))


def _on_ball(s: str, up: float, fwd: float, ball_fwd: float, pitch: float, spread: float = 2.0) -> dict:
    af, az = anim.ankle_on_ball(J, s, ball_fwd, pitch)
    return pose(anim.leg_ik(J, s, up, fwd, af, az + SOLE_CLEARANCE, pitch, spread=spread), side('toe', s, x=-pitch))


def _kneel(s: str, up: float, fwd: float, ball_back: float, pitch: float = -80.0, spread: float = 3.0) -> dict:
    """A leg kneeling on tucked toes: the ball of the foot on the floor `ball_back` metres behind the rig origin, the
    heel up under the hips, the toes bent flat on the floor. (Under the gown nothing of it shows but the hem; the
    tucked toes keep the foot clear of the floor through the whole fall, where a flat instep would swing the toes
    through it.)"""
    return _on_ball(s, up, fwd, -ball_back, pitch, spread=spread)


def _mix(a: dict, b: dict, t: float) -> dict:
    """The pose a fraction `t` of the way from `a` to `b` (each angle and the hips' offset, linearly)."""
    out = {}
    for k in sorted(set(a) | set(b)):
        va, vb = a.get(k, (0.0, 0.0, 0.0)), b.get(k, (0.0, 0.0, 0.0))
        out[k] = tuple(x + (y - x) * t for x, y in zip(va, vb))
    return out


def _legs(up: float, fwd: float, ball_l: float, ball_r: float, pitch: float = 0.0, spread: float = 2.0) -> dict:
    """Both legs solved with the balls of the feet on the floor (`ball_*` metres ahead of the rig origin, the feet
    pitched by `pitch`, heel up when negative) and the hips moved by (`up`, `fwd`). A flat planted foot is the case
    pitch = 0 (its ankle 0.14 m behind the ball)."""
    return pose(_on_ball('L', up, fwd, ball_l, pitch, spread=spread), _on_ball('R', up, fwd, ball_r, pitch, spread=spread),
                hips(0.0, up, fwd))


STAND = (0.0, 0.0, 0.14, 0.14, 0.0, 2.0)   # the stance's legs as `_legs` parameters


def _between(t0: float, p0: dict, l0: tuple, t1: float, p1: dict, l1: tuple, n: int) -> list:
    """`n` keys evenly between key (t0, p0) and key (t1, p1): the body mixed, the legs solved again from the mixed leg
    parameters (`_legs`). Interpolated joint angles alone would swing a bending leg's foot through the floor between
    two keys; solved keys every few frames keep it on the floor."""
    out = []
    for i in range(1, n + 1):
        f = i / (n + 1)
        lp = tuple(a + (b - a) * f for a, b in zip(l0, l1))
        out.append((t0 + (t1 - t0) * f, pose(_mix(p0, p1, f), _legs(*lp))))
    return out


def clip_idle() -> list:
    # The lower hands pass the weft: the left draws it out wide while the right holds, they meet, the right draws it out;
    # the upper hands beat down lightly as each pass ends. Breathing, a small weight shift.
    b = _stance_body()
    st = stance()
    breathe = add(b, {'chest': (-2.0, 0.0, 0.0), 'neck': (1.0, 0.0, 0.0)})
    draw_l = pose(breathe, _weight_shift(0.006), {'head': (5.0, 5.0, 0.0)},
                  _lowers(breathe, (0.36, -0.22, 1.01), (-0.10, -0.29, 0.99)),
                  _uppers(breathe, (0.2, -0.34, 1.26), (-0.15, -0.37, 1.31)))
    meet = pose(b, _lowers(b, (0.08, -0.3, 0.99), (-0.08, -0.3, 0.99)), _uppers(b, (0.15, -0.36, 1.32), (-0.15, -0.36, 1.32)))
    draw_r = pose(breathe, _weight_shift(-0.006), {'head': (5.0, -5.0, 0.0)},
                  _lowers(breathe, (0.10, -0.29, 0.99), (-0.36, -0.22, 1.01)),
                  _uppers(breathe, (0.15, -0.37, 1.31), (-0.2, -0.34, 1.26)))
    return [(0.0, st), (0.75, draw_l), (1.6, meet), (2.4, draw_r)]


def clip_idle_flourish() -> list:
    # The upper hands rise and draw warp threads apart overhead while the lower hands throw the weft wide; the head
    # lifts to follow; everything settles back to the weave.
    b = _stance_body()
    st = stance()
    lift = add(b, {'chest': (-5.0, 0.0, 0.0), 'neck': (-3.0, 0.0, 0.0), 'head': (-6.0, 0.0, 0.0)})
    raise_ = pose(lift, _uppers(lift, (0.2, -0.3, 1.6), (-0.2, -0.3, 1.6), hand_dir=(0.0, -0.4, 1.0), palm=(-1.0, -0.2, 0.0),
                                pole=(1.0, 0.3, -0.6)),
                  _lowers(lift, (0.2, -0.27, 1.0), (-0.2, -0.27, 1.0)))
    apart = pose(lift, _uppers(lift, (0.5, -0.2, 1.7), (-0.5, -0.2, 1.7), hand_dir=(0.6, -0.3, 0.8), palm=(-1.0, -0.3, 0.1),
                               pole=(1.0, 0.4, -0.8), fingers=OPEN),
                 _lowers(lift, (0.4, -0.18, 1.02), (-0.4, -0.18, 1.02)))
    back_down = pose(b, _uppers(b, (0.12, -0.38, 1.38), (-0.12, -0.38, 1.38)), _lowers(b, (0.1, -0.3, 0.99), (-0.1, -0.3, 0.99)))
    return [(0.0, st), (0.5, raise_), (1.1, apart), (1.45, add(apart, {'head': (-2.0, 0.0, 0.0)})), (1.85, back_down),
            (2.25, st), (2.4, st)]


# Run: 0.6 s, two mirrored steps of 9 frames (the shared 6.0 m/s at rate 1, CHARACTER_ANIMATION_GUIDELINES.md §4). A
# quick glide with short steps under the gown: the swinging foot skims low (placed by its ankle, a few centimetres off
# the floor), so neither heel ever kicks out through the back of the gown; the lower hands keep the weft close in front of the hips, the upper arms
# trail back a little.
RUN_STEP = 9 / anim.FPS
RUN_KEYS = (
    (0, -0.05, ('ankle', 0.16, ANKLE_Z + 0.0005, 6.0), ('ball', -0.22, -30.0)),
    (1, -0.065, ('ankle', 0.05, ANKLE_Z, 0.0), ('ankle', -0.2, ANKLE_Z + 0.06, -20.0)),
    (2, -0.05, ('ball', -0.03, -10.0), ('ankle', -0.05, ANKLE_Z + 0.07, -10.0)),
    (3, -0.028, ('ball', -0.16, -24.0), ('ankle', 0.08, ANKLE_Z + 0.06, 0.0)),
    (6, -0.01, ('ankle', -0.24, ANKLE_Z + 0.07, -20.0), ('ankle', 0.2, ANKLE_Z + 0.03, 8.0)),
)
RUN_BODY = {'spine': (9.0, 0.0, 0.0), 'chest': (2.0, 0.0, 0.0), 'neck': (-3.0, 0.0, 0.0), 'head': (-5.0, 0.0, 0.0)}


def _leg(s: str, up: float, spec: tuple) -> dict:
    if spec[0] == 'ankle':
        _, fwd, z, pitch = spec
        return pose(anim.leg_ik(J, s, up, 0.0, fwd, z + SOLE_CLEARANCE, pitch, spread=2.0), side('toe', s, x=0.0))
    if spec[0] == 'ball':
        _, ball_fwd, pitch = spec
        fwd, z = anim.ankle_on_ball(J, s, ball_fwd, pitch)
        return pose(anim.leg_ik(J, s, up, 0.0, fwd, z + SOLE_CLEARANCE, pitch, spread=2.0), side('toe', s, x=-pitch))
    return pose(side('thigh', s, x=spec[0], z=2.0), side('shin', s, x=spec[1]), side('foot', s, x=spec[2]), side('toe', s, x=0.0))


def clip_run() -> list:
    low = _lowers(RUN_BODY, (0.11, -0.25, 1.0), (-0.11, -0.25, 1.0))
    keys = []
    for step in (0, 1):
        for i, (frame, up, left, right) in enumerate(RUN_KEYS):
            legs = pose(_leg('L', up, left), _leg('R', up, right), hips(0.0, up, 0.0))
            if step:
                legs = anim.mirror_pose(legs)
            sw = 0.25 * (legs['thigh_R'][0] - legs['thigh_L'][0])
            arms = pose(side('upperarm', 'L', x=-12 + sw, z=-10), side('upperarm', 'R', x=-12 - sw, z=-10), sym('forearm', x=48),
                        sym('hand', x=-10), RELAX)
            twist = {'chest': (2.0, -0.1 * sw, 0.0)}
            keys.append((step * RUN_STEP + frame / anim.FPS, pose(RUN_BODY, legs, arms, twist, low)))
    return keys


def clip_dash() -> list:
    # A gliding lunge: push off the right ball, a long low glide with the upper arms swept back and the weft tucked to
    # the hips, the left foot plants and the body rises back to the stance.
    lean = {'spine': (18.0, 0.0, 0.0), 'chest': (4.0, 0.0, 0.0), 'neck': (-6.0, 0.0, 0.0), 'head': (-8.0, 0.0, 0.0)}
    tuck = _lowers(lean, (0.1, -0.2, 1.0), (-0.1, -0.2, 1.0))
    swept = pose(sym('upperarm', x=-34, z=-6), sym('forearm', x=24), sym('hand', x=-16), OPEN)
    rf, rz = anim.ankle_on_ball(J, 'R', -0.12, -26.0)
    push = pose(lean, side('thigh', 'L', x=34, z=2), side('shin', 'L', x=-50), side('foot', 'L', x=8),
                anim.leg_ik(J, 'R', -0.05, 0.02, rf, rz + SOLE_CLEARANCE, -26.0, spread=2.0), side('toe', 'R', x=26.0),
                swept, tuck, hips(0.0, -0.05, 0.02))
    up, fwd = -0.08, 0.04
    lunge = pose(lean, anim.leg_ik(J, 'L', up, fwd, 0.34, 0.13, 10.0, spread=3.0),
                 anim.leg_ik(J, 'R', up, fwd, -0.38, 0.21, -36.0, spread=3.0), side('toe', 'R', x=0.0),
                 swept, tuck, hips(0.0, up, fwd))
    land = pose(lean, _planted('L', -0.06, 0.02, 0.12), side('thigh', 'R', x=-10, z=2), side('shin', 'R', x=-48),
                side('foot', 'R', x=-18), side('toe', 'R', x=0.0), swept, tuck, hips(0.0, -0.06, 0.02))
    settle_b = add(lean, {'spine': (-10.0, 0.0, 0.0)})
    settle = pose(settle_b, _planted('L', -0.03, 0.01, 0.06), _on_ball('R', -0.03, 0.01, -0.1, -18.0),
                  sym('upperarm', x=-10, z=-6), sym('forearm', x=40), RELAX, tuck, hips(0.0, -0.03, 0.01))
    return [(0.0, stance()), (1 / anim.FPS, push), (2 / anim.FPS, lunge), (6 / anim.FPS, add(lunge, {'head': (-2.0, 0.0, 0.0)})),
            (8 / anim.FPS, land), (9 / anim.FPS, settle), (0.32, stance())]


def clip_death() -> list:
    # The weave breaks: the weft runs back into its shuttle, she recoils, the knees give under the gown, she kneels and
    # folds forward over her knees, the upper arms slack to the floor ahead, the lower hands loose at her sides; the
    # wheel winds down (both in `post_pass`). The legs are solved on every key (planted, then on the balls of the feet, the toes tucked), with solved keys
    # between the big moves (`_between`), so no frame swings a foot or a knee through the floor.
    st = stance()
    b = _stance_body()
    recoil_b = add(b, {'spine': (-6.0, 0.0, 0.0), 'chest': (-8.0, 0.0, 0.0), 'head': (-14.0, 6.0, 0.0)})
    recoil = pose(recoil_b, _uppers(recoil_b, (0.3, -0.26, 1.42), (-0.3, -0.24, 1.4), fingers=OPEN),
                  _lowers(recoil_b, (0.24, -0.2, 1.0), (-0.22, -0.18, 0.98)), _legs(*STAND))
    l_buckle = (-0.3, -0.02, 0.2, 0.18, 0.0, 4.0)
    buckle_b = pose({'spine': (14.0, 0.0, 4.0), 'chest': (8.0, 0.0, 0.0), 'neck': (6.0, 0.0, 0.0), 'head': (10.0, 0.0, 0.0)},
                    _legs(*l_buckle))
    buckle = pose(buckle_b, sym('upperarm', x=10, z=-18), sym('forearm', x=24), RELAX,
                  _lowers(buckle_b, (0.22, -0.16, 0.74), (-0.2, -0.16, 0.72), palm=(0.4, 0.0, 1.0)))
    l_kneel = (-0.52, 0.06, -0.36, -0.36, -80.0, 3.0)
    kneel_b = pose({'spine': (22.0, 0.0, 0.0), 'chest': (12.0, 0.0, 0.0), 'neck': (10.0, 0.0, 0.0), 'head': (14.0, 0.0, 0.0)},
                   _legs(*l_kneel))
    kneel = pose(kneel_b, sym('upperarm', x=24, z=-14), sym('forearm', x=20), RELAX,
                 sym('upperarm2', x=6, z=-10), sym('forearm2', x=10))
    l_drop = (-0.42, 0.03, -0.18, -0.18, -45.0, 3.5)
    drop = pose(_mix(buckle, kneel, 0.5), _legs(*l_drop))
    l_fold = (-0.62, -0.155, -0.36, -0.36, -80.0, 3.0)
    fold_b = pose({'spine': (40.0, 0.0, 0.0), 'chest': (24.0, 0.0, 0.0), 'neck': (12.0, 0.0, 0.0), 'head': (18.0, 0.0, 6.0)},
                  _legs(*l_fold))
    fold = pose(fold_b, sym('upperarm', x=62, z=-6), sym('forearm', x=12), sym('hand', x=-20), OPEN,
                sym('upperarm2', x=-4, z=-20), sym('forearm2', x=6), sym('hand2', x=10))
    rest = add(fold, {'head': (4.0, 0.0, 2.0), 'chest': (2.0, 0.0, 0.0)})
    return ([(0.0, st), (0.12, recoil)] + _between(0.12, recoil, STAND, 0.42, buckle, l_buckle, 3) + [(0.42, buckle)]
            + _between(0.42, buckle, l_buckle, 0.57, drop, l_drop, 1) + [(0.57, drop)]
            + _between(0.57, drop, l_drop, 0.72, kneel, l_kneel, 1) + [(0.72, kneel)]
            + _between(0.72, kneel, l_kneel, 0.98, fold, l_fold, 2) + [(0.98, fold), (1.2, rest)])


def clip_entrance() -> list:
    # Woven from the hem upward (the threads are the effect's job): she starts low and folded, the arms crossed in,
    # rises to full height while the four arms unfold, then settles into the weave. The wheel spins up (`post_pass`).
    b = _stance_body()
    st = stance()
    l_low = (-0.32, 0.0, 0.16, 0.14, 0.0, 2.0)
    low_b = pose({'spine': (26.0, 0.0, 0.0), 'chest': (14.0, 0.0, 0.0), 'neck': (10.0, 0.0, 0.0), 'head': (22.0, 0.0, 0.0)},
                 _legs(*l_low))
    low = pose(low_b, _uppers(low_b, (-0.1, -0.2, 1.12), (0.1, -0.2, 1.1), hand_dir=(0.3, 0.2, 1.0), palm=(-0.2, 1.0, 0.0),
                              pole=(1.0, 0.2, -0.8)),
               _lowers(low_b, (0.02, -0.18, 0.72), (-0.02, -0.18, 0.7)))
    l_mid = (-0.14, 0.0, 0.16, 0.14, 0.0, 2.0)
    mid_b = pose({'spine': (10.0, 0.0, 0.0), 'chest': (4.0, 0.0, 0.0), 'head': (8.0, 0.0, 0.0)}, _legs(*l_mid))
    mid = pose(mid_b, _uppers(mid_b, (0.16, -0.3, 1.3), (-0.16, -0.3, 1.3)), _lowers(mid_b, (0.12, -0.24, 0.88), (-0.12, -0.24, 0.88)))
    tall = add(b, {'chest': (-5.0, 0.0, 0.0), 'head': (-4.0, 0.0, 0.0)})
    unfurl = pose(tall, _uppers(tall, (0.42, -0.22, 1.56), (-0.42, -0.22, 1.56), hand_dir=(0.5, -0.5, 0.5), palm=(-0.3, -0.1, 1.0),
                                pole=(1.0, 0.4, -0.8), fingers=OPEN),
                  _lowers(tall, (0.34, -0.2, 1.02), (-0.34, -0.2, 1.02)), _legs(*STAND))
    return ([(0.0, low)] + _between(0.0, low, l_low, 0.45, mid, l_mid, 2) + [(0.45, mid)]
            + _between(0.45, mid, l_mid, 0.85, unfurl, STAND, 2) + [(0.85, unfurl), (1.15, st), (1.4, st)])


def clip_select() -> list:
    # The veil's thread lights (the expression does it) and the wheel turns once (`post_pass`): she lifts her veiled
    # face to the viewer and draws the weft taut and wide, the upper hands opening over it.
    b = _stance_body()
    st = stance()
    lifted = add(b, {'chest': (-4.0, 0.0, 0.0), 'neck': (-2.0, 0.0, 0.0), 'head': (-8.0, 0.0, 0.0)})
    taut = pose(lifted, _uppers(lifted, (0.28, -0.34, 1.36), (-0.28, -0.34, 1.36), palm=(-0.4, -0.1, -1.0)),
                _lowers(lifted, (0.3, -0.24, 1.0), (-0.3, -0.24, 1.0)))
    return [(0.0, st), (0.3, taut), (0.8, add(taut, {'head': (-1.0, 0.0, 0.0)})), (1.2, st)]


def clip_victory() -> list:
    # All four hands open: the arms gather in, then open wide with the palms up, the weft drawn out to its full width;
    # chest and veil lifted. The wheel turns and the glow brightens (the expression and `post_pass`).
    b = _stance_body()
    st = stance()
    gather = pose(add(b, {'chest': (3.0, 0.0, 0.0), 'head': (6.0, 0.0, 0.0)}),
                  _uppers(b, (0.1, -0.34, 1.3), (-0.1, -0.34, 1.3)), _lowers(b, (0.06, -0.3, 1.0), (-0.06, -0.3, 1.0)))
    proud = add(b, {'spine': (-3.0, 0.0, 0.0), 'chest': (-8.0, 0.0, 0.0), 'neck': (-4.0, 0.0, 0.0), 'head': (-10.0, 0.0, 0.0)})
    open_ = pose(proud, _uppers(proud, (0.5, -0.16, 1.76), (-0.5, -0.16, 1.76), hand_dir=(0.7, -0.3, 0.6), palm=(-0.4, -0.2, 1.0),
                                pole=(1.0, 0.5, -0.6), fingers=OPEN),
                 _lowers(proud, (0.46, -0.14, 1.08), (-0.46, -0.14, 1.08), hand_dir=(0.5, -1.0, 0.1), palm=(0.0, 0.0, 1.0),
                         pole=(1.0, 0.6, 0.0)))
    return [(0.0, st), (0.35, gather), (0.8, open_), (1.5, add(open_, {'chest': (2.0, 0.0, 0.0)})), (2.2, open_)]


def clip_defeat() -> list:
    # The wheel stops (`post_pass`); the arms fold: the upper pair across the chest, the lower pair across the waist;
    # she sinks under the gown, the veil bowed.
    st = stance()
    b = _stance_body()
    sag_b = add(b, {'spine': (6.0, 0.0, 0.0), 'chest': (6.0, 0.0, 0.0), 'head': (16.0, 0.0, 0.0)})
    sag = pose(sag_b, _uppers(sag_b, (0.2, -0.3, 1.2), (-0.2, -0.3, 1.2)), _lowers(sag_b, (0.12, -0.26, 0.97), (-0.12, -0.26, 0.97)))
    fold_b = add(b, {'spine': (10.0, 0.0, 0.0), 'chest': (8.0, 0.0, 0.0), 'neck': (6.0, 0.0, 0.0), 'head': (20.0, 0.0, 0.0)})
    fold = pose(fold_b, _uppers(fold_b, (-0.12, -0.17, 1.44), (0.12, -0.18, 1.41), hand_dir=(-0.8, 0.2, 0.5), palm=(0.0, 1.0, 0.0),
                                pole=(1.0, 0.2, -1.0)),
                _lowers(fold_b, (-0.07, -0.2, 1.06), (0.07, -0.21, 1.03), hand_dir=(-1.0, -0.2, 0.1), palm=(0.0, 1.0, 0.3),
                        pole=(1.0, 0.4, -0.2)))
    l_sink = (-0.3, 0.02, 0.2, 0.16, 0.0, 4.0)
    sink_b = pose({'spine': (16.0, 0.0, 0.0), 'chest': (10.0, 0.0, 0.0), 'neck': (8.0, 0.0, 0.0), 'head': (22.0, 0.0, 0.0)},
                  _legs(*l_sink))
    sink = pose(sink_b, _uppers(sink_b, (-0.12, -0.2, 1.16), (0.12, -0.21, 1.13), hand_dir=(-0.8, 0.2, 0.5), palm=(0.0, 1.0, 0.0),
                                pole=(1.0, 0.2, -1.0)),
                _lowers(sink_b, (-0.07, -0.22, 0.79), (0.07, -0.23, 0.76), hand_dir=(-1.0, -0.2, 0.1), palm=(0.0, 1.0, 0.3),
                        pole=(1.0, 0.4, -0.2)))
    fold = pose(fold, _legs(*STAND))
    return ([(0.0, st), (0.35, sag), (0.85, fold)] + _between(0.85, fold, STAND, 1.4, sink, l_sink, 3)
            + [(1.4, sink), (2.0, add(sink, {'head': (4.0, 0.0, 0.0)}))])


# Overlays: deltas from rest that start and end at zero; the game adds them on top of the base clip. They never move
# the lower arms (only the spine carries them, rigidly), so the weft stays on its shuttles.
def clip_cast() -> list:
    # The upper pair casts: both hands fling forward and apart, palms down, as if throwing threads out.
    fling = pose(sym('upperarm', x=28, z=6), sym('forearm', x=-24), sym('hand', x=-10), OPEN, {'chest': (-4.0, 0.0, 0.0)})
    return [(0.0, {}), (0.06, fling), (0.14, add(fling, sym('hand', x=-4))), (0.3, {})]


def clip_strike() -> list:
    # A backhand sweep of the right upper arm across the body.
    wind = pose(side('upperarm', 'R', x=20, z=-22), side('forearm', 'R', x=20), {'chest': (0.0, -14.0, 0.0), 'spine': (0.0, -5.0, 0.0)})
    sweep = pose(side('upperarm', 'R', x=10, z=40), side('forearm', 'R', x=-20), {'chest': (0.0, 18.0, 0.0), 'spine': (0.0, 7.0, 0.0)})
    return [(0.0, {}), (0.1, wind), (0.19, sweep), (0.34, {})]


def clip_hit() -> list:
    flinch = pose({'spine': (-6.0, 0.0, 0.0), 'chest': (-6.0, 0.0, 0.0), 'head': (-12.0, -12.0, 0.0)}, sym('upperarm', z=8),
                  sym('forearm', x=10), {'halo': (0.0, 0.0, 4.0)})
    return [(0.0, {}), (0.06, flinch), (0.3, {})]


def clips() -> list[tuple[str, list, float, bool]]:
    """(name, keys, length in seconds, loop) for every clip of the animation guidelines §3."""
    return [
        ('idle', clip_idle(), 3.2, True),
        ('idle_flourish', clip_idle_flourish(), 2.4, False),
        ('run', clip_run(), 0.6, True),
        ('dash', clip_dash(), 0.32, False),
        ('death', clip_death(), 1.2, False),
        ('entrance', clip_entrance(), 1.4, False),
        ('select', clip_select(), 1.2, False),
        ('victory', clip_victory(), 2.2, False),
        ('defeat', clip_defeat(), 2.0, False),
        ('cast', clip_cast(), 0.3, False),
        ('strike', clip_strike(), 0.34, False),
        ('hit', clip_hit(), 0.3, False),
    ]


GROUNDED = ('idle', 'idle_flourish', 'run', 'dash', 'death', 'entrance', 'select', 'victory', 'defeat')
OVERLAYS = ('cast', 'strike', 'hit')
SOLE_CHECK = GROUNDED
