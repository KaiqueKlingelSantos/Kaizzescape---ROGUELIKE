"""How each piece leaves its painting: which way it points there, what of the picture is not the piece, and how it is held."""
import math

from mathutils import Matrix, Vector

from sigils import studio
from sigils.craft import brass, cord, rope
from sigils.studio import ball, leaf, light, ring, solid, tube

from . import model
from .forge import V, book, gold, leather, paper
from .weapons import _open_book

BUDGET, HAND_BUDGET = 1500, 1300
# From the butt to the point (m), the grip at 0: `src/data/swingPoses.ts` moves them by these lengths, and a test compares both.
SPAN = {'sword': (-0.25, 1.26), 'dagger': (-0.17, 0.7), 'axe': (-0.66, 0.8), 'spear': (-0.8, 1.28), 'staff': (-0.75, 1.12)}
# Class and the angle the painting hangs it at.
WEAPON = {
    'turnkey_blade': ('sword', 0.72), 'selvage_saber': ('sword', 0.62), 'sanguine_edge': ('sword', 0.72),
    'needle_pair': ('dagger', None), 'moth_knives': ('dagger', None), 'threadcutters': ('dagger', None),
    'woodward_axe': ('axe', 0.72), 'toll_cleaver': ('axe', 0.72), 'last_verdict': ('axe', 0.72),
    'toll_pike': ('spear', 0.72), 'heron_lance': ('spear', 0.72), 'looms_needle': ('spear', 0.72),
    'ashwood_crook': ('staff', 0.42), 'bellwether_staff': ('staff', 0.36), 'void_catalyst': ('staff', 0.42),
}
# One knife of a pair: the angle it lies at, and which of the forms are its own.
KNIFE = {
    'needle_pair': (math.atan2(2.0, 2.3), lambda i, n: i < 6),
    'moth_knives': (-0.5, lambda i, n: i < n // 2),
    'threadcutters': (-0.36, lambda i, n: i < 5),
}
# Matter that belongs to the picture and not to the piece.
SKIP = {'smith_grips': ('spark',), 'void_treads': ('rift',), 'archivists_eye': ('amber',)}
# How tall a worn piece stands in the world (m).
TALL = {'head': 0.46, 'body': 0.62, 'hands': 0.56, 'feet': 0.5, 'neck': 0.52, 'ring': 0.44}
SLOT = {
    'vigil_hood': 'head', 'iron_brow': 'head', 'archivists_eye': 'head', 'guardian_plate': 'body', 'arcanist_mantle': 'body', 'colossus_cage': 'body',
    'quick_wraps': 'hands', 'smith_grips': 'hands', 'harvest_hands': 'hands', 'hunter_boots': 'feet', 'root_greaves': 'feet', 'void_treads': 'feet',
    'ember_locket': 'neck', 'tidewater_charm': 'neck', 'last_breath': 'neck', 'harvest_ring': 'ring', 'duelist_band': 'ring', 'convergence': 'ring',
}


def _short_thread():
    """The thread of the Loom's Needle, cut to what a hand can carry through a fight."""
    d = V((math.sin(0.72), 0, math.cos(0.72)))
    n = V((d.z, 0, -d.x))
    e = d * -0.9
    pts = [e + n * 0.42 - d * 0.5 + V((0, 0.05, 0)), e + n * 0.3 - d * 0.1 + V((0, 0.12, 0)), e + V((0, 0.1, 0)), e - n * 0.12 + V((0, -0.14, 0)), e - n * 0.34 - d * 0.25 + V((0, -0.05, 0)), e - n * 0.24 - d * 0.62]
    tube(pts, [0.008, 0.035, 0.035, 0.035, 0.03, 0.005], light('thread', (0.14, 0.72, 1.0), 3.4), 6)


def _wound_thread():
    """What is left on each half of the Threadcutters: a turn of the last thing they cut."""
    d = V((math.sin(-0.36), 0, math.cos(-0.36)))
    n = V((d.z, 0, -d.x))
    o = V((0, -0.05, -0.12)) + d * 0.02
    pts = [o + n * 0.2 * math.cos(a) + V((0, 0.12 * math.sin(a), 0)) + d * 0.045 * a / 2 for a in [k * 0.7 for k in range(20)]]
    tube(pts, 0.026, light('thread', (0.12, 0.85, 0.8), 3.2), 2)


EXTRA = {'looms_needle': _short_thread}
# Forms too large to be carried: (matter, longest side in the painting).
LONG = {'looms_needle': ('weave', 1.0)}


def _span(g, ang, span, flip):
    """Stood upright, on its own axis, at the length its class swings."""
    model.turn(g, model.GAME @ Matrix.Rotation(-ang, 4, 'Y'))
    p = g['pos']
    lo, hi = p[:, 1].min(), p[:, 1].max()
    k = (span[1] - span[0]) / (hi - lo)
    # The shaft is where most of the lower half is.
    low = p[p[:, 1] < lo + (hi - lo) * 0.42]
    x, z = [float((low[:, i].min() + low[:, i].max()) / 2) if False else float(sorted(low[:, i])[len(low) // 2]) for i in (0, 2)]
    M = Matrix.Scale(k, 4) @ Matrix.Translation((-x, 0, -z))
    M = Matrix.Translation((0, span[0] - lo * k, 0)) @ M
    if flip:
        M = Matrix.Rotation(math.pi, 4, 'Y') @ M
    return model.turn(g, M)


def _stand(g, tall):
    """On the ground, centered, `tall` metres high."""
    model.turn(g, model.GAME)
    lo, hi = g['pos'].min(0), g['pos'].max(0)
    k = tall / float(hi[1] - lo[1])
    return model.turn(g, Matrix.Scale(k, 4) @ Matrix.Translation((-float(lo[0] + hi[0]) / 2, -float(lo[1]), -float(lo[2] + hi[2]) / 2)))


def _ledger():
    """The ledger, open: columns of sums, and the coins of who paid."""
    P = _open_book((0, 0, 0), 1.3, 1.0, leather((0.06, 0.028, 0.015), (0.27, 0.14, 0.07)), paper(), 0.0, 0.3)
    ink, b = solid('ink', (0.01, 0.01, 0.014), (0.03, 0.03, 0.04), 0.3), brass()
    for sg in (-1, 1):
        for k in range(6):
            z = 0.7 - 0.24 * k
            for a, e in ((0.2, 0.52), (0.62, 0.62 + 0.08 * (1 + (k * 7) % 3))):
                tube([P(sg * a, z, 0.02), P(sg * (a + e) / 2, z, 0.02), P(sg * e, z, 0.02)], 0.022, ink, 2, False)
        for z in (-1, 1):
            ball(P(sg * 1.02, z * 1.02, -0.15), 0.12, b, 3, (1, 0.5, 1))
    rope([P(0, -1, 0), P(0.05, -1.25, 0.05), P(-0.02, -1.5, 0.05)], 0.03, cord(), 2, 5, 6)
    for k in range(3):
        ring(P(-0.02 + 0.06 * (k - 1), -1.55 - 0.07 * k, 0.08), 0.13, 0.04, gold(), (0.3 * (k - 1), 0, 0.4 * k))


def _paid():
    """The ledger, shut and strapped."""
    book((0, 0, 0), 1.6, 2.0, 0.42, leather((0.06, 0.028, 0.015), (0.27, 0.14, 0.07)), paper())
    b, band = brass(), solid('band', (0.03, 0.016, 0.01), (0.13, 0.07, 0.04), 0.5)
    for z in (0.5, -0.5):
        tube([(-0.84, -0.18, z), (-0.78, -0.29, z), (0.84, -0.29, z), (0.84, 0.29, z)], 0.07, band, 1, False)
        ball((0.3, -0.33, z), 0.09, b, 3)
    for sx in (-0.74, 0.74):
        for z in (-0.92, 0.92):
            ball((sx, -0.27, z), 0.12, b, 3, (1, 0.5, 1))
    for k in range(3):
        ring((0.86 + 0.05 * k, -0.1, -0.85 - 0.2 * k), 0.14, 0.045, gold(), (0.3 * (k - 1), 0, 0.4 * k))


def _margins():
    """Marginalia, shut: what grows in its margins has come out over the cover."""
    M, _ = book((0, 0, 0), 1.6, 2.0, 0.42, leather((0.02, 0.04, 0.02), (0.09, 0.17, 0.08)), paper())
    green, b = solid('leafy', (0.04, 0.11, 0.025), (0.2, 0.38, 0.1), 0.6, 0, 5, 0.5), brass()
    y = -0.3
    stem = [V((-0.7, y, -0.9)), V((-0.35, y - 0.03, -0.5)), V((-0.55, y - 0.03, 0.0)), V((-0.1, y - 0.05, 0.35)), V((0.35, y - 0.03, 0.75)), V((0.78, y, 0.6))]
    tube(stem, [0.05, 0.06, 0.06, 0.05, 0.04, 0.01], green, 8)
    for q, g in zip(stem[1:] + stem[1:4], (0.4, 2.6, -0.3, 1.6, 0.2, 3.4, 5.4, 4.0)):
        leaf(q + V((0, -0.05, 0)), g, 0.5, 0.16, green, 0.25, 0.3)
    for z in (-0.92, 0.92):
        ball((0.76, -0.26, z), 0.1, b, 3, (1, 0.5, 1))


def _storm():
    """The Storm Codex, shut: gold at its corners, and the storm shows through the cracks of the cover."""
    book((0, 0, 0), 1.6, 2.0, 0.42, solid('cover', (0.02, 0.026, 0.045), (0.085, 0.105, 0.16), 0.45, 0, 5, 0.6), paper())
    b, bolt = gold(), light('bolt', (1.0, 0.8, 0.26), 6.5)
    for sx in (-0.74, 0.74):
        for z in (-0.92, 0.92):
            ball((sx, -0.27, z), 0.13, b, 3, (1, 0.5, 1))
    ring((0, -0.28, 0), 0.52, 0.05, b, n=28)
    tube([(0.14, -0.31, 0.4), (-0.13, -0.31, 0.04), (0.12, -0.31, 0.0), (-0.14, -0.31, -0.42)], [0.03, 0.06, 0.05, 0.005], bolt, 1, False)


# Books: the tilt of the painting, taken back; what stands over the page; and how it is when shut.
BOOK = {'copyist_ledger': (0.0, (), _paid), 'marginalia': (-0.42, (), _margins), 'storm_codex': (-0.75, ('cloud', 'bolt'), _storm)}
OPEN_TALL = SHUT_TALL = 0.5


def _held(k, parts):
    """A book lying open: its spine along +y from the origin, the writing to +z, and any weather over the writing."""
    tilt, over, _ = BOOK[k]
    if k == 'copyist_ledger':
        studio.reset(7)
        _ledger()
        parts = model.forms()
    name = lambda p: p[0].name.split('.')[0]  # noqa: E731
    page = [p for p in parts if name(p) not in over]
    sky = [p for p in parts if name(p) in over]
    mid = V((0, 0, -0.62 if k == 'storm_codex' else -0.12 if k == 'marginalia' else 0))
    g = Matrix.Rotation(-tilt, 4, 'X') @ Matrix.Translation(-mid)
    for _, me, _M in page:
        me.transform(g)
    s = Matrix.Translation((0, -0.62, 0.1)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Scale(0.62, 4) @ Matrix.Translation((0, 0, 0.55))
    for _, me, _M in sky:
        me.transform(s @ Matrix.Translation(-mid) @ Matrix.Translation((0, 0, -1.2)))
    out = model.build([(m, me, (s if (m, me, M) in sky else g) @ M) for m, me, M in page + sky], HAND_BUDGET)
    model.turn(out, model.GAME)
    # The page's own height gives the size: ribbons and coins hang below it.
    half = 0.62 if k == 'storm_codex' else 0.98 if k == 'marginalia' else 1.0
    return model.turn(out, Matrix.Scale(OPEN_TALL / (2 * half), 4) @ Matrix.Translation((0, half, 0)))


def models(k, scene):
    """The models of one piece: as it lies in the world, and for a pair or a book also as it is held."""
    studio.reset(7)
    scene()
    if k in EXTRA:
        EXTRA[k]()
    parts = model.forms(SKIP.get(k, ()))
    if k in LONG:
        matter, most = LONG[k]
        parts = [p for p in parts if not (p[0].name.split('.')[0] == matter and max(model._size(p[1])) > most)]
    if k in WEAPON and WEAPON[k][1] is not None:
        kind, ang = WEAPON[k]
        yield k, _span(model.build(parts, BUDGET), ang, SPAN[kind], kind == 'axe')
        return
    if k in KNIFE:
        ang, own = KNIFE[k]
        one = [(m, me.copy(), M) for i, (m, me, M) in enumerate(parts) if own(i, len(parts))]
        yield k, _stand(model.build(parts, BUDGET), 0.86)
        if k == 'threadcutters':
            _wound_thread()
            one.append(model.forms()[-1])
        yield f'{k}/hand', _span(model.build(one, HAND_BUDGET // 2), ang, SPAN['dagger'], False)
        return
    if k in BOOK:
        world = [(m, me.copy(), M) for m, me, M in parts]
        yield k, _stand(model.build(world, BUDGET), 0.56)
        yield f'{k}/hand', _held(k, parts)
        studio.reset(7)
        BOOK[k][2]()
        yield f'{k}/shut', _stand(model.build(model.forms(), HAND_BUDGET // 2), SHUT_TALL)
        return
    yield k, _stand(model.build(parts, BUDGET), TALL[SLOT[k]])
