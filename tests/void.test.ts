import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { BOSS_RULES, ENEMY_RULES, FEEL, FLOORS } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { CHARACTERS } from '../src/data/characters';
import { type ElementId } from '../src/data/elements';
import { getEnemy } from '../src/data/enemies';
import { activeRunPlan } from '../src/data/runPlan';
import { Autopilot } from '../src/dev/autopilot';
import { addBubble, closeRifts, inBubble, openRift } from '../src/sim/arena';
import { cycleSeverMark, severAvailable, severMarking } from '../src/sim/bossRules';
import { setCooldown } from '../src/sim/enemyAI';
import { ruleState } from '../src/sim/enemyRules';
import { nextFloorWorld, worldForRun } from '../src/sim/floorFlow';
import { RunState } from '../src/sim/run';
import { DMG_DOT, DMG_LINKED, TEAM_PLAYER, type Actor } from '../src/sim/types';
import { World } from '../src/sim/world';
import { generateFloor, type Room } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { DT, record, step } from './helpers';

const voidBiome = BIOMES.find((b) => b.id === 'biome.void_dimension')!;
const VOID_ONLY = [{ biomeId: voidBiome.id, kind: 'floor' as const }];
const packet = (amount: number, elements: ElementId[] = [], flags = 0, x = 0, y = 0) =>
  makePacket({ amount, sourceTeam: TEAM_PLAYER, elements, flags, critChance: 0, sourceX: x, sourceY: y });

function voidWorld(seed = 2026, character = 'char.kaizz'): World {
  return new World(generateFloor(seed, voidBiome), new RunState(seed, character, [], [], 0, VOID_ONLY));
}

function sturdy(w: World): void {
  w.stats.maxHp = 1e6;
  w.player.maxHp = 1e6;
  w.player.hp = 1e6;
}

function placeEnemy(w: World, id: string, x: number, y: number, room: number): Actor {
  const a = w.spawnEnemy(id, x, y, { room });
  a.ai!.state = 'chase';
  a.ai!.timer = 0;
  return a;
}

/** The Void boss room with the player at its center, marked cleared so the director spawns no Unraveler of its own. */
function arena(seed = 2026) {
  const w = voidWorld(seed);
  sturdy(w);
  const room = w.floor.rooms[w.floor.bossRoom];
  w.rooms.state[room.index].phase = 'cleared';
  clearPatch(w, room, 6);
  w.player.x = room.cx + 0.5;
  w.player.y = room.cy + 0.5;
  return { w, room };
}

/** Clears a square patch around the room center to plain floor (removes generated obstacles and hazards). */
function clearPatch(w: World, room: Room, half: number): void {
  for (let y = room.cy - half; y <= room.cy + half; y++) for (let x = room.cx - half; x <= room.cx + half; x++) w.map.set(x, y, Tile.Floor);
  w.flow.invalidate();
}

/** Steps until `seconds` of sim time have passed (hit stop pauses `world.time` while ticks still run). */
function simFor(w: World, seconds: number): void {
  const end = w.time + seconds;
  while (w.time < end - 1e-9) step(w, 1);
}

/** Leaves only `attackId` ready on `a`, then steps until it winds that attack up. */
function windUp(w: World, a: Actor, attackId: string, maxSeconds = 8): void {
  for (const atk of a.def!.attacks) if (atk.id !== attackId) setCooldown(w, a.ai!, atk.id, 1e6);
  const end = w.time + maxSeconds;
  while (!(a.ai!.state === 'windup' && a.ai!.attack?.id === attackId) && w.time < end) step(w, 1);
  expect(a.ai!.state, `${a.def!.id} winds up ${attackId}`).toBe('windup');
  expect(a.ai!.attack?.id).toBe(attackId);
}

const idx = (w: World, x: number, y: number) => y * w.map.width + x;
const doorDist = (room: Room, x: number, y: number) => Math.min(...room.doors.flatMap((d) => d.tiles.map((t) => Math.hypot(t.x - x, t.y - y))));

describe('Void Dimension: data', () => {
  it('is implemented, ends in the Unraveler, and is the fifth floor of a normal run', () => {
    expect(voidBiome.implemented).toBe(true);
    expect(voidBiome.bossId).toBe('enemy.unraveler');
    expect(voidBiome.hazard).toEqual({ name: 'Null Rift', dps: 15, slow: 0.1 });
    for (const e of voidBiome.encounters) expect(getEnemy(e.enemyId).archetype).not.toBe('boss');
    // The Void is the fifth floor; since C7b the Prison's Heart follows it as the sixth.
    expect(activeRunPlan().map((f) => f.biomeId)[4]).toBe('biome.void_dimension');
  });

  it('every damaging void attack is telegraphed (0.35 s; 0.5 s for area and boss hits)', () => {
    for (const id of ['enemy.inverse_shard', 'enemy.light_devourer', 'enemy.unthreaded_weaver', 'enemy.broken_hourglass', 'enemy.unraveler']) {
      const def = getEnemy(id);
      for (const atk of def.attacks) {
        if (atk.damage <= 0) continue;
        const min = def.archetype === 'boss' || atk.kind === 'implode' || atk.kind === 'slam' ? 0.5 : 0.35;
        expect(atk.telegraph, `${id} ${atk.id}`).toBeGreaterThanOrEqual(min);
      }
    }
  });

  it('the implode pull is slower than every hero walking, even on the Null Rift inside a time bubble', () => {
    for (const c of CHARACTERS) {
      const worst = c.stats.moveSpeed * (1 - voidBiome.hazard.slow) * ENEMY_RULES.bubble.moveMul;
      expect(ENEMY_RULES.implode.pullSpeed, c.id).toBeLessThan(worst);
    }
  });
});

describe('The chasm (Tile.Rift)', () => {
  it('blocks walking, lets flyers, projectiles and line of sight over it, and only the dash crosses it', () => {
    const { w } = arena();
    const m = w.map;
    expect(m.isWalkableTile(Tile.Rift)).toBe(false);
    expect(m.isFlyableTile(Tile.Rift)).toBe(true);
    expect(m.isSolidTile(Tile.Rift)).toBe(false);
    expect(m.dashablePredicate(Tile.Rift)).toBe(true);
  });

  it('opens only where no actor stands; an occupied tile opens once it is clear; it closes after its life', () => {
    const { w } = arena();
    const ev = record(w, ['rift']);
    const px = Math.floor(w.player.x);
    const py = Math.floor(w.player.y);
    const under = idx(w, px, py);
    const free = idx(w, px + 3, py);
    openRift(w, [under, free], 2);
    expect(w.map.tiles[free]).toBe(Tile.Rift);
    expect(w.map.tiles[under]).toBe(Tile.Floor);
    expect(w.riftPending.map((p) => p.idx)).toEqual([under]);
    // The player steps off: the pending tile opens on the next tick.
    w.player.x += 0;
    w.player.y -= 2;
    step(w, 1);
    expect(w.map.tiles[under]).toBe(Tile.Rift);
    expect(ev.rift.length).toBe(2);
    simFor(w, 2.1);
    expect(w.map.tiles[free]).toBe(Tile.Floor);
    expect(w.map.tiles[under]).toBe(Tile.Floor);
    expect(w.riftTiles).toHaveLength(0);
  });

  it('walking into it stops at its edge', () => {
    const { w } = arena();
    const px = Math.floor(w.player.x);
    const py = Math.floor(w.player.y);
    const tiles: number[] = [];
    for (let y = py - 3; y <= py + 3; y++) tiles.push(idx(w, px + 2, y));
    openRift(w, tiles, 30);
    for (let t = 0; t < 120; t++) step(w, 1, { moveX: 1, moveY: 0 });
    expect(w.map.walkableAt(w.player.x, w.player.y)).toBe(true);
    expect(w.player.x + w.player.radius).toBeLessThanOrEqual(px + 2 + 1e-6);
  });

  function dashOver(width: number) {
    const { w } = arena();
    const px = Math.floor(w.player.x);
    const py = Math.floor(w.player.y);
    w.player.x = px - 3 + 0.5;
    const tiles: number[] = [];
    for (let x = px - 2; x < px - 2 + width; x++) for (let y = py - 2; y <= py + 2; y++) tiles.push(idx(w, x, y));
    openRift(w, tiles, 30);
    const startX = w.player.x;
    step(w, 1, { moveX: 1, moveY: 0, dashPressed: true });
    simFor(w, FEEL.dashDuration + 0.1);
    return { w, startX, edge: px - 2 + width };
  }

  it('a dash crosses a 2-tile chasm and lands on the far side', () => {
    const { w, edge } = dashOver(2);
    expect(w.map.walkableAt(w.player.x, w.player.y)).toBe(true);
    expect(w.player.x).toBeGreaterThan(edge);
  });

  it('a dash ending over the chasm carries on to ground within 3 m', () => {
    // The dash covers 5.2 m from x0 - 3; a 7-tile chasm ends 1.3 m past the dash end.
    const { w, edge } = dashOver(7);
    expect(w.map.walkableAt(w.player.x, w.player.y)).toBe(true);
    expect(w.player.x).toBeGreaterThanOrEqual(edge);
  });

  it('with no ground within 3 m the dash lands back where it started', () => {
    const { w, startX } = dashOver(11);
    // The dash starts on the tick it is pressed (after that tick's first step of walking).
    expect(w.ps.dashStartX - startX).toBeLessThan(0.2);
    expect(w.player.x).toBeCloseTo(w.ps.dashStartX, 5);
    expect(w.map.walkableAt(w.player.x, w.player.y)).toBe(true);
  });
});

describe('Inverse Shard: implode', () => {
  function shard() {
    const { w, room } = arena();
    const a = placeEnemy(w, 'enemy.inverse_shard', room.cx + 3.5, room.cy + 0.5, room.index);
    a.hp = a.maxHp = 1e5;
    a.poise = 1e9;
    return { w, a };
  }

  it('draws a player inside 5 m toward itself during the windup', () => {
    const { w, a } = shard();
    windUp(w, a, 'atk.implode');
    w.player.x = a.x - 4.5;
    w.player.y = a.y;
    const before = Math.hypot(w.player.x - a.x, w.player.y - a.y);
    simFor(w, 0.3);
    expect(Math.hypot(w.player.x - a.x, w.player.y - a.y)).toBeLessThan(before - 0.5);
  });

  it('does not pull a player outside 5 m, or one who is dashing', () => {
    const { w, a } = shard();
    windUp(w, a, 'atk.implode');
    w.player.x = a.x - 5.6;
    w.player.y = a.y;
    const x0 = w.player.x;
    simFor(w, 0.3);
    expect(w.player.x).toBeCloseTo(x0, 5);
    const { w: w2, a: a2 } = shard();
    windUp(w2, a2, 'atk.implode');
    w2.player.x = a2.x - 3;
    w2.player.y = a2.y;
    w2.ps.dashTime = 1;
    w2.ps.dashDirX = 0;
    w2.ps.dashDirY = 0;
    const dx0 = w2.player.x;
    step(w2, 6);
    expect(w2.player.x).toBeCloseTo(dx0, 5);
  });

  it('bursts for its damage inside 2.4 m and misses outside', () => {
    const atk = getEnemy('enemy.inverse_shard').attacks[0];
    const run = (dist: number) => {
      const { w, a } = shard();
      windUp(w, a, 'atk.implode');
      const hp = w.player.hp;
      // Hold the player in place against the pull: re-park every tick until the burst.
      while (a.ai!.state === 'windup') {
        w.player.x = a.x - dist;
        w.player.y = a.y;
        w.player.invuln = 0;
        step(w, 1);
      }
      step(w, 2);
      return hp - w.player.hp;
    };
    expect(run(2.0)).toBeCloseTo(atk.damage * (1 + FLOORS.damagePerFloor * FLOORS.traversalTier), 0);
    expect(run(3.4)).toBe(0);
  });
});

describe('Light Devourer: swallowing light', () => {
  function devourer() {
    const { w, room } = arena();
    const a = placeEnemy(w, 'enemy.light_devourer', room.cx + 4.5, room.cy + 0.5, room.index);
    a.hp = a.maxHp = 1e5;
    a.poise = 1e9;
    return { w, a };
  }
  /** Keeps the devourer from attacking (a volley would spend its charges mid-test). */
  const hold = (w: World, a: Actor) => { for (const atk of a.def!.attacks) setCooldown(w, a.ai!, atk.id, 1e6); };
  const bolt = (w: World, a: Actor, el: ElementId) =>
    w.spawnProjectile({ team: TEAM_PLAYER, x: a.x - 3, y: a.y, vx: 12, vy: 0, life: 2, radius: 0.2, packet: packet(20, [el], 0, a.x - 3, a.y) })!;

  it('an Arcane bolt is swallowed without damage and adds a charge; a Fire bolt damages it', () => {
    const { w, a } = devourer();
    hold(w, a);
    const ev = record(w, ['swallow']);
    const hp = a.hp;
    const p = bolt(w, a, 'arcane');
    step(w, 30);
    expect(p.active).toBe(false);
    expect(a.hp).toBe(hp);
    expect(ruleState(a).charges).toBe(1);
    expect(ev.swallow).toHaveLength(1);
    bolt(w, a, 'fire');
    step(w, 30);
    expect(a.hp).toBeLessThan(hp);
    expect(ruleState(a).charges).toBe(1);
  });

  it('an Arcane explosion still hurts it, and charges stop at 5', () => {
    const { w, a } = devourer();
    hold(w, a);
    expect(applyDamage(w, a, packet(20, ['arcane']))).toBeGreaterThan(0);
    for (let i = 0; i < 8; i++) {
      bolt(w, a, 'light');
      step(w, 20);
    }
    expect(ruleState(a).charges).toBe(ENEMY_RULES.swallow.maxCharges);
  });

  it('its next volley spits 3 + charges orbs and resets the charges', () => {
    const { w, a } = devourer();
    ruleState(a).charges = 2;
    w.player.x = a.x - 6;
    w.player.y = a.y;
    const before = w.projectiles.filter((p) => p.active).length;
    windUp(w, a, 'atk.regurgitate');
    while (a.ai!.state === 'windup') step(w, 1);
    const spat = w.projectiles.filter((p) => p.active && p.team !== TEAM_PLAYER).length - before;
    expect(spat).toBe(3 + 2);
    expect(ruleState(a).charges).toBe(0);
  });
});

describe('Unthreaded Weaver: shared wounds', () => {
  function threaded() {
    const { w, room } = arena();
    const weaver = placeEnemy(w, 'enemy.unthreaded_weaver', room.cx + 0.5, room.cy + 3.5, room.index);
    weaver.hp = weaver.maxHp = 1e5;
    const allies = [-2, 0, 2].map((dx) => {
      const o = placeEnemy(w, 'enemy.inverse_shard', room.cx + 0.5 + dx, room.cy + 5.5, room.index);
      o.hp = o.maxHp = 1e4;
      o.poise = 1e9;
      return o;
    });
    ruleState(weaver).linkPulse = 0;
    step(w, 1);
    return { w, weaver, allies };
  }

  it('threads up to 3 allies, never itself or a boss', () => {
    const { w, weaver, allies } = threaded();
    for (const o of allies) expect(o.rule?.linkOwner).toBe(weaver.id);
    expect(weaver.rule?.linkOwner ?? 0).toBe(0);
    const boss = placeEnemy(w, 'enemy.unraveler', weaver.x + 1, weaver.y, weaver.roomIndex);
    ruleState(weaver).linkPulse = 0;
    step(w, 1);
    expect(boss.rule?.linkOwner ?? 0).toBe(0);
  });

  it('100 damage to one of three linked allies deals 50 to it and 25 to each of the others', () => {
    const { w, allies } = threaded();
    const hp = allies.map((o) => o.hp);
    expect(applyDamage(w, allies[0], packet(100))).toBeCloseTo(50, 5);
    expect(hp[0] - allies[0].hp).toBeCloseTo(50, 5);
    expect(hp[1] - allies[1].hp).toBeCloseTo(25, 5);
    expect(hp[2] - allies[2].hp).toBeCloseTo(25, 5);
  });

  it('an unlinked enemy takes the full hit, and shared damage is not shared again', () => {
    const { w } = threaded();
    const loner = placeEnemy(w, 'enemy.inverse_shard', w.player.x - 6, w.player.y - 4, w.floor.bossRoom);
    loner.hp = loner.maxHp = 1e4;
    expect(applyDamage(w, loner, packet(100))).toBeCloseTo(100, 5);
    const { w: w2, allies } = threaded();
    const hp = allies.map((o) => o.hp);
    applyDamage(w2, allies[1], packet(40, [], DMG_LINKED));
    expect(hp[1] - allies[1].hp).toBeCloseTo(40, 5);
    expect(allies[0].hp).toBe(hp[0]);
    expect(allies[2].hp).toBe(hp[2]);
  });

  it('a shared DoT tick keeps the DoT flag', () => {
    const { w, allies } = threaded();
    const ev = record(w, ['hit']);
    applyDamage(w, allies[0], packet(10, [], DMG_DOT));
    const hits = ev.hit as Array<{ targetId: number; dot: boolean }>;
    expect(hits.filter((h) => h.targetId !== allies[0].id).every((h) => h.dot)).toBe(true);
  });

  it('the links vanish on the tick the weaver dies, and break past 10 m', () => {
    const { w, weaver, allies } = threaded();
    allies[2].x = weaver.x + ENEMY_RULES.link.breakRange + 1;
    step(w, 1);
    expect(allies[2].rule!.linkOwner).toBe(0);
    applyDamage(w, weaver, packet(1e9));
    for (const o of allies) expect(o.rule!.linkOwner).toBe(0);
  });
});

describe('Broken Hourglass: time bubbles', () => {
  function hourglass() {
    const { w, room } = arena();
    const a = placeEnemy(w, 'enemy.broken_hourglass', room.cx + 5.5, room.cy + 0.5, room.index);
    a.hp = a.maxHp = 1e5;
    a.poise = 1e9;
    return { w, a };
  }

  it('forms a 3 m bubble at the player after its telegraph', () => {
    const { w, a } = hourglass();
    windUp(w, a, 'atk.time_bubble');
    while (a.ai!.state === 'windup') step(w, 1);
    step(w, 1);
    expect(w.bubbles).toHaveLength(1);
    expect(w.bubbles[0].radius).toBe(ENEMY_RULES.bubble.radius);
    expect(inBubble(w, w.player.x, w.player.y)).toBe(true);
  });

  it('inside a bubble the player walks at 55% and their projectiles fly at half speed', () => {
    const walk = (bubbled: boolean) => {
      const { w, a } = hourglass();
      a.ai!.state = 'stagger';
      a.ai!.timer = 99;
      if (bubbled) w.bubbles.push({ id: 999, sandId: 0, ownerId: a.id, x: w.player.x, y: w.player.y, radius: 30, life: 99 });
      // Reach full speed first, then measure 30 ticks of steady walking.
      for (let t = 0; t < 30; t++) step(w, 1, { moveX: 0, moveY: -1 });
      const y0 = w.player.y;
      for (let t = 0; t < 30; t++) step(w, 1, { moveX: 0, moveY: -1 });
      return y0 - w.player.y;
    };
    expect(walk(true) / walk(false)).toBeCloseTo(ENEMY_RULES.bubble.moveMul, 1);
    const fly = (bubbled: boolean) => {
      const { w, a } = hourglass();
      a.ai!.state = 'stagger';
      a.ai!.timer = 99;
      if (bubbled) w.bubbles.push({ id: 999, sandId: 0, ownerId: a.id, x: w.player.x, y: w.player.y, radius: 30, life: 99 });
      const p = w.spawnProjectile({ team: TEAM_PLAYER, x: w.player.x, y: w.player.y, vx: 0, vy: -6, life: 5, radius: 0.2, packet: packet(1) })!;
      const y0 = p.y;
      step(w, 20);
      return y0 - p.y;
    };
    expect(fly(true) / fly(false)).toBeCloseTo(ENEMY_RULES.bubble.projectileMul, 2);
  });

  it('keeps at most 2 bubbles, and they pop when it dies', () => {
    const { w, a } = hourglass();
    // The AI path is covered above; the cap itself is checked on three quick bubbles.
    for (let i = 0; i < 3; i++) addBubble(w, a, w.player.x + i, w.player.y, ENEMY_RULES.bubble.radius);
    expect(w.bubbles.filter((b) => b.ownerId === a.id)).toHaveLength(ENEMY_RULES.bubble.maxPerOwner);
    w.hitStopEnabled = false; // the pause of a kill is not what is timed here
    applyDamage(w, a, packet(1e9));
    step(w, 2);
    expect(w.bubbles).toHaveLength(0);
  });
});

describe('The Unraveler', () => {
  function boss(opts: { hp?: number } = {}) {
    const { w, room } = arena();
    const b = placeEnemy(w, 'enemy.unraveler', room.cx + 0.5, room.cy - 3.5, room.index);
    if (opts.hp) b.hp = opts.hp;
    return { w, room, b };
  }

  it('three phases are always seen: a huge hit is clamped at each threshold', () => {
    const { w, b } = boss();
    applyDamage(w, b, packet(1e9));
    expect(b.alive).toBe(true);
    step(w, 120);
    expect(b.phase).toBe(2);
    applyDamage(w, b, packet(1e9));
    expect(b.alive).toBe(true);
    step(w, 120);
    expect(b.phase).toBe(3);
  });

  it('a cut damages a player on its line, and leaves a chasm along it that closes after 6 s', () => {
    const { w, room, b } = boss();
    const atk = getEnemy('enemy.unraveler').attacks.find((x) => x.id === 'atk.unravel_cut')!;
    windUp(w, b, 'atk.unravel_cut');
    const hp = w.player.hp;
    while (b.ai!.state === 'windup') { w.player.invuln = 0; step(w, 1); }
    step(w, 2);
    expect(hp - w.player.hp).toBeCloseTo(atk.damage * w.run.floorDamageMul(), 0);
    expect(w.riftTiles.length + w.riftPending.length).toBeGreaterThan(3);
    for (const r of w.riftTiles) {
      expect(w.map.roomOf[r.idx]).toBe(room.index);
      expect(doorDist(room, r.idx % w.map.width, (r.idx / w.map.width) | 0)).toBeGreaterThan(BOSS_RULES.unraveler.cutDoorClearance - 1e-6);
    }
    // The player is never under the chasm.
    expect(w.map.walkableAt(w.player.x, w.player.y)).toBe(true);
    b.ai!.state = 'stagger';
    b.ai!.timer = 99;
    for (const atk2 of b.def!.attacks) setCooldown(w, b.ai!, atk2.id, 1e6);
    w.player.x = room.cx + 4.5;
    simFor(w, atk.riftLife! + 0.2);
    expect(w.riftTiles).toHaveLength(0);
  });

  it('a cut misses a player off its line', () => {
    const { w, b } = boss();
    windUp(w, b, 'atk.unravel_cut');
    w.player.x += 3;
    const hp = w.player.hp;
    while (b.ai!.state === 'windup') { w.player.invuln = 0; step(w, 1); }
    step(w, 2);
    expect(w.player.hp).toBe(hp);
  });

  it('phase 2 opens the 2-wide cross after its warning and keeps 3 tiles clear of the doors; it stays until death', () => {
    const { w, room, b } = boss();
    const before = w.map.tiles.slice();
    w.player.x = room.cx + 4.5;
    w.player.y = room.cy + 4.5;
    applyDamage(w, b, packet(1e9));
    step(w, 1);
    expect(b.phase).toBe(2);
    expect(w.riftTiles).toHaveLength(0);
    simFor(w, BOSS_RULES.unraveler.cross.warn + 0.1);
    const open = w.riftTiles.map((r) => r.idx);
    expect(open.length).toBeGreaterThan(10);
    for (const i of open) {
      const x = i % w.map.width;
      const y = (i / w.map.width) | 0;
      const onCross = (x - room.cx >= -1 && x - room.cx <= 0) || (y - room.cy >= -1 && y - room.cy <= 0);
      if (onCross) expect(doorDist(room, x, y)).toBeGreaterThan(BOSS_RULES.unraveler.cross.doorClearance - 1e-6);
    }
    expect(w.map.tiles[idx(w, room.cx, room.cy)] === Tile.Rift || w.riftPending.some((p) => p.idx === idx(w, room.cx, room.cy))).toBe(true);
    simFor(w, 20);
    expect(w.map.tiles[idx(w, room.cx + 3, room.cy)]).toBe(Tile.Rift);
    applyDamage(w, b, packet(1e9));
    applyDamage(w, b, packet(1e9));
    step(w, 120);
    applyDamage(w, b, packet(1e9));
    step(w, 2);
    expect(b.alive).toBe(false);
    expect(w.riftTiles).toHaveLength(0);
    // Only the chasms the room was built with are left.
    for (let i = 0; i < w.map.tiles.length; i++) expect(w.map.tiles[i] === Tile.Rift).toBe(before[i] === Tile.Rift);
  });

  function severReady() {
    const { w, room, b } = boss();
    w.run.loom = ['sigil.spark_bolt', 'sigil.rune_burst', 'sigil.heavy_orb', null, null, null];
    w.run.recompile();
    b.phase = 3;
    return { w, room, b };
  }

  it('the sever marks the last filled slot, Interact moves the mark, and the marked slot is cut for 10 s', () => {
    const { w, b } = severReady();
    const ev = record(w, ['sever']);
    windUp(w, b, 'atk.sever');
    expect(severMarking(w)).toBe(true);
    expect(w.sever.mark).toBe(2);
    step(w, 1, { interactPressed: true });
    expect(w.sever.mark).toBe(0);
    while (b.ai!.state === 'windup') step(w, 1);
    expect(w.run.severedSlot).toBe(0);
    expect(w.run.compiled.casts.some((c) => c.slots.includes(0))).toBe(false);
    expect(ev.sever).toContainEqual({ slot: 0, state: 'cut' });
    expect(severAvailable(w)).toBe(false);
    b.ai!.state = 'stagger';
    b.ai!.timer = 99;
    simFor(w, BOSS_RULES.unraveler.sever.duration + 0.1);
    expect(w.run.severedSlot).toBe(null);
    expect(ev.sever).toContainEqual({ slot: 0, state: 'restore' });
  });

  it('the cut slot is locked: its sigil cannot be moved out, swapped or replaced until it returns', () => {
    const { w, b } = severReady();
    windUp(w, b, 'atk.sever');
    while (b.ai!.state === 'windup') step(w, 1);
    expect(w.run.severedSlot).toBe(2);
    const run = w.run;
    const loomBefore = [...run.loom];
    run.bag.push('sigil.spark_bolt');
    const bagBefore = [...run.bag];
    run.removeFromSlot(2);
    run.swapSlots(2, 3);
    run.swapSlots(0, 2);
    run.placeInSlot(run.bag.length - 1, 2);
    expect(run.loom).toEqual(loomBefore);
    expect(run.bag).toEqual(bagBefore);
    expect(run.compiled.casts.some((c) => c.slots.includes(2))).toBe(false);
    // Other slots stay editable.
    run.swapSlots(0, 3);
    expect(run.loom[3]).toBe(loomBefore[0]);
    run.swapSlots(0, 3);
    b.ai!.state = 'stagger';
    b.ai!.timer = 99;
    simFor(w, BOSS_RULES.unraveler.sever.duration + 0.1);
    expect(run.slotLocked(2)).toBe(false);
    run.swapSlots(2, 3);
    expect(run.loom[3]).toBe(loomBefore[2]);
  });

  it('a Loom with fewer than 2 filled slots is never cut', () => {
    const { w, b } = severReady();
    w.run.loom = ['sigil.spark_bolt', null, null, null, null, null];
    w.run.recompile();
    expect(severAvailable(w)).toBe(false);
    for (const atk of b.def!.attacks) if (atk.id !== 'atk.sever') setCooldown(w, b.ai!, atk.id, 1e6);
    simFor(w, 6);
    expect(b.ai!.attack?.id).not.toBe('atk.sever');
    expect(w.run.severedSlot).toBe(null);
    // cycleSeverMark with no sever running does nothing harmful.
    cycleSeverMark(w);
    expect(w.run.severedSlot).toBe(null);
  });

  it('its death closes every chasm and restores a cut slot', () => {
    const { w, room, b } = severReady();
    windUp(w, b, 'atk.sever');
    while (b.ai!.state === 'windup') step(w, 1);
    expect(w.run.severedSlot).toBe(2);
    openRift(w, [idx(w, room.cx + 3, room.cy + 3)], 30);
    applyDamage(w, b, packet(1e9));
    step(w, 2);
    expect(b.alive).toBe(false);
    expect(w.run.severedSlot).toBe(null);
    expect(w.riftTiles).toHaveLength(0);
    closeRifts(w);
  });

  it('it flies, so the chasm never strands it', () => {
    expect(getEnemy('enemy.unraveler').flying).toBe(true);
  });
});

describe('Four floors lead into the Void', () => {
  it('god-mode autopilot clears all five floors and beats the Unraveler (its portal leads on to the Heart)', () => {
    const run = new RunState(8919, 'char.kaizz', [], []);
    let w = worldForRun(run);
    let seconds = 0;
    let victory = false;
    for (let floor = 0; floor < 5; floor++) {
      const ev = record(w, ['victory']);
      const bot = new Autopilot(w, { godMode: true });
      let t = 0;
      for (; t < 600 * 60 && !w.floorComplete && !w.victory && !w.gameOver; t++) {
        w.update(DT, bot.next(DT));
        for (const a of w.actors) if (a.alive && !Number.isFinite(a.x + a.y + a.hp)) throw new Error(`non-finite ${a.def?.id}`);
      }
      seconds += t / 60;
      victory ||= w.victory || ev.victory.length > 0;
      expect(w.floorComplete, `floor ${floor + 1}`).toBe(true);
      if (floor < 4) w = nextFloorWorld(w)!;
    }
    expect(w.biome.id).toBe('biome.void_dimension');
    expect(victory).toBe(false);
    expect(w.run.isLastFloor).toBe(false);
    expect(run.bossesDefeated).toEqual(['enemy.warden', 'enemy.morvane', 'enemy.hemora', 'enemy.archivist', 'enemy.unraveler']);
    expect(run.severedSlot).toBe(null);
    expect(seconds).toBeLessThan(1500);
  });
});
