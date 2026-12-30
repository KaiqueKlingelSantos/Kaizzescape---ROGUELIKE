"""Cuts, paints and writes what each hero wears: python art/blender/export_worn.py [hero ...] [--only id,id] [--out public/models/worn]

One file per hero (`src/render/wornGear.ts` reads it): "KZW2", the length of a JSON index, the index, then lists of numbers and three
pictures. Every piece of a hero shares the pictures, as every part of a hero does: color; relief (red and green the slope, blue the light
the place gives off); matter (red the metal that tells the rarity, green roughness, blue metal). Per piece: positions (int16 x3 of `size`),
normals (int8 x3), place in the pictures (uint16 x2), four bones (uint8 x4, into the index's list) and their weights (uint8 x4, 255 in
all), triangles (uint16 x3; the last `rare` of them are only worn from rare on) and the triangles of the hero it covers (uint16).
"""
import argparse
import json
import os
import struct
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402

from gear import dress  # noqa: E402
from kzs import bake, weights  # noqa: E402

HEROES = ('kaizz', 'brann', 'vessa', 'orin', 'sefa', 'ilune')
SIZE, SMALL, QUALITY = 1024, 512, 88


def corners(mesh, part, texels, nor):
    """The corners of a part as the game wants them: one for each place in the pictures."""
    at, pos, n, uv, idx, src = {}, [], [], [], [], []
    for f, u in zip(mesh.f, mesh.uv):
        t = np.round(np.clip(bake.texel(part, texels, u) / SIZE, 0, 1) * 65535).astype(int)
        q = []
        for i, c in zip(f, t):
            key = (int(i), int(c[0]), int(c[1]))
            if key not in at:
                at[key] = len(pos)
                pos.append(mesh.v[i])
                n.append(nor[i])
                uv.append(c)
                src.append(int(i))
            q.append(at[key])
        idx += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
    return np.array(pos), np.array(n), np.array(uv), np.array(idx), src


def picture(a, srgb):
    img = bake.image('worn', a, srgb)
    img.file_format = 'WEBP'
    path = os.path.join(tempfile.mkdtemp(), 'p.webp')
    img.save(filepath=path, quality=QUALITY)
    bpy.data.images.remove(img)
    return open(path, 'rb').read()


def game(v):
    """From Blender's axes to the game's."""
    v = np.asarray(v, float)
    return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('heroes', nargs='*')
    ap.add_argument('--only', default='')
    ap.add_argument('--out', default=os.path.join(HERE, '..', '..', 'public', 'models', 'worn'))
    ap.add_argument('--draft', action='store_true', help='pictures of half the size, for a quick look')
    a = ap.parse_args()
    global SIZE, SMALL
    if a.draft:
        SIZE, SMALL = SIZE // 2, SMALL // 2
    os.makedirs(a.out, exist_ok=True)
    want = [k for k in a.only.split(',') if k]
    for hero in a.heroes or HEROES:
        t0 = time.time()
        bpy.ops.wm.read_factory_settings(use_empty=True)
        f = dress.Fit(hero, os.path.join(HERE, '..', '..', 'public', 'models', 'heroes'))
        pieces = list(dress.everything(f, lambda k: not want or k in want))
        t1 = time.time()
        parts = [p for _, ps, _, _ in pieces for p in ps]
        texels = bake.pack(parts, SIZE)
        body = f.b
        blank = [(0.0, 0.5), (0.5, 0.5, 0.0), (0.0, 0.8, 0.0)]
        color, relief = np.zeros((SIZE * SIZE, 3)), np.tile(np.array([0.5, 0.5, 0.0]), (SIZE * SIZE, 1))
        matter, full, shares = np.tile(np.array([0.0, 0.8, 0.0]), (SIZE * SIZE, 1)), np.zeros(SIZE * SIZE, bool), set()
        for _, ps, hide, _ in pieces:
            V, F, n = [], [], 0
            for p in ps:
                m = p.lods[0]
                V += [tuple(map(float, x)) for x in m.v]
                F += [tuple(int(i) + n for i in q) for q in m.f]
                n += len(m.v)
            V += [tuple(x / 10) for x in body.P.astype(float)]
            F += [tuple(int(i) + n for i in t) for i_, t in enumerate(body.T) if i_ not in hide]
            tree = bake.BVHTree.FromPolygons(V, F)
            for p in ps:
                if p.share and p.share in shares:
                    continue
                shares.add(p.share)
                ix, d, ao, slope = bake.painted(p, texels, SIZE, tree)
                color[ix] = bake.shaded(p, d['col'], ao)
                relief[ix] = np.concatenate([slope[:, :2], np.clip(d['glow'], 0, 1)[:, None]], 1)
                one = np.ones(len(ix))
                matter[ix] = np.stack([np.clip(d['trim'], 0, 1) * one, d['rough'] * one, d['metal'] * one], 1)
                full[ix] = True
        color, relief, matter = bake.settled(color, [relief, matter], full, SIZE)
        q = SIZE // SMALL
        matter = matter.reshape(SMALL, q, SMALL, q, 3).mean((1, 3))
        index, blob, bones, said = {}, bytearray(), [], []

        def put(x):
            blob.extend(x if isinstance(x, bytes) else x.tobytes())
            while len(blob) % 4:
                blob.append(0)

        def write(key, ps, hide, moved=None):
            ps = sorted(enumerate(ps), key=lambda x: getattr(x[1], 'rank', False))
            P, N, U, I, J, W, k, rare = [], [], [], [], [], [], 0, 0
            for i, p in ps:
                m = p.lods[0]
                if moved is not None:
                    m = dress.S.Mesh(moved[i], m.f, m.uv)
                pos, nor, uv, idx, src = corners(m, p, texels, bake.normals(m.v, m.f))
                skin = {s: weights.vertex_weights(Vector(m.v[s]), p.weights, f.segs, p.adjacent) for s in set(src)}
                for s in src:
                    left, js, ws = 255, [0] * 4, [0] * 4
                    for j, (bone, w) in enumerate(skin[s]):
                        if bone not in bones:
                            bones.append(bone)
                        js[j], ws[j] = bones.index(bone), min(left, round(w * 255))
                        left -= ws[j]
                    ws[0] += left
                    J.append(js)
                    W.append(ws)
                P.append(pos); N.append(nor); U.append(uv); I.append(idx + k)
                k += len(pos)
                rare += len(idx) if getattr(p, 'rank', False) else 0
            P, N = game(np.concatenate(P)), game(np.concatenate(N))
            size, idx, hide = float(np.abs(P).max()), np.concatenate(I), np.array(sorted(hide), '<u2')
            index[key] = dict(at=len(blob), verts=len(P), tris=len(idx), rare=rare, size=round(size, 6), hide=len(hide))
            for x in (np.round(P / size * 32767).astype('<i2'), np.round(np.clip(N, -1, 1) * 127).astype('i1'), np.concatenate(U).astype('<u2'),
                      idx.astype('<u2'), np.array(J, 'u1'), np.array(W, 'u1'), hide):
                put(x)
            said.append(f'{key} {len(idx)}t -{len(hide)}')

        for key, ps, hide, ways in pieces:
            write(key, ps, hide)
            for name, vs in ways.items():
                write(name, ps, hide, vs)
        looks = {}
        for name, img, srgb in (('color', color, True), ('relief', relief, False), ('matter', matter, False)):
            data = picture(img, srgb)
            looks[name] = dict(at=len(blob), bytes=len(data))
            put(data)
        head = json.dumps(dict(models=index, bones=bones, looks=looks), separators=(',', ':'), sort_keys=True).encode()
        head += b' ' * (-(len(head) + 8) % 4)
        path = os.path.join(a.out, f'{hero}.bin')
        with open(path, 'wb') as out:
            out.write(b'KZW2' + struct.pack('<I', len(head)) + head + bytes(blob))
        print(f"{hero}: {os.path.getsize(path) / 1024:.0f} KB (pictures {sum(x['bytes'] for x in looks.values()) // 1024}), {texels:.0f} texels a metre, cut {t1 - t0:.0f} s, all {time.time() - t0:.0f} s; " + ', '.join(said), flush=True)


if __name__ == '__main__':
    main()
