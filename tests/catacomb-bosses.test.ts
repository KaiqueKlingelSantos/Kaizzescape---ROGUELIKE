import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';
import { triangles } from '../src/render/sculpt';

/** The Catacombs' bosses (docs/visual-overhaul/CREATURE_REDESIGN.md §2), checked as the game builds them: merged, with outlines. */
const BOSSES: Array<{ id: string; parts: string[]; top: number; maxTriangles: number; maxMeshes: number; shoulder: [number, number, number] }> = [
  { id: 'enemy.morvane', parts: ['core', 'swing', 'armL', 'armR'], top: 4.8, maxTriangles: 14000, maxMeshes: 15, shoulder: [1.15, 2.7, 0.2] },
  { id: 'enemy.wax_ember', parts: ['core', 'armL', 'armR'], top: 3.0, maxTriangles: 7000, maxMeshes: 10, shoulder: [0.72, 1.5, 0] },
  { id: 'enemy.wax_tallow', parts: ['core', 'armL', 'armR'], top: 3.0, maxTriangles: 7000, maxMeshes: 10, shoulder: [0.72, 1.5, 0] },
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
    for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  }
  return box;
}

/** Share of the weak point's camera side that nothing covers, with the boss turned `turn` radians away from the camera. */
function coreShown(r: ModelRig, turn: number): number {
  const yaw = Math.PI / 4, pitch = THREE.MathUtils.degToRad(52);
  const toCamera = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  r.root.rotation.y = yaw + turn;
  r.root.updateMatrixWorld(true);
  const core = r.parts.core as THREE.Mesh;
  const others = meshes(r.root).filter((m) => m !== core && !r.outlines.includes(m));
  const p = core.geometry.getAttribute('position'), n = core.geometry.getAttribute('normal');
  const at = new THREE.Vector3(), out = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  let seen = 0, all = 0;
  for (let i = 0; i < p.count; i += 5) {
    if (out.fromBufferAttribute(n, i).transformDirection(core.matrixWorld).dot(toCamera) < 0.2) continue;
    at.fromBufferAttribute(p, i).applyMatrix4(core.matrixWorld).addScaledVector(out, 0.01);
    ray.set(at, toCamera);
    all++;
    if (ray.intersectObjects(others, false).length === 0) seen++;
  }
  r.root.rotation.y = 0;
  expect(all).toBeGreaterThan(8);
  return seen / all;
}

describe('Catacomb bosses', () => {
  it.each(BOSSES)('$id: contract parts, finite geometry, budgets, painted colors', ({ id, parts, top, maxTriangles, maxMeshes }) => {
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

  it.each(BOSSES)('$id: feet on the ground, top at the health bar, body around its origin', ({ id }) => {
    const r = build(id);
    const b = bounds(r);
    expect(Math.abs(b.min.y)).toBeLessThan(0.06);
    expect(Math.abs(b.max.y - r.top)).toBeLessThanOrEqual(r.top * 0.1);
    const reach = getEnemy(id).radius * 1.9;
    for (const v of [b.min.x, b.max.x, b.min.z, b.max.z]) expect(Math.abs(v)).toBeLessThan(reach);
  });

  it.each(BOSSES)('$id: arms hang from the shoulders and swing forward', ({ id, shoulder }) => {
    const r = build(id);
    for (const [name, s] of [['armL', -1], ['armR', 1]] as const) {
      const arm = r.parts[name];
      expect(arm.position.distanceTo(new THREE.Vector3(shoulder[0] * s, shoulder[1], shoulder[2]))).toBeLessThan(0.2);
      const rest = bounds(r, arm);
      expect(rest.min.y).toBeLessThan(arm.position.y - r.top * 0.25);
      arm.rotation.x = -1.2;
      const struck = bounds(r, arm);
      expect(struck.max.z).toBeGreaterThan(rest.max.z);
      // Neither the strike nor the windup pushes a hand far through the floor.
      expect(struck.min.y).toBeGreaterThan(-0.1);
      arm.rotation.x = 0.6;
      expect(bounds(r, arm).min.y).toBeGreaterThan(-0.1);
      arm.rotation.x = 0;
    }
  });

  it.each(BOSSES)('$id: the weak point is one mesh with a glow of its own', ({ id }) => {
    const r = build(id);
    const core = r.parts.core as THREE.Mesh;
    expect(core.isMesh).toBe(true);
    expect((core.material as THREE.MeshStandardMaterial).emissiveIntensity).toBeGreaterThan(1);
    expect(r.glow).toContain(core.material);
    expect(meshes(r.root).filter((m) => m.material === core.material)).toEqual([core]);
  });

  it('Morvane: the clapper hangs inside the bell and shows through its breaks, from the front and from behind', () => {
    const r = build('enemy.morvane');
    expect(r.parts.core.parent).toBe(r.parts.swing);
    expect(r.parts.swing.position.toArray()).toEqual([0, 3.55, -0.55]);
    for (const deg of [-60, -45, -30, -20, 0, 20, 30, 45, 60]) expect(coreShown(r, THREE.MathUtils.degToRad(deg)), `${deg}`).toBeGreaterThan(0.6);
    for (const deg of [160, 180, 200]) expect(coreShown(r, THREE.MathUtils.degToRad(deg)), `${deg}`).toBeGreaterThan(0.4);
    // Drawn back before a toll, it still shows to a player in front.
    r.parts.swing.rotation.z = -0.45;
    for (const deg of [-30, 0, 30]) expect(coreShown(r, THREE.MathUtils.degToRad(deg)), `windup ${deg}`).toBeGreaterThan(0.5);
  });

  it.each(['enemy.wax_ember', 'enemy.wax_tallow'])('%s: nothing covers the flame, whichever way the twin faces', (id) => {
    const r = build(id);
    for (let deg = 0; deg < 360; deg += 30) expect(coreShown(r, THREE.MathUtils.degToRad(deg)), `${deg}`).toBeGreaterThan(0.7);
  });

  it('the twins are told apart by their build: Tallow is far wider than Ember', () => {
    const [ember, tallow] = ['enemy.wax_ember', 'enemy.wax_tallow'].map(build);
    /** Width of the body alone (no arms) at chest height. */
    const chest = (r: ModelRig): number => {
      const box = new THREE.Box3(), v = new THREE.Vector3();
      for (const m of r.body.children) if ((m as THREE.Mesh).isMesh && !r.outlines.includes(m as THREE.Mesh) && m !== r.parts.core) {
        const p = (m as THREE.Mesh).geometry.getAttribute('position');
        for (let i = 0; i < p.count; i++) if (Math.abs(v.fromBufferAttribute(p, i).y - 1) < 0.25) box.expandByPoint(v);
      }
      return box.max.x - box.min.x;
    };
    expect(chest(tallow)).toBeGreaterThan(chest(ember) * 1.6);
  });

  it.each(BOSSES)('$id: every build owns its geometry, and disposing one leaves the next intact', ({ id }) => {
    const a = build(id);
    const before = meshes(a.root).map((m) => (m.geometry.getAttribute('position').array as Float32Array).slice());
    const owned = new Set(meshes(a.root).map((m) => m.geometry));
    disposeRig(a);
    const b = meshes(build(id).root);
    for (const m of b) expect(owned.has(m.geometry)).toBe(false);
    expect(b.map((m) => m.geometry.getAttribute('position').array)).toEqual(before);
  });
});
