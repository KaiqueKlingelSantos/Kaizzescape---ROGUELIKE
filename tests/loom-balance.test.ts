import { describe, expect, it } from 'vitest';
import { applyDamage, hasStatus, makePacket } from '../src/combat/damage';
import { COMBAT } from '../src/data/balance';
import { REACTIONS, STATUS_INDEX, type StatusId } from '../src/data/elements';
import { DMG_GUARANTEED_CRIT, TEAM_PLAYER, type Actor, type DamagePacket } from '../src/sim/types';
import { getSigil, SIGILS } from '../src/data/sigils';
import { compileLoom } from '../src/magic/compiler';
import type { World } from '../src/sim/world';
import { makeWorld, readyEnemy, record, step } from './helpers';
import { loomOf, simulateLoom } from './loomSim';

/** Rules that keep the Loom's strongest combinations in reach of the others (docs/specs/LOOM_2.md, stage 1). */
const ECLIPSE = REACTIONS.find((r) => r.id === 'eclipse')!.damageMul;
interface Hit { targetId: number; amount: number }
interface Reaction { id: string; lead: boolean }

function dummies(w: World, n: number, spacing = 0.7): Actor[] {
  return Array.from({ length: n }, (_, i) => {
    const a = readyEnemy(w, 'enemy.thornling', 3 + (i % 3) * spacing, (Math.floor(i / 3) - 0.5) * spacing);
    a.def = { ...a.def!, resist: {}, attacks: [], knockbackResist: 1 };
    a.hp = a.maxHp = a.poise = a.maxPoise = 1e12;
    a.armor = 0;
    a.ai!.state = 'stagger';
    a.ai!.timer = 1e9;
    return a;
  });
}
const give = (foes: Actor[], s: StatusId, stacks = 1) => { for (const a of foes) { a.status.time[STATUS_INDEX[s]] = 5; a.status.stacks[STATUS_INDEX[s]] = stacks; } };
const strike = (w: World, foes: Actor[], p: Partial<DamagePacket>, amount = 10) => { for (const a of foes) applyDamage(w, a, makePacket({ amount, sourceTeam: TEAM_PLAYER, ...p })); };
function fresh(character = 'char.kaizz') {
  const w = makeWorld(4242, { character });
  w.hitStopEnabled = false;
  return w;
}

describe('a reaction set off by several foes at once', () => {
  it.each([
    ['toxicBlaze', 'poisoned', 'fire'], ['eclipse', 'cursed', 'light'], ['wildfire', 'rooted', 'fire'],
    ['arcaneDetonation', 'marked', 'nature'], ['superconduct', 'shocked', 'ice'], ['steamBurst', 'burning', 'ice'],
  ] as const)('%s bursts once over the pack, however many foes set it off', (id, status, element) => {
    const w = fresh();
    const foes = dummies(w, 6);
    step(w, 1);
    give(foes, status);
    // The arcs of a Shocked foe are another rule: only the reaction is counted here.
    strike(w, foes, { elements: [element] });
    w.reactionQueue.splice(0, w.reactionQueue.length, ...w.reactionQueue.filter((q) => q.kind === 'reaction'));
    const ev = record(w, ['hit', 'reaction']);
    step(w, 1);
    expect((ev.reaction as Reaction[]).map((r) => r.id)).toEqual(Array(6).fill(id));
    expect((ev.reaction as Reaction[]).map((r) => r.lead)).toEqual([true, false, false, false, false, false]);
    const burst = (ev.hit as Array<Hit & { dot: boolean }>).filter((h) => !h.dot);
    for (const a of foes) expect(burst.filter((h) => h.targetId === a.id)).toHaveLength(1);
    expect(w.run.reactions).toBe(6);
  });

  it('gives each foe the strongest burst that reaches it', () => {
    const w = fresh();
    const [weak, strong, far] = dummies(w, 3, 1.5);
    step(w, 1);
    give([weak, strong], 'cursed');
    applyDamage(w, weak, makePacket({ amount: 10, sourceTeam: TEAM_PLAYER, elements: ['light'] }));
    applyDamage(w, strong, makePacket({ amount: 30, sourceTeam: TEAM_PLAYER, elements: ['light'] }));
    const ev = record(w, ['hit']);
    step(w, 1);
    const got = (ev.hit as Hit[]).filter((h) => h.targetId === far.id);
    expect(got).toHaveLength(1);
    expect(got[0].amount).toBeCloseTo(30 * ECLIPSE * COMBAT.reactionSplash, 5);
  });

  it('is as strong as the spell, not as lucky: the critical hit and the curse that set it off are not multiplied in again', () => {
    const w = fresh();
    const [a, b] = dummies(w, 2);
    step(w, 1);
    give([a], 'cursed');
    applyDamage(w, a, makePacket({ amount: 10, sourceTeam: TEAM_PLAYER, elements: ['light'], flags: DMG_GUARANTEED_CRIT, critMul: 2 }));
    const ev = record(w, ['hit']);
    step(w, 1);
    expect((ev.hit as Hit[]).find((h) => h.targetId === b.id)!.amount).toBeCloseTo(10 * ECLIPSE * COMBAT.reactionSplash, 5);
  });

  it('strikes the foe that set it off in full and the others with a part of it', () => {
    const w = fresh();
    const [a, b] = dummies(w, 2);
    step(w, 1);
    give([a], 'burning');
    applyDamage(w, a, makePacket({ amount: 10, sourceTeam: TEAM_PLAYER, elements: ['ice'] }));
    const ev = record(w, ['hit']);
    step(w, 1);
    const on = (id: number) => (ev.hit as Hit[]).find((h) => h.targetId === id)!.amount;
    expect(on(b.id) / on(a.id)).toBeCloseTo(COMBAT.reactionSplash, 5);
  });

  it('Steam Burst cannot hold a foe: it is stunned again only after a pause', () => {
    const w = fresh();
    const [a] = dummies(w, 1);
    let stunned = 0;
    for (let t = 0; t < 60 * 10; t++) {
      if (t % 24 === 0) { a.status.time[STATUS_INDEX.burning] = 4; a.reactionCd = 0; applyDamage(w, a, makePacket({ amount: 1, sourceTeam: TEAM_PLAYER, elements: ['ice'], chillBonus: -1 })); }
      step(w, 1);
      if (hasStatus(a, 'stunned')) stunned++;
    }
    expect(stunned).toBeGreaterThan(60);
    expect(stunned / 600).toBeLessThan(0.35);
  });

  it('two different reactions in one tick still both land', () => {
    const w = fresh();
    const [a, b] = dummies(w, 2);
    step(w, 1);
    give([a], 'cursed');
    give([b], 'poisoned', 3);
    strike(w, [a], { elements: ['light'] });
    strike(w, [b], { elements: ['fire'] });
    const ev = record(w, ['hit']);
    step(w, 1);
    expect((ev.hit as Array<Hit & { dot: boolean }>).filter((h) => !h.dot && h.targetId === a.id)).toHaveLength(2);
  });

  it('Shatter strikes each frozen foe itself and splashes each foe once', () => {
    const w = fresh();
    const foes = dummies(w, 4);
    step(w, 1);
    give(foes, 'frozen');
    strike(w, foes, { elements: ['blood'] });
    const ev = record(w, ['hit']);
    step(w, 1);
    for (const a of foes) expect((ev.hit as Array<Hit & { dot: boolean }>).filter((h) => !h.dot && h.targetId === a.id)).toHaveLength(2);
  });

  it('heals Vessa once, not once per foe', () => {
    const w = fresh('char.vessa');
    const foes = dummies(w, 4);
    step(w, 1);
    give(foes, 'bleeding');
    w.player.hp = 20;
    strike(w, foes, { elements: ['shadow'] });
    const ev = record(w, ['trait']);
    step(w, 1);
    expect((ev.trait as Array<{ kind: string }>).filter((t) => t.kind === 'bloodHeal')).toHaveLength(1);
  });
});

describe('damage bonuses in one cast', () => {
  const mul = (text: string) => compileLoom(loomOf(text).map(getSigil)).casts[0].nodes[0].mods.damageMul;

  it('add up: a second Overcharge gives what the first gave', () => {
    expect(mul('overcharge spark_bolt')).toBeCloseTo(1.85);
    expect(mul('overcharge overcharge spark_bolt')).toBeCloseTo(2.7);
    expect(mul('blood_tithe empower conversion fire spark_bolt')).toBeCloseTo(1 + 0.6 + 0.4 + 0.15);
  });

  it('a cost written as "copies deal 85 %" still multiplies the result', () => {
    expect(mul('multishot spark_bolt')).toBeCloseTo(0.85);
    expect(mul('multishot overcharge spark_bolt')).toBeCloseTo(0.85 * 1.85);
  });

  it('never fall to nothing, however many Quick Hands are woven', () => {
    expect(mul(`${'quick_hands '.repeat(12)}spark_bolt`)).toBeGreaterThan(0);
  });

  it('every modifier that promises "+X% damage" is a bonus that adds up', () => {
    for (const s of SIGILS.filter((x) => x.kind === 'modifier')) {
      const said = /([+−])(\d+)% damage/.exec(s.description);
      expect(s.mod!.damageBonus ?? 0, s.id).toBeCloseTo(said ? (Number(said[2]) / 100) * (said[1] === '−' ? -1 : 1) : 0);
    }
  });
});

describe('Brann with Lightning', () => {
  it('damage passed along his chains does not discharge Shocked foes: one hit cannot feed itself', () => {
    const w = fresh('char.brann');
    const foes = dummies(w, 3);
    step(w, 1);
    w.traits.bound.push(...foes.map((a) => a.id));
    w.traits.boundTimer = 4;
    give(foes, 'shocked');
    const ev = record(w, ['hit']);
    applyDamage(w, foes[0], makePacket({ amount: 10, sourceTeam: TEAM_PLAYER }));
    expect(hasStatus(foes[1], 'shocked')).toBe(true);
    step(w, 8); // few ticks: the bug doubled the number of hits every tick
    // The hit and its two shares, then one arc to two foes with two shares each.
    expect(ev.hit).toHaveLength(3 + 2 * 3);
    expect(w.reactionQueue).toHaveLength(0);
  });
});

describe('known extremes stay where they were left', () => {
  // The strongest Looms the probe found before the rules above, against the same delivery alone. Bounds are generous:
  // they catch a rule that breaks, not a number that moves. Tuning is judged with `npm run probe:loom`.
  const times = (text: string, pack: boolean, hero?: string) => {
    const o = { pack, warm: 4, duration: 8, hero, dashEvery: hero ? 120 : 0, distance: hero ? 3 : 5 };
    return simulateLoom(loomOf(text), o).dps / simulateLoom(loomOf(text.split(' ').at(-1)!), { pack, warm: 4, duration: 8 }).dps;
  };
  it.each([
    ['arcane light blood_tithe glyph_mine', 6], ['shadow light heavy_orb', 9], ['poison fire mire_field', 4],
    ['overcharge overcharge overcharge rune_burst', 2.5],
  ])('%s, against a pack', (text, most) => {
    expect(times(text, true)).toBeLessThan(most);
  });
  it('a pack chained by Brann under Lightning', () => {
    expect(times('lightning arc_chain', true, 'char.brann')).toBeLessThan(5);
  });
});
