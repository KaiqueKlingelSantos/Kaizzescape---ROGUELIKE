import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { BOSS_RULES } from '../src/data/balance';
import { getEnemy } from '../src/data/enemies';
import { TEAM_PLAYER, type Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { DT, makeWorld, step } from './helpers';

/** Thornveil's combat identity (docs/enemy-boss-overhaul/THORNVEIL.md). */
const def = getEnemy('enemy.warden');
const attack = (id: string) => def.attacks.find((a) => a.id === id)!;
const R = BOSS_RULES.warden;

function arena(seed = 4242, phase = 1) {
  const w = makeWorld(seed);
  w.stats.maxHp = w.player.maxHp = w.player.hp = 1e6;
  const room = w.floor.rooms[w.floor.bossRoom];
  w.rooms.state[room.index].phase = 'cleared';
  for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) w.map.set(x, y, Tile.Floor);
  w.flow.invalidate();
  const boss = w.spawnEnemy('enemy.warden', room.cx, room.cy, { room: room.index });
  boss.ai!.state = 'chase';
  boss.ai!.timer = 0;
  boss.phase = phase;
  boss.speedMul = 0;
  w.player.x = room.cx + 6;
  w.player.y = room.cy;
  return { w, room, boss };
}

interface Heard { type: string; e: Record<string, unknown> }
function record(w: World, names: string[]): Heard[] {
  const out: Heard[] = [];
  for (const type of names) (w.events as unknown as { on(k: string, f: (e: object) => void): void }).on(type, (e) => out.push({ type, e: { ...e } }));
  return out;
}
const only = (a: Actor, id: string): void => { for (const atk of a.def!.attacks) a.ai!.cooldowns.set(atk.id, atk.id === id ? 0 : 1e9); };
function begin(w: World, boss: Actor, id: string): void {
  only(boss, id);
  for (let t = 0; t < 600 && !(boss.ai!.state === 'windup' && boss.ai!.attack?.id === id); t++) step(w, 1);
  expect(boss.ai!.attack?.id).toBe(id);
  boss.ai!.cooldowns.set(id, 1e9);
}
const seconds = (s: number): number => Math.ceil(s / DT);
const hits = (ev: Heard[], w: World): number => ev.filter((x) => x.type === 'hit' && x.e.targetId === w.player.id).length;

describe('the falling bough', () => {
  it('hits inside its strip and nowhere else', () => {
    const atk = attack('atk.bough_fall');
    const half = atk.width! / 2 + 0.01;
    const land = (along: number, side: number): number => {
      const { w, boss } = arena();
      begin(w, boss, atk.id);
      const ang = boss.facing, c = Math.cos(ang), s = Math.sin(ang);
      w.player.x = boss.x + c * along - s * side;
      w.player.y = boss.y + s * along + c * side;
      const before = w.player.hp;
      step(w, seconds(atk.telegraph + 0.05));
      return before - w.player.hp;
    };
    const { w } = arena();
    const r = w.player.radius;
    expect(land(6, 0)).toBeGreaterThan(0);
    expect(land(6, half + r - 0.1)).toBeGreaterThan(0);
    expect(land(6, half + r + 0.1)).toBe(0);
    expect(land(atk.radius + r + 0.2, 0)).toBe(0);
  });

  it('shows the strip it hits, and says where it fell', () => {
    const { w, boss } = arena();
    const ev = record(w, ['telegraph', 'lineStrike']);
    const atk = attack('atk.bough_fall');
    begin(w, boss, atk.id);
    const sign = ev.find((x) => x.type === 'telegraph')!.e as { kind: string; radius: number; width: number; duration: number };
    expect(sign).toMatchObject({ kind: 'line', width: atk.width });
    step(w, seconds(sign.duration + 0.05));
    const fell = ev.find((x) => x.type === 'lineStrike')!.e as { length: number; width: number; by: string };
    expect(fell).toMatchObject({ length: sign.radius, width: sign.width, by: 'enemy.warden' });
  });

  it('opens the heart while it lies there', () => {
    const { w, boss } = arena();
    begin(w, boss, 'atk.bough_fall');
    expect(boss.coreExposed).toBe(0);
    step(w, seconds(attack('atk.bough_fall').telegraph + 0.3));
    expect(boss.ai!.state).toBe('recover');
    expect(boss.coreExposed).toBeGreaterThan(0);
  });
});

describe('the hunting root', () => {
  /** Runs one hunt against a player who moves by `walk`; returns how often it was hit. */
  const hunt = (walk: (t: number) => [number, number], phase = 1): { n: number; marks: number } => {
    const { w, boss } = arena(7, phase);
    const ev = record(w, ['hit', 'telegraph']);
    begin(w, boss, 'atk.root_hunt');
    let n = 0;
    const h = R.hunt;
    for (let t = 0; t < seconds(1 + h.count * h.every + h.warn + 0.4); t++) {
      const [vx, vy] = walk(t * DT);
      w.player.x += vx * DT;
      w.player.y += vy * DT;
      step(w, 1);
    }
    n = hits(ev, w);
    return { n, marks: ev.filter((x) => x.type === 'telegraph' && x.e.kind === 'circle').length };
  };

  it('catches a player who stands still, once', () => {
    expect(hunt(() => [0, 0]).n).toBe(1);
  });

  it('passes a player who runs to the side', () => {
    expect(hunt(() => [0, 5.5]).n).toBe(0);
    expect(hunt(() => [0, -5.5]).n).toBe(0);
  });

  it('is two furrows from phase 2 on', () => {
    const one = hunt(() => [0, 0], 1).marks, two = hunt(() => [0, 0], 2).marks;
    expect(one).toBeGreaterThan(5); // the furrow ends early at a wall
    expect(one).toBeLessThanOrEqual(R.hunt.count);
    expect(two).toBeGreaterThan(one * 1.4);
  });

  it('warns every eruption for long enough to leave it', () => {
    expect(R.hunt.warn).toBeGreaterThanOrEqual(0.6);
  });

  it('ends with the phase', () => {
    const { w, boss } = arena();
    begin(w, boss, 'atk.root_hunt');
    step(w, seconds(1.1));
    expect(w.strikes.length).toBeGreaterThan(0);
    boss.phase = 2;
    w.rooms.clearEnemyThreats();
    step(w, seconds(1.5));
    expect(w.strikes.length).toBe(0);
  });
});

describe('the last lantern', () => {
  const atk = attack('atk.last_lantern');
  const L = R.lanterns;

  it('belongs to phase 3, plants him and bares the heart from its first moment to the end of his rest', () => {
    expect(atk.phases).toEqual([3]);
    const { w, boss } = arena(11, 3);
    begin(w, boss, atk.id);
    const x = boss.x, y = boss.y;
    boss.speedMul = 1;
    let open = true;
    while (boss.ai!.attack?.id === atk.id && boss.ai!.state !== 'chase') { open &&= boss.coreExposed > 0; step(w, 1); }
    expect(open).toBe(true);
    expect(Math.hypot(boss.x - x, boss.y - y)).toBeLessThan(0.2);
  });

  it('sends its waves in turn, each through the gaps of the last, and counts them down', () => {
    const { w, boss } = arena(11, 3);
    const ev = record(w, ['lineStrike', 'lantern']);
    begin(w, boss, atk.id);
    step(w, seconds(atk.telegraph + L.waves * L.every + 1));
    const lines = ev.filter((x) => x.type === 'lineStrike').map((x) => x.e as { angle: number });
    expect(lines).toHaveLength(L.waves * L.spokes);
    const gap = (Math.PI * 2) / L.spokes;
    const phaseOf = (k: number): number => ((lines[k * L.spokes].angle % gap) + gap) % gap;
    for (let k = 1; k < L.waves; k++) expect(Math.abs(Math.abs(phaseOf(k) - phaseOf(k - 1)) - gap / 2)).toBeLessThan(0.01);
    expect(ev.filter((x) => x.type === 'lantern').map((x) => x.e.left)).toEqual([3, 2, 1, 0]);
  });

  it('always leaves room: a player in the middle of a gap, 3 m away, is never hit, and can walk to the next gap in time', () => {
    const { w, boss } = arena(11, 3);
    const ev = record(w, ['hit', 'telegraph']);
    begin(w, boss, atk.id);
    const speed = 5; // slower than any hero
    const gap = (Math.PI * 2) / L.spokes, r = 3.1;
    let at = 0, aim: number | null = null, seen = 0;
    w.player.x = boss.x + r;
    w.player.y = boss.y;
    for (let t = 0; t < seconds(atk.telegraph + L.waves * L.every + 1); t++) {
      const marks = ev.filter((x) => x.type === 'telegraph' && x.e.kind === 'line');
      if (marks.length > seen) {
        seen = marks.length;
        const a0 = marks[marks.length - 1].e.angle as number;
        aim = a0 + gap / 2 + Math.round((at - a0 - gap / 2) / gap) * gap;
      }
      // It waits for the last wave to land before it walks on.
      const landing = w.strikes.some((s) => s.timer < 0.02);
      if (aim !== null && !landing) at += Math.sign(aim - at) * Math.min(Math.abs(aim - at), (speed / r) * DT);
      w.player.x = boss.x + Math.cos(at) * r;
      w.player.y = boss.y + Math.sin(at) * r;
      step(w, 1);
    }
    expect(seen).toBe(L.waves * L.spokes);
    expect(hits(ev, w)).toBe(0);
  });

  it('hits once a wave, however many strips cross', () => {
    const { w, boss } = arena(11, 3);
    const ev = record(w, ['hit']);
    begin(w, boss, atk.id);
    for (let t = 0; t < seconds(atk.telegraph + L.waves * L.every + 0.6); t++) {
      w.player.x = boss.x + boss.radius + w.player.radius;
      w.player.y = boss.y;
      step(w, 1);
    }
    expect(hits(ev, w)).toBeLessThanOrEqual(L.waves);
    expect(hits(ev, w)).toBeGreaterThan(0);
  });

  it('comes a few seconds after he tears free', () => {
    const { w, boss } = arena(5, 1);
    boss.speedMul = 1;
    w.rooms.state[boss.roomIndex].phase = 'active';
    w.player.invuln = 1e9;
    while (boss.phase < 3) {
      applyDamage(w, boss, makePacket({ amount: 1e6, sourceTeam: TEAM_PLAYER, elements: [], critChance: 0, sourceX: 0, sourceY: 0 }));
      step(w, seconds(2.4));
    }
    let when = -1;
    for (let t = 0; t < seconds(10) && when < 0; t++) { if (boss.ai!.attack?.id === atk.id) when = t * DT; step(w, 1); }
    expect(when).toBeGreaterThan(1);
    expect(when).toBeLessThan(9);
  });
});

describe('the vine sweep', () => {
  it('starts on either side and says which', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed < 12; seed++) {
      const { w, boss } = arena(seed, 2);
      const ev = record(w, ['telegraph', 'enemyBeam']);
      begin(w, boss, 'atk.vine_sweep');
      const sign = ev.find((x) => x.type === 'telegraph' && x.e.kind === 'cone')!.e as { sweep: number; angle: number };
      expect(Math.abs(sign.sweep)).toBe(1);
      seen.add(sign.sweep);
      step(w, seconds(1.1));
      const b = ev.find((x) => x.type === 'enemyBeam')!.e as { x0: number; y0: number; x1: number; y1: number };
      const side = Math.sin(Math.atan2(b.y1 - b.y0, b.x1 - b.x0) - sign.angle);
      expect(Math.sign(side)).toBe(-sign.sweep);
    }
    expect(seen.size).toBe(2);
  });
});

describe('what he chooses', () => {
  const chosen = (phase: number, dist: number, n = 80): string[] => {
    const { w, boss, room } = arena(3, phase);
    w.player.invuln = 1e9;
    const out: string[] = [];
    let last = '';
    for (let t = 0; out.length < n && t < 200000; t++) {
      w.player.x = room.cx + dist;
      w.player.y = room.cy;
      for (const a of w.actors) if (a !== boss && a !== w.player && a.alive) w.killActor(a);
      for (const id of boss.ai!.cooldowns.keys()) boss.ai!.cooldowns.set(id, 0);
      if (boss.ai!.state === 'windup' && last !== 'windup') out.push(boss.ai!.attack!.id);
      last = boss.ai!.state;
      step(w, 1);
    }
    return out;
  };

  it('seldom does the same thing twice running', () => {
    const c = chosen(1, 6);
    const again = c.filter((id, i) => i && id === c[i - 1]).length / (c.length - 1);
    expect(again).toBeLessThan(0.12);
  });

  it('reaches out when the player is far and claws when it is near', () => {
    const far = chosen(1, 8.5), near = chosen(1, 3);
    const share = (c: string[], ids: string[]): number => c.filter((x) => ids.includes(x)).length / c.length;
    expect(share(far, ['atk.root_hunt', 'atk.bough_fall'])).toBeGreaterThan(0.35);
    expect(share(near, ['atk.warden_swipe'])).toBeGreaterThan(share(near, ['atk.root_hunt']));
  });
});
