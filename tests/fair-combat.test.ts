import { describe, expect, it } from 'vitest';
import { ENEMY_RULES } from '../src/data/balance';
import { ENEMIES, getEnemy } from '../src/data/enemies';
import { drawGlyphs, updateArena } from '../src/sim/arena';
import { setCooldown } from '../src/sim/enemyAI';
import { shelteredReach, canReach } from '../src/sim/motion';
import type { Actor, TelegraphShape } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { makePacket } from '../src/combat/damage';
import { makeWorld, readyEnemy, record, step } from './helpers';

/** An empty floor of 21 × 21 m with the hero in its middle; no director, no other foe. */
function open(): World {
  const w = makeWorld(4242);
  const room = w.floor.rooms[w.floor.bossRoom];
  w.rooms.state[room.index].phase = 'cleared';
  for (let y = room.cy - 10; y <= room.cy + 10; y++) for (let x = room.cx - 10; x <= room.cx + 10; x++) w.map.set(x, y, Tile.Floor);
  w.stats.maxHp = w.player.maxHp = w.player.hp = 1e6;
  w.player.x = room.cx + 0.5;
  w.player.y = room.cy + 0.5;
  w.flow.invalidate();
  return w;
}

/** A foe two tiles east of the hero, with a pillar column of `half` tiles each way on the tile between them. */
function across(w: World, id: string, half: number, gap = 2): Actor {
  const cx = Math.floor(w.player.x) + 1;
  const cy = Math.floor(w.player.y);
  for (let y = cy - half; half > 0 && y <= cy + half; y++) w.map.set(cx, y, Tile.Obstacle);
  w.flow.invalidate();
  const a = readyEnemy(w, id, gap, 0);
  a.hp = a.maxHp = 1e6;
  a.poise = 1e9;
  return a;
}

/** Forces the attack's last tick of windup, aimed at the hero, with both bodies held in place; returns the damage taken. */
function land(w: World, a: Actor, attackId: string): number {
  const atk = a.def!.attacks.find((x) => x.id === attackId)!;
  const ai = a.ai!;
  Object.assign(ai, { state: 'windup', attack: atk, timer: 0.001, dirX: -1, dirY: 0, aimX: w.player.x, aimY: w.player.y, hitDone: false });
  const hp = w.player.hp;
  step(w, 1);
  return hp - w.player.hp;
}

const CLOSE: Array<[string, string]> = [
  ['enemy.barkhide', 'slam'], ['enemy.thornling', 'swipe'], ['enemy.inverse_shard', 'implode'],
].map(([id, kind]) => [id, getEnemy(id).attacks.find((a) => a.kind === kind)!.id]);

describe('Walls shelter', () => {
  it.each(CLOSE)('%s %s hits in the open and not through a pillar, at the same distance', (id, atk) => {
    const free = open();
    expect(land(free, across(free, id, 0), atk)).toBeGreaterThan(0);
    const cover = open();
    expect(land(cover, across(cover, id, 2), atk)).toBe(0);
  });

  it("a glyph's blast stops at a wall", () => {
    for (const wall of [false, true]) {
      const w = open();
      const a = across(w, 'enemy.scribe', wall ? 2 : 0, 5);
      a.ai!.state = 'stagger';
      a.ai!.timer = 99;
      const hp = w.player.hp;
      drawGlyphs(w, a, { ...a.def!.attacks.find((x) => x.kind === 'glyph')!, glyphs: 1 }, w.player.x + 1.6, w.player.y, 0, makePacket({ amount: 10, sourceTeam: 1 }));
      expect(w.glyphs).toHaveLength(1);
      w.glyphs[0].arm = 0;
      w.glyphs[0].fuse = 0.001;
      updateArena(w, 1 / 60);
      expect(hp - w.player.hp > 0, wall ? 'behind the wall' : 'in the open').toBe(!wall);
    }
  });

  it('an implosion does not pull through a wall', () => {
    for (const wall of [false, true]) {
      const w = open();
      const a = across(w, 'enemy.inverse_shard', wall ? 2 : 0, 3);
      const atk = a.def!.attacks.find((x) => x.kind === 'implode')!;
      Object.assign(a.ai!, { state: 'windup', attack: atk, timer: 5 });
      const from = w.player.y;
      w.player.y += 0.3; // off the axis: a pull through the pillar would slide the hero along it
      step(w, 20);
      const moved = Math.hypot(w.player.x - (Math.floor(w.player.x) + 0.5), w.player.y - (from + 0.3));
      expect(moved > 0.05, wall ? 'behind the wall' : 'in the open').toBe(!wall);
    }
    expect(ENEMY_RULES.implode.pullRadius).toBeGreaterThan(3);
  });

  it.each(CLOSE)('%s never winds %s up through a wall: it walks around and attacks from there', (id, atk) => {
    const w = open();
    const a = across(w, id, 2, 2.6); // clear of the pillars, whatever its width
    for (const x of a.def!.attacks) if (x.id !== atk) setCooldown(w, a.ai!, x.id, 1e6);
    const begun: boolean[] = [];
    w.events.on('enemyAttack', () => begun.push(canReach(w.map, a.x, a.y, w.player)));
    step(w, 60 * 8);
    expect(begun.length, 'it came around').toBeGreaterThan(0);
    expect(begun.every(Boolean)).toBe(true);
  });

  it('a foe hovering over an obstacle still reaches and is reached', () => {
    const w = open();
    const a = readyEnemy(w, 'enemy.unraveler', 2, 0);
    w.map.set(Math.floor(a.x), Math.floor(a.y), Tile.Obstacle);
    expect(land(w, a, a.def!.attacks.find((x) => x.kind === 'swipe')!.id)).toBeGreaterThan(0);
  });
});

describe('Cover never freezes a fight', () => {
  const wide = ENEMIES.filter((e) => !e.flying && e.archetype !== 'boss' && e.archetype !== 'support' && e.radius > 0.5).map((e) => e.id);
  it.each([...wide, 'enemy.thornling', 'enemy.sporecaster'])('%s comes around a pillar to a hero who stands still', (id) => {
    for (const [dx, dy] of [[3.4, 0], [3.2, 1.6], [2.9, -2.7]]) {
      const w = open();
      const cx = Math.floor(w.player.x);
      const cy = Math.floor(w.player.y);
      for (const [x, y] of [[1, -1], [1, 0], [1, 1], [0, 2], [2, -1]]) w.map.set(cx + x, cy + y, Tile.Obstacle);
      w.flow.invalidate();
      const a = readyEnemy(w, id, dx, dy);
      a.hp = a.maxHp = 1e6;
      a.poise = 1e9;
      const at = { x: w.player.x, y: w.player.y };
      let last = 0;
      w.events.on('enemyAttack', () => { last = w.time; });
      for (let i = 0; i < 60 * 20; i++) {
        Object.assign(w.player, at);
        step(w, 1);
      }
      expect(w.time - last, `from ${dx}, ${dy}: seconds since its last attack`).toBeLessThan(10);
    }
  });
});

describe('The ground tells the truth', () => {
  it('marks exactly the attacks that walls stop', () => {
    for (const [id, atk] of CLOSE) {
      const w = open();
      const a = across(w, id, 0);
      for (const x of a.def!.attacks) if (x.id !== atk) setCooldown(w, a.ai!, x.id, 1e6);
      const ev = record(w, ['telegraph']);
      step(w, 60 * 4);
      // Its own blows: what one leaves behind (a Barkhide's row of roots) stops at the wall by itself.
      const shapes = (ev.telegraph as TelegraphShape[]).filter((s) => s.actorId === a.id);
      expect(shapes.length, id).toBeGreaterThan(0);
      expect(shapes.every((s) => s.sheltered === true), id).toBe(true);
    }
    const w = open();
    const a = readyEnemy(w, 'enemy.sporecaster', 5, 0);
    const ev = record(w, ['telegraph']);
    step(w, 60 * 4);
    expect(a.alive && ev.telegraph.length).toBeGreaterThan(0);
    expect((ev.telegraph as TelegraphShape[]).some((s) => s.sheltered)).toBe(false);
  });

  it('the drawn reach agrees with the hit in every direction, by walls and in the open', () => {
    const w = open();
    const a = across(w, 'enemy.barkhide', 1);
    w.map.set(Math.floor(a.x) + 1, Math.floor(a.y) - 2, Tile.Wall);
    const reach = new Float32Array(64);
    const R = 2.8;
    shelteredReach(w.map, a.x, a.y, R, reach);
    let blocked = 0;
    for (let i = 0; i < reach.length; i++) {
      const ang = (i / reach.length) * Math.PI * 2;
      for (let d = 0.4; d < R; d += 0.1) {
        if (Math.abs(d - reach[i] * R) < 0.02) continue; // on the very edge
        w.player.x = a.x + Math.cos(ang) * d;
        w.player.y = a.y + Math.sin(ang) * d;
        if (w.map.solidAt(w.player.x, w.player.y)) continue; // nobody stands there
        const hit = canReach(w.map, a.x, a.y, w.player);
        if (!hit) blocked++;
        expect(hit, `${i} ${d.toFixed(1)}`).toBe(d < reach[i] * R);
      }
    }
    expect(blocked).toBeGreaterThan(50);
    expect(Math.min(...reach)).toBeLessThan(0.5);
    expect(Math.max(...reach)).toBe(1);
  });
});
