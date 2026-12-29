"""Modifiers and multicasts: the tools and the materials with which a weaver changes a spell."""
import math
import random

import bpy
from mathutils import Euler, Vector

from .craft import KNOT, bone, brass, cord, glyph, iron, needle, of_choir, of_tool, put, rope, silver, slab, slate, steel, sword, wood
from .studio import TAU, arc, ball, bevel, blade, chunk, crystal, drop, ember, flame, glass, lamp, leaf, light, mesh, ring, rough_up, smoke, solid, tube

V = Vector


def multishot():
    of_tool()
    s, b = steel(), brass()
    for k, a in enumerate((-0.62, 0.0, 0.62)):                                # three needles in one clasp
        d = V((math.sin(a), 0, math.cos(a)))
        o = V((0, 0.05 * abs(k - 1), -1.15))
        needle(o + d * 0.1, o + d * (2.45 if k == 1 else 2.25) + V((0, -0.1, 0)), 0.13, s)
    bevel(blade([(-0.5, -1.0), (-0.62, -0.72), (-0.3, -0.5), (0.3, -0.5), (0.62, -0.72), (0.5, -1.0), (0.2, -1.25), (-0.2, -1.25)], 0.16, b, (0, -0.12, 0)), 0.03)
    ball((0, -0.3, -0.85), 0.13, silver(1.0), 4, (1, 0.5, 1))


def ricochet():
    of_tool()
    i, s, w = iron(), steel(), silver(1.6)
    P = [V((-1.4, -0.2, -1.15)), V((0.98, -0.1, -0.5)), V((-0.95, 0, 0.22)), V((0.95, -0.1, 0.98))]
    for (x, z, a) in ((1.24, -0.52, 0.1), (-1.22, 0.24, -0.08), (1.24, 0.98, 0.12)):    # struck plates
        slab((x, 0.05, z), 0.3, 0.78, 0.55, i, a, 0, 0, 0.05, int(z * 9) + 20, 0.03)
    for a, b in zip(P, P[1:-1]):
        tube([a, b], 0.034, w, 2, False)
    needle(P[2] + (P[3] - P[2]) * 0.02, P[3] + (P[3] - P[2]) * 0.0, 0.1, s)
    for q in (P[1], P[2], P[3]):
        sgn = 1 if q.x > 0 else -1
        for k in range(6):
            g = math.radians(-65 + 26 * k)
            d = V((-sgn * math.cos(g), -0.2, math.sin(g)))
            tube([q + V((sgn * 0.08, 0, 0)), q + d * (0.2 + 0.1 * (k % 2))], [0.022, 0.002], w)


def piercing():
    of_tool()
    s = steel()
    hides = [solid('hide', (0.09, 0.045, 0.03), (0.3, 0.165, 0.1), 0.6, 0, 5, 0.7), iron(), solid('oak', (0.06, 0.035, 0.02), (0.25, 0.155, 0.085), 0.6, 0, 4, 0.8, (1, 1, 0.2))]
    d = V((1, -0.35, 1)).normalized()
    for k, m in enumerate(hides):                                             # hide, iron, oak: it asks none of them
        p = d * (-0.72 + 0.62 * k)
        o = slab((p.x, p.y, p.z), 1.15 - 0.12 * k, 1.15 - 0.12 * k, 0.1, m, 0, 0, 0, 0.03, k + 1, 0.05)
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = d.to_track_quat('Y', 'Z')
        for q in range(7):
            a = TAU * q / 7
            u = d.cross(V((0, 0, 1))).normalized(); v = d.cross(u)
            n = u * math.cos(a) + v * math.sin(a)
            tube([p + d * 0.06 + n * 0.12, p + d * 0.2 + n * 0.24], [0.06, 0.002], m)
    needle(d * -1.75, d * 1.75, 0.13, s)


def homing():
    of_tool()
    b, i, w = brass(), iron(), silver(1.6)
    dial = solid('dial', (0.34, 0.29, 0.21), (0.62, 0.56, 0.42), 0.5, 0, 3, 0.2)
    o = ball((0, 0.12, -0.08), 1, dial, 6, (1.02, 0.1, 1.02))
    ring((0, 0.0, -0.08), 1.08, 0.12, b, n=60)
    ring((0, -0.02, -0.08), 0.8, 0.018, i, n=60)
    ring((0, 0.0, 1.17), 0.15, 0.04, b)
    for k in range(16):
        a = TAU * k / 16
        p = V((math.cos(a), 0, math.sin(a)))
        tube([p * 0.84 + V((0, 0.0, -0.08)), p * (0.95 if k % 4 else 0.7) + V((0, 0.0, -0.08))], 0.02 if k % 4 else 0.034, i, 2, False)
    a = 0.72                                                                   # it does not look for the north
    for s, m, L in ((1, w, 0.86), (-1, i, 0.62)):
        q = blade([(-0.14, 0), (0, L), (0.14, 0)], 0.06, m)
        put(q, (0, -0.12, -0.08), a if s > 0 else a + math.pi)
    ball((0, -0.18, -0.08), 0.12, b, 4)
    hook = solid('barb', (0.3, 0.33, 0.38), (0.66, 0.7, 0.76), 0.3, 0.9, 6, 0.2)
    t = V((math.sin(a), 0, math.cos(a))); n = V((t.z, 0, -t.x)); e = t * 0.72 + V((0, -0.13, -0.08))
    for sg in (-1, 1):
        tube([e + t * 0.1, e + n * sg * 0.15 - t * 0.1, e + n * sg * 0.22 - t * 0.26], [0.03, 0.025, 0.002], w)


def splitting():
    of_tool(rp=700)
    c = glass('c', (0.62, 0.7, 0.82), 0.14, 1.45, 0.8, 0.12)
    i = iron()
    for k, (a, L) in enumerate([(-0.62, 1.35), (0.02, 1.62), (0.66, 1.3)]):     # one crystal, three ways out of it
        d = V((math.sin(a), 0, math.cos(a)))
        o = V((0, 0, -0.5)) + d * 0.34
        crystal(o, o + d * L, 0.27, c, 6, 0.66, k + 2)
    crystal((0, 0, -0.42), (0, 0, -1.6), 0.4, c, 6, 0.3, 9)
    r = random.Random(4)
    for k in range(12):
        a = r.uniform(-1.5, 1.5)
        chunk((math.sin(a) * r.uniform(0.5, 1.4), r.uniform(-0.5, 0.2), -0.5 + math.cos(a) * r.uniform(0.2, 1.5)), r.uniform(0.03, 0.075), c, k)
    lamp((0, 1.5, -0.3), 90, (0.6, 0.75, 1.0), 0.6)


def _glass_bulb(at, r, h, up, mat, neck=0.09):
    n, seg = 16, 40
    vs, f = [], []
    for i in range(n + 1):
        t = i / n
        x = neck + (r - neck) * math.sin(min(1, t * 1.25) * math.pi / 2) ** 1.6 * (1 if t < 0.8 else 1 - 0.16 * ((t - 0.8) / 0.2) ** 2)
        for k in range(seg):
            a = TAU * k / seg
            vs.append(V((math.cos(a) * x, math.sin(a) * x, t * h * up)))
    for i in range(n):
        for k in range(seg):
            q = (k + 1) % seg
            f.append((i * seg + k, i * seg + q, (i + 1) * seg + q, (i + 1) * seg + k)[::up])
    ob = mesh(vs, f, mat, True, 'bulb')
    ob.location = at
    s = ob.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.03
    return ob


def delayed_detonation():
    of_tool()
    b, w = brass(), wood()
    g = glass('g', (0.8, 0.88, 0.9), 0.08, 1.4, 0.4, 0.0)
    sand = ember('sand', (0.06, 0.03, 0.015), (1.0, 0.16, 0.014), 2.0, 4.0, 0.7)
    _glass_bulb((0, 0, 0.02), 0.62, 0.98, 1, g)
    _glass_bulb((0, 0, -0.02), 0.62, 0.98, -1, g)
    for z in (-1.08, 1.08):
        o = ball((0, 0, z), 1, w, 5, (0.88, 0.88, 0.13))
        ring((0, 0, z), 0.86, 0.06, b, (math.pi / 2, 0, 0), 50)
    for k in range(4):
        a = TAU * k / 4 + 0.6
        tube([V((math.cos(a) * 0.76, math.sin(a) * 0.76, z)) for z in (-1.05, -0.5, 0, 0.5, 1.05)], [0.05, 0.075, 0.045, 0.075, 0.05], b)
    ball((0, 0, 0.2), 0.27, sand, 5, (1, 1, 0.7))                               # what is left above is little
    ball((0, 0, -0.76), 1, sand, 6, (0.5, 0.5, 0.26)); drop((0, 0, -0.74), 0.3, sand, 0, 1.5)
    tube([V((0, 0, 0.1)), V((0, 0, -0.55))], 0.022, light('grain', (1.0, 0.2, 0.02), 3))
    lamp((0, -0.75, -0.55), 5, (1.0, 0.35, 0.08), 0.3, (0, 0, -0.8))


def quickening():
    of_tool()
    w, b, s = wood((0.05, 0.028, 0.016), (0.26, 0.15, 0.08)), brass(), silver(1.5)
    a = math.radians(55)
    sh = blade([(-0.16, -0.75), (-0.25, 0), (-0.14, 0.62), (0, 0.98), (0.14, 0.62), (0.25, 0), (0.16, -0.75), (0, -0.92)], 0.2, w)     # a shuttle with wings
    bevel(sh, 0.04, 3); put(sh, (0.36, -0.1, 0.24), a)
    d = V((math.sin(a), 0, math.cos(a))); n = V((-d.z, 0, d.x))
    c = V((0.36, -0.3, 0.24))
    tip = blade([(-0.12, 0), (0, 0.5), (0.12, 0)], 0.1, b); put(tip, tuple(c + d * 0.66), a)
    tube([c - d * 0.4, c, c + d * 0.4], [0.05, 0.1, 0.05], s)
    pale = solid('plume', (0.32, 0.34, 0.38), (0.72, 0.72, 0.7), 0.6, 0, 6, 0.3, (3, 1, 1))
    for sg in (1, -1):
        for k in range(5):
            L = 1.5 - 0.2 * k
            o = c + d * (0.1 - 0.2 * k) + n * sg * 0.16 + V((0, 0.12 + 0.05 * k, 0))
            g = math.atan2(d.z, d.x) + math.pi - sg * (0.62 - 0.05 * k)
            leaf(o, g, L * (1 if sg > 0 else 0.8), 0.15, pale, 0.05, 0.3 * sg)


def expansion():
    of_tool()
    i, b, w = iron(), brass(), silver(1.4)
    for q, (n, R, L, W, y) in enumerate([(8, 0.62, 0.86, 0.3, 0.12), (8, 0.36, 0.62, 0.22, -0.1)]):      # an iron bud pushed open
        for k in range(n):
            a = TAU * (k + 0.5 * q) / n
            p = blade([(-W * 0.4, 0), (-W, L * 0.45), (0, L), (W, L * 0.45), (W * 0.4, 0)], 0.09, i if q == 0 else b)
            put(p, (math.sin(a) * R, y, math.cos(a) * R), a, -0.38 + 0.12 * q)
    ring((0, -0.05, 0), 0.38, 0.05, b)
    ball((0, -0.12, 0), 0.2, w, 4, (1, 0.6, 1))
    for k in range(8):
        a = TAU * k / 8
        d = V((math.sin(a), 0, math.cos(a)))
        tube([d * 0.62 + V((0, -0.3, 0)), d * 1.12 + V((0, -0.42, 0))], [0.02, 0.004], w)
    lamp((0, -0.6, 0), 9, (0.55, 0.72, 1.0), 0.3, (0, 1, 0))


def echo():
    of_tool()
    b = brass()

    def fork(x, z, m, s, y):
        tube([V((x, y, z - 1.15 * s)), V((x, y, z - 0.35 * s))], [0.085 * s, 0.075 * s], m)
        ball((x, y, z - 1.2 * s), 0.13 * s, m, 4)
        tube([V((x - 0.3 * s, y, z + 1.15 * s)), V((x - 0.3 * s, y, z + 0.1 * s)), V((x - 0.2 * s, y, z - 0.26 * s)), V((x, y, z - 0.38 * s)), V((x + 0.2 * s, y, z - 0.26 * s)), V((x + 0.3 * s, y, z + 0.1 * s)), V((x + 0.3 * s, y, z + 1.15 * s))], 0.105 * s, m)
    fork(-0.62, 0.08, b, 1.05, -0.3)
    for k, (x, a) in enumerate([(0.22, 0.42), (0.88, 0.16)]):                      # it sounds again, thinner
        g, nt, bs = __import__('sigils.studio', fromlist=['_mat'])._mat(f'ghost{k}')
        bs.inputs['Base Color'].default_value = (0.3, 0.42, 0.55, 1)
        bs.inputs['Alpha'].default_value = a
        bs.inputs['Emission Color'].default_value = (0.42, 0.62, 0.86, 1)
        bs.inputs['Emission Strength'].default_value = 0.4
        bs.inputs['Roughness'].default_value = 0.4
        fork(x, 0.08, g, 1.0 - 0.07 * k, 0.2 + 0.4 * k)
    w = silver(1.3)
    for k in range(3):
        R = 0.55 + 0.2 * k
        tube([V((-0.62 + math.cos(a) * R, -0.3, 1.0 + math.sin(a) * R * 0.8)) for a in [-0.55 + 0.11 * q for q in range(11)]], [0.02 * math.sin(math.pi * (q + 0.5) / 11) for q in range(11)], w)


def conversion():
    of_tool()
    i, b = iron(), brass()
    dye = solid('dye', (0.03, 0.09, 0.1), (0.07, 0.24, 0.25), 0.1, 0, 2, 0.2, coat=0.6)
    seg, prof = 48, [(0.0, -1.42), (0.62, -1.36), (1.02, -0.98), (1.14, -0.5), (1.04, -0.14), (0.94, -0.14), (1.0, -0.5), (0.9, -0.9)]
    vs = [V((math.cos(TAU * k / seg) * r, math.sin(TAU * k / seg) * r, z)) for r, z in prof for k in range(seg)]
    mesh(vs, [(j * seg + k, j * seg + (k + 1) % seg, (j + 1) * seg + (k + 1) % seg, (j + 1) * seg + k) for j in range(len(prof) - 1) for k in range(seg)], i, True, 'vat')
    ring((0, 0, -0.14), 1.0, 0.075, b, (math.pi / 2, 0, 0), 60)
    ball((0, 0, -0.22), 1, dye, 5, (0.98, 0.98, 0.05))
    raw = cord((0.66, 0.62, 0.52)); wet = cord((0.1, 0.34, 0.35)); hot = cord((0.62, 0.22, 0.06))
    rope([(-1.45, 0, 0.55), (-1.05, 0, 1.0), (-0.6, -0.1, 0.85), (-0.42, -0.15, 0.2), (-0.36, -0.15, -0.25)], 0.12, raw, 3, 8)   # goes in as it came, comes out as fire
    rope([(0.28, -0.2, -0.25), (0.34, -0.2, 0.25), (0.62, -0.1, 0.95), (1.08, 0, 1.08), (1.45, 0, 0.6)], 0.12, hot, 3, 8)
    e = light('ember', (1.0, 0.2, 0.02), 2.4)
    r = random.Random(1)
    for k in range(9):
        ball((0.55 + r.uniform(-0.4, 0.8), -0.35, 0.75 + r.uniform(-0.6, 0.6)), r.uniform(0.012, 0.026), e, 2)
    for x, z in ((0.3, 0.02), (1.4, 0.3)):
        drop((x, -0.32, z), 0.05, hot, 0, 1.8)


def _wet_blood():
    m = solid('wet', (0.045, 0.002, 0.004), (0.2, 0.008, 0.014), 0.16, 0, 3, 0.15, coat=0.6)
    return m


def blood_tithe():
    of_tool(back=(0.075, 0.045, 0.043), rim=(0.8, 0.6, 0.62))
    b, i, bl = brass(), iron(), _wet_blood()
    seg = 48
    prof = [(0.52, -1.42), (0.46, -1.34), (0.13, -1.2), (0.1, -0.9), (0.19, -0.8), (0.1, -0.7), (0.14, -0.55), (0.55, -0.4), (0.86, -0.08), (0.95, 0.3), (0.88, 0.3), (0.76, 0.0)]
    vs = [V((math.cos(TAU * k / seg) * r, math.sin(TAU * k / seg) * r, z)) for r, z in prof for k in range(seg)]
    mesh(vs, [(j * seg + k, j * seg + (k + 1) % seg, (j + 1) * seg + (k + 1) % seg, (j + 1) * seg + k) for j in range(len(prof) - 1) for k in range(seg)], b, True, 'cup')
    ball((0, 0, 0.22), 1, bl, 5, (0.88, 0.88, 0.06))
    for k in range(9):                                                             # a cup with thorns inside the hand
        a = TAU * k / 9
        d = V((math.cos(a), math.sin(a), 0))
        tube([d * 0.66 + V((0, 0, -0.3)), d * 0.92 + V((0, 0, -0.34)), d * 1.1 + V((0, 0, -0.1))], [0.1, 0.06, 0.002], i)
    for x, L in ((-0.62, 0.62), (0.3, 0.42), (0.74, 0.8)):
        y = -math.sqrt(max(0, 0.93 - x * x))
        tube([V((x, y, 0.32)), V((x * 1.01, y * 1.02, 0.1)), V((x * 0.96, y * 1.02, 0.3 - L))], [0.06, 0.045, 0.05], bl)
        ball((x * 0.96, y * 1.03, 0.28 - L), 0.07, bl, 4, (1, 1, 1.3))
    drop((0, -0.1, 0.92), 0.27, bl, 0, 2.2)


def overcharge():
    of_tool(back=(0.062, 0.06, 0.07))
    b, i = brass(), iron()
    g = glass('jar', (0.7, 0.84, 0.92), 0.08, 1.25, 0.2, 0.0)
    w = light('surge', (0.34, 0.52, 1.0), 5)
    seg, prof = 48, [(0.72, -1.2), (0.8, -1.05), (0.82, 0.1), (0.68, 0.45), (0.42, 0.62), (0.42, 0.75)]
    vs = [V((math.cos(TAU * k / seg) * r, math.sin(TAU * k / seg) * r, z)) for r, z in prof for k in range(seg)]
    fc = [(j * seg + k, j * seg + (k + 1) % seg, (j + 1) * seg + (k + 1) % seg, (j + 1) * seg + k) for j in range(len(prof) - 1) for k in range(seg) if not (j in (1, 2) and k in (38, 39, 40, 41))]
    o = mesh(vs, fc, g, True, 'jar'); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.04
    for z, r in ((-1.18, 0.8), (-0.92, 0.84), (0.7, 0.46)):
        ring((0, 0, z), r, 0.085, b, (math.pi / 2, 0, 0), 50)
    tube([V((0, 0, 0.72)), V((0, 0, 1.18))], 0.09, i); ball((0, 0, 1.22), 0.17, b, 4)
    tube([V((0, 0, 0.7)), V((0, 0, -0.3))], 0.035, b)
    for k, (a, e) in enumerate([((0, 0, -0.3), (-0.55, -0.2, -0.95)), ((0, 0, -0.1), (0.6, -0.3, -0.7)), ((0, 0, 0.1), (-0.62, -0.2, 0.2))]):
        arc(a, e, k + 3, 0.34, 0.02, w, 3)
    arc((0.35, -0.75, -0.1), (1.35, -0.8, 0.62), 12, 0.4, 0.024, w, 4)               # it has already found the way out
    arc((0.35, -0.75, -0.3), (1.3, -0.8, -0.85), 15, 0.4, 0.016, w, 3)
    arc((0.0, 0, 1.3), (-0.95, -0.2, 1.05), 18, 0.35, 0.014, w, 2)
    r = random.Random(3)
    for k in range(9):
        chunk((r.uniform(0.7, 1.4), r.uniform(-0.9, -0.5), r.uniform(-0.8, 0.7)), r.uniform(0.04, 0.1), g, k, (1, 0.25, 1))
    lamp((0, -0.2, -0.3), 26, (0.45, 0.6, 1.0), 0.4, (0, 0, -1.2))


def long_fuse():
    of_tool()
    c = cord((0.5, 0.42, 0.31))
    pts = []
    for k in range(34):                                                             # a coil laid by turns, burning from the outside end
        a = 0.2 - 13.86 + k * 0.42
        R = 0.26 + 0.72 * k / 33
        pts.append((math.cos(a) * R - 0.15, 0.0, math.sin(a) * R - 0.2))
    e = V(pts[-1])
    pts += [(e.x + 0.02, -0.05, e.z + 0.32), (e.x + 0.2, -0.1, e.z + 0.62)]
    rope(pts, 0.105, c, 3, 60, 5)
    q = V(pts[-1])
    burn = ember('burn', (0.02, 0.016, 0.014), (1.0, 0.15, 0.012), 4.5, 8, 0.7)
    ball(q, 0.13, burn, 4)
    ball(q + V((0.04, -0.05, 0.3)), 1, flame('tongue', 9, 1.1, 0.1), 3, (0.3, 0.08, 0.42))
    s = light('spark', (1.0, 0.26, 0.03), 4)
    r = random.Random(5)
    for k in range(9):
        a = r.uniform(-0.3, 2.2)
        d = V((math.cos(a), 0, math.sin(a)))
        L = r.uniform(0.25, 0.6)
        tube([q + d * L, q + d * (L + 0.1)], [0.014, 0.002], s)
    lamp(q + V((0, -0.35, 0.15)), 12, (1.0, 0.42, 0.12), 0.3, (0, 0, 0))


def quick_hands():
    of_tool()
    m = solid('glove', (0.1, 0.055, 0.036), (0.36, 0.2, 0.125), 0.55, 0, 6, 0.5, coat=0.15)
    b, w, s = brass(), silver(1.6), steel()
    P = V((-0.12, 0, -0.55))
    tube([P + V((-0.12, 0.1, -1.1)), P + V((-0.06, 0.05, -0.55)), P + V((0, 0, -0.15))], [0.36, 0.3, 0.36], m)
    ball(P, 0.46, m, 5, (1.05, 0.46, 0.95))
    for z in (-0.62, -0.78):
        ring(P + V((-0.06, 0.05, z)), 0.36, 0.05, b, (math.pi / 2, 0.08, 0))
    fing = [((-0.36, 0.28), (-0.52, 0.82), (-0.42, 1.18), 0.13), ((-0.12, 0.38), (-0.16, 1.02), (0.02, 1.42), 0.135), ((0.14, 0.36), (0.24, 0.96), (0.46, 1.3), 0.13), ((0.36, 0.22), (0.58, 0.66), (0.8, 0.9), 0.115), ((-0.42, -0.1), (-0.82, 0.12), (-0.95, 0.5), 0.13)]
    tips = []
    for (a, c, d, r) in fing:
        q = [P + V((a[0], 0, a[1])), P + V((c[0], -0.12, c[1])), P + V((d[0], -0.36, d[1]))]
        tube([q[0], (q[0] + q[1]) / 2 + V((0, 0.05, 0)), q[1], q[2]], [r * 1.05, r, r * 1.02, r * 0.78], m)
        ball(q[2], r * 0.8, m, 4)
        tips.append(q[2])
    needle(tips[1] + V((-0.28, -0.12, -0.3)), tips[1] + V((0.95, -0.2, 0.28)), 0.05, s)     # a thread held on every finger
    for k, t in enumerate(tips):
        ring(t - V((0, -0.05, 0.12)), 0.11, 0.018, w, (math.pi / 2 - 0.5, 0, 0), 16)
    order = [4, 0, 1, 2, 3]
    for a, c in zip(order, order[1:]):
        x, y = tips[a] - V((0, 0, 0.12)), tips[c] - V((0, 0, 0.12))
        tube([x, (x + y) / 2 - V((0, 0.1, 0.13)), y], 0.017, w)
    lamp((0.2, -1.0, 0.7), 7, (0.5, 0.7, 1.0), 0.4, (0, 0, 0.3))


def mirror_shard():
    of_tool()
    b = brass()
    m, nt, bs = __import__('sigils.studio', fromlist=['_mat'])._mat('mirror')
    bs.inputs['Base Color'].default_value = (0.62, 0.7, 0.8, 1); bs.inputs['Metallic'].default_value = 1; bs.inputs['Roughness'].default_value = 0.12
    n = 24
    for k in range(1):
        ring((0, 0, 0.3), 0.92, 0.12, b, n=60).scale = (0.86, 1, 1)
        ring((0, -0.05, 0.3), 0.8, 0.03, b, n=60).scale = (0.86, 1, 1)
    tube([V((0, 0, -0.62)), V((0, 0, -0.9)), V((0, 0, -1.2)), V((0, 0, -1.5))], [0.16, 0.09, 0.12, 0.17], b)
    for s in (-1, 1):
        tube([V((0.05 * s, 0, 1.2)), V((0.22 * s, 0, 1.42)), V((0.42 * s, 0, 1.3))], [0.07, 0.055, 0.01], b)
    r = random.Random(12)
    c = V((0.12, 0, 0.42))
    cuts = sorted(r.uniform(0, TAU) for _ in range(9))
    for k, (a0, a1) in enumerate(zip(cuts, cuts[1:] + [cuts[0] + TAU])):                  # each piece faces its own way
        pts = [(c.x, c.z)] + [(math.cos(a0 + (a1 - a0) * q / 4) * 0.7, 0.3 + math.sin(a0 + (a1 - a0) * q / 4) * 0.81) for q in range(5)]
        cx, cz = sum(p[0] for p in pts) / 6, sum(p[1] for p in pts) / 6
        pts = [(cx + (x - cx) * 0.95, cz + (z - cz) * 0.95) for x, z in pts]
        fall = k == 6
        blade([(x - cx, z - cz) for x, z in pts], 0.018, m, (cx + (0.62 if fall else 0), -0.5 if fall else 0.02, cz - (1.0 if fall else 0)), (r.uniform(-0.2, 0.2), r.uniform(-0.1, 0.1) + (0.8 if fall else 0), r.uniform(-0.25, 0.25)))
    lamp((-2.6, -5.0, 2.6), 120, (0.8, 0.86, 1.0), 1.0)


def wave_path():
    of_tool()
    cl = solid('cloth', (0.07, 0.115, 0.14), (0.2, 0.32, 0.37), 0.75, 0, 30, 0.35, (1, 6, 1), sss=0.1)
    g, w = brass(), silver(1.3)
    n, m = 70, 8
    vs, f = [], []
    path = []
    for i in range(n + 1):
        t = i / n
        x = -1.5 + 3.0 * t
        z = 0.5 * math.sin(t * TAU * 1.25 + 0.3) * (0.7 + 0.4 * t)
        path.append(V((x, 0, z)))
    for i, p in enumerate(path):
        d = (path[min(i + 1, n)] - path[max(i - 1, 0)]).normalized()
        q = V((-d.z, 0, d.x))
        k = 0.42 * (1 - 0.55 * (i / n) ** 2)
        for j in range(m + 1):
            s = j / m * 2 - 1
            vs.append(p + q * s * k * 0.5 + V((0, s * k * 0.95 + 0.06 * math.sin(i * 0.5 + j), 0)))
    W = m + 1
    for i in range(n):
        for j in range(m):
            f.append((i * W + j, i * W + j + 1, (i + 1) * W + j + 1, (i + 1) * W + j))
    o = mesh(vs, f, cl, True, 'cloth'); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = 0.03
    for j in (0, m):
        tube([vs[i * W + j] for i in range(0, n + 1, 2)], 0.034, g)
    tube([vs[i * W + 2] + V((0, -0.05, 0)) for i in range(0, n + 1, 2)], 0.014, w)
    e = path[-1]
    needle(e - V((0.05, 0, -0.02)), e + V((0.02, -0.6, 0.55)), 0.05, steel())


def keen_weave():
    of_tool()
    b, i = brass(), iron()
    n = 30
    up = [(-1.3 + 2.6 * k / n, 0.72 * math.sin(math.pi * k / n) ** 0.85) for k in range(n + 1)]
    lid = [V((x, 0, z)) for x, z in up] + [V((x, 0, -z)) for x, z in reversed(up[1:-1])]
    tube(lid, 0.1, b, 3, True, True)
    tube([V((p.x * 0.88, 0.05, p.z * 0.8)) for p in lid], 0.03, i, 3, True, True)
    white = solid('enamel', (0.36, 0.35, 0.32), (0.68, 0.66, 0.6), 0.25, 0, 3, 0.1, coat=0.5)
    ball((0, 0.12, 0), 1, white, 6, (1.02, 0.16, 0.55))
    iris = solid('iris', (0.03, 0.12, 0.16), (0.16, 0.42, 0.48), 0.2, 0, 7, 0.4, (1, 1, 1), coat=0.8)
    ball((0, -0.03, 0), 1, iris, 6, (0.5, 0.12, 0.5))
    ring((0, -0.1, 0), 0.5, 0.045, b)
    pup = solid('pupil', (0.002, 0.002, 0.003), (0.006, 0.006, 0.01), 0.15, 0, 3, 0, coat=0.8)
    blade([(-0.1, 0), (0, 0.44), (0.1, 0), (0, -0.44)], 0.05, pup, (0, -0.15, 0))
    w = silver(1.6)
    needle((0.18, -0.28, -0.1), (0.2, -0.3, 0.34), 0.012, w, False)
    s = steel()
    for k in range(5):                                                                # lashes like honed blades
        a = (k - 2) * 0.36
        x = (k - 2) * 0.42
        z = 0.72 * math.sin(math.pi * (x + 1.3) / 2.6) ** 0.85
        sword((x, 0, z + 0.06), a, 0.62 - 0.07 * abs(k - 2), 0.09, s)
    drop((0, -0.05, -1.12), 0.12, b, 0, 2.2)


def inward_pull():
    of_tool(back=(0.06, 0.06, 0.076), rim=(0.5, 0.58, 1.0))
    lode = solid('lode', (0.022, 0.022, 0.028), (0.12, 0.12, 0.15), 0.5, 0.5, 3, 0.9)
    s, i = steel(), iron()
    c = chunk((0, 0, 0), 0.62, lode, 3, jag=0.2)
    rough_up(c, 0.12, 0.35, sub=2)
    r = random.Random(7)
    for k in range(26):                                                                # nails that cannot help it
        a = TAU * k / 26 * 2.0 + r.uniform(-0.1, 0.1)
        far = k >= 15
        R = r.uniform(1.0, 1.42) if far else 0.42
        d = V((math.cos(a), r.uniform(-0.55, 0.1), math.sin(a))).normalized()
        L = r.uniform(0.4, 0.55)
        p = d * R
        t = d if not far else (d + V((-d.z, 0, d.x)) * r.uniform(0.2, 0.7)).normalized()
        m = s if k % 3 else i
        if far and R + L > 1.55:
            L = 1.55 - R + 0.15
        tube([p, p + t * L], [0.012 if far else 0.045, 0.045], m)
        q = ball(p + t * L, 0.085, m, 3, (1, 1, 0.35))
        q.rotation_mode = 'QUATERNION'; q.rotation_quaternion = t.to_track_quat('Z', 'Y')
    w = light('pull', (0.32, 0.42, 1.0), 1.1)
    for k in range(5):
        a0 = TAU * k / 5 + 0.4
        tube([V((math.cos(a0 + t * 1.3) * (1.35 - 0.6 * t), 0.25, math.sin(a0 + t * 1.3) * (1.35 - 0.6 * t))) for t in [q / 9 for q in range(10)]], [0.018 * math.sin(math.pi * (q + 0.4) / 10) for q in range(10)], w)


def empower():
    of_tool()
    i, w, b = iron(), wood(), brass()
    a = math.radians(38)
    d = V((math.sin(a), 0, math.cos(a)))
    rope_ = cord((0.34, 0.2, 0.14))
    tube([d * -1.75, d * 0.75], [0.12, 0.13], w)
    for k in range(9):
        o = ring(d * (-1.35 + 0.085 * k), 0.135, 0.04, rope_, n=20); o.rotation_mode = 'ZXY'; o.rotation_euler = (math.pi / 2, a, 0)
    hot = ember('face', (0.05, 0.03, 0.025), (1.0, 0.15, 0.012), 3.2, 2.0, 0.75)
    h = slab(tuple(d * 0.72), 1.55, 0.72, 0.68, i, a, 0, 0, 0.09, 4, 0.02)                 # a hammer that remembers the forge
    n = V((d.z, 0, -d.x))
    for s, m in ((1, hot), (-1, i)):
        slab(tuple(d * 0.72 + n * s * 0.88), 0.28, 0.86, 0.8, m, a, 0, 0, 0.08, 5 + s, 0.02)
    for s in (-1, 1):
        slab(tuple(d * 0.72 + n * s * 0.4), 0.09, 0.78, 0.74, b, a, 0, 0, 0.02, 2, 0.0)
    e = light('spark', (1.0, 0.24, 0.025), 4)
    r = random.Random(9)
    q = d * 0.72 + n * 1.05
    for k in range(13):
        g = r.uniform(-1.4, 1.2)
        v = (n * math.cos(g) + d * math.sin(g))
        L = r.uniform(0.05, 0.5)
        tube([q + v * L, q + v * (L + r.uniform(0.05, 0.16))], [0.02, 0.002], e)
    lamp(q + V((0.2, -0.6, 0)), 9, (1.0, 0.4, 0.1), 0.3, d * 0.7)


def twin_cast():
    of_choir()
    s, w = steel(), silver(1.6)
    c = cord((0.56, 0.4, 0.62))
    for k, sg in enumerate((-1, 1)):                                                      # two needles, one thread
        needle((-0.92 * sg, 0.1 * sg, -1.12), (0.92 * sg, 0.1 * sg - 0.15, 1.28), 0.14, s)
    rope([(-0.95, 0, -1.02), (-0.5, -0.35, -0.7), (0.24, -0.38, -0.05), (0.42, -0.1, 0.2), (0.1, 0.32, 0.32), (-0.34, 0.2, 0.12), (-0.3, -0.34, 0.02), (0.3, -0.42, 0.24), (0.34, 0.1, -0.02), (0.05, 0.3, -0.3), (-0.2, -0.3, -0.24), (0.45, -0.35, -0.72), (0.95, 0, -1.02)], 0.075, c, 3, 26, 9)
    for sg in (-1, 1):
        ball((0.92 * sg, -0.06 + 0.1 * sg, 1.27), 0.035, w, 3)


def triple_cast():
    of_choir()
    ms = [steel(), brass(), solid('rose', (0.2, 0.075, 0.09), (0.55, 0.26, 0.27), 0.34, 0.9, 6, 0.25)]
    for k in range(3):                                                                     # three rings of three metals, none of which can leave
        a = TAU * k / 3 + math.pi / 2
        ring((math.cos(a) * 0.52, 0, math.sin(a) * 0.52), 0.8, 0.125, ms[k], (0.24 * math.cos(a), 0, 0.24 * math.sin(a)), 60)
    w = silver(1.3)
    crystal((0, -0.05, -0.32), (0, -0.05, 0.32), 0.17, w, 6, 0.5, 2)
    c = cord((0.56, 0.4, 0.62))
    for k in range(3):
        a = TAU * k / 3 + math.pi / 2
        p = V((math.cos(a) * 1.32, -0.02, math.sin(a) * 1.32))
        for q in range(4):
            o = ring(p + V((-math.sin(a), 0, math.cos(a))) * (q - 1.5) * 0.085, 0.16, 0.036, c, n=18)
            o.rotation_mode = 'ZXY'; o.rotation_euler = (math.pi / 2, -a, 0)


SCENES = {k: (f, 1.0) for k, f in {
    'multishot': multishot, 'ricochet': ricochet, 'piercing': piercing, 'homing': homing, 'splitting': splitting, 'delayed_detonation': delayed_detonation, 'quickening': quickening,
    'expansion': expansion, 'echo': echo, 'conversion': conversion, 'blood_tithe': blood_tithe, 'overcharge': overcharge, 'long_fuse': long_fuse, 'quick_hands': quick_hands,
    'mirror_shard': mirror_shard, 'wave_path': wave_path, 'keen_weave': keen_weave, 'inward_pull': inward_pull, 'empower': empower, 'twin_cast': twin_cast, 'triple_cast': triple_cast}.items()}
