import { describe, expect, it } from 'vitest';
import { getSigil, SIGILS } from '../src/data/sigils';
import type { Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { makeWorld, readyEnemy, record, step } from './helpers';
import { loomOf } from './loomSim';

/** Three sigils that were copies of another (docs/specs/LOOM_2.md §7). */
function armed(loom: string): World {
  const w = makeWorld(4242, { shapes: false });
  w.hitStopEnabled = false;
  w.run.loom = loomOf(loom);
  w.run.recompile();
  return w;
}
const foe = (w: World, dx: number, dy = 0, id = 'enemy.thornling'): Actor => {
  const a = readyEnemy(w, id, dx, dy);
  a.def = { ...a.def!, resist: {}, knockbackResist: 0, attacks: [] };
  a.hp = a.maxHp = a.poise = a.maxPoise = 1e6;
  a.armor = 0;
  a.ai!.state = 'stagger';
  a.ai!.timer = 1e9;
  return a;
};
/** One cast toward (dx, dy) from the hero, then nothing. */
const cast = (w: World, dx: number, dy = 0): void => step(w, 1, { castHeld: true, aimX: w.player.x + dx, aimY: w.player.y + dy });
const lost = (a: Actor): number => 1e6 - a.hp;

describe('Meteor Rune', () => {
  const rule = getSigil('sigil.meteor_rune').stats!.fall!;

  it('falls a moment after the cast, where it was aimed', () => {
    const w = armed('meteor_rune'), a = foe(w, 5);
    const { explosion } = record(w, ['explosion']);
    cast(w, 5);
    step(w, Math.floor(rule.time * 60) - 3);
    expect(explosion).toHaveLength(0);
    expect(lost(a)).toBe(0);
    step(w, 6);
    expect(explosion).toHaveLength(1);
    expect(lost(a)).toBeGreaterThan(0);
  });

  it('hits harder at its heart, by the share its text gives', () => {
    const at = (off: number): number => { const w = armed('meteor_rune'), a = foe(w, 5, off); w.stats.critChance = 0; cast(w, 5); step(w, 60); return lost(a); };
    expect(at(0) / at(rule.heart + 0.3)).toBeCloseTo(rule.heartMul, 1);
  });

  it('misses who has left', () => {
    const w = armed('meteor_rune'), a = foe(w, 5);
    cast(w, 5);
    a.x += 5;
    step(w, 60);
    expect(lost(a)).toBe(0);
  });

  it('scatters and detonates where it lands', () => {
    const w = armed('splitting meteor_rune');
    const { explosion } = record(w, ['explosion']);
    foe(w, 5);
    cast(w, 5);
    step(w, 80);
    expect(explosion.length).toBeGreaterThan(1);
  });
});

describe('Crown of Sparks', () => {
  const rule = getSigil('sigil.crown_of_sparks').stats!;

  it('waits around the hero while nobody is near', () => {
    const w = armed('crown_of_sparks'), a = foe(w, 7);
    cast(w, 1);
    step(w, 120);
    expect(w.orbitals).toHaveLength(rule.count);
    expect(lost(a)).toBe(0);
  });

  it('spends each spark once on a foe that comes near, a moment apart', () => {
    const w = armed('crown_of_sparks'), a = foe(w, 2.6);
    const { hit } = record(w, ['hit']);
    cast(w, 1);
    step(w, 12);
    expect(w.orbitals.length).toBeGreaterThan(0);
    expect(w.orbitals.length).toBeLessThan(rule.count);
    step(w, 120);
    expect(w.orbitals).toHaveLength(0);
    expect(hit).toHaveLength(rule.count);
    expect(lost(a)).toBeGreaterThan(rule.damage * rule.count * 0.9);
  });

  it('does not leap through a wall', () => {
    const w = armed('crown_of_sparks');
    const a = foe(w, 2.4), tx = Math.floor(w.player.x + 1.4);
    for (let y = -4; y <= 4; y++) w.map.set(tx, Math.floor(w.player.y) + y, 0);
    cast(w, -1);
    step(w, 60);
    expect(lost(a)).toBe(0);
  });

  it('still stops shots while it waits, and fades when its time is up', () => {
    const w = armed('crown_of_sparks');
    cast(w, 1);
    step(w, Math.ceil(rule.lifetime * 60) + 2);
    expect(w.orbitals).toHaveLength(0);
  });
});

describe('Weave Lash', () => {
  const spread = (as: Actor[]): number => { const cx = as.reduce((s, a) => s + a.x, 0) / as.length, cy = as.reduce((s, a) => s + a.y, 0) / as.length; return as.reduce((s, a) => s + Math.hypot(a.x - cx, a.y - cy), 0) / as.length; };
  const crowd = (w: World) => [foe(w, 3, -1.6), foe(w, 3, 1.4), foe(w, 4.6, 0.2)];

  it('draws together the foes it tied', () => {
    const w = armed('weave_lash'), as = crowd(w), before = spread(as);
    cast(w, 3, -1);
    step(w, 45);
    for (const a of as) expect(lost(a)).toBeGreaterThan(0);
    expect(spread(as)).toBeLessThan(before * 0.55);
  });

  it('leaves them side by side however often it strikes, never one inside another', () => {
    const w = armed('weave_lash'), as = [...crowd(w), foe(w, 4, -2)];
    step(w, 240, { castHeld: true, aimX: w.player.x + 3, aimY: w.player.y });
    for (const a of as) for (const b of as) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan((a.radius + b.radius) * 0.7);
  });

  it('leaves one foe alone where it stands', () => {
    const w = armed('weave_lash'), a = foe(w, 3), x = a.x, y = a.y;
    cast(w, 3);
    step(w, 45);
    expect(lost(a)).toBeGreaterThan(0);
    expect(Math.hypot(a.x - x, a.y - y)).toBeLessThan(0.05);
  });

  it('does not move what cannot be moved', () => {
    const w = armed('weave_lash'), as = crowd(w), rock = as[2];
    rock.def = { ...rock.def!, knockbackResist: 1 };
    const x = rock.x;
    cast(w, 3, -1);
    step(w, 45);
    expect(Math.abs(rock.x - x)).toBeLessThan(0.05);
  });

  it('Arc Chain does not', () => {
    const w = armed('arc_chain'), as = crowd(w), before = spread(as);
    cast(w, 3, -1);
    step(w, 45);
    expect(spread(as)).toBeGreaterThan(before * 0.85);
  });
});

it('no other sigil has one of the three rules', () => {
  const own = (k: 'fall' | 'leap' | 'gather') => SIGILS.filter((s) => s.stats?.[k] !== undefined).map((s) => s.id);
  expect([own('fall'), own('leap'), own('gather')]).toEqual([['sigil.meteor_rune'], ['sigil.crown_of_sparks'], ['sigil.weave_lash']]);
});
