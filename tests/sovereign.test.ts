import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { BOSS_RULES } from '../src/data/balance';
import { getEnemy } from '../src/data/enemies';
import { mantleOpen, startReel } from '../src/sim/bossRules';
import { TEAM_ENEMY, TEAM_PLAYER, type Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { begin, bossArena, hits, only, record, seconds } from './bossArena';
import { step } from './helpers';

/** docs/enemy-boss-overhaul/SOBERANO.md §5. */
const S = BOSS_RULES.sovereign, O = S.order;
const CROWN = 'enemy.sovereign', MANTLE = 'enemy.sovereign_mantle';
const attack = (who: string, id: string) => getEnemy(who).attacks.find((x) => x.id === id)!;
const over = (a: Actor): boolean => a.ai!.state === 'chase';
const play = (w: World, a: Actor, each?: (i: number) => void): void => { for (let i = 0; i < seconds(9) && !over(a); i++) { each?.(i); step(w, 1); } };
const packet = (amount: number) => makePacket({ amount, sourceTeam: TEAM_PLAYER, elements: [], flags: 0, critChance: 0, sourceX: 0, sourceY: 0 });

/** The Crown at the back of its room, with the throne down from phase 2 on. */
function court(phase = 1, seed = 4242) {
  const { w, room, boss } = bossArena(CROWN, seed, phase);
  if (phase >= 2) Object.assign(w.heart, { ownerId: boss.id, x: room.cx + 0.5, y: room.cy + 0.5 });
  return { w, room, crown: boss, mid: { x: room.cx + 0.5, y: room.cy + 0.5 } };
}
/** The robe with its Crown standing by, silent, in a corner. */
function robe(phase = 2, seed = 4242) {
  const { w, room, boss } = bossArena(MANTLE, seed, phase), crown = w.spawnEnemy(CROWN, room.x + 3, room.y + 3, { room: room.index });
  Object.assign(crown.ai!, { state: 'chase', timer: 0 });
  Object.assign(crown, { phase, speedMul: 0 });
  only(crown, '-');
  for (const atk of crown.def!.attacks) crown.ai!.cooldowns.set(atk.id, 1e9);
  return { w, room, mantle: boss, crown };
}
/** Makes the next order this word. */
const say = (w: World, word: 'stay' | 'come' | 'go'): void => { w.heart.nextWord = word; };
/** Walks (never dashes) toward (x, y), or away from it. */
const toward = (w: World, x: number, y: number, sign = 1) => {
  const p = w.player, d = Math.hypot(x - p.x, y - p.y) || 1;
  return { moveX: (sign * (x - p.x)) / d, moveY: (sign * (y - p.y)) / d };
};

describe('the order', () => {
  it('"Stay" spares who keeps still and strikes who walks out, once', () => {
    for (const obey of [true, false]) {
      const { w, crown } = court(), ev = record(w, ['hit', 'order']);
      say(w, 'stay');
      begin(w, crown, 'atk.order');
      expect(ev.find((x) => x.type === 'order')!.e).toMatchObject({ word: 'stay', state: 'given', radius: O.stay });
      for (let i = 0; i < seconds(8) && !over(crown); i++) step(w, 1, obey ? {} : { moveX: 0, moveY: 1 });
      expect(hits(ev, w)).toBe(obey ? 0 : 1);
      if (!obey) expect(ev.find((x) => x.type === 'hit' && x.e.toPlayer)!.e.amount).toBe(attack(CROWN, 'atk.order').damage);
    }
  });

  it('"Come" can be walked to from any corner of the room, without a dash', () => {
    const { room } = court(2);
    for (const [x, y] of [[room.x + 1, room.y + 1], [room.x + room.w - 1, room.y + room.h - 1], [room.x + 1, room.cy], [room.cx, room.y + room.h - 1]]) for (const obey of [true, false]) {
      const { w, crown, mid } = court(2), ev = record(w, ['hit', 'order']);
      Object.assign(w.player, { x, y });
      say(w, 'come');
      begin(w, crown, 'atk.order');
      const { seconds: given } = ev.find((e) => e.type === 'order')!.e as { seconds: number };
      expect(given).toBeLessThanOrEqual(O.longest + 1e-9);
      // The reaction time the rule allows for, standing still.
      for (let i = 0; i < seconds(8) && !over(crown); i++) step(w, 1, obey && i > seconds(O.react * 0.8) && Math.hypot(mid.x - w.player.x, mid.y - w.player.y) > 1.9 ? toward(w, mid.x, mid.y) : {});
      expect(hits(ev, w), `from ${x},${y}, ${obey ? 'walking' : 'standing'}`).toBe(obey ? 0 : 1);
    }
  });

  it('"Out" can be walked from, and strikes who stays by the throne', () => {
    for (const obey of [true, false]) {
      const { w, crown, mid } = court(1), ev = record(w, ['hit']);
      Object.assign(w.player, { x: mid.x + 0.8, y: mid.y });
      say(w, 'go');
      begin(w, crown, 'atk.order');
      for (let i = 0; i < seconds(8) && !over(crown); i++) step(w, 1, obey && i > seconds(O.react * 0.8) ? toward(w, mid.x, mid.y, -1) : {});
      expect(hits(ev, w)).toBe(obey ? 0 : 1);
    }
  });

  it('has at least 1.4 s of warning, and "Come" waits for the throne', () => {
    expect(attack(CROWN, 'atk.order').telegraph).toBeGreaterThanOrEqual(1.4);
    for (let seed = 1; seed <= 12; seed++) {
      const { w, crown } = court(1, seed), ev = record(w, ['order']);
      begin(w, crown, 'atk.order');
      expect(ev[0].e.word).not.toBe('come');
    }
  });

  it('is given from the middle of the room, and the robe kneels while it lasts', () => {
    const { w, room, mantle, crown } = robe(1);
    crown.speedMul = 1;
    mantle.speedMul = 1;
    Object.assign(w.player, { x: mantle.x + 9, y: mantle.y });
    say(w, 'stay');
    crown.ai!.cooldowns.set('atk.order', 0);
    for (let i = 0; i < seconds(6) && crown.ai!.attack?.kind !== 'order'; i++) step(w, 1);
    expect(crown.ai!.state).toBe('windup');
    for (const atk of mantle.def!.attacks) mantle.ai!.cooldowns.set(atk.id, 0);
    Object.assign(w.player, { x: mantle.x + 2.2, y: mantle.y });
    const { x, y } = mantle;
    while (crown.ai!.state === 'windup' && crown.ai!.timer > 0.05) { step(w, 1); expect(mantle.ai!.state).toBe('chase'); }
    expect(Math.hypot(mantle.x - x, mantle.y - y)).toBeLessThan(0.6);
    expect(Math.hypot(crown.x - room.cx - 0.5, crown.y - room.cy - 0.5)).toBeLessThan(0.3);
  });

  it('is not begun while the robe attacks', () => {
    const { w, mantle, crown } = robe(1);
    Object.assign(w.player, { x: mantle.x + 2, y: mantle.y });
    begin(w, mantle, 'atk.mantle_sweep');
    crown.ai!.cooldowns.set('atk.order', 0);
    while (mantle.ai!.state === 'windup' || mantle.ai!.state === 'active') { step(w, 1); expect(crown.ai!.attack?.kind).not.toBe('order'); }
  });

  it('comes in twos in the last phase, two different ones, in the part of the room that stays', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { w, room, crown } = court(3, seed), ev = record(w, ['order']);
      w.heart.closes = 4;
      begin(w, crown, 'atk.two_orders');
      play(w, crown);
      const given = ev.filter((x) => x.e.state === 'given').map((x) => x.e) as Array<{ word: string; x: number; y: number; radius: number }>;
      expect(given).toHaveLength(2);
      expect(given[0].word).not.toBe(given[1].word);
      for (const o of given) {
        const x0 = room.x + 5, x1 = room.x + room.w - 5, y0 = room.y + 5, y1 = room.y + room.h - 5;
        const room4 = o.word === 'go' ? Math.min(o.x - x0, x1 - o.x, o.y - y0, y1 - o.y) - o.radius : Math.min(o.x - x0, x1 - o.x, o.y - y0, y1 - o.y) - o.radius + 0.01;
        expect(room4, `${o.word} seed ${seed}`).toBeGreaterThanOrEqual(o.word === 'go' ? O.edge - 0.01 : 0);
      }
    }
  });

  it('is withdrawn by a stagger and by a new phase', () => {
    const { w, crown } = court(), ev = record(w, ['hit', 'order']);
    say(w, 'go');
    Object.assign(w.player, { x: crown.x + 1, y: crown.y });
    begin(w, crown, 'atk.order');
    step(w, 20);
    w.staggerActor(crown);
    step(w, seconds(3));
    expect(hits(ev, w)).toBe(0);
    expect(ev.filter((x) => x.type === 'order').map((x) => x.e.state)).toEqual(['given', 'withdrawn']);
    expect(w.heart.order).toBeNull();
  });
});

describe('the fitting', () => {
  const fit = (each: (w: World, mantle: Actor, i: number) => Record<string, unknown>) => {
    const { w, mantle } = robe(2), ev = record(w, ['hit', 'wear']);
    begin(w, mantle, 'atk.fitting');
    for (let i = 0; i < seconds(6) && !over(mantle); i++) step(w, 1, each(w, mantle, i));
    return { w, mantle, ev, dealt: ev.filter((x) => x.type === 'hit' && x.e.toPlayer).map((x) => x.e.amount) };
  };
  it('closes on who stands in its way (8), then lets go (12); nothing else hurts them meanwhile', () => {
    let during = -1;
    const { w, ev, dealt } = fit((x) => {
      if (x.heart.worn > 0 && during < 0) { during = applyDamage(x, x.player, makePacket({ amount: 5, sourceTeam: TEAM_ENEMY, elements: [], flags: 0, critChance: 0, sourceX: 0, sourceY: 0 })); }
      return {};
    });
    expect(dealt).toEqual([S.fitting.close, S.fitting.open]);
    expect(during).toBe(0);
    expect(ev.filter((x) => x.type === 'wear').map((x) => x.e.state)).toEqual(['caught', 'out']);
    expect(w.heart.worn).toBe(0);
  });
  it('three presses of Dash get out before the second blow', () => {
    const { ev, dealt } = fit((w, _m, i) => ({ dashPressed: w.heart.worn > 0 && i % 8 === 0 }));
    expect(dealt).toEqual([S.fitting.close]);
    expect(ev.filter((x) => x.type === 'wear' && x.e.state !== 'tug').map((x) => x.e.state)).toEqual(['caught', 'freed']);
  });
  it('misses who sidesteps or dashes through it', () => {
    expect(fit((_w, m) => ({ moveX: 0, moveY: m.ai!.state === 'windup' ? 1 : 0 })).dealt).toEqual([]);
    expect(fit((_w, m) => ({ moveX: -1, moveY: 0, dashPressed: m.ai!.state === 'windup' && m.ai!.timer < 0.03 })).dealt).toEqual([]);
  });
  it('leaves the robe open afterwards, whether it caught anybody or not', () => {
    for (const dodge of [true, false]) {
      const { w, mantle } = robe(2);
      begin(w, mantle, 'atk.fitting');
      while (mantle.ai!.state !== 'recover') step(w, 1, { moveX: 0, moveY: dodge ? 1 : 0 });
      expect(mantleOpen(mantle)).toBe(true);
    }
  });
  it('lets go without a blow when the robe falls open', () => {
    const { w, mantle } = robe(2), ev = record(w, ['hit', 'wear']);
    begin(w, mantle, 'atk.fitting');
    for (let i = 0; i < seconds(3) && w.heart.worn <= 0; i++) step(w, 1);
    expect(w.heart.worn).toBeGreaterThan(0);
    applyDamage(w, mantle, packet(1e9));
    step(w, seconds(2));
    expect(ev.filter((x) => x.type === 'hit' && x.e.toPlayer)).toHaveLength(1);
    expect(w.heart.worn).toBe(0);
    const { x } = w.player;
    step(w, 20, { moveX: 1, moveY: 0 });
    expect(Math.abs(w.player.x - x)).toBeGreaterThan(0.5);
  });
});

describe('the hand', () => {
  const H = S.hand;
  /** One hit or none for a hero standing `along` m from the palm at `deg` from the way the hand points. */
  const at = (along: number, deg: number): number => {
    const { w, crown } = court(3), ev = record(w, ['hit']);
    begin(w, crown, 'atk.grasp');
    const h = w.heart.hand!;
    expect(h).toBeTruthy();
    const a = h.angle + (deg * Math.PI) / 180;
    Object.assign(w.player, { x: h.x + Math.cos(a) * along, y: h.y + Math.sin(a) * along });
    play(w, crown);
    return hits(ev, w);
  };
  it('strikes under the palm and under every finger, once', () => {
    expect(at(0, 0)).toBe(1);
    for (const f of H.fingers) expect(at(H.palm + 2, f), `finger ${f}`).toBe(1);
  });
  it('spares between the fingers and at the wrist', () => {
    for (let i = 1; i < H.fingers.length; i++) expect(at(H.palm + H.length - 0.8, (H.fingers[i - 1] + H.fingers[i]) / 2), `between ${i}`).toBe(0);
    expect(at(H.palm + 1, 180)).toBe(0);
  });
  it('points away from the throne', () => {
    const { w, crown, mid } = court(3);
    begin(w, crown, 'atk.grasp');
    const h = w.heart.hand!, to = Math.atan2(h.y - mid.y, h.x - mid.x);
    expect(Math.cos(h.angle - to)).toBeGreaterThan(0.999);
  });
});

describe('the reel', () => {
  const run = (shots: number): { back: number; dealt: number } => {
    const { w, crown, mid } = court(2), ev = record(w, ['reelBack']);
    for (const atk of crown.def!.attacks) crown.ai!.cooldowns.set(atk.id, 1e9);
    Object.assign(w.player, { x: mid.x + 9, y: mid.y + 9 });
    Object.assign(crown, { x: mid.x - 8, y: mid.y - 8 });
    startReel(w, 1.5);
    for (let i = 0; i < shots; i++) w.spawnProjectile({ team: TEAM_PLAYER, x: mid.x + 2, y: mid.y, vx: -4, vy: 0, life: 5, radius: 0.2, packet: packet(1) });
    let most = 0;
    for (let i = 0; i < seconds(1.5 + S.throne.backWarn + 0.2); i++) { step(w, 1); most = Math.max(most, w.projectiles.filter((p) => p.active && p.team === TEAM_ENEMY).length); }
    expect(ev).toHaveLength(shots ? 1 : 0);
    return { back: most, dealt: attack(CROWN, 'atk.reel').damage };
  };
  it('gives back a thread for each spell it swallowed, 14 at most, and none for none', () => {
    expect(run(0).back).toBe(0);
    expect(run(3)).toEqual({ back: 3, dealt: 8 });
    expect(run(30).back).toBe(14);
  });
});

describe('the robe knits itself', () => {
  it('for 1.5 s after it closes: whole again, and nothing hurts it', () => {
    const { w, mantle } = robe(1);
    applyDamage(w, mantle, packet(1e9));
    for (let i = 0; i < seconds(S.openTime + 0.5) && mantle.ai!.state === 'dormant'; i++) step(w, 1);
    expect(mantle.hp).toBe(mantle.maxHp);
    expect(mantleOpen(mantle)).toBe(false);
    let t = 0;
    while (applyDamage(w, mantle, packet(1)) === 0 && t < 5) { step(w, 1); t += 1 / 60; }
    expect(t).toBeGreaterThan(S.knit - 0.1);
    expect(t).toBeLessThan(S.knit + 0.1);
  });
  it('neither half has more health than before', () => {
    expect(getEnemy(CROWN).hp).toBe(3400);
    expect(getEnemy(MANTLE).hp).toBe(800);
  });
});

it('the same seed gives the same fight', () => {
  const run = (): string => {
    const { w, crown } = robe(3, 99), log: string[] = [];
    for (const atk of crown.def!.attacks) crown.ai!.cooldowns.set(atk.id, 0);
    w.events.on('order', (e) => log.push(`${e.word} ${e.state} ${w.time.toFixed(3)}`));
    w.events.on('enemyAttack', (e) => log.push(`${e.kind} ${w.time.toFixed(3)}`));
    step(w, seconds(20));
    return log.join('\n');
  };
  const one = run();
  expect(one.length).toBeGreaterThan(50);
  expect(run()).toBe(one);
});
