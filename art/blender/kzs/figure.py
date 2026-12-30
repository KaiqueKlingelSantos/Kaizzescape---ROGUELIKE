"""What every sculpted hero has in common: a painted head, eyes, hands, legs, boots, belts, and how old metal, wood and leather are painted.

Each takes the measures and colors of one person; what makes a hero that hero (hair, cloth, props) is in heroes/sculpt/<hero>.py. Kaizz, the
approved prototype, keeps the versions of his own file, so that his model stays exactly the one that was approved.
Metres, z up, facing -y, left is +x.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

from . import clay as C
from . import head as H
from . import part as S
from .part import mix, noise, rgb, rough_noise, step


# ------------------------------------------------------------------ paint of materials
def metal(Q, b, k, seed, base, dark, rust=0.0, rust_color=rgb(0x6b3a20)):
    """Old metal: bright where hands rub it, dark in the corners, rust in the joints. Returns color and roughness."""
    n = rough_noise(Q, 45, seed)
    c = mix(np.repeat(np.asarray(base)[None], len(Q), 0) * (1 + 0.18 * n)[:, None], dark, np.clip(0.30 + 0.5 * n - b * k, 0, 1) * 0.75)
    r = 0.36 + 0.25 * np.clip(0.4 + n - b * k, 0, 1)
    if rust:
        w = np.clip(rust * (0.25 + 1.3 * rough_noise(Q, 26, seed + 3) - b * k * 1.4), 0, 0.85)
        c = mix(c, rust_color * (0.8 + 0.5 * noise(Q, 170, seed + 4))[:, None], w)
        r = r + 0.35 * w
    return c, r


def wood(Q, axis, b, k, seed, base, dark):
    axis = np.asarray(axis, float)
    ring = noise(Q - np.outer(Q @ axis, axis) * 0.92, 210, seed)
    c = mix(np.repeat(np.asarray(base)[None], len(Q), 0), dark, np.clip(0.42 + 0.55 * ring, 0, 1) * 0.8)
    c = mix(c, np.asarray(base) * 1.75, np.clip(b * k, 0, 0.6))
    return mix(c, np.asarray(dark) * 0.5, np.clip(-b * k, 0, 0.7))


def hide(base, P, h, seed=0, wear=0.8, dirt=0.7):
    """Leather: cloth's wear, without its thread, with a grain and pale scuffs on what stands out."""
    c = S.cloth(base, P, h, wear=wear, dirt=dirt, seed=seed)
    grain = noise(P, 230, seed + 2) * 0.5 + noise(P, 120, seed + 3) * 0.5
    scuff = np.clip(rough_noise(P * np.array([1, 1, 0.45]), 34, seed + 4) - 0.28, 0, 1) * 2.0 * np.clip(0.3 + h * 2, 0, 1)
    return mix(c * (1 + 0.10 * grain)[:, None], np.asarray(base) * 2.1 + 0.012, scuff * 0.55)


# ------------------------------------------------------------------ garments around the body
def ring_base(rows):
    """A garment around the body: rows of (z, half width, half depth, y of the middle). `u` from the back (0) over the left (0.25) to the front (0.5)."""
    R = S.rail(rows)

    def base(u, v):
        q = R(v)
        a = u * 2 * math.pi
        return np.stack([np.sin(a) * q[:, 1], np.cos(a) * q[:, 2] + q[:, 3], q[:, 0]], 1)
    return base


def open_base(rows, half_open):
    """The same, open in front: `u` from the edge on the hero's right front (0) round the back to the left one (1). `half_open(v)`: radians."""
    R = S.rail(rows)

    def base(u, v):
        q = R(v)
        g = half_open(v)
        a = math.pi + g + u * (2 * math.pi - 2 * g)                           # from the front, over the right, the back, to the left
        return np.stack([np.sin(a) * q[:, 1], np.cos(a) * q[:, 2] + q[:, 3], q[:, 0]], 1)
    return base


def lined(surf, name, v0, thick, grids, size, paint, weights, center, **kw):
    """The inside of an open garment from `v0` down: the same surface, `thick` nearer to the body's upright line."""
    def inner(u, v, fine):
        P = surf(np.clip(u, 0.002, 0.998), v0 + (0.995 - v0) * v, False)
        q = P - np.stack([np.zeros(len(u)), np.full(len(u), center), P[:, 2]], 1)
        return P - q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9) * thick
    return S.flip(S.sheet(name, inner, grids, size, paint, weights, **kw))


def seen_from(surf, side, grid=(12, 8)):
    """Marks a free surface (`closed=None`) so that its outer face is the one that looks along `side(points)`, whichever way it was walked."""
    probe = S.sheet('probe', surf, (grid, None), (0.1, 0.1), None, 'head').lods[0]
    P = np.array([probe.v[list(f)].mean(0) for f in probe.f])
    N = np.array([np.cross(probe.v[f[2]] - probe.v[f[0]], probe.v[f[-1]] - probe.v[f[1]]) for f in probe.f])
    surf.out = 1.0 if (N * side(P)).sum() * getattr(surf, 'out', 1.0) > 0 else -1.0
    return surf


def gem(name, c, w, h, weights, long=1.0, lean=(0, 0, 1.0), slot=1, n=6):
    """A cut stone that stands along `lean`, `h` over its girdle and `h * long` under it: light (slot 1) or the hero's own glow (slot 2)."""
    z_ = np.asarray(lean, float) / np.linalg.norm(lean)
    x_ = np.cross([0.31, 0.9, 0.2], z_)
    x_ /= np.linalg.norm(x_)
    y_ = np.cross(z_, x_)

    def surf(u, v, fine):
        a = u * 2 * math.pi
        z = np.interp(v, [0, 0.45, 1], [h, 0, -h * long])
        q = np.interp(v, [0, 0.45, 1], [0.02 * w, w, 0.02 * w])
        return np.asarray(c, float) + np.outer(np.sin(a) * q, x_) + np.outer(np.cos(a) * q, y_) + np.outer(z, z_)
    seen_from(surf, lambda P: P - np.asarray(c, float), (6, 4))
    return S.sheet(name, surf, ((n, 2), (4, 2)), (0.01, 0.01), None, weights, closed=None, slot=slot)


class Plait:
    """Three strands woven along a path (head units); `tie` is how often they cross. Gives the distance and where on which strand a point is."""

    def __init__(self, path, width, turns, up, n=84, taper=None):
        t = np.linspace(0, 1, n)
        P = S.rail([tuple(p) for p in path])(t)
        T = np.gradient(P, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        A = up(P)
        side = np.cross(T, A)
        side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
        lift = np.cross(side, T)
        w = width * (np.ones(n) if taper is None else np.interp(t, *taper))
        self.at, self.r, self.t, self.side, self.lift = [], [], [], [], []
        for k in range(3):
            q = 2 * math.pi * (turns * t + k / 3)
            self.at.append(P + side * (w * 0.56 * np.sin(q))[:, None] + lift * (w * 0.30 * np.sin(2 * q))[:, None])
            self.r.append(w * 0.46)
            self.t.append(t + k * 10)
            self.side.append(side)
            self.lift.append(lift)
        self.at, self.r, self.t, self.side, self.lift = (np.concatenate(x).astype(np.float32) for x in (self.at, self.r, self.t, self.side, self.lift))

    def near(self, P):
        P = P.astype(np.float32)
        d, k = np.full(len(P), 1e9, np.float32), np.zeros(len(P), np.int32)
        for i in range(0, len(P), 20000):
            q = P[i:i + 20000]
            e = np.sqrt(np.maximum((q * q).sum(1)[:, None] + (self.at ** 2).sum(1)[None] - 2 * q @ self.at.T, 0)) - self.r[None]
            k[i:i + 20000] = e.argmin(1)
            d[i:i + 20000] = e.min(1)
        return d, k

    def strands(self, P, k):
        """-1..1 across the fine hairs that run along the strand."""
        q = P - self.at[k]
        a = np.arctan2((q * self.lift[k]).sum(1), (q * self.side[k]).sum(1))
        return np.sin(a * 7 + self.t[k] * 55), a


def belt(name, z, rx, ry, cy, half, color, seed, lods, tilt=0.0, turn=0.0, thick=0.006, weights=(('hips', 1.0), ('spine', 1.0)), size=(0.9, 0.06), drop=None, stitch=None):
    """A leather belt round the hips."""
    def base(u, v):
        a = u * 2 * math.pi
        zz = z + (v - 0.5) * 2 * half + tilt * np.sin(a + turn)
        return np.stack([np.sin(a) * rx, np.cos(a) * ry + cy, zz + (drop(a) if drop else 0)], 1)

    def height(u, v, fine):
        e = np.minimum(v, 1 - v)
        return thick * step(0.0, 0.10, e) - 0.004 * step(0.10, 0.0, e) + 0.0015 * noise(np.stack([u * 40, v * 6, u * 0], 1), 1.0, seed) + (0.0012 * step(0.05, 0.02, np.abs(e - 0.17)) if fine else 0)

    def paint(u, v, P, n, h):
        e = np.minimum(v, 1 - v)
        c = mix(hide(color, P, h, seed, 0.5, 0.4), np.asarray(color) * 2.0 + 0.01, step(0.10, 0.03, e) * 0.5)
        if stitch is not None:
            c = mix(c, stitch, step(0.04, 0.015, np.abs(e - 0.17)) * ((u * 90 % 1) < 0.55) * 0.7)
        return dict(col=c, rough=0.58, metal=0.0)
    return S.sheet(name, S.drape(base, height, -1.0), lods, size, paint, list(weights), closed=True)


def tube_part(name, path, radii, lods, size, paint, weights, height=None, hint=(0, -1, 0), **kw):
    """A closed sleeve, strap or rod along a path."""
    b = S.tube(path, radii, hint)
    surf = S.drape(b, height or (lambda u, v, fine: 0 * u), 1.0)
    return S.sheet(name, surf, lods, size, paint, weights, closed=True, **kw)


# ------------------------------------------------------------------ head
@dataclass
class Person:
    face: H.Face
    unit: float                            # metres to a unit of the head (23 from chin to crown)
    at: tuple                              # where the chin's level meets the middle of the head
    skin: np.ndarray = None
    red: np.ndarray = None
    lip: np.ndarray = None
    hair: np.ndarray = None
    tired: float = 0.24                    # the shade under the eyes
    brow_weight: float = 0.60
    brow_arch: float = 1.25
    lash: float = 0.95
    freckles: float = 0.0
    iris: np.ndarray = None
    iris_dark: np.ndarray = None
    lid_shade: float = 0.6
    veins: float = 0.5
    glint: bool = False                    # the light of the eye is a small spark, as in anyone's, not a ring round the iris
    crease: float = 0.35                   # how dark the folds of the skin are
    clear: float = 0.0                    # the least light painted on the face, for a chin right over a scarf
    extra: dict = field(default_factory=dict)


def skull_weights(p: Person):
    """The face goes with the skull, whole: by distance alone the skin round the eyes would follow the neck a little and slide over the eyeballs
    when the head is bowed. From the jaw down the throat bends between head, neck and chest."""
    def rule(v):
        x, y, z = ((v[i] - p.at[i]) / p.unit for i in range(3))
        t = z - (0.3 + 0.32 * max(y + 2.0, 0.0))                               # over the line from the chin up to the nape
        h = min(max((t + 4.0) / 4.0, 0.0), 1.0)
        h = h * h * (3 - 2 * h)
        c = min(max((-1.5 - z) / 6.0, 0.0), 1.0) * 0.45
        return [('head', h), ('neck', (1 - h) * (1 - c)), ('chest', (1 - h) * c)]
    return rule


def head_part(p: Person, budget, shape=None, more=None, dense_at=(), keys=True, density=1.9, step_=0.22, lo=(-9.6, -13, -6.5), hi=(9.6, 11.5, 24), weights=None, mid=0.5):
    """The head. `shape(field)` changes the clay (a beard, a broken nose); `more(Q, N, b, c, rough)` paints over the skin and returns both."""
    f = p.face
    raw = H.field(f)
    fld = shape(raw) if shape else raw
    skin, red_c, lip = p.skin, p.red, p.lip

    def paint(Q, N, b):
        x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
        n = rough_noise(Q, 0.35, 3)
        c = np.repeat(skin[None], len(Q), 0) * (1 + 0.10 * n)[:, None]
        blob = lambda cx, cy, cz, r: np.exp(-(((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r)))
        tip = -f.nose[1] + 0.6
        red = 0.45 * blob(4.4, -6.2, 8.2, 2.2) + 0.5 * blob(0, tip, 7.6, 1.5) + 0.6 * blob(7.6, 1, 10.5, 2.2) + 0.2 * blob(0.6, -8.4, 1.4, 1.5)
        c = mix(c, red_c, np.clip(red, 0, 0.6))
        c = mix(c, skin * np.array([0.52, 0.42, 0.50]), p.tired * blob(3.2, -8.2, f.eye[1] - 1.35, 1.15) * (z < f.eye[1] - 0.5))
        if p.freckles:
            c = mix(c, red_c * 0.7, p.freckles * step(0.45, 0.7, noise(Q, 2.6, 21)) * (blob(3.6, -7, 9, 3.0) + blob(0, tip, 9, 2)))
        ex = x - f.eye[0]
        hi_, lo_ = H._lid_line(f, ex)
        near = (np.abs(ex) < f.open[0] + 0.25) & (y < f.eye_y)
        c = mix(c, p.hair * 0.35, near * step(0.42, 0.10, np.abs(z - f.eye[1] - hi_ - 0.08)) * p.lash)
        c = mix(c, skin * 0.42, near * step(0.3, 0.08, np.abs(z - f.eye[1] - lo_ + 0.05)) * (0.15 if f.smooth else 0.55))
        mw, mz = f.mouth
        t = x / mw
        dz = z - mz - f.smile * t * t
        if f.smooth:                                                           # lips that thin out to the corners, with a bow over the middle
            slim = 0.12 + 0.88 * np.sqrt(np.clip(1 - t * t, 0, 1))
            over = (f.lips[0] * 1.30 + 0.22 * np.exp(-((x - 0.50) / 0.36) ** 2)) * slim
            tall = np.where(dz > 0, dz / over, -dz / (f.lips[1] * 1.32 * slim))
        else:
            tall = np.where(dz > 0, dz / (0.52 + f.lips[0]), -dz / (0.58 + f.lips[1]))
        lips = (t < 1.02) * (y < -6.6) * step(1.02, 0.80, np.abs(t)) * step(0.95, 0.72, tall)
        c = mix(c, lip * (1 + 0.12 * noise(Q, 3.0, 4))[:, None], lips * 0.85)
        c = mix(c, skin * np.array([0.10, 0.045, 0.05]), step(0.10 if f.smooth else 0.16, 0.03, np.abs(dz)) * (t < 1.02) * (y < -6.6))
        c = mix(c, skin * np.array([0.10, 0.045, 0.05]), step(0.62, 0.35, np.sqrt(((x - 0.68) / 0.75) ** 2 + (z - f.nose[2] + 1.05) ** 2)) * (y > -f.nose[1] + 0.4) * (y < -7.6) * (N[:, 2] < 0.1) * (not f.smooth))
        if f.smooth:
            c = mix(c, skin * np.array([0.16, 0.08, 0.08]), step(1.0, 0.55, np.sqrt(((x - 0.56) / (0.40 * f.holes)) ** 2 + ((z - f.nose[2] + 0.84) / (0.30 * f.holes)) ** 2)) * (y < -6.0) * 0.9)
        u = (x - 1.15) / 4.2
        bz = f.brow_z - 0.2 + p.brow_arch * np.clip(u, 0, 1) ** 0.8 - 1.5 * np.clip(u - 0.55, 0, 1) ** 1.4
        bw = p.brow_weight * np.clip(1.15 - u, 0.15, 1) * step(-0.06, 0.12, u) * step(1.05, 0.9, u)
        hair = step(1.0, 0.45, np.abs(z - bz) / np.maximum(bw, 1e-3)) * (y < -3.5)
        c = mix(c, p.hair * 0.75, hair * ((0.90 + 0.10 * np.sin((x * 1.6 - z * 1.7) * 11)) if f.smooth else (0.75 + 0.25 * np.sin((x * 1.1 - z * 2.1) * 9))) * (bw > 0.05))
        rough = 0.70 - 0.16 * np.clip(blob(0, tip, 8, 2.2) + lips, 0, 1)
        d = dict(relief=lambda W: 0.012 * noise(W, 4.0, 11))
        if more:
            c, rough = more(Q, N, b, c, rough, d)
        c = c * (1 - p.crease * np.clip(-b * 0.5, 0, 1))[:, None] * (1 + 0.10 * np.clip(b * 0.5, 0, 1))[:, None]
        if p.clear:
            d['least'] = p.clear * step(f.chin_up - 0.2, f.chin_up + 1.0, z) * step(-1.0, -4.0, y)
        return dict(d, col=c, rough=rough, metal=0.0)

    def dense(V):
        g = lambda c, r: np.exp(-((((np.abs(V[:, 0]) - c[0]) / r[0]) ** 2 + ((V[:, 1] - c[1]) / r[1]) ** 2 + ((V[:, 2] - c[2]) / r[2]) ** 2)))
        w = 0.06 + (0.6 * g((1.0, -8.6, f.mouth[1]), (1.8, 1.6, 1.3)) if f.smooth else 0) + 0.55 * g((2.0, -8.2, 8.5), (3.4, 2.6, 6.0)) + 0.7 * g((3.2, -8.2, f.eye[1]), (2.2, 1.6, 1.5))
        for c, r, k in dense_at:
            w = w + k * g(c, r)
        return np.clip(w, 0, 1)
    return S.clay_part('head', fld, lo, hi, step_, paint, weights or skull_weights(p), budget, dense=dense,
                       roll=lambda v, q: S.rolled(v, q, -0.5 * p.unit), keys=(lambda V: H.expressions(f, V)) if keys else None,
                       scale=p.unit, at=p.at, density=density, soak=0.45, mid=mid)


def eyes(p: Person):
    f, U, at = p.face, p.unit, np.asarray(p.at, float)
    out = []
    r = f.eye_r * U
    for s, X in ((1, 'L'), (-1, 'R')):
        c = at + np.array([s * f.eye[0], f.eye_y, f.eye[1]]) * U
        a = math.radians(-3.0) * s                                             # a touch inward, so that both eyes look at one place

        def turn(d, k=1.0, c=c, a=a):
            return c + r * k * np.stack([d[:, 0] * math.cos(a) - d[:, 1] * math.sin(a), d[:, 0] * math.sin(a) + d[:, 1] * math.cos(a), d[:, 2]], 1)

        def ball(u, v, fine, turn=turn):
            t, q = v * 1.45, u * 2 * math.pi
            return turn(np.stack([np.sin(t) * np.cos(q), -np.cos(t), np.sin(t) * np.sin(q)], 1))

        def paint(u, v, P, n, h):
            t, q = v * 1.45, u * 2 * math.pi
            col = np.repeat(rgb(0xd9d2c4)[None], len(u), 0)
            col = mix(col, rgb(0xb9897a), step(0.6, 1.1, t) * p.veins)
            iris = p.iris[None] * (0.75 + 0.18 * np.sin(q * 17) + 0.09 * np.cos(q * 31))[:, None]
            col = np.where((t < 0.56)[:, None], mix(iris, p.iris_dark, step(0.42, 0.56, t)), col)
            col = np.where((t < 0.24)[:, None], rgb(0x05070a), col)
            z = np.sin(t) * np.sin(q)
            col = col * (1 - p.lid_shade * step(0.05, 0.55, z))[:, None]
            return dict(col=mix(col, np.ones(3), step(0.13, 0.06, np.hypot(np.sin(t) * np.cos(q) - 0.2, z - 0.26))), rough=0.18, metal=0.0)
        ball.out = -1.0                                                        # u and v run the other way round an eyeball
        out.append(S.sheet('eye_' + X, ball, ((16, 7), (10, 4)), (0.055, 0.02), paint, 'head', closed=True, density=3.2))

        def ring(u, v, fine, turn=turn):
            t, q = 0.36 + 0.07 * v, u * 2 * math.pi
            if p.glint:
                x_, z_ = 0.19 + 0.105 * v * np.cos(q), 0.27 + 0.105 * v * np.sin(q)
                return turn(np.stack([x_, -np.sqrt(1 - x_ * x_ - z_ * z_), z_], 1), 1.012)
            return turn(np.stack([np.sin(t) * np.cos(q), -np.cos(t), np.sin(t) * np.sin(q)], 1), 1.012)
        ring.out = -1.0
        out.append(S.sheet('iris_' + X, ring, ((18, 1), (8, 1)), (0.03, 0.004), None, 'head', closed=True, slot=2))
    return out


def lock(p: Person, name, pts, w, light, th=0.42, lods=((8, 9), (5, 4)), seed=0, taper=(0.55, 1.0, 1.0, 0.85, 0.55, 0.08), weights='head', sheen_at=0.36, streak=None, density=1.3, mid_from=(0, 0.8, 13)):
    """A lock of hair: a flat, tapering strand with a ridge of finer strands on it. Points in head units."""
    U, at = p.unit, np.asarray(p.at, float)
    P = at + np.asarray(pts, float) * U
    n = len(P)
    r = S.rail([(w * U * k, w * U * k * th) for k in taper])(np.linspace(0, 1, n))
    base = S.tube(P, [tuple(x) for x in r], P[n // 2] - (at + np.asarray(mid_from, float) * U))
    L = float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum())
    fine_s = lambda u, v: np.sin(u * 2 * math.pi * 13 + seed * 2 + 3 * np.sin(v * 5))

    def height(u, v, fine):
        return w * U * (0.10 * np.sin(u * 2 * math.pi * 5 + v * 2 + seed) + (0.05 * fine_s(u, v) if fine else 0)) * step(0, 0.1, v)

    def paint(u, v, P, nn, h):
        s = fine_s(u, v) * 0.5 + 0.5
        sheen = np.exp(-((v - sheen_at) / 0.17) ** 2)
        c = mix(np.repeat(p.hair[None], len(u), 0), light, np.clip(0.18 * s + sheen * (0.25 + 0.4 * s), 0, 1))
        if streak is not None:
            c = mix(c, streak, step(0.55, 0.9, np.sin(u * 2 * math.pi * 4 + seed * 3)) * 0.7)
        return dict(col=c * (0.65 + 0.35 * step(0, 0.3, v))[:, None], rough=0.45 + 0.1 * s, metal=0.0)
    return S.sheet(name, S.drape(base, height), lods, (2 * math.pi * w * U * 0.8, L), paint, weights, closed=True, density=density, soak=0.6)


# ------------------------------------------------------------------ hands
def hand_field(J, k=1.0, wide=1.0, thick=1.0, finger=1.0, slim=1.0, frame=None, curl=0.0):
    """The left hand, open and a little curled, as the skeleton rests. `k` is its length against a 10 cm palm, the rest widen or thin it.
    `frame` (wrist, along, out of the palm, to the thumb) for a hand that is not the skeleton's own; `curl` closes the fingers on something held."""
    d, n, f = (np.array(v) for v in (J.arm_dir, J.palm_normal, (0, -1, 0)))
    w = np.array(J['wrist_L'])
    if frame:
        w, d, n, f = (np.array(v, float) for v in frame)
    R = np.stack([d, f, n], 1).astype(np.float32)                              # columns: along, to the thumb, out of the palm
    K = np.float32([k, k * wide, k * thick])

    def fld(P):
        Q = (P - w.astype(np.float32)) @ R / K
        s = C.limb(Q, (-0.045, 0, 0), (0.004, 0, 0), 0.0275, 0.0245, 0.78, (0, 0, 1))
        s = C.melt(s, C.limb(Q, (0.012, 0.010, 0), (0.092, 0.018, -0.002), 0.020, 0.0165, 0.86, (0, 0, 1)), 0.016)
        s = C.melt(s, C.limb(Q, (0.012, -0.010, 0.001), (0.086, -0.022, 0.001), 0.019, 0.0145, 0.86, (0, 0, 1)), 0.016)
        s = C.melt(s, C.ball(Q, (0.030, 0.020, 0.010), (0.028, 0.013, 0.013)), 0.012)
        s = C.press(s, Q, (0.055, -0.002, 0.024), (0.032, 0.020, 0.016), 0.004)
        for off, l, r in ((0.0235, 0.098, 0.0105), (0.0045, 0.106, 0.0110), (-0.0145, 0.098, 0.0104), (-0.0320, 0.080, 0.0092)):
            l, r = l * finger, r * slim
            a, b, c, e = (0.092, off, -0.002), (0.10 + l * 0.44, off * 1.04, 0.0015), (0.10 + l * 0.75, off * 1.05, 0.0075), (0.10 + l * 0.96, off * 1.05, 0.0145)
            if curl:
                held = ((0.092, off, -0.002), (0.10 + l * 0.34, off * 1.02, 0.014), (0.10 + l * 0.36, off * 1.02, 0.042), (0.10 + l * 0.12, off * 1.02, 0.058))
                a, b, c, e = (tuple(np.array(p) * (1 - curl) + np.array(q) * curl) for p, q in zip((a, b, c, e), held))
            g = C.chain(Q, (a, b, c, e), (r * 1.08, r * 0.98, r * 0.90, r * 0.78), 0.003)
            for q in (b, c):
                g = C.melt(g, C.ball(Q, (q[0], q[1], q[2] - 0.0030), (0.0075, r * 0.86, r * 0.80)), 0.004)
            s = C.melt(s, g, 0.0055)
            s = C.melt(s, C.ball(Q, (0.094, off, -0.0085), (0.010, 0.0085, 0.0080)), 0.008)
        a = (0.020, 0.020, 0.010)
        t = np.array([0.55, 0.70, 0.30]) / np.linalg.norm([0.55, 0.70, 0.30])
        T = [tuple(np.array(a) + t * q + np.array([q * 0.25, -q * 0.05, 0]) * (q > 0.04)) for q in (0.0, 0.043, 0.066, 0.086)]
        s = C.melt(s, C.chain(Q, T, (0.0150 * slim, 0.0122 * slim, 0.0118 * slim, 0.0092 * slim), 0.004), 0.010)
        return s * float(K.min())
    return fld, w, d, n, R, K


def hands(J, paint, budget=(1560, 560), density=1.2, step_=0.0030, over=None, **shape):
    """Both hands. `paint(L, Q, N, b)`: L in the hand's own measures (along, toward the thumb, out of the palm), for a 10 cm palm."""
    fld, w, d, n, R, K = hand_field(J, **shape)
    f2 = over(fld, w, R, K) if over else fld
    lo, hi = np.minimum(w, w + d * 0.24) - 0.085, np.maximum(w, w + d * 0.24) + 0.085
    dense = lambda V: np.clip(0.35 + 0.65 * step(0.08, 0.10, (V - w) @ d), 0, 1)
    W = [(b + '_L', 1.0) for b in ('forearm', 'hand', 'thumb_01', 'thumb_02', 'index_01', 'index_02', 'fingers_01', 'fingers_02')]
    p = S.clay_part('hand_L', f2, lo, hi, step_, lambda Q, N, b: paint((Q - w) @ R / K, Q, N, b), W, budget, dense=dense, smart=66, adjacent=True, density=density)
    return [p, S.mirrored(p)]


def bare(p: Person, L, N, b, n, dark=0.78, seed=60):
    """The skin of a hand."""
    c = np.repeat(p.skin[None] * dark, len(L), 0) * (1 + 0.10 * rough_noise(L, 40, seed))[:, None]
    kn = np.exp(-((L[:, 0] - 0.095) / 0.010) ** 2) * (N @ n < -0.2)
    c = mix(c, p.red, 0.35 * step(0.150, 0.200, L[:, 0]) + 0.35 * kn)
    return c * (1 - 0.45 * np.clip(-b * 0.006, 0, 1))[:, None]


# ------------------------------------------------------------------ legs
def trousers(J, color, radii, lods=((18, 16), (12, 9)), seed=80, knee_wear=0.5, density=0.7, bend=1.0, low=0.135):
    hip, kn = (np.array(J[k + '_L']) for k in ('hip', 'knee'))
    path = [hip + [0.0, 0.004, 0.04], hip + [0.002, 0.0, -0.08], (hip + kn) / 2 + [0.004, 0, 0], kn + [0.0, -0.004, 0.02], kn + [0, 0.006, -0.08], kn + [0, 0.012, -low]]
    base = S.tube(path, radii, (0, -1, 0))
    L = float(np.linalg.norm(np.diff(np.array(path), axis=0), axis=1).sum())
    W = 2 * math.pi * float(np.mean(radii))
    F = S.Folds()
    k = L - low - 0.020                                                              # the knee, along the leg
    for i, (u, t, l, h) in enumerate(((0.0, k - 0.02, .10, .010), (0.08, k + 0.015, .10, .010), (-0.08, k + 0.045, .10, .012), (0.5, k, .12, .012), (0.42, k + 0.03, .12, .012), (0.56, k + 0.055, .12, .012),
                                      (0.25, k + 0.075, .10, .012), (0.75, k + 0.08, .10, .012), (0.2, 0.22, .12, .008), (0.8, 0.26, .12, .008), (0.1, 0.14, .12, .008), (0.6, 0.16, .12, .008), (0.4, 0.30, .12, .008))):
        F.add([(u * W - l * 0.6, t + 0.022 * (1 if i % 2 else -1)), (u * W, t), (u * W + l * 0.6, t + 0.014 * (1 if i % 3 else -1))], 0.014, h * bend, 1.1, (0.4, 0.4))

    def paint(u, v, P, n, h):
        c = S.cloth(color, P, h, wear=0.55, dirt=0.5, seed=seed)
        knee = np.exp(-(((np.minimum(u, 1 - u)) * W / 0.05) ** 2 + ((v * L - k) / 0.055) ** 2))
        return dict(col=mix(c, np.asarray(color) * 2.0 + 0.01, knee * knee_wear), rough=0.92, metal=0.0)
    p = S.sheet('leg_L', S.drape(base, lambda u, v, fine: F(u * W, v * L, wrap=W), 1.0), lods, (W * 0.88, L * 0.96), paint, [('hips', 1.0), ('thigh_L', 1.0), ('shin_L', 1.0)], closed=True, adjacent=True, density=density)
    return [p, S.mirrored(p)]


def boots(J, color, dark, k=1.0, top=0.175, wide=1.0, budget=(1150, 440), cap=None, dust=rgb(0x6e5c44), straps=((0.098, -0.010), (0.064, -0.070)), seed=85, heel=0.0, more=None, metal_color=None, density=0.9, sole=1.0):
    """Leather boots over a stitched sole; `top` is their height for a foot of Kaizz's size, `cap` an iron toe."""
    ax = float(J['ankle_L'].x)
    K = np.float32([k * wide, k, k])

    def boot(P):
        Q = np.stack([P[:, 0] - ax, P[:, 1], P[:, 2]], 1) / K
        x, y, z = Q.T
        s = C.limb(Q, (0, 0.006, top), (0, 0.004, 0.085), 0.053 + 0.10 * max(0, top - 0.175), 0.047)
        s = C.melt(s, C.ball(Q, (0, 0.022, 0.050), (0.041, 0.050, 0.052)), 0.02)
        s = C.melt(s, C.limb(Q, (0, -0.010, 0.078), (0.004, -0.120, 0.040), 0.043, 0.034), 0.03)
        s = C.melt(s, C.ball(Q, (0.004, -0.150, 0.036), (0.045, 0.066, 0.034)), 0.02)
        s = np.maximum(s, 0.015 - z)
        s = C.melt(s, C.limb(Q, (0, 0.006, top - 0.007), (0, 0.006, top - 0.025), 0.060 + 0.10 * max(0, top - 0.175), 0.057 + 0.10 * max(0, top - 0.175)), 0.004)
        if cap is not None:                                                               # an iron toe, its edge standing off the leather
            s = C.melt(s, np.maximum(s - 0.0042, np.maximum(y + 0.128 - 0.25 * (z - 0.03), z - 0.10)), 0.0015)
        for z0, y0 in straps:
            band = np.abs((z - z0) + (y - y0) * 0.55) - 0.010
            s = np.minimum(s, np.maximum(s - 0.0035, band))
        flat = np.stack([x, y, 0 * z], 1)
        o = np.minimum(C.ball(flat, (0.0, 0.020, 0), (0.046, 0.055, 0.05)), C.ball(flat, (0.004, -0.140, 0), (0.051, 0.080, 0.05)))
        o = C.melt(o, C.limb(flat, (0, 0.01, 0), (0.004, -0.13, 0), 0.036, 0.044), 0.02)
        s = np.minimum(s, np.maximum(o, np.abs(z - 0.010 * sole) - 0.0095 * sole))
        if more:
            s = more(s, Q)
        return s * float(K.min())

    def paint(P, N, b):
        Q = np.stack([P[:, 0] - ax, P[:, 1], P[:, 2]], 1) / K
        y, z = Q[:, 1], Q[:, 2]
        h = np.clip(b * 0.004, -0.4, 0.4)
        c = hide(color, P, h, seed, 0.8, 0.8)
        rough = np.full(len(P), 0.60)
        met = np.zeros(len(P))
        c = mix(c, hide(np.asarray(color) * 1.5, P, h, seed + 2, 0.6, 0.6), step(top - 0.030, top - 0.026, z))
        if cap is not None:
            on = step(0.0, -0.002, y + 0.128 - 0.25 * (z - 0.03)) * step(0.020, 0.022, z) * (z < 0.10)
            mc, mr = metal(P, b, 0.0012, seed + 5, cap, np.asarray(cap) * 0.4, 0.5)
            c, rough, met = mix(c, mc, on), rough * (1 - on) + mr * on, 0.9 * on
        c = mix(c, np.asarray(dark) * 0.7, step(0.021, 0.018, z))
        c = mix(c, dust, step(0.055, 0.0, z) * np.clip(0.5 + 0.6 * rough_noise(P, 30, seed + 1), 0, 1) * 0.55)
        return dict(col=c, rough=rough + 0.2 * step(0.05, 0.0, z), metal=met)
    lo = (ax - 0.080 * k * wide, -0.240 * k, -0.006)
    hi = (ax + 0.080 * k * wide, (0.095 + 0.10 * max(0, top - 0.175)) * k, (top + 0.007) * k)
    p = S.clay_part('boot_L', boot, lo, hi, 0.0045 * k, paint, [('shin_L', 1.0), ('foot_L', 1.0), ('toe_L', 1.0)], budget, keep_if=lambda m: m[:, 2] < (top + 0.001) * k, smart=66, adjacent=True, density=density)
    return [p, S.mirrored(p)]


# ------------------------------------------------------------------ frames
def frame(z, x_hint):
    """A turned frame (columns x, y, z) whose z runs along `z` and whose x is near `x_hint`."""
    z = np.asarray(z, float) / np.linalg.norm(z)
    x = np.asarray(x_hint, float) - z * (z @ np.asarray(x_hint, float))
    x /= np.linalg.norm(x)
    return np.stack([x, np.cross(z, x), z], 1).astype(np.float32)


def box_of(points, pad):
    p = np.asarray(points, float)
    return p.min(0) - pad, p.max(0) + pad
