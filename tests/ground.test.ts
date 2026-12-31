import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { ELEMENTS, type ElementId } from '../src/data/elements';
import { GROUND_ANSWERS, GROUND_RULES } from '../src/data/ground';
import { SECRET_RULES } from '../src/data/secrets';
import { makePacket } from '../src/combat/damage';
import { castBeam, explode } from '../src/sim/deliveries';
import { isCalm } from '../src/sim/ground';
import { RunState } from '../src/sim/run';
import { TEAM_ENEMY, TEAM_PLAYER } from '../src/sim/types';
import { World } from '../src/sim/world';
import { generateFloor, type Room } from '../src/world/dungeon';
import { secretDoor } from '../src/world/hidden';
import { Tile } from '../src/world/tilemap';
import { buildCover, CalmGround } from '../src/render/calmGround';
import { DT, record as recordAll, step } from './helpers';

const REALMS = BIOMES.filter((b) => b.implemented && !/hearth|prison_heart/.test(b.id));
type Biome = (typeof REALMS)[number];
/** Everything told under one name. */
const record = (w: World, name: string) => recordAll(w, [name])[name] as { tile: number; felt: number }[];
const forest = REALMS.find((b) => b.id === 'biome.forgotten_forest')!;
const worldOf = (biome: Biome, seed: number, shapes = true): World => new World(generateFloor(seed, biome, undefined, { shapes }), new RunState(seed, 'char.kaizz', [], []));
const player = (element: ElementId) => makePacket({ amount: 5, sourceTeam: TEAM_PLAYER, elements: [element] });

/** A world whose hero stands in a cleared room with a 5×5 patch of the biome's hazard laid round the room's middle. */
function patch(biome: Biome = forest, seed = 1): { w: World; room: Room; at: (dx: number, dy: number) => number } {
  for (let s = seed; ; s++) {
    const w = worldOf(biome, s, false), { map } = w;
    const room = w.floor.rooms.find((r) => r.type === 'combat' && r.w >= 11 && r.h >= 11);
    if (!room) continue;
    for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) map.set(x, y, Tile.Floor);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) map.set(room.cx + x, room.cy + y, Tile.Hazard);
    w.rooms.state[room.index].phase = 'cleared';
    w.player.x = room.cx + 0.5; w.player.y = room.cy + 4.5;
    return { w, room, at: (dx, dy) => (room.cy + dy) * map.width + room.cx + dx };
  }
}
const blast = (w: World, room: Room, element: ElementId, r = 0.4, team = TEAM_PLAYER) => explode(w, room.cx + 0.5, room.cy + 0.5, r, makePacket({ amount: 5, sourceTeam: team, elements: [element] }), 0xffffff);

describe('the ground that hurts', () => {
  it('can always be walked round: every door of every room without a boss reaches the others over dry floor', () => {
    for (const biome of REALMS) for (let s = 1; s <= 120; s++) {
      const { map, rooms } = generateFloor(s, biome);
      for (const r of rooms) {
        if (r.type === 'boss' || r.type === 'secret') continue;
        const seen = new Set<number>(), [first, ...rest] = r.doors, todo = [first.tiles[1].y * map.width + first.tiles[1].x];
        while (todo.length) {
          const i = todo.pop()!, t = map.tiles[i];
          if (seen.has(i) || t === Tile.Hazard || t === Tile.Obstacle || t === Tile.Wall) continue;
          seen.add(i);
          const x = i % map.width, y = (i / map.width) | 0;
          if (x < r.x - 1 || y < r.y - 1 || x > r.x + r.w || y > r.y + r.h) continue;
          todo.push(i - 1, i + 1, i - map.width, i + map.width);
        }
        for (const d of rest) expect(d.tiles.some((t) => seen.has(t.y * map.width + t.x)), `${biome.id} ${s} room ${r.index}`).toBe(true);
      }
    }
  }, 60_000);

  it.each(REALMS.map((b) => [b.id, b] as const))('answers one element and no other (%s)', (id, biome) => {
    for (const element of Object.keys(ELEMENTS) as ElementId[]) {
      const { w, room, at } = patch(biome);
      blast(w, room, element);
      expect(isCalm(w, at(0, 0)), element).toBe(element === GROUND_ANSWERS[id]!.element);
    }
  });

  it('spreads as far as its row says, a step at a time, and stops there', () => {
    const { w, room, at } = patch(), { spread } = GROUND_ANSWERS[forest.id]!;
    expect(spread).toBe(2);
    blast(w, room, 'fire');
    expect(isCalm(w, at(1, 0))).toBe(false);
    step(w, Math.ceil(GROUND_RULES.spreadEvery / DT) + 1);
    expect([isCalm(w, at(1, 0)), isCalm(w, at(2, 0))]).toEqual([true, false]);
    step(w, 60);
    expect([isCalm(w, at(2, 0)), isCalm(w, at(1, 1)), isCalm(w, at(2, 1))]).toEqual([true, true, false]);
  });

  it('neither hurts nor slows while calm, warns before it returns, then hurts again', () => {
    const { w, room, at } = patch(), warned = record(w, 'groundWarns'), back = record(w, 'groundReturns'), { last } = GROUND_ANSWERS[forest.id]!;
    blast(w, room, 'fire');
    w.player.x = room.cx + 0.5; w.player.y = room.cy + 0.5;
    const hp = w.player.hp;
    step(w, Math.floor((last - GROUND_RULES.warn) / DT) - 1);
    expect(w.player.hp).toBe(hp);
    expect(warned.filter((e) => e.tile === at(0, 0))).toHaveLength(0);
    step(w, 3);
    expect(warned.filter((e) => e.tile === at(0, 0))).toHaveLength(1);
    step(w, Math.floor(GROUND_RULES.warn / DT) - 6);
    expect(w.player.hp).toBe(hp);
    step(w, 45);
    expect(back.filter((e) => e.tile === at(0, 0))).toHaveLength(1);
    expect(w.player.hp).toBeLessThan(hp);
  });

  it('walks at full speed over calm ground', () => {
    const run = (calm: boolean) => {
      const { w, room } = patch();
      if (calm) { blast(w, room, 'fire', 3); step(w, 30); }
      w.player.x = room.cx - 1.5; w.player.y = room.cy + 0.5;
      const x = w.player.x;
      step(w, 20, { moveX: 1 });
      return w.player.x - x;
    };
    expect(run(true)).toBeGreaterThan(run(false) * 1.2);
  });

  it('struck again it holds longer, with no second telling', () => {
    const { w, room, at } = patch(), told = record(w, 'groundCalmed'), { last } = GROUND_ANSWERS[forest.id]!;
    blast(w, room, 'fire');
    step(w, Math.floor((last * 0.6) / DT));
    const before = told.length;
    blast(w, room, 'fire');
    step(w, Math.floor((last * 0.6) / DT));
    expect(isCalm(w, at(0, 0))).toBe(true);
    expect(told.length).toBe(before);
  });

  it('answers a shot flying over it, a beam and an area', () => {
    const shot = patch();
    shot.w.spawnProjectile({ team: TEAM_PLAYER, x: shot.room.cx - 3.5, y: shot.room.cy + 0.5, vx: 18, vy: 0, radius: 0.2, life: 0.4, shape: 'orb', color: 0, packet: player('fire') });
    step(shot.w, 20);
    expect([-2, 0, 2].map((dx) => isCalm(shot.w, shot.at(dx, 0)))).toEqual([true, true, true]);
    const beam = patch();
    castBeam(beam.w, beam.room.cx - 3.5, beam.room.cy + 0.5, 1, 0, 7, 0.2, 0, false, 0, player('fire'));
    expect([-2, 0, 2].map((dx) => isCalm(beam.w, beam.at(dx, 0)))).toEqual([true, true, true]);
    const area = patch();
    area.w.areas.push({ id: 1, x: area.room.cx + 0.5, y: area.room.cy + 0.5, radius: 1.2, life: 1, maxLife: 1, tick: 0.2, tickTimer: 0, growth: 0, homing: 0, detonate: false, color: 0, elements: ['fire'], packet: player('fire'), team: TEAM_PLAYER, hazard: false, pull: 0 });
    step(area.w, 2);
    expect(isCalm(area.w, area.at(1, 0))).toBe(true);
  });

  it('answers the hero only, and never where a boss waits', () => {
    const foe = patch();
    blast(foe.w, foe.room, 'fire', 1, TEAM_ENEMY);
    expect(isCalm(foe.w, foe.at(0, 0))).toBe(false);
    const { w } = patch(), boss = w.floor.rooms[w.floor.bossRoom], i = boss.cy * w.map.width + boss.cx;
    w.map.tiles[i] = Tile.Hazard;
    blast(w, boss, 'fire', 1);
    expect(isCalm(w, i)).toBe(false);
  });

  it('is still the same tile on the map, so no route and no rule about it changes', () => {
    const { w, room, at } = patch();
    blast(w, room, 'fire', 3);
    expect(w.map.tiles[at(0, 0)]).toBe(Tile.Hazard);
  });
});

describe('light', () => {
  const withWall = (): { w: World; x: number; y: number } => {
    for (let s = 1; ; s++) {
      const w = worldOf(forest, s), d = secretDoor(w.floor);
      if (!d) continue;
      const [ix, iy] = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[d.dir];
      return { w, x: d.x + 0.5 + ix * 2.5, y: d.y + 0.5 + iy * 2.5 };
    }
  };

  it('near a secret wall makes its seams shine, now and then, and does not open it', () => {
    const { w, x, y } = withWall(), seen = record(w, 'secretGlimpsed'), opened = record(w, 'secretRevealed');
    explode(w, x, y, 0.4, player('fire'), 0);
    expect(seen).toHaveLength(0);
    for (let i = 0; i < 3; i++) explode(w, x, y, 0.4, player('light'), 0);
    expect(seen).toHaveLength(1);
    step(w, Math.ceil(SECRET_RULES.glimpseGap / DT) + 1);
    explode(w, x, y, 0.4, player('light'), 0);
    expect(seen).toHaveLength(2);
    expect(opened).toHaveLength(0);
  });

  it('says nothing from afar, nor once the wall is open', () => {
    const { w, x, y } = withWall(), seen = record(w, 'secretGlimpsed'), start = w.floor.rooms[w.floor.startRoom];
    const d = secretDoor(w.floor)!;
    if (Math.hypot(start.cx - d.x, start.cy - d.y) > 8) explode(w, start.cx, start.cy, 0.4, player('light'), 0);
    expect(seen).toHaveLength(0);
    w.rooms.tryRevealSecret(d.x + 0.5, d.y + 0.5, 0.6);
    explode(w, x, y, 0.4, player('light'), 0);
    expect(seen).toHaveLength(0);
  });
});

describe('objects', () => {
  it('tell how much of a blow they felt, and lose the same health as before', () => {
    for (let s = 1; ; s++) {
      const w = worldOf(forest, s), p = w.props.find((q) => q.kind === 'prop.forest.cocoon');
      if (!p) continue;
      const told = record(w, 'propHit');
      for (const e of ['ice', 'nature', 'fire'] as ElementId[]) explode(w, p.x, p.y, 0.3, makePacket({ amount: 4, sourceTeam: TEAM_PLAYER, elements: [e] }), 0);
      expect(told.map((e) => e.felt)).toEqual([1, 0.5, 1.5]);
      expect(p.hp).toBe(p.def.hp - 4 - 2 - 6);
      return;
    }
  });
});

describe('covers', () => {
  it.each(Object.values(GROUND_ANSWERS).map((a) => [a!.look] as const))('fill one tile and keep their face under the ground signs of attacks (%s)', (look) => {
    const g = buildCover(look), p = g.getAttribute('position'), n = g.getAttribute('normal');
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    for (const v of [min.x, min.z, -max.x, -max.z]) { expect(v).toBeGreaterThan(-0.56); expect(v).toBeLessThan(-0.44); }
    expect(max.y).toBeLessThan(0.25);
    // A painted channel is a tone (up to 1) or a light (2 to 3): anything else blinds the whole picture.
    const paint = g.getAttribute('color').array;
    for (const v of paint) expect(v <= 1.2 || (v >= 2 && v <= 3), `paint ${v}`).toBe(true);
    // Nowhere under the hazard's lit border (0.03 high, 0.07 wide, along each side): the calm tile loses its outline.
    const top = new THREE.Raycaster(), solid = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    for (let k = 0; k < 40; k++) for (const [x, z] of [[-0.47 + (k / 39) * 0.94, 0.466], [0.466, -0.47 + (k / 39) * 0.94]]) {
      top.set(new THREE.Vector3(x, 1, z), new THREE.Vector3(0, -1, 0));
      expect(top.intersectObject(solid)[0]?.point.y ?? 0).toBeGreaterThan(0.031);
    }
    // Flat area looking up, by height: little of it may rise over the signs (0.045).
    let all = 0, over = 0;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      if (n.getY(i) < 0.8) continue;
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      const y = Math.max(a.y, b.y, c.y), area = b.sub(a).cross(c.sub(a)).length() / 2;
      if (y < 0.03) continue;
      all += area;
      if (y > 0.0449) over += area;
    }
    expect(all).toBeGreaterThan(0.6);
    expect(over / all).toBeLessThan(0.1);
  });

  it('draws the calm tiles and nothing else, gives the bramble back, and stops', () => {
    const { w, room } = patch(), under = new Map<number, number>(), view = new CalmGround(w.map, 'ash', new THREE.MeshBasicMaterial(), (t, k) => under.set(t, k));
    const frame = () => view.update(w.ground.calm, w.ground.until, w.time, DT);
    frame();
    expect(view.mesh.visible).toBe(false);
    blast(w, room, 'fire', 3);
    for (let i = 0; i < 60; i++) { step(w, 1); frame(); }
    expect(view.mesh.count).toBe(w.ground.calm.length);
    expect(view.mesh.count).toBe(25);
    expect(Math.max(...under.values())).toBeLessThan(0.01);
    for (let i = 0; i < 60 * 7; i++) { step(w, 1); frame(); }
    expect([view.mesh.visible, view.count]).toEqual([false, 0]);
    expect([...under.values()].every((k) => k === 1)).toBe(true);
    view.dispose();
  });
});
