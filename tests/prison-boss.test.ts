import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';
import { poseDrift } from '../src/render/creatures/drift';
import { triangles } from '../src/render/sculpt';

/** The Hollow Sovereign (docs/visual-overhaul/CREATURE_REDESIGN.md §6), checked as the game builds it: merged, with outlines. */
const CROWN = 'enemy.sovereign', MANTLE = 'enemy.sovereign_mantle';
const deg = THREE.MathUtils.degToRad;

const build = (id: string): ModelRig => { const d = getEnemy(id); return buildEnemy(d.shape, d.color, d.accent); };
const meshes = (o: THREE.Object3D): THREE.Mesh[] => { const out: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); }); return out; };
const materialOf = (m: THREE.Mesh) => m.material as THREE.MeshStandardMaterial;
/** The robe as entities.ts swings it: 0 closed, 1 fallen open. */
function open(r: ModelRig, k: number): void {
  r.parts.robeL.rotation.set(0, -k * 0.45, -k * 0.85);
  r.parts.robeR.rotation.set(0, k * 0.45, k * 0.85);
  r.parts.hollow.visible = k > 0.15;
}
/** Bounds of what is under `o` in the model's space, outline shells excluded. */
function bounds(r: ModelRig, o: THREE.Object3D = r.root): THREE.Box3 {
  r.root.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const m of meshes(o)) {
    if (r.outlines.includes(m)) continue;
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  }
  return box;
}
/** Share of the camera side of `part` that nothing covers, with the model turned `turn` radians away from the camera. */
function shows(r: ModelRig, part: THREE.Mesh, turn: number): number {
  const yaw = Math.PI / 4, pitch = deg(52);
  const toCamera = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  r.root.rotation.y = yaw + turn;
  r.root.updateMatrixWorld(true);
  const others = meshes(r.root).filter((m) => m !== part && !r.outlines.includes(m));
  const p = part.geometry.getAttribute('position'), n = part.geometry.getAttribute('normal');
  const at = new THREE.Vector3(), out = new THREE.Vector3(), ray = new THREE.Raycaster();
  let seen = 0, all = 0;
  for (let i = 0; i < p.count; i++) {
    if (out.fromBufferAttribute(n, i).transformDirection(part.matrixWorld).dot(toCamera) < 0.2) continue;
    at.fromBufferAttribute(p, i).applyMatrix4(part.matrixWorld).addScaledVector(out, 0.01);
    ray.set(at, toCamera);
    all++;
    if (ray.intersectObjects(others, false).length === 0) seen++;
  }
  r.root.rotation.y = 0;
  expect(all).toBeGreaterThan(8);
  return seen / all;
}

describe.each([
  // Draws of the models they replaced: 9 and 14.
  [CROWN, 3.4, 9, ['core', 'drift', 'halo']],
  [MANTLE, 3.8, 14, ['armL', 'armR', 'hollow', 'robeL', 'robeR']],
] as const)('%s', (id, top, draws, parts) => {
  it('contract parts, finite geometry, budgets, painted colors', () => {
    const r = build(id);
    expect(Object.keys(r.parts).sort()).toEqual([...parts]);
    expect(r.top).toBeCloseTo(top, 5);
    const all = meshes(r.root);
    expect(all.length).toBeLessThanOrEqual(draws);
    expect(all.reduce((n, m) => n + triangles(m.geometry), 0)).toBeLessThanOrEqual(14000);
    expect(r.outlines.length).toBeGreaterThan(0);
    for (const m of all) for (const k of ['position', 'normal']) expect((m.geometry.getAttribute(k).array as Float32Array).every(Number.isFinite), k).toBe(true);
    for (const m of all.filter((o) => !r.outlines.includes(o) && materialOf(o).vertexColors)) {
      const c = m.geometry.getAttribute('color'), tones = new Set<string>();
      for (let i = 0; i < c.count; i++) tones.add(`${c.getX(i).toFixed(2)},${c.getY(i).toFixed(2)},${c.getZ(i).toFixed(2)}`);
      expect(tones.size).toBeGreaterThan(20);
    }
    for (const m of all) if (!r.outlines.includes(m)) expect(r.materials).toContain(m.material);
    expect(r.glow.length).toBeGreaterThan(0);
  });

  it('every build owns its geometry, and disposing one leaves the next intact', () => {
    const a = build(id);
    const before = meshes(a.root).map((m) => (m.geometry.getAttribute('position').array as Float32Array).slice());
    const owned = new Set(meshes(a.root).map((m) => m.geometry));
    disposeRig(a);
    const b = meshes(build(id).root);
    for (const m of b) expect(owned.has(m.geometry)).toBe(false);
    expect(b.map((m) => m.geometry.getAttribute('position').array)).toEqual(before);
  });
});

describe('The Hollow Crown', () => {
  it('keeps its pivots, tops out at the health bar and stays clear of the floor it hangs over', () => {
    const r = build(CROWN);
    expect(r.parts.core.position.distanceTo(new THREE.Vector3(0, 2.45, 0))).toBeLessThan(0.02);
    expect(r.parts.halo.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(3.25, 1);
    for (let k = 0; k < 12; k++) {
      r.parts.halo.rotation.z = (k / 12) * Math.PI * 2;
      poseDrift(r.parts.drift, k * 0.6, 0, r.top / 2);
      const b = bounds(r);
      expect(Math.abs(b.max.y - r.top)).toBeLessThanOrEqual(r.top * 0.1);
      expect(b.min.y).toBeGreaterThan(0.2);
      for (const v of [b.min.x, b.max.x, b.min.z, b.max.z]) expect(Math.abs(v)).toBeLessThan(getEnemy(CROWN).radius * 1.9);
    }
  });

  it('is open at the front, and nobody is in it', () => {
    const r = build(CROWN);
    r.root.updateMatrixWorld(true);
    const others = meshes(r.root).filter((m) => m !== r.parts.core && !r.outlines.includes(m));
    const hits = (from: THREE.Vector3, to: THREE.Vector3) => new THREE.Raycaster(from, to.clone().normalize()).intersectObjects(others, false).length;
    // Straight out of its face from the knot of light; then through where a brow, a cheek and a throat would be.
    expect(hits(new THREE.Vector3(0, 2.5, 0.3), new THREE.Vector3(0, 0, 1))).toBe(0);
    let blocked = 0;
    for (const y of [1.45, 1.75, 1.95, 2.15]) for (const x of [-0.12, 0.05, 0.17]) if (hits(new THREE.Vector3(x, y, -2), new THREE.Vector3(0, 0, 1))) blocked++;
    expect(blocked).toBeLessThan(6);
  });

  it('its weak point is one mesh with its own light, seen from the front and from 60° to each side', () => {
    const r = build(CROWN);
    const core = r.parts.core as THREE.Mesh;
    expect(core.isMesh).toBe(true);
    expect(meshes(r.root).filter((m) => m.material === core.material)).toEqual([core]);
    for (const a of [-60, -30, 0, 30, 60]) for (const t of [0, 0.4]) { r.parts.halo.rotation.z = t; expect(shows(r, core, deg(a)), `${a}`).toBeGreaterThan(0.6); }
  });
});

describe('The Hollow Mantle', () => {
  it('keeps the pivots the view turns, stands on the floor and tops out at the health bar', () => {
    const r = build(MANTLE);
    for (const [name, at] of [['robeL', [-0.04, 2.85, 0.1]], ['robeR', [0.04, 2.85, 0.1]], ['armL', [-1, 2.95, 0]], ['armR', [1, 2.95, 0]]] as const) expect(r.parts[name].position.distanceTo(new THREE.Vector3(...at)), name).toBeLessThan(0.02);
    const b = bounds(r);
    expect(Math.abs(b.min.y)).toBeLessThan(0.06);
    expect(Math.abs(b.max.y - r.top)).toBeLessThanOrEqual(r.top * 0.1);
  });

  it('closed, it hides the light; fallen open, it shows it from the front and from 35° to each side', () => {
    const r = build(MANTLE);
    const hollow = r.parts.hollow as THREE.Mesh;
    expect(hollow.visible).toBe(false);
    open(r, 0);
    for (const a of [-60, 0, 60]) expect(shows(r, hollow, deg(a)), `closed ${a}`).toBeLessThan(0.05);
    open(r, 1);
    for (const a of [-35, 0, 35]) expect(shows(r, hollow, deg(a)), `open ${a}`).toBeGreaterThan(0.5);
  });

  it('neither the halves nor the sleeves dig into the floor', () => {
    const r = build(MANTLE);
    for (const k of [0, 0.3, 0.6, 1]) { open(r, k); for (const n of ['robeL', 'robeR']) expect(bounds(r, r.parts[n]).min.y, `${n} ${k}`).toBeGreaterThan(-0.06); }
    for (const x of [-1.2, 0, 0.6]) for (const n of ['armL', 'armR']) { r.parts[n].rotation.x = x; expect(bounds(r, r.parts[n]).min.y).toBeGreaterThan(0.2); }
  });
});
