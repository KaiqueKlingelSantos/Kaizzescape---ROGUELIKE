import { describe, expect, it } from 'vitest';
import { applyDamage, inflictStatus, makePacket } from '../src/combat/damage';
import { BOSS_RULES, ENEMY_RULES } from '../src/data/balance';
import { getEnemy } from '../src/data/enemies';
import { addRootPatch, nearRoomDoor } from '../src/sim/arena';
import { ruleState } from '../src/sim/enemyRules';
import { DMG_DOT, TEAM_ENEMY, TEAM_PLAYER, type Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { generateFloor, type Room } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { DT, forest, makeWorld, record, step } from './helpers';

/**
 * Content step C8 (docs/specs/CONTENT_EXPANSION.md, "Design for C8"): the Lantern Stag and the redesigned Thornveil.
 * One block per acceptance criterion.
 */

const packet = (amount: number, flags = 0, x = 0, y = 0) =>
  makePacket({ amount, sourceTeam: TEAM_PLAYER, elements: [], flags, critChance: 0, sourceX: x, sourceY: y });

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

/** Holds an actor in place (its brain still runs). */
function still(a: Actor): Actor {
  a.speedMul = 0;
  return a;
}

/** Clears a square patch around the room center to plain floor (removes generated obstacles). */
function clearPatch(w: World, room: Room, half: number): void {
  for (let y = room.cy - half; y <= room.cy + half; y++) for (let x = room.cx - half; x <= room.cx + half; x++) w.map.set(x, y, Tile.Floor);
  w.flow.invalidate();
}

/** Steps until `pred` holds; false if it never does within `seconds`. */
function until(w: World, pred: () => boolean, seconds = 10): boolean {
  for (let t = 0; t < seconds / DT; t++) {
    if (pred()) return true;
    step(w, 1);
  }
  return pred();
}

/** Leaves only `id` ready among the actor's attacks (the others wait), so the next attack it starts is that one. */
function only(a: Actor, id: string): void {
  for (const atk of a.def!.attacks) a.ai!.cooldowns.set(atk.id, atk.id === id ? 0 : 1e9);
}

function winding(a: Actor, id: string): boolean {
  return a.ai!.state === 'windup' && a.ai!.attack?.id === id;
}

// ------------------------------------------------------------------ Lantern Stag
describe('Lantern Stag', () => {
  const stagDef = getEnemy('enemy.lantern_stag');
  const M = ENEMY_RULES.mend;

  /** The stag in the start room with three wounded thornlings (3 m, 5 m, 8 m), a full Barkhide, the player far off. */
  function herd(seed = 4242) {
    const w = makeWorld(seed);
    sturdy(w);
    w.player.invuln = 1e9;
    const room = w.floor.rooms[w.floor.startRoom];
    w.rooms.state[room.index].phase = 'cleared';
    clearPatch(w, room, 6);
    const cx = room.cx + 0.5;
    const cy = room.cy + 0.5;
    w.player.x = cx;
    w.player.y = cy + 6.5;
    const stag = still(placeEnemy(w, 'enemy.lantern_stag', cx, cy - 2, room.index));
    const near = still(placeEnemy(w, 'enemy.thornling', cx + 3, cy - 2, room.index));
    const edge = still(placeEnemy(w, 'enemy.thornling', cx - 5, cy - 2, room.index));
    const far = still(placeEnemy(w, 'enemy.thornling', cx, cy - 2 - 8, room.index));
    const full = still(placeEnemy(w, 'enemy.barkhide', cx + 1, cy + 1.5, room.index));
    return { w, room, stag, near, edge, far, full };
  }

  it('is a back-line support in the data: 46 HP, speed 3, keeps 7–10 m, a 1.2 s Mend and a telegraphed antler toss', () => {
    expect(stagDef.archetype).toBe('support');
    expect(stagDef.hp).toBe(46);
    expect(stagDef.speed).toBe(3);
    expect(stagDef.preferredRange).toEqual([7, 10]);
    expect(stagDef.cost).toBe(4);
    const mend = stagDef.attacks.find((a) => a.kind === 'mend')!;
    expect(mend.telegraph).toBe(1.2);
    expect(mend.radius).toBe(6);
    expect(mend.cooldown).toBe(6);
    expect(mend.damage).toBe(0);
    const toss = stagDef.attacks.find((a) => a.id === 'atk.antler_toss')!;
    expect(toss.telegraph).toBeGreaterThanOrEqual(0.5);
    expect(toss.maxRange).toBe(2);
    expect(toss.arcDeg).toBe(140);
    expect(toss.damage).toBe(8);
    expect(toss.knockback!).toBeGreaterThan(5);
  });

  it('the Forest table rolls it from depth 2, and a wave never has it alone', () => {
    const entry = forest.encounters.find((e) => e.enemyId === 'enemy.lantern_stag')!;
    expect(entry.weight).toBe(1.4);
    expect(entry.minDepth).toBe(2);
    let seen = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const floor = generateFloor(seed * 7919, forest);
      for (const room of floor.rooms) {
        if (room.type !== 'combat') continue;
        for (const wave of room.waves) {
          const stags = wave.filter((s) => s.enemyId === 'enemy.lantern_stag').length;
          if (stags === 0) continue;
          seen += stags;
          expect(room.depth, `seed ${seed} room ${room.index}`).toBeGreaterThanOrEqual(2);
          expect(wave.length).toBeGreaterThan(stags);
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('a Mend heals each wounded ally within 6 m by 30% of its max HP (capped at full) and nobody else', () => {
    const { w, stag, near, edge, far, full } = herd();
    const boss = still(placeEnemy(w, 'enemy.warden', stag.x - 2.5, stag.y + 2.5, stag.roomIndex));
    boss.ai!.state = 'stagger';
    boss.ai!.timer = 1e9;
    near.hp = near.maxHp * 0.5;
    edge.hp = edge.maxHp * 0.85; // within 6 m (5 m): healed, capped at full
    far.hp = far.maxHp * 0.5; // 8 m: out of reach
    stag.hp = stag.maxHp * 0.5; // never itself
    boss.hp = boss.maxHp * 0.8; // never a boss
    const ev = record(w, ['mend', 'enemyHealed', 'telegraph']);
    expect(until(w, () => winding(stag, 'atk.mend'), 4)).toBe(true);
    const ring = (ev.telegraph as Array<{ actorId: number; radius: number; support?: boolean }>).find((t) => t.actorId === stag.id)!;
    expect(ring.radius).toBe(6);
    expect(ring.support).toBe(true);
    step(w, Math.ceil(1.3 / DT));
    expect(near.hp).toBeCloseTo(near.maxHp * (0.5 + M.healFraction), 5);
    expect(edge.hp).toBe(edge.maxHp);
    expect(far.hp).toBeCloseTo(far.maxHp * 0.5, 5);
    expect(full.hp).toBe(full.maxHp);
    expect(stag.hp).toBeCloseTo(stag.maxHp * 0.5, 5);
    expect(boss.hp).toBeCloseTo(boss.maxHp * 0.8, 5);
    expect((ev.enemyHealed as Array<{ actorId: number }>).map((e) => e.actorId).sort()).toEqual([near.id, edge.id].sort());
    expect((ev.mend as Array<{ state: string; count: number }>).map((e) => e.state)).toEqual(['start', 'heal']);
  });

  it('never starts a Mend while every ally in reach is at 90% HP or more', () => {
    const { w, stag, near, edge } = herd();
    near.hp = near.maxHp * 0.92;
    edge.hp = edge.maxHp * 0.95;
    stag.hp = stag.maxHp * 0.2; // its own wounds do not count
    const ev = record(w, ['mend']);
    step(w, Math.ceil(6 / DT));
    expect(ev.mend).toHaveLength(0);
    near.hp = near.maxHp * 0.88;
    expect(until(w, () => winding(stag, 'atk.mend'), 3)).toBe(true);
  });

  it('20% of its max HP dealt during the windup (DoT at half weight) cancels the Mend: stagger 1 s, full cooldown, no heal', () => {
    const need = stagDef.hp * M.interruptFraction;
    // Just under the threshold: the Mend goes on.
    {
      const { w, stag, near } = herd();
      near.hp = near.maxHp * 0.5;
      expect(until(w, () => winding(stag, 'atk.mend'), 4)).toBe(true);
      applyDamage(w, stag, packet(need * 0.95, 0, stag.x, stag.y + 3));
      expect(stag.ai!.state).toBe('windup');
      step(w, Math.ceil(1.3 / DT));
      expect(near.hp).toBeGreaterThan(near.maxHp * 0.5);
    }
    // DoT counts half: 1.6 × the threshold in DoT is not enough, a little more is.
    {
      const { w, stag, near } = herd();
      near.hp = near.maxHp * 0.5;
      const ev = record(w, ['mend', 'telegraphCancel']);
      expect(until(w, () => winding(stag, 'atk.mend'), 4)).toBe(true);
      applyDamage(w, stag, packet(need * 1.6, DMG_DOT, stag.x, stag.y));
      expect(stag.ai!.state).toBe('windup');
      applyDamage(w, stag, packet(need * 0.5, DMG_DOT, stag.x, stag.y));
      expect(stag.ai!.state).toBe('stagger');
      expect(stag.ai!.timer).toBeCloseTo(M.interruptStagger, 5);
      expect(stag.ai!.cooldowns.get('atk.mend')).toBeCloseTo(w.time + 6, 5);
      expect((ev.mend as Array<{ state: string }>).map((e) => e.state)).toEqual(['start', 'interrupted']);
      expect(ev.telegraphCancel.length).toBeGreaterThan(0);
      step(w, Math.ceil(1.5 / DT));
      expect(near.hp).toBeCloseTo(near.maxHp * 0.5, 5);
    }
    // One direct hit of 20%.
    {
      const { w, stag, near } = herd();
      near.hp = near.maxHp * 0.5;
      expect(until(w, () => winding(stag, 'atk.mend'), 4)).toBe(true);
      applyDamage(w, stag, packet(need + 0.01, 0, stag.x, stag.y + 3));
      expect(stag.ai!.state).toBe('stagger');
      step(w, Math.ceil(1.5 / DT));
      expect(near.hp).toBeCloseTo(near.maxHp * 0.5, 5);
    }
  });

  it('any stagger, stun or freeze cancels the Mend the same way', () => {
    for (const how of ['stagger', 'stunned', 'frozen'] as const) {
      const { w, stag, near } = herd();
      near.hp = near.maxHp * 0.5;
      const ev = record(w, ['mend']);
      expect(until(w, () => winding(stag, 'atk.mend'), 4), how).toBe(true);
      if (how === 'stagger') w.staggerActor(stag);
      else inflictStatus(w, stag, how, 0.4);
      step(w, 1);
      expect((ev.mend as Array<{ state: string }>).at(-1)?.state, how).toBe('interrupted');
      expect(stag.ai!.cooldowns.get('atk.mend')! - w.time, how).toBeGreaterThan(5.5);
      step(w, Math.ceil(2 / DT));
      expect(near.hp, how).toBeCloseTo(near.maxHp * 0.5, 5);
    }
  });

  it('tosses its antlers only at a player within 2 m: telegraphed, 8 damage, a hard shove', () => {
    const { w, stag } = herd();
    w.player.invuln = 0;
    w.player.x = stag.x;
    w.player.y = stag.y + 1.6;
    const ev = record(w, ['telegraph', 'hit']);
    expect(until(w, () => winding(stag, 'atk.antler_toss'), 4)).toBe(true);
    const tele = (ev.telegraph as Array<{ actorId: number; duration: number }>).filter((t) => t.actorId === stag.id).at(-1)!;
    expect(tele.duration).toBeGreaterThanOrEqual(0.5);
    const before = w.player.hp;
    step(w, Math.ceil(0.6 / DT));
    const hit = (ev.hit as Array<{ toPlayer: boolean; amount: number }>).find((h) => h.toPlayer)!;
    expect(hit.amount).toBe(Math.max(1, Math.round(8 * w.stats.damageTakenMul)));
    expect(w.player.hp).toBeLessThan(before);
    // Out of reach it never tosses.
    const { w: w2, stag: s2 } = herd();
    w2.player.x = s2.x + 4;
    w2.player.y = s2.y;
    expect(until(w2, () => winding(s2, 'atk.antler_toss'), 4)).toBe(false);
  });
});

// ------------------------------------------------------------------ Thornveil
describe('Thornveil, the Rootbound Warden (C8 redesign)', () => {
  const wardenDef = getEnemy('enemy.warden');
  const R = BOSS_RULES.warden;

  /** The Forest boss room, cleared of obstacles around the center, the player parked south of it. */
  function arena(seed = 4242) {
    const w = makeWorld(seed);
    sturdy(w);
    const room = w.floor.rooms[w.floor.bossRoom];
    w.rooms.state[room.index].phase = 'cleared';
    clearPatch(w, room, 7);
    w.player.x = room.cx + 3.5;
    w.player.y = room.cy + 3.5;
    const boss = placeEnemy(w, 'enemy.warden', room.cx + 4.5, room.cy - 3.5, room.index);
    return { w, room, boss };
  }

  function toPhase(w: World, boss: Actor, phase: number): void {
    w.player.invuln = 1e9;
    while (boss.phase < phase) {
      applyDamage(w, boss, packet(1e6, 0, boss.x, boss.y));
      step(w, Math.ceil(2.4 / DT));
    }
  }

  /** Floor tiles (map indices) on the room's center line: north–south (column cx) or east–west (row cy). */
  function centerLine(w: World, room: Room, vertical: boolean): Array<{ idx: number; k: number }> {
    const out: Array<{ idx: number; k: number }> = [];
    const n = vertical ? room.h : room.w;
    for (let k = 0; k < n; k++) {
      const x = vertical ? room.cx : room.x + k;
      const y = vertical ? room.y + k : room.cy;
      const t = w.map.get(x, y);
      if (t === Tile.Floor || t === Tile.Wax) out.push({ idx: y * w.map.width + x, k });
    }
    return out;
  }

  /** Runs of consecutive line positions that are still floor (openings in the wall). */
  function openings(w: World, line: Array<{ idx: number; k: number }>): number[][] {
    const runs: number[][] = [];
    let run: number[] = [];
    let prevK = -2;
    for (const t of line) {
      const open = w.map.tiles[t.idx] === Tile.Floor;
      if (open && run.length && t.k === prevK + 1) run.push(t.idx);
      else if (open) {
        if (run.length) runs.push(run);
        run = [t.idx];
      } else if (run.length) {
        runs.push(run);
        run = [];
      }
      if (open) prevK = t.k;
    }
    if (run.length) runs.push(run);
    return runs;
  }

  function overlapsTile(w: World, a: Actor, idx: number): boolean {
    const cx = (idx % w.map.width) + 0.5;
    const cy = Math.floor(idx / w.map.width) + 0.5;
    return Math.abs(a.x - cx) < 0.5 + a.radius && Math.abs(a.y - cy) < 0.5 + a.radius;
  }

  function wallUnderActor(w: World): boolean {
    for (const { idx } of w.waxTiles) for (const a of w.actors) if (a.alive && overlapsTile(w, a, idx)) return true;
    return false;
  }

  // Since docs/enemy-boss-overhaul/THORNVEIL.md: three new attacks, and the heart shows in fewer of them.
  it('has its attack pool: Bloom Spiral gone, three casts open the cage, the fallen bough bares the heart', () => {
    const phases = Object.fromEntries(wardenDef.attacks.map((a) => [a.id, a.phases]));
    expect(phases).toEqual({
      'atk.root_slam': [1, 2, 3], 'atk.thorn_ring': [1, 2, 3], 'atk.warden_swipe': [1, 2, 3], 'atk.rootwall': [1, 2],
      'atk.call_brood': [2, 3], 'atk.vine_sweep': [2, 3], 'atk.thorn_spiral': [2, 3],
      'atk.root_hunt': [1, 2, 3], 'atk.bough_fall': [1, 2, 3], 'atk.last_lantern': [3],
    });
    expect(wardenDef.attacks.some((a) => a.id === 'atk.bloom_spiral' || a.projectile?.element === 'fire')).toBe(false);
    const casts = wardenDef.attacks.filter((a) => a.cageOpen).map((a) => a.id).sort();
    expect(casts).toEqual(['atk.call_brood', 'atk.last_lantern', 'atk.thorn_spiral']);
    expect(wardenDef.attacks.filter((a) => a.exposesCore).map((a) => a.id)).toEqual(['atk.bough_fall', 'atk.last_lantern']);
    for (const atk of wardenDef.attacks) if (atk.damage > 0) expect(atk.telegraph, atk.id).toBeGreaterThanOrEqual(0.6);
    expect(wardenDef.attacks.find((a) => a.id === 'atk.rootwall')!.telegraph).toBe(1.2);
  });

  it('the core is exposed through the windup and active time of every cast, and never in a melee attack', () => {
    const watch = (phase: number, id: string, near: boolean): { exposedAll: boolean; exposedAny: boolean; shutAtRecover: boolean } => {
      const { w, boss } = arena();
      w.player.invuln = 1e9;
      boss.phase = phase;
      still(boss);
      if (near) {
        w.player.x = boss.x;
        w.player.y = boss.y + 3;
      }
      only(boss, id);
      expect(until(w, () => winding(boss, id), 5), id).toBe(true);
      let exposedAll = true;
      let exposedAny = false;
      while (boss.ai!.state === 'windup' || boss.ai!.state === 'active') {
        exposedAll &&= boss.coreExposed > 0;
        exposedAny ||= boss.coreExposed > 0;
        step(w, 1);
      }
      const shutAtRecover = boss.ai!.state === 'recover' && boss.coreExposed <= 0;
      while (boss.ai!.state === 'recover') {
        exposedAny ||= boss.coreExposed > 0;
        step(w, 1);
      }
      return { exposedAll, exposedAny, shutAtRecover };
    };
    for (const [phase, id] of [[2, 'atk.call_brood'], [2, 'atk.thorn_spiral']] as const) {
      const r = watch(phase, id, false);
      expect(r.exposedAll, id).toBe(true);
      expect(r.shutAtRecover, id).toBe(true);
    }
    for (const [phase, id] of [[1, 'atk.warden_swipe'], [1, 'atk.root_slam'], [1, 'atk.thorn_ring'], [1, 'atk.rootwall'], [2, 'atk.vine_sweep']] as const) {
      expect(watch(phase, id, true).exposedAny, id).toBe(false);
    }
  });

  it('a Rootwall spans the room through its center with exactly one 3-tile gap away from doors, alternates, stands 7 s', () => {
    const { w, room, boss } = arena();
    w.player.invuln = 1e9;
    still(boss);
    const ev = record(w, ['telegraph', 'rootwall']);
    for (const vertical of [true, false]) {
      only(boss, 'atk.rootwall');
      expect(until(w, () => winding(boss, 'atk.rootwall'), 5)).toBe(true);
      const lines = (ev.telegraph as Array<{ kind: string; actorId: number; duration: number }>).filter((t) => t.kind === 'line' && t.actorId === 0);
      expect(lines.length).toBeGreaterThan(0);
      for (const t of lines) expect(t.duration).toBeCloseTo(1.2, 5);
      ev.telegraph.length = 0;
      expect(until(w, () => boss.ai!.state === 'recover', 2)).toBe(true);
      const line = centerLine(w, room, vertical);
      const gaps = openings(w, line);
      expect(gaps, vertical ? 'north–south' : 'east–west').toHaveLength(1);
      expect(gaps[0]).toHaveLength(R.rootwall.gap);
      for (const idx of gaps[0]) expect(nearRoomDoor(room, idx % w.map.width, Math.floor(idx / w.map.width), R.rootwall.gapDoorClearance)).toBe(false);
      expect(wallUnderActor(w)).toBe(false);
      // It stands 7 s, then the floor comes back.
      step(w, Math.ceil((R.rootwall.life - 0.5) / DT));
      expect(openings(w, line)).toHaveLength(1);
      step(w, Math.ceil(0.7 / DT));
      expect(line.every((t) => w.map.tiles[t.idx] === Tile.Floor)).toBe(true);
    }
    expect((ev.rootwall as Array<{ raised: boolean }>).filter((e) => e.raised).length).toBe(2);
  });

  it('a player on the line takes 12 and ends off it; wall tiles never rise under an actor and rise once it steps off', () => {
    const { w, room, boss } = arena();
    still(boss);
    only(boss, 'atk.rootwall');
    expect(until(w, () => winding(boss, 'atk.rootwall'), 5)).toBe(true);
    const st = ruleState(boss);
    // Stand the player on a wall tile, and a thornling on another, both away from the gap.
    const wall = st.wallTiles;
    const mid = wall[Math.floor(wall.length / 2)];
    const pIdx = wall.find((idx) => Math.abs(Math.floor(idx / w.map.width) - Math.floor(mid / w.map.width)) >= 2 && wall.includes(idx + w.map.width) && wall.includes(idx - w.map.width))!;
    const p = w.player;
    p.x = (pIdx % w.map.width) + 0.5;
    p.y = Math.floor(pIdx / w.map.width) + 0.5;
    const tIdx = wall.find((idx) => Math.abs(Math.floor(idx / w.map.width) - Math.floor(pIdx / w.map.width)) >= 4)!;
    const thorn = still(placeEnemy(w, 'enemy.thornling', (tIdx % w.map.width) + 0.5, Math.floor(tIdx / w.map.width) + 0.5, room.index));
    thorn.ai!.cooldowns.set('atk.thorn_swipe', 1e9);
    const hits = record(w, ['hit']);
    expect(until(w, () => boss.ai!.state === 'recover', 2)).toBe(true);
    const taken = (hits.hit as Array<{ toPlayer: boolean; amount: number }>).filter((h) => h.toPlayer);
    expect(taken).toHaveLength(1);
    expect(taken[0].amount).toBe(Math.max(1, Math.round(12 * w.stats.damageTakenMul)));
    for (const idx of wall) expect(overlapsTile(w, p, idx)).toBe(false);
    expect(w.map.tiles[pIdx]).toBe(Tile.Wax);
    expect(w.map.tiles[tIdx]).toBe(Tile.Floor);
    expect(wallUnderActor(w)).toBe(false);
    // The thornling steps off: its tile rises within a tick.
    thorn.x += 3;
    step(w, 2);
    expect(w.map.tiles[tIdx]).toBe(Tile.Wax);
    expect(wallUnderActor(w)).toBe(false);
  });

  it('the Thorn Spiral turns four nature arms slowly, leaving lanes at least 2.5 m wide at 5 m', () => {
    const { w, boss } = arena();
    w.player.invuln = 1e9;
    w.player.x = boss.x - 9;
    boss.phase = 2;
    still(boss);
    only(boss, 'atk.thorn_spiral');
    expect(until(w, () => winding(boss, 'atk.thorn_spiral'), 5)).toBe(true);
    expect(until(w, () => boss.ai!.state === 'active', 2)).toBe(true);
    // Sample the arms 1.2 s, 2.0 s and 2.8 s into the spiral.
    for (const wait of [1.2, 0.8, 0.8]) {
      step(w, Math.ceil(wait / DT));
      const angles: number[] = [];
      for (const pr of w.projectiles) {
        if (!pr.active || pr.team !== TEAM_ENEMY) continue;
        const d = Math.hypot(pr.x - boss.x, pr.y - boss.y);
        if (d < 4.5 || d > 5.5) continue;
        expect(pr.packet.elements).toEqual(['nature']);
        angles.push(Math.atan2(pr.y - boss.y, pr.x - boss.x));
      }
      angles.sort((a, b) => a - b);
      expect(angles.length).toBeGreaterThanOrEqual(4);
      const lanes: number[] = [];
      for (let i = 0; i < angles.length; i++) {
        const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
        lanes.push((next - angles[i]) * 5 - 2 * 0.34);
      }
      expect(lanes.filter((l) => l >= 2.5)).toHaveLength(4);
    }
    const spiral = wardenDef.attacks.find((a) => a.id === 'atk.thorn_spiral')!;
    expect(spiral.projectile!.count).toBe(4);
    expect(spiral.projectile!.spin!).toBeLessThan(0.37);
    expect(spiral.active).toBe(3);
  });

  it('in phase 3 it uproots: 3.2 m/s, keeps 0–3 m, and trails root patches about 0.9 m apart, never near a door', () => {
    const { w, room, boss } = arena();
    const ev = record(w, ['uproot', 'rootPatch']);
    toPhase(w, boss, 3);
    expect(ev.uproot).toHaveLength(1);
    for (const atk of boss.def!.attacks) boss.ai!.cooldowns.set(atk.id, 1e9);
    // Let an attack started before the cooldowns were set play out.
    expect(until(w, () => boss.ai!.state === 'chase', 6)).toBe(true);
    // The player stands near the door, so the chase passes close to it.
    const door = room.doors[0].tiles[0];
    const inward = { x: Math.sign(room.cx - door.x), y: Math.sign(room.cy - door.y) };
    w.player.x = door.x + 0.5 + inward.x * 2;
    w.player.y = door.y + 0.5 + inward.y * 2;
    boss.x = room.cx + 0.5;
    boss.y = room.cy + 0.5;
    step(w, Math.ceil(1.2 / DT));
    expect(Math.hypot(w.player.x - boss.x, w.player.y - boss.y)).toBeGreaterThan(4);
    expect(Math.hypot(boss.vx, boss.vy)).toBeCloseTo(3.2, 1);
    step(w, Math.ceil(6 / DT));
    expect(Math.hypot(w.player.x - boss.x, w.player.y - boss.y)).toBeLessThan(3 + boss.radius + 1);
    const raised = (ev.rootPatch as Array<{ x: number; y: number; raised: boolean }>).filter((e) => e.raised);
    expect(raised.length).toBeGreaterThan(3);
    for (let i = 1; i < raised.length; i++) {
      const d = Math.hypot(raised[i].x - raised[i - 1].x, raised[i].y - raised[i - 1].y);
      // Patches skipped near the door leave a longer step; otherwise one every 0.9 m.
      expect(d).toBeGreaterThanOrEqual(R.trail.spacing - 1e-6);
    }
    expect(raised.filter((r, i) => i > 0 && Math.hypot(r.x - raised[i - 1].x, r.y - raised[i - 1].y) < R.trail.spacing + 0.1).length).toBeGreaterThan(2);
    for (const r of raised) expect(nearRoomDoor(room, Math.floor(r.x), Math.floor(r.y), R.trail.doorClearance)).toBe(false);
  });

  it('uprooted, it strides 1.6 s after each attack before choosing the next (the chase and its trail happen)', () => {
    const { w, room, boss } = arena();
    toPhase(w, boss, 3);
    const stride = boss.def!.boss!.uproot!.stride;
    expect(stride).toBe(1.6);
    // Watch three attack ends: from each recover → chase, no new windup for `stride` seconds, and it moves meanwhile.
    for (let k = 0; k < 3; k++) {
      expect(until(w, () => boss.ai!.state === 'recover', 20)).toBe(true);
      expect(until(w, () => boss.ai!.state !== 'recover', 5)).toBe(true);
      if (boss.ai!.state !== 'chase') continue; // a chained follow-up (none on Thornveil) or a stagger
      const t0 = w.time;
      // Far enough that it must walk (outside its 0–3 m band), inside the cleared patch.
      w.player.x = room.cx + 0.5 + (boss.x > room.cx + 0.5 ? -6 : 6);
      w.player.y = room.cy + 0.5 + (boss.y > room.cy + 0.5 ? -6 : 6);
      const x0 = boss.x;
      const y0 = boss.y;
      let attacked = false;
      // Read through a call: stepping changes the state behind the type checker's back.
      const state = (): string => boss.ai!.state;
      while (w.time - t0 < stride - 0.12) {
        step(w, 1);
        if (state() === 'windup') attacked = true;
      }
      expect(attacked).toBe(false);
      expect(Math.hypot(boss.x - x0, boss.y - y0), `stride ${k}`).toBeGreaterThan(2);
    }
    // Phases 1–2 keep the shared rhythm: no stride.
    const early = arena();
    early.boss.ai!.brainTimer = 0;
    expect(until(early.w, () => early.boss.ai!.state === 'recover', 20)).toBe(true);
    expect(until(early.w, () => early.boss.ai!.state === 'chase', 5)).toBe(true);
    expect(early.boss.ai!.brainTimer).toBeLessThan(0.2);
  });

  it('a root patch hurts and slows the player like Thornbramble, is gone after 4 s, and never more than 24 exist', () => {
    const { w, room, boss } = arena();
    w.despawnActor(boss);
    w.player.invuln = 0;
    // Damage over one second: on a patch versus on a Thornbramble tile.
    const hurtOver = (setup: () => void): number => {
      setup();
      const before = w.player.hp;
      step(w, Math.ceil(1 / DT));
      return before - w.player.hp;
    };
    const px = room.cx + 0.5;
    const py = room.cy + 0.5;
    const patchHurt = hurtOver(() => {
      w.player.x = px;
      w.player.y = py;
      addRootPatch(w, px, py);
    });
    const hazardTile = { x: room.cx - 3, y: room.cy };
    w.map.set(hazardTile.x, hazardTile.y, Tile.Hazard);
    const tileHurt = hurtOver(() => {
      w.player.x = hazardTile.x + 0.5;
      w.player.y = hazardTile.y + 0.5;
    });
    expect(patchHurt).toBeGreaterThan(0);
    expect(patchHurt).toBe(tileHurt);
    // Slow: the same walk covers 35% less ground on a patch.
    const walk = (onPatch: boolean): number => {
      w.player.x = px - 1;
      w.player.y = py + 3;
      w.player.vx = 0;
      w.player.vy = 0;
      if (onPatch) for (let k = 0; k < 6; k++) addRootPatch(w, px - 1 + k * 0.5, py + 3);
      const x0 = w.player.x;
      step(w, Math.ceil(0.4 / DT), { moveX: 1, moveY: 0 });
      return w.player.x - x0;
    };
    for (const r of w.rootPatches) r.life = 0;
    step(w, Math.ceil(0.5 / DT));
    const free = walk(false);
    for (const r of w.rootPatches) r.life = 0;
    step(w, Math.ceil(0.5 / DT));
    const slowed = walk(true);
    expect(slowed / free).toBeCloseTo(1 - forest.hazard.slow, 1);
    // Gone after 4 s.
    for (const r of w.rootPatches) r.life = 0;
    addRootPatch(w, px, py);
    step(w, Math.ceil((R.trail.life + 0.05) / DT));
    expect(w.rootPatches.every((r) => r.life <= 0)).toBe(true);
    // The pool holds 24: the oldest withers first.
    const ev = record(w, ['rootPatch']);
    for (let k = 0; k < 30; k++) {
      addRootPatch(w, px + (k % 6), py + Math.floor(k / 6));
      step(w, 1);
    }
    expect(w.rootPatches.filter((r) => r.life > 0)).toHaveLength(R.trail.max);
    const withered = (ev.rootPatch as Array<{ id: number; raised: boolean }>).filter((e) => !e.raised).map((e) => e.id);
    const first = (ev.rootPatch as Array<{ id: number; raised: boolean }>).filter((e) => e.raised).slice(0, 6).map((e) => e.id);
    expect(withered).toEqual(first);
  });

  it('three phases are always seen, and its wall and roots go the moment it falls', () => {
    const { w, boss } = arena();
    const ev = record(w, ['bossPhase']);
    toPhase(w, boss, 2);
    still(boss);
    only(boss, 'atk.rootwall');
    expect(until(w, () => boss.ai!.state === 'recover' && w.waxTiles.length > 0, 6)).toBe(true);
    addRootPatch(w, boss.x + 2, boss.y);
    toPhase(w, boss, 3);
    expect(ev.bossPhase).toEqual([{ phase: 2 }, { phase: 3 }]);
    applyDamage(w, boss, packet(1e7, 0, boss.x, boss.y));
    expect(boss.alive).toBe(false);
    expect(w.waxTiles).toHaveLength(0);
    expect(w.rootPatches.every((r) => r.life <= 0)).toBe(true);
  });
});
