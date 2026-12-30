"""Builds a hero's glTF file from its script (docs/characters/CHARACTER_ASSET_PIPELINE.md).

    .venv-blender/bin/python art/blender/build.py kaizz [--out path.glb] [--blend path.blend]

Runs Blender as a Python module (bpy 5.3.1) in the background: no window, no GPU needed. Deterministic: no
randomness, no clock, no machine state, so two builds of the same script give the same file (criterion A1).
Prints a JSON report (triangles per LOD, bones, clips, expressions, the floor pass lifts, the sole check, size and SHA-256).
"""
from __future__ import annotations

import argparse
import hashlib
import importlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
REPO = os.path.dirname(os.path.dirname(HERE))

import bpy  # noqa: E402

from kzs import anim, assemble, bake, palette, rig  # noqa: E402
from kzs.slim import slim  # noqa: E402

TEXTURE = 1024   # side of a sculpted hero's color and relief pictures; matter takes half


def material(name: str, color: tuple, emission: tuple | None = None, image=None) -> bpy.types.Material:
    m = bpy.data.materials.new(name)
    if m.node_tree is None:
        m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.8
    if image is not None:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = image
        tex.interpolation = 'Linear'
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if emission is not None:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1.0)
        bsdf.inputs['Emission Strength'].default_value = 1.0
    return m


def sculpted_material(name: str, color, relief, matter) -> bpy.types.Material:
    """The body of a sculpted hero: color, relief, and matter (G roughness, B metal; R, the shade, travels in the same picture)."""
    m = material(name, (1, 1, 1), image=color)
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    rel, nm = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeNormalMap')
    rel.image = relief
    nt.links.new(rel.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    mat, sep = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeSeparateColor')
    mat.image = matter
    nt.links.new(mat.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    return m


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lin(hex_color: int) -> tuple:
    return tuple(srgb_to_linear(x) for x in palette.hex_to_rgb(hex_color))


def _lowest(dg, lod_ob) -> float:
    ev = lod_ob.evaluated_get(dg)
    me = ev.to_mesh()
    low = min(v.co.z for v in me.vertices)
    ev.to_mesh_clear()
    return low


FLOOR_EPSILON = 0.0005   # metres above the floor a lifted frame ends at (keeps the check clear of rounding)


FLOOR_PASSES = 4         # a key added on one frame reshapes the curve between keys, so the pass repeats until clean


def floor_pass(rig_ob, lod_ob, clip_names: list[str]) -> dict:
    """Floor contact for base clips (criterion N5): wherever the gameplay mesh dips below z = 0 on a frame, the hips
    are lifted by exactly that much on that frame (a key on the hips location, which is in the rest frame, so +Y is
    up whatever the pose). Authored keys keep their feet on the floor; this catches the frames between keys, such
    as a knee meeting the floor while kneeling. The new keys reshape the hips curve between them, which can dip a
    neighbouring frame, so the pass runs again (at most FLOOR_PASSES times) until no frame dips; a clip whose first
    pass leaves no dip is keyed exactly as by one pass. Returns the largest total lift of a frame per clip, in metres,
    for the build log."""
    out = {}
    dg = bpy.context.evaluated_depsgraph_get()
    scene = bpy.context.scene
    pb = rig_ob.pose.bones['hips']
    for name in clip_names:
        act = bpy.data.actions[name]
        rig_ob.animation_data.action = act
        frames = range(int(act.frame_start), int(act.frame_end) + 1)
        total: dict[int, float] = {}
        for _ in range(FLOOR_PASSES):
            fixes = []
            for frame in frames:
                scene.frame_set(frame)
                dg.update()
                lift = -_lowest(dg, lod_ob)
                if lift > 0.0:
                    lift += FLOOR_EPSILON
                    fixes.append((frame, tuple(pb.location), lift))
            if not fixes:
                break
            for frame, loc, lift in fixes:   # read everything first: new keys change the curves between frames
                pb.location = (loc[0], loc[1] + lift, loc[2])
                pb.keyframe_insert('location', frame=frame, group='hips')
                total[frame] = total.get(frame, 0.0) + lift
        out[name] = round(max(total.values(), default=0.0), 4)
    rig_ob.animation_data.action = None
    scene.frame_set(0)
    return out


def sole_check(rig_ob, lod_ob, clip_names: list[str]) -> dict:
    """Lowest vertex of the gameplay mesh over every frame of the given clips (criterion N5)."""
    out = {}
    if not clip_names:
        return out
    dg = bpy.context.evaluated_depsgraph_get()
    scene = bpy.context.scene
    for name in clip_names:
        act = bpy.data.actions[name]
        rig_ob.animation_data.action = act
        lowest = 9.0
        for frame in range(int(act.frame_start), int(act.frame_end) + 1):
            scene.frame_set(frame)
            dg.update()
            lowest = min(lowest, _lowest(dg, lod_ob))
        out[name] = round(lowest, 4)
    rig_ob.animation_data.action = None
    scene.frame_set(0)
    return out


def export_gltf(path: str, painted: bool = False) -> None:
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=False, export_yup=True, export_apply=False,
        export_texcoords=True, export_normals=True, export_tangents=False,
        export_materials='EXPORT', export_image_format='WEBP' if painted else 'AUTO', export_image_quality=90,
        export_cameras=False, export_lights=False, export_extras=False,
        export_skins=True, export_all_influences=False, export_def_bones=False,
        # A sculpted face is lit by its relief: the change of its normals is not seen, and weighs 0.6 MB.
        export_morph=True, export_morph_normal=not painted, export_try_sparse_sk=True,
        export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
        export_optimize_animation_size=True, export_anim_single_armature=True, export_reset_pose_bones=True,
        export_rest_position_armature=True,
    )


def build(hero_name: str, out: str, blend: str | None) -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = anim.FPS
    scene.frame_start = 0
    hero = importlib.import_module('heroes.' + hero_name)

    sculpted = hasattr(hero, 'sculpture')
    J = rig.joints(hero.PROPORTIONS)
    if sculpted:
        parts = hero.sculpture(J)
        texels = bake.pack(parts, TEXTURE)
        color, relief, matter = bake.bake(parts, TEXTURE, TEXTURE // 2, say=lambda s: None)
        body = sculpted_material(f'{hero.NAME}_body', bake.image(f'{hero.NAME}_color', color, True), bake.image(f'{hero.NAME}_relief', relief, False),
                                 bake.image(f'{hero.NAME}_matter', matter, False))
    else:
        body = material(f'{hero.NAME}_body', (1, 1, 1), image=palette.make_image(f'{hero.NAME}_palette', hero.PALETTE))
    mats = [
        body,
        material(f'{hero.NAME}_accent', (0, 0, 0), emission=lin(hero.ACCENT)),
        material(f'{hero.NAME}_eyes', (0, 0, 0), emission=lin(hero.ACCENT)),
    ]
    specs = rig.bone_specs(J)
    rig_ob = rig.build_armature(f'{hero.NAME}_rig', specs)
    segs = rig.segments(specs)

    report: dict = {'hero': hero.NAME, 'bones': len(specs), 'deform_bones': len(segs), 'lods': {}}
    lods = []
    for lod in (0, 1):
        if sculpted:
            ob, rep = assemble.assemble_parts(f'{hero.NAME}_lod{lod}', parts, lod, texels, TEXTURE, mats, rig_ob, segs)
        else:
            ob, rep = assemble.assemble(f'{hero.NAME}_lod{lod}', hero.pieces(lod), mats, rig_ob, segs)
        report['lods'][f'lod{lod}'] = rep
        lods.append(ob)

    clips = hero.clips() if hasattr(hero, 'clips') else []
    overlays = set(getattr(hero, 'OVERLAYS', ()))
    for name, keys, length, loop in clips:
        anim.build_action(rig_ob, name, keys, length, loop, full=name not in overlays)
    report['clips'] = {name: {'length': length, 'loop': loop} for name, _, length, loop in clips}
    # A hero may key bones per frame from the evaluated clips (Vessa's thread spans and train) before the floor pass.
    if hasattr(hero, 'post_pass'):
        report['post_pass'] = hero.post_pass(rig_ob, [(name, length, loop, name in overlays) for name, _, length, loop in clips])
    grounded = [c for c in getattr(hero, 'GROUNDED', ()) if c in report['clips']]
    report['floor_lift_max'] = floor_pass(rig_ob, lods[1], grounded)
    checked = [c for c in getattr(hero, 'SOLE_CHECK', ()) if c in report['clips']]
    report['sole_check_min_z'] = sole_check(rig_ob, lods[1], checked)

    os.makedirs(os.path.dirname(out), exist_ok=True)
    export_gltf(out, sculpted)
    if sculpted:
        slim(out)
    data = open(out, 'rb').read()
    report['file_bytes'] = len(data)
    report['sha256'] = hashlib.sha256(data).hexdigest()
    if blend:
        os.makedirs(os.path.dirname(os.path.abspath(blend)), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(blend))
    return report


def main() -> None:
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument('hero')
    ap.add_argument('--out', default=None)
    ap.add_argument('--blend', default=None)
    a = ap.parse_args(argv)
    out = a.out or os.path.join(REPO, 'public', 'models', 'heroes', f'{a.hero}.glb')
    report = build(a.hero, os.path.abspath(out), a.blend)
    print('KZS_REPORT ' + json.dumps(report, sort_keys=True))


if __name__ == '__main__':
    main()
