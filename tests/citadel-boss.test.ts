import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';
import { triangles } from '../src/render/sculpt';

/** Lady Hemora (docs/visual-overhaul/CREATURE_REDESIGN.md §3), checked as the game builds her: merged, with outlines. */
const ID = 'enemy.hemora';
/** The angles the view gives the cape (entities.ts): standing still, and at full speed with the flutter. */
const CAPE_REST = 0.18, CAPE_RUN = 0.73;
const deg = THREE.MathUtils.degToRad;

const build = (): ModelRig => { const d = getEnemy(ID); return buildEnemy(d.shape, d.color, d.accent); };
const meshes = (o: THREE.Object3D): THREE.Mesh[] => { const out: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); }); return out; };
const materialOf = (m: THREE.Mesh) => m.material as THREE.MeshStandardMaterial;
/** The model's own bounds, outline shells excluded. */
function bounds(r: ModelRig, under: THREE.Object3D = r.root, but: THREE.Object3D[] = []): THREE.Box3 {
  r.root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  const skip = new Set(but.flatMap(meshes));
  for (const m of meshes(under)) {
    if (r.outlines.includes(m) || skip.has(m)) continue;
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  }
  return box;
}

/** Share of the gem's camera side that nothing covers, with her turned `turn` radians away from the camera. */
function coreShown(r: ModelRig, turn: number): number {
  const yaw = Math.PI / 4, pitch = deg(52);
  const toCamera = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  r.root.rotation.y = yaw + turn;
  r.root.updateMatrixWorld(true);
  const core = r.parts.core as THREE.Mesh;
  const others = meshes(r.root).filter((m) => m !== core && !r.outlines.includes(m));
  const p = core.geometry.getAttribute('position'), n = core.geometry.getAttribute('normal');
  const at = new THREE.Vector3(), out = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  let seen = 0, all = 0;
  for (let i = 0; i < p.count; i++) {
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

/** Mean color of a painted mesh as its material shows it. */
function shown(ms: THREE.Mesh[]): THREE.Color {
  const sum = new THREE.Color(0, 0, 0), c = new THREE.Color();
  let n = 0;
  for (const m of ms) {
    const a = m.geometry.getAttribute('color');
    for (let i = 0; i < a.count; i++, n++) sum.add(c.fromBufferAttribute(a as THREE.BufferAttribute, i).multiply(materialOf(m).color));
  }
  return sum.multiplyScalar(1 / n);
}
const light = (c: THREE.Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

describe('Lady Hemora', () => {
  it('contract parts, finite geometry, budgets, painted colors', () => {
    const r = build();
    expect(Object.keys(r.parts).sort()).toEqual(['armL', 'armR', 'cape', 'core']);
    expect(r.top).toBeCloseTo(3.6, 5);
    const all = meshes(r.root);
    expect(all.length).toBeLessThanOrEqual(15);
    expect(all.reduce((n, m) => n + triangles(m.geometry), 0)).toBeLessThanOrEqual(14000);
    for (const m of all) for (const k of ['position', 'normal']) expect((m.geometry.getAttribute(k).array as Float32Array).every(Number.isFinite), k).toBe(true);
    // One painted material for the body and one for the cloth that frosts; no painted mesh in a single flat color.
    const painted = all.filter((m) => m !== r.parts.core && materialOf(m).vertexColors);
    expect(new Set(painted.map((m) => m.material)).size).toBe(2);
    for (const m of painted) {
      const c = m.geometry.getAttribute('color');
      expect((c.array as Float32Array).every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
      const tones = new Set<string>();
      for (let i = 0; i < c.count; i++) tones.add(`${c.getX(i).toFixed(2)},${c.getY(i).toFixed(2)},${c.getZ(i).toFixed(2)}`);
      expect(tones.size).toBeGreaterThan(20);
    }
    for (const m of all) if (!r.outlines.includes(m)) expect(r.materials).toContain(m.material);
    expect(r.glow.length).toBeGreaterThan(0);
  });

  it('stands on the ground, tops out at the health bar, and stays around her origin', () => {
    const r = build();
    const b = bounds(r);
    expect(Math.abs(b.min.y)).toBeLessThan(0.06);
    expect(Math.abs(b.max.y - r.top)).toBeLessThanOrEqual(r.top * 0.1);
    const reach = getEnemy(ID).radius * 1.9;
    for (const v of [b.min.x, b.max.x, b.min.z, b.max.z]) expect(Math.abs(v)).toBeLessThan(reach);
  });

  it('silhouette: a narrow duelist inside a cape more than twice as wide as her gown is at the knee', () => {
    const r = build();
    const cape = bounds(r, r.parts.cape).getSize(new THREE.Vector3());
    expect(cape.x).toBeGreaterThan(3);
    expect(cape.y).toBeGreaterThan(2.3);
    // The body alone at the waist.
    const v = new THREE.Vector3();
    let waist = 0;
    for (const m of r.body.children) if ((m as THREE.Mesh).isMesh && !r.outlines.includes(m as THREE.Mesh)) {
      const p = (m as THREE.Mesh).geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (Math.abs(v.fromBufferAttribute(p, i).y - 1.85) < 0.08) waist = Math.max(waist, Math.abs(v.x));
    }
    expect(waist).toBeGreaterThan(0.1);
    expect(waist * 2).toBeLessThan(0.7);
  });

  it('arms swing from the shoulders; the rapier points forward and never digs into the floor', () => {
    const r = build();
    for (const [name, s] of [['armL', -1], ['armR', 1]] as const) {
      const arm = r.parts[name];
      expect(arm.position.distanceTo(new THREE.Vector3(0.36 * s, 2.45, 0))).toBeLessThan(0.02);
      expect(bounds(r, arm).min.y).toBeLessThan(arm.position.y - 0.6);
      for (const x of [-1.2, 0.6]) {
        arm.rotation.x = x;
        expect(bounds(r, arm).min.y, `${name} ${x}`).toBeGreaterThan(-0.1);
      }
      arm.rotation.x = 0;
    }
    const blade = bounds(r, r.parts.armR);
    expect(blade.max.z).toBeGreaterThan(1.8);
    expect(blade.max.z).toBeGreaterThan(bounds(r, r.root, [r.parts.armR]).max.z + 0.6);
  });

  it('the weak point is one mesh with a glow of its own, in her breastplate', () => {
    const r = build();
    const core = r.parts.core as THREE.Mesh;
    expect(core.isMesh).toBe(true);
    expect(core.position.distanceTo(new THREE.Vector3(0, 2.25, 0.32))).toBeLessThan(0.08);
    expect(materialOf(core).emissiveIntensity).toBeGreaterThan(1);
    expect(r.glow).toContain(core.material);
    expect(meshes(r.root).filter((m) => m.material === core.material)).toEqual([core]);
  });

  it.each([['standing', CAPE_REST, 0], ['running', CAPE_RUN, 0], ['winding up', CAPE_REST, 0.6]])('the gem shows from the front and from 60° to each side: %s', (_, cape, arms) => {
    const r = build();
    r.parts.cape.rotation.x = cape;
    r.parts.armL.rotation.x = r.parts.armR.rotation.x = arms;
    for (const a of [-60, -40, -20, 0, 20, 40, 60]) expect(coreShown(r, deg(a)), `${a}`).toBeGreaterThan(0.6);
  });

  it('the cape and the collar frost over: from dark crimson to pale ice, with their folds still there', () => {
    const r = build();
    const cloth = meshes(r.root).filter((m) => materialOf(m).userData.frost === true);
    expect(new Set(cloth.map((m) => m.material)).size).toBe(1);
    expect(meshes(r.parts.cape).some((m) => cloth.includes(m))).toBe(true);
    expect(cloth.some((m) => m.parent === r.body)).toBe(true);
    const m = materialOf(cloth[0]);
    expect(m.color.equals(m.userData.baseColor as THREE.Color)).toBe(true);
    const warm = shown(cloth);
    expect(warm.r).toBeGreaterThan(warm.b * 2);
    // As entities.ts tints it at full charge.
    m.color.lerpColors(m.userData.baseColor as THREE.Color, new THREE.Color(0xcfe8ff), 0.85);
    const cold = shown(cloth);
    expect(cold.b).toBeGreaterThan(cold.r * 1.1);
    expect(light(cold)).toBeGreaterThan(light(warm) * 4);
    expect(light(cold)).toBeGreaterThan(0.18);
    // Nothing else changes color: her face and her iron stay.
    expect(r.materials.filter((x) => x.userData.frost)).toEqual([m]);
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
