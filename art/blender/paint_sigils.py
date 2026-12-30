"""Paints the sigils, and with `--set gear` the weapons and equipment: python art/blender/paint_sigils.py [id ...] [--set sigils|gear] [--size 384] [--samples 96] [--out public/<set>] [--part i/n]

Every picture comes from the scripts in `sigils/` and `gear/`; nothing is read from a photo, a texture file or a generator.
"""
import argparse
import os
import sys
import time
import zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sigils import studio  # noqa: E402
from sigils.scenes import SCENES  # noqa: E402
from gear.scenes import SCENES as GEAR  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument('ids', nargs='*')
ap.add_argument('--size', type=int, default=384)
ap.add_argument('--samples', type=int, default=64)
ap.add_argument('--threads', type=int, default=0)
ap.add_argument('--out')
ap.add_argument('--part', default='1/1')
ap.add_argument('--png', action='store_true')
ap.add_argument('--set', choices=('sigils', 'gear'), default='sigils')
a = ap.parse_args()
if a.set == 'gear':
    SCENES = GEAR
a.out = a.out or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', a.set)
i, n = map(int, a.part.split('/'))
os.makedirs(a.out, exist_ok=True)
ids = [k for k in SCENES if not a.ids or any(q in k for q in a.ids)][i - 1::n]
for k in ids:
    t = time.time()
    scene, exposure = SCENES[k]
    studio.reset(7)
    scene()
    if a.threads:
        studio.bpy.context.scene.render.threads_mode = 'FIXED'
        studio.bpy.context.scene.render.threads = a.threads
    raw = studio.shoot(os.path.join('/tmp', f'kzs-{os.getpid()}.exr'), a.samples, a.size * 2)
    path = os.path.join(a.out, f'{k}.{"png" if a.png else "webp"}')
    studio.save(studio.paint(raw, exposure, seed=zlib.crc32(k.encode()) % 9999), path)
    print(f'{k}: {os.path.getsize(path) / 1024:.0f} KB, {time.time() - t:.0f} s', flush=True)
