"""The eighteen weapons. Each class has its own silhouette; each weapon has one thing no other has."""
import math
import random

import bpy  # noqa: F401
from mathutils import Matrix

from sigils.craft import KNOT, along, bone, brass, cord, glyph, iron, needle, put, rope, slab, steel, wood
from sigils.studio import TAU, arc, ball, bevel, blade, chunk, drop, ember, glass, lamp, leaf, light, mesh, ring, rough_up, smoke, solid, tube

from .forge import V, book, cloth, gold, hung, lathe, leather, loft, paper, pose, rivets, shaft, strap, wrap

DIAG = 0.72


def axis(a=DIAG):
    d = V((math.sin(a), 0, math.cos(a)))
    return d, V((d.z, 0, -d.x))


def outline_blade(at, ang, pts, depth, mat, tip=0.0):
    return put(blade(pts, depth, mat), at, ang, tip)


# --------------------------------------------------------------------- swords
def turnkey_blade():
    hung((0.06, 0.068, 0.08))
    i, s, b = iron(), steel(), brass()
    d, n = axis()
    o = d * -0.72
    # A cell key grown to a sword: the bow is the pommel, the bit is the last hand of the blade.
    outline_blade(o, DIAG, [(-0.17, 0), (-0.18, 1.1), (-0.16, 2.05), (0, 2.42), (0.17, 2.1), (0.17, 1.98), (0.4, 1.98), (0.4, 1.78), (0.17, 1.78), (0.17, 1.66), (0.32, 1.66), (0.32, 1.5), (0.17, 1.5), (0.18, 0)], 0.07, s)
    tube([o + d * 0.1 + V((0, -0.075, 0)), o + d * 1.9 + V((0, -0.075, 0))], [0.035, 0.012], i, 2, False)
    tube([o - n * 0.5, o + V((0, -0.03, 0)), o + n * 0.5], [0.055, 0.1, 0.055], i, 4)
    for sg in (-1, 1):
        ball(o + n * 0.52 * sg, 0.085, b, 4)
    shaft(o, o - d * 0.62, 0.07, leather())
    wrap(o - d * 0.06, o - d * 0.58, 0.075, cord((0.42, 0.33, 0.22)), 7, 0.024)
    c = o - d * 0.86
    ring((c.x, 0, c.z), 0.24, 0.062, b)
    ring((c.x, 0, c.z), 0.1, 0.03, b)
    for k in range(3):
        a = DIAG + TAU * k / 3
        tube([c + V((math.sin(a), 0, math.cos(a))) * 0.1, c + V((math.sin(a), 0, math.cos(a))) * 0.22], 0.03, b, 2, False)


def _curve(at, ang, L, bend, w0, w1, mat, depth=0.06, n=22, point=0.22):
    """A curved single edge: the spine bows away, the belly is sharp."""
    vs, f = [], []
    for i in range(n + 1):
        t = i / n
        x = bend * math.sin(math.pi * (0.12 + 0.6 * t)) - bend * math.sin(math.pi * 0.12)
        w = (w0 + (w1 - w0) * t) * min(1.0, (1 - t) / point) ** 0.62
        z = t * L
        vs += [V((x - w * 0.5, 0, z)), V((x - w * 0.32, -depth, z)), V((x + w * 0.12, -depth * 0.8, z)), V((x + w * 0.62, 0, z)), V((x + w * 0.12, depth * 0.8, z)), V((x - w * 0.32, depth, z))]
    for i in range(n):
        for k in range(6):
            q = (k + 1) % 6
            f.append((i * 6 + k, i * 6 + q, i * 6 + 6 + q, i * 6 + 6 + k))
    f.append(tuple(reversed(range(6))))
    ob = put(mesh(vs, f, mat, False, 'curve'), at, ang)
    return ob, lambda t, s=0.0, y=0.0: V(at) + _turn(V((bend * math.sin(math.pi * (0.12 + 0.6 * t)) - bend * math.sin(math.pi * 0.12) + s * (w0 + (w1 - w0) * t), y, t * L)), ang)


def _turn(p, a):
    return V((p.x * math.cos(a) + p.z * math.sin(a), p.y, -p.x * math.sin(a) + p.z * math.cos(a)))


def selvage_saber():
    hung((0.05, 0.07, 0.08))
    s, b = solid('pale', (0.24, 0.36, 0.42), (0.62, 0.74, 0.78), 0.34, 0.75, 9, 0.35, (0.25, 1, 5)), brass()
    d, n = axis(0.5)
    o = d * -0.7 + V((-0.22, 0, 0.0))
    _, at = _curve(o, 0.5, 2.35, 0.62, 0.34, 0.4, s)
    red, th = cloth((0.12, 0.02, 0.028), (0.42, 0.075, 0.085)), cord((0.78, 0.72, 0.58))
    # The hem: a folded border sewn along the back of the blade.
    tube([at(k / 14, -0.42) for k in range(13)], [0.075] * 12 + [0.03], red, 3)
    for k in range(20):
        t = 0.03 + 0.8 * k / 19
        tube([at(t, -0.24, -0.09), at(t + 0.02, -0.42, -0.1), at(t + 0.012, -0.62, -0.03)], 0.014, th, 2)
    tube([o - n * 0.3, o + V((0, -0.06, 0)), o + n * 0.42 - d * 0.05, o + n * 0.46 - d * 0.4, o + n * 0.2 - d * 0.66], [0.05, 0.08, 0.06, 0.05, 0.04], b, 8)
    shaft(o, o - d * 0.62, 0.075, red)
    wrap(o - d * 0.05, o - d * 0.6, 0.08, th, 8, 0.02)
    ball(o - d * 0.7, 0.12, b, 4)
    for k, (dx, L) in enumerate(((-0.12, 0.5), (0.05, 0.62))):               # what is left of the banner
        p = o - d * 0.76
        strap([p, p + V((dx, -0.05, -0.2)), p + V((dx * 1.8 + 0.06, 0.02, -L * 0.7)), p + V((dx * 1.4, -0.02, -L))], 0.11, 0.01, red, [V((0.3 * (-1) ** k, -1, 0)), V((-0.4, -1, 0)), V((0.4, -1, 0)), V((0, -1, 0))])


def sanguine_edge():
    hung((0.07, 0.045, 0.05), rim=(0.8, 0.55, 0.6))
    s = solid('dark', (0.055, 0.05, 0.058), (0.27, 0.25, 0.28), 0.3, 0.85, 6, 0.3, (1, 1, 0.3))
    wet = solid('blood', (0.16, 0.002, 0.006), (0.46, 0.008, 0.018), 0.08, 0, 4, 0.1, coat=1.0)
    d, n = axis()
    o = d * -0.62
    L = 2.3
    prof = [(-0.13, 0), (-0.3, 0.16), (-0.17, 0.42), (-0.21, 1.2), (-0.17, 1.85), (0, L), (0.17, 1.85), (0.21, 1.2), (0.17, 0.42), (0.3, 0.16), (0.13, 0)]
    outline_blade(o, DIAG, prof, 0.075, s)
    r = random.Random(4)
    tube([o + d * (0.1 + 1.85 * k / 12) + n * r.uniform(-0.014, 0.014) + V((0, -0.085, 0)) for k in range(13)], [0.05 + r.uniform(0, 0.018) for _ in range(12)] + [0.01], wet, 5)
    for (t, w) in ((0.55, 0.16), (1.15, -0.19), (1.6, 0.15)):                    # it runs out over the edge
        p = o + d * t + V((0, -0.085, 0))
        tube([p, p + n * w * 0.6 - d * 0.04, p + n * w - d * 0.12, p + n * w * 1.05 - d * 0.12 + V((0, 0, -0.16))], [0.03, 0.032, 0.03, 0.022], wet, 5)
    q = o + d * 1.15 - n * 0.2 - d * 0.12
    drop(q + V((0, -0.08, -0.42)), 0.075, wet)
    drop(q + V((0.03, -0.08, -0.85)), 0.05, wet)
    b = solid('claw', (0.05, 0.036, 0.034), (0.24, 0.18, 0.16), 0.4, 0.6, 5, 0.5)
    for sg in (-1, 1):
        tube([o, o + n * 0.26 * sg - d * 0.03, o + n * 0.46 * sg + d * 0.12, o + n * 0.5 * sg + d * 0.32], [0.09, 0.075, 0.05, 0.006], b, 8)
    ball(o + V((0, -0.08, 0)), 0.13, wet, 5, (1, 0.7, 1))
    shaft(o, o - d * 0.62, 0.07, leather((0.03, 0.008, 0.01), (0.13, 0.03, 0.036)))
    wrap(o - d * 0.1, o - d * 0.6, 0.075, b, 5, 0.024)
    tube([o - d * 0.6, o - d * 0.74, o - d * 0.92], [0.075, 0.12, 0.004], b, 6)


# --------------------------------------------------------------------- daggers
def needle_pair():
    hung((0.075, 0.066, 0.055))
    s, c, b = steel(), cord((0.72, 0.62, 0.42)), brass()
    A = [(V((-1.05, 0.08, -1.1)), V((0.95, 0.05, 1.2))), (V((1.05, -0.12, -1.1)), V((-0.95, -0.1, 1.2)))]
    for a, z in A:
        d = (z - a).normalized()
        n = V((d.z, 0, -d.x))
        ang = math.atan2(d.x, d.z)
        outline_blade(a + d * 0.95, ang, [(-0.1, 0), (-0.13, 0.35), (0, 2.1), (0.13, 0.35), (0.1, 0)], 0.09, s)
        tube([a + d * 0.93 - n * 0.24, a + d * 0.96, a + d * 0.93 + n * 0.24], [0.04, 0.07, 0.04], b, 4)
        shaft(a + d * 0.35, a + d * 0.95, 0.062, b)
        wrap(a + d * 0.4, a + d * 0.9, 0.068, c, 8, 0.022)
        tube([a + d * 0.36, a + d * 0.24 + n * 0.12, a, a + d * 0.24 - n * 0.12], 0.045, b, 8, True, True)      # its eye
    a, b_ = A[0][0], A[1][0]                                                    # one thread through both eyes
    rope([a + V((0.02, -0.12, 0.12)), a + V((0.35, -0.2, -0.22)), V((0, -0.2, -0.95)), b_ + V((-0.35, -0.2, -0.22)), b_ + V((-0.02, 0.1, 0.12))], 0.03, c, 2, 12, 14)
    rope([a + V((0.02, 0.1, 0.12)), a + V((0.1, 0.12, 0.5)), V((-0.35, 0.12, -0.5)), V((0, -0.26, -0.28)), V((0.36, 0.1, -0.5))], 0.024, c, 2, 9, 14)


def _wing(at, ang, flip, vein, skin):
    """A knife as thin as a moth's wing: a skin between veins."""
    out = [(0.02, 0.0), (-0.2, 0.3), (-0.34, 0.8), (-0.3, 1.3), (-0.12, 1.72), (0.1, 1.95), (0.17, 1.6), (0.16, 1.0), (0.12, 0.45), (0.08, 0.0)]
    pts = [V((x * flip, 0, z)) for x, z in out]
    c = V((-0.04 * flip, 0, 0.8))
    vs = [c + V((0, -0.05, 0))] + pts
    n = len(pts)
    put(mesh(vs, [(0, i + 1, (i + 1) % n + 1) for i in range(n)], skin, True, 'wing'), at, ang)
    T = lambda p, y=-0.02: V(at) + _turn(V(p) + V((0, y, 0)), ang)  # noqa: E731
    tube([T(p) for p in pts], [0.026] + [0.018] * (n - 2) + [0.026], vein, 6, True, True)
    root = V((0.05 * flip, 0, 0.02))
    for x, z in ((-0.27, 0.7), (-0.29, 1.28), (-0.08, 1.72), (0.12, 1.3)):
        e = V((x * flip, 0, z))
        tube([T(root, -0.05), T(root * 0.45 + e * 0.55 + V((0.06 * flip, 0, 0)), -0.05), T(e)], [0.02, 0.013, 0.007], vein, 6)
    for z, x, r in ((1.18, -0.1, 0.1), (0.62, -0.09, 0.07)):
        p = T((x * flip, 0, z), -0.05)
        o = ring((p.x, p.y, p.z), r, 0.013, vein)
        ball(p, r * 0.55, vein, 3, (1, 0.15, 1))


def moth_knives():
    hung((0.075, 0.062, 0.045), rim=(1.0, 0.8, 0.55), rp=760)
    skin = solid('scale', (0.36, 0.24, 0.12), (0.8, 0.63, 0.4), 0.5, 0.15, 7, 0.4, (1, 1, 3))
    b = next(x for x in skin.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Transmission Weight'].default_value = 0.35
    v = solid('vein', (0.05, 0.03, 0.02), (0.2, 0.125, 0.075), 0.55, 0, 6, 0.4)
    lamp((0, 1.7, 0.6), 160, (1.0, 0.72, 0.4), 1.0)
    for sg in (-1, 1):
        o = V((0.24 * sg, -0.05 * sg, -0.62))
        a = 0.5 * sg
        _wing(o, a, sg, v, skin)
        d, n = axis(a)
        shaft(o + d * 0.04, o - d * 0.7, 0.066, v)
        wrap(o - d * 0.06, o - d * 0.62, 0.07, cord((0.6, 0.5, 0.36)), 9, 0.024)
        tube([o - d * 0.68, o - d * 0.82 + n * 0.1 * sg, o - d * 0.98 + n * 0.02 * sg, o - d * 0.92 - n * 0.1 * sg], [0.06, 0.04, 0.026, 0.008], v, 8)
        ball(o + V((0, -0.03, 0)), 0.1, solid('fur', (0.3, 0.22, 0.13), (0.72, 0.6, 0.42), 0.95, 0, 22, 1.2), 4, (1.1, 0.9, 1.2))


def threadcutters():
    hung((0.05, 0.068, 0.07), rim=(0.5, 0.85, 0.95))
    s = solid('teal', (0.2, 0.32, 0.33), (0.62, 0.76, 0.76), 0.25, 0.85, 7, 0.2, (1, 1, 0.3))
    b = brass()
    # The two halves of one pair of shears, closing on a thread.
    for sg in (-1, 1):
        o = V((0.0, 0.05 * sg, -0.12))
        a = 0.36 * sg
        outline_blade(o, a, [(-0.13 * sg, -0.12), (-0.02 * sg, 0.5), (0.0, 1.62), (0.13 * sg, 1.1), (0.21 * sg, 0.4), (0.13 * sg, -0.12)], 0.06, s)
        d, n = axis(a)
        h = o - d * 0.1
        tube([h, h - d * 0.35 - n * 0.02 * sg, h - d * 0.62 - n * 0.12 * sg], [0.09, 0.07, 0.065], b, 6)
        c = h - d * 0.92 - n * 0.2 * sg
        ob = ring((c.x, c.y, c.z), 0.27, 0.06, b)
        ob.scale = (0.85, 1, 1.15)
        ob.rotation_euler = (0, a, 0)
        wrap(h - d * 0.1, h - d * 0.5 - n * 0.08 * sg, 0.082, cord((0.2, 0.42, 0.42)), 5, 0.02)
    ball((0, -0.14, -0.14), 0.1, b, 4, (1, 0.5, 1))
    w = light('thread', (0.12, 0.85, 0.8), 3.2)
    tube([(-1.7, -0.02, 0.62), (-0.8, -0.02, 0.86), (-0.32, 0, 0.86), (-0.09, 0, 0.8)], [0.03, 0.03, 0.028, 0.004], w, 10)
    tube([(1.7, -0.02, 1.0), (0.9, 0, 0.72), (0.4, 0, 0.86), (0.11, 0, 0.84)], [0.03, 0.03, 0.028, 0.004], w, 10)
    r = random.Random(3)
    for k in range(7):
        a = r.uniform(0.3, 2.8)
        tube([V((math.cos(a) * 0.06, -0.1, 0.83 + math.sin(a) * 0.06)), V((math.cos(a) * r.uniform(0.18, 0.34), -0.2, 0.83 + math.sin(a) * r.uniform(0.14, 0.3)))], [0.016, 0.002], w, 2, False)


# --------------------------------------------------------------------- staves
def ashwood_crook():
    hung((0.062, 0.066, 0.048))
    w = wood((0.06, 0.034, 0.018), (0.34, 0.21, 0.115))
    d, n = axis(0.42)
    a, b = d * -2.1 + V((-0.05, 0, -0.1)), d * 0.42 + V((-0.05, 0, -0.1))
    shaft(a, b, 0.105, w, 0.04, 4, 5)
    c = b + n * 0.52 + d * 0.1
    pts, rad = [b - d * 0.1], [0.108]
    for k in range(15):                                                        # the crook, and its curl
        g = math.pi + k * 0.42
        R = 0.54 * (1 - k * 0.044)
        pts.append(c + n * math.cos(g) * R * 1.0 + d * math.sin(-g + math.tau) * -R * -1.0)
        rad.append(0.108 * (1 - k * 0.042))
    tube(pts, rad, w, 8)
    green = solid('leaf', (0.05, 0.1, 0.022), (0.24, 0.36, 0.09), 0.6, 0, 5, 0.5)
    p = b - d * 0.18
    wrap(p, p - d * 0.42, 0.11, cord((0.6, 0.5, 0.33)), 8, 0.03)
    for g, L in ((0.5, 0.62), (-0.35, 0.52), (2.6, 0.5)):
        leaf(p + V((0.02, -0.16, 0.02)), g, L, 0.15, green, 0.25, 0.5)
    e = pts[-1]
    ball(e, 0.05, w, 3)
    rope([e, e + V((0.02, -0.03, -0.22)), e + V((-0.01, -0.03, -0.4))], 0.018, cord(), 2, 5, 8)
    chunk(e + V((-0.01, -0.03, -0.5)), 0.12, solid('stone', (0.1, 0.12, 0.12), (0.4, 0.44, 0.42), 0.6), 4)


def bellwether_staff():
    hung((0.075, 0.062, 0.045))
    w, b = wood((0.035, 0.02, 0.014), (0.19, 0.11, 0.065)), brass()
    d, n = axis(0.36)
    base = V((-0.18, 0, -0.1))
    top = base + d * 0.42
    shaft(base - d * 2.0, top, 0.09, w, 0.02, 3, 8)
    for sg in (-1, 1):                                                         # two ram's horns hold it
        tube([top - d * 0.12, top + n * 0.42 * sg + d * 0.1, top + n * 0.66 * sg + d * 0.55, top + n * 0.4 * sg + d * 1.0, top + n * 0.12 * sg + d * 1.06], [0.085, 0.09, 0.075, 0.05, 0.02], bone(), 10)
    wrap(top - d * 0.02, top - d * 0.36, 0.098, b, 5, 0.034)
    c = top + d * 0.92
    bell = [(0.05, 0.0), (0.17, -0.03), (0.23, -0.14), (0.25, -0.34), (0.32, -0.52), (0.42, -0.62), (0.4, -0.65), (0.3, -0.56), (0.2, -0.36)]
    lathe(bell, b, c + V((0, -0.05, 0)), 44, caps=(True, False))
    lathe([(0.262, -0.36), (0.27, -0.38), (0.268, -0.41)], solid('mark', (0.05, 0.03, 0.015), (0.2, 0.12, 0.05), 0.5, 0.7), c + V((0, -0.05, 0)), 44, caps=(False, False), sub=0)
    lathe([(0.2, -0.45), (0.36, -0.63)], solid('hollow', (0.004, 0.003, 0.003), (0.012, 0.01, 0.008), 1), c + V((0, -0.05, 0)), 40, caps=(True, False), sub=0)
    rg = ring((c.x, c.y - 0.05, c.z + 0.07), 0.07, 0.022, b)
    rope([c + V((0, -0.05, 0.12)), top + n * 0.05 + d * 1.1], 0.016, cord(), 2, 2, 6)
    red = cloth((0.1, 0.03, 0.02), (0.4, 0.13, 0.07))
    p = top - d * 0.4
    strap([p + V((0.04, -0.11, 0)), p + V((0.2, -0.16, -0.25)), p + V((0.14, -0.1, -0.55)), p + V((0.27, -0.12, -0.8))], 0.12, 0.01, red, [V((0, -1, 0)), V((0.5, -1, 0)), V((-0.4, -1, 0)), V((0.2, -1, 0))])


def void_catalyst():
    hung((0.052, 0.046, 0.075), rim=(0.65, 0.5, 1.0), rp=700)
    i = solid('night', (0.04, 0.036, 0.055), (0.2, 0.185, 0.27), 0.38, 0.7, 5, 0.5)
    d, n = axis(0.42)
    base = V((-0.14, 0, -0.12))
    top = base + d * 0.3
    shaft(base - d * 2.0, top, 0.085, i, 0, 0)
    for k in range(5):
        p = base - d * (0.25 + 0.34 * k)
        put(lathe([(0.1, -0.04), (0.125, 0), (0.1, 0.04)], i, (0, 0, 0), 20), p, 0.42)
    c = top + d * 0.72
    for k, (g, s) in enumerate(((-2.35, 1.0), (2.35, 1.0), (-1.2, 0.8), (1.2, 0.8))):   # claws that keep the hole at a distance
        q = [top - d * 0.08]
        for t in (0.0, 0.33, 0.66, 1.0):
            a = math.copysign(math.pi - 0.35 - t * (1.95 if k < 2 else 1.1), g)
            R = 0.66 + (0.04 if k < 2 else -0.06) - 0.12 * t
            q.append(c + (n * math.sin(a) + d * math.cos(a)) * R + V((0, 0 if k < 2 else -0.35 * math.sin(t * 2.4), 0)))
        tube(q, [0.09, 0.075, 0.062, 0.042, 0.004], i, 8)
    hole = solid('hole', (0.0, 0.0, 0.0), (0.001, 0.0, 0.002), 1)
    ball(c, 0.34, hole, 5)
    vi = light('rim', (0.42, 0.2, 1.0), 4.2)
    ring((c.x, c.y + 0.12, c.z), 0.352, 0.012, vi)
    for k in range(3):                                                         # what falls in goes round first
        pts = [c + V((math.cos(g) * R, -0.14 + 0.1 * t / 14, math.sin(g) * R)) for t in range(15) for g, R in [(k * TAU / 3 + 0.17 * t, 0.86 - 0.036 * t)]]
        tube(pts, [0.002] + [0.006 + 0.0018 * t for t in range(13)] + [0.004], vi, 4)
    r = random.Random(8)
    for k in range(16):
        a, R = r.uniform(0, TAU), r.uniform(0.46, 0.8)
        chunk(c + V((math.cos(a) * R, r.uniform(-0.3, 0.1), math.sin(a) * R * 0.9)), r.uniform(0.016, 0.045), i, k)


# --------------------------------------------------------------------- grimoires
def copyist_ledger():
    hung((0.075, 0.058, 0.042))
    b = brass()
    lea = leather((0.06, 0.028, 0.015), (0.27, 0.14, 0.07))
    M, box = book((0.02, 0, -0.05), 1.62, 2.05, 0.4, lea, paper(), 0.14, -0.06, 0.42)
    T = lambda x, y, z: M @ V((x, y, z))  # noqa: E731
    y = -0.27
    for sx in (-1, 1):
        for sz in (-1, 1):
            o = mesh([T(sx * 0.82, y, sz * 1.04), T(sx * 0.44, y, sz * 1.04), T(sx * 0.82, y, sz * 0.62), T(sx * 0.82, y + 0.05, sz * 1.04)], [(0, 1, 2), (0, 2, 3), (0, 3, 1)], b, False)
            o.modifiers.new('s', 'SOLIDIFY').thickness = 0.03
            ball(T(sx * 0.7, y - 0.02, sz * 0.92), 0.05, b, 3)
    for z in (0.55, -0.55):
        strap([T(-0.88, y + 0.1, z), T(-0.8, y - 0.005, z), T(0.2, y - 0.005, z)], 0.12, 0.015, solid('band', (0.03, 0.016, 0.01), (0.13, 0.07, 0.04), 0.5), [V((-1, -0.6, 0)), V((0, -1, 0)), V((0, -1, 0))])
        ball(T(0.18, y - 0.02, z), 0.045, b, 3)
    plate = T(0.12, y - 0.005, 0.0)
    ink = solid('ink', (0.01, 0.01, 0.014), (0.03, 0.03, 0.04), 0.3)
    p = mesh([T(-0.3, y - 0.012, -0.3), T(0.5, y - 0.012, -0.3), T(0.5, y - 0.012, 0.3), T(-0.3, y - 0.012, 0.3)], [(0, 1, 2, 3)], paper(), False)
    p.modifiers.new('s', 'SOLIDIFY').thickness = 0.015
    r = random.Random(2)
    for k in range(5):                                                         # its sums: strokes, struck out in fives
        z = 0.2 - 0.1 * k
        x = -0.24
        while x < 0.4:
            w = r.uniform(0.05, 0.16)
            tube([T(x, y - 0.03, z), T(min(x + w, 0.44), y - 0.03, z + r.uniform(-0.01, 0.01))], 0.011, ink, 2, False)
            x += w + 0.05
    for k, (x, z) in enumerate(((0.95, -0.62), (1.05, -0.95), (0.88, -1.22))):    # what was paid hangs from it
        ring(T(x, y, z), 0.115, 0.032, gold(), (0.3 * (k - 1), 0, 0.4 * k))
    rope([T(0.8, y, -0.2), T(0.98, y, -0.45), T(1.0, y - 0.03, -0.9), T(0.88, y, -1.3)], 0.018, cord(), 2, 8, 10)
    feather = solid('quill', (0.24, 0.24, 0.27), (0.74, 0.73, 0.7), 0.8, 0, 14, 0.6, (1, 1, 5))
    leaf(T(-0.5, y - 0.25, -0.9), 1.0, 2.1, 0.17, feather, 0.12, -0.3)
    tube([T(-0.62, y - 0.18, -1.08), T(-0.5, y - 0.22, -0.9), T(0.3, y - 0.3, 0.35)], [0.004, 0.022, 0.012], bone(), 4)


def _open_book(at, w, h, mat_cover, mat_page, tip=0.5, rise=0.3):
    """An open book seen from above its lower edge. Returns a function to points over its pages."""
    from mathutils import Euler
    R = Euler((tip, 0, 0)).to_matrix()
    at = V(at)

    def P(x, z, up=0.0):
        """x from -1 to 1 across both pages, z from -1 to 1 up them."""
        s = abs(x)
        y = -rise * (math.sin(min(s * 1.35, 1) * math.pi / 2) ** 0.7 * (1 - 0.55 * s)) - up
        return at + R @ V((x * w, y, z * h))

    for sg in (-1, 1):
        for q in range(5):                                                     # leaves in the block
            vs, f = [], []
            N = 16
            for i in range(N + 1):
                for z in (-1, 1):
                    p = P(sg * i / N * (1 - 0.012 * q), z * (1 - 0.004 * q)) + R @ V((0, 0.035 * q + 0.01, 0))
                    vs.append(p)
            for i in range(N):
                f.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
            o = mesh(vs, f, mat_page, True, 'page')
            o.modifiers.new('s', 'SOLIDIFY').thickness = 0.02
        c = mesh([at + R @ V((x * w * 1.05, 0.2 - 0.1 * abs(x), z * h * 1.06)) for x, z in ((0, -1), (sg, -1), (sg, 1), (0, 1))], [(0, 1, 2, 3)], mat_cover, False)
        c.modifiers.new('s', 'SOLIDIFY').thickness = 0.06
    return P


def marginalia():
    hung((0.05, 0.068, 0.046))
    P = _open_book((0, 0, -0.12), 1.32, 0.98, leather((0.02, 0.04, 0.02), (0.09, 0.17, 0.08)), paper(), -0.42, 0.34)
    faded = solid('faded', (0.36, 0.3, 0.2), (0.5, 0.42, 0.29), 0.9)
    ink = solid('green', (0.012, 0.055, 0.02), (0.04, 0.17, 0.06), 0.5)
    red = solid('red', (0.2, 0.015, 0.012), (0.45, 0.05, 0.035), 0.5)
    L = lambda a, m, r=0.013: tube([P(x, z, 0.02) for x, z in a], r, m, 6)  # noqa: E731
    for sg in (-1, 1):
        for k in range(8):                                                     # the text has gone; only its lines remain
            z = 0.52 - 0.13 * k
            L([(sg * 0.24, z), (sg * 0.45, z), (sg * (0.66 - 0.1 * ((k * 3) % 4 == 1)), z)], faded, 0.009)
    # The margins have not gone: vines, a hand that points, a snail with a lance, notes on notes.
    L([(-0.8, -0.86), (-0.9, -0.5), (-0.76, -0.2), (-0.9, 0.15), (-0.78, 0.5), (-0.88, 0.84), (-0.6, 0.78), (-0.4, 0.86), (-0.15, 0.78)], ink, 0.02)
    for x, z, g in ((-0.9, -0.5, 2.4), (-0.76, -0.2, 0.4), (-0.9, 0.15, 2.7), (-0.78, 0.5, 0.3), (-0.6, 0.78, -1.2), (-0.4, 0.86, 1.4), (-0.82, -0.7, 0.5)):
        leaf(P(x, z, 0.05), g, 0.24, 0.07, ink, 0.2, 0.2)
    L([(0.85, 0.75), (0.76, 0.6), (0.86, 0.46), (0.95, 0.6), (0.86, 0.68), (0.82, 0.6)], red, 0.018)
    L([(0.76, 0.42), (0.98, 0.4)], red, 0.016)
    for k in range(5):
        z = 0.2 - 0.12 * k
        L([(0.74, z), (0.8, z + 0.03), (0.86, z - 0.02), (0.96, z + 0.02)], ink, 0.014)
    L([(0.72, 0.02), (0.6, 0.12), (0.5, 0.04)], red, 0.014)
    L([(0.2, -0.78), (0.45, -0.7), (0.7, -0.8), (0.95, -0.66)], ink, 0.018)
    for x, z, g in ((0.45, -0.7, 1.2), (0.7, -0.8, -0.6), (0.3, -0.75, 2.0)):
        leaf(P(x, z, 0.05), g, 0.2, 0.06, ink, 0.2, 0.2)
    green = solid('leafy', (0.04, 0.11, 0.025), (0.2, 0.38, 0.1), 0.6, 0, 5, 0.5)      # and one of them went on growing
    r = random.Random(6)
    stem = [P(-0.9, 0.84, 0.03), P(-0.95, 1.05, 0.25), P(-0.6, 1.32, 0.35), P(-0.25, 1.25, 0.3)]
    tube(stem, [0.026, 0.03, 0.024, 0.008], green, 10)
    for q, g in zip(stem[1:] + [P(-0.45, 1.33, 0.36), P(-0.8, 1.2, 0.32)], (2.4, 1.2, 0.1, -0.9, 2.0)):
        leaf(q, g, 0.36, 0.11, green, 0.3, 0.4)
    strap([P(0.02, 1.05, 0.02), P(0.02, 0, 0.0), P(0.02, -1.02, 0.0), P(0.06, -1.35, 0.1), P(-0.02, -1.6, 0.05)], 0.09, 0.008, cloth((0.16, 0.02, 0.02), (0.45, 0.08, 0.06)))


def storm_codex():
    hung((0.058, 0.06, 0.062), rim=(0.75, 0.82, 1.0))
    lea = solid('cover', (0.02, 0.026, 0.045), (0.085, 0.105, 0.16), 0.45, 0, 5, 0.6, coat=0.2)
    P = _open_book((0, 0, -0.62), 1.28, 0.62, lea, paper(), -0.75, 0.32)
    b = gold()
    for sx in (-1, 1):
        for z in (-1, 1):
            ball(P(sx * 1.02, z * 1.02, -0.15), 0.1, b, 4, (1, 0.5, 1))
    cloud = solid('cloud', (0.05, 0.055, 0.075), (0.27, 0.29, 0.36), 1.0, 0, 3, 0.8)
    r = random.Random(5)
    for k in range(17):                                                        # weather stands over the page
        a = TAU * k / 17
        R = r.uniform(0.5, 0.95)
        o = ball((math.cos(a) * R, 0.35 + math.sin(a) * 0.3, 1.0 + math.sin(a) * 0.18 + r.uniform(-0.05, 0.12)), r.uniform(0.26, 0.42), cloud, 4, (1.15, 1, 0.75))
        rough_up(o, 0.12, 0.2)
    for k in range(6):
        o = ball((r.uniform(-0.6, 0.6), 0.1, 1.02 + r.uniform(-0.08, 0.12)), r.uniform(0.28, 0.38), cloud, 4, (1.2, 1, 0.75))
        rough_up(o, 0.12, 0.2)
    bolt = light('bolt', (1.0, 0.8, 0.26), 6.5)
    arc((0.05, 0, 0.9), (-0.42, -0.4, -0.5), 11, 0.34, 0.036, bolt, 3)
    arc((0.3, 0, 0.92), (0.5, -0.4, -0.55), 23, 0.3, 0.027, bolt, 2)
    lamp((0, -0.7, 0.35), 34, (1.0, 0.82, 0.4), 0.4)
    ink = solid('scorch', (0.03, 0.022, 0.016), (0.14, 0.1, 0.06), 0.9)
    for k in range(7):
        z = 0.7 - 0.22 * k
        for sg in (-1, 1):
            tube([P(sg * 0.22, z, 0.015), P(sg * 0.55, z, 0.015), P(sg * 0.86, z, 0.015)], 0.013, ink, 4)


# --------------------------------------------------------------------- spears
def toll_pike():
    hung((0.06, 0.066, 0.07))
    s, i, w = steel(), iron(), wood()
    d, n = axis()
    o = d * 0.12
    shaft(d * -2.4, o, 0.075, w, 0, 2, 3)
    outline_blade(o + d * 0.2, DIAG, [(-0.12, 0), (-0.3, 0.42), (-0.2, 0.9), (0, 1.62), (0.2, 0.9), (0.3, 0.42), (0.12, 0)], 0.09, s)
    put(lathe([(0.09, -0.3), (0.115, -0.26), (0.12, 0.1), (0.15, 0.16), (0.12, 0.24)], i, (0, 0, 0), 24), o, DIAG)
    # The bar that is lowered across a bridge, and the coins that lifted it.
    p = o + d * 0.02
    tube([p - n * 0.85, p, p + n * 0.85], [0.05, 0.075, 0.05], i, 2, False)
    for sg in (-1, 1):
        tube([p + n * 0.83 * sg - d * 0.0, p + n * 0.95 * sg + d * 0.16, p + n * 0.9 * sg + d * 0.34], [0.05, 0.045, 0.004], i, 6)
    g = gold()
    for k, x in enumerate((-0.68, -0.5, 0.5)):
        q = p + n * x + V((0, -0.05, 0))
        for j in range(2 + (k == 1)):
            c = q + V((0.02 * (-1) ** j, 0, -0.14 - 0.15 * j))
            ring((c.x, c.y, c.z), 0.07, 0.016, i, (0, 0, 0.5 + 1.3 * j))
        c = q + V((0.0, -0.02, -0.4 - 0.13 * (k == 1)))
        put(lathe([(0.02, -0.02), (0.17, -0.02), (0.17, 0.02), (0.02, 0.02)], g, (0, 0, 0), 28, sub=0, smooth=False), c, 0.1 * (k - 1), math.pi / 2)
    wrap(o - d * 0.36, o - d * 0.85, 0.082, leather(), 7, 0.034)


def heron_lance():
    hung((0.056, 0.068, 0.072))
    s = solid('beak', (0.3, 0.27, 0.2), (0.72, 0.67, 0.52), 0.35, 0.35, 6, 0.3, (1, 1, 0.25))
    w = solid('reed', (0.1, 0.12, 0.12), (0.34, 0.38, 0.37), 0.55, 0, 5, 0.5, (1, 1, 0.2))
    d, n = axis()
    o = d * 0.02
    shaft(d * -2.4, o, 0.055, w)
    # A long bill, open by a hair.
    outline_blade(o, DIAG, [(-0.13, 0.0), (-0.15, 0.3), (-0.02, 2.0), (0.012, 2.0), (0.02, 0.35), (0.02, 0.0)], 0.075, s)
    outline_blade(o + V((0, 0.03, 0)), DIAG, [(0.03, 0.0), (0.035, 0.35), (0.03, 1.82), (0.15, 0.3), (0.13, 0.0)], 0.065, s)
    ball(o - n * 0.045 + d * 0.13 + V((0, -0.09, 0)), 0.055, brass(), 3, (1, 0.6, 1))
    ball(o - n * 0.045 + d * 0.13 + V((0, -0.125, 0)), 0.028, solid('pupil', (0, 0, 0), (0.01, 0.01, 0.01), 0.1), 3)
    grey = solid('plume', (0.18, 0.23, 0.26), (0.55, 0.62, 0.66), 0.85, 0, 14, 0.6, (1, 1, 5))
    dark = solid('crest', (0.02, 0.025, 0.04), (0.09, 0.11, 0.16), 0.7, 0, 12, 0.5, (1, 1, 5))
    base = o - d * 0.02
    for k, (g, L, m) in enumerate(((-2.7, 1.15, dark), (-2.95, 0.95, grey), (-2.45, 0.85, grey), (-3.25, 0.8, grey), (-2.2, 0.62, dark), (-2.62, 0.72, grey))):
        leaf(base + V((0, -0.08 + 0.022 * k, 0)), g - 0.2 + 0.62, L, 0.095, m, 0.16, 0.35 * (-1) ** k)
    put(lathe([(0.07, -0.16), (0.11, -0.1), (0.135, 0.02), (0.1, 0.1)], brass(), (0, 0, 0), 24), base, DIAG)
    wrap(base - d * 0.12, base - d * 0.42, 0.065, cord(), 7, 0.026)


def looms_needle():
    hung((0.05, 0.064, 0.074), rim=(0.5, 0.8, 1.0))
    s = solid('needle', (0.34, 0.38, 0.44), (0.8, 0.84, 0.88), 0.2, 0.92, 7, 0.12, (1, 1, 0.2))
    d, n = axis()
    a, z = d * -1.62, d * 1.95
    L = (z - a).length
    at = lambda t, o=0.0, y=0.0: a + d * L * t + n * o + V((0, y, 0))  # noqa: E731
    # One needle, longer than whoever holds it; its eye is where the hand goes.
    tube([at(0.36), at(0.44), at(0.62), at(0.84), at(1.0)], [0.1, 0.125, 0.11, 0.075, 0.002], s, 8)
    tube([at(0.4), at(0.33, 0.15), at(0.2, 0.2), at(0.08, 0.13), at(0.02), at(0.08, -0.13), at(0.2, -0.2), at(0.33, -0.15)], [0.09, 0.075, 0.068, 0.07, 0.08, 0.07, 0.068, 0.075], s, 8, True, True)
    th = light('weave', (0.14, 0.72, 1.0), 3.4)
    eye = at(0.2)
    pts = [V((-1.75, 0.1, 0.35)), V((-1.1, 0.12, 0.3)), eye + V((-0.22, 0.12, 0.18)), eye + V((0.05, -0.12, 0.0)), V((-0.4, -0.28, -0.95)), V((0.25, -0.2, -0.85)), V((0.35, -0.24, -0.2)), at(0.62, -0.16, -0.12), at(0.68, 0.02, 0.18), at(0.72, 0.22, 0.05), V((1.15, -0.1, 0.2)), V((1.75, 0, -0.1))]
    tube(pts, [0.03] * len(pts), th, 12)
    b = gold()
    for t in (0.42, 0.455):
        p = at(t)
        put(lathe([(0.125, -0.03), (0.155, 0), (0.125, 0.03)], b, (0, 0, 0), 28), p, DIAG)
    glyph(KNOT, (at(0.56).x, at(0.56).z), 0.2, th, 0.05, -0.13)


# ----------------------------------------------------------------------- axes
def _on(o, d, n):
    """Places on an axe's head: across the haft (the edge is on the minus side), along it, toward the eye."""
    return lambda x, z, y=0.0: o + n * x + d * z + V((0, y, 0))


def woodward_axe():
    hung((0.058, 0.07, 0.056))
    d, n = axis()
    o = d * 0.98
    at = _on(o, d, n)
    w = solid('branch', (0.045, 0.03, 0.017), (0.22, 0.145, 0.08), 0.7, 0, 5, 0.9, (1, 1, 0.16))
    # A branch cut long ago and never told: it still puts out leaves.
    shaft(d * -2.35, d * 1.5, 0.092, w, 0.05, 6, 11)
    green = solid('sprout', (0.07, 0.16, 0.035), (0.3, 0.46, 0.13), 0.6, 0, 7, 0.4, sss=0.2)
    for t, side, big in ((0.28, 1, 1.0), (-0.35, -1, 0.8), (1.42, 1, 0.85)):
        p = d * t
        e = p + n * 0.24 * side + d * 0.2 + V((0, -0.1, 0))
        tube([p + V((0, -0.05, 0)), p + n * 0.13 * side + d * 0.06 + V((0, -0.1, 0)), e], [0.032, 0.022, 0.012], w, 5)
        a = DIAG + side * 0.5
        leaf(e, a, 0.5 * big, 0.13 * big, green, 0.2, 0.3 * side)
        leaf(e - d * 0.03, a + side * 0.85, 0.36 * big, 0.1 * big, green, 0.25, -0.3 * side)
    old = solid('old iron', (0.05, 0.056, 0.05), (0.24, 0.26, 0.235), 0.55, 0.55, 4, 0.7)
    outline_blade(o, DIAG, [(0.2, -0.24), (0.22, 0.25), (-0.12, 0.27), (-0.5, 0.4), (-0.93, 0.66), (-1.06, 0.22), (-1.05, -0.3), (-0.93, -0.86), (-0.7, -0.88), (-0.47, -0.4), (-0.12, -0.25)], 0.12, old)
    # The ground edge, with the bites the last tree left in it.
    s = steel()
    rim = [(-0.93, 0.7), (-1.02, 0.5), (-1.075, 0.3), (-1.04, 0.24), (-1.11, 0.17), (-1.12, -0.12), (-1.07, -0.19), (-1.115, -0.27), (-1.08, -0.55), (-0.96, -0.92)]
    vs, f = [], []
    for k, (x, z) in enumerate(rim):
        inner = -0.8 - 0.05 * math.sin(math.pi * k / (len(rim) - 1))
        vs += [at(x, z, -0.012), at(inner, z * 0.93, -0.098)]
        if k:
            f.append((2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k))
    mesh(vs, f, s, True, 'edge')
    put(lathe([(0.11, -0.34), (0.15, -0.3), (0.155, 0.3), (0.12, 0.36)], old, (0, 0, 0), 28), o, DIAG)
    ball(at(0.0, 0.5), 0.1, w, 4, (1, 1, 0.7))
    # One notch for every tree.
    dark = solid('notch', (0.01, 0.007, 0.004), (0.03, 0.02, 0.012), 0.9)
    for k in range(7):
        p = d * (-0.5 - 0.105 * k) + V((0, -0.092, 0))
        tube([p - n * 0.055 - d * 0.02, p + n * 0.055 + d * 0.02], [0.014, 0.014], dark, 2, False)
    wrap(d * -1.45, d * -2.0, 0.1, cord((0.4, 0.36, 0.22)), 8, 0.03)
    pose(0.84, at=(0.2, 0, -0.42))


def toll_cleaver():
    hung((0.074, 0.06, 0.055))
    d, n = axis()
    o = d * 0.78
    at = _on(o, d, n)
    i, b, g, w = iron(), brass(), gold(), wood((0.025, 0.012, 0.009), (0.13, 0.06, 0.04))
    shaft(d * -2.2, d * 1.72, 0.1, w)
    plate = solid('cleaver', (0.13, 0.115, 0.115), (0.42, 0.39, 0.385), 0.4, 0.75, 5, 0.45, (1, 1, 0.4))
    outline_blade(o, DIAG, [(0.1, -0.7), (0.1, 0.72), (-0.98, 0.84), (-1.12, 0.62), (-1.1, -0.64), (-0.98, -0.82)], 0.1, plate)
    s = steel()
    mesh([at(-1.12, 0.66, -0.012), at(-0.87, 0.6, -0.088), at(-0.86, -0.58, -0.088), at(-1.105, -0.68, -0.012)], [(0, 1, 2, 3)], s, False, 'edge')
    # The slot where the coin goes in, and the face of whoever takes it.
    put(slab((0, 0, 0), 0.44, 0.92, 0.05, b, bev=0.025, wild=0.004), at(-0.47, 0.02, -0.1), DIAG)
    black = solid('slot', (0, 0, 0), (0.004, 0.003, 0.003), 1)
    put(slab((0, 0, 0), 0.065, 0.42, 0.03, black, bev=0.012, wild=0), at(-0.47, 0.13, -0.125), DIAG)
    put(lathe([(0.02, -0.02), (0.17, -0.02), (0.17, 0.02), (0.02, 0.02)], g, (0, 0, 0), 32, sub=0, smooth=False), at(-0.47, 0.36, -0.135), DIAG + math.pi / 2)
    rivets([at(x, z, -0.135) for x in (-0.63, -0.31) for z in (-0.38, 0.42)], 0.036, i)
    ring(tuple(at(-0.47, -0.26, -0.135)), 0.085, 0.02, i)
    for z in (-0.52, 0.55):
        put(lathe([(0.13, -0.1), (0.155, -0.08), (0.155, 0.08), (0.13, 0.1)], i, (0, 0, 0), 28), at(0, z), DIAG)
        rivets([at(-0.02, z, -0.15)], 0.045, b)
    put(lathe([(0.11, -0.05), (0.15, 0.02), (0.1, 0.12), (0.03, 0.16)], b, (0, 0, 0), 28), d * 1.72, DIAG)
    # What was paid hangs from it.
    p = at(0.16, -0.52, -0.02)
    for j in range(5):
        c = p + V((0.045 * j, -0.01 * j, -0.13 * j))
        ring(tuple(c), 0.08, 0.02, i, (0, 0, 0.4 + 1.35 * (j % 2)))
    for k, (x, z) in enumerate(((0.12, -0.72), (0.3, -0.78), (0.24, -0.98))):
        put(lathe([(0.03, -0.02), (0.16, -0.02), (0.16, 0.02), (0.03, 0.02)], g, (0, 0, 0), 30, sub=0, smooth=False), p + V((x, -0.05 - 0.05 * k, z)), 0.25 * (k - 1), math.pi / 2 - 0.25 * k)
    wrap(d * -0.7, d * -1.75, 0.112, leather((0.09, 0.02, 0.014), (0.32, 0.09, 0.06)), 12, 0.04)
    ring(tuple(d * -2.3), 0.12, 0.035, i)
    pose(0.84, at=(0.12, 0, -0.36))


def last_verdict():
    hung((0.066, 0.056, 0.05), rim=(1.0, 0.62, 0.34))
    d, n = axis()
    o = d * 0.78
    at = _on(o, d, n)
    g, i = gold(), iron()
    black = solid('bench', (0.012, 0.009, 0.008), (0.075, 0.05, 0.036), 0.38, 0, 4, 0.5, (1, 1, 0.2), coat=0.35)
    shaft(d * -2.35, d * 1.25, 0.085, black)
    crust = solid('verdict', (0.03, 0.027, 0.03), (0.17, 0.145, 0.14), 0.4, 0.7, 4, 0.7)
    # A crescent the size of a sentence, broken through where it fell.
    outline_blade(o, DIAG, [(-0.05, -0.34), (-0.05, 0.36), (-0.38, 0.46), (-0.66, 0.86), (-0.82, 1.22), (-1.12, 0.78), (-1.27, 0.3), (-1.2, 0.2), (-1.3, 0.1), (-1.28, -0.36), (-1.12, -0.86), (-0.8, -1.24), (-0.62, -0.84), (-0.36, -0.44)], 0.15, crust)
    s = steel()
    for a, b in (((-0.82, 1.27), (-1.25, 0.24)), ((-1.33, 0.06), (-0.8, -1.3))):
        vs, f = [], []
        for k in range(13):
            t = k / 12
            z = a[1] + (b[1] - a[1]) * t
            x = -1.34 + 0.34 * (abs(z) / 1.3) ** 1.7 + (0.2 * max(0.0, abs(z) - 1.0) / 0.3)
            vs += [at(x, z, -0.01), at(x + 0.17 * (1 - (abs(z) / 1.36) ** 4) + 0.02, z * 0.96, -0.14 * (1 - (abs(z) / 1.4) ** 3))]
            if k:
                f.append((2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k))
        mesh(vs, f, s, True, 'edge')
    hot = light('heat', (1.0, 0.36, 0.07), 7.0)
    tube([at(-1.27, 0.17, -0.06), at(-1.05, 0.08, -0.16), at(-0.9, 0.2, -0.17), at(-0.68, 0.05, -0.17), at(-0.5, 0.12, -0.16), at(-0.24, 0.0, -0.14)], [0.05, 0.042, 0.036, 0.03, 0.02, 0.003], hot, 2, False)
    tube([at(-0.9, 0.2, -0.17), at(-0.82, 0.42, -0.16), at(-0.88, 0.62, -0.13)], [0.028, 0.018, 0.003], hot, 2, False)
    tube([at(-0.68, 0.05, -0.17), at(-0.74, -0.2, -0.17), at(-0.62, -0.42, -0.14)], [0.026, 0.016, 0.003], hot, 2, False)
    # Behind the edge, the gavel.
    head = DIAG + math.pi / 2
    put(lathe([(0.2, 0.05), (0.3, 0.1), (0.3, 0.2), (0.24, 0.26), (0.26, 0.5), (0.24, 0.72), (0.31, 0.78), (0.31, 0.92), (0.22, 0.97)], black, (0, 0, 0), 40), o, head)
    for z in (0.15, 0.85):
        put(lathe([(0.305, -0.045), (0.335, -0.03), (0.335, 0.03), (0.305, 0.045)], g, (0, 0, 0), 40), at(z, 0), head)
    for z in (-0.38, 0.4):
        put(lathe([(0.12, -0.08), (0.15, -0.05), (0.15, 0.05), (0.12, 0.08)], g, (0, 0, 0), 32), at(0, z), DIAG)
    put(lathe([(0.1, -0.1), (0.15, 0), (0.09, 0.12), (0.05, 0.2), (0.0, 0.42)], g, (0, 0, 0), 28), d * 1.28, DIAG)
    # What it broke still hangs about it.
    stone = solid('land', (0.045, 0.04, 0.037), (0.2, 0.18, 0.16), 0.85, 0, 4, 0.8)
    for k, (x, z, r) in enumerate(((-1.62, 0.36, 0.13), (-1.72, -0.02, 0.09), (-1.5, 0.72, 0.08), (-1.6, -0.42, 0.1), (-1.86, 0.3, 0.06))):
        chunk(tuple(at(x, z, -0.05 + 0.05 * (k % 3))), r, stone, 20 + k)
    lamp((-0.7, -1.0, 0.75), 22, (1.0, 0.42, 0.12), 0.3, (-0.3, 0, 0.4))
    wrap(d * -0.95, d * -1.8, 0.095, leather((0.03, 0.014, 0.01), (0.14, 0.07, 0.045)), 10, 0.036)
    put(lathe([(0.05, -0.3), (0.13, -0.16), (0.14, 0.0), (0.09, 0.1)], g, (0, 0, 0), 28), d * -2.3, DIAG)
    pose(0.8, at=(0.22, 0, -0.34))


SCENES = {
    'woodward_axe': (woodward_axe, 1.15), 'toll_cleaver': (toll_cleaver, 1.12), 'last_verdict': (last_verdict, 1.18),
    'turnkey_blade': (turnkey_blade, 1.15), 'selvage_saber': (selvage_saber, 1.15), 'sanguine_edge': (sanguine_edge, 1.2),
    'needle_pair': (needle_pair, 1.1), 'moth_knives': (moth_knives, 1.1), 'threadcutters': (threadcutters, 1.15),
    'ashwood_crook': (ashwood_crook, 1.15), 'bellwether_staff': (bellwether_staff, 1.1), 'void_catalyst': (void_catalyst, 1.25),
    'copyist_ledger': (copyist_ledger, 1.1), 'marginalia': (marginalia, 1.1), 'storm_codex': (storm_codex, 1.1),
    'toll_pike': (toll_pike, 1.15), 'heron_lance': (heron_lance, 1.15), 'looms_needle': (looms_needle, 1.1),
}
