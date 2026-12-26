import { describe, expect, it } from 'vitest';
import { applyDamage } from '../src/combat/damage';
import { BOSS_RULES } from '../src/data/balance';
import { getEnemy } from '../src/data/enemies';
import { ruleState } from '../src/sim/enemyRules';
import { schoolAfter, schoolDue, tearPage } from '../src/sim/library';
import type { Actor, TelegraphShape } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { begin, bossArena, hits, only, record, seconds, type Heard } from './bossArena';
import { DT, step } from './helpers';
import { makePacket } from '../src/combat/damage';

const L = BOSS_RULES.archivist;
const ID = 'enemy.archivist', READS = ['atk.school_fire', 'atk.school_ice', 'atk.school_storm'];
const def = getEnemy(ID);
const strike = (w: World, a: Actor, amount: number): void => { applyDamage(w, a, makePacket({ amount, sourceTeam: 0, elements: [], sourceX: a.x, sourceY: a.y, knockback: 0, flags: 0 })); };

function library(phase = 1, seed = 4242) {
  const s = bossArena(ID, seed, phase);
  s.boss.maxHp = s.boss.hp = 1e6;
  s.boss.poise = 1e12;
  only(s.boss, '');
  return s;
}
/** Leaves only the reads to choose. */
const reading = (a: Actor): void => { for (const atk of a.def!.attacks) a.ai!.cooldowns.set(atk.id, atk.grimoire ? 0 : 1e9); };
const until = (w: World, ok: () => boolean, max = 900): void => { for (let i = 0; i < max && !ok(); i++) step(w, 1); expect(ok()).toBe(true); };
const interrupt = (w: World, boss: Actor): void => { strike(w, boss, (boss.maxHp * L.interruptFraction * 1.05) / (1 - def.armor)); };
const windup = (boss: Actor): boolean => boss.ai!.state === 'windup' && !!boss.ai!.attack?.grimoire;
const lines = (ev: Heard[]): Array<TelegraphShape & { at: number }> => ev.filter((e) => e.type === 'telegraph' && e.e.kind === 'line').map((e) => ({ ...(e.e as unknown as TelegraphShape), at: e.at }));

describe('Torn pages', () => {
  it('a torn school is not read again in this chapter, and the others keep their order', () => {
    const { w, boss } = library();
    reading(boss);
    until(w, () => windup(boss));
    expect(boss.ai!.attack!.id).toBe(READS[0]);
    interrupt(w, boss);
    const ev = record(w, ['grimoire']);
    for (let i = 0; i < seconds(26); i++) { step(w, 1); w.player.hp = 1e6; }
    const read = ev.filter((e) => e.e.state === 'read').map((e) => e.e.school);
    expect(read.length).toBeGreaterThanOrEqual(5);
    read.forEach((s, i) => expect(s).toBe(i % 2 === 0 ? 1 : 2));
  });

  it('with all three torn the book is blank: a longer rest, the core open, then every page is back', () => {
    const { w, boss } = library();
    const ev = record(w, ['grimoire']);
    for (let k = 0; k < 3; k++) {
      reading(boss);
      until(w, () => windup(boss));
      interrupt(w, boss);
      expect(boss.ai!.state).toBe('stagger');
      expect(boss.ai!.timer).toBeCloseTo(k < 2 ? L.interruptStagger : L.blank.rest, 5);
    }
    expect(ev.filter((e) => e.e.state === 'blank')).toHaveLength(1);
    expect(boss.coreExposed).toBeCloseTo(L.blank.core, 5);
    step(w, seconds(L.blank.rest + 0.2));
    expect(ruleState(boss).torn).toBe(0);
    expect(ev.filter((e) => e.e.state === 'rewritten')).toHaveLength(1);
  });

  it('losing its balance during a longer rest never shortens it', () => {
    const { w, boss } = library();
    ruleState(boss).torn = 0b110;
    reading(boss);
    until(w, () => windup(boss));
    interrupt(w, boss);
    step(w, 30);
    const left = boss.ai!.timer, open = boss.coreExposed;
    w.staggerActor(boss);
    expect(boss.ai!.timer).toBeCloseTo(left, 6);
    expect(boss.coreExposed).toBeCloseTo(open, 6);
  });

  it('a new phase opens a whole book', () => {
    const { w, boss } = library();
    tearPage(w, boss, 1);
    expect(ruleState(boss).torn).toBe(0b010);
    strike(w, boss, 1e9);
    step(w, 5);
    expect(boss.phase).toBe(2);
    expect(ruleState(boss).torn).toBe(0);
    // Each chapter opens on another page.
    expect(schoolDue(boss)).toBe(1);
  });
});

describe('The footnote', () => {
  it('is the next school still in the book, and none when a single page is left', () => {
    expect([0, 1, 2].map((s) => schoolAfter(s, 0))).toEqual([1, 2, 0]);
    expect(schoolAfter(0, 0b010)).toBe(2);
    expect(schoolAfter(0, 0b110)).toBe(-1);
  });

  it('follows a read of phase 2 after its own warning, and never one of phase 1 or a torn one', () => {
    for (const [phase, torn, notes] of [[1, false, 0], [2, false, 1], [2, true, 0]] as const) {
      const { w, boss } = library(phase);
      const ev = record(w, ['grimoire']);
      begin(w, boss, READS[0]);
      if (torn) interrupt(w, boss);
      step(w, seconds(3.2));
      const cast = ev.find((e) => e.e.state === 'cast'), warned = ev.filter((e) => e.e.state === 'note'), landed = ev.filter((e) => e.e.state === 'noteCast');
      expect(warned).toHaveLength(notes);
      expect(landed).toHaveLength(notes);
      if (!notes) continue;
      expect(warned[0].e.school).toBe(1);
      expect(warned[0].at).toBeGreaterThanOrEqual(cast!.at - 1e-9);
      expect(landed[0].at - warned[0].at).toBeGreaterThan(L.note.warn - 0.05);
    }
  });
});

describe('The ruled page', () => {
  it('strikes on the lines and not between them, and the second set crosses the first', () => {
    for (const [off, n] of [[0, 1], [L.ruled.apart / 2, 0]] as const) {
      const { w, boss } = library();
      ruleState(boss).readIndex = 2;
      w.player.x = boss.x + 3;
      const ev = record(w, ['telegraph', 'hit']);
      begin(w, boss, READS[2]);
      until(w, () => lines(ev).length > 0);
      const first = lines(ev);
      expect(first).toHaveLength(L.ruled.count);
      const a = first[0].angle;
      for (const l of first) { expect(l.angle).toBeCloseTo(a, 6); expect(l.duration).toBeGreaterThanOrEqual(L.strikeTelegraph - 1e-6); }
      w.player.x += -Math.sin(a) * off; w.player.y += Math.cos(a) * off;
      step(w, seconds(L.strikeTelegraph) + 2);
      expect(hits(ev, w)).toBe(n);
      const second = lines(ev).slice(L.ruled.count);
      expect(second).toHaveLength(L.ruled.count);
      expect(Math.abs(Math.cos(second[0].angle - a))).toBeLessThan(1e-6);
    }
  });
});

describe('The correction', () => {
  const run = (turn: boolean) => {
    const { w, boss } = library();
    w.player.x = boss.x + 6; w.player.y = boss.y - 5;
    const ev = record(w, ['telegraph', 'hit']);
    only(boss, 'atk.correction');
    let warned = 0;
    for (let i = 0; i < 600 && !hits(ev, w) && !(warned && boss.ai!.state === 'recover'); i++) {
      if (boss.ai!.state === 'windup') warned++;
      step(w, 1, turn && warned > 6 ? { moveX: 1, moveY: 0 } : { moveX: 0, moveY: 1 });
    }
    return { ev, w };
  };
  it('crosses out the way the player was running: straight on is hit, stepping aside is not', () => {
    const straight = run(false);
    const [l] = lines(straight.ev);
    expect(Math.abs(Math.sin(l.angle))).toBeGreaterThan(0.99);
    expect(hits(straight.ev, straight.w)).toBe(1);
    expect(hits(run(true).ev, straight.w)).toBe(0);
  });
});

describe('The turned page', () => {
  /** The room swept with `torn` pages missing; the player stands wherever `place` puts them as each pass is warned. */
  function sweep(torn: number, inGap: boolean, seed = 4242) {
    const { w, room, boss } = library(3, seed);
    ruleState(boss).torn = torn;
    const ev = record(w, ['hit', 'pageTurn', 'telegraph']);
    const from = { x: w.player.x, y: w.player.y };
    begin(w, boss, 'atk.page_turn');
    const page = ruleState(boss).page!;
    let passes = 0, far = 0, seen = -1;
    for (let i = 0; i < seconds(14) && ruleState(boss).page; i++) {
      if (page.pass !== seen) {
        seen = page.pass;
        passes++;
        const across = page.axis === 'x' ? w.player.y : w.player.x;
        const near = [...page.gaps].sort((a, b) => Math.abs(a - across) - Math.abs(b - across))[0];
        far = Math.max(far, Math.abs(near - across));
        if (inGap) { if (page.axis === 'x') w.player.y = near; else w.player.x = near; }
        else { w.player.x = from.x; w.player.y = from.y; if (page.gaps.some((g) => Math.abs(g - (page.axis === 'x' ? from.y : from.x)) < L.page.gap / 2 + 0.5)) { if (page.axis === 'x') w.player.y = page.gaps[0] + L.page.gap / 2 + 1; else w.player.x = page.gaps[0] + L.page.gap / 2 + 1; } }
      }
      step(w, 1);
    }
    return { w, room, boss, ev, page, passes, far };
  }
  const count = (m: number): number => [0, 1, 2].filter((i) => m & (1 << i)).length;

  it('has one hole, and one more for each torn page; it passes twice and spares whoever stands in a hole', () => {
    for (const torn of [0, 0b001, 0b101]) {
      const s = sweep(torn, true);
      expect(s.page.gaps).toHaveLength(1 + count(torn));
      expect(s.passes).toBe(2);
      expect(hits(s.ev, s.w)).toBe(0);
    }
  });

  it('hurts whoever is not in one once a pass', () => {
    const s = sweep(0, false);
    expect(hits(s.ev, s.w)).toBe(2);
  });

  it('keeps a hole within a walk of the player, on many seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = sweep(0, true, seed);
      expect(s.far).toBeLessThanOrEqual(L.page.near[0] + 1e-6);
      for (const g of s.page.gaps) {
        const lo = s.page.axis === 'x' ? s.room.y : s.room.x, size = s.page.axis === 'x' ? s.room.h : s.room.w;
        expect(g).toBeGreaterThanOrEqual(lo + L.page.gap / 2);
        expect(g).toBeLessThanOrEqual(lo + size - L.page.gap / 2);
      }
    }
  });

  it('falls when the Archivist is thrown off balance or dies', () => {
    for (const how of ['stagger', 'die']) {
      const { w, boss } = library(3);
      begin(w, boss, 'atk.page_turn');
      until(w, () => boss.ai!.state === 'active');
      step(w, 20);
      expect(ruleState(boss).page).not.toBeNull();
      if (how === 'die') w.killActor(boss);
      else w.staggerActor(boss);
      step(w, 2);
      expect(ruleState(boss).page).toBeNull();
    }
  });
});

it('the same seed gives the same fight', () => {
  const play = () => {
    const { w, boss } = bossArena(ID, 77, 3);
    boss.maxHp = boss.hp = 1e6;
    const out: string[] = [];
    let prev = '';
    for (let i = 0; i < seconds(40); i++) {
      step(w, 1);
      const now = `${boss.ai!.state} ${boss.ai!.attack?.id}`;
      if (now !== prev) out.push(`${i} ${now}`);
      prev = now;
    }
    return out.join('\n') + w.player.hp;
  };
  expect(play()).toBe(play());
  expect(DT).toBeCloseTo(1 / 60, 9);
});
