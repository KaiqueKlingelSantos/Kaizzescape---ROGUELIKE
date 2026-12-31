import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { biomeLook } from '../src/data/artDirection';
import { ENEMIES, getEnemy } from '../src/data/enemies';
import { buildEnemy } from '../src/render/models';
import { buildActorModel } from '../src/render/actorModels';
import { CHARACTERS } from '../src/data/characters';
import { LevelView } from '../src/render/level';
import { WaveView } from '../src/render/waves';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';

/** Every mesh of a built group has a real geometry with positions (a failed merge returns null). */
function expectSoundMeshes(root: THREE.Object3D, label: string): number {
  let n = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    n++;
    expect(m.geometry, `${label}: ${m.name || m.type} geometry`).toBeTruthy();
    expect(m.geometry.getAttribute('position'), `${label}: ${m.name || m.type} positions`).toBeTruthy();
  });
  return n;
}

describe('Level view builds for every implemented biome (environment kit)', () => {
  for (const biome of BIOMES.filter((b) => b.implemented)) {
    it(`${biome.id}: ring, scatter, glow, obstacle and hazard dressing build with valid geometry`, () => {
      for (const seed of [8919, 16838]) {
        const floor = generateFloor(seed, biome);
        const view = new LevelView(floor, biome);
        expect(expectSoundMeshes(view.group, `${biome.id} ${seed}`)).toBeGreaterThan(5);
        view.dispose();
      }
    });
  }

  it('arena warnings add up and each lasts its own time, whatever else changes in the arena', () => {
    const biome = BIOMES.find((b) => b.id === 'biome.abyssal_catacombs')!;
    const view = new LevelView(generateFloor(8919, biome), biome);
    view.addWarning([10, 11], 1.1);
    view.addWarning([11, 12], 2);
    view.refreshDynamic();
    view.expireWarnings(1);
    expect(view.warnedTiles.sort()).toEqual([10, 11, 12]);
    view.expireWarnings(1.2);
    expect(view.warnedTiles.sort()).toEqual([11, 12]);
    view.expireWarnings(2.1);
    expect(view.warnedTiles).toEqual([]);
    view.dispose();
  });

  it('wax tiles get pillars on refresh and lose them when they melt', () => {
    const catacombs = BIOMES.find((b) => b.id === 'biome.abyssal_catacombs')!;
    expect(biomeLook(catacombs.id).kit.hazard).toBe('pool');
    const floor = generateFloor(8919, catacombs);
    const view = new LevelView(floor, catacombs);
    const room = floor.rooms[floor.startRoom];
    const idx = room.cy * floor.map.width + room.cx;
    expect(floor.map.tiles[idx]).toBe(Tile.Floor);
    const count = () => { let n = 0; view.group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.Mesh).material === (view as unknown as { waxMat: THREE.Material }).waxMat) n += (o as THREE.InstancedMesh).count; }); return n; };
    floor.map.tiles[idx] = Tile.Wax;
    view.refreshDynamic();
    expect(count()).toBe(1);
    floor.map.tiles[idx] = Tile.Floor;
    view.refreshDynamic();
    expect(count()).toBe(0);
    view.dispose();
  });
});

describe('Citadel presentation pieces', () => {
  it('blood maze walls use the blood kit: dark oxblood blocks on wax tiles, gone when they melt', () => {
    const citadel = BIOMES.find((b) => b.id === 'biome.crimson_citadel')!;
    expect(biomeLook(citadel.id).kit.raised).toBe('blood');
    const floor = generateFloor(8919, citadel);
    const view = new LevelView(floor, citadel);
    const room = floor.rooms[floor.startRoom];
    const idx = room.cy * floor.map.width + room.cx;
    const mat = () => (view as unknown as { waxMat: THREE.MeshStandardMaterial | null }).waxMat;
    const count = () => { let n = 0; view.group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.Mesh).material === mat()) n += (o as THREE.InstancedMesh).count; }); return n; };
    floor.map.tiles[idx] = Tile.Wax;
    view.refreshDynamic();
    expect(count()).toBe(1);
    // A value step below the granite floor (C5 capture review), not a saturated crimson: material color times paint
    // (channels above 2 are light, not paint).
    const c = mat()!.color;
    const paint = (view as unknown as { waxMesh: THREE.InstancedMesh }).waxMesh.geometry.getAttribute('color');
    let sum = 0, painted = 0;
    for (let i = 0; i < paint.count; i++) if (paint.getX(i) < 1.9) painted++, sum += 0.2126 * c.r * paint.getX(i) + 0.7152 * c.g * paint.getY(i) + 0.0722 * c.b * paint.getZ(i);
    expect(sum / painted).toBeLessThan(0.03);
    floor.map.tiles[idx] = Tile.Floor;
    view.refreshDynamic();
    expect(count()).toBe(0);
    view.dispose();
  });

  it('every citadel enemy model builds with valid geometry; the shield, gear and cape are animated parts', () => {
    for (const id of ['enemy.standard_bearer', 'enemy.shieldbearer', 'enemy.executioner', 'enemy.gargoyle', 'enemy.blood_hound', 'enemy.hemora']) {
      const def = getEnemy(id);
      const rig = buildEnemy(def.shape, def.color, def.accent);
      expect(expectSoundMeshes(rig.root, id)).toBeGreaterThan(2);
    }
    const part = (id: string, name: string) => { const d = getEnemy(id); return buildEnemy(d.shape, d.color, d.accent).parts[name]; };
    expect(part('enemy.shieldbearer', 'shield')).toBeDefined();
    expect(part('enemy.executioner', 'spin')).toBeDefined();
    expect(part('enemy.hemora', 'cape')).toBeDefined();
    expect(part('enemy.hemora', 'core')).toBeDefined();
  });
});

describe('Catacomb presentation pieces', () => {
  it('Catacomb shapes are dressed as crypt columns and tomb walls, Forest shapes as trunks and roots', () => {
    const names = (id: string, seeds: number[]) => {
      const biome = BIOMES.find((b) => b.id === id)!;
      const found = new Set<string>();
      for (const s of seeds) {
        const view = new LevelView(generateFloor(s, biome), biome);
        view.group.traverse((o) => { if (/^level\.(shape|crypt|tomb)/.test(o.name)) found.add(o.name); });
        view.dispose();
      }
      return [...found].sort();
    };
    expect(names('biome.abyssal_catacombs', [8919, 8920])).toEqual(['level.cryptColumns', 'level.tombWalls']);
    expect(names('biome.forgotten_forest', [8919, 8920, 8921])).toEqual(['level.shapePillars', 'level.shapeRoots']);
  });

  it('every catacomb enemy model builds with valid geometry', () => {
    for (const id of ['enemy.lamplighter', 'enemy.carillon', 'enemy.crawler', 'enemy.crawler_half', 'enemy.echo_thief', 'enemy.morvane', 'enemy.wax_ember', 'enemy.wax_tallow']) {
      const def = getEnemy(id);
      const rig = buildEnemy(def.shape, def.color, def.accent);
      expect(expectSoundMeshes(rig.root, id)).toBeGreaterThan(2);
    }
  });

  it('every enemy model stays within the draw-call budget: static pieces merged, one outline mesh per group', () => {
    // PERFORMANCE_REPORT §7.7: the Vertebra Crawler had 52 meshes before merging; bosses may use more parts.
    // Your Echo copies the hero being played: every hero's Echo is checked.
    const models = ENEMIES.flatMap((def) => (def.shape === 'echo'
      ? CHARACTERS.map((c) => ({ def, label: `${def.id} as ${c.id}`, rig: buildActorModel(def, c.id) }))
      : [{ def, label: def.id, rig: buildActorModel(def, 'char.kaizz') }]));
    for (const { def, label, rig } of models) {
      let meshes = 0;
      rig.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
      expect(meshes, label).toBeLessThanOrEqual(def.archetype === 'boss' ? 16 : 12);
      expect(rig.outlines.length, `${label} keeps an outline`).toBeGreaterThan(0);
      for (const o of rig.outlines) expect((o.material as THREE.Material).side, label).toBe(THREE.BackSide);
    }
  });

  it('the ring wave view keeps one quad per live wave and hides the rest', () => {
    const view = new WaveView();
    const waves = [
      { id: 1, x: 2, y: 3, radius: 1, speed: 5, width: 0.6, maxRadius: 7, gapAngles: [0, Math.PI], gapHalf: 0.4, stun: 0, packet: null as never, hit: false, color: 0 },
    ];
    view.update({ waves } as never);
    const visible = () => view.group.children.filter((c) => c.visible).length;
    expect(visible()).toBe(1);
    const quad = view.group.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
    expect(quad.material.uniforms.uGapCount.value).toBe(2);
    expect(quad.material.uniforms.uRadius.value * quad.scale.x).toBeCloseTo(1, 6);
    view.update({ waves: [] } as never);
    expect(visible()).toBe(0);
    view.dispose();
  });
});

describe('Void presentation pieces', () => {
  const voidBiome = BIOMES.find((b) => b.id === 'biome.void_dimension')!;

  it('the Void uses its own kit: obsidian shards on the ring and rift dressing for its hazard', () => {
    const kit = biomeLook(voidBiome.id).kit;
    expect(kit.ring).toBe('shards');
    expect(kit.hazard).toBe('rift');
  });

  it('chasm tiles get an unlit near-black cover and pale rims on refresh, and lose them when they close', () => {
    const floor = generateFloor(8919, voidBiome, undefined, { shapes: false });
    const view = new LevelView(floor, voidBiome);
    const room = floor.rooms[floor.startRoom];
    const w = floor.map.width;
    const tiles = [room.cy * w + room.cx, room.cy * w + room.cx + 1];
    for (const i of tiles) expect(floor.map.tiles[i]).toBe(Tile.Floor);
    const part = (name: string) => view.group.getObjectByName(`level.chasm.${name}`) as THREE.Mesh | undefined;
    expect(part('hole')).toBeUndefined();
    for (const i of tiles) floor.map.tiles[i] = Tile.Rift;
    view.refreshDynamic();
    // One opening over both tiles.
    part('hole')!.geometry.computeBoundingBox();
    const size = part('hole')!.geometry.boundingBox!.getSize(new THREE.Vector3());
    expect(Math.abs(size.x - 2)).toBeLessThan(0.4);
    expect(Math.abs(size.z - 1)).toBeLessThan(0.4);
    // Lit, pale rims all round it: some light on each of its four sides.
    const pos = part('rim')!.geometry.getAttribute('position'), color = part('rim')!.geometry.getAttribute('color');
    const sides = new Set<string>();
    for (let i = 0; i < pos.count; i++) {
      if (color.getX(i) < 1.9) continue;
      expect(color.getZ(i)).toBeGreaterThanOrEqual(color.getX(i));
      const x = pos.getX(i) - room.cx, z = pos.getZ(i) - room.cy;
      if (x < 0.3) sides.add('left'); if (x > 1.7) sides.add('right'); if (z < 0.3) sides.add('back'); if (z > 0.7) sides.add('front');
    }
    expect(sides.size).toBe(4);
    const cover = (part('hole')!.material as THREE.MeshBasicMaterial).color;
    expect(0.2126 * cover.r + 0.7152 * cover.g + 0.0722 * cover.b).toBeLessThan(0.01);
    for (const i of tiles) floor.map.tiles[i] = Tile.Floor;
    view.refreshDynamic();
    expect(part('hole')).toBeUndefined();
    expect(part('rim')).toBeUndefined();
    view.dispose();
  });

  it('every void enemy model builds; the devourer has a maw, the shard and weaver a halo, the Unraveler a core and blades', () => {
    for (const id of ['enemy.inverse_shard', 'enemy.light_devourer', 'enemy.unthreaded_weaver', 'enemy.broken_hourglass', 'enemy.unraveler']) {
      const def = getEnemy(id);
      expect(expectSoundMeshes(buildEnemy(def.shape, def.color, def.accent).root, id)).toBeGreaterThan(2);
    }
    const part = (id: string, name: string) => { const d = getEnemy(id); return buildEnemy(d.shape, d.color, d.accent).parts[name]; };
    expect(part('enemy.light_devourer', 'maw')).toBeDefined();
    expect(part('enemy.inverse_shard', 'halo')).toBeDefined();
    expect(part('enemy.unthreaded_weaver', 'halo')).toBeDefined();
    expect(part('enemy.unraveler', 'core')).toBeDefined();
    expect(part('enemy.unraveler', 'armL')).toBeDefined();
    expect(part('enemy.unraveler', 'armR')).toBeDefined();
  });
});
