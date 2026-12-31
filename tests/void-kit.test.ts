import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BIOME_LOOK } from '../src/data/artDirection';
import { BIOME_BOUNDARY } from '../src/data/boundary';
import { BIOME_BY_ID } from '../src/data/biomes';
import { hazardPool, nullRift } from '../src/render/blackWater';
import { SURFACE_LOOK } from '../src/data/surfaces';
import { LEVEL_KITS } from '../src/render/kits';
import { LevelView } from '../src/render/level';
import { applyAbyss } from '../src/render/surfaceShader';
import { CHASM, inRift, NULL_RIFT, overRift, riftContour, riftHole, riftRim, WANDER } from '../src/render/kits/voidRift';
import { triangles } from '../src/render/sculpt';
import { generateFloor } from '../src/world/dungeon';

const ID = 'biome.void_dimension';
const kit = LEVEL_KITS[ID];
const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };
const litShare = (g: THREE.BufferGeometry) => { const c = g.getAttribute('color'); let n = 0; for (let i = 0; i < c.count; i++) if (Math.max(c.getX(i), c.getY(i), c.getZ(i)) >= 1.9) n++; return n / c.count; };

/** Heights at which no vertex-to-vertex span of any triangle crosses: true gaps between stacked pieces. */
function gaps(g: THREE.BufferGeometry, from: number, to: number, keep: (x: number, z: number) => boolean = () => true): number {
  const p = g.getAttribute('position');
  const spans: Array<[number, number]> = [];
  for (let i = 0; i < p.count; i += 3) {
    if (![0, 1, 2].some((k) => keep(p.getX(i + k), p.getZ(i + k)))) continue;
    const y = [0, 1, 2].map((k) => p.getY(i + k));
    spans.push([Math.min(...y), Math.max(...y)]);
  }
  let n = 0, inside = false;
  for (let y = from; y <= to; y += 0.01) { const free = !spans.some(([a, b]) => a <= y && y <= b); if (free && !inside) n++; inside = free; }
  return n;
}

describe('Void pieces (docs/visual-overhaul/BIOME_REDESIGN.md §9)', () => {
  it('stand on the grid and stay inside their tile', () => {
    expect(kit.square).toBe(true);
    for (const [name, g] of [['column', kit.pillar(true)], ['blades', kit.obstacle(0, true)], ['split cube', kit.obstacle(1, true)], ['low run', kit.run(true)]] as const) {
      const b = box(g);
      expect(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z), name).toBeLessThanOrEqual(0.72);
    }
    expect(box(kit.run(true)).max.y).toBeLessThan(1.15);
    for (const k of [0, 1] as const) expect(box(kit.obstacle(k, true)).max.y).toBeGreaterThan(0.95);
  });

  it('walls keep their height, and their courses do not touch at the face', () => {
    for (const broken of [false, true]) {
      const g = kit.wallHigh(broken, true);
      expect(box(g).max.y).toBeGreaterThan(1.4);
      expect(box(g).max.y).toBeLessThan(1.95);
      expect(gaps(g, 0.1, 1.4, (x, z) => x > 0.42 || z > 0.42)).toBeGreaterThanOrEqual(2);
    }
  });

  it('no wall holds a light: the tear on the secret wall is the only one', () => {
    for (const g of [kit.wallHigh(false, true), kit.wallHigh(true, true), kit.wallLow(true)]) expect(litShare(g)).toBe(0);
  });

  it('what stands in the way has a little light of its own, in two forms', () => {
    for (const k of [0, 1] as const) { expect(litShare(kit.obstacle(k, true))).toBeGreaterThan(0); expect(litShare(kit.obstacle(k, true))).toBeLessThan(0.3); }
  });

  it('the cliffs taper to points that stop short of the ground', () => {
    const depth = 2.6;
    const b = box(kit.cliff(depth, true));
    expect(b.max.y).toBeLessThanOrEqual(0.02);
    expect(b.min.y).toBeGreaterThan(-depth + 0.15);
  });

  it('draws the boundary itself wherever the piece is not a light', () => {
    for (const p of BIOME_BOUNDARY[ID].kinds) {
      if (p.glow) expect(kit.boundary[p.id], p.id).toBeUndefined();
      else expect(kit.boundary[p.id], p.id).toBeDefined();
    }
  });
});

describe('the shattered floor and the Null Rift', () => {
  it('lights some of the cracks, on the ground only, under the brightness of a spell', () => {
    const look = SURFACE_LOOK[ID];
    expect(look.laid).toBe('shattered');
    expect(look.seam!.strength).toBeGreaterThan(0);
    expect(look.seam!.strength).toBeLessThan(0.6);
    for (const [id, other] of Object.entries(SURFACE_LOOK)) if (id !== ID) expect(other.seam, id).toBeUndefined();
  });

  it('the rift has its own program and gets lighter on Low', () => {
    const source = (calm: boolean) => {
      const w = nullRift(BIOME_LOOK[ID], calm);
      const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      w.material.onBeforeCompile(shader as never, null as never);
      expect(shader.uniforms.kzsWater).toBe(w.time);
      return { key: w.material.customProgramCacheKey(), length: shader.fragmentShader.length };
    };
    expect(source(false).key).not.toBe(source(true).key);
    expect(source(true).length).toBeLessThan(source(false).length);
    expect(hazardPool(ID, BIOME_LOOK[ID], false).material.customProgramCacheKey()).toBe(source(false).key);
  });

  it('a floor pours it on its hazard tiles', () => {
    const biome = BIOME_BY_ID.get(ID)!;
    const view = new LevelView(generateFloor(8919, biome), biome);
    const hole = view.group.getObjectByName('level.hazard.hole') as THREE.Mesh, rim = view.group.getObjectByName('level.hazard.rim') as THREE.Mesh;
    expect(hole.geometry.getAttribute('position').count).toBeGreaterThan(0);
    expect((hole.material as THREE.Material).customProgramCacheKey()).toContain('null-rift');
    // An arena change that leaves the hazards alone does not work the hole out again.
    view.refreshDynamic();
    expect(view.group.getObjectByName('level.hazard.hole')).toBe(hole);
    // Its edge replaces the square strips other biomes draw round their hazards.
    expect(rim.geometry.getAttribute('aFloat')).toBeDefined();
    expect((view as unknown as { hazardEdgeMesh: unknown }).hazardEdgeMesh).toBeNull();
    view.dispose();
  });
});

describe('the sky under the islands', () => {
  it('belongs to the Void alone', () => {
    expect(Object.entries(SURFACE_LOOK).filter(([, look]) => look.abyss).map(([id]) => id)).toEqual([ID]);
  });

  it('is its own program: two skies, or a sky and plain ground, never share a shader', () => {
    const sky = SURFACE_LOOK[ID].abyss!;
    const plain = new THREE.MeshStandardMaterial(), key = plain.customProgramCacheKey();
    const a = applyAbyss(new THREE.MeshStandardMaterial(), sky), b = applyAbyss(new THREE.MeshStandardMaterial(), { ...sky, deep: 0x000000 });
    expect(new Set([key, a.customProgramCacheKey(), b.customProgramCacheKey()]).size).toBe(3);
    const shader = { vertexShader: '', fragmentShader: '#include <opaque_fragment>', uniforms: {} };
    a.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('outgoingLight = kSky');
  });

  it('stays darker than the floor, so an edge is always seen', () => {
    const light = (hex: number) => { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
    expect(light(SURFACE_LOOK[ID].abyss!.cloud)).toBeLessThan(light(SURFACE_LOOK[ID].slab[0]) * 0.8);
  });
});

describe("the Null Rift's edge", () => {
  const W = 12;
  const set = (rows: string[]) => new Set(rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === '#' ? [(y + 2) * W + x + 2] : []))));
  const SHAPES = { diamond: ['.#.', '###', '###', '.#.'], strip: ['######'], ring: ['####', '#..#', '#..#', '####'], corner: ['##..', '##..', '..##', '..##'], one: ['#'] };
  const anywhere = () => true;

  it.each(Object.entries(SHAPES))('%s: what looks safe is safe, and the hole stays near its tiles', (_, rows) => {
    const cells = set(rows), loops = riftContour(cells, W, anywhere);
    const hazard = (x: number, y: number) => cells.has(Math.floor(y) * W + Math.floor(x));
    const near = (x: number, y: number, want: boolean) => { for (let a = 0; a < 16; a++) for (const r of [WANDER / 2, WANDER]) if (hazard(x + Math.cos(a / 16 * Math.PI * 2) * r, y + Math.sin(a / 16 * Math.PI * 2) * r) === want) return true; return false; };
    const over = overRift(loops);
    for (let y = 1; y < 9; y += 0.07) for (let x = 1; x < 11; x += 0.07) expect(over(x, y)).toBe(inRift(loops, x, y));
    for (let y = 1; y < 9; y += 0.07) for (let x = 1; x < 11; x += 0.07) if (inRift(loops, x, y) !== hazard(x, y)) expect(near(x, y, !hazard(x, y)), `${x.toFixed(2)},${y.toFixed(2)}`).toBe(true);
    // The opening covers what the outline encloses, islands left out.
    const g = riftHole(loops), p = g.getAttribute('position');
    let covered = 0;
    for (let i = 0; i < p.count; i += 3) covered += Math.abs((p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i)) - (p.getZ(i + 1) - p.getZ(i)) * (p.getX(i + 2) - p.getX(i))) / 2;
    expect(covered).toBeGreaterThan(cells.size * 0.85);
    expect(covered).toBeLessThan(cells.size * 1.45);
  });

  it('is the same every time, and no longer a staircase', () => {
    const cells = set(SHAPES.diamond);
    expect(riftContour(cells, W, anywhere)).toEqual(riftContour(cells, W, anywhere));
    const l = riftContour(cells, W, anywhere)[0];
    const straight = l.filter((p, i) => { const q = l[(i + 1) % l.length]; return Math.abs(p.x - q.x) < 0.01 || Math.abs(p.y - q.y) < 0.01; });
    expect(straight.length).toBeLessThan(l.length * 0.2);
  });

  it('keeps to the wall where nobody can stand, with no burning edge there', () => {
    const cells = set(SHAPES.one), loops = riftContour(cells, W, () => false);
    for (const p of loops[0]) { expect(p.open).toBe(false); expect(Math.min(Math.abs(p.x - 2), Math.abs(p.x - 3), Math.abs(p.y - 2), Math.abs(p.y - 3))).toBeLessThan(1e-6); }
    const c = riftRim(loops, cells, W, { ...NULL_RIFT, edge: 0xff4f8e }, true)!.getAttribute('color');
    for (let i = 0; i < c.count; i++) expect(c.getX(i)).toBeLessThan(1.9);
  });

  it('burns in the danger color along the rim, inside a small budget, and Low has fewer pieces', () => {
    const cells = set(SHAPES.diamond), loops = riftContour(cells, W, anywhere);
    const style = { ...NULL_RIFT, edge: BIOME_LOOK[ID].materials.hazardEdge };
    const rim = riftRim(loops, cells, W, style, true)!, low = riftRim(loops, cells, W, style, false)!;
    expect(litShare(rim)).toBeGreaterThan(0.05);
    expect(triangles(rim)).toBeLessThan(cells.size * 220);
    expect(triangles(low)).toBeLessThan(triangles(rim));
    // Nothing over the hole stands high enough to hide a foot.
    expect(box(rim).max.y).toBeLessThan(0.45);
    expect(riftRim([], new Set(), W, style, true)).toBeNull();
  });

  it("the Unraveler's chasm stays closer to its tiles, dimmer and without the danger color", () => {
    const cells = set(SHAPES.strip), far = (jag: number) => Math.max(...riftContour(cells, W, anywhere, jag)[0].map((p) => Math.max(1.99 - p.y, p.y - 3.01, 1.99 - p.x, p.x - 8.01)));
    expect(far(CHASM.jag)).toBeLessThan(far(NULL_RIFT.jag));
    const loops = riftContour(cells, W, anywhere, CHASM.jag);
    const peak = (style: typeof CHASM, edge: number) => { const c = riftRim(loops, cells, W, { ...style, edge }, true)!.getAttribute('color'); let m = 0; for (let i = 0; i < c.count; i++) m = Math.max(m, c.getX(i)); return m; };
    expect(peak(CHASM, 0xffffff)).toBeLessThan(peak(NULL_RIFT, 0xffffff));
  });
});
