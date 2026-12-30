"""Brann, the Repentant Jailer (docs/characters/CHARACTER_ROSTER.md §2.2; Stage 5, CHARACTER_ASSET_PIPELINE.md §13).

Big, older, broad: a square block in a heavy leather jailer's coat with iron pauldrons, a chain crossing the
chest, gauntlets, a ring of broken keys on the belt, a cropped grey beard and an iron half helm whose visor is
raised, so the face shows. A lantern hangs from a yoke that rises over the left shoulder (it swings on two bones),
and the old warden key, almost as long as his leg, is held in the right fist like a cane. This file holds the body's
measures and the twelve clips; the surface (sculpture, cloth, paint) is in sculpt/brann.py and the shared tools are in
art/blender/kzs/.

Conventions: metres, Z up, the hero faces -Y, left is +X (CHARACTER_ASSET_PIPELINE.md §4).
"""
from __future__ import annotations

import math

import bpy
from mathutils import Matrix, Quaternion, Vector

from kzs import anim, rig
from kzs.anim import add, hips, over, pose, side, sym

NAME = 'brann'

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


def sculpture(J: rig.Joints) -> list:
    from heroes.sculpt import brann as surface
    return surface.parts(J)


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
