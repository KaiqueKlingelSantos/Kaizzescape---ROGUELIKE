import * as THREE from 'three';
import type { ThreatShot } from '../data/threatVfx';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * What enemies throw (docs/ART_BIBLE.md §6, docs/combat-overhaul/COMBAT_ART_DIRECTION.md). The color of danger stays one for
 * the whole game, so who threw it is told by the outline alone. Every shape flies along +x, one unit is the shot's collision
 * radius, and no outline is smaller than what hits.
 */
const joined = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;

function outline(points: Array<[number, number]>, sides: number): THREE.BufferGeometry {
  // A profile (radius, along x) turned around the line of flight.
  return new THREE.LatheGeometry(points.map(([r, x]) => new THREE.Vector2(r, x)), sides).rotateZ(-Math.PI / 2);
}

const SHOTS: Record<ThreatShot, () => THREE.BufferGeometry> = {
  // A root thorn: a long point and two barbs.
  thorn: () => mergeGeometries([
    new THREE.ConeGeometry(0.62, 2.7, 6).rotateZ(-Math.PI / 2).translate(0.15, 0, 0),
    new THREE.ConeGeometry(0.3, 1.1, 5).rotateZ(Math.PI / 5).translate(-0.55, 0, 0.62).rotateX(0.2),
    new THREE.ConeGeometry(0.3, 1.1, 5).rotateZ(Math.PI / 5).translate(-0.55, 0, -0.62).rotateX(-0.2),
  ].map((g) => g.toNonIndexed()))!,
  // A bell that swings mouth first.
  bell: () => outline([[0, -0.95], [0.34, -0.85], [0.5, -0.45], [0.58, 0.2], [0.98, 0.72], [0.98, 0.86], [0, 0.86]], 10),
  // A crescent of blood, lying flat, its back to where it flies.
  crescent: () => {
    const half = 1.62, r = 1.12, tip = new THREE.Vector2(Math.cos(half) * r, Math.sin(half) * r), back = -0.95, inner = Math.hypot(tip.x - back, tip.y), a = Math.atan2(tip.y, tip.x - back);
    const moon = new THREE.Shape().absarc(0, 0, r, -half, half, false).absarc(back, 0, inner, a, -a, true);
    return new THREE.ExtrudeGeometry(moon, { depth: 0.24, bevelEnabled: false, curveSegments: 9 }).scale(1.6, 1, 1).translate(-0.7, 0, -0.12).rotateX(-Math.PI / 2);
  },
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
  orb: () => new THREE.SphereGeometry(1, 12, 8),
  // A spore: a soft body and the hairs that carry it.
  spore: () => joined([
    new THREE.SphereGeometry(0.72, 8, 6),
    ...Array.from({ length: 7 }, (_, i) => new THREE.ConeGeometry(0.17, 0.55, 4).translate(0, 0.85, 0).rotateX(Math.PI / 2 * (i % 2 ? 0.82 : 1.1)).rotateY((i / 7) * Math.PI * 2)),
  ]),
  // A splinter off a hollow trunk: long, split at the back.
  splinter: () => joined([
    new THREE.OctahedronGeometry(1, 0).scale(1.75, 0.34, 0.5).translate(0.2, 0, 0),
    new THREE.ConeGeometry(0.2, 1.25, 4).rotateZ(Math.PI / 2).rotateY(0.38).translate(-1.0, 0, 0.42),
    new THREE.ConeGeometry(0.2, 1.25, 4).rotateZ(Math.PI / 2).rotateY(-0.38).translate(-1.0, 0, -0.42),
  ]),
  // A crossbow bolt: broad head, shaft, two vanes.
  bolt: () => joined([
    new THREE.ConeGeometry(0.62, 1.15, 4).rotateX(Math.PI / 4).rotateZ(-Math.PI / 2).scale(1, 0.5, 1).translate(1.15, 0, 0),
    new THREE.BoxGeometry(2.3, 0.26, 0.26).translate(-0.3, 0, 0),
    new THREE.BoxGeometry(0.75, 0.08, 1.2).translate(-1.2, 0, 0),
  ]),
  // A gob of burning wax: round in front, dragging two drips.
  gob: () => joined([
    outline([[0, -1.35], [0.2, -0.8], [0.62, -0.35], [0.86, 0.2], [0.72, 0.68], [0.36, 0.92], [0, 0.98]], 7),
    new THREE.SphereGeometry(0.3, 6, 4).translate(-1.15, 0, 0.5),
    new THREE.SphereGeometry(0.21, 6, 4).translate(-1.55, 0, -0.38),
  ]),
  // A quill: nib, shaft, a barb on one side only.
  quill: () => joined([
    new THREE.ConeGeometry(0.2, 0.9, 4).rotateZ(-Math.PI / 2).translate(1.55, 0, 0),
    new THREE.BoxGeometry(2.5, 0.14, 0.16).translate(-0.1, 0, 0),
    new THREE.OctahedronGeometry(1, 0).scale(1.15, 0.1, 0.62).translate(-0.75, 0, 0.3),
    new THREE.OctahedronGeometry(1, 0).scale(0.9, 0.1, 0.34).translate(-0.6, 0, -0.18),
  ]),
  // A letter torn off a page: a bracket, a bar and a dot, lying flat.
  letter: () => joined([
    new THREE.BoxGeometry(1.7, 0.3, 0.34).translate(0, 0, -0.62),
    new THREE.BoxGeometry(0.36, 0.3, 1.5).translate(0.62, 0, 0),
    new THREE.BoxGeometry(1.2, 0.3, 0.32).translate(-0.05, 0, 0.62),
    new THREE.OctahedronGeometry(0.34, 0).translate(-0.6, 0, 0.02),
  ]),
  // Swallowed light, spat out broken: three splinters that no longer touch.
  glass: () => joined([
    new THREE.TetrahedronGeometry(0.85, 0).scale(1.35, 0.5, 0.75).rotateY(0.4).translate(0.55, 0, 0.12),
    new THREE.TetrahedronGeometry(0.7, 0).scale(1.1, 0.5, 0.8).rotateY(2.3).translate(-0.5, 0, 0.5),
    new THREE.TetrahedronGeometry(0.6, 0).scale(1.2, 0.5, 0.7).rotateY(4.1).translate(-0.55, 0, -0.5),
  ]),
};

export function threatShotGeometry(shot: ThreatShot): THREE.BufferGeometry {
  return SHOTS[shot]();
}
