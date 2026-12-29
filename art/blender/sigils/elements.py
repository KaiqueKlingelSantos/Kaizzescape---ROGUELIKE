"""The ten elements: each one is its own matter, with its own silhouette (docs/spell-art/SPELL_ART_DIRECTION.md)."""
import math
import random

import bpy
from mathutils import Vector

from .studio import (TAU, _mat, _noise, _ramp, arc, ball, bevel, blade, chunk, crystal, drop, ember, flame, glass, lamp, leaf, light, mesh, ring, rough_up,
                     smoke, solid, stage, tube)

V = Vector


def _pool(at, rx, ry, mat):
    b = ball(at, 1, mat, 5, (rx, ry, 0.07))
    return rough_up(b, 0.05, 0.5)


def fire():
    stage((0.055, 0.04, 0.038), (0.012, 0.009, 0.01), key=(1.0, 0.72, 0.5), rim=(0.35, 0.45, 0.8), kp=130, rp=260, scale=1.6)
    coal = ember('coal', (0.012, 0.010, 0.010), (1.0, 0.13, 0.01), 3.4, 2.2, 0.62)
    dead = ember('dead', (0.02, 0.018, 0.018), (0.8, 0.07, 0.006), 1.6, 2.4, 0.4)
    rnd = random.Random(4)
    for i, (x, y, z, r) in enumerate([(-0.95, 0.1, -1.15, 0.42), (-0.35, -0.35, -1.2, 0.46), (0.35, -0.3, -1.18, 0.44), (0.98, 0.1, -1.18, 0.4), (0.0, 0.25, -0.95, 0.46), (-0.62, 0.35, -0.9, 0.34),
                                     (0.62, 0.35, -0.88, 0.36), (-1.35, -0.2, -1.42, 0.3), (1.36, -0.25, -1.44, 0.3), (0.02, -0.75, -1.5, 0.36)]):
        chunk((x, y, z), r, dead if i in (3, 7, 8) else coal, i + 3, (1, 1, 0.8), 0.3)
    ball((0, 0.1, 0.2), 1, flame('f1', 9, 1.2, 0.1), 3, (1.25, 0.16, 1.45))
    ball((-0.62, 0.45, -0.25), 1, flame('f2', 7, 1.4, -0.2, mid=(0.9, 0.12, 0.012)), 3, (0.8, 0.13, 1.05))
    ball((0.68, 0.45, -0.3), 1, flame('f3', 7, 1.5, 0.25, mid=(0.9, 0.12, 0.012)), 3, (0.8, 0.13, 0.95))
    sp = light('spark', (1.0, 0.28, 0.04), 5)
    for _ in range(9):
        ball((rnd.uniform(-1.1, 1.1), rnd.uniform(-0.6, 0.2), rnd.uniform(0.1, 1.35)), rnd.uniform(0.012, 0.028), sp, 2, (1, 1, 1.7))
    lamp((0, -0.6, -0.1), 26, (1.0, 0.35, 0.08), 0.6, (0, 0.6, -1.2))


def ice():
    stage((0.05, 0.085, 0.115), (0.012, 0.02, 0.034), key=(0.86, 0.94, 1.0), rim=(0.45, 0.72, 1.0), kp=330, rp=700, scale=1.0, stretch=(1, 1, 2.2))
    clear = glass('clear', (0.42, 0.72, 0.86), 0.16, 1.31, 0.75, 0.12, 2.2)
    milk = glass('milk', (0.5, 0.75, 0.88), 0.28, 1.31, 1.3, 0.3, 4)
    rock = solid('rock', (0.02, 0.026, 0.034), (0.1, 0.13, 0.16), 0.7, 0, 3, 0.8)
    crystal((0.0, 0.1, -1.35), (0.12, 0.0, 1.38), 0.37, clear, 6, 0.7, 2)
    crystal((-0.32, 0.0, -1.3), (-0.92, -0.05, 0.72), 0.27, clear, 6, 0.72, 5)
    crystal((0.4, -0.05, -1.3), (1.02, 0.0, 0.42), 0.25, clear, 5, 0.7, 8)
    crystal((-0.6, -0.25, -1.3), (-1.3, -0.4, -0.15), 0.19, milk, 6, 0.7, 11)
    crystal((0.2, -0.5, -1.35), (0.42, -0.7, -0.1), 0.18, clear, 6, 0.72, 14)
    crystal((0.72, -0.3, -1.3), (1.4, -0.4, -0.5), 0.15, milk, 5, 0.7, 17)
    crystal((-0.2, -0.55, -1.35), (-0.32, -0.8, -0.35), 0.14, milk, 6, 0.7, 20)
    for i, (x, r) in enumerate([(-1.15, 0.42), (-0.4, 0.5), (0.45, 0.48), (1.2, 0.4)]):
        chunk((x, -0.15, -1.5), r, rock, i + 1, (1.2, 1, 0.55))
    lamp((0.1, 1.9, -0.5), 90, (0.5, 0.8, 1.0), 1.2, (0, 0, 0.4))


def lightning():
    stage((0.05, 0.05, 0.075), (0.012, 0.012, 0.022), key=(0.85, 0.85, 1.0), rim=(0.6, 0.55, 1.0), kp=120, rp=260, scale=0.9, stretch=(1, 1, 2))
    b = light('bolt', (0.32, 0.5, 1.0), 13)
    thin = light('thin', (0.3, 0.38, 1.0), 3)
    cloud = smoke('cloud', (0.30, 0.29, 0.38), 16, 1.5, cut=0.36, falloff=0.75)
    ball((-0.1, 0.35, 1.12), 1, cloud, 3, (1.75, 0.75, 0.62))
    ball((0.75, 0.0, 1.32), 1, cloud, 3, (0.95, 0.55, 0.5))
    arc((0.1, 0, 1.1), (-0.1, 0, -1.02), 11, 0.62, 0.034, b, 4)
    arc((-0.85, 0.3, 0.95), (-1.1, 0.3, -0.4), 5, 0.4, 0.011, thin, 2)
    arc((0.85, 0.3, 1.0), (1.2, 0.3, -0.1), 8, 0.4, 0.011, thin, 2)
    rock = ember('struck', (0.03, 0.03, 0.038), (0.4, 0.55, 1.0), 2.6, 1.9, 0.25, 0.7)
    dark = solid('rock', (0.02, 0.02, 0.028), (0.09, 0.09, 0.115), 0.7, 0, 3, 0.8)
    chunk((-0.1, 0, -1.4), 0.5, rock, 6, (1.3, 1, 0.8))
    for i, (x, z, r) in enumerate([(-1.0, -1.5, 0.45), (0.9, -1.5, 0.48), (1.5, -1.6, 0.3), (-0.55, -0.72, 0.09), (0.42, -0.6, 0.11), (0.62, -0.95, 0.07), (-0.8, -0.98, 0.06)]):
        chunk((x, 0.1, z), r, dark, i + 9)
    lamp((0, -0.5, 0.4), 30, (0.55, 0.68, 1.0), 0.5, (0, 0, -1.3))
    lamp((0, 0.4, 0.75), 14, (0.6, 0.68, 1.0), 0.6, (0, 0.4, 1.5))


def poison():
    stage((0.055, 0.065, 0.035), (0.013, 0.016, 0.012), key=(1.0, 0.92, 0.7), rim=(0.5, 0.75, 0.5), kp=330, rp=420, scale=1.4)
    cap = solid('cap', (0.035, 0.05, 0.012), (0.17, 0.2, 0.035), 0.32, 0, 2.6, 0.35, sss=0.25, coat=0.6)
    stem = solid('stem', (0.12, 0.11, 0.07), (0.36, 0.33, 0.2), 0.6, 0, 6, 0.6, (1, 1, 0.25), sss=0.3)
    gill = solid('gill', (0.05, 0.035, 0.03), (0.16, 0.1, 0.07), 0.6, 0, 9, 0.4)
    wart = solid('wart', (0.42, 0.42, 0.2), (0.62, 0.6, 0.34), 0.5, 0, 8, 0.4, sss=0.3)
    slime, nt, bs = _mat('slime')
    bs.inputs['Base Color'].default_value = (0.2, 0.3, 0.025, 1)
    bs.inputs['Transmission Weight'].default_value = 0.35
    bs.inputs['Roughness'].default_value = 0.08
    bs.inputs['Emission Color'].default_value = (0.3, 0.45, 0.02, 1)
    bs.inputs['Emission Strength'].default_value = 0.1
    rnd = random.Random(3)

    def toad(x, y, z0, z1, r, tilt, seed):
        q = random.Random(seed)
        top = V((x + tilt * 0.5, y, z1))
        tube([V((x, y, z0)), V((x + tilt * 0.1, y, (z0 + z1) / 2)), top], [r * 0.34, r * 0.22, r * 0.26], stem)
        prof = [(math.sin(t * math.pi / 2) ** 0.8, math.cos(t * math.pi / 2) * 0.72) for t in [i / 10 for i in range(11)]] + [(0.93, -0.12), (0.7, -0.02), (0.25, 0.1)]
        seg = 36
        vs = [V((a * r * math.cos(TAU * k / seg) * (1 + 0.05 * math.sin(3 * TAU * k / seg)), a * r * math.sin(TAU * k / seg), h * r)) for a, h in prof for k in range(seg)]
        f = [(i * seg + k, (i + 1) * seg + k, (i + 1) * seg + (k + 1) % seg, i * seg + (k + 1) % seg) for i in range(len(prof) - 1) for k in range(seg)]
        ob = mesh(vs, f, cap, True, 'cap')
        ob.data.materials.append(gill)
        for p in ob.data.polygons:
            if p.index >= 10 * seg: p.material_index = 1
        ob.location = top
        ob.rotation_euler = (0.12, tilt, 0)
        for _ in range(9):
            g, e = q.uniform(math.pi, TAU), q.uniform(0.25, 1.15)
            n = V((math.sin(e) * math.cos(g), math.sin(e) * math.sin(g), math.cos(e) * 0.76))
            n.rotate(ob.rotation_euler)
            ball(top + n * r * 0.99, r * q.uniform(0.05, 0.12), wart, 3, (1, 1, 0.7))
        for a in q.sample(range(6), 3):                                    # thick sap hanging from the rim
            g = math.pi + (a + 0.5) * math.pi / 6
            e = V((math.cos(g) * r * 0.96, math.sin(g) * r * 0.96, -0.06 * r))
            e.rotate(ob.rotation_euler)
            L = r * q.uniform(0.35, 0.9)
            tube([top + e + V((0, 0, 0.07 * r)), top + e - V((0, 0.02, L * 0.6)), top + e - V((0, 0.02, L))], [r * 0.075, r * 0.03, r * 0.028], slime)
            drop(top + e - V((0, 0.02, L + r * 0.03)), r * 0.075, slime, 0, 1.9)

    toad(0.08, 0.1, -1.35, 0.42, 0.88, 0.1, 5)
    toad(-0.92, -0.25, -1.4, -0.42, 0.42, -0.25, 7)
    toad(0.98, -0.3, -1.4, -0.62, 0.38, 0.28, 12)
    _pool((0, -0.1, -1.33), 1.55, 0.8, slime)
    for _ in range(7):
        ball((rnd.uniform(-1.1, 1.1), rnd.uniform(-0.6, 0.0), -1.27), rnd.uniform(0.04, 0.11), slime, 4, (1, 1, 0.8))
    ball((0.1, 0.9, 0.1), 1, smoke('vapor', (0.4, 0.5, 0.18), 1.5, 1.3, cut=0.45), 3, (1.7, 0.6, 1.3))
    lamp((0, -0.6, -1.1), 10, (0.6, 0.9, 0.15), 1.0, (0, 0, 0.3))


def arcane():
    stage((0.05, 0.042, 0.075), (0.013, 0.011, 0.022), key=(1.0, 0.88, 0.76), rim=(0.62, 0.45, 1.0), kp=340, rp=520, scale=1.2)
    slate = solid('slate', (0.035, 0.03, 0.05), (0.13, 0.115, 0.17), 0.5, 0, 3.5, 0.55)
    brass = solid('brass', (0.16, 0.09, 0.035), (0.5, 0.33, 0.14), 0.34, 1.0, 6, 0.3)
    g = light('glyph', (0.52, 0.2, 1.0), 3.4)
    # A standing stone, hewn to a point, with a mark cut through it.
    out = [(-0.42, -1.22), (0.42, -1.22), (0.55, -0.2), (0.4, 0.82), (0.05, 1.28), (-0.33, 0.9), (-0.55, 0.0)]
    s = blade(out, 0.24, slate)
    bevel(s, 0.03, 2)
    y = -0.27
    for a, b in [((0, -0.72), (0, 0.8)), ((0, 0.8), (-0.2, 0.5)), ((0, 0.8), (0.2, 0.5)), ((-0.25, -0.35), (0, -0.62)), ((0.25, -0.35), (0, -0.62))]:
        tube([V((a[0], y, a[1])), V((b[0], y, b[1]))], 0.027, g, 2, False)
    ring((0, y, 0.05), 0.24, 0.027, g)
    ring((0, 0, -0.1), 1.24, 0.045, brass, (0.42, 0.26, 0), 60)
    ring((0, 0, -0.1), 1.36, 0.022, brass, (-0.32, -0.42, 0), 60)
    rnd = random.Random(2)
    for i in range(7):                                                      # broken rune stones on the ring
        a = TAU * i / 7 + 0.3
        p = V((math.cos(a) * 1.24, 0, math.sin(a) * 1.24))
        p.rotate(bpy.context.scene.collection.objects[-1].rotation_euler if False else __import__('mathutils').Euler((0.42, 0.26, 0)))
        p.z -= 0.1
        c = chunk(p, 0.17, slate, i + 4, (1, 0.7, 1.15), 0.25)
        if p.y < 0.35:
            q = p + V((0, -0.17, 0))
            tube([q + V((-0.05, 0, -0.06)), q + V((0.0, 0, 0.06)), q + V((0.05, 0, -0.03))], 0.012, g, 2, False)
    lamp((0, -1.0, 0.0), 9, (0.6, 0.35, 1.0), 0.5)


def shadow():
    stage((0.036, 0.032, 0.05), (0.008, 0.007, 0.013), key=(0.7, 0.7, 0.95), rim=(0.5, 0.36, 1.0), kp=120, rp=950, scale=1.0)
    skin = solid('skin', (0.006, 0.005, 0.01), (0.035, 0.028, 0.055), 0.34, 0, 5, 0.6, (1, 1, 0.35), coat=0.35)
    claw = solid('claw', (0.09, 0.08, 0.12), (0.3, 0.27, 0.36), 0.25, 0, 8, 0.3)
    # A hand that opens out of the smoke: palm, five long fingers, claws.
    tube([V((0.05, 0.25, -1.6)), V((0.0, 0.1, -0.95)), V((0.0, 0, -0.45))], [0.3, 0.24, 0.42], skin)
    ball((0, 0, -0.38), 0.45, skin, 4, (1, 0.5, 0.85))
    fingers = [((-0.36, -0.25), (-0.92, 0.0), (-1.12, 0.5), (-0.82, 0.9), 0.13), ((-0.2, -0.05), (-0.48, 0.55), (-0.5, 1.0), (-0.16, 1.24), 0.125),
               ((0.04, 0.0), (0.12, 0.68), (0.2, 1.12), (0.42, 1.3), 0.13), ((0.24, -0.06), (0.64, 0.5), (0.85, 0.86), (0.92, 1.12), 0.115), ((0.38, -0.4), (0.92, -0.25), (1.18, 0.05), (1.12, 0.42), 0.11)]
    for i, (a, b, c, d, r) in enumerate(fingers):
        P = [V((a[0], 0, a[1])), V((b[0], -0.28, b[1])), V((c[0], -0.5, c[1])), V((d[0], -0.78, d[1]))]
        mid = [P[0], (P[0] + P[1]) / 2 + V((0, 0.06, 0)), P[1], (P[1] + P[2]) / 2 + V((0, 0.05, 0)), P[2]]
        tube(mid, [r * 1.2, r * 0.84, r * 1.08, r * 0.72, r * 0.86], skin)
        tube([P[2], (P[2] + P[3]) / 2 + (P[2] - P[1]).normalized() * 0.07, P[3]], [r * 0.8, r * 0.5, 0.006], claw)
    ball((0, 0.55, -0.55), 1, smoke('dark', (0.05, 0.04, 0.09), 9, 1.5, cut=0.42, falloff=0.9), 3, (1.75, 0.6, 1.25))
    ball((0, -0.35, -1.35), 1, smoke('low', (0.09, 0.075, 0.15), 9, 1.7, cut=0.4, falloff=0.9), 3, (1.7, 0.6, 0.55))
    lamp((0, 1.7, 0.5), 260, (0.45, 0.28, 0.95), 1.4, (0, 0, 0.2))


def holy():
    stage((0.085, 0.075, 0.06), (0.02, 0.018, 0.02), key=(1.0, 0.9, 0.72), rim=(0.7, 0.75, 1.0), kp=330, rp=420, scale=1.1)
    gold = solid('gold', (0.32, 0.18, 0.055), (0.78, 0.55, 0.24), 0.3, 1.0, 7, 0.25)
    pale = solid('pale', (0.5, 0.42, 0.3), (0.85, 0.78, 0.62), 0.35, 0.0, 5, 0.2)
    n = 16
    for i in range(n):                                                      # a gilded monstrance: long and short rays
        a = TAU * i / n
        L, w = (1.32, 0.11) if i % 2 == 0 else (0.98, 0.075)
        blade([(-w, 0.5), (-w * 0.5, L * 0.82), (0, L), (w * 0.5, L * 0.82), (w, 0.5)], 0.05, gold if i % 2 == 0 else pale, tilt=(0, a, 0))
    ring((0, -0.02, 0), 0.62, 0.07, gold)
    ring((0, -0.08, 0), 0.47, 0.03, pale)
    core = light('core', (1.0, 0.8, 0.5), 1.1)
    ball((0, 0.02, 0), 0.42, core, 5, (1, 0.3, 1))
    face = solid('host', (0.8, 0.68, 0.42), (1.0, 0.92, 0.7), 0.3, 0, 4, 0.2)
    for i in range(8):
        a = TAU * i / 8 + TAU / 16
        blade([(-0.05, 0.02), (0, 0.4), (0.05, 0.02)], 0.03, gold, (0, -0.16, 0), (0, a, 0))
    ball((0, -0.17, 0), 0.1, gold, 4)
    lamp((0, -1.2, 0.0), 14, (1.0, 0.85, 0.6), 0.4)
    lamp((0, 1.4, 0), 90, (1.0, 0.85, 0.6), 0.8, (0, 2.6, 0))
    # light that comes through between the rays
    ball((0, 0.75, 0), 1, smoke('motes', (1.0, 0.9, 0.7), 0.35, 1.0, cut=0.3), 3, (1.8, 0.6, 1.8))


def gravity():
    from .studio import solid as S
    stage((0.05, 0.055, 0.085), (0.012, 0.013, 0.024), key=(0.95, 0.92, 1.0), rim=(0.42, 0.52, 1.0), kp=300, rp=620, scale=1.1)
    wall = bpy.data.objects['wall']
    tw = wall.modifiers.new('dent', 'WARP') if False else None
    void, nt, b = _mat('void')
    b.inputs['Base Color'].default_value = (0.004, 0.004, 0.008, 1)
    b.inputs['Roughness'].default_value = 0.12
    ball((0, 0, 0), 0.5, void, 6)
    stone = S('stone', (0.05, 0.05, 0.07), (0.2, 0.2, 0.26), 0.6, 0, 4, 0.8)
    thread = light('lens', (0.3, 0.4, 1.0), 1.6)
    band = S('band', (0.12, 0.13, 0.2), (0.4, 0.43, 0.6), 0.35, 0.6, 9, 0.3, (3, 3, 0.2))
    ring((0, 0, 0), 0.565, 0.012, thread, (0.05, 0, 0), 60)
    rnd = random.Random(8)
    # Matter that falls in: stones on two arms of a spiral, larger outside, crushed to slivers near the rim.
    for arm in range(2):
        for i in range(13):
            t = i / 12
            a = arm * math.pi + 0.35 + t * 3.6
            r = 1.52 - 0.88 * t ** 0.85
            p = V((math.cos(a) * r, rnd.uniform(-0.12, 0.12) - 0.25 * math.sin(a), math.sin(a) * r * 0.9))
            s = 0.24 * (1 - t) ** 1.1 + 0.035
            c = chunk(p, s, stone, i + arm * 20, (1 + 1.6 * t, 0.8, 1 - 0.55 * t))
            c.rotation_euler = (rnd.uniform(-0.3, 0.3), -(a + math.pi / 2), 0) if t > 0.35 else c.rotation_euler
    for k, (R, w) in enumerate([(0.74, 0.016), (0.9, 0.011), (1.1, 0.008)]):
        ring((0, 0, 0), R, w, band, (1.15, 0.35, 0), 70)
    lamp((0, 1.5, 0), 120, (0.4, 0.5, 1.0), 0.8, (0, 2.6, 0))


def blood():
    stage((0.07, 0.036, 0.036), (0.016, 0.009, 0.011), key=(1.0, 0.86, 0.74), rim=(0.75, 0.45, 0.55), kp=430, rp=560, scale=1.2, stretch=(1, 1, 0.5))
    gore, nt, b = _mat('gore')
    n = _noise(nt, 2.2, 4, 0.5)
    r = _ramp(nt, n.outputs[0], [(0.35, (0.03, 0.001, 0.002)), (0.7, (0.15, 0.004, 0.008))])
    nt.links.new(r.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.24
    b.inputs['Coat Weight'].default_value = 0.6
    b.inputs['Subsurface Weight'].default_value = 0.2
    b.inputs['Subsurface Radius'].default_value = (0.5, 0.04, 0.03)
    mb = bpy.data.metaballs.new('mb')
    mb.resolution = mb.render_resolution = 0.035
    mb.threshold = 0.6
    ob = bpy.data.objects.new('mb', mb)
    bpy.context.scene.collection.objects.link(ob)
    mb.materials.append(gore)
    rnd = random.Random(6)

    def bead(p, r):
        e = mb.elements.new()
        e.co = p
        e.radius = r
    # Three strands climb out of the pool, twist round each other and gather into a hanging heart.
    for arm in range(3):
        for i in range(34):
            t = i / 33
            a = arm * TAU / 3 + t * 3.9
            R = 0.95 * (1 - t) ** 1.35 + 0.1
            bead((math.cos(a) * R, math.sin(a) * R * 0.7, -1.32 + t * 1.65), 0.29 * (1 - 0.5 * t) + 0.05 * math.sin(i * 1.7 + arm))
    for i in range(20):
        t = i / 19
        bead((0.06 * math.sin(t * 5), 0, 0.28 + t * 0.95), 0.52 * (1 - t) ** 0.8 + 0.09)
    bead((-0.2, -0.05, 0.42), 0.42); bead((0.22, -0.08, 0.36), 0.42); bead((0, -0.1, 0.18), 0.44)
    for i in range(26):
        a = TAU * i / 26
        bead((math.cos(a) * 1.15, math.sin(a) * 0.6, -1.42 + 0.04 * math.sin(i * 2.3)), 0.36)
    for i in range(12):
        bead((rnd.uniform(-0.8, 0.8), rnd.uniform(-0.4, 0.4), -1.45), 0.44)
    for x, z, s in [(-0.86, 0.75, 0.1), (0.9, 0.55, 0.12), (-1.08, 0.15, 0.07), (0.62, 1.08, 0.075), (1.2, 0.05, 0.06), (-0.55, 1.18, 0.055)]:
        drop((x, -0.2, z), s, gore, math.atan2(x, 0.9) * 0.8, 1.8)
    lamp((-0.6, -1.4, 0.4), 16, (1.0, 0.3, 0.25), 0.8)


def nature():
    stage((0.055, 0.065, 0.045), (0.014, 0.017, 0.013), key=(1.0, 0.92, 0.7), rim=(0.6, 0.85, 0.6), kp=430, rp=430, scale=1.5)
    bark = solid('bark', (0.035, 0.022, 0.013), (0.2, 0.135, 0.075), 0.75, 0, 5, 1.0, (1, 1, 0.3))
    green = solid('green', (0.025, 0.07, 0.022), (0.12, 0.26, 0.06), 0.45, 0, 4, 0.35, sss=0.15, coat=0.2)
    young = solid('young', (0.12, 0.2, 0.04), (0.34, 0.45, 0.12), 0.45, 0, 5, 0.3, sss=0.25)
    seed = solid('seed', (0.1, 0.05, 0.02), (0.34, 0.19, 0.075), 0.4, 0, 7, 0.5, (1, 1, 0.2), coat=0.4)
    earth = solid('earth', (0.02, 0.016, 0.012), (0.08, 0.062, 0.045), 0.9, 0, 6, 1)
    # A seed split open: roots grip the stone below, one thorned shoot goes up with its leaves.
    rnd = random.Random(12)
    for sx in (-1, 1):
        s = ball((sx * 0.2, 0, -0.42), 0.4, seed, 5, (0.62, 0.66, 1.05))
        s.rotation_euler = (0, sx * 0.34, 0)
    for x1, x2, x3, y, r in [(-0.3, -0.85, -1.2, -0.3, 0.1), (0.3, 0.8, 1.25, -0.25, 0.1), (-0.1, -0.35, -0.62, -0.55, 0.085), (0.12, 0.38, 0.5, -0.55, 0.085), (-0.42, -1.1, -1.55, 0.1, 0.075), (0.44, 1.05, 1.6, 0.1, 0.075)]:
        tube([V((x1 * 0.5, y * 0.2, -0.62)), V((x1, y * 0.7, -0.88)), V((x2, y, -1.02 + 0.08 * rnd.random())), V((x3, y, -1.5))], [r * 1.25, r, r * 0.8, r * 0.35], bark)
    for i, (x, r) in enumerate([(-0.95, 0.5), (0.0, 0.56), (0.95, 0.5)]):
        chunk((x, 0.15, -1.52), r, earth, i + 2, (1.2, 1, 0.75))
    stemp = [V((0, 0, -0.35)), V((-0.1, -0.05, 0.05)), V((0.08, -0.08, 0.5)), V((-0.02, -0.12, 0.95)), V((0.14, -0.14, 1.3))]
    tube(stemp, [0.1, 0.085, 0.07, 0.055, 0.02], green)
    for t, side in [(0.35, -1), (0.75, 1), (1.05, -1)]:
        p = V((0.02, -0.08, -0.1 + t * 0.9))
        tube([p, p + V((side * 0.1, -0.03, 0.05)), p + V((side * 0.17, -0.04, 0.12))], [0.045, 0.025, 0.003], bark)
    leaf((-0.06, -0.08, 0.2), math.pi - 0.42, 1.18, 0.34, green, 0.22, 0.5, saw=0.12)
    leaf((0.06, -0.08, 0.36), 0.38, 1.16, 0.34, green, 0.22, -0.4, saw=0.12)
    leaf((0.0, -0.12, 0.8), math.pi - 0.95, 0.8, 0.24, young, 0.2, 0.4, saw=0.12)
    leaf((0.02, -0.12, 0.95), 0.85, 0.72, 0.22, young, 0.2, -0.5, saw=0.12)
    leaf((0.1, -0.14, 1.15), 1.6, 0.42, 0.12, young, 0.1, 0.1)
    core = light('sap', (0.75, 0.8, 0.25), 1.5)
    ball((0, -0.12, -0.32), 0.09, core, 4, (0.7, 1, 2.4))
    lamp((0, -0.9, -0.2), 5, (0.75, 0.9, 0.35), 0.4)


SCENES = {'element.fire': (fire, 1.0), 'element.ice': (ice, 1.0), 'element.lightning': (lightning, 1.0), 'element.poison': (poison, 1.0), 'element.arcane': (arcane, 1.0),
          'element.shadow': (shadow, 1.0), 'element.light': (holy, 1.0), 'element.gravity': (gravity, 1.0), 'element.blood': (blood, 1.0), 'element.nature': (nature, 1.0)}
