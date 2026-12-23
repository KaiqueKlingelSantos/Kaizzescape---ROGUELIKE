import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BIOME_LOOK } from '../src/data/artDirection';
import { BIOME_BOUNDARY } from '../src/data/boundary';
import { BIOME_BY_ID } from '../src/data/biomes';
import { blackWater, bloodfont, hazardPool, unstableGlyph } from '../src/render/blackWater';
import { SURFACE_LOOK } from '../src/data/surfaces';
import { LEVEL_KITS } from '../src/render/kits';
import { LevelView } from '../src/render/level';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';

const ID = 'biome.arcane_ruins';
const kit = LEVEL_KITS[ID];
const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };
const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe('Ruins pieces (docs/visual-overhaul/BIOME_REDESIGN.md §8)', () => {
  it('stand on the grid and stay inside their tile', () => {
    expect(kit.square).toBe(true);
    for (const [name, g] of [['column', kit.pillar(true)], ['crystal', kit.obstacle(1, true)], ['low run', kit.run(true)]] as const) {
      const b = box(g);
      expect(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z), name).toBeLessThanOrEqual(0.72);
    }
    expect(box(kit.run(true)).max.y).toBeLessThan(1.15);
    expect(box(kit.obstacle(1, true)).max.y).toBeLessThan(1.8);
  });

  it('high walls are bookcases: as tall as before, whole or broken', () => {
    for (const broken of [false, true]) {
      const b = box(kit.wallHigh(broken, true));
      expect(b.max.y).toBeGreaterThan(1.4);
      expect(b.max.y).toBeLessThan(1.95);
    }
  });

  it('what stands in the way is crystal, in two forms, each with a little light of its own', () => {
    const lit = ([0, 1] as const).map((kind) => { const c = kit.obstacle(kind, true).getAttribute('color'); let n = 0; for (let i = 0; i < c.count; i++) if (Math.max(c.getX(i), c.getY(i), c.getZ(i)) >= 1.9) n++; return n / c.count; });
    for (const share of lit) { expect(share).toBeGreaterThan(0); expect(share).toBeLessThan(0.4); }
    expect(kit.obstacle(0, true).getAttribute('position').count).not.toBe(kit.obstacle(1, true).getAttribute('position').count);
  });

  it('the shelf the Archivist raises covers its tile, is as tall as before and stays a value step below the floor', () => {
    const g = kit.raised();
    const b = box(g);
    expect(b.max.x - b.min.x).toBeGreaterThan(0.9);
    expect(b.max.y).toBeGreaterThan(1.2);
    expect(b.max.y).toBeLessThan(1.75);
    const c = g.getAttribute('color');
    // Channels above 2 are the light inside it, not paint.
    let sum = 0, lit = 0;
    for (let i = 0; i < c.count; i++) if (c.getX(i) >= 1.9) lit++; else sum += luminance(c.getX(i), c.getY(i), c.getZ(i));
    const slab = new THREE.Color(SURFACE_LOOK[ID]!.slab[1]);
    expect(sum / (c.count - lit)).toBeLessThan(luminance(slab.r, slab.g, slab.b) * 0.5);
    expect(lit / c.count).toBeLessThan(0.1);
  });

  it('the level raises that block from the kit', () => {
    const biome = BIOME_BY_ID.get(ID)!;
    const floor = generateFloor(8919, biome);
    const view = new LevelView(floor, biome);
    const room = floor.rooms[floor.startRoom];
    floor.map.tiles[room.cy * floor.map.width + room.cx] = Tile.Wax;
    view.refreshDynamic();
    const mesh = (view as unknown as { waxMesh: THREE.InstancedMesh }).waxMesh;
    expect(mesh.count).toBe(1);
    expect(mesh.geometry.getAttribute('position').count).toBe(kit.raised().getAttribute('position').count);
    view.dispose();
  });

  it('draws the boundary itself wherever the piece is not a light', () => {
    for (const p of BIOME_BOUNDARY[ID].kinds) {
      if (p.glow) expect(kit.boundary[p.id], p.id).toBeUndefined();
      else expect(kit.boundary[p.id], p.id).toBeDefined();
    }
  });
});

describe('Unstable Glyph', () => {
  const source = (calm: boolean) => {
    const w = unstableGlyph(BIOME_LOOK[ID], calm);
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    w.material.onBeforeCompile(shader as never, null as never);
    return { ...w, shader };
  };

  it('has its own programs, apart from the liquids, and moves with the level clock', () => {
    const rich = source(false), calm = source(true);
    expect(rich.shader.uniforms.kzsWater).toBe(rich.time);
    expect(calm.shader.fragmentShader.length).toBeLessThan(rich.shader.fragmentShader.length);
    const keys = [rich, calm, bloodfont(BIOME_LOOK[ID], false), blackWater(BIOME_LOOK[ID], false), blackWater(BIOME_LOOK[ID], true)].map((w) => w.material.customProgramCacheKey());
    expect(new Set(keys).size).toBe(5);
  });

  it('each kitted biome gets its own hazard', () => {
    expect(hazardPool(ID, BIOME_LOOK[ID], false).material.customProgramCacheKey()).toBe(source(false).material.customProgramCacheKey());
    expect(hazardPool('biome.abyssal_catacombs', BIOME_LOOK['biome.abyssal_catacombs'], false).material.customProgramCacheKey()).toContain('black-water');
  });
});
