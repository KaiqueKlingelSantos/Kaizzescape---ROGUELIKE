import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';
import { poseDrift } from '../src/render/creatures/drift';
import { triangles } from '../src/render/sculpt';

/** The Unraveler (docs/visual-overhaul/CREATURE_REDESIGN.md §5), checked as the game builds it: merged, with outlines. */
const ID = 'enemy.unraveler';
/** Angles entities.ts gives the arms: at rest, at the end of a windup, and in a strike. */
const REST = { left: 0, right: 0 }, WINDUP = { left: 0.6, right: 0.6 }, STRIKE = { left: -1.2, right: 0.6 };
const deg = THREE.MathUtils.degToRad;

const build = (): ModelRig => { const d = getEnemy(ID); return buildEnemy(d.shape, d.color, d.accent); };
const meshes = (o: THREE.Object3D): THREE.Mesh[] => { const out: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); }); return out; };
const materialOf = (m: THREE.Mesh) => m.material as THREE.MeshStandardMaterial;
function pose(r: ModelRig, p: typeof REST): void {
  r.parts.armL.rotation.x = p.left;
  r.parts.armR.rotation.x = p.right;
}
/** Every point of what is under `o`, in the model's space, outline shells excluded. */
function points(r: ModelRig, o: THREE.Object3D = r.root): THREE.Vector3[] {
  r.root.updateMatrixWorld(true);
  const out: THREE.Vector3[] = [];
  for (const m of meshes(o)) {
    if (r.outlines.includes(m)) continue;
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  }
  return out;
}
const bounds = (r: ModelRig, o?: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromPoints(points(r, o));

/** Share of the camera side of `part` that nothing covers, with it turned `turn` radians away from the camera. */
function shows(r: ModelRig, part: THREE.Mesh, turn: number): number {
  const yaw = Math.PI / 4, pitch = deg(52);
  const toCamera = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  r.root.rotation.y = yaw + turn;
  r.root.updateMatrixWorld(true);
  const others = meshes(r.root).filter((m) => m !== part && !r.outlines.includes(m));
  const p = part.geometry.getAttribute('position'), n = part.geometry.getAttribute('normal');
  const at = new THREE.Vector3(), out = new THREE.Vector3();
  const ray = new THREE.Raycaster();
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

describe('The Unraveler', () => {
  it('contract parts, finite geometry, budgets, painted colors', () => {
    const r = build();
    expect(Object.keys(r.parts).sort()).toEqual(['armL', 'armR', 'core', 'drift', 'halo']);
    expect(r.top).toBeCloseTo(4.2, 5);
    const all = meshes(r.root);
    expect(all.length).toBeLessThanOrEqual(15);
    expect(all.reduce((n, m) => n + triangles(m.geometry), 0)).toBeLessThanOrEqual(14000);
    for (const m of all) for (const k of ['position', 'normal']) expect((m.geometry.getAttribute(k).array as Float32Array).every(Number.isFinite), k).toBe(true);
    for (const m of all.filter((o) => !r.outlines.includes(o) && materialOf(o).vertexColors)) {
      const c = m.geometry.getAttribute('color');
      const tones = new Set<string>();
      for (let i = 0; i < c.count; i++) tones.add(`${c.getX(i).toFixed(2)},${c.getY(i).toFixed(2)},${c.getZ(i).toFixed(2)}`);
      expect(tones.size).toBeGreaterThan(20);
    }
    for (const m of all) if (!r.outlines.includes(m)) expect(r.materials).toContain(m.material);
    expect(r.glow.length).toBeGreaterThan(0);
  });

  it('keeps the pivots the view turns', () => {
    const r = build();
    for (const [name, at] of [['halo', [0, 3, -0.8]], ['armL', [-0.75, 3, 0.15]], ['armR', [0.75, 3, 0.15]], ['core', [0, 2.55, 0.95]]] as const) {
      expect(r.parts[name].position.distanceTo(new THREE.Vector3(...at)), name).toBeLessThan(0.02);
    }
  });

  it('its threads reach the floor and it tops out at the health bar, however far the wheel has turned', () => {
    const r = build();
    const reach = getEnemy(ID).radius * 1.9;
    for (let k = 0; k < 24; k++) {
      r.parts.halo.rotation.z = (k / 24) * Math.PI * 2;
      poseDrift(r.parts.drift, k * 0.6, 0, r.top / 2);
      const b = bounds(r);
      expect(Math.abs(b.min.y)).toBeLessThan(0.06);
      expect(Math.abs(b.max.y - r.top)).toBeLessThanOrEqual(r.top * 0.1);
      for (const v of [b.min.x, b.max.x, b.min.z, b.max.z]) expect(Math.abs(v)).toBeLessThan(reach);
    }
  });

  it('the shears cross at the pin: two long blades, wider together than its body, meeting where the core is', () => {
    const r = build();
    const blades = bounds(r, r.parts.armL).union(bounds(r, r.parts.armR));
    expect(blades.max.x - blades.min.x).toBeGreaterThan(2.8);
    const core = r.parts.core.position;
    for (const k of ['armL', 'armR']) expect(Math.min(...points(r, r.parts[k]).map((p) => p.distanceTo(core))), k).toBeLessThan(0.35);
  });

  it('the core is one mesh with a light of its own', () => {
    const r = build();
    const core = r.parts.core as THREE.Mesh;
    expect(core.isMesh).toBe(true);
    expect(materialOf(core).emissiveIntensity).toBeGreaterThan(1);
    expect(r.materials).toContain(core.material);
    expect(meshes(r.root).filter((m) => m.material === core.material)).toEqual([core]);
  });

  it.each([['at rest', REST], ['winding up', WINDUP], ['striking', STRIKE]] as const)('the core shows from the front and from 60° to each side: %s', (_, p) => {
    const r = build();
    pose(r, p);
    for (const a of [-60, -40, -20, 0, 20, 40, 60]) expect(shows(r, r.parts.core as THREE.Mesh, deg(a)), `${a}`).toBeGreaterThan(0.6);
  });

  it('the shears never dig into the floor', () => {
    const r = build();
    for (const x of [-1.2, -0.6, 0, 0.6]) {
      pose(r, { left: x, right: x });
      for (const k of ['armL', 'armR']) expect(bounds(r, r.parts[k]).min.y, `${k} ${x}`).toBeGreaterThan(0.1);
    }
  });

  it('every build owns its geometry, and disposing one leaves the next intact', () => {
    const a = build();
    const before = meshes(a.root).map((m) => (m.geometry.getAttribute('position').array as Float32Array).slice());
    const owned = new Set(meshes(a.root).map((m) => m.geometry));
    disposeRig(a);
    const b = meshes(build().root);
    for (const m of b) expect(owned.has(m.geometry)).toBe(false);
    expect(b.map((m) => m.geometry.getAttribute('position').array)).toEqual(before);
  });
});
