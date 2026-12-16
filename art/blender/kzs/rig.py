"""The shared humanoid skeleton (docs/characters/CHARACTER_ASSET_PIPELINE.md §5).

Every hero gets the same bone names and hierarchy; only the joint positions (`Proportions`) differ, plus up
to 16 named extras. Rolls are fixed so poses mean the same thing on every bone
(docs/characters/CHARACTER_ANIMATION_GUIDELINES.md §2):
- spine, neck, head, clavicles, arms and legs: local Z points to the hero's front (-Y), so +X bends forward;
- hands and fingers: local Z points out of the palm, so +X curls the fingers;
- feet and toes: local Z points up, so +X lifts the toes.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import bpy
from mathutils import Vector

FRONT = Vector((0, -1, 0))
UP = Vector((0, 0, 1))

SHARED_BONES = (
    'root', 'hips', 'spine', 'chest', 'neck', 'head',
    'clavicle_L', 'upperarm_L', 'forearm_L', 'hand_L', 'thumb_01_L', 'thumb_02_L', 'index_01_L', 'index_02_L', 'fingers_01_L', 'fingers_02_L',
    'clavicle_R', 'upperarm_R', 'forearm_R', 'hand_R', 'thumb_01_R', 'thumb_02_R', 'index_01_R', 'index_02_R', 'fingers_01_R', 'fingers_02_R',
    'thigh_L', 'shin_L', 'foot_L', 'toe_L', 'thigh_R', 'shin_R', 'foot_R', 'toe_R',
)
SOCKETS = ('socket_hand_L', 'socket_hand_R', 'socket_back', 'socket_head', 'socket_hip')


@dataclass
class Proportions:
    """Joint positions of the rest A-pose, in metres (left side; the right side mirrors)."""
    hips_z: float = 0.96
    spine_z: float = 1.06
    chest_z: float = 1.24
    neck_z: float = 1.47
    head_z: float = 1.58
    head_top: float = 1.87
    clavicle_x: float = 0.035
    shoulder: tuple = (0.18, 1.45)
    arm_down_deg: float = 40.0
    upperarm: float = 0.29
    forearm: float = 0.26
    palm: float = 0.10
    finger: tuple = (0.05, 0.045)
    hip: tuple = (0.095, 0.90)
    knee_z: float = 0.52
    ankle_z: float = 0.095
    foot: tuple = (0.135, 0.035)     # ball: forward distance from the ankle, height
    toe: float = 0.075
    socket_back: tuple = (0.0, 0.16, 1.32)
    socket_head_up: float = 0.08
    socket_hip: tuple = (-0.2, 0.0, 0.94)
    extras: list = field(default_factory=list)   # (name, head, tail, parent, roll_vector)


@dataclass
class Joints:
    """Derived points used by both the skeleton and the mesh (one source of truth for the hero's shape)."""
    p: Proportions
    pts: dict

    def __getitem__(self, k: str) -> Vector:
        return self.pts[k]

    @property
    def arm_dir(self) -> Vector:
        a = math.radians(self.p.arm_down_deg)
        return Vector((math.cos(a), 0, -math.sin(a)))

    @property
    def palm_normal(self) -> Vector:
        """Out of the left palm (A-pose palms face the thighs): down and inward."""
        a = math.radians(self.p.arm_down_deg)
        return Vector((-math.sin(a), 0, -math.cos(a)))


def joints(p: Proportions) -> Joints:
    j: dict[str, Vector] = {}
    j['pelvis'] = Vector((0, 0, p.hips_z))
    j['spine'] = Vector((0, 0, p.spine_z))
    j['chest'] = Vector((0, 0, p.chest_z))
    j['neck'] = Vector((0, 0, p.neck_z))
    j['head'] = Vector((0, 0, p.head_z))
    j['head_top'] = Vector((0, 0, p.head_top))
    sx, sz = p.shoulder
    a = math.radians(p.arm_down_deg)
    d = Vector((math.cos(a), 0, -math.sin(a)))
    j['clavicle_L'] = Vector((p.clavicle_x, 0, sz - 0.02))
    j['shoulder_L'] = Vector((sx, 0, sz))
    j['elbow_L'] = j['shoulder_L'] + d * p.upperarm
    j['wrist_L'] = j['elbow_L'] + d * p.forearm
    j['knuckle_L'] = j['wrist_L'] + d * p.palm
    hx, hz = p.hip
    j['hip_L'] = Vector((hx, 0, hz))
    j['knee_L'] = Vector((hx + 0.005, -0.012, p.knee_z))
    j['ankle_L'] = Vector((hx + 0.01, 0.0, p.ankle_z))
    j['ball_L'] = Vector((hx + 0.012, -p.foot[0], p.foot[1]))
    j['toe_L'] = Vector((hx + 0.012, -p.foot[0] - p.toe, p.foot[1] * 0.8))
    for k in list(j):
        if k.endswith('_L'):
            v = j[k]
            j[k[:-2] + '_R'] = Vector((-v.x, v.y, v.z))
    return Joints(p, j)


def _mirror(v: Vector) -> Vector:
    return Vector((-v.x, v.y, v.z))


def bone_specs(J: Joints) -> list[tuple]:
    """(name, head, tail, parent, roll_vector, deform) for the whole skeleton."""
    p = J.p
    d = J.arm_dir
    n = J.palm_normal
    f = FRONT
    s: list[tuple] = [
        ('root', Vector((0, 0, 0)), Vector((0, 0.25, 0)), None, UP, False),
        ('hips', J['pelvis'], J['spine'], 'root', f, True),
        ('spine', J['spine'], J['chest'], 'hips', f, True),
        ('chest', J['chest'], J['neck'], 'spine', f, True),
        ('neck', J['neck'], J['head'], 'chest', f, True),
        ('head', J['head'], J['head_top'], 'neck', f, True),
    ]
    left: list[tuple] = [
        ('clavicle_L', J['clavicle_L'], J['shoulder_L'], 'chest', f, True),
        ('upperarm_L', J['shoulder_L'], J['elbow_L'], 'clavicle_L', f, True),
        ('forearm_L', J['elbow_L'], J['wrist_L'], 'upperarm_L', f, True),
        ('hand_L', J['wrist_L'], J['knuckle_L'], 'forearm_L', n, True),
    ]
    k = J['knuckle_L']
    f1, f2 = p.finger
    # Index at the front edge of the palm, the other three fingers behind it, the thumb from the palm's base.
    idx = k + f * 0.022
    left += [
        ('index_01_L', idx, idx + d * f1, 'hand_L', n, True),
        ('index_02_L', idx + d * f1, idx + d * (f1 + f2), 'index_01_L', n, True),
    ]
    mid = k + f * -0.012
    left += [
        ('fingers_01_L', mid, mid + d * f1, 'hand_L', n, True),
        ('fingers_02_L', mid + d * f1, mid + d * (f1 + f2), 'fingers_01_L', n, True),
    ]
    tb = J['wrist_L'] + d * 0.025 + f * 0.022 + n * 0.012
    tdir = (d * 0.55 + f * 0.7 + n * 0.3).normalized()
    left += [
        ('thumb_01_L', tb, tb + tdir * 0.045, 'hand_L', n, True),
        ('thumb_02_L', tb + tdir * 0.045, tb + tdir * 0.085, 'thumb_01_L', n, True),
    ]
    left += [
        ('thigh_L', J['hip_L'], J['knee_L'], 'hips', f, True),
        ('shin_L', J['knee_L'], J['ankle_L'], 'thigh_L', f, True),
        ('foot_L', J['ankle_L'], J['ball_L'], 'shin_L', UP, True),
        ('toe_L', J['ball_L'], J['toe_L'], 'foot_L', UP, True),
    ]
    grip = J['wrist_L'] + d * (p.palm * 0.55) + n * 0.035
    left.append(('socket_hand_L', grip, grip + d * 0.06, 'hand_L', n, False))
    s += left
    for name, h, t, parent, roll, deform in left:
        rn = name[:-2] + '_R'
        rp = parent[:-2] + '_R' if parent.endswith('_L') else parent
        s.append((rn, _mirror(h), _mirror(t), rp, _mirror(roll), deform))
    s.append(('socket_back', Vector(p.socket_back), Vector(p.socket_back) + Vector((0, 0.06, 0)), 'chest', UP, False))
    top = J['head_top'] + Vector((0, 0, p.socket_head_up))
    s.append(('socket_head', top, top + Vector((0, 0, 0.06)), 'head', FRONT, False))
    s.append(('socket_hip', Vector(p.socket_hip), Vector(p.socket_hip) + Vector((0, 0, -0.06)), 'hips', FRONT, False))
    for name, h, t, parent, roll in p.extras:
        s.append((name, Vector(h), Vector(t), parent, Vector(roll), True))
    return s


def build_armature(name: str, specs: list[tuple]) -> bpy.types.Object:
    data = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for bname, head, tail, parent, roll, deform in specs:
        b = data.edit_bones.new(bname)
        b.head = head
        b.tail = tail
        b.align_roll(roll)
        b.use_deform = deform
        b.use_connect = False
    for bname, head, tail, parent, roll, deform in specs:
        if parent:
            data.edit_bones[bname].parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones:
        pb.rotation_mode = 'XYZ'
    return ob


def segments(specs: list[tuple]) -> dict[str, tuple[Vector, Vector, str | None]]:
    """Rest segments of deforming bones (for weights): name -> (head, tail, parent)."""
    return {s[0]: (s[1], s[2], s[3]) for s in specs if s[5]}
