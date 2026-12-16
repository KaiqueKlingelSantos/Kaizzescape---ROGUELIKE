"""Clip authoring helpers (docs/characters/CHARACTER_ANIMATION_GUIDELINES.md).

Poses are dicts {bone: (x, y, z)} of Euler rotations in degrees from the rest A-pose, in each bone's local
axes (+X bends forward). `sym` writes one value for both sides (Y and Z flip on the right, which is how a
left/right mirror maps local rotations), `hips` adds a pelvis offset in metres (sideways, up, forward).

A clip is a list of (time_s, pose) keys. Base clips usually start from a stance and override a few bones per
key (`over`); overlay clips (cast, strike, hit) are written as deltas from rest that start and end at zero,
so the game can play them additively (three.js `makeClipAdditive` on frame 0).
"""
from __future__ import annotations

import math

import bpy

FPS = 30
HIPS_LOC = '__hips_loc__'


def sym(bone: str, x: float = 0.0, y: float = 0.0, z: float = 0.0) -> dict:
    return {bone + '_L': (x, y, z), bone + '_R': (x, -y, -z)}


def side(bone: str, s: str, x: float = 0.0, y: float = 0.0, z: float = 0.0) -> dict:
    """One side only, written in left-side terms (the right side flips Y and Z like `sym`)."""
    return {bone + '_' + s: (x, y, z) if s == 'L' else (x, -y, -z)}


def hips(side_m: float = 0.0, up: float = 0.0, fwd: float = 0.0) -> dict:
    # hips local axes: X = +X world (left), Y = up (bone direction), Z = front.
    return {HIPS_LOC: (side_m, up, fwd)}


def pose(*parts: dict) -> dict:
    out: dict = {}
    for p in parts:
        out.update(p)
    return out


def over(base: dict, *parts: dict) -> dict:
    """`base` with some bones replaced (not added)."""
    return pose(base, *parts)


def add(base: dict, *parts: dict) -> dict:
    """`base` with rotations added bone by bone (for small variations on a stance)."""
    out = dict(base)
    for p in parts:
        for k, v in p.items():
            if k in out:
                out[k] = tuple(a + b for a, b in zip(out[k], v))
            else:
                out[k] = v
    return out


def _sagittal(v) -> tuple[float, float]:
    """(forward, up) of a rig-space point: the hero faces -Y."""
    return -v.y, v.z


def leg_ik(J: dict, s: str, hips_up: float, hips_fwd: float, ankle_fwd: float, ankle_z: float,
           foot_pitch: float = 0.0, spread: float = 0.0) -> dict:
    """Thigh, shin and foot rotations that put the ankle of side `s` at (ankle_fwd, ankle_z) metres in the
    sagittal plane, with the hips moved by (hips_up, hips_fwd) as in `hips`. The knee bends backward.
    `foot_pitch` is the foot's angle to the floor in degrees (+ toes up, 0 = flat, the rest sole).
    `spread` is the thigh's sideways angle (+Z, written in left terms like `side`)."""
    hf, hz = _sagittal(J['hip_' + s])
    kf, kz = _sagittal(J['knee_' + s])
    af, az = _sagittal(J['ankle_' + s])
    l1, l2 = math.hypot(kf - hf, kz - hz), math.hypot(af - kf, az - kz)
    a0 = math.atan2(kf - hf, hz - kz)            # rest thigh angle from straight down (+ = forward)
    s0 = math.atan2(af - kf, kz - az)            # rest shin angle from straight down
    f, z = ankle_fwd - (hf + hips_fwd), ankle_z - (hz + hips_up)
    d = min(math.hypot(f, z), (l1 + l2) * 0.9995)
    inner = math.acos(max(-1.0, min(1.0, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))))
    bend = math.pi - inner
    thigh = math.atan2(f, -z) + math.atan2(l2 * math.sin(bend), l1 + l2 * math.cos(bend))
    shin = thigh - bend
    deg = math.degrees
    return pose(side('thigh', s, x=deg(thigh - a0), z=spread), side('shin', s, x=deg((shin - thigh) - (s0 - a0))),
                side('foot', s, x=deg(-(shin - s0)) + foot_pitch))


def ankle_on_ball(J: dict, s: str, ball_fwd: float, foot_pitch: float) -> tuple[float, float]:
    """Ankle (forward, z) for a foot pitched by `foot_pitch` degrees (- = heel up) whose ball rests on the floor
    `ball_fwd` metres ahead of the rig origin. Pair it with a toe rotation of -foot_pitch to keep the toes flat."""
    af, az = _sagittal(J['ankle_' + s])
    bf, bz = _sagittal(J['ball_' + s])
    p = math.radians(foot_pitch)
    vf, vz = bf - af, bz - az
    rf, rz = vf * math.cos(p) - vz * math.sin(p), vf * math.sin(p) + vz * math.cos(p)
    return ball_fwd - rf, bz - rz


def mirror_pose(p: dict) -> dict:
    """Swaps left and right (for the second half of a run cycle)."""
    out: dict = {}
    for k, v in p.items():
        if k == HIPS_LOC:
            out[k] = (-v[0], v[1], v[2])
        elif k.endswith('_L'):
            out[k[:-2] + '_R'] = v
        elif k.endswith('_R'):
            out[k[:-2] + '_L'] = v
        else:
            out[k] = (v[0], -v[1], -v[2])
    return out


def build_action(rig_ob, name: str, keys: list[tuple[float, dict]], length: float, loop: bool,
                 full: bool = True) -> bpy.types.Action:
    """Creates one action. Every bone named in any key is keyed at every key time (missing = rest), so
    interpolation never drifts between keys. Loops get their first key repeated at `length`.
    `full` (base clips) keys every bone of the rig and the hips location, so a clip never inherits a bone the
    previous clip left posed; overlays (`full=False`) key only the bones they move."""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig_ob.animation_data_create()
    rig_ob.animation_data.action = act
    if full:
        bones = sorted(pb.name for pb in rig_ob.pose.bones)
        uses_loc = True
    else:
        bones = sorted({b for _, p in keys for b in p if b != HIPS_LOC})
        uses_loc = any(HIPS_LOC in p for _, p in keys)
    seq = list(keys)
    if loop and (not seq or abs(seq[-1][0] - length) > 1e-6):
        seq.append((length, seq[0][1]))
    for t, p in seq:
        frame = round(t * FPS)
        for b in bones:
            pb = rig_ob.pose.bones[b]
            x, y, z = p.get(b, (0.0, 0.0, 0.0))
            pb.rotation_euler = (math.radians(x), math.radians(y), math.radians(z))
            pb.keyframe_insert('rotation_euler', frame=frame, group=b)
        if uses_loc:
            pb = rig_ob.pose.bones['hips']
            pb.location = p.get(HIPS_LOC, (0.0, 0.0, 0.0))
            pb.keyframe_insert('location', frame=frame, group='hips')
    act.use_frame_range = True
    act.frame_start = 0
    act.frame_end = round(length * FPS)
    act.use_cyclic = loop
    # Reset the pose so the next action starts from rest.
    for pb in rig_ob.pose.bones:
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
    rig_ob.animation_data.action = None
    return act
