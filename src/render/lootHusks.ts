import * as THREE from 'three';
import type { Husk } from '../data/lootTheme';
import { piece, smooth } from './interactables';
import { blob, block, join, turned } from './sculpt';

/** The pieces a world sheds with its rewards: one small form each, and one way to move that no other world shares. */

const two = (a: number, b: number, at: (p: THREE.Vector3) => number) => {
  const [ca, cb] = [new THREE.Color(a), new THREE.Color(b)];
  return (p: THREE.Vector3, _n: THREE.Vector3, out: THREE.Color): void => { out.copy(ca).lerp(cb, Math.min(1, Math.max(0, at(p)))); };
};

export function huskForm(husk: Husk): THREE.BufferGeometry {
  switch (husk) {
    case 'leaf': // Folded along its vein.
      return join([1, -1].map((s) => piece(blob([0.036, 0.007, 0.095], { detail: 1, lump: 0 }).rotateZ(s * 0.5).translate(s * 0.028, 0.012, 0), two(0x3f7a2c, 0xa8cf4a, (p) => 0.5 + p.z * 6), 0.18, 30)));
    case 'ash': // A flake of bone, lit cold from under.
      return piece(blob([0.05, 0.085, 0.02], { detail: 0, lump: 0.35, seed: 4 }), two(0x7fe0d0, 0xf2f6ee, (p) => 0.4 + p.y * 6), 0.75, 10);
    case 'scale': // An armor scale with its rivet.
      return join([
        piece(block(0.13, 0.022, 0.16, { chamfer: 0.012 }), two(0x9a2830, 0xe2d2c6, (p) => 0.45 + p.z * 5), 0.2, 20),
        piece(blob([0.024, 0.018, 0.024], { detail: 1, lump: 0 }).translate(0, 0.024, -0.045), 0xffcf7a, 0.35),
      ]);
    case 'rune': // A cut triangle with a bright heart.
      return join([
        piece(turned([[0, -0.012], [0.11, -0.012], [0.11, 0.012], [0, 0.012]], 3), 0x6f86e0, 0.4, 10),
        piece(turned([[0, 0.012], [0.055, 0.016], [0, 0.026]], 3).rotateY(Math.PI), 0xffe6a0, 0.9, 10),
      ]);
    case 'splinter': // A corner of something that is not here.
      return join([
        piece(block(0.11, 0.11, 0.11, { chamfer: 0.008 }), two(0x2a1c4c, 0x8a62e0, (p) => 0.5 + (p.x + p.y) * 4.5), 0.35, 20),
        piece(block(0.045, 0.045, 0.045, { chamfer: 0.005 }).translate(0.055, 0.055, 0.055), 0xd2b4ff, 0.9, 20),
      ]);
  }
}

/**
 * Where piece `i` of `n` is, `t` (0–1) through its life, around the reward. Writes offset, turn and size into `at`
 * (position relative to the reward's place on the floor).
 */
export function huskPose(husk: Husk, t: number, i: number, n: number, seed: number, at: THREE.Object3D): void {
  const a = (i / n) * Math.PI * 2 + seed * 2.399, own = ((i * 0.618 + seed * 0.37) % 1 + 1) % 1, out = 1 - (1 - t) * (1 - t);
  const end = 1 - smooth((t - 0.7) / 0.3), grow = smooth(t / 0.08);
  let r = 0, h = 0, s = end * grow, turn = 0;
  switch (husk) {
    case 'leaf': { // Thrown up, then rocks its way down.
      r = (0.35 + own * 0.35) * out;
      h = 0.06 + Math.max(0, 0.45 + 1.5 * t - 2.4 * t * t) * (0.8 + own * 0.4);
      turn = Math.sin(t * 9 + own * 6) * 0.12;
      at.rotation.set(Math.sin(t * 9 + own * 6) * 0.7, a + t * 2, Math.cos(t * 7 + own * 4) * 0.6);
      break;
    }
    case 'ash': // Rises and thins, as if nothing held it.
      r = 0.16 + own * 0.14 + t * 0.12;
      h = 0.15 + t * (1.1 + own * 0.5);
      s *= 1 - 0.6 * t;
      turn = t * 1.4;
      at.rotation.set(t * 3 + own * 5, a + t * 2, own * 4);
      break;
    case 'scale': { // Heavy: out fast, one hop, and it lies there.
      const fall = Math.min(1, t / 0.32), hop = Math.min(1, Math.max(0, (t - 0.32) / 0.2));
      r = (0.45 + own * 0.35) * Math.min(1, out * 1.3);
      h = 0.03 + (t < 0.32 ? 0.45 * (1 - fall * fall) + Math.sin(fall * Math.PI) * 0.2 : Math.sin(hop * Math.PI) * 0.09);
      const air = 1 - Math.min(1, t / 0.52);
      at.rotation.set(air * 9, a, air * 6);
      break;
    }
    case 'rune': // Falls into its place on a circle and keeps it.
      r = 0.44 * smooth(t / 0.3);
      h = 0.5 + 0.1 * Math.sin(t * Math.PI * 2 + i * 2);
      turn = t * 1.6;
      at.rotation.set(Math.PI / 2 - 0.5, 0, a + turn);
      break;
    case 'splinter': // Comes from outside, drawn in, and is gone before it arrives.
      r = 0.85 * (1 - t * t) + 0.05;
      h = 0.35 + own * 0.35;
      s = smooth(t / 0.15) * (1 - t) * 1.15;
      turn = t * t * 2.6;
      at.rotation.set(own * 5 + t * 5, t * 7, own * 3);
      break;
  }
  at.position.set(Math.cos(a + turn) * r, h, Math.sin(a + turn) * r);
  at.scale.setScalar(Math.max(0, s));
}
