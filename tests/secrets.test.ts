import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { getScene, SECRET_SCENES, SECRETS } from '../src/data/secrets';
import { ChunkCuller } from '../src/render/chunkCuller';
import { LevelView } from '../src/render/level';
import { SEAL_LOW, SealView } from '../src/render/secretSeal';
import { buildTrail } from '../src/render/secretTrails';
import { generateFloor, sceneSpot, validateFloor, type Floor } from '../src/world/dungeon';
import { hiddenGround, trailSpots } from '../src/world/hidden';
import { Tile } from '../src/world/tilemap';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { makeWorld, record } from './helpers';

const REALMS = BIOMES.filter((b) => b.implemented && !/hearth|prison_heart/.test(b.id));
const forest = BIOMES.find((b) => b.id === 'biome.forgotten_forest')!;
const secretFloor = (biome = forest, from = 1): Floor => {
  for (let s = from; ; s++) { const f = generateFloor(s, biome); if (hiddenGround(f)) return f; }
};

/** Everything the hero can stand on from the start without opening the wall. */
function openGround(f: Floor): Set<number> {
  const start = f.rooms[0], seen = new Set<number>(), todo = [start.cy * f.map.width + start.cx];
  while (todo.length) {
    const i = todo.pop()!;
    if (seen.has(i)) continue;
    const t = f.map.tiles[i];
    if (t === Tile.Wall || t === Tile.SecretWall) continue;
    seen.add(i);
    todo.push(i - 1, i + 1, i - f.map.width, i + f.map.width);
  }
  return seen;
}

describe('hidden ground', () => {
  it.each(REALMS.map((b) => [b.id, b] as const))('is exactly what lies behind the wall, the whole secret room included (%s)', (_, biome) => {
    for (let s = 1; s <= 200; s++) {
      const f = generateFloor(s, biome), h = hiddenGround(f), secret = f.rooms.find((r) => r.type === 'secret');
      expect(!!h).toBe(!!secret);
      if (!h || !secret) continue;
      const open = openGround(f);
      for (let i = 0; i < f.map.tiles.length; i++) {
        const t = f.map.tiles[i];
        if (t === Tile.SecretWall) expect(h.steps[i]).toBe(0);
        else if (t !== Tile.Wall && open.has(i)) expect(h.steps[i]).toBe(0);
        else if (t !== Tile.Wall && f.map.roomOf[i] === secret.index) expect(h.steps[i]).toBeGreaterThan(0);
      }
      expect(h.steps[secret.cy * f.map.width + secret.cx]).toBeGreaterThan(1);
      expect(f.map.get(h.door.x, h.door.y)).toBe(Tile.SecretWall);
    }
  }, 30_000);

  it('counts steps inward from the wall, and gives a wall between two places to the open one', () => {
    const f = secretFloor(), h = hiddenGround(f)!;
    const [ox, oy] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[h.door.dir];
    expect(h.steps[(h.door.y + oy) * f.map.width + h.door.x + ox]).toBe(1);
    expect(h.steps[(h.door.y + 2 * oy) * f.map.width + h.door.x + 2 * ox]).toBe(2);
    expect(h.last).toBe(Math.max(...h.steps));
    const { map } = f;
    for (let y = 1; y < map.height - 1; y++) for (let x = 1; x < map.width - 1; x++) {
      if (map.get(x, y) !== Tile.Wall || h.steps[y * map.width + x] === 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = (y + dy) * map.width + x + dx;
        if (map.isWalkableTile(map.tiles[j] as 0)) expect(h.steps[j]).toBeGreaterThan(0);
      }
    }
  });
});

describe('the way to a secret room', () => {
  it.each(REALMS.map((b) => [b.id, b] as const))('has things left along it, behind the wall, with their backs to one (%s)', (_, biome) => {
    let bare = 0, all = 0;
    for (let s = 1; s <= 40; s++) {
      const f = generateFloor(s, biome), h = hiddenGround(f);
      if (!h) continue;
      const spots = trailSpots(f, h), secret = f.rooms[h.room], { map } = f;
      all++;
      if (!spots.length) bare++;
      for (const { x, y, turn } of spots) {
        expect(h.steps[y * map.width + x]).toBeGreaterThan(1);
        expect(map.get(x, y)).toBe(Tile.Floor);
        expect(x >= secret.x && x < secret.x + secret.w && y >= secret.y && y < secret.y + secret.h).toBe(false);
        expect(map.get(x - Math.round(Math.sin(turn)), y - Math.round(Math.cos(turn)))).toBe(Tile.Wall);
      }
      for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2.4);
    }
    expect(bare).toBeLessThan(all * 0.1);
  }, 30_000);

  it.each(REALMS.map((b) => b.id))('in things of its own world, that stay in the half of a tile by the wall (%s)', (id) => {
    const two = buildTrail(id);
    expect(two).toHaveLength(2);
    for (const g of two) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      expect(max.z).toBeLessThan(0.1);
      expect(min.z).toBeGreaterThan(-0.75);
      expect(Math.max(-min.x, max.x)).toBeLessThan(0.85);
      expect(max.y).toBeLessThan(1.7);
      expect(max.y).toBeGreaterThan(0.3);
      expect((g.index?.count ?? g.getAttribute('position').count) / 3).toBeLessThan(1500);
    }
  });
});

describe('sealed chunks', () => {
  it('stay out of the draw until the wave reaches them', () => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 30), m = new THREE.Matrix4();
    for (let i = 0; i < 30; i++) mesh.setMatrixAt(i, m.makeTranslation(i, 0, 0));
    const culler = new ChunkCuller({ chunkSize: 8, margin: 2, sealed: (x) => (x < 10 ? 0 : Math.floor(x) - 9) });
    culler.addInstanced(mesh);
    const cam = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 500);
    cam.position.set(0, 100, 0); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    culler.update(cam);
    expect(mesh.count).toBe(10);
    culler.openTo(5);
    culler.update(cam);
    expect(mesh.count).toBe(15);
    culler.openTo(99);
    culler.update(cam);
    expect(mesh.count).toBe(30);
  });
});

describe('the wall', () => {
  it('answers a blow during the fight without opening, and not on every step', () => {
    const w = makeWorld(secretFloor().seed);
    const ev = record(w, ['secretStruck', 'secretRevealed']);
    const { door } = hiddenGround(w.floor)!;
    const owner = w.floor.rooms.find((r) => r.doors.some((d) => d.tiles.some((t) => t.x === door.x && t.y === door.y)))!;
    w.rooms.state[owner.index].phase = 'active';
    for (let i = 0; i < 5; i++) w.rooms.tryRevealSecret(door.x + 0.5, door.y + 0.5, 0.6);
    expect(ev.secretStruck).toHaveLength(1);
    w.time += 0.6;
    w.rooms.tryRevealSecret(door.x + 0.5, door.y + 0.5, 0.6);
    expect(ev.secretStruck).toHaveLength(2);
    expect(ev.secretRevealed).toHaveLength(0);
    w.rooms.state[owner.index].phase = 'cleared';
    w.rooms.tryRevealSecret(door.x + 0.5, door.y + 0.5, 0.6);
    expect(ev.secretRevealed).toHaveLength(1);
  });

  it('has its own form and its own way to open in every world', () => {
    expect(Object.keys(SECRETS).sort()).toEqual(REALMS.map((b) => b.id).sort());
    expect(new Set(Object.values(SECRETS).map((s) => s.seal)).size).toBe(5);
    expect(new Set(Object.values(SECRETS).map((s) => s.voice)).size).toBe(5);
  });

  for (const biome of REALMS) for (const dir of ['n', 's'] as const) {
    it(`${biome.id} (${dir}): fills the opening, then leaves the way clear`, () => {
      const seal = new SealView(biome.id, { x: 0, y: 0, dir }, new THREE.MeshBasicMaterial(), true, false);
      const box = () => { seal.mesh.geometry.computeBoundingBox(); return seal.mesh.geometry.boundingBox!; };
      const shut = box().clone();
      expect(shut.max.x - shut.min.x).toBeGreaterThan(2.9);
      if (dir === 's') expect(shut.max.y).toBeLessThan(SEAL_LOW + 0.35); else expect(shut.max.y).toBeGreaterThan(1.2);
      seal.open();
      for (let i = 0; i < 120; i++) seal.update(1 / 60);
      expect(seal.moving).toBe(false);
      // The middle two tiles below head height hold nothing taller than a step.
      const p = seal.mesh.geometry.getAttribute('position');
      let tallest = 0;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 1 && p.getY(i) < 1.6) tallest = Math.max(tallest, p.getY(i));
      expect(tallest).toBeLessThan(0.13);
      seal.dispose();
    });
  }
});

describe('the level', () => {
  it('draws nothing behind the wall until it opens, then all of it', () => {
    for (const biome of REALMS) {
      const f = secretFloor(biome), h = hiddenGround(f)!, view = new LevelView(f, biome);
      const cam = new THREE.OrthographicCamera(-300, 300, 300, -300, 0.1, 900);
      cam.position.set(50, 400, 50); cam.lookAt(50, 0, 50); cam.updateMatrixWorld();
      view.cull(cam);
      const behind = () => {
        let n = 0;
        view.group.traverse((o) => {
          const im = o as THREE.InstancedMesh;
          if (im.isInstancedMesh && im.name.startsWith('level.') && !im.name.startsWith('level.boundary')) {
            for (let i = 0; i < im.count; i++) {
              const x = Math.floor(im.instanceMatrix.array[i * 16 + 12]), y = Math.floor(im.instanceMatrix.array[i * 16 + 14]);
              if (h.steps[y * f.map.width + x] > 0) n++;
            }
          } else if (o.visible && o.name.startsWith('level.landmark') && h.steps[Math.floor(o.position.z) * f.map.width + Math.floor(o.position.x)] > 0) n++;
        });
        return n;
      };
      expect(behind(), biome.id).toBe(0);
      expect(view.shown(f.rooms[h.room].cx, f.rooms[h.room].cy)).toBe(false);
      view.openSecret();
      for (let i = 0; i < 180; i++) view.update(1 / 60);
      view.cull(cam);
      expect(behind(), biome.id).toBeGreaterThan(100);
      expect(view.shown(f.rooms[h.room].cx, f.rooms[h.room].cy)).toBe(true);
      view.dispose();
    }
  });

  it('shows it at once to a hero who is already inside', () => {
    const f = secretFloor(), h = hiddenGround(f)!, view = new LevelView(f, forest), room = f.rooms[h.room];
    view.standAt(room.cx + 0.5, room.cy + 0.5);
    expect(view.shown(room.cx, room.cy)).toBe(true);
    view.dispose();
  });
});

describe('secret rooms', () => {
  it('are staged one way or another, the same way for the same seed, and never where a boss waits', () => {
    for (const biome of REALMS) {
      const seen = new Set<string>(), staged = SECRET_SCENES.filter((s) => s.biome === biome.id).map((s) => s.id);
      for (let s = 1; s <= 120; s++) {
        const f = generateFloor(s, biome), room = f.rooms.find((r) => r.type === 'secret');
        if (!room) continue;
        expect(validateFloor(f), `${biome.id} ${s}`).toEqual([]);
        expect(generateFloor(s, biome).rooms[room.index].scene).toEqual(room.scene);
        if (!staged.length || room.waves.length) { expect(room.scene).toBeUndefined(); continue; }
        seen.add(room.scene!.id);
        const scene = getScene(room.scene!.id), t = f.map.tiles;
        expect(room.scene!.cells.length, `${room.scene!.id} ${s}`).toBeGreaterThanOrEqual(scene.pieces.length / 2);
        for (const c of room.scene!.cells) expect(t[c.tile]).toBe(Tile.Obstacle);
        // From the door to the middle and to the chest, three tiles wide where the hero comes in.
        expect(f.map.get(room.cx, room.cy)).toBe(Tile.Floor);
        const chest = sceneSpot(room, scene.chest);
        expect(f.map.get(chest.x, chest.y), `${scene.id} ${s} chest`).toBe(Tile.Floor);
      }
      expect([...seen].sort()).toEqual([...staged].sort());
    }
  }, 60_000);

  /** The world on one floor, with its secret room staged or cleared of what stands in it before anything is placed. */
  const worldOn = (biome: typeof forest, seed: number, staged: boolean): World => {
    const f = generateFloor(seed, biome), room = f.rooms.find((r) => r.type === 'secret')!;
    if (!staged) { for (const c of room.scene!.cells) f.map.tiles[c.tile] = Tile.Floor; delete room.scene; }
    return new World(f, new RunState(seed, 'char.kaizz', [], []));
  };
  const stagedSeeds = (biome: typeof forest, count: number): number[] => {
    const seeds: number[] = [];
    for (let s = 1; seeds.length < count; s++) if (generateFloor(s, biome).rooms.some((r) => r.scene)) seeds.push(s);
    return seeds;
  };
  const inSecret = (w: World) => w.interactables.filter((i) => w.floor.rooms[i.room].type === 'secret');

  it.each(REALMS.filter((b) => SECRET_SCENES.some((s) => s.biome === b.id)).map((b) => [b.id, b] as const))('do not change what the chest and the cursed relics roll, and leave both within reach (%s)', (_, biome) => {
    for (const seed of stagedSeeds(biome, 25)) {
      const w = worldOn(biome, seed, true), plain = worldOn(biome, seed, false);
      const offers = (x: World) => inSecret(x).map((i) => [i.kind, i.choices]);
      expect(offers(w), `${biome.id} ${seed}`).toEqual(offers(plain));
      expect(offers(w).map((o) => o[0])).toEqual(['chest', 'relicChoice']);
      const { map, rooms } = w.floor, room = rooms.find((r) => r.type === 'secret')!, seen = new Set<number>(), todo = [room.cy * map.width + room.cx];
      while (todo.length) {
        const i = todo.pop()!;
        if (seen.has(i) || (map.tiles[i] !== Tile.Floor && map.tiles[i] !== Tile.DoorOpen)) continue;
        seen.add(i);
        todo.push(i - 1, i + 1, i - map.width, i + map.width);
      }
      for (const i of inSecret(w)) expect(seen.has(Math.floor(i.y) * map.width + Math.floor(i.x)), `${biome.id} ${seed} ${i.kind}`).toBe(true);
      const [chest, relics] = inSecret(w);
      expect(Math.hypot(chest.x - relics.x, chest.y - relics.y)).toBeGreaterThan(1.2);
      for (const d of room.doors) expect(d.tiles.some((t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => seen.has((t.y + y) * map.width + t.x + x) || seen.has(t.y * map.width + t.x))), 'way in').toBe(true);
    }
  }, 60_000);
});
