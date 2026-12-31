import { bladeAngle, bladeRank } from '../src/render/bosses/hemoraStage';
import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { BOSS_RULES, COMBAT } from '../src/data/balance';
import { getEnemy } from '../src/data/enemies';
import { DMG_DOT, DMG_REACTION, TEAM_PLAYER } from '../src/sim/types';
import { raiseWax } from '../src/sim/arena';
import { canReach } from '../src/sim/motion';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { begin, bossArena, hits, record, seconds } from './bossArena';
import { step } from './helpers';

/** Lady Hemora's combat identity (docs/enemy-boss-overhaul/HEMORA.md). */
const ID = 'enemy.hemora';
const def = getEnemy(ID);
const attack = (id: string) => def.attacks.find((a) => a.id === id)!;
const H = BOSS_RULES.hemora;
type Boss = ReturnType<typeof bossArena>['boss'];
const strike = (w: World, boss: Boss, over: Partial<Parameters<typeof makePacket>[0]> = {}): number =>
  applyDamage(w, boss, makePacket({ amount: 40, sourceTeam: TEAM_PLAYER, sourceX: w.player.x, sourceY: w.player.y, ...over }));
/** Runs until she stands armed in her guard. */
const guardUp = (w: World, boss: Boss): void => { begin(w, boss, 'atk.en_garde'); step(w, seconds(attack('atk.en_garde').telegraph + 0.05)); expect(boss.ai!.state).toBe('active'); };

describe('her guard', () => {
  it('turns a direct hit aside and answers once, with a whole warning', () => {
    const { w, boss } = bossArena(ID);
    guardUp(w, boss);
    const ev = record(w, ['guarded', 'telegraph', 'parried']), hp = boss.hp;
    expect(strike(w, boss)).toBe(0);
    expect(strike(w, boss)).toBe(0);
    expect(boss.hp).toBe(hp);
    step(w, 2);
    expect(boss.ai!.state).toBe('windup');
    expect(boss.ai!.attack!.id).toBe('atk.crimson_lunge');
    const warned = ev.filter((x) => x.type === 'telegraph');
    expect(warned).toHaveLength(1);
    expect(warned[0].e.duration as number).toBeGreaterThanOrEqual(0.5);
    expect(ev.filter((x) => x.type === 'parried')).toHaveLength(1);
    // One lunge, not the three of the attack she chooses by herself.
    const lunges = record(w, ['enemyStrike']);
    step(w, seconds(1.6));
    expect(lunges).toHaveLength(1);
    // She is not left open by a hit she turned.
    expect(boss.coreExposed).toBe(0);
  });

  it('answers with the blade when the player stands close', () => {
    const { w, boss } = bossArena(ID);
    w.player.x = boss.x + 2.4;
    guardUp(w, boss);
    strike(w, boss);
    step(w, 2);
    expect(boss.ai!.attack!.id).toBe('atk.rapier_riposte');
  });

  it('opens her to whoever waits', () => {
    const { w, boss } = bossArena(ID);
    guardUp(w, boss);
    step(w, seconds(attack('atk.en_garde').active));
    expect(boss.ai!.state).toBe('recover');
    expect(boss.coreExposed).toBeGreaterThan(1.8);
    expect(strike(w, boss)).toBeGreaterThan(0);
  });

  it('is not set off by burning, reactions or blows that landed before it was up; ice goes through it', () => {
    const { w, boss } = bossArena(ID);
    begin(w, boss, 'atk.en_garde');
    expect(strike(w, boss)).toBeGreaterThan(0);
    step(w, seconds(attack('atk.en_garde').telegraph + 0.05));
    for (const flags of [DMG_DOT, DMG_REACTION]) expect(strike(w, boss, { flags })).toBeGreaterThan(0);
    const cold = record(w, ['coagulate']);
    expect(strike(w, boss, { elements: ['ice'] })).toBeGreaterThan(0);
    expect(cold).toHaveLength(1);
    step(w, 2);
    expect(boss.ai!.state).toBe('active');
    for (let i = 0; i < H.coagulateHits; i++) strike(w, boss, { elements: ['ice'] });
    expect(boss.ai!.state).toBe('stagger');
  });
});

describe('the crescents', () => {
  const atk = attack('atk.blood_fan');
  const run = (dx: number, dy: number, far = 6): number => {
    const { w, boss } = bossArena(ID);
    w.player.x = boss.x + far;
    begin(w, boss, atk.id);
    const ev = record(w, ['hit']);
    // They are in the air: only now does the player leave.
    step(w, seconds(atk.telegraph) + 2);
    w.player.x += dx;
    w.player.y += dy;
    step(w, seconds(2.6));
    return hits(ev, w);
  };
  it('close on the place where the player stood', () => {
    for (const far of [4, 6, 9]) expect(run(0, 0, far), `at ${far} m`).toBeGreaterThan(0);
  });
  it('miss whoever leaves it, sideways or toward her', () => {
    expect(run(0, 1.5)).toBeLessThanOrEqual(1);
    expect(run(-1.5, 0)).toBe(0);
    expect(run(-2.5, 0)).toBe(0);
  });
  it('really curve', () => {
    const { w, boss } = bossArena(ID);
    begin(w, boss, atk.id);
    step(w, seconds(atk.telegraph) + 2);
    const live = w.projectiles.filter((p) => p.active);
    expect(live).toHaveLength(atk.projectile!.count);
    const dir = live.map((p) => Math.atan2(p.vy, p.vx));
    step(w, 12);
    live.forEach((p, i) => { expect(Math.abs(Math.atan2(p.vy, p.vx))).toBeLessThan(Math.abs(dir[i])); expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(atk.projectile!.speed, 5); });
  });
});

describe('the rain', () => {
  const atk = attack('atk.sanguine_rain');
  it('falls only outside the circle, as long as it says, and stops', () => {
    const run = (r: number): number => {
      const { w, boss } = bossArena(ID, 11, 2);
      const ev = record(w, ['hit']);
      begin(w, boss, atk.id);
      const x = boss.x, y = boss.y;
      for (let i = 0; i < seconds(atk.telegraph + H.rain.time + 1.5); i++) {
        w.player.x = x + r;
        w.player.y = y;
        boss.ai!.cooldowns.set('atk.crimson_lunge', 1e9);
        step(w, 1);
      }
      return hits(ev, w);
    };
    expect(run(H.rain.radius - 0.4)).toBe(0);
    const out = run(H.rain.radius + 0.6);
    expect(out).toBeGreaterThanOrEqual(Math.floor(H.rain.time / H.rain.every) - 1);
    expect(out).toBeLessThanOrEqual(Math.ceil(H.rain.time / H.rain.every) + 1);
  });
  it('leaves time to walk in from anywhere near', () => {
    expect((13 - H.rain.radius) / 5.4).toBeLessThan(atk.telegraph);
  });
  it('drops nothing under the player', () => {
    const { w, boss } = bossArena(ID, 11, 2);
    const ev = record(w, ['telegraph']);
    begin(w, boss, atk.id);
    step(w, seconds(3));
    expect(ev.filter((x) => x.e.kind === 'circle')).toHaveLength(0);
  });
});

describe('the nine watches', () => {
  const atk = attack('atk.nine_watches');
  it('are nine blows, each with its own whole warning, and end with her on her knees', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { w, boss } = bossArena(ID, seed, 3);
      begin(w, boss, atk.id);
      const ev = record(w, ['enemyStrike', 'telegraph', 'watch']);
      let open = 0;
      for (let i = 0; i < seconds(16) && !open; i++) { step(w, 1); if (boss.ai!.state === 'recover' && boss.coreExposed > 0) open = boss.coreExposed; }
      const blows = ev.filter((x) => x.type === 'enemyStrike').slice(1);
      expect(blows).toHaveLength(9);
      const warned = ev.filter((x) => x.type === 'telegraph');
      expect(warned).toHaveLength(9);
      for (const x of warned) expect(x.e.duration as number).toBeGreaterThanOrEqual(0.5);
      expect(warned[8].e.duration as number).toBeGreaterThan(warned[0].e.duration as number);
      expect(ev.filter((x) => x.type === 'watch').map((x) => x.e.left)).toEqual([8, 7, 6, 5, 4, 3, 2, 1, 0]);
      expect(open).toBeGreaterThan(2.5);
      expect(new Set(blows.map((x) => x.e.kind)).size).toBeGreaterThan(1);
    }
  });
  it('wait a while into the last phase', () => {
    const { w, boss } = bossArena(ID, 5, 2);
    w.rooms.beginBossPhase(boss);
    expect(boss.ai!.cooldowns.get(atk.id)!).toBeGreaterThan(w.time + H.watches.after);
  });
  it('are not cut short by heavy blows, only by ice', () => {
    const { w, boss } = bossArena(ID, 5, 3);
    begin(w, boss, atk.id);
    const ev = record(w, ['watch', 'stagger']);
    for (let i = 0; i < 14; i++) { strike(w, boss, { amount: boss.maxPoise / 2 }); boss.hp = boss.maxHp * 0.3; step(w, seconds(0.5)); }
    expect(ev.filter((x) => x.type === 'stagger')).toEqual([]);
    expect(ev.filter((x) => x.type === 'watch').length).toBeGreaterThan(4);
  });
  it('stop when her guard is broken', () => {
    const { w, boss } = bossArena(ID, 5, 3);
    begin(w, boss, atk.id);
    step(w, seconds(atk.telegraph + 1.2));
    for (let i = 0; i < H.coagulateHits; i++) strike(w, boss, { elements: ['ice'], amount: 1 });
    const ev = record(w, ['watch']);
    step(w, seconds(6));
    expect(ev).toHaveLength(0);
  });
});

describe('out of her sight', () => {
  /** A wall of stone between them, `half` tiles to each side, open at both ends. */
  function hidden(seed: number, half = 5) {
    const o = bossArena(ID, seed, 3);
    o.boss.speedMul = 1;
    for (let y = o.room.cy - half; y <= o.room.cy + half; y++) o.w.map.set(o.room.cx + 3, y, Tile.Obstacle);
    o.w.flow.invalidate();
    o.boss.ai!.cooldowns.set('atk.call_hounds', 1e9);
    return o;
  }
  it('she comes around the wall instead of fighting it', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { w, boss } = hidden(seed);
      let seen = -1;
      for (let i = 0; i < seconds(12) && seen < 0; i++) { step(w, 1); if (canReach(w.map, boss.x, boss.y, w.player)) seen = w.time; }
      expect(seen, `seed ${seed}`).toBeGreaterThan(0);
    }
  });
  it('she takes the way her body fits through, not the shortest', () => {
    const { w, boss, room } = bossArena(ID, 3, 3);
    boss.speedMul = 1;
    boss.ai!.cooldowns.set('atk.call_hounds', 1e9);
    // One tile open straight ahead, three at the far end.
    for (let y = room.y; y < room.y + room.h; y++) if (y !== room.cy + 1 && y < room.y + room.h - 3) w.map.set(room.cx + 3, y, Tile.Obstacle);
    w.flow.invalidate();
    w.player.y = room.y + 1.5;
    let near = Infinity;
    for (let i = 0; i < seconds(14); i++) { step(w, 1); if (boss.x > room.cx + 4) near = Math.min(near, w.time); }
    expect(near).toBeLessThan(Infinity);
  });
  it('she walks through the walls of her own maze, which fall where she touches them', () => {
    const { w, boss, room } = bossArena(ID, 3, 3);
    boss.speedMul = 1;
    boss.ai!.cooldowns.set('atk.call_hounds', 1e9);
    const wall: number[] = [];
    for (let y = room.y; y < room.y + room.h; y++) wall.push(y * w.map.width + room.cx + 3);
    expect(raiseWax(w, wall, 9999)).toHaveLength(room.h);
    for (let i = 0; i < seconds(8) && !canReach(w.map, boss.x, boss.y, w.player); i++) step(w, 1);
    expect(canReach(w.map, boss.x, boss.y, w.player)).toBe(true);
    // Only the stretch she went through is gone.
    expect(wall.filter((k) => w.map.tiles[k] === Tile.Wax).length).toBeGreaterThan(room.h - 7);
  });
  it('strikes nothing once she has lost the player for a second, and lets the nine watches go', () => {
    const { w, boss, room } = bossArena(ID, 5, 3);
    begin(w, boss, 'atk.nine_watches');
    step(w, seconds(attack('atk.nine_watches').telegraph + 1.5));
    boss.x = room.cx;
    boss.y = room.cy;
    for (let y = room.y; y < room.y + room.h; y++) w.map.set(room.cx + 3, y, Tile.Obstacle);
    w.flow.invalidate();
    for (const atk of boss.def!.attacks) boss.ai!.cooldowns.set(atk.id, atk.kind === 'summon' ? 1e9 : 0);
    step(w, seconds(H.seek + 2));
    const ev = record(w, ['telegraph', 'watch']);
    step(w, seconds(5));
    expect(ev.filter((x) => x.type === 'watch')).toEqual([]);
    expect(ev.filter((x) => x.type === 'telegraph')).toEqual([]);
  });
  it('a run of lunges stops when the player is behind a wall', () => {
    const { w, boss, room } = bossArena(ID, 5, 3);
    begin(w, boss, 'atk.crimson_lunge');
    for (let y = room.y; y < room.y + room.h; y++) w.map.set(room.cx + 3, y, Tile.Obstacle);
    w.flow.invalidate();
    const ev = record(w, ['telegraph']);
    step(w, seconds(6));
    expect(ev.filter((x) => x.e.kind === 'line').length).toBeLessThanOrEqual(1);
  });
  it('she still sends the hounds to look', () => {
    const { w, boss, room } = bossArena(ID, 5, 3);
    for (let y = room.y; y < room.y + room.h; y++) w.map.set(room.cx + 3, y, Tile.Obstacle);
    w.flow.invalidate();
    const ev = record(w, ['summon']);
    step(w, seconds(8));
    expect(ev.length).toBeGreaterThan(0);
    expect(boss.ai!.last).toBe('atk.call_hounds');
  });
});

describe('her hounds', () => {
  it('come up around the player, not at her side, and hold while she stands in guard', () => {
    const { w, boss, room } = bossArena(ID, 21, 2);
    w.player.x = room.cx + 3;
    begin(w, boss, 'atk.call_hounds');
    step(w, seconds(attack('atk.call_hounds').telegraph + 0.05));
    const hounds = w.actors.filter((a) => a.alive && a.def?.id === 'enemy.blood_hound');
    expect(hounds.length).toBe(H.hounds);
    const at = hounds.map((h) => Math.atan2(h.y - w.player.y, h.x - w.player.x)).sort((a, b) => a - b);
    for (const h of hounds) expect(Math.hypot(h.x - w.player.x, h.y - w.player.y)).toBeGreaterThan(4);
    // On every side: no two of them share a third of the ring.
    for (let i = 0; i < at.length; i++) expect(((at[(i + 1) % at.length] - at[i] + Math.PI * 4) % (Math.PI * 2))).toBeGreaterThan(1.2);
    step(w, seconds(1.2));
    for (const h of hounds) h.ai!.cooldowns.clear();
    for (const h of hounds) h.ai!.state = 'chase';
    guardUp(w, boss);
    const ev = record(w, ['enemyAttack']);
    for (let i = 0; i < 60; i++) { for (const h of hounds) { h.x = w.player.x + 2; h.y = w.player.y; } step(w, 1); }
    expect(ev.filter((x) => x.e.actorId !== boss.id)).toHaveLength(0);
  });
});

describe('Lady Hemora', () => {
  it('warns of every new blow for longer than the minimum', () => {
    for (const id of ['atk.en_garde', 'atk.blood_fan', 'atk.sanguine_rain', 'atk.nine_watches']) expect(attack(id).telegraph, id).toBeGreaterThanOrEqual(COMBAT.bossMinTelegraph);
  });
  it('takes everything back when she falls', () => {
    for (const [id, phase] of [['atk.en_garde', 1], ['atk.sanguine_rain', 2], ['atk.nine_watches', 3]] as const) {
      const { w, boss } = bossArena(ID, 9, phase);
      w.player.x = boss.x + 8;
      begin(w, boss, id);
      step(w, seconds(attack(id).telegraph + 0.3));
      w.killActor(boss);
      w.rooms.clearEnemyThreats();
      step(w, 1);
      const ev = record(w, ['hit', 'enemyStrike', 'watch']);
      step(w, seconds(5));
      expect(ev, id).toHaveLength(0);
    }
  });
  it('fights the same fight twice from the same seed', () => {
    const run = (): string => {
      const { w, boss } = bossArena(ID, 31, 3);
      const ev = record(w, ['enemyAttack', 'enemyStrike', 'watch']);
      boss.ai!.cooldowns.clear();
      step(w, seconds(30));
      return JSON.stringify(ev);
    };
    expect(run()).toBe(run());
  });
});

describe('the blades behind her', () => {
  it('go out from the ends inward, one for each blow, the middle one last', () => {
    const ranks = Array.from({ length: 9 }, (_, i) => bladeRank(i));
    expect([...ranks].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(ranks[4]).toBe(0);
    expect(Math.max(ranks[0], ranks[8])).toBe(8);
    expect(bladeAngle(0)).toBeCloseTo(-bladeAngle(8));
  });
});
