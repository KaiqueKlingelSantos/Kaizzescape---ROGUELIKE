import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { BOSS_RULES, HEART, ROOMS } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { getEnemy } from '../src/data/enemies';
import { activeRunPlan, floorKindOf } from '../src/data/runPlan';
import { Autopilot } from '../src/dev/autopilot';
import { applyRun } from '../src/meta/progression';
import { bossBarHp, crownGuarded, mantleOpen, startReel } from '../src/sim/bossRules';
import { setCooldown } from '../src/sim/enemyAI';
import { nextFloorWorld, worldForRun } from '../src/sim/floorFlow';
import { RunState } from '../src/sim/run';
import { TEAM_ENEMY, TEAM_PLAYER, type Actor } from '../src/sim/types';
import { World } from '../src/sim/world';
import { defaultProfile } from '../src/save/save';
import { generateFloor, validateFloor, type Room } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { DT, record, step } from './helpers';

const heartBiome = BIOMES.find((b) => b.id === 'biome.prison_heart')!;
const HEART_ONLY = [{ biomeId: heartBiome.id, kind: 'heart' as const }];
const packet = (amount: number) => makePacket({ amount, sourceTeam: TEAM_PLAYER, elements: [], flags: 0, critChance: 0, sourceX: 0, sourceY: 0 });
const S = BOSS_RULES.sovereign;

function heartWorld(seed = 777): World {
  return new World(generateFloor(seed, heartBiome), new RunState(seed, 'char.kaizz', [], [], 0, HEART_ONLY));
}

function placeEnemy(w: World, id: string, x: number, y: number, room: number): Actor {
  const a = w.spawnEnemy(id, x, y, { room });
  a.ai!.state = 'chase';
  a.ai!.timer = 0;
  return a;
}

/** Steps until `seconds` of sim time have passed (hit stop pauses `world.time` while ticks still run). */
function simFor(w: World, seconds: number): void {
  const end = w.time + seconds;
  while (w.time < end - 1e-9) step(w, 1);
}

/** Leaves only `attackId` ready on `a`, then steps until it winds that attack up. */
function windUp(w: World, a: Actor, attackId: string, maxSeconds = 10): void {
  for (const atk of a.def!.attacks) if (atk.id !== attackId) setCooldown(w, a.ai!, atk.id, 1e6);
  const end = w.time + maxSeconds;
  while (!(a.ai!.state === 'windup' && a.ai!.attack?.id === attackId) && w.time < end) step(w, 1);
  expect(a.ai!.state, `${a.def!.id} winds up ${attackId}`).toBe('windup');
  expect(a.ai!.attack?.id).toBe(attackId);
}

/** The throne arena with the player south of the center, the Crown north and the Mantle beside the player. */
function arena(seed = 777) {
  const w = heartWorld(seed);
  w.stats.maxHp = 1e6;
  w.player.maxHp = 1e6;
  w.player.hp = 1e6;
  w.player.invuln = 1e9;
  const room = w.floor.rooms[w.floor.bossRoom];
  w.rooms.state[room.index].phase = 'cleared';
  for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) w.map.set(x, y, Tile.Floor);
  w.flow.invalidate();
  w.player.x = room.cx + 0.5;
  w.player.y = room.cy + 4.5;
  const crown = placeEnemy(w, 'enemy.sovereign', room.cx + 0.5, room.cy - 3.5, room.index);
  const mantle = placeEnemy(w, 'enemy.sovereign_mantle', room.cx + 2.5, room.cy + 2.5, room.index);
  return { w, room, crown, mantle };
}

/** Waits out phase transitions, then breaks the Mantle open. */
function openMantle(w: World, mantle: Actor): void {
  simFor(w, ROOMS.bossTransition + 0.1);
  if (mantle.ai!.state !== 'dormant') applyDamage(w, mantle, packet(1e9));
  expect(mantle.ai!.state).toBe('dormant');
}

const idxOf = (w: World, x: number, y: number) => y * w.map.width + x;

describe("Prison's Heart: data", () => {
  it('is implemented, boss-only, ends the six-floor run with the Hollow Sovereign', () => {
    expect(heartBiome.implemented).toBe(true);
    expect(heartBiome.bossId).toBe('enemy.sovereign');
    expect(heartBiome.encounters).toHaveLength(0);
    expect(heartBiome.hazard).toEqual({ name: 'Fraying Threads', dps: 12, slow: 0.15 });
    const plan = activeRunPlan();
    expect(plan).toHaveLength(6);
    expect(plan[5]).toEqual({ biomeId: 'biome.prison_heart', kind: 'heart' });
    expect(floorKindOf('biome.prison_heart')).toBe('heart');
    expect(floorKindOf('biome.void_dimension')).toBe('floor');
  });

  it('the Sovereign is two boss actors: a flying Crown (the boss) and a walking Mantle (its guard)', () => {
    const crown = getEnemy('enemy.sovereign');
    const mantle = getEnemy('enemy.sovereign_mantle');
    expect(crown.archetype).toBe('boss');
    expect(crown.hp).toBe(4200);
    expect(crown.flying).toBe(true);
    expect(crown.preferredRange).toEqual([6, 10]);
    expect(crown.boss).toMatchObject({ rules: 'sovereign', pair: 'enemy.sovereign_mantle' });
    expect(mantle.hp).toBe(800);
    expect(mantle.flying).toBeFalsy();
    expect(mantle.boss).toMatchObject({ rules: 'sovereign', pair: 'enemy.sovereign', role: 'mantle' });
    expect(mantle.attacks.find((a) => a.id === 'atk.mantle_sweep')!.exposesCore).toBe(true);
    expect(crown.attacks.find((a) => a.id === 'atk.reel')!.phases).toEqual([2, 3]);
    expect(crown.attacks.find((a) => a.id === 'atk.grasp')!.phases).toEqual([3]);
  });

  it('every damaging Sovereign attack is telegraphed at least 0.5 s', () => {
    for (const def of [getEnemy('enemy.sovereign'), getEnemy('enemy.sovereign_mantle')]) {
      for (const atk of def.attacks) {
        if (atk.damage <= 0) continue;
        expect(atk.telegraph, `${def.id} ${atk.id}`).toBeGreaterThanOrEqual(0.5);
      }
    }
  });
});

describe("Prison's Heart: floor", () => {
  it('every seed gives an antechamber and a 22×22 throne arena with one entrance, and the same seed the same floor', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const f = generateFloor(seed, heartBiome);
      expect(f.kind).toBe('heart');
      expect(validateFloor(f), `seed ${seed}`).toEqual([]);
      expect(f.rooms.map((r) => r.type)).toEqual(['start', 'boss']);
      const boss = f.rooms[f.bossRoom];
      expect([boss.w, boss.h]).toEqual([22, 22]);
      expect(boss.doors).toHaveLength(1);
      expect(boss.waves.flat().map((s) => s.enemyId).sort()).toEqual(['enemy.sovereign', 'enemy.sovereign_mantle']);
      expect(f.rooms[f.startRoom].reward).toBe('heal');
      if (seed <= 20) {
        const again = generateFloor(seed, heartBiome);
        expect(Array.from(again.map.tiles)).toEqual(Array.from(f.map.tiles));
        expect(again.rooms.map((r) => [r.x, r.y, r.w, r.h])).toEqual(f.rooms.map((r) => [r.x, r.y, r.w, r.h]));
      }
    }
  });

  it('the antechamber holds a healing thread worth 35% of max HP that never expires', () => {
    const w = heartWorld();
    const start = w.floor.rooms[w.floor.startRoom];
    const heals = w.pickups.filter((p) => p.kind === 'heal');
    expect(heals).toHaveLength(1);
    const h = heals[0];
    expect(h.amount).toBeCloseTo(w.player.maxHp * HEART.healFraction, 6);
    expect(w.map.roomOf[idxOf(w, Math.floor(h.x), Math.floor(h.y))]).toBe(start.index);
    expect(w.map.walkableAt(h.x, h.y)).toBe(true);
    step(w, 60 * 60);
    expect(w.pickups).toContain(h);
  });
});

describe('The Hollow Sovereign: the Mantle guards the Crown', () => {
  it('a closed Crown takes nothing and emits immune', () => {
    const { w, crown, mantle } = arena();
    const ev = record(w, ['immune']);
    expect(crownGuarded(w, crown)).toBe(true);
    expect(applyDamage(w, crown, packet(500))).toBe(0);
    expect(crown.hp).toBe(crown.maxHp);
    expect(ev.immune).toHaveLength(1);
    expect(mantleOpen(mantle)).toBe(false);
  });

  it('a Mantle at 0 HP falls open for 5 s: the Crown then takes damage with its core exposed, and the Mantle re-knits at full guard', () => {
    const { w, crown, mantle } = arena();
    const ev = record(w, ['mantle', 'bossCore']);
    applyDamage(w, mantle, packet(1e9));
    expect(mantle.alive).toBe(true);
    expect(mantle.ai!.state).toBe('dormant');
    expect(ev.mantle).toContainEqual(expect.objectContaining({ actorId: mantle.id, open: true }));
    expect(crownGuarded(w, crown)).toBe(false);
    expect(crown.coreExposed).toBeGreaterThan(0);
    // The open Mantle itself is inert and immune.
    expect(applyDamage(w, mantle, packet(100))).toBe(0);
    // The exposed core adds 60%.
    const dealt = applyDamage(w, crown, packet(100));
    expect(dealt).toBeCloseTo(160, 6);
    simFor(w, S.openTime + 0.1);
    expect(mantle.ai!.state).not.toBe('dormant');
    expect(mantle.hp).toBe(mantle.maxHp);
    expect(ev.mantle).toContainEqual(expect.objectContaining({ actorId: mantle.id, open: false }));
    expect(crownGuarded(w, crown)).toBe(true);
    expect(applyDamage(w, crown, packet(100))).toBe(0);
  });

  it('damage to the Mantle never changes a phase', () => {
    const { w, crown, mantle } = arena();
    for (let i = 0; i < 5; i++) {
      applyDamage(w, mantle, packet(1e9));
      simFor(w, S.openTime + 0.2);
    }
    expect(crown.phase).toBe(1);
    expect(mantle.phase).toBe(1);
    expect(mantle.alive).toBe(true);
  });

  it("the Mantle Sweep's recovery also opens it", () => {
    const { w, crown, mantle } = arena();
    mantle.x = w.player.x + 1.5;
    mantle.y = w.player.y;
    windUp(w, mantle, 'atk.mantle_sweep');
    while (mantle.ai!.state === 'windup' || mantle.ai!.state === 'active') step(w, 1);
    expect(mantle.ai!.state).toBe('recover');
    expect(mantleOpen(mantle)).toBe(true);
    expect(crownGuarded(w, crown)).toBe(false);
    expect(applyDamage(w, crown, packet(100))).toBeGreaterThan(0);
  });

  it('the boss bar follows the Crown only', () => {
    const { w, crown, mantle } = arena();
    applyDamage(w, mantle, packet(300));
    expect(bossBarHp(w, crown)).toEqual({ hp: crown.hp, maxHp: crown.maxHp });
  });
});

describe('The Hollow Sovereign: phases', () => {
  it('three phases are always seen (clamped on the Crown); phase 2 lowers the throne over the center and phase 3 starts the hand', () => {
    const { w, room, crown, mantle } = arena();
    const ev = record(w, ['throne', 'bossPhase']);
    openMantle(w, mantle);
    applyDamage(w, crown, packet(1e9));
    expect(crown.alive).toBe(true);
    step(w, 1);
    expect(crown.phase).toBe(2);
    expect(mantle.phase).toBe(2);
    expect(w.heart.ownerId).toBe(crown.id);
    expect([w.heart.x, w.heart.y]).toEqual([room.cx + 0.5, room.cy + 0.5]);
    expect(ev.throne).toContainEqual({ x: room.cx + 0.5, y: room.cy + 0.5, lowered: true });
    openMantle(w, mantle);
    applyDamage(w, crown, packet(1e9));
    expect(crown.alive).toBe(true);
    step(w, 1);
    expect(crown.phase).toBe(3);
    expect(w.heart.closeTimer).toBeGreaterThan(0);
    expect(w.heart.closeTimer).toBeLessThanOrEqual(S.close.first);
  });

  it('the Reel winds up a 7 m ring around the throne, then reels for 2.5 s', () => {
    const { w, room, crown } = arena();
    crown.phase = 2;
    w.heart.ownerId = crown.id;
    w.heart.x = room.cx + 0.5;
    w.heart.y = room.cy + 0.5;
    const ev = record(w, ['telegraph', 'reel']);
    windUp(w, crown, 'atk.reel');
    expect(ev.telegraph).toContainEqual(expect.objectContaining({ kind: 'ring', x: w.heart.x, y: w.heart.y, radius: S.throne.reelRadius }));
    while (crown.ai!.state === 'windup') step(w, 1);
    expect(w.heart.reel).toBeGreaterThan(2.4);
    expect(ev.reel).toHaveLength(1);
    simFor(w, 2.6);
    expect(w.heart.reel).toBe(0);
  });

  it('the reel pulls a player projectile inside 7 m into the throne, leaves one outside 7 m and hostile ones alone', () => {
    const { w, room, crown, mantle } = arena();
    w.heart.ownerId = crown.id;
    w.heart.x = room.cx + 0.5;
    w.heart.y = room.cy + 0.5;
    // Both halves stand aside (and hold still) so no projectile meets a body on its way.
    for (const [a, x, y] of [[crown, room.x + 2.5, room.y + 2.5], [mantle, room.x + room.w - 3, room.y + 2.5]] as const) {
      a.x = x;
      a.y = y;
      a.ai!.state = 'stagger';
      a.ai!.timer = 99;
    }
    const ev = record(w, ['reelAbsorb']);
    startReel(w, 2.5);
    const inside = w.spawnProjectile({ team: TEAM_PLAYER, x: w.heart.x + 4, y: w.heart.y, vx: 0, vy: 3, life: 5, radius: 0.2, packet: packet(1) })!;
    const outside = w.spawnProjectile({ team: TEAM_PLAYER, x: w.heart.x - 8.5, y: w.heart.y - 4, vx: 0, vy: 2, life: 5, radius: 0.2, packet: packet(1) })!;
    const hostile = w.spawnProjectile({ team: TEAM_ENEMY, x: w.heart.x + 3, y: w.heart.y + 3, vx: 2, vy: 0, life: 5, radius: 0.2, packet: makePacket({ amount: 1, sourceTeam: TEAM_ENEMY, elements: [], flags: 0, critChance: 0, sourceX: 0, sourceY: 0 }) })!;
    const insideId = inside.id;
    // A slow bolt (3 m/s) 4 m out turns toward the throne and reaches it well inside the 2.5 s reel.
    simFor(w, 2.2);
    expect(inside.active && inside.id === insideId).toBe(false);
    expect(ev.reelAbsorb).toHaveLength(1);
    expect(outside.vx).toBe(0);
    expect(outside.vy).toBe(2);
    expect(hostile.vy).toBe(0);
  });
});

describe('The Hollow Sovereign: the hand closes the arena', () => {
  function closing() {
    const ctx = arena();
    const { w, room, crown } = ctx;
    crown.phase = 3;
    w.heart.ownerId = crown.id;
    w.heart.x = room.cx + 0.5;
    w.heart.y = room.cy + 0.5;
    w.heart.closeTimer = S.close.first;
    return ctx;
  }

  const ringTiles = (w: World, room: Room, ring: number) => {
    const out: number[] = [];
    for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) {
      if (Math.min(x - room.x, room.x + room.w - 1 - x, y - room.y, room.y + room.h - 1 - y) === ring) out.push(idxOf(w, x, y));
    }
    return out;
  };

  it('warns the outer ring, moves a player standing on it inside, then raises a full ring of thread walls', () => {
    const { w, room } = closing();
    const ev = record(w, ['handClose', 'arenaWarning', 'shoved']);
    w.player.x = room.x + 0.5;
    w.player.y = room.cy + 0.5;
    simFor(w, S.close.first + 0.05);
    expect(ev.handClose).toContainEqual(expect.objectContaining({ ring: 0, landed: false }));
    const warned = (ev.arenaWarning[0] as { tiles: number[] }).tiles;
    expect([...warned].sort((a, b) => a - b)).toEqual(ringTiles(w, room, 0).sort((a, b) => a - b));
    expect(w.map.tiles[idxOf(w, room.x, room.cy)]).toBe(Tile.Floor);
    simFor(w, S.close.warn);
    expect(ev.handClose).toContainEqual(expect.objectContaining({ ring: 0, landed: true }));
    expect(ev.shoved).toContainEqual(expect.objectContaining({ actorId: w.player.id }));
    expect(w.player.x - w.player.radius).toBeGreaterThanOrEqual(room.x + 1 - 1e-6);
    for (const i of ringTiles(w, room, 0)) expect(w.map.tiles[i]).toBe(Tile.Wax);
    expect(w.map.walkableAt(w.player.x, w.player.y)).toBe(true);
  });

  it('stops after 5 rings, leaves a reachable 12×12 center and keeps the flying Crown inside it', () => {
    const { w, room, crown } = closing();
    const ev = record(w, ['handClose']);
    simFor(w, S.close.first + S.close.warn + S.close.interval * 4 + 0.2);
    simFor(w, S.close.interval * 3);
    expect(w.heart.closes).toBe(S.close.max);
    expect(ev.handClose.filter((e) => (e as { landed: boolean }).landed)).toHaveLength(5);
    for (let ring = 0; ring < 5; ring++) for (const i of ringTiles(w, room, ring)) expect(w.map.tiles[i]).toBe(Tile.Wax);
    // The open center is 12 × 12 plain floor, and the player stands in it.
    let open = 0;
    for (let y = room.y + 5; y < room.y + room.h - 5; y++) for (let x = room.x + 5; x < room.x + room.w - 5; x++) if (w.map.get(x, y) === Tile.Floor) open++;
    expect(open).toBe(144);
    const px = Math.floor(w.player.x);
    const py = Math.floor(w.player.y);
    expect(px).toBeGreaterThanOrEqual(room.x + 5);
    expect(px).toBeLessThan(room.x + room.w - 5);
    expect(py).toBeGreaterThanOrEqual(room.y + 5);
    expect(py).toBeLessThan(room.y + room.h - 5);
    // The Crown would rather keep 6–10 m away, but it never leaves the open arena.
    for (let i = 0; i < 300; i++) {
      step(w, 1);
      expect(crown.x - crown.radius).toBeGreaterThanOrEqual(room.x + 5 - 1e-6);
      expect(crown.x + crown.radius).toBeLessThanOrEqual(room.x + room.w - 5 + 1e-6);
      expect(crown.y - crown.radius).toBeGreaterThanOrEqual(room.y + 5 - 1e-6);
      expect(crown.y + crown.radius).toBeLessThanOrEqual(room.y + room.h - 5 + 1e-6);
    }
  });
});

describe('The Hollow Sovereign: death', () => {
  it("the Crown's death kills the Mantle, lowers every wall, lifts the throne and records the Sovereign (Ilunë unlocks)", () => {
    const w = heartWorld();
    w.stats.maxHp = 1e6;
    w.player.maxHp = 1e6;
    w.player.hp = 1e6;
    w.player.invuln = 1e9;
    const room = w.floor.rooms[w.floor.bossRoom];
    // Walk in through the real director so the boss room seals and spawns its pair.
    w.player.x = room.cx + 0.5;
    w.player.y = room.cy + 0.5;
    simFor(w, 3);
    const crown = w.actors.find((a) => a.alive && a.def?.id === 'enemy.sovereign')!;
    const mantle = w.actors.find((a) => a.alive && a.def?.id === 'enemy.sovereign_mantle')!;
    expect(crown && mantle).toBeTruthy();
    simFor(w, 1.5);
    crown.phase = 3;
    w.heart.ownerId = crown.id;
    w.heart.x = room.cx + 0.5;
    w.heart.y = room.cy + 0.5;
    w.heart.closeTimer = 0.01;
    simFor(w, S.close.warn + 0.2);
    const walls = [...w.heart.walls];
    expect(walls.length).toBeGreaterThan(40);
    const ev = record(w, ['throne', 'kill']);
    openMantle(w, mantle);
    applyDamage(w, crown, packet(1e9));
    step(w, 2);
    expect(crown.alive).toBe(false);
    expect(mantle.alive).toBe(false);
    for (const i of walls) expect(w.map.tiles[i]).toBe(Tile.Floor);
    expect(w.heart.ownerId).toBe(0);
    expect(w.heart.walls).toHaveLength(0);
    expect(ev.throne).toContainEqual(expect.objectContaining({ lowered: false }));
    expect(w.run.bossesDefeated).toContain('enemy.sovereign');
    expect(w.run.isLastFloor).toBe(true);
    const out = applyRun(defaultProfile(), { run: w.run, victory: true, secretsFound: 0, flawlessRooms: 0, shrinesAccepted: 0, maxGold: 0, loomFilled: false });
    expect(out.newCharacters).toContain('char.ilune');
  });
});

describe('The full run: six floors', () => {
  it('god-mode autopilot clears the five biomes, then wins the run against the Hollow Sovereign', () => {
    const run = new RunState(8919, 'char.kaizz', [], []);
    let w = worldForRun(run);
    let seconds = 0;
    let victory = false;
    for (let floor = 0; floor < 6; floor++) {
      const ev = record(w, ['victory']);
      const bot = new Autopilot(w, { godMode: true });
      let t = 0;
      for (; t < 600 * 60 && !w.floorComplete && !w.victory && !w.gameOver; t++) {
        w.update(DT, bot.next(DT));
        for (const a of w.actors) if (a.alive && !Number.isFinite(a.x + a.y + a.hp)) throw new Error(`non-finite ${a.def?.id}`);
      }
      seconds += t / 60;
      if (floor < 5) {
        expect(w.floorComplete, `floor ${floor + 1}`).toBe(true);
        w = nextFloorWorld(w)!;
      } else victory = w.victory || ev.victory.length > 0;
    }
    expect(w.biome.id).toBe('biome.prison_heart');
    expect(victory).toBe(true);
    expect(run.bossesDefeated).toEqual(['enemy.warden', 'enemy.morvane', 'enemy.hemora', 'enemy.archivist', 'enemy.unraveler', 'enemy.sovereign']);
    expect(seconds).toBeLessThan(1800);
  });
});
