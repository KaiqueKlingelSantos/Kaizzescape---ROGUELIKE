"""Exports the weapons and equipment for the game: python art/blender/export_gear.py [id ...] [--out public/models/gear.bin]

One file for all of them (`src/render/gearFile.ts` reads it): "KZG1", the length of a JSON index, the index, then for every model its
positions (int16 of `size`), normals (int8), colors (uint8, square root of linear), glow (uint8) and triangles (uint16).
"""
import argparse
import json
import os
import struct
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402,F401  (first: it brings mathutils)
import numpy as np  # noqa: E402

from gear import hand, model  # noqa: E402
from gear.scenes import SCENES  # noqa: E402
from sigils import studio  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument('ids', nargs='*')
ap.add_argument('--out', default=os.path.join(HERE, '..', '..', 'public', 'models', 'gear.bin'))
a = ap.parse_args()

index, blob = {}, bytearray()


def add(key, g):
    size = float(np.abs(g['pos']).max())
    parts = [np.round(g['pos'] / size * 32767).astype('<i2'), np.round(np.clip(g['nor'], -1, 1) * 127).astype('i1'),
             np.round(np.sqrt(np.clip(g['col'], 0, 1)) * 255).astype('u1'), np.round(np.clip(g['glow'], 0, 1) * 255).astype('u1'), g['idx'].astype('<u2')]
    index[key] = dict(at=len(blob), verts=len(g['pos']), tris=len(g['idx']), size=round(size, 6))
    for p in parts:
        blob.extend(p.tobytes())
        while len(blob) % 4:
            blob.append(0)


t0 = time.time()
for k in SCENES:
    if a.ids and not any(q in k for q in a.ids):
        continue
    for key, g in hand.models(k, SCENES[k][0]):
        add(key, g)
        lo, hi = g['pos'].min(0), g['pos'].max(0)
        print(f"{key}: {len(g['idx'])} tris, {len(g['pos'])} verts, {np.round(lo, 2)} .. {np.round(hi, 2)}", flush=True)
head = json.dumps(index, separators=(',', ':'), sort_keys=True).encode()
head += b' ' * (-(len(head) + 8) % 4)
with open(a.out, 'wb') as f:
    f.write(b'KZG1' + struct.pack('<I', len(head)) + head + bytes(blob))
print(f'{len(index)} models, {os.path.getsize(a.out) / 1024:.0f} KB, {time.time() - t0:.0f} s')
