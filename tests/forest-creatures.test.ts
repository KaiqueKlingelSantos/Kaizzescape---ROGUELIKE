import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';
import { triangles } from '../src/render/sculpt';

/** The Forest's sculpted creatures (docs/visual-overhaul/ART_DIRECTION_2.md §6), checked as the game builds them: merged, with outlines. */
const CREATURES: Array<{ id: string; parts: string[]; top: number; maxTriangles: number; maxMeshes: number }> = [
  { id: 'enemy.thornling', parts: [], top: 1.15, maxTriangles: 2500, maxMeshes: 5 },
  { id: 'enemy.sporecaster', parts: ['cap'], top: 1.5, maxTriangles: 3000, maxMeshes: 6 },
  { id: 'enemy.barkhide', parts: ['armL', 'armR'], top: 2.05, maxTriangles: 4500, maxMeshes: 11 },
  { id: 'enemy.warden', parts: ['core', 'coreMat', 'cageL', 'cageR', 'armL', 'armR', 'tendrils', 'growth', 'lamps'], top: 4.9, maxTriangles: 16000, maxMeshes: 16 },
];

const build = (id: string): ModelRig => { const d = getEnemy(id); return buildEnemy(d.shape, d.color, d.accent); };
const meshes = (o: THREE.Object3D): THREE.Mesh[] => { const out: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); }); return out; };
/** The model's own bounds, outline shells excluded. */
function bounds(r: ModelRig, under: THREE.Object3D = r.root): THREE.Box3 {
  r.root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const m of meshes(under)) {
    if (r.outlines.includes(m)) continue;
    const p = m.geometry.getAttribute('position');
    // A repeated piece counts at each of its places.
    const many = m instanceof THREE.InstancedMesh ? m : null, at = new THREE.Matrix4();
    for (let k = 0; k < (many?.count ?? 1); k++) {
      many?.getMatrixAt(k, at);
      for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(at).applyMatrix4(m.matrixWorld));
    }
  }
  return box;
}

describe('Forest creatures', () => {
  it.each(CREATURES)('$id: contract parts, finite geometry, budgets, painted colors', ({ id, parts, top, maxTriangles, maxMeshes }) => {
    const r = build(id);
    expect(Object.keys(r.parts).sort()).toEqual([...parts].sort());
    expect(r.top).toBeCloseTo(top, 5);
    const all = meshes(r.root);
    expect(all.length).toBeLessThanOrEqual(maxMeshes);
    expect(all.reduce((n, m) => n + triangles(m.geometry), 0)).toBeLessThanOrEqual(maxTriangles);
    for (const m of all) for (const k of ['position', 'normal']) expect((m.geometry.getAttribute(k).array as Float32Array).every(Number.isFinite), k).toBe(true);
    // One painted material, and no painted mesh in a single flat color.
    const painted = all.filter((m) => (m.material as THREE.MeshStandardMaterial).vertexColors);
    expect(new Set(painted.map((m) => m.material)).size).toBe(1);
    for (const m of painted) {
      const c = m.geometry.getAttribute('color');
      expect((c.array as Float32Array).every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
      const tones = new Set<string>();
      for (let i = 0; i < c.count; i++) tones.add(`${c.getX(i).toFixed(2)},${c.getY(i).toFixed(2)},${c.getZ(i).toFixed(2)}`);
      expect(tones.size).toBeGreaterThan(20);
    }
    // Everything the view flashes, tints or dissolves is tracked, and something glows.
    for (const m of all) if (!r.outlines.includes(m)) expect(r.materials).toContain(m.material);
    expect(r.glow.length).toBeGreaterThan(0);
  });

  it.each(CREATURES)('$id: feet on the ground, top at the health bar, body around its origin', ({ id }) => {
    const r = build(id);
    const b = bounds(r);
    expect(Math.abs(b.min.y)).toBeLessThan(0.06);
    expect(Math.abs(b.max.y - r.top)).toBeLessThanOrEqual(r.top * 0.1);
    const reach = getEnemy(id).radius * 1.9;
    for (const v of [b.min.x, b.max.x, b.min.z, b.max.z]) expect(Math.abs(v)).toBeLessThan(reach);
  });

  it.each(['enemy.barkhide', 'enemy.warden'])('%s: arms hang from the shoulders and swing forward', (id) => {
    const r = build(id);
    for (const [name, s] of [['armL', -1], ['armR', 1]] as const) {
      const arm = r.parts[name];
      expect(Math.sign(arm.position.x)).toBe(s);
      expect(arm.position.y).toBeGreaterThan(r.top * 0.55);
      const rest = bounds(r, arm);
      expect(rest.min.y).toBeLessThan(arm.position.y - r.top * 0.35);
      arm.rotation.x = -1.2;
      expect(bounds(r, arm).max.z).toBeGreaterThan(rest.max.z);
      arm.rotation.x = 0;
    }
  });

  it('Thornveil: its heart glows on its own material behind doors that open to the sides', () => {
    const r = build('enemy.warden');
    const core = r.parts.core as THREE.Mesh;
    expect(core.isMesh).toBe(true);
    expect(r.parts.coreMat).toBe(core);
    expect(meshes(r.root).filter((m) => m.material === core.material)).toEqual([core]);
    const heart = core.getWorldPosition(new THREE.Vector3());
    // Closed, the doors cross in front of the heart; open (as the view turns them), nothing of theirs is left there.
    const covering = () => {
      r.root.updateMatrixWorld(true);
      let n = 0;
      const v = new THREE.Vector3();
      for (const door of [r.parts.cageL, r.parts.cageR]) for (const m of meshes(door)) {
        const p = m.geometry.getAttribute('position');
        for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).z > heart.z + 0.3 && Math.abs(v.x) < 0.35 && Math.abs(v.y - heart.y) < 0.6) n++;
      }
      return n;
    };
    expect(covering()).toBeGreaterThan(0);
    r.parts.cageL.rotation.y = -1.05;
    r.parts.cageR.rotation.y = 1.05;
    expect(covering()).toBe(0);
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
