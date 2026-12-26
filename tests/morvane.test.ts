import { describe, expect, it } from 'vitest';
import { BOSS_RULES, COMBAT } from '../src/data/balance';
import { getEnemy } from '../src/data/enemies';
import { inRingGap } from '../src/sim/arena';
import { meeting, phraseOf } from '../src/sim/bellAttacks';
import { begin, bossArena, hits, record, seconds } from './bossArena';
import { step } from './helpers';

/** Morvane's combat identity (docs/enemy-boss-overhaul/MORVANE.md). */
const ID = 'enemy.morvane';
const def = getEnemy(ID);
const attack = (id: string) => def.attacks.find((a) => a.id === id)!;
const M = BOSS_RULES.morvane;
const TAU = Math.PI * 2;
const WALK = 5.4;

describe('the phrases of the bell', () => {
  const toll = attack('atk.bell_toll');

  it('can be walked through at any distance, without a dash, whatever way the gaps turn', () => {
    const half = (toll.wave!.gapDeg * Math.PI) / 360;
    for (const phase of [1, 2, 3]) for (const side of [1, -1] as const) for (let d = 2; d <= 14; d += 0.5) {
      const line = phraseOf(phase, 0, side).map((t) => ({ angle: t.angle, at: t.at + (d - 0.4) / M.voices[t.voice].speed })).sort((a, b) => a.at - b.at);
      // From inside the first gap (the warning shows it), the angles one may stand at, narrowed by each toll in turn.
      let lo = -half, hi = half, last = 0;
      for (const t of line) {
        const walk = (WALK * (t.at - last)) / d;
        lo = Math.max(lo - walk, t.angle - half);
        hi = Math.min(hi + walk, t.angle + half);
        last = t.at;
        expect(hi, `phase ${phase} side ${side} at ${d} m`).toBeGreaterThan(lo);
      }
    }
  });

  it('opens two tolls that meet inside the wave at the same angle', () => {
    let met = 0;
    for (const phase of [1, 2, 3]) {
      const line = phraseOf(phase, 0.4, 1);
      for (const a of line) for (const b of line) {
        if (a.voice !== 'low' || b.voice !== 'high' || b.at <= a.at || meeting(b.at - a.at) >= M.reach) continue;
        met++;
        expect(b.angle).toBeCloseTo(a.angle, 9);
      }
      expect(new Set(line.map((t) => t.voice)).size).toBe(2);
      expect(new Set(line.map((t) => t.angle)).size).toBeGreaterThan(1);
    }
    expect(met).toBeGreaterThan(1);
  });

  it('are tolled as written, and the warning ring opens where the first one will', () => {
    for (const phase of [1, 2, 3]) {
      const { w, boss } = bossArena(ID, 4242, phase);
      const ev = record(w, ['telegraph', 'ringWave']);
      begin(w, boss, toll.id);
      const ring = ev.find((x) => x.type === 'telegraph')!.e as { gaps?: number[] };
      expect(ring.gaps).toHaveLength(toll.wave!.gaps);
      const seen = new Map<number, number[]>();
      for (let i = 0; i < seconds(6); i++) { step(w, 1); for (const v of w.waves) if (!seen.has(v.id)) seen.set(v.id, [...v.gapAngles]); }
      const rung = ev.filter((x) => x.type === 'ringWave');
      const line = M.phrases[phase - 1];
      expect(rung.map((x) => x.e.voice)).toEqual(line.map((n) => n[1]));
      rung.forEach((x, i) => expect(x.at - rung[0].at).toBeCloseTo(line[i][0] - line[0][0], 1));
      expect([...seen.values()][0]).toEqual(ring.gaps);
    }
  });

  it('leave a common Carillon as it was', () => {
    const { w } = bossArena(ID);
    const ev = record(w, ['ringWave']);
    const bell = w.spawnEnemy('enemy.carillon', w.player.x - 4, w.player.y);
    bell.ai!.state = 'chase';
    begin(w, bell, bell.def!.attacks[0].id);
    step(w, seconds(1.6));
    expect(ev.filter((x) => x.e.heavy === false && x.e.voice === undefined).length).toBeGreaterThan(0);
  });
});

describe('the bell on its chain', () => {
  const atk = attack('atk.bell_throw');
  it('strikes its strip once going and once coming back, and shows the clapper meanwhile', () => {
    const run = (side: number): number => {
      const { w, boss } = bossArena(ID);
      const ev = record(w, ['hit', 'bellThrow']);
      begin(w, boss, atk.id);
      const c = Math.cos(boss.facing), s = Math.sin(boss.facing);
      const stand = (): void => { w.player.x = boss.x + c * 6 - s * side; w.player.y = boss.y + s * 6 + c * side; };
      for (let i = 0; i < seconds(atk.telegraph + 0.2); i++) { stand(); step(w, 1); }
      const out = hits(ev, w);
      expect(boss.coreExposed).toBeGreaterThan(0);
      for (let i = 0; i < seconds(M.chain.back + 0.2); i++) { stand(); step(w, 1); }
      expect(ev.filter((x) => x.type === 'bellThrow')).toHaveLength(1);
      expect(hits(ev, w)).toBe(out * 2);
      return out;
    };
    const half = atk.width! / 2;
    expect(run(0)).toBe(1);
    expect(run(half + 0.35)).toBe(1);
    expect(run(half + 0.6)).toBe(0);
  });
});

describe('the resonance', () => {
  const atk = attack('atk.resonance');
  it('strikes every other band, then the ones between, and nothing outside what it warned', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { w, boss, room } = bossArena(ID, seed, 2);
      const ev = record(w, ['telegraph', 'lineStrike']);
      begin(w, boss, atk.id);
      step(w, seconds(atk.telegraph + M.resonance.beat * M.resonance.beats + 0.1));
      const lands = ev.filter((x) => x.type === 'lineStrike');
      const beats = [...new Set(lands.map((x) => x.at.toFixed(2)))].map((t) => lands.filter((x) => x.at.toFixed(2) === t));
      expect(beats).toHaveLength(M.resonance.beats);
      const place = (x: (typeof lands)[number]): string => `${(x.e.x as number).toFixed(1)},${(x.e.y as number).toFixed(1)}`;
      const a = beats[0].map(place), b = beats[1].map(place);
      expect(a.some((p) => b.includes(p))).toBe(false);
      expect(beats[2].map(place)).toEqual(a);
      // Together the two beats cover the room, with less than one band left at its edges.
      expect((a.length + b.length) * M.resonance.band).toBeGreaterThan(Math.min(room.w, room.h) - M.resonance.band);
      for (const x of lands) expect(ev.some((t) => t.type === 'telegraph' && t.e.kind === 'line' && t.e.x === x.e.x && t.e.y === x.e.y && t.e.radius === x.e.length && t.e.width === x.e.width)).toBe(true);
    }
  });

  it('spares whoever steps with it, and catches whoever stays', () => {
    const run = (dance: boolean): number => {
      const { w, boss } = bossArena(ID, 7, 2);
      const ev = record(w, ['hit', 'telegraph']);
      begin(w, boss, atk.id);
      const total = seconds(atk.telegraph + M.resonance.beat * (M.resonance.beats - 1) + 0.2);
      let strips = ev.filter((x) => x.e.kind === 'line');
      const p = w.player, first = strips[0].e as { angle: number };
      const axis = first.angle === 0 ? 'y' : 'x', band = M.resonance.band;
      const inside = (): Record<string, unknown> | undefined => strips.map((s) => s.e).find((s) => Math.abs((s[axis] as number) - p[axis]) < band / 2 + p.radius && w.strikes.some((k) => k.id === s.id));
      p[axis] = (strips[1].e[axis] as number) + band;
      for (let i = 0; i < total; i++) {
        strips = ev.filter((x) => x.e.kind === 'line');
        const s = dance ? inside() : undefined;
        if (s) p[axis] += (p[axis] >= (s[axis] as number) ? 1 : -1) * WALK / 60;
        step(w, 1);
      }
      return hits(ev, w);
    };
    expect(run(true)).toBe(0);
    expect(run(false)).toBe(1);
  });
});

describe('the hush', () => {
  const atk = attack('atk.hush');
  it('opens the wave exactly where the warning left the floor bare, within reach on foot', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { w, boss } = bossArena(ID, seed, 3);
      const ev = record(w, ['telegraph', 'hush', 'ringWave']);
      begin(w, boss, atk.id);
      const cone = ev.find((x) => x.type === 'telegraph' && x.e.kind === 'cone')!.e as { angle: number; arcDeg: number; duration: number };
      const from = Math.atan2(w.player.y - boss.y, w.player.x - boss.x), d = Math.hypot(w.player.x - boss.x, w.player.y - boss.y);
      step(w, seconds(cone.duration) + 1);
      expect(w.waves).toHaveLength(1);
      const wave = w.waves[0], half = (cone.arcDeg * Math.PI) / 360;
      for (let k = 0; k < 360; k++) {
        const ang = (k / 360) * TAU, warned = Math.abs(Math.atan2(Math.sin(ang - cone.angle), Math.cos(ang - cone.angle))) < half;
        const edge = Math.abs(Math.abs(Math.atan2(Math.sin(ang - cone.angle), Math.cos(ang - cone.angle))) - half) < 0.02;
        if (!edge) expect(inRingGap(wave, ang)).toBe(!warned);
      }
      const turn = Math.abs(Math.atan2(Math.sin(wave.gapAngles[0] - from), Math.cos(wave.gapAngles[0] - from))) - wave.gapHalf;
      expect((turn * d) / WALK).toBeLessThan(cone.duration + (d - 1) / wave.speed);
      expect(ev.filter((x) => x.type === 'hush').map((x) => x.e.state)).toEqual(['still', 'toll']);
    }
  });

  it('comes first a while into the last phase', () => {
    const { w, boss } = bossArena(ID, 5, 2);
    expect(atk.phases).toEqual([3]);
    w.rooms.beginBossPhase(boss);
    expect(boss.phase).toBe(3);
    expect(boss.ai!.cooldowns.get(atk.id)!).toBeGreaterThan(w.time + M.hush.after);
  });
});

describe('Morvane', () => {
  it('warns of every new blow for longer than the minimum', () => {
    for (const id of ['atk.bell_throw', 'atk.resonance', 'atk.hush']) expect(attack(id).telegraph * 0.85, id).toBeGreaterThanOrEqual(COMBAT.bossMinTelegraph);
    expect(M.chain.back).toBeGreaterThanOrEqual(0.7);
    expect(M.resonance.beat).toBeGreaterThanOrEqual(0.9);
  });

  it('takes everything back when it falls or changes phase', () => {
    for (const id of ['atk.bell_toll', 'atk.bell_throw', 'atk.resonance', 'atk.hush']) {
      const { w, boss } = bossArena(ID, 9, 3);
      begin(w, boss, id);
      step(w, seconds(attack(id).telegraph * 0.85 + 0.1));
      w.killActor(boss);
      w.rooms.clearEnemyThreats();
      const ev = record(w, ['ringWave', 'lineStrike', 'hit']);
      step(w, seconds(5));
      expect(ev.filter((x) => x.type !== 'hit'), id).toHaveLength(0);
      expect(hits(ev, w), id).toBe(0);
    }
  });

  it('fights the same fight twice from the same seed', () => {
    const run = (): string => {
      const { w, boss } = bossArena(ID, 31, 3);
      const ev = record(w, ['enemyAttack', 'ringWave', 'lineStrike']);
      boss.ai!.cooldowns.clear();
      step(w, seconds(30));
      return JSON.stringify(ev);
    };
    expect(run()).toBe(run());
  });
});
