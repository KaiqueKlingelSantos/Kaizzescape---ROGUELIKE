"""Brann, the Repentant Jailer (docs/characters/CHARACTER_ROSTER.md §2.2; Stage 5, CHARACTER_ASSET_PIPELINE.md §13).

Big, older, broad: a square block in a heavy leather jailer's coat with iron pauldrons, a chain crossing the
chest, gauntlets, a ring of broken keys on the belt, a cropped grey beard and an iron half helm whose visor is
raised, so the face shows. A lantern hangs from a yoke that rises over the left shoulder (it swings on two bones),
and the old warden key, almost as long as his leg, is held in the right fist like a cane. Every number here is the
hero's data; the shared tools are in art/blender/kzs/.

Conventions: metres, Z up, the hero faces -Y, left is +X (CHARACTER_ASSET_PIPELINE.md §4).
"""
from __future__ import annotations

import math

import bpy
from mathutils import Matrix, Quaternion, Vector

from kzs import anim, mesh, rig
from kzs.anim import add, hips, over, pose, side, sym
from kzs.mesh import MAT_ACCENT, MAT_EYES, Piece

NAME = 'brann'

# ------------------------------------------------------------------ palette (cell -> sRGB)
# Solidify gives an inner shell the next cell: COAT -> LINING and IRON -> IRON_DARK must stay consecutive.
(SKIN, LIPS, GREY, COAT, LINING, SHIRT, LEATHER, IRON, IRON_DARK, BRASS, TROUSERS, BOOT, SCLERA, MOUTH, GLOVE,
 BEARD) = range(16)
PALETTE = {
    SKIN: 0xa8775a, LIPS: 0x7d4f3f, GREY: 0x7f7b76, COAT: 0x3b3226, LINING: 0x2a211a, SHIRT: 0x4d4337,
    LEATHER: 0x5a4330, IRON: 0x6b6f78, IRON_DARK: 0x40444c, BRASS: 0xa98543, TROUSERS: 0x2f2b27, BOOT: 0x221c17,
    SCLERA: 0xe4ddd0, MOUTH: 0x3a1c1a, GLOVE: 0x2e2620, BEARD: 0x9b968f,
}
# Accent (lantern panes) and eyes come from src/data/characters.ts (accent 0xffc65c); the game rebuilds them.
ACCENT = 0xffc65c

FRONT = Vector((0, -1, 0))
UP = Vector((0, 0, 1))
ANKLE_Z = 0.10

# The lantern hangs from the yoke's hook on two bones (hanger, body); the coat's back panels swing on one bone each;
# the key is its own bone under the right hand, so a clip can plant it, carry it or turn it.
HOOK = Vector((0.33, -0.06, 2.11))
LANTERN_C = Vector((0.33, -0.06, 1.935))
PROPORTIONS = rig.Proportions(
    hips_z=1.0, spine_z=1.11, chest_z=1.31, neck_z=1.56, head_z=1.66, head_top=1.95,
    clavicle_x=0.045, shoulder=(0.235, 1.52), arm_down_deg=44.0, upperarm=0.31, forearm=0.28, palm=0.11,
    finger=(0.055, 0.05), hip=(0.115, 0.94), knee_z=0.53, ankle_z=ANKLE_Z, foot=(0.15, 0.04), toe=0.08,
    socket_back=(0.0, 0.21, 1.40), socket_head_up=0.08, socket_hip=(-0.25, 0.0, 0.98),
    extras=[
        ('lantern_01', tuple(HOOK), (HOOK.x, HOOK.y, 2.03), 'chest', (0, -1, 0)),
        ('lantern_02', (HOOK.x, HOOK.y, 2.03), (HOOK.x, HOOK.y, 1.84), 'lantern_01', (0, -1, 0)),
        ('coat_tail_L', (0.1, 0.17, 0.97), (0.13, 0.24, 0.52), 'hips', (0, -1, 0)),
        ('coat_tail_R', (-0.1, 0.17, 0.97), (-0.13, 0.24, 0.52), 'hips', (0, -1, 0)),
    ],
)
J = rig.joints(PROPORTIONS)


def _grip_r() -> Vector:
    d = Vector((-J.arm_dir.x, J.arm_dir.y, J.arm_dir.z))
    n = Vector((-J.palm_normal.x, J.palm_normal.y, J.palm_normal.z))
    return J['wrist_R'] + d * (PROPORTIONS.palm * 0.55) + n * 0.035


# The key runs through the fist along the grip's hole axis: the bow ahead of the thumb (-Y in the rest pose), the
# shaft out past the little finger (+Y). KEY_LEN is from the grip to the shaft's end.
KEY_LEN = 0.80
GRIP_R = _grip_r()
PROPORTIONS.extras.append(('key', tuple(GRIP_R), tuple(GRIP_R + Vector((0, KEY_LEN, 0))), 'hand_R', (0, 0, 1)))
J = rig.joints(PROPORTIONS)

# Head shape (shared by the head, the face pieces, the beard and the helm).
HEAD_C = Vector((0, -0.004, 1.795))
HEAD_R = Vector((0.112, 0.124, 0.142))
EYE_X, EYE_Z = 0.045, 1.802
EYE_R = 0.0205
BROW_Z = EYE_Z + 0.027


def head_front_y(x: float, z: float) -> float:
    """y of the head ellipsoid's front surface at (x, z) (before sculpting)."""
    k = 1 - (x / HEAD_R.x) ** 2 - ((z - HEAD_C.z) / HEAD_R.z) ** 2
    return HEAD_C.y - HEAD_R.y * math.sqrt(max(k, 0.0))


# ------------------------------------------------------------------ body (Skin modifier)
# Heel node drop below the ankle per LOD: each Skin subdivision level rounds the hull differently, so each is
# measured to put the heel's lowest point a few millimetres above the floor (the rest sole is flat).
HEEL_DROP = (-0.100, -0.080)
ANKLE_LIFT = (0.004, 0.0)     # the ankle node, raised so the hull under the ankle does not sag below the sole
BODY_BONES = [b for b in rig.SHARED_BONES if b != 'root']


def mesh_seg(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-12)))
    return (a + ab * t - p).length


def body(lod: int) -> Piece:
    d, n, f = J.arm_dir, J.palm_normal, FRONT
    nodes: list[tuple] = []
    edges: list[tuple] = []

    def node(p, r) -> int:
        nodes.append((Vector(p), r if isinstance(r, tuple) else (r, r)))
        return len(nodes) - 1

    def link(a, b):
        edges.append((a, b))

    pelvis = node(J['pelvis'] + Vector((0, 0, -0.01)), (0.165, 0.125))
    spine = node(Vector((0, 0.005, 1.13)), (0.158, 0.118))
    chest = node(Vector((0, 0.0, 1.33)), (0.195, 0.13))
    upper = node(Vector((0, 0.008, 1.49)), (0.15, 0.1))
    neck = node(Vector((0, 0.012, 1.60)), 0.062)
    neck_top = node(Vector((0, 0.016, 1.70)), 0.055)
    for a, b in ((pelvis, spine), (spine, chest), (chest, upper), (upper, neck), (neck, neck_top)):
        link(a, b)
    for s in (1, -1):
        X = 'L' if s > 0 else 'R'
        ds = Vector((d.x * s, d.y, d.z))
        ns = Vector((n.x * s, n.y, n.z))
        sh = node(J['shoulder_' + X], 0.085)
        link(upper, sh)
        el = node(J['elbow_' + X], 0.066)
        link(sh, el)
        wr = node(J['wrist_' + X], 0.046)
        link(el, wr)
        palm = node(J['wrist_' + X] + ds * 0.055, 0.044)
        link(wr, palm)
        kn = node(J['knuckle_' + X], 0.04)
        link(palm, kn)
        # Thick fingers: index at the front, then middle, ring, little; slightly curled toward the palm.
        for off, length in ((0.025, 0.105), (0.0, 0.112), (-0.021, 0.104), (-0.039, 0.086)):
            base = J['knuckle_' + X] + f * off
            mid = base + ds * (length * 0.52) + ns * 0.004
            tip = base + ds * length + ns * 0.013
            b0 = node(base, 0.0135)
            b1 = node(mid, 0.0125)
            b2 = node(tip, 0.011)
            link(kn, b0)
            link(b0, b1)
            link(b1, b2)
        tb = J['wrist_' + X] + ds * 0.025 + f * 0.022 + ns * 0.012
        tdir = (ds * 0.55 + f * 0.7 + ns * 0.3).normalized()
        t0 = node(tb, 0.017)
        t1 = node(tb + tdir * 0.048, 0.015)
        t2 = node(tb + tdir * 0.09, 0.012)
        link(palm, t0)
        link(t0, t1)
        link(t1, t2)
        hip = node(J['hip_' + X], 0.105)
        link(pelvis, hip)
        knee = node(J['knee_' + X], 0.074)
        link(hip, knee)
        calf = node(J['knee_' + X].lerp(J['ankle_' + X], 0.35) + Vector((0, 0.014, 0)), 0.075)
        link(knee, calf)
        ankle = node(J['ankle_' + X] + Vector((0, 0, ANKLE_LIFT[lod])), 0.053)
        link(calf, ankle)
        heel = node(J['ankle_' + X] + Vector((0, 0.05, HEEL_DROP[lod])), 0.05)
        link(ankle, heel)
        ball = node(J['ball_' + X] + Vector((0, 0, 0.004)), (0.068, 0.044))
        link(ankle, ball)
        toe = node(J['toe_' + X] + Vector((0, 0, 0.016)), 0.048)
        link(ball, toe)

    regions = [
        (J['neck'], J['head_top'], SKIN),
        (J['pelvis'], J['neck'], SHIRT),
    ]
    for X in 'LR':
        regions += [
            (J['shoulder_' + X], J['elbow_' + X], COAT),
            (J['elbow_' + X], J['wrist_' + X], COAT),
            (J['wrist_' + X], J['knuckle_' + X] + (J['knuckle_' + X] - J['wrist_' + X]), GLOVE),
            (J['hip_' + X], J['knee_' + X], TROUSERS),
            (J['knee_' + X], J['ankle_' + X], TROUSERS),
            (J['ankle_' + X], J['toe_' + X], BOOT),
        ]

    def region(c: Vector) -> int:
        if c.z < 0.36:
            return BOOT
        best = min(regions, key=lambda r: mesh_seg(c, r[0], r[1]))
        if best[2] == SKIN and c.z < 1.59:
            return SHIRT   # the shirt's collar closes round the base of the neck
        return best[2]

    return mesh.skin('body', nodes, edges, levels=1 if lod == 0 else 0, region=region,
                     weights=[(b, 1.0) for b in BODY_BONES], adjacent=True)


# ------------------------------------------------------------------ head and face
def sculpt_head(v: Vector) -> Vector:
    """The head's shape on top of its ellipsoid: a broad, square jaw, a heavy brow, a flat weathered face."""
    rel = v - HEAD_C
    jaw_top = HEAD_C.z - 0.028
    if v.z < jaw_top:
        k = min(1.0, (jaw_top - v.z) / 0.115)
        v.x *= 1 - 0.24 * k ** 1.25
        if v.y < HEAD_C.y:
            v.y -= 0.014 * k
    if rel.y > 0 and v.z > HEAD_C.z - 0.02:
        v.y += 0.016 * (rel.y / HEAD_R.y)
    if v.y < -0.075:
        v.y += 0.013 * ((-0.075 - v.y) / 0.05)
    if v.y < -0.06 and abs(v.x) < 0.09:
        dz = v.z - BROW_Z
        if abs(dz) < 0.018:
            v.y -= 0.008 * (1 - abs(dz) / 0.018) * (1 - (abs(v.x) / 0.09) ** 2)
    for s in (1, -1):
        e = Vector((EYE_X * s, -0.105, EYE_Z))
        dd = (v - e).length
        if dd < 0.042 and v.y < -0.06:
            v.y += 0.011 * (1 - dd / 0.042)
    return v


def face_y(x: float, z: float) -> float:
    """y of the sculpted face surface at (x, z)."""
    return sculpt_head(Vector((x, head_front_y(x, z), z))).y


EYE_Y = face_y(EYE_X, EYE_Z) + 0.007


def head(lod: int) -> Piece:
    segs, rings = (20, 14) if lod == 0 else (12, 9)
    p = mesh.ellipsoid('head', HEAD_C, HEAD_R, SKIN, segs=segs, rings=rings, weights='head')
    return mesh.bend(p, sculpt_head)


def ears(lod: int) -> list[Piece]:
    out = []
    for s in (1, -1):
        out.append(mesh.ellipsoid('ear', (0.109 * s, 0.012, 1.792), (0.013, 0.022, 0.03), SKIN, segs=7 if lod == 0 else 5,
                                  rings=5 if lod == 0 else 4, weights='head'))
    return out


def hair(lod: int) -> list[Piece]:
    """Cropped grey hair showing under the helm at the back and sides, down to the sideburns."""
    segs, rings = (20, 12) if lod == 0 else (12, 8)
    cap = mesh.ellipsoid('hair', HEAD_C, HEAD_R + Vector((0.005, 0.005, 0.005)), GREY, segs=segs, rings=rings, weights='head')
    mesh.bend(cap, sculpt_head)

    def keep(c: Vector) -> bool:
        if c.z > 1.85 or c.y < -0.03:   # the sideburns in front of the ears belong to the beard
            return False
        return c.z > 1.70

    return [mesh.subset(cap, keep)]


def eyes(lod: int) -> list[Piece]:
    out: list[Piece] = []
    for s in (1, -1):
        e = Vector((EYE_X * s, EYE_Y, EYE_Z))
        if lod == 0:
            out.append(mesh.ellipsoid('sclera', e, (EYE_R, EYE_R, EYE_R), SCLERA, segs=12, rings=8, weights='head'))
            out.append(mesh.ellipsoid('iris', e + Vector((0, -0.0168, 0)), (0.0122, 0.0048, 0.0132), 0, segs=12, rings=6,
                                      mat=MAT_EYES, weights='head'))
            out.append(mesh.ellipsoid('pupil', e + Vector((0, -0.0200, 0.0005)), (0.005, 0.0022, 0.0058), MOUTH, segs=8, rings=4,
                                      weights='head'))
        else:
            out.append(mesh.ellipsoid('iris', e + Vector((0, -0.012, 0)), (0.016, 0.01, 0.016), 0, segs=8, rings=5,
                                      mat=MAT_EYES, weights='head'))
    return out


def _rot_about(points: list[Vector], center: Vector, axis: Vector, deg: float) -> list[Vector]:
    m = Matrix.Rotation(math.radians(deg), 3, axis)
    return [center + m @ (v - center) for v in points]


# Lid angles (degrees about the eye's X axis; + closes the upper lid, + opens the lower lid). Brann's lids rest a
# little lower than Kaizz's (a steady, tired look) but leave the iris clear: the stoic face must not read as asleep.
UPPER_REST, LOWER_REST = -10.0, 36.0
LID_KEYS = {
    'blink': (62.0, 0.0),
    'blink_half': (31.0, 0.0),
    'expr_determined': (12.0, -12.0),   # stoic: narrowed
    'expr_hurt': (30.0, -18.0),         # strained
    'expr_joy': (14.0, -20.0),          # grim smile: the cheeks push the lower lids up
    'expr_defeat': (34.0, 2.0),         # shame: eyes down
    'expr_surprise': (-16.0, 8.0),
}


def lids() -> list[Piece]:
    out: list[Piece] = []
    for s in (1, -1):
        e = Vector((EYE_X * s, EYE_Y, EYE_Z))
        for upper in (True, False):
            sphere = mesh.ellipsoid('lid', e, (EYE_R + 0.004,) * 3, SKIN, segs=12, rings=8, weights='head')
            keep = [f for f in sphere.faces if all(((sphere.verts[i].z - e.z) > -0.003) if upper else ((sphere.verts[i].z - e.z) < 0.003)
                                                   for i in f)]
            used = sorted({i for f in keep for i in f})
            remap = {o: k for k, o in enumerate(used)}
            verts = [sphere.verts[i] for i in used]
            faces = [tuple(remap[i] for i in f) for f in keep]
            cells = [SKIN] * len(faces)
            rl = EYE_R + 0.0048
            arc = [e + Vector((math.sin(math.radians(a)) * rl, -math.cos(math.radians(a)) * rl, 0.0))
                   for a in range(-78, 79, 13)]
            tk = 0.0019 if upper else 0.001
            lash = mesh.loft('lash', arc, [(tk * 0.6, tk * 0.5)] + [(tk, tk * 0.8)] * (len(arc) - 2) + [(tk * 0.6, tk * 0.5)],
                             MOUTH, segs=5, hint=(0, 0, 1))
            off = len(verts)
            verts += lash.verts
            faces += [tuple(i + off for i in f) for f in lash.faces]
            cells += [MOUTH] * len(lash.faces)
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
    'expr_determined': (-0.008, 0.001, 0.0),
    'expr_hurt': (0.008, -0.004, 0.0),
    'expr_joy': (0.002, 0.003, 0.002),
    'expr_defeat': (0.009, -0.007, 0.0),
    'expr_surprise': (0.011, 0.009, 0.004),
}


def brows() -> list[Piece]:
    """Heavy grey brows on the brow ridge."""
    out: list[Piece] = []
    for s in (1, -1):
        xs = [0.016, 0.046, 0.074]
        pts = [Vector((x * s, face_y(x, BROW_Z) - 0.003 + (0.005 if i == 2 else 0), BROW_Z + (0.004 if i == 1 else 0)))
               for i, x in enumerate(xs)]
        p = mesh.loft('brow', pts, [(0.0055, 0.0072), (0.0055, 0.007), (0.004, 0.0045)], GREY, segs=6, weights='head')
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


MOUTH_C = Vector((0, 0.0, 1.727))
MOUTH_W = 0.023


def mouth() -> Piece:
    c = Vector((0, face_y(0, MOUTH_C.z) + 0.0022, MOUTH_C.z))
    p = mesh.ellipsoid('mouth', c, (MOUTH_W, 0.005, 0.0032), MOUTH, segs=14, rings=6, weights='head')

    def follow(v: Vector) -> Vector:
        v.y += 0.0046 * (v.x / MOUTH_W) ** 2
        return v

    mesh.bend(p, follow)
    base = [v.copy() for v in p.verts]

    def shaped(fn) -> list[Vector]:
        return [fn(v.copy(), v.x / MOUTH_W) for v in base]

    def joy(v, u):          # a grim, lopsided smile: the left corner rises more than the right
        v.x *= 1.06
        lift = 0.008 * u * u * (1.25 if u > 0 else 0.6)
        v.z = c.z + (v.z - c.z) * 1.15 + lift - 0.0015
        return v

    def defeat(v, u):       # shame: the mouth sags and narrows
        v.x *= 0.94
        v.z = c.z + (v.z - c.z) * 0.85 - 0.0065 * u * u + 0.0015
        return v

    def surprise(v, u):
        v.x *= 0.64
        v.z = c.z + (v.z - c.z) * 3.0 - 0.002
        return v

    def hurt(v, u):         # strained: teeth-gritted, wide and flat
        v.x *= 1.14
        v.z = c.z + (v.z - c.z) * 1.6 - 0.004 * u * u + 0.002 * u
        return v

    def determined(v, u):   # stoic: a hard line
        v.x *= 1.04
        v.z = c.z + (v.z - c.z) * 0.5 - 0.002 * u * u
        return v

    p.keys = {'expr_joy': shaped(joy), 'expr_defeat': shaped(defeat), 'expr_surprise': shaped(surprise),
              'expr_hurt': shaped(hurt), 'expr_determined': shaped(determined)}
    return p


def nose() -> Piece:
    """A broad, once-broken nose: a wide bridge with a slight bend, a heavy tip."""
    zs = (1.818, 1.796, 1.772, 1.759, 1.756)
    ys = (0.004, -0.004, -0.013, -0.011, 0.002)
    xs = (0.0, 0.0015, 0.0, 0.0, 0.0)
    pts = [Vector((x, face_y(x, z) + y, z)) for x, y, z in zip(xs, ys, zs)]
    radii = [(0.0065, 0.005), (0.0085, 0.0065), (0.0135, 0.0095), (0.0125, 0.0075), (0.0065, 0.004)]
    return mesh.loft('nose', pts, radii, SKIN, segs=10, hint=(0, 1, 0), weights='head')


BEARD_KEYS = {'expr_surprise': 0.007, 'expr_hurt': 0.003, 'expr_joy': 0.0015}


def _beard_top(a: float) -> float:
    """Height of the beard's upper edge at azimuth `a` (degrees from the front): low under the cheekbones, rising
    through the sideburns to the helm."""
    t = min(1.0, max(0.0, (a - 60.0) / 45.0))
    return 1.738 + 0.014 * min(1.0, a / 60.0) ** 2 + 0.09 * t * t * (3 - 2 * t)


def _beard_shell(lod: int) -> Piece:
    """The beard as its own grid over the head's surface (8 mm out), so its upper edge follows a smooth line instead
    of the steps a subset of an ellipsoid's quads would leave. Columns run from sideburn to sideburn, rows from the
    upper edge down under the jaw; the opening under the chin sits inside the neck."""
    half = (0, 7, 14, 24, 36, 50, 64, 78, 92, 104) if lod == 0 else (0, 14, 36, 64, 92, 104)
    azim = [-a for a in reversed(half[1:])] + list(half)
    rows = 8 if lod == 0 else 4
    r = HEAD_R + Vector((0.008, 0.008, 0.008))
    bottom = math.radians(166)
    verts = []
    for a in azim:
        ar = math.radians(a)
        top = math.acos(max(-1.0, min(1.0, (_beard_top(abs(a)) - HEAD_C.z) / r.z)))
        for j in range(rows + 1):
            th = top + (bottom - top) * j / rows
            v = Vector((r.x * math.sin(th) * math.sin(ar), -r.y * math.sin(th) * math.cos(ar), r.z * math.cos(th)))
            verts.append(sculpt_head(HEAD_C + v))
    n = rows + 1
    # Wound so the normals face out (columns run toward +X, rows downward).
    faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j)
             for i in range(len(azim) - 1) for j in range(rows)]
    return mesh.piece('beard', verts, faces, BEARD, weights='head')


def beard(lod: int) -> list[Piece]:
    """A cropped grey beard: a shell over the jaw and chin with a gap around the mouth, joining the sideburns, and a
    short moustache. The chin part drops with the expressions that open the mouth."""
    mz = MOUTH_C.z
    # The opening for the lips: the top row only, so the beard closes again just under the lower lip.
    p = mesh.subset(_beard_shell(lod), lambda c: not (abs(c.x) < 0.034 and mz - 0.008 < c.z < mz + 0.0145 and c.y < -0.05))
    if lod == 0:
        for key, drop in BEARD_KEYS.items():
            moved = []
            for v in p.verts:
                k = 0.0
                if v.z < mz - 0.006 and v.y < -0.02:
                    k = min(1.0, (mz - 0.006 - v.z) / 0.03) * max(0.0, 1 - abs(v.x) / 0.09)
                moved.append(Vector((v.x, v.y, v.z - drop * k)))
            p.keys[key] = moved
    out = [p]
    # Moustache: a thick arc above the lips, its ends drooping into the beard.
    xs = (-0.036, -0.02, 0.0, 0.02, 0.036)
    pts = [Vector((x, face_y(x, mz + 0.012) - 0.006 + 0.004 * (abs(x) / 0.036) ** 2, mz + 0.012 - 0.012 * (abs(x) / 0.036) ** 2))
           for x in xs]
    out.append(mesh.loft('moustache', pts, [(0.004, 0.004), (0.0065, 0.006), (0.007, 0.0065), (0.0065, 0.006), (0.004, 0.004)],
                         BEARD, segs=6 if lod == 0 else 4, hint=(0, 1, 0), weights='head'))
    return out


# ------------------------------------------------------------------ helm with the raised visor
HELM_C = HEAD_C + Vector((0, 0.004, 0.006))
HELM_R = HEAD_R + Vector((0.016, 0.016, 0.014))


def _helm_edge(y: float) -> float:
    """Height of the helm's lower edge: just above the brows at the front, lower over the ears and the nape."""
    t = min(1.0, max(0.0, (y + 0.06) / 0.16))
    return 1.852 - 0.05 * t


def helm(lod: int) -> list[Piece]:
    segs, rings = (20, 12) if lod == 0 else (14, 8)
    cap = mesh.ellipsoid('helm', HELM_C, HELM_R, IRON, segs=segs, rings=rings, weights='head')
    mesh.subset(cap, lambda c: c.z > _helm_edge(c.y))
    mesh.with_modifiers(cap, [('SOLIDIFY', {'thickness': 0.008, 'offset': -1.0, 'material_offset': 1,
                                           'material_offset_rim': 1, 'use_even_offset': True})])
    out = [cap]
    # Crest from brow to nape.
    crest = [Vector((0, -0.122, 1.89)), Vector((0, -0.075, 1.935)), Vector((0, 0.0, 1.953)), Vector((0, 0.08, 1.93)),
             Vector((0, 0.13, 1.87))]
    out.append(mesh.loft('crest', crest, [0.006, 0.009, 0.01, 0.009, 0.006], IRON, segs=6 if lod == 0 else 4, weights='head'))
    # The raised visor: a curved plate over the forehead, standing off the helm, with its eye slit turned up.
    rows = (1.868, 1.892, 1.918)
    prof = []
    for z in rows:
        k = max(0.0, 1 - ((z - HELM_C.z) / HELM_R.z) ** 2)
        prof.append((z, HELM_R.x * math.sqrt(k) + 0.012, HELM_R.y * math.sqrt(k) + 0.012, HELM_C.y))
    vis = mesh.lathe('visor', prof, IRON, segs=28 if lod == 0 else 16, weights='head')
    mesh.subset(vis, lambda c: c.y < -0.02)
    mesh.with_modifiers(vis, [('SOLIDIFY', {'thickness': 0.006, 'offset': -1.0, 'material_offset': 1,
                                           'material_offset_rim': 1, 'use_even_offset': True})])
    out.append(vis)
    zslit = 1.896
    k = max(0.0, 1 - ((zslit - HELM_C.z) / HELM_R.z) ** 2)
    r = (HELM_R.x * math.sqrt(k) + 0.019, HELM_R.y * math.sqrt(k) + 0.019)
    out.append(mesh.torus('visor_slit', (0, HELM_C.y, zslit), r, 0.0035, IRON_DARK, segs=10 if lod == 0 else 6, tube_segs=4,
                          arc=math.radians(110), start=math.radians(-90 - 55), weights='head'))
    return out


# ------------------------------------------------------------------ coat, pauldrons, chain, belt
def coat(lod: int) -> list[Piece]:
    segs = 22 if lod == 0 else 14
    profile = [
        (1.575, 0.15, 0.115), (1.53, 0.27, 0.16), (1.40, 0.262, 0.17), (1.25, 0.242, 0.162), (1.10, 0.222, 0.155),
        (0.99, 0.232, 0.168), (0.86, 0.262, 0.192), (0.68, 0.302, 0.226), (0.50, 0.335, 0.252),
    ]
    p = mesh.lathe('coat', profile, COAT, segs=segs, gap=math.radians(46), gap_below=1.02,
                   weights=[('spine', 1.0), ('chest', 1.0), ('hips', 1.0), ('thigh_L', 0.7), ('thigh_R', 0.7),
                            ('clavicle_L', 0.6), ('clavicle_R', 0.6), ('coat_tail_L', 0.9), ('coat_tail_R', 0.9)])
    # Heavy hem: longer at the back, the back panels split at the centre seam.
    last = (len(profile) - 1) * segs
    for k in range(segs):
        v = p.verts[last + k]
        a = 2 * math.pi * k / segs
        back = (1 - math.cos(a)) * 0.5
        v.z -= 0.06 * back
        if abs(math.sin(a)) < 0.12 and back > 0.9:
            v.z += 0.10
    mesh.with_modifiers(p, [('SOLIDIFY', {'thickness': 0.016, 'offset': -1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                          'use_even_offset': True})])
    out = [p]
    # High collar, open at the front.
    col = mesh.lathe('collar', [(1.56, 0.142, 0.118), (1.64, 0.128, 0.112), (1.70, 0.142, 0.128)], COAT, segs=20 if lod == 0 else 12,
                     gap=math.radians(80), gap_below=2.0, center=(0, 0.012, 0),
                     weights=[('chest', 1.0), ('neck', 1.0)])
    mesh.with_modifiers(col, [('SOLIDIFY', {'thickness': 0.014, 'offset': -1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                            'use_even_offset': True})])
    out.append(col)
    return out


def pauldrons(lod: int) -> list[Piece]:
    out: list[Piece] = []
    for s in (1, -1):
        X = 'L' if s > 0 else 'R'
        sh = J['shoulder_' + X]
        for i, (dz, r, drop) in enumerate(((0.035, (0.12, 0.135, 0.085), 0.0), (-0.035, (0.128, 0.14, 0.07), 0.05))):
            if lod == 1 and i == 1:
                continue
            c = sh + Vector((0.025 * s, 0.0, dz))
            p = mesh.ellipsoid('pauldron', c, r, IRON, segs=12 if lod == 0 else 10, rings=8 if lod == 0 else 6,
                               weights=[('clavicle_' + X, 1.0), ('upperarm_' + X, 1.2)])
            mesh.subset(p, lambda q, c=c, drop=drop: q.z > c.z - 0.01 - drop and (q - c).x * s > -0.06)
            mesh.with_modifiers(p, [('SOLIDIFY', {'thickness': 0.008, 'offset': -1.0, 'material_offset': 1,
                                                  'material_offset_rim': 1, 'use_even_offset': True})])
            out.append(p)
    return out


def _coat_front_y(z: float) -> float:
    """y of the coat's front surface at height z (follows the profile of coat())."""
    rows = [(1.53, 0.16), (1.40, 0.17), (1.25, 0.162), (1.10, 0.155), (0.99, 0.168)]
    for (z0, r0), (z1, r1) in zip(rows, rows[1:]):
        if z1 <= z <= z0:
            t = (z0 - z) / (z0 - z1)
            return -(r0 + (r1 - r0) * t)
    return -rows[-1][1]


def chain(lod: int) -> list[Piece]:
    """The chain he forged himself: from under the left pauldron across the chest to the belt at the right hip."""
    a, b = Vector((0.19, 0.0, 1.47)), Vector((-0.2, 0.0, 1.02))
    w = [('chest', 1.0), ('spine', 1.0), ('hips', 0.8), ('clavicle_L', 0.6)]

    def at(t: float) -> Vector:
        p = a.lerp(b, t)
        x_frac = min(1.0, abs(p.x) / 0.24)
        p.y = _coat_front_y(p.z) * (1 - 0.35 * x_frac ** 2) - 0.022
        return p

    if lod == 1:
        pts = [at(i / 6) for i in range(7)]
        return [mesh.loft('chain', pts, [0.014] * 7, IRON_DARK, segs=5, caps=True, weights=w)]
    out: list[Piece] = []
    n = 12
    for i in range(n):
        t = (i + 0.5) / n
        c = at(t)
        tan = (at(min(1.0, t + 0.02)) - at(max(0.0, t - 0.02))).normalized()
        normal = Vector((0, -1, 0))
        side_v = tan.cross(normal).normalized()
        if i % 2 == 0:
            ring_n = normal
        else:
            ring_n = side_v
        ax = tan
        ay = ring_n.cross(ax).normalized()
        rot = Matrix((ax, ay, ring_n)).transposed()
        out.append(mesh.torus('link', c, (0.031, 0.019), 0.0072, IRON, segs=8, tube_segs=4, rot=rot, weights=w))
    return out


def belt(lod: int) -> list[Piece]:
    seg = 24 if lod == 0 else 16
    hb = [('hips', 1.0), ('spine', 1.0)]
    out = [mesh.torus('belt', (0, 0.0, 0.99), (0.24, 0.178), 0.021, LEATHER, segs=seg, tube_segs=5, weights=hb),
           mesh.box('buckle', (0, -0.198, 0.99), (0.07, 0.014, 0.06), IRON, bevel=0.005 if lod == 0 else 0, weights='hips')]
    if lod == 0:
        out.append(mesh.box('buckle_pin', (0, -0.207, 0.99), (0.008, 0.006, 0.05), IRON_DARK, weights='hips'))
    # The ring of broken keys on the right hip, one key per freed prisoner.
    ring_c = Vector((-0.242, -0.05, 0.92))
    rot = Matrix.Rotation(math.pi / 2, 3, 'Y')
    out.append(mesh.torus('key_ring', ring_c, 0.048, 0.006, BRASS, segs=14 if lod == 0 else 10, tube_segs=4, rot=rot, weights='hips'))
    keys = ((-0.6, 0.07), (-0.25, 0.05), (0.1, 0.075), (0.45, 0.045), (0.8, 0.06)) if lod == 0 else ((-0.3, 0.07), (0.4, 0.06))
    for ang, length in keys:
        top = ring_c + Vector((0, math.sin(ang) * 0.046, -math.cos(ang) * 0.046))
        dirv = Vector((0, math.sin(ang) * 0.35, -1)).normalized()
        end = top + dirv * length
        out.append(mesh.loft('broken_key', [top, end], [0.0045, 0.004], IRON, segs=5 if lod == 0 else 4, weights='hips'))
        if lod == 0:
            out.append(mesh.box('key_bit', end + Vector((0, 0.008, 0.006)), (0.004, 0.014, 0.012), IRON, weights='hips'))
    out.append(mesh.box('belt_strap', (0.0, 0.198, 1.24), (0.05, 0.012, 0.5), LEATHER, weights=[('spine', 1.0), ('chest', 1.0)]))
    return out


# ------------------------------------------------------------------ gauntlets, boots
def gauntlets(lod: int) -> list[Piece]:
    out: list[Piece] = []
    for s in (1, -1):
        X = 'L' if s > 0 else 'R'
        d = Vector((J.arm_dir.x * s, J.arm_dir.y, J.arm_dir.z))
        n = Vector((J.palm_normal.x * s, J.palm_normal.y, J.palm_normal.z))
        e, w = J['elbow_' + X], J['wrist_' + X]
        pts = [e.lerp(w, t) for t in (0.3, 0.62, 0.92, 1.02)]
        out.append(mesh.loft('gauntlet', pts, [0.06, 0.058, 0.06, 0.064], IRON, segs=10 if lod == 0 else 6, hint=tuple(n),
                             weights='forearm_' + X))
        rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix()
        out.append(mesh.torus('gauntlet_band', e.lerp(w, 0.3), 0.063, 0.008, LEATHER, segs=10 if lod == 0 else 8, tube_segs=4,
                              rot=rot, weights='forearm_' + X))
        # Knuckle plate on the back of the hand.
        k = J['knuckle_' + X] - d * 0.03 - n * 0.038
        R = Matrix((d, FRONT, d.cross(FRONT))).transposed()
        out.append(mesh.box('knuckles', k, (0.06, 0.082, 0.014), IRON, rot=R, weights='hand_' + X))
    return out


def boots(lod: int) -> list[Piece]:
    out: list[Piece] = []
    for X in 'LR':
        knee, ankle = J['knee_' + X], J['ankle_' + X]
        for z, r, tube, n in ((0.36, 0.083, 0.016, 12), (0.2, 0.074, 0.01, 9)):
            t = (knee.z - z) / (knee.z - ankle.z)
            c = knee.lerp(ankle, t) + Vector((0, 0.01, 0))
            out.append(mesh.torus('boot_cuff', c, r, tube, LEATHER, segs=n if lod == 0 else 8, tube_segs=4,
                                  weights=[('shin_' + X, 1.0)]))
    return out


# ------------------------------------------------------------------ the lantern and its yoke, the key
def yoke(lod: int) -> list[Piece]:
    pts = [Vector((0.1, 0.205, 1.2)), Vector((0.16, 0.2, 1.6)), Vector((0.255, 0.15, 2.02)), Vector((0.31, 0.06, 2.15)),
           Vector((HOOK.x, -0.03, 2.155)), Vector((HOOK.x, HOOK.y, 2.13))]
    out = [mesh.loft('yoke', pts, [0.016, 0.016, 0.015, 0.014, 0.012, 0.01], IRON_DARK, segs=8 if lod == 0 else 5, weights='chest')]
    out.append(mesh.box('yoke_mount', (0.09, 0.215, 1.32), (0.07, 0.02, 0.16), LEATHER, weights='chest'))
    return out


def lantern(lod: int) -> list[Piece]:
    c = LANTERN_C
    hw = 0.055
    out: list[Piece] = [
        mesh.loft('lantern_hanger', [HOOK + Vector((0, 0, 0.012)), Vector((c.x, c.y, 2.035))], [0.005, 0.005], IRON_DARK,
                  segs=5, weights='lantern_01'),
        mesh.torus('lantern_ring', (c.x, c.y, 2.05), 0.018, 0.004, IRON_DARK, segs=10 if lod == 0 else 6, tube_segs=4,
                   rot=Matrix.Rotation(math.pi / 2, 3, 'X'), weights='lantern_02'),
        mesh.loft('lantern_roof', [Vector((c.x, c.y, 2.0)), Vector((c.x, c.y, 2.04))], [(hw * 1.35, hw * 1.35), (0.008, 0.008)],
                  IRON, segs=4, twist=math.pi / 4, weights='lantern_02'),
        mesh.box('lantern_top', (c.x, c.y, 1.998), (hw * 2.3, hw * 2.3, 0.012), BRASS, weights='lantern_02'),
        mesh.box('lantern_panes', (c.x, c.y, 1.935), (hw * 1.8, hw * 1.8, 0.115), 0, mat=MAT_ACCENT, weights='lantern_02'),
        mesh.box('lantern_base', (c.x, c.y, 1.872), (hw * 2.35, hw * 2.35, 0.016), BRASS, weights='lantern_02'),
        mesh.ellipsoid('lantern_foot', (c.x, c.y, 1.857), (0.022, 0.022, 0.012), 0 + IRON_DARK, segs=8, rings=4, weights='lantern_02'),
    ]
    for sx in (1, -1):
        for sy in (1, -1):
            out.append(mesh.box('lantern_post', (c.x + sx * hw * 0.95, c.y + sy * hw * 0.95, 1.935), (0.011, 0.011, 0.13), IRON_DARK,
                                weights='lantern_02'))
    if lod == 0:
        # A cage bar down the middle of each pane.
        for k in range(4):
            a = k * math.pi / 2
            nrm = Vector((math.cos(a), math.sin(a), 0))
            tan = Vector((-math.sin(a), math.cos(a), 0))
            for o in (0.0,):
                p = c + nrm * (hw * 0.92) + tan * o
                out.append(mesh.box('lantern_bar', p, (0.005, 0.005, 0.11), IRON_DARK, weights='lantern_02'))
    return out


def key(lod: int) -> list[Piece]:
    """The old warden key, in the right fist: a ring bow ahead of the thumb, a long shaft, a heavy toothed bit."""
    g = GRIP_R
    K = Vector((0, 1, 0))
    segs = 8 if lod == 0 else 5
    out = [mesh.loft('key_shaft', [g - K * 0.08, g + K * 0.4, g + K * KEY_LEN], [0.014, 0.0125, 0.012], IRON, segs=segs,
                     hint=(0, 0, 1), weights='key')]
    rot = Matrix.Rotation(math.pi / 2, 3, 'Y')   # ring plane holds the shaft axis and the vertical
    out.append(mesh.torus('key_bow', g - K * 0.145, (0.06, 0.052), 0.012, IRON, segs=14 if lod == 0 else 10, tube_segs=4,
                          rot=rot, weights='key'))
    out.append(mesh.torus('key_collar', g - K * 0.084, 0.022, 0.008, BRASS, segs=10 if lod == 0 else 6, tube_segs=4,
                          rot=Matrix.Rotation(math.pi / 2, 3, 'X'), weights='key'))
    end = g + K * KEY_LEN
    out.append(mesh.box('key_bit', end - K * 0.04 + Vector((0, 0, -0.042)), (0.022, 0.07, 0.06), IRON,
                        weights='key'))
    if lod == 0:
        out.append(mesh.box('key_ward', end - K * 0.04 + Vector((0, 0, -0.082)), (0.022, 0.022, 0.026), IRON, weights='key'))
        out.append(mesh.ellipsoid('key_tip', end, (0.016, 0.012, 0.016), IRON, segs=6, rings=4, weights='key'))
    return out


# ------------------------------------------------------------------ assembly
def pieces(lod: int) -> list[Piece]:
    out: list[Piece] = [body(lod), head(lod)]
    out += ears(lod)
    out += eyes(lod)
    if lod == 0:
        out += lids() + brows() + [mouth(), nose()]
    out += hair(lod)
    out += beard(lod)
    out += helm(lod)
    out += coat(lod)
    out += pauldrons(lod)
    out += chain(lod)
    out += belt(lod)
    out += gauntlets(lod)
    out += boots(lod)
    out += yoke(lod)
    out += lantern(lod)
    out += key(lod)
    return out


EXPRESSIONS = ('expr_determined', 'expr_hurt', 'expr_joy', 'expr_defeat', 'expr_surprise', 'blink', 'blink_half')


# ------------------------------------------------------------------ posing helpers that need the built rig
def _rig_ob():
    for ob in bpy.data.objects:
        if ob.type == 'ARMATURE':
            return ob
    raise RuntimeError('brann: the rig must exist before the clips are written')


def _apply(rig_ob, p: dict) -> None:
    for pb in rig_ob.pose.bones:
        x, y, z = p.get(pb.name, (0.0, 0.0, 0.0))
        pb.rotation_euler = (math.radians(x), math.radians(y), math.radians(z))
        pb.location = (0.0, 0.0, 0.0)
    rig_ob.pose.bones['hips'].location = p.get(anim.HIPS_LOC, (0.0, 0.0, 0.0))
    bpy.context.view_layer.update()


def _key_frame(p: dict) -> tuple[Matrix, Vector]:
    """The key bone's frame (rotation, grip position) in rig space for pose `p`, before the key's own rotation."""
    rig_ob = _rig_ob()
    _apply(rig_ob, p)
    hand = rig_ob.pose.bones['hand_R'].matrix.copy()
    _apply(rig_ob, {})
    bones = rig_ob.data.bones
    m = hand @ bones['hand_R'].matrix_local.inverted() @ bones['key'].matrix_local
    return m.to_3x3(), m.translation.copy()


def key_aim(p: dict, direction, twist: float = 0.0) -> dict:
    """The key bone's rotation that points the shaft along `direction` (rig space) in pose `p`, turned by `twist`
    degrees about the shaft (the turn of a key in a lock)."""
    R, _ = _key_frame(p)
    v = (R.inverted() @ Vector(direction)).normalized()
    q = Vector((0, 1, 0)).rotation_difference(v) @ Quaternion((0, 1, 0), math.radians(twist))
    e = q.to_euler('XYZ')
    return {'key': (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z))}


KEY_TIP_Z = 0.03   # metres: the planted shaft end stays this high, clear of the floor pass


def key_plant(p: dict, toward=(-0.35, -1.0), twist: float = 0.0) -> dict:
    """Plants the key like a cane: the shaft's end on the floor (at KEY_TIP_Z), out from the grip toward `toward`
    (a horizontal direction in rig space). When the grip is higher than the key is long, the key hangs straight down."""
    _, g = _key_frame(p)
    drop = g.z - KEY_TIP_Z
    h = math.sqrt(max(KEY_LEN ** 2 - drop ** 2, 0.0))
    u = Vector((toward[0], toward[1], 0.0)).normalized()
    return key_aim(p, (u.x * h, u.y * h, -min(drop, KEY_LEN)), twist)


def with_key_planted(p: dict, toward=(-0.35, -1.0), twist: float = 0.0) -> dict:
    return pose(p, key_plant(p, toward, twist))


def with_key_aimed(p: dict, direction, twist: float = 0.0) -> dict:
    return pose(p, key_aim(p, direction, twist))


LANTERN_BONES = ('lantern_01', 'lantern_02')


def hang(p: dict, swing: float = 0.0, side_swing: float = 0.0, lag: float = 0.45) -> dict:
    """Lantern and coat tails that hang plumb whatever the torso does, plus a swing (degrees, + forward)."""
    bx = sum(p.get(b, (0.0, 0.0, 0.0))[0] for b in ('hips', 'spine', 'chest'))
    bz = sum(p.get(b, (0.0, 0.0, 0.0))[2] for b in ('hips', 'spine', 'chest'))
    hx = p.get('hips', (0.0, 0.0, 0.0))[0]
    hz = p.get('hips', (0.0, 0.0, 0.0))[2]
    return pose(p, {'lantern_01': (bx + swing, 0.0, -bz + side_swing), 'lantern_02': (swing * lag, 0.0, side_swing * lag),
                    'coat_tail_L': (hx + swing * 0.3, 0.0, -hz), 'coat_tail_R': (hx + swing * 0.3, 0.0, -hz)})


def tails(p: dict, l: float, r: float | None = None) -> dict:
    """Coat tail swing (degrees, + forward) on top of what `p` gives them."""
    r = l if r is None else r
    out = dict(p)
    for b, a in (('coat_tail_L', l), ('coat_tail_R', r)):
        x, y, z = out.get(b, (0.0, 0.0, 0.0))
        out[b] = (x + a, y, z)
    return out


# ------------------------------------------------------------------ clips (CHARACTER_ANIMATION_GUIDELINES.md §3)
# Degrees from the rest A-pose in each bone's local axes (+X bends forward, +Z raises an arm sideways, the knee
# bends with -X, +X on a foot lifts the toes). Written in left-side terms; `sym`/`side` mirror the right side.
FIST_R = pose(side('fingers_01', 'R', x=72), side('fingers_02', 'R', x=78), side('index_01', 'R', x=66), side('index_02', 'R', x=72),
              side('thumb_01', 'R', x=26), side('thumb_02', 'R', x=30))
RELAX_L = pose(side('fingers_01', 'L', x=22), side('fingers_02', 'L', x=26), side('index_01', 'L', x=16), side('index_02', 'L', x=20),
               side('thumb_01', 'L', x=8), side('thumb_02', 'L', x=6))
FIST_L = pose(side('fingers_01', 'L', x=70), side('fingers_02', 'L', x=76), side('index_01', 'L', x=64), side('index_02', 'L', x=70),
              side('thumb_01', 'L', x=24), side('thumb_02', 'L', x=26))
CANE_ARM = pose(side('upperarm', 'R', x=16, y=8, z=-20), side('forearm', 'R', x=58, y=-10), side('hand', 'R', x=-24, z=6))
SOLE_CLEARANCE = 0.004   # metres added to every planted target: the rotated sole hull dips a few mm below the joints
HIP_TO_ANKLE = J['hip_L'].z - ANKLE_Z


def _stance_body() -> dict:
    return pose(
        {'spine': (3.0, 0.0, 0.0), 'chest': (-3.0, 0.0, 0.0), 'neck': (-2.0, 0.0, 0.0), 'head': (2.0, 0.0, 0.0)},
        side('clavicle', 'L', z=-4), side('clavicle', 'R', z=-4),
        side('upperarm', 'L', x=6, y=-6, z=-22), side('forearm', 'L', x=16), side('hand', 'L', x=4), RELAX_L,
        CANE_ARM, FIST_R, sym('thigh', z=4.0), sym('foot', z=0.0), hips(0.0, 0.0008, 0.0),
    )


def stance() -> dict:
    return with_key_planted(hang(_stance_body()))


def _weight_shift(d: float) -> dict:
    """Hips `d` metres toward the left (+X) with the thighs counter-rotated so the feet stay planted."""
    a = math.degrees(math.atan2(d, HIP_TO_ANKLE))
    return pose(hips(d, 0.0, 0.0), side('thigh', 'L', z=4.0 - a), side('thigh', 'R', z=4.0 + a))


def clip_idle() -> list:
    # Breathes; the left hand comes up to the chain and shifts it on his chest; the lantern sways.
    base = _stance_body()
    breathe = add(base, {'chest': (-2.0, 0.0, 0.0), 'neck': (1.5, 0.0, 0.0)}, sym('clavicle', z=2.0))
    breathe = pose(breathe, _weight_shift(0.008))
    shift = over(base, side('upperarm', 'L', x=34, y=-24, z=-8), side('forearm', 'L', x=96, y=-20), side('hand', 'L', x=-6), FIST_L,
                 {'chest': (-1.0, -6.0, 0.0), 'head': (6.0, 4.0, 0.0)})
    tug = add(shift, side('forearm', 'L', x=-8), side('upperarm', 'L', z=4), {'chest': (0.0, -2.0, 0.0)})
    settle = pose(add(base, {'spine': (0.0, 0.0, -1.0)}), _weight_shift(-0.006))
    return [(0.0, with_key_planted(hang(base))),
            (0.7, with_key_planted(hang(breathe, 4.0, -2.0))),
            (1.3, with_key_planted(hang(shift, -3.0, 3.0))),
            (1.6, with_key_planted(hang(tug, 5.0, 2.0))),
            (2.1, with_key_planted(hang(shift, -4.0, -2.0))),
            (2.6, with_key_planted(hang(settle, 2.0, 1.0)))]


def clip_idle_flourish() -> list:
    # Raises the lantern's hanger with the left hand to look ahead into the dark, then lets it settle.
    base = _stance_body()
    reach = over(base, side('upperarm', 'L', x=88, y=-10, z=-6), side('forearm', 'L', x=40), side('hand', 'L', x=-10), FIST_L,
                 {'head': (-4.0, 10.0, 0.0), 'chest': (-4.0, 6.0, 0.0)})
    look = add(reach, {'head': (-4.0, 10.0, 0.0), 'neck': (0.0, 6.0, 0.0)})
    return [(0.0, with_key_planted(hang(base))),
            (0.45, with_key_planted(hang(reach, -8.0))),
            (0.9, with_key_planted(hang(look, 46.0, 4.0))),
            (1.5, with_key_planted(hang(look, 52.0, -4.0))),
            (1.9, with_key_planted(hang(reach, 10.0))),
            (2.4, with_key_planted(hang(base)))]


# Run: 0.6 s, two mirrored steps of 9 frames (the stride and timing of Kaizz's run, so the clip moves at the shared
# 6.0 m/s at rate 1, CHARACTER_ANIMATION_GUIDELINES.md §4). A heavier body: lower hips, a stronger lean.
RUN_STEP = 9 / anim.FPS
RUN_KEYS = (
    (0, -0.06, ('ankle', 0.28, ANKLE_Z + 0.0005, 6.0), (-18.0, -76.0, -18.0)),
    (1, -0.085, ('ankle', 0.06, ANKLE_Z, 0.0), (2.0, -100.0, -14.0)),
    (2, -0.06, ('ball', -0.03, -10.0), (26.0, -110.0, -10.0)),
    (3, -0.03, ('ball', -0.245, -34.0), (46.0, -86.0, -4.0)),
    (6, -0.01, (-24.0, -60.0, -26.0), (44.0, -40.0, 6.0)),
)


def _leg(s: str, up: float, spec: tuple) -> dict:
    if spec[0] == 'ankle':
        _, fwd, z, pitch = spec
        return pose(anim.leg_ik(J, s, up, 0.0, fwd, z + SOLE_CLEARANCE, pitch, spread=2.0), side('toe', s, x=0.0))
    if spec[0] == 'ball':
        _, ball_fwd, pitch = spec
        fwd, z = anim.ankle_on_ball(J, s, ball_fwd, pitch)
        z += SOLE_CLEARANCE
        return pose(anim.leg_ik(J, s, up, 0.0, fwd, z, pitch, spread=2.0), side('toe', s, x=-pitch))
    return pose(side('thigh', s, x=spec[0], z=2.0), side('shin', s, x=spec[1]), side('foot', s, x=spec[2]), side('toe', s, x=0.0))


def clip_run() -> list:
    body = pose({'spine': (14.0, 0.0, 0.0), 'chest': (4.0, 0.0, 0.0), 'neck': (-7.0, 0.0, 0.0), 'head': (-9.0, 0.0, 0.0)},
                FIST_R, FIST_L)
    keys = []
    for step in (0, 1):
        for i, (frame, up, left, right) in enumerate(RUN_KEYS):
            legs = pose(_leg('L', up, left), _leg('R', up, right), hips(0.0, up, 0.0))
            if step:
                legs = anim.mirror_pose(legs)
            # The free left arm pumps against the left leg; the key arm holds the key low and back, swinging less.
            l_thigh = legs['thigh_L'][0]
            r_thigh = legs['thigh_R'][0]
            la = 10.0 - 0.8 * l_thigh
            ra = 6.0 - 0.4 * r_thigh
            arms = pose(side('upperarm', 'L', x=la, z=-22), side('forearm', 'L', x=70 + 0.2 * la), side('hand', 'L', x=6),
                        side('upperarm', 'R', x=ra, z=-24), side('forearm', 'R', x=40), side('hand', 'R', x=-10))
            twist = {'chest': (4.0, 0.15 * (la - ra), 0.0)}
            p = hang(pose(body, legs, arms, twist), -18.0 + (6.0 if i % 2 else -4.0), 0.0)
            p = tails(p, -22.0 - (8.0 if i % 2 else 0.0), -22.0 - (0.0 if i % 2 else 8.0))
            p = with_key_aimed(p, (-0.15, 0.55, -0.82))
            keys.append((step * RUN_STEP + frame / anim.FPS, p))
    return keys


def _planted(s: str, up: float, fwd: float, ankle_fwd: float, spread: float = 3.0) -> dict:
    """A flat foot on the floor at `ankle_fwd` with the hips moved by (up, fwd)."""
    return pose(anim.leg_ik(J, s, up, fwd, ankle_fwd, ANKLE_Z + SOLE_CLEARANCE, 0.0, spread=spread), side('toe', s, x=0.0))


def _on_ball(s: str, up: float, fwd: float, ball_fwd: float, pitch: float, spread: float = 3.0) -> dict:
    """Heel up, the ball on the floor at `ball_fwd`, toes flat."""
    af, az = anim.ankle_on_ball(J, s, ball_fwd, pitch)
    return pose(anim.leg_ik(J, s, up, fwd, af, az + SOLE_CLEARANCE, pitch, spread=spread), side('toe', s, x=-pitch))


def clip_dash() -> list:
    # A shoulder-first charge: push off the right ball, a low drive with the left shoulder leading and the key held
    # back, the left foot plants and he rises back to the stance.
    up, fwd = -0.1, 0.04
    lean = {'spine': (26.0, -10.0, 0.0), 'chest': (6.0, -8.0, 0.0), 'neck': (-10.0, 8.0, 0.0), 'head': (-12.0, 8.0, 0.0)}
    arms = pose(side('upperarm', 'L', x=20, z=-6), side('forearm', 'L', x=88), FIST_L,
                side('upperarm', 'R', x=-30, z=-20), side('forearm', 'R', x=30), FIST_R)
    rf, rz = anim.ankle_on_ball(J, 'R', -0.12, -26.0)
    rz += SOLE_CLEARANCE
    push = pose({'spine': (16.0, -4.0, 0.0), 'chest': (4.0, -4.0, 0.0), 'neck': (-6.0, 0.0, 0.0), 'head': (-6.0, 0.0, 0.0)},
                side('thigh', 'L', x=40, z=3), side('shin', 'L', x=-56), side('foot', 'L', x=8),
                anim.leg_ik(J, 'R', -0.05, 0.02, rf, rz, -26.0, spread=3.0), side('toe', 'R', x=26.0),
                side('upperarm', 'L', x=8, z=-14), side('forearm', 'L', x=80), FIST_L,
                side('upperarm', 'R', x=-16, z=-22), side('forearm', 'R', x=36), FIST_R, hips(0.0, -0.05, 0.02))
    lunge = pose(lean, anim.leg_ik(J, 'L', up, fwd, 0.36, 0.14, 10.0, spread=4.0),
                 anim.leg_ik(J, 'R', up, fwd, -0.40, 0.24, -38.0, spread=4.0), side('toe', 'R', x=0.0), arms, hips(0.0, up, fwd))
    land = pose({'spine': (16.0, -4.0, 0.0), 'chest': (4.0, -2.0, 0.0), 'neck': (-6.0, 0.0, 0.0), 'head': (-6.0, 0.0, 0.0)},
                anim.leg_ik(J, 'L', -0.07, 0.02, 0.12, ANKLE_Z + SOLE_CLEARANCE, 0.0, spread=3.0),
                side('thigh', 'R', x=-10, z=3), side('shin', 'R', x=-52), side('foot', 'R', x=-20), side('toe', 'R', x=0.0),
                side('upperarm', 'L', x=10, z=-18), side('forearm', 'L', x=60), FIST_L,
                side('upperarm', 'R', x=-6, z=-24), side('forearm', 'R', x=40), FIST_R, hips(0.0, -0.07, 0.02))
    settle = pose({'spine': (10.0, 0.0, 0.0), 'chest': (2.0, 0.0, 0.0), 'neck': (-4.0, 0.0, 0.0), 'head': (-4.0, 0.0, 0.0)},
                  anim.leg_ik(J, 'L', -0.035, 0.01, 0.05, ANKLE_Z + SOLE_CLEARANCE, 0.0, spread=3.0),
                  anim.leg_ik(J, 'R', -0.035, 0.01, -0.07, ANKLE_Z + 0.033, -8.0, spread=3.0), sym('toe', x=0.0),
                  side('upperarm', 'L', x=4, z=-20), side('forearm', 'L', x=30), RELAX_L,
                  side('upperarm', 'R', x=8, z=-22), side('forearm', 'R', x=44), FIST_R, hips(0.0, -0.035, 0.01))
    back = (-0.2, 0.6, -0.78)
    return [(0.0, stance()),
            (1 / anim.FPS, with_key_aimed(tails(hang(push, -10.0), -16.0), back)),
            (2 / anim.FPS, with_key_aimed(tails(hang(lunge, -26.0), -34.0), back)),
            (6 / anim.FPS, with_key_aimed(tails(hang(lunge, -20.0), -28.0), back)),
            (8 / anim.FPS, with_key_aimed(tails(hang(land, 14.0), -10.0), back)),
            (9 / anim.FPS, with_key_aimed(tails(hang(settle, 10.0), -4.0), (-0.2, 0.2, -1.0))),
            (0.32, with_key_planted(hang(add(_stance_body(), {'spine': (6.0, 0.0, 0.0)}), 4.0)))]


def clip_death() -> list:
    # The chains win: a jolt back, the knees give (feet still planted), then he topples onto his right side, the key
    # falling from his hand, the lantern on the floor beside him (still lit).
    jolt = add(_stance_body(), {'spine': (-12.0, 0.0, 0.0), 'chest': (-8.0, 0.0, 0.0), 'head': (-16.0, 0.0, 0.0)},
               sym('upperarm', z=10))
    up, fwd = -0.36, -0.04
    buckle = pose({'spine': (24.0, 0.0, 6.0), 'chest': (10.0, 0.0, 0.0), 'head': (20.0, 0.0, 0.0)},
                  _planted('L', up, fwd, 0.04, spread=6.0), _planted('R', up, fwd, 0.04, spread=6.0),
                  sym('upperarm', x=10, z=-24), sym('forearm', x=24), RELAX_L, FIST_R, hips(0.0, up, fwd))
    # Lying on the side: the torso stays in line with the hips (a broad body tilted further would sink its shoulder
    # into the floor), the lower knee drawn up, the right arm stretched past the head.
    fall = pose({'hips': (8.0, 0.0, 84.0), 'spine': (10.0, 0.0, 0.0), 'chest': (4.0, 0.0, 0.0), 'head': (10.0, 14.0, 10.0)},
                side('thigh', 'L', x=48, z=4), side('thigh', 'R', x=48, z=-14), sym('shin', x=-70), sym('foot', x=-10),
                side('upperarm', 'L', x=44, z=-30), side('forearm', 'L', x=36), side('hand', 'L', x=10), RELAX_L,
                side('upperarm', 'R', x=50, z=120), side('forearm', 'R', x=24), side('hand', 'R', x=-10),
                hips(-0.06, -0.70, 0.0))
    fall = pose(fall, {'lantern_01': (0.0, 0.0, -70.0), 'lantern_02': (0.0, 0.0, -20.0), 'coat_tail_L': (-10.0, 0.0, 0.0),
                       'coat_tail_R': (-10.0, 0.0, 0.0)})
    fall = with_key_aimed(fall, (-0.25, -1.0, 0.05))   # the key lies on the floor past his head
    # Halfway down, tipping over his right foot: the key swings up and out of the way before it lands.
    topple = pose({'hips': (8.0, 0.0, 36.0), 'spine': (18.0, 0.0, 2.0), 'chest': (6.0, 0.0, 0.0), 'head': (14.0, 8.0, 4.0)},
                  side('thigh', 'L', x=34, z=4), side('thigh', 'R', x=34, z=-6), sym('shin', x=-62), sym('foot', x=-6),
                  side('upperarm', 'L', x=30, z=-30), side('forearm', 'L', x=30), RELAX_L,
                  side('upperarm', 'R', x=44, z=64), side('forearm', 'R', x=20), hips(-0.03, -0.16, -0.02))
    topple = with_key_aimed(pose(topple, {'lantern_01': (0.0, 0.0, -30.0), 'lantern_02': (0.0, 0.0, -10.0)}), (-0.3, -1.0, 0.45))
    rest = add(fall, {'head': (4.0, 0.0, 6.0)}, {'lantern_02': (0.0, 0.0, -6.0)})
    return [(0.0, stance()),
            (0.12, with_key_planted(hang(jolt, -12.0))),
            (0.48, with_key_aimed(hang(buckle, 16.0), (-0.3, -0.5, -0.8))),
            (0.68, topple), (0.9, fall), (1.2, rest)]


def clip_entrance() -> list:
    # The lantern's light comes first: he steps in from 0.32 m behind with the lantern swung forward ahead of him,
    # the chain swaying; then the key plants and the lantern settles.
    lead = lambda p, sw: hang(p, sw)    # noqa: E731
    out = pose(add(_stance_body(), {'spine': (16.0, 0.0, 0.0), 'head': (-10.0, 0.0, 0.0)}),
               _planted('L', -0.04, -0.32, -0.12), _on_ball('R', -0.04, -0.32, -0.30, -24.0), hips(0.0, -0.04, -0.32))
    swing = pose(add(_stance_body(), {'spine': (13.0, 0.0, 0.0)}), _planted('L', -0.03, -0.24, -0.12),
                 side('thigh', 'R', x=2, z=2), side('shin', 'R', x=-72), side('foot', 'R', x=-24), side('toe', 'R', x=0.0),
                 hips(0.0, -0.03, -0.24))
    step_l = pose(add(_stance_body(), {'spine': (10.0, 0.0, 0.0)}), _planted('L', -0.02, -0.16, -0.12),
                  side('thigh', 'R', x=24, z=2), side('shin', 'R', x=-70), side('foot', 'R', x=-8), side('toe', 'R', x=0.0),
                  hips(0.0, -0.02, -0.16))
    step_r = pose(add(_stance_body(), {'spine': (6.0, 0.0, 0.0)}), _planted('R', -0.03, -0.05, 0.0),
                  _on_ball('L', -0.03, -0.05, 0.015, -22.0), hips(0.0, -0.03, -0.05))
    join = pose(add(_stance_body(), {'spine': (5.0, 0.0, 0.0)}), _planted('R', -0.012, -0.015, 0.0),
                side('thigh', 'L', x=14, z=3), side('shin', 'L', x=-40), side('foot', 'L', x=14), side('toe', 'L', x=0.0),
                hips(0.0, -0.012, -0.015))
    settle = add(_stance_body(), {'chest': (-3.0, 0.0, 0.0)})
    carry = (-0.15, 0.3, -0.94)
    return [(0.0, with_key_aimed(lead(out, 48.0), carry)),
            (0.22, with_key_aimed(lead(swing, 40.0), carry)),
            (0.45, with_key_aimed(lead(step_l, 30.0), carry)),
            (0.85, with_key_aimed(lead(step_r, 10.0), carry)),
            (1.0, with_key_planted(lead(join, -10.0))),
            (1.15, with_key_planted(lead(settle, 6.0))),
            (1.4, stance())]


def clip_select() -> list:
    # Lifts the key off the floor, holds it up before him and turns it a quarter, as in a lock (the click is the
    # select sound's job), then plants it again.
    base = _stance_body()
    lift = over(base, side('upperarm', 'R', x=46, y=10, z=-12), side('forearm', 'R', x=70, y=-20), side('hand', 'R', x=-10),
                {'chest': (-4.0, -6.0, 0.0), 'head': (-2.0, -8.0, 0.0)})
    hold = add(lift, side('upperarm', 'R', x=10), {'head': (4.0, 0.0, 0.0)})
    ahead = (-0.08, -1.0, 0.18)
    return [(0.0, stance()),
            (0.3, with_key_aimed(hang(lift, -6.0), ahead)),
            (0.55, with_key_aimed(hang(hold, 4.0), ahead)),
            (0.68, with_key_aimed(hang(hold, 2.0), ahead, twist=90.0)),
            (0.9, with_key_aimed(hang(hold, -2.0), ahead, twist=90.0)),
            (1.2, stance())]


def clip_victory() -> list:
    # Lifts the lantern high on its hanger; the chest opens and the chain slackens; the key stays planted.
    base = _stance_body()
    lift = over(base, side('upperarm', 'L', x=112, y=-6, z=-30), side('forearm', 'L', x=22), side('hand', 'L', x=-14), FIST_L,
                {'spine': (-4.0, 0.0, 0.0), 'chest': (-8.0, 4.0, 0.0), 'head': (-14.0, 6.0, 0.0)})
    high = add(lift, side('upperarm', 'L', x=14), {'head': (-4.0, 0.0, 0.0)})
    return [(0.0, stance()),
            (0.45, with_key_planted(hang(lift, 120.0, -10.0, lag=0.1))),
            (0.8, with_key_planted(hang(high, 160.0, -14.0, lag=0.05))),
            (1.3, with_key_planted(hang(high, 166.0, -12.0, lag=0.08))),
            (2.2, with_key_planted(hang(add(high, {'head': (2.0, 0.0, 0.0)}), 162.0, -12.0, lag=0.06)))]


def clip_defeat() -> list:
    # Down on the left knee, leaning on the planted key, head bowed (shame); the lantern hangs on, still lit.
    sag = add(_stance_body(), {'spine': (12.0, 0.0, 0.0), 'head': (16.0, 0.0, 0.0)}, sym('upperarm', z=-6))
    up, fwd = -0.44, 0.06
    kneel_body = pose({'spine': (24.0, 0.0, 0.0), 'chest': (8.0, 0.0, 0.0), 'neck': (16.0, 0.0, 0.0), 'head': (26.0, 0.0, 0.0)},
                      _planted('R', up, fwd, 0.46, spread=4.0),
                      side('thigh', 'L', x=4, z=4), side('shin', 'L', x=-118), side('foot', 'L', x=-40), side('toe', 'L', x=40),
                      side('upperarm', 'L', x=10, z=-24), side('forearm', 'L', x=30), RELAX_L,
                      side('upperarm', 'R', x=40, y=8, z=-18), side('forearm', 'R', x=52), side('hand', 'R', x=-20), FIST_R,
                      hips(0.0, up, fwd))
    # He steps the right foot forward and sinks onto the ball of the left before the knee meets the floor, so no
    # foot passes under it on the way down.
    lift = over(sag, _planted('L', -0.03, 0.02, 0.0), side('thigh', 'R', x=34, z=4), side('shin', 'R', x=-52),
                side('foot', 'R', x=6), side('toe', 'R', x=0.0), hips(0.0, -0.03, 0.02))
    step = over(sag, {'spine': (16.0, 0.0, 0.0), 'chest': (4.0, 0.0, 0.0), 'neck': (8.0, 0.0, 0.0), 'head': (14.0, 0.0, 0.0)},
                _planted('R', -0.18, 0.04, 0.40, spread=4.0), _on_ball('L', -0.18, 0.04, -0.16, -34.0, spread=4.0),
                hips(0.0, -0.18, 0.04))
    ahead = (-0.3, -1.0)
    return [(0.0, stance()),
            (0.45, with_key_planted(hang(sag, 4.0))),
            (0.65, with_key_planted(hang(lift, 2.0), ahead)),
            (0.85, with_key_planted(hang(step, 6.0), ahead)),
            (1.15, with_key_planted(hang(kneel_body, 8.0), ahead)),
            (2.0, with_key_planted(hang(add(kneel_body, {'head': (6.0, 0.0, 0.0)}), 4.0), ahead))]


# Overlays: deltas from rest that start and end at zero; the game adds them on top of the base clip.
def clip_cast() -> list:
    # The key thrust forward like a warden's rod.
    thrust = pose(side('upperarm', 'R', x=58, z=10), side('forearm', 'R', x=-24), side('hand', 'R', x=-12),
                  side('upperarm', 'L', x=10), side('forearm', 'L', x=10), {'chest': (0.0, -10.0, 0.0), 'head': (-4.0, 0.0, 0.0)},
                  {'lantern_01': (-8.0, 0.0, 0.0)})
    return [(0.0, {}), (0.05, thrust), (0.11, add(thrust, side('hand', 'R', x=-4))), (0.3, {})]


def clip_strike() -> list:
    # A heavy backhand with the key: wind up across the body, sweep out to the right.
    wind = pose(side('upperarm', 'R', x=52, z=30), side('forearm', 'R', x=40), {'chest': (0.0, -18.0, 0.0), 'spine': (0.0, -8.0, 0.0)},
                {'lantern_01': (0.0, 0.0, 10.0)})
    sweep = pose(side('upperarm', 'R', x=40, z=-28), side('forearm', 'R', x=-20), {'chest': (0.0, 22.0, 0.0), 'spine': (0.0, 8.0, 0.0)},
                 {'lantern_01': (0.0, 0.0, -16.0), 'lantern_02': (0.0, 0.0, -8.0)})
    return [(0.0, {}), (0.1, wind), (0.19, sweep), (0.34, {})]


def clip_hit() -> list:
    flinch = pose({'spine': (-8.0, 0.0, 0.0), 'chest': (-6.0, 0.0, 0.0), 'head': (-12.0, 14.0, 0.0)}, sym('upperarm', z=8),
                  sym('forearm', x=10), {'lantern_01': (14.0, 0.0, 0.0), 'lantern_02': (8.0, 0.0, 0.0)})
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
OVERLAYS = ('cast', 'strike', 'hit')
SOLE_CHECK = GROUNDED
