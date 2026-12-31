import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';
import { triangles } from '../src/render/sculpt';

/**
 * The Citadel's sculpted garrison (docs/visual-overhaul/CREATURE_REDESIGN.md §3), checked as the game builds it: merged,
 * with outlines. `reach` is the farthest a model may go from its origin along x and z: 1.9 collision radii, except the
 * hound, which is a long strip of cloth and trails behind itself.
 */
interface Creature { id: string; parts: string[]; top: number; maxTriangles: number; reach?: { x: number; front: number; back: number }; floats?: boolean }
const CREATURES: Creature[] = [
  { id: 'enemy.standard_bearer', parts: ['staff', 'standard'], top: 2.7, maxTriangles: 3600 },
  { id: 'enemy.shieldbearer', parts: ['shield'], top: 1.8, maxTriangles: 3600 },
  { id: 'enemy.executioner', parts: ['armL', 'armR', 'spin'], top: 2.3, maxTriangles: 4500 },
  { id: 'enemy.gargoyle', parts: ['wingL', 'wingR'], top: 2.1, maxTriangles: 3000, floats: true },
  { id: 'enemy.blood_hound', parts: [], top: 0.95, maxTriangles: 3000, reach: { x: 0.55, front: 1.05, back: 1.1 } },
];

const build = (id: string): ModelRig => { const d = getEnemy(id); return buildEnemy(d.shape, d.color, d.accent); };
const meshes = (o: THREE.Object3D): THREE.Mesh[] => { const out: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); }); return out; };
/** The bounds of the model, or of some of its meshes, outline shells excluded. */
function bounds(r: ModelRig, which: (m: THREE.Mesh) => boolean = () => true, under: THREE.Object3D = r.root): THREE.Box3 {
  r.root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const m of meshes(under)) {
    if (r.outlines.includes(m) || !which(m)) continue;
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  }
  return box;
}
const painted = (m: THREE.Mesh): boolean => (m.material as THREE.MeshStandardMaterial).vertexColors;
const under = (o: THREE.Object3D) => { const set = new Set(meshes(o)); return (m: THREE.Mesh) => set.has(m); };

/** Area (m²) of the glow the game camera sees (pitch 52°) while the model faces `turn` radians away from it. */
function litArea(r: ModelRig, turn: number, from: THREE.Object3D = r.root): number {
  r.root.updateMatrixWorld(true);
  const pitch = THREE.MathUtils.degToRad(52);
  const eye = new THREE.Vector3(Math.sin(turn) * Math.cos(pitch), Math.sin(pitch), Math.cos(turn) * Math.cos(pitch));
  const lit = (m: THREE.Mesh) => r.glow.includes(m.material as THREE.MeshStandardMaterial);
  const solid = meshes(r.root).filter((m) => !r.outlines.includes(m) && !lit(m));
  for (const m of solid) (m.material as THREE.Material).side = THREE.DoubleSide;
  const ray = new THREE.Raycaster();
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let area = 0;
  for (const m of meshes(from).filter(lit)) {
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, i + k).applyMatrix4(m.matrixWorld));
      const n = b.clone().sub(a).cross(c.clone().sub(a)).multiplyScalar(0.5);
      const facing = n.dot(eye);
      if (facing <= 0) continue;
      ray.set(a.clone().add(b).add(c).divideScalar(3).addScaledVector(eye, 0.004), eye);
      if (ray.intersectObjects(solid, false).length === 0) area += facing;
    }
  }
  return area;
}

describe('Citadel creatures', () => {
  it.each(CREATURES)('$id: contract parts, finite geometry, budgets, painted colors', ({ id, parts, top, maxTriangles }) => {
    const r = build(id);
    expect(Object.keys(r.parts).sort()).toEqual([...parts].sort());
    expect(r.top).toBeCloseTo(top, 5);
    const all = meshes(r.root);
    // The Executioner's wheel turns on its own; the bearer's cloth comes off its spear when it plants the banner.
    expect(all.length).toBeLessThanOrEqual(7 + (id === 'enemy.executioner' ? 3 : id === 'enemy.standard_bearer' ? 1 : 0));
    expect(all.reduce((n, m) => n + triangles(m.geometry), 0)).toBeLessThanOrEqual(maxTriangles);
    for (const m of all) for (const k of ['position', 'normal']) expect((m.geometry.getAttribute(k).array as Float32Array).every(Number.isFinite), k).toBe(true);
    // One painted material, and no painted mesh in a single flat color.
    const skins = all.filter(painted);
    expect(new Set(skins.map((m) => m.material)).size).toBe(1);
    for (const m of skins) {
      const c = m.geometry.getAttribute('color');
      expect((c.array as Float32Array).every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
      const tones = new Set<string>();
      for (let i = 0; i < c.count; i++) tones.add(`${c.getX(i).toFixed(2)},${c.getY(i).toFixed(2)},${c.getZ(i).toFixed(2)}`);
      expect(tones.size).toBeGreaterThan(20);
    }
    // Everything the view flashes, tints or dissolves is tracked, and something glows.
    for (const m of all) if (!r.outlines.includes(m)) expect(r.materials).toContain(m.material);
    expect(r.glow.length).toBeGreaterThan(0);
    for (const m of r.glow) expect(all.some((o) => o.material === m)).toBe(true);
  });

  it.each(CREATURES)('$id: feet on the ground, top at the health bar, body around its origin', ({ id, reach, floats }) => {
    const r = build(id);
    const b = bounds(r);
    if (floats) expect(b.min.y, 'a flyer clears the floor (KZS-095)').toBeGreaterThan(0.3);
    else expect(Math.abs(b.min.y)).toBeLessThan(0.06);
    expect(Math.abs(b.max.y - r.top)).toBeLessThanOrEqual(r.top * 0.1);
    const k = getEnemy(id).radius * 1.9;
    expect(Math.max(-b.min.x, b.max.x)).toBeLessThan(reach?.x ?? k);
    expect(b.max.z).toBeLessThan(reach?.front ?? k);
    expect(-b.min.z).toBeLessThan(reach?.back ?? k);
  });

  // Nobody is left inside the armor: the one lit seam is what looks back, so it shows from the game camera.
  it.each(CREATURES)('$id: the lit seam shows from the front and from 40° to each side', ({ id }) => {
    const r = build(id);
    for (const turn of [0, 0.7, -0.7]) expect(litArea(r, turn), `turn ${turn}`).toBeGreaterThan(0.0025);
  });

  it('Shieldbearer: the gate is wider than its bearer, hides its legs and still lets the visor and the bow show', () => {
    const r = build('enemy.shieldbearer');
    const shield = r.parts.shield;
    expect(shield.position.toArray()).toEqual([0, 0.82, 0.48]);
    const gate = bounds(r, () => true, shield);
    const onGate = under(shield);
    const body = bounds(r, (m) => !onGate(m));
    expect(gate.max.x - gate.min.x).toBeGreaterThan(1.2);
    expect(gate.max.x).toBeGreaterThan(body.max.x);
    expect(gate.min.y).toBeLessThan(0.15);
    expect(body.max.y - gate.max.y).toBeGreaterThan(0.2);
    // The crossbow rests on the gate: something of the body stands in front of it, above it.
    expect(body.max.z).toBeGreaterThan(0.5);
    // Guard down, as the view poses it: a corner of the gate digs into the floor (the first model's went 0.31 m down).
    shield.position.y = 0.82 - 0.45;
    shield.rotation.set(0.9, 0.5, 0);
    expect(bounds(r, () => true, shield).min.y).toBeGreaterThan(-0.4);
  });

  it('Standard-Bearer: the banner towers over the bearer, and the windup leaves the hand on the pole', () => {
    const r = build('enemy.standard_bearer');
    const staff = r.parts.staff;
    expect(staff.position.toArray()).toEqual([0.36, 0, 0.1]);
    const onStaff = under(staff);
    const body = bounds(r, (m) => !onStaff(m));
    expect(bounds(r, () => true, staff).max.y).toBeGreaterThan(body.max.y * 1.5);
    // The sigil on the cloth is lit, high above the ground.
    const sigil = bounds(r, (m) => r.glow.includes(m.material as THREE.MeshStandardMaterial), staff);
    expect(sigil.min.y).toBeGreaterThan(1.1);
    staff.rotation.z = -0.4;
    expect(bounds(r, painted, staff).min.x).toBeLessThan(0.3);
  });

  it('Executioner: the gear turns clear of the ground around a lit hub seen from behind, and one arm is a blade', () => {
    const r = build('enemy.executioner');
    const { spin, armL, armR } = r.parts;
    expect(spin.position.toArray()).toEqual([0, 1.35, -0.5]);
    for (const [arm, s] of [[armL, -1], [armR, 1]] as const) expect(arm.position.toArray()).toEqual([0.72 * s, 1.5, 0]);
    for (const a of [0, 0.2, 0.9]) { spin.rotation.z = a; expect(bounds(r, () => true, spin).min.y).toBeGreaterThan(0.3); }
    spin.rotation.z = 0;
    expect(litArea(r, Math.PI, spin)).toBeGreaterThan(0.004);
    const left = bounds(r, () => true, armL).getSize(new THREE.Vector3()), right = bounds(r, () => true, armR).getSize(new THREE.Vector3());
    expect(right.x * right.y).toBeGreaterThan(left.x * left.y * 1.2);
    // Neither arm touches the floor at rest or in its windup and swing.
    for (const a of [0, 0.6, -1.2]) { armL.rotation.x = a; armR.rotation.x = a > 0 ? a : -a * 0.5; expect(bounds(r, painted, armR).min.y).toBeGreaterThan(-0.05); }
  });

  it('Gargoyle: wide stone wings on their shoulders around a long open spout', () => {
    const r = build('enemy.gargoyle');
    const { wingL, wingR } = r.parts;
    expect(wingL.position.toArray()).toEqual([-0.16, 0.32, -0.06]);
    expect(wingR.position.toArray()).toEqual([0.16, 0.32, -0.06]);
    const L = bounds(r, () => true, wingL), R = bounds(r, () => true, wingR);
    expect(R.max.x - L.min.x).toBeGreaterThan(1.6);
    const wings = (m: THREE.Mesh) => under(wingL)(m) || under(wingR)(m);
    const body = bounds(r, (m) => !wings(m));
    expect(body.max.z).toBeGreaterThan(0.6);
    expect(body.max.x - body.min.x).toBeLessThan((R.max.x - L.min.x) * 0.55);
  });

  it('Blood Hound: a long low strip, not a box on legs', () => {
    const b = bounds(build('enemy.blood_hound')).getSize(new THREE.Vector3());
    expect(b.z).toBeGreaterThan(b.y * 1.7);
    expect(b.z).toBeGreaterThan(b.x * 1.9);
  });

  it.each(CREATURES)('$id: every build owns its geometry, and disposing one leaves the next intact', ({ id }) => {
    const a = build(id);
    const before = meshes(a.root).map((m) => (m.geometry.getAttribute('position').array as Float32Array).slice());
    const owned = new Set(meshes(a.root).map((m) => m.geometry));
    disposeRig(a);
    const b = meshes(build(id).root);
    for (const m of b) expect(owned.has(m.geometry)).toBe(false);
    expect(b.map((m) => m.geometry.getAttribute('position').array)).toEqual(before);
  });
});
