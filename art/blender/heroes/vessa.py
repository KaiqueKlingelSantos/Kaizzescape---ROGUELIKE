"""Vessa, the Bloodbinder (docs/characters/CHARACTER_ROSTER.md §2.3; Stage 5, CHARACTER_ASSET_PIPELINE.md §13).

Tall and narrow, sharp-featured, hair drawn up into a high knot. A wine gown, high at the neck and fitted to the waist, with
an A-line skirt split at the front over the left leg and a train that lies on the floor behind; a high standing collar in bone white
that flares around the head; long bone-white gloves; a thin crimson thread-stitch embroidered on the gloves, the
collar and down the bodice (embroidery on cloth, never wounds: design guidelines §8). The prop is a steel needle
taller than its bearer, held in the right hand and planted like a lance, never thrown. The red thread runs from the
needle's eye down to the waist, once around the body, and out to the left hand, which draws it taut; its loose end
hangs from the fingers.

The thread's two straight spans and the train are posed per frame by `post_pass` (the build calls it after the
clips are written): each span is one bone aimed from one attachment to the other and stretched along its length,
so the thread stays taut between two hands that move independently; the train's three bones lie it along the floor
behind the body, never below it. Every number here is the hero's data; the shared tools are in art/blender/kzs/.

Conventions: metres, Z up, the hero faces -Y, left is +X (CHARACTER_ASSET_PIPELINE.md §4).
"""
from __future__ import annotations

import math

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

from kzs import anim, mesh, rig
from kzs.anim import add, hips, over, pose, side, sym
from kzs.mesh import MAT_ACCENT, MAT_EYES, Piece

NAME = 'vessa'

# ------------------------------------------------------------------ palette (cell -> sRGB)
# Solidify gives an inner shell the next cell: GOWN -> GOWN_IN and BONE -> BONE_IN must stay consecutive.
(SKIN, LIPS, HAIR, GOWN, GOWN_IN, BONE, BONE_IN, GLOVE, STITCH, STEEL, STEEL_DARK, LEGGING, BOOT, SCLERA, MOUTH,
 WRAP) = range(16)
PALETTE = {
    SKIN: 0x7d5040, LIPS: 0x5e2a2c, HAIR: 0x17101a, GOWN: 0x5a1222, GOWN_IN: 0x34081a, BONE: 0xe9e2d6,
    BONE_IN: 0x4a0f1d, GLOVE: 0xe2d9c9, STITCH: 0xc8324f, STEEL: 0xb9c0cc, STEEL_DARK: 0x6c7380, LEGGING: 0x2a1a22,
    BOOT: 0x1b1216, SCLERA: 0xe6ddd2, MOUTH: 0x33141a, WRAP: 0x3a0a16,
}
# Accent (the thread) and eyes come from src/data/characters.ts (accent 0xff4d6d); the game rebuilds them.
ACCENT = 0xff4d6d

FRONT = Vector((0, -1, 0))
UP = Vector((0, 0, 1))
ANKLE_Z = 0.09

# Gown train: three bones from the back of the hips down the skirt and out along the floor. Skirt: four bones from the
# waist to the hem (front, left, back, right), posed per frame by `post_pass` so the skirt follows the legs and spreads
# on the floor in a kneel or a fall instead of passing through it. Collar: one bone per side, so the select clip
# can flare it.
SKIRT = (('skirt_F', (0, -0.108, 0.98), (0, -0.184, 0.135), (0, -1, 0)),
         ('skirt_L', (0.146, 0.006, 0.98), (0.246, 0.018, 0.135), (1, 0, 0)),
         ('skirt_B', (0, 0.12, 0.98), (0, 0.22, 0.095), (0, 1, 0)),
         ('skirt_R', (-0.146, 0.006, 0.98), (-0.246, 0.018, 0.135), (-1, 0, 0)))
TRAIN = (('train_01', (0, 0.135, 0.95), (0, 0.205, 0.36)),
         ('train_02', (0, 0.205, 0.36), (0, 0.30, 0.045)),
         ('train_03', (0, 0.30, 0.045), (0, 0.70, 0.03)))
PROPORTIONS = rig.Proportions(
    hips_z=1.0, spine_z=1.10, chest_z=1.29, neck_z=1.53, head_z=1.635, head_top=1.92,
    clavicle_x=0.03, shoulder=(0.165, 1.49), arm_down_deg=40.0, upperarm=0.30, forearm=0.275, palm=0.10,
    finger=(0.052, 0.047), hip=(0.085, 0.94), knee_z=0.52, ankle_z=ANKLE_Z, foot=(0.135, 0.03), toe=0.08,
    socket_back=(0.0, 0.15, 1.36), socket_head_up=0.10, socket_hip=(-0.2, 0.0, 0.97),
    extras=[
        ('train_01', TRAIN[0][1], TRAIN[0][2], 'hips', (1, 0, 0)),
        ('train_02', TRAIN[1][1], TRAIN[1][2], 'train_01', (1, 0, 0)),
        ('train_03', TRAIN[2][1], TRAIN[2][2], 'train_02', (1, 0, 0)),
        ('collar_L', (0.05, 0.06, 1.50), (0.16, 0.10, 1.84), 'chest', (0, -1, 0)),
        ('collar_R', (-0.05, 0.06, 1.50), (-0.16, 0.10, 1.84), 'chest', (0, -1, 0)),
    ] + [(name, h, t, 'hips', roll) for name, h, t, roll in SKIRT],
)
J = rig.joints(PROPORTIONS)


def _arm(s: str) -> tuple[Vector, Vector]:
    """Arm direction and palm normal of side `s` in the rest A-pose."""
    d, n = J.arm_dir, J.palm_normal
    if s == 'R':
        return Vector((-d.x, d.y, d.z)), Vector((-n.x, n.y, n.z))
    return d.copy(), n.copy()


def _grip(s: str) -> Vector:
    d, n = _arm(s)
    return J['wrist_' + s] + d * (PROPORTIONS.palm * 0.55) + n * 0.035


# The needle runs through the right fist along the grip's hole axis: the eye ahead of the thumb (-Y in the rest pose),
# the point out past the little finger (+Y). The `needle` bone points from the grip toward the eye.
POINT_LEN = 1.02      # grip -> point
EYE_LEN = 0.975       # grip -> centre of the eye
TOP_LEN = 1.05        # grip -> the rounded top
GRIP_R = _grip('R')
NEEDLE_DIR = Vector((0, -1, 0))
EYE_REST = GRIP_R + NEEDLE_DIR * EYE_LEN

# The thread: anchors on the waist cord (front right, front left), the pinch of the left hand, the hanging tail.
WAIST_Z = 1.035
WAIST_R = (0.136, 0.110)
ANCHOR_DEG = 38.0
ANCHOR_R = Vector((-math.sin(math.radians(ANCHOR_DEG)) * WAIST_R[0], -math.cos(math.radians(ANCHOR_DEG)) * WAIST_R[1], WAIST_Z))
ANCHOR_L = Vector((-ANCHOR_R.x, ANCHOR_R.y, ANCHOR_R.z))
_dl, _nl = _arm('L')
PINCH = J['knuckle_L'] + _dl * 0.045 + _nl * 0.028 + FRONT * 0.026
TAIL_LEN = (0.15, 0.14, 0.13)
TAIL_PTS = [PINCH, PINCH - UP * TAIL_LEN[0], PINCH - UP * (TAIL_LEN[0] + TAIL_LEN[1]),
            PINCH - UP * (TAIL_LEN[0] + TAIL_LEN[1] + TAIL_LEN[2])]
PROPORTIONS.extras += [
    ('needle', tuple(GRIP_R), tuple(GRIP_R + NEEDLE_DIR * 0.3), 'hand_R', (0, 0, 1)),
    ('thread_a', tuple(EYE_REST), tuple(ANCHOR_R), 'needle', (0, 0, 1)),
    ('thread_b', tuple(ANCHOR_L), tuple(PINCH), 'hips', (0, 0, 1)),
    ('thread_tail_01', tuple(TAIL_PTS[0]), tuple(TAIL_PTS[1]), 'hand_L', (0, -1, 0)),
    ('thread_tail_02', tuple(TAIL_PTS[1]), tuple(TAIL_PTS[2]), 'thread_tail_01', (0, -1, 0)),
    ('thread_tail_03', tuple(TAIL_PTS[2]), tuple(TAIL_PTS[3]), 'thread_tail_02', (0, -1, 0)),
]
J = rig.joints(PROPORTIONS)
THREAD_R = 0.0055     # thread radius (m): thick enough to read at the game camera, with the bloom on the accent

# Head shape (shared by the head, the face pieces and the hair).
HEAD_C = Vector((0, -0.004, 1.776))
HEAD_R = Vector((0.095, 0.112, 0.131))
EYE_X, EYE_Z = 0.040, 1.783
EYE_R = 0.019
BROW_Z = EYE_Z + 0.025


def head_front_y(x: float, z: float) -> float:
    """y of the head ellipsoid's front surface at (x, z) (before sculpting)."""
    k = 1 - (x / HEAD_R.x) ** 2 - ((z - HEAD_C.z) / HEAD_R.z) ** 2
    return HEAD_C.y - HEAD_R.y * math.sqrt(max(k, 0.0))


def mesh_seg(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-12)))
    return (a + ab * t - p).length


# ------------------------------------------------------------------ body (Skin modifier)
# Heel node drop below the ankle per LOD: each Skin subdivision level rounds the hull differently, so each is
# measured to put the heel's lowest point a few millimetres above the floor (the rest sole is flat).
HEEL_DROP = (-0.087, -0.074)
BODY_BONES = [b for b in rig.SHARED_BONES if b != 'root']


def body(lod: int) -> Piece:
    d, n, f = J.arm_dir, J.palm_normal, FRONT
    nodes: list[tuple] = []
    edges: list[tuple] = []

    def node(p, r) -> int:
        nodes.append((Vector(p), r if isinstance(r, tuple) else (r, r)))
        return len(nodes) - 1

    def link(a, b):
        edges.append((a, b))

    pelvis = node(J['pelvis'] + Vector((0, 0, -0.01)), (0.128, 0.098))
    spine = node(Vector((0, 0.006, 1.10)), (0.1, 0.08))
    chest = node(Vector((0, 0.0, 1.28)), (0.122, 0.094))
    upper = node(Vector((0, 0.006, 1.42)), (0.098, 0.072))
    neck = node(Vector((0, 0.012, 1.53)), 0.046)
    neck_top = node(Vector((0, 0.014, 1.665)), 0.041)
    for a, b in ((pelvis, spine), (spine, chest), (chest, upper), (upper, neck), (neck, neck_top)):
        link(a, b)
    for s in (1, -1):
        X = 'L' if s > 0 else 'R'
        ds = Vector((d.x * s, d.y, d.z))
        ns = Vector((n.x * s, n.y, n.z))
        sh = node(J['shoulder_' + X], 0.056)
        link(upper, sh)
        el = node(J['elbow_' + X], 0.043)
        link(sh, el)
        wr = node(J['wrist_' + X], 0.031)
        link(el, wr)
        palm = node(J['wrist_' + X] + ds * 0.05, 0.03)
        link(wr, palm)
        kn = node(J['knuckle_' + X], 0.027)
        link(palm, kn)
        # Long, slender fingers: index at the front, then middle, ring, little; slightly curled toward the palm.
        for off, length in ((0.021, 0.1), (0.0, 0.107), (-0.018, 0.1), (-0.033, 0.082)):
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
        t1 = node(tb + tdir * 0.045, 0.011)
        t2 = node(tb + tdir * 0.084, 0.0088)
        link(palm, t0)
        link(t0, t1)
        link(t1, t2)
        hip = node(J['hip_' + X], 0.074)
        link(pelvis, hip)
        knee = node(J['knee_' + X], 0.05)
        link(hip, knee)
        calf = node(J['knee_' + X].lerp(J['ankle_' + X], 0.35) + Vector((0, 0.012, 0)), 0.049)
        link(knee, calf)
        ankle = node(J['ankle_' + X], 0.038)
        link(calf, ankle)
        heel = node(J['ankle_' + X] + Vector((0, 0.036, HEEL_DROP[lod])), 0.034)
        link(ankle, heel)
        ball = node(J['ball_' + X] + Vector((0, 0, 0.003)), (0.046, 0.032))
        link(ankle, ball)
        toe = node(J['toe_' + X] + Vector((0, -0.006, 0.01)), 0.028)   # pointed boot toe
        link(ball, toe)

    regions = [
        (J['neck'], J['head_top'], SKIN),
        (J['pelvis'], J['neck'], GOWN),
    ]
    for X in 'LR':
        regions += [
            (J['shoulder_' + X], J['elbow_' + X], GOWN),
            (J['elbow_' + X], J['wrist_' + X], GLOVE),
            (J['wrist_' + X], J['knuckle_' + X] + (J['knuckle_' + X] - J['wrist_' + X]), GLOVE),
            (J['hip_' + X], J['knee_' + X], LEGGING),
            (J['knee_' + X], J['ankle_' + X], LEGGING),
            (J['ankle_' + X], J['toe_' + X], BOOT),
        ]

    def region(c: Vector) -> int:
        if c.z < 0.34:
            return BOOT          # tall boots to mid-calf
        best = min(regions, key=lambda r: mesh_seg(c, r[0], r[1]))
        if best[2] == SKIN and c.z < 1.6:
            return GOWN          # a high neck: the bodice closes round the lower half of the neck
        if best[2] == GOWN and (best[0] == J['shoulder_L'] or best[0] == J['shoulder_R']):
            # Sleeve down to just above the elbow, where the glove begins.
            sh, el = best[0], best[1]
            t = (c - sh).dot(el - sh) / (el - sh).length_squared
            return GLOVE if t > 0.78 else GOWN
        return best[2]

    return mesh.skin('body', nodes, edges, levels=1 if lod == 0 else 0, region=region,
                     weights=[(b, 1.0) for b in BODY_BONES], adjacent=True)


# ------------------------------------------------------------------ head and face
def sculpt_head(v: Vector) -> Vector:
    """The head's shape on top of its ellipsoid: high cheekbones, hollow cheeks, a narrow jaw to a pointed chin."""
    rel = v - HEAD_C
    jaw_top = HEAD_C.z - 0.026
    if v.z < jaw_top:
        k = min(1.0, (jaw_top - v.z) / 0.11)
        v.x *= 1 - 0.40 * k ** 1.3
        if v.y < HEAD_C.y:
            v.y -= 0.016 * k ** 1.5            # the chin comes forward to a point
    # Fuller cranium at the back.
    if rel.y > 0 and v.z > HEAD_C.z - 0.02:
        v.y += 0.014 * (rel.y / HEAD_R.y)
    # Flatter face plane.
    if v.y < -0.075:
        v.y += 0.012 * ((-0.075 - v.y) / 0.05)
    # Cheekbones: a ridge under the outer eye corners, the cheek hollow below it.
    if v.y < -0.03:
        for s in (1, -1):
            cb = Vector((0.066 * s, v.y, EYE_Z - 0.03))
            dz = v.z - cb.z
            dx = abs(v.x - cb.x)
            if dx < 0.035:
                fx = 1 - dx / 0.035
                if abs(dz) < 0.014:
                    v.x += 0.005 * s * fx * (1 - abs(dz) / 0.014)
                elif -0.045 < dz < -0.014:
                    v.x -= 0.004 * s * fx * math.sin(math.pi * (dz + 0.045) / 0.031)
    # Shallow eye sockets.
    for s in (1, -1):
        e = Vector((EYE_X * s, -0.1, EYE_Z))
        dd = (v - e).length
        if dd < 0.038 and v.y < -0.06:
            v.y += 0.009 * (1 - dd / 0.038)
    return v


def face_y(x: float, z: float) -> float:
    """y of the sculpted face surface at (x, z)."""
    return sculpt_head(Vector((x, head_front_y(x, z), z))).y


EYE_Y = face_y(EYE_X, EYE_Z) + 0.007


def head(lod: int) -> Piece:
    segs, rings = (22, 16) if lod == 0 else (12, 9)
    p = mesh.ellipsoid('head', HEAD_C, HEAD_R, SKIN, segs=segs, rings=rings, weights='head')
    return mesh.bend(p, sculpt_head)


def ears(lod: int) -> list[Piece]:
    out = []
    for s in (1, -1):
        out.append(mesh.ellipsoid('ear', (0.093 * s, 0.014, 1.772), (0.011, 0.019, 0.027), SKIN, segs=7 if lod == 0 else 5,
                                  rings=5 if lod == 0 else 4, weights='head'))
    return out


BUN_C = Vector((0, 0.045, 1.935))


HAIRLINE = ((0, 1.846), (8, 1.858), (30, 1.862), (55, 1.836), (78, 1.802), (105, 1.792), (130, 1.745), (180, 1.70))


def _hairline_z(deg: float) -> float:
    """Height of the hairline at an azimuth (degrees from the front, either side): a widow's peak at the centre of the
    forehead, high over the temples, clear of the ears, down to the nape at the back."""
    d = abs(deg)
    for (a0, z0), (a1, z1) in zip(HAIRLINE, HAIRLINE[1:]):
        if d <= a1:
            return z0 + (z1 - z0) * (d - a0) / (a1 - a0)
    return HAIRLINE[-1][1]


def hair(lod: int) -> list[Piece]:
    """Hair drawn back tight from a clean hairline into a tall knot on the crown, pinned with a small steel needle.

    The cap is built on the hairline itself (rings from the hairline up to the crown), so its edge is a smooth curve
    rather than the stepped outline of whole faces cut from a sphere."""
    segs, rows = (28, 8) if lod == 0 else (14, 4)
    verts: list[Vector] = []
    faces: list[tuple] = []
    for i in range(rows):
        t = i / rows                                     # 0 at the hairline, toward 1 at the crown
        off = 0.0015 if i == 0 else 0.006                # the edge lies close to the skin, the rest stands off it
        r = HEAD_R + Vector((off, off, off))
        for k in range(segs):
            a = 2 * math.pi * k / segs
            deg = math.degrees(a if a <= math.pi else a - 2 * math.pi)
            cz = max(-0.999, min(0.999, (_hairline_z(deg) - HEAD_C.z) / r.z))
            phi = math.acos(cz) * (1 - t)                # polar angle from the top
            v = HEAD_C + Vector((math.sin(a) * math.sin(phi) * r.x, -math.cos(a) * math.sin(phi) * r.y, math.cos(phi) * r.z))
            verts.append(sculpt_head(v))
    pole = len(verts)
    verts.append(sculpt_head(HEAD_C + Vector((0, 0, HEAD_R.z + 0.006))))
    for i in range(rows - 1):
        for k in range(segs):
            a, b = i * segs + k, i * segs + (k + 1) % segs
            faces.append((a, b, b + segs, a + segs))
    last = (rows - 1) * segs
    for k in range(segs):
        faces.append((last + k, last + (k + 1) % segs, pole))
    cap = mesh.piece('hair', verts, faces, HAIR, weights='head')
    # Rows run upward and k grows toward +X from the front, so (around x up) points away from the head: outward.
    out = [cap]
    # The knot: a tall ellipsoid on the crown, a band of wrapped thread-dark cloth round its base.
    out.append(mesh.ellipsoid('bun', BUN_C, (0.046, 0.044, 0.066), HAIR, segs=14 if lod == 0 else 8, rings=10 if lod == 0 else 6,
                              weights='head'))
    out.append(mesh.torus('bun_band', BUN_C + Vector((0, 0, -0.036)), (0.043, 0.041), 0.007, WRAP, segs=16 if lod == 0 else 8,
                          tube_segs=4, weights='head'))
    if lod == 0:
        pin = [BUN_C + Vector((-0.075, -0.01, 0.035)), BUN_C + Vector((0.0, 0.0, 0.006)), BUN_C + Vector((0.07, 0.01, -0.028))]
        out.append(mesh.loft('hairpin', pin, [0.0018, 0.0028, 0.0008], STEEL, segs=6, weights='head'))
        out.append(mesh.ellipsoid('hairpin_head', pin[0], (0.006, 0.006, 0.006), STITCH, segs=6, rings=4, weights='head'))
    return out


def eyes(lod: int) -> list[Piece]:
    out: list[Piece] = []
    for s in (1, -1):
        e = Vector((EYE_X * s, EYE_Y, EYE_Z))
        if lod == 0:
            out.append(mesh.ellipsoid('sclera', e, (EYE_R, EYE_R, EYE_R), SCLERA, segs=12, rings=8, weights='head'))
            out.append(mesh.ellipsoid('iris', e + Vector((0, -0.0156, 0)), (0.0115, 0.0046, 0.0125), 0, segs=12, rings=6,
                                      mat=MAT_EYES, weights='head'))
            out.append(mesh.ellipsoid('pupil', e + Vector((0, -0.0188, 0.0005)), (0.0046, 0.002, 0.0054), MOUTH, segs=8, rings=4,
                                      weights='head'))
        else:
            out.append(mesh.ellipsoid('iris', e + Vector((0, -0.011, 0)), (0.015, 0.0095, 0.015), 0, segs=8, rings=5,
                                      mat=MAT_EYES, weights='head'))
    return out


def _rot_about(points: list[Vector], center: Vector, axis: Vector, deg: float) -> list[Vector]:
    m = Matrix.Rotation(math.radians(deg), 3, axis)
    return [center + m @ (v - center) for v in points]


# Lid angles (degrees about the eye's X axis; + closes the upper lid, + opens the lower lid). Vessa's upper lids rest
# lower than Kaizz's (a composed, unimpressed look) and the lower lids higher: long almond eyes, the iris still clear.
UPPER_REST, LOWER_REST = -4.0, 30.0
LID_KEYS = {
    'blink': (58.0, 0.0),
    'blink_half': (29.0, 0.0),
    'expr_determined': (12.0, -12.0),   # focused: narrowed
    'expr_hurt': (24.0, -16.0),         # pain held back: squeezed, not closed
    'expr_joy': (16.0, -8.0),           # victorious disdain: heavy-lidded
    'expr_defeat': (-20.0, 10.0),       # shock: wide open
    'expr_surprise': (-14.0, 6.0),
}


def lids() -> list[Piece]:
    out: list[Piece] = []
    for s in (1, -1):
        e = Vector((EYE_X * s, EYE_Y, EYE_Z))
        for upper in (True, False):
            sphere = mesh.ellipsoid('lid', e, (EYE_R + 0.004,) * 3, SKIN, segs=14, rings=8, weights='head')
            keep = [f for f in sphere.faces if all(((sphere.verts[i].z - e.z) > -0.003) if upper else ((sphere.verts[i].z - e.z) < 0.003)
                                                   for i in f)]
            used = sorted({i for f in keep for i in f})
            remap = {o: k for k, o in enumerate(used)}
            verts = [sphere.verts[i] for i in used]
            faces = [tuple(remap[i] for i in f) for f in keep]
            cells = [SKIN] * len(faces)
            # Lash line: dark and long on the upper lid, swept out at the outer corner (the almond shape).
            rl = EYE_R + 0.0046
            arc = []
            for a in range(-80, 81, 10):
                ar = math.radians(a)
                lift = 0.0026 * max(0.0, (a * s) / 80.0) ** 2 if upper else 0.0
                arc.append(e + Vector((math.sin(ar) * rl, -math.cos(ar) * rl, lift)))
            tk = 0.0023 if upper else 0.001
            lash = mesh.loft('lash', arc, [(tk * 0.5, tk * 0.5)] + [(tk, tk * 0.8)] * (len(arc) - 2) + [(tk * 0.7, tk * 0.6)],
                             HAIR, segs=5, hint=(0, 0, 1))
            off = len(verts)
            verts += lash.verts
            faces += [tuple(i + off for i in f) for f in lash.faces]
            cells += [HAIR] * len(lash.faces)
            axis = Vector((1, 0, 0))
            rest = UPPER_REST if upper else LOWER_REST
            base = _rot_about(verts, e, axis, rest)
            lid = mesh.piece('lid', base, faces, SKIN, weights='head')
            lid.cells = cells
            for key, (du, dl) in LID_KEYS.items():
                lid.keys[key] = _rot_about(verts, e, axis, rest + (du if upper else dl))
            out.append(lid)
    return out


BROW_KEYS = {
    # (inner dz, outer dz, arch dz) per side: (left, right). Disdain raises one brow only.
    'expr_determined': ((-0.007, 0.001, 0.0), (-0.007, 0.001, 0.0)),
    'expr_hurt': ((0.007, -0.004, 0.0), (0.007, -0.004, 0.0)),
    'expr_joy': ((0.001, 0.006, 0.004), (-0.002, -0.001, 0.0)),
    'expr_defeat': ((0.012, 0.008, 0.004), (0.012, 0.008, 0.004)),
    'expr_surprise': ((0.009, 0.008, 0.004), (0.009, 0.008, 0.004)),
}


def brows() -> list[Piece]:
    """Thin, high, sharply arched brows."""
    out: list[Piece] = []
    for s in (1, -1):
        xs = [0.014, 0.044, 0.07]
        pts = [Vector((x * s, face_y(x, BROW_Z) - 0.003 + (0.004 if i == 2 else 0), BROW_Z + (0.007 if i == 1 else -0.002 if i == 2 else 0)))
               for i, x in enumerate(xs)]
        p = mesh.loft('brow', pts, [(0.003, 0.0042), (0.0032, 0.004), (0.0018, 0.0022)], HAIR, segs=6, weights='head')
        x0, x1 = xs[0], xs[-1]
        for key, sides in BROW_KEYS.items():
            di, do, arch = sides[0] if s > 0 else sides[1]
            moved = []
            for v in p.verts:
                t = min(1.0, max(0.0, (abs(v.x) - x0) / (x1 - x0)))
                dz = di * (1 - t) + do * t + arch * math.sin(t * math.pi)
                moved.append(Vector((v.x, v.y, v.z + dz)))
            p.keys[key] = moved
        out.append(p)
    return out


MOUTH_C = Vector((0, 0.0, 1.713))
MOUTH_W = 0.02


def mouth() -> Piece:
    """Thin lips at rest in a composed half-smirk (the left corner a little higher)."""
    c = Vector((0, face_y(0, MOUTH_C.z) + 0.0022, MOUTH_C.z))
    p = mesh.ellipsoid('mouth', c, (MOUTH_W, 0.0048, 0.0028), LIPS, segs=14, rings=6, weights='head')

    def rest(v: Vector) -> Vector:
        u = v.x / MOUTH_W
        v.y += 0.0044 * u * u
        v.z += 0.0016 * max(0.0, u) ** 2           # the smirk
        return v

    mesh.bend(p, rest)
    base = [v.copy() for v in p.verts]

    def shaped(fn) -> list[Vector]:
        return [fn(v.copy(), v.x / MOUTH_W) for v in base]

    def joy(v, u):          # victorious disdain: one corner pulled up and back, the other flat
        v.x *= 1.04
        lift = 0.0065 * u * u if u > 0 else -0.0008 * u * u
        v.z = c.z + (v.z - c.z) * 0.9 + lift
        v.y += 0.002 * max(0.0, u)
        return v

    def defeat(v, u):       # shock: open, round
        v.x *= 0.72
        v.z = c.z + (v.z - c.z) * 3.2 - 0.0025
        return v

    def surprise(v, u):
        v.x *= 0.8
        v.z = c.z + (v.z - c.z) * 2.2 - 0.0015
        return v

    def hurt(v, u):         # pain held back: pressed tight, the corners pulled down
        v.x *= 1.06
        v.z = c.z + (v.z - c.z) * 0.45 - 0.004 * u * u + 0.0012
        return v

    def determined(v, u):   # focused: a level line
        v.z = c.z + (v.z - c.z) * 0.6 - 0.0016 * max(0.0, u) ** 2 - 0.0004 * u * u
        return v

    p.keys = {'expr_joy': shaped(joy), 'expr_defeat': shaped(defeat), 'expr_surprise': shaped(surprise),
              'expr_hurt': shaped(hurt), 'expr_determined': shaped(determined)}
    return p


def nose() -> Piece:
    """A long, straight, narrow nose with a fine tip."""
    zs = (1.802, 1.778, 1.756, 1.742, 1.738)
    ys = (0.004, -0.003, -0.012, -0.010, 0.002)
    pts = [Vector((0.0, face_y(0.0, z) + y, z)) for y, z in zip(ys, zs)]
    radii = [(0.0045, 0.0042), (0.0055, 0.0055), (0.0085, 0.0068), (0.0078, 0.0055), (0.0045, 0.003)]
    return mesh.loft('nose', pts, radii, SKIN, segs=10, hint=(0, 1, 0), weights='head')


# ------------------------------------------------------------------ gown, collar, gloves, embroidery
SKIRT_PROFILE = [   # (z, rx, ry, dy) from the waist down to the hem
    (1.085, 0.108, 0.088, 0.004), (1.0, 0.14, 0.11, 0.006), (0.915, 0.166, 0.128, 0.008), (0.8, 0.176, 0.138, 0.01),
    (0.64, 0.186, 0.152, 0.012), (0.46, 0.202, 0.166, 0.014), (0.28, 0.222, 0.182, 0.016), (0.135, 0.246, 0.202, 0.018),
]
SPLIT_DEG, SPLIT_TOP, SPLIT_TURN = 20.0, 0.62, 24.0   # the split sits over the left leg
SKIRT_WEIGHTS = [('hips', 0.5), ('spine', 0.4), ('skirt_F', 1.0), ('skirt_L', 1.0), ('skirt_B', 1.0), ('skirt_R', 1.0)]


def skirt(lod: int) -> Piece:
    """The skirt: fitted at the hips, an A-line flare to the hem, open at the front from the hem to
    mid-thigh (the split), longer at the back where it meets the train."""
    segs = 28 if lod == 0 else 16
    rows = SKIRT_PROFILE if lod == 0 else SKIRT_PROFILE[::2] + [SKIRT_PROFILE[-1]]
    p = mesh.lathe('skirt', rows, GOWN, segs=segs, gap=math.radians(SPLIT_DEG), gap_below=SPLIT_TOP,
                   weights=SKIRT_WEIGHTS)
    last = (len(rows) - 1) * segs
    for k in range(segs):
        v = p.verts[last + k]
        a = 2 * math.pi * k / segs
        back = (1 - math.cos(a)) * 0.5
        v.z -= 0.04 * back ** 2
    p.transform(Matrix.Rotation(math.radians(SPLIT_TURN), 4, 'Z'))
    mesh.with_modifiers(p, [('SOLIDIFY', {'thickness': 0.01, 'offset': -1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                          'use_even_offset': True})])
    return p


def train(lod: int) -> Piece:
    """The train: a tapering panel from the back of the hips down over the skirt and out along the floor, on the three
    train bones."""
    path = [Vector((0, 0.118, 1.02)), Vector((0, 0.155, 0.80)), Vector((0, 0.192, 0.50)), Vector((0, 0.238, 0.14)),
            Vector((0, 0.305, 0.045)), Vector((0, 0.42, 0.03)), Vector((0, 0.55, 0.028)), Vector((0, 0.68, 0.028)),
            Vector((0, 0.74, 0.028))]
    widths = [0.1, 0.14, 0.17, 0.19, 0.2, 0.18, 0.15, 0.1, 0.03]
    if lod == 1:
        keep = (0, 2, 3, 4, 5, 7, 8)
        path = [path[i] for i in keep]
        widths = [widths[i] for i in keep]
    cols = 9 if lod == 0 else 5
    verts: list[Vector] = []
    faces: list[tuple] = []
    for i, (pt, w) in enumerate(zip(path, widths)):
        for j in range(cols):
            u = j / (cols - 1) * 2 - 1
            # Curls round the skirt's back at the top, lies flat on the floor below.
            curl = 0.05 * (1 - u * u) * max(0.0, (pt.z - 0.1) / 0.92)
            verts.append(Vector((u * w, pt.y + curl, pt.z)))
    for i in range(len(path) - 1):
        for j in range(cols - 1):
            a, b = i * cols + j, i * cols + j + 1
            faces.append((a, a + cols, b + cols, b))
    p = mesh.piece('train', verts, faces, GOWN, weights=[('hips', 1.0), ('train_01', 1.0), ('train_02', 1.0), ('train_03', 1.0)],
                   adjacent=True)
    mesh.with_modifiers(p, [('SOLIDIFY', {'thickness': 0.008, 'offset': 1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                          'use_even_offset': True})])
    return p


COLLAR_ROWS = [   # (z, rx, ry, dy): from the neckline up, flaring out round the head
    (1.455, 0.108, 0.084, 0.012), (1.51, 0.09, 0.074, 0.02), (1.58, 0.1, 0.086, 0.03), (1.65, 0.126, 0.106, 0.04),
    (1.72, 0.158, 0.13, 0.05), (1.785, 0.19, 0.152, 0.06),
]
COLLAR_OPEN_DEG = 132.0


def collar(lod: int) -> list[Piece]:
    """A high standing collar: closed round the back of the neck, open over the throat, flaring out to a row of points
    behind the head. Bone white outside, wine inside, a crimson running stitch along its rim."""
    segs = 28 if lod == 0 else 16
    p = mesh.lathe('collar', COLLAR_ROWS if lod == 0 else COLLAR_ROWS[::2] + [COLLAR_ROWS[-1]], BONE, segs=segs,
                   gap=math.radians(COLLAR_OPEN_DEG), gap_below=99.0,
                   weights=[('chest', 1.0), ('neck', 0.5), ('collar_L', 1.2), ('collar_R', 1.2)])
    rows = len(COLLAR_ROWS) if lod == 0 else len(COLLAR_ROWS[::2]) + 1
    top = (rows - 1) * segs
    for k in range(segs):
        if k % 2 == 1:
            v = p.verts[top + k]
            back = (1 - math.cos(2 * math.pi * k / segs)) * 0.5
            v.z += 0.022 + 0.016 * back      # the points: tallest at the back
    mesh.with_modifiers(p, [('SOLIDIFY', {'thickness': 0.008, 'offset': -1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                          'use_even_offset': True})])
    out = [p]
    if lod == 0:
        # Running stitch just under the rim, outside: short crimson dashes round the collar.
        z, rx, ry, dy = COLLAR_ROWS[-2]
        zt = COLLAR_ROWS[-1]
        for k in range(18):
            a = math.radians(COLLAR_OPEN_DEG / 2 + 6) + (2 * math.pi - math.radians(COLLAR_OPEN_DEG + 12)) * (k + 0.5) / 18
            t = 0.62
            zz, rxx, ryy, dyy = (z + (zt[0] - z) * t, rx + (zt[1] - rx) * t + 0.002, ry + (zt[2] - ry) * t + 0.002,
                                 dy + (zt[3] - dy) * t)
            c = Vector((math.sin(a) * rxx, -math.cos(a) * ryy + dyy, zz))
            tang = Vector((math.cos(a) * rxx, math.sin(a) * ryy, 0)).normalized()
            rot = Matrix((tang, tang.cross(UP).normalized() * -1, UP)).transposed()
            out.append(mesh.box('collar_stitch', c, (0.016, 0.003, 0.0035), STITCH, rot=rot,
                                weights=[('collar_L', 1.0), ('collar_R', 1.0), ('chest', 0.6)]))
    return out


def _stitch_run(name: str, pts: list[Vector], out_dir, cell: int, weights, size=(0.013, 0.0028, 0.0032)) -> list[Piece]:
    """Dashes of a running stitch along a polyline (one per segment), lying on the surface whose outward
    direction at a point is `out_dir(point)`."""
    out = []
    for a, b in zip(pts, pts[1:]):
        c = (a + b) * 0.5
        t = (b - a).normalized()
        o = out_dir(c)
        o = (o - t * o.dot(t)).normalized()
        rot = Matrix((t, o, t.cross(o))).transposed()
        out.append(mesh.box(name, c + o * 0.001, size, cell, rot=rot, weights=weights))
    return out


def bodice_stitch() -> list[Piece]:
    """A crimson cross-stitch seam down the front of the bodice, neckline to waist (LOD0)."""
    out = []
    for i in range(7):
        z = 1.44 - i * 0.055
        y = -0.088 - 0.012 * math.sin(math.pi * min(1.0, (1.44 - z) / 0.3))
        for sgn in (1, -1):
            rot = Matrix.Rotation(math.radians(38 * sgn), 3, 'Y')
            out.append(mesh.box('bodice_stitch', (0, y, z), (0.022, 0.003, 0.0032), STITCH, rot=rot,
                                weights=[('chest', 1.0), ('spine', 1.0)]))
    return out


def glove_stitch() -> list[Piece]:
    """A running stitch along the outside of each glove, elbow to wrist (LOD0)."""
    out = []
    for s in 'LR':
        d, n = _arm(s)
        e, w = J['elbow_' + s], J['wrist_' + s]
        outer = -n                                    # the back of the forearm
        pts = [e.lerp(w, t) + outer * (0.042 - 0.012 * t) + d * 0.0 for t in (0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95)]
        out += _stitch_run('glove_stitch', pts[::1], lambda c, o=outer: o, STITCH, 'forearm_' + s)
        # The glove's top edge: a bone-white cuff just above the elbow.
        sh = J['shoulder_' + s]
        cuff = sh.lerp(e, 0.8)
        rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix()
        out.append(mesh.torus('glove_cuff', cuff, 0.045, 0.008, GLOVE, segs=14, tube_segs=4, rot=rot, weights='upperarm_' + s))
    return out


def boots(lod: int) -> list[Piece]:
    out = []
    for s in 'LR':
        a = J['ankle_' + s]
        cuff = a + Vector((0, 0.004, 0.25))
        out.append(mesh.torus('boot_cuff', cuff, 0.05, 0.009, BOOT, segs=12 if lod == 0 else 8, tube_segs=4,
                              weights=[('shin_' + s, 1.0)]))
    return out


# ------------------------------------------------------------------ the needle and the thread
def needle(lod: int) -> list[Piece]:
    """The steel needle: a fine point, a long shaft, a wrapped grip, a ring collar, and an open eye near the top."""
    g, K = GRIP_R, NEEDLE_DIR
    segs = 8 if lod == 0 else 5
    shaft_pts = [g - K * POINT_LEN, g - K * (POINT_LEN - 0.04), g - K * 0.75, g - K * 0.15, g + K * 0.45, g + K * (EYE_LEN - 0.07)]
    radii = [0.0012, 0.006, 0.0125, 0.0155, 0.0145, 0.0125]
    out = [mesh.loft('needle_shaft', shaft_pts, radii, STEEL, segs=segs, hint=(0, 0, 1), weights='needle')]
    # The eye: an elongated loop round an open slot, then the rounded top.
    eye_c = g + K * EYE_LEN
    out.append(mesh.torus('needle_eye', eye_c, (0.012, 0.046), 0.0072, STEEL, segs=16 if lod == 0 else 10, tube_segs=5 if lod == 0 else 4,
                          weights='needle'))
    out.append(mesh.ellipsoid('needle_top', g + K * (TOP_LEN - 0.012), (0.0118, 0.016, 0.0095), STEEL, segs=8 if lod == 0 else 6,
                              rings=5 if lod == 0 else 4, weights='needle'))
    # Grip: a dark wrap round the shaft, a bone-white ring collar above the fist.
    out.append(mesh.loft('needle_wrap', [g - K * 0.13, g - K * 0.06, g + K * 0.06, g + K * 0.12],
                         [0.0175, 0.0185, 0.0185, 0.0175], WRAP, segs=segs, hint=(0, 0, 1), weights='needle'))
    rot = Matrix.Rotation(math.pi / 2, 3, 'X')   # ring plane perpendicular to the shaft (Y)
    for t, r in ((0.15, 0.022), (-0.155, 0.02)):
        out.append(mesh.torus('needle_ring', g + K * t, r, 0.0055, BONE, segs=12 if lod == 0 else 8, tube_segs=4, rot=rot,
                              weights='needle'))
    if lod == 0:
        # The thread through the eye: a small crimson loop, rigid with the needle.
        out.append(mesh.torus('thread_eye', eye_c + K * 0.012, (0.016, 0.012), THREAD_R * 0.9, 0, segs=10, tube_segs=4,
                              rot=Matrix.Rotation(math.pi / 2, 3, 'Y'), mat=MAT_ACCENT, weights='needle'))
    return out


def thread(lod: int) -> list[Piece]:
    """The red thread: two straight spans on their own bones (eye -> waist, waist -> left hand), the cord round the
    waist, and the loose end hanging from the left hand on three bones."""
    segs = 6 if lod == 0 else 4
    out = [mesh.loft('thread_a', [EYE_REST, EYE_REST.lerp(ANCHOR_R, 0.5), ANCHOR_R], [THREAD_R] * 3, 0, segs=segs, caps=False,
                     mat=MAT_ACCENT, weights='thread_a'),
           mesh.loft('thread_b', [ANCHOR_L, ANCHOR_L.lerp(PINCH, 0.5), PINCH], [THREAD_R] * 3, 0, segs=segs, caps=False,
                     mat=MAT_ACCENT, weights='thread_b')]
    out.append(mesh.torus('thread_waist', (0, 0.0, WAIST_Z), WAIST_R, THREAD_R * 1.15, 0, segs=28 if lod == 0 else 16, tube_segs=4,
                          mat=MAT_ACCENT, weights='hips'))
    tail = [TAIL_PTS[0], TAIL_PTS[0].lerp(TAIL_PTS[1], 0.5), TAIL_PTS[1], TAIL_PTS[2], TAIL_PTS[3]]
    out.append(mesh.loft('thread_tail', tail, [THREAD_R, THREAD_R, THREAD_R * 0.9, THREAD_R * 0.75, THREAD_R * 0.5], 0, segs=segs,
                         mat=MAT_ACCENT, weights=[('thread_tail_01', 1.0), ('thread_tail_02', 1.0), ('thread_tail_03', 1.0)],
                         adjacent=True))
    return out


# ------------------------------------------------------------------ assembly
def pieces(lod: int) -> list[Piece]:
    out: list[Piece] = [body(lod), head(lod)]
    out += ears(lod)
    out += eyes(lod)
    if lod == 0:
        out += lids() + brows() + [mouth(), nose()]
        out += bodice_stitch() + glove_stitch()
    out += hair(lod)
    out.append(skirt(lod))
    out.append(train(lod))
    out += collar(lod)
    out += boots(lod)
    out += needle(lod)
    out += thread(lod)
    return out


EXPRESSIONS = ('expr_determined', 'expr_hurt', 'expr_joy', 'expr_defeat', 'expr_surprise', 'blink', 'blink_half')



# ------------------------------------------------------------------ posing helpers that need the built rig
def _rig_ob():
    for ob in bpy.data.objects:
        if ob.type == 'ARMATURE':
            return ob
    raise RuntimeError('vessa: the rig must exist before the clips are written')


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
    return pb.matrix @ rig_ob.data.bones[bone].matrix_local.inverted() @ rest_point


def _aim_q(F: Matrix, direction: Vector, twist: float = 0.0) -> Quaternion:
    """Local rotation that points a bone whose unposed frame is `F` along `direction` (armature space)."""
    v = (F.to_3x3().normalized().inverted() @ direction).normalized()
    return Vector((0, 1, 0)).rotation_difference(v) @ Quaternion((0, 1, 0), math.radians(twist))


def _deg(q: Quaternion, prev=None) -> tuple:
    e = q.to_euler('XYZ', prev) if prev is not None else q.to_euler('XYZ')
    return (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z))


def aim(p: dict, bone: str, direction, twist: float = 0.0) -> dict:
    """The rotation that points `bone` along `direction` (rig space) in pose `p`, turned `twist` degrees about itself."""
    rig_ob = _rig_ob()
    _apply(rig_ob, p)
    F = _frame(rig_ob, bone)
    _apply(rig_ob, {})
    return {bone: _deg(_aim_q(F, Vector(direction).normalized(), twist))}


NEEDLE_TIP_Z = 0.012   # metres: a planted point stays this high, clear of the floor pass


def needle_plant(p: dict, toward=(-0.3, -1.0), twist: float = 0.0) -> dict:
    """Plants the needle like a lance: its point on the floor out from the grip toward `toward` (a horizontal rig-space
    direction), the eye up. When the grip is higher than the point is long, the needle hangs plumb."""
    rig_ob = _rig_ob()
    _apply(rig_ob, p)
    g = _frame(rig_ob, 'needle').translation.copy()
    _apply(rig_ob, {})
    drop = g.z - NEEDLE_TIP_Z
    h = math.sqrt(max(POINT_LEN ** 2 - drop ** 2, 0.0))
    u = Vector((toward[0], toward[1], 0.0)).normalized()
    point_dir = Vector((u.x * h, u.y * h, -min(drop, POINT_LEN)))
    return aim(p, 'needle', -point_dir, twist)


def with_needle(p: dict, direction=None, toward=(-0.3, -1.0), twist: float = 0.0) -> dict:
    """`p` with the needle aimed along `direction` (eye end), or planted when no direction is given."""
    return pose(p, aim(p, 'needle', direction, twist) if direction is not None else needle_plant(p, toward, twist))


def _arm_offset(s: str) -> Vector:
    """The grip (right) or the pinch (left) relative to the wrist, in the rest pose."""
    return (GRIP_R if s == 'R' else PINCH) - J['wrist_' + s]


def arm_ik(p: dict, s: str, target, pole, hand=(0.0, 0.0, 0.0)) -> dict:
    """Upper arm and forearm rotations that put side `s`'s grip (right hand) or pinch (left hand) on `target` (rig space)
    with the elbow toward `pole`, the hand turned by `hand` degrees (left-side terms, like `side`). The forearm bends
    about its own X axis only, as the elbow does."""
    rig_ob = _rig_ob()
    T = Vector(target)
    hp = side('hand', s, *hand)
    out: dict = {}
    for _ in range(4):   # the hand offset depends on the forearm's direction: a few fixed-point steps
        _apply(rig_ob, pose(p, out, hp))
        hand_m = rig_ob.pose.bones['hand_' + s].matrix
        wrist_now = hand_m.translation.copy()
        off = (hand_m @ rig_ob.data.bones['hand_' + s].matrix_local.inverted() @ (J['wrist_' + s] + _arm_offset(s))) - wrist_now
        W = T - off
        F = _frame(rig_ob, 'upperarm_' + s)
        S = F.translation.copy()
        l1, l2 = PROPORTIONS.upperarm, PROPORTIONS.forearm
        dvec = W - S
        d = min(max(dvec.length, abs(l1 - l2) + 1e-4), (l1 + l2) * 0.9995)
        u = dvec.normalized()
        pv = Vector(pole).normalized()
        v = (pv - u * pv.dot(u))
        v = v.normalized() if v.length > 1e-6 else Vector((0, 0, 1)).cross(u).normalized()
        a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
        h = math.sqrt(max(l1 * l1 - a * a, 0.0))
        E = S + u * a + v * h
        yu = (E - S).normalized()
        f = (S + u * d - E).normalized()
        z = f - yu * f.dot(yu)
        z = z.normalized() if z.length > 1e-6 else v
        xu = yu.cross(z)
        R = Matrix((xu, yu, z)).transposed()
        local = F.to_3x3().normalized().inverted() @ R
        bend = math.degrees(yu.angle(f))
        e = local.to_euler('XYZ')
        out = {'upperarm_' + s: (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)), 'forearm_' + s: (bend, 0.0, 0.0)}
    _apply(rig_ob, {})
    return pose(out, hp)


def probe(p: dict) -> dict:
    """Rig-space points of pose `p` (for authoring): grip, pinch, eye, point, anchors, head."""
    rig_ob = _rig_ob()
    _apply(rig_ob, p)
    out = {
        'grip': _frame(rig_ob, 'needle').translation.copy(),
        'pinch': _point(rig_ob, 'hand_L', PINCH),
        'eye': _point(rig_ob, 'needle', EYE_REST),
        'point': _point(rig_ob, 'needle', GRIP_R - NEEDLE_DIR * POINT_LEN),
        'anchor_r': _point(rig_ob, 'hips', ANCHOR_R),
        'anchor_l': _point(rig_ob, 'hips', ANCHOR_L),
        'head': _point(rig_ob, 'head', HEAD_C),
    }
    _apply(rig_ob, {})
    return out


# ------------------------------------------------------------------ the per-frame pass: thread spans, loose end, train
SKIRT_BONES = tuple(b[0] for b in SKIRT)
SKIRT_LEN = tuple((Vector(t) - Vector(h)).length for _, h, t, _ in SKIRT)
SKIRT_CLEAR = 0.05       # bone tails stay this high: the hem between two bones and the cloth's thickness stay clear too
SKIRT_FLARE = 55.0       # degrees below the horizontal a skirt bone may open to before it gathers (shortens) instead
# How far each skirt bone turns with the legs (0 = rigid with the hips, 1 = with them): every bone with the average of
# the two thighs, so knees apart never split the skirt in two; the front also leans toward the leg that is further
# forward and the back toward the leg that is further back, so a stride shows under the gown.
SKIRT_FOLLOW = {'skirt_F': 0.7, 'skirt_L': 0.6, 'skirt_B': 0.6, 'skirt_R': 0.6}
TRAIN_BONES = ('train_01', 'train_02', 'train_03')
TAIL_BONES = ('thread_tail_01', 'thread_tail_02', 'thread_tail_03')
TRAIN_CLEAR = 0.034      # bone line height on the floor: the panel's lowest corner stays a few mm above it
TAIL_CLEAR = 0.012
# How far below the horizontal the train's middle bone hangs when it can (degrees). The first bone follows the
# skirt's back bone; the last lies on the floor.
TRAIN_HANG = 78.0
# Per clip: (train lift deg, train sway deg, tail trail deg, tail sway deg). Sways run at the clip's loop period.
MOTION = {
    'idle': (0.0, 1.5, 4.0, 9.0), 'idle_flourish': (0.0, 2.0, 4.0, 12.0), 'run': (14.0, 7.0, 38.0, 14.0),
    'dash': (22.0, 4.0, 55.0, 8.0), 'death': (0.0, 0.0, 0.0, 6.0), 'entrance': (4.0, 4.0, 18.0, 10.0),
    'select': (2.0, 5.0, 10.0, 16.0), 'victory': (0.0, 2.5, 6.0, 12.0), 'defeat': (0.0, 1.0, 0.0, 6.0),
}
# The thread snaps (the span from the eye whips back into the needle) at these times.
SNAP = {'death': 0.08, 'defeat': 0.42}
SNAP_FRAMES = 3
SNAPPED = 0.02


def _q_to_m(q: Quaternion, scale_y: float = 1.0) -> Matrix:
    return q.to_matrix().to_4x4() @ Matrix.Diagonal((1.0, scale_y, 1.0, 1.0))


def _reach(F: Matrix, length: float, direction: Vector, clear: float, back: Vector) -> Quaternion:
    """A bone pointing along `direction` from its head, bent up as needed (keeping its heading, or `back` when it points
    straight down) so its tail stays at or above `clear`."""
    h = F.translation
    d = direction.normalized()
    if h.z + d.z * length < clear:
        s = max(-1.0, min(1.0, (h.z - clear) / length))       # sine of the angle below the horizontal
        flat = Vector((d.x, d.y, 0.0))
        flat = flat.normalized() if flat.length > 1e-3 else back
        d = flat * math.sqrt(1 - s * s) - UP * s
    return _aim_q(F, d)


def _train_dir(back: Vector, angle_deg: float, side_deg: float) -> Vector:
    b = Matrix.Rotation(math.radians(side_deg), 3, 'Z') @ back
    a = math.radians(angle_deg)
    return b * math.cos(a) - UP * math.sin(a)


def _tail_dir(back: Vector, trail_deg: float, sway_deg: float) -> Vector:
    side_v = UP.cross(back)
    return (-UP + back * math.tan(math.radians(trail_deg)) + side_v * math.tan(math.radians(sway_deg))).normalized()


def _back(rig_ob) -> Vector:
    m = rig_ob.pose.bones['hips'].matrix.to_3x3()
    b = m @ Vector((0, 0, -1))
    b.z = 0.0
    return b.normalized() if b.length > 1e-3 else Vector((0, 1, 0))


def _spans(rig_ob) -> dict:
    """Rotation and stretch of the two thread spans in the current pose."""
    out = {}
    eye = _point(rig_ob, 'needle', EYE_REST)
    F = _frame(rig_ob, 'thread_a')
    d = _point(rig_ob, 'hips', ANCHOR_R) - eye
    out['thread_a'] = (_aim_q(F, d), d.length / (ANCHOR_R - EYE_REST).length)
    F = _frame(rig_ob, 'thread_b')
    d = _point(rig_ob, 'hand_L', PINCH) - F.translation
    out['thread_b'] = (_aim_q(F, d), d.length / (PINCH - ANCHOR_L).length)
    return out


def _key(pb, q: Quaternion, frame: int, scale_y: float | None = None) -> None:
    prev = pb.rotation_euler.copy()
    pb.rotation_euler = q.to_euler('XYZ', prev)
    pb.keyframe_insert('rotation_euler', frame=frame, group=pb.name)
    if scale_y is not None:
        pb.scale = (1.0, scale_y, 1.0)
        pb.keyframe_insert('scale', frame=frame, group=pb.name)


def _level(F: Matrix, q: Quaternion) -> Quaternion:
    """`q` turned about the bone's own axis so its local Z (rolled to the train panel's width, `TRAIN`) lies level: when
    the body lies on its side the panel still lies flat on the floor instead of standing on its edge."""
    m = F.to_3x3().normalized() @ q.to_matrix()
    xw, zw = m.col[0], m.col[2]
    a = math.atan2(-zw.z, xw.z)
    if a > math.pi / 2:
        a -= math.pi
    elif a < -math.pi / 2:
        a += math.pi
    return q @ Quaternion((0, 1, 0), a)


def _chain(rig_ob, bones, lengths, dirs, back: Vector, clear: float, level: bool = False) -> list[Quaternion]:
    mats: dict = {}
    qs = []
    for b, L, d in zip(bones, lengths, dirs):
        F = _frame(rig_ob, b, mats)
        q = _reach(F, L, d, clear, back)
        if level:
            q = _level(F, q)
        mats[b] = F @ _q_to_m(q)
        qs.append(q)
    return qs


TRAIN_LEN = tuple((Vector(t) - Vector(h)).length for _, h, t in TRAIN)
TAIL_LENS = TAIL_LEN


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
    """A skirt bone pointing along `direction` from its head, with its tail kept at or above `clear`: it opens outward
    (keeping its heading) down to SKIRT_FLARE below the horizontal, then shortens, as cloth gathers on the floor.
    Returns the rotation and the length scale."""
    h = F.translation
    d = direction.normalized()
    if h.z + d.z * length >= clear:
        return _aim_q(F, d), 1.0
    flat = Vector((d.x, d.y, 0.0))
    flat = flat.normalized() if flat.length > 1e-3 else back
    room = max(h.z - clear, 0.0)
    a = max(math.asin(min(room / length, 1.0)), math.radians(SKIRT_FLARE))
    scale = 1.0 if room >= length * math.sin(a) else max(room / (length * math.sin(a)), 0.05)
    return _aim_q(F, flat * math.cos(a) - UP * math.sin(a)), scale


def _skirt(rig_ob, back: Vector) -> list[tuple[Quaternion, float]]:
    """The skirt bones for the current pose: each carried by the hips and turned part of the way with the legs, then
    opened or gathered where its tail would go below SKIRT_CLEAR."""
    turns = _thigh_turns(rig_ob)
    lead = max('LR', key=lambda s: (turns[s][1], s))
    trail = min('LR', key=lambda s: (turns[s][1], s))
    avg = turns['L'][0].slerp(turns['R'][0], 0.5)
    leg_turn = {'skirt_F': avg.slerp(turns[lead][0], 0.5), 'skirt_L': avg, 'skirt_B': avg.slerp(turns[trail][0], 0.5),
                'skirt_R': avg}
    out = []
    for b, L in zip(SKIRT_BONES, SKIRT_LEN):
        F = _frame(rig_ob, b)
        rest = F.to_3x3().normalized() @ Vector((0, 1, 0))
        turn = Quaternion().slerp(leg_turn[b], SKIRT_FOLLOW[b])
        out.append(_gather(F, L, turn @ rest, SKIRT_CLEAR, back))
    return out


def _base_frame(rig_ob, name: str, f: int, n: int, loop: bool) -> None:
    """Keys the skirt, the train, the loose end and the spans for frame `f` of `n` of a base clip (the pose is
    evaluated)."""
    lift, sway, trail, tsway = MOTION.get(name, (0.0, 0.0, 0.0, 0.0))
    ph = 2 * math.pi * f / max(n, 1)
    wave = math.sin(ph) if loop else math.sin(ph * 0.5)
    back = _back(rig_ob)
    sk = _skirt(rig_ob, back)
    for b, (q, sc) in zip(SKIRT_BONES, sk):
        _key(rig_ob.pose.bones[b], q, f, sc)
    # The train's first bone lies along the back of the skirt: the skirt's back bone direction.
    Fb = _frame(rig_ob, 'skirt_B')
    along = (Fb.to_3x3().normalized() @ sk[2][0].to_matrix()) @ Vector((0, 1, 0))
    lifted = -lift * (0.7 + 0.3 * math.sin(2 * ph))
    tr = _chain(rig_ob, TRAIN_BONES, TRAIN_LEN,
                (along, _train_dir(back, TRAIN_HANG, sway * 0.4 * wave),
                 _train_dir(back, lifted, sway * wave)), back, TRAIN_CLEAR, level=True)
    for b, q in zip(TRAIN_BONES, tr):
        _key(rig_ob.pose.bones[b], q, f)
    tq = _chain(rig_ob, TAIL_BONES, TAIL_LENS,
                (_tail_dir(back, trail, tsway * math.sin(ph + 0.6)), _tail_dir(back, trail * 1.2, tsway * 1.4 * math.sin(ph + 1.4)),
                 _tail_dir(back, trail * 1.4, tsway * 1.8 * math.sin(ph + 2.2))), back, TAIL_CLEAR)
    for b, q in zip(TAIL_BONES, tq):
        _key(rig_ob.pose.bones[b], q, f)
    sp = _spans(rig_ob)
    snap = SNAP.get(name)
    for b, (q, s) in sp.items():
        if b == 'thread_a' and snap is not None:
            k = (f - snap * anim.FPS) / SNAP_FRAMES
            if k > 0:
                s = SNAPPED + (s - SNAPPED) * max(0.0, 1 - k) ** 2
        _key(rig_ob.pose.bones[b], q, f, s)


def _eu(d) -> Euler:
    return Euler([math.radians(a) for a in d], 'XYZ')


def _overlay_deltas(rig_ob, act, n: int) -> list[dict]:
    """The overlay action's rotations (degrees) on frames 0..n: every bone reset to rest, then the action evaluated, so
    the bones it does not key read as zero."""
    scene = bpy.context.scene
    rig_ob.animation_data.action = act
    out = []
    for f in range(n + 1):
        for pb in rig_ob.pose.bones:
            pb.rotation_euler = (0.0, 0.0, 0.0)
        scene.frame_set(f)
        out.append({pb.name: tuple(math.degrees(a) for a in pb.rotation_euler) for pb in rig_ob.pose.bones
                    if any(abs(a) > 1e-9 for a in pb.rotation_euler)})
    rig_ob.animation_data.action = None
    return out


def _overlay_pose(deltas: dict, base: dict) -> dict:
    """`base` with an overlay frame's rotations applied after it, bone by bone (base then delta, the way the game
    composes an additive clip on top of a base clip)."""
    out = dict(base)
    for bone, d in deltas.items():
        out[bone] = _deg(_eu(out.get(bone, (0.0, 0.0, 0.0))).to_quaternion() @ _eu(d).to_quaternion())
    return out


def post_pass(rig_ob, clip_list: list[tuple[str, float, bool, bool]]) -> dict:
    """Called by the build after the clips are written. Base clips: the train, the loose end and the two spans are
    keyed on every frame from the evaluated pose. Overlays (additive): the spans' change from the stance, so a cast
    or a thrust on top of a base clip keeps the thread on the eye and the left hand."""
    scene = bpy.context.scene
    report = {}
    for name, length, loop, overlay in clip_list:
        act = bpy.data.actions[name]
        n = round(length * anim.FPS)
        if not overlay:
            rig_ob.animation_data.action = act
            for f in range(0, n + 1):
                scene.frame_set(f)
                bpy.context.view_layer.update()
                _base_frame(rig_ob, name, f, n, loop)
            rig_ob.animation_data.action = None
            report[name] = n + 1
            continue
        st = stance()
        frames = _overlay_deltas(rig_ob, act, n)
        _apply(rig_ob, st)
        ref = _spans(rig_ob)
        keyed = []
        for d in frames:
            _apply(rig_ob, _overlay_pose(d, st))
            keyed.append(_spans(rig_ob))
        _apply(rig_ob, {})
        rig_ob.animation_data.action = act
        for f, sp in enumerate(keyed):
            for b, (q, s) in sp.items():
                q0, s0 = ref[b]
                pb = rig_ob.pose.bones[b]
                _key(pb, q0.inverted() @ q, f, 1.0 + (s - s0))
        rig_ob.animation_data.action = None
        report[name] = n + 1
    for pb in rig_ob.pose.bones:
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)
    scene.frame_set(0)
    return report


# ------------------------------------------------------------------ clips (CHARACTER_ANIMATION_GUIDELINES.md §3)
# Degrees from the rest A-pose in each bone's local axes (+X bends forward, +Z raises an arm sideways, the knee
# bends with -X, +X on a foot lifts the toes). Written in left-side terms; `sym`/`side` mirror the right side. The
# arms that hold the needle and the thread are posed by `arm_ik` from where the grip and the pinch should be.
SOLE_CLEARANCE = 0.004   # metres added to every planted target: the rotated sole hull dips a few mm below the joints
HIP_TO_ANKLE = J['hip_L'].z - ANKLE_Z
FIST_R = pose(side('fingers_01', 'R', x=70), side('fingers_02', 'R', x=76), side('index_01', 'R', x=62), side('index_02', 'R', x=70),
              side('thumb_01', 'R', x=24), side('thumb_02', 'R', x=28))
PINCH_L = pose(side('index_01', 'L', x=34), side('index_02', 'L', x=40), side('thumb_01', 'L', x=20), side('thumb_02', 'L', x=16),
               side('fingers_01', 'L', x=24), side('fingers_02', 'L', x=30))
FIST_L = pose(side('fingers_01', 'L', x=68), side('fingers_02', 'L', x=74), side('index_01', 'L', x=60), side('index_02', 'L', x=68),
              side('thumb_01', 'L', x=24), side('thumb_02', 'L', x=26))
GRIP_POLE_R = (-0.35, 1.0, -0.45)    # the needle arm's elbow: back and down, close to the body
PINCH_POLE_L = (0.45, 1.0, -0.4)


def _weight_shift(d: float) -> dict:
    """Hips `d` metres toward the left (+X) with the thighs counter-rotated so the feet stay planted."""
    a = math.degrees(math.atan2(d, HIP_TO_ANKLE))
    return pose(hips(d, 0.0, 0.0), side('thigh', 'L', z=-a), side('thigh', 'R', z=a))


def _stance_body() -> dict:
    return pose(
        {'spine': (1.0, 0.0, 0.0), 'chest': (-5.0, 0.0, 0.0), 'neck': (-2.0, 0.0, 0.0), 'head': (5.0, -8.0, 0.0)},
        side('clavicle', 'L', z=-3), side('clavicle', 'R', z=-2),
        FIST_R, PINCH_L, sym('thigh', z=2.0), sym('foot', z=0.0), _weight_shift(-0.012), hips(-0.012, 0.0008, 0.0),
    )


def holding(body: dict, grip=None, pinch=None, needle=None, toward=(-0.3, -1.0), twist: float = 0.0,
            hand_r=(-8.0, 0.0, 0.0), hand_l=(-18.0, 0.0, 8.0), pole_r=GRIP_POLE_R, pole_l=PINCH_POLE_L) -> dict:
    """`body` with the right grip and the left pinch placed by IK (rig space; None keeps the arm as `body` has it),
    then the needle aimed along `needle` (eye end) or planted toward `toward`."""
    p = dict(body)
    if grip is not None:
        p = pose(p, arm_ik(p, 'R', grip, pole_r, hand_r))
    if pinch is not None:
        p = pose(p, arm_ik(p, 'L', pinch, pole_l, hand_l))
    return with_needle(p, needle, toward, twist)


GRIP_STANCE = (-0.31, -0.15, 1.02)
PINCH_STANCE = (0.31, -0.17, 0.99)
_STANCE: dict = {}


def stance() -> dict:
    """The signature pose: the needle planted like a lance on the right, the thread drawn out in the left hand."""
    if not _STANCE:
        _STANCE.update(holding(_stance_body(), GRIP_STANCE, PINCH_STANCE, toward=(-0.32, -1.0)))
    return dict(_STANCE)


def clip_idle() -> list:
    st = stance()
    breathe = holding(add(_stance_body(), {'chest': (-2.0, 0.0, 0.0), 'neck': (1.0, 0.0, 0.0)}, sym('clavicle', z=1.5)),
                      GRIP_STANCE, (0.315, -0.18, 1.0), toward=(-0.32, -1.0))
    shift = holding(add(_stance_body(), {'spine': (0.0, 0.0, -1.0), 'head': (0.0, -4.0, 0.0)}, _weight_shift(0.02)),
                    GRIP_STANCE, (0.30, -0.165, 0.985), toward=(-0.32, -1.0))
    return [(0.0, st), (1.1, breathe), (2.2, shift)]


def _shaft(p: dict, along: float) -> Vector:
    """A point on the needle's shaft `along` metres from the grip toward the eye, in pose `p`."""
    pr = probe(p)
    return pr['grip'] + (pr['eye'] - pr['grip']).normalized() * along


def clip_idle_flourish() -> list:
    # Vessa lifts the needle across the body and sights along it toward its eye, the left fingers running down the
    # shaft as a tailor checks a needle for true, then plants it again.
    st = stance()
    body = over(_stance_body(), {'chest': (-3.0, 6.0, 0.0)})
    swing = holding(over(body, {'head': (2.0, 8.0, 0.0)}), (-0.2, -0.26, 1.12), PINCH_STANCE, needle=(0.6, -0.55, 0.55))
    lift = holding(over(body, {'neck': (2.0, 6.0, 0.0), 'head': (4.0, 22.0, -6.0)}), (-0.12, -0.3, 1.18), None,
                   needle=(1.0, -0.12, 0.16))
    sight = pose(lift, arm_ik(lift, 'L', _shaft(lift, 0.26), PINCH_POLE_L, (-30.0, 0.0, 10.0)))
    slide = over(lift, {'head': (6.0, 26.0, -8.0)})
    slide = pose(slide, arm_ik(slide, 'L', _shaft(lift, 0.56), PINCH_POLE_L, (-30.0, 0.0, 10.0)))
    back = holding(over(body, {'head': (3.0, 4.0, 0.0)}), (-0.26, -0.22, 1.08), (0.33, -0.2, 1.02), needle=(0.15, -0.5, 0.85))
    return [(0.0, st), (0.25, swing), (0.5, pose(lift, arm_ik(lift, 'L', _shaft(lift, 0.2), PINCH_POLE_L, (-24.0, 0.0, 8.0)))),
            (0.9, sight), (1.4, slide), (1.85, back), (2.4, st)]


# Run: 0.6 s, two mirrored steps of 9 frames, the same footfall pattern as the shared run (a 3-frame stance on each
# foot: heel contact, the knee taking the weight, heel rising to toe-off; both feet fly for the rest). Strides are
# set for Vessa's longer leg; the swing knee rises less, under the gown. Every stance frame is keyed with `leg_ik`, so
# the sole meets the floor and travels back at about 0.2 m a frame (CHARACTER_ANIMATION_GUIDELINES.md §4). The needle
# is carried at the trail, eye forward and up, its point behind and clear of the floor; the left arm swings.
RUN_STEP = 9 / anim.FPS
RUN_KEYS = (  # (frame in the step, hips up, left leg, right leg); a leg is ('ankle', fwd, z, pitch) on the floor,
    #          ('ball', fwd, pitch) heel up on the ball, or (thigh, shin, foot) degrees in the air
    (0, -0.05, ('ankle', 0.284, ANKLE_Z + 0.0005, 6.0), (-16.0, -74.0, -18.0)),
    (1, -0.07, ('ankle', 0.064, ANKLE_Z, 0.0), (2.0, -96.0, -14.0)),
    (2, -0.05, ('ball', -0.03, -10.0), (22.0, -104.0, -10.0)),
    (3, -0.02, ('ball', -0.255, -34.0), (40.0, -84.0, -4.0)),
    (6, 0.0, (-22.0, -60.0, -26.0), (40.0, -40.0, 6.0)),
)


def _leg(s: str, up: float, spec: tuple, fwd: float = 0.0) -> dict:
    if spec[0] == 'ankle':
        _, af, z, pitch = spec
        return pose(anim.leg_ik(J, s, up, fwd, af, z + SOLE_CLEARANCE, pitch, spread=2.0), side('toe', s, x=0.0))
    if spec[0] == 'ball':
        _, ball_fwd, pitch = spec
        af, z = anim.ankle_on_ball(J, s, ball_fwd, pitch)
        return pose(anim.leg_ik(J, s, up, fwd, af, z + SOLE_CLEARANCE, pitch, spread=2.0), side('toe', s, x=-pitch))
    return pose(side('thigh', s, x=spec[0], z=2.0), side('shin', s, x=spec[1]), side('foot', s, x=spec[2]),
                side('toe', s, x=0.0))


RUN_NEEDLE = (0.05, -0.72, 0.69)   # eye end forward and up: the point trails behind, clear of the floor


def clip_run() -> list:
    body = pose({'spine': (10.0, 0.0, 0.0), 'chest': (3.0, 0.0, 0.0), 'neck': (-5.0, 0.0, 0.0), 'head': (-6.0, 0.0, 0.0)},
                side('clavicle', 'R', z=-2), FIST_R, PINCH_L)
    keys = []
    for step in (0, 1):
        for frame, up, left, right in RUN_KEYS:
            legs = pose(_leg('L', up, left), _leg('R', up, right), hips(0.0, up, 0.0))
            if step:
                legs = anim.mirror_pose(legs)
            # The left arm swings against the left leg; the needle arm barely moves.
            swing = legs['thigh_L'][0] / 40.0
            p = pose(body, legs, {'chest': (3.0, -4.0 * swing, 0.0)})
            p = holding(p, (-0.29, -0.2 + 0.03 * swing, 1.06 + up), (0.27, -0.12 + 0.13 * swing, 1.0 + up + 0.03 * abs(swing)),
                        needle=RUN_NEEDLE, hand_l=(-10.0, 0.0, 8.0))
            keys.append((step * RUN_STEP + frame / anim.FPS, p))
    return keys


def _planted(s: str, up: float, fwd: float, ankle_fwd: float, spread: float = 3.0) -> dict:
    """A flat foot on the floor at `ankle_fwd` with the hips moved by (up, fwd)."""
    return pose(anim.leg_ik(J, s, up, fwd, ankle_fwd, ANKLE_Z + SOLE_CLEARANCE, 0.0, spread=spread), side('toe', s, x=0.0))


def _on_ball(s: str, up: float, fwd: float, ball_fwd: float, pitch: float, spread: float = 3.0) -> dict:
    """Heel up, the ball on the floor at `ball_fwd`, toes flat."""
    af, az = anim.ankle_on_ball(J, s, ball_fwd, pitch)
    return pose(anim.leg_ik(J, s, up, fwd, af, az + SOLE_CLEARANCE, pitch, spread=spread), side('toe', s, x=-pitch))


CHARGE = (0.06, 1.0, 0.1)   # the needle couched for a charge: eye back, the point out in front


def clip_dash() -> list:
    # A lance charge: push off the right ball, the needle couched under the arm with its point leading, a long low
    # glide, the left foot plants and the body rises back to the stance.
    st = stance()
    up, fwd = -0.09, 0.04
    rf, rz = anim.ankle_on_ball(J, 'R', -0.12, -26.0)
    push = pose({'spine': (16.0, 0.0, 0.0), 'chest': (4.0, -6.0, 0.0), 'neck': (-6.0, 0.0, 0.0), 'head': (-6.0, 6.0, 0.0)},
                side('thigh', 'L', x=36, z=3), side('shin', 'L', x=-54), side('foot', 'L', x=8),
                anim.leg_ik(J, 'R', -0.05, 0.02, rf, rz + SOLE_CLEARANCE, -26.0, spread=3.0), side('toe', 'R', x=26.0),
                FIST_R, PINCH_L, hips(0.0, -0.05, 0.02))
    push = holding(push, (-0.24, -0.2, 0.98), (0.26, 0.0, 0.95), needle=CHARGE)
    lunge = pose({'spine': (28.0, 0.0, 0.0), 'chest': (6.0, -8.0, 0.0), 'neck': (-12.0, 0.0, 0.0), 'head': (-14.0, 8.0, 0.0)},
                 anim.leg_ik(J, 'L', up, fwd, 0.38, 0.13, 10.0, spread=4.0),
                 anim.leg_ik(J, 'R', up, fwd, -0.42, 0.21, -38.0, spread=4.0), side('toe', 'R', x=0.0),
                 FIST_R, PINCH_L, hips(0.0, up, fwd))
    lunge = holding(lunge, (-0.22, -0.3 - fwd, 0.93 + up), (0.26, 0.04 - fwd, 0.92 + up), needle=CHARGE)
    land = pose({'spine': (16.0, 0.0, 0.0), 'chest': (4.0, -4.0, 0.0), 'neck': (-6.0, 0.0, 0.0), 'head': (-6.0, 4.0, 0.0)},
                _planted('L', -0.06, 0.02, 0.12),
                side('thigh', 'R', x=-10, z=3), side('shin', 'R', x=-50), side('foot', 'R', x=-20), side('toe', 'R', x=0.0),
                FIST_R, PINCH_L, hips(0.0, -0.06, 0.02))
    land = holding(land, (-0.25, -0.25, 0.96), (0.27, -0.04, 0.95), needle=(0.1, 0.6, 0.8))
    settle = pose({'spine': (8.0, 0.0, 0.0), 'chest': (-2.0, 0.0, 0.0), 'neck': (-3.0, 0.0, 0.0), 'head': (2.0, -4.0, 0.0)},
                  _planted('L', -0.03, 0.01, 0.05), anim.leg_ik(J, 'R', -0.03, 0.01, -0.07, 0.124, -8.0, spread=3.0),
                  sym('toe', x=0.0), FIST_R, PINCH_L, hips(0.0, -0.03, 0.01))
    settle = holding(settle, GRIP_STANCE, PINCH_STANCE, toward=(-0.32, -1.0))
    return [(0.0, st), (1 / anim.FPS, push), (2 / anim.FPS, lunge), (6 / anim.FPS, add(lunge, {'head': (-2.0, 0.0, 0.0)})),
            (8 / anim.FPS, land), (9 / anim.FPS, settle), (0.32, st)]


def _mix(a: dict, b: dict, t: float) -> dict:
    """A pose `t` of the way from `a` to `b` (each rotation and the hips offset mixed linearly)."""
    out = {}
    for k in sorted(set(a) | set(b)):
        va, vb = a.get(k, (0.0, 0.0, 0.0)), b.get(k, (0.0, 0.0, 0.0))
        out[k] = tuple(x + (y - x) * t for x, y in zip(va, vb))
    return out


def _planted_between(a: dict, b: dict, t0: float, t1: float, n: int, toward) -> list:
    """Keys between poses `a` (at t0) and `b` (at t1) with the needle re-planted on each, so its point slides along the
    floor instead of passing through it while the body moves."""
    return [(t0 + (t1 - t0) * i / (n + 1), with_needle(_mix(a, b, i / (n + 1)), None, toward)) for i in range(1, n + 1)]


DEATH_TOWARD = (-0.3, -1.0)


def clip_death() -> list:
    # The thread snaps (post_pass, SNAP): a jolt back, the knees give while Vessa still leans on the needle, then the
    # body falls onto its right side, the lower arm stretched along the floor past the head with the needle still in hand,
    # lying on the floor; the left hand falls open.
    st = stance()
    jolt = with_needle(add(st, {'spine': (-12.0, 0.0, 0.0), 'chest': (-8.0, 0.0, 0.0), 'head': (-18.0, 0.0, 0.0)},
                           side('upperarm', 'L', z=14), side('forearm', 'L', x=-20)), None, DEATH_TOWARD)
    up, fwd = -0.36, -0.04
    buckle = pose({'spine': (24.0, 0.0, 6.0), 'chest': (10.0, 0.0, 0.0), 'head': (22.0, 0.0, 0.0)},
                  _planted('L', up, fwd, 0.04, spread=6.0), _planted('R', up, fwd, 0.04, spread=6.0),
                  side('upperarm', 'L', x=10, z=-30), side('forearm', 'L', x=20), FIST_R, PINCH_L, hips(0.0, up, fwd))
    buckle = holding(buckle, (-0.3, -0.3, 0.66), None, toward=DEATH_TOWARD)
    fall = pose({'hips': (8.0, 0.0, 84.0), 'spine': (10.0, 0.0, 12.0), 'chest': (4.0, 0.0, 6.0), 'head': (10.0, 14.0, 10.0)},
                sym('thigh', x=44, z=4), sym('shin', x=-64), sym('foot', x=-10),
                side('upperarm', 'L', x=44, z=-40), side('forearm', 'L', x=36), side('hand', 'L', x=10),
                side('upperarm', 'R', x=24, z=140), side('forearm', 'R', x=24), side('hand', 'R', x=-10),
                FIST_R, side('index_01', 'L', x=10), side('fingers_01', 'L', x=14), hips(-0.06, -0.7, 0.0))
    fall = with_needle(fall, None, DEATH_TOWARD)
    rest = with_needle(add(fall, {'head': (4.0, 0.0, 6.0)}, side('forearm', 'L', x=-6)), None, DEATH_TOWARD)
    return ([(0.0, st), (0.12, jolt)] + _planted_between(jolt, buckle, 0.12, 0.48, 2, DEATH_TOWARD) + [(0.48, buckle)] +
            _planted_between(buckle, fall, 0.48, 0.86, 3, DEATH_TOWARD) +
            [(0.86, fall), (1.2, rest)])


def clip_entrance() -> list:
    # Steps in from 0.32 m behind the spot, the needle drawing two stitching arcs through the air, then planted.
    st = stance()
    out = pose(add(_stance_body(), {'spine': (14.0, 0.0, 0.0), 'head': (12.0, 0.0, 0.0)}),
               _planted('L', -0.035, -0.32, -0.12), _on_ball('R', -0.035, -0.32, -0.30, -24.0), hips(0.0, -0.035, -0.32))
    out = holding(out, (-0.3, 0.32 - 0.24, 1.12), (0.3, 0.32 - 0.12, 0.98), needle=(0.45, -0.45, 0.77))
    step_l = pose(add(_stance_body(), {'spine': (8.0, 0.0, 0.0), 'chest': (0.0, -8.0, 0.0)}), _planted('L', -0.015, -0.16, -0.12),
                  anim.leg_ik(J, 'R', -0.015, -0.16, -0.14, 0.2, -6.0, spread=2.0), side('toe', 'R', x=0.0),
                  hips(0.0, -0.015, -0.16))
    step_l = holding(step_l, (-0.34, 0.16 - 0.3, 1.16), (0.3, 0.16 - 0.14, 0.98), needle=(-0.5, -0.55, 0.67))
    step_r = pose(add(_stance_body(), {'spine': (5.0, 0.0, 0.0), 'chest': (0.0, 6.0, 0.0)}), _planted('R', -0.03, -0.05, 0.0),
                  _on_ball('L', -0.03, -0.05, 0.015, -22.0), hips(0.0, -0.03, -0.05))
    step_r = holding(step_r, (-0.3, 0.05 - 0.26, 1.12), (0.3, 0.05 - 0.15, 0.98), needle=(0.35, -0.7, 0.62))
    join = pose(add(_stance_body(), {'spine': (4.0, 0.0, 0.0)}), _planted('R', -0.012, -0.015, 0.0),
                anim.leg_ik(J, 'L', -0.012, -0.015, 0.01, 0.17, 4.0, spread=3.0), side('toe', 'L', x=0.0),
                hips(0.0, -0.012, -0.015))
    join = holding(join, (-0.31, -0.14, 1.06), (0.31, -0.16, 0.99), toward=(-0.32, -1.0))
    settle = holding(add(_stance_body(), {'chest': (-3.0, 0.0, 0.0), 'head': (-3.0, 0.0, 0.0)}), GRIP_STANCE, (0.32, -0.2, 1.01),
                     toward=(-0.32, -1.0))
    return [(0.0, out), (0.45, step_l), (0.85, step_r), (1.0, join), (1.15, settle), (1.4, st)]


FLARE = sym('collar', z=-14)   # the collar opens outward (each side's bone turns away from the head)


def clip_select() -> list:
    # Raises the needle out to the right and turns it once end over end beside the body, the collar flaring, then plants it.
    st = stance()
    body = pose(_stance_body(), {'chest': (-4.0, -6.0, 0.0), 'head': (-6.0, -10.0, 0.0)}, FLARE)
    raised = holding(body, (-0.6, -0.08, 1.4), PINCH_STANCE, needle=(0.0, 0.0, 1.0), hand_r=(0.0, 0.0, 0.0),
                     pole_r=(-1.0, 0.4, -0.6))
    rig_ob = _rig_ob()
    _apply(rig_ob, raised)
    F = _frame(rig_ob, 'needle')
    _apply(rig_ob, {})
    keys = [(0.0, st), (0.28, raised)]
    prev = _eu(raised['needle'])
    t0, t1 = 0.3, 0.84
    for i in range(1, 13):                                # every 30 degrees, so the turn always goes the same way
        a = math.radians(30 * i)
        e = _aim_q(F, Vector((0.0, -math.sin(a), math.cos(a)))).to_euler('XYZ', prev)
        prev = e
        keys.append((t0 + (t1 - t0) * i / 12, over(raised, {'needle': tuple(math.degrees(c) for c in e)})))
    plant = holding(pose(_stance_body(), {'chest': (-3.0, 0.0, 0.0), 'head': (-3.0, -4.0, 0.0)}, FLARE),
                    (-0.33, -0.15, 1.04), PINCH_STANCE, toward=(-0.32, -1.0))
    keys += [(0.98, plant), (1.2, st)]
    return keys


def clip_victory() -> list:
    # The needle raised upright, the thread drawn out taut from the left hand, the chin up.
    st = stance()
    body = pose(_stance_body(), {'spine': (-4.0, 0.0, 0.0), 'chest': (-6.0, 0.0, 0.0), 'neck': (-4.0, 0.0, 0.0),
                                 'head': (-10.0, 6.0, 0.0)}, sym('thigh', z=4.0))
    taut = holding(body, (-0.36, -0.1, 1.34), (0.6, -0.14, 1.36), needle=(0.04, -0.06, 1.0), hand_l=(-10.0, 0.0, 20.0),
                   pole_r=(-1.0, 0.6, -0.6), pole_l=(1.0, 0.6, -0.6))
    pull = holding(over(body, side('clavicle', 'L', z=4)), (-0.36, -0.1, 1.36), (0.68, -0.1, 1.42), needle=(0.04, -0.06, 1.0),
                   hand_l=(-10.0, 0.0, 24.0), pole_r=(-1.0, 0.6, -0.6), pole_l=(1.0, 0.6, -0.6))
    return [(0.0, st), (0.4, taut), (0.7, pull), (1.2, taut), (2.2, add(taut, {'head': (-3.0, 0.0, 0.0)}))]


DEFEAT_TOWARD = (-0.25, -1.0)


def clip_defeat() -> list:
    # The thread snaps (post_pass, SNAP), Vessa sinks to the right knee and leans on the needle with both hands, head bowed.
    st = stance()
    sag = holding(add(_stance_body(), {'spine': (12.0, 0.0, 0.0), 'head': (16.0, 0.0, 0.0)}), (-0.3, -0.2, 0.96),
                  (0.29, -0.16, 0.95), toward=DEFEAT_TOWARD)
    up, fwd = -0.44, 0.06
    kneel = pose({'spine': (24.0, 0.0, 0.0), 'chest': (6.0, 0.0, 0.0), 'neck': (14.0, 0.0, 0.0), 'head': (22.0, 0.0, 0.0)},
                 _planted('L', up, fwd, 0.46, spread=4.0),
                 side('thigh', 'R', x=4, z=4), side('shin', 'R', x=-116), side('foot', 'R', x=-40), side('toe', 'R', x=40),
                 FIST_R, FIST_L, hips(0.0, up, fwd))
    kneel = holding(kneel, (-0.14, -0.36, 0.74), None, toward=DEFEAT_TOWARD, pole_r=(-0.6, 1.0, -0.6))
    kneel = pose(kneel, arm_ik(kneel, 'L', _shaft(kneel, 0.11), (0.8, 1.0, -0.6), (-6.0, 0.0, 20.0)))
    bowed = with_needle(add(kneel, {'head': (6.0, 0.0, 0.0), 'neck': (3.0, 0.0, 0.0)}), None, DEFEAT_TOWARD)
    return ([(0.0, st)] + _planted_between(st, sag, 0.0, 0.5, 1, DEFEAT_TOWARD) + [(0.5, sag)] +
            _planted_between(sag, kneel, 0.5, 1.1, 3, DEFEAT_TOWARD) + [(1.1, kneel), (2.0, bowed)])


# Overlays: deltas that start and end at rest; the game applies them after the base clip (base then delta). Each is
# written as the change from the stance to a target pose, so on the stance it lands exactly on that pose.
def _delta(base: dict, target: dict) -> dict:
    out = {}
    for b in sorted(set(base) | set(target)):
        if b == anim.HIPS_LOC:
            continue
        dq = _eu(base.get(b, (0.0, 0.0, 0.0))).to_quaternion().inverted() @ _eu(target.get(b, (0.0, 0.0, 0.0))).to_quaternion()
        if abs(dq.w) < 0.99999:
            out[b] = _deg(dq)
    return out


def clip_cast() -> list:
    # The left hand snaps the thread taut (a short tug back and down), the needle flicks.
    st = stance()
    tug = holding(add(_stance_body(), {'chest': (0.0, 6.0, 0.0)}), (-0.31, -0.19, 1.05), (0.34, -0.04, 0.95), toward=(-0.4, -1.0),
                  hand_l=(-30.0, 0.0, 10.0))
    d = _delta(st, tug)
    return [(0.0, {}), (0.05, d), (0.11, {k: tuple(0.8 * c for c in v) for k, v in d.items()}), (0.3, {})]


def clip_strike() -> list:
    # A lance thrust: the needle comes level, point first, driven forward from the shoulder.
    st = stance()
    wind = holding(add(_stance_body(), {'chest': (0.0, -10.0, 0.0)}), (-0.26, 0.02, 1.1), PINCH_STANCE, needle=(0.1, 1.0, 0.25))
    thrust = holding(add(_stance_body(), {'spine': (6.0, 0.0, 0.0), 'chest': (4.0, 14.0, 0.0)}), (-0.2, -0.5, 1.12),
                     (0.3, -0.08, 0.98), needle=(0.05, 1.0, 0.02), pole_r=(-1.0, 0.3, -0.5))
    return [(0.0, {}), (0.08, _delta(st, wind)), (0.15, _delta(st, thrust)), (0.22, _delta(st, thrust)), (0.34, {})]


def clip_hit() -> list:
    flinch = pose({'spine': (-10.0, 0.0, 0.0), 'chest': (-8.0, 0.0, 0.0), 'head': (-14.0, 16.0, 0.0)},
                  side('upperarm', 'L', z=10), side('forearm', 'L', x=14), side('hand', 'R', x=6))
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


# Base clips (the overlays are deltas and never touch the floor). The build lifts the hips on any frame of a
# GROUNDED clip that dips below the floor and reports the largest lift, then reports the lowest vertex of every
# SOLE_CHECK clip (criterion N5: nothing below z = 0 on any sampled frame).
GROUNDED = ('idle', 'idle_flourish', 'run', 'dash', 'death', 'entrance', 'select', 'victory', 'defeat')
OVERLAYS = ('cast', 'strike', 'hit')   # additive deltas: keyed sparsely (anim.build_action full=False)
SOLE_CHECK = GROUNDED
