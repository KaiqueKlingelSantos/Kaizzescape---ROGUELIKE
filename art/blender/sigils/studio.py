"""The studio every sigil painting is taken in: stage, light, camera, matter and brush.

Matter is lit, not drawn: each sigil is a small scene of real materials (ice that bends light, coal, blood, bark, brass)
path traced by Cycles, then laid down with a brush (`painterly`) so that it reads as an illustration at every size.
Only light sources of the scene glow; there is no bloom pass.
"""
import math
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector

SIZE = 384
TAU = math.tau


GROUP = ''                                                                     # what the next forms belong to (`gear/fit.py` reads it)


def group(name: str = '') -> None:
    global GROUP
    GROUP = name


def reset(seed: int) -> None:
    group()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(seed)


# --------------------------------------------------------------------- matter
def _mat(name: str):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes
    bsdf = next((x for x in n if x.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        n.clear()
        bsdf = n.new('ShaderNodeBsdfPrincipled')
        out = n.new('ShaderNodeOutputMaterial')
        m.node_tree.links.new(bsdf.outputs[0], out.inputs[0])
    return m, m.node_tree, bsdf


def _tell(m, kind, dark, light_, scale, stretch, metal, power):
    """Notes on the material what it is, for the game's models (`gear/model.py`), which carry colors and no nodes."""
    m['kind'], m['dark'], m['light'] = kind, [float(c) for c in dark[:3]], [float(c) for c in light_[:3]]
    m['scale'], m['stretch'], m['metal'], m['power'] = float(scale), [float(c) for c in stretch], float(metal), float(power)


def _ramp(nt, src, stops):
    r = nt.nodes.new('ShaderNodeValToRGB')
    el = r.color_ramp.elements
    while len(el) < len(stops):
        el.new(0.5)
    for e, (pos, col) in zip(el, stops):
        e.position = pos
        e.color = (*col, 1) if len(col) == 3 else col
    nt.links.new(src, r.inputs[0])
    return r


def _noise(nt, scale, detail=6.0, rough=0.6, distortion=0.0, coord='Object', stretch=(1, 1, 1)):
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = stretch
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    n.inputs['Roughness'].default_value = rough
    n.inputs['Distortion'].default_value = distortion
    nt.links.new(tc.outputs[coord], mp.inputs[0])
    nt.links.new(mp.outputs[0], n.inputs[0])
    return n


def _bump(nt, bsdf, src, strength, dist=0.05):
    b = nt.nodes.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = strength
    b.inputs['Distance'].default_value = dist
    nt.links.new(src, b.inputs['Height'])
    nt.links.new(b.outputs[0], bsdf.inputs['Normal'])


def solid(name, dark, light, rough=0.6, metal=0.0, scale=5.0, bump=0.5, stretch=(1, 1, 1), sss=0.0, coat=0.0, distortion=0.4):
    """Worn matter: two tones broken by noise, with relief."""
    m, nt, b = _mat(name)
    _tell(m, 'solid', dark, light, scale, stretch, metal, 0)
    n = _noise(nt, scale, distortion=distortion, stretch=stretch)
    r = _ramp(nt, n.outputs[0], [(0.32, dark), (0.68, light)])
    nt.links.new(r.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (0.4, 0.15, 0.08)
        b.inputs['Subsurface Scale'].default_value = 0.25
    if coat:
        b.inputs['Coat Weight'].default_value = coat
    _bump(nt, b, n.outputs[0], bump)
    return m


def glass(name, color, rough=0.08, ior=1.31, depth=1.2, bump=0.15, scale=3.0):
    """Clear matter that is colored by how much of it the light crosses."""
    m, nt, b = _mat(name)
    _tell(m, 'glass', [c * 0.35 for c in color], color, scale, (1, 1, 1), 0, 0)
    b.inputs['Base Color'].default_value = (1, 1, 1, 1)
    b.inputs['Transmission Weight'].default_value = 1.0
    b.inputs['Roughness'].default_value = rough
    b.inputs['IOR'].default_value = ior
    v = nt.nodes.new('ShaderNodeVolumeAbsorption')
    v.inputs['Color'].default_value = (*color, 1)
    v.inputs['Density'].default_value = depth
    out = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL')
    nt.links.new(v.outputs[0], out.inputs['Volume'])
    if bump:
        n = _noise(nt, scale, 3, 0.5)
        _bump(nt, b, n.outputs[0], bump)
    return m


def ember(name, dark, hot, power=6.0, scale=4.0, cover=0.55, rough=0.9, bump=1.0):
    """A cold crust with heat in its cracks."""
    m, nt, b = _mat(name)
    _tell(m, 'ember', dark, hot, scale, (1, 1, 1), 0, power)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    w = _noise(nt, scale * 0.8, 4, 0.6)
    mix = nt.nodes.new('ShaderNodeVectorMath')
    mix.operation = 'ADD'
    sc = nt.nodes.new('ShaderNodeVectorMath')
    sc.operation = 'SCALE'
    sc.inputs['Scale'].default_value = 0.35
    nt.links.new(w.outputs[1], sc.inputs[0])
    nt.links.new(tc.outputs['Object'], mix.inputs[0])
    nt.links.new(sc.outputs[0], mix.inputs[1])
    v = nt.nodes.new('ShaderNodeTexVoronoi')
    v.feature = 'DISTANCE_TO_EDGE'
    v.inputs['Scale'].default_value = scale
    nt.links.new(mix.outputs[0], v.inputs[0])
    w_ = 0.10 + 0.22 * cover
    heat = _ramp(nt, v.outputs[0], [(0.0, [min(1, c * 1.6 + 0.12 * (i == 1)) for i, c in enumerate(hot)]), (w_ * 0.3, hot), (w_ * 0.62, [c * 0.22 for c in hot]), (w_, (0, 0, 0))])
    alive = _ramp(nt, _noise(nt, scale * 0.45, 3, 0.6, 0.5).outputs[0], [(0.36, (0.03, 0.03, 0.03)), (0.62, (1, 1, 1))])
    b.inputs['Base Color'].default_value = (*dark, 1)
    b.inputs['Roughness'].default_value = rough
    nt.links.new(heat.outputs[0], b.inputs['Emission Color'])
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = power
    nt.links.new(alive.outputs[0], mul.inputs[0])
    nt.links.new(mul.outputs[0], b.inputs['Emission Strength'])
    _bump(nt, b, v.outputs[0], bump, 0.12)
    return m


def light(name, color, power=6.0):
    """Matter that gives light. It still has a body: pale where it faces the eye, deep in its own color at the edge."""
    m, nt, b = _mat(name)
    _tell(m, 'light', color, color, 5, (1, 1, 1), 0, power)
    b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b.inputs['Emission Strength'].default_value = power
    f = nt.nodes.new('ShaderNodeLayerWeight')
    f.inputs['Blend'].default_value = 0.42
    n = _noise(nt, 5, 3, 0.5, 0.8)
    add = nt.nodes.new('ShaderNodeMath')
    add.operation = 'MULTIPLY_ADD'
    add.inputs[1].default_value = 0.5
    nt.links.new(n.outputs[0], add.inputs[0])
    nt.links.new(f.outputs['Facing'], add.inputs[2])
    hi = [c * 0.75 + 0.25 * max(color) for c in color]
    r = _ramp(nt, add.outputs[0], [(0.2, [c * 1.25 for c in hi]), (0.5, color), (1.0, [c * c * 0.4 + 0.02 * c for c in color])])
    nt.links.new(r.outputs[0], b.inputs['Emission Color'])
    return m


def smoke(name, color, density=3.0, scale=1.6, glow=None, glow_power=0.0, cut=0.45, falloff=1.0, stretch=(1, 1, 1)):
    """Volume matter for a unit-sphere domain: dense in the middle, torn by noise."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    p = nt.nodes.new('ShaderNodeVolumePrincipled')
    nt.links.new(p.outputs[0], out.inputs['Volume'])
    n = _noise(nt, scale, 7, 0.62, 0.9, stretch=stretch)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    ln = nt.nodes.new('ShaderNodeVectorMath')
    ln.operation = 'LENGTH'
    nt.links.new(tc.outputs['Object'], ln.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 1.0
    mr.inputs['From Max'].default_value = 1.0 - falloff
    nt.links.new(ln.outputs['Value'], mr.inputs[0])
    add = nt.nodes.new('ShaderNodeMath')
    add.operation = 'MULTIPLY'
    nt.links.new(mr.outputs[0], add.inputs[0])
    r = _ramp(nt, n.outputs[0], [(cut, (0, 0, 0)), (min(cut + 0.2, 1), (1, 1, 1))])
    nt.links.new(r.outputs[0], add.inputs[1])
    dn = nt.nodes.new('ShaderNodeMath')
    dn.operation = 'MULTIPLY'
    dn.inputs[1].default_value = density
    nt.links.new(add.outputs[0], dn.inputs[0])
    nt.links.new(dn.outputs[0], p.inputs['Density'])
    p.inputs['Color'].default_value = (*color, 1)
    p.inputs['Anisotropy'].default_value = 0.3
    if glow:
        g = nt.nodes.new('ShaderNodeMath')
        g.operation = 'MULTIPLY'
        g.inputs[1].default_value = glow_power
        nt.links.new(add.outputs[0], g.inputs[0])
        nt.links.new(g.outputs[0], p.inputs['Emission Strength'])
        p.inputs['Emission Color'].default_value = (*glow, 1)
    return m


# --------------------------------------------------------------------- form
def _obj(name, me, mat, smooth=True):
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if GROUP:
        ob['group'] = GROUP
    if mat:
        me.materials.append(mat)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return ob


def mesh(verts, faces, mat, smooth=False, name='m'):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    me.validate()
    return _obj(name, me, mat, smooth)


def ball(at, r, mat, sub=5, squash=(1, 1, 1)):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    me = bpy.data.meshes.new('ball')
    bm.to_mesh(me)
    bm.free()
    ob = _obj('ball', me, mat)
    ob.location = at
    ob.scale = [r * s for s in squash]
    return ob


def rough_up(ob, strength, scale, kind='CLOUDS', sub=0, mid=0.5):
    if sub:
        s = ob.modifiers.new('sub', 'SUBSURF')
        s.levels = s.render_levels = sub
    t = bpy.data.textures.new('t', kind)
    if hasattr(t, 'noise_scale'):
        t.noise_scale = scale
    d = ob.modifiers.new('disp', 'DISPLACE')
    d.texture = t
    d.strength = strength
    d.mid_level = mid
    d.texture_coords = 'GLOBAL'
    return ob


def bevel(ob, w, seg=2):
    b = ob.modifiers.new('bev', 'BEVEL')
    b.width = w
    b.segments = seg
    b.limit_method = 'ANGLE'
    return ob


def crystal(base, tip, w, mat, sides=6, shoulder=0.72, seed=0, flat=1.0):
    """A faceted prism from `base` to `tip`, with an uneven point."""
    rnd = random.Random(seed)
    a, b = Vector(base), Vector(tip)
    ax = (b - a).normalized()
    u = ax.cross(Vector((0, 1, 0.13))).normalized()
    v = ax.cross(u)
    off = rnd.uniform(0, TAU)
    ang = [off + TAU * (i + rnd.uniform(-0.22, 0.22)) / sides for i in range(sides)]
    L = (b - a).length
    vs = []
    for t, k in ((0.0, 0.62), (shoulder, 1.0)):
        for i, g in enumerate(ang):
            up = t + (rnd.uniform(-0.07, 0.07) if t else 0)
            vs.append(a + ax * L * up + (u * math.cos(g) + v * math.sin(g) * flat) * w * k)
    vs.append(b + (u * rnd.uniform(-1, 1) + v * rnd.uniform(-1, 1)) * w * 0.25)
    vs.append(a - ax * w * 0.4)
    f = []
    for i in range(sides):
        j = (i + 1) % sides
        f += [(i, j, sides + j, sides + i), (sides + i, sides + j, 2 * sides), (j, i, 2 * sides + 1)]
    ob = mesh(vs, f, mat, False, 'crystal')
    return bevel(ob, w * 0.045, 2)


def tube(points, radii, mat, res=10, smooth=True, cyclic=False, twist=None):
    """A tube through points, its radius given per point."""
    cu = bpy.data.curves.new('tube', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = 1.0
    cu.bevel_resolution = 5
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER' if smooth else 'POLY')
    pts = sp.bezier_points if smooth else sp.points
    pts.add(len(points) - 1)
    if not hasattr(radii, '__len__'):
        radii = [radii] * len(points)
    for q, p, r in zip(pts, points, radii):
        if smooth:
            q.co = p
            q.handle_left_type = q.handle_right_type = 'AUTO'
        else:
            q.co = (*p, 1)
        q.radius = r
    sp.use_cyclic_u = cyclic
    ob = bpy.data.objects.new('tube', cu)
    bpy.context.scene.collection.objects.link(ob)
    if mat:
        cu.materials.append(mat)
    return ob


def ring(at, R, r, mat, tilt=(0, 0, 0), n=48, arc=1.0, start=0.0):
    pts = [Vector((math.cos(start + TAU * arc * i / n) * R, 0, math.sin(start + TAU * arc * i / n) * R)) for i in range(n + (arc < 1))]
    ob = tube(pts, r, mat, 2, True, arc >= 1)
    ob.location = at
    ob.rotation_euler = tilt
    return ob


def blade(outline, depth, mat, at=(0, 0, 0), tilt=(0, 0, 0), edge=0.02, thin=True):
    """A flat shape (x, z) given body: a ridge along its middle and sharp borders."""
    n = len(outline)
    c = sum((Vector((x, 0, z)) for x, z in outline), Vector()) / n
    vs = [Vector((x, 0, z)) for x, z in outline]
    vs += [Vector((c.x + (x - c.x) * 0.72, -depth, c.z + (z - c.z) * 0.72)) for x, z in outline]
    vs += [Vector((c.x + (x - c.x) * 0.72, depth, c.z + (z - c.z) * 0.72)) for x, z in outline]
    f = [tuple(range(n, 2 * n)), tuple(reversed(range(2 * n, 3 * n)))]
    for i in range(n):
        j = (i + 1) % n
        f += [(i, j, n + j, n + i), (j, i, 2 * n + i, 2 * n + j)]
    ob = mesh(vs, f, mat, False, 'blade')
    ob.location = at
    ob.rotation_euler = tilt
    return ob


def leaf(at, ang, length, width, mat, curl=0.25, tilt=0.0, veins=True, saw=0.0):
    """A leaf in the picture plane, folded along its rib."""
    n, m = 14, 5
    vs, f = [], []
    for i in range(n + 1):
        t = i / n
        hw = width * math.sin(math.pi * t ** 0.72) * (1 + (saw * (0.5 - (i % 2)) if saw else 0)) + 0.002
        for k in range(-m, m + 1):
            s = k / m
            vs.append(Vector((t * length, curl * length * (t * t - 0.25) - abs(s) * hw * 0.55 + 0.03 * hw * math.cos(t * 26 - abs(s) * 5), s * hw)))
    W = 2 * m + 1
    for i in range(n):
        for k in range(2 * m):
            f.append((i * W + k, i * W + k + 1, (i + 1) * W + k + 1, (i + 1) * W + k))
    ob = mesh(vs, f, mat, True, 'leaf')
    so = ob.modifiers.new('s', 'SOLIDIFY')
    so.thickness = 0.015
    ob.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(-ang, 4, 'Y') @ Matrix.Rotation(tilt, 4, 'X')
    return ob


def chunk(at, r, mat, seed=0, squash=(1, 1, 1), jag=0.35):
    """A broken stone: the hull of scattered points."""
    import bmesh
    rnd = random.Random(seed)
    bm = bmesh.new()
    for _ in range(22):
        d = Vector([rnd.gauss(0, 1) for _ in range(3)]).normalized() * r * (1 - jag * rnd.random())
        bm.verts.new((d.x * squash[0], d.y * squash[1], d.z * squash[2]))
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    me = bpy.data.meshes.new('chunk')
    bm.to_mesh(me)
    bm.free()
    ob = _obj('chunk', me, mat, False)
    ob.location = at
    ob.rotation_euler = [rnd.uniform(0, TAU) for _ in range(3)]
    return bevel(ob, r * 0.06, 2)


def arc(a, b, seed, amp, w, mat, forks=3, depth=0):
    """A forked discharge between two points of the picture."""
    rnd = random.Random(seed)
    a, b = Vector(a), Vector(b)
    pts = [a, b]
    k = amp
    for _ in range(5):
        out = [pts[0]]
        for p, q in zip(pts, pts[1:]):
            d = (q - p)
            nrm = Vector((-d.z, rnd.uniform(-0.3, 0.3) * d.length, d.x)).normalized()
            out += [(p + q) / 2 + nrm * rnd.uniform(-1, 1) * k * 0.5, q]
        pts = out
        k *= 0.55
    n = len(pts)
    tube(pts, [w * (1 - 0.75 * i / n) if depth else w * (0.75 + 0.45 * rnd.random()) for i in range(n)], mat, 1, False)
    for i in range(forks):
        t = int(n * (0.2 + 0.6 * (i + rnd.random() * 0.5) / max(forks, 1)))
        p = pts[t]
        d = (b - a).normalized()
        g = rnd.choice((-1, 1)) * rnd.uniform(0.5, 1.0)
        e = Vector((d.x * math.cos(g) - d.z * math.sin(g), 0, d.x * math.sin(g) + d.z * math.cos(g))) * (b - a).length * rnd.uniform(0.18, 0.36)
        arc(p, p + e, seed * 7 + i + 1, amp * 0.5, w * 0.55, mat, 1 if depth == 0 else 0, depth + 1)
    return pts


def drop(at, r, mat, ang=0.0, length=2.3, squash=1.0):
    """A drop, its tail along `ang` (up by default)."""
    prof = []
    n = 22
    for i in range(n + 1):
        t = i / n
        y = -1 + t * (length + 1)
        x = math.sqrt(max(0, 1 - y * y)) if y < 0.35 else 0.937 * max(0.0, 1 - ((y - 0.35) / (length - 0.35))) ** 1.55
        prof.append((x, y))
    seg = 28
    vs, f = [], []
    for x, y in prof:
        for k in range(seg):
            g = TAU * k / seg
            vs.append(Vector((x * math.cos(g), x * math.sin(g) * squash, y)))
    for i in range(n):
        for k in range(seg):
            q = (k + 1) % seg
            f.append((i * seg + k, i * seg + q, (i + 1) * seg + q, (i + 1) * seg + k))
    ob = mesh(vs, f, mat, True, 'drop')
    ob.location = at
    ob.scale = (r, r, r)
    ob.rotation_euler = (0, ang, 0)
    s = ob.modifiers.new('s', 'SUBSURF')
    s.render_levels = 1
    return ob


# --------------------------------------------------------------------- stage
def flame(name, power=9.0, scale=1.5, lean=0.0, deep=(0.6, 0.035, 0.006), mid=(1.0, 0.24, 0.025), hot=(1.0, 0.62, 0.2)):
    """Fire for a thin upright domain (unit sphere in object space): tongues that narrow and tear upward."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new

    def op(kind, a, b=None, clamp=False):
        q = N('ShaderNodeMath')
        q.operation = kind
        q.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                q.inputs[i].default_value = v
            elif v is not None:
                L(v, q.inputs[i])
        return q.outputs[0]

    tc = N('ShaderNodeTexCoord')
    raw = N('ShaderNodeSeparateXYZ')
    L(tc.outputs['Object'], raw.inputs[0])
    h = op('ADD', op('MULTIPLY', raw.outputs[2], 0.5), 0.5)                               # 0 at the foot, 1 at the top
    warp = _noise(nt, scale * 1.1, 2, 0.5, 0.4, stretch=(1, 0.15, 0.5))
    bend = op('MULTIPLY', op('SUBTRACT', warp.outputs[0], 0.5), op('MULTIPLY', h, 1.5))
    x = op('ADD', op('SUBTRACT', raw.outputs[0], op('MULTIPLY', h, lean)), bend)
    width = op('MULTIPLY', op('POWER', op('SUBTRACT', 1.0, h, True), 0.8), 0.86)
    body = op('SUBTRACT', 1.0, op('DIVIDE', op('ABSOLUTE', x), op('ADD', width, 0.02)))     # 1 in the axis, 0 at the skin
    lick = _noise(nt, scale * 2.4, 3, 0.5, 1.6, stretch=(1, 0.12, 0.28))
    t = op('ADD', body, op('MULTIPLY', op('SUBTRACT', lick.outputs[0], 0.5), 2.7))
    t = op('SUBTRACT', t, op('MULTIPLY', h, 0.2))
    t = op('MULTIPLY', t, op('MULTIPLY', h, 8.0, True))
    r = _ramp(nt, t, [(0.13, (0, 0, 0)), (0.18, deep), (0.42, deep), (0.5, mid), (0.78, mid), (0.95, hot)])
    r.color_ramp.interpolation = 'EASE'
    e = N('ShaderNodeEmission')
    L(r.outputs[0], e.inputs[0])
    # The sheet is thin: its light is the same through any part of it.
    edge = op('SUBTRACT', 1.0, op('MULTIPLY', raw.outputs[1], raw.outputs[1]), True)
    L(op('MULTIPLY', op('MULTIPLY', op('POWER', op('MAXIMUM', t, 0.0), 0.8), power), edge), e.inputs[1])
    L(e.outputs[0], N('ShaderNodeOutputMaterial').inputs['Volume'])
    return m


def lamp(at, power, color, size=2.0, to=(0, 0, 0)):
    l = bpy.data.lights.new('l', 'AREA')
    l.energy = power
    l.color = color
    l.size = size
    l.shape = 'DISK'
    ob = bpy.data.objects.new('l', l)
    ob.location = at
    ob.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def stage(back=(0.05, 0.055, 0.07), back2=(0.012, 0.013, 0.02), key=(1.0, 0.86, 0.68), rim=(0.5, 0.65, 1.0), kp=420, rp=520, wall=2.6, relief=0.9, scale=1.3, stretch=(1, 1, 1), world=0.22, wall_mat=None, fill=75):
    """Behind every sigil: a worn wall of its own matter, lit from the top left, with a cold rim from behind."""
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    sc.world = w
    bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg is None:
        bg = w.node_tree.nodes.new('ShaderNodeBackground')
        o = w.node_tree.nodes.new('ShaderNodeOutputWorld')
        w.node_tree.links.new(bg.outputs[0], o.inputs[0])
    bg.inputs[0].default_value = (*[c * 0.6 + 0.4 * r for c, r in zip(back, rim)], 1)
    bg.inputs[1].default_value = world
    mat = wall_mat or solid('wall', [c * 0.7 for c in back2], [c * 0.62 for c in back], 0.85, 0, scale, relief, stretch, distortion=1.2)
    n = 70
    vs = [Vector((x / n * 9 - 4.5, wall, z / n * 9 - 4.5)) for z in range(n + 1) for x in range(n + 1)]
    f = [(z * (n + 1) + x, z * (n + 1) + x + 1, (z + 1) * (n + 1) + x + 1, (z + 1) * (n + 1) + x) for z in range(n) for x in range(n)]
    pl = mesh(vs, f, mat, True, 'wall')
    rough_up(pl, 0.55, 0.9)
    lamp((-3.2, -3.6, 4.2), kp, key, 2.6)
    lamp((3.4, 2.0, 2.6), rp, rim, 1.2)
    lamp((1.2, -7.5, 1.0), fill, [0.55 * a + 0.45 * b for a, b in zip(key, rim)], 5.0)         # what the eye's side gives back: no form is lost in the dark
    cam = bpy.data.cameras.new('c')
    cam.lens = 85
    ob = bpy.data.objects.new('c', cam)
    ob.location = (0, -7.4, 0.35)
    ob.rotation_euler = (Vector((0, 0, 0)) - ob.location).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(ob)
    sc.camera = ob
    return pl


def shoot(path, samples=64, size=SIZE):
    """Renders to linear float pixels and returns (h, w, 3), top row first."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    c = sc.cycles
    c.samples = samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.04
    c.use_denoising = True
    c.max_bounces = 10
    c.transmission_bounces = 8
    c.volume_bounces = 1
    c.volume_step_rate = 2.0
    c.caustics_reflective = False
    c.sample_clamp_indirect = 4.0
    c.seed = 1
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_depth = '32'
    sc.view_settings.view_transform = 'Raw' if 'Raw' in [v.identifier for v in type(sc.view_settings).bl_rna.properties['view_transform'].enum_items] else 'Standard'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    px = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(size, size, 4)[::-1, :, :3].copy()


# --------------------------------------------------------------------- brush
def _blur(a, r):
    k = 2 * r + 1
    for ax in (0, 1):
        p = np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in range(a.ndim)], mode='edge')
        c = np.cumsum(p, axis=ax, dtype=np.float64)
        n = a.shape[ax]
        a = ((np.take(c, range(k, k + n), ax) - np.take(c, range(0, n), ax)) / k).astype(np.float32)
    return a


def _strokes(img, r):
    """Kuwahara: each point takes the calmest of eight sectors around it, which leaves flat dabs with firm borders."""
    h, w, _ = img.shape
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    d = np.hypot(yy, xx)
    a = np.arctan2(yy, xx)
    num = np.zeros_like(img)
    den = np.zeros((h, w, 1), np.float32)
    P = np.pad(img, ((r, r), (r, r), (0, 0)), mode='edge')
    for s in range(8):
        diff = np.abs((a - s * TAU / 8 + math.pi) % TAU - math.pi)
        ker = np.exp(-(d / (r * 0.62)) ** 2) * np.clip(1.35 - diff / (TAU / 16), 0, 1)
        ker[r, r] = 0.6
        ker = (ker / ker.sum()).astype(np.float32)
        m = np.zeros_like(img)
        v = np.zeros_like(img)
        for iy, ix in zip(*np.nonzero(ker > 2e-3)):
            q = P[iy:iy + h, ix:ix + w]
            m += ker[iy, ix] * q
            v += ker[iy, ix] * q * q
        var = np.clip(v - m * m, 0, None).sum(2, keepdims=True)
        wt = 1.0 / (1.0 + (var * 900.0) ** 2.2)
        num += m * wt
        den += wt
    return num / np.maximum(den, 1e-6)


def tone(lin, exposure=1.0):
    """Light to tone by the brightest channel, so a violet glow stays violet: only the very hottest matter turns pale, and late."""
    x = np.maximum(lin * exposure, 0)
    m = x.max(2, keepdims=True) + 1e-6
    k = m * (2.2 * m + 0.03) / (m * (2.35 * m + 0.62) + 0.14)
    out = x / m * np.clip(k, 0, 1)
    pale = np.clip((np.log2(m) - 1.2) / 4.2, 0, 1) ** 1.5 * 0.8
    out = out * (1 - pale) + np.clip(k, 0, 1) * pale * np.array([1.0, 0.975, 0.93], np.float32)
    return np.clip(out, 0, 1) ** (1 / 2.2)


def paint(lin, exposure=1.0, sat=0.92, seed=1):
    """From light to picture: tone, brush, ink in the folds, a dry canvas grain, a dark border. Halves the size at the end."""
    g = tone(lin, exposure).astype(np.float32)
    size = g.shape[0]
    u = size / 768
    R = lambda px: max(1, round(px * u))  # noqa: E731
    broad = _strokes(g, R(9))
    fine = _strokes(g, R(4))
    lum = g.mean(2, keepdims=True)
    busy = np.abs(lum - _blur(lum, R(7)))
    busy = np.clip(_blur(busy, R(8)) * 11 - 0.12, 0, 1)
    out = broad * (1 - busy) + fine * busy                     # small brush only where there is something to see
    l = out.mean(2, keepdims=True)
    ink = np.clip((_blur(l, R(5)) - l) * 2.4, 0, 0.34)
    out = out * (1 - ink * np.array([1.0, 0.95, 0.82], np.float32))
    out = out + np.clip(l - _blur(l, R(16)), -0.2, 0.12) * 0.22  # forms hold at small sizes; no halos
    out = out.reshape(size // 2, 2, size // 2, 2, 3).mean((1, 3))
    n = size // 2
    rnd = np.random.default_rng(seed)
    out = out * (1 + 0.03 * _blur(rnd.normal(0, 1, (n, n, 1)).astype(np.float32), 1))
    m = out.mean(2, keepdims=True)
    out = m + (out - m) * sat
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    v = np.clip((np.hypot(x, y) - 0.62) / 0.72, 0, 1) ** 1.3
    out = out * (1 - 0.74 * v[..., None])
    return np.clip(out, 0, 1)


def save(rgb, path, quality=88):
    h, w, _ = rgb.shape
    im = bpy.data.images.new('out', w, h, alpha=False)
    im.colorspace_settings.name = 'sRGB'
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = rgb[::-1]
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw = path
    im.file_format = 'WEBP' if path.endswith('.webp') else 'PNG'
    im.save(quality=quality) if path.endswith('.webp') else im.save()
