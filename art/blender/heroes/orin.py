"""Orin, the Starwright (docs/characters/CHARACTER_ROSTER.md §2.4; Stage 5, CHARACTER_ASSET_PIPELINE.md §13).

Slight and stooped, long ink-stained fingers. A deep violet robe, open at the front from the waist down over dark
trousers, sleeves rolled back to the elbow; over the shoulders a short star-chart mantle in night blue, its stars
in lavender starlight and three of them aligned on the back (the trait's stars). A tall cap with two brass bands;
round brass-rimmed lenses pushed up on the cap's brim, on a hinge at the temples, that drop over the eyes when
aiming. An open star book rests on the left palm (its right half is its own bone, so the book can close); an
armillary sphere floats above and behind the head: an arm bone from the upper back holds it level whatever the
body does, the meridian rings spin about the polar axis and the inner ring tumbles inside them. `post_pass` keys
the sphere on every frame of the base clips. Every number here is the hero's data; the shared tools are in
art/blender/kzs/.

Conventions: metres, Z up, the hero faces -Y, left is +X (CHARACTER_ASSET_PIPELINE.md §4).
"""
from __future__ import annotations

import math

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

from kzs import anim, mesh, rig
from kzs.anim import add, hips, over, pose, side, sym
from kzs.mesh import MAT_ACCENT, MAT_EYES, Piece

NAME = 'orin'

# ------------------------------------------------------------------ palette (cell -> sRGB)
# Solidify gives an inner shell the next cell: ROBE -> ROBE_IN and MANTLE -> MANTLE_IN must stay consecutive.
(SKIN, LIPS, HAIR, ROBE, ROBE_IN, MANTLE, MANTLE_IN, BRASS, BRASS_DARK, PAPER, INK, TROUSERS, BOOT, SCLERA, MOUTH,
 STARLINE, CAP) = range(17)
PALETTE = {
    SKIN: 0xc09274, LIPS: 0x93605a, HAIR: 0x2e2630, ROBE: 0x2a2150, ROBE_IN: 0x191433, MANTLE: 0x171a35,
    MANTLE_IN: 0x231d45, BRASS: 0xb08d57, BRASS_DARK: 0x6e5532, PAPER: 0xe6dcc3, INK: 0x241a30, TROUSERS: 0x2b2738,
    BOOT: 0x3b2b24, SCLERA: 0xe8e0d4, MOUTH: 0x3a1c22, STARLINE: 0x9d8cc4, CAP: 0x211b42,
}
# Accent (the stars, the sphere's core, the lens glints) and eyes come from src/data/characters.ts (accent 0xc77dff).
ACCENT = 0xc77dff

FRONT = Vector((0, -1, 0))
UP = Vector((0, 0, 1))
ANKLE_Z = 0.082

# The armillary sphere: an arm from the upper back to the sphere's centre (the build keeps it level), the meridian
# rings on a bone that spins about the vertical polar axis, the inner ring on a bone that tumbles about X.
SPHERE_ROOT = Vector((0.0, 0.10, 1.27))
SPHERE_C = Vector((0.0, 0.34, 1.89))
SPHERE_ARM = (SPHERE_C - SPHERE_ROOT).length
# The lenses turn on a hinge through the temples; at rest they are pushed up onto the cap's brim.
HINGE = Vector((0.0, -0.035, 1.618))
LENS_UP = 64.0      # degrees the lenses are turned up at rest (the `lenses` bone turns them down by this much)
PROPORTIONS = rig.Proportions(
    hips_z=0.88, spine_z=0.97, chest_z=1.12, neck_z=1.345, head_z=1.44, head_top=1.70,
    clavicle_x=0.026, shoulder=(0.152, 1.315), arm_down_deg=42.0, upperarm=0.265, forearm=0.245, palm=0.092,
    finger=(0.054, 0.05), hip=(0.078, 0.83), knee_z=0.465, ankle_z=ANKLE_Z, foot=(0.122, 0.028), toe=0.068,
    socket_back=(0.0, 0.13, 1.20), socket_head_up=0.24, socket_hip=(-0.18, 0.0, 0.86),
    extras=[
        ('sphere_01', tuple(SPHERE_ROOT), tuple(SPHERE_C), 'chest', (0, -1, 0)),
        ('sphere_02', tuple(SPHERE_C), tuple(SPHERE_C + Vector((0, 0, 0.08))), 'sphere_01', (0, -1, 0)),
        ('sphere_03', tuple(SPHERE_C), tuple(SPHERE_C + Vector((0.08, 0, 0))), 'sphere_02', (0, 0, 1)),
        ('lenses', tuple(HINGE), tuple(HINGE + Vector((0, 0, 0.05))), 'head', (0, -1, 0)),
        ('robe_L', (0.085, 0.115, 0.86), (0.11, 0.19, 0.36), 'hips', (0, -1, 0)),
        ('robe_R', (-0.085, 0.115, 0.86), (-0.11, 0.19, 0.36), 'hips', (0, -1, 0)),
    ],
)
J = rig.joints(PROPORTIONS)


def _arm(s: str) -> tuple[Vector, Vector]:
    """Arm direction and palm normal of side `s` in the rest A-pose."""
    d, n = J.arm_dir, J.palm_normal
    if s == 'R':
        return Vector((-d.x, d.y, d.z)), Vector((-n.x, n.y, n.z))
    return d.copy(), n.copy()


# The book: its spine runs along the left hand (wrist to fingertips) on the palm side; the halves open across the
# palm, each tilted up by BOOK_TILT. `book` carries the spine and the left half, `book_cover` the right half, so a
# clip can close the book by turning `book_cover` about the spine.
_DL, _NL = _arm('L')
_EL = _DL.cross(_NL)                     # across the palm (+Y in the rest pose)
BOOK_C = J['wrist_L'] + _DL * 0.075 + _NL * 0.031
BOOK_LEN, BOOK_HALF, BOOK_TILT = 0.205, 0.15, 14.0
BOOK_A = BOOK_C - _DL * (BOOK_LEN * 0.5)
BOOK_B = BOOK_C + _DL * (BOOK_LEN * 0.5)
PROPORTIONS.extras += [
    ('book', tuple(BOOK_A), tuple(BOOK_B), 'hand_L', tuple(_NL)),
    ('book_cover', tuple(BOOK_A), tuple(BOOK_B), 'book', tuple(_NL)),
]
J = rig.joints(PROPORTIONS)
_DR, _NR = _arm('R')
INDEX_TIP_R = J['knuckle_R'] + FRONT * 0.022 + _DR * sum(PROPORTIONS.finger)

# Head shape (shared by the head, the face pieces, the hair, the cap and the lenses).
HEAD_C = Vector((0, -0.004, 1.578))
HEAD_R = Vector((0.088, 0.104, 0.122))
EYE_X, EYE_Z = 0.036, 1.585
EYE_R = 0.0172
BROW_Z = EYE_Z + 0.024


def head_front_y(x: float, z: float) -> float:
    """y of the head ellipsoid's front surface at (x, z) (before sculpting)."""
    k = 1 - (x / HEAD_R.x) ** 2 - ((z - HEAD_C.z) / HEAD_R.z) ** 2
    return HEAD_C.y - HEAD_R.y * math.sqrt(max(k, 0.0))


def mesh_seg(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-12)))
    return (a + ab * t - p).length


# ------------------------------------------------------------------ body (Skin modifier)
# Heel node drop below the ankle per LOD, measured so the rest sole sits a few millimetres above the floor.
HEEL_DROP = (-0.078, -0.066)
BODY_BONES = [b for b in rig.SHARED_BONES if b != 'root']
INK_FROM = 0.062      # metres past the knuckles where the fingers turn ink-dark


def body(lod: int) -> Piece:
    d, n, f = J.arm_dir, J.palm_normal, FRONT
    nodes: list[tuple] = []
    edges: list[tuple] = []

    def node(p, r) -> int:
        nodes.append((Vector(p), r if isinstance(r, tuple) else (r, r)))
        return len(nodes) - 1

    def link(a, b):
        edges.append((a, b))

    pelvis = node(J['pelvis'] + Vector((0, 0, -0.01)), (0.116, 0.09))
    spine = node(Vector((0, 0.008, 0.98)), (0.092, 0.073))
    chest = node(Vector((0, 0.006, 1.13)), (0.106, 0.08))
    upper = node(Vector((0, 0.012, 1.255)), (0.088, 0.064))
    neck = node(Vector((0, 0.016, 1.36)), 0.042)
    neck_top = node(Vector((0, 0.016, 1.478)), 0.038)
    for a, b in ((pelvis, spine), (spine, chest), (chest, upper), (upper, neck), (neck, neck_top)):
        link(a, b)
    for s in (1, -1):
        X = 'L' if s > 0 else 'R'
        ds = Vector((d.x * s, d.y, d.z))
        ns = Vector((n.x * s, n.y, n.z))
        sh = node(J['shoulder_' + X], 0.05)
        link(upper, sh)
        el = node(J['elbow_' + X], 0.037)
        link(sh, el)
        wr = node(J['wrist_' + X], 0.026)
        link(el, wr)
        palm = node(J['wrist_' + X] + ds * 0.048, 0.026)
        link(wr, palm)
        kn = node(J['knuckle_' + X], 0.023)
        link(palm, kn)
        # Long, thin fingers: index at the front, then middle, ring, little; slightly curled toward the palm.
        for off, length in ((0.02, 0.1), (0.0, 0.108), (-0.017, 0.1), (-0.031, 0.083)):
            base = J['knuckle_' + X] + f * off
            mid = base + ds * (length * 0.52) + ns * 0.004
            tip = base + ds * length + ns * 0.011
            b0 = node(base, 0.0094)
            b1 = node(mid, 0.0085)
            b2 = node(tip, 0.007)
            link(kn, b0)
            link(b0, b1)
            link(b1, b2)
        tb = J['wrist_' + X] + ds * 0.025 + f * 0.02 + ns * 0.011
        tdir = (ds * 0.55 + f * 0.7 + ns * 0.3).normalized()
        t0 = node(tb, 0.012)
        t1 = node(tb + tdir * 0.044, 0.0098)
        t2 = node(tb + tdir * 0.082, 0.0078)
        link(palm, t0)
        link(t0, t1)
        link(t1, t2)
        hip = node(J['hip_' + X], 0.066)
        link(pelvis, hip)
        knee = node(J['knee_' + X], 0.045)
        link(hip, knee)
        calf = node(J['knee_' + X].lerp(J['ankle_' + X], 0.35) + Vector((0, 0.011, 0)), 0.044)
        link(knee, calf)
        ankle = node(J['ankle_' + X], 0.034)
        link(calf, ankle)
        heel = node(J['ankle_' + X] + Vector((0, 0.032, HEEL_DROP[lod])), 0.031)
        link(ankle, heel)
        ball = node(J['ball_' + X] + Vector((0, 0, 0.003)), (0.043, 0.03))
        link(ankle, ball)
        toe = node(J['toe_' + X] + Vector((0, -0.004, 0.009)), 0.027)
        link(ball, toe)

    regions = [
        (J['neck'], J['head_top'], SKIN),
        (J['pelvis'], J['neck'], ROBE),
    ]
    for X in 'LR':
        regions += [
            (J['shoulder_' + X], J['elbow_' + X], ROBE),
            (J['elbow_' + X], J['wrist_' + X], SKIN),
            (J['wrist_' + X], J['knuckle_' + X] + (J['knuckle_' + X] - J['wrist_' + X]), SKIN),
            (J['hip_' + X], J['knee_' + X], TROUSERS),
            (J['knee_' + X], J['ankle_' + X], TROUSERS),
            (J['ankle_' + X], J['toe_' + X], BOOT),
        ]

    def region(c: Vector) -> int:
        if c.z < 0.13:
            return BOOT          # soft shoes to the ankle
        best = min(regions, key=lambda r: mesh_seg(c, r[0], r[1]))
        if best[2] == SKIN and c.z < 1.40 and abs(c.x) < 0.07:
            return ROBE          # the robe's collar closes round the base of the neck
        if best[2] == ROBE and best[0] in (J['shoulder_L'], J['shoulder_R']):
            sh, el = best[0], best[1]
            t = (c - sh).dot(el - sh) / (el - sh).length_squared
            return SKIN if t > 1.0 else ROBE     # sleeves rolled back to the elbow
        if best[2] == SKIN and best[0] in (J['wrist_L'], J['wrist_R']):
            X = 'L' if best[0] == J['wrist_L'] else 'R'
            ds = _arm(X)[0]
            if (c - J['knuckle_' + X]).dot(ds) > INK_FROM:
                return INK       # ink to the second knuckle
        return best[2]

    return mesh.skin('body', nodes, edges, levels=1 if lod == 0 else 0, region=region,
                     weights=[(b, 1.0) for b in BODY_BONES], adjacent=True)


# ------------------------------------------------------------------ head and face
def sculpt_head(v: Vector) -> Vector:
    """The head's shape on top of its ellipsoid: a high forehead, a long narrow face, a soft small chin."""
    rel = v - HEAD_C
    jaw_top = HEAD_C.z - 0.03
    if v.z < jaw_top:
        k = min(1.0, (jaw_top - v.z) / 0.1)
        v.x *= 1 - 0.34 * k ** 1.3
        if v.y < HEAD_C.y:
            v.y -= 0.009 * k ** 1.5
    if rel.y > 0 and v.z > HEAD_C.z - 0.02:
        v.y += 0.012 * (rel.y / HEAD_R.y)
    if v.y < -0.07:
        v.y += 0.011 * ((-0.07 - v.y) / 0.045)
    # Thin cheeks: a slight hollow under the cheekbones.
    if v.y < -0.03:
        for s in (1, -1):
            dz = v.z - (EYE_Z - 0.042)
            dx = abs(v.x - 0.058 * s)
            if dx < 0.03 and abs(dz) < 0.02:
                v.x -= 0.003 * s * (1 - dx / 0.03) * (1 - abs(dz) / 0.02)
    for s in (1, -1):
        e = Vector((EYE_X * s, -0.095, EYE_Z))
        dd = (v - e).length
        if dd < 0.036 and v.y < -0.055:
            v.y += 0.009 * (1 - dd / 0.036)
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
        out.append(mesh.ellipsoid('ear', (0.087 * s, 0.012, 1.572), (0.011, 0.019, 0.027), SKIN, segs=7 if lod == 0 else 5,
                                  rings=5 if lod == 0 else 4, weights='head'))
    return out


CAP_EDGE = 1.632


def hair(lod: int) -> list[Piece]:
    """Dark, untidy hair showing under the cap at the sides and the back, down to the nape."""
    segs, rings = (22, 14) if lod == 0 else (12, 8)
    cap = mesh.ellipsoid('hair', HEAD_C + Vector((0, 0.002, 0)), HEAD_R + Vector((0.006, 0.006, 0.006)), HAIR, segs=segs,
                         rings=rings, weights='head')
    mesh.bend(cap, sculpt_head)
    return [mesh.subset(cap, lambda c: c.y > -0.05 + 0.25 * max(0.0, c.z - 1.6) and 1.50 < c.z < CAP_EDGE + 0.02)]


def eyes(lod: int) -> list[Piece]:
    out: list[Piece] = []
    for s in (1, -1):
        e = Vector((EYE_X * s, EYE_Y, EYE_Z))
        if lod == 0:
            out.append(mesh.ellipsoid('sclera', e, (EYE_R, EYE_R, EYE_R), SCLERA, segs=12, rings=8, weights='head'))
            out.append(mesh.ellipsoid('iris', e + Vector((0, -0.0141, 0)), (0.0108, 0.0044, 0.0118), 0, segs=12, rings=6,
                                      mat=MAT_EYES, weights='head'))
            out.append(mesh.ellipsoid('pupil', e + Vector((0, -0.0171, 0.0005)), (0.0044, 0.0019, 0.0051), MOUTH, segs=8,
                                      rings=4, weights='head'))
        else:
            out.append(mesh.ellipsoid('iris', e + Vector((0, -0.010, 0)), (0.014, 0.009, 0.014), 0, segs=8, rings=5,
                                      mat=MAT_EYES, weights='head'))
    return out


def _rot_about(points: list[Vector], center: Vector, axis: Vector, deg: float) -> list[Vector]:
    m = Matrix.Rotation(math.radians(deg), 3, axis)
    return [center + m @ (v - center) for v in points]


# Lid angles (degrees about the eye's X axis; + closes the upper lid, + opens the lower lid). Orin's lids rest half
# lowered: the thoughtful, near-sighted look of a reader; the iris stays clear.
UPPER_REST, LOWER_REST = -8.0, 30.0
LID_KEYS = {
    'blink': (54.0, 0.0),
    'blink_half': (27.0, 0.0),
    'expr_determined': (8.0, -10.0),    # thoughtful: narrowed, studying
    'expr_hurt': (30.0, -18.0),         # flinch: squeezed
    'expr_joy': (-6.0, -14.0),          # delighted: open, the cheeks lift the lower lids
    'expr_defeat': (16.0, 4.0),         # dismay: eyes down
    'expr_surprise': (-18.0, 8.0),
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
            rl = EYE_R + 0.0046
            arc = [e + Vector((math.sin(math.radians(a)) * rl, -math.cos(math.radians(a)) * rl, 0.0)) for a in range(-78, 79, 13)]
            tk = 0.0018 if upper else 0.001
            lash = mesh.loft('lash', arc, [(tk * 0.6, tk * 0.5)] + [(tk, tk * 0.8)] * (len(arc) - 2) + [(tk * 0.6, tk * 0.5)],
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
    # (inner dz, outer dz, arch dz)
    'expr_determined': (-0.005, 0.002, 0.0),   # thoughtful: the inner ends drawn together and down
    'expr_hurt': (0.007, -0.004, 0.0),
    'expr_joy': (0.004, 0.005, 0.003),
    'expr_defeat': (0.010, -0.005, 0.0),       # dismay: the inner ends up
    'expr_surprise': (0.010, 0.009, 0.004),
}


def brows() -> list[Piece]:
    """Thin, slightly raised brows (a mild, attentive face)."""
    out: list[Piece] = []
    for s in (1, -1):
        xs = [0.013, 0.038, 0.062]
        pts = [Vector((x * s, face_y(x, BROW_Z) - 0.003 + (0.004 if i == 2 else 0), BROW_Z + (0.004 if i == 1 else 0)))
               for i, x in enumerate(xs)]
        p = mesh.loft('brow', pts, [(0.0028, 0.004), (0.003, 0.0038), (0.0018, 0.0022)], HAIR, segs=6, weights='head')
        x0, x1 = xs[0], xs[-1]
        for key, (di, do, arch) in BROW_KEYS.items():
            moved = []
            for v in p.verts:
                t = min(1.0, max(0.0, (abs(v.x) - x0) / (x1 - x0)))
                dz = di * (1 - t) + do * t + arch * math.sin(t * math.pi)
                moved.append(Vector((v.x, v.y, v.z + dz)))
            p.keys[key] = moved
        out.append(p)
    return out


MOUTH_C = Vector((0, 0.0, 1.521))
MOUTH_W = 0.018


def mouth() -> Piece:
    c = Vector((0, face_y(0, MOUTH_C.z) + 0.0022, MOUTH_C.z))
    p = mesh.ellipsoid('mouth', c, (MOUTH_W, 0.0046, 0.0026), LIPS, segs=14, rings=6, weights='head')

    def follow(v: Vector) -> Vector:
        v.y += 0.0042 * (v.x / MOUTH_W) ** 2
        return v

    mesh.bend(p, follow)
    base = [v.copy() for v in p.verts]

    def shaped(fn) -> list[Vector]:
        return [fn(v.copy(), v.x / MOUTH_W) for v in base]

    def joy(v, u):          # delighted: an open smile
        v.x *= 1.12
        v.z = c.z + (v.z - c.z) * 1.9 + 0.006 * u * u - 0.0012
        return v

    def defeat(v, u):       # dismay: the corners down, a little open
        v.x *= 0.9
        v.z = c.z + (v.z - c.z) * 1.4 - 0.0055 * u * u + 0.0012
        return v

    def surprise(v, u):
        v.x *= 0.66
        v.z = c.z + (v.z - c.z) * 2.8 - 0.0018
        return v

    def hurt(v, u):         # flinch: pressed thin, pulled to one side
        v.x *= 1.05
        v.z = c.z + (v.z - c.z) * 0.5 - 0.003 * u * u + 0.0012 * u
        return v

    def determined(v, u):   # thoughtful: pursed, one corner in
        v.x *= 0.86
        v.z = c.z + (v.z - c.z) * 0.8 + 0.0008 * u
        return v

    p.keys = {'expr_joy': shaped(joy), 'expr_defeat': shaped(defeat), 'expr_surprise': shaped(surprise),
              'expr_hurt': shaped(hurt), 'expr_determined': shaped(determined)}
    return p


def nose() -> Piece:
    """A long, thin nose with a slight hook."""
    zs = (1.603, 1.582, 1.562, 1.548, 1.544)
    ys = (0.004, -0.004, -0.012, -0.0095, 0.002)
    pts = [Vector((0.0, face_y(0.0, z) + y, z)) for y, z in zip(ys, zs)]
    radii = [(0.0042, 0.004), (0.0052, 0.0052), (0.0074, 0.0062), (0.007, 0.005), (0.004, 0.0028)]
    return mesh.loft('nose', pts, radii, SKIN, segs=10, hint=(0, 1, 0), weights='head')


# ------------------------------------------------------------------ cap and lenses
CAP_PROFILE = [   # (z, rx, ry, dy): from the brim up, tapering to a soft point that leans back
    (CAP_EDGE, 0.081, 0.097, 0.002), (1.67, 0.083, 0.098, 0.004), (1.73, 0.077, 0.090, 0.012), (1.79, 0.064, 0.074, 0.025),
    (1.835, 0.048, 0.055, 0.038), (1.866, 0.030, 0.034, 0.050),
]
CAP_TOP = 1.878


def cap(lod: int) -> list[Piece]:
    segs = 22 if lod == 0 else 12
    out = [mesh.lathe('cap', list(reversed(CAP_PROFILE)), CAP, segs=segs, cap_top=CAP_TOP, weights='head')]
    for z, tube in ((1.645, 0.0078), (1.755, 0.0052)):
        rows = CAP_PROFILE
        lo, hi = next((r0, r1) for r0, r1 in zip(rows, rows[1:]) if r0[0] <= z <= r1[0])
        k = (z - lo[0]) / (hi[0] - lo[0])
        r = tuple(lo[i] + (hi[i] - lo[i]) * k for i in (1, 2, 3))
        out.append(mesh.torus('cap_band', (0, r[2], z), (r[0] + 0.003, r[1] + 0.003), tube, BRASS, segs=16 if lod == 0 else 12,
                              tube_segs=4, weights='head'))
    return out


LENS_R = 0.021
LENS_Y = EYE_Y - 0.026
PIVOT_X = 0.089


def lenses(lod: int) -> list[Piece]:
    """Two round brass rims with a glinting edge (the glass shows the eyes behind it), a bridge, and arms to the
    hinge rivets at the temples. Built over the eyes, then turned up by LENS_UP onto the cap's brim."""
    parts: list[Piece] = []
    seg = 14 if lod == 0 else 10
    face_on = Matrix.Rotation(math.pi / 2, 3, 'X')
    for s in (1, -1):
        c = Vector((EYE_X * s, LENS_Y, EYE_Z))
        parts.append(mesh.torus('lens_rim', c, LENS_R, 0.0028, BRASS, segs=seg, tube_segs=4, rot=face_on, weights='lenses'))
        if lod == 0:
            parts.append(mesh.torus('lens_glint', c + Vector((0, -0.0005, 0)), LENS_R - 0.0032, 0.0011, 0, segs=12, tube_segs=3,
                                    rot=face_on, mat=MAT_EYES, weights='lenses'))
        outer = c + Vector((LENS_R * s, 0, 0.002))
        pivot = Vector((PIVOT_X * s, HINGE.y, HINGE.z))
        parts.append(mesh.loft('lens_arm', [outer, outer + Vector((0.012 * s, 0.01, 0.003)), pivot], [0.0021, 0.0021, 0.0021],
                               BRASS, segs=4, weights='lenses'))
        parts.append(mesh.ellipsoid('lens_rivet', pivot, (0.0045, 0.0045, 0.0045), BRASS_DARK, segs=6, rings=4, weights='lenses'))
    bridge = [Vector((EYE_X - LENS_R, LENS_Y, EYE_Z + 0.004)), Vector((0, LENS_Y - 0.002, EYE_Z + 0.011)),
              Vector((-(EYE_X - LENS_R), LENS_Y, EYE_Z + 0.004))]
    parts.append(mesh.loft('lens_bridge', bridge, [0.0022, 0.0022, 0.0022], BRASS, segs=4, weights='lenses'))
    for p in parts:
        p.verts = _rot_about(p.verts, HINGE, Vector((1, 0, 0)), -LENS_UP)
    return parts


# ------------------------------------------------------------------ robe, mantle, sash
ROBE_PROFILE = [
    (1.40, 0.068, 0.062, 0.014), (1.36, 0.118, 0.088, 0.012), (1.30, 0.135, 0.098, 0.01), (1.20, 0.128, 0.102, 0.01), (1.10, 0.122, 0.104, 0.012), (1.00, 0.126, 0.106, 0.012),
    (0.90, 0.142, 0.118, 0.012), (0.78, 0.165, 0.138, 0.014), (0.62, 0.188, 0.156, 0.016), (0.46, 0.206, 0.172, 0.018),
    (0.32, 0.22, 0.186, 0.02),
]


def robe(lod: int) -> list[Piece]:
    segs = 22 if lod == 0 else 14
    p = mesh.lathe('robe', ROBE_PROFILE, ROBE, segs=segs, gap=math.radians(52), gap_below=0.93,
                   weights=[('spine', 1.0), ('chest', 1.0), ('hips', 1.0), ('thigh_L', 0.7), ('thigh_R', 0.7),
                            ('robe_L', 0.9), ('robe_R', 0.9)])
    last = (len(ROBE_PROFILE) - 1) * segs
    for k in range(segs):
        v = p.verts[last + k]
        a = 2 * math.pi * k / segs
        v.z -= 0.06 * (1 - math.cos(a)) * 0.5       # longer at the back
    mesh.with_modifiers(p, [('SOLIDIFY', {'thickness': 0.011, 'offset': -1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                          'use_even_offset': True})])
    return [p]


MANTLE_PROFILE = [
    (1.44, 0.056, 0.052, 0.016), (1.415, 0.066, 0.06, 0.014), (1.39, 0.135, 0.1, 0.012), (1.36, 0.20, 0.13, 0.012), (1.31, 0.236, 0.148, 0.014),
    (1.24, 0.242, 0.158, 0.016), (1.17, 0.244, 0.162, 0.018),
]
MANTLE_GAP = 58.0
MANTLE_DROP = 0.05    # the back of the hem hangs this much lower than the front


def _mantle_pt(a_deg: float, z: float, out: float = 0.0) -> Vector:
    """A point on the mantle's outer surface at azimuth `a_deg` (0 = front, + toward the hero's left) and height z."""
    rows = MANTLE_PROFILE
    for (z0, rx0, ry0, dy0), (z1, rx1, ry1, dy1) in zip(rows, rows[1:]):
        if z1 <= z <= z0:
            t = (z0 - z) / (z0 - z1)
            rx, ry, dy = rx0 + (rx1 - rx0) * t, ry0 + (ry1 - ry0) * t, dy0 + (dy1 - dy0) * t
            break
    else:
        _, rx, ry, dy = rows[-1]
    a = math.radians(a_deg)
    nrm = Vector((math.sin(a) / rx, -math.cos(a) / ry, 0)).normalized()
    return Vector((math.sin(a) * rx, -math.cos(a) * ry + dy, z)) + nrm * (out + 0.006)


MANTLE_W = [('chest', 1.0), ('spine', 0.6), ('clavicle_L', 0.8), ('clavicle_R', 0.8), ('upperarm_L', 0.75), ('upperarm_R', 0.75)]
# Stars on the mantle (azimuth, height, size): three aligned on the back (the trait's stars), the rest scattered.
MANTLE_STARS = ((156, 1.205, 1.0), (180, 1.255, 1.15), (204, 1.305, 1.0),
                (128, 1.32, 0.7), (232, 1.21, 0.7), (100, 1.35, 0.6), (260, 1.35, 0.6), (40, 1.30, 0.65), (322, 1.26, 0.65),
                (60, 1.21, 0.55), (300, 1.20, 0.55))
MANTLE_LINES = ((0, 1), (1, 2), (2, 4), (0, 3), (3, 5), (7, 9), (8, 10))


def mantle(lod: int) -> list[Piece]:
    segs = 26 if lod == 0 else 16
    p = mesh.lathe('mantle', MANTLE_PROFILE, MANTLE, segs=segs, gap=math.radians(MANTLE_GAP), gap_below=1.37, center=(0, 0, 0),
                   weights=MANTLE_W)
    last = (len(MANTLE_PROFILE) - 1) * segs
    for k in range(segs):
        v = p.verts[last + k]
        a = 2 * math.pi * k / segs
        v.z -= MANTLE_DROP * (1 - math.cos(a)) * 0.5
    mesh.with_modifiers(p, [('SOLIDIFY', {'thickness': 0.008, 'offset': -1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                          'use_even_offset': True})])
    out = [p]
    stars = MANTLE_STARS if lod == 0 else MANTLE_STARS[:3]
    for a, z, size in stars:
        r = 0.0085 * size
        out.append(mesh.ellipsoid('mantle_star', _mantle_pt(a, z, 0.0), (r, r, r * 1.3), 0, segs=4, rings=2,
                                  mat=MAT_ACCENT, weights=MANTLE_W, smooth=False))
    if lod == 0:
        for i, j in MANTLE_LINES:
            (a0, z0, _), (a1, z1, _) = MANTLE_STARS[i], MANTLE_STARS[j]
            pts = [_mantle_pt(a0 + (a1 - a0) * t, z0 + (z1 - z0) * t, -0.002) for t in (0.0, 0.25, 0.5, 0.75, 1.0)]
            out.append(mesh.loft('star_line', pts, [0.0016] * 5, STARLINE, segs=3, caps=False, weights=MANTLE_W))
        # Brass clasp closing the mantle at the throat.
        out.append(mesh.ellipsoid('clasp', _mantle_pt(0, 1.40, 0.004), (0.012, 0.006, 0.012), BRASS, segs=8, rings=5,
                                  weights=MANTLE_W))
    return out


def sash(lod: int) -> list[Piece]:
    hb = [('hips', 1.0), ('spine', 1.0)]
    out = [mesh.torus('sash', (0, 0.012, 0.945), (0.132, 0.112), 0.014, MANTLE, segs=22 if lod == 0 else 14, tube_segs=5,
                      weights=hb)]
    out.append(mesh.box('sash_clasp', (0, -0.112, 0.945), (0.03, 0.01, 0.03), BRASS, rot=Matrix.Rotation(math.pi / 4, 3, 'Y'),
                        weights='hips'))
    if lod == 0:
        # The sash's knot ends, hanging on the left hip.
        for dx, length in ((0.0, 0.17), (0.018, 0.14)):
            top = Vector((0.11 + dx, -0.05, 0.94))
            out.append(mesh.loft('sash_end', [top, top + Vector((0.008, -0.004, -length * 0.5)), top + Vector((0.01, 0.0, -length))],
                                 [(0.012, 0.004), (0.013, 0.004), (0.011, 0.0035)], MANTLE, segs=6, hint=(0, 1, 0),
                                 weights=[('hips', 1.0), ('thigh_L', 0.6)]))
    return out


def cuffs(lod: int) -> list[Piece]:
    """The sleeves' rolled cuffs just above the elbows (the lining shows)."""
    out: list[Piece] = []
    for s in 'LR':
        d, _ = _arm(s)
        sh, el = J['shoulder_' + s], J['elbow_' + s]
        rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix()
        out.append(mesh.torus('cuff', sh.lerp(el, 0.93), 0.043, 0.012, ROBE_IN, segs=10 if lod == 0 else 8, tube_segs=4,
                              rot=rot, weights=[('upperarm_' + s, 1.0), ('forearm_' + s, 0.5)]))
    return out


def shoes(lod: int) -> list[Piece]:
    out: list[Piece] = []
    for X in 'LR':
        ankle = J['ankle_' + X]
        out.append(mesh.torus('shoe_cuff', ankle + Vector((0, 0.004, 0.045)), 0.04, 0.007, BOOT, segs=10 if lod == 0 else 7, tube_segs=4,
                              weights='shin_' + X))
    return out


# ------------------------------------------------------------------ the book
def _book_half(s: int) -> tuple[Vector, Vector]:
    """Outward in-plane direction and page normal of half `s` (+1 the cover's half, -1 the book's)."""
    t = math.radians(BOOK_TILT)
    u = _EL * (s * math.cos(t)) + _NL * math.sin(t)
    w = _NL * math.cos(t) - _EL * (s * math.sin(t))
    return u, w


PAGE_STARS = {-1: ((0.035, -0.055), (0.07, -0.005), (0.105, 0.045)), 1: ((0.04, 0.05), (0.08, 0.02), (0.06, -0.035), (0.11, -0.06))}


def book(lod: int) -> list[Piece]:
    out: list[Piece] = []
    for s in (1, -1):
        bone = 'book_cover' if s > 0 else 'book'
        u, w = _book_half(s)
        R = Matrix((u, _DL, w)).transposed()
        out.append(mesh.box('book_board', BOOK_C + u * 0.074 + w * 0.002, (BOOK_HALF, BOOK_LEN, 0.004), INK, rot=R, weights=bone))
        out.append(mesh.box('book_pages', BOOK_C + u * 0.07 + w * 0.0135, (BOOK_HALF - 0.012, BOOK_LEN - 0.014, 0.019), PAPER, rot=R,
                            weights=bone))
        if lod == 0:
            for dd in (-1, 1):
                out.append(mesh.box('book_corner', BOOK_C + u * (BOOK_HALF - 0.003) + _DL * (dd * (BOOK_LEN * 0.5 - 0.006)) + w * 0.002,
                                    (0.014, 0.014, 0.007), BRASS, rot=R, weights=bone))
            top = BOOK_C + w * 0.0235
            pts = [top + u * a + _DL * b for a, b in PAGE_STARS[s]]
            for q in pts:
                out.append(mesh.ellipsoid('page_star', q, (0.0046, 0.0046, 0.0046), 0, segs=4, rings=2, mat=MAT_ACCENT, weights=bone,
                                          smooth=False))
            out.append(mesh.loft('page_line', pts, [0.0011] * len(pts), STARLINE, segs=4, caps=False, weights=bone))
    out.append(mesh.loft('book_spine', [BOOK_A - _DL * 0.002, BOOK_B + _DL * 0.002], [0.011, 0.011], INK, segs=8 if lod == 0 else 5,
                         hint=tuple(_NL), weights='book'))
    return out


# ------------------------------------------------------------------ the armillary sphere
def sphere(lod: int) -> list[Piece]:
    c = SPHERE_C
    seg = 24 if lod == 0 else 16
    tube = 4
    out = [
        mesh.loft('sphere_axis', [c - Vector((0, 0, 0.175)), c + Vector((0, 0, 0.19))], [0.0042, 0.0042], BRASS_DARK, segs=6,
                  weights='sphere_01'),
        mesh.ellipsoid('sphere_finial', c + Vector((0, 0, 0.199)), (0.011, 0.011, 0.015), BRASS, segs=8, rings=5, weights='sphere_01'),
        mesh.ellipsoid('sphere_foot', c - Vector((0, 0, 0.181)), (0.009, 0.009, 0.009), BRASS, segs=8, rings=4, weights='sphere_01'),
        mesh.torus('sphere_horizon', c, 0.168, 0.0062, BRASS_DARK, segs=seg, tube_segs=tube, weights='sphere_01'),
        mesh.ellipsoid('sphere_core', c, (0.03, 0.03, 0.036), 0, segs=4, rings=2, mat=MAT_ACCENT, weights='sphere_02', smooth=False),
    ]
    for ang in (0.0, 90.0):
        rot = Matrix.Rotation(math.radians(ang), 3, 'Z') @ Matrix.Rotation(math.pi / 2, 3, 'X')
        out.append(mesh.torus('sphere_meridian', c, 0.15, 0.0056, BRASS, segs=seg - 4 if lod == 0 else seg, tube_segs=tube, rot=rot, weights='sphere_02'))
    tilt = Matrix.Rotation(math.radians(28), 3, 'X')
    out.append(mesh.torus('sphere_ecliptic', c, 0.108, 0.0048, BRASS, segs=seg - 4, tube_segs=tube, rot=tilt, weights='sphere_03'))
    beads = (40.0, 160.0, 280.0) if lod == 0 else (40.0,)
    for a in beads:
        q = c + tilt @ Vector((math.cos(math.radians(a)) * 0.108, math.sin(math.radians(a)) * 0.108, 0))
        out.append(mesh.ellipsoid('sphere_star', q, (0.0105, 0.0105, 0.0105), 0, segs=4, rings=2, mat=MAT_ACCENT, weights='sphere_03',
                                  smooth=False))
    return out


# ------------------------------------------------------------------ assembly
def pieces(lod: int) -> list[Piece]:
    out: list[Piece] = [body(lod), head(lod)]
    out += ears(lod)
    out += eyes(lod)
    if lod == 0:
        out += lids() + brows() + [mouth(), nose()]
    out += hair(lod)
    out += cap(lod)
    out += lenses(lod)
    out += robe(lod)
    out += mantle(lod)
    out += sash(lod)
    out += cuffs(lod)
    out += shoes(lod)
    out += book(lod)
    out += sphere(lod)
    return out


EXPRESSIONS = ('expr_determined', 'expr_hurt', 'expr_joy', 'expr_defeat', 'expr_surprise', 'blink', 'blink_half')


# ------------------------------------------------------------------ posing helpers that need the built rig
def _rig_ob():
    for ob in bpy.data.objects:
        if ob.type == 'ARMATURE':
            return ob
    raise RuntimeError('orin: the rig must exist before the clips are written')


def _apply(rig_ob, p: dict) -> None:
    for pb in rig_ob.pose.bones:
        x, y, z = p.get(pb.name, (0.0, 0.0, 0.0))
        pb.rotation_euler = (math.radians(x), math.radians(y), math.radians(z))
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    rig_ob.pose.bones['hips'].location = p.get(anim.HIPS_LOC, (0.0, 0.0, 0.0))
    bpy.context.view_layer.update()


def _frame(rig_ob, name: str) -> Matrix:
    """Armature-space matrix of bone `name` before its own pose (its parent's pose applied)."""
    b = rig_ob.data.bones[name]
    if b.parent is None:
        return b.matrix_local.copy()
    return rig_ob.pose.bones[b.parent.name].matrix @ b.parent.matrix_local.inverted() @ b.matrix_local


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


def orient(p: dict, bone: str, y_dir, z_dir) -> dict:
    """The rotation that gives `bone` (rig space) the axes Y = `y_dir`, Z = `z_dir` in pose `p`."""
    rig_ob = _rig_ob()
    _apply(rig_ob, p)
    F = _frame(rig_ob, bone)
    _apply(rig_ob, {})
    local = F.to_3x3().normalized().inverted() @ _frame3(y_dir, z_dir)
    return {bone: _deg(local, _eu(p.get(bone, (0.0, 0.0, 0.0))))}


def carried(p: dict, bone: str, rest_point: Vector) -> Vector:
    """Where a rest-pose point carried rigidly by `bone` is in pose `p`."""
    rig_ob = _rig_ob()
    _apply(rig_ob, p)
    pb = rig_ob.pose.bones[bone]
    out = pb.matrix @ rig_ob.data.bones[bone].matrix_local.inverted() @ Vector(rest_point)
    _apply(rig_ob, {})
    return out


def place_hand(p: dict, s: str, point: Vector, target, hand_dir, palm, pole, twist_share: float = 0.6) -> dict:
    """Arm rotations that put `point` (a rest-pose point carried by hand `s`) on `target` with the hand's axis along
    `hand_dir` and its palm facing `palm` (rig space), the elbow toward `pole`. The elbow bends about the upper arm's
    X axis only; part of the wrist's twist goes to the forearm (pronation), the rest stays in the hand."""
    rig_ob = _rig_ob()
    M = _frame3(hand_dir, palm)
    hb = rig_ob.data.bones['hand_' + s]
    off = hb.matrix_local.inverted() @ Vector(point)
    W = Vector(target) - M @ off
    _apply(rig_ob, p)
    F = _frame(rig_ob, 'upperarm_' + s)
    S = F.translation.copy()
    l1, l2 = PROPORTIONS.upperarm, PROPORTIONS.forearm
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
    ua = _deg(F.to_3x3().normalized().inverted() @ R)
    bend = math.degrees(yu.angle(f))
    out = {'upperarm_' + s: ua, 'forearm_' + s: (bend, 0.0, 0.0)}

    def hand_local(arm: dict) -> Matrix:
        _apply(rig_ob, pose(p, arm))
        return _frame(rig_ob, 'hand_' + s).to_3x3().normalized().inverted() @ M

    q = hand_local(out).to_quaternion()
    tw = 2 * math.atan2(q.y, q.w)
    tw = (tw + math.pi) % (2 * math.pi) - math.pi
    fq = Quaternion((1, 0, 0), math.radians(bend)) @ Quaternion((0, 1, 0), tw * twist_share)
    out['forearm_' + s] = _deg(fq.to_matrix())
    out['hand_' + s] = _deg(hand_local(out))
    _apply(rig_ob, {})
    return out


def probe(p: dict) -> dict:
    """Rig-space points of pose `p` (for authoring)."""
    return {
        'book': carried(p, 'book', BOOK_C),
        'tip_r': carried(p, 'hand_R', INDEX_TIP_R),
        'head': carried(p, 'head', HEAD_C),
        'lens_l': carried(p, 'lenses', HINGE + Matrix.Rotation(math.radians(-LENS_UP), 3, 'X') @ (Vector((EYE_X, LENS_Y, EYE_Z)) - HINGE)),
        'sphere': carried(p, 'sphere_01', SPHERE_C),
    }


# ------------------------------------------------------------------ the per-frame pass: the armillary sphere
SPHERE_BONES = ('sphere_01', 'sphere_02', 'sphere_03')
SPHERE_REST_DIR = (SPHERE_C - SPHERE_ROOT).normalized()
SPHERE_FLOOR = 0.19    # metres: the sphere's centre height when it has come to rest on the floor


def _ease_out(u: float) -> float:
    u = min(1.0, max(0.0, u))
    return 1 - (1 - u) ** 2


def _smooth(u: float) -> float:
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


def _sphere_motion(name: str, t: float, length: float) -> tuple[float, float, float, float]:
    """(spin, tumble, tilt, drop) for clip `name` at time t: degrees for the meridians about the polar axis, the inner
    ring about X and the arm's forward tilt, and 0..1 for how far the sphere has sunk to the floor. Loops end on whole
    turns, so they repeat without a seam; the other clips end on whole turns too where the next clip starts at zero."""
    u = t / length
    ph = 2 * math.pi * u
    if name == 'idle':
        return 360 * u, -360 * u, 2.0 * math.sin(2 * ph), 0.0
    if name == 'idle_flourish':
        return 360 * _smooth(u), -360 * u, 2.5 * math.sin(ph), 0.0
    if name == 'run':
        return 7.0 * math.sin(2 * ph), 0.0, -9.0 + 3.0 * math.sin(2 * ph), 0.0
    if name == 'dash':
        return -40.0 * math.sin(math.pi * u), 20.0 * math.sin(math.pi * u), -14.0 * math.sin(math.pi * u), 0.0
    if name == 'death':
        return 300 * _ease_out(u * 1.3), -220 * _ease_out(u * 1.3), 0.0, _smooth((t - 0.5) / 0.55)
    if name == 'entrance':
        return 360 * _ease_out(u), -360 * _ease_out(u), 3.0 * math.sin(ph), 0.0
    if name == 'select':
        return 720 * _smooth(u), -720 * _smooth(u), -4.0 * math.sin(math.pi * u), 0.0
    if name == 'victory':
        return 360 * _ease_out(u * 1.4), 360 * _ease_out(u * 1.4), -3.0 * _smooth(u * 2), 0.0
    if name == 'defeat':
        return 200 * _ease_out(u * 1.2), -160 * _ease_out(u * 1.2), 0.0, _smooth((t - 0.6) / 0.9)
    return 0.0, 0.0, 0.0, 0.0


def _sphere_frame(rig_ob, name: str, t: float, length: float, prev: dict) -> None:
    spin, tumble, tilt, drop = _sphere_motion(name, t, length)
    zc = rig_ob.pose.bones['chest'].matrix.col[2].xyz
    if Vector((zc.x, zc.y)).length < 0.3:
        zc = -rig_ob.pose.bones['chest'].matrix.col[1].xyz   # lying face down: the head's direction instead
    yaw = math.atan2(zc.x, -zc.y)
    Rz = Matrix.Rotation(yaw, 3, 'Z')
    want = Matrix.Rotation(math.radians(tilt), 3, Rz @ Vector((1, 0, 0))) @ (Rz @ SPHERE_REST_DIR)
    if drop > 0:
        F = _frame(rig_ob, 'sphere_01')
        root = F.translation
        dz = max(-1.0, min(1.0, (SPHERE_FLOOR - root.z) / SPHERE_ARM))
        back = Rz @ Vector((0, 1, 0))
        low = back * math.sqrt(1 - dz * dz) + Vector((0, 0, dz))
        want = want.lerp(low, drop).normalized()
    D = (Rz @ SPHERE_REST_DIR).rotation_difference(want).to_matrix() @ Rz @ rig_ob.data.bones['sphere_01'].matrix_local.to_3x3()
    F = _frame(rig_ob, 'sphere_01')
    local = F.to_3x3().normalized().inverted() @ D
    values = {'sphere_01': local.to_euler('XYZ', prev['sphere_01']) if 'sphere_01' in prev else local.to_euler('XYZ'),
              'sphere_02': Euler((0.0, math.radians(spin), 0.0), 'XYZ'),
              'sphere_03': Euler((0.0, math.radians(tumble), 0.0), 'XYZ')}
    frame = round(t * anim.FPS)
    for b, e in values.items():
        pb = rig_ob.pose.bones[b]
        pb.rotation_euler = e
        pb.keyframe_insert('rotation_euler', frame=frame, group=b)
        prev[b] = e.copy()
        bpy.context.view_layer.update()


def post_pass(rig_ob, clip_list: list[tuple[str, float, bool, bool]]) -> dict:
    """Called by the build after the clips are written: keys the sphere's three bones on every frame of each base
    clip from the evaluated pose (the overlays leave the sphere alone)."""
    scene = bpy.context.scene
    report = {}
    for name, length, loop, overlay in clip_list:
        if overlay:
            continue
        act = bpy.data.actions[name]
        n = round(length * anim.FPS)
        rig_ob.animation_data.action = act
        prev: dict = {}
        for f in range(0, n + 1):
            scene.frame_set(f)
            bpy.context.view_layer.update()
            _sphere_frame(rig_ob, name, f / anim.FPS, length, prev)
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
# with -X, +X on a foot lifts the toes). Written in left-side terms; `sym`/`side` mirror the right side. The arms that
# hold the book or trace stars are posed by `place_hand` from where the book or the fingertip should be.
POINT_R = pose(side('fingers_01', 'R', x=72), side('fingers_02', 'R', x=84), side('index_01', 'R', x=-4), side('index_02', 'R', x=2),
               side('thumb_01', 'R', x=30), side('thumb_02', 'R', x=34))
RELAX_R = pose(side('fingers_01', 'R', x=24), side('fingers_02', 'R', x=28), side('index_01', 'R', x=18), side('index_02', 'R', x=20),
               side('thumb_01', 'R', x=8), side('thumb_02', 'R', x=6))
FIST_R = pose(side('fingers_01', 'R', x=70), side('fingers_02', 'R', x=80), side('index_01', 'R', x=66), side('index_02', 'R', x=74),
              side('thumb_01', 'R', x=26), side('thumb_02', 'R', x=30))
BOOK_HAND = pose(side('fingers_01', 'L', x=6), side('fingers_02', 'L', x=8), side('index_01', 'L', x=4), side('index_02', 'L', x=6),
                 side('thumb_01', 'L', x=-4), side('thumb_02', 'L', x=0))
LENSES_DOWN = {'lenses': (LENS_UP, 0.0, 0.0)}
BOOK_SHUT = -2 * (90.0 - BOOK_TILT) + 3.0      # the cover's turn about the spine that lays it on the other half
SOLE_CLEARANCE = 0.004
HIP_TO_ANKLE = J['hip_L'].z - ANKLE_Z

STOOP = {'spine': (10.0, 0.0, 0.0), 'chest': (16.0, 0.0, 0.0), 'neck': (12.0, 0.0, 0.0), 'head': (-24.0, 0.0, 0.0)}
# The signature pose: the open book held out on the left palm, the right forefinger tracing a star in the air.
BOOK_AT, BOOK_DIR, BOOK_UP = (0.115, -0.38, 1.04), (-0.35, -1.0, 0.18), (0.12, 0.3, 1.0)
TRACE_AT, TRACE_DIR, TRACE_PALM = (-0.24, -0.40, 1.40), (-0.2, -0.55, 1.0), (-0.35, -1.0, -0.25)
BOOK_POLE, TRACE_POLE = (1.0, 0.5, -0.6), (-1.0, 0.4, -0.8)


def hang(p: dict, swing: float = 0.0) -> dict:
    """Robe panels that hang plumb whatever the hips do, plus a swing (degrees, + forward)."""
    hx = p.get('hips', (0.0, 0.0, 0.0))[0]
    hz = p.get('hips', (0.0, 0.0, 0.0))[2]
    return pose(p, {'robe_L': (hx + swing * 0.3, 0.0, -hz), 'robe_R': (hx + swing * 0.3, 0.0, -hz)})


def tails(p: dict, l: float, r: float | None = None) -> dict:
    r = l if r is None else r
    out = dict(p)
    for b, a in (('robe_L', l), ('robe_R', r)):
        x, y, z = out.get(b, (0.0, 0.0, 0.0))
        out[b] = (x + a, y, z)
    return out


def _flare(p: dict, deg: float) -> dict:
    """The back panels splay sideways (each away from the body's midline), as a hem settles on the floor."""
    return add(p, {'robe_L': (0.0, 0.0, deg), 'robe_R': (0.0, 0.0, -deg)})


def _book_arm(p: dict, at=BOOK_AT, direction=BOOK_DIR, up=BOOK_UP, pole=BOOK_POLE) -> dict:
    return pose(place_hand(p, 'L', BOOK_C, at, direction, up, pole), BOOK_HAND)


def _trace_arm(p: dict, at=TRACE_AT, direction=TRACE_DIR, palm=TRACE_PALM, pole=TRACE_POLE) -> dict:
    return pose(place_hand(p, 'R', INDEX_TIP_R, at, direction, palm, pole), POINT_R)


def _stance_body() -> dict:
    return pose(STOOP, side('clavicle', 'L', z=-3), side('clavicle', 'R', z=-3), sym('thigh', z=3.0), sym('foot', z=0.0),
                hips(0.0, 0.0, 0.0))


_STANCE: dict = {}


def stance() -> dict:
    if not _STANCE:
        b = _stance_body()
        _STANCE.update(hang(pose(b, _book_arm(b), _trace_arm(b))))
    return dict(_STANCE)


def _weight_shift(d: float) -> dict:
    """Hips `d` metres toward the left (+X) with the thighs counter-rotated so the feet stay planted."""
    a = math.degrees(math.atan2(d, HIP_TO_ANKLE))
    return pose(hips(d, 0.0, 0.0), side('thigh', 'L', z=3.0 - a), side('thigh', 'R', z=3.0 + a))


def _planted(s: str, up: float, fwd: float, ankle_fwd: float, spread: float = 3.0) -> dict:
    return pose(anim.leg_ik(J, s, up, fwd, ankle_fwd, ANKLE_Z + SOLE_CLEARANCE, 0.0, spread=spread), side('toe', s, x=0.0))


def _on_ball(s: str, up: float, fwd: float, ball_fwd: float, pitch: float, spread: float = 3.0) -> dict:
    af, az = anim.ankle_on_ball(J, s, ball_fwd, pitch)
    return pose(anim.leg_ik(J, s, up, fwd, af, az + SOLE_CLEARANCE, pitch, spread=spread), side('toe', s, x=-pitch))


def clip_idle() -> list:
    # Breathes over the book; the right hand comes up and settles the lenses on the brim; a page lifts and falls.
    st = stance()
    b = _stance_body()
    breathe = add(st, {'chest': (-2.0, 0.0, 0.0), 'neck': (1.0, 0.0, 0.0)}, sym('clavicle', z=1.5))
    breathe = pose(breathe, _weight_shift(0.006))
    lens = probe(st)['lens_l']
    reach_at = lens + Vector((-0.045, -0.03, 0.01))
    reach = pose(st, place_hand(b, 'R', INDEX_TIP_R, reach_at, (0.2, -0.3, 1.0), (-0.3, -1.0, 0.1), (-1.0, 0.2, -0.6)), RELAX_R,
                 {'head': (-12.0, -4.0, 0.0)})
    nudge = add(reach, {'lenses': (6.0, 0.0, 0.0), 'head': (-2.0, 0.0, 0.0)})
    flutter = add(st, {'book_cover': (0.0, -16.0, 0.0), 'head': (2.0, 4.0, 0.0)})
    settle = pose(add(st, {'spine': (0.0, 0.0, -1.0)}), _weight_shift(-0.005))
    return [(0.0, st),
            (0.62, hang(breathe)),
            (1.15, hang(reach)),
            (1.38, hang(nudge)),
            (1.6, hang(reach)),
            (2.04, hang(flutter)),
            (2.27, hang(add(flutter, {'book_cover': (0.0, 10.0, 0.0)}))),
            (2.66, hang(settle))]


def clip_idle_flourish() -> list:
    # The lenses drop; the forefinger draws a constellation of four stars in the air, the head following; the
    # lenses go back up.
    b = _stance_body()
    st = stance()
    look = {'head': (-8.0, -6.0, 0.0), 'neck': (0.0, -4.0, 0.0)}
    stars = ((-0.18, -0.46, 1.52), (-0.04, -0.50, 1.60), (0.06, -0.48, 1.48), (-0.10, -0.44, 1.40))
    keys = [(0.0, st), (0.35, hang(pose(add(st, look), LENSES_DOWN)))]
    t = 0.6
    for i, at in enumerate(stars):
        arm = _trace_arm(b, at=at, direction=(at[0] * 0.5, -0.6, 1.0))
        turn = {'head': (-8.0 - 4.0 * i, -6.0 + 6.0 * i, 0.0), 'neck': (0.0, -4.0 + 3.0 * i, 0.0)}
        keys.append((t, hang(pose(st, arm, turn, LENSES_DOWN))))
        t += 0.3
    keys += [(1.95, hang(pose(add(st, look), LENSES_DOWN))), (2.25, st), (2.4, st)]
    return keys


# Run: 0.6 s, two mirrored steps of 9 frames (the shared 6.0 m/s at rate 1, CHARACTER_ANIMATION_GUIDELINES.md §4), with
# a shorter stride for Orin's shorter legs. Stooped low, the book shut and held to the chest.
RUN_STEP = 9 / anim.FPS
RUN_KEYS = (
    (0, -0.055, ('ankle', 0.24, ANKLE_Z + 0.0005, 6.0), (-18.0, -76.0, -18.0)),
    (1, -0.075, ('ankle', 0.05, ANKLE_Z, 0.0), (2.0, -100.0, -14.0)),
    (2, -0.055, ('ball', -0.026, -10.0), (26.0, -110.0, -10.0)),
    (3, -0.028, ('ball', -0.21, -34.0), (46.0, -86.0, -4.0)),
    (6, -0.01, (-24.0, -60.0, -26.0), (44.0, -40.0, 6.0)),
)


def _leg(s: str, up: float, spec: tuple) -> dict:
    if spec[0] == 'ankle':
        _, fwd, z, pitch = spec
        return pose(anim.leg_ik(J, s, up, 0.0, fwd, z + SOLE_CLEARANCE, pitch, spread=2.0), side('toe', s, x=0.0))
    if spec[0] == 'ball':
        _, ball_fwd, pitch = spec
        fwd, z = anim.ankle_on_ball(J, s, ball_fwd, pitch)
        return pose(anim.leg_ik(J, s, up, 0.0, fwd, z + SOLE_CLEARANCE, pitch, spread=2.0), side('toe', s, x=-pitch))
    return pose(side('thigh', s, x=spec[0], z=2.0), side('shin', s, x=spec[1]), side('foot', s, x=spec[2]), side('toe', s, x=0.0))


RUN_BODY = {'spine': (18.0, 0.0, 0.0), 'chest': (8.0, 0.0, 0.0), 'neck': (-6.0, 0.0, 0.0), 'head': (-14.0, 0.0, 0.0)}


def _hug_book(p: dict) -> dict:
    """The book shut and held flat against the chest by the left hand."""
    at = carried(p, 'chest', Vector((0.035, -0.135, 1.12)))
    across = carried(p, 'chest', Vector((-1.0, 0.0, 1.12 + 0.35))) - carried(p, 'chest', Vector((0.0, 0.0, 1.12)))
    into = carried(p, 'chest', Vector((0.0, 1.0, 1.12))) - carried(p, 'chest', Vector((0.0, 0.0, 1.12)))
    return pose(place_hand(p, 'L', BOOK_C, at, across, into, (1.0, 0.2, -0.8)), BOOK_HAND, {'book_cover': (0.0, BOOK_SHUT, 0.0)})


def clip_run() -> list:
    hug = _hug_book(RUN_BODY)
    keys = []
    for step in (0, 1):
        for i, (frame, up, left, right) in enumerate(RUN_KEYS):
            legs = pose(_leg('L', up, left), _leg('R', up, right), hips(0.0, up, 0.0))
            if step:
                legs = anim.mirror_pose(legs)
            r_thigh = legs['thigh_R'][0]
            ra = 8.0 - 0.9 * r_thigh
            arms = pose(side('upperarm', 'R', x=ra, z=-20), side('forearm', 'R', x=64 + 0.25 * ra), side('hand', 'R', x=4), RELAX_R)
            twist = {'chest': (8.0, -0.12 * ra, 0.0)}
            p = hang(pose(RUN_BODY, legs, arms, twist, hug), -14.0 + (6.0 if i % 2 else -4.0))
            p = tails(p, -26.0 - (8.0 if i % 2 else 0.0), -26.0 - (0.0 if i % 2 else 8.0))
            keys.append((step * RUN_STEP + frame / anim.FPS, p))
    return keys


def clip_dash() -> list:
    # A quick skipping hop forward, stooped, the book clutched shut; the sphere lags behind (see `post_pass`).
    lean = {'spine': (22.0, 0.0, 0.0), 'chest': (8.0, 0.0, 0.0), 'neck': (-8.0, 0.0, 0.0), 'head': (-12.0, 0.0, 0.0)}
    hug = _hug_book(lean)
    rf, rz = anim.ankle_on_ball(J, 'R', -0.1, -26.0)
    push = pose(lean, side('thigh', 'L', x=36, z=3), side('shin', 'L', x=-50), side('foot', 'L', x=8),
                anim.leg_ik(J, 'R', -0.05, 0.02, rf, rz + SOLE_CLEARANCE, -26.0, spread=3.0), side('toe', 'R', x=26.0),
                side('upperarm', 'R', x=-24, z=-22), side('forearm', 'R', x=30), RELAX_R, hug, hips(0.0, -0.05, 0.02))
    up, fwd = -0.07, 0.04
    lunge = pose(lean, anim.leg_ik(J, 'L', up, fwd, 0.30, 0.12, 10.0, spread=4.0),
                 anim.leg_ik(J, 'R', up, fwd, -0.34, 0.20, -36.0, spread=4.0), side('toe', 'R', x=0.0),
                 side('upperarm', 'R', x=-34, z=-26), side('forearm', 'R', x=24), RELAX_R, hug, hips(0.0, up, fwd))
    land = pose(lean, anim.leg_ik(J, 'L', -0.06, 0.02, 0.10, ANKLE_Z + SOLE_CLEARANCE, 0.0, spread=3.0),
                side('thigh', 'R', x=-10, z=3), side('shin', 'R', x=-48), side('foot', 'R', x=-18), side('toe', 'R', x=0.0),
                side('upperarm', 'R', x=-8, z=-22), side('forearm', 'R', x=40), RELAX_R, hug, hips(0.0, -0.06, 0.02))
    # The trailing foot comes down on its ball (left alone, the toe swings through the floor on the way to the stance).
    settle = pose(add(lean, {'spine': (-10.0, 0.0, 0.0)}), _planted('L', -0.03, 0.01, 0.06), _on_ball('R', -0.03, 0.01, -0.10, -18.0),
                  side('upperarm', 'R', x=-4, z=-20), side('forearm', 'R', x=36), RELAX_R, hug, hips(0.0, -0.03, 0.01))
    return [(0.0, stance()),
            (1 / anim.FPS, tails(hang(push, -10.0), -16.0)),
            (2 / anim.FPS, tails(hang(lunge, -24.0), -30.0)),
            (6 / anim.FPS, tails(hang(lunge, -18.0), -24.0)),
            (8 / anim.FPS, tails(hang(land, 12.0), -8.0)),
            (9 / anim.FPS, hang(settle, 6.0)),
            (0.32, stance())]


def clip_death() -> list:
    # A gasp, the knees go, and Orin topples onto the right side; the book slides from the hand and lies open on the
    # floor; the sphere slows and sinks to the floor behind (see `post_pass`).
    st = stance()
    gasp = add(st, {'spine': (-8.0, 0.0, 0.0), 'chest': (-8.0, 0.0, 0.0), 'head': (-12.0, 0.0, 0.0)}, sym('upperarm', z=8),
               {'book_cover': (0.0, -20.0, 0.0)})
    up, fwd = -0.30, -0.03
    buckle = pose({'spine': (26.0, 0.0, 6.0), 'chest': (12.0, 0.0, 0.0), 'head': (18.0, 0.0, 0.0)},
                  _planted('L', up, fwd, 0.04, spread=6.0), _planted('R', up, fwd, 0.04, spread=6.0),
                  sym('upperarm', x=12, z=-26), sym('forearm', x=30), RELAX_R, BOOK_HAND, hips(0.0, up, fwd))
    topple = pose({'hips': (8.0, 0.0, 36.0), 'spine': (18.0, 0.0, 2.0), 'chest': (6.0, 0.0, 0.0), 'head': (14.0, 8.0, 4.0)},
                  side('thigh', 'L', x=34, z=4), side('thigh', 'R', x=34, z=-6), sym('shin', x=-62), sym('foot', x=-6),
                  side('upperarm', 'L', x=40, z=-10), side('forearm', 'L', x=20), BOOK_HAND,
                  side('upperarm', 'R', x=40, z=60), side('forearm', 'R', x=20), RELAX_R, hips(-0.03, -0.14, -0.02))
    fall = pose({'hips': (8.0, 0.0, 84.0), 'spine': (10.0, 0.0, 0.0), 'chest': (4.0, 0.0, 0.0), 'head': (10.0, 14.0, 10.0)},
                side('thigh', 'L', x=48, z=4), side('thigh', 'R', x=48, z=-14), sym('shin', x=-70), sym('foot', x=-10),
                side('upperarm', 'L', x=70, z=-20), side('forearm', 'L', x=20), side('hand', 'L', x=10), BOOK_HAND,
                side('upperarm', 'R', x=50, z=118), side('forearm', 'R', x=24), side('hand', 'R', x=-10), RELAX_R,
                hips(-0.05, -0.62, 0.0))
    fall = tails(fall, -10.0)   # lying down, the panels lie along the legs: plumb would push them through the floor
    # The book on the floor ahead of the left hand, open, pages up.
    fall = pose(fall, orient(fall, 'book', (-0.25, -1.0, 0.0), (0.0, 0.0, 1.0)), {'book_cover': (0.0, 0.0, 0.0)})
    rest = add(fall, {'head': (4.0, 0.0, 6.0)})
    return [(0.0, st), (0.14, hang(gasp)), (0.48, hang(buckle, 14.0)), (0.7, hang(topple)), (0.92, fall), (1.2, rest)]


def clip_entrance() -> list:
    # Steps out of the star outline (the outline is the effect's job): two steps in from 0.3 m behind, the book shut
    # against the chest; the book opens on the palm and the right hand rises to trace.
    b = _stance_body()
    hug = _hug_book(b)
    out = pose(add(b, {'spine': (8.0, 0.0, 0.0)}), _planted('L', -0.03, -0.30, -0.11), _on_ball('R', -0.03, -0.30, -0.27, -24.0),
               side('upperarm', 'R', x=-6, z=-18), side('forearm', 'R', x=30), RELAX_R, hug, hips(0.0, -0.03, -0.30))
    step_l = pose(add(b, {'spine': (6.0, 0.0, 0.0)}), _planted('L', -0.02, -0.15, -0.11),
                  side('thigh', 'R', x=24, z=2), side('shin', 'R', x=-66), side('foot', 'R', x=-8), side('toe', 'R', x=0.0),
                  side('upperarm', 'R', x=10, z=-18), side('forearm', 'R', x=34), RELAX_R, hug, hips(0.0, -0.02, -0.15))
    step_r = pose(add(b, {'spine': (4.0, 0.0, 0.0)}), _planted('R', -0.025, -0.04, 0.0), _on_ball('L', -0.025, -0.04, 0.012, -22.0),
                  side('upperarm', 'R', x=4, z=-18), side('forearm', 'R', x=30), RELAX_R, hug, hips(0.0, -0.025, -0.04))
    opening = pose(b, _book_arm(b), {'book_cover': (0.0, BOOK_SHUT * 0.6, 0.0)}, side('upperarm', 'R', x=10, z=-16),
                   side('forearm', 'R', x=50), RELAX_R)
    return [(0.0, hang(out, 20.0)), (0.3, hang(step_l, 12.0)), (0.62, hang(step_r, 4.0)), (0.9, hang(opening)),
            (1.15, stance()), (1.4, stance())]


def clip_select() -> list:
    # The sphere spins up (see `post_pass`); Orin straightens, the lenses drop and the forefinger points out at the
    # viewer, then the lenses go back up.
    b = _stance_body()
    st = stance()
    tall = add(b, {'spine': (-6.0, 0.0, 0.0), 'chest': (-6.0, 0.0, 0.0), 'head': (8.0, 0.0, 0.0)})
    point = pose(tall, _book_arm(tall), _trace_arm(tall, at=(-0.20, -0.50, 1.36), direction=(-0.1, -1.0, 0.25),
                                                   palm=(-0.6, 0.0, -1.0), pole=(-1.0, 0.2, -0.6)))
    return [(0.0, st),
            (0.26, hang(pose(point, LENSES_DOWN, {'lenses': (LENS_UP * 0.8, 0.0, 0.0)}))),
            (0.39, hang(pose(point, LENSES_DOWN))),
            (0.86, hang(pose(add(point, {'head': (-2.0, 0.0, 0.0)}), LENSES_DOWN))),
            (1.07, hang(add(point, {'lenses': (10.0, 0.0, 0.0)}))),
            (1.2, st)]


def clip_victory() -> list:
    # Closes the book with a snap and holds it to the chest; the right hand points up at the three stars aligning
    # overhead (the stars are the effect's job); quiet pride, head up.
    b = _stance_body()
    st = stance()
    close = pose(st, {'book_cover': (0.0, BOOK_SHUT, 0.0)})
    up_body = add(b, {'spine': (-8.0, 0.0, 0.0), 'chest': (-8.0, 0.0, 0.0), 'neck': (-6.0, 0.0, 0.0), 'head': (-10.0, 0.0, 0.0)})
    hug = _hug_book(up_body)
    point = _trace_arm(up_body, at=(-0.27, -0.22, 1.90), direction=(-0.25, -0.25, 1.0), palm=(-0.3, -1.0, 0.0), pole=(-1.0, 0.3, -0.3))
    pride = pose(up_body, hug, point)
    return [(0.0, st), (0.25, hang(close)), (0.55, hang(pose(close, {'head': (4.0, 0.0, 0.0)}))),
            (0.9, hang(pride)), (1.5, hang(add(pride, {'head': (-3.0, 0.0, 0.0)}))), (2.2, hang(pride))]


def clip_defeat() -> list:
    # Dismay: the book slips from the hand and falls open at the feet; Orin sinks to the knees after it, head bowed;
    # the sphere slows and sinks to the floor (see `post_pass`).
    st = stance()
    sag = add(_stance_body(), {'spine': (10.0, 0.0, 0.0), 'head': (14.0, 0.0, 0.0)}, sym('upperarm', z=-6))
    slip = add(st, {'hand_L': (-25.0, 0.0, 0.0), 'book_cover': (0.0, -30.0, 0.0)})
    up, fwd = -0.42, 0.05
    kneel = pose({'spine': (26.0, 0.0, 0.0), 'chest': (10.0, 0.0, 0.0), 'neck': (14.0, 0.0, 0.0), 'head': (22.0, 0.0, 0.0)},
                 _planted('R', up, fwd, 0.40, spread=4.0),
                 side('thigh', 'L', x=4, z=4), side('shin', 'L', x=-118), side('foot', 'L', x=-40), side('toe', 'L', x=40),
                 side('upperarm', 'L', x=34, z=-16), side('forearm', 'L', x=30), BOOK_HAND,
                 side('upperarm', 'R', x=20, z=-20), side('forearm', 'R', x=40), RELAX_R, hips(0.0, up, fwd))
    kneel = pose(kneel, orient(kneel, 'book', (-0.2, -1.0, 0.0), (0.0, 0.0, 1.0)), {'book_cover': (0.0, 0.0, 0.0)})
    lift = over(sag, _planted('L', -0.03, 0.02, 0.0), side('thigh', 'R', x=30, z=4), side('shin', 'R', x=-48),
                side('foot', 'R', x=6), side('toe', 'R', x=0.0), hips(0.0, -0.03, 0.02))
    lift = pose(lift, _book_arm(lift, at=(0.12, -0.34, 0.92), up=(0.6, 0.2, 1.0)))
    step = over(sag, {'spine': (16.0, 0.0, 0.0), 'chest': (4.0, 0.0, 0.0), 'neck': (8.0, 0.0, 0.0), 'head': (14.0, 0.0, 0.0)},
                _planted('R', -0.16, 0.04, 0.36, spread=4.0), _on_ball('L', -0.16, 0.04, -0.14, -34.0, spread=4.0),
                hips(0.0, -0.16, 0.04))
    step = pose(step, side('upperarm', 'L', x=20, z=-18), side('forearm', 'L', x=20), BOOK_HAND, RELAX_R)
    # Kneeling, the hem would sink 0.16 m into the floor: the back panels fan out behind onto the floor instead.
    return [(0.0, st), (0.3, hang(slip)), (0.6, hang(lift, 2.0)), (0.85, tails(hang(step, 6.0), -14.0)),
            (1.15, _flare(tails(hang(kneel, 8.0), -50.0), 16.0)),
            (2.0, _flare(tails(hang(add(kneel, {'head': (6.0, 0.0, 0.0)}), 4.0), -52.0), 18.0))]


# Overlays: deltas from rest that start and end at zero; the game adds them on top of the base clip.
def clip_cast() -> list:
    # The lenses drop to aim; the forefinger jabs out at the target.
    jab = pose(LENSES_DOWN, side('upperarm', 'R', x=34, z=6), side('forearm', 'R', x=-22), side('hand', 'R', x=-10),
               {'chest': (0.0, -8.0, 0.0), 'head': (-4.0, 0.0, 0.0)})
    return [(0.0, {}), (0.05, jab), (0.12, add(jab, side('hand', 'R', x=-4))), (0.3, {})]


def clip_strike() -> list:
    # A swat with the open book: wind across the body, sweep out to the left.
    wind = pose(side('upperarm', 'L', x=20, z=-22), side('forearm', 'L', x=20), {'chest': (0.0, 16.0, 0.0), 'spine': (0.0, 6.0, 0.0)})
    sweep = pose(side('upperarm', 'L', x=10, z=40), side('forearm', 'L', x=-20), {'chest': (0.0, -20.0, 0.0), 'spine': (0.0, -8.0, 0.0)},
                 {'book_cover': (0.0, -12.0, 0.0)})
    return [(0.0, {}), (0.1, wind), (0.19, sweep), (0.34, {})]


def clip_hit() -> list:
    flinch = pose({'spine': (-8.0, 0.0, 0.0), 'chest': (-6.0, 0.0, 0.0), 'head': (-12.0, -14.0, 0.0)}, sym('upperarm', z=8),
                  sym('forearm', x=10), {'sphere_01': (-6.0, 0.0, 0.0), 'book_cover': (0.0, -14.0, 0.0)})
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
