"""Builds a hero twice, in two separate processes, and checks that both files are byte-identical.

Usage (from art/blender, with the Python that has `bpy`):
    python check_determinism.py kaizz

Exits 0 and prints the SHA-256 when both builds match; exits 1 and prints both hashes when they differ.
The builds go to a temporary folder, so the committed file in public/models/heroes is not touched.
Separate processes matter: Blender can order elements differently from one process to the next, which a
second build inside the same process would not show.
"""
from __future__ import annotations

import hashlib
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))


def build_once(hero: str, out: str) -> str:
    subprocess.run([sys.executable, os.path.join(HERE, 'build.py'), hero, '--out', out],
                   cwd=HERE, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with open(out, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def main() -> int:
    hero = sys.argv[1] if len(sys.argv) > 1 else 'kaizz'
    with tempfile.TemporaryDirectory() as tmp:
        a = build_once(hero, os.path.join(tmp, 'a.glb'))
        b = build_once(hero, os.path.join(tmp, 'b.glb'))
    if a == b:
        print(f'DETERMINISTIC {hero} sha256 {a}')
        return 0
    print(f'NOT DETERMINISTIC {hero}\n  build 1 sha256 {a}\n  build 2 sha256 {b}')
    return 1


if __name__ == '__main__':
    sys.exit(main())
