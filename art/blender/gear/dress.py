"""What a hero wears, sculpted and painted the way the heroes are (`kzs/part.py`, `kzs/figure.py`), cut to each body.

A piece never asks "which hero?": it asks the body. `Round` is the body seen as a smooth radius round a line (trunk, forearm, shin, head);
plate, cloth and leather are surfaces a few millimetres outside of it, so the same cut fits a jailer and a child. Heads, hands and feet come
from the hero's own measures. A piece also names the triangles of the hero it covers: those are not drawn, so nothing comes through.

Metres, z up, facing -y, left is +x. Paint gives, over what a hero has, `trim` (the metal that tells the rarity) and `glow`.
"""
from __future__ import annotations

import importlib
import math
import os

import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

from kzs import clay as C
from kzs import figure as G
from kzs import part as S
from kzs import rig, weights
from kzs.part import mix, noise, rgb, rough_noise, step

from .body import Body

TAU = 2 * math.pi
HEAD = {'head', 'veil', 'lenses', 'cowl_tail_01', 'cowl_tail_02', 'cowl_tail_03'}
TORSO = {'neck', 'chest', 'spine', 'hips', 'clavicle_L', 'clavicle_R'}
SKIRTS = {'skirt_F', 'skirt_L', 'skirt_R', 'skirt_B', 'coat_tail_L', 'coat_tail_R', 'robe_L', 'robe_R', 'thigh_L', 'thigh_R'}
ARMS = {'upperarm_L', 'upperarm_R'}
PLATES = {'guardian_plate', 'colossus_cage'}         # stiff at the shoulder; a mantle lifts with the arm
SLEEVE = 0.12                                       # share of the upper arm that a plate over the shoulder may hide
# Heroes with something loose over the shoulders (a short cape, a shawl, the skirt of a veil) or, like petals, round the waist. It is
# neither what armour is made to the measure of nor worn over it: it is taken off.
LOOSE = {'orin', 'sefa', 'ilune'}
GREY = rgb(0xaeb2ba)                       # the metal that takes the rarity's color: its light is TRIM_LIGHT, in the game too
TRIM_LIGHT = 0.44


# ------------------------------------------------------------------ the body as a radius
class Round:
    """How far the body reaches round the line from `a` to `e`, for places `ts` along it (0 at `a`, 1 at `e`; may go past both). Angle 0
    looks along `ref`, and turns from there to the side of `d x ref`. What sticks out alone (a pouch, a tassel) is passed under."""

    def __init__(self, b, a, e, ref, bones, ts, wide=1.32, n=40, far=0.6, least=0.0, soft=2, off=frozenset()):
        self.a, self.e = np.asarray(a, float), np.asarray(e, float)
        self.L = float(np.linalg.norm(self.e - self.a))
        self.d = (self.e - self.a) / self.L
        ref = np.asarray(ref, float)
        self.x = ref - self.d * (ref @ self.d)
        self.x /= np.linalg.norm(self.x)
        self.y = np.cross(self.d, self.x)
        self.ts, self.n = np.asarray(ts, float), n
        tree = b.tree(bones, off=off)
        R = np.full((len(self.ts), n), np.nan)
        for i, t in enumerate(self.ts):
            o = V((self.a + self.d * self.L * t) * 10)
            for k in range(n):
                q = TAU * k / n
                r = b.out(o, V(self.x * math.cos(q) + self.y * math.sin(q)), tree, far * 10)
                if r is not None:
                    R[i, k] = r / 10
        mid = np.array([np.nanmedian(r) if np.isfinite(r).sum() * 4 >= n else np.nan for r in R])      # a rod on its own is no body
        ok = np.isfinite(mid)
        mid = np.interp(self.ts, self.ts[ok], mid[ok])
        R = np.where(np.isfinite(R), R, mid[:, None])
        R = np.clip(R, least, mid[:, None] * wide)
        for _ in range(soft):                                                  # its upper hull, then smoothed
            up = np.pad(R, ((1, 1), (0, 0)), 'edge')
            R = np.maximum(R, np.maximum((np.roll(R, 1, 1) + np.roll(R, -1, 1)) / 2, (up[:-2] + up[2:]) / 2))
        for _ in range(soft):
            up = np.pad(R, ((1, 1), (0, 0)), 'edge')
            R = R * 0.5 + (np.roll(R, 1, 1) + np.roll(R, -1, 1) + up[:-2] + up[2:]) * 0.125
        self.R = R

    def r(self, q, t):
        q = (np.asarray(q, float) / TAU % 1.0) * self.n
        k = q.astype(int) % self.n
        f = q - np.floor(q)
        x = np.interp(t, self.ts, np.arange(len(self.ts)))
        i = np.minimum(x.astype(int), len(self.ts) - 2)
        g = x - i
        k2 = (k + 1) % self.n
        R = self.R
        return (R[i, k] * (1 - f) + R[i, k2] * f) * (1 - g) + (R[i + 1, k] * (1 - f) + R[i + 1, k2] * f) * g

    def way(self, q):
        q = np.asarray(q, float)
        return np.multiply.outer(np.cos(q), self.x) + np.multiply.outer(np.sin(q), self.y)

    def at(self, q, t, h=0.0):
        """Points `h` metres off the body."""
        q, t = np.atleast_1d(np.asarray(q, float)), np.atleast_1d(np.asarray(t, float))
        q, t = np.broadcast_arrays(q, t)
        return self.a + np.multiply.outer(t * self.L, self.d) + self.way(q) * (self.r(q, t) + h)[:, None]

    def t(self, z):
        """The place along an upright line at the height `z`."""
        return (np.asarray(z, float) - self.a[2]) / (self.e[2] - self.a[2])


class Fit:
    """One hero, ready to be dressed."""

    def __init__(self, hero, folder):
        self.hero = hero
        self.b = Body(os.path.join(folder, f'{hero}.glb'))
        self.J = rig.joints(importlib.import_module('heroes.' + hero).PROPORTIONS)
        self.segs = rig.segments(rig.bone_specs(self.J))
        m = importlib.import_module('heroes.sculpt.' + hero)
        self.U, self.head = m.HU, np.asarray(m.HEAD_AT, float)
        j = self.j
        z0, z1 = j('hip_L')[2] - 0.16, j('neck')[2] + 0.09
        up = (0, 0, 1.0)
        neck = {'head', 'veil'} if hero == 'ilune' else set()                  # that neck is the veil's
        self.trunk = Round(self.b, (0, 0.0, z0), (0, 0.0, z1), (0, -1, 0), TORSO | SKIRTS | neck, np.linspace(0, 1, 34), least=0.05, off=self.loose())
        # The same with all that trails behind it, for what hangs over everything.
        self.drape = Round(self.b, (0, 0.0, z0), (0, 0.0, z1), (0, -1, 0), TORSO | SKIRTS | {'train_01'}, np.linspace(0, 1, 34), wide=2.2, least=0.05, off=self.loose())
        # The shoulders with the arms, for what lies over both.
        s = j('shoulder_L')[2]
        self.yoke = Round(self.b, (0, 0.0, s - 0.16), (0, 0.0, z1), (0, -1, 0), TORSO | ARMS | neck, np.linspace(0, 1, 20), wide=2.4, least=0.05, soft=3, off=self.loose())
        self.up = up
        self._arm, self._shin = {}, {}
        foot = [i for i, d in enumerate(self.b.dom) if d in ('foot_L', 'toe_L')]
        P = self.b.P[foot] / 10
        self.foot = float(np.clip(-P[:, 1].min() / 0.216, 0.80, 1.25)) * 1.04
        self.broad = float(np.clip(np.percentile(np.abs(P[:, 0] - j('ankle_L')[0]), 97) / 0.049 / self.foot, 0.84, 1.12))
        self.hand = float(self.J.p.palm / 0.10) * 1.04

    def j(self, k):
        return np.array(self.J[k], float)

    def pieces(self):
        """The body's separate surfaces, each as its triangles."""
        if not hasattr(self, '_pieces'):
            key, up, ids = {}, [], []

            def find(a):
                while up[a] != a:
                    up[a] = a = up[up[a]]
                return a
            for p in self.b.P:
                k = tuple(np.round(p, 3))
                if k not in key:
                    key[k] = len(up)
                    up.append(len(up))
                ids.append(key[k])
            for t in self.b.T:
                for a in t[1:]:
                    up[find(ids[a])] = find(ids[t[0]])
            out = {}
            for i, t in enumerate(self.b.T):
                out.setdefault(find(ids[t[0]]), []).append(i)
            self._pieces = list(out.values())
        return self._pieces

    def loose(self, waist=True):
        """What the hero takes off for armour (LOOSE); without `waist`, only what lies on the shoulders."""
        if not hasattr(self, '_loose'):
            top, mid = set(), set()
            for ids in self.pieces() if self.hero in LOOSE else ():
                dom, P = {self.b.tri_dom[i] for i in ids}, self.b.P[np.unique(self.b.T[ids])] / 10
                if ARMS | {'chest'} <= dom and P[:, 2].min() > self.j('spine')[2] - 0.02:
                    top |= {i for i in ids if self.b.tri_dom[i] not in HEAD or self.b.P[self.b.T[i], 2].min() / 10 < self.j('neck')[2] - 0.004}
                elif dom == {'spine'} and np.hypot(P[:, 0], P[:, 1]).max() > 0.2:
                    mid |= set(ids)
            self._loose = frozenset(top), frozenset(top | mid)
        return self._loose[int(waist)]

    def whole(self, hide):
        """`hide`, and the rest of every small thing of the trunk (a brooch, a plait, a lock on its chain) that is mostly in it."""
        out = set(hide)
        for ids in self.pieces():
            if len(ids) < 1000 and {self.b.tri_dom[i] for i in ids} <= TORSO and sum(i in out for i in ids) > 0.45 * len(ids):
                out |= set(ids)
        return out

    def sleeved(self, hide):
        """`hide`, but for the arms below the joint: a raised arm comes out from under its plate, and has to be whole there."""
        out, gone = set(hide), self.loose()
        for s in 'LR':
            a, b = self.j('shoulder_' + s), self.j('elbow_' + s)
            d = (b - a) / ((b - a) @ (b - a))
            out -= self.tris({'upperarm_' + s}, lambda m: (np.array(m) - a) @ d > SLEEVE) - gone
        return out

    def follow(self, bones, spread=0.014):
        """Weights of the skin underneath, evened over a small patch."""
        tree = self.b.tree(bones, off=self.loose())

        def rule(v):
            acc = {}
            for o in ((0, 0, 0), (spread, 0, 0), (-spread, 0, 0), (0, 0, spread), (0, 0, -spread)):
                for n, w in self.b.skin_at(V((v[0] + o[0], v[1] + o[1], v[2] + o[2])) * 10, tree).items():
                    acc[n] = acc.get(n, 0) + w / 5
            return list(acc.items())
        return rule

    def _sides(self, a, e, ref, bones, ts, **kw):
        """A limb as wide as the wider of the two: heroes are not the same on both sides, and a pair of gloves is."""
        M = np.array([-1.0, 1.0, 1.0])
        L = Round(self.b, a, e, ref, {f'{b}_L' for b in bones}, ts, **kw)
        other_ = Round(self.b, np.asarray(a) * M, np.asarray(e) * M, np.asarray(ref, float) * M, {f'{b}_R' for b in bones}, ts, **kw)
        L.R = np.maximum(L.R, np.roll(other_.R[:, ::-1], 1, 1))                # mirrored, the angle runs the other way
        return L

    def forearm(self):
        """The left forearm, from the elbow to a little past the wrist; angle 0 is the back of the hand."""
        if 'L' not in self._arm:
            n = -np.array(self.J.palm_normal)
            R = self._arm['L'] = self._sides(self.j('elbow_L'), self.j('wrist_L'), n, ('forearm', 'hand'), np.linspace(-0.1, 1.05, 16), wide=1.25, n=28, far=0.25, least=0.026)
            R.R = np.minimum(R.R, 1.5 * float(np.median(R.R[(R.ts > 0.7) & (R.ts < 1.0)])))    # a wide sleeve falls over a glove, not into it
        return self._arm['L']

    def shin(self):
        """The left shin, from the ankle up to the knee; angle 0 is the front."""
        if 'L' not in self._shin:
            self._shin['L'] = self._sides(self.j('ankle_L') + [0, 0.006, 0], self.j('knee_L'), (0, -1.0, 0), ('shin', 'foot'), np.linspace(-0.05, 1.05, 18), wide=1.25, n=28, far=0.25, least=0.040)
        return self._shin['L']

    # -------------------------------------------------------------- what is covered
    def tree_of(self, parts):
        vs, fs = [], []
        for p in parts:
            m = p.lods[0]
            k = len(vs)
            vs += [V(x) * 10 for x in m.v]
            fs += [tuple(k + int(i) for i in q) for q in m.f]
        return BVHTree.FromPolygons(vs, fs)

    def tris(self, bones, test=lambda m: True):
        return {i for i, t in enumerate(self.b.T) if self.b.tri_dom[i] in bones and test(sum((self.b.v[a] for a in t), V((0, 0, 0))) / 30)}

    def under(self, parts, bones, deep=0.10, test=lambda m: True):
        """Triangles of the hero with the piece over every corner and the middle."""
        own, b = self.tree_of(parts), self.b
        N = np.zeros_like(b.P, dtype=float)
        P = b.P.astype(float)
        n = np.cross(P[b.T[:, 1]] - P[b.T[:, 0]], P[b.T[:, 2]] - P[b.T[:, 0]])
        for c in range(3):
            np.add.at(N, b.T[:, c], n)
        hit = lambda p, d: d.length > 1e-9 and own.ray_cast(p - d.normalized() * 0.03, d.normalized(), deep * 10)[0] is not None
        seen, out = {}, set()
        for i, t in enumerate(b.T):
            if b.tri_dom[i] not in bones:
                continue
            m = sum((b.v[a] for a in t), V((0, 0, 0))) / 3
            if not test(m / 10):
                continue
            for a in t:
                if a not in seen:
                    seen[a] = hit(b.v[a], V(N[a]))
            if all(seen[a] for a in t) and hit(m, V(n[i])):
                out.add(i)
        return out

    def past(self, parts, bones, centre, near=9.0, test=lambda m: True):
        """Triangles of the hero up to `near` metres outside of the piece, seen from `centre`: what would come through it. A bare arm
        goes only where all of it is past the piece: cut at its first corner, it would end in the air beside the plate."""
        own, c, out = self.tree_of(parts), V(centre) * 10, set()
        for i, t in enumerate(self.b.T):
            if self.b.tri_dom[i] not in bones:
                continue
            m = sum((self.b.v[a] for a in t), V((0, 0, 0))) / 3
            if test(m / 10):
                beyond = (own.ray_cast(p, (c - p).normalized(), min((c - p).length, near * 10))[0] is not None
                          for p in ((m, *(self.b.v[a] for a in t)) if near < 1 else (m,)))
                if (all if self.b.tri_dom[i] in ARMS else any)(beyond):
                    out.add(i)
        return out

    def through(self, parts, near=0.06, bones=None):
        """What of the hero's own clothes and plates stands through a garment of the trunk or the shoulders."""
        bones = bones or (TORSO | ARMS)
        out = set()
        for s in 'LR':
            c = self.j('shoulder_' + s) * [0.80, 1, 1] - [0, 0, 0.03]
            k = 1 if c[0] > 0 else -1
            out |= self.past(parts, bones, c, near, lambda m: m[0] * k > abs(c[0]) * 0.55 and m[2] > c[2] - 0.10)
        low, waist = self.j('pelvis')[2] - (0.20 if bones & SKIRTS else 0.05), self.j('spine')[2]
        for z in np.linspace(low, self.j('neck')[2], 9):
            out |= self.past(parts, bones, (0, self.j('spine')[1], z), near, lambda m: abs(m[2] - z) < 0.05 and abs(m[0]) < abs(self.j('shoulder_L')[0]) * (0.9 if z > waist else 1.6))
        return out


# ------------------------------------------------------------------ making
def ring(name, R, span, height, grid, paint, W, size=None, ease=1.0, **kw):
    """A garment all round `R`: `span(u)` gives where it starts and ends along the line, `height(u, v, fine)` how far off the body it is.
    u runs from the back (angle pi) round."""
    def surf(u, v, fine):
        q = math.pi + TAU * u
        a, z = span(u)
        return R.at(q, a + (z - a) * np.clip(v, 0, 1) ** ease, height(u, v, fine))
    P = surf(np.linspace(0, 1, 60), np.full(60, 0.5), False)
    A = surf(np.linspace(0, 1, 60), np.linspace(0, 1, 60) * 0, False)
    B = surf(np.linspace(0, 1, 60), np.ones(60), False)
    size = size or (float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum()), float(np.linalg.norm(A - B, axis=1).mean()))
    for out in (1.0, -1.0):
        surf.out = out
        try:
            return S.sheet(name, surf, (grid, None), size, paint, W, closed=True, **kw)
        except ValueError:
            if out < 0:
                raise


def panel(name, surf, grid, size, paint, W, side, **kw):
    """An open surface whose face looks along `side(points)`."""
    G.seen_from(surf, side)
    return S.sheet(name, surf, (grid, None), size, paint, W, **kw)


def rod(name, path, radii, grid, paint, W, height=None, hint=(0, -1, 0), **kw):
    path = [np.asarray(p, float) for p in path]
    L = float(np.linalg.norm(np.diff(np.array(path), axis=0), axis=1).sum())
    r = float(np.mean([np.mean(x) for x in radii]))
    return G.tube_part(name, path, radii, (grid, None), (TAU * r, L), paint, W, height, hint, **kw)


def lump(name, fld, lo, hi, step_, paint, W, budget, **kw):
    kw.setdefault('smart', 62)
    return S.clay_part(name, fld, lo, hi, step_, paint, W, (budget, 0), **kw)


def both(parts):
    """The left side and its mirror."""
    return [q for p in parts for q in (p, other(p))]


def other(p):
    """The same part on the hero's right."""
    W = p.weights
    if callable(W):
        side = lambda b: b[:-2] + '_R' if b.endswith('_L') else b[:-2] + '_L' if b.endswith('_R') else b
        return S.mirrored(p, weights=lambda v: [(side(b), w) for b, w in W((-v[0], v[1], v[2]))])
    return S.mirrored(p)


def rare(part):
    """A stone or an inlay that only the rare have."""
    part.rank = True
    return part


# ------------------------------------------------------------------ paint
def coat(P, c, r, m=0.0, trim=None, h=0.0, seed=0, glow=0.0, **more):
    """One coat of paint; where `trim` is 1 lies the metal that tells the rarity."""
    n = len(P)
    r, m, glow = (np.broadcast_to(np.asarray(x, float), (n,)) for x in (r, m, glow))
    if trim is None:
        return dict(col=c, rough=r, metal=m, glow=glow, trim=np.zeros(n), **more)
    t = np.clip(np.broadcast_to(np.asarray(trim, float), (n,)), 0, 1)
    tc, tr = G.metal(P, np.clip(h, -0.5, 0.5), 1.1, seed + 40, GREY, GREY * 0.42)
    return dict(col=mix(c, tc, t), rough=r * (1 - t) + tr * 0.85 * t, metal=m * (1 - t) + 0.92 * t, glow=glow, trim=t, **more)


def steel(P, h, seed, base, dark=None, rust=0.0):
    c, r = G.metal(P, np.clip(h, -0.5, 0.5), 1.2, seed, base, np.asarray(base) * 0.30 if dark is None else dark, rust)
    return c * (1 + 0.10 * noise(P, 95, seed + 7))[:, None], r


def hammered(P, k=0.0010, scale=70, seed=5):
    return k * noise(P, scale, seed) + k * 0.5 * noise(P, scale * 2.3, seed + 1)


def rivets(s, t, at, r):
    """A row of domes on a sheet (metres): height 0..1."""
    out = np.zeros(len(s))
    for a, b in at:
        q = np.hypot(s - a, t - b) / r
        out = np.maximum(out, np.sqrt(np.clip(1 - q * q, 0, 1)))
    return out


def line(x, w):
    """1 on x = 0, gone at `w`."""
    return step(w, w * 0.4, np.abs(x))


def wrap(q):
    """An angle to -pi..pi."""
    return (np.asarray(q) + math.pi) % TAU - math.pi


# ------------------------------------------------------------------ head
def at_head(f):
    return dict(scale=f.U, at=f.head)


HOOD, HOOD_DARK, HOOD_IN = rgb(0x5f7596), rgb(0x2c3950), rgb(0x232c3d)
CORD = rgb(0xb9ad92)


def vigil_hood(f):
    """Grey-blue felt with a peak that falls back, a corded edge that a thread of metal runs along, and a short cape over the shoulders."""
    def body(P):
        a = C.ball(P, (0, 1.4, 13.4), (8.7, 10.7, 11.0))
        a = C.melt(a, C.ball(P, (0, 8.5, 21.5), (3.0, 5.0, 3.4)), 5.0)
        a = C.melt(a, C.limb(P, (0, 2.0, 8), (0, 2.6, -4.5), 8.3, 9.3), 4.0)
        # Cloth: it falls in long folds from the crown and gathers behind the neck.
        ang = np.arctan2(P[:, 0], P[:, 1] - 1)
        k = step(15, 3, P[:, 2]) * step(-0.2, 0.6, np.cos(ang) + 0.6)
        return a + 0.30 * k * np.sin(ang * 9 + 0.12 * P[:, 2]) + 0.10 * noise(P, 0.45, 3)

    def cut(P):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        top, low = 20.6, -1.8
        t = np.clip((z - low) / (top - low), 0, 1)
        w = 6.3 * np.clip(np.sin(np.pi * t ** 0.80), 0, 1) ** 0.62
        d = np.maximum((x - w) * 0.9, np.maximum(z - top, low - z))
        return np.maximum(d, y + 1.0)

    def fld(P):
        a, o = body(P), cut(P)
        s = np.maximum(np.maximum(a, -(a + 0.75)), -o)
        edge = np.maximum(np.maximum(a - 0.42 + 0.10 * np.cos(P[:, 2] * 4.4), -(a + 0.95)), np.maximum(o - 0.95, -o))
        return np.minimum(s, edge)

    def paint(Q, N, b):
        h = np.clip(b * 0.25, -0.4, 0.4)
        o, a = cut(Q), body(Q)
        W = Q * f.U
        c = S.cloth(HOOD, W, h, wear=0.5, dirt=0.6, seed=11)
        c = mix(c, HOOD_IN, step(-0.35, -0.6, a))
        cord = step(1.0, 0.86, o) * (a > -0.9)
        c = mix(c, CORD * (0.75 + 0.25 * np.sin(Q[:, 2] * 4.4 + Q[:, 0] * 2))[:, None], cord)
        seam = line(o - 1.75, 0.16) * (((Q[:, 2] * 1.3) % 1) < 0.6) * (a > -0.3)
        return coat(W, mix(c, CORD, seam * 0.8), 0.93, 0.0, trim=line(o - 1.28, 0.24) * (a > -0.3), h=h, seed=12, relief=lambda X: 0.05 * noise(X, 2.2, 13) + 0.012 * noise(X, 6, 14))
    dense = lambda P: np.clip(1.2 - np.abs(cut(P)) * 0.35, 0, 1)
    hood = lump('hood', fld, (-11, -12.5, -4.6), (11, 16, 26.5), 0.36, paint, lambda v: _nape(f, v), 640, keep_if=lambda m: (body(m.astype(np.float32)) > -0.40) | (cut(m.astype(np.float32)) < 3.2), dense=dense, **at_head(f))
    cape = _cape(f, HOOD, 20)
    n = f.yoke
    c0 = n.at(0.0, n.t(f.j('neck')[2] - 0.012), 0.016)[0]
    clasp = disc('clasp', c0, (0, -1, 0.35), 0.019, 0.008, 'chest', 44, 21, trim=True)
    keep = lambda m: m[2] > f.head[2] - 2.0 * f.U
    parts = [hood, cape]
    def outside(m):
        q = ((np.array(m, float) - f.head) / f.U)[None].astype(np.float32)
        d, o = float(body(q)[0]), float(cut(q)[0])
        return keep(m) and (d > -0.15 or (d > -1.6 and o > 1.0)) and not (o < -0.5 and q[0, 1] < 0)
    return parts + [clasp], f.tris(HEAD, outside) | f.under(parts, HEAD | TORSO | ARMS, 0.12) | f.through(parts[1:]) | f.loose(False) | f.tris({x for x in HEAD if x.startswith('cowl')})


def _nape(f, v):
    """With the skull, and at the foot of the neck a little with the chest."""
    z = (v[2] - f.head[2]) / f.U
    t = min(1.0, max(0.0, (z + 5) / 7))
    return [('head', t), ('neck', (1 - t) * 0.6), ('chest', (1 - t) * 0.4)]


def _cape(f, color, seed, edge=None, low=0.085, lift=0.016, border=0.012):
    """A short cape over the shoulders, all round."""
    R = f.yoke
    z1, z0 = f.j('neck')[2] + 0.052, f.j('shoulder_L')[2] - low
    F = S.Folds()
    for i in range(11):
        F.add([(0.13 + i * 0.128, 0.05), (0.13 + i * 0.128 + 0.010 * math.sin(i * 2.1), 0.13), (0.13 + i * 0.128 + 0.016 * math.sin(i * 3.3), 0.25)], 0.020, 0.007 + 0.003 * math.sin(i * 1.7), 1.0, (0.6, 0.0))
    size = (1.45, 0.24)

    def height(u, v, fine):
        return lift + 0.006 * v + F(u * size[0], v * size[1], wrap=size[0]) * step(0, 0.3, v) + (0.0004 * noise(np.stack([u * 90, v * 22, u * 0], 1), 1.0, seed) if fine else 0) + 0.002 * step(0.955, 0.975, v)

    def paint(u, v, P, n, h):
        c = S.cloth(color, P, h, wear=0.5, dirt=0.6, seed=seed)
        s, t = u * size[0], (1 - v) * size[1]
        c = mix(c, CORD if edge is None else edge, line(t - 0.020, 0.0022) * ((s / 0.013 % 1) < 0.6) * 0.8)
        return coat(P, c, 0.93, trim=step(border, border * 0.75, t), h=h, seed=seed)
    top = lambda u: (np.broadcast_to(R.t(z1), u.shape), R.t(z0 - 0.020 * np.cos(TAU * u * 2) ** 2))
    return ring('cape', R, top, height, (30, 6), paint, f.follow(TORSO | ARMS, 0.03), size=size, ease=1.35, density=0.8)


def disc(name, c, face, r, th, W, budget, seed, trim=False, base=rgb(0xa98543), more=None):
    """A round clasp: a dome with a rolled edge."""
    F = G.frame(face, (1, 0, 0))
    c = np.asarray(c, float)

    def fld(P):
        q = C.turned(P, c, F)
        s = C.ball(q, (0, 0, -r * 0.9), (r * 1.25, r * 1.25, r * 0.9 + th))
        s = np.maximum(s, np.maximum(np.hypot(q[:, 0], q[:, 1]) - r, -q[:, 2] - th * 0.6))
        s = C.melt(s, C.hoop(q, r * 0.92, th * 0.42), 0.0012)
        return more(s, q) if more else s

    def paint(Q, N, b):
        h = np.clip(b * 0.004, -0.4, 0.4)
        col, ro = G.metal(Q, h, 1.2, seed, base, base * 0.35)
        return coat(Q, col, ro, 0.9, trim=1.0 if trim else None, h=h, seed=seed)
    e = r * 1.3 + th
    return lump(name, fld, c - e, c + e, r / 11, paint, W, budget, density=1.2)


IRON, IRON_DARK = rgb(0x969ba4), rgb(0x33363d)


def iron_brow(f):
    """A jailer's half-round helm and visor: a riveted band, a keel over the crown, two slits filed wider by hand, holes to breathe."""
    def wall(P):
        z = np.clip(P[:, 2], -2, 14.6)
        t = (z + 2) / 16.6
        a, b = 7.75 + 1.05 * t ** 0.8, 9.9 + 0.95 * t ** 0.8
        k = np.sqrt((P[:, 0] / a) ** 2 + ((P[:, 1] - 0.9) / b) ** 2)
        d = (k - 1) * np.minimum(a, b)
        return d - 0.55 * np.exp(-(P[:, 0] / 1.7) ** 2) * step(0, -5, P[:, 1])     # the visor comes to an edge down the middle

    def body(P):
        dome = np.where(P[:, 2] > 14.6, C.ball(P, (0, 0.9, 14.6), (8.8, 10.85, 9.7)), 9.0)
        return np.where(P[:, 2] > 14.6, dome, wall(P))

    def slit(P):
        x, z = np.abs(P[:, 0]), P[:, 2]
        zz = z - 11.35 - 0.10 * (x - 3.4) - 0.16 * np.sin(P[:, 0] * 2.7) - 0.10 * np.sin(P[:, 0] * 6.1)
        return np.maximum(np.maximum(np.abs(x - 3.55) - 2.45 - 0.12 * np.sin(z * 5), np.abs(zz) - 1.12), P[:, 1] + 2)

    def fld(P):
        x, y, z = P.T
        a = body(P)
        s = np.maximum(np.maximum(a, -(a + 0.55)), -1.6 - z + 0.05 * y)
        s = np.maximum(s, -slit(P))
        band = np.maximum(np.maximum(a - 0.42, -(a + 0.3)), np.abs(z - 14.35 + 0.0 * y) - 0.95)
        keel = np.maximum(np.maximum(a - 0.75, -(a + 0.3)), np.maximum(np.abs(x) - 0.78, 14.0 - z))
        nose = np.maximum(np.maximum(a - 0.42, -(a + 0.3)), np.maximum(np.abs(x) - 0.72 - 0.02 * (14 - z), np.maximum(z - 14, 8.0 - z)))
        hem = np.maximum(np.maximum(a - 0.40, -(a + 0.5)), np.abs(z + 1.0 - 0.05 * y) - 0.5)
        s = np.minimum(np.minimum(s, C.melt(band, keel, 0.25)), np.minimum(nose, hem))
        ang = np.arctan2(x, -(y - 0.9))
        for k in range(12):                                                  # rivets round the band
            q = math.pi / 12 + k * TAU / 12
            p = (math.sin(q) * 9.12, 0.9 - math.cos(q) * 11.15, 14.35)
            s = np.minimum(s, C.ball(P, p, 0.46))
        for sx in (-1, 1):                                                   # the hinges of the visor
            s = np.minimum(s, C.ball(P, (sx * 9.0, 0.4, 13.2), (0.7, 1.25, 1.25)))
        return s

    def holes(Q):
        x, z = np.abs(Q[:, 0]), Q[:, 2]
        d = np.full(len(Q), 9.0)
        for cx, n, z0 in ((2.0, 4, 6.6), (3.5, 4, 6.9), (5.0, 3, 6.4)):
            for i in range(n):
                d = np.minimum(d, np.hypot(x - cx, z - z0 + i * 1.45))
        return step(0.42, 0.30, d) * (Q[:, 1] < -1)

    def paint(Q, N, b):
        h = np.clip(b * 0.22, -0.5, 0.5)
        W = Q * f.U
        x, y, z = Q.T
        a = body(Q)
        c, r = steel(W, h, 31, IRON, IRON_DARK, 0.45)
        top = step(14.2, 15.2, z)
        c = c * (1 + 0.16 * top)[:, None]
        for x0, z0, k in ((4.6, 18.5, 0.8), (-3.6, 5.6, -1.1), (5.6, 4.0, 0.5), (-5.8, 17.0, -0.6)):   # blows it took
            c = mix(c, IRON * 1.7, line((z - z0) - (x - x0) * k, 0.10) * step(1.6, 1.1, np.abs(x - x0)) * (y < 0) * 0.8)
        o = holes(Q)
        c = mix(c, np.full(3, 0.006), np.maximum(o, step(-0.2, -0.45, a)))
        near = step(0.75, 0.15, slit(Q)) * (y < 0)
        c = mix(c, IRON * 1.5, near * step(-0.1, 0.05, a) * 0.6)                 # bright where it was filed
        t = np.maximum((np.abs(z - 14.35) < 0.97) * step(0.24, 0.34, a), (np.abs(x) < 0.80) * (z > 14.0) * step(0.55, 0.66, a))
        return coat(W, c, r, 0.9, trim=t, h=h, seed=32, relief=lambda X: 0.045 * noise(X, 1.1, 33) + 0.02 * noise(X, 3.0, 34) - 0.10 * holes(X))
    dense = lambda P: np.clip(1.3 - np.abs(slit(P)) * 0.55, 0.0, 1) + 0.25 * (np.abs(P[:, 2] - 14.35) < 1.2)
    helm = lump('helm', fld, (-11, -13.5, -3), (11, 14, 26), 0.30, paint, 'head', 900, keep_if=lambda m: (body(m.astype(np.float32)) > -0.30) | (np.abs(slit(m.astype(np.float32))) < 0.55), dense=dense, smart=58, **at_head(f))
    dark = lump('liner', lambda P: C.ball(P, (0, 1.6, 10.5), (6.3, 7.4, 9.0)), (-7, -7, 1), (7, 10, 20), 0.6, lambda Q, N, b: coat(Q, np.full((len(Q), 3), 0.004), 1.0), 'head', 60, density=0.15, **at_head(f))
    U, at = f.U, f.head
    q = lambda m: ((m[0] - at[0]) / U, (m[1] - at[1]) / U, (m[2] - at[2]) / U)

    def gone(m):
        x, y, z = q(m)
        eyes = 9.0 < z < 12.9 and y < -3.6 and abs(x) < 5.9 and y > -8.6
        return z > -1.0 and not eyes
    veil = f.hero == 'ilune'                                                    # nobody has seen a face behind that veil, and nobody will here
    # A lock of hair whose middle is in the opening still ends outside of the iron.
    ends = {i for i, t in enumerate(f.b.T) if f.b.tri_dom[i] in HEAD and any(abs(x) > 6.6 or z > 14.2 or y < -9.6 for x, y, z in (q(np.array(f.b.v[a]) / 10) for a in t) if z > -1.0)}
    return [helm, dark], ends | f.tris(HEAD, (lambda m: q(m)[2] > -1.0) if veil else gone) | f.tris({x for x in HEAD if x.startswith('cowl')})


BRASS, BRASS_DARK, STRAP = rgb(0xb98a3c), rgb(0x4b3414), rgb(0x5c2f1c)
AMBER = rgb(0xe08a24)


def archivists_eye(f):
    """An eye of glass bigger than the one it covers, in a brass rim with the marks of a scale; it is open, and it reads."""
    U, at = f.U, f.head
    ex, ez = 3.15, 11.1
    tree = f.b.tree(HEAD - {'lenses'})
    ys = [h[0].y / 10 for h in (tree[0].ray_cast(V((at[0] + (ex + dx) * U, at[1] - 0.5, at[2] + (ez + dz) * U)) * 10, V((0, 1, 0)), 8) for dx in (-1.6, 0, 1.6) for dz in (-1.4, 0, 1.2)) if h[0] is not None]
    y = (min(ys) - at[1]) / U - 0.55 if ys else -9.4
    c = np.array([ex, max(y, -13.0), ez])
    F = G.frame((0.16, -1.0, 0.04), (1, 0, 0))
    R0 = 3.05

    def fld(P):
        q = C.turned(P, c, F)
        r = np.hypot(q[:, 0], q[:, 1])
        a = np.arctan2(q[:, 1], q[:, 0])
        s = np.maximum(np.abs(r - R0) - 0.62, np.abs(q[:, 2] + 0.15) - 0.72)
        s = C.melt(s, C.hoop(q - np.float32([0, 0, 0.55]), R0 + 0.35, 0.34), 0.2)
        s = C.melt(s, C.hoop(q - np.float32([0, 0, 0.45]), R0 - 0.42, 0.22), 0.15)
        s = s + 0.13 * line(np.abs(np.sin(a * 14)), 0.22) * (np.abs(r - R0) < 0.24) * (q[:, 2] > 0)
        s = np.minimum(s, C.ball(q, (0, 0, -0.55), (2.75, 2.75, 1.35)))            # the glass
        # The screw that turns the rim, and the loop the band goes through.
        s = np.minimum(s, C.limb(q, (R0 * 0.72, -R0 * 0.72, 0.1), (R0 * 1.02, -R0 * 1.02, 0.1), 0.42, 0.42))
        return np.minimum(s, C.ball(q, (R0 * 1.08, -R0 * 1.08, 0.1), 0.62))

    def paint(Q, N, b):
        q = C.turned(Q, c, F)
        W = Q * U
        h = np.clip(b * 0.2, -0.5, 0.5)
        r, a = np.hypot(q[:, 0], q[:, 1]), np.arctan2(q[:, 1], q[:, 0])
        col, ro = G.metal(W, h, 1.2, 41, BRASS, BRASS_DARK)
        glass = (r < R0 - 0.55)
        iris = step(1.75, 1.62, r)
        ray = 0.5 + 0.5 * np.sin(a * 23 + np.sin(a * 7) * 2)
        g = mix(np.repeat(rgb(0xcdbf9e)[None], len(Q), 0), rgb(0x7c6a4a), step(1.7, 2.5, r))
        g = mix(g, mix(np.repeat(AMBER[None], len(Q), 0), rgb(0x5a2408), 0.55 * ray + 0.45 * step(1.0, 1.75, r)), iris)
        pupil = step(1.0, 0.80, np.sqrt((q[:, 0] / 0.42) ** 2 + (q[:, 1] / 1.15) ** 2))
        g = mix(g, np.full(3, 0.01), pupil)
        g = mix(g, np.ones(3), step(0.40, 0.22, np.hypot(q[:, 0] + 0.95, q[:, 1] - 1.15)) * 0.9)
        on = glass.astype(float)
        return coat(W, mix(col, g, on), np.where(on > 0, 0.12, ro), np.where(on > 0, 0.0, 0.92), h=h, glow=iris * (1 - pupil) * glass * 0.75)
    lens = lump('lens', fld, c - [5.0, 4.2, 5.0], c + [5.0, 4.2, 5.0], 0.16, paint, 'head', 420, smart=58, density=1.7, **at_head(f))
    z = at[2] + 13.2 * U
    H = Round(f.b, (0, at[1] + 0.8 * U, z - 5 * U), (0, at[1] + 0.8 * U, z + 5 * U), (0, -1, 0), {'head', 'veil'}, np.linspace(0, 1, 9), wide=1.35, least=7 * U)
    band = strap('band', H, lambda u: 0.5 + 0.05 * np.cos(TAU * u) + 0.11 * np.sin(TAU * u), 0.95 * U, STRAP, 42, 'head', (26, 2), studs=9, lift=0.005)
    return [lens, band], f.tris({'lenses'})


def strap(name, R, mid, half, color, seed, W, grid, studs=0, lift=0.006, thick=0.004, buckle=None, metal=False):
    """A strap round `R` at `mid(u)` along it, `half` metres to each side."""
    size = [0, 2 * half]
    q = np.linspace(0, 1, 80)
    size[0] = float(np.linalg.norm(np.diff(R.at(math.pi + TAU * q, mid(q)), axis=0), axis=1).sum())
    at = [((i + 0.5) * size[0] / studs, half) for i in range(studs)] if studs else []

    def height(u, v, fine):
        e = np.minimum(v, 1 - v)
        return lift + thick * step(0.0, 0.12, e) - lift * 0.9 * step(0.06, 0.0, e) + (0.0030 * rivets(u * size[0], v * size[1], at, 0.0052) - 0.0008 * line(e - 0.18, 0.05) if fine else 0)

    def paint(u, v, P, n, h):
        e = np.minimum(v, 1 - v)
        if metal:
            c, r = steel(P, h, seed, color)
            return coat(P, c, r, 0.9, trim=1.0 if metal == 'trim' else None, h=h, seed=seed)
        c = mix(G.hide(color, P, h, seed, 0.6, 0.5), np.asarray(color) * 1.9 + 0.01, line(e - 0.20, 0.05) * ((u * size[0] / 0.008 % 1) < 0.6) * 0.6)
        return coat(P, c, 0.6, trim=step(0.15, 0.35, rivets(u * size[0], v * size[1], at, 0.0052)), h=h, seed=seed)
    k = half / R.L
    return ring(name, R, lambda u: (mid(u) - k, mid(u) + k), height, grid, paint, W, size=tuple(size), density=1.1)


# ------------------------------------------------------------------ trunk
PLATE, PLATE_DARK = rgb(0x9fabc0), rgb(0x333c4b)
LEATHER, LEATHER_DARK = rgb(0x6a452b), rgb(0x2f1c10)


def sides(u):
    """How much a place of a ring lies under the arms, 0 to 1."""
    return step(0.50, 0.92, np.abs(np.sin(TAU * np.asarray(u, float))))


def lames(f, base, dark, seed, budgets=(170, 110, 90), spikes=False, rust=0.2):
    """Three lames over each shoulder, sliding under one another as the arm goes up."""
    sh = f.j('shoulder_L')
    R = Round(f.b, sh, f.j('elbow_L'), (0, -1, 0), {'upperarm_L', 'clavicle_L'}, (0.0, 0.15, 0.3), wide=1.3, n=20, far=0.3, least=0.045)
    k = float(np.clip((np.median(R.R) + 0.042) / 0.118, 0.80, 1.20))
    o = sh + np.array([0.010, 0.0, -0.012]) * k
    rows = (((0.136, 0.150, 0.124), 12, 130), ((0.126, 0.140, 0.117), -20, 34), ((0.117, 0.130, 0.111), -50, 0))

    def lame(i):
        r, a1, a2 = rows[i]

        def fld(P):
            Q = (P - o.astype(np.float32)) / k
            ang = np.degrees(np.arctan2(Q[:, 2], Q[:, 0] + 0.03))
            out = C.ball(Q, (0, 0, 0), r)
            if i == 0:
                out = out - 0.006 * np.exp(-(Q[:, 1] / 0.012) ** 2) * step(20, 60, ang)
            lip = 0.0055 * np.exp(-((ang - a1 - 3.2) / 2.8) ** 2)
            wide = 0.128 - 0.012 * i - 0.5 * np.clip(0.02 - Q[:, 0], 0, 0.2)
            plate = np.maximum(np.maximum(out - lip, -(out + 0.011)), np.maximum((a1 - ang) * 0.0022, (ang - a2) * 0.0022))
            s = np.maximum(plate, np.abs(Q[:, 1]) - wide)
            for y in (0.094 - 0.010 * i, -0.094 + 0.010 * i):
                t = math.radians(a1 + 11)
                c = math.sqrt(max(0.0, 1 - (y / r[1]) ** 2))
                s = np.minimum(s, C.ball(Q, (math.cos(t) * r[0] * c, y, math.sin(t) * r[2] * c), 0.0075))
            return s * k
        return fld

    def paint(i):
        a1 = rows[i][1]

        def go(P, N, b):
            q = (P - o) / k
            h = np.clip(b * 0.004, -0.5, 0.5)
            c, r = steel(P, h, seed, base, dark, rust)
            ang = np.degrees(np.arctan2(q[:, 2], q[:, 0] + 0.03))
            c = mix(c, dark, step(12, 0, ang - a1) * 0.0 + line(ang - a1 - 9, 1.6) * 0.8)
            for x0, a0 in ((0.02, 0.9), (0.05, 0.7), (-0.03, -0.5)):
                c = mix(c, base * 2.0, line((q[:, 1] - x0) - (q[:, 2] - 0.06) * a0, 0.0018) * step(0.045, 0.03, np.abs(q[:, 2] - 0.07)) * 0.6)
            return coat(P, c, r, 0.9, trim=step(6.8, 5.8, ang - a1), h=h, seed=seed, relief=lambda X: hammered(X, 0.0009, 60, seed))
        return go
    e = np.array([0.158, 0.165, 0.146]) * k
    inside = lambda m: C.ball((m - o).astype(np.float32) / k, (0, 0, 0), (0.104, 0.118, 0.100)) > 0
    out = []
    for i, w in enumerate(({'clavicle_L': 0.75, 'upperarm_L': 0.25}, {'clavicle_L': 0.35, 'upperarm_L': 0.65}, 'upperarm_L')):
        p = lump(f'lame_{i}_L', lame(i), o - e, o + e, 0.0046 * k, paint(i), w, budgets[i], keep_if=inside)
        out += [p, other(p)]
    return out


def guardian_plate(f):
    """A breastplate with a keel, its dents all on the front; lames on the shoulders, a gorget, a belt, and plates that hang from it."""
    R = f.trunk
    waist, neck, pit = f.j('spine')[2] - 0.030, f.j('neck')[2] + 0.004, f.j('shoulder_L')[2] - 0.075
    top = lambda u: neck - (neck - pit) * sides(u)
    size = (1.05, neck - waist)

    def span(u):
        return np.broadcast_to(R.t(waist), u.shape), R.t(top(u))

    def height(u, v, fine):
        a = wrap(math.pi + TAU * u)
        t = v * size[1]
        keel = 0.019 * np.exp(-(a / 0.13) ** 2) * step(0.02, 0.2, v) * step(1.0, 0.8, v)
        chest = 0.020 * np.exp(-((np.abs(a) - 0.55) / 0.36) ** 2 - ((v - 0.66) / 0.16) ** 2)
        waist_ = 0.004 * step(0.22, 0.0, v)
        roll = 0.0065 * step(0.955, 0.985, v)
        h = 0.013 + keel + chest + waist_ + roll
        if fine:
            h = h - 0.0022 * line(v - 0.925, 0.012) - 0.0018 * line(np.abs(a) - 0.95 + 0.25 * v, 0.018) * step(0.1, 0.2, v) + 0.0008 * noise(np.stack([a * 9, v * 14, a * 0], 1), 1.0, 51)
            for a0, v0, r0, d in ((-0.45, 0.55, 0.16, 0.0060), (0.62, 0.38, 0.13, 0.0050), (0.30, 0.78, 0.10, 0.0035)):   # dents
                h = h - d * np.exp(-((a - a0) ** 2 + ((v - v0) * 1.6) ** 2) / (r0 * r0) * 2)
        return h

    def paint(u, v, P, n, h):
        a = wrap(math.pi + TAU * u)
        c, r = steel(P, h, 52, PLATE, PLATE_DARK, 0.12)
        for a0, v0, k, l in ((-0.42, 0.52, 1.5, 0.12), (-0.34, 0.50, 1.5, 0.14), (-0.25, 0.50, 1.5, 0.10), (0.55, 0.36, -1.1, 0.13), (0.63, 0.40, -1.1, 0.10)):
            c = mix(c, PLATE * 2.3, line((v - v0) - (a - a0) * k, 0.010) * step(l, l * 0.6, np.abs(a - a0)) * 0.9)
        c = mix(c, PLATE_DARK, line(v - 0.925, 0.012) * 0.8)
        t = np.maximum(step(0.945, 0.955, v), line(a, 0.045) * step(0.03, 0.08, v) * step(0.90, 0.86, v))
        return coat(P, c, r, 0.9, trim=t, h=h, seed=53)
    parts = [ring('plate', R, span, height, (28, 9), paint, _trunk_hold(f), size=size)]

    # The gorget: a collar that rises to the neck.
    def gh(u, v, fine):
        return 0.013 + 0.006 * (1 - v) + 0.005 * step(0.80, 0.95, v)

    def gp(u, v, P, n, h):
        c, r = steel(P, h, 54, PLATE * 0.9, PLATE_DARK, 0.1)
        return coat(P, c, r, 0.9, trim=step(0.78, 0.84, v), h=h, seed=54)
    parts.append(ring('gorget', R, lambda u: (R.t(neck - 0.012 - 0.020 * sides(u)), np.broadcast_to(R.t(neck + 0.046), u.shape)), gh, (20, 2), gp, f.follow({'neck', 'chest', 'clavicle_L', 'clavicle_R'}, 0.03)))
    # Plates that hang from the belt, each over the next.
    z1, z0 = waist + 0.006, f.j('hip_L')[2] - 0.045

    def fh(u, v, fine):
        a = u * 10 % 1
        lap = 0.005 * a
        return 0.016 + 0.030 * v + lap + 0.004 * step(0.90, 0.96, v) + (0.0012 * noise(np.stack([u * 40, v * 9, u * 0], 1), 1.0, 55) if fine else 0) - (0.012 * line(np.minimum(a, 1 - a), 0.035) if fine else 0)

    def fp(u, v, P, n, h):
        a = u * 10 % 1
        c, r = steel(P, h, 56, PLATE * 0.92, PLATE_DARK, 0.2)
        c = mix(c, PLATE_DARK * 0.4, line(np.minimum(a, 1 - a), 0.035))
        return coat(P, c, r, 0.9, trim=step(0.88, 0.91, v) * step(0.03, 0.05, np.minimum(a, 1 - a)), h=h, seed=56)
    low = lambda u: R.t(z0 + 0.020 * np.cos(TAU * u * 2) - 0.012)
    parts.append(ring('faulds', R, lambda u: (np.broadcast_to(R.t(z1), u.shape), low(u)), fh, (30, 3), fp, f.follow({'hips'} | SKIRTS, 0.04)))
    parts.append(strap('belt', R, lambda u: np.broadcast_to(R.t(waist + 0.002), u.shape), 0.021, LEATHER, 57, {'spine': 0.5, 'hips': 0.5}, (26, 2), lift=0.022, thick=0.005))
    c = R.at(0.0, R.t(waist + 0.002), 0.030)[0]
    parts.append(buckle('buckle', c, (0, -1, 0), 0.030, 0.027, {'spine': 0.5, 'hips': 0.5}, 58))
    parts += lames(f, PLATE, PLATE_DARK, 59)
    parts.append(rare(gem('stone', R.at(0.0, R.t(neck - 0.048), 0.034)[0], (0, -1, 0.15), 0.013, 0.012, 'chest')))
    return parts, f.whole(f.under(parts, TORSO | SKIRTS | ARMS, 0.12, lambda m: m[2] > z0) | f.through(parts, 0.08, TORSO | ARMS) | f.through(parts, 0.16, SKIRTS) | f.loose())


def _trunk_hold(f):
    """A stiff shell: chest above, spine under the ribs, hips at the belt; never the arms."""
    a, b, c = f.j('spine')[2] - 0.03, f.j('chest')[2] - 0.02, f.j('chest')[2] + 0.10

    def rule(v):
        t = float(step(b - 0.02, c, np.float64(v[2])))
        s = float(step(a - 0.02, a + 0.10, np.float64(v[2])))
        return [('chest', t), ('spine', (1 - t) * (0.45 + 0.55 * s)), ('hips', (1 - t) * 0.55 * (1 - s))]
    return rule


def buckle(name, c, face, w, hgt, W, seed, trim=True):
    F = G.frame(face, (1, 0, 0))
    c = np.asarray(c, float)

    def fld(P):
        q = C.turned(P, c, F)
        s = C.carve(C.box(q, (w, hgt, 0.0055), 0.003), C.box(q, (w * 0.62, hgt * 0.60, 0.02), 0.002), 0.001)
        return np.minimum(s, C.limb(q, (-w * 0.8, 0, 0.004), (w * 0.75, 0, 0.005), 0.0032, 0.0026))

    def paint(Q, N, b):
        h = np.clip(b * 0.004, -0.4, 0.4)
        col, ro = G.metal(Q, h, 1.2, seed, BRASS, BRASS_DARK)
        return coat(Q, col, ro, 0.9, trim=1.0 if trim else None, h=h, seed=seed)
    e = max(w, hgt) * 1.15 + 0.006
    return lump(name, fld, c - e, c + e, e / 14, paint, W, 90, smart=50, density=1.1)


def gem(name, c, face, w, h, W, col=None, glow=0.35, budget=60, seed=9):
    """A cut stone in a claw setting. Without a color of its own it takes the rarity's."""
    F = G.frame(face, (1, 0, 0))
    c = np.asarray(c, float)
    dirs = [np.float32([math.cos(a) * 0.72, math.sin(a) * 0.72, 0.69]) for a in np.linspace(0, TAU, 6, False)] + [np.float32([0, 0, 1])]

    def fld(P):
        q = C.turned(P, c, F)
        s = np.max([q @ d - (w * 0.88 if i < 6 else h * 0.80) for i, d in enumerate(dirs)], 0)
        s = np.maximum(np.maximum(s, np.hypot(q[:, 0], q[:, 1]) - w), -q[:, 2] - h * 0.3)
        return np.minimum(s, C.hoop(q + np.float32([0, 0, h * 0.1]), w * 1.05, w * 0.20))

    def paint(Q, N, b):
        q = C.turned(Q, c, F)
        r = np.hypot(q[:, 0], q[:, 1])
        on = step(w * 0.95, w * 0.88, r) * (q[:, 2] > 0)
        face_ = N @ F[:, 2]
        base = np.repeat((GREY if col is None else col)[None], len(Q), 0) * (0.55 + 0.75 * np.clip(face_, 0, 1) ** 3)[:, None]
        base = mix(base, np.ones(3), step(w * 0.35, w * 0.1, np.hypot(q[:, 0] + w * 0.3, q[:, 1] - w * 0.35)) * 0.7)
        mc, mr = G.metal(Q, np.clip(b * 0.004, -0.4, 0.4), 1.2, seed, BRASS, BRASS_DARK)
        d = coat(Q, mix(mc, base, on), np.where(on > 0.5, 0.10, mr), np.where(on > 0.5, 0.0, 0.9), glow=on * glow)
        if col is None:
            d['trim'] = on
        return d
    e = max(w, h) * 1.4
    return lump(name, fld, c - e, c + e, e / 12, paint, W, budget, smart=50, density=1.6)


VIOLET, VIOLET_DARK, PAGE, INK, GOLD = rgb(0x5d4a92), rgb(0x241a40), rgb(0xcdbd95), rgb(0x2a2140), rgb(0xc79a3e)


def script(s, t, pitch=0.016):
    """Lines of a hand nobody reads: 0..1 where there is ink."""
    row = np.floor(t / pitch)
    y = t / pitch - row - 0.5
    x = s / 0.0048 + row * 3.7
    word = np.sin(x * 0.61 + row * 1.9) + 0.6 * np.sin(x * 0.23 + row * 2.3) > -0.55
    curve = 0.20 * np.sin(x * 2.1 + row) + 0.13 * np.sin(x * 4.7 + row * 1.3)
    return line(y - curve, 0.13) * word


def arcanist_mantle(f):
    """Violet wool, a standing collar, and a cape down the back; two bands of written page hang in front, edged with gold."""
    R, Y = f.trunk, f.yoke
    neck = f.j('neck')[2]
    parts = []
    # The short cape over the shoulders, its hem a braid.
    cape = _cape(f, VIOLET, 61, GOLD, low=0.075, lift=0.018, border=0.020)
    parts.append(cape)

    # The collar: open in front, higher behind, leaning out.
    H = 0.105

    def collar(sign):
        def surf(u, v, fine):
            a = 0.62 + (TAU - 1.24) * u
            tall = H * (0.62 + 0.38 * step(0.2, 1.2, np.abs(wrap(a))))
            z = neck - 0.012 + tall * v
            base = R.at(a, np.full_like(a, R.t(neck + 0.012)), 0.020 + 0.050 * np.clip(v, 0, 1) ** 1.4 + sign * 0.0022)
            base[:, 2] = z + 0.004 * np.sin(a * 5) * v
            return base
        return surf

    def cp(inside):
        def go(u, v, P, n, h):
            c = S.cloth(VIOLET * 0.9 if not inside else PAGE * 0.8, P, h, wear=0.5, dirt=0.5, seed=62)
            if inside:
                c = mix(c, INK, script(u * 0.5, v * 0.1) * 0.8)
            e = np.minimum(np.minimum(u, 1 - u) * 5.0, 1 - v)
            return coat(P, c, 0.9, trim=step(0.13, 0.10, e), h=h, seed=62)
        return go
    mid = lambda P: np.stack([P[:, 0], P[:, 1] - 0.01, 0 * P[:, 0]], 1)
    W = lambda v: [('neck', 0.55), ('chest', 0.45)]
    parts.append(panel('collar', collar(1), (18, 3), (0.62, H), cp(False), W, mid))
    parts.append(panel('collar_in', collar(-1), (18, 3), (0.62, H), cp(True), W, lambda P: -mid(P)))

    # The cape: from under the shoulders to the calf, in deep folds.
    z1, z0 = f.j('shoulder_L')[2] - 0.035, f.j('knee_L')[2] - 0.13
    A = 1.12
    back = f.drape
    LC, WC = z1 - z0, 1.05
    F = S.Folds()
    for i in range(9):
        s = (i + 0.5) / 9 * WC
        F.add([(s, 0.10), (s + 0.018 * math.sin(i * 2.3), LC * 0.55), (s + 0.036 * math.sin(i * 1.7), LC + 0.05)], 0.032, 0.020 + 0.006 * math.sin(i * 2.9), 1.0, (0.55, 0.0))
    grid_a, grid_z = np.linspace(-A, A, 25), np.linspace(z1, max(z0, back.a[2] + 0.005), 40)
    fall = np.array([[back.r(np.array([math.pi + a]), np.array([back.t(z)]))[0] for a in grid_a] for z in grid_z])
    fall = np.maximum.accumulate(fall, 0)                                       # it hangs from the widest thing above it
    wide = f.j('shoulder_L')[0] + 0.045

    def cape_surf(sign):
        def surf(u, v, fine):
            a = (u * 2 - 1) * A
            z = z1 - LC * v
            gi = np.interp(z, grid_z[::-1], np.arange(len(grid_z))[::-1])
            i0 = np.minimum(gi.astype(int), len(grid_z) - 2)
            aj = np.interp(a, grid_a, np.arange(len(grid_a)))
            j0 = np.minimum(aj.astype(int), len(grid_a) - 2)
            g, w = gi - i0, aj - j0
            r = (fall[i0, j0] * (1 - w) + fall[i0, j0 + 1] * w) * (1 - g) + (fall[i0 + 1, j0] * (1 - w) + fall[i0 + 1, j0 + 1] * w) * g
            r = np.maximum(r, wide * (0.80 + 0.30 * v) * (0.66 + 0.34 * np.abs(np.sin(a)) ** 1.4)) + 0.022 + sign * 0.003
            r = r + F(u * WC, v * LC) * (0.35 + 0.65 * v)
            hem = f.j('shoulder_L')[2] - 0.115                                   # above the hem of the short cape it runs under it
            r = r + (np.minimum(r, Y.r(math.pi + a, np.clip(Y.t(z), 0, 1)) + 0.006 + sign * 0.002) - r) * step(hem - 0.02, hem + 0.02, z)
            return np.stack([np.sin(a) * r, np.cos(a) * r, z + 0.030 * v * np.cos(u * 23) * (0.4 if fine else 0.35) * step(0.8, 1, v)], 1)
        return surf

    def cape_paint(u, v, P, n, h):
        c = S.cloth(VIOLET, P, h, wear=0.55, dirt=0.65, seed=63)
        c = c * (1 - 0.25 * v)[:, None]
        s, t = np.minimum(u, 1 - u) * WC, (1 - v) * LC
        e = np.minimum(s, t)
        c = mix(c, VIOLET_DARK, line(e - 0.042, 0.004) * 0.9)
        rune = line(np.hypot((u * WC / 0.075 % 1) - 0.5, (t - 0.075) / 0.075) - 0.27, 0.05) * (np.abs(t - 0.075) < 0.03)
        c = mix(c, GOLD * 0.8, rune * 0.9)
        return coat(P, c, 0.92, trim=step(0.026, 0.021, e), h=h, seed=63)

    def lining(u, v, P, n, h):
        c = S.cloth(PAGE * 0.62, P, h, wear=0.3, dirt=0.6, seed=64)
        c = mix(c, INK, script(u * WC, v * LC, 0.024) * 0.85)
        return coat(P, c, 0.94)
    hips, chest = f.j('spine')[2], f.j('chest')[2] + 0.06

    def hang(v):
        t = float(step(hips - 0.05, chest, np.float64(v[2])))
        return [('chest', t), ('hips', 1 - t)]
    parts.append(panel('cape_long', cape_surf(1), (20, 8), (WC, LC), cape_paint, hang, lambda P: np.stack([P[:, 0], P[:, 1] + 0.05, 0 * P[:, 0]], 1), density=0.75))
    parts.append(panel('cape_lining', cape_surf(-1), (20, 8), (WC, LC), lining, hang, lambda P: -np.stack([P[:, 0], P[:, 1] + 0.05, 0 * P[:, 0]], 1), density=0.35))

    # Two bands of page down the front.
    b1, b0 = neck - 0.030, f.j('spine')[2] - 0.085
    LB, WB = b1 - b0, 0.062

    def stole(u, v, fine):
        z = b1 - LB * v
        x = 0.052 + 0.020 * v + (u - 0.5) * WB * (0.85 + 0.35 * v)
        t = R.t(z)
        a = x / np.maximum(R.r(np.arctan2(x, 0.12), t), 0.07)
        P = R.at(a, t, 0.018 + 0.006 * v + 0.003 * np.sin(u * 7 + v * 5) * v)
        return P

    def stole_paint(u, v, P, n, h):
        c = S.cloth(PAGE, P, h, wear=0.3, dirt=0.4, seed=65)
        s, t = u * WB, v * LB
        e = np.minimum(np.minimum(s, WB - s), LB - t)
        c = mix(c, INK, script(s, t) * step(0.010, 0.013, e) * 0.9)
        return coat(P, c, 0.85, trim=step(0.0085, 0.0065, e), h=h, seed=65)
    parts += both([panel('stole_L', stole, (3, 9), (WB, LB), stole_paint, f.follow({'chest', 'spine', 'hips'}, 0.02), lambda P: np.tile([0.2, -1.0, 0.0], (len(P), 1)), density=1.2)])
    # The clasps and the chain between them.
    c1 = Y.at(0.42, Y.t(neck - 0.020), 0.030)[0]
    cl = disc('clasp_L', c1, (0.4, -1, 0.3), 0.021, 0.009, 'chest', 50, 66, trim=True)
    parts += [cl, other(cl)]
    t = np.linspace(-1, 1, 7)
    path = [np.array([c1[0] * k, 0, c1[2] - 0.030 * (1 - k * k)]) for k in t]
    for p in path:
        a = math.atan2(p[0], 0.10)
        p[1] = R.at(a, R.t(p[2]), 0.030)[0][1]
    parts.append(chain('chain', path, 0.0050, 'chest', 67, (4, 10)))
    parts.append(rare(gem('stone', [0, path[3][1] - 0.004, path[3][2] - 0.014], (0, -1, 0.1), 0.014, 0.013, 'chest')))
    return parts, f.under(parts, TORSO | ARMS, 0.10) | f.through([p for p in parts if p.name.startswith('cape') or p.name == 'collar']) | f.loose()


def chain(name, path, r, W, seed, grid, base=BRASS, trim=True, cord=None):
    """Links, seen as links in the paint and the relief: a thin rod in the model."""
    L = float(np.linalg.norm(np.diff(np.array(path), axis=0), axis=1).sum())
    n = round(L / (r * 3.4))

    def height(u, v, fine):
        if not fine:
            return 0 * u
        if cord is not None:
            return 0.0006 * np.sin(u * TAU * 1 + v * L / r * 1.6)
        k = v * n
        a = np.cos(u * TAU + math.pi / 2 * (np.floor(k) % 2))
        return -r * 0.75 * step(0.55, 0.15, np.abs(a) + 0.9 * np.abs((k % 1) - 0.5)) - r * 0.35 * step(0.12, 0.0, np.minimum(k % 1, 1 - k % 1))

    def paint(u, v, P, nn, h):
        if cord is not None:
            c = np.repeat(cord[None], len(P), 0) * (0.7 + 0.45 * (np.sin(u * TAU + v * L / r * 1.6) * 0.5 + 0.5))[:, None]
            return coat(P, c, 0.85)
        k = v * n
        a = np.cos(u * TAU + math.pi / 2 * (np.floor(k) % 2))
        hole = step(0.55, 0.15, np.abs(a) + 0.9 * np.abs((k % 1) - 0.5))
        c, ro = G.metal(P, np.zeros(len(P)), 1.0, seed, base, base * 0.35)
        c = mix(c, base * 0.06, hole)
        return coat(P, c, ro, 0.9, trim=(1 - hole) if trim else None, seed=seed)
    return rod(name, path, [r] * len(path), grid, paint, W, height, density=1.3)


COPPER, COPPER_DARK, EMBER = rgb(0x9a5630), rgb(0x2c140b), rgb(0xff7a1e)


def colossus_cage(f):
    """Ribs of old copper round the trunk, a spine that locks in front, a fire between them that is not theirs, and fists on the shoulders."""
    R = f.trunk
    z0, z1 = f.j('spine')[2] - 0.045, f.j('neck')[2] - 0.055
    n = 6
    hold = _trunk_hold(f)
    parts = []
    for i in range(n):
        t = i / (n - 1)
        z = z0 + (z1 - z0) * t
        k = 0.0135 + 0.0018 * math.sin(i * 2.2)

        def path(u, z=z, i=i, t=t):
            a = math.pi + TAU * u
            side = sides(u) if t > 0.62 else 0 * u
            zz = z - 0.014 * np.cos(a) - (0.055 * (t - 0.62) / 0.38 * side if t > 0.62 else 0)
            return R.at(a, R.t(zz), 0.022 + 0.006 * math.sin(math.pi * t))

        def surf(u, v, fine, path=path, k=k, i=i):
            P = path(u)
            e = 1e-3
            d = path((u + e) % 1.0) - path((u - e) % 1.0)
            d /= np.linalg.norm(d, axis=1, keepdims=True)
            o = np.stack([P[:, 0], P[:, 1], 0 * P[:, 0]], 1)
            o /= np.linalg.norm(o, axis=1, keepdims=True)
            o -= d * (o * d).sum(1, keepdims=True)
            o /= np.linalg.norm(o, axis=1, keepdims=True)
            s = np.cross(d, o)
            q = TAU * v
            r = k * (1 + 0.12 * np.sin(u * 31 + i) * np.sin(u * 13)) + (0.0010 * noise(P, 90, 70 + i) if fine else 0)
            return P + o * (np.cos(q) * r)[:, None] + s * (np.sin(q) * r * 1.25)[:, None]

        def paint(u, v, P, nn, h, i=i):
            c, ro = G.metal(P, np.clip(h, -0.4, 0.4), 1.0, 71, COPPER, COPPER_DARK, 0.25, rgb(0x3f6b5c))
            inner = step(0.30, 0.47, np.abs(wrap(TAU * v)) / TAU)                 # the side that looks at the fire
            c = mix(c, EMBER * 0.75, inner * 0.85)
            crack = line(noise(P * [1, 1, 1.6], 42, 72 + i), 0.10) * step(0.1, 0.4, noise(P, 11, 73))
            c = mix(c, EMBER, crack * 0.9)
            return coat(P, c, ro, 0.88 * (1 - inner), glow=np.maximum(inner * 0.55, crack * 0.7))
        surf.out = 1.0
        L = 0.95
        try:
            p = S.sheet(f'rib_{i}', surf, ((20, 4), None), (L, TAU * k), paint, hold, closed=True)
        except ValueError:
            surf.out = -1.0
            p = S.sheet(f'rib_{i}', surf, ((20, 4), None), (L, TAU * k), paint, hold, closed=True)
        parts.append(p)
    # The bar in front, three hinges and a lock; the bar behind.
    for name, a, wid, dep in (('bar', 0.0, 0.020, 0.012), ('back', math.pi, 0.017, 0.012)):
        zs = np.linspace(z0 - 0.022, z1 + 0.022, 8)
        mid = np.array([R.at(a, R.t(z), 0.034 + 0.005 * math.sin(math.pi * i / 7))[0] for i, z in enumerate(zs)])

        def bp(u, v, P, nn, h, name=name):
            c, ro = G.metal(P, np.clip(h, -0.4, 0.4), 1.0, 74, COPPER * 0.8, COPPER_DARK, 0.3, rgb(0x3f6b5c))
            k = v * 6 % 1
            c = mix(c, COPPER_DARK * 0.5, line(k - 0.5, 0.05) * 0.9)
            return coat(P, c, ro, 0.88)
        b = lambda u, v, fine: 0.003 * step(0.40, 0.30, np.abs((v * 6 % 1) - 0.5)) + 0.001 * np.sin(u * 0)
        parts.append(rod(name, mid, [(wid, dep)] * 8, (6, 12), bp, hold, b, hint=(0, -1, 0) if a == 0 else (0, 1, 0)))
    zl = z0 + (z1 - z0) * 0.44
    c = R.at(0.0, R.t(zl), 0.056)[0]

    def lock(P):
        q = P - c.astype(np.float32)
        s = C.box(q, (0.026, 0.012, 0.028), 0.005)
        s = C.melt(s, C.ball(q, (0, -0.012, -0.003), (0.013, 0.006, 0.013)), 0.002)
        s = C.carve(s, C.box(q - np.float32([0, -0.017, -0.006]), (0.0022, 0.009, 0.008), 0.001), 0.001)
        s = C.carve(s, C.ball(q, (0, -0.018, 0.001), 0.0048), 0.001)
        for x in (-1, 1):
            for z in (-1, 1):
                s = np.minimum(s, C.ball(q, (x * 0.020, -0.012, z * 0.021), 0.0036))
        return s

    def lp(Q, N, b):
        h = np.clip(b * 0.004, -0.4, 0.4)
        col, ro = G.metal(Q, h, 1.1, 75, rgb(0x5a5f66), rgb(0x1a1c20), 0.4)
        q = Q - c
        hole = step(0.0056, 0.0036, np.minimum(np.hypot(q[:, 0], q[:, 2] - 0.001), np.maximum(np.abs(q[:, 0]) * 1.8, np.abs(q[:, 2] + 0.007) * 0.62))) * (N[:, 1] < 0.3)
        return coat(Q, mix(col, EMBER, hole), ro, 0.9 * (1 - hole), glow=hole * 0.9)
    parts.append(lump('lock', lock, c - 0.040, c + 0.040, 0.0028, lp, hold, 130, density=1.3))
    # The fire: coals held between two ribs, on the hero's heart.
    zc = z0 + (z1 - z0) * 0.70
    for i, (x, z, r) in enumerate(((-0.058, 0.0, 0.024), (0.060, 0.010, 0.022), (0.046, -0.046, 0.018))):
        q = R.at(math.atan2(x, 0.12), R.t(zc + z), 0.012)[0]

        def coal(P, q=q, r=r, i=i):
            return C.ball(P, q, (r, r * 0.7, r * 0.9)) + 0.0035 * np.abs(noise(P, 75, 76 + i))

        def cpaint(Q, N, b, i=i):
            hot = np.clip(0.55 + noise(Q, 80, 77 + i) * 0.9 - b * 0.002, 0, 1)
            return coat(Q, mix(np.repeat(rgb(0x3a0f05)[None], len(Q), 0), rgb(0xffa040), hot), 0.9, glow=0.35 + 0.65 * hot)
        parts.append(lump(f'coal_{i}', coal, q - 0.034, q + 0.034, 0.0042, cpaint, 'chest', 50, density=1.0))
    # Shoulders like fists, with three thorns of iron each.
    sh = f.j('shoulder_L')
    RA = Round(f.b, sh, f.j('elbow_L'), (0, -1, 0), {'upperarm_L', 'clavicle_L'}, (0.0, 0.15, 0.3), wide=1.3, n=20, far=0.3, least=0.045)
    k = float(np.clip((np.median(RA.R) + 0.026) / 0.092, 0.78, 1.15))
    o = sh + np.array([0.022, 0, 0.012]) * k
    dirs = [np.array(d, float) / np.linalg.norm(d) for d in ((0.62, 0.0, 0.80), (0.92, -0.42, 0.45), (0.92, 0.42, 0.45))]

    def fist(P):
        q = (P - o.astype(np.float32)) / k
        s = C.ball(q, (0, 0, 0), (0.092, 0.098, 0.086)) + 0.0016 * noise(q, 40, 78)
        s = np.maximum(s, -(s + 0.012))
        s = np.maximum(s, -(q @ np.float32([0.45, 0, 0.89])) - 0.028)            # open below, for the arm
        rim = np.abs((q @ np.float32([0.45, 0, 0.89])) + 0.020) - 0.008
        s = np.minimum(s, np.maximum(C.ball(q, (0, 0, 0), (0.098, 0.104, 0.092)), rim))
        for d in dirs:
            a = d * 0.082
            s = np.minimum(s, C.limb(q, a, d * 0.098, 0.021, 0.018))
            s = np.minimum(s, C.limb(q, d * 0.09, d * 0.155 + [0, 0, 0.012], 0.0145, 0.0015))
        return s * k

    def fpaint(Q, N, b):
        q = (Q - o) / k
        h = np.clip(b * 0.004, -0.4, 0.4)
        c1_, ro = G.metal(Q, h, 1.1, 79, COPPER, COPPER_DARK, 0.3, rgb(0x3f6b5c))
        thorn = np.linalg.norm(q, axis=1) > 0.112
        c2, r2 = G.metal(Q, h, 1.1, 80, rgb(0x6b7077), rgb(0x1c1e22), 0.1)
        crack = line(noise(Q, 34, 81), 0.09) * step(0.0, 0.35, noise(Q, 12, 82)) * ~thorn
        return coat(Q, mix(np.where(thorn[:, None], c2, c1_), EMBER, crack), np.where(thorn, r2, ro), 0.88, glow=crack * 0.8)
    e = 0.170 * k
    p = lump('fist_L', fist, o - [0.11 * k, 0.12 * k, 0.09 * k], o + e, 0.0052 * k, fpaint, {'clavicle_L': 0.45, 'upperarm_L': 0.55}, 230, keep_if=lambda m: C.ball((m - o).astype(np.float32) / k, (0, 0, 0), (0.084, 0.090, 0.078)) > 0, dense=lambda V_: step(0.10, 0.13, np.linalg.norm((V_ - o) / k, axis=1)))
    parts += [p, other(p)]
    return parts, f.under([p, parts[-1]], ARMS | {'clavicle_L', 'clavicle_R'}, 0.10) | f.through([p, parts[-1]], 0.08, ARMS | {'clavicle_L', 'clavicle_R'}) | (f.loose() if f.hero != 'ilune' else frozenset())    # a veil may lie over a cage


# ------------------------------------------------------------------ hands
LINEN, LINEN_DARK, SKINNED, THREAD = rgb(0xb9a888), rgb(0x5a4a36), rgb(0x4a382c), rgb(0xa3222a)
HANDS = {f'{n}_{s}' for n in ('hand', 'fingers_01', 'fingers_02', 'index_01', 'index_02', 'thumb_01', 'thumb_02') for s in 'LR'}


def glove(f, paint, budget, k=1.0, thick=1.15, slim=1.12, wide=1.06, over=None, step_=0.0030, density=1.0):
    """Both hands, clothed; `paint(L, Q, N, b)` as in `figure.hands`, returning a coat."""
    return G.hands(f.J, paint, (budget, 0), density=density, k=f.hand * k, wide=wide, thick=thick, slim=slim, over=over, step_=step_)


def cuff(name, f, t0, t1, height, paint, grid=(16, 4), **kw):
    """A sleeve over the left forearm from `t0` (toward the elbow) to `t1` (1 is the wrist), and its mirror."""
    R = f.forearm()
    p = ring(name + '_L', R, lambda u: (np.full_like(u, t0), np.full_like(u, t1)), height, grid, paint, [('forearm_L', 1.0), ('hand_L', 1.0)], adjacent=True, **kw)
    return [p, other(p)]


def hands_gone(f, parts, t0):
    """The hands, and what the sleeves have inside the cuff; what stands on the arm (a loom, a needle case) stays."""
    R = f.forearm()

    def inside(m):
        p = np.array([abs(m[0]), m[1], m[2]]) - R.a
        t = float(p @ R.d) / R.L
        q = p - R.d * (p @ R.d)
        return t > t0 + 0.02 and np.linalg.norm(q) < float(R.r(np.array([math.atan2(q @ R.y, q @ R.x)]), np.array([t]))[0]) + 0.004
    return f.tris(HANDS) | f.tris({'forearm_L', 'forearm_R'}, inside)


def quick_wraps(f):
    """Linen wound from the forearm to the second joint of each finger, over a thin dark glove; a needle and its red thread put by."""
    k0 = f.hand

    def wound(s, pitch, slant=0.0):
        q = s / pitch
        return q - np.floor(q)

    def paint(L, Q, N, b):
        x, y, z = L.T
        h = np.clip(b * 0.004, -0.4, 0.4)
        finger = step(0.094, 0.100, x)
        tip = step(0.150, 0.153, x)
        w = wound(x + 0.10 * (y * (1 - finger) + 0.004 * np.sin(y * 90)), 0.0165 * (1 - finger) + 0.0125 * finger)
        c = S.cloth(LINEN, Q, h, wear=0.4, dirt=0.7, seed=101)
        c = mix(c, LINEN_DARK, step(0.16, 0.02, w) * 0.9)
        c = mix(c, LINEN * 1.25, step(0.80, 0.97, w) * 0.4)
        dark = G.hide(SKINNED, Q, h, 102, 0.7, 0.7)
        c = mix(c, dark, tip)
        return coat(Q, c, 0.9 - 0.2 * tip, trim=line(w - 0.88, 0.07) * (1 - finger) * (z < 0.004), h=h, seed=103)

    def over(fld, w, R, K):
        def g(P):
            Q = (P - w.astype(np.float32)) @ R / K
            x, y = Q[:, 0], Q[:, 1]
            finger = step(0.094, 0.100, x)
            q = wound(x + 0.10 * y * (1 - finger), 0.0165 * (1 - finger) + 0.0125 * finger)
            return fld(P) - 0.0016 * step(0.0, 0.25, q) * step(0.152, 0.149, x)
        return g
    parts = glove(f, paint, 400, k=0.99, thick=1.06, slim=1.04, wide=1.02, over=over)
    Lc = f.forearm().L * 0.62

    def ch(u, v, fine):
        q = wound(v * Lc + u * 0.024, 0.024)
        return 0.0045 + 0.0030 * step(0, 0.3, q) + (0.0004 * noise(np.stack([u * 200, v * 120, u * 0], 1), 1.0, 104) if fine else 0) - 0.003 * step(0.03, 0.0, np.minimum(v, 1 - v))

    def cp(u, v, P, n, h):
        q = wound(v * Lc + u * 0.024, 0.024)
        c = S.cloth(LINEN, P, h, wear=0.4, dirt=0.7, seed=105)
        c = mix(c, LINEN_DARK, step(0.12, 0.02, q) * 0.9)
        red = line(v * Lc - 0.10 - 0.012 * np.sin(u * TAU), 0.0022) + line(v * Lc - 0.108 - 0.012 * np.sin(u * TAU + 0.3), 0.0018)
        c = mix(c, THREAD, np.clip(red, 0, 1))
        return coat(P, c, 0.92, trim=line(q - 0.90, 0.055), h=h, seed=106)
    parts += cuff('wrap', f, 0.40, 1.02, ch, cp, (16, 8), density=1.1)
    R = f.forearm()
    a, e = R.at(0.35, 0.50, 0.012)[0], R.at(-0.25, 0.86, 0.013)[0]

    def np_(u, v, P, n, h):
        return coat(P, np.repeat(GREY[None], len(P), 0), 0.25, 0.95, trim=1.0, seed=107)
    nd = rod('needle_L', [a, (a + e) / 2, e], [0.0030, 0.0026, 0.0006], (4, 3), np_, 'forearm_L', density=0.8)
    parts += [nd, other(nd)]
    return parts, hands_gone(f, parts, 0.40)


TAN, TAN_DARK = rgb(0x83492a), rgb(0x35190c)


def smith_grips(f):
    """Hide a finger thick, burnt at the tips; a plate riveted over the back of the hand; a wide cuff in two bands."""
    def plate(q):
        return C.box(q - np.float32([0.050, 0.0, -0.0275]), (0.034, 0.033, 0.0060), 0.004)

    def over(fld, w, R, K):
        def g(P):
            Q = (P - w.astype(np.float32)) @ R / K
            s = np.minimum(fld(P), plate(Q) * float(K.min()))
            for x in (0.022, 0.078):
                for y in (-0.025, 0.025):
                    s = np.minimum(s, C.ball(Q, (x, y, -0.0325), 0.0052) * float(K.min()))
            for off in (0.0235, 0.0045, -0.0145, -0.0320):                       # a guard on each first joint
                s = np.minimum(s, C.ball(Q, (0.120, off * 1.03, -0.0095), (0.0135, 0.0095, 0.0060)) * float(K.min()))
            return s
        return g

    def paint(L, Q, N, b):
        x, y, z = L.T
        h = np.clip(b * 0.004, -0.4, 0.4)
        c = G.hide(TAN, Q, h, 111, 0.9, 0.9)
        c = mix(c, rgb(0x120b08), step(0.140, 0.185, x + 0.006 * noise(Q, 90, 112)) * 0.85)
        met = (plate(L.astype(np.float32)) < 0.0012) | (np.hypot(np.hypot((np.abs(x - 0.05) - 0.028), np.abs(y) - 0.025), z + 0.0325) < 0.0062)
        joint = (np.abs(x - 0.120) < 0.0135) & (z < -0.0112)
        mc, mr = steel(Q, h, 113, rgb(0x73777d), rgb(0x202226), 0.3)
        # The mark of the forge: two hammers crossed.
        u, v = (x - 0.050) / 0.024, y / 0.024
        mark = np.maximum(line(u - v, 0.16) * (np.abs(u + v) < 1.3), line(u + v, 0.16) * (np.abs(u - v) < 1.3))
        mark = np.maximum(mark, (np.abs(u + v - 1.1) < 0.28) * (np.abs(u - v) < 0.55) * 1.0)
        mark = np.maximum(mark, (np.abs(v - u - 1.1) < 0.28) * (np.abs(u + v) < 0.55) * 1.0)
        on = (met | joint).astype(float)
        mc = mix(mc, rgb(0x141518), mark * met * 0.85)
        edge = met & ((np.abs(x - 0.05) > 0.0285) | (np.abs(y) > 0.0275))
        return coat(Q, mix(c, mc, on), 0.66 * (1 - on) + mr * on, 0.9 * on, trim=edge | joint, h=h, seed=114, relief=lambda X: 0.0004 * noise(X, 160, 115))
    parts = glove(f, paint, 430, k=1.03, thick=1.24, slim=1.24, wide=1.10, over=over)

    def flare(v):
        return 0.008 + 0.020 * np.clip(1 - v, 0, 1) ** 1.5

    def ch(u, v, fine):
        return flare(v) + 0.004 * step(0.10, 0.06, v) + (0.0006 * noise(np.stack([u * 60, v * 26, u * 0], 1), 1.0, 116) if fine else 0) - 0.004 * step(0.95, 1.0, v)

    def cp(u, v, P, n, h):
        c = G.hide(TAN, P, h, 117, 0.9, 0.9)
        return coat(P, mix(c, TAN_DARK, line(v - 0.5, 0.03) * 0.6), 0.66)
    parts += cuff('gaunt', f, 0.42, 1.04, ch, cp, (18, 4))
    R = f.forearm()
    for i, t in enumerate((0.47, 0.74)):
        v = (t - 0.42) / 0.62
        p = strap(f'band_{i}_L', R, lambda u, t=t: np.full_like(u, t), 0.0135, rgb(0x73777d), 118 + i, 'forearm_L', (18, 2), studs=8, lift=flare(v) + 0.001, thick=0.004)
        p.truth = retold(p.truth, lambda d, P: _iron_band(d, P, 118))
        parts += [p, other(p)]
    return parts, hands_gone(f, parts, 0.42)


def _iron_band(d, P, seed):
    c, r = steel(P, np.zeros(len(P)), seed, rgb(0x73777d), rgb(0x202226), 0.3)
    t = d['trim']
    return dict(d, col=mix(c, d['col'], t), rough=r * (1 - t) + d['rough'] * t, metal=np.full(len(P), 0.9))


def retold(truth, change):
    """The same surface with its paint changed: `change(paint, places)`."""
    def go(P, N, UV):
        d = truth(P, N, UV)
        return change(d, d['pos'])
    return go


GILT, GILT_DARK = rgb(0xc08f2e), rgb(0x452a08)


def harvest_hands(f):
    """Gilded plate to the finger ends, and past them: five sickles. An ear of wheat lies along the back of each hand."""
    def claws(Q):
        s = np.full(len(Q), 9.0)
        for off, l in ((0.0235, 0.098), (0.0045, 0.106), (-0.0145, 0.098), (-0.0320, 0.080)):
            a = np.array([0.10 + l * 0.90, off * 1.05, 0.008])
            s = np.minimum(s, C.chain(Q, (a, a + [0.018, 0, 0.004], a + [0.036, 0, 0.016], a + [0.048, 0, 0.032]), (0.0100, 0.0078, 0.0046, 0.0010), 0.002))
        t = np.array([0.55, 0.70, 0.30]) / np.linalg.norm([0.55, 0.70, 0.30])
        a = np.array([0.020, 0.020, 0.010]) + t * 0.078 + [0.0195, -0.004, 0]
        return np.minimum(s, C.chain(Q, (a, a + t * 0.02, a + t * 0.038 + [0.004, 0, 0.012]), (0.0100, 0.0066, 0.0010), 0.002))

    def ear(Q):
        s = C.limb(Q, (0.010, 0, -0.030), (0.090, 0, -0.027), 0.0022, 0.0016)
        for i in range(7):
            x = 0.026 + i * 0.0095
            for y in (-1, 1):
                q = Q - np.float32([x, y * 0.0062, -0.0315])
                a = 0.55 * y
                r = np.stack([q[:, 0] * math.cos(a) + q[:, 1] * math.sin(a), -q[:, 0] * math.sin(a) + q[:, 1] * math.cos(a), q[:, 2]], 1)
                s = np.minimum(s, C.ball(r, (0, 0, 0), (0.0082, 0.0036, 0.0036)))
        return s

    def over(fld, w, R, K):
        def g(P):
            Q = (P - w.astype(np.float32)) @ R / K
            x = Q[:, 0]
            k = float(K.min())
            # Scales on the fingers: each lame lifts at its edge.
            lap = ((x - 0.098) / 0.0170) % 1.0
            s = fld(P) - 0.0024 * step(0.0, 0.9, lap) * step(0.096, 0.100, x) * step(0.19, 0.18, x)
            s = np.minimum(s, C.box(Q - np.float32([0.050, 0.0, -0.0265]), (0.036, 0.034, 0.0050), 0.004) * k)
            return np.minimum(s, np.minimum(claws(Q), ear(Q)) * k)
        return g

    def paint(L, Q, N, b):
        x, y, z = L.T
        h = np.clip(b * 0.004, -0.4, 0.4)
        c, r = G.metal(Q, h, 1.2, 121, GILT, GILT_DARK)
        lap = ((x - 0.098) / 0.0170) % 1.0
        c = mix(c, GILT_DARK, step(0.12, 0.0, lap) * step(0.096, 0.100, x) * 0.85)
        L32 = L.astype(np.float32)
        e, k = ear(L32) < 0.0012, claws(L32) < 0.0008
        c = mix(c, GILT * 1.75, e * 0.8)
        c = mix(c, rgb(0xe9dfc2), k * step(0.004, 0.035, x - 0.185) * 0.75)
        palm = step(0.004, 0.012, z) * step(0.100, 0.090, x)
        c = mix(c, G.hide(rgb(0x3a2a1c), Q, h, 122), palm)
        vein = line(noise(Q, 38, 123), 0.07) * (z < 0) * (x < 0.09) * ~e
        return coat(Q, mix(c, rgb(0xffd878), vein * 0.8), r * (1 - palm) + 0.7 * palm, 0.92 * (1 - palm), glow=np.maximum(vein * 0.35, e * 0.22))
    parts = glove(f, paint, 560, k=1.02, thick=1.14, slim=1.16, wide=1.08, over=over, step_=0.0028)

    def ch(u, v, fine):
        q = v * 3 % 1
        return 0.006 + 0.016 * (1 - v) + 0.007 * (1 - q) ** 1.2 * step(0.0, 0.06, q) - 0.004 * step(0.97, 1.0, v)

    def cp(u, v, P, n, h):
        q = v * 3 % 1
        c, r = G.metal(P, np.clip(h, -0.4, 0.4), 1.2, 124, GILT, GILT_DARK)
        c = mix(c, GILT_DARK * 0.7, step(0.10, 0.0, q) * 0.9)
        c = mix(c, GILT_DARK, line(q - 0.34, 0.035) * 0.7 + line((u * 26 % 1) - 0.5, 0.12) * line(q - 0.20, 0.08) * 0.8)
        return coat(P, c, r, 0.92)
    parts += cuff('vambrace', f, 0.30, 1.03, ch, cp, (18, 9))
    return parts, hands_gone(f, parts, 0.30)


# ------------------------------------------------------------------ feet
FEET = {f'{n}_{s}' for n in ('foot', 'toe') for s in 'LR'}
SHINS = {'shin_L', 'shin_R', 'thigh_L', 'thigh_R'}


def shoe(f, color, dark, repaint=None, more=None, top=0.125, straps=(), cap=None, budget=300, seed=131, sole=1.0, k=1.0, wide=1.0):
    """The foot of a boot, from the pattern every hero's boots are cut from."""
    out = G.boots(f.J, color, dark, k=f.foot * k, top=top, wide=f.broad * wide, budget=(budget, 0), cap=cap, straps=straps, seed=seed, more=more, density=0.95, sole=sole, dust=rgb(0x54483a))
    ax, kk = float(f.J['ankle_L'].x), f.foot * k

    def change(d, P):
        n = len(P)
        d = dict(d, trim=np.zeros(n), glow=np.zeros(n))
        q = np.stack([(P[:, 0] - ax) / (kk * f.broad * wide), P[:, 1] / kk, P[:, 2] / kk], 1)
        return repaint(d, P, q) if repaint else d
    for p in out:
        p.truth = retold(p.truth, change) if p is out[0] else out[0].truth
    return out


def shaft(name, f, t1, height, paint, grid=(16, 5), t0=0.03, top=None, **kw):
    """The leg of a boot, from the ankle up to `t1` of the way to the knee."""
    R = f.shin()
    p = ring(name + '_L', R, lambda u: (np.full_like(u, t0), np.full_like(u, t1) + (top(u) if top else 0)), height, grid, paint, [('shin_L', 1.0), ('foot_L', 0.8)], adjacent=True, **kw)
    return [p, other(p)]


def feet_gone(f, parts, top):
    z = f.shin().at(0.0, top)[0][2]
    return f.tris(FEET) | f.under(parts, SHINS, 0.07, lambda m: m[2] < z) | f.tris({'shin_L', 'shin_R'}, lambda m: m[2] < f.j('ankle_L')[2] + 0.012)


HIDE_, HIDE_DARK, FUR, BONE = rgb(0x6d4c30), rgb(0x2a1a0f), rgb(0xa8926c), rgb(0xd8ccae)


def hunter_boots(f):
    """Two hides sewn over each other, fur turned out at the top, straps through rings, and the claws of the last thing caught."""
    def claws(s, Q):
        for x, l in ((-0.024, 0.026), (0.004, 0.032), (0.031, 0.025)):
            s = np.minimum(s, C.chain(Q, ((x, -0.196, 0.046), (x, -0.214, 0.050), (x, -0.214 - l * 0.7, 0.030)), (0.0085, 0.0066, 0.0010), 0.003))
        return s

    def foot(d, P, q):
        x, y, z = q.T
        claw = step(-0.206, -0.212, y) * (z > 0.02)
        c = mix(d['col'], BONE * (0.8 + 0.3 * noise(P, 160, 141))[:, None], claw)
        seam = line(z - 0.048 - 0.25 * np.clip(y + 0.12, 0, 0.1), 0.0022) * (((y / 0.011) % 1) < 0.62) * (z > 0.03)
        return dict(d, col=mix(c, BONE * 0.8, seam * 0.8))
    parts = shoe(f, HIDE_, HIDE_DARK, foot, claws, straps=((0.092, -0.010),), budget=330, seed=142)
    T = 0.80
    F = S.Folds()
    for i, (u, v) in enumerate(((0.1, 0.05), (0.6, 0.07), (0.3, 0.10), (0.85, 0.12))):
        F.add([(u * 0.36 - 0.05, v * 1.0), (u * 0.36, v + 0.01), (u * 0.36 + 0.05, v)], 0.013, 0.0045, 1.0, (0.4, 0.4))

    def ch(u, v, fine):
        return 0.007 + 0.006 * v + F(u * 0.36, v * 0.30, wrap=0.36) + (0.0007 * noise(np.stack([u * 60, v * 45, u * 0], 1), 1.0, 143) if fine else 0) - (0.0014 * line(wrap(TAU * u + math.pi - 0.9), 0.05) if fine else 0)

    def cp(u, v, P, n, h):
        a = wrap(TAU * u + math.pi)
        c = G.hide(HIDE_, P, h, 144, 0.9, 0.9)
        c = mix(c, G.hide(HIDE_ * 0.62, P, h, 145, 0.9, 0.9), step(0.88, 0.92, a) * step(2.6, 2.5, a))
        lace = line(a - 0.9, 0.16) * (np.abs((v * 11 % 1) - 0.5) < 0.17)
        return coat(P, mix(c, BONE * 0.75, lace * 0.9), 0.68)
    parts += shaft('shaft', f, T, ch, cp, (16, 5))
    R = f.shin()
    for i, t in enumerate((0.27, 0.55)):
        at = 0.0165 + 0.006 * t / T
        s = strap(f'strap_{i}_L', R, lambda u, t=t: t + 0.012 * np.cos(TAU * u), 0.0115, rgb(0x3b2416), 146 + i, [('shin_L', 1.0)], (16, 2), lift=at, thick=0.004)
        q = R.at(0.55, t - 0.008, at + 0.005)[0]
        out = R.way(0.55)

        def loop(P, q=q, out=out):
            X = C.turned(P, q, G.frame(out, (0, 0, 1)))
            return C.hoop(X, 0.0145, 0.0036)

        def lp(Q, N, b, i=i):
            h = np.clip(b * 0.004, -0.4, 0.4)
            return coat(Q, np.repeat(GREY[None], len(Q), 0), 0.4, 0.9, trim=1.0, h=h, seed=148 + i)
        g = lump(f'loop_{i}_L', loop, q - 0.022, q + 0.022, 0.0022, lp, 'shin_L', 56, density=1.1, smart=80)
        parts += both([s, g])

    # Fur, turned out: tufts in two rows, longest at the front.
    def tuft(u, v, fine):
        k = u * 15
        s = np.abs((k % 1) - 0.5) * 2
        body_ = 0.016 + 0.013 * np.sin(np.pi * np.clip(v, 0, 1)) ** 0.7
        hair = 0.0022 * np.sin(u * TAU * 75 + 5 * np.sin(v * 7 + np.floor(k))) if fine else 0
        return body_ + 0.006 * (1 - s) * (1 - v) + hair + 0.010 * step(0.2, 0.0, v)

    def fp(u, v, P, n, h):
        s = np.sin(u * TAU * 75 + 5 * np.sin(v * 7 + np.floor(u * 15))) * 0.5 + 0.5
        c = mix(np.repeat((FUR * 0.55)[None], len(P), 0), FUR * 1.35, s * 0.8 + 0.2 * v)
        c = c * (0.62 + 0.38 * step(0.0, 0.5, v))[:, None]
        return coat(P, c * (1 + 0.25 * noise(P, 60, 149))[:, None], 0.96)
    low = lambda u: T - 0.105 - 0.055 * (1 - np.abs(((u * 15) % 1) - 0.5) * 2) - 0.020 * np.sin(u * TAU * 3)
    p = ring('fur_L', R, lambda u: (low(u), np.full_like(u, T + 0.045)), tuft, (30, 3), fp, [('shin_L', 1.0)], density=0.9)
    parts += [p, other(p)]
    return parts, feet_gone(f, parts, T - 0.03)


BARK, BARK_DARK, ROOT, LEAF = rgb(0x5d4e38), rgb(0x221a10), rgb(0x94795a), rgb(0x5c8a35)


def bark(P, h, seed, base=BARK):
    ridge = np.abs(noise(P * [1, 1, 0.22], 95, seed)) + 0.5 * np.abs(noise(P * [1, 1, 0.3], 190, seed + 1))
    c = mix(np.repeat(np.asarray(base)[None], len(P), 0), BARK_DARK, step(0.30, 0.05, ridge) * 0.85)
    c = mix(c, base * 1.7, np.clip(h * 1.5, 0, 0.5))
    return mix(c, rgb(0x4d6a34), np.clip(rough_noise(P, 26, seed + 2) * 1.3 - 0.25, 0, 0.55))


def root_greaves(f):
    """Bark grown to the leg, roots that climbed it and held; at the top it still puts out leaves."""
    def toes(s, Q):
        for x, l, up in ((-0.030, 0.030, 0.010), (0.004, 0.046, 0.016), (0.036, 0.030, 0.008)):
            s = C.melt(s, C.chain(Q, ((x * 0.7, -0.120, 0.064), (x, -0.185, 0.044), (x * 1.15, -0.205 - l, 0.022 + up)), (0.0140, 0.0125, 0.0022), 0.004), 0.006)
        return s

    def foot(d, P, q):
        c = bark(P, np.zeros(len(P)), 151, ROOT * 0.85)
        sole = step(0.022, 0.018, q[:, 2])
        return dict(d, col=mix(c, BARK_DARK, sole * 0.8), rough=np.full(len(P), 0.92), metal=np.zeros(len(P)))
    parts = shoe(f, BARK, BARK_DARK, foot, toes, budget=330, seed=152)
    T = 0.80
    R = f.shin()

    def ch(u, v, fine):
        P = np.stack([np.sin(TAU * u) * 0.05, np.cos(TAU * u) * 0.05, v * 0.34], 1)
        return 0.007 + 0.005 * v + 0.0025 * np.sin(u * TAU * 7) + (0.0026 * np.abs(noise(P * [1, 1, 0.22], 95, 153)) if fine else 0)

    def cp(u, v, P, n, h):
        return coat(P, bark(P, h, 154), 0.94)
    top = lambda u: 0.035 * np.sin(TAU * u * 5) + 0.02 * np.sin(TAU * u * 3 + 1)
    parts += shaft('bark', f, T, ch, cp, (18, 4), top=top)

    def rp(u, v, P, n, h):
        c = bark(P, h, 155, ROOT)
        vein = line(wrap(TAU * u) - 0.5 * np.sin(v * 17), 0.30) * step(0.06, 0.14, v) * step(0.95, 0.80, v) * step(0.0, 0.25, np.sin(v * 41 + 1))
        return coat(P, c, 0.88 - 0.4 * vein, trim=vein, h=h, seed=156)
    bump = lambda u, v, fine: 0.0016 * np.sin(v * 23 + np.sin(u * TAU)) + (0.0010 * noise(np.stack([u * 5, v * 60, u * 0], 1), 1.0, 157) if fine else 0)
    for i, (q0, q1, w) in enumerate(((-1.1, 0.95, 0.0150), (1.15, -0.75, 0.0130), (2.7, 1.5, 0.0120))):
        ts = np.linspace(0.03, T + 0.05 - 0.03 * i, 11)
        path = [R.at(q0 + (q1 - q0) * flat_(t / T) + 0.20 * math.sin(t * 13 + i * 2), t, 0.011 + 0.004 * math.sin(t * 17 + i))[0] for t in ts]
        r = [w * x for x in (1.5, 1.25, 0.95, 1.12, 0.90, 1.05, 0.85, 0.95, 0.75, 0.62, 0.30)]
        p = rod(f'root_{i}_L', path, r, (5, 13), rp, [('shin_L', 1.0), ('foot_L', 0.8)], bump, hint=(0.3, -1, 0.1), adjacent=True, density=0.9)
        parts += [p, other(p)]
    # Leaves: a stem and two halves, folded along the middle.
    for i, (q, t, s, tilt) in enumerate(((0.35, T + 0.01, 0.074, 0.35), (-0.55, T + 0.02, 0.066, 0.10), (1.25, T - 0.02, 0.064, 0.55), (-1.45, T - 0.04, 0.058, 0.45), (0.85, T - 0.17, 0.050, 0.8), (-0.95, T - 0.30, 0.040, 0.9))):
        o, w = R.at(q, t, 0.018)[0], R.way(q)
        along = w * math.sin(0.55 + tilt) + R.d * math.cos(0.55 + tilt)
        across = np.cross(along, w)
        across /= np.linalg.norm(across)
        up = np.cross(across, along)

        def leaf(u, v, fine, o=o, along=along, across=across, up=up, s=s):
            wd = 0.36 * np.sin(np.pi * np.clip(v, 0, 1) ** 0.75) ** 0.9
            x = (u - 0.5) * 2
            return o + np.outer(v * s, along) + np.outer(x * wd * s, across) + np.outer((np.abs(x) * wd * 0.45 - 0.35 * v * v + (0.03 * np.sin(np.abs(x) * 5 - v * 24) if fine else 0)) * s, up)

        def lp(u, v, P, n, h, i=i):
            x = np.abs(u - 0.5) * 2
            c = mix(np.repeat((LEAF * (0.8 + 0.12 * i))[None], len(P), 0), LEAF * 1.9, line(x, 0.12) * 0.8 + 0.35 * line(np.sin(x * 5 - v * 24), 0.35))
            return coat(P, mix(c, rgb(0x2c4a1c), step(0.6, 1.0, x) * 0.6), 0.7)
        g = panel(f'leaf_{i}_L', leaf, (2, 3), (s * 0.7, s), lp, [('shin_L', 1.0)], lambda P, w=w: np.tile(w + [0, 0, 0.6], (len(P), 1)), density=1.2)
        parts += [g, other(g)]
    return parts, feet_gone(f, parts, T - 0.05)


def flat_(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


NIGHT, NIGHT_DARK, RIFT = rgb(0x443a63), rgb(0x120e20), rgb(0x9a6bff)


def void_treads(f):
    """Plate the color of a sky without stars, cracked where it bends, and light in the cracks; blades stand off it as if the wind had them."""
    def foot(d, P, q):
        x, y, z = q.T
        c, r = steel(P, np.zeros(len(P)), 161, NIGHT, NIGHT_DARK)
        lame = ((y + 0.02) / 0.034) % 1.0
        c = mix(c, NIGHT_DARK, line(np.minimum(lame, 1 - lame), 0.08) * (y < -0.02) * (z > 0.03) * 0.9)
        crack = line(noise(P, 44, 162), 0.085) * step(-0.1, 0.3, noise(P, 14, 163)) * (z > 0.024)
        sole = step(0.0200, 0.0175, z) * step(0.0085, 0.0110, z) * 0.8
        lit = np.maximum(crack, sole)
        return dict(d, col=mix(c, mix(np.repeat(RIFT[None], len(P), 0), np.ones(3), 0.12), lit), rough=r, metal=0.9 * (1 - lit), glow=lit * 0.65)

    def spur(s, Q):
        s = np.minimum(s, C.limb(Q, (0, -0.045, 0.100), (0, -0.150, 0.078), 0.0090, 0.0010, 0.45, (1, 0, 0)))
        return np.minimum(s, C.limb(Q, (0, 0.060, 0.060), (0, 0.125, 0.105), 0.0110, 0.0008, 0.45, (1, 0, 0)))
    parts = shoe(f, NIGHT, NIGHT_DARK, foot, spur, budget=350, seed=164)
    T = 0.84
    R = f.shin()

    def ch(u, v, fine):
        a = wrap(TAU * u + math.pi)
        rim = 0.012 * step(0.86, 0.97, v)
        mid = 0.006 * np.exp(-((v - 0.80) / 0.022) ** 2)
        return 0.008 + 0.006 * v + rim + mid + 0.008 * np.exp(-(a / 0.22) ** 2) * step(0.02, 0.2, v) + (0.0008 * noise(np.stack([u * 40, v * 30, u * 0], 1), 1.0, 165) - 0.0016 * line((v * 5 % 1) - 0.5, 0.05) * (v < 0.72) if fine else 0)

    def cp(u, v, P, n, h):
        a = wrap(TAU * u + math.pi)
        c, r = steel(P, h, 166, NIGHT, NIGHT_DARK)
        c = mix(c, NIGHT_DARK, line((v * 5 % 1) - 0.5, 0.05) * (v < 0.72) * 0.9)
        c = mix(c, NIGHT * 2.1, step(0.95, 0.99, v) * 0.7 + line(v - 0.80, 0.012) * 0.5)
        crack = line(noise(P * [1, 1, 0.7], 40, 167), 0.080) * step(-0.05, 0.35, noise(P, 12, 168)) * (v < 0.76)
        slit = line(a, 0.075) * step(0.10, 0.18, v) * step(0.70, 0.60, v)
        lit = np.maximum(crack, slit)
        return coat(P, mix(c, mix(np.repeat(RIFT[None], len(P), 0), np.ones(3), 0.25), lit), r, 0.9 * (1 - lit), glow=lit * 0.75)
    parts += shaft('greave', f, T, ch, cp, (18, 6))
    # Blades: they stand clear of the leg and point back.
    for i, (q, t, l, up) in enumerate(((1.75, 0.18, 0.105, 0.35), (1.95, 0.42, 0.090, 0.55), (0.0, 0.70, 0.115, 1.9))):
        o, w = R.at(q, t, 0.016)[0], R.way(q)
        back = np.array([0, 1.0, 0]) if i < 2 else np.array([0, -0.18, 0])
        d = back + np.array([0, 0, up]) + w * (0.42 if i < 2 else 0.10)
        d /= np.linalg.norm(d)
        flat = np.cross(d, w)
        flat /= np.linalg.norm(flat)

        def blade(u, v, fine, o=o, d=d, flat=flat, w=w, l=l):
            x = (u - 0.5) * 2
            wd = 0.021 * (1 - np.clip(v, 0, 1) ** 1.8) * (0.55 + 0.45 * step(0, 0.25, v))
            return o + np.outer(v * l, d) + np.outer(x * wd, flat) + np.outer(0.006 * (1 - np.abs(x)) * (1 - v), w)

        def bp(u, v, P, n, h, i=i):
            x = np.abs(u - 0.5) * 2
            c, r = steel(P, h, 169 + i, NIGHT * 1.5, NIGHT_DARK)
            edge = step(0.72, 0.90, x)
            return coat(P, mix(c, mix(np.repeat(RIFT[None], len(P), 0), np.ones(3), 0.35), edge), r, 0.9 * (1 - edge), glow=edge * 0.9)
        g = panel(f'blade_{i}_L', blade, (4, 4), (0.042, l), bp, [('shin_L', 1.0)], lambda P, w=w: np.tile(w, (len(P), 1)), density=1.0)
        parts += [g, other(g)]
    return parts, feet_gone(f, parts, T - 0.03)


# ------------------------------------------------------------------ neck
def collarline(f, extra=(), drop=0.115, n=13):
    """How a chain lies on the chest, over whatever is there: from beside the neck down to where the pendant hangs."""
    trees = [f.b.tree(TORSO, off=f.loose() if extra else frozenset())[0]] + ([f.tree_of(extra)] if extra else [])
    neck = f.j('neck')[2]
    out = []
    for i in range(n):
        s = i / (n - 1) * 2 - 1
        a = s * 1.75
        z = neck + 0.026 - (drop + 0.026) * (1 - abs(s) ** 1.25) ** 0.85
        w = V((math.sin(a), -math.cos(a), 0))
        far = 6.0
        r = 0.05
        for t in trees:
            h = t.ray_cast(V((0, 0, z * 10)) + w * far, -w, far)
            if h[0] is not None:
                r = max(r, (far - h[3]) / 10)
        out.append([a, z, min(r, f.trunk.r(a, f.trunk.t(z)) + (0.052 if extra or not f.loose(False) else 0.12))])
    r = [q[2] for q in out]
    r = [max(r[i], (r[max(i - 1, 0)] + r[min(i + 1, n - 1)]) / 2) for i in range(n)]
    return [np.array([math.sin(a) * (x + 0.007), -math.cos(a) * (x + 0.007), z]) for (a, z, _), x in zip(out, r)]


def grown(p, c, k):
    """A part made larger from `c`, its paint with it."""
    c, m, was = np.asarray(c, float), p.lods[0], p.truth
    p.lods = [S.Mesh(c + (m.v - c) * k, m.f, [[(a * k, b * k) for a, b in u] for u in m.uv]), None]

    def truth(P, N, UV):
        d = was(c + (P - c) / k, N, UV / k)
        return dict(d, pos=c + (d['pos'] - c) * k)
    p.truth = truth
    return p


def pendant(f, make, r, drop=0.115, **kw):
    """The parts of an amulet, and how they lie over something else: `over(parts of the piece)` gives the corners of each."""
    links = lambda path: chain('chain', path, r, f.follow({'chest', 'neck'}, 0.02), 171, (4, 24), **kw)
    path = collarline(f, (), drop)
    low = path[len(path) // 2]
    parts = [links(path)] + [grown(p, low, 1.22) for p in make(low + [0, -0.004, 0])]

    def over(extra):
        p = collarline(f, extra, drop)
        return [links(p).lods[0].v] + [q.lods[0].v + (p[len(p) // 2] - low) for q in parts[1:]]
    return parts, over


def ember_locket(f):
    """A round locket, its door open; inside, the coals of somebody's hearth."""
    def make(p):
        r = 0.0285
        c = p + [0, -0.010, -r - 0.004]
        F = G.frame((0, -1, 0.12), (1, 0, 0))
        door = G.frame((0.72, -0.70, 0.12), (1, 0, 0))
        c2 = c + np.array([r + 0.0125, -0.006, 0.0])

        def fld(P):
            q, d = C.turned(P, c, F), C.turned(P, c2, door)
            s = C.drum(q, r, 0.0085, 0.003)
            s = C.carve(s, C.drum(q - np.float32([0, 0, 0.009]), r * 0.78, 0.008, 0.002), 0.001)
            s = np.minimum(s, C.hoop(q - np.float32([0, 0, 0.0070]), r * 0.93, 0.0026))
            for i in range(9):
                a = i * 2.4
                k = r * 0.62 * math.sqrt((i + 0.4) / 9)
                s = np.minimum(s, C.ball(q, (math.cos(a) * k, math.sin(a) * k, 0.0025), (0.0060, 0.0056, 0.0045)))
            s = np.minimum(s, C.drum(d, r * 0.88, 0.0028, 0.0014))
            s = np.minimum(s, C.hoop(d - np.float32([0, 0, 0.0020]), r * 0.80, 0.0018))
            house = np.maximum(np.maximum(np.abs(d[:, 0]) - 0.0085, np.abs(d[:, 1] + 0.004) - 0.0075), -d[:, 2])
            roof = np.maximum(np.abs(d[:, 0]) * 0.75 + d[:, 1] - 0.0135, 0.002 - d[:, 1])
            s = np.minimum(s, np.maximum(np.minimum(house, roof), np.abs(d[:, 2] - 0.002) - 0.0028))
            return np.minimum(s, C.hoop(C.turned(P, c + [0, 0, r + 0.004], G.frame((1, 0, 0), (0, 0, 1))), 0.0050, 0.0020))

        def paint(Q, N, b):
            q = C.turned(Q, c, F)
            h = np.clip(b * 0.003, -0.4, 0.4)
            col, ro = G.metal(Q, h, 1.2, 172, rgb(0xa9682c), rgb(0x3c1e0a))
            rr = np.hypot(q[:, 0], q[:, 1])
            hot = (rr < r * 0.76) * (q[:, 2] > -0.004) * (np.abs(q[:, 2]) < 0.0105)
            t = np.clip(0.55 + 0.6 * noise(Q, 240, 173), 0, 1)
            fire = mix(np.repeat(rgb(0xd23c08)[None], len(Q), 0), rgb(0xffc060), t)
            return coat(Q, mix(col, fire, hot), ro, 0.9 * (1 - hot), glow=hot * (0.45 + 0.55 * t), trim=(np.abs(rr - r * 0.93) < 0.0040) * (q[:, 2] > 0.004) * (np.abs(q[:, 2]) < 0.012) * 1.0, h=h, seed=174)
        return [lump('locket', fld, c - [0.040, 0.030, 0.040], c + [0.072, 0.030, 0.046], 0.0026, paint, 'chest', 210, smart=55, density=1.7)]
    return pendant(f, make, 0.0050)


def tidewater_charm(f):
    """A drop of glass under a scallop, with a tide in it and something that swims; a wet cord, and pearls."""
    def make(p):
        c = p + [0, -0.012, -0.046]

        def drop(P):
            q = P - c.astype(np.float32)
            return C.melt(C.ball(q, (0, 0, 0), (0.0235, 0.0165, 0.0235)), C.limb(q, (0, 0, 0.014), (0, 0, 0.034), 0.0120, 0.0040), 0.010)

        def shell(P):
            q = P - c.astype(np.float32) - np.float32([0, -0.002, 0.036])
            a = np.arctan2(q[:, 0], -q[:, 2] + 0.012)
            return C.ball(q, (0, 0, 0), (0.0205, 0.0115, 0.0150)) - 0.0016 * np.abs(np.cos(a * 7))

        def fld(P):
            s = np.minimum(drop(P), shell(P))
            q = P - c.astype(np.float32)
            for x, z in ((-0.030, 0.049), (0.030, 0.049)):
                s = np.minimum(s, C.ball(q, (x, 0.004, z), 0.0072))
            return s

        def paint(Q, N, b):
            q = Q - c
            sh = shell(Q.astype(np.float32)) < 0.0010
            pearl = (np.abs(np.abs(q[:, 0]) - 0.030) < 0.0080) & (q[:, 2] > 0.040)
            a = np.arctan2(q[:, 0], -(q[:, 2] - 0.036) + 0.012)
            cs = mix(np.repeat(rgb(0xd9cdb8)[None], len(Q), 0), rgb(0x8a6f5c), step(0.75, 0.2, np.abs(np.cos(a * 7))) * 0.8)
            level = q[:, 2] < 0.0085 + 0.0016 * np.sin(q[:, 0] * 420)
            water = mix(np.repeat(rgb(0x2fc7d6)[None], len(Q), 0), rgb(0x0d5e78), np.clip(-q[:, 2] / 0.024, 0, 1))
            fx, fz = (q[:, 0] + 0.002) / 0.0105, (q[:, 2] + 0.004 - 0.12 * q[:, 0]) / 0.0046
            fish = np.maximum(step(1.05, 0.9, np.sqrt(fx ** 2 + fz ** 2)), (np.abs(fx - 1.25) < 0.35) * (np.abs(fz) < (fx - 0.85) * 1.6))
            foam = line(q[:, 2] - 0.0085 - 0.0016 * np.sin(q[:, 0] * 420), 0.0014)
            g = np.where(level[:, None], water, rgb(0x1b3038))
            g = mix(mix(g, rgb(0x062430), fish * level), rgb(0xe8ffff), np.maximum(foam, step(0.0040, 0.0022, np.hypot(q[:, 0] + 0.0105, q[:, 2] - 0.0095))))
            col = np.where(sh[:, None], cs, np.where(pearl[:, None], rgb(0xe6e2dc) * 0.95, g))
            wet = ~(sh | pearl)
            return coat(Q, col, np.where(sh, 0.55, 0.12), 0.0, glow=wet * level * (1 - fish) * 0.75, trim=(sh * line(q[:, 2] - 0.047, 0.0028)), h=0 * a, seed=176)
        return [lump('drop', fld, c - [0.040, 0.026, 0.028], c + [0.040, 0.026, 0.060], 0.0026, paint, 'chest', 230, smart=55, density=1.7)]
    return pendant(f, make, 0.0042, cord=rgb(0x7fa8a4))


def last_breath(f):
    """A capsule of old glass in a cage of ivory, sealed in red wax; what is in it still moves."""
    def make(p):
        c = p + [0, -0.012, -0.044]

        def fld(P):
            q = P - c.astype(np.float32)
            glass = C.limb(q, (0, 0, -0.014), (0, 0, 0.016), 0.0145, 0.0125)
            s = glass
            a = np.arctan2(q[:, 1], q[:, 0])
            r = np.hypot(q[:, 0], q[:, 1])
            z = q[:, 2]
            prof = 0.0185 * np.sqrt(np.clip(1 - (z / 0.036) ** 2, 0, 1)) + 0.0010
            for k in range(4):
                d = np.abs(wrap(a - math.pi / 4 - k * math.pi / 2)) * np.maximum(r, 0.004)
                s = np.minimum(s, np.maximum(np.sqrt(d ** 2 + (r - prof) ** 2) - 0.0036, np.abs(z) - 0.035))
            s = np.minimum(s, C.limb(q, (0, 0, 0.030), (0, 0, 0.040), 0.0090, 0.0045))
            s = np.minimum(s, C.limb(q, (0, 0, -0.030), (0, 0, -0.043), 0.0080, 0.0012))
            seal = C.turned(P, c + [0.0, -0.0170, 0.014], G.frame((0, -1, 0.2), (1, 0, 0)))
            return np.minimum(s, C.drum(seal, 0.0098, 0.0030, 0.0020) + 0.0006 * np.sin(np.arctan2(seal[:, 1], seal[:, 0]) * 5))

        def paint(Q, N, b):
            q = Q - c
            h = np.clip(b * 0.003, -0.4, 0.4)
            a, r, z = np.arctan2(q[:, 1], q[:, 0]), np.hypot(q[:, 0], q[:, 1]), q[:, 2]
            glass = C.limb(q.astype(np.float32), (0, 0, -0.014), (0, 0, 0.016), 0.0145, 0.0125) < 0.0007
            seal = np.hypot(q[:, 0], z - 0.014) < 0.0106
            seal &= q[:, 1] < -0.0145
            ivory = mix(np.repeat(rgb(0xd9cba6)[None], len(Q), 0), rgb(0x6a5436), np.clip(0.25 + 0.6 * noise(Q * [1, 1, 0.3], 260, 177) - h * 2, 0, 0.8))
            wisp = line(q[:, 0] - 0.0085 * np.sin(z * 190 + 0.6), 0.0036) * (np.abs(z) < 0.024)
            g = mix(np.repeat(rgb(0x27383f)[None], len(Q), 0), rgb(0xc9fff4), wisp)
            met = (z > 0.029) | (z < -0.0295)
            mc, mr = G.metal(Q, h, 1.2, 178, BRASS, BRASS_DARK)
            wax = mix(np.repeat(rgb(0x9a1a20)[None], len(Q), 0), rgb(0x4a0a0e), np.maximum(line(q[:, 0] - (z - 0.014), 0.0016), line(q[:, 0] + (z - 0.014), 0.0016)) * (np.hypot(q[:, 0], z - 0.014) < 0.006))
            col = np.where(met[:, None], mc, np.where(glass[:, None], g, ivory))
            col = np.where(seal[:, None], wax, col)
            on = glass & ~seal & ~met
            return coat(Q, col, np.where(met, mr, np.where(on, 0.12, 0.6)), met * 0.9, glow=on * wisp * 0.95)
        return [lump('capsule', fld, c - [0.026, 0.026, 0.047], c + [0.026, 0.026, 0.047], 0.0031, paint, 'chest', 240, smart=55, density=1.7)]
    return pendant(f, make, 0.0050, trim=False)


# ------------------------------------------------------------------ finger
def finger(f):
    """Where a ring sits: on the first joint of the left forefinger, wide enough for a glove."""
    b = f.b
    p, e = f.j('knuckle_L'), None
    p, e = np.array(b.at('index_01_L')) / 10, np.array(b.at('index_02_L')) / 10
    d = (e - p) / np.linalg.norm(e - p)
    n = -np.array(f.J.palm_normal, float)
    F = G.frame(d, n)                                                          # x: the back of the finger, z: along it
    c = p + (e - p) * 0.46
    t = b.tree({'index_01_L', 'index_02_L', 'hand_L'})
    r = [b.out(V(c * 10), V(F[:, 0] * math.cos(q) + F[:, 1] * math.sin(q)), t, 0.5) for q in np.linspace(0, TAU, 8, False)]
    r = [x / 10 for x in r if x]
    return c, F, float(np.clip(np.median(r) if r else 0.011, 0.0085, 0.0125)) * 1.16 + 0.0010


def on_finger(f, name, fld, paint, budget, e):
    c, F, r = finger(f)
    p = lump(name, lambda P: fld(C.turned(P, c, F), r), c - e, c + e, 0.0021, lambda Q, N, b: paint(C.turned(Q, c, F), r, Q, N, np.clip(b * 0.002, -0.4, 0.4)), 'index_01_L', budget, smart=60, density=1.7)
    return [p]


def harvest_ring(f):
    def fld(q, r):
        s = C.hoop(q, r + 0.0010, 0.0026, 1.5)
        a = np.arctan2(q[:, 1], q[:, 0])
        k = np.abs(np.sin(a * 11))
        s = np.minimum(s, np.maximum(C.hoop(q, r + 0.0034, 0.0022 + 0.0016 * k, 1.3), np.abs(a) - 1.5))
        return np.minimum(s, C.ball(q, (r + 0.0062, 0, 0), (0.0046, 0.0060, 0.0060)))

    def paint(q, r, Q, N, h):
        c, ro = G.metal(Q, h, 1.2, 181, GILT, GILT_DARK)
        st = np.linalg.norm((q - [r + 0.0062, 0, 0]) / [0.0046, 0.0060, 0.0060], axis=1) < 1.12
        g = mix(np.repeat(rgb(0xc2441a)[None], len(Q), 0), rgb(0xffb070), step(0.0025, 0.0010, np.hypot(q[:, 1] - 0.0018, q[:, 2] - 0.0018)))
        ear = np.hypot(q[:, 0], q[:, 1]) > r + 0.0036
        return coat(Q, np.where(st[:, None], g, c), np.where(st, 0.12, ro), 0.9 * ~st, trim=(ear & ~st) * 1.0, h=h, glow=st * 0.25, seed=182)
    return on_finger(f, 'ring', fld, paint, 190, 0.030), set()


def duelist_band(f):
    def swords(q, r):
        s = np.full(len(q), 9.0)
        for k in (-1, 1):
            d = np.array([0, 0.80 * k, 0.60])
            o = np.array([r + 0.0045 + 0.0010 * k, 0, 0])
            s = np.minimum(s, C.limb(q, o - d * 0.0080, o + d * 0.0150, 0.0024, 0.0006))
            g = np.cross(d, [1, 0, 0])
            s = np.minimum(s, C.limb(q, o - d * 0.0060 - g * 0.0040, o - d * 0.0060 + g * 0.0040, 0.0013, 0.0013))
            s = np.minimum(s, C.limb(q, o - d * 0.0060, o - d * 0.0110, 0.0015, 0.0018))
        return s

    def fld(q, r):
        s = np.minimum(C.hoop(q - np.float32([0, 0, 0.0022]), r + 0.0010, 0.0017), C.hoop(q + np.float32([0, 0, 0.0022]), r + 0.0010, 0.0017))
        s = np.minimum(s, swords(q, r))
        return np.minimum(s, C.ball(q, (r + 0.0068, 0, 0), 0.0036))

    def paint(q, r, Q, N, h):
        c, ro = steel(Q, h, 183, rgb(0x9a9ca8), rgb(0x2c2d36))
        st = np.linalg.norm(q - [r + 0.0068, 0, 0], axis=1) < 0.0040
        g = mix(np.repeat(rgb(0xa3121f)[None], len(Q), 0), rgb(0xff9a9a), step(0.0022, 0.0008, np.hypot(q[:, 1] - 0.0012, q[:, 2] - 0.0012)))
        sw = swords(q.astype(np.float32), r) < 0.0006
        return coat(Q, np.where(st[:, None], g, c), np.where(st, 0.12, ro), 0.9 * ~st, trim=(sw & ~st) * 1.0, h=h, glow=st * 0.2, seed=184)
    return on_finger(f, 'band', fld, paint, 230, 0.032), set()


def convergence(f):
    def strands(q, r):
        a = np.arctan2(q[:, 1], q[:, 0])
        rr = np.hypot(q[:, 0], q[:, 1]) - r - 0.0020
        out = []
        for k in (0, math.pi):
            t = a * 6 + k
            out.append(np.hypot(rr - 0.0019 * np.cos(t), q[:, 2] - 0.0019 * np.sin(t)) * 0.8 - 0.0019)
        return out

    def fld(q, r):
        s = np.minimum(*strands(q, r))
        s = np.minimum(s, C.ball(q, (r + 0.0100, 0, 0), (0.0066, 0.0058, 0.0072)))
        for y, z in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
            s = np.minimum(s, C.chain(q, ((r + 0.0030, y * 0.0028, z * 0.0032), (r + 0.0098, y * 0.0050, z * 0.0056), (r + 0.0142, y * 0.0030, z * 0.0036)), (0.0013, 0.0012, 0.0006), 0.0006))
        return s

    def paint(q, r, Q, N, h):
        s1, s2 = strands(q, r)
        c1, r1 = G.metal(Q, h, 1.2, 185, GILT, GILT_DARK)
        c2, r2 = G.metal(Q, h, 1.2, 186, rgb(0x9fc4bf), rgb(0x24403f))
        st = np.linalg.norm((q - [r + 0.0100, 0, 0]) / [0.0066, 0.0058, 0.0072], axis=1) < 1.08
        n = noise(Q, 330, 187)
        g = mix(mix(np.repeat(rgb(0xe6efe8)[None], len(Q), 0), rgb(0x6fd9c0), np.clip(n * 1.6, 0, 1)), rgb(0xf0a08a), np.clip(-n * 1.6, 0, 1))
        c = np.where((s1 < s2)[:, None], c1, c2)
        return coat(Q, np.where(st[:, None], g, c), np.where(st, 0.12, np.where(s1 < s2, r1, r2)), 0.9 * ~st, glow=st * (0.40 + 0.3 * np.abs(n)))
    return on_finger(f, 'twist', fld, paint, 260, 0.036), set()


# ------------------------------------------------------------------ all of them
PIECES = {k.__name__: k for k in (vigil_hood, iron_brow, archivists_eye, guardian_plate, arcanist_mantle, colossus_cage, quick_wraps, smith_grips, harvest_hands,
                                  hunter_boots, root_greaves, void_treads, harvest_ring, duelist_band, convergence)}
NECK = {k.__name__: k for k in (ember_locket, tidewater_charm, last_breath)}
TRUNKS = ('guardian_plate', 'arcanist_mantle', 'colossus_cage')


def _own(k, parts):
    """A left and a right side share their paint; two pieces never do."""
    for p in parts:
        if p.share:
            p.share = f'{k}/{p.share}'


def everything(f, only=lambda k: True):
    """Every piece for one hero: name, parts, the triangles it covers, and the other ways it can lie ({name: its corners, part by part}).
    An amulet lies on the bare chest, and otherwise over each thing for the trunk."""
    trunks = {}
    for k, make in PIECES.items():
        if only(k) or (k in TRUNKS and any(only(n) for n in NECK)):
            parts, hide = make(f)
            _own(k, parts)
            if k in TRUNKS:
                trunks[k] = parts
            if only(k):
                yield k, parts, f.sleeved(hide) if k in PLATES else hide, {}
    for k, make in NECK.items():
        if only(k):
            parts, over = make(f)
            _own(k, parts)
            yield k, parts, set(), {f'{k}@{t}': over(x) for t, x in trunks.items()}
