import { describe, expect, it } from 'vitest';
import { ROOMS } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { RunState } from '../src/sim/run';
import type { Interactable } from '../src/sim/types';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { record, step } from './helpers';

/** docs/world-interaction/PROCEDURAL_SAFETY.md: the whole floor, walked and used, not one system at a time. */
const REALMS = BIOMES.filter((b) => !['biome.hearth', 'biome.prison_heart'].includes(b.id));
const SEEDS = Number(process.env.KZS_SAFETY_SEEDS ?? 60);

function worldOn(seed: number, biomeId: string): World {
  const w = new World(generateFloor(seed, BIOMES.find((b) => b.id === biomeId)!), new RunState(seed, 'char.kaizz', [], [], 0, [{ biomeId, kind: 'floor' }]));
  w.player.hp = w.player.maxHp = 1e9;
  return w;
}

/** Everywhere the hero's body can get to from where the floor starts, on a grid of half tiles. */
function ground(w: World): (x: number, y: number, reach: number) => boolean {
  const { map } = w, W = map.width * 2, start = w.floor.rooms[w.floor.startRoom], r = w.player.radius;
  const seen = new Uint8Array(W * map.height * 2), todo = [(start.cy * 2 + 1) * W + start.cx * 2 + 1];
  seen[todo[0]] = 1;
  while (todo.length) {
    const i = todo.pop()!;
    for (const j of [i + 1, i - 1, i + W, i - W]) {
      if (seen[j] || !map.circleFree((j % W) / 2, Math.floor(j / W) / 2, r, map.walkablePredicate)) continue;
      seen[j] = 1;
      todo.push(j);
    }
  }
  return (x, y, reach) => {
    for (let gy = Math.ceil((y - reach) * 2); gy <= (y + reach) * 2; gy++)
      for (let gx = Math.ceil((x - reach) * 2); gx <= (x + reach) * 2; gx++) if (seen[gy * W + gx] && Math.hypot(gx / 2 - x, gy / 2 - y) < reach) return true;
    return false;
  };
}

/** Walks into a room and wins it if there is a fight. */
function win(w: World, index: number): void {
  const room = w.floor.rooms[index];
  w.player.x = room.cx + 0.5;
  w.player.y = room.cy + 0.5;
  for (let t = 0; t < 60 * 60 && !(t > 5 && ['idle', 'armed', 'cleared'].includes(w.rooms.state[index].phase)); t++) {
    step(w, 1);
    for (const a of w.actors) if (a !== w.player && a.alive && a.ai?.state !== 'dormant') w.killActor(a);
  }
}

function openWalls(w: World): void {
  for (const room of w.floor.rooms) for (const d of room.doors) if (d.secret) for (const t of d.tiles) w.rooms.tryRevealSecret(t.x + 0.5, t.y + 0.5, 0.5);
}

const where = (seed: number, it: Interactable) => `seed ${seed}: ${it.kind} ${it.itemId ?? ''} in room ${it.room}`;

describe.each(REALMS.map((b) => b.id))('a whole floor of %s', (id) => {
  it('can be won room by room, and everything in it can be reached and none of it is inside anything', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const w = worldOn(seed, id), checked = new Set<number>();
      const look = () => {
        const reachable = ground(w);
        for (const it of w.interactables) {
          if (checked.has(it.id)) continue;
          checked.add(it.id);
          const tile = w.map.get(Math.floor(it.x), Math.floor(it.y));
          expect(it.kind === 'mechanism' ? [Tile.Obstacle] : [Tile.Floor], where(seed, it)).toContain(tile);
          expect(w.map.roomAt(it.x, it.y), where(seed, it)).toBe(it.room);
          if (it.kind !== 'mechanism') expect(w.map.circleFree(it.x, it.y, 0.4, w.map.walkablePredicate), where(seed, it)).toBe(true);
          expect(reachable(it.x, it.y, ROOMS.interactRadius - 0.3), where(seed, it)).toBe(true);
        }
        for (const p of w.pickups) expect(reachable(p.x, p.y, 1), `seed ${seed}: ${p.kind}`).toBe(true);
      };
      for (const room of w.floor.rooms.filter((r) => !['secret', 'boss'].includes(r.type))) {
        win(w, room.index);
        expect(w.rooms.fighting, `seed ${seed} room ${room.index}`).toBe(false);
        for (const d of room.doors) if (!d.secret) for (const t of d.tiles) expect(w.map.get(t.x, t.y)).toBe(Tile.DoorOpen);
      }
      openWalls(w);
      look();
      for (const room of w.floor.rooms.filter((r) => r.type === 'secret')) win(w, room.index);
      win(w, w.floor.bossRoom);
      for (let t = 0; t < 600 && !w.interactables.some((i) => i.kind === 'exitPortal'); t++) step(w, 1);
      step(w, 5);
      look();
      const portal = w.interactables.find((i) => i.kind === 'exitPortal');
      expect(portal, `seed ${seed}: no way out`).toBeDefined();
      w.rooms.interact(portal!);
      expect(w.victory).toBe(true);
    }
  }, Math.max(60_000, SEEDS * 1000));

  it('pays each thing once, however many times it is asked', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const w = worldOn(seed, id);
      for (const room of w.floor.rooms) if (room.type !== 'secret') win(w, room.index);
      openWalls(w);
      for (const room of w.floor.rooms) if (room.type === 'secret') win(w, room.index);
      step(w, 60);
      w.run.gold = 1e6;
      const ev = record(w, ['loot', 'chestOpen', 'offering', 'trace', 'secretRevealed']);
      openWalls(w);
      expect(ev.secretRevealed).toHaveLength(0);
      for (const it of [...w.interactables]) {
        if (it.used || ['exitPortal', 'mechanism', 'fusionLoom', 'pathKnot', 'feature'].includes(it.kind)) continue;
        const before = ev.loot.length + ev.trace.length, opened = ev.chestOpen.length, paid = ev.offering.length, gold = w.run.gold;
        for (let n = 0; n < 3; n++) {
          if (it.kind === 'shrine') w.rooms.acceptShrine(it.id);
          if (it.choices.length) w.rooms.choose(it.id, it.choices[n % it.choices.length]);
          else w.rooms.interact(it);
          step(w, 1);
        }
        step(w, 90);
        expect(ev.loot.length + ev.trace.length - before, where(seed, it)).toBeLessThanOrEqual(1);
        expect(ev.chestOpen.length - opened, where(seed, it)).toBeLessThanOrEqual(1);
        expect(ev.offering.length - paid, where(seed, it)).toBeLessThanOrEqual(1);
        if (it.price > 1) expect(gold - w.run.gold, where(seed, it)).toBeLessThanOrEqual(it.price);
      }
    }
  }, Math.max(60_000, SEEDS * 1000));
});

describe('the path knot won in a secret boss room', () => {
  it('stands clear of the chest and the cursed relics, so the key asks for one thing at a time', () => {
    let seen = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const w = worldOn(seed, 'biome.abyssal_catacombs'), secret = w.floor.rooms.find((r) => r.type === 'secret');
      if (!secret) continue;
      const fights = w.floor.rooms.filter((r) => r.type === 'combat' || r.type === 'elite').slice(0, ROOMS.pathKnotAfter - 1);
      for (const room of [...fights, secret]) win(w, room.index);
      const knot = w.interactables.find((i) => i.kind === 'pathKnot');
      expect(knot?.room, `seed ${seed}`).toBe(secret.index);
      for (const it of w.interactables) if (it.room === secret.index && it !== knot) expect(Math.hypot(it.x - knot!.x, it.y - knot!.y), where(seed, it)).toBeGreaterThan(ROOMS.interactRadius);
      seen++;
    }
    expect(seen).toBeGreaterThan(SEEDS / 2);
  });
});
