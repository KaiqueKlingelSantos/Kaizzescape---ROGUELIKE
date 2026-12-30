"""Kaizz, the Last Weaver — reference hero (docs/characters/CHARACTER_ROSTER.md §2.1).

Young adult, slight build. An indigo patched coat, a rounded cowl with a long tail, a visible face, a loom
frame strapped to the left forearm with glowing warp threads, and a weaving shuttle held like a short baton
in the right hand (the shuttle replaced the spool staff after the similarity review, CHARACTER_DESIGN_GUIDELINES
§8). Every number here is the hero's data; the shared tools are in art/blender/kzs/.

Conventions: metres, Z up, the hero faces -Y, left is +X (CHARACTER_ASSET_PIPELINE.md §4).
"""
from __future__ import annotations

import math

from mathutils import Matrix, Vector

from kzs import anim, mesh, rig
from kzs.anim import add, hips, over, pose, side, sym
from kzs.mesh import MAT_ACCENT, MAT_BODY, MAT_EYES, Piece

NAME = 'kaizz'

# ------------------------------------------------------------------ palette (cell -> sRGB)
SKIN, LIPS, HAIR, COAT, LINING, LINEN, LEATHER, BRASS, WOOD, TROUSERS, TUNIC, BOOT, SCLERA, MOUTH, PATCH, PAPER, STEEL = range(17)
PALETTE = {
    SKIN: 0xb7845f, LIPS: 0x8e5a45, HAIR: 0x2f2333, COAT: 0x2b3f6b, LINING: 0x1b2747, LINEN: 0xd8ccb4,
    LEATHER: 0x5c3f2d, BRASS: 0xc9a85a, WOOD: 0x8c6a46, TROUSERS: 0x1e2537, TUNIC: 0x3b4c72, BOOT: 0x2c2421,
    SCLERA: 0xe9e3d6, MOUTH: 0x3a1b1e, PATCH: 0x5b74a3, PAPER: 0xe6dcc2, STEEL: 0x7d8aa1,
}
# Accent (threads, bobbin) and eyes come from src/data/characters.ts (accent 0x7cf3ff); the game rebuilds them.
ACCENT = 0x7cf3ff

FRONT = Vector((0, -1, 0))
UP = Vector((0, 0, 1))

PROPORTIONS = rig.Proportions(
    extras=[
        ('cowl_tail_01', (0, 0.15, 1.70), (0, 0.25, 1.50), 'head', (0, 0, 1)),
        ('cowl_tail_02', (0, 0.25, 1.50), (0, 0.30, 1.29), 'cowl_tail_01', (0, 0, 1)),
        ('cowl_tail_03', (0, 0.30, 1.29), (0, 0.32, 1.06), 'cowl_tail_02', (0, 0, 1)),
    ],
)
# The shuttle has a bone of its own at the grip, so that the game can put it away while the hand holds a weapon.
_J = rig.joints(PROPORTIONS)
_GRIP = (_J['wrist_R'] + Vector((-_J.arm_dir.x, _J.arm_dir.y, _J.arm_dir.z)) * (PROPORTIONS.palm * 0.55)
         + Vector((-_J.palm_normal.x, _J.palm_normal.y, _J.palm_normal.z)) * 0.035)
PROPORTIONS.extras.append(('shuttle', tuple(_GRIP), tuple(_GRIP + FRONT * 0.30), 'hand_R', (0, 0, 1)))

# Head shape (shared by the head, the face pieces and the cowl).
HEAD_C = Vector((0, -0.005, 1.718))
HEAD_R = Vector((0.105, 0.118, 0.139))
EYE_X, EYE_Z = 0.043, 1.722
EYE_R = 0.021
EYE_Y = -0.087


def head_front_y(x: float, z: float) -> float:
    """y of the head ellipsoid's front surface at (x, z) (before sculpting)."""
    k = 1 - (x / HEAD_R.x) ** 2 - ((z - HEAD_C.z) / HEAD_R.z) ** 2
    return HEAD_C.y - HEAD_R.y * math.sqrt(max(k, 0.0))


# ------------------------------------------------------------------ body (Skin modifier)
# Heel node drop below the ankle per LOD: the two Skin subdivision levels round the hull differently, so each is
# measured to put the heel's lowest point within a few millimetres above the floor (the rest sole is flat).
HEEL_DROP = (-0.092, -0.079)
BODY_BONES = [b for b in rig.SHARED_BONES if b != 'root']


def body(J: rig.Joints, lod: int) -> Piece:
    d, n, f = J.arm_dir, J.palm_normal, FRONT
    nodes: list[tuple] = []
    edges: list[tuple] = []

    def node(p, r) -> int:
        nodes.append((Vector(p), r if isinstance(r, tuple) else (r, r)))
        return len(nodes) - 1

    def link(a, b):
        edges.append((a, b))

    pelvis = node(J['pelvis'] + Vector((0, 0, -0.01)), (0.135, 0.1))
    spine = node(Vector((0, 0.005, 1.08)), (0.12, 0.092))
    chest = node(Vector((0, 0.0, 1.26)), (0.145, 0.1))
    upper = node(Vector((0, 0.005, 1.42)), (0.105, 0.078))
    neck = node(Vector((0, 0.01, 1.52)), 0.048)
    neck_top = node(Vector((0, 0.015, 1.62)), 0.043)
    for a, b in ((pelvis, spine), (spine, chest), (chest, upper), (upper, neck), (neck, neck_top)):
        link(a, b)
    for s in (1, -1):
        X = 'L' if s > 0 else 'R'
        ds = Vector((d.x * s, d.y, d.z))
        ns = Vector((n.x * s, n.y, n.z))
        sh = node(J['shoulder_' + X], 0.066)
        link(upper, sh)
        el = node(J['elbow_' + X], 0.052)
        link(sh, el)
        wr = node(J['wrist_' + X], 0.036)
        link(el, wr)
        palm = node(J['wrist_' + X] + ds * 0.05, 0.034)
        link(wr, palm)
        kn = node(J['knuckle_' + X], 0.03)
        link(palm, kn)
        # Fingers: index at the front, then middle, ring, little; slightly curled toward the palm.
        for off, length in ((0.022, 0.095), (0.0, 0.1), (-0.019, 0.094), (-0.035, 0.076)):
            base = J['knuckle_' + X] + f * off
            mid = base + ds * (length * 0.52) + ns * 0.004
            tip = base + ds * length + ns * 0.012
            b0 = node(base, 0.0115)
            b1 = node(mid, 0.0105)
            b2 = node(tip, 0.009)
            link(kn, b0)
            link(b0, b1)
            link(b1, b2)
        tb = J['wrist_' + X] + ds * 0.025 + f * 0.022 + ns * 0.012
        tdir = (ds * 0.55 + f * 0.7 + ns * 0.3).normalized()
        t0 = node(tb, 0.014)
        t1 = node(tb + tdir * 0.045, 0.012)
        t2 = node(tb + tdir * 0.083, 0.0095)
        link(palm, t0)
        link(t0, t1)
        link(t1, t2)
        hip = node(J['hip_' + X], 0.084)
        link(pelvis, hip)
        knee = node(J['knee_' + X], 0.06)
        link(hip, knee)
        calf = node(J['knee_' + X].lerp(J['ankle_' + X], 0.35) + Vector((0, 0.012, 0)), 0.058)
        link(knee, calf)
        ankle = node(J['ankle_' + X], 0.05)
        link(calf, ankle)
        # Sole nodes sit with their lowest point on z = 0 in the rest pose (criterion N5 starts from a flat sole).
        heel = node(J['ankle_' + X] + Vector((0, 0.042, HEEL_DROP[lod])), 0.04)
        link(ankle, heel)
        ball = node(J['ball_' + X] + Vector((0, 0, 0.003)), (0.056, 0.038))
        link(ankle, ball)
        toe = node(J['toe_' + X] + Vector((0, 0, 0.012)), 0.04)
        link(ball, toe)

    regions = [
        (J['neck'], J['head_top'], SKIN),
        (J['pelvis'], J['neck'], TUNIC),
    ]
    for X in 'LR':
        regions += [
            (J['shoulder_' + X], J['elbow_' + X], COAT),
            (J['elbow_' + X], J['wrist_' + X], LEATHER if X == 'L' else COAT),
            (J['wrist_' + X], J['knuckle_' + X] + (J['knuckle_' + X] - J['wrist_' + X]), SKIN),
            (J['hip_' + X], J['knee_' + X], TROUSERS),
            (J['knee_' + X], J['ankle_' + X], TROUSERS),
            (J['ankle_' + X], J['toe_' + X], BOOT),
        ]

    def region(c: Vector) -> int:
        if c.z < 0.15:
            return BOOT
        best = min(regions, key=lambda r: mesh_seg(c, r[0], r[1]))
        return best[2]

    p = mesh.skin('body', nodes, edges, levels=1 if lod == 0 else 0, region=region,
                  weights=[(b, 1.0) for b in BODY_BONES], adjacent=True)
    return p


def mesh_seg(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-12)))
    return (a + ab * t - p).length


# ------------------------------------------------------------------ head and face
def sculpt_head(v: Vector) -> Vector:
    """The head's shape on top of its ellipsoid (also applied to the hair cap, so the hair hugs the skull)."""
    rel = v - HEAD_C
    # Jaw: narrower and a little forward toward the chin.
    if v.z < 1.69:
        k = min(1.0, (1.69 - v.z) / 0.12)
        v.x *= 1 - 0.38 * k ** 1.4
        if v.y < HEAD_C.y:
            v.y -= 0.012 * k
    # Fuller cranium at the back.
    if rel.y > 0 and v.z > 1.70:
        v.y += 0.018 * (rel.y / HEAD_R.y)
    # Flatter face plane, then shallow eye sockets.
    if v.y < -0.07:
        v.y += 0.012 * ((-0.07 - v.y) / 0.05)
    for s in (1, -1):
        e = Vector((EYE_X * s, -0.1, EYE_Z))
        dd = (Vector((v.x, v.y, v.z)) - e).length
        if dd < 0.04 and v.y < -0.06:
            v.y += 0.009 * (1 - dd / 0.04)
    return v


def face_y(x: float, z: float) -> float:
    """y of the sculpted face surface at (x, z) (exact above the jaw)."""
    return sculpt_head(Vector((x, head_front_y(x, z), z))).y


def head(lod: int) -> Piece:
    segs, rings = (22, 16) if lod == 0 else (12, 9)
    p = mesh.ellipsoid('head', HEAD_C, HEAD_R, SKIN, segs=segs, rings=rings, weights='head')
    return mesh.bend(p, sculpt_head)


def hair(lod: int) -> list[Piece]:
    """A cap that hugs the skull under the cowl, with a soft hairline, and a fringe swept toward the right."""
    segs, rings = (24, 14) if lod == 0 else (12, 8)
    cap = mesh.ellipsoid('hair', HEAD_C, HEAD_R + Vector((0.0065, 0.0065, 0.0065)), HAIR, segs=segs, rings=rings, weights='head')
    mesh.bend(cap, sculpt_head)

    def keep(c: Vector) -> bool:
        if c.y > -0.02:
            return c.z > 1.60
        line = 1.795 - 0.045 * min(1.0, abs(c.x) / 0.1) ** 2 + 0.006 * math.sin(c.x * 70)
        return c.z > line

    out = [mesh.subset(cap, keep)]
    # Fringe: broad, flat locks lying on the forehead, all swept to the hero's right (-X), overlapping.
    locks = [(0.074, -0.016, 1.79, 0.024, 0.008), (0.044, -0.03, 1.772, 0.03, 0.01), (0.012, -0.036, 1.762, 0.032, 0.011),
             (-0.02, -0.032, 1.766, 0.03, 0.01), (-0.05, -0.024, 1.774, 0.027, 0.009), (-0.077, -0.012, 1.786, 0.022, 0.008)]
    if lod == 1:
        locks = locks[1::2]
    for x, dx, zt, w, th in locks:
        z0, zm = 1.868, (1.868 + zt) * 0.5 + 0.01
        xm = x + dx * 0.45
        # Root under the cowl, a full middle that stands off the forehead, a tip that curls slightly out.
        pts = [Vector((x, face_y(x, z0) + 0.008, z0)), Vector((xm, face_y(xm, zm) - 0.011, zm)),
               Vector((x + dx * 0.85, face_y(x + dx * 0.85, zt + 0.008) - 0.01, zt + 0.008)),
               Vector((x + dx, face_y(x + dx, zt) - 0.012, zt))]
        out.append(mesh.loft('hair_lock', pts, [(w, th), (w * 0.85, th * 0.85), (w * 0.4, th * 0.5), (0.002, 0.0015)], HAIR,
                             segs=7 if lod == 0 else 4, hint=(0, 1, 0), weights='head'))
    return out


def _rot_about(points: list[Vector], center: Vector, axis: Vector, deg: float) -> list[Vector]:
    m = Matrix.Rotation(math.radians(deg), 3, axis)
    return [center + m @ (v - center) for v in points]


def eyes(lod: int) -> list[Piece]:
    out: list[Piece] = []
    for s in (1, -1):
        e = Vector((EYE_X * s, EYE_Y, EYE_Z))
        if lod == 0:
            out.append(mesh.ellipsoid('sclera', e, (EYE_R, EYE_R, EYE_R), SCLERA, segs=12, rings=8, weights='head'))
            out.append(mesh.ellipsoid('iris', e + Vector((0, -0.0172, 0)), (0.0126, 0.0048, 0.0136), 0, segs=12, rings=6,
                                      mat=MAT_EYES, weights='head'))
            out.append(mesh.ellipsoid('pupil', e + Vector((0, -0.0204, 0.0005)), (0.0052, 0.0022, 0.006), HAIR, segs=8, rings=4,
                                      weights='head'))
        else:
            out.append(mesh.ellipsoid('iris', e + Vector((0, -0.012, 0)), (0.016, 0.01, 0.016), 0, segs=8, rings=5,
                                      mat=MAT_EYES, weights='head'))
    return out


# Lid angles (degrees about the eye's X axis; + closes the upper lid, + opens the lower lid).
UPPER_REST, LOWER_REST = -15.0, 38.0
LID_KEYS = {
    'blink': (68.0, 0.0),
    # Halfway lid for the code-driven blink: a straight morph of a 68 degree turn would pull the lid inside the
    # eyeball at mid-blink, so the blink goes rest -> blink_half -> blink (two 34 degree steps stay outside it).
    'blink_half': (34.0, 0.0),
    'expr_determined': (14.0, -10.0),
    'expr_hurt': (36.0, -16.0),
    'expr_joy': (10.0, -22.0),
    'expr_defeat': (30.0, 0.0),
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
            # Lash line along the lid's edge (dark, thicker on the upper lid): it defines the eye's shape at a
            # distance. Built on the unrotated edge, so it turns with the lid in every key.
            rl = EYE_R + 0.0048
            arc = [e + Vector((math.sin(math.radians(a)) * rl, -math.cos(math.radians(a)) * rl, 0.0))
                   for a in range(-78, 79, 13)]
            tk = 0.0021 if upper else 0.0011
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
    'expr_determined': (-0.0075, 0.002, 0.0),
    'expr_hurt': (0.009, -0.003, 0.0),
    'expr_joy': (0.004, 0.004, 0.003),
    'expr_defeat': (0.007, -0.006, 0.0),
    'expr_surprise': (0.012, 0.010, 0.004),
}


def brows() -> list[Piece]:
    out: list[Piece] = []
    for s in (1, -1):
        xs = [0.017, 0.043, 0.069]
        pts = [Vector((x * s, face_y(x, 1.770) - 0.003 + (0.004 if i == 2 else 0), 1.768 + (0.005 if i == 1 else 0)))
               for i, x in enumerate(xs)]
        p = mesh.loft('brow', pts, [(0.0042, 0.0058), (0.0042, 0.0056), (0.0032, 0.0036)], HAIR, segs=6, weights='head')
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


MOUTH_C = Vector((0, 0.0, 1.652))
MOUTH_W = 0.021


def mouth() -> Piece:
    c = Vector((0, face_y(0, MOUTH_C.z) + 0.0022, MOUTH_C.z))
    p = mesh.ellipsoid('mouth', c, (MOUTH_W, 0.005, 0.0032), MOUTH, segs=14, rings=6, weights='head')

    def follow(v: Vector) -> Vector:
        v.y += 0.0042 * (v.x / MOUTH_W) ** 2
        return v

    mesh.bend(p, follow)
    base = [v.copy() for v in p.verts]

    def shaped(fn) -> list[Vector]:
        out = []
        for v in base:
            u = v.x / MOUTH_W
            out.append(fn(v.copy(), u))
        return out

    def joy(v, u):
        v.x *= 1.12
        v.z = c.z + (v.z - c.z) * 1.7 + 0.011 * u * u - 0.002
        return v

    def defeat(v, u):
        v.z = c.z + (v.z - c.z) * 0.9 - 0.007 * u * u + 0.002
        return v

    def surprise(v, u):
        v.x *= 0.58
        v.z = c.z + (v.z - c.z) * 3.4 - 0.002
        return v

    def hurt(v, u):
        v.x *= 1.1
        v.z = c.z + (v.z - c.z) * 1.9 - 0.006 * u * u + 0.003 * u
        return v

    def determined(v, u):
        v.x *= 1.05
        v.z = c.z + (v.z - c.z) * 0.55 - 0.0015 * u * u
        return v

    p.keys = {'expr_joy': shaped(joy), 'expr_defeat': shaped(defeat), 'expr_surprise': shaped(surprise),
              'expr_hurt': shaped(hurt), 'expr_determined': shaped(determined)}
    return p


def nose() -> Piece:
    """A small wedge: a narrow bridge between the eyes widening to a rounded tip."""
    pts = [Vector((0, face_y(0, 1.738) + 0.004, 1.738)), Vector((0, face_y(0, 1.716) - 0.003, 1.716)),
           Vector((0, face_y(0, 1.697) - 0.0105, 1.697)), Vector((0, face_y(0, 1.686) - 0.0085, 1.686)),
           Vector((0, face_y(0, 1.684) + 0.002, 1.684))]
    radii = [(0.005, 0.004), (0.0065, 0.0055), (0.0105, 0.0075), (0.0095, 0.006), (0.005, 0.003)]
    return mesh.loft('nose', pts, radii, SKIN, segs=10, hint=(0, 1, 0), weights='head')


# ------------------------------------------------------------------ cowl
# Cowl profile: (z, rx, ry, dy) from the crown to the capelet hem, interpolated between rows.
COWL_PROFILE = [
    (1.905, 0.0, 0.0, 0.016), (1.895, 0.062, 0.072, 0.016), (1.872, 0.112, 0.128, 0.012), (1.825, 0.142, 0.158, 0.010),
    (1.755, 0.152, 0.168, 0.010), (1.685, 0.148, 0.166, 0.012), (1.625, 0.138, 0.158, 0.015), (1.572, 0.140, 0.152, 0.018),
    (1.528, 0.182, 0.158, 0.02), (1.484, 0.232, 0.172, 0.018), (1.442, 0.262, 0.186, 0.014), (1.385, 0.274, 0.194, 0.012),
]
# Face opening: an oval in (angle from the front, height).
OPEN_HALF_DEG, OPEN_Z, OPEN_HALF_H = 50.0, 1.712, 0.152


def _cowl_row(z: float) -> tuple[float, float, float]:
    rows = COWL_PROFILE
    for (z0, *a), (z1, *b) in zip(rows, rows[1:]):
        if z1 <= z <= z0:
            t = (z0 - z) / (z0 - z1)
            t = t * t * (3 - 2 * t) * 0.35 + t * 0.65
            return tuple(x + (y - x) * t for x, y in zip(a, b))
    return tuple(rows[-1][1:])


def cowl(lod: int) -> list[Piece]:
    """Rounded cowl with an oval face opening built into its rows (a smooth edge, not cut from a grid), a closed
    crown and a short capelet over the shoulders with a pointed, notched hem."""
    n = 24 if lod == 0 else 16
    z_top, z_hem = COWL_PROFILE[1][0], COWL_PROFILE[-1][0]
    nrows = 18 if lod == 0 else 11
    zs = [z_top + (z_hem - z_top) * (i / (nrows - 1)) ** 1.08 for i in range(nrows)]
    verts: list[Vector] = []
    faces: list[tuple] = []
    for z in zs:
        rx, ry, dy = _cowl_row(z)
        k = 1 - ((z - OPEN_Z) / OPEN_HALF_H) ** 2
        a0 = math.radians(OPEN_HALF_DEG) * math.sqrt(k) if k > 0 else 0.0
        for j in range(n + 1):
            a = a0 + (2 * math.pi - 2 * a0) * j / n
            verts.append(Vector((math.sin(a) * rx, -math.cos(a) * ry + dy, z)))
    for i in range(nrows - 1):
        for j in range(n):
            a, b = i * (n + 1) + j, i * (n + 1) + j + 1
            faces.append((a, b, b + n + 1, a + n + 1))
    apex = len(verts)
    verts.append(Vector((0, COWL_PROFILE[0][3], COWL_PROFILE[0][0])))
    for j in range(n):
        faces.append((apex, j + 1, j))
    # The opening's edge rolls slightly inward, like a hem folded around the face.
    for i, z in enumerate(zs):
        if abs(z - OPEN_Z) < OPEN_HALF_H:
            for j in (0, n):
                v = verts[i * (n + 1) + j]
                v.x *= 0.93
                v.y += 0.006
    # Capelet hem: a dip to a point at the front, longer at the back, every other panel notched.
    last = (nrows - 1) * (n + 1)
    for j in range(n + 1):
        v = verts[last + j]
        a = 2 * math.pi * j / n
        front = (1 + math.cos(a)) * 0.5
        v.z -= 0.05 * front ** 4 + 0.03 * (1 - front)
        if j % 2 == 1:
            v.z += 0.022
    # Outward faces (rows run downward, so the quads above wind inward).
    faces = [tuple(reversed(f)) for f in faces]
    hood = mesh.piece('cowl', verts, faces, COAT,
                      weights=[('head', 1.0), ('neck', 0.9), ('chest', 1.0), ('clavicle_L', 0.8), ('clavicle_R', 0.8)])
    mesh.with_modifiers(hood, [('WELD', {'merge_threshold': 1e-5}),
                               ('SOLIDIFY', {'thickness': 0.014, 'offset': -1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                             'use_even_offset': True})])
    # Tail: wide and flat, down the back along the tail bones.
    tail_pts = [(0, 0.15, 1.74), (0, 0.235, 1.58), (0, 0.285, 1.40), (0, 0.31, 1.22), (0, 0.325, 1.06)]
    tail = mesh.loft('cowl_tail', tail_pts, [(0.085, 0.03), (0.07, 0.026), (0.05, 0.02), (0.032, 0.014), (0.008, 0.006)], COAT,
                     segs=10 if lod == 0 else 6, hint=(0, 0, 1),
                     weights=[('head', 1.0), ('cowl_tail_01', 1.0), ('cowl_tail_02', 1.0), ('cowl_tail_03', 1.0)], adjacent=True)
    return [hood, tail]


# ------------------------------------------------------------------ coat, belt, accessories
def coat(lod: int) -> Piece:
    segs = 26 if lod == 0 else 14
    profile = [
        (1.47, 0.13, 0.10), (1.42, 0.205, 0.128), (1.30, 0.195, 0.132), (1.16, 0.172, 0.124),
        (1.03, 0.184, 0.134), (0.93, 0.222, 0.166), (0.76, 0.272, 0.204), (0.58, 0.322, 0.242),
    ]
    p = mesh.lathe('coat', profile, COAT, segs=segs, gap=math.radians(58), gap_below=1.10,
                   weights=[('spine', 1.0), ('chest', 1.0), ('hips', 1.0), ('thigh_L', 0.7), ('thigh_R', 0.7),
                            ('clavicle_L', 0.6), ('clavicle_R', 0.6)])
    # Jagged, asymmetric hem: longer at the back and on the left, every other panel notched.
    last = (len(profile) - 1) * segs
    for k in range(segs):
        v = p.verts[last + k]
        a = 2 * math.pi * k / segs
        back = (1 - math.cos(a)) * 0.5            # 0 at the front, 1 at the back
        left = max(0.0, math.sin(a))
        v.z -= 0.07 * back + 0.035 * left
        if k % 2 == 1:
            v.z += 0.035
    # Patches: a few panels in a faded lighter cloth.
    cells = []
    for f in p.faces:
        cen = sum((p.verts[i] for i in f), Vector()) / len(f)
        patched = (0.04 < cen.x < 0.13 and cen.y > 0.05 and 0.82 < cen.z < 0.95) or \
                  (-0.24 < cen.x < -0.16 and -0.05 < cen.y < 0.08 and 0.66 < cen.z < 0.8) or \
                  (0.1 < cen.x < 0.2 and cen.y < -0.05 and 1.22 < cen.z < 1.34)
        cells.append(PATCH if patched else COAT)
    p.cells = cells
    mesh.with_modifiers(p, [('SOLIDIFY', {'thickness': 0.012, 'offset': -1.0, 'material_offset': 1, 'material_offset_rim': 1,
                                          'use_even_offset': True})])
    # Solidify gives the inner shell the next cell (COAT -> LINING); a patch's inside is lining too.
    p.cells = [LINING if c == PATCH + 1 else c for c in p.cells]
    return p


def belt(lod: int) -> list[Piece]:
    seg = 28 if lod == 0 else 16
    out = [mesh.torus('belt', (0, 0.0, 1.025), (0.188, 0.14), 0.015, LEATHER, segs=seg, tube_segs=5,
                      weights=[('hips', 1.0), ('spine', 1.0)]),
           mesh.box('buckle', (0, -0.152, 1.025), (0.046, 0.012, 0.042), BRASS, bevel=0.004 if lod == 0 else 0, weights='hips')]
    # The broken Loom ring on the left hip (a brass ring with a gap).
    ring = mesh.torus('loom_ring', (0.188, -0.06, 0.955), 0.045, 0.0075, BRASS, segs=18 if lod == 0 else 10, tube_segs=5,
                      arc=math.radians(295), start=math.radians(-30), rot=Matrix.Rotation(math.pi / 2, 3, 'Y'), weights='hips')
    out.append(ring)
    # Satchel of sigil cards on the right hip.
    out.append(mesh.box('satchel', (-0.205, 0.03, 0.905), (0.07, 0.15, 0.13), LEATHER, bevel=0.012 if lod == 0 else 0, weights='hips'))
    out.append(mesh.box('satchel_flap', (-0.243, 0.03, 0.94), (0.012, 0.156, 0.075), LEATHER, bevel=0.004 if lod == 0 else 0, weights='hips'))
    if lod == 0:
        for i, dy in enumerate((-0.035, 0.0, 0.035)):
            out.append(mesh.box('card', (-0.2, 0.03 + dy, 0.982 + 0.006 * (i % 2)), (0.045, 0.006, 0.04), PAPER, weights='hips'))
    return out


def leg_radius(J: rig.Joints, X: str, z: float) -> float:
    """Approximate trouser radius at height z (follows the Skin nodes of body())."""
    knee, ankle = J['knee_' + X], J['ankle_' + X]
    calf_z = knee.z + (ankle.z - knee.z) * 0.35
    if z >= calf_z:
        t = (knee.z - z) / (knee.z - calf_z)
        return 0.06 + (0.058 - 0.06) * t
    t = (calf_z - z) / (calf_z - ankle.z)
    return 0.058 + (0.05 - 0.058) * t


def wraps(J: rig.Joints, lod: int) -> list[Piece]:
    """Linen bands around the shins (over the trousers), boot cuffs, and the right sleeve cuff."""
    out: list[Piece] = []
    heights = (0.2, 0.29, 0.38) if lod == 0 else (0.25, 0.36)
    for X in 'LR':
        a = J['ankle_' + X]
        for i, z in enumerate(heights):
            t = (J['knee_' + X].z - z) / (J['knee_' + X].z - a.z)
            c = J['knee_' + X].lerp(a, t) + Vector((0, 0.006, 0))
            tilt = Matrix.Rotation(math.radians(9 if i % 2 == 0 else -7), 3, 'X')
            out.append(mesh.torus('wrap', c, leg_radius(J, X, z) + 0.002, 0.009, LINEN, segs=12 if lod == 0 else 10, tube_segs=4,
                                  rot=tilt, weights=[('shin_' + X, 1.0)]))
        cuff = J['ankle_' + X] + Vector((0, 0.0, 0.07))
        out.append(mesh.torus('boot_cuff', cuff, leg_radius(J, X, cuff.z) + 0.004, 0.014, LEATHER, segs=12 if lod == 0 else 10,
                              tube_segs=4, weights=[('shin_' + X, 1.0)]))
    # Right sleeve cuff (the left forearm is the loom).
    w = J['wrist_R']
    d = Vector((-J.arm_dir.x, J.arm_dir.y, J.arm_dir.z))
    rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix()
    out.append(mesh.torus('cuff', w - d * 0.03, 0.043, 0.011, LINING, segs=16 if lod == 0 else 10, tube_segs=4, rot=rot,
                          weights='forearm_R'))
    return out


# ------------------------------------------------------------------ the loom forearm (left) and the shuttle (right)
def _frame(d: Vector, f: Vector) -> Matrix:
    """Rotation whose columns are (d, f, d x f): box local X along d, Y along f (right-handed)."""
    z = d.cross(f)
    return Matrix((d, f, z)).transposed()


def loom(J: rig.Joints, lod: int) -> list[Piece]:
    d, n, f = J.arm_dir, J.palm_normal, FRONT
    o = -n                                         # out of the back of the forearm
    e, w = J['elbow_L'], J['wrist_L']
    R = _frame(d, f)
    bev = 0.003 if lod == 0 else 0.0
    out: list[Piece] = []
    L = (w - e).length
    mid = e + d * (L * 0.5)
    for s in (1, -1):
        out.append(mesh.box('loom_rail', mid + o * 0.056 + f * (0.046 * s), (L * 0.94, 0.014, 0.014), BRASS, rot=R, bevel=bev, weights='forearm_L'))
    for t in (0.04, L - 0.01):
        out.append(mesh.box('loom_bar', e + d * t + o * 0.056, (0.022, 0.118, 0.022), WOOD, rot=R, bevel=bev, weights='forearm_L'))
        out.append(mesh.box('loom_post', e + d * t + o * 0.034, (0.016, 0.03, 0.03), BRASS, rot=R, weights='forearm_L'))
    out.append(mesh.box('loom_heddle', e + d * (L * 0.42) + o * 0.064, (0.008, 0.104, 0.008), STEEL, rot=R, weights='forearm_L'))
    threads = (-0.032, -0.016, 0.0, 0.016, 0.032) if lod == 0 else (-0.03, 0.0, 0.03)
    for y in threads:
        out.append(mesh.box('warp', mid + d * 0.015 + o * 0.06 + f * y, (L * 0.86, 0.0045, 0.0045), 0, rot=R, mat=MAT_ACCENT,
                            weights='forearm_L'))
    rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix()
    for t in (0.07, L - 0.05):
        out.append(mesh.torus('loom_strap', e + d * t, 0.047, 0.0075, LEATHER, segs=12 if lod == 0 else 10, tube_segs=4, rot=rot,
                              weights='forearm_L'))
    return out


def shuttle(J: rig.Joints, lod: int) -> list[Piece]:
    d = Vector((-J.arm_dir.x, J.arm_dir.y, J.arm_dir.z))        # right arm direction
    n = Vector((-J.palm_normal.x, J.palm_normal.y, J.palm_normal.z))
    grip = J['wrist_R'] + d * (J.p.palm * 0.55) + n * 0.035
    s = FRONT
    back, ahead = 0.12, 0.30
    a = grip - s * back
    pts = [a + s * t for t in (0.03, 0.08, 0.17, 0.27, 0.35, 0.39)]
    radii = [(0.011, 0.009), (0.02, 0.016), (0.027, 0.021), (0.027, 0.021), (0.02, 0.016), (0.011, 0.009)]
    segs = 10 if lod == 0 else 6
    out = [mesh.loft('shuttle', pts, radii, WOOD, segs=segs, hint=tuple(d), weights='shuttle')]
    for p0, p1 in ((a + s * 0.035, a), (a + s * 0.385, a + s * (back + ahead))):
        out.append(mesh.loft('shuttle_tip', [p0, p0.lerp(p1, 0.6), p1], [(0.011, 0.009), (0.006, 0.005), (0.0012, 0.0012)], BRASS,
                             segs=segs, hint=tuple(d), weights='shuttle'))
    bob = grip + s * 0.11
    out.append(mesh.ellipsoid('bobbin', bob, (0.031, 0.06, 0.031), 0, segs=12 if lod == 0 else 8, rings=7 if lod == 0 else 5,
                              mat=MAT_ACCENT, weights='shuttle'))
    return out


# ------------------------------------------------------------------ assembly
def pieces(lod: int) -> list[Piece]:
    J = rig.joints(PROPORTIONS)
    out: list[Piece] = [body(J, lod), head(lod)]
    out += eyes(lod)
    if lod == 0:
        out += lids() + brows() + [mouth(), nose()]
    out += hair(lod)
    out += cowl(lod)
    out.append(coat(lod))
    out += belt(lod)
    out += wraps(J, lod)
    out += loom(J, lod)
    out += shuttle(J, lod)
    return out


EXPRESSIONS = ('expr_determined', 'expr_hurt', 'expr_joy', 'expr_defeat', 'expr_surprise', 'blink', 'blink_half')


# ------------------------------------------------------------------ clips (CHARACTER_ANIMATION_GUIDELINES.md §3)
# Degrees from the rest A-pose in each bone's local axes (+X bends forward, +Z raises an arm sideways, the knee
# bends with -X, +X on a foot lifts the toes). Written in left-side terms; `sym`/`side` mirror the right side.
TAIL = ('cowl_tail_01', 'cowl_tail_02', 'cowl_tail_03')


def tail(a: float, b: float, c: float) -> dict:
    return {TAIL[0]: (a, 0.0, 0.0), TAIL[1]: (b, 0.0, 0.0), TAIL[2]: (c, 0.0, 0.0)}


GRIP = pose(sym('fingers_01', x=35), sym('fingers_02', x=40), sym('index_01', x=25), sym('index_02', x=30),
            sym('thumb_01', x=12), sym('thumb_02', x=10))
LOOM_GUARD = pose(side('upperarm', 'L', x=34, y=-20, z=-28), side('forearm', 'L', x=88), side('hand', 'L', x=-6))
STANCE = pose(
    {'spine': (4.0, 0.0, 0.0), 'chest': (2.0, 0.0, 0.0), 'neck': (-3.0, 0.0, 0.0), 'head': (-2.0, 0.0, 0.0)},
    side('clavicle', 'L', z=-3), side('clavicle', 'R', z=-3),
    side('upperarm', 'L', x=22, y=-18, z=-31), side('forearm', 'L', x=72), side('hand', 'L', x=4),
    side('upperarm', 'R', x=6, z=-38), side('forearm', 'R', x=24), side('hand', 'R', x=6),
    GRIP, sym('thigh', z=3.0), sym('foot', z=0.0), tail(-4, 6, 8), hips(0.0, 0.0008, 0.0),
)


def _weight_shift(d: float) -> dict:
    """Hips `d` metres toward the left (+X) with the thighs counter-rotated so the feet stay planted."""
    a = math.degrees(math.atan2(d, 0.805))
    return pose(hips(d, 0.0, 0.0), side('thigh', 'L', z=-a), side('thigh', 'R', z=a))


def clip_idle() -> list:
    breathe = add(STANCE, {'chest': (-2.5, 0.0, 0.0), 'neck': (1.5, 0.0, 0.0)}, sym('clavicle', z=2.0), tail(2, -2, -3),
                  _weight_shift(0.009))
    shift = add(STANCE, {'spine': (0.0, 0.0, -1.5)}, _weight_shift(-0.008), {'head': (0.0, 4.0, 0.0)})
    return [(0.0, STANCE), (1.1, breathe), (2.2, shift)]


def clip_idle_flourish() -> list:
    lift = over(STANCE, side('upperarm', 'L', x=58, y=-30, z=-12), side('forearm', 'L', x=98), side('hand', 'L', x=-14),
                {'head': (8.0, 10.0, 0.0)})
    reach = over(lift, side('upperarm', 'R', x=52, y=12, z=-24), side('forearm', 'R', x=96), side('hand', 'R', x=-10))
    pluck = over(reach, side('hand', 'R', x=18), side('forearm', 'R', x=104))
    return [(0.0, STANCE), (0.45, lift), (0.85, reach), (1.05, pluck), (1.2, reach), (1.7, lift), (2.4, STANCE)]


# Run: 0.6 s, two mirrored steps of 9 frames. In each step the left leg takes a 3-frame stance (heel contact, the
# knee taking the weight with the hips lowest, heel rising, toe-off on the ball) and both feet fly for the rest.
# Every stance frame is keyed with `leg_ik`, so the sole meets the floor and travels back at about 0.2 m a frame:
# 6.0 m/s at playback rate 1 (the game scales the rate from it, CHARACTER_ANIMATION_GUIDELINES.md §4). The swing
# leg is posed by hand.
RUN_STEP = 9 / anim.FPS
RUN_KEYS = (  # (frame in the step, hips up, left leg, right leg); a leg is ('ankle', fwd, z, pitch) on the floor,
    #          ('ball', fwd, pitch) heel up on the ball, or (thigh, shin, foot) degrees in the air
    (0, -0.05, ('ankle', 0.28, 0.0955, 6.0), (-18.0, -78.0, -18.0)),
    (1, -0.07, ('ankle', 0.06, 0.095, 0.0), (2.0, -102.0, -14.0)),
    (2, -0.05, ('ball', -0.03, -10.0), (26.0, -112.0, -10.0)),
    (3, -0.02, ('ball', -0.245, -34.0), (48.0, -88.0, -4.0)),
    (6, 0.0, (-24.0, -62.0, -26.0), (46.0, -40.0, 6.0)),
)


SOLE_CLEARANCE = 0.004   # metres added to every planted target: the rotated sole hull dips a few mm below the joints


def _leg(J: dict, s: str, up: float, spec: tuple) -> dict:
    if spec[0] == 'ankle':
        _, fwd, z, pitch = spec
        return pose(anim.leg_ik(J, s, up, 0.0, fwd, z + SOLE_CLEARANCE, pitch, spread=2.0), side('toe', s, x=0.0))
    if spec[0] == 'ball':
        _, ball_fwd, pitch = spec
        fwd, z = anim.ankle_on_ball(J, s, ball_fwd, pitch)
        z += SOLE_CLEARANCE
        return pose(anim.leg_ik(J, s, up, 0.0, fwd, z, pitch, spread=2.0), side('toe', s, x=-pitch))
    return pose(side('thigh', s, x=spec[0], z=2.0), side('shin', s, x=spec[1]), side('foot', s, x=spec[2]),
                side('toe', s, x=0.0))


def clip_run() -> list:
    J = rig.joints(PROPORTIONS)
    body = pose({'spine': (12.0, 0.0, 0.0), 'chest': (4.0, 0.0, 0.0), 'neck': (-6.0, 0.0, 0.0), 'head': (-8.0, 0.0, 0.0)},
                LOOM_GUARD, GRIP)
    keys = []
    for step in (0, 1):
        for i, (frame, up, left, right) in enumerate(RUN_KEYS):
            legs = pose(_leg(J, 'L', up, left), _leg(J, 'R', up, right), hips(0.0, up, 0.0))
            if step:
                legs = anim.mirror_pose(legs)
            # The shuttle arm swings against the right leg (forward while that leg is back); the loom arm guards.
            r_thigh = legs['thigh_R'][0]
            arm_x = 8.0 - 0.75 * r_thigh
            arm = pose(side('upperarm', 'R', x=arm_x, z=-34), side('forearm', 'R', x=48 + 0.4 * arm_x), side('hand', 'R', x=4))
            twist = {'chest': (4.0, -0.2 * arm_x, 0.0)}
            sway = tail(22 + (6 if i % 2 else 0), 18 + (4 if i % 2 else -4), 14 + (-4 if i % 2 else 6))
            keys.append((step * RUN_STEP + frame / anim.FPS, pose(body, legs, arm, twist, sway)))
    return keys


def clip_dash() -> list:
    # Push off the right ball, a low glide with the lead foot skimming the floor and the trail leg stretched back,
    # then the left foot plants and the body rises back to the stance.
    J = rig.joints(PROPORTIONS)
    up, fwd = -0.09, 0.04
    lean = {'spine': (30.0, 0.0, 0.0), 'chest': (8.0, 0.0, 0.0), 'neck': (-12.0, 0.0, 0.0), 'head': (-14.0, 0.0, 0.0)}
    arms = pose(sym('upperarm', x=-38, z=-18), sym('forearm', x=30), GRIP)
    rf, rz = anim.ankle_on_ball(J, 'R', -0.12, -26.0)
    rz += SOLE_CLEARANCE
    push = pose({'spine': (16.0, 0.0, 0.0), 'chest': (4.0, 0.0, 0.0), 'neck': (-6.0, 0.0, 0.0), 'head': (-6.0, 0.0, 0.0)},
                side('thigh', 'L', x=40, z=3), side('shin', 'L', x=-56), side('foot', 'L', x=8),
                anim.leg_ik(J, 'R', -0.05, 0.02, rf, rz, -26.0, spread=3.0), side('toe', 'R', x=26.0),
                sym('upperarm', x=-18, z=-24), sym('forearm', x=26), GRIP, tail(20, 14, 10), hips(0.0, -0.05, 0.02))
    lunge = pose(lean, anim.leg_ik(J, 'L', up, fwd, 0.36, 0.13, 10.0, spread=4.0),
                 anim.leg_ik(J, 'R', up, fwd, -0.40, 0.212, -38.0, spread=4.0), side('toe', 'R', x=0.0),
                 arms, tail(48, 30, 20), hips(0.0, up, fwd))
    land = pose({'spine': (16.0, 0.0, 0.0), 'chest': (4.0, 0.0, 0.0), 'neck': (-6.0, 0.0, 0.0), 'head': (-6.0, 0.0, 0.0)},
                anim.leg_ik(J, 'L', -0.06, 0.02, 0.12, 0.095 + SOLE_CLEARANCE, 0.0, spread=3.0),
                side('thigh', 'R', x=-10, z=3), side('shin', 'R', x=-52), side('foot', 'R', x=-20), side('toe', 'R', x=0.0),
                sym('upperarm', x=-10, z=-28), sym('forearm', x=30), GRIP, tail(24, 18, 16), hips(0.0, -0.06, 0.02))
    settle = pose({'spine': (11.0, 0.0, 0.0), 'chest': (3.0, 0.0, 0.0), 'neck': (-4.0, 0.0, 0.0), 'head': (-4.0, 0.0, 0.0)},
                  anim.leg_ik(J, 'L', -0.03, 0.01, 0.05, 0.095 + SOLE_CLEARANCE, 0.0, spread=3.0),
                  anim.leg_ik(J, 'R', -0.03, 0.01, -0.07, 0.128, -8.0, spread=3.0), sym('toe', x=0.0),
                  sym('upperarm', x=0, z=-32), sym('forearm', x=28), GRIP, tail(10, 12, 12), hips(0.0, -0.03, 0.01))
    return [(0.0, STANCE), (1 / anim.FPS, push), (2 / anim.FPS, lunge), (6 / anim.FPS, add(lunge, tail(8, 10, 12))),
            (8 / anim.FPS, land), (9 / anim.FPS, settle), (0.32, add(STANCE, {'spine': (8.0, 0.0, 0.0)}))]


def _planted(J: dict, s: str, up: float, fwd: float, ankle_fwd: float, spread: float = 3.0) -> dict:
    """A flat foot on the floor at `ankle_fwd` with the hips moved by (up, fwd)."""
    return pose(anim.leg_ik(J, s, up, fwd, ankle_fwd, 0.095 + SOLE_CLEARANCE, 0.0, spread=spread), side('toe', s, x=0.0))


def _on_ball(J: dict, s: str, up: float, fwd: float, ball_fwd: float, pitch: float, spread: float = 3.0) -> dict:
    """Heel up, the ball on the floor at `ball_fwd`, toes flat."""
    af, az = anim.ankle_on_ball(J, s, ball_fwd, pitch)
    return pose(anim.leg_ik(J, s, up, fwd, af, az + SOLE_CLEARANCE, pitch, spread=spread), side('toe', s, x=-pitch))


def clip_death() -> list:
    # The thread snaps: a jolt back, the knees give (feet still planted), then a fall onto the right side with the
    # lower arm stretched along the floor past the head and the upper arm draped forward over the body.
    J = rig.joints(PROPORTIONS)
    jolt = add(STANCE, {'spine': (-14.0, 0.0, 0.0), 'chest': (-8.0, 0.0, 0.0), 'head': (-18.0, 0.0, 0.0)}, sym('upperarm', z=12))
    up, fwd = -0.36, -0.04
    buckle = pose({'spine': (24.0, 0.0, 6.0), 'chest': (10.0, 0.0, 0.0), 'head': (20.0, 0.0, 0.0)},
                  _planted(J, 'L', up, fwd, 0.04, spread=6.0), _planted(J, 'R', up, fwd, 0.04, spread=6.0),
                  sym('upperarm', x=10, z=-30), sym('forearm', x=20), GRIP, tail(10, 10, 10), hips(0.0, up, fwd))
    fall = pose({'hips': (8.0, 0.0, 84.0), 'spine': (10.0, 0.0, 12.0), 'chest': (4.0, 0.0, 6.0), 'head': (10.0, 14.0, 10.0)},
                sym('thigh', x=48, z=4), sym('shin', x=-70), sym('foot', x=-10),
                side('upperarm', 'L', x=44, z=-40), side('forearm', 'L', x=36), side('hand', 'L', x=10),
                side('upperarm', 'R', x=24, z=140), side('forearm', 'R', x=24), side('hand', 'R', x=-10),
                GRIP, tail(-10, -14, -10), hips(-0.06, -0.603, 0.0))
    rest = add(fall, {'head': (4.0, 0.0, 6.0)}, tail(-4, -6, -4))
    return [(0.0, STANCE), (0.12, jolt), (0.48, buckle), (0.86, fall), (1.2, rest)]


def clip_entrance() -> list:
    # Steps in from 0.32 m behind the spot: left foot planted forward, right steps through and plants on the spot,
    # the left joins it. Planted feet keep their floor position from key to key.
    J = rig.joints(PROPORTIONS)
    out = pose(add(STANCE, {'spine': (18.0, 0.0, 0.0), 'head': (16.0, 0.0, 0.0)}, sym('upperarm', z=-6)),
               _planted(J, 'L', -0.035, -0.32, -0.12), _on_ball(J, 'R', -0.035, -0.32, -0.30, -24.0),
               hips(0.0, -0.035, -0.32))
    step_l = pose(add(STANCE, {'spine': (10.0, 0.0, 0.0)}), _planted(J, 'L', -0.015, -0.16, -0.12),
                  side('thigh', 'R', x=18, z=2), side('shin', 'R', x=-58), side('foot', 'R', x=-8), side('toe', 'R', x=0.0),
                  hips(0.0, -0.015, -0.16))
    step_r = pose(add(STANCE, {'spine': (6.0, 0.0, 0.0)}), _planted(J, 'R', -0.03, -0.05, 0.0),
                  _on_ball(J, 'L', -0.03, -0.05, 0.015, -22.0), hips(0.0, -0.03, -0.05))
    join = pose(add(STANCE, {'spine': (5.0, 0.0, 0.0)}), _planted(J, 'R', -0.012, -0.015, 0.0),
                side('thigh', 'L', x=14, z=3), side('shin', 'L', x=-40), side('foot', 'L', x=14), side('toe', 'L', x=0.0),
                hips(0.0, -0.012, -0.015))
    settle = add(STANCE, side('forearm', 'L', x=10), {'chest': (-3.0, 0.0, 0.0)})
    return [(0.0, out), (0.45, step_l), (0.85, step_r), (1.0, join), (1.15, settle), (1.4, STANCE)]


def clip_select() -> list:
    raise_ = over(STANCE, side('upperarm', 'L', x=64, y=-34, z=-8), side('forearm', 'L', x=104), side('hand', 'L', x=-16),
                  {'chest': (-4.0, 8.0, 0.0), 'head': (-4.0, -6.0, 0.0)})
    return [(0.0, STANCE), (0.35, raise_), (0.8, add(raise_, side('hand', 'L', x=4))), (1.2, STANCE)]


def clip_victory() -> list:
    taut = pose({'spine': (-6.0, 0.0, 0.0), 'chest': (-6.0, 0.0, 0.0), 'head': (-10.0, 0.0, 0.0)},
                sym('upperarm', x=26, z=36), sym('forearm', x=34), sym('hand', x=-10), GRIP, sym('thigh', z=7),
                tail(-8, 4, 8), hips(0.0, 0.0, 0.0))
    pull = add(taut, sym('upperarm', z=6), sym('forearm', x=-12))
    return [(0.0, STANCE), (0.4, taut), (0.7, pull), (1.2, taut), (2.2, add(taut, {'head': (-4.0, 0.0, 0.0)}))]


def clip_defeat() -> list:
    sag = add(STANCE, {'spine': (14.0, 0.0, 0.0), 'head': (18.0, 0.0, 0.0)}, sym('upperarm', z=-8))
    # Down on the right knee: the left foot planted ahead, the right toes tucked under on the floor behind.
    J = rig.joints(PROPORTIONS)
    up, fwd = -0.42, 0.06
    kneel = pose({'spine': (28.0, 0.0, 0.0), 'chest': (8.0, 0.0, 0.0), 'neck': (14.0, 0.0, 0.0), 'head': (24.0, 0.0, 0.0)},
                 _planted(J, 'L', up, fwd, 0.44, spread=4.0),
                 side('thigh', 'R', x=4, z=4), side('shin', 'R', x=-118), side('foot', 'R', x=-40), side('toe', 'R', x=40),
                 sym('upperarm', x=14, z=-40), sym('forearm', x=12), sym('fingers_01', x=10), tail(6, 4, 2),
                 hips(0.0, up, fwd))
    return [(0.0, STANCE), (0.5, sag), (1.1, kneel), (2.0, add(kneel, {'head': (6.0, 0.0, 0.0)}))]


# Overlays: deltas from rest that start and end at zero; the game adds them on top of the base clip.
def clip_cast() -> list:
    thrust = pose(side('upperarm', 'R', x=66, z=12), side('forearm', 'R', x=-22), side('hand', 'R', x=-12),
                  side('upperarm', 'L', x=14), side('forearm', 'L', x=12), {'chest': (0.0, -10.0, 0.0), 'head': (-4.0, 0.0, 0.0)})
    return [(0.0, {}), (0.05, thrust), (0.11, add(thrust, side('hand', 'R', x=-4))), (0.3, {})]


def clip_strike() -> list:
    wind = pose(side('upperarm', 'L', x=40, z=26), side('forearm', 'L', x=-30), {'chest': (0.0, 18.0, 0.0), 'spine': (0.0, 8.0, 0.0)})
    sweep = pose(side('upperarm', 'L', x=52, z=-34), side('forearm', 'L', x=-46), {'chest': (0.0, -22.0, 0.0), 'spine': (0.0, -8.0, 0.0)},
                 tail(0, 8, 12))
    return [(0.0, {}), (0.08, wind), (0.17, sweep), (0.34, {})]


def clip_hit() -> list:
    flinch = pose({'spine': (-10.0, 0.0, 0.0), 'chest': (-8.0, 0.0, 0.0), 'head': (-14.0, 16.0, 0.0)}, sym('upperarm', z=10),
                  sym('forearm', x=12), tail(10, 8, 6))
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
