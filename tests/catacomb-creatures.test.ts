import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';
import { triangles } from '../src/render/sculpt';

/**
 * The Catacombs' sculpted creatures (docs/visual-overhaul/CREATURE_REDESIGN.md §2), checked as the game builds them:
 * merged, with outlines. `reach` is the farthest the model may go from its origin along x and z: 1.9 collision radii,
 * except the crawler, which is as long as its first model was (1.19 m to the front).
 */
interface Creature { id: string; parts: string[]; top: number; maxTriangles: number; maxMeshes: number; reach?: { x: number; front: number; back: number } }
const CREATURES: Creature[] = [
  { id: 'enemy.lamplighter', parts: ['staff'], top: 2.1, maxTriangles: 3000, maxMeshes: 6 },
  { id: 'enemy.carillon', parts: ['swing'], top: 2.3, maxTriangles: 3400, maxMeshes: 6 },
  { id: 'enemy.crawler', parts: [], top: 0.8, maxTriangles: 3000, maxMeshes: 5, reach: { x: 0.6, front: 1.2, back: 0.65 } },
  { id: 'enemy.crawler_half', parts: [], top: 0.6, maxTriangles: 1600, maxMeshes: 5 },
  { id: 'enemy.echo_thief', parts: ['cape'], top: 1.3, maxTriangles: 2600, maxMeshes: 6 },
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

describe('Catacomb creatures', () => {
  it.each(CREATURES)('$id: contract parts, finite geometry, budgets, painted colors', ({ id, parts, top, maxTriangles, maxMeshes }) => {
    const r = build(id);
    expect(Object.keys(r.parts).sort()).toEqual([...parts].sort());
    expect(r.top).toBeCloseTo(top, 5);
    const all = meshes(r.root);
    expect(all.length).toBeLessThanOrEqual(maxMeshes);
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

  it.each(CREATURES)('$id: feet on the ground, top at the health bar, body around its origin', ({ id, reach }) => {
    const r = build(id);
    const b = bounds(r);
    expect(Math.abs(b.min.y)).toBeLessThan(0.06);
    expect(Math.abs(b.max.y - r.top)).toBeLessThanOrEqual(r.top * 0.1);
    const k = getEnemy(id).radius * 1.9;
    expect(Math.max(-b.min.x, b.max.x)).toBeLessThan(reach?.x ?? k);
    expect(b.max.z).toBeLessThan(reach?.front ?? k);
    expect(-b.min.z).toBeLessThan(reach?.back ?? k);
  });

  it('Lamplighter: the crook turns about its foot and carries the lantern above the shroud', () => {
    const r = build('enemy.lamplighter');
    const staff = r.parts.staff;
    expect(staff.position.toArray()).toEqual([0.42, 0, 0.22]);
    const lamp = bounds(r, (m) => r.glow.includes(m.material as THREE.MeshStandardMaterial), staff);
    expect(lamp.min.y).toBeGreaterThan(1);
    expect(lamp.min.x).toBeGreaterThan(0.4);
    // The windup swings it outward, and the hand that holds it stays between the shroud and the pole.
    staff.rotation.z = -0.4;
    expect(bounds(r, painted, staff).min.x).toBeLessThan(0.36);
  });

  it('Carillon: the bells hang from the yoke, clappers lit, and clear the ground at full swing', () => {
    const r = build('enemy.carillon');
    const swing = r.parts.swing;
    expect(swing.position.y).toBeCloseTo(1.72, 5);
    expect(meshes(swing).some((m) => r.glow.includes(m.material as THREE.MeshStandardMaterial))).toBe(true);
    for (const z of [0, -0.55]) {
      swing.rotation.z = z;
      expect(bounds(r, () => true, swing).min.y).toBeGreaterThan(0.15);
    }
  });

  it('Echo Thief: the cloak hangs behind and trails farther back as it runs', () => {
    const r = build('enemy.echo_thief');
    const cape = r.parts.cape;
    const rest = bounds(r, () => true, cape);
    expect(rest.min.y).toBeGreaterThan(0);
    cape.rotation.x = 0.68;
    const run = bounds(r, () => true, cape);
    expect(run.min.z).toBeLessThan(rest.min.z);
    expect(run.min.y).toBeGreaterThan(0);
  });

  it('Crawler Half: the crawler torn, with no head and its open end lit', () => {
    const front = (id: string) => {
      const r = build(id);
      const lit = bounds(r, (m) => r.glow.includes(m.material as THREE.MeshStandardMaterial));
      return { r, lit, body: bounds(r, painted) };
    };
    const full = front('enemy.crawler'), half = front('enemy.crawler_half');
    // A skull reaches well past the first lit joint; on the half the wound itself is the front.
    expect(full.body.max.z - full.lit.max.z).toBeGreaterThan(0.3);
    expect(half.body.max.z - half.lit.max.z).toBeLessThan(0.12);
    expect(half.body.max.z - half.body.min.z).toBeLessThan((full.body.max.z - full.body.min.z) * 0.75);
    // Same bone: the two share their painted tones.
    const tones = (r: ModelRig) => {
      const out = new THREE.Color(0, 0, 0);
      let n = 0;
      for (const m of meshes(r.root).filter(painted)) { const c = m.geometry.getAttribute('color'); for (let i = 0; i < c.count; i++, n++) { out.r += c.getX(i); out.g += c.getY(i); out.b += c.getZ(i); } }
      return out.multiplyScalar(1 / n);
    };
    const a = tones(full.r), b = tones(half.r);
    expect(Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b))).toBeLessThan(0.08);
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
