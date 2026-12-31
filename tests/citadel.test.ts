import { describe, expect, it } from 'vitest';
import { applyDamage, hasStatus, makePacket } from '../src/combat/damage';
import { BOSS_RULES, ENEMY_RULES } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { getEnemy } from '../src/data/enemies';
import { activeRunPlan } from '../src/data/runPlan';
import { Autopilot } from '../src/dev/autopilot';
import { hostilePacket } from '../src/sim/arena';
import { ruleState, startLatch } from '../src/sim/enemyRules';
import { plantBanner } from '../src/sim/leavings';
import { nextFloorWorld, worldForRun } from '../src/sim/floorFlow';
import { RunState } from '../src/sim/run';
import { DMG_DOT, TEAM_ENEMY, TEAM_PLAYER, type Actor } from '../src/sim/types';
import { World } from '../src/sim/world';
import { generateFloor, type Room } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { DT, record, step } from './helpers';

const citadel = BIOMES.find((b) => b.id === 'biome.crimson_citadel')!;
const CITADEL_ONLY = [{ biomeId: citadel.id, kind: 'floor' as const }];
const hit = (amount: number, x = 0, y = 0, flags = 0) => makePacket({ amount, sourceTeam: TEAM_PLAYER, elements: [], flags, critChance: 0, sourceX: x, sourceY: y });
const ice = (amount = 1) => makePacket({ amount, sourceTeam: TEAM_PLAYER, elements: ['ice'], flags: 0, critChance: 0 });

function citadelWorld(seed = 2024): World {
  return new World(generateFloor(seed, citadel), new RunState(seed, 'char.kaizz', [], [], 0, CITADEL_ONLY));
}

/** A sturdy player: hits still land (so on-hit effects apply) but never end the test. */
function sturdy(w: World): void {
  w.stats.maxHp = 1e6;
  w.player.maxHp = 1e6;
  w.player.hp = 1e6;
}

/** Spawns an enemy at a room position, past its spawn portal. */
function placeEnemy(w: World, id: string, x: number, y: number, room: number): Actor {
  const a = w.spawnEnemy(id, x, y, { room });
  a.ai!.state = 'chase';
  a.ai!.timer = 0;
  return a;
}

/** The boss room (22×22, mostly open) of a Citadel floor, with the player parked at its center. */
function arena(seed = 2024) {
  const w = citadelWorld(seed);
  sturdy(w);
  const room = w.floor.rooms[w.floor.bossRoom];
  w.player.x = room.cx + 0.5;
  w.player.y = room.cy + 0.5;
  return { w, room };
}

const cheb = (room: Room, x: number, y: number) => Math.max(Math.abs(x - room.cx), Math.abs(y - room.cy));
const doorDist = (room: Room, x: number, y: number) => Math.min(...room.doors.flatMap((d) => d.tiles.map((t) => Math.hypot(t.x - x, t.y - y))));

describe('Crimson Citadel: data', () => {
  it('is implemented, ends in Lady Hemora, and is the third floor of a normal run', () => {
    expect(citadel.implemented).toBe(true);
    expect(citadel.bossId).toBe('enemy.hemora');
    expect(citadel.hazard).toEqual({ name: 'Bloodfont', dps: 10, slow: 0.15 });
    for (const e of citadel.encounters) expect(getEnemy(e.enemyId).archetype).not.toBe('boss');
    expect(activeRunPlan().map((f) => f.biomeId).slice(0, 3)).toEqual(['biome.forgotten_forest', 'biome.abyssal_catacombs', 'biome.crimson_citadel']);
  });

  it('every damaging citadel attack is telegraphed (0.35 s; 0.5 s for area and boss hits; lunges ≥ 0.6 s even in phase 3)', () => {
    const ids = ['enemy.standard_bearer', 'enemy.shieldbearer', 'enemy.executioner', 'enemy.gargoyle', 'enemy.blood_hound', 'enemy.hemora'];
    for (const id of ids) {
      const def = getEnemy(id);
      for (const atk of def.attacks) {
        if (atk.damage <= 0) continue;
        const min = def.archetype === 'boss' || atk.kind === 'rootSlam' || atk.kind === 'charge' ? 0.5 : 0.35;
        expect(atk.telegraph, `${id} ${atk.id}`).toBeGreaterThanOrEqual(min);
      }
    }
    const lunge = getEnemy('enemy.hemora').attacks.find((a) => a.id === 'atk.crimson_lunge')!;
    expect(lunge.telegraph * 0.85).toBeGreaterThanOrEqual(0.6);
  });
});

describe('Standard-Bearer: rally', () => {
  it('its planted banner rallies allies within 5 m (+25% damage, +15% speed), never itself, not at 6 m, and ends within 0.3 s of its death', () => {
    const { w, room } = arena();
    w.player.invuln = 1e9;
    const x = room.x + 3.5;
    const y = room.y + 10.5;
    const bearer = placeEnemy(w, 'enemy.standard_bearer', x, y, room.index);
    const near = placeEnemy(w, 'enemy.shieldbearer', x + 3, y, room.index);
    const far = placeEnemy(w, 'enemy.shieldbearer', x + 6.2, y, room.index);
    // The rule changed (INIMIGOS_COMUNS.md §3): the banner on the floor rallies, not the one who carries it.
    step(w, 1);
    expect(near.rally).toBe(0);
    ruleState(bearer);
    bearer.ai!.dirX = bearer.ai!.dirY = 0;
    plantBanner(w, bearer);
    step(w, 1);
    expect(near.rally).toBeGreaterThan(0);
    expect(bearer.rally).toBe(0);
    expect(far.rally).toBe(0);
    const base = hostilePacket(far, { id: 'atk.test', damage: 10 }).amount;
    expect(hostilePacket(near, { id: 'atk.test', damage: 10 }).amount).toBeCloseTo(base * ENEMY_RULES.rally.damageMul, 6);
    w.hitStopEnabled = false; // the pause of a kill is not what is timed here
    applyDamage(w, bearer, hit(1e6, bearer.x, bearer.y));
    expect(bearer.alive).toBe(false);
    step(w, Math.ceil(ENEMY_RULES.rally.linger / DT) + 1);
    expect(near.rally).toBeLessThanOrEqual(0);
    expect(hostilePacket(near, { id: 'atk.test', damage: 10 }).amount).toBeCloseTo(base, 6);
  });
});

describe('Bolt Shieldbearer: frontal guard', () => {
  function shield() {
    const { w, room } = arena();
    w.player.invuln = 1e9;
    const a = placeEnemy(w, 'enemy.shieldbearer', room.cx + 0.5, room.cy + 0.5, room.index);
    a.facing = 0; // facing +x
    return { w, a };
  }

  it('a hit from the front deals 0 and emits `guarded`; from behind it lands', () => {
    const { w, a } = shield();
    const ev = record(w, ['guarded']);
    const hp = a.hp;
    expect(applyDamage(w, a, hit(10, a.x + 3, a.y))).toBe(0);
    expect(a.hp).toBe(hp);
    expect(ev.guarded).toHaveLength(1);
    expect(applyDamage(w, a, hit(10, a.x - 3, a.y))).toBeGreaterThan(0);
    expect(a.hp).toBeLessThan(hp);
  });

  it('DoT ticks always land, and so does a hit while it reloads (crossbow recovery) or staggers', () => {
    const { w, a } = shield();
    expect(applyDamage(w, a, hit(2, a.x + 3, a.y, DMG_DOT))).toBeGreaterThan(0);
    a.ai!.state = 'recover';
    a.ai!.attack = getEnemy('enemy.shieldbearer').attacks.find((x) => x.id === 'atk.crossbow_bolt')!;
    a.ai!.timer = 1;
    expect(applyDamage(w, a, hit(5, a.x + 3, a.y))).toBeGreaterThan(0);
    a.ai!.state = 'stagger';
    expect(applyDamage(w, a, hit(5, a.x + 3, a.y))).toBeGreaterThan(0);
  });

  it('turns at no more than 1.6 rad/s and does not attack while the player is behind its shield', () => {
    const { w, a } = shield();
    w.player.x = a.x - 5;
    w.player.y = a.y;
    let prev = a.facing;
    let windups = 0;
    const turnRate = getEnemy('enemy.shieldbearer').guard!.turnRate;
    for (let t = 0; t < 60; t++) {
      step(w, 1);
      const d = Math.abs(Math.atan2(Math.sin(a.facing - prev), Math.cos(a.facing - prev)));
      expect(d).toBeLessThanOrEqual(turnRate * DT + 1e-9);
      prev = a.facing;
      if (a.ai!.state === 'windup') windups++;
    }
    // 1 s at 1.6 rad/s cannot bring a target 180° behind into the 120° front arc.
    expect(windups).toBe(0);
  });
});

describe('Gear Executioner: charge', () => {
  function charger(fromWest: boolean) {
    const { w, room } = arena();
    sturdy(w);
    // A row clear of the arena's corner blocks; from the center the east wall is in charge range.
    const y = room.cy + 3.5;
    const x = fromWest ? room.x + 1.5 : room.cx + 2.5;
    const a = placeEnemy(w, 'enemy.executioner', x, y, room.index);
    w.player.x = x + 6;
    w.player.y = y;
    return { w, a };
  }

  /** Distance from (x, y) to the first solid tile along +x. */
  function wallDistance(w: World, x: number, y: number): number {
    let d = 0;
    while (!w.map.solidAt(x + d, y)) d += 0.02;
    return d;
  }

  it('telegraphs the whole path to the wall, hits the player once, and is stunned and Vulnerable at the wall', () => {
    const { w, a } = charger(false);
    const wall = wallDistance(w, a.x, a.y);
    expect(wall).toBeLessThan(getEnemy('enemy.executioner').attacks[0].radius);
    const ev = record(w, ['telegraph', 'chargeImpact']);
    const hp0 = w.player.hp;
    let hits = 0;
    let last = hp0;
    for (let t = 0; t < 60 * 4 && ev.chargeImpact.length === 0; t++) {
      step(w, 1);
      if (w.player.hp < last) hits++;
      last = w.player.hp;
    }
    expect(ev.chargeImpact).toHaveLength(1);
    const tele = (ev.telegraph as Array<{ kind: string; radius: number; actorId: number }>).find((t) => t.actorId === a.id && t.kind === 'line')!;
    expect(Math.abs(tele.radius - wall)).toBeLessThan(0.3);
    expect(hits).toBe(1);
    expect(hasStatus(a, 'stunned')).toBe(true);
    expect(hasStatus(a, 'vulnerable')).toBe(true);
  });

  it('a charge that ends in open space does not stun it', () => {
    const { w, a } = charger(true);
    expect(wallDistance(w, a.x, a.y)).toBeGreaterThan(getEnemy('enemy.executioner').attacks[0].radius + a.radius + 1);
    const ev = record(w, ['chargeImpact']);
    let charged = false;
    for (let t = 0; t < 60 * 4; t++) {
      step(w, 1);
      if (a.ai!.state === 'active' && a.ai!.attack?.kind === 'charge') charged = true;
      if (charged && a.ai!.state === 'recover') break;
    }
    expect(charged).toBe(true);
    expect(ev.chargeImpact).toHaveLength(0);
    expect(hasStatus(a, 'stunned')).toBe(false);
  });
});

describe('Bloodletter Gargoyle: latch', () => {
  function latched() {
    const { w, room } = arena();
    const g = placeEnemy(w, 'enemy.gargoyle', room.cx + 1.5, room.cy + 0.5, room.index);
    g.ai!.attack = getEnemy('enemy.gargoyle').attacks[0];
    g.poise = 1e9;
    startLatch(w, g);
    return { w, g };
  }

  it('its dive grabs the player', () => {
    const { w, room } = arena();
    const g = placeEnemy(w, 'enemy.gargoyle', room.cx + 4.5, room.cy + 0.5, room.index);
    let grabbed = false;
    for (let t = 0; t < 60 * 6 && !grabbed; t++) {
      step(w, 1);
      grabbed = g.ai!.state === 'latched';
    }
    expect(grabbed).toBe(true);
  });

  it('drains 4 HP/s without element or status and heals itself by the same amount', () => {
    const { w, g } = latched();
    g.hp = 10;
    ruleState(g).latchHp = g.hp;
    const hp0 = w.player.hp;
    // 2.05 s holds exactly four drain ticks (0.5 s apart): 4 HP/s.
    step(w, Math.ceil(2.05 / DT));
    const drained = hp0 - w.player.hp;
    const L = ENEMY_RULES.latch;
    expect(drained).toBeCloseTo((L.drainPerTick / L.tickInterval) * 2, 6);
    expect(g.hp).toBeCloseTo(10 + drained, 6);
    for (let i = 0; i < w.player.status.time.length; i++) expect(w.player.status.time[i]).toBe(0);
  });

  it('only one gargoyle holds the player at a time', () => {
    const { w, g } = latched();
    const other = placeEnemy(w, 'enemy.gargoyle', g.x + 4, g.y, g.roomIndex);
    let otherLatched = false;
    let otherDove = false;
    for (let t = 0; t < 60 * 3.5; t++) {
      step(w, 1);
      if (other.ai!.state === 'latched') otherLatched = true;
      if (other.ai!.state === 'active' && other.ai!.attack?.latch) otherDove = true;
    }
    expect(otherDove).toBe(true);
    expect(otherLatched).toBe(false);
  });

  it('a dash shakes it off on the same tick', () => {
    const { w, g } = latched();
    const ev = record(w, ['latch']);
    step(w, 1, { dashPressed: true, moveX: 1 });
    expect(g.ai!.state).not.toBe('latched');
    expect((ev.latch as Array<{ attached: boolean }>).some((e) => !e.attached)).toBe(true);
  });

  it('12 damage taken knocks it off; 11 does not', () => {
    // Its stone hide (armor) is part of the rule: what counts is the HP it actually loses.
    const armor = getEnemy('enemy.gargoyle').armor;
    const a = latched();
    applyDamage(a.w, a.g, hit(11 / (1 - armor), a.g.x, a.g.y));
    expect(a.g.maxHp - a.g.hp).toBeCloseTo(11, 6);
    step(a.w, 1);
    expect(a.g.ai!.state).toBe('latched');
    const b = latched();
    applyDamage(b.w, b.g, hit((ENEMY_RULES.latch.breakDamage + 0.01) / (1 - armor), b.g.x, b.g.y));
    step(b.w, 1);
    expect(b.g.ai!.state).not.toBe('latched');
  });

  it('lets go by itself at 4 s and cannot dive again for 3 s', () => {
    const { w, g } = latched();
    step(w, Math.floor((ENEMY_RULES.latch.duration - 0.1) / DT));
    expect(g.ai!.state).toBe('latched');
    step(w, Math.ceil(0.2 / DT));
    expect(g.ai!.state).not.toBe('latched');
    const ready = g.ai!.cooldowns.get('atk.bloodletter_dive')!;
    expect(ready - w.time).toBeGreaterThan(ENEMY_RULES.latch.cooldown - 0.25);
  });
});

describe('Lady Hemora, the Crimson Castellan', () => {
  function hemora(seed = 2024) {
    const { w, room } = arena(seed);
    w.player.invuln = 1e9;
    w.player.y = room.cy + 4.5;
    const boss = placeEnemy(w, 'enemy.hemora', room.cx + 0.5, room.cy + 0.5, room.index);
    return { w, room, boss };
  }

  function toPhase(w: World, boss: Actor, phase: number): void {
    while (boss.phase < phase) {
      applyDamage(w, boss, hit(1e6, boss.x, boss.y));
      step(w, Math.ceil(2.4 / DT));
    }
  }

  const hounds = (w: World) => w.actors.filter((a) => a.alive && a.def?.id === 'enemy.blood_hound');

  it('chains three lunges; only the last recovery exposes her core', () => {
    const { w, boss } = hemora();
    w.player.y = boss.y + 5;
    let links = 0;
    let maxLinks = 0;
    let prev = boss.ai!.state;
    let exposedAtEnd = false;
    for (let t = 0; t < 60 * 30; t++) {
      step(w, 1);
      const ai = boss.ai!;
      if (ai.state === 'windup' && prev !== 'windup' && ai.attack?.id === 'atk.crimson_lunge') links++;
      if (ai.state === 'recover' && ai.attack?.id === 'atk.crimson_lunge') {
        if (ai.chainLeft > 0) expect(boss.coreExposed).toBeLessThanOrEqual(0);
        else if (boss.coreExposed > 0) exposedAtEnd = true;
      }
      if (ai.state === 'chase') { maxLinks = Math.max(maxLinks, links); links = 0; }
      prev = ai.state;
    }
    expect(maxLinks).toBe(3);
    expect(exposedAtEnd).toBe(true);
  });

  it('three phases are always seen; phase 2 forms 3 Blood Hounds and never tops them above 3', () => {
    const { w, boss } = hemora();
    const ev = record(w, ['bossPhase']);
    applyDamage(w, boss, hit(1e6, boss.x, boss.y));
    expect(boss.hp).toBeGreaterThan(0);
    step(w, Math.ceil(2.4 / DT));
    expect(boss.phase).toBe(2);
    expect(hounds(w)).toHaveLength(BOSS_RULES.hemora.hounds);
    for (const h of hounds(w)) expect(h.summonerId).toBe(boss.id);
    applyDamage(w, hounds(w)[0], hit(1e6));
    for (let t = 0; t < 60 * 30; t++) {
      step(w, 1);
      expect(hounds(w).length).toBeLessThanOrEqual(BOSS_RULES.hemora.hounds);
    }
    toPhase(w, boss, 3);
    expect(ev.bossPhase).toEqual([{ phase: 2 }, { phase: 3 }]);
    applyDamage(w, boss, hit(1e6, boss.x, boss.y));
    expect(boss.alive).toBe(false);
    expect(w.run.bossDefeated).toBe(true);
  });

  it('phase 3 raises the maze: both openings of each ring stay walkable, no wall on an actor or near a door', () => {
    const { w, room, boss } = hemora();
    const ev = record(w, ['maze', 'waxChanged']);
    toPhase(w, boss, 2);
    applyDamage(w, boss, hit(1e6, boss.x, boss.y));
    // The walls rise the moment the phase starts; check them against the actors of that same tick.
    let raised: number[] = [];
    for (let t = 0; t < 60 * 3 && raised.length === 0; t++) {
      step(w, 1);
      const changes = ev.waxChanged as Array<{ tiles: number[]; raised: boolean }>;
      raised = changes.filter((c) => c.raised).flatMap((c) => c.tiles);
    }
    expect(raised.length).toBeGreaterThan(40);
    expect(ev.maze).toContainEqual({ room: room.index, step: 0 });
    const map = w.map;
    const cfg = BOSS_RULES.hemora.maze;
    for (const idx of raised) {
      const x = idx % map.width;
      const y = (idx / map.width) | 0;
      expect(cfg.rings).toContain(cheb(room, x, y));
      expect(doorDist(room, x, y)).toBeGreaterThanOrEqual(cfg.doorClearance);
      for (const a of w.actors) if (a.alive) expect(Math.abs(a.x - (x + 0.5)) < 0.5 + a.radius && Math.abs(a.y - (y + 0.5)) < 0.5 + a.radius).toBe(false);
    }
    const [outer, inner] = cfg.rings;
    for (let d = -cfg.gapHalf; d <= cfg.gapHalf; d++) {
      for (const s of [-1, 1]) {
        expect(map.get(room.cx + d, room.cy + s * outer), `outer gap ${d},${s}`).not.toBe(Tile.Wax);
        expect(map.get(room.cx + s * inner, room.cy + d), `inner gap ${d},${s}`).not.toBe(Tile.Wax);
      }
    }
    // The center still connects to the area outside the outer ring.
    const seen = new Set<number>([room.cy * map.width + room.cx]);
    const queue = [room.cy * map.width + room.cx];
    let outside = false;
    while (queue.length && !outside) {
      const i = queue.shift()!;
      const x = i % map.width;
      const y = (i / map.width) | 0;
      if (cheb(room, x, y) > outer) outside = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = (y + dy) * map.width + (x + dx);
        if (seen.has(j) || map.roomOf[j] !== room.index || map.solidAt(x + dx + 0.5, y + dy + 0.5)) continue;
        seen.add(j);
        queue.push(j);
      }
    }
    expect(outside).toBe(true);
  });

  it('the two shrink steps land in order at 8 s and 16 s, beyond 7 then 5 tiles, clear of the doors; the inner ring falls', () => {
    const { w, room, boss } = hemora();
    toPhase(w, boss, 2);
    applyDamage(w, boss, hit(1e6, boss.x, boss.y));
    const ev = record(w, ['maze']);
    let start = -1;
    for (let t = 0; t < 60 * 3 && start < 0; t++) {
      step(w, 1);
      if (ev.maze.length) start = w.time;
    }
    expect(start).toBeGreaterThan(0);
    const cfg = BOSS_RULES.hemora.maze;
    const map = w.map;
    const hazardTiles = () => {
      const out: Array<[number, number]> = [];
      for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) if (map.get(x, y) === Tile.Hazard) out.push([x, y]);
      return out;
    };
    step(w, Math.round((cfg.steps[0].at - 0.2) / DT));
    expect(hazardTiles()).toHaveLength(0);
    step(w, Math.round(0.4 / DT));
    const first = hazardTiles();
    expect(first.length).toBeGreaterThan(20);
    for (const [x, y] of first) {
      expect(cheb(room, x, y)).toBeGreaterThan(cfg.steps[0].beyond);
      expect(doorDist(room, x, y)).toBeGreaterThanOrEqual(3);
    }
    const innerTile = () => {
      for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) if (map.get(x, y) === Tile.Wax && cheb(room, x, y) === cfg.rings[1]) return true;
      return false;
    };
    expect(innerTile()).toBe(true);
    step(w, Math.round((cfg.steps[1].at - cfg.steps[0].at) / DT));
    const second = hazardTiles();
    expect(second.length).toBeGreaterThan(first.length);
    for (const [x, y] of second) {
      expect(cheb(room, x, y)).toBeGreaterThan(cfg.steps[1].beyond);
      expect(doorDist(room, x, y)).toBeGreaterThanOrEqual(3);
    }
    expect(innerTile()).toBe(false);
    expect(ev.maze.map((m) => (m as { step: number }).step)).toEqual([0, 1, 2]);
    // Her fall melts the outer ring too.
    applyDamage(w, boss, hit(1e6, boss.x, boss.y));
    step(w, Math.ceil(0.5 / DT));
    for (let i = 0; i < map.tiles.length; i++) if (map.roomOf[i] === room.index) expect(map.tiles[i]).not.toBe(Tile.Wax);
  });

  it('5 Ice hits within 4 s break her guard (stagger, exposed core); 4 do not; breaks are 8 s apart', () => {
    const { w, boss } = hemora();
    const ev = record(w, ['guardBreak', 'coagulate']);
    for (let i = 0; i < BOSS_RULES.hemora.coagulateHits - 1; i++) { applyDamage(w, boss, ice()); step(w, 30); }
    expect(ev.guardBreak).toHaveLength(0);
    expect(ruleState(boss).coag).toBe(BOSS_RULES.hemora.coagulateHits - 1);
    applyDamage(w, boss, ice());
    expect(ev.guardBreak).toHaveLength(1);
    expect(boss.ai!.state).toBe('stagger');
    expect(boss.coreExposed).toBeGreaterThanOrEqual(BOSS_RULES.hemora.breakCore - 1e-9);
    // Within the cooldown, 5 more hits do not break it again.
    for (let i = 0; i < BOSS_RULES.hemora.coagulateHits; i++) { applyDamage(w, boss, ice()); step(w, 10); }
    expect(ev.guardBreak).toHaveLength(1);
    // Charges fade after 4 s without an Ice hit.
    step(w, Math.ceil((BOSS_RULES.hemora.coagulateWindow + 0.5) / DT));
    applyDamage(w, boss, ice());
    expect(ruleState(boss).coag).toBe(1);
  });

  it('non-Ice hits and DoT ticks never add charges', () => {
    const { w, boss } = hemora();
    for (let i = 0; i < 8; i++) applyDamage(w, boss, hit(1, boss.x + 2, boss.y));
    applyDamage(w, boss, makePacket({ amount: 1, sourceTeam: TEAM_PLAYER, elements: ['ice'], flags: DMG_DOT }));
    expect(ruleState(boss).coag).toBe(0);
    // Enemy-team Ice does not coagulate her either.
    applyDamage(w, boss, makePacket({ amount: 1, sourceTeam: TEAM_ENEMY, elements: ['ice'], flags: 0 }));
    expect(ruleState(boss).coag).toBe(0);
  });
});

describe('Three-floor run (real plan: Forest, Catacombs, Citadel)', () => {
  it('god-mode autopilot clears all three floors; beating Lady Hemora completes the floor (the Ruins follow), not the run', () => {
    const run = new RunState(8919, 'char.kaizz', [], []);
    let w = worldForRun(run);
    const ev = record(w, ['victory']);
    let seconds = 0;
    for (let floor = 0; floor < 3; floor++) {
      const bot = new Autopilot(w, { godMode: true });
      let t = 0;
      for (; t < 600 * 60 && !w.floorComplete && !w.victory && !w.gameOver; t++) {
        w.update(DT, bot.next(DT));
        for (const a of w.actors) if (a.alive && !Number.isFinite(a.x + a.y + a.hp)) throw new Error(`non-finite ${a.def?.id}`);
      }
      seconds += t / 60;
      if (floor < 2) {
        expect(w.floorComplete, `floor ${floor + 1}`).toBe(true);
        w = nextFloorWorld(w)!;
      }
    }
    expect(w.biome.id).toBe('biome.crimson_citadel');
    expect(w.floorComplete).toBe(true);
    expect(w.victory).toBe(false);
    expect(ev.victory).toHaveLength(0);
    expect(run.bossesDefeated).toEqual(['enemy.warden', 'enemy.morvane', 'enemy.hemora']);
    expect(seconds).toBeLessThan(900);
  });
});
