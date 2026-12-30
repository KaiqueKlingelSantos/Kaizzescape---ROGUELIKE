"""A human head in clay, from the landmarks of a face.

Units: a head is 23 tall from chin (z = 0) to crown; x to the hero's left, y to the back (the face looks to -y), as in the rest of the
pipeline. `Face` holds what makes a person: every number is a feature, and two heroes with the same numbers would be the same person.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from . import clay as C


@dataclass
class Face:
    skull: tuple = (7.3, 9.4, 7.7)        # half width, depth, height of the braincase
    skull_at: tuple = (0.8, 14.9)         # y, z of its middle
    temple: float = 0.55                  # how far the temples go in
    forehead: float = 0.0                 # + rounder and further forward
    face_w: float = 5.35                  # half width of the front of the face
    cheek: tuple = (4.75, 9.4)            # x, z of the cheekbones
    cheek_out: float = 1.0                # how much they stand out
    hollow: float = 0.55                  # the hollow under them
    flesh: float = 0.0                    # the full cheek of the young
    jaw: tuple = (5.0, 4.4)               # x, z of the angle of the jaw
    jaw_r: float = 1.55
    chin: tuple = (1.15, 8.3, 1.7)        # half width, forward, radius
    brow: float = 0.85                    # weight of the ridge over the eyes
    brow_z: float = 13.4
    eye: tuple = (3.25, 11.35)            # x, z
    eye_r: float = 1.38
    eye_y: float = -7.0
    open: tuple = (1.62, 0.62, 0.5)       # half width of the lids' opening, above, below
    tilt: float = 0.18                    # the outer corner higher than the inner one
    nose: tuple = (0.62, 11.6, 7.3)       # half width of the bridge, how far the tip goes, its z
    nose_tip: float = 0.98
    nostril: float = 1.35                 # x of the wings
    hump: float = 0.0
    mouth: tuple = (2.35, 4.35)           # half width, z
    lips: tuple = (0.46, 0.6)             # upper, lower
    smile: float = 0.0
    ear: float = 1.0
    neck: float = 4.0
    throat: float = 0.0
    arch: float = 1.0                     # the arch of bone from the cheek to the ear: 1 for the gaunt, 0 for a smooth cheek
    cords: float = 1.0                    # the cords of the neck
    holes: float = 1.0                    # the openings of the nose
    socket: float = 1.15                  # how deep the eyes sit
    chin_up: float = 0.0                  # a shorter lower face
    nose_soft: float = 1.0                # how gently the nose grows out of the face
    dome: bool = False                    # the crown is seen (a shaved head): round it, where hair or a hat would hide it cut flat
    ear_x: float = 7.35                   # how far out the ears sit
    smooth: bool = False                  # cut by `fair` instead of `field`
    wing: float = 0.22                    # the crease beside the wing of the nose


def _lid_line(f: Face, x):
    """z of the edges of the upper and lower lid at x (from the middle of the eye, + outward)."""
    w, up, down = f.open
    t = np.clip(x / w, -1, 1)
    lift = f.tilt * t
    # The upper lid peaks toward the nose, the lower one sinks toward the temple: that is what makes an eye and not a leaf.
    hi = up * (1 - np.abs(t) ** 2.2) * (1 - 0.22 * t) + lift
    lo = -down * (1 - np.abs(t) ** 2.0) * (1 + 0.25 * t) + lift
    return hi, lo


def _rest(f: Face, Q, s, ears=True, neck=True, eyes=True):
    """Ears, neck and lids: the same on every head, whatever the face was cut from. `Q` is already mirrored."""
    x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]
    ex, ez = f.eye
    E = (ex, f.eye_y, ez)
    if ears:
        R = np.array([[0.90, 0.42, 0.0], [-0.42, 0.90, 0.0], [0, 0, 1]], np.float32).T
        e = C.turned(Q, (f.ear_x, 1.1, 10.9), R)
        k = f.ear
        shell = C.ball(e, (0.25, 0.25, 0.1), (0.62 * k, 1.55 * k, 2.55 * k))
        shell = C.melt(shell, C.ball(e, (0.1, -0.35, -2.15 * k), (0.5, 0.75, 0.8)), 0.6)
        shell = C.carve(shell, C.ball(e, (0.85, 0.15, 0.35), (0.62, 0.95 * k, 1.75 * k)), 0.3)
        shell = C.melt(shell, C.limb(e, (0.35, 0.75, 1.2), (0.3, 0.55, -1.2), 0.26, 0.3), 0.3)
        s = C.melt(s, shell, 0.45)
    if neck:
        n = C.limb(Q, (0, 0.9, 7.0), (0, 2.3, -7.5), f.neck, f.neck * 1.04, 0.95, (0, 1, 0))
        if f.cords:
            n = C.melt(n, C.limb(Q, (5.3, 1.9, 7.4), (1.0, -1.2, -6.2), 1.0 * f.cords, 0.95 * f.cords), 1.1)       # the cord from ear to collarbone
        if f.throat:
            n = C.melt(n, C.ball(Q, (0, -2.3, -1.6), (0.7 * f.throat, 1.0 * f.throat, 1.1)), 1.0)
        s = C.melt(s, n, 1.5)
    if eyes:
        # Lids are a skin over the eyeball, open along two lines.
        r = f.eye_r
        lids = C.ball(Q, E, r + 0.34)
        s = C.melt(s, lids, 0.5)
        s = C.press(s, Q, (ex - f.open[0] - 0.35, -8.0, ez - 0.05), (0.5, 0.9, 0.5), 0.22)
        hi, lo = _lid_line(f, x - ex)
        crease = np.sqrt((z - ez - hi - 0.52) ** 2 + (np.maximum(np.abs(x - ex - 0.1) - f.open[0] * 0.95, 0)) ** 2 + np.maximum(np.abs(C.ball(Q, E, r + 0.34)) - 0.05, 0) ** 2) - 0.03
        s = C.carve(s, crease, 0.2)
        gap = np.maximum(np.maximum(z - ez - hi, ez + lo - z), np.abs(x - ex) - f.open[0]) * 0.8
        gap = np.maximum(gap, y - f.eye_y)
        # Cut down to a little under the eyeball, never hollow: the lids stay a solid edge at any fineness.
        s = np.maximum(s, -np.maximum(gap, (r - 0.16) - C.ball(Q, E, 0.0)))
    return s


def field(f: Face, neck=True, ears=True, eyes=True):
    if f.smooth:
        return fair(f, neck, ears, eyes)
    ex, ez = f.eye
    E = (ex, f.eye_y, ez)

    def d(P):
        Q = C.mirror(P)
        x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]
        # Braincase, then the block of the face hanging from it.
        s = C.ball(Q, (0, f.skull_at[0], f.skull_at[1]), f.skull)
        s = C.melt(s, C.ball(Q, (0, -4.6 - f.forehead, 16.0), (5.6, 4.6, 4.6)), 1.8)
        s = C.press(s, Q, (7.2, -3.0, 13.6), (3.2, 4.6, 4.2), f.temple)
        s = C.melt(s, C.ball(Q, (0, -3.0, 8.2), (f.face_w, 5.4, 7.4)), 1.6)
        # Jaw: from under the ear to the chin, with a plane of its own under it.
        jx, jz = f.jaw
        cw, cf, cr = f.chin
        jaw = C.limb(Q, (jx, -0.6, jz), (cw, -cf + cr, cr + f.chin_up), f.jaw_r, cr)
        jaw = C.melt(jaw, C.limb(Q, (jx + 0.75, 0.3, 9.0), (jx, -0.6, jz), 1.25, f.jaw_r), 1.2)
        s = C.melt(s, jaw, 1.7)
        s = C.melt(s, C.ball(Q, (0, -cf + cr * 0.9, cr * 1.02 + f.chin_up), (cw + cr * 0.8, cr, cr)), 0.9)
        # Cheekbones and the arch that runs back to the ear.
        kx, kz = f.cheek
        s = C.melt(s, C.limb(Q, (kx - 0.7, -6.35, kz - 0.35), (kx + 1.1, -4.1, kz + 0.55), 1.45 * f.cheek_out, 1.05 * f.cheek_out), 1.5)
        if f.arch:
            s = C.melt(s, C.limb(Q, (kx + 1.0, -4.0, kz + 0.6), (6.9, 0.2, kz + 1.2), 0.8 * f.cheek_out * f.arch, 0.6 * f.arch), 1.8)
        s = C.press(s, Q, (kx + 0.35, -5.6, 5.8), (2.4, 3.6, 2.6), f.hollow)
        if f.flesh:
            s = C.melt(s, C.ball(Q, (3.35, -4.9, 6.7), (2.2 * f.flesh, 2.35 * f.flesh, 2.9 * f.flesh)), 1.6)
        # Brow ridge, then the sockets under it.
        s = C.melt(s, C.limb(Q, (0.6, -8.3, f.brow_z - 0.2), (3.9, -7.45, f.brow_z + 0.25), 0.95 * f.brow, 0.85 * f.brow), 1.9)
        s = C.melt(s, C.limb(Q, (3.9, -7.45, f.brow_z + 0.25), (5.7, -5.0, f.brow_z - 1.0), 0.85 * f.brow, 0.7 * f.brow), 1.9)
        s = C.press(s, Q, (ex - 0.1, -8.6, ez + 0.25), (2.5, 2.6, 1.75), f.socket)
        # Nose: bridge, tip, wings, and the plane under it.
        nw, nf, nz = f.nose
        s = C.melt(s, C.limb(Q, (0, -7.2, 12.2), (0, -8.0, nz + 0.5), nw * 0.95, nw + 0.75), 1.0 * f.nose_soft)      # the wedge the bridge stands on
        s = C.melt(s, C.limb(Q, (0, -8.0, 11.6), (0, -nf + 2.5, nz + 0.6), nw, nw + 0.35), 0.9 * f.nose_soft)
        s = C.melt(s, C.limb(Q, (0, -8.0, 12.6), (0, -nf + 1.35 - f.hump, (12.6 + nz) / 2 + 0.4), nw, nw * 1.12), 0.9 * f.nose_soft)
        s = C.melt(s, C.limb(Q, (0, -nf + 1.35 - f.hump, (12.6 + nz) / 2 + 0.4), (0, -nf + f.nose_tip, nz), nw * 1.12, f.nose_tip), 0.7)
        s = C.melt(s, C.ball(Q, (f.nostril, -nf + 2.35, nz - 0.35), (0.72, 1.0, 0.72)), 0.55)
        s = C.carve(s, C.ball(Q, (0.68, -nf + 1.75, nz - 1.05), (0.36 * f.holes, 0.72 * f.holes, 0.42 * f.holes)), 0.3)
        s = C.press(s, Q, (f.nostril + 0.95, -nf + 2.6, nz - 0.1), (0.7, 1.2, 1.1), f.wing)
        # The muzzle, the lips and the line between them.
        mw, mz = f.mouth
        s = C.melt(s, C.ball(Q, (0, -6.0, mz + 0.3), (3.3, 2.75, 2.6)), 1.6)
        t = x / mw
        lift = f.smile * t * t
        front = -8.85 + 1.35 * t * t
        lz = mz + lift
        up, lo = f.lips
        bow = 0.16 * np.exp(-((x - 0.55) / 0.5) ** 2) - 0.1 * np.exp(-(x / 0.28) ** 2)
        taper = np.clip(1.0 - np.abs(t) ** 2.4, 0.0, 1)
        upper = np.sqrt((np.maximum(x - mw * 0.94, 0)) ** 2 + (y - front - 0.02) ** 2 + ((z - lz - up * 0.72 - bow) * 1.25) ** 2) - up * (0.32 + 0.68 * taper)
        lower = np.sqrt((np.maximum(x - mw * 0.86, 0)) ** 2 + (y - front - 0.16) ** 2 + ((z - lz + lo * 0.78) * 1.1) ** 2) - lo * (0.24 + 0.76 * taper)
        s = C.melt(s, upper, 0.45)
        s = C.melt(s, lower, 0.4)
        groove = np.sqrt((np.maximum(x - mw * 0.88, 0)) ** 2 + (np.maximum(y - front + 0.15, 0)) ** 2 * 0.6 + ((z - lz - 0.05 * np.cos(x * 2.2)) * 1.0) ** 2) - 0.1
        s = C.carve(s, groove, 0.22)
        s = C.press(s, Q, (0, -9.1, mz + 1.55), (0.42, 1.4, 0.95), 0.2)            # the furrow over the lip
        s = C.press(s, Q, (0, -8.4, mz - 1.75), (2.0, 1.6, 0.75), 0.42)             # the dent under the lower lip
        s = C.press(s, Q, (mw + 0.35, -7.6, mz + 0.05), (0.8, 1.4, 0.9), 0.12)      # the corners
        return _rest(f, Q, s, ears, neck, eyes)
    return d


def fair(f: Face, neck=True, ears=True, eyes=True):
    """A face by its measures instead of its bones: the outline from the front, the profile, and the features as heights laid over the two.
    Everything runs into everything else, so it is the way to a smooth, natural face; `field` stays for the weathered ones.

    The proportions are a person's: the eyes half way up the head and a fifth of its width each, one eye between the two, the wings of the nose
    under their inner corners, the corners of the mouth under the irises, brow to nose as long as nose to chin.
    """
    mw, mz = f.mouth
    nz, nf = f.nose[2], f.nose[1]
    up, lo = f.lips
    g = lambda x, z, cx, cz, rx, rz: np.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2))
    PZ = [0.4, 0.8, 1.3, 2.2, 3.0, 3.9, 5.0, 6.0, 7.0, 8.5, 10.0, 11.0, 12.1, 13.2, 14.5, 16.0, 17.5, 19.0, 21.0]
    PY = [5.0, 6.5, 7.6, 8.35, 8.40, 8.25, 8.30, 8.30, 8.20, 8.05, 7.95, 7.95, 8.15, 8.50, 8.60, 8.30, 7.50, 6.00, 3.0]
    WZ = [0.4, 1.2, 2.2, 3.5, 5.0, 6.5, 8.0, 9.5, 11.0, 13.0, 15.0, 17.0, 19.0, 21.0]
    WX = np.array([1.7, 2.45, 3.20, 4.10, 5.05, 5.80, 6.30, 6.60, 6.60, 6.55, 6.65, 6.45, 5.7, 4.2]) * f.face_w / 5.0
    zz = np.linspace(-3, 24, 271)
    soft = lambda a, b: np.convolve(np.pad(np.interp(zz, a, b), 8, 'edge'), np.hanning(19)[1:-1] / np.hanning(19)[1:-1].sum(), 'valid')
    py, wx = soft(PZ, PY), soft(WZ, WX)
    HZ = [nz - 1.25, nz - 0.95, nz - 0.62, nz - 0.30, nz, nz + 0.40, nz + 1.1, nz + 2.1, nz + 3.1, nz + 4.1, nz + 4.9]
    top = nf - 8.05
    HY = np.array([0.01, 0.10, 0.44, 0.86, 1.0, 0.975, 0.80, 0.56, 0.33, 0.11, 0.0]) * top
    hz = soft(HZ, HY)

    def height(x, z):
        """What stands out of the oval of the face, seen from the front."""
        t = np.clip(np.abs(x) / mw, 0, 1.4)
        w = np.interp(z, [nz - 0.6, nz + 0.1, nz + 1.0, nz + 2.4, nz + 4.4], [0.66, 0.74, 0.60, 0.50, 0.66]) * f.nose[0] / 0.40
        h = np.interp(z, zz, hz) / (1 + (np.abs(x) / w) ** 2.3) * np.exp(-(x / 1.75) ** 4)                                    # the nose
        h += 0.62 * g(x, z, f.nostril + 0.10, nz - 0.26, 0.42, 0.48)                              # its wings
        h -= f.socket * g(x, z, f.eye[0] + 0.05, f.eye[1] + 0.30, 2.0, 1.25) + 0.42 * g(x, z, 1.35, f.eye[1] + 0.35, 0.62, 0.95)
        arch = f.brow_z + 0.55 - 0.045 * (x - 3.6) ** 2
        h += f.brow * np.exp(-((z - arch) / 0.75) ** 2) * np.clip((x - 0.4) / 1.2, 0, 1) * np.clip((6.2 - x) / 1.6, 0, 1)
        h += 0.62 * f.cheek_out * g(x, z, f.cheek[0], f.cheek[1], 1.75, 1.35) + 0.22 * f.flesh * g(x, z, 3.2, 7.2, 1.7, 1.5) - f.hollow * g(x, z, 5.0, 5.8, 1.3, 1.6)
        h -= 0.07 * np.exp(-((x - 1.85 - 0.30 * (nz - z)) / 0.65) ** 2) * np.clip((nz + 0.2 - z) / 0.8, 0, 1) * np.clip((z - mz - 0.1) / 1.0, 0, 1)      # beside the mouth
        h += 0.22 * g(x, z, 0, mz + 0.1, 2.5, 1.55)                                                # the teeth behind the lips
        lift = f.smile * t * t
        q = z - mz - lift
        full = np.sqrt(np.clip(1 - t ** 2, 0, 1))                                                  # the lips thin out to nothing at the corners
        slim = 0.16 + 0.84 * full
        bow = 0.16 * np.exp(-((np.abs(x) - 0.50) / 0.36) ** 2) - 0.05 * np.exp(-(x / 0.22) ** 2)
        a, b = (up + bow) * slim, lo * slim
        h += 0.62 * full * np.exp(-((q - a * 0.62) / (0.50 * a + 0.05)) ** 2)
        h += 0.74 * full * np.exp(-((q + b * 0.62) / (0.50 * b + 0.05)) ** 2)
        h -= 0.17 * np.clip((1.10 - t) / 0.30, 0, 1) * np.exp(-((q - 0.05 * np.cos(x * 2.4)) / 0.17) ** 2)
        h -= 0.12 * g(x, z, mw + 0.12, mz + f.smile, 0.42, 0.42)
        h -= 0.11 * g(x, z, 0, (nz + mz) / 2 + 0.25, 0.26, 0.55) - 0.05 * g(x, z, 0.46, (nz + mz) / 2 + 0.2, 0.18, 0.5)
        h += 0.26 * g(x, z, 0, 2.05, 1.25, 0.85) - 0.30 * g(x, z, 0, mz - 1.62, 1.6, 0.42)
        return h

    def d(P):
        Q = C.mirror(P)
        x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]
        F, W = np.interp(z, zz, py), np.interp(z, zz, wx)
        yc = -0.6
        back = np.where(y < yc, F + yc, 3.4)
        n = 2.25
        u, v = np.abs(x) / W + 1e-6, np.abs(y - yc) / back + 1e-6
        q = (u ** n + v ** n) ** (1 / n)
        s = (q - 1) * np.hypot(x, y - yc) / np.maximum(q, 0.2)
        s = np.maximum(s, 0.55 * (np.abs(z - 9.5) - 12.0))
        if f.dome:
            s = -C.melt(-s, -C.ball(np.stack([x, y, np.maximum(z, 13.0)], 1), (0, 0.2, 13.0), (9.0, 9.6, 8.7)), 1.8)   # the crown only: a whole ball would cut the chin away
        on = np.clip((-3.4 - y) / 1.8, 0, 1)
        on = on * on * (3 - 2 * on)
        h, e = height(x, z), 0.03
        hx, hzz = (height(x + e, z) - height(x - e, z)) / (2 * e), (height(x, z + e) - height(x, z - e)) / (2 * e)
        s = (s - h * on) / np.sqrt(1 + (hx * hx + hzz * hzz) * on)
        low = (f.chin_up + 0.10 + np.maximum(y + 7.0, 0) * 0.62 - z) * 0.85                    # the underside, from the chin up to the ear
        s = -C.melt(-s, -low, 1.1)
        s = C.melt(s, C.ball(Q, (0, f.skull_at[0], f.skull_at[1]), f.skull), 1.4)
        s = C.carve(s, C.ball(Q, (0.56, -nf + 1.35, nz - 0.84), (0.30 * f.holes, 0.55 * f.holes, 0.24 * f.holes)), 0.2)
        return _rest(f, Q, s, ears, neck, eyes)
    return d


def expressions(f: Face, V):
    """Where every corner of the head goes for each face shape (in head units)."""
    V = np.asarray(V, float)
    x, y, z = np.abs(V[:, 0]), V[:, 1], V[:, 2]
    side = np.where(V[:, 0] >= 0, 1.0, -1.0)
    ex, ez = f.eye
    hi, lo = _lid_line(f, x - ex)
    rad = np.sqrt((x - ex) ** 2 + (y - f.eye_y) ** 2 + (z - ez) ** 2)
    r = f.eye_r
    lid = (rad < r + 1.0) & (y < f.eye_y - 0.1) & (np.abs(x - ex) < f.open[0] + 0.5) & (rad > r - 0.12)
    s = lambda a, b, q: np.clip((q - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((q - a) / (b - a), 0, 1))
    upper = lid * s(-0.10, 0.02, z - ez - hi) * s(1.7, 0.45, z - ez - hi)
    lower = lid * s(-0.10, 0.02, ez + lo - z) * s(1.3, 0.35, ez + lo - z)

    def lids(P, close, squint=0.0):
        Q = P.copy()
        gap = hi - lo
        Q[:, 2] += -upper * gap * close * (1 - squint) + lower * gap * squint * close
        # Slide over the eyeball instead of through it.
        move = (upper + lower) > 1e-3
        d = np.stack([np.zeros(len(P)), Q[:, 1] - f.eye_y, Q[:, 2] - ez], 1)
        d0 = np.hypot(P[:, 1] - f.eye_y, P[:, 2] - ez)
        k = d0 / np.maximum(np.hypot(d[:, 1], d[:, 2]), 1e-6)
        Q[:, 1] = np.where(move, f.eye_y + d[:, 1] * k, Q[:, 1])
        Q[:, 2] = np.where(move, ez + d[:, 2] * k, Q[:, 2])
        return Q
    g = lambda cx, cy, cz, rx, ry, rz: np.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2))
    inner, outer = g(1.5, -8.6, f.brow_z, 1.7, 2.2, 1.0), g(4.4, -7.2, f.brow_z + 0.6, 1.7, 2.4, 1.1)
    mw, mz = f.mouth
    corner = g(mw + 0.1, -7.8, mz, 1.7, 2.4, 1.5)
    front = s(-5.2, -7.2, y)
    # The lower lip opens like a bow, tied at the corners; further down the whole chin goes.
    tied, deep = s(mw + 0.15, mw * 0.25, x), s(mz - 0.5, mz - 2.4, z)
    below = s(mz + 0.12, mz - 0.12, z) * front * s(4.6, 2.2, x) * (tied + (1 - tied) * deep)
    jaw = below * s(-3.0, 0.5, z)
    cheek = g(4.0, -6.8, 8.2, 1.8, 2.2, 1.7)

    def face(close=0.0, squint=0.0, brow_in=0.0, brow_out=0.0, frown=0.0, corner_up=0.0, wide=0.0, drop=0.0, cheeks=0.0):
        Q = lids(V, close, squint)
        Q[:, 2] += inner * brow_in + outer * brow_out + corner * corner_up - jaw * drop + cheek * cheeks
        Q[:, 0] += side * (-inner * frown + corner * wide)
        Q[:, 1] -= cheek * cheeks * 0.5 + inner * frown * 0.4
        return Q
    return {
        'blink': face(1.02), 'blink_half': face(0.5),
        'expr_determined': face(0.24, 0.35, brow_in=-0.62, brow_out=0.12, frown=0.38, corner_up=-0.12, wide=0.05),
        'expr_hurt': face(0.86, 0.45, brow_in=-0.55, brow_out=-0.35, frown=0.5, corner_up=-0.3, wide=0.4, drop=0.55, cheeks=0.3),
        'expr_joy': face(0.34, 0.8, brow_in=0.2, brow_out=0.35, corner_up=0.62, wide=0.45, drop=0.32, cheeks=0.45),
        'expr_defeat': face(0.62, 0.0, brow_in=0.5, brow_out=-0.35, corner_up=-0.42, wide=-0.05, drop=0.1),
        'expr_surprise': face(-0.22, 0.0, brow_in=0.75, brow_out=0.8, drop=0.95, wide=-0.2),
    }
