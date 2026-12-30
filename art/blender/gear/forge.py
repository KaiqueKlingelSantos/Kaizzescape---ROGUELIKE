"""What the pictures of weapons and equipment share: a peg wall in the Forge, and forms made of rings (boots, gloves, plate, cloth)."""
import math
import random

from mathutils import Vector

from sigils.craft import brass, cord, iron, put, rope, steel, wood  # noqa: F401
from sigils.studio import TAU, ball, mesh, rough_up, solid, stage, tube

V = Vector


def hung(tint=(0.07, 0.062, 0.058), rim=(0.55, 0.68, 0.95), **k):
    """Every piece hangs before the same dark boards, tinted a little by what it is."""
    back2 = [c * 0.22 for c in tint]
    stage(**{**dict(back=tint, back2=back2, key=(1.0, 0.88, 0.72), rim=rim, kp=440, rp=560, scale=0.9, stretch=(0.35, 1, 1), relief=0.7, fill=95), **k})


def pose(scale=1.0, yaw=0.0, at=(0, 0, 0), pitch=0.0):
    """Turns and moves everything that hangs before the wall, as one thing."""
    import bpy
    from mathutils import Matrix
    bpy.context.view_layer.update()
    M = Matrix.Translation(V(at)) @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Scale(scale, 4)
    for ob in bpy.context.scene.objects:
        if ob.type in ('MESH', 'CURVE') and ob.data.name != 'wall':
            ob.matrix_world = M @ ob.matrix_world
    bpy.context.scene['pose'] = [x for row in M for x in row]                   # so that whoever wears it can take it back


def leather(dark=(0.05, 0.026, 0.015), pale=(0.23, 0.128, 0.07), rough=0.55):
    return solid('leather', dark, pale, rough, 0, 6, 0.55, coat=0.12)


def cloth(dark, pale, scale=16):
    return solid('cloth', dark, pale, 0.92, 0, scale, 0.35, (1, 1, 0.5))


def gold():
    return solid('gold', (0.34, 0.19, 0.05), (0.86, 0.58, 0.2), 0.28, 0.95, 5, 0.22)


def loft(rings, mat, seg=28, caps=(True, True), smooth=True, sub=1, power=2.0):
    """Skin over a row of rings, each (centre, half-axis, half-axis). `power` above 2 squares the section."""
    vs, f = [], []
    for c, u, v in rings:
        c, u, v = V(c), V(u), V(v)
        for k in range(seg):
            a = TAU * k / seg
            x, y = math.cos(a), math.sin(a)
            p = 2 / power
            vs.append(c + u * math.copysign(abs(x) ** p, x) + v * math.copysign(abs(y) ** p, y))
    n = len(rings)
    for i in range(n - 1):
        for k in range(seg):
            q = (k + 1) % seg
            f.append((i * seg + k, i * seg + q, (i + 1) * seg + q, (i + 1) * seg + k))
    if caps[0]:
        f.append(tuple(reversed(range(seg))))
    if caps[1]:
        f.append(tuple(range((n - 1) * seg, n * seg)))
    ob = mesh(vs, f, mat, smooth, 'loft')
    if sub:
        s = ob.modifiers.new('sub', 'SUBSURF')
        s.levels = s.render_levels = sub
    return ob


def thick(ob, t):
    s = ob.modifiers.new('thick', 'SOLIDIFY')
    s.thickness = t
    s.offset = 0
    return ob


def lathe(profile, mat, at=(0, 0, 0), seg=40, **k):
    """A turned form: (radius, height) from the foot up."""
    return loft([(V(at) + V((0, 0, z)), (r, 0, 0), (0, r, 0)) for r, z in profile], mat, seg, **k)


def shaft(a, b, r, mat, bend=0.0, knots=0, seed=0):
    """A long handle from `a` to `b`, a little uneven when it is of wood."""
    rnd = random.Random(seed)
    a, b = V(a), V(b)
    d = (b - a).normalized()
    s = V((-d.z, 0, d.x))
    n = 9
    pts = [a + (b - a) * i / n + s * (bend * math.sin(math.pi * i / n) + (rnd.uniform(-0.012, 0.012) if knots else 0)) for i in range(n + 1)]
    ob = tube(pts, [r * (1 + (rnd.uniform(-0.14, 0.2) if knots else 0)) for _ in pts], mat, 6)
    for _ in range(knots):
        t = rnd.uniform(0.1, 0.9)
        ball(a + (b - a) * t + s * (bend * math.sin(math.pi * t)) + V((0, -r * 0.5, 0)), r * 0.62, mat, 3)
    return ob, d, s


def wrap(a, b, r, mat, turns=7, w=0.032):
    """Cord or strap wound round a grip."""
    a, b = V(a), V(b)
    d = (b - a).normalized()
    u = d.cross(V((0, 1, 0.01))).normalized()
    v = d.cross(u)
    n = turns * 12
    return tube([a + (b - a) * i / n + (u * math.cos(TAU * turns * i / n) + v * math.sin(TAU * turns * i / n)) * r for i in range(n + 1)], w, mat, 2)


def strap(points, w, t, mat, out=None):
    """A flat band through points; `out` is the way it faces at each of them (toward the eye by default)."""
    P = [V(p) for p in points]
    vs, f = [], []
    n = len(P)
    for i, p in enumerate(P):
        d = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized()
        o = V(out[i]).normalized() if out else V((0, -1, 0))
        s = d.cross(o).normalized() * w / 2
        vs += [p + s + o * t, p - s + o * t, p - s - o * t * 0.2, p + s - o * t * 0.2]
    for i in range(n - 1):
        for k in range(4):
            q = (k + 1) % 4
            f.append((i * 4 + k, i * 4 + q, i * 4 + 4 + q, i * 4 + 4 + k))
    f += [(3, 2, 1, 0), tuple(range(n * 4 - 4, n * 4))]
    return mesh(vs, f, mat, False, 'strap')


def rivets(points, r, mat):
    for p in points:
        ball(p, r, mat, 3, (1, 0.7, 1))


def boot(at, s, skin, sole, tall=1.0, turn=1.0, toe=1.0, cuff=None):
    """One boot from the side, toe toward `turn` (1 right, -1 left)."""
    at = V(at)
    P = lambda x, y, z: at + V((x * turn, y, z)) * s  # noqa: E731
    leg = [(1.25 * tall, -0.05, 0.36, 0.3), (0.9 * tall, -0.04, 0.33, 0.28), (0.5, -0.01, 0.285, 0.25), (0.15, 0.0, 0.28, 0.245), (-0.15, 0.02, 0.3, 0.24)]
    loft([(P(x, 0, z), V((rx * s * turn, 0, 0)), V((0, ry * s, 0))) for z, x, rx, ry in leg], skin, 28, (False, True))
    foot = [(-0.34, -0.25, 0.1, 0.12), (-0.29, -0.2, 0.19, 0.23), (-0.14, -0.13, 0.245, 0.31), (0.12, -0.12, 0.255, 0.32), (0.34, -0.2, 0.26, 0.245), (0.6, -0.29, 0.28, 0.16), (0.88 * toe, -0.335, 0.24, 0.12), (1.02 * toe, -0.38, 0.12, 0.06)]
    loft([(P(x, 0, z), V((0, ry * s, 0)), V((0, 0, rz * s))) for x, z, ry, rz in foot], skin, 28)
    outline = [(-0.3, 0.2), (0.1, 0.23), (0.55, 0.27), (0.9 * toe, 0.22), (1.07 * toe, 0.0), (0.9 * toe, -0.24), (0.55, -0.29), (0.1, -0.24), (-0.3, -0.2)]
    n = len(outline)
    vs = [P(x, y, z) for z in (-0.43, -0.54) for x, y in outline]
    mesh(vs, [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], sole, False, 'sole')
    heel = [(-0.33, 0.2), (0.1, 0.23), (0.1, -0.23), (-0.33, -0.2)]
    vs = [P(x, y, z) for z in (-0.54, -0.65) for x, y in heel]
    mesh(vs, [(0, 1, 2, 3), (7, 6, 5, 4)] + [(i, 4 + i, 4 + (i + 1) % 4, (i + 1) % 4) for i in range(4)], sole, False, 'heel')
    if cuff:
        c = loft([(P(-0.05, 0, 1.3 * tall), V((0.4 * s * turn, 0, 0)), V((0, 0.34 * s, 0))), (P(-0.05, 0, 1.08 * tall), V((0.41 * s * turn, 0, 0)), V((0, 0.35 * s, 0)))], cuff, 24, (False, False))
        thick(c, 0.06 * s)
    inner = solid('inner', (0.006, 0.005, 0.005), (0.02, 0.016, 0.014), 1)
    loft([(P(-0.05, 0, 1.2 * tall), V((0.32 * s * turn, 0, 0)), V((0, 0.27 * s, 0))), (P(-0.05, 0, 1.18 * tall), V((0.31 * s * turn, 0, 0)), V((0, 0.26 * s, 0)))], inner, 20)
    return P


def glove(at, s, skin, side=1.0, spread=1.0, curl=0.12, cuff_w=1.0, tips=None, tilt=0.0):
    """The back of an open hand, fingers up. Returns where each joint is, for what is bound over it."""
    at = V(at)
    ca, sa = math.cos(tilt), math.sin(tilt)

    def P(x, y, z):
        x *= side
        return at + V((x * ca + z * sa, y, -x * sa + z * ca)) * s

    U = lambda k: (P(k, 0, 0) - P(0, 0, 0))  # noqa: E731
    D = lambda k: V((0, k * s, 0))  # noqa: E731
    loft([(P(0.02, 0, -1.05), U(0.46 * cuff_w), D(0.36 * cuff_w)), (P(0.02, 0, -0.72), U(0.36 * (1 + cuff_w) / 2), D(0.29)), (P(0, 0, -0.42), U(0.3), D(0.23)), (P(0, 0, -0.1), U(0.4), D(0.23)), (P(0, -0.02, 0.22), U(0.44), D(0.21)), (P(0, -0.02, 0.4), U(0.4), D(0.16))], skin, 26)
    joints = []
    for i, (x, L, a) in enumerate(((-0.32, 0.56, -0.16), (-0.11, 0.68, -0.05), (0.11, 0.66, 0.05), (0.32, 0.5, 0.17))):
        a *= spread
        q = [P(x, -0.02, 0.3), P(x + math.sin(a) * L * 0.45, -0.09 - curl * 0.4, 0.34 + math.cos(a) * L * 0.45), P(x + math.sin(a) * L * 0.78, -0.07 - curl, 0.34 + math.cos(a) * L * 0.76), P(x + math.sin(a) * L, 0.0 - curl * 0.8, 0.34 + math.cos(a) * L)]
        tube(q, [0.112 * s, 0.108 * s, 0.1 * s, 0.075 * s], (tips or skin) if tips and i in (0, 1, 2, 3) else skin)
        ball(q[3], 0.076 * s, tips or skin, 3)
        joints.append(q)
    q = [P(0.3, 0, -0.18), P(0.56, -0.08, 0.05), P(0.68, -0.12, 0.26), P(0.72, -0.12, 0.42)]
    tube(q, [0.15 * s, 0.125 * s, 0.112 * s, 0.08 * s], tips or skin)
    ball(q[3], 0.08 * s, tips or skin, 3)
    joints.append(q)
    return P, joints


def book(at, w, h, d, cover, pages, ang=0.0, tip=0.0, roll=0.0, spine=None):
    """A closed book, its face toward the eye. Returns the frame its fittings are placed in."""
    from mathutils import Euler, Matrix
    M = Matrix.Translation(V(at)) @ Euler((tip, ang, roll), 'ZXY').to_matrix().to_4x4()

    def box(x0, x1, y0, y1, z0, z1, mat, bev):
        from sigils.studio import bevel
        vs = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
        ob = mesh(vs, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat, False, 'part')
        ob.matrix_world = M
        return bevel(ob, bev, 3) if bev else ob

    t = 0.05
    box(-w / 2, w / 2, -d / 2 - t, -d / 2, -h / 2, h / 2, cover, 0.02)
    box(-w / 2, w / 2, d / 2, d / 2 + t, -h / 2, h / 2, cover, 0.02)
    box(-w / 2 + 0.05, w / 2 - 0.05, -d / 2, d / 2, -h / 2 + 0.05, h / 2 - 0.05, pages, 0)
    s = loft([(V((-w / 2, 0, z)), (0.09, 0, 0), (0, d / 2 + t, 0)) for z in (-h / 2, h / 2)], spine or cover, 24, sub=0)
    s.matrix_world = M
    return M, box


def paper():
    return solid('paper', (0.4, 0.33, 0.21), (0.74, 0.66, 0.48), 0.85, 0, 7, 0.5, (0.3, 6, 1))
