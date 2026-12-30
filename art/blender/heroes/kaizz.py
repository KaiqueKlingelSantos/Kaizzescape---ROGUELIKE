"""Kaizz, the Last Weaver — reference hero (docs/characters/CHARACTER_ROSTER.md §2.1).

Young adult, slight build. An indigo patched coat, a rounded cowl with a long tail, a visible face, a loom
frame strapped to the left forearm with glowing warp threads, and a weaving shuttle held like a short baton
in the right hand (the shuttle replaced the spool staff after the similarity review, CHARACTER_DESIGN_GUIDELINES
§8). This file holds the body's measures and the twelve clips; the surface (sculpture, cloth, paint) is in
sculpt/kaizz.py and the shared tools are in art/blender/kzs/.

Conventions: metres, Z up, the hero faces -Y, left is +X (CHARACTER_ASSET_PIPELINE.md §4).
"""
from __future__ import annotations

import math

from mathutils import Vector

from kzs import anim, rig
from kzs.anim import add, hips, over, pose, side, sym

NAME = 'kaizz'

# Accent (threads, bobbin) and eyes come from src/data/characters.ts (accent 0x7cf3ff); the game rebuilds them.
ACCENT = 0x7cf3ff

FRONT = Vector((0, -1, 0))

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


def sculpture(J: rig.Joints) -> list:
    from heroes.sculpt import kaizz as surface
    return surface.parts(J)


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
