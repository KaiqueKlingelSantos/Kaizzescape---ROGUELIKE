import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';
import { triangles } from '../src/render/sculpt';

/** The Archivist of a Thousand Hands (docs/visual-overhaul/CREATURE_REDESIGN.md §4), checked as the game builds him: merged, with outlines. */
const ID = 'enemy.archivist';
/** Angles entities.ts gives the book and the sleeves: at rest, at the end of a read, and in a strike. */
const REST = { book: 0, left: 0, right: 0 }, READ = { book: -0.35, left: 0.6, right: 0.6 }, STRIKE = { book: 0, left: -1.2, right: 0.6 };
const deg = THREE.MathUtils.degToRad;

const build = (): ModelRig => { const d = getEnemy(ID); return buildEnemy(d.shape, d.color, d.accent); };
const meshes = (o: THREE.Object3D): THREE.Mesh[] => { const out: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); }); return out; };
const materialOf = (m: THREE.Mesh) => m.material as THREE.MeshStandardMaterial;
const pagesOf = (r: ModelRig): THREE.Mesh => meshes(r.parts.grimoire).find((m) => materialOf(m).userData.grimoire)!;
function pose(r: ModelRig, p: typeof REST): void {
  r.parts.grimoire.rotation.x = p.book;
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

/** Share of the camera side of `part` that nothing covers, with him turned `turn` radians away from the camera. */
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

describe('The Archivist of a Thousand Hands', () => {
  it('contract parts, finite geometry, budgets, painted colors', () => {
    const r = build();
    expect(Object.keys(r.parts).sort()).toEqual(['armL', 'armR', 'core', 'grimoire', 'halo']);
    expect(r.top).toBeCloseTo(4, 5);
    const all = meshes(r.root);
    expect(all.length).toBeLessThanOrEqual(13);
    expect(all.reduce((n, m) => n + triangles(m.geometry), 0)).toBeLessThanOrEqual(14000);
    for (const m of all) for (const k of ['position', 'normal']) expect((m.geometry.getAttribute(k).array as Float32Array).every(Number.isFinite), k).toBe(true);
    // One painted material for everything that is not light; no painted mesh in a single flat color.
    const painted = all.filter((m) => !r.outlines.includes(m) && materialOf(m).vertexColors && materialOf(m).side !== THREE.DoubleSide);
    expect(new Set(painted.map((m) => m.material)).size).toBe(1);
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

  it('keeps the pivots the view turns', () => {
    const r = build();
    for (const [name, at] of [['halo', [0, 2.6, -0.65]], ['grimoire', [0, 2, 0.95]], ['armL', [-0.7, 2.45, 0.2]], ['armR', [0.7, 2.45, 0.2]], ['core', [0, 2.3, 0.62]]] as const) {
      expect(r.parts[name].position.distanceTo(new THREE.Vector3(...at)), name).toBeLessThan(0.02);
    }
  });

  it('stands on the ground and tops out at the health bar, however far the wheel has turned', () => {
    const r = build();
    const reach = getEnemy(ID).radius * 1.9;
    for (let k = 0; k < 36; k++) {
      r.parts.halo.rotation.z = (k / 36) * Math.PI * 2;
      const b = bounds(r);
      expect(Math.abs(b.min.y)).toBeLessThan(0.06);
      expect(Math.abs(b.max.y - r.top)).toBeLessThanOrEqual(r.top * 0.1);
      for (const v of [b.min.x, b.max.x, b.min.z, b.max.z]) expect(Math.abs(v)).toBeLessThan(reach);
      expect(bounds(r, r.parts.halo).min.y).toBeGreaterThan(0.5);
    }
  });

  it('silhouette: a hill of robe with a wheel of hands that is wider than his shoulders and stands above his hood', () => {
    const r = build();
    const wide = (y: number): number => Math.max(...r.body.children.filter((o) => (o as THREE.Mesh).isMesh).flatMap((o) => points(r, o)).filter((p) => Math.abs(p.y - y) < 0.12).map((p) => Math.abs(p.x)));
    expect(wide(0.1)).toBeGreaterThan(wide(2.9) + 0.25);
    const wheel = bounds(r, r.parts.halo);
    expect(wheel.max.x - wheel.min.x).toBeGreaterThan(3.1);
    const hood = Math.max(...r.body.children.filter((o) => (o as THREE.Mesh).isMesh).flatMap((o) => points(r, o)).map((p) => p.y));
    expect(wheel.max.y).toBeGreaterThan(hood + 0.4);
  });

  it('nothing has joints: the hands turn around the wheel with a gap between them and the brass', () => {
    const r = build();
    const radii = points(r, r.parts.halo).map((p) => Math.hypot(p.x, p.y - 2.6)).sort((a, b) => a - b);
    let gap = 0;
    for (let i = 1; i < radii.length; i++) if (radii[i] > 0.85 && radii[i] < 1.2) gap = Math.max(gap, radii[i] - radii[i - 1]);
    expect(gap).toBeGreaterThan(0.02);
  });

  it('the core is one mesh with a light of its own', () => {
    const r = build();
    const core = r.parts.core as THREE.Mesh;
    expect(core.isMesh).toBe(true);
    expect(materialOf(core).emissiveIntensity).toBeGreaterThan(1);
    expect(r.materials).toContain(core.material);
    expect(meshes(r.root).filter((m) => m.material === core.material)).toEqual([core]);
  });

  it('only the open pages carry the mark that lights as a read fills', () => {
    const r = build();
    const marked = r.materials.filter((m) => m.userData.grimoire);
    expect(marked.length).toBe(1);
    expect(marked[0].userData.baseEmissive).toBeInstanceOf(THREE.Color);
    expect(meshes(r.root).filter((m) => m.material === marked[0])).toEqual([pagesOf(r)]);
    const size = bounds(r, pagesOf(r)).getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(1.2);
    expect(size.z).toBeGreaterThan(0.65);
  });

  it.each([['at rest', REST], ['reading', READ], ['striking', STRIKE]] as const)('the core shows from the front and from 60° to each side: %s', (_, p) => {
    const r = build();
    pose(r, p);
    for (const a of [-60, -40, -20, 0, 20, 40, 60]) expect(shows(r, r.parts.core as THREE.Mesh, deg(a)), `${a}`).toBeGreaterThan(0.6);
  });

  it.each([['at rest', REST], ['reading', READ]] as const)('the pages show from the front and from 60° to each side: %s', (_, p) => {
    const r = build();
    pose(r, p);
    for (const a of [-60, -40, -20, 0, 20, 40, 60]) expect(shows(r, pagesOf(r), deg(a)), `${a}`).toBeGreaterThan(0.6);
  });

  it('the sleeves never dig into the floor', () => {
    const r = build();
    for (const x of [-1.2, -0.6, 0, 0.6]) {
      pose(r, { book: 0, left: x, right: x });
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
