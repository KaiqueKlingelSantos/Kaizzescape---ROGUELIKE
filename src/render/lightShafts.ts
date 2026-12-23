import * as THREE from 'three';
import { landmarkPoint, type Landmark } from './landmarks';

/**
 * Shafts of light falling through the mist in front of some focal pieces: additive sheets faded at every edge, in one
 * mesh. Steady, dim (well under the bloom threshold) and never over the middle of a room. Not built on Low.
 */
const TOP = 7.5;
const WIDTH = 1.5;

export function buildShafts(landmarks: readonly Landmark[], color: number, opacity: number): THREE.Mesh | null {
  const pos: number[] = [];
  const col: number[] = [];
  const base = new THREE.Color(color);
  const U = [-1, -0.4, 0.4, 1];
  const V = [0, 0.25, 0.6, 1];
  for (const m of landmarks) for (const sx of m.spec.shafts) for (const [off, k] of [[0, 1], [0.7, 0.6]] as const) {
    const foot = landmarkPoint(m, sx + off, 1.3);
    // The light comes from the upper left of the screen, like the key light.
    const at = (u: number, v: number): number[] => {
      const w = u * WIDTH * k * (0.55 + 0.45 * (1 - v));
      return [foot.x + w * Math.SQRT1_2 - v * 3.2, v * TOP, foot.y - w * Math.SQRT1_2 - v * 0.4];
    };
    const glow = (u: number, v: number): number => (Math.abs(u) > 0.9 ? 0 : 1) * [0.25, 1, 0.7, 0][V.indexOf(v)] * k;
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
      const corners = [[U[i], V[j]], [U[i + 1], V[j]], [U[i + 1], V[j + 1]], [U[i], V[j + 1]]] as const;
      for (const c of [0, 1, 2, 0, 2, 3]) {
        const [u, v] = corners[c];
        pos.push(...at(u, v));
        const g = glow(u, v);
        col.push(base.r * g, base.g * g, base.b * g);
      }
    }
  }
  if (pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'level.shafts';
  return mesh;
}
