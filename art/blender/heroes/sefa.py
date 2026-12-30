"""Sefa, the Inverted Anchor (docs/characters/CHARACTER_ROSTER.md §2.5; Stage 5, CHARACTER_ASSET_PIPELINE.md §13).

A monk who fell upward. She hovers: the hips ride a fixed hover height in every base clip except `death` and
`defeat`, where gravity returns and she drops to the floor. Shaved head under a floating stone ring; a calm, open
face; bare feet pointing down below sand leg wraps. A slate robe whose cloth falls upward: it hugs the legs to a
turned-up hem at the knees and gathers in a billow above the sash at the chest (the inverted wedge of the
silhouette), with wide sleeves. A periwinkle scarf streams upward from the neck. A string of plain wooden beads on
the left wrist (no symbol of any real religion). An upside-down iron anchor orbits her, its chain trailing behind
it, and two pebbles orbit at head and knee height. `post_pass` keys the orbits, the chain and the scarf on every
frame of the base clips. This file holds the measures, the clips and those orbits; the surface is in sculpt/sefa.py and the
shared tools are in art/blender/kzs/.

Conventions: metres, Z up, the hero faces -Y, left is +X (CHARACTER_ASSET_PIPELINE.md §4).
"""
from __future__ import annotations

import math

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

from kzs import anim, rig
from kzs.anim import add, hips, over, pose, side, sym

NAME = 'sefa'

# Accent (the ring's three runes) and eyes come from src/data/characters.ts (accent 0x8fa8ff).
ACCENT = 0x8fa8ff

FRONT = Vector((0, -1, 0))
UP = Vector((0, 0, 1))
ANKLE_Z = 0.078
HOVER = 0.30          # metres the hips ride above their rest height while she hovers

HIPS_Z = 0.93
PIVOT = Vector((0.0, 0.0, HIPS_Z))   # the hips joint: the orbits turn about it, so the body's turns never swing them
# The anchor: an arm from the hips joint to the anchor's centre (`orbit`), the anchor itself (`anchor`), and the
# chain hanging from the ring at its foot (`chain_01..03`). The pebbles ride their own arms from the hips joint.
ANCHOR_C = Vector((-0.595, 0.0, 1.0))
ANCHOR_L = (ANCHOR_C - PIVOT).length
RING_FOOT = ANCHOR_C + Vector((0.0, 0.0, -0.184))     # the bottom of the anchor's ring, where the chain starts
CHAIN_LINK = 0.14
CHAIN = [RING_FOOT + Vector((0.0, 0.0, -CHAIN_LINK * i)) for i in range(4)]
PEBBLE_1 = Vector((0.30, 0.0, 1.40))
PEBBLE_2 = Vector((-0.40, 0.0, 0.52))
PEBBLE_R = (0.025, 0.029)            # radii of the two pebbles (their lowest point above their centre's floor height)
# The scarf's tail rises from the back of the neck.
SCARF_PTS = [Vector((0.0, 0.08, 1.47)), Vector((0.0, 0.105, 1.63)), Vector((0.0, 0.13, 1.82)), Vector((0.0, 0.15, 2.01))]

PROPORTIONS = rig.Proportions(
    hips_z=HIPS_Z, spine_z=1.03, chest_z=1.18, neck_z=1.42, head_z=1.52, head_top=1.75,
    clavicle_x=0.026, shoulder=(0.158, 1.385), arm_down_deg=44.0, upperarm=0.272, forearm=0.248, palm=0.088,
    finger=(0.05, 0.044), hip=(0.068, 0.885), knee_z=0.48, ankle_z=ANKLE_Z, foot=(0.122, 0.026), toe=0.06,
    socket_back=(0.0, 0.13, 1.24), socket_head_up=0.16, socket_hip=(-0.17, 0.0, 0.90),
    extras=[
        ('orbit', tuple(PIVOT), tuple(ANCHOR_C), 'hips', (0, -1, 0)),
        ('anchor', tuple(ANCHOR_C), tuple(ANCHOR_C + Vector((0, 0, 0.1))), 'orbit', (0, -1, 0)),
        ('chain_01', tuple(CHAIN[0]), tuple(CHAIN[1]), 'anchor', (0, -1, 0)),
        ('chain_02', tuple(CHAIN[1]), tuple(CHAIN[2]), 'chain_01', (0, -1, 0)),
        ('chain_03', tuple(CHAIN[2]), tuple(CHAIN[3]), 'chain_02', (0, -1, 0)),
        ('pebble_1', tuple(PIVOT), tuple(PEBBLE_1), 'hips', (0, -1, 0)),
        ('pebble_2', tuple(PIVOT), tuple(PEBBLE_2), 'hips', (0, -1, 0)),
        ('scarf_01', tuple(SCARF_PTS[0]), tuple(SCARF_PTS[1]), 'neck', (0, 1, 0)),
        ('scarf_02', tuple(SCARF_PTS[1]), tuple(SCARF_PTS[2]), 'scarf_01', (0, 1, 0)),
        ('scarf_03', tuple(SCARF_PTS[2]), tuple(SCARF_PTS[3]), 'scarf_02', (0, 1, 0)),
    ],
)
J = rig.joints(PROPORTIONS)


def _arm(s: str) -> tuple[Vector, Vector]:
    """Arm direction and palm normal of side `s` in the rest A-pose."""
    d, n = J.arm_dir, J.palm_normal
    if s == 'R':
        return Vector((-d.x, d.y, d.z)), Vector((-n.x, n.y, n.z))
    return d.copy(), n.copy()


_DR, _NR = _arm('R')
_DL, _NL = _arm('L')
PALM_R = J['wrist_R'] + _DR * 0.05 + _NR * 0.022     # the centre of the right palm (the raised palm)

# Head shape (shared by the head, the face pieces and the ring).
HEAD_C = Vector((0, -0.004, 1.627))
HEAD_R = Vector((0.085, 0.098, 0.11))
EYE_X, EYE_Z = 0.034, 1.633
EYE_R = 0.0175
BROW_Z = EYE_Z + 0.023


# The ring of stones over her head: tilted well off the level on two axes, like a body's orbit, never a halo.
RING_C = Vector((0.012, 0.035, 1.815))
RING_TILT = Matrix.Rotation(math.radians(48.0), 3, 'X') @ Matrix.Rotation(math.radians(-18.0), 3, 'Y')


def sculpture(J: rig.Joints) -> list:
    from heroes.sculpt import sefa as surface
    return surface.parts(J)


EXPRESSIONS = ('expr_determined', 'expr_hurt', 'expr_joy', 'expr_defeat', 'expr_surprise', 'blink', 'blink_half')


# ------------------------------------------------------------------ posing helpers that need the built rig
def _rig_ob():
    for ob in bpy.data.objects:
        if ob.type == 'ARMATURE':
            return ob
    raise RuntimeError('sefa: the rig must exist before the clips are written')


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


def _frame3(y_dir, z_dir) -> Matrix:
    """A rotation whose Y axis is `y_dir` and whose Z axis is `z_dir` made perpendicular to it."""
    y = Vector(y_dir).normalized()
    z = Vector(z_dir)
    z = (z - y * z.dot(y)).normalized()
    return Matrix((y.cross(z), y, z)).transposed()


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
        'palm_r': carried(p, 'hand_R', PALM_R),
        'head': carried(p, 'head', HEAD_C),
        'hips': carried(p, 'hips', PIVOT),
        'knee_l': carried(p, 'shin_L', J['knee_L']),
        'ankle_l': carried(p, 'foot_L', J['ankle_L']),
        'toe_l': carried(p, 'toe_L', J['toe_L']),
    }


# ------------------------------------------------------------------ the per-frame pass: orbits, chain, scarf
def _ease_out(u: float) -> float:
    u = min(1.0, max(0.0, u))
    return 1 - (1 - u) ** 2


def _ease_in(u: float) -> float:
    u = min(1.0, max(0.0, u))
    return u * u


def _smooth(u: float) -> float:
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


ORBIT_TILT = 10.0     # degrees: each orbit dips in front of her and rises behind (it never hides her face)


def _motion(name: str, t: float, length: float) -> dict:
    """The orbits' state for clip `name` at time t: angles in degrees about her (0 = her left, 90 = behind, 180 = her
    right, 270 = in front; the anchor rests at 180), how far each part has dropped to the floor (0..1), the travel
    wind (m/s toward -Y), and the scarf's stream (how far back it leans), ripple size and ripple cycles. Loops and
    clips that hand over to another end on whole turns, so the orbits carry on without a seam."""
    u = t / length
    m = {'a': 180.0, 'p1': 0.0, 'p2': 180.0, 'drop': 0.0, 'drop_s': 0.0, 'wind': 0.0, 'back': 0.32, 'amp': 1.0, 'k': 4,
         'trail': 0.0}
    if name == 'idle':
        m.update(a=180 + 360 * u, p1=720 * u, p2=180 - 360 * u)
    elif name == 'idle_flourish':
        m.update(a=180 + 360 * _smooth(u), p1=720 * u, p2=180 - 360 * u, amp=1.2, k=3)
    elif name == 'run':
        sw = math.sin(2 * math.pi * u)
        m.update(a=90 + 10 * sw, p1=55 + 8 * math.sin(4 * math.pi * u), p2=125 - 8 * math.sin(4 * math.pi * u),
                 wind=6.0, back=1.5, amp=0.8, k=2, trail=1.0)
    elif name == 'dash':
        e = _smooth(u)
        m.update(a=180 + 360 * e, p1=360 * e, p2=180 - 360 * e, wind=9.0, back=1.7, amp=0.6, k=1)
    elif name == 'death':
        m.update(a=180 + 90 * _ease_out(u * 1.5), p1=240 * _ease_out(u * 1.4), p2=180 - 210 * _ease_out(u * 1.4),
                 drop=_ease_in((t - 0.42) / 0.5), drop_s=_smooth((t - 0.3) / 0.7), k=2)
    elif name == 'entrance':
        e = _ease_out(u)
        m.update(a=180 + 360 * e, p1=720 * e, p2=180 - 360 * e, back=0.2, amp=1.4, k=3)
    elif name == 'select':
        e = _smooth(u)
        m.update(a=180 + 1080 * e, p1=1080 * e, p2=180 - 720 * e, amp=2.2, k=3)
    elif name == 'victory':
        m.update(a=180 + 720 * _smooth(u), p1=720 * u, p2=180 - 360 * u, amp=1.2, k=3)
    elif name == 'defeat':
        m.update(a=180 + 20 * _ease_out(u * 1.6), p1=120 * _ease_out(u * 1.5), p2=180 + 140 * _ease_out(u * 1.5),
                 drop=_ease_in((t - 0.55) / 0.42), drop_s=_smooth((t - 0.45) / 0.7), k=2)
    return m


def _floor_dir(head: Vector, d: Vector, length: float, floor: float) -> Vector:
    """`d`, bent so that a bone of `length` from `head` ends no lower than `floor` (keeping its heading)."""
    if head.z + d.z * length >= floor:
        return d
    dz = max(-1.0, min(1.0, (floor - head.z) / length))
    hv = Vector((d.x, d.y, 0.0))
    hv = hv.normalized() if hv.length > 1e-6 else Vector((0.0, 1.0, 0.0))
    s = math.sqrt(max(0.0, 1 - dz * dz))
    return Vector((hv.x * s, hv.y * s, dz))


def _on_floor(head: Vector, heading: Vector, length: float, floor: float) -> Vector:
    """The direction from `head` along `heading` (horizontal) that ends exactly at height `floor`."""
    dz = max(-1.0, min(1.0, (floor - head.z) / length))
    hv = Vector((heading.x, heading.y, 0.0)).normalized()
    s = math.sqrt(max(0.0, 1 - dz * dz))
    return Vector((hv.x * s, hv.y * s, dz))


def _orbit_dir(theta: float, rest: Vector) -> Vector:
    """Unit direction from the hips joint to a body on its orbit at angle `theta`, at the rest elevation of `rest`."""
    rel = rest - PIVOT
    elev = math.atan2(rel.z, Vector((rel.x, rel.y)).length)
    th = math.radians(theta)
    elev += math.radians(ORBIT_TILT) * math.sin(th) * (1 if rel.z >= 0 else -1) * 0.6
    return Vector((math.cos(th) * math.cos(elev), math.sin(th) * math.cos(elev), math.sin(elev)))


def _blend(a: Vector, b: Vector, k: float) -> Vector:
    if k <= 0:
        return a
    if k >= 1:
        return b
    v = a.lerp(b, k)
    return v.normalized() if v.length > 1e-6 else b


def _solve(rig_ob, name: str, parent_pose: Matrix, D: Matrix, prev: dict) -> Matrix:
    """Keys bone `name` so its axes match D (3×3, rig space) under the parent pose; returns its posed matrix."""
    b = rig_ob.data.bones[name]
    F = parent_pose @ b.parent.matrix_local.inverted() @ b.matrix_local
    local = F.to_3x3().normalized().inverted() @ D
    e = local.to_euler('XYZ', prev[name]) if name in prev else local.to_euler('XYZ')
    prev[name] = e.copy()
    return F @ e.to_matrix().to_4x4()


def _rest_len(rig_ob, name: str) -> float:
    return rig_ob.data.bones[name].length


def _key(rig_ob, name: str, e: Euler, frame: int) -> None:
    pb = rig_ob.pose.bones[name]
    pb.rotation_euler = e
    pb.keyframe_insert('rotation_euler', frame=frame, group=name)


ANCHOR_FLOOR = 0.019     # the anchor's centre when it lies flat on the floor (its thickest part is 0.016)
CHAIN_FLOOR = 0.021
SCARF_FLOOR = 0.008


def _orbit_frame(rig_ob, name: str, t: float, length: float, prev: dict) -> list[str]:
    m = _motion(name, t, length)
    u = t / length
    H = rig_ob.pose.bones['hips'].matrix
    chest = rig_ob.pose.bones['chest'].matrix
    neck = rig_ob.pose.bones['neck'].matrix
    pivot = (H @ rig_ob.data.bones['hips'].matrix_local.inverted() @ PIVOT.to_4d()).xyz
    up, down = Vector((0, 0, 1)), Vector((0, 0, -1))
    keyed = []

    # The anchor's arm.
    th = math.radians(m['a'])
    radial = Vector((math.cos(th), math.sin(th), 0.0))
    tangent = Vector((-math.sin(th), math.cos(th), 0.0))
    d_h = _orbit_dir(m['a'], ANCHOR_C)
    d_f = _on_floor(pivot, radial, ANCHOR_L, ANCHOR_FLOOR)
    d = _floor_dir(pivot, _blend(d_h, d_f, m['drop']), ANCHOR_L, ANCHOR_FLOOR)
    Mo = _solve(rig_ob, 'orbit', H, _frame3(d, up if abs(d.z) < 0.95 else tangent), prev)
    keyed.append('orbit')
    # The anchor: crown up and leaning in toward her, arms along the orbit; lying flat on the floor once dropped.
    wob = math.radians(6.0) * math.sin(2 * math.pi * m['k'] * u)
    y_h = (up * math.cos(math.radians(12)) - radial * math.sin(math.radians(12)) + tangent * wob).normalized()
    q_h = _frame3(y_h, tangent.cross(y_h)).to_quaternion()
    q_f = _frame3(tangent, up).to_quaternion()
    q = q_h.slerp(q_f, _smooth(m['drop'] * 1.15))
    Ma = _solve(rig_ob, 'anchor', Mo, q.to_matrix(), prev)
    keyed.append('anchor')
    # The chain: trailing behind the anchor's motion, its free end curling up (it falls upward with her); flat on the
    # floor once dropped, running on from the anchor's foot.
    da = (m['a'] - _motion(name, max(0.0, t - 0.02), length)['a']) / 0.02 if t > 0 else (
        _motion(name, 0.02, length)['a'] - m['a']) / 0.02
    vel = tangent * math.radians(da) * ANCHOR_L + Vector((0.0, -m['wind'], 0.0))
    k = min(1.0, vel.length / 2.5)
    back = -vel.normalized() if vel.length > 1e-4 else Vector((0.0, 1.0, 0.0))
    side_v = back.cross(up)
    side_v = side_v.normalized() if side_v.length > 1e-6 else Vector((1.0, 0.0, 0.0))
    foot_dir = (Ma.to_3x3() @ Vector((0.0, -1.0, 0.0))).normalized()     # from the anchor's centre toward its ring
    parent = Ma
    for i, bone in enumerate(('chain_01', 'chain_02', 'chain_03')):
        wave = 0.22 * math.sin(2 * math.pi * m['k'] * u - 1.2 * i)
        if i == 0:
            c_h = down * 1.0 + back * (0.6 * k) + side_v * wave
        elif i == 1:
            c_h = down * (0.4 * (1 - k) + 0.25) + back * (1.0 * k + 0.3) + side_v * wave
        else:
            c_h = up * (0.55 * k) + back * (1.0 * k + 0.2) + down * (0.5 * (1 - k)) + side_v * wave
        b = rig_ob.data.bones[bone]
        F = parent @ b.parent.matrix_local.inverted() @ b.matrix_local
        head = F.translation
        heading = Vector((foot_dir.x, foot_dir.y, 0.0))
        heading = heading if heading.length > 0.2 else back
        heading = heading.normalized() + side_v * (0.18 * (-1) ** i)
        c_f = _on_floor(head, heading, CHAIN_LINK, CHAIN_FLOOR)
        c = _floor_dir(head, _blend(c_h.normalized(), c_f, m['drop']), CHAIN_LINK, CHAIN_FLOOR)
        zh = c.cross(up)
        zh = zh if zh.length > 1e-3 else c.cross(Vector((1.0, 0.0, 0.0)))
        parent = _solve(rig_ob, bone, parent, _frame3(c, zh), prev)
        keyed.append(bone)
    # The pebbles.
    for bone, key, rest, r in (('pebble_1', 'p1', PEBBLE_1, PEBBLE_R[0]), ('pebble_2', 'p2', PEBBLE_2, PEBBLE_R[1])):
        L = (rest - PIVOT).length
        thp = math.radians(m[key])
        rad = Vector((math.cos(thp), math.sin(thp), 0.0))
        d_h = _orbit_dir(m[key], rest)
        d_f = _on_floor(pivot, rad, L, r + 0.004)
        d = _floor_dir(pivot, _blend(d_h, d_f, m['drop']), L, r + 0.004)
        _solve(rig_ob, bone, H, _frame3(d, up if abs(d.z) < 0.95 else rad), prev)
        keyed.append(bone)
    # The scarf: rising from the back of the neck, leaning back into the wind, rippling; once gravity returns it hangs
    # down her back or lies on the floor.
    cz = chest.to_3x3() @ Vector((0.0, 0.0, 1.0))     # the chest's front
    cx = chest.to_3x3() @ Vector((1.0, 0.0, 0.0))     # the chest's left
    body_back = Vector((-cz.x, -cz.y, 0.0))
    body_back = body_back.normalized() if body_back.length > 0.25 else (
        chest.to_3x3() @ Vector((0.0, 1.0, 0.0))).normalized()
    stream = (up + body_back * m['back']).normalized()
    hang = (down + body_back * 0.35).normalized()
    parent = neck
    for i, bone in enumerate(('scarf_01', 'scarf_02', 'scarf_03')):
        amp = m['amp'] * (0.13 + 0.12 * i)
        ph = 2 * math.pi * m['k'] * u - 1.1 * i
        s_h = (stream + cx * (amp * math.sin(ph)) + body_back * (amp * 0.6 * math.cos(ph))).normalized()
        b = rig_ob.data.bones[bone]
        F = parent @ b.parent.matrix_local.inverted() @ b.matrix_local
        head = F.translation
        s = _floor_dir(head, _blend(s_h, hang, m['drop_s']), b.length, SCARF_FLOOR)
        zh = s.cross(cx)
        zh = zh.normalized() if zh.length > 1e-3 else s.cross(Vector((1.0, 0.0, 0.0))).normalized()
        flat = up if zh.dot(up) >= 0 else down       # once dropped, the ribbon lies flat (its width level)
        zh = zh.lerp(flat, m['drop_s'])
        parent = _solve(rig_ob, bone, parent, _frame3(s, zh), prev)
        keyed.append(bone)
    return keyed


def post_pass(rig_ob, clip_list: list[tuple[str, float, bool, bool]]) -> dict:
    """Called by the build after the clips are written: keys the orbit arm, the anchor, its chain, the pebbles and
    the scarf on every frame of each base clip from the evaluated body pose (the overlays leave them alone)."""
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
            for bone in _orbit_frame(rig_ob, name, f / anim.FPS, length, prev):
                _key(rig_ob, bone, prev[bone], f)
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
# with -X, +X on a foot lifts the toes). Written in left-side terms; `sym`/`side` mirror the right side. The hips'
# rotation turns the whole body about the hips joint: X tips it forward, Y turns it about its own up axis, Z rolls
# it toward its right. Every base clip but `death` and `defeat` hovers: the hips ride HOVER above their rest height.
OPEN_R = pose(side('fingers_01', 'R', x=12), side('fingers_02', 'R', x=14), side('index_01', 'R', x=6), side('index_02', 'R', x=8),
              side('thumb_01', 'R', x=-6), side('thumb_02', 'R', x=2))
RELAX_L = pose(side('fingers_01', 'L', x=26), side('fingers_02', 'L', x=30), side('index_01', 'L', x=18), side('index_02', 'L', x=22),
               side('thumb_01', 'L', x=10), side('thumb_02', 'L', x=8))
RELAX_R = pose(side('fingers_01', 'R', x=24), side('fingers_02', 'R', x=28), side('index_01', 'R', x=18), side('index_02', 'R', x=20),
               side('thumb_01', 'R', x=8), side('thumb_02', 'R', x=6))
LEGS = pose(side('thigh', 'L', x=14, z=-3), side('shin', 'L', x=-34), side('foot', 'L', x=-46), side('toe', 'L', x=-14),
            side('thigh', 'R', x=6, z=-3), side('shin', 'R', x=-22), side('foot', 'R', x=-52), side('toe', 'R', x=-14))
SOLE_CLEARANCE = 0.004
# The signature pose: the right palm raised, open to the sky, held out to her right at chest height.
PALM_AT, PALM_DIR, PALM_UP, PALM_POLE = (-0.31, -0.19, 1.42), (-0.55, -0.8, 0.12), (0.05, 0.1, 1.0), (-0.6, 0.5, -1.0)


def _palm_arm(p: dict, at=PALM_AT, direction=PALM_DIR, palm=PALM_UP, pole=PALM_POLE) -> dict:
    return pose(place_hand(p, 'R', PALM_R, at, direction, palm, pole), OPEN_R)


BEAD_ARM = pose(side('upperarm', 'L', x=14, z=-26), side('forearm', 'L', x=58), side('hand', 'L', x=10), RELAX_L)


def _stance_body() -> dict:
    return pose({'spine': (1.0, 0.0, 0.0), 'chest': (-3.0, 0.0, 0.0), 'neck': (-1.0, 0.0, 0.0), 'head': (-4.0, 0.0, 0.0)},
                side('clavicle', 'L', z=-2), side('clavicle', 'R', z=-2), LEGS, hips(0.0, HOVER, 0.0))


_STANCE: dict = {}


def stance() -> dict:
    if not _STANCE:
        b = _stance_body()
        _STANCE.update(pose(b, _palm_arm(b), BEAD_ARM))
    return dict(_STANCE)


def _planted(s: str, up: float, fwd: float, ankle_fwd: float, spread: float = 2.0) -> dict:
    return pose(anim.leg_ik(J, s, up, fwd, ankle_fwd, ANKLE_Z + SOLE_CLEARANCE, 0.0, spread=spread), side('toe', s, x=0.0))


def _on_ball(s: str, up: float, fwd: float, ball_fwd: float, pitch: float, spread: float = 2.0) -> dict:
    af, az = anim.ankle_on_ball(J, s, ball_fwd, pitch)
    return pose(anim.leg_ik(J, s, up, fwd, af, az + SOLE_CLEARANCE, pitch, spread=spread), side('toe', s, x=-pitch))


def clip_idle() -> list:
    # Turns slowly in the air, rising and sinking; the left hand lifts and the thumb clicks two beads along.
    st = stance()
    sway_l = pose(add(st, {'hips': (0.0, 9.0, -1.5), 'head': (0.0, -4.0, 0.0)}), hips(0.0, HOVER + 0.022, 0.0))
    lift = add(st, side('forearm', 'L', x=16), side('hand', 'L', x=-12), {'head': (6.0, 0.0, 0.0)})
    click_a = pose(lift, side('thumb_01', 'L', x=34), hips(0.0, HOVER - 0.012, 0.0))
    click_b = pose(lift, side('thumb_01', 'L', x=-6), hips(0.0, HOVER - 0.014, 0.0))
    sway_r = pose(add(st, {'hips': (0.0, -8.0, 1.5), 'head': (0.0, 4.0, 0.0)}), hips(0.0, HOVER + 0.02, 0.0))
    return [(0.0, st), (0.8, sway_l), (1.3, click_a), (1.5, click_b), (1.7, click_a), (1.9, click_b), (2.45, sway_r)]


def clip_idle_flourish() -> list:
    # A slow backward somersault in the air, knees tucked, arms out; she comes round upright and settles.
    st = stance()
    b = _stance_body()
    tuck = pose(b, side('thigh', 'L', x=48, z=-3), side('thigh', 'R', x=42, z=-3), sym('shin', x=-72), sym('foot', x=-40),
                sym('upperarm', x=10, z=18), sym('forearm', x=30), RELAX_L, RELAX_R)
    keys = [(0.0, st), (0.3, pose(tuck, {'hips': (12.0, 0.0, 0.0), 'head': (12.0, 0.0, 0.0)}, hips(0.0, HOVER + 0.05, 0.0)))]
    for t, a, lift in ((0.62, -90.0, 0.2), (0.95, -180.0, 0.3), (1.28, -270.0, 0.22)):
        keys.append((t, pose(tuck, {'hips': (a, 0.0, 0.0), 'head': (-6.0, 0.0, 0.0)}, hips(0.0, HOVER + lift, 0.0))))
    open_ = pose(b, _palm_arm(b), BEAD_ARM, {'hips': (-360.0, 0.0, 0.0)}, hips(0.0, HOVER + 0.06, 0.0))
    keys += [(1.6, open_), (1.95, pose(open_, hips(0.0, HOVER - 0.012, 0.0))), (2.4, pose(st, {'hips': (-360.0, 0.0, 0.0)}))]
    return keys


# Run: a glide. She leans into the travel with the legs trailing together and the arms swept back; the anchor and
# the pebbles fall in behind her (see `post_pass`). Two bobs per 0.6 s loop.
def clip_run() -> list:
    b = _stance_body()
    glide = pose(b, {'hips': (24.0, 0.0, 0.0), 'spine': (6.0, 0.0, 0.0), 'chest': (2.0, 0.0, 0.0), 'neck': (-10.0, 0.0, 0.0),
                     'head': (-16.0, 0.0, 0.0)},
                 side('thigh', 'L', x=4, z=-3), side('thigh', 'R', x=-2, z=-3), side('shin', 'L', x=-22), side('shin', 'R', x=-14),
                 sym('foot', x=-62), sym('toe', x=-10),
                 sym('upperarm', x=-40, z=-14), sym('forearm', x=16), sym('hand', x=-8), RELAX_L, RELAX_R)
    keys = []
    for i, t in enumerate((0.0, 0.15, 0.3, 0.45)):
        yaw = 3.0 if i < 2 else -3.0
        keys.append((t, pose(add(glide, {'chest': (0.0, yaw, 0.0)}), hips(0.0, HOVER + (0.025 if i % 2 else 0.0), 0.0))))
    return keys


def clip_dash() -> list:
    # A twirl: she tips into the dash and spins once about her own axis, arms drawn in, and comes out facing ahead.
    st = stance()
    tight = pose(_stance_body(), sym('upperarm', x=20, z=-34), sym('forearm', x=96), RELAX_L, RELAX_R,
                 side('thigh', 'L', x=4, z=-4), side('thigh', 'R', x=2, z=-4), sym('shin', x=-14), sym('foot', x=-60))
    keys = [(0.0, st)]
    for t, lean, yaw, up in ((0.04, 18.0, 40.0, 0.02), (0.12, 26.0, 160.0, 0.04), (0.2, 24.0, 280.0, 0.04), (0.27, 12.0, 350.0, 0.02)):
        keys.append((t, pose(tight, {'hips': (lean, yaw, 0.0)}, hips(0.0, HOVER + up, 0.0))))
    keys.append((0.32, pose(st, {'hips': (0.0, 360.0, 0.0)})))
    return keys


def clip_death() -> list:
    # Gravity returns: a gasp, she drops, lands on her feet, the knees go and she topples onto her right side; the
    # anchor slows and falls in front of her, the pebbles drop, the scarf falls (see `post_pass`).
    st = stance()
    gasp = pose(add(st, {'spine': (-8.0, 0.0, 0.0), 'chest': (-6.0, 0.0, 0.0), 'head': (-14.0, 0.0, 0.0)}, sym('upperarm', z=18)),
                hips(0.0, HOVER + 0.04, 0.0))
    falling = pose(_stance_body(), {'head': (-8.0, 0.0, 0.0)}, side('thigh', 'L', x=6, z=-2), side('thigh', 'R', x=2, z=-2),
                   sym('shin', x=-8), sym('foot', x=-8), sym('toe', x=-2), sym('upperarm', x=-6, z=40), sym('forearm', x=30),
                   RELAX_L, RELAX_R, hips(0.0, 0.07, 0.0))
    touch = pose(_stance_body(), {'head': (-4.0, 0.0, 0.0)}, _planted('L', -0.01, 0.0, 0.03, spread=1.0),
                 _planted('R', -0.01, 0.0, 0.03, spread=1.0), sym('upperarm', x=-2, z=30), sym('forearm', x=30), RELAX_L, RELAX_R,
                 hips(0.0, -0.01, 0.0))
    up, fwd = -0.30, -0.03
    buckle = pose({'spine': (26.0, 0.0, 6.0), 'chest': (12.0, 0.0, 0.0), 'head': (18.0, 0.0, 0.0)},
                  _planted('L', up, fwd, 0.04, spread=1.0), _planted('R', up, fwd, 0.04, spread=1.0),
                  sym('upperarm', x=12, z=-22), sym('forearm', x=30), RELAX_L, RELAX_R, hips(0.0, up, fwd))
    topple = pose({'hips': (8.0, 0.0, 36.0), 'spine': (18.0, 0.0, 2.0), 'chest': (6.0, 0.0, 0.0), 'head': (14.0, 8.0, 4.0)},
                  side('thigh', 'L', x=34, z=-2), side('thigh', 'R', x=34, z=-4), sym('shin', x=-62), sym('foot', x=8),
                  side('upperarm', 'L', x=40, z=-10), side('forearm', 'L', x=20), RELAX_L,
                  side('upperarm', 'R', x=40, z=60), side('forearm', 'R', x=20), RELAX_R, hips(-0.03, -0.12, -0.02))
    fall = pose({'hips': (8.0, 0.0, 84.0), 'spine': (10.0, 0.0, 0.0), 'chest': (4.0, 0.0, 0.0), 'head': (10.0, 14.0, 10.0)},
                side('thigh', 'L', x=40, z=-2), side('thigh', 'R', x=36, z=-4), sym('shin', x=-58), sym('foot', x=-30), sym('toe', x=-8),
                side('upperarm', 'L', x=70, z=-20), side('forearm', 'L', x=20), side('hand', 'L', x=10), RELAX_L,
                side('upperarm', 'R', x=50, z=118), side('forearm', 'R', x=24), side('hand', 'R', x=-10), RELAX_R,
                hips(-0.05, -0.685, 0.0))
    rest = add(fall, {'head': (4.0, 0.0, 6.0)})
    give = pose({'spine': (13.0, 0.0, 3.0), 'chest': (6.0, 0.0, 0.0), 'head': (7.0, 0.0, 0.0)},
                _planted('L', -0.155, -0.015, 0.035, spread=1.0), _planted('R', -0.155, -0.015, 0.035, spread=1.0),
                sym('upperarm', x=5, z=4), sym('forearm', x=30), RELAX_L, RELAX_R, hips(0.0, -0.155, -0.015))
    return [(0.0, st), (0.14, gasp), (0.4, falling), (0.47, touch), (0.515, give), (0.56, buckle), (0.75, topple), (0.96, fall),
            (1.2, rest)]


def clip_entrance() -> list:
    # Falls in from above head first and flips upright at the last moment, catching herself in the hover.
    st = stance()
    b = _stance_body()
    dive = pose(b, sym('upperarm', x=-10, z=60), sym('forearm', x=20), RELAX_L, RELAX_R,
                sym('thigh', x=4, z=-3), sym('shin', x=-10), sym('foot', x=-60))
    keys = [(0.0, pose(dive, {'hips': (-180.0, 0.0, 0.0)}, hips(0.0, 1.55, 0.0))),
            (0.4, pose(dive, {'hips': (-180.0, 0.0, 0.0)}, hips(0.0, 1.15, 0.0))),
            (0.7, pose(dive, {'hips': (-178.0, 0.0, 0.0)}, hips(0.0, 0.74, 0.0)))]
    tuck = pose(b, side('thigh', 'L', x=50, z=-3), side('thigh', 'R', x=44, z=-3), sym('shin', x=-80), sym('foot', x=-40),
                sym('upperarm', x=6, z=30), sym('forearm', x=30), RELAX_L, RELAX_R)
    keys += [(0.85, pose(tuck, {'hips': (-150.0, 0.0, 0.0)}, hips(0.0, 0.58, 0.0))),
             (1.0, pose(tuck, {'hips': (-60.0, 0.0, 0.0)}, hips(0.0, 0.44, 0.0))),
             (1.12, pose(add(b, side('thigh', 'L', x=16), side('shin', 'L', x=-20)), _palm_arm(b), BEAD_ARM, {'hips': (0.0, 0.0, 0.0)},
                         hips(0.0, HOVER - 0.04, 0.0))),
             (1.25, pose(st, hips(0.0, HOVER + 0.02, 0.0))), (1.4, st)]
    return keys


def clip_select() -> list:
    # The anchor's orbit speeds up and the scarf whips (see `post_pass`); she rises a little and lifts the palm.
    b = _stance_body()
    st = stance()
    rise = pose(add(b, {'chest': (-4.0, 0.0, 0.0), 'head': (-6.0, 0.0, 0.0)}), hips(0.0, HOVER + 0.06, 0.0))
    lifted = pose(rise, _palm_arm(rise, at=(-0.30, -0.22, 1.66), direction=(-0.5, -0.8, 0.3)),
                  side('upperarm', 'L', x=10, z=6), side('forearm', 'L', x=40), side('hand', 'L', x=6), RELAX_L)
    return [(0.0, st), (0.25, lifted), (0.6, pose(add(lifted, {'hips': (0.0, 6.0, 0.0)}), hips(0.0, HOVER + 0.07, 0.0))),
            (0.92, pose(lifted, hips(0.0, HOVER + 0.04, 0.0))), (1.2, st)]


def clip_victory() -> list:
    # She flips upside down and laughs, arms flung open, hanging in the air.
    b = _stance_body()
    st = stance()
    crouch = pose(b, side('thigh', 'L', x=40, z=-3), side('thigh', 'R', x=34, z=-3), sym('shin', x=-60), sym('foot', x=-40),
                  sym('upperarm', x=16, z=-10), sym('forearm', x=60), RELAX_L, RELAX_R, hips(0.0, HOVER - 0.03, 0.0))
    spread = pose(b, sym('upperarm', x=-10, z=50), sym('forearm', x=12), sym('hand', x=-10), OPEN_R,
                  pose(side('fingers_01', 'L', x=12), side('fingers_02', 'L', x=14), side('index_01', 'L', x=6), side('thumb_01', 'L', x=-6)),
                  side('thigh', 'L', x=30, z=-3), side('thigh', 'R', x=18, z=-3), side('shin', 'L', x=-60), side('shin', 'R', x=-40),
                  {'head': (-16.0, 0.0, 0.0), 'chest': (-8.0, 0.0, 0.0)})
    return [(0.0, st), (0.3, crouch),
            (0.55, pose(crouch, {'hips': (-60.0, 0.0, 0.0)}, hips(0.0, HOVER + 0.25, 0.0))),
            (0.85, pose(spread, {'hips': (-150.0, 0.0, 0.0)}, hips(0.0, HOVER + 0.42, 0.0))),
            (1.05, pose(spread, {'hips': (-180.0, 0.0, 0.0)}, hips(0.0, HOVER + 0.45, 0.0))),
            (1.6, pose(add(spread, {'hips': (0.0, 8.0, 0.0), 'head': (-4.0, 0.0, 0.0)}, {'hips': (-180.0, 0.0, 0.0)}),
                       hips(0.0, HOVER + 0.49, 0.0))),
            (2.2, pose(spread, {'hips': (-180.0, 0.0, 0.0)}, hips(0.0, HOVER + 0.45, 0.0)))]


KNEEL_UP = -0.44    # the hips' drop when she kneels upright on tucked toes (knees on the floor)


def clip_defeat() -> list:
    # Gravity returns: she sinks, drops onto her feet and her knees give; she kneels upright, head bowed, arms hanging.
    # The anchor thuds down beside her right knee, the pebbles drop, the scarf falls down her back (see `post_pass`).
    st = stance()
    b = _stance_body()
    sigh = pose(add(b, {'spine': (6.0, 0.0, 0.0), 'head': (12.0, 0.0, 0.0)}), _palm_arm(b, at=(-0.27, -0.16, 1.30)), BEAD_ARM,
                hips(0.0, HOVER - 0.05, 0.0))
    drop = pose(b, {'head': (-10.0, 0.0, 0.0), 'chest': (-4.0, 0.0, 0.0)}, sym('thigh', x=4, z=-2), sym('shin', x=-6),
                sym('foot', x=-6), sym('toe', x=-2), sym('upperarm', x=-4, z=30), sym('forearm', x=30), RELAX_L, RELAX_R,
                hips(0.0, 0.04, 0.0))
    touch = pose(b, {'head': (-4.0, 0.0, 0.0)}, _planted('L', -0.01, 0.0, -0.02, spread=1.0), _planted('R', -0.01, 0.0, -0.02, spread=1.0),
                 sym('upperarm', x=0, z=24), sym('forearm', x=28), RELAX_L, RELAX_R, hips(0.0, -0.01, 0.0))
    land = pose({'spine': (14.0, 0.0, 0.0), 'head': (10.0, 0.0, 0.0)}, _planted('L', -0.2, 0.0, -0.02, spread=1.0),
                _planted('R', -0.2, 0.0, -0.02, spread=1.0), sym('upperarm', x=10, z=-6), sym('forearm', x=24), RELAX_L, RELAX_R,
                hips(0.0, -0.2, 0.0))

    def down(up: float, fwd: float, ball: float, pitch: float, upper: dict) -> dict:
        # Knees going down to the floor on the balls of the feet (toes tucked), the body coming forward over them.
        return pose(upper, _on_ball('L', up, fwd, ball, pitch, spread=1.0), _on_ball('R', up, fwd, ball, pitch, spread=1.0),
                    RELAX_L, RELAX_R, hips(0.0, up, fwd))
    knees = down(-0.33, 0.08, 0.07, -60.0, pose({'spine': (14.0, 0.0, 0.0), 'chest': (6.0, 0.0, 0.0), 'head': (16.0, 0.0, 0.0)},
                                                  sym('upperarm', x=10, z=-20), sym('forearm', x=20)))
    sink = down(-0.385, 0.15, -0.02, -67.5, pose({'spine': (15.0, 0.0, 0.0), 'chest': (7.0, 0.0, 0.0), 'neck': (6.0, 0.0, 0.0),
                                                   'head': (19.0, 0.0, 0.0)}, sym('upperarm', x=9, z=-27), sym('forearm', x=17)))
    kneel = down(KNEEL_UP, 0.22, -0.11, -75.0, pose({'spine': (16.0, 0.0, 0.0), 'chest': (8.0, 0.0, 0.0), 'neck': (12.0, 0.0, 0.0),
                                                     'head': (22.0, 0.0, 0.0)}, sym('upperarm', x=8, z=-34), sym('forearm', x=14)))
    bowed = add(kneel, {'neck': (4.0, 0.0, 0.0), 'head': (6.0, 0.0, 0.0), 'spine': (3.0, 0.0, 0.0)})
    give = pose({'spine': (7.0, 0.0, 0.0), 'head': (3.0, 0.0, 0.0)}, _planted('L', -0.105, 0.0, -0.02, spread=1.0),
                _planted('R', -0.105, 0.0, -0.02, spread=1.0), sym('upperarm', x=5, z=9), sym('forearm', x=26), RELAX_L, RELAX_R,
                hips(0.0, -0.105, 0.0))
    return [(0.0, st), (0.35, sigh), (0.6, drop), (0.68, touch), (0.74, give), (0.8, land), (0.92, knees), (0.985, sink), (1.05, kneel),
            (1.4, bowed), (2.0, bowed)]


# Overlays: deltas from rest that start and end at zero; the game adds them on top of the base clip.
def clip_cast() -> list:
    # The raised palm pushes out at the target.
    push = pose(side('upperarm', 'R', x=36, z=4), side('forearm', 'R', x=-26), side('hand', 'R', x=-16),
                {'chest': (0.0, -8.0, 0.0), 'head': (-3.0, 0.0, 0.0)})
    return [(0.0, {}), (0.05, push), (0.12, add(push, side('hand', 'R', x=-4))), (0.3, {})]


def clip_strike() -> list:
    # A sweeping backhand with the left arm, the body turning into it.
    wind = pose(side('upperarm', 'L', x=24, z=-24), side('forearm', 'L', x=34), {'chest': (0.0, 18.0, 0.0), 'spine': (0.0, 8.0, 0.0)})
    sweep = pose(side('upperarm', 'L', x=6, z=46), side('forearm', 'L', x=-12), {'chest': (0.0, -22.0, 0.0), 'spine': (0.0, -8.0, 0.0)})
    return [(0.0, {}), (0.1, wind), (0.19, sweep), (0.34, {})]


def clip_hit() -> list:
    flinch = pose({'spine': (-8.0, 0.0, 0.0), 'chest': (-6.0, 0.0, 0.0), 'head': (-12.0, -14.0, 0.0)}, sym('upperarm', z=8),
                  sym('forearm', x=10))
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


# N5 (nothing below the floor) is checked on every base clip; she only touches the floor in `death` and `defeat`.
GROUNDED = ('idle', 'idle_flourish', 'run', 'dash', 'death', 'entrance', 'select', 'victory', 'defeat')
OVERLAYS = ('cast', 'strike', 'hit')
SOLE_CHECK = GROUNDED
