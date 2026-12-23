import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { blob, block, join, leaves, limb, outlineShell, paint, plate, put, rock, sculpted, surface, triangles, turned, type SurfacePaint } from '../src/render/sculpt';
import { std } from '../src/render/models';
import { mergeStaticOutlined } from '../src/render/meshMerge';

/** The sculpting kit (docs/visual-overhaul/ART_DIRECTION_2.md §3). */
const stone: SurfacePaint = { base: 0x808080, moss: 0x305020, mossCover: 0.6, edge: 0.3, footHeight: 0.3 };
const FORMS: Record<string, () => THREE.BufferGeometry> = {
  block: () => block(1, 0.6, 0.8, { wear: 0.02, seed: 3 }),
  rock: () => rock(0.6, { seed: 3 }),
  blob: () => blob([0.5, 0.4, 0.5], { seed: 3 }),
  limb: () => limb([[0, 0, 0], [0.2, 0.6, 0], [0, 1.2, 0.3]], [0.2, 0.15, 0.05], { ridge: 0.15, knots: 0.1 }),
  turned: () => turned([[0, 0], [0.3, 0], [0.4, 0.4], [0.2, 0.8], [0, 0.8]], 10),
  plate: () => plate(0.8, [0.2, 0.3, 0.25, 0.05], 0.06, { bow: 0.1, curl: 0.1 }),
};
/** Signed volume: positive only when a closed surface's faces look outward. */
function volume(g: THREE.BufferGeometry): number {
  const p = g.getAttribute('position');
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let v = 0;
  for (let i = 0; i < p.count; i += 3) v += a.fromBufferAttribute(p, i).dot(b.fromBufferAttribute(p, i + 1).cross(c.fromBufferAttribute(p, i + 2))) / 6;
  return v;
}

describe('sculpt', () => {
  it.each(Object.keys(FORMS))('%s: closed, faces outward, finite, same every time', (name) => {
    const g = paint(FORMS[name](), surface(stone));
    expect(volume(g)).toBeGreaterThan(0);
    for (const k of ['position', 'normal', 'color']) expect([...g.getAttribute(k).array].every(Number.isFinite), k).toBe(true);
    // Every edge is shared by exactly two faces.
    const p = g.getAttribute('position');
    const id = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    const edges = new Map<string, number>();
    for (let i = 0; i < p.count; i += 3) for (let k = 0; k < 3; k++) {
      const [a, b] = [id(i + k), id(i + ((k + 1) % 3))];
      if (a === b) continue;
      edges.set(`${a}>${b}`, (edges.get(`${a}>${b}`) ?? 0) + 1);
    }
    let open = 0;
    for (const [e, n] of edges) { const [a, b] = e.split('>'); if (edges.get(`${b}>${a}`) !== n) open++; }
    // A turned profile that starts and ends on the axis closes at a pinhole; everything else is watertight.
    if (name !== 'turned') expect(open).toBe(0);
    expect(paint(FORMS[name](), surface(stone)).getAttribute('position').array).toEqual(p.array);
  });

  it('paints moss on top, a dark foot and lighter worn edges', () => {
    const g = paint(block(1, 1, 1, { chamfer: 0.1 }), surface({ base: 0x808080, mottle: 0x808080, moss: 0x00ff00, mossCover: 1, edge: 0.5, footHeight: 0.4, foot: 0x000000 }));
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color');
    const at = (f: (i: number) => boolean) => { const r = []; for (let i = 0; i < p.count; i++) if (f(i)) r.push([c.getX(i), c.getY(i)]); return r; };
    expect(at((i) => n.getY(i) > 0.99).every(([r, gr]) => gr > r)).toBe(true);
    expect(Math.max(...at((i) => p.getY(i) < 0.01 && Math.abs(n.getY(i)) > 0.99).map(([r]) => r))).toBeLessThan(0.1);
    const upright = at((i) => Math.abs(n.getX(i)) > 0.99 && p.getY(i) > 0.5)[0][0];
    const worn = at((i) => Math.abs(n.getY(i)) < 0.01 && Math.abs(n.getX(i)) < 0.9 && Math.abs(n.getX(i)) > 0.4 && p.getY(i) > 0.5)[0][0];
    expect(worn).toBeGreaterThan(upright * 1.2);
  });

  it('joins pieces and foliage into one geometry', () => {
    const a = put(paint(FORMS.rock(), 0x888888), [1, 0, 0], [0, 1, 0], 2);
    const b = leaves([0.5, 0.4, 0.5], 40, 0.2, { light: 0x80c060, dark: 0x203018 });
    const total = triangles(a) + triangles(b);
    expect(triangles(b)).toBe(80);
    expect(triangles(join([a, b]))).toBe(total);
  });

  it('the outline shell stays outside the form and never splits at a hard edge', () => {
    const g = paint(block(1, 1, 1, { chamfer: 0.05 }), 0xffffff);
    const s = outlineShell(g, 0.05);
    const p = g.getAttribute('position'), q = s.getAttribute('position');
    const moved = new Map<string, string>();
    for (let i = 0; i < p.count; i++) {
      const from = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(4)).join();
      const to = [q.getX(i), q.getY(i), q.getZ(i)].map((v) => v.toFixed(4)).join();
      expect(moved.get(from) ?? to).toBe(to);
      moved.set(from, to);
    }
    expect(volume(s)).toBeGreaterThan(volume(g));
  });

  it('enemy merging keeps painted colors and gives sculpted pieces a pushed outline', () => {
    const m = std(0xffffff, { vertexColors: true, flatShading: false });
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    for (const x of [0, 1]) { const piece = new THREE.Mesh(paint(FORMS.rock(), 0x336699), m); piece.position.x = x; body.add(piece); }
    const r = mergeStaticOutlined({ root, body, materials: [m], glow: [], parts: {}, outlines: [], top: 1 }, new THREE.MeshBasicMaterial(), () => 1.1);
    const painted = body.children.filter((o) => (o as THREE.Mesh).material === m) as THREE.Mesh[];
    expect(painted).toHaveLength(1);
    expect(painted[0].geometry.getAttribute('color').getZ(0)).toBeCloseTo(new THREE.Color(0x336699).b, 4);
    expect(r.outlines).toHaveLength(1);
    expect(r.outlines[0].geometry.getAttribute('color')).toBeUndefined();
  });

  it('copies of a piece share one outline, and a moved copy gets its own', () => {
    const pieces = sculpted('test.shell', () => ({ a: paint(rock(0.5, { seed: 3 }), surface(stone)) }));
    const again = sculpted('test.shell', () => { throw new Error('sculpted twice'); });
    const first = outlineShell(pieces.a, 0.05);
    const second = outlineShell(again.a, 0.05);
    expect(second).not.toBe(first);
    expect([...second.getAttribute('position').array]).toEqual([...first.getAttribute('position').array]);
    const moved = again.a.clone().translate(1, 0, 0);
    outlineShell(moved, 0.05).computeBoundingBox();
    const shell = outlineShell(moved, 0.05);
    shell.computeBoundingBox();
    first.computeBoundingBox();
    expect(shell.boundingBox!.min.x).toBeCloseTo(first.boundingBox!.min.x + 1, 4);
  });
});
