"""The seventeen spells that can be woven: each is an object with a use, never a ball of light."""
import math
import random

from mathutils import Euler, Vector

from .craft import FORK, KNOT, along, bone, brass, cord, crescent, glyph, iron, needle, of_spell, put, rope, silver, slab, slate, steel, sword, wood
from .studio import TAU, arc, ball, bevel, blade, chunk, crystal, drop, ember, flame, glass, lamp, light, mesh, ring, rough_up, smoke, solid, tube

V = Vector


def spark_bolt():
    of_spell()
    s = steel()
    needle((-0.78, 0, -0.78), (1.15, -0.25, 1.15), 0.17, s)
    t = cord((0.5, 0.6, 0.72))
    rope([(-0.72, 0, -0.72), (-1.0, 0.1, -0.5), (-1.25, 0.1, -0.85), (-0.95, -0.1, -1.2), (-0.45, -0.1, -1.05), (0.05, 0.1, -1.3), (0.7, 0.2, -1.1)], 0.068, t, 2, 14)
    w = silver(2.2)
    arc((0.55, -0.3, 0.5), (1.14, -0.3, 1.14), 4, 0.3, 0.016, w, 3)
    arc((0.0, -0.2, -0.05), (0.95, -0.3, 0.95), 9, 0.36, 0.011, w, 3)
    lamp((1.0, -0.9, 0.9), 10, (0.5, 0.7, 1.0), 0.4)


def heavy_orb():
    of_spell(kp=520)
    i, b, st = iron(), brass(), slate()
    o = ball((0, 0, 0.22), 0.86, solid('ore', (0.03, 0.034, 0.042), (0.15, 0.16, 0.185), 0.5, 0.35, 2.4, 1.0), 6)
    rough_up(o, 0.13, 0.55)
    for tilt in ((0.35, 0.3, 0), (1.45, 0.25, 0.5)):
        ring((0, 0, 0.22), 0.93, 0.085, i, tilt, 60)
    for k in range(10):
        a = TAU * k / 10
        p = V((math.cos(a) * 1.0, 0, math.sin(a) * 1.0))
        p.rotate(Euler((0.35, 0.3, 0)))
        ball(p + V((0, 0, 0.22)), 0.055, b, 3)
    for k, (x, a, w) in enumerate([(-1.0, -0.34, 0.85), (-0.35, -0.14, 0.62), (0.38, 0.16, 0.66), (1.05, 0.4, 0.8)]):      # the floor gives way under it
        slab((x, 0.1, -1.05 - 0.12 * (1 - abs(x))), w, 0.34, 1.5, st, a, 0.1, 0, 0.03, k)
    for k, (x, z) in enumerate([(-1.3, -0.45), (1.28, -0.4), (-1.05, -0.1), (1.12, 0.02), (1.42, 0.2)]):
        chunk((x, 0.1, z), 0.11 - 0.012 * k, st, k)


def prism_lance():
    of_spell(rp=760)
    c = glass('c', (0.66, 0.72, 0.84), 0.12, 1.45, 0.7, 0.1)
    b = brass()
    L, a = along((-0.2, 0, -0.2), (1.2, 0, 1.2))
    crystal((-0.02, 0, -0.02), (1.27, -0.2, 1.27), 0.27, c, 6, 0.6, 3, 0.8)
    needle((-1.35, 0.1, -1.35), (0.12, 0, 0.12), 0.1, b, False)
    for k, r in ((0.0, 0.24), (-0.1, 0.18), (-0.62, 0.15), (-0.7, 0.13)):
        o = ring((k, 0.02, k), r, 0.05, b, n=30)
        o.rotation_euler = (0, a, 0)
        o.scale = (1, 1, 1)
        o.rotation_mode = 'ZXY'
        o.rotation_euler = (math.pi / 2, a, 0)
    for s in (-1, 1):
        q = blade([(-0.05, 0), (-0.13, 0.32), (0.0, 0.6), (0.07, 0.3), (0.05, 0)], 0.035, b)
        put(q, (-0.02 + 0.1 * s, -0.02, -0.02 - 0.1 * s), a + 0.4 * s)
    lamp((0.5, 1.6, 0.4), 150, (0.85, 0.88, 1.0), 0.9, (0.6, 0, 0.6))


def rune_burst():
    of_spell()
    s, w = slate(), silver(1.8)
    r = random.Random(5)
    n = 7
    for k in range(n):                                                      # a round tablet, blown apart from its middle
        a0, a1 = TAU * k / n + 0.15, TAU * (k + 1) / n + 0.15 - 0.02
        a = (a0 + a1) / 2
        push = r.uniform(0.16, 0.4)
        pts = [(math.cos(a0) * 0.16, math.sin(a0) * 0.16), (math.cos(a0) * 0.86, math.sin(a0) * 0.86), (math.cos(a) * 0.95, math.sin(a) * 0.95), (math.cos(a1) * 0.86, math.sin(a1) * 0.86), (math.cos(a1) * 0.16, math.sin(a1) * 0.16)]
        pts = [(x * 1.12, z * 1.12) for x, z in pts]
        bevel(blade(pts, 0.11, s, (math.cos(a) * push, r.uniform(-0.45, 0.2), math.sin(a) * push), (r.uniform(-0.4, 0.4), r.uniform(-0.2, 0.2), r.uniform(-0.4, 0.4))), 0.015)
        d = V((math.cos(a), 0, math.sin(a)))
        for e in (0.42, 0.62):
            p = d * (e + push)
            tube([p + V((-d.z, 0, d.x)) * 0.09 + V((0, -0.32, 0)), p + V((d.z, 0, -d.x)) * 0.09 + V((0, -0.32, 0))], 0.017, w)
    for k in range(16):
        a, q = r.uniform(0, TAU), r.uniform(1.15, 1.5)
        chunk((math.cos(a) * q, r.uniform(-0.4, 0.3), math.sin(a) * q), r.uniform(0.025, 0.07), s, k)
    glyph(KNOT, (0, 0), 0.75, w, 0.05, -0.1)
    lamp((0, -0.1, 0), 40, (0.5, 0.7, 1.0), 0.3, (0, 1, 0))
    lamp((0, 0.3, 0), 60, (0.5, 0.7, 1.0), 0.4, (0, 2.6, 0))


def mire_field():
    of_spell(back=(0.052, 0.05, 0.058))
    tar = solid('tar', (0.006, 0.006, 0.009), (0.03, 0.027, 0.038), 0.12, 0, 1.6, 0.35, coat=0.6)
    st = slate()
    b = ball((0, 0.2, -0.75), 1, tar, 6, (1.42, 1.3, 0.16))
    rough_up(b, 0.12, 0.45)
    r = random.Random(3)
    for k in range(15):
        a = TAU * k / 15
        chunk((math.cos(a) * 1.45, 0.2 + math.sin(a) * 1.3, -0.78 + 0.05 * math.sin(a)), r.uniform(0.16, 0.27), st, k, (1.2, 1, 0.8))
    for x, y, h, l, q in [(-0.55, 0.0, 1.3, -0.25, 0.14), (0.12, 0.35, 1.72, 0.2, 0.17), (0.68, -0.05, 1.05, 0.32, 0.125), (-0.12, -0.5, 0.72, -0.2, 0.1), (0.4, -0.55, 0.5, 0.2, 0.08), (-0.95, 0.35, 0.8, -0.3, 0.1)]:
        z = -0.8                                                              # strands that rise, hook and reach for a foot
        tube([V((x, y, z)), V((x - l * 0.25, y, z + h * 0.35)), V((x + l * 0.3, y - 0.05, z + h * 0.75)), V((x + l * 1.0, y - 0.1, z + h)), V((x + l * 1.75, y - 0.12, z + h * 0.86)), V((x + l * 1.9, y - 0.12, z + h * 0.7))], [q * 2.1, q, q * 0.72, q * 0.55, q * 0.36, 0.01], tar)
    w = silver(0.9)
    for x, y, s in [(-0.3, -0.75, 0.05), (0.75, -0.62, 0.035), (-0.85, -0.3, 0.03)]:
        ball((x, y, -0.6), s, w, 3, (1, 1, 0.5))
    lamp((0, -1.6, 0.6), 30, (0.5, 0.65, 0.9), 1.5, (0, 0, -0.7))


def wisp_familiar():
    of_spell()
    b, i = brass(), iron()
    for z, r, t in ((0.62, 0.3, 0.05), (0.5, 0.5, 0.06), (-0.62, 0.5, 0.07), (-0.76, 0.32, 0.05)):
        ring((0, 0, z), r, t, b, (math.pi / 2, 0, 0), 40)
    for k in range(6):                                                      # a hand lantern whose door it has already opened
        a = TAU * k / 6 + 0.26
        if k == 4:
            continue
        tube([V((math.cos(a) * 0.5, math.sin(a) * 0.5, -0.62)), V((math.cos(a) * 0.62, math.sin(a) * 0.62, -0.05)), V((math.cos(a) * 0.5, math.sin(a) * 0.5, 0.5))], 0.035, i)
    tube([V((0, 0, 0.62)), V((0, 0, 0.78)), V((0, 0, 0.92))], [0.28, 0.1, 0.05], b)
    ring((0, 0, 1.08), 0.17, 0.035, b)
    fl = flame('ghost', 5, 1.1, 0.12, deep=(0.03, 0.1, 0.26), mid=(0.12, 0.36, 0.7), hot=(0.55, 0.85, 1.0))
    ball((0.02, -0.1, 0.02), 1, fl, 3, (0.52, 0.12, 0.62))
    eye = light('eye', (0.02, 0.05, 0.1), 0.2)
    f2 = flame('stray', 4, 1.3, -0.5, deep=(0.03, 0.1, 0.26), mid=(0.12, 0.36, 0.7), hot=(0.55, 0.85, 1.0))
    ball((0.85, -0.5, 0.35), 1, f2, 3, (0.24, 0.07, 0.42))
    w = silver(1.4)
    tube([V((0.2, -0.3, -0.45)), V((0.55, -0.5, -0.5)), V((0.95, -0.55, -0.2)), V((0.86, -0.5, 0.08))], [0.004, 0.016, 0.012, 0.004], w)
    lamp((0, -0.35, 0.0), 26, (0.45, 0.72, 1.0), 0.4, (0, 0, -0.8))
    lamp((0, 0.3, 0.0), 40, (0.45, 0.72, 1.0), 0.4, (0, 2.6, 0))


def glyph_mine():
    of_spell()
    i, b, st, w = iron(), brass(), slate(), silver(1.6)
    for k, (x, z, r) in enumerate([(-1.0, -1.35, 0.5), (0.0, -1.45, 0.6), (1.0, -1.35, 0.5)]):
        chunk((x, 0.3, z), r, st, k, (1.3, 1, 0.6))
    for side in (0, 1):                                                      # two jaws on one hinge, open, teeth in
        n = 9
        pts = []
        for k in range(n + 1):
            a = math.pi * k / n
            y = -math.sin(a) * 0.95 * (1 if side == 0 else -1)
            up = math.sin(a) * (0.42 if side == 0 else 1.25)
            pts.append(V((math.cos(a) * 1.12, y * (0.9 if side == 0 else 0.5), -0.75 + up)))
        tube(pts, 0.085, i)
        for k in range(1, n):
            p = pts[k]
            c = V((p.x * 0.55, p.y * 0.35, p.z + (0.42 if side == 0 else 0.02)))
            tube([p, p + (c - p) * 0.35, p + (c - p) * 0.72], [0.12, 0.08, 0.002], i)
    bevel(blade([(math.cos(TAU * k / 8 + 0.39) * 0.56, math.sin(TAU * k / 8 + 0.39) * 0.56 - 0.12) for k in range(8)], 0.1, b), 0.02)
    ring((0, -0.12, -0.12), 0.4, 0.022, w)
    glyph(FORK, (0, -0.12), 0.56, w, 0.06, -0.13)
    for s in (-1, 1):
        ball((s * 1.14, 0, -0.75), 0.15, b, 4)
    lamp((0, -0.35, -0.2), 16, (0.5, 0.7, 1.0), 0.3, (0, 0, -0.7))


def orbit_shards():
    of_spell(rp=700)
    o = solid('obsidian', (0.1, 0.115, 0.155), (0.32, 0.355, 0.43), 0.28, 0.5, 3, 0.25, coat=0.3)
    w = silver(1.4)
    n = 5
    tilt = Euler((-0.62, 0.22, 0))
    for k in range(n):
        a = TAU * k / n + 0.5
        p = V((math.cos(a) * 1.05, 0, math.sin(a) * 1.05)); p.rotate(tilt)
        t = V((-math.sin(a), 0, math.cos(a))); t.rotate(tilt)
        s = 1.0 - 0.28 * p.y
        crystal(p - t * 0.42 * s, p + t * 0.62 * s, 0.27 * s, o, 4, 0.45, k, 0.5)
        a2 = a - 0.42
        pts = []
        for q in range(7):
            g = a2 - 0.09 * q
            z = V((math.cos(g) * 1.05, 0, math.sin(g) * 1.05)); z.rotate(tilt)
            pts.append(z)
        tube(pts, [0.02 * (1 - q / 6.4) for q in range(7)], w)
    st = solid('hub', (0.12, 0.13, 0.16), (0.34, 0.36, 0.42), 0.4, 0.8, 5, 0.3)
    crystal((0, 0, -0.42), (0, 0, 0.42), 0.19, silver(0.8), 6, 0.5, 2)


def boomerang_blade():
    of_spell(rp=700)
    s, l = steel(), solid('grip', (0.06, 0.03, 0.02), (0.2, 0.11, 0.07), 0.7, 0, 8, 0.8)
    b = brass()
    c = crescent(1.12, 0.62, 0.16, s, 0.12, 0.72)
    c.rotation_euler = (0.18, 0.72, 0)
    e = Euler((0.18, 0.72, 0))
    at = lambda a, r: (lambda v: (v.rotate(e), v)[1])(V((math.cos(a) * r, 0, math.sin(a) * r)))  # noqa: E731
    for k in range(11):
        a = -0.42 + 0.084 * k
        p, q = at(a, 0.42), at(a, 1.16)
        u = (q - p).normalized()
        n = V((0, -1, 0))
        tube([p, p * 0.5 + q * 0.5 + n * 0.17, q, p * 0.5 + q * 0.5 - n * 0.17], 0.05, l, 6, True, True)
    for a in (-0.52, 0.52):
        p, q = at(a, 0.46), at(a, 1.12)
        tube([p, p * 0.5 + q * 0.5 + V((0, -0.17, 0)), q], 0.05, b)
    w = silver(1.1)
    for R, z in ((1.36, 0.0), (1.24, 0.12)):
        tube([V((math.cos(a) * R, 0.3 + z, math.sin(a) * R)) for a in [2.0 + 0.13 * k for k in range(13)]], [0.016 * math.sin(math.pi * (k + 0.3) / 13) for k in range(13)], w)


def coil_bolt():
    of_spell()
    b, s, w = brass(), steel(), silver(1.8)
    d = V((1, 0, 1)).normalized(); n = V((-1, 0, 1)).normalized(); y = V((0, 1, 0))
    for ph, m, r in ((0, b, 0.105), (math.pi, s, 0.085)):
        pts = []
        for k in range(61):
            t = k / 60
            g = ph + t * TAU * 2.6
            R = 0.5 * math.sin(math.pi * min(1, t * 0.93 + 0.07)) ** 0.7 * (1 - 0.35 * t)
            pts.append(d * (-1.65 + 2.55 * t) + n * math.cos(g) * R + y * math.sin(g) * R)
        tube(pts, [r * (0.35 + 0.65 * min(1, k / 14)) for k in range(61)], m, 3)
    crystal(d * 0.68, d * 1.68, 0.26, solid('tip', (0.2, 0.24, 0.3), (0.5, 0.56, 0.66), 0.2, 0.9, 4, 0.2), 4, 0.3, 2)
    ring(d * 0.78, 0.25, 0.07, b).rotation_euler = (math.pi / 2, 0, 0)
    tube([d * (-1.5 + 0.1 * k) for k in range(23)], [0.02 * math.sin(math.pi * k / 22) + 0.002 for k in range(23)], w)
    lamp(d * 0.2 + V((0, -0.8, 0)), 8, (0.5, 0.7, 1.0), 0.4)


def meteor_rune():
    of_spell(back=(0.06, 0.047, 0.046), rim=(0.5, 0.6, 0.95))
    r = random.Random(2)
    rock = ember('rock', (0.02, 0.018, 0.02), (1.0, 0.14, 0.012), 3.6, 1.8, 0.5)
    c = chunk((-0.2, 0, -0.05), 0.72, rock, 4, jag=0.22)
    rough_up(c, 0.1, 0.4, sub=2)
    for k, (sx, sz, o, p) in enumerate([(0.62, 1.35, 0.62, 9), (0.4, 1.05, 0.95, 6)]):
        f = ball((-0.2 + o, 0.3 + 0.15 * k, -0.05 + o), 1, flame(f'tail{k}', p, 1.2 + 0.3 * k, 0.0, mid=(0.95, 0.16, 0.016)), 3, (sx, 0.13, sz))
        f.rotation_euler = (0, math.pi / 4, 0)
    st = slate()
    for k, (x, a, w) in enumerate([(-1.2, -0.25, 0.8), (-0.45, 0.12, 0.7), (0.3, -0.12, 0.76), (1.12, 0.2, 0.9)]):
        slab((x, 0.1, -1.3), w, 0.3, 1.4, st, a, 0.12, 0, 0.03, k)
    for k in range(9):
        a = r.uniform(0.2, 1.4)
        chunk((-0.2 + math.cos(a) * r.uniform(0.8, 1.6), r.uniform(-0.4, 0.3), -0.05 + math.sin(a) * r.uniform(0.8, 1.5)), r.uniform(0.03, 0.085), rock, k)
    lamp((-0.2, -0.4, -0.85), 24, (1.0, 0.4, 0.12), 0.5, (-0.2, 0, -1.3))


def gravity_well():
    of_spell(back=(0.045, 0.048, 0.07), rim=(0.42, 0.52, 1.0), rp=640)
    st = slate()
    dark = solid('deep', (0.001, 0.001, 0.002), (0.004, 0.004, 0.008), 1.0)
    r = random.Random(9)
    for q in range(4):                                                       # a stair of broken paving that goes down and in
        n, R, y = 13 - 2 * q, 1.42 - 0.29 * q, -0.5 + 0.52 * q
        for k in range(n):
            a = TAU * (k + 0.5 * (q % 2)) / n + 0.12 * q
            s = slab((math.cos(a) * R, y + r.uniform(-0.05, 0.05), math.sin(a) * R), TAU * R / n * 0.92, 0.3, 0.42, st, -a + math.pi / 2, 0, 0, 0.022, k + q * 20, 0.025)
    ball((0, 1.5, 0), 0.62, dark, 4, (1, 0.2, 1))
    w = light('pull', (0.28, 0.38, 1.0), 1.3)
    for k in range(3):
        a0 = TAU * k / 3
        tube([V((math.cos(a0 + t * 2.4) * (1.05 - 0.72 * t), -0.55 + 1.6 * t, math.sin(a0 + t * 2.4) * (1.05 - 0.72 * t))) for t in [i / 12 for i in range(13)]], [0.018 * math.sin(math.pi * (i + 0.4) / 13.2) for i in range(13)], w)
    for k in range(8):
        a, R = r.uniform(0, TAU), r.uniform(0.35, 0.9)
        chunk((math.cos(a) * R, -0.8 + 0.5 * (1 - R), math.sin(a) * R), 0.03 + 0.07 * R, st, k)
    lamp((0, 0.9, 0), 26, (0.35, 0.45, 1.0), 0.5, (0, -2, 0))


def thread_snare():
    of_spell()
    c, wd, w = cord(), wood(), silver(1.3)
    pegs = [(-1.12, 0.98), (1.08, 1.08), (1.18, -0.92), (-1.0, -1.1)]
    for k, (x, z) in enumerate(pegs):
        a = math.atan2(x, z)
        tube([V((x * 0.93, -0.25, z * 0.93)), V((x * 1.02, 0.1, z * 1.02)), V((x * 1.14, 0.5, z * 1.14))], [0.1, 0.095, 0.05], wd)
        rope([(x * 0.98, -0.12, z * 0.98), (x * 0.6, -0.05, z * 0.6 - 0.06), (x * 0.3, -0.1, z * 0.3)], 0.045, c, 3, 7)
        for q in range(3):
            ring((x * (0.955 + 0.03 * q), -0.14 + 0.06 * q, z * (0.955 + 0.03 * q)), 0.12, 0.03, c, (0.9, a, 0), 20)
    rope([(math.cos(a) * 0.46 * (1 + 0.12 * math.sin(3 * a)), -0.15 - 0.06 * math.cos(2 * a), math.sin(a) * 0.46) for a in [TAU * k / 12 for k in range(13)]], 0.075, c, 3, 11, 8)   # the slip loop
    rope([(0.36, -0.28, -0.28), (0.62, -0.42, -0.5), (0.5, -0.45, -0.82), (0.72, -0.4, -1.2)], 0.06, c, 3, 5)
    for k in range(4):
        x, z = pegs[k]
        x2, z2 = pegs[(k + 1) % 4]
        rope([(x * 0.62, 0.02, z * 0.62), ((x + x2) * 0.27, 0.08, (z + z2) * 0.27), (x2 * 0.62, 0.02, z2 * 0.62)], 0.03, c, 2, 6)
    ring((0, -0.2, 0), 0.3, 0.012, w)
    glyph(KNOT, (0, 0), 0.4, w, 0.05, -0.2)


def bramble_totem():
    of_spell(back=(0.055, 0.062, 0.052), rim=(0.6, 0.8, 0.75))
    wd = wood((0.035, 0.022, 0.013), (0.2, 0.13, 0.07))
    dark = solid('hollow', (0.002, 0.002, 0.002), (0.01, 0.008, 0.006), 1.0)
    th = solid('thorn', (0.03, 0.035, 0.016), (0.13, 0.15, 0.06), 0.55, 0, 5, 0.6)
    g = light('seed', (0.6, 0.75, 0.25), 1.6)
    out = [(-0.42, -1.5), (0.42, -1.5), (0.5, -0.5), (0.62, 0.35), (0.42, 0.98), (0, 1.18), (-0.42, 0.98), (-0.62, 0.35), (-0.5, -0.5)]
    bevel(blade(out, 0.34, wd), 0.06, 3)
    for s in (-1, 1):                                                        # a face cut with few strokes
        blade([(0.1 * s, 0.32), (0.44 * s, 0.58), (0.4 * s, 0.26)], 0.03, dark, (0, -0.345, 0))
        ball((0.29 * s, -0.36, 0.38), 0.05, g, 3)
        tube([V((0.06 * s, -0.33, 0.42)), V((0.3 * s, -0.36, 0.72)), V((0.56 * s, -0.24, 0.72))], [0.035, 0.075, 0.03], wd)
        tube([V((0.42 * s, 0, 0.95)), V((0.72 * s, -0.05, 1.18)), V((0.78 * s, -0.1, 1.5))], [0.11, 0.075, 0.008], wd)
    tube([V((0, -0.33, 0.5)), V((0, -0.44, 0.1)), V((0, -0.4, -0.02))], [0.05, 0.085, 0.09], wd)
    for k in range(4):
        blade([(-0.24 + 0.125 * k, -0.26), (-0.19 + 0.125 * k, -0.5), (-0.13 + 0.125 * k, -0.26)], 0.02, dark, (0, -0.35, 0))
    for ph, a, zz in ((0.0, 1, -1.5), (math.pi, 1, -1.5)):
        pts = [V((math.cos(ph + t * 7.2) * (0.68 - 0.06 * t), math.sin(ph + t * 7.2) * 0.52, zz + t * 1.5)) for t in [k / 22 for k in range(23)]]
        tube(pts, [0.075 * (1 - 0.6 * k / 22) for k in range(23)], th, 4)
        for k in range(1, 22, 2):
            p = pts[k]; o = V((p.x, p.y, 0)).normalized()
            tube([p, p + o * 0.12 + V((0, 0, 0.05)), p + o * 0.2 + V((0, 0, 0.13))], [0.05, 0.028, 0.002], th)


def crown_of_sparks():
    of_spell()
    i, b, w = iron(), brass(), silver(2.4)
    R, n = 0.98, 9
    vs, f = [], []
    seg = 90
    for k in range(seg):
        a = TAU * k / seg
        t = (k / seg * n) % 1
        h = 0.32 + 0.85 * max(0, 1 - abs(t - 0.5) * 3.2) ** 1.3
        for rr, z in ((R, -0.35), (R * 1.07, h - 0.35), (R * 0.97, h - 0.35), (R * 0.9, -0.35)):
            vs.append(V((math.cos(a) * rr, math.sin(a) * rr, z)))
    for k in range(seg):
        q = (k + 1) % seg
        for e in range(4):
            u = (e + 1) % 4
            f.append((k * 4 + e, q * 4 + e, q * 4 + u, k * 4 + u))
    c = mesh(vs, f, i, False, 'crown')
    c.rotation_euler = (0.42, 0.08, 0)
    e = Euler((0.42, 0.08, 0))
    for z, r in ((-0.33, 0.055), (-0.1, 0.03)):
        ring((0, 0, 0), R * 1.0, r, b, (math.pi / 2 + 0.42, 0.08, 0), 60)
        o = V((0, 0, z)); o.rotate(e)
        __import__('bpy').context.scene.collection.objects[-1].location = o
    tips = []
    for k in range(n):
        a = TAU * (k + 0.5) / n
        p = V((math.cos(a) * R * 1.07, math.sin(a) * R * 1.07, 0.86)); p.rotate(e)
        tips.append(p)
        ball(p, 0.028, w, 3)
    for k in (5, 6, 7, 3, 8):
        arc(tips[k], tips[(k + 1) % n], k + 3, 0.34, 0.013, w, 2)
    arc(tips[6], tips[1], 21, 0.5, 0.012, w, 3)
    lamp((0, -0.4, 0.75), 22, (0.5, 0.7, 1.0), 0.6, (0, 0, -0.4))


def weave_lash():
    of_spell()
    l = solid('hide', (0.045, 0.025, 0.02), (0.17, 0.095, 0.07), 0.55, 0, 7, 0.7, coat=0.2)
    b, w = brass(), silver(1.8)
    pts = [(-0.52, 0, -0.62), (-0.2, 0, -0.1), (0.32, 0.05, 0.22), (0.82, 0.1, -0.08), (0.66, 0.05, -0.62), (0.12, 0, -0.62), (-0.12, -0.1, -0.1), (0.05, -0.12, 0.55), (0.55, -0.1, 0.98), (1.15, 0, 0.85)]
    path = rope(pts, 0.088, l, 4, 26, 12)
    tube([V((-1.2, 0, -1.28)), V((-0.86, 0, -0.95)), V((-0.55, 0, -0.65))], [0.12, 0.1, 0.105], l)
    for k in range(7):
        t = k / 6
        ring((-1.14 + 0.54 * t, 0, -1.22 + 0.52 * t), 0.115, 0.022, b, (math.pi / 2, math.pi / 4, 0), 24).rotation_mode = 'ZXY'
    ball((-1.24, 0, -1.32), 0.15, b, 4)
    e = V(pts[-1])
    for k, (x, z) in enumerate([(0.34, 0.02), (0.3, -0.2), (0.33, 0.24), (0.2, -0.36)]):
        tube([e, e + V((x * 0.5, 0, z * 0.3)), e + V((x, -0.05, z))], [0.03, 0.018, 0.003], w)
    lamp((1.2, -0.6, 0.9), 8, (0.5, 0.7, 1.0), 0.3)


def arc_chain():
    of_spell()
    i, w = iron(), silver(2.6)

    def link(at, ang, flat, s=1.0):
        L, R = 0.3 * s, 0.17 * s
        pts = [V((math.cos(a) * R, 0, math.sin(a) * R + (L if 0 < a < math.pi else -L) * 0.62)) for a in [TAU * (k + 0.5) / 14 for k in range(14)]]
        o = tube(pts, 0.066 * s, i, 6, True, True)
        put(o, at, ang, 0.0, 0.25 if flat else 1.35)
    a = math.radians(52)
    d = V((math.sin(a), 0, math.cos(a)))
    for k in range(4):
        link(d * (-1.55 + 0.4 * k), a, k % 2 == 0)
        link(d * (1.6 - 0.4 * k), a, k % 2 == 0)
    p, q = d * -0.2, d * 0.25
    for s, k in ((3, 0.35), (8, 0.55), (13, 0.8)):
        arc(p - V((0, 0.1, 0)), q - V((0, 0.1, 0)), s, k, 0.024 if s == 3 else 0.012, w, 4)
    for s in (17, 23):
        arc(p, p + V((-0.6 if s == 17 else 0.6, 0, 0.75 if s == 17 else -0.8)), s, 0.4, 0.011, w, 2)
    lamp((0, -0.6, 0), 26, (0.5, 0.7, 1.0), 0.4, (0, 0.5, 0))


SCENES = {k: (f, 1.0) for k, f in {
    'spark_bolt': spark_bolt, 'heavy_orb': heavy_orb, 'prism_lance': prism_lance, 'rune_burst': rune_burst, 'mire_field': mire_field, 'wisp_familiar': wisp_familiar, 'glyph_mine': glyph_mine,
    'orbit_shards': orbit_shards, 'boomerang_blade': boomerang_blade, 'coil_bolt': coil_bolt, 'meteor_rune': meteor_rune, 'gravity_well': gravity_well, 'thread_snare': thread_snare,
    'bramble_totem': bramble_totem, 'crown_of_sparks': crown_of_sparks, 'weave_lash': weave_lash, 'arc_chain': arc_chain}.items()}
