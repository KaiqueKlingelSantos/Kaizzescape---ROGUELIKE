"""Things the weaver's trade is made of, shared by the sigils that have no element: needles, cord, blades, plates, stakes."""
import math
import random

from mathutils import Vector

from .studio import TAU, bevel, blade, light, mesh, ring, solid, stage, tube

V = Vector


def iron():
    return solid('iron', (0.075, 0.08, 0.098), (0.3, 0.315, 0.36), 0.42, 0.7, 5, 0.45)


def steel():
    return solid('steel', (0.3, 0.33, 0.38), (0.68, 0.71, 0.77), 0.32, 0.85, 7, 0.18, (1, 1, 0.3))


def brass():
    return solid('brass', (0.2, 0.108, 0.04), (0.62, 0.4, 0.16), 0.36, 0.9, 6, 0.3)


def wood(dark=(0.03, 0.017, 0.01), pale=(0.16, 0.095, 0.05)):
    return solid('wood', dark, pale, 0.65, 0, 4, 0.8, (1, 1, 0.18))


def cord(c=(0.62, 0.58, 0.48)):
    return solid('cord', [x * 0.42 for x in c], c, 0.75, 0, 9, 0.7)


def bone():
    return solid('bone', (0.3, 0.25, 0.18), (0.68, 0.61, 0.48), 0.5, 0, 5, 0.5, sss=0.15)


def slate():
    return solid('slate', (0.055, 0.058, 0.075), (0.2, 0.208, 0.245), 0.55, 0, 3.5, 0.6)


def silver(power=1.5):
    """The undyed Weave: the only light a sigil without an element has."""
    return light('weave', (0.42, 0.62, 0.86), power)


# Backdrops: one family, one wall, so a glance tells a spell from the tools that change it.
def of_spell(**k):
    stage(**{**dict(back=(0.05, 0.062, 0.078), back2=(0.012, 0.015, 0.021), key=(1.0, 0.88, 0.72), rim=(0.5, 0.68, 1.0), kp=420, rp=560, scale=1.1), **k})


def of_tool(**k):
    stage(**{**dict(back=(0.085, 0.066, 0.05), back2=(0.021, 0.016, 0.014), key=(1.0, 0.87, 0.7), rim=(0.6, 0.7, 0.95), kp=430, rp=480, scale=1.0, stretch=(1, 1, 0.5)), **k})


def of_choir(**k):
    stage(**{**dict(back=(0.075, 0.05, 0.075), back2=(0.018, 0.012, 0.02), key=(1.0, 0.87, 0.74), rim=(0.72, 0.6, 1.0), kp=430, rp=520, scale=1.0), **k})


def put(ob, at, ang=0.0, tip=0.0, roll=0.0):
    """Turns a thing made along +z so that it points `ang` clockwise from up in the picture, `tip` toward the eye."""
    ob.location = at
    ob.rotation_mode = 'ZXY'
    ob.rotation_euler = (tip, ang, roll)
    return ob


def along(a, b):
    d = V(b) - V(a)
    return d.length, math.atan2(d.x, d.z)


def needle(a, b, r, mat, eye=True):
    """From the eye at `a` to the point at `b`."""
    a, b = V(a), V(b)
    d = (b - a).normalized()
    L = (b - a).length
    at = lambda t: a + d * L * t  # noqa: E731
    body = tube([at(0.12 if eye else 0), at(0.2), at(0.5), at(0.8), at(1)], [r * 1.05, r * 1.15, r, r * 0.72, 0.002], mat)
    if eye:
        n = V((-d.z, 0, d.x))
        h = L * 0.14
        tube([a + d * h * 1.05, a + d * h * 0.6 + n * r * 1.25, a, a + d * h * 0.6 - n * r * 1.25], r * 0.55, mat, 8, True, True)
    return body


def rope(points, r, mat, strands=3, turns=6.0, res=14):
    """Cord laid along a path: strands wound round each other."""
    P = [V(p) for p in points]
    path = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for k in range(res):
            t = k / res
            path.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    path.append(P[-1])
    n = len(path)
    for s in range(strands):
        out = []
        for i, p in enumerate(path):
            d = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
            u = d.cross(V((0.13, 1, 0.07))).normalized()
            v = d.cross(u)
            g = TAU * (turns * i / (n - 1) + s / strands)
            out.append(p + (u * math.cos(g) + v * math.sin(g)) * r * 0.55)
        tube(out, r * 0.62, mat, 2)
    return path


def sword(at, ang, L, w, mat, hilt=None, tip=0.0, grip=0.0, notch=0.0):
    """A straight double edge, its base at `at`."""
    b = blade([(-w, 0), (-w * 1.05, L * 0.45), (-w * 0.72, L * 0.8), (0, L), (w * 0.72, L * 0.8), (w * 1.05, L * 0.45), (w, 0)], w * 0.32, mat)
    put(b, at, ang, tip)
    if hilt:
        d = V((math.sin(ang) * math.cos(tip), -math.sin(tip), math.cos(ang) * math.cos(tip)))
        s = V((math.cos(ang), 0, -math.sin(ang)))
        a = V(at)
        tube([a - s * w * 1.7, a - d * 0.02, a + s * w * 1.7], [w * 0.22, w * 0.3, w * 0.22], hilt)
        if grip:
            tube([a, a - d * grip], w * 0.3, hilt)
    return b


def slab(at, w, h, d, mat, ang=0.0, tip=0.0, roll=0.0, bev=0.03, seed=0, wild=0.04):
    r = random.Random(seed)
    j = lambda: r.uniform(-wild, wild)  # noqa: E731
    vs = [V((x * w / 2 + j(), y * d / 2 + j(), z * h / 2 + j())) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    ob = mesh(vs, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat, False, 'slab')
    put(ob, at, ang, tip, roll)
    return bevel(ob, bev, 3)


def crescent(R, r, off, mat, d=0.09, a0=0.35, n=26):
    """A curved blade: the space between two circles, sharp on the outside."""
    out, inn = [], []
    top = math.pi - a0
    for i in range(n + 1):
        a = -top + 2 * top * i / n
        out.append(V((math.cos(a) * R, 0, math.sin(a) * R)))
        k = 1 - abs(i / n * 2 - 1) ** 2.2
        inn.append(out[-1] * (1 - k * (1 - r / R)) + V((-off * k, 0, 0)))
    mid = [(o * 0.45 + q * 0.55) for o, q in zip(out, inn)]
    vs = out + inn + [m + V((0, -d * (1 - abs(i / n * 2 - 1) ** 2), 0)) for i, m in enumerate(mid)] + [m + V((0, d * (1 - abs(i / n * 2 - 1) ** 2), 0)) for i, m in enumerate(mid)]
    N = n + 1
    f = []
    for i in range(n):
        f += [(i, i + 1, 2 * N + i + 1, 2 * N + i), (2 * N + i, 2 * N + i + 1, N + i + 1, N + i), (i + 1, i, 3 * N + i, 3 * N + i + 1), (3 * N + i + 1, 3 * N + i, N + i, N + i + 1)]
    return mesh(vs, f, mat, False, 'crescent')


def glyph(strokes, at, s, mat, w=0.028, y=0.0):
    for a, b in strokes:
        tube([V((at[0] + a[0] * s, y, at[1] + a[1] * s)), V((at[0] + b[0] * s, y, at[1] + b[1] * s))], w * s, mat, 2, False)


# Letters of the Loom: stitches between six pins, as in the game's own shaders.
KNOT = [((0, -0.5), (0, 0.5)), ((-0.35, 0.3), (0.35, -0.05)), ((-0.35, -0.42), (0.35, -0.18))]
FORK = [((0, -0.5), (0, 0.15)), ((0, 0.15), (-0.32, 0.5)), ((0, 0.15), (0.32, 0.5)), ((-0.25, -0.25), (0.25, -0.25))]
