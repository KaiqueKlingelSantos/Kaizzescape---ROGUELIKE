import * as THREE from 'three';
import { piece } from './interactables';
import { blob, join, sculpted, type Vec3 } from './sculpt';

/** Light drawn as plain shapes: a disc on the floor, a fan of rays, a shaft. One basic program, faded by its own vertices. */
function faded(points: Array<[Vec3, number]>, idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(([p]) => p), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(points.flatMap(([, a]) => [1, 1, 1, a]), 4));
  g.setIndex(idx);
  return g;
}
export function disc(): THREE.BufferGeometry {
  const n = 18, pts: Array<[Vec3, number]> = [[[0, 0, 0], 1]], idx: number[] = [];
  for (const [r, a] of [[0.4, 0.55], [0.7, 0.16], [1, 0]]) for (let i = 0; i < n; i++) pts.push([[Math.cos((i / n) * Math.PI * 2) * r, 0, Math.sin((i / n) * Math.PI * 2) * r], a]);
  for (let i = 0; i < n; i++) { const [a, b] = [1 + i, 1 + ((i + 1) % n)]; idx.push(0, b, a); for (const k of [0, n]) idx.push(a + k, b + k, a + n + k, b + k, b + n + k, a + n + k); }
  return faded(pts, idx);
}
export function rays(): THREE.BufferGeometry {
  const n = 9, pts: Array<[Vec3, number]> = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, l = i % 3 === 0 ? 1 : i % 3 === 1 ? 0.62 : 0.8, w = 0.1;
    pts.push([[0, 0, 0], 0.75], [[Math.cos(a - w) * l, Math.sin(a - w) * l, 0], 0], [[Math.cos(a + w) * l, Math.sin(a + w) * l, 0], 0]);
    idx.push(i * 3, i * 3 + 1, i * 3 + 2);
  }
  return faded(pts, idx);
}
export function shaft(): THREE.BufferGeometry {
  const n = 14, pts: Array<[Vec3, number]> = [], idx: number[] = [];
  for (const [h, w, a] of [[0, 0.5, 0.6], [0.45, 0.62, 0.3], [1, 0.8, 0]]) for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    // Uneven: light through a broken lid, not a tube.
    pts.push([[Math.cos(t) * w, h * (0.8 + 0.2 * Math.sin(t * 3)), Math.sin(t) * w * 0.42], a * (0.55 + 0.45 * Math.sin(t * 5 + 1))]);
  }
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  return faded(pts, idx);
}
/** A column of light with no edge to it, flat to the camera: strongest a hand over the floor, gone at its sides and top. */
export function pillar(): THREE.BufferGeometry {
  const xs = [-1, -0.62, -0.3, 0, 0.3, 0.62, 1], pts: Array<[Vec3, number]> = [], idx: number[] = [], n = xs.length;
  for (const [h, w, a] of [[0, 0.8, 0], [0.1, 1, 0.8], [0.45, 0.8, 0.4], [1, 0.55, 0]]) for (const x of xs) pts.push([[x * w, h - (h ? 0 : 0.03 * (1 - x * x)), 0], a * (1 - Math.abs(x)) ** 1.5]);
  for (let j = 0; j < 3; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  return faded(pts, idx);
}
export const soft = (color: number, add: boolean): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });

/** `n` splinters in a ring, uneven in height, all leaning the way they turn: how rare an offer is, told by a form. */
export const shardRing = (n: number): THREE.BufferGeometry => sculpted(`offer.shards.${n}`, () => ({ ring: join(Array.from({ length: n }, (_, i) =>
  piece(blob([0.026, 0.078, 0.018], { detail: 0, lump: 0.2, seed: i + 2 }), (_p, _n, out) => out.setScalar(0.85), 1, 10).rotateZ(0.35).translate(0.44 + (i % 2) * 0.07, ((i * 0.37) % 1 - 0.5) * 0.22, 0).rotateY((i / n) * Math.PI * 2))) })).ring;
