import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';
import { triangles } from '../src/render/sculpt';

/**
 * The Ruins' sculpted servants (docs/visual-overhaul/CREATURE_REDESIGN.md §4), checked as the game builds them: merged,
 * with outlines. `maxMeshes` is 7, or what the model it replaces cost. `light` lists the turns (radians away from the
 * camera) at which some of the creature's light must still show.
 */
interface Creature { id: string; parts: string[]; top: number; maxTriangles: number; maxMeshes: number; floats?: boolean }
const CREATURES: Creature[] = [
  { id: 'enemy.wandering_glyph', parts: ['adopt', 'halo'], top: 1.7, maxTriangles: 2600, maxMeshes: 7 },
  { id: 'enemy.prism_sentinel', parts: ['halo'], top: 2.2, maxTriangles: 3000, maxMeshes: 7 },
  { id: 'enemy.bibliophage', parts: ['swing'], top: 1.3, maxTriangles: 3400, maxMeshes: 7 },
  { id: 'enemy.paper_bird', parts: ['wingL', 'wingR'], top: 1.6, maxTriangles: 1000, maxMeshes: 5, floats: true },
  { id: 'enemy.scribe', parts: ['armL', 'armR'], top: 2.1, maxTriangles: 3600, maxMeshes: 8 },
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
const worldAt = (r: ModelRig, o: THREE.Object3D): number[] => { r.root.updateMatrixWorld(true); return o.getWorldPosition(new THREE.Vector3()).toArray(); };
const close = (a: number[], b: number[]): void => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 5));

/** Area (m²) of `lit` materials the game camera sees (pitch 52°) while the model faces `turn` radians away from it. */
function litArea(r: ModelRig, turn: number, from: THREE.Object3D = r.root): number {
  r.root.updateMatrixWorld(true);
  const pitch = THREE.MathUtils.degToRad(52);
  const eye = new THREE.Vector3(Math.sin(turn) * Math.cos(pitch), Math.sin(pitch), Math.cos(turn) * Math.cos(pitch));
  const lit = (m: THREE.Mesh) => !painted(m) && !r.outlines.includes(m);
  const solid = meshes(r.root).filter((m) => !r.outlines.includes(m) && !lit(m));
  for (const m of solid) (m.material as THREE.Material).side = THREE.DoubleSide;
  const ray = new THREE.Raycaster();
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let area = 0;
  for (const m of meshes(from).filter(lit)) {
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, i + k).applyMatrix4(m.matrixWorld));
      const facing = b.clone().sub(a).cross(c.clone().sub(a)).multiplyScalar(0.5).dot(eye);
      if (facing <= 0) continue;
      ray.set(a.clone().add(b).add(c).divideScalar(3).addScaledVector(eye, 0.004), eye);
      if (ray.intersectObjects(solid, false).length === 0) area += facing;
    }
  }
  return area;
}

describe('Ruins creatures', () => {
  it.each(CREATURES)('$id: contract parts, finite geometry, budgets, painted colors', ({ id, parts, top, maxTriangles, maxMeshes }) => {
    const r = build(id);
    expect(Object.keys(r.parts).sort()).toEqual([...parts].sort());
    expect(r.top).toBeCloseTo(top, 5);
    const all = meshes(r.root);
    expect(all.length).toBeLessThanOrEqual(maxMeshes);
    expect(all.reduce((n, m) => n + triangles(m.geometry), 0)).toBeLessThanOrEqual(maxTriangles);
    for (const m of all) for (const k of ['position', 'normal']) expect((m.geometry.getAttribute(k).array as Float32Array).every(Number.isFinite), k).toBe(true);
    // No painted mesh in a single flat color. The bird is one sheet of folded facets, so it needs fewer tones.
    for (const m of all.filter(painted)) {
      const c = m.geometry.getAttribute('color');
      expect((c.array as Float32Array).every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
      const tones = new Set<string>();
      for (let i = 0; i < c.count; i++) tones.add(`${c.getX(i).toFixed(2)},${c.getY(i).toFixed(2)},${c.getZ(i).toFixed(2)}`);
      expect(tones.size).toBeGreaterThanOrEqual(id === 'enemy.paper_bird' ? 3 : 8);
    }
    // Everything the view flashes, tints or dissolves is tracked, and something glows.
    for (const m of all) if (!r.outlines.includes(m)) expect(r.materials).toContain(m.material);
    expect(r.glow.length).toBeGreaterThan(0);
    for (const m of r.glow) expect(all.some((o) => o.material === m)).toBe(true);
  });

  it.each(CREATURES)('$id: feet on the ground, top at the health bar, body around its origin', ({ id, floats }) => {
    const r = build(id);
    const b = bounds(r);
    if (floats) expect(b.min.y, 'a flyer clears the floor (KZS-095)').toBeGreaterThan(0.3);
    else expect(Math.abs(b.min.y)).toBeLessThan(0.06);
    expect(Math.abs(b.max.y - r.top)).toBeLessThanOrEqual(r.top * 0.1);
    const k = getEnemy(id).radius * 2;
    for (const v of [-b.min.x, b.max.x, -b.min.z, b.max.z]) expect(v).toBeLessThan(k);
  });

  // The writing is what is alive in them, so it shows from the game camera.
  it.each(CREATURES)('$id: its light shows from the front and from 40° to each side', ({ id }) => {
    const r = build(id);
    for (const turn of [0, 0.7, -0.7]) expect(litArea(r, turn), `turn ${turn}`).toBeGreaterThan(id === 'enemy.paper_bird' ? 0.001 : 0.0025);
  });

  it('Wandering Glyph: a word around its core, a ring that turns clear of it, and a core of its own color', () => {
    const r = build('enemy.wandering_glyph');
    const { halo, adopt } = r.parts;
    close(worldAt(r, halo), [0, 1.15, 0]);
    close(worldAt(r, adopt), [0, 1.15, 0]);
    // The core is recolored by the adopted element: it shares its material with nothing.
    const core = (adopt as THREE.Mesh).material as THREE.MeshStandardMaterial;
    expect(core.userData.adopt).toBe(true);
    expect(meshes(r.root).filter((m) => m.material === core)).toHaveLength(1);
    for (const turn of [0, 0.7, -0.7, Math.PI]) expect(litArea(r, turn, adopt), `core, turn ${turn}`).toBeGreaterThan(0.01);
    // The word breaks out of the ring above and below, and the ring never reaches the floor.
    const onRing = under(halo);
    const word = bounds(r, (m) => r.glow.includes(m.material as THREE.MeshStandardMaterial) && !onRing(m));
    for (const a of [0, 0.8, 2, 4]) {
      halo.rotation.z = a;
      const ring = bounds(r, () => true, halo);
      expect(ring.min.y).toBeGreaterThan(0.1);
      expect(ring.max.x - ring.min.x).toBeGreaterThan(1.2);
    }
    // It leans back, so its length runs in y and z.
    expect(Math.hypot(word.max.y - word.min.y, word.max.z - word.min.z)).toBeGreaterThan(1.5);
    // Never a thin line: whichever way it faces, its writing covers a good part of what it shows head-on.
    const headOn = litArea(r, 0);
    for (let k = 1; k < 8; k++) expect(litArea(r, (k / 8) * Math.PI * 2), `turned ${k}/8`).toBeGreaterThan(headOn * 0.25);
  });

  it('Prismatic Sentinel: the panes circle level and clear, and never cover the eye', () => {
    const r = build('enemy.prism_sentinel');
    const { halo } = r.parts;
    close(worldAt(r, halo), [0, 1.45, 0]);
    const height = bounds(r, () => true, halo);
    for (let a = 0; a < 6.3; a += 0.4) {
      halo.rotation.z = a;
      const b = bounds(r, () => true, halo);
      expect(b.min.y).toBeCloseTo(height.min.y, 4);
      expect(litArea(r, 0), `panes at ${a.toFixed(1)}`).toBeGreaterThan(0.02);
    }
    expect(height.min.y).toBeGreaterThan(0.3);
  });

  it('Bibliophage: the mouth opens toward its target, wider on the windup, and shows the throat', () => {
    const r = build('enemy.bibliophage');
    const jaw = r.parts.swing;
    close(worldAt(r, jaw), [0, 0.64, -0.5]);
    const lip = (): number => { jaw.updateWorldMatrix(true, false); return bounds(r, (m) => painted(m), jaw).max.y; };
    const eyes = under(jaw);
    const throat = (): number => litArea(r, 0) - litArea(r, 0, jaw);
    jaw.rotation.z = 0;
    const rest = lip(), hidden = throat();
    expect(litArea(r, 0, jaw)).toBeGreaterThan(0.01);
    // As the view poses it: up to 0.1 either way while it breathes, 0.45 back when it winds up.
    jaw.rotation.z = -0.45;
    expect(lip()).toBeGreaterThan(rest + 0.15);
    expect(throat()).toBeGreaterThan(Math.max(0.01, hidden));
    // Its fangs stay in front of the hinge, and even the lowest breath leaves the mouth open.
    jaw.rotation.z = 0.1;
    const fangs = bounds(r, (m) => painted(m) && eyes(m));
    expect(fangs.max.z).toBeGreaterThan(0.35);
    const cover = bounds(r, (m) => !painted(m), jaw);
    expect(cover.min.y).toBeGreaterThan(0.9);
  });

  it('Paper Bird: broad flat wings on their shoulders around a narrow dart, and one outline, on the folded body', () => {
    const r = build('enemy.paper_bird');
    const { wingL, wingR } = r.parts;
    expect(wingL.position.toArray()).toEqual([-0.04, 0.14, 0]);
    expect(wingR.position.toArray()).toEqual([0.04, 0.14, 0]);
    expect(r.outlines).toHaveLength(1);
    const wings = bounds(r, (m) => under(wingL)(m) || under(wingR)(m)).getSize(new THREE.Vector3());
    const body = bounds(r, (m) => !under(wingL)(m) && !under(wingR)(m)).getSize(new THREE.Vector3());
    expect(wings.x).toBeGreaterThan(1.0);
    expect(wings.x).toBeGreaterThan(body.x * 2);
    expect(wings.y).toBeLessThan(0.2);
    // Both faces of the sheet show while it flaps.
    for (const w of [wingL, wingR]) for (const m of meshes(w)) expect((m.material as THREE.Material).side).toBe(THREE.DoubleSide);
  });

  it('Faceless Scribe: tall and narrow, a quill longer than its arm, and nothing drags on the floor when it writes', () => {
    const r = build('enemy.scribe');
    const { armL, armR } = r.parts;
    expect(armL.position.toArray()).toEqual([-0.24, 1.72, 0]);
    expect(armR.position.toArray()).toEqual([0.24, 1.72, 0]);
    const arms = (m: THREE.Mesh) => under(armL)(m) || under(armR)(m);
    const body = bounds(r, (m) => !arms(m)).getSize(new THREE.Vector3());
    expect(body.y).toBeGreaterThan(body.x * 1.9);
    expect(bounds(r, painted, armR).getSize(new THREE.Vector3()).y).toBeGreaterThan(1.0);
    // The nib is lit, and rides the arm that writes.
    expect(meshes(armR).some((m) => r.glow.includes(m.material as THREE.MeshStandardMaterial))).toBe(true);
    for (const [l, q] of [[0, 0], [0.6, 0.6], [-1.2, 0.6]]) {
      armL.rotation.x = l; armR.rotation.x = q;
      for (const arm of [armL, armR]) expect(bounds(r, () => true, arm).min.y).toBeGreaterThan(0.2);
    }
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
