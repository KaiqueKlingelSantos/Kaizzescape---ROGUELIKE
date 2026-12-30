import * as THREE from 'three';

/**
 * Reads `public/models/gear.bin`, the models of the weapons and equipment, made by `art/blender/export_gear.py` from the scenes that
 * paint their pictures: "KZG1", the length of a JSON index, the index, and for every model its positions (int16 of `size`), normals
 * (int8), colors (uint8, square root of linear), light it gives (uint8) and triangles (uint16). Throws on a file it cannot trust.
 */
interface Entry { at: number; verts: number; tris: number; size: number }

/** A small thing half turned from the light keeps a trace of its own color. */
const FILL = 0.2;
const MAGIC = 0x31475a4b;
const up4 = (n: number): number => (n + 3) & ~3;

export function parseGearFile(bytes: Uint8Array): Map<string, THREE.BufferGeometry> {
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const view = new DataView(data);
  if (data.byteLength < 8 || view.getUint32(0, true) !== MAGIC) throw new Error('not a gear file');
  const start = 8 + view.getUint32(4, true);
  if (start > data.byteLength) throw new Error('gear file cut short');
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, start - 8))) as Record<string, Entry>;
  const out = new Map<string, THREE.BufferGeometry>();
  for (const [key, e] of Object.entries(index)) {
    let at = start + e.at;
    const next = (length: number): number => { const here = at; at += up4(length); return here; };
    const n = e.verts;
    const [p, q, c, l, t] = [next(n * 6), next(n * 3), next(n * 3), next(n), next(e.tris * 6)];
    if (at > data.byteLength) throw new Error(`gear file cut short at ${key}`);
    const pos = Float32Array.from(new Int16Array(data, p, n * 3), (v) => (v / 32767) * e.size);
    const nor = Float32Array.from(new Int8Array(data, q, n * 3), (v) => v / 127);
    const col = Float32Array.from(new Uint8Array(data, c, n * 3), (v) => (v / 255) ** 2);
    const glow = Float32Array.from(new Uint8Array(data, l, n), (v) => Math.max(FILL, v / 255));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(data.slice(t, t + e.tris * 6)), 1));
    out.set(`gear.${key}`, g);
  }
  return out;
}

/** Where the file is, from the public folder. */
export const GEAR_FILE = 'models/gear.bin';
