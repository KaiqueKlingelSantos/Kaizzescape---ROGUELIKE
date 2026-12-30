"""Orin, the Starwright (docs/characters/CHARACTER_ROSTER.md §2.4; Stage 5, CHARACTER_ASSET_PIPELINE.md §13).

Slight and stooped, long ink-stained fingers. A deep violet robe, open at the front from the waist down over dark
trousers, sleeves rolled back to the elbow; over the shoulders a short star-chart mantle in night blue, its stars
in lavender starlight and three of them aligned on the back (the trait's stars). A tall cap with two brass bands;
round brass-rimmed lenses pushed up on the cap's brim, on a hinge at the temples, that drop over the eyes when
aiming. An open star book rests on the left palm (its right half is its own bone, so the book can close); an
armillary sphere floats above and behind the head: an arm bone from the upper back holds it level whatever the
body does, the meridian rings spin about the polar axis and the inner ring tumbles inside them. `post_pass` keys
the sphere on every frame of the base clips. This file holds the measures, the clips and those frames; the surface
(sculpture, cloth, paint) is in sculpt/orin.py and the shared tools are in art/blender/kzs/.

Conventions: metres, Z up, the hero faces -Y, left is +X (CHARACTER_ASSET_PIPELINE.md §4).
"""
from __future__ import annotations

import math

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

from kzs import anim, rig
from kzs.anim import add, hips, over, pose, side, sym

NAME = 'orin'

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
LENS_UP = 50.0      # degrees the lenses are turned up at rest (the `lenses` bone turns them down by this much)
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

PIVOT_X = 0.089                          # the lenses' arms turn at the temples
HEAD_C = Vector((0, -0.004, 1.578))      # the middle of the head
EYE_X, EYE_Z, LENS_Y = 0.033, 1.573, -0.109   # one eye, and the lens before it when it is down


def _book_half(s: int) -> tuple[Vector, Vector]:
    """Outward in-plane direction and page normal of half `s` (+1 the cover's half, -1 the book's)."""
    t = math.radians(BOOK_TILT)
    u = _EL * (s * math.cos(t)) + _NL * math.sin(t)
    w = _NL * math.cos(t) - _EL * (s * math.sin(t))
    return u, w


PAGE_STARS = {-1: ((0.035, -0.055), (0.07, -0.005), (0.105, 0.045)), 1: ((0.04, 0.05), (0.08, 0.02), (0.06, -0.035), (0.11, -0.06))}


def sculpture(J: rig.Joints) -> list:
    from heroes.sculpt import orin as surface
    return surface.parts(J)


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
