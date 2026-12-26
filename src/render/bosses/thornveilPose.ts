import * as THREE from 'three';
import type { AIState } from '../../sim/types';
import { LAMPS } from '../creatures/forest';
import type { ModelRig } from '../models';

/** How far his thorns are out per phase, how bright his lamps burn, and the wood's tint: green sap, then rot once torn from the ground. */
const GROWN = [0.3, 0.82, 1], LAMP = [0.08, 0.2, 0.42], ROT = new THREE.Color(0xc79a86);
const FULL = 1.5, WHITE = new THREE.Color(0xffffff), M = new THREE.Matrix4();

export interface ThornveilLook { grown: number; lamps: number; lampLight: Float32Array }

/** Thornveil's body between his blows: it grows with the phase, and its lamps count the last lantern's waves down. */
export function poseThornveil(rig: ModelRig, v: ThornveilLook, alive: boolean, phase: number, ai: AIState | null, dt: number, flashing: boolean): void {
  const p = Math.min(2, Math.max(0, phase - 1));
  v.grown += (GROWN[p] - v.grown) * (1 - Math.exp(-dt * 2.2));
  // Pushes out past its size and settles while it is still far from it: growth, not a switch.
  rig.parts.growth.scale.setScalar(v.grown * (1 + 0.35 * Math.max(0, GROWN[p] - v.grown)));
  const special = ai?.attack?.kind === 'lanterns' && (ai.state === 'windup' || ai.state === 'active');
  if (!special) v.lamps = 3;
  const flesh = (rig.parts.growth.children[0] as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial | undefined;
  flesh?.color.lerpColors(WHITE, ROT, Math.max(0, v.grown - GROWN[1]) / (GROWN[2] - GROWN[1]));
  const lamps = rig.parts.lamps as THREE.InstancedMesh, light = lamps.material as THREE.MeshStandardMaterial;
  let brightest = 0;
  for (let i = 0; i < 3; i++) {
    const want = !alive ? FULL : special ? (i < v.lamps ? FULL : 0) : LAMP[p];
    v.lampLight[i] += (want - v.lampLight[i]) * (1 - Math.exp(-dt * (want < v.lampLight[i] ? 14 : 3.5)));
    brightest = Math.max(brightest, v.lampLight[i]);
  }
  if (!flashing) light.emissiveIntensity = (light.userData.baseIntensity as number) * brightest;
  for (let i = 0; i < 3; i++) {
    // One light for the three: what is dimmer than the brightest is smaller, down to an empty lamp.
    const [x, y, z] = LAMPS[i], k = Math.cbrt(v.lampLight[i] / Math.max(1e-3, brightest));
    lamps.setMatrixAt(i, M.makeScale(k, k, k).setPosition(x, y, z));
  }
  lamps.instanceMatrix.needsUpdate = true;
}
