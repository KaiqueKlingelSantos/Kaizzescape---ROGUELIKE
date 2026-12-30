"""Makes an exported hero file smaller without changing what is seen: Blender writes each bone weight and each texture coordinate as a
32-bit number; glTF 2.0 also allows normalized bytes and shorts, with no extension. A weight in 255ths moves a vertex by less than a
millimetre in the widest swing; a coordinate in 65535ths is a sixtieth of a texel of the 1024 texture.
"""
from __future__ import annotations

import json
import struct

import numpy as np

FLOAT, BYTE, SHORT = 5126, 5121, 5123


def _weights(w: np.ndarray) -> np.ndarray:
    """255ths that add up to 255 exactly: what rounding lost goes to the largest remainders."""
    w = np.clip(w, 0, None)
    w = w / np.maximum(w.sum(1, keepdims=True), 1e-9) * 255
    q = np.floor(w)
    order = np.argsort(q - w, axis=1, kind='stable')
    rank = np.argsort(order, axis=1, kind='stable')
    return (q + (rank < (255 - q.sum(1)).round()[:, None])).astype(np.uint8)


def slim(path: str) -> None:
    data = open(path, 'rb').read()
    n = struct.unpack('<I', data[12:16])[0]
    doc = json.loads(data[20:20 + n])
    blob = data[28 + n:]
    views = [blob[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in doc['bufferViews']]
    done = set()
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            for key, width in (('WEIGHTS_0', 4), ('TEXCOORD_0', 2)):
                i = prim['attributes'].get(key)
                if i is None or i in done:
                    continue
                done.add(i)
                a = doc['accessors'][i]
                if a['componentType'] != FLOAT or a.get('byteOffset'):
                    continue
                x = np.frombuffer(views[a['bufferView']], '<f4').reshape(a['count'], width)
                if key == 'WEIGHTS_0':
                    q, a['componentType'] = _weights(x), BYTE
                elif x.min() >= 0 and x.max() <= 1:
                    q, a['componentType'] = np.round(x * 65535).astype('<u2'), SHORT
                else:
                    continue
                a['normalized'] = True
                a.pop('min', None)
                a.pop('max', None)
                views[a['bufferView']] = q.tobytes()
    out = bytearray()
    for v, b in zip(doc['bufferViews'], views):
        out += b'\0' * (-len(out) % 4)
        v['byteOffset'], v['byteLength'] = len(out), len(b)
        out += b
    out += b'\0' * (-len(out) % 4)
    doc['buffers'][0]['byteLength'] = len(out)
    head = json.dumps(doc, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(out)))
        f.write(struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
