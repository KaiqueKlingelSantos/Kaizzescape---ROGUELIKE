import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';
import { poseDrift } from '../src/render/creatures/drift';
import { triangles } from '../src/render/sculpt';

/**
 * What lives in the Void (docs/visual-overhaul/CREATURE_REDESIGN.md §5), checked as the game builds it: merged, with
 * outlines. `drift` is how many pieces of it hang loose and keep their own time (render/creatures/drift.ts);
 * `maxMeshes` is 9, or what the model it replaces cost.
 */
interface Creature { id: string; parts: string[]; top: number; drift: number; maxMeshes?: number; floats?: boolean }
const CREATURES: Creature[] = [
  { id: 'enemy.inverse_shard', parts: ['halo', 'drift'], top: 1.6, drift: 2, floats: true },
  { id: 'enemy.light_devourer', parts: ['maw', 'drift'], top: 1.6, drift: 2 },
  { id: 'enemy.unthreaded_weaver', parts: ['armL', 'armR', 'halo', 'drift'], top: 1.9, drift: 1, maxMeshes: 12 },
  { id: 'enemy.broken_hourglass', parts: ['halo', 'drift'], top: 1.9, drift: 2 },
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

describe('Void creatures', () => {
  it.each(CREATURES)('$id: contract parts, finite geometry, budgets, painted colors', ({ id, parts, top, drift, maxMeshes = 9 }) => {
    const r = build(id);
    expect(Object.keys(r.parts).sort()).toEqual([...parts].sort());
    expect(r.top).toBeCloseTo(top, 5);
    expect(r.parts.drift.children).toHaveLength(drift);
    const all = meshes(r.root);
    expect(all.length).toBeLessThanOrEqual(maxMeshes);
    expect(all.reduce((n, m) => n + triangles(m.geometry), 0)).toBeLessThanOrEqual(3000);
    expect(r.outlines.length).toBeGreaterThan(0);
    for (const m of all) for (const k of ['position', 'normal']) expect((m.geometry.getAttribute(k).array as Float32Array).every(Number.isFinite), k).toBe(true);
    for (const m of all.filter(painted)) {
      const c = m.geometry.getAttribute('color');
      expect((c.array as Float32Array).every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
      const tones = new Set<string>();
      for (let i = 0; i < c.count; i++) tones.add(`${c.getX(i).toFixed(2)},${c.getY(i).toFixed(2)},${c.getZ(i).toFixed(2)}`);
      expect(tones.size).toBeGreaterThanOrEqual(8);
    }
    for (const m of all) if (!r.outlines.includes(m)) expect(r.materials).toContain(m.material);
    expect(r.glow.length).toBeGreaterThan(0);
    for (const m of r.glow) expect(all.some((o) => o.material === m)).toBe(true);
  });

  it.each(CREATURES)('$id: feet on the ground, top at the health bar, body around its origin', ({ id, floats }) => {
    const r = build(id);
    const b = bounds(r);
    if (floats) expect(b.min.y).toBeGreaterThan(0.05);
    else expect(Math.abs(b.min.y)).toBeLessThan(0.06);
    expect(Math.abs(b.max.y - r.top)).toBeLessThanOrEqual(r.top * 0.1);
    const k = getEnemy(id).radius * 2;
    for (const v of [-b.min.x, b.max.x, -b.min.z, b.max.z]) expect(v).toBeLessThan(k);
  });

  it.each(CREATURES)('$id: its light shows from the front and from 40° to each side', ({ id }) => {
    const r = build(id);
    for (const turn of [0, 0.7, -0.7]) expect(litArea(r, turn), `turn ${turn}`).toBeGreaterThan(0.004);
  });

  it.each(CREATURES)('$id: loose pieces never leave the ground plan or sink, and close on the body as it winds up', ({ id }) => {
    const r = build(id);
    const limit = getEnemy(id).radius * 2;
    const middle = r.top / 2;
    const reach = (): number => Math.max(...r.parts.drift.children.map((c) => c.position.distanceTo(new THREE.Vector3(0, middle, 0))));
    let rest = 0, gathered = Infinity;
    for (let t = 0; t < 12; t += 0.4) {
      poseDrift(r.parts.drift, t, 0, middle);
      rest = Math.max(rest, reach());
      const b = bounds(r, () => true, r.parts.drift);
      expect(b.min.y).toBeGreaterThan(-0.05);
      for (const v of [-b.min.x, b.max.x, -b.min.z, b.max.z]) expect(v).toBeLessThan(limit);
      poseDrift(r.parts.drift, t, 1, middle);
      gathered = Math.min(gathered, reach());
    }
    expect(gathered).toBeLessThan(rest);
  });

  it('loose pieces keep different times', () => {
    const { drift } = build('enemy.inverse_shard').parts;
    const path = (i: number) => Array.from({ length: 40 }, (_, k) => { poseDrift(drift, k * 0.15, 0, 0.8); return drift.children[i].position.y - drift.children[i].userData.home.y; });
    const [a, b] = [path(0), path(1)];
    expect(Math.max(...a) - Math.min(...a)).toBeGreaterThan(0.03);
    expect(a.some((v, i) => Math.abs(v - b[i]) > 0.03)).toBe(true);
  });

  it('Inverse Shard: every blade points at the dark star, and the ring turns level', () => {
    const r = build('enemy.inverse_shard');
    const { halo } = r.parts;
    close(worldAt(r, halo), [0, 0.98, 0]);
    const rest = bounds(r, () => true, halo);
    halo.rotation.z = 0.5;
    expect(bounds(r, () => true, halo).min.y).toBeCloseTo(rest.min.y, 3);
    expect(rest.max.x - rest.min.x).toBeGreaterThan(1.3);
  });

  it('Light Devourer: the mouth is most of it, and its rim is the one mesh that brightens', () => {
    const r = build('enemy.light_devourer');
    const maw = r.parts.maw as THREE.Mesh;
    const mat = maw.material as THREE.MeshStandardMaterial;
    expect(mat.userData.maw).toBe(true);
    expect(meshes(r.root).filter((m) => m.material === mat)).toEqual([maw]);
    const rim = bounds(r, () => true, maw), all = bounds(r);
    expect((rim.max.x - rim.min.x) / (all.max.x - all.min.x)).toBeGreaterThan(0.6);
    for (const turn of [0, 0.7, -0.7]) expect(litArea(r, turn, maw)).toBeGreaterThan(0.02);
  });

  it('Unthreaded Weaver: nobody in the robe, arms on their shoulders, needles over the hood', () => {
    const r = build('enemy.unthreaded_weaver');
    const { armL, armR, halo } = r.parts;
    expect(armL.position.toArray()).toEqual([-0.2, 1.26, 0]);
    expect(armR.position.toArray()).toEqual([0.2, 1.26, 0]);
    close(worldAt(r, halo), [0, 1.82, 0]);
    for (const [l, q] of [[0, 0], [0.6, 0.6], [-1.2, 0.6]]) {
      armL.rotation.x = l; armR.rotation.x = q;
      for (const arm of [armL, armR]) expect(bounds(r, () => true, arm).min.y).toBeGreaterThan(0);
    }
  });

  it('Broken Hourglass: broad as a wall, with its hours circling it clear of the floor', () => {
    const r = build('enemy.broken_hourglass');
    close(worldAt(r, r.parts.halo), [0, 1.1, 0]);
    expect(bounds(r, () => true, r.parts.halo).min.y).toBeGreaterThan(0.3);
    const b = bounds(r).getSize(new THREE.Vector3());
    expect(b.x).toBeGreaterThan(1.4);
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
