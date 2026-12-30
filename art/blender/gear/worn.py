"""The eighteen pieces that are worn: head, body, hands, feet, neck and ring, three of each."""
import math
import random

from mathutils import Matrix

from sigils.craft import bone, brass, cord, glyph, iron, needle, put, rope, slab, steel, sword, wood, KNOT
from sigils.studio import TAU, group, ball, bevel, blade, chunk, crystal, drop, ember, glass, lamp, leaf, light, mesh, ring, rough_up, smoke, solid, tube

from .forge import V, boot, cloth, glove, gold, hung, lathe, leather, loft, paper, pose, rivets, strap, thick, wrap


def dark():
    return solid('hollow', (0.003, 0.003, 0.004), (0.012, 0.011, 0.013), 1)


def shell(R, H, D, u0, u1, mat, at=(0, 0, 0), t=0.05, n=36, m=22, lift=0.0, top=1.0):
    """Part of an egg around the head: from angle `u0` to `u1` round it (0 faces the eye), open below."""
    at = V(at)
    vs, f = [], []
    for j in range(m + 1):
        w = j / m
        el = w * math.pi / 2 * top                                             # from the brow line up to the crown
        for i in range(n + 1):
            a = u0 + (u1 - u0) * i / n
            vs.append(at + V((math.sin(a) * math.cos(el) * R, -math.cos(a) * math.cos(el) * D, math.sin(el) * H + lift)))
    for j in range(m):
        for i in range(n):
            q = j * (n + 1) + i
            f.append((q, q + 1, q + n + 2, q + n + 1))
    return thick(mesh(vs, f, mat, True, 'shell'), t)


# --------------------------------------------------------------------- head
def vigil_hood():
    hung((0.055, 0.064, 0.082))
    c = cloth((0.035, 0.055, 0.1), (0.17, 0.235, 0.36))
    lining = cloth((0.012, 0.014, 0.022), (0.05, 0.055, 0.075))
    # Rings of cloth from the open front to the nape, then shoulders. Nobody is in it.
    def ringpts(k, n=44):
        t = k / 9
        w, hi, lo, y = 0.84 + 0.12 * math.sin(math.pi * t) - 0.5 * t ** 3, 1.28 + 0.1 * math.sin(math.pi * t) - 0.62 * t ** 2.2, -0.82, -0.62 + 1.35 * t
        out = []
        for i in range(n):
            a = TAU * i / n
            x, z = math.sin(a), math.cos(a)
            zz = z * hi if z > 0 else z * -lo
            peak = 0.16 * max(0, z) ** 8 * (1 - 0.6 * t)
            fold = 0.02 * math.sin(a * 9 + t * 7) * (0.3 + t)
            out.append(V((x * (w + fold) * (1 - 0.18 * max(0, z) ** 2), y + 0.16 * max(0, -z), zz + peak + fold + 0.12)))
        return out
    vs = [p for k in range(10) for p in ringpts(k)]
    n = 44
    f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(9) for i in range(n)]
    thick(mesh(vs, f, c, True, 'hood'), 0.05)
    vs2 = [V((p.x * 0.93, p.y + 0.06, (p.z - 0.12) * 0.94 + 0.12)) for p in vs]
    mesh(vs2, f + [tuple(range(9 * n, 10 * n))], lining, True, 'lining')
    rim = ringpts(0)
    tube(rim, 0.052, solid('hem', (0.2, 0.2, 0.22), (0.6, 0.58, 0.52), 0.8, 0, 14, 0.5), 3, True, True)
    for i in range(0, n, 2):                                                   # its hem is sewn in waking stitches
        p = rim[i]
        q = V((p.x * 1.1, p.y + 0.09, (p.z - 0.12) * 1.09 + 0.12))
        tube([p + V((0, -0.05, 0)), q + V((0, -0.05, 0))], 0.014, cord((0.75, 0.7, 0.58)), 2, False)
    group('cape')
    prof = [(1.0, -0.5), (1.18, -0.72), (1.5, -1.05), (1.7, -1.5), (1.75, -1.8)]
    ob = loft([(V((0, 0.12, z)), (r, 0, 0), (0, r * 0.62, 0)) for r, z in prof], c, 48, (False, False))
    rough_up(ob, 0.09, 0.35)
    group()
    b = brass()
    ball((0, -0.72, -0.78), 0.13, b, 4, (1, 0.5, 1))
    w = light('lamp', (1.0, 0.66, 0.24), 3.0)
    ball((0, -0.79, -0.78), 0.06, w, 4, (1, 0.5, 1))
    for sg in (-1, 1):
        rope([V((0.02 * sg, -0.74, -0.8)), V((0.3 * sg, -0.72, -0.72)), V((0.72 * sg, -0.56, -0.58))], 0.03, cord(), 2, 6, 10)
    pose(0.72, 0.62, (0.05, 0, 0.12))


def iron_brow():
    hung((0.062, 0.064, 0.068))
    i, s, b = iron(), steel(), brass()
    d = dark()
    A = 2.3
    shell(0.86, 1.0, 0.95, -A, A, s, (0, 0.1, 0.12))
    ball((0, 0.12, 0.05), 0.78, d, 5, (0.98, 0.98, 1.2))
    rg = [V((math.sin(a) * 0.9, 0.1 - math.cos(a) * 1.0, 0.13)) for a in [(-A + 2 * A * k / 30) for k in range(31)]]
    strap(rg, 0.2, 0.05, i, [V((math.sin(a), -math.cos(a), 0)) for a in [(-A + 2 * A * k / 30) for k in range(31)]])
    rivets([p + V((math.sin(a) * 0.06, -math.cos(a) * 0.06, 0)) for p, a in zip(rg[::3], [(-A + 2 * A * k / 30) for k in range(0, 31, 3)])], 0.042, b)
    # The visor: one plate, its eyes filed wider by someone in a hurry.
    vs, f, n, m = [], [], 28, 12
    for j in range(m + 1):
        z = -0.02 - 1.02 * j / m
        for k in range(n + 1):
            a = -1.15 + 2.3 * k / n
            r = 0.92 - 0.2 * (j / m) ** 1.5
            y = 0.1 - math.cos(a) * (1.03 + 0.12 * math.sin(math.pi * j / m) * math.exp(-(a * 2.2) ** 2))
            vs.append(V((math.sin(a) * r, y, z - 0.18 * (j / m) * math.cos(a))))
    for j in range(m):
        for k in range(n):
            a = -1.15 + 2.3 * (k + 0.5) / n
            eye = 2 <= j <= 4 and 0.18 < abs(a) < 0.82 and not (j == 2 and abs(a) < 0.34) and not (j == 4 and abs(a) > 0.7)
            if not eye:
                q = j * (n + 1) + k
                f.append((q, q + 1, q + n + 2, q + n + 1))
    thick(mesh(vs, f, i, True, 'visor'), 0.055)
    r = random.Random(3)
    for sg in (-1, 1):                                                         # file marks
        for k in range(7):
            a = sg * r.uniform(0.22, 0.85)
            z = -0.2 if k % 2 else -0.46
            p = V((math.sin(a) * 0.93, 0.1 - math.cos(a) * 1.13, z))
            tube([p + V((0, 0, -0.05)), p + V((r.uniform(-0.05, 0.05), -0.01, 0.06))], 0.012, s, 2, False)
        ball((0.88 * sg, -0.12, -0.02), 0.12, b, 4, (0.6, 1, 1))
    for k in range(5):
        for sg in (-1, 1):
            a = sg * 0.32
            ball((math.sin(a) * 0.82, 0.1 - math.cos(a) * 1.14 - 0.01, -0.66 - 0.085 * k), 0.028, d, 3)
    keel = [V((0, 0.1 - math.cos(e) * 1.02, 0.12 + math.sin(e) * 1.06)) for e in [0.1 + 1.35 * k / 10 for k in range(11)]]
    strap(keel, 0.13, 0.06, i, [V((0, -math.cos(e), math.sin(e))) for e in [0.1 + 1.35 * k / 10 for k in range(11)]])
    pose(1.06, 0.35, (0, 0, -0.03))


def archivists_eye():
    hung((0.075, 0.06, 0.04), rim=(1.0, 0.8, 0.5))
    g, b = gold(), brass()
    c = V((0.0, -0.1, 0.0))
    # A reading lens on a brow band. The lens has an eye of its own.
    group('band')
    band = [V((math.sin(a) * 1.42, 0.75 - math.cos(a) * 0.85, 0.3 + 0.12 * math.cos(a))) for a in [(-1.75 + 3.5 * k / 26) for k in range(27)]]
    strap(band, 0.24, 0.035, leather((0.05, 0.02, 0.012), (0.24, 0.1, 0.055)), [V((math.sin(a), -math.cos(a), 0)) for a in [(-1.75 + 3.5 * k / 26) for k in range(27)]])
    rivets([band[k] + V((0, -0.05, 0)) for k in (3, 6, 20, 23)], 0.05, g)
    group('lens')
    for R, r in ((0.92, 0.1), (0.74, 0.05)):
        ring(c + V((0, -0.05 if R < 0.8 else 0, 0)), R, r, g, n=60)
    for k in range(24):
        a = TAU * k / 24
        p = c + V((math.cos(a) * 0.84, -0.08, math.sin(a) * 0.84))
        tube([p * 1.0, c + V((math.cos(a) * 0.9, -0.1, math.sin(a) * 0.9))], 0.016 if k % 6 else 0.03, b, 2, False)
    amber = glass('amber', (0.95, 0.5, 0.1), 0.05, 1.45, 0.9, 0.05)
    ball(c + V((0, -0.05, 0)), 0.72, amber, 6, (1, 0.22, 1))
    iris = solid('iris', (0.22, 0.07, 0.01), (0.86, 0.48, 0.1), 0.4, 0, 9, 0.8)
    e = V((0, 0.12, 0))
    ball(c + e, 0.68, solid('white', (0.45, 0.38, 0.27), (0.75, 0.68, 0.52), 0.5), 6, (1, 0.12, 1))
    ball(c + e + V((0, -0.05, 0)), 0.42, iris, 5, (1, 0.14, 1))
    r = random.Random(2)
    for k in range(44):
        a = TAU * k / 44
        q = c + e + V((0, -0.115, 0))
        tube([q + V((math.cos(a) * 0.17, 0, math.sin(a) * 0.17)), q + V((math.cos(a) * r.uniform(0.3, 0.4), 0.02, math.sin(a) * r.uniform(0.3, 0.4)))], 0.011, solid('ray', (0.5, 0.25, 0.04), (0.95, 0.68, 0.24), 0.5) if k == 0 else iris, 2, False)
    ball(c + e + V((0, -0.12, 0)), 0.17, dark(), 5, (0.62, 0.2, 1.25))
    lamp((0.3, -0.4, 1.3), 20, (1, 0.8, 0.5), 0.3)
    group('arm')
    arm = [c + V((0.92, 0, -0.2)), c + V((1.25, -0.1, -0.5)), c + V((1.2, -0.2, -0.95)), c + V((0.85, -0.3, -1.12))]
    tube(arm, 0.04, b, 8)
    ring(arm[-1] + V((-0.24, 0, 0)), 0.24, 0.035, g)
    ball(arm[-1] + V((-0.24, 0, 0)), 0.22, amber, 5, (1, 0.15, 1))
    pose(1.0, 0.16)


# --------------------------------------------------------------------- body
def _torso(mat, s=1.0, waist=0.72, chest=1.0, deep=0.6, z0=-1.15, z1=0.98, caps=(False, False), at=(0, 0, 0), sub=1):
    at = V(at)
    rows = [(z0, waist * 1.08), (z0 + 0.3, waist), (z0 + 0.75, waist * 1.12), (z0 + 1.25, chest * 1.02), (z0 + 1.7, chest * 1.04), (z1, chest * 0.86)]
    return loft([(at + V((0, 0, z)) * s, (r * s, 0, 0), (0, r * deep * s, 0)) for z, r in rows], mat, 44, caps, sub=sub, power=2.4)


def guardian_plate():
    hung((0.06, 0.066, 0.076))
    s, i, b = steel(), iron(), brass()
    o = _torso(s)
    rough_up(o, 0.05, 0.42)
    _torso(dark(), 0.94, caps=(True, True))
    n = 0.62
    keel = [V((0, -0.64 - 0.1 * math.sin(math.pi * k / 10), 0.72 - 1.72 * k / 10)) for k in range(11)]
    tube(keel, [0.03] + [0.05] * 9 + [0.03], s, 4)
    for sg in (-1, 1):                                                          # pauldrons in three plates
        group('shoulder_R' if sg < 0 else 'shoulder_L')
        for k in range(3):
            q = ball((sg * (1.02 + 0.1 * k), -0.02, 0.86 - 0.24 * k), 0.46 - 0.03 * k, s if k % 2 == 0 else i, 5, (0.95, 1.1, 0.55))
            q.rotation_euler = (0, sg * (0.42 + 0.22 * k), 0)
        rivets([(sg * 0.86, -0.46, 0.92), (sg * 1.12, -0.44, 0.78)], 0.045, b)
        group()
        strap([V((sg * 0.72, -0.2, 1.06)), V((sg * 0.62, -0.62, 0.74)), V((sg * 0.6, -0.68, 0.5))], 0.16, 0.03, leather(), [V((0, -0.6, 1)), V((0, -1, 0.3)), V((0, -1, 0))])
        ring((sg * 0.6, -0.72, 0.46), 0.085, 0.022, b)
    ring((0, -0.02, 1.0), 0.6, 0.075, i, (math.pi / 2, 0, 0)).scale = (1, 1, 1)
    belt = [V((math.sin(a) * 0.82, -math.cos(a) * 0.52, -0.92)) for a in [(-1.6 + 3.2 * k / 16) for k in range(17)]]
    strap(belt, 0.2, 0.04, leather(), [V((math.sin(a), -math.cos(a), 0)) for a in [(-1.6 + 3.2 * k / 16) for k in range(17)]])
    slab((0, -0.58, -0.92), 0.3, 0.28, 0.06, b, bev=0.02)
    scar = solid('scar', (0.02, 0.02, 0.026), (0.09, 0.09, 0.105), 0.7, 0.4)
    for k, (x, z, r) in enumerate(((-0.42, 0.25, 0.15), (0.3, -0.12, 0.19), (0.5, 0.42, 0.1), (-0.25, -0.42, 0.11))):   # dents, all on the front
        a = math.asin(min(0.95, x / 1.0))
        c = V((x, -0.62 * math.cos(a) - 0.045, z))
        for j in range(3):
            e = V((0.5 + 0.12 * j, 0, 1 - 0.2 * k)).normalized() * r * (1.7 - 0.35 * j)
            q = c + V((0.07 * j - 0.05, -0.012, -0.05 * j))
            tube([q - e, q + V((0, -0.012, 0)), q + e], [0.002, 0.017 - 0.004 * j, 0.002], scar, 4)
    group('skirt')
    for k in range(5):                                                           # the skirt
        x = -0.6 + 0.3 * k
        slab((x * 1.12, -0.42 + 0.2 * abs(x), -1.32), 0.33, 0.52, 0.06, s if k % 2 == 0 else i, -x * 0.22, 0.12, 0, 0.03, k, 0.02)
    pose(0.86, 0.3, (0, 0, 0.12))


def arcanist_mantle():
    hung((0.058, 0.05, 0.08))
    c = cloth((0.05, 0.034, 0.1), (0.24, 0.175, 0.4))
    p = paper()
    g = gold()
    n, m = 60, 16
    # A cloak standing open: its outside violet cloth, its inside a written page.
    def P(a, t, k=1.0):
        R = (0.5 + 0.85 * t ** 1.25) * k
        fold = 1 + (0.09 * t + 0.01) * math.sin(a * 8 + 0.7)
        return V((math.sin(a) * R * fold * 1.0, 0.2 - math.cos(a) * R * 0.75 * fold, 0.98 - 2.35 * t + 0.1 * math.cos(a) * (1 - t)))
    A0, A1 = 0.36, TAU - 0.36
    def cloak(k, mat):
        vs = [P(A0 + (A1 - A0) * i / n, j / m, k) for j in range(m + 1) for i in range(n + 1)]
        f = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(m) for i in range(n)]
        return mesh(vs, f, mat, True, 'cloak')
    thick(cloak(1.0, c), 0.04)
    cloak(0.94, p)
    ink = solid('ink', (0.02, 0.015, 0.05), (0.07, 0.05, 0.16), 0.5)
    r = random.Random(4)
    for k in range(15):                                                         # lines of writing on the far side
        z = 0.12 + 0.05 * k
        a, e = math.pi - 0.72, math.pi + 0.72
        x = a
        while x < e:
            w = r.uniform(0.08, 0.26)
            tube([P(x, z, 0.92), P(min(x + w, e), z, 0.92)], 0.012, ink, 2)
            x += w + 0.06
    for a in (A0, A1):                                                          # a turned hem that shows the page
        sg = 1 if a < math.pi else -1
        tube([P(a, t / 12) + V((0, -0.02, 0)) for t in range(13)], 0.035, g, 3)
        lap = [P(a, t / 12) for t in range(13)]
        vs = [q + V((0, -0.03, 0)) for q in lap] + [q + V((sg * (0.1 + 0.13 * t / 12), -0.09, 0)) for t, q in enumerate(lap)]
        thick(mesh(vs, [(i, i + 1, 14 + i, 13 + i) for i in range(12)], p, True, 'lap'), 0.02)
    col = []
    for j in range(2):
        for i in range(25):
            a = 0.55 + (TAU - 1.1) * i / 24
            R = 0.5 + 0.24 * j
            col.append(V((math.sin(a) * R, 0.2 - math.cos(a) * R * 0.75, 0.96 + 0.48 * j * (0.65 + 0.35 * -math.cos(a)))))
    thick(mesh(col, [(i, i + 1, 26 + i, 25 + i) for i in range(24)], c, True, 'collar'), 0.05)
    tube(col[25:], 0.032, g, 3)
    for sg in (-1, 1):
        ball((0.2 * sg, -0.27, 0.98), 0.11, g, 4, (1, 0.6, 1))
    for k in range(3):
        tube([V((-0.2, -0.32, 0.98)), V((0, -0.4, 0.82 - 0.14 * k)), V((0.2, -0.32, 0.98))], 0.018, g, 10)
    drop((0, -0.42, 0.36), 0.07, glass('gem', (0.45, 0.25, 0.9), 0.05, 1.5, 3, 0), 0, 1.8)
    pose(0.86, 0.25, (0, 0, 0.12))


def colossus_cage():
    hung((0.078, 0.054, 0.04), rim=(1.0, 0.66, 0.42))
    b = solid('bronze', (0.13, 0.05, 0.022), (0.5, 0.25, 0.115), 0.4, 0.85, 5, 0.5)
    i = iron()
    core = ember('core', (0.02, 0.012, 0.01), (1.0, 0.3, 0.05), 7, 2.8, 0.8)
    ball((0, 0.05, 0.1), 0.44, core, 6, (0.95, 0.9, 1.15))
    lamp((0, -0.4, 0.1), 26, (1, 0.45, 0.14), 0.5)
    for k in range(6):                                                          # the ribs, from the spine round to the breastbone
        z = 0.82 - 0.32 * k
        w = 0.98 - 0.03 * (k - 1.5) ** 2 - 0.02 * k
        for sg in (-1, 1):
            q = [V((sg * math.sin(a) * w, 0.1 - math.cos(a) * w * 0.72, z - 0.16 * math.cos(a) * -1 - 0.06 * math.sin(a))) for a in [math.pi - (math.pi - 0.1) * t / 12 for t in range(13)]]
            tube(q, [0.09 - 0.022 * t / 12 for t in range(13)], b, 5)
    for k in range(7):
        slab((0, -0.66, 0.92 - 0.3 * k), 0.24 if k else 0.36, 0.25, 0.16, b, 0, 0, 0, 0.04, k, 0.02)
    for sg in (-1, 1):
        group('shoulder_R' if sg < 0 else 'shoulder_L')
        q = ball((sg * 1.06, 0.0, 0.92), 0.46, b, 5, (1.0, 1.05, 0.72))
        q.rotation_euler = (0, sg * 0.5, 0)
        for k in range(3):
            a = 0.55 + 0.42 * k
            tube([V((sg * (1.06 + math.sin(a) * 0.4), -0.1 * k, 0.92 + math.cos(a) * 0.32)), V((sg * (1.06 + math.sin(a) * 0.72), -0.12 * k, 0.94 + math.cos(a) * 0.62))], [0.08, 0.004], i, 3)
        group()
        tube([V((sg * 0.3, -0.62, 1.0)), V((sg * 0.7, -0.4, 1.08)), V((sg * 1.0, -0.2, 1.05))], [0.075, 0.085, 0.075], b, 6)
    ring((0, -0.02, 1.08), 0.42, 0.1, b, (math.pi / 2, 0, 0))
    ring((0, 0.06, -1.1), 0.72, 0.09, b, (math.pi / 2, 0, 0)).scale = (1, 1, 1)
    slab((0, -0.78, -0.3), 0.34, 0.4, 0.1, i, bev=0.04)                         # a lock, on the outside
    ball((0, -0.84, -0.27), 0.05, dark(), 3, (1, 0.5, 1))
    tube([(0, -0.85, -0.29), (0, -0.85, -0.4)], [0.03, 0.045], dark(), 2)
    pose(0.82, 0.28, (0, 0, 0.06))


# --------------------------------------------------------------------- hands
def quick_wraps():
    hung((0.072, 0.064, 0.052))
    skin = solid('skin', (0.05, 0.034, 0.026), (0.21, 0.145, 0.11), 0.6, 0, 6, 0.4)
    c = cloth((0.33, 0.26, 0.17), (0.72, 0.62, 0.45), 11)
    P, J = glove((0, 0, 0.02), 1.28, skin, 1, 1.0, 0.16)
    def band(rows, w, r):
        for (z0, z1, rx, ry, x0, y0) in rows:
            n = 26
            pts, out = [], []
            for k in range(n + 1):
                a = TAU * k / n
                pts.append(P(x0 + math.cos(a) * rx, y0 + math.sin(a) * ry, z0 + (z1 - z0) * k / n))
                out.append(P(math.cos(a) / rx, math.sin(a) / ry, 0) - P(0, 0, 0))
            strap(pts, w, 0.018, c, out)
    band([(-1.0 + 0.13 * k, -0.93 + 0.13 * k, 0.47 - 0.024 * k + (0.02 if k % 2 else 0), 0.38 - 0.022 * k, 0.02, 0) for k in range(6)], 0.21, 0)
    band([(-0.16, 0.1, 0.42, 0.25, 0, 0), (0.1, -0.14, 0.44, 0.255, 0, -0.01), (0.12, 0.2, 0.46, 0.24, 0, -0.02)], 0.2, 0)
    for q in J[:4]:
        for t in (0, 1):
            a, b = q[t], q[t + 1]
            for u in (0.25, 0.62):
                o = a + (b - a) * u
                d = (b - a).normalized()
                e = d.cross(V((0, 1, 0.01))).normalized(); h = d.cross(e)
                pts = [o + (e * math.cos(TAU * k / 14) + h * math.sin(TAU * k / 14)) * 0.15 + d * 0.05 * k / 14 for k in range(15)]
                strap(pts, 0.12, 0.012, c, [e * math.cos(TAU * k / 14) + h * math.sin(TAU * k / 14) for k in range(15)])
    red = cord((0.55, 0.1, 0.08))
    a = P(0.3, -0.3, -0.75)
    rope([a, a + V((0.25, -0.1, -0.12)), a + V((0.42, -0.05, -0.5)), a + V((0.62, 0, -0.75))], 0.03, red, 2, 8, 10)
    needle(J[1][3] + V((-0.75, -0.12, -0.12)), J[1][3] + V((0.62, -0.2, 0.0)), 0.035, steel())


def smith_grips():
    hung((0.078, 0.055, 0.045), rim=(1.0, 0.7, 0.45))
    l = leather((0.05, 0.02, 0.012), (0.3, 0.13, 0.075), 0.6)
    burnt = leather((0.012, 0.009, 0.008), (0.07, 0.045, 0.035), 0.8)
    i, b = iron(), brass()
    P, J = glove((0, 0, 0.05), 1.3, l, -1, 1.15, 0.1, 1.25, burnt)
    for z, w in ((-1.0, 0.63), (-0.72, 0.52)):
        n = 24
        strap([P(0.02 + math.cos(TAU * k / n) * w, math.sin(TAU * k / n) * w * 0.8, z) for k in range(n + 1)], 0.17, 0.035, i, [V((-math.cos(TAU * k / n), math.sin(TAU * k / n), 0)) for k in range(n + 1)])
        rivets([P(0.02 + math.cos(a) * (w + 0.03), math.sin(a) * (w + 0.03) * 0.8, z) for a in (-0.6, -1.1, -1.6, -2.1, -2.6)], 0.05, b)
    slab(P(0, -0.27, 0.08), 0.92, 0.62, 0.1, i, 0, 0.05, 0, 0.05, 3, 0.03)      # a plate over the back of the hand
    rivets([P(x, -0.33, z) for x in (-0.28, 0.28) for z in (-0.08, 0.24)], 0.05, b)
    glyph([((-0.3, -0.3), (0.3, 0.3)), ((-0.1, 0.36), (0.4, -0.12))], (P(0, 0, 0.08).x, P(0, 0, 0.08).z), 0.42, solid('cut', (0.02, 0.015, 0.012), (0.06, 0.05, 0.04), 0.8), 0.07, P(0, -0.345, 0.08).y)
    for q in J[:4]:
        k = q[0] + (q[1] - q[0]) * 0.55 + V((0, -0.11, 0))
        ball(k, 0.12, i, 4, (1, 0.55, 1.1))
    hot = light('spark', (1.0, 0.42, 0.08), 5)
    r = random.Random(7)
    for k in range(15):                                                         # sparks do not hurt them; they have tried
        x, z = r.uniform(-1.35, 1.35), r.uniform(0.2, 1.4)
        tube([V((x, -0.4, z)), V((x + r.uniform(-0.07, 0.07), -0.4, z + r.uniform(0.04, 0.13)))], [0.014, 0.002], hot, 2)


def harvest_hands():
    hung((0.076, 0.064, 0.042), rim=(1.0, 0.85, 0.5))
    g, b = gold(), brass()
    un = leather((0.025, 0.018, 0.014), (0.11, 0.075, 0.05))
    P, J = glove((0, 0, 0.0), 1.24, un, 1, 1.25, 0.2, 1.1)
    for n_, q in enumerate(J):                                                   # each finger a small sickle
        for t in range(3):
            a, e = q[t], q[t + 1]
            d = (e - a).normalized()
            L = (e - a).length
            s = d.cross(V((0, 1, 0))).normalized()
            r = 0.17 - 0.02 * t
            w = [a + s * r * math.cos(x) + V((0, -1, 0)) * r * math.sin(x) for x in [math.pi * k / 10 for k in range(11)]]
            vs = w + [p + d * L * (0.92 if t < 2 else 0.7) + (d * 0.05 * math.sin(math.pi * k / 10)) for k, p in enumerate(w)]
            thick(mesh(vs, [(k, k + 1, 12 + k, 11 + k) for k in range(10)], g, True, 'plate'), 0.025)
        e, d = q[3], (q[3] - q[2]).normalized()
        s = d.cross(V((0, 1, 0))).normalized()
        c = blade([(-0.07, -0.06), (-0.085, 0.12), (-0.01, 0.36), (0.12, 0.5), (0.075, 0.24), (0.08, -0.06)], 0.03, g)
        put(c, e + V((0, -0.06, 0)), math.atan2(d.x, d.z) - 0.1, -0.35)
    ob = slab(P(0, -0.27, 0.08), 0.96, 0.66, 0.09, g, 0, 0.05, 0, 0.06, 5, 0.04)
    ear = solid('grain', (0.4, 0.24, 0.06), (0.95, 0.72, 0.3), 0.5, 0.3, 9, 0.4)
    foot, up = P(0, -0.36, -0.22), V((0, -0.02, 1))                               # an ear of wheat laid on the back
    tube([foot, foot + up * 0.95], 0.022, ear, 3)
    for k in range(6):
        for sg in (-1, 1):
            q = foot + up * (0.2 + 0.12 * k)
            drop(q + V((0.055 * sg, -0.03, 0)), 0.05, ear, 0.5 * sg, 2.0)
    for z, w in ((-1.02, 0.56), (-0.82, 0.5), (-0.62, 0.43)):
        n = 24
        strap([P(0.02 + math.cos(TAU * k / n) * w, math.sin(TAU * k / n) * w * 0.8, z) for k in range(n + 1)], 0.2, 0.03, g if z != -0.82 else b, [V((math.cos(TAU * k / n), math.sin(TAU * k / n), 0)) for k in range(n + 1)])


# --------------------------------------------------------------------- feet
def hunter_boots():
    hung((0.066, 0.06, 0.046))
    l, s = leather((0.055, 0.032, 0.018), (0.29, 0.175, 0.095)), leather((0.02, 0.014, 0.01), (0.1, 0.066, 0.045), 0.8)
    fur = solid('fur', (0.16, 0.115, 0.07), (0.56, 0.45, 0.31), 0.95, 0, 20, 1.4)
    b = brass()
    for at, sz in (((-0.72, 0.62, 0.22), 0.98), ((-0.1, -0.3, -0.34), 1.1)):
        P = boot(at, sz, l, s, 0.95)
        r = random.Random(int(sz * 100))
        for k in range(70):                                                      # a collar of fur
            a = TAU * k / 70 + r.uniform(-0.05, 0.05)
            z = 1.2 + r.uniform(-0.05, 0.05)
            p = P(-0.05 + math.cos(a) * 0.38, math.sin(a) * 0.32, z)
            q = P(-0.05 + math.cos(a) * 0.5, math.sin(a) * 0.43, z - r.uniform(0.22, 0.36))
            tube([p, (p + q) / 2 + V((0, -0.02, 0.05)), q], [0.055, 0.05, 0.004], fur, 3)
        for z in (0.62, 0.2):
            n = 22
            rx, ry = (0.335, 0.3) if z > 0.5 else (0.3, 0.27)
            strap([P(-0.02 + math.cos(TAU * k / n) * rx, math.sin(TAU * k / n) * ry, z + 0.05 * math.cos(TAU * k / n)) for k in range(n + 1)], 0.13, 0.025, s, [V((math.cos(TAU * k / n), math.sin(TAU * k / n), 0)) for k in range(n + 1)])
            ring(P(0.05, -ry - 0.045, z), 0.09, 0.02, b)
        for k in range(3):                                                       # claws of what it was cut from
            p = P(0.98, -0.12 + 0.12 * k, -0.42)
            tube([p + V((-0.1, 0, 0.02)), p + V((0.06, 0, 0.05)), p + V((0.17, 0, -0.06))], [0.05, 0.04, 0.003], bone(), 6)
        tube([P(0.12 + 0.72 * t / 10, -0.285 + 0.03 * (t / 10) ** 3, -0.32 - 0.05 * t / 10) for t in range(11)], 0.014, cord((0.65, 0.52, 0.34)), 3)


def root_greaves():
    hung((0.058, 0.066, 0.044))
    w = wood((0.05, 0.032, 0.018), (0.29, 0.2, 0.115))
    bark = solid('bark', (0.03, 0.024, 0.015), (0.17, 0.135, 0.085), 0.9, 0, 5, 1.3, (1, 1, 0.25))
    green = solid('moss', (0.05, 0.09, 0.02), (0.26, 0.36, 0.1), 0.9, 0, 9, 1.0)
    for at, sz, sd in (((-0.72, 0.62, 0.22), 0.98, 3), ((-0.1, -0.3, -0.34), 1.1, 5)):
        P = boot(at, sz, bark, w, 1.0)
        r = random.Random(sd)
        for k in range(7):                                                       # roots that took a season to close
            a0 = r.uniform(-2.8, 0.2)
            pts, rad = [], []
            for t in range(12):
                u = t / 11
                a = a0 + (0.9 + 0.5 * r.random()) * math.sin(u * 4 + k) * 0.55
                z = 1.36 - 1.5 * u
                R = 0.36 - 0.07 * u + (0.05 if t in (0, 11) else 0)
                pts.append(P(-0.02 + math.cos(a) * R, math.sin(a) * R * 0.9, z))
                rad.append((0.062 - 0.024 * u) * sz)
            tube(pts, rad, w, 5)
        for k in range(4):
            y = -0.22 + 0.15 * k
            tube([P(0.12, y * 1.1 - 0.05, 0.05), P(0.42, y * 1.15 - 0.03, -0.12), P(0.78, y, -0.24), P(1.06, y * 0.8, -0.44), P(1.22 + 0.06 * (k % 2), y * 1.1, -0.56)], [0.05, 0.055, 0.05, 0.038, 0.004], w, 6)
        for k in range(9):
            a = r.uniform(-3.0, 0.0)
            q = ball(P(math.cos(a) * 0.35, math.sin(a) * 0.32, r.uniform(0.9, 1.3)), 0.1 * sz, green, 4, (1.1, 0.7, 0.7))
            rough_up(q, 0.06, 0.05)
        for g, z in ((0.5, 1.28), (2.5, 1.22), (1.4, 1.36)):
            leaf(P(0.12, -0.36, z), g, 0.36, 0.1, green, 0.3, 0.3)
    pose(0.9, 0, (-0.02, 0, -0.08))


def void_treads():
    hung((0.05, 0.046, 0.075), rim=(0.62, 0.48, 1.0), rp=700)
    n_ = solid('night', (0.022, 0.02, 0.036), (0.115, 0.1, 0.18), 0.42, 0.25, 5, 0.5)
    i = solid('trim', (0.1, 0.09, 0.14), (0.42, 0.38, 0.54), 0.35, 0.8, 5, 0.3)
    vi = light('rift', (0.42, 0.2, 1.0), 4.0)
    for at, sz in (((-0.72, 0.62, 0.22), 0.98), ((-0.1, -0.3, -0.34), 1.1)):
        P = boot(at, sz, n_, i, 1.0, 1, 1.12)
        for z, rx, ry in ((1.22, 0.385, 0.33), (0.95, 0.36, 0.31)):
            ring(P(-0.045, 0, z), rx * sz, 0.035, i, (math.pi / 2, 0, 0)).scale = (1, 1, 1)
        plate = blade([(-0.13, -0.4), (-0.2, 0.2), (0, 0.72), (0.2, 0.2), (0.13, -0.4)], 0.04, i)
        put(plate, P(0.34, -0.12, 0.42), 0.12, 0, -1.1)
        o = leaf(P(-0.32, -0.02, 0.5), 2.6, 0.8 * sz, 0.17, n_, 0.3, 0.6)          # a fin at the heel, for turning in nothing
        for k in range(3):
            tube([P(0.2 + 0.27 * k, -0.3 + 0.015 * k, -0.18 - 0.09 * k), P(0.12 + 0.27 * k, -0.31, -0.4)], 0.016, i, 2)
        # The ground is gone where they stood.
        a = [P(x, y, -0.74 + 0.02 * k) for k, (x, y) in enumerate([(-0.4, 0.0), (-0.1, -0.24), (0.35, -0.3), (0.85, -0.26), (1.2, -0.04)])]
        tube(a, [0.004, 0.02, 0.028, 0.02, 0.003], vi, 6)
    r = random.Random(4)
    for k in range(16):
        x = r.uniform(-1.3, 1.3)
        chunk((x, r.uniform(-0.5, 0.3), -1.16 - r.uniform(0, 0.35)), r.uniform(0.02, 0.07), n_, k)
    for k, (x, z, L) in enumerate(((-1.2, -0.72, 0.6), (-1.28, -0.3, 0.45), (-1.12, 0.25, 0.4))):
        tube([(x - L * 0.5, 0, z), (x + L * 0.5, 0, z + 0.02)], [0.002, 0.012], vi, 2)


# --------------------------------------------------------------------- neck
def _chain(pts, r, w, mat, n):
    P = [V(p) for p in pts]
    L = [0.0]
    for a, b in zip(P, P[1:]):
        L.append(L[-1] + (b - a).length)
    for k in range(n):
        s = L[-1] * (k + 0.5) / n
        j = next(i for i in range(len(P) - 1) if L[i + 1] >= s)
        u = (s - L[j]) / (L[j + 1] - L[j])
        p = P[j] + (P[j + 1] - P[j]) * u
        d = (P[j + 1] - P[j]).normalized()
        o = ring(p, r, w, mat, n=16)
        o.scale = (0.62, 1, 1.15)
        o.rotation_mode = 'ZXY'
        o.rotation_euler = (0, math.atan2(d.x, d.z), 0 if k % 2 == 0 else math.pi / 2)


def _neckline(R=1.25, foot=-0.05, n=15):
    return [V((math.sin(a) * R, 0.12, foot + R * 1.15 - math.cos(a) * R * 1.15)) for a in [-1.45 + 2.9 * k / (n - 1) for k in range(n)]]


def ember_locket():
    hung((0.075, 0.056, 0.044), rim=(1.0, 0.7, 0.5))
    b = brass()
    _chain(_neckline(1.32, 0.42), 0.1, 0.026, b, 27)
    c = V((-0.12, 0, -0.42))
    ring(c + V((0.0, 0.05, 0.86)), 0.11, 0.035, b)
    lathe_back = ball(c + V((0, 0.12, 0)), 0.74, b, 6, (1, 0.28, 1))
    ring(c, 0.72, 0.085, b, n=60)
    ball(c + V((0, 0.03, 0)), 0.64, dark(), 5, (1, 0.12, 1))
    coal = ember('coal', (0.02, 0.014, 0.012), (1.0, 0.26, 0.035), 3.2, 3.4, 0.7)
    for k, (x, z, r) in enumerate(((-0.2, -0.18, 0.26), (0.22, -0.2, 0.25), (0.0, 0.16, 0.27), (-0.34, 0.14, 0.15), (0.34, 0.12, 0.14), (0.02, -0.42, 0.16))):
        chunk(c + V((x, -0.08, z)), r, coal, k + 3, (1, 0.7, 1), 0.25)
    lamp(c + V((0, -0.6, 0.1)), 12, (1, 0.45, 0.14), 0.4)
    lid = Matrix.Translation(c + V((0.74, -0.02, 0))) @ Matrix.Rotation(-1.02, 4, 'Z') @ Matrix.Translation((0.74, 0, 0))
    for ob in (ball((0, 0, 0), 0.72, b, 6, (1, 0.14, 1)), ring((0, -0.03, 0), 0.7, 0.07, b, n=50)):
        ob.matrix_world = lid @ ob.matrix_basis
    for z in (-0.2, 0.2):
        tube([c + V((0.74, -0.04, z - 0.1)), c + V((0.74, -0.04, z + 0.1))], 0.05, b, 2)
    house = solid('cut', (0.05, 0.024, 0.01), (0.14, 0.07, 0.03), 0.7, 0.5)       # inside the lid, a house
    for a, e in (((-0.28, -0.3), (-0.28, 0.08)), ((0.28, -0.3), (0.28, 0.08)), ((-0.36, 0.02), (0, 0.38)), ((0.36, 0.02), (0, 0.38)), ((-0.28, -0.3), (0.28, -0.3)), ((-0.07, -0.3), (-0.07, -0.04)), ((0.07, -0.3), (0.07, -0.04)), ((-0.07, -0.04), (0.07, -0.04))):
        o = tube([V((a[0], -0.11, a[1])), V((e[0], -0.11, e[1]))], 0.024, house, 2, False)
        o.matrix_world = lid
    pose(0.86, 0, (-0.12, 0, 0.02))


def tidewater_charm():
    hung((0.046, 0.066, 0.07))
    b = brass()
    rope(_neckline(1.28, 0.5), 0.05, cord((0.36, 0.5, 0.5)), 3, 26, 10)
    sea = glass('sea', (0.05, 0.42, 0.47), 0.03, 1.36, 3.4, 0.25, 2.2)
    c = V((0, -0.05, -0.62))
    drop(c, 0.62, sea, 0, 1.95, 0.85)
    shell_ = solid('shell', (0.42, 0.33, 0.27), (0.86, 0.77, 0.66), 0.35, 0, 7, 0.4, coat=0.4)
    for k in range(9):                                                           # a cap of shell
        a = -1.15 + 2.3 * k / 8
        q = V((0, -0.16, 0.42)) + V((math.sin(a) * 0.4, -0.08 * math.cos(a), -math.cos(a) * 0.34 + 0.1))
        tube([V((0, -0.12, 0.74)), (V((0, -0.2, 0.74)) + q) / 2 + V((math.sin(a) * 0.05, -0.14, 0)), q], [0.05, 0.08, 0.075], shell_, 6)
    ring((0, 0.0, 0.76), 0.13, 0.04, b)
    r = random.Random(9)
    air = glass('air', (0.9, 1, 1), 0.02, 0.75, 0.0, 0)
    for k in range(9):
        ball(c + V((r.uniform(-0.3, 0.3), r.uniform(-0.25, 0.05), r.uniform(-0.35, 0.5))), r.uniform(0.02, 0.055), air, 3)
    gold_ = gold()
    f = leaf(c + V((-0.24, -0.02, -0.08)), 0.35, 0.5, 0.13, gold_, 0.2, 0.2)      # something still swims in it
    leaf(c + V((-0.24, -0.02, -0.08)), 2.7, 0.22, 0.08, gold_, 0.2, 0.2)
    leaf(c + V((-0.24, -0.02, -0.08)), 4.1, 0.2, 0.07, gold_, 0.2, 0.2)
    for x, z, rr in ((-0.72, 0.32, 0.1), (0.72, 0.32, 0.1), (-0.95, 0.72, 0.075), (0.95, 0.72, 0.075)):
        ball((x, -0.02, z + 0.12), rr, shell_, 5)
    drop((0.06, -0.1, -1.42), 0.07, sea, 0, 2.2)
    lamp((0.3, 1.4, -0.7), 30, (0.45, 0.95, 0.95), 0.8)


def last_breath():
    hung((0.07, 0.066, 0.056))
    o, g = bone(), gold()
    _chain(_neckline(1.3, 0.62), 0.085, 0.022, g, 30)
    c = V((0, 0, -0.38))
    gl = glass('phial', (0.86, 0.92, 0.95), 0.02, 1.2, 0.12, 0)
    body = [(0.02, -0.72), (0.3, -0.66), (0.44, -0.42), (0.46, 0.0), (0.4, 0.34), (0.2, 0.54), (0.16, 0.72)]
    lathe(body, gl, c, 40)
    w = light('breath', (0.6, 0.8, 0.76), 1.1)
    pts = [c + V((math.sin(t * 0.95) * (0.26 - 0.012 * t), math.cos(t * 0.95) * 0.16, -0.5 + 0.088 * t)) for t in range(13)]
    tube(pts, [0.004, 0.03, 0.05, 0.062, 0.066, 0.062, 0.055, 0.048, 0.04, 0.032, 0.022, 0.012, 0.003], w, 8)
    for k in range(4):                                                           # ribs keep the phial, as they kept the breath
        a = math.pi / 4 + TAU * k / 4
        q = [c + V((math.cos(a) * r, math.sin(a) * r, z)) for r, z in ((0.16, -0.84), (0.42, -0.74), (0.58, -0.35), (0.58, 0.05), (0.46, 0.44), (0.24, 0.68))]
        tube(q, [0.06, 0.055, 0.05, 0.05, 0.055, 0.06], o, 8)
    put(lathe([(0.02, 0), (0.24, 0.02), (0.27, 0.1), (0.19, 0.18), (0.2, 0.24), (0.06, 0.32)], g, (0, 0, 0), 32), c + V((0, 0, 0.66)))
    put(lathe([(0.02, -0.26), (0.09, -0.22), (0.05, -0.14), (0.22, -0.06), (0.25, 0.04), (0.02, 0.06)], g, (0, 0, 0), 32), c + V((0, 0, -0.78)))
    ring(c + V((0, 0, 1.04)), 0.1, 0.034, g)
    wax = solid('wax', (0.24, 0.02, 0.018), (0.5, 0.06, 0.05), 0.35, 0, 4, 0.4)
    ball(c + V((0.02, -0.5, 0.58)), 0.19, wax, 5, (1, 0.3, 1))
    glyph(KNOT, (c.x + 0.02, c.z + 0.58), 0.22, solid('seal', (0.1, 0.008, 0.008), (0.2, 0.02, 0.018), 0.4), 0.09, -0.56)
    strap([c + V((0.05, -0.5, 0.48)), c + V((0.16, -0.56, 0.2)), c + V((0.1, -0.6, -0.15))], 0.1, 0.008, paper(), [V((0, -1, 0)), V((0.5, -1, 0)), V((-0.3, -1, 0))])


# --------------------------------------------------------------------- ring
def _band(R, w, t, mat, tilt, at=(0, 0, 0), n=72, wave=None):
    """A finger ring seen from a little above."""
    vs, f = [], []
    sec = [(0, -0.5), (0.7, -0.42), (1, 0), (0.7, 0.42), (0, 0.5), (-0.25, 0)]
    for i in range(n):
        a = TAU * i / n
        k = wave(a) if wave else (0, 1)
        for r, z in sec:
            q = (R + r * t * k[1])
            vs.append(V((math.cos(a) * q, math.sin(a) * q, z * w * k[1] + k[0])))
    m = len(sec)
    for i in range(n):
        for k in range(m):
            f.append((i * m + k, i * m + (k + 1) % m, ((i + 1) % n) * m + (k + 1) % m, ((i + 1) % n) * m + k))
    ob = mesh(vs, f, mat, True, 'band')
    s = ob.modifiers.new('sub', 'SUBSURF')
    s.render_levels = 1
    ob.location = at
    ob.rotation_euler = tilt
    return ob, lambda a, r=0.0, z=0.0: ob.matrix_basis @ V((math.cos(a) * (R + r), math.sin(a) * (R + r), z))


TILT = (1.3, 0.0, 0.5)
TOP = math.pi / 2


def harvest_ring():
    hung((0.075, 0.063, 0.042), rim=(1.0, 0.85, 0.55))
    g = gold()
    grain = solid('grain', (0.38, 0.22, 0.05), (0.92, 0.66, 0.25), 0.4, 0.75, 9, 0.4)
    ob, P = _band(0.98, 0.34, 0.12, g, TILT, (0, 0, -0.22))
    for sg in (-1, 1):                                                            # two ears that meet at the front
        for k in range(11):
            a = TOP + sg * (0.14 + 0.115 * k)
            for z in (-0.12, 0.12):
                p, q = P(a, 0.17, z * 0.6), P(a - sg * 0.13, 0.27, z * 1.8)
                d = (q - p)
                tube([p, p + d * 0.45, q], [0.03, 0.07, 0.004], grain, 5)
        tube([P(TOP + sg * (0.06 + 0.12 * k), 0.16) for k in range(13)], 0.032, grain, 4)
    ball(P(TOP, 0.2), 0.23, solid('stone', (0.25, 0.06, 0.01), (0.75, 0.28, 0.05), 0.15, 0, 3, 0.2, coat=1), 5, (1, 0.8, 1))
    ring(P(TOP, 0.2), 0.24, 0.045, g, (math.pi / 2, 0, 0))


def duelist_band():
    hung((0.062, 0.064, 0.074))
    s, i = steel(), iron()
    ob, P = _band(0.82, 0.36, 0.13, s, TILT, (0, 0, -0.45))
    for z in (-0.17, 0.17):
        tube([P(TAU * k / 48, 0.12, z) for k in range(48)], 0.024, i, 2, True, True)
    c = P(TOP, 0.16) + V((0, -0.16, 0.12))
    for sg in (-1, 1):                                                            # two blades crossed over it; one is broken
        a = 0.72 * sg
        d = V((math.sin(a), 0, math.cos(a)))
        o = c - d * 0.55 + V((0, -0.05 * (sg + 1), 0))
        if sg < 0:
            sword(o, a, 1.55, 0.1, s, brass(), 0, 0.3)
        else:
            b = blade([(-0.1, 0), (-0.105, 0.95), (-0.02, 0.82), (0.05, 1.02), (0.105, 0.84), (0.1, 0)], 0.032, s)
            put(b, o, a)
            n = V((d.z, 0, -d.x))
            tube([o - n * 0.17, o, o + n * 0.17], [0.022, 0.03, 0.022], brass(), 4)
            tube([o, o - d * 0.3], 0.03, brass())
            for k, (t, x) in enumerate(((1.16, 0.05), (1.34, -0.03), (1.5, 0.09))):
                chunk(o + d * t + n * x, 0.07 - 0.012 * k, s, k, (0.6, 0.3, 1.2))
    ball(c + V((0, -0.12, 0.0)), 0.13, solid('blood', (0.12, 0.004, 0.01), (0.42, 0.02, 0.04), 0.1, 0, 3, 0.1, coat=1), 5)


def convergence():
    hung((0.056, 0.066, 0.064), rim=(0.6, 0.9, 0.9))
    g, s = gold(), solid('pale', (0.24, 0.36, 0.37), (0.66, 0.82, 0.82), 0.25, 0.92, 6, 0.2)
    # Two bands that pass over and under each other all the way round.
    for m, ph in ((g, 0.0), (s, math.pi)):
        pts = []
        N = 96
        ref, P = _band(0.84, 0.02, 0.01, dark(), TILT, (0, 0, -0.4), 24) if ph == 0 else (ref, P)
        for k in range(N):
            a = TAU * k / N
            pts.append(P(a, 0.07 * math.cos(a * 7 + ph), 0.13 * math.sin(a * 7 + ph)))
        tube(pts, 0.088, m, 2, True, True)
    c = P(TOP, 0.2, 0.0) + V((0, -0.04, 0.17))
    opal = solid('opal', (0.1, 0.42, 0.46), (0.86, 0.56, 0.42), 0.12, 0, 2.6, 0.15, coat=1.0, sss=0.3, distortion=2.5)
    ball(c, 0.36, opal, 6, (1, 0.8, 1.15))
    for k, m in enumerate((g, s, g, s)):                                          # four hands, two of each metal
        a = math.pi / 4 + TAU * k / 4
        e = V((math.cos(a), 0, math.sin(a)))
        tube([c + V((0, 0.1, -0.34)) + e * 0.12, c + e * 0.42 + V((0, 0.02, 0)), c + e * 0.36 + V((0, -0.22, 0)), c + e * 0.2 + V((0, -0.31, 0))], [0.075, 0.06, 0.05, 0.02], m, 8)


SCENES = {
    'vigil_hood': (vigil_hood, 1.2), 'iron_brow': (iron_brow, 1.1), 'archivists_eye': (archivists_eye, 1.1),
    'guardian_plate': (guardian_plate, 1.1), 'arcanist_mantle': (arcanist_mantle, 1.15), 'colossus_cage': (colossus_cage, 1.15),
    'quick_wraps': (quick_wraps, 1.1), 'smith_grips': (smith_grips, 1.15), 'harvest_hands': (harvest_hands, 1.1),
    'hunter_boots': (hunter_boots, 1.15), 'root_greaves': (root_greaves, 1.15), 'void_treads': (void_treads, 1.3),
    'ember_locket': (ember_locket, 1.1), 'tidewater_charm': (tidewater_charm, 1.1), 'last_breath': (last_breath, 1.1),
    'harvest_ring': (harvest_ring, 1.1), 'duelist_band': (duelist_band, 1.1), 'convergence': (convergence, 1.1),
}
