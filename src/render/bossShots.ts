import * as THREE from 'three';
import type { BossShot } from '../data/artDirection';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * What each floor's boss throws (docs/ART_BIBLE.md §6). The color of danger stays one for the whole game, so the boss is
 * told by the outline alone. Every shape flies along +x, one unit is the shot's collision radius.
 */
function outline(points: Array<[number, number]>, sides: number): THREE.BufferGeometry {
  // A profile (radius, along x) turned around the line of flight.
  return new THREE.LatheGeometry(points.map(([r, x]) => new THREE.Vector2(r, x)), sides).rotateZ(-Math.PI / 2);
}

const SHOTS: Record<BossShot, () => THREE.BufferGeometry> = {
  // A root thorn: a long point and two barbs.
  thorn: () => mergeGeometries([
    new THREE.ConeGeometry(0.62, 2.7, 6).rotateZ(-Math.PI / 2).translate(0.15, 0, 0),
    new THREE.ConeGeometry(0.3, 1.1, 5).rotateZ(Math.PI / 5).translate(-0.55, 0, 0.62).rotateX(0.2),
    new THREE.ConeGeometry(0.3, 1.1, 5).rotateZ(Math.PI / 5).translate(-0.55, 0, -0.62).rotateX(-0.2),
  ].map((g) => g.toNonIndexed()))!,
  // A bell that swings mouth first.
  bell: () => outline([[0, -0.95], [0.34, -0.85], [0.5, -0.45], [0.58, 0.2], [0.98, 0.72], [0.98, 0.86], [0, 0.86]], 10),
  // A heavy drop of blood, its tail behind.
  drop: () => outline([[0, -1.5], [0.16, -0.95], [0.5, -0.3], [0.78, 0.25], [0.66, 0.72], [0.34, 0.95], [0, 1]], 8),
  // A torn page, flat to the ground so its corners are seen from above.
  page: () => new THREE.BoxGeometry(1.75, 0.16, 1.35).rotateY(0.35).toNonIndexed(),
  // A needle with an eye.
  needle: () => mergeGeometries([
    new THREE.OctahedronGeometry(1, 0).scale(1.7, 0.3, 0.36).translate(0.35, 0, 0),
    new THREE.TorusGeometry(0.42, 0.16, 5, 10).rotateX(Math.PI / 2).translate(-1.35, 0, 0).toNonIndexed(),
  ])!,
  // A shard of crown: a bent band with three points.
  crown: () => mergeGeometries([
    new THREE.CylinderGeometry(0.85, 0.85, 0.34, 7, 1).rotateX(Math.PI / 2).rotateY(Math.PI / 2).scale(0.5, 1, 1).translate(-0.55, 0, 0),
    ...[-0.62, 0, 0.62].map((z) => new THREE.ConeGeometry(0.28, z === 0 ? 1.6 : 1.15, 4).rotateZ(-Math.PI / 2).translate(z === 0 ? 0.35 : 0.12, 0, z)),
  ].map((g) => (g.index ? g.toNonIndexed() : g)))!,
};

export function bossShotGeometry(shot: BossShot): THREE.BufferGeometry {
  return SHOTS[shot]();
}
