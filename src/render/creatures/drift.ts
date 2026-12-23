import * as THREE from 'three';
import { mesh, type ModelRig } from '../models';
import type { Vec3 } from '../sculpt';

/**
 * Loose pieces (docs/visual-overhaul/CREATURE_REDESIGN.md §5): parts of a Void creature that hang near it, bob and turn
 * on their own beat, and close on it while it winds up an attack. Drawn only: no collider and no rule reads them.
 */

/** Adds a loose piece modeled around its own origin, at rest at `at`. */
export function addDrift(r: ModelRig, at: Vec3, geo: THREE.BufferGeometry, mat: THREE.Material): void {
  let all = r.parts.drift as THREE.Group | undefined;
  if (!all) {
    all = new THREE.Group();
    r.body.add(all);
    r.parts.drift = all;
  }
  const piece = new THREE.Group();
  piece.position.set(...at);
  piece.userData.home = new THREE.Vector3(...at);
  piece.add(mesh(geo, mat));
  all.add(piece);
}

/** How far a piece strays from its place (m) and how far it turns (rad). */
const STRAY = 0.055, TURN = 0.16;
/** Share of the way to the body's middle a piece has gone when the windup ends. */
const GATHER = 0.22;

/** Places the loose pieces at `time`; `gather` (0–1) is the progress of a windup, `middle` the height they close on. */
export function poseDrift(drift: THREE.Object3D, time: number, gather: number, middle: number): void {
  for (let i = 0; i < drift.children.length; i++) {
    const c = drift.children[i];
    const home = c.userData.home as THREE.Vector3;
    const beat = 1.15 + i * 0.37, from = i * 2.1;
    const free = 1 - gather, k = 1 - GATHER * gather;
    c.position.set(
      home.x * k + Math.sin(time * beat * 0.7 + from) * STRAY * 0.5 * free,
      middle + (home.y - middle) * k + Math.sin(time * beat + from) * STRAY * free,
      home.z * k + Math.cos(time * beat * 0.6 + from) * STRAY * 0.5 * free,
    );
    c.rotation.set(Math.sin(time * beat * 0.8 + from) * TURN * free, Math.sin(time * beat * 0.5 + from) * TURN * free, Math.cos(time * beat * 0.9 + from) * TURN * free);
  }
}
