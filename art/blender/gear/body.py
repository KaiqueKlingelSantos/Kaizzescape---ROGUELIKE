"""A hero's body as the game has it, read from the exported file: what the worn pieces are fitted to.

Space: tenths of a metre, z up, the hero looking to -y, x to the hero's left, in the pose the skin is bound in. So a form made for a
painting (about two units tall) and a form made on a body are of one size, and shade and grain come out alike.
"""
import json
import math
import struct

import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

V = Vector
_TYPE = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
_SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
TO_SCENE = Matrix(((10, 0, 0, 0), (0, 0, -10, 0), (0, 10, 0, 0), (0, 0, 0, 1)))


class Body:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        n = struct.unpack('<I', raw[12:16])[0]
        j = json.loads(raw[20:20 + n])
        bin_ = raw[28 + n:]

        def acc(i):
            a = j['accessors'][i]
            v = j['bufferViews'][a['bufferView']]
            k = _SIZE[a['type']]
            d = np.frombuffer(bin_, _TYPE[a['componentType']], a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0))
            return d.reshape(-1, k) if k > 1 else d

        node = next(x for x in j['nodes'] if x.get('name', '').endswith('_lod1'))
        skin = j['skins'][node['skin']]
        self.bones = [j['nodes'][i]['name'] for i in skin['joints']]
        ibm = acc(skin['inverseBindMatrices'])
        self.bind = {b: TO_SCENE @ Matrix([list(r) for r in ibm[i].reshape(4, 4).T]).inverted() for i, b in enumerate(self.bones)}
        prims = {j['materials'][p['material']]['name'].rsplit('_', 1)[1]: p for p in j['meshes'][node['mesh']]['primitives']}
        S = np.array(TO_SCENE, np.float64)[:3, :3]

        def read(p):
            A = p['attributes']
            return acc(A['POSITION']) @ S.T, acc(p['indices']).reshape(-1, 3).astype(int), acc(A['JOINTS_0']).astype(int), acc(A['WEIGHTS_0']).astype(float)

        # The painted body, then its lights and its eyes: worn pieces may cover those too. Nothing is fitted to them.
        all_, n = [read(prims[k]) for k in ('body', 'accent', 'eyes')], 0
        T = []
        for q in all_:
            T.append(q[1] + n)
            n += len(q[0])
        self.P, self.T, self.J, W = np.concatenate([q[0] for q in all_]), np.concatenate(T), np.concatenate([q[2] for q in all_]), np.concatenate([q[3] for q in all_])
        self.painted = len(T[0])
        self.W = W / W.sum(1, keepdims=True)
        self.v = [V(p) for p in self.P]
        self.dom = [self.bones[self.J[i][self.W[i].argmax()]] for i in range(len(self.P))]
        self.tri_dom = [max((self.dom[a] for a in t), key=[self.dom[a] for a in t].count) for t in self.T]
        e = read(prims['eyes'])[0]
        self.eyes = V((0, float(e[:, 1].min()), float((e[:, 2].min() + e[:, 2].max()) / 2)))
        self._trees = {}

    def at(self, bone):
        return self.bind[bone].to_translation()

    def tree(self, bones=None, keep=None, key=None, off=frozenset()):
        """The surface of some bones (all by default); `keep` narrows it by the middle of a triangle, `off` leaves some out."""
        k = (key or (tuple(sorted(bones)) if bones else 'all'), off)
        if k not in self._trees:
            ids = [i for i, t in enumerate(self.T) if i < self.painted and i not in off and (bones is None or self.tri_dom[i] in bones) and (keep is None or keep(sum((self.v[a] for a in t), V((0, 0, 0))) / 3))]
            self._trees[k] = (BVHTree.FromPolygons(self.v, [tuple(int(a) for a in self.T[i]) for i in ids]), ids)
        return self._trees[k]

    def out(self, c, d, tree, far=8.0):
        """How far the surface reaches from `c` along `d`: its outermost point, or None."""
        h = tree[0].ray_cast(c + d * far, -d, far)
        return far - h[3] if h[0] is not None else None

    def skin_at(self, p, tree):
        """The weights of the surface nearest to `p`."""
        loc, _, i, _ = tree[0].find_nearest(p)
        t = [int(a) for a in self.T[tree[1][i]]]
        a, b, c = (self.v[k] for k in t)
        n = (b - a).cross(c - a)
        q = max(n.length_squared, 1e-12)
        w = [max(0.0, (c - b).cross(loc - b).dot(n) / q), max(0.0, (a - c).cross(loc - c).dot(n) / q), max(0.0, (b - a).cross(loc - a).dot(n) / q)]
        out = {}
        for k, x in zip(t, w):
            for jn, jw in zip(self.J[k], self.W[k]):
                if jw * x > 0:
                    out[self.bones[jn]] = out.get(self.bones[jn], 0) + jw * x
        return out


def flat(x):
    """A smooth step from 0 to 1."""
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def ring_dirs(n):
    return [V((math.sin(math.tau * k / n), -math.cos(math.tau * k / n), 0)) for k in range(n)]
