"""The sixteen fusions. Each is a third thing: the matter of one ingredient doing what the other one does, never the two side by side."""
import math
import random

from mathutils import Euler, Vector

from .craft import KNOT, along, bone, brass, cord, crescent, glyph, iron, needle, of_spell, put, rope, silver, slab, slate, steel, sword, wood
from .deliveries import V as _V  # noqa: F401
from .studio import TAU, _mat, arc, ball, bevel, blade, chunk, crystal, drop, ember, flame, glass, lamp, leaf, light, mesh, ring, rough_up, smoke, solid, stage, tube

V = Vector


def spark_volley():
    """Spark Bolt + Multishot: one burst needle, frayed into five barbs of living spark."""
    of_spell(back=(0.052, 0.062, 0.085))
    s, b, w = steel(), brass(), light('spark', (0.34, 0.5, 1.0), 2.6)
    o = V((-1.05, 0, -1.1))
    for k in range(5):
        a = math.radians(4 + 20.5 * k)
        d = V((math.sin(a), 0, math.cos(a)))
        n = V((d.z, 0, -d.x))
        L = 2.3 - 0.12 * abs(k - 2)
        e = o + d * L + V((0, -0.15, 0))
        tube([o + d * 0.35, o + d * L * 0.5 + n * 0.05 * (k - 2), o + d * (L - 0.42)], [0.11, 0.055, 0.045], s)
        q = blade([(-0.05, 0), (-0.17, -0.1), (0, 0.55), (0.17, -0.1), (0.05, 0)], 0.07, s)
        put(q, tuple(o + d * (L - 0.45) + V((0, -0.05, 0))), a)
        arc(o + d * 0.45 + V((0, -0.14, 0)), e, k + 30, 0.26, 0.017, w, 2)
    ball(o + V((0.1, 0, 0.1)), 0.34, b, 5)
    ring(o + V((0.24, -0.02, 0.24)), 0.31, 0.06, b).rotation_euler = (math.pi / 2, 0, 0)
    lamp((0.2, -0.6, 0.2), 12, (0.5, 0.65, 1.0), 0.8)


def thunderthread():
    """Spark Bolt + Arc Chain: lightning threaded through a needle's eye, sewing a torn cloth shut."""
    of_spell(back=(0.056, 0.054, 0.08))
    s, w = steel(), light('storm', (0.3, 0.46, 1.0), 4)
    cl = solid('cloth', (0.025, 0.025, 0.042), (0.085, 0.085, 0.13), 0.85, 0, 26, 0.35, (1, 5, 1))
    for sg in (-1, 1):
        n, m = 26, 12
        vs, f = [], []
        for i in range(n + 1):
            for j in range(m + 1):
                t, u = i / n * 2 - 1, j / m
                x = sg * (0.13 + 0.05 * math.sin(i * 1.3) + 0.1 * abs(math.sin(t * 3.0)) + u * 1.6)
                vs.append(V((x + t * 0.25, 0.25 + 0.12 * math.sin(t * 4 + u * 3 * sg) - 0.1 * (1 - u), t * 1.6)))
        for i in range(n):
            for j in range(m):
                q = (i * (m + 1) + j, i * (m + 1) + j + 1, (i + 1) * (m + 1) + j + 1, (i + 1) * (m + 1) + j)
                f.append(q if sg < 0 else q[::-1])
        o = mesh(vs, f, cl, True, 'cloth'); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = 0.05
    pts = [V((-0.55, -0.02, -1.42)), V((0.42, -0.02, -1.1)), V((-0.5, -0.02, -0.72)), V((0.5, -0.02, -0.38)), V((-0.42, -0.02, 0.02)), V((0.3, -0.35, 0.18))]
    for k, (a, b) in enumerate(zip(pts, pts[1:])):
        arc(a, b, k + 3, 0.2, 0.038, w, 2)
        ring(a, 0.075, 0.025, s)
    needle((0.3, -0.45, 0.2), (1.2, -0.6, 1.36), 0.15, s)
    arc((0.3, -0.5, 0.2), (0.62, -0.55, 0.95), 44, 0.4, 0.014, w, 2)
    lamp((0, -0.5, -0.5), 20, (0.45, 0.6, 1.0), 0.8, (0, 0.5, -0.5))


def shatter_orb():
    """Heavy Orb + Splitting: the iron shell opens along its own seams and the crystal inside goes on alone."""
    of_spell(rp=700)
    i, b = iron(), brass()
    c = glass('c', (0.5, 0.68, 0.84), 0.14, 1.4, 0.9, 0.12)
    r = random.Random(4)
    for k in range(5):
        a = TAU * k / 5 + math.pi / 2
        d = V((math.cos(a), -0.12, math.sin(a)))
        crystal(d * 0.28, d * 1.46, 0.23, c, 6, 0.6, k + 3)
        a2 = a + TAU / 10                                                         # between two crystals, a plate of the shell pushed out
        pts, f, n = [], [], 8
        for u in range(n + 1):
            for v in range(n + 1):
                g, h = a2 + (u / n - 0.5) * 0.92, (v / n - 0.5) * 1.5
                pts.append(V((math.cos(g) * math.cos(h), -math.sin(h), math.sin(g) * math.cos(h))) * 0.76 + V((math.cos(a2), 0, math.sin(a2))) * 0.2)
        for u in range(n):
            for v in range(n):
                f.append((u * (n + 1) + v, u * (n + 1) + v + 1, (u + 1) * (n + 1) + v + 1, (u + 1) * (n + 1) + v))
        o = mesh(pts, f, i, True, 'plate'); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.13; s.offset = 0
        bevel(o, 0.02)
        p = V((math.cos(a2), 0, math.sin(a2)))
        for h in (-0.5, 0.35):
            ball(p * 0.76 * math.cos(h) + p * 0.27 + V((0, math.sin(h) * 0.76 - 0.02, 0)), 0.05, b, 3)
    w = light('heart', (0.3, 0.55, 0.9), 1.6)
    chunk((0, -0.1, 0), 0.3, w, 4)
    for k in range(12):
        a = r.uniform(0, TAU)
        chunk((math.cos(a) * r.uniform(1.1, 1.5), r.uniform(-0.6, 0.2), math.sin(a) * r.uniform(1.1, 1.5)), r.uniform(0.03, 0.075), i if k % 2 else c, k)
    lamp((0, 0.3, 0), 50, (0.45, 0.7, 1.0), 0.4, (0, 2.6, 0))


def collapsar():
    """Heavy Orb + Gravity Well: a weight so great that the floor, the dust and the light all fall round it."""
    stage((0.05, 0.05, 0.078), (0.012, 0.012, 0.023), key=(1.0, 0.86, 0.7), rim=(0.4, 0.48, 1.0), kp=360, rp=700, scale=1.0)
    void, nt, b = _mat('void')
    b.inputs['Base Color'].default_value = (0.002, 0.002, 0.004, 1); b.inputs['Roughness'].default_value = 0.9; b.inputs['Specular IOR Level'].default_value = 0.0
    ball((0, 0, 0.1), 0.52, void, 6)
    st = slate()
    tilt = Euler((-0.36, 0.36, 0))
    r = random.Random(3)
    dust = [ember('hot', (0.03, 0.02, 0.018), (1.0, 0.24, 0.03), 3.2, 4, 0.75), st, st]
    for k in range(250):                                                            # a disc of ground stone, hot where it runs fastest
        q = r.random() ** 0.8
        R = 0.66 + 0.86 * q
        a = r.uniform(0, TAU)
        p = V((math.cos(a) * R, math.sin(a) * R, r.uniform(-0.03, 0.03) * (1 + q))); p.rotate(tilt)
        o = chunk(p + V((0, 0, 0.1)), 0.035 + 0.05 * q * r.uniform(0.6, 1.6), dust[0] if q < 0.36 else st, k, (1.8, 1, 0.8))
    for R, w, c, pw in ((0.66, 0.035, (1.0, 0.42, 0.1), 2.6), (0.76, 0.022, (1.0, 0.24, 0.035), 1.8), (0.9, 0.014, (0.5, 0.2, 0.3), 1.0), (1.12, 0.01, (0.25, 0.25, 0.8), 0.8)):
        o = ring((0, 0, 0.1), R, w, light('disc', c, pw), n=70)
        o.rotation_euler = (math.pi / 2 - 0.36, 0.36, 0)
    ring((0, -0.02, 0.1), 0.56, 0.014, light('lens', (0.4, 0.42, 1.0), 1.4), n=60)
    for k, (x, z, a, s) in enumerate([(-1.05, -1.2, 0.5, 0.62), (-0.25, -1.36, 0.1, 0.6), (0.62, -1.3, -0.35, 0.62), (1.32, -0.95, -0.8, 0.55), (-1.45, -0.6, 1.0, 0.4)]):
        slab((x, 0.1, z), s, 0.24, 0.9, st, a, 0.3, 0, 0.025, k)
    lamp((0, -0.6, -0.35), 14, (1.0, 0.45, 0.16), 0.6, (0, 0, -1.3))


def mirror_lance():
    """Prism Lance + Ricochet: a spear of sun that broke on four mirrors and is whole only as a path."""
    stage((0.08, 0.07, 0.056), (0.02, 0.018, 0.018), key=(1.0, 0.9, 0.74), rim=(0.7, 0.74, 1.0), kp=400, rp=560)
    b = brass()
    m, nt, bs = _mat('mirror')
    bs.inputs['Base Color'].default_value = (0.66, 0.7, 0.76, 1); bs.inputs['Metallic'].default_value = 1; bs.inputs['Roughness'].default_value = 0.16
    g = light('sun', (1.0, 0.62, 0.22), 2.4)
    P = [V((-0.95, -0.1, -1.5)), V((1.08, -0.1, -0.86)), V((-1.08, -0.1, -0.2)), V((1.02, -0.1, 0.5)), V((-0.05, -0.1, 1.42))]
    for k, p in enumerate(P[1:-1]):
        s = 1 if p.x > 0 else -1
        a = 0.06 * s
        q = blade([(-0.2, -0.46), (-0.26, 0.1), (-0.05, 0.5), (0.24, 0.3), (0.2, -0.4)], 0.05, m, (p.x + 0.2 * s, 0.05, p.z), (0, a, 0.75 * s))
        bevel(q, 0.01)
        ring((p.x + 0.36 * s, 0.1, p.z), 0.12, 0.045, b)
    for a, c in zip(P, P[1:-1]):
        d = (c - a)
        tube([a, a + d * 0.5, c], [0.045, 0.075, 0.045], g, 2)
    a, c = P[3], P[4]
    crystal(a + (c - a) * 0.06, c, 0.17, glass('tip', (0.95, 0.85, 0.62), 0.1, 1.4, 0.5, 0.05), 6, 0.55, 4)
    tube([a, a + (c - a) * 0.8], [0.05, 0.02], g)
    for p in P[1:-1]:
        s = 1 if p.x > 0 else -1
        for k in range(5):
            h = math.radians(-60 + 30 * k)
            tube([p, p + V((-s * math.cos(h), -0.2, math.sin(h))) * (0.16 + 0.1 * (k % 2))], [0.022, 0.002], g)
    lamp((0, -0.6, 0), 12, (1.0, 0.8, 0.5), 1.0)


def prism_fan():
    """Prism Lance + Multishot: three lances ground into the ribs of one fan."""
    of_spell(back=(0.06, 0.058, 0.07), rp=800)
    b, w = brass(), silver(1.2)
    cols = [(0.86, 0.52, 0.52), (0.9, 0.84, 0.66), (0.46, 0.7, 0.76)]
    o = V((0, 0, -1.2))
    for k, a in enumerate((-0.66, 0, 0.66)):
        d = V((math.sin(a), 0, math.cos(a)))
        L = 2.62 if k == 1 else 2.4
        crystal(o + d * 0.45, o + d * L, 0.3, glass(f'g{k}', cols[k], 0.14, 1.42, 0.9, 0.08), 6, 0.72, k + 2, 0.75)
        put(blade([(-0.1, 0), (-0.24, 0.4), (0, 0.72), (0.24, 0.4), (0.1, 0)], 0.14, b), tuple(o + d * 0.12 + V((0, -0.06, 0))), a)
    for k, a in enumerate((-0.33, 0.33)):
        d = V((math.sin(a), 0, math.cos(a)))
        needle(o + d * 0.2, o + d * 1.7, 0.045, b, False)
        ball(o + d * 1.72, 0.07, b, 4)
    for R in (0.95, 1.25):
        tube([o + V((math.sin(a) * R, -0.3, math.cos(a) * R)) for a in [-0.8 + 0.16 * k for k in range(11)]], [0.02 * math.sin(math.pi * (k + 0.5) / 11) + 0.004 for k in range(11)], b)
    ball(o, 0.3, b, 5, (1, 0.7, 1)); ball(o + V((0, -0.2, 0)), 0.13, w, 4, (1, 0.5, 1))
    lamp((0, 1.6, 0.4), 170, (0.9, 0.9, 1.0), 1.4, (0, 0, 0.3))


def twin_rune():
    """Rune Burst + Delayed Detonation: one letter written twice; the first is speaking, the second still smoulders."""
    of_spell(back=(0.065, 0.055, 0.056), rim=(0.6, 0.62, 0.95))
    st, w = slate(), light('now', (0.4, 0.6, 1.0), 2.6)
    burn = light('later', (1.0, 0.17, 0.015), 1.5)
    out = [(-0.5, -0.7), (0.42, -0.78), (0.58, -0.1), (0.5, 0.62), (0.05, 0.84), (-0.46, 0.66), (-0.6, 0.0)]
    dark = ember('char', (0.03, 0.026, 0.028), (1.0, 0.13, 0.012), 0.9, 2.2, 0.2)
    a = blade([(x * 1.18, z * 1.18) for x, z in out], 0.16, dark, (0.5, 0.35, 0.42), (0.0, 0.16, -0.12)); bevel(a, 0.03)
    glyph(KNOT, (0.62, 0.55), 1.05, burn, 0.055, 0.15)
    b = blade([(x * 1.18, z * 1.18) for x, z in out], 0.16, st, (-0.42, -0.35, -0.36), (0.05, -0.2, 0.12)); bevel(b, 0.03)
    glyph(KNOT, (-0.44, -0.36), 1.1, w, 0.062, -0.56)
    r = random.Random(6)
    for k in range(13):
        g = r.uniform(2.4, 5.4)
        d = V((math.cos(g), 0, math.sin(g)))
        chunk(V((-0.42, -0.4, -0.36)) + d * r.uniform(0.95, 1.25), r.uniform(0.03, 0.09), st, k)
    s = light('spark', (1.0, 0.24, 0.03), 3)
    for k in range(7):
        ball((0.6 + r.uniform(-0.5, 0.7), 0.0, 0.9 + r.uniform(-0.2, 0.6)), r.uniform(0.012, 0.024), s, 2)
    lamp((-0.4, -1.1, -0.3), 13, (0.5, 0.7, 1.0), 0.4, (-0.4, 0, -0.4))


def starfall():
    """Rune Burst + Meteor Rune: a star with weight. Gold iron, cold fire behind it, and the ground already answering."""
    stage((0.062, 0.062, 0.085), (0.015, 0.015, 0.025), key=(1.0, 0.88, 0.68), rim=(0.55, 0.65, 1.0), kp=460, rp=560)
    gold = solid('gold', (0.4, 0.24, 0.08), (0.85, 0.62, 0.3), 0.3, 0.85, 4, 0.4)
    core = light('core', (1.0, 0.7, 0.32), 1.8)
    c = V((-0.18, -0.1, -0.2))
    for k in range(8):                                                               # its rays are blades, none of the same length
        a = TAU * k / 8 + 0.12
        L = (0.98, 0.62)[k % 2] * (1.1 if k in (0, 5) else 1)
        put(blade([(-0.2, 0.1), (0, L), (0.2, 0.1), (0, -0.1)], 0.2, gold), tuple(c), a)
    ball(c + V((0, -0.12, 0)), 0.27, gold, 5, (1, 0.6, 1))
    crystal(c + V((0, -0.24, -0.25)), c + V((0, -0.24, 0.25)), 0.17, core, 6, 0.5, 3)
    for k, (sx, sz, o, p, col) in enumerate([(0.5, 1.3, 0.72, 6, ((0.05, 0.09, 0.3), (0.2, 0.34, 0.85), (0.75, 0.85, 1.0))), (0.3, 1.0, 1.0, 5, ((0.35, 0.13, 0.03), (1.0, 0.5, 0.14), (1.0, 0.85, 0.55)))]):
        f = ball(c + V((o, 0.45 - 0.12 * k, o)), 1, flame(f'wake{k}', p, 1.2, 0.0, *col), 3, (sx, 0.12, sz))
        f.rotation_euler = (0, math.pi / 4, 0)
    st = slate()
    for k, (x, a, w) in enumerate([(-1.25, 0.42, 0.8), (-0.55, 0.16, 0.62), (0.2, -0.2, 0.66), (0.95, -0.46, 0.85)]):
        slab((x, 0.15, -1.28 + 0.1 * abs(x)), w, 0.32, 1.2, st, a, 0.12, 0, 0.03, k)
    for k, (x, z, s) in enumerate([(-1.18, 0.5, 0.17), (-0.95, 1.12, 0.12), (1.15, -0.45, 0.15), (0.55, 1.28, 0.1)]):       # the four it scatters
        for q in range(4):
            put(blade([(-0.22 * s * 1.6, 0), (0, s * 1.7), (0.22 * s * 1.6, 0)], s * 0.3, gold), (x, -0.3, z), TAU * q / 4 + 0.3 * k)
    lamp(c + V((0, -0.6, -0.45)), 14, (1.0, 0.75, 0.4), 0.5, (-0.2, 0, -1.3))


def _slime():
    m, nt, b = _mat('slime')
    b.inputs['Base Color'].default_value = (0.055, 0.082, 0.02, 1); b.inputs['Roughness'].default_value = 0.12
    b.inputs['Subsurface Weight'].default_value = 0.35; b.inputs['Subsurface Radius'].default_value = (0.12, 0.16, 0.03)
    b.inputs['Coat Weight'].default_value = 0.6
    return m


def creeping_bog():
    """Mire Field + Homing: the pool has got up. It has a head, and the head has turned to you."""
    stage((0.055, 0.064, 0.04), (0.013, 0.016, 0.012), key=(1.0, 0.92, 0.72), rim=(0.55, 0.78, 0.52), kp=380, rp=520)
    sl = _slime()
    import bpy
    mb = bpy.data.metaballs.new('bog'); mb.render_resolution = mb.resolution = 0.05; mb.threshold = 0.6
    ob = bpy.data.objects.new('bog', mb); bpy.context.scene.collection.objects.link(ob); mb.materials.append(sl)

    def bead(p, r):
        e = mb.elements.new(); e.co = p; e.radius = r
    r = random.Random(3)
    for k in range(46):
        a, q = r.uniform(0, TAU), r.random() ** 0.5
        bead((math.cos(a) * 1.25 * q, 0.2 + math.sin(a) * 0.8 * q, -1.32 + 0.05 * r.random()), 0.42)
    neck = [(-0.55, 0.3, -1.1), (-0.62, 0.2, -0.6), (-0.45, 0.1, -0.05), (-0.05, -0.05, 0.4), (0.35, -0.25, 0.5)]
    for k in range(27):
        t = k / 26 * 4; i = min(3, int(t)); u = t - i
        p = V(neck[i]).lerp(V(neck[i + 1]), u)
        bead(p, 0.62 - 0.17 * (k / 26) + 0.05 * math.sin(k * 1.1))
    for p, q in [((0.45, -0.3, 0.5), 0.62), ((0.75, -0.42, 0.42), 0.5), ((0.72, -0.45, 0.08), 0.36), ((0.98, -0.5, 0.38), 0.33)]:
        bead(p, q)
    for x, y, h in ((0.55, -0.35, 0.55), (1.08, 0.1, 0.42), (-1.1, -0.1, 0.5)):
        for k in range(9):
            bead((x + 0.16 * math.sin(k * 0.5) + 0.03 * k, y - 0.03 * k, -1.2 + h * k / 8), 0.27 - 0.018 * k)
    dark = solid('eye', (0.004, 0.005, 0.002), (0.01, 0.012, 0.004), 0.15, 0, 3, 0)
    glow = light('look', (0.75, 0.85, 0.12), 1.6)
    for x, y, z in ((0.52, -0.82, 0.68), (0.88, -0.82, 0.6)):
        ball((x, y + 0.03, z), 0.115, dark, 4); ball((x + 0.02, y - 0.07, z), 0.05, glow, 3, (0.45, 1, 1.4))
    b = bone()
    for k, (x, z, a) in enumerate([(0.62, 0.17, 2.9), (0.78, 0.15, 3.2), (0.93, 0.18, 3.4)]):
        put(blade([(-0.05, 0), (0, 0.2), (0.05, 0)], 0.04, b), (x, -0.86, z), a)
    for x, L in ((0.3, 0.45), (0.05, 0.3), (0.88, 0.35)):
        z = 0.12 if x < 0.5 else -0.02
        tube([V((x, -0.45, z)), V((x, -0.47, z - L * 0.6)), V((x, -0.47, z - L))], [0.07, 0.03, 0.03], sl); drop((x, -0.47, z - L - 0.03), 0.06, sl, 0, 1.8)
    st = slate()
    for k, (x, y) in enumerate([(-1.35, -0.3), (-0.6, -0.75), (0.25, -0.8), (1.3, -0.45)]):
        chunk((x, y, -1.38), 0.2, st, k, (1.2, 1, 0.7))


def cluster_mine():
    """Glyph Mine + Splitting: an iron seed pod, opened by its own spring, four children on their stalks."""
    of_spell(back=(0.066, 0.055, 0.05))
    i, b = iron(), brass()
    hot = ember('fuse', (0.05, 0.035, 0.03), (1.0, 0.16, 0.014), 2.6, 3.4, 0.6)
    for k in range(4):
        a = TAU * k / 4 + math.pi / 4
        d = V((math.cos(a), 0, math.sin(a)))
        put(blade([(-0.1, 0), (-0.32, 0.32), (0, 0.78), (0.32, 0.32), (0.1, 0)], 0.12, i), (math.cos(a + math.pi / 4) * 0.22, 0.05, math.sin(a + math.pi / 4) * 0.22), math.pi / 4 - a, -0.2)
        tube([d * 0.3, d * 0.62 + V((-d.z, 0, d.x)) * 0.1, d * 0.88], [0.075, 0.055, 0.06], b)
        c = d * 1.06 + V((0, -0.2, 0))
        ball(c, 0.32, i, 5)
        ring(c, 0.325, 0.05, b, (0.3, 0.2, 0), 30)
        for q in range(7):
            g = TAU * q / 7 + k
            n = V((math.cos(g), -0.35 if q % 2 else 0.1, math.sin(g))).normalized()
            tube([c + n * 0.28, c + n * 0.48], [0.07, 0.003], i)
        ball(c + V((0, -0.3, 0)), 0.1, hot, 4, (1, 0.4, 1))
    ball((0, -0.05, 0), 0.42, i, 5, (1, 0.7, 1)); ring((0, -0.2, 0), 0.36, 0.055, b)
    ball((0, -0.3, 0), 0.24, hot, 5, (1, 0.6, 1))
    lamp((0, -0.9, 0), 6, (1.0, 0.45, 0.15), 0.4)


def binding_glyph():
    """Glyph Mine + Thread Snare: a letter that grew roots, and the roots have hands."""
    stage((0.055, 0.062, 0.048), (0.014, 0.017, 0.014), key=(1.0, 0.91, 0.72), rim=(0.6, 0.84, 0.66), kp=430, rp=460)
    st, g = slate(), light('sap', (0.45, 0.7, 0.2), 1.6)
    bark = solid('bark', (0.045, 0.03, 0.018), (0.24, 0.165, 0.095), 0.75, 0, 5, 1.0, (1, 1, 0.3))
    young = solid('young', (0.06, 0.13, 0.035), (0.24, 0.36, 0.1), 0.5, 0, 5, 0.3, sss=0.2)
    bevel(blade([(math.cos(TAU * k / 6 + 0.52) * 0.92, math.sin(TAU * k / 6 + 0.52) * 0.92) for k in range(6)], 0.18, st, (0, 0.05, 0)), 0.04, 3)
    glyph(KNOT, (0, 0), 1.15, g, 0.062, -0.17)
    r = random.Random(5)
    for k in range(6):
        a = TAU * k / 6 + 0.1
        d = V((math.cos(a), 0, math.sin(a))); n = V((-d.z, 0, d.x))
        s = 1 if k % 2 else -1
        pts = [d * 1.62 + n * 0.25 * s + V((0, 0.3, 0)), d * 1.25 - n * 0.1 * s + V((0, 0.0, 0)), d * 0.95 + n * 0.08 * s + V((0, -0.3, 0)), d * 0.66 + n * 0.26 * s + V((0, -0.36, 0)), d * 0.42 + n * 0.22 * s + V((0, -0.33, 0))]
        tube(pts, [0.17, 0.14, 0.12, 0.08, 0.012], bark)
        for e in (0.3, -0.32):
            tube([pts[2], pts[2] - d * 0.2 + n * e * 0.7, pts[2] - d * 0.4 + n * e * 1.15], [0.08, 0.045, 0.008], bark)
        for t in (0.35, 0.7):
            p = pts[0].lerp(pts[2], t)
            tube([p, p + n * 0.13 * s + V((0, -0.12, 0)), p + n * 0.2 * s + V((0, -0.22, 0.04))], [0.06, 0.035, 0.002], bark)
        if k % 2 == 0:
            leaf(pts[1] + V((0, -0.2, 0)), a + 1.0, 0.42, 0.13, young, 0.2, 0.3)
    lamp((0, -0.7, 0), 5, (0.6, 0.85, 0.35), 0.4)


def halo_of_blades():
    """Orbit Shards + Crown of Sparks: a crown whose points came loose and learned to turn."""
    of_spell(rp=640)
    s, b, w = steel(), brass(), silver(1.8)
    ring((0, 0, 0), 0.44, 0.09, b, n=50); ring((0, 0, 0), 0.6, 0.035, b, n=50)
    for k in range(6):
        a = TAU * k / 6 + 0.12
        d = V((math.sin(a), 0, math.cos(a)))
        lean = 0.42
        q = blade([(-0.1, 0), (-0.2, 0.42), (-0.06, 0.98), (0.16, 0.5), (0.1, 0)], 0.07, s)      # each blade leans the way it runs
        put(q, tuple(d * 0.56 + V((0, -0.05, 0))), a + lean)
        ball(d * 0.52, 0.095, b, 4)
        p0, p1 = a - 0.1, a - 0.95
        tube([V((math.sin(p0 + (p1 - p0) * t) * (1.36 - 0.05 * t), 0.15, math.cos(p0 + (p1 - p0) * t) * (1.36 - 0.05 * t))) for t in [q / 8 for q in range(9)]], [0.024 * (1 - q / 8.3) for q in range(9)], w)
    for k in range(6):
        a = TAU * k / 6
        ball((math.sin(a) * 0.3, -0.02, math.cos(a) * 0.3), 0.028, w, 3)
    lamp((0, -0.6, 0), 8, (0.55, 0.72, 1.0), 0.4)


def grove_warden():
    """Wisp Familiar + Bramble Totem: the wood the totem was cut from, woken: antlers, moss, and someone at home."""
    stage((0.052, 0.062, 0.046), (0.013, 0.017, 0.013), key=(1.0, 0.91, 0.72), rim=(0.6, 0.85, 0.7), kp=440, rp=520)
    w = wood((0.045, 0.028, 0.016), (0.24, 0.155, 0.085))
    dark = solid('hollow', (0.002, 0.003, 0.002), (0.008, 0.01, 0.006), 1.0)
    g = light('someone', (0.5, 0.8, 0.45), 2.2)
    moss = solid('moss', (0.03, 0.06, 0.016), (0.14, 0.22, 0.06), 0.9, 0, 9, 1.0)
    green = solid('green', (0.03, 0.08, 0.028), (0.14, 0.28, 0.08), 0.5, 0, 4, 0.35, sss=0.15)
    hd = blade([(0, -1.02), (-0.24, -0.82), (-0.34, -0.3), (-0.6, 0.12), (-0.5, 0.45), (0, 0.6), (0.5, 0.45), (0.6, 0.12), (0.34, -0.3), (0.24, -0.82)], 0.34, w, (0, 0, -0.18)); bevel(hd, 0.06, 3)
    tube([V((0, -0.3, 0.3)), V((0, -0.46, -0.2)), V((0, -0.42, -0.85))], [0.07, 0.12, 0.13], w)
    for s in (-1, 1):
        blade([(0.13 * s, -0.14), (0.45 * s, 0.1), (0.42 * s, -0.12), (0.26 * s, -0.24)], 0.03, dark, (0, -0.33, 0.0))
        ball((0.31 * s, -0.36, -0.07), 0.062, g, 3)
        tube([V((0.08 * s, -0.32, 0.0)), V((0.3 * s, -0.38, 0.2)), V((0.55 * s, -0.26, 0.2))], [0.04, 0.075, 0.03], w)
        an = [V((0.28 * s, 0, 0.32)), V((0.55 * s, -0.02, 0.72)), V((0.98 * s, -0.05, 0.98)), V((1.12 * s, -0.1, 1.42))]
        tube(an, [0.115, 0.095, 0.075, 0.012], w)
        for p, e in ((an[1], (0.02, 0.62)), (an[1].lerp(an[2], 0.55), (-0.06, 0.6)), (an[2], (0.42, 0.18)), (an[1], (0.42, -0.08))):
            tube([p, p + V((e[0] * s * 0.5, -0.05, e[1] * 0.45)), p + V((e[0] * s, -0.1, e[1]))], [0.07, 0.05, 0.006], w)
        for k in range(3):
            leaf((0.42 * s, -0.15 + 0.1 * k, -0.35 - 0.16 * k), (0.25 - 0.35 * k) if s > 0 else math.pi - (0.25 - 0.35 * k), 0.85 - 0.1 * k, 0.2, green, 0.2, 0.3 * s)
    r = random.Random(4)
    for k in range(26):
        x = r.uniform(-0.55, 0.55)
        ball((x, -0.18 + r.uniform(-0.12, 0.1), 0.3 + 0.12 * (1 - abs(x)) + r.uniform(-0.05, 0.06)), r.uniform(0.07, 0.13), moss, 3)
    lamp((0, -0.8, -0.05), 4, (0.6, 0.9, 0.5), 0.3)


def storm_loom():
    """Arc Chain + Weave Lash: a loom strung with weather."""
    of_spell(back=(0.056, 0.055, 0.075))
    wd, b, w = wood((0.05, 0.03, 0.018), (0.25, 0.15, 0.085)), brass(), light('storm', (0.32, 0.48, 1.0), 3)
    for s in (-1, 1):
        slab((1.12 * s, 0, 0), 0.24, 2.75, 0.3, wd, 0.0, 0, 0, 0.04, 3 + s, 0.02)
        for z in (-1.02, 1.02):
            ball((1.12 * s, -0.17, z), 0.085, b, 4)
    for z in (-1.02, 1.02):
        slab((0, -0.05, z), 2.75, 0.26, 0.28, wd, 0, 0, 0, 0.04, int(z * 9), 0.02)
    c = cord((0.44, 0.46, 0.56))
    for k in range(9):                                                               # half the warp is still thread
        x = -0.84 + 0.21 * k
        ring((x, -0.05, 1.02), 0.165, 0.022, c, (0, math.pi / 2, 0), 16); ring((x, -0.05, -1.02), 0.165, 0.022, c, (0, math.pi / 2, 0), 16)
        if k % 2:
            arc((x, -0.1, 0.9), (x, -0.1, -0.9), k + 2, 0.34, 0.03, w, 3)
        else:
            tube([V((x, -0.05, 0.9)), V((x, -0.05, -0.9))], 0.024, c)
    a = math.radians(98)
    sh = blade([(0, -0.52), (-0.13, 0), (0, 0.52), (0.13, 0)], 0.14, b); put(sh, (0.15, -0.36, 0.02), a)
    arc((0.6, -0.36, -0.05), (1.5, -0.4, 0.2), 9, 0.3, 0.02, w, 3); arc((-0.35, -0.36, 0.08), (-1.5, -0.4, -0.15), 14, 0.35, 0.026, w, 4)
    lamp((0, -0.7, 0), 16, (0.5, 0.64, 1.0), 0.9)


def reaping_crescent():
    """Boomerang Blade + Piercing: thin enough to pass through, wide enough to miss nothing, and it comes back."""
    of_spell(back=(0.06, 0.055, 0.075), rim=(0.62, 0.56, 1.0), rp=900)
    s, b = steel(), brass()
    c = crescent(1.38, 0.72, 0.2, s, 0.1, 0.42, 40); c.rotation_euler = (0.1, -0.62, 0); c.location = (-0.16, 0, -0.16)
    e = Euler((0.1, -0.62, 0)); o = V((-0.16, 0, -0.16))
    at = lambda a, r: (lambda v: (v.rotate(e), v + o)[1])(V((math.cos(a) * r, 0, math.sin(a) * r)))  # noqa: E731
    edge = light('edge', (0.42, 0.36, 1.0), 1.6)
    A = [-2.55 + 5.1 * k / 44 for k in range(45)]
    tube([at(a, 1.385) for a in A], [0.024 * math.sin(math.pi * (k + 0.6) / 45.2) + 0.002 for k in range(45)], edge)
    for a in (-0.9, -0.45, 0, 0.45, 0.9):                                             # windows cut in the blade: air goes through it too
        q = at(a, 1.0)
        ring(q + V((0, -0.06, 0)), 0.105 - 0.03 * abs(a), 0.03, b, n=24)
        ball(q, 0.1 - 0.03 * abs(a), solid('gap', (0.004, 0.004, 0.008), (0.01, 0.01, 0.016), 1.0), 4, (1, 0.6, 1))
    m = smoke('cut', (0.2, 0.18, 0.32), 5, 1.4, cut=0.42)
    ball((-0.75, 0.5, -0.75), 1, m, 3, (1.1, 0.4, 1.0))
    for k, r in enumerate((1.12, 0.94)):                                              # where it has just been
        tube([at(a, r) + V((-0.32 * (k + 1), 0.35, -0.32 * (k + 1))) for a in A[6:-6]], [0.016 * math.sin(math.pi * (q + 0.5) / 33) for q in range(33)], edge)


def seeker_coil():
    """Coil Bolt + Homing: the spring found out where you are. A serpent of links with a needle for a head."""
    of_spell(back=(0.048, 0.064, 0.072))
    s, b = steel(), brass()
    sc = solid('scale', (0.05, 0.1, 0.11), (0.18, 0.31, 0.33), 0.34, 0.6, 5, 0.3)
    P = [V(p) for p in [(-1.2, 0.2, -1.25), (-0.55, 0.05, -1.32), (0.25, -0.05, -1.18), (0.68, -0.05, -0.72), (0.35, 0, -0.32), (-0.35, 0.05, -0.22), (-0.78, 0, 0.12), (-0.5, -0.1, 0.55), (0.1, -0.2, 0.6), (0.55, -0.3, 0.8)]]
    path = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for k in range(5):
            t = k / 5
            path.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    n = len(path)
    tube(path, [0.02 + 0.13 * min(1, k / 18) for k in range(n)], sc, 4)
    for k in range(3, n - 1, 1):                                                      # links, one behind the other
        d = (path[k + 1] - path[k - 1]).normalized()
        r = 0.035 + 0.15 * min(1, k / 18)
        o = ring(path[k], r, 0.034, s if k % 3 else b, n=20)
        o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Y', 'Z')
    h = path[-1]
    a = 1.12
    put(blade([(-0.15, -0.12), (-0.32, 0.16), (-0.2, 0.5), (0, 0.92), (0.2, 0.5), (0.32, 0.16), (0.15, -0.12)], 0.2, s), tuple(h + V((0, -0.05, 0))), a)
    d = V((math.sin(a), 0, math.cos(a))); nn = V((d.z, 0, -d.x))
    e = light('eye', (0.95, 0.5, 0.12), 2.4)
    for q in (-1, 1):
        ball(h + d * 0.26 + nn * 0.15 * q + V((0, -0.2, 0)), 0.06, e, 3, (1, 1, 0.6))
        tube([h - d * 0.02 + nn * 0.24 * q, h - d * 0.2 + nn * 0.36 * q, h - d * 0.42 + nn * 0.36 * q], [0.06, 0.04, 0.003], b)


SCENES = {f'fusion.{k}': (f, 1.0) for k, f in {
    'spark_volley': spark_volley, 'thunderthread': thunderthread, 'shatter_orb': shatter_orb, 'collapsar': collapsar, 'mirror_lance': mirror_lance, 'prism_fan': prism_fan, 'twin_rune': twin_rune,
    'starfall': starfall, 'creeping_bog': creeping_bog, 'cluster_mine': cluster_mine, 'binding_glyph': binding_glyph, 'halo_of_blades': halo_of_blades, 'grove_warden': grove_warden,
    'storm_loom': storm_loom, 'reaping_crescent': reaping_crescent, 'seeker_coil': seeker_coil}.items()}
