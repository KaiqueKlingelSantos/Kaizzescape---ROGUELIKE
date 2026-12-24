import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { STATUS_INDEX, type StatusId } from '../src/data/elements';
import { getSigil } from '../src/data/sigils';
import { castDelayOf, compileLoom, manaCostOf } from '../src/magic/compiler';
import { fuseCasts } from '../src/sim/traits';
import { TEAM_PLAYER, type Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { makeWorld, readyEnemy, record, step } from './helpers';
import { loomOf } from './loomSim';

/** What the compiler promises and the interface repeats (docs/specs/LOOM_2.md, stage 1). */
const compile = (text: string) => compileLoom(loomOf(text).map(getSigil));
const codes = (text: string) => compile(text).diagnostics.map((d) => `${d.code}@${d.slot}`);
function still(w: World, dx: number, dy = 0): Actor {
  const a = readyEnemy(w, 'enemy.thornling', dx, dy);
  a.def = { ...a.def!, resist: {}, attacks: [], knockbackResist: 1 };
  a.hp = a.maxHp = a.poise = a.maxPoise = 1e12;
  a.armor = 0;
  a.ai!.state = 'stagger';
  a.ai!.timer = 1e9;
  return a;
}
const ready = (text: string, opts: Parameters<typeof makeWorld>[1] = {}) => {
  const w = makeWorld(4242, opts);
  w.hitStopEnabled = false;
  w.run.loom = loomOf(text);
  w.run.recompile();
  return w;
};

describe('Hybrid Weave', () => {
  const fuse = (text: string) => { const [a, b] = compile(text).casts; return { a, b, f: fuseCasts(a, b, 0.8) }; };

  it('finds the synergies of what it fused: Fire into Ice is a Thermal Flux', () => {
    const { a, f } = fuse('fire spark_bolt ice spark_bolt');
    expect(a.nodes[0].synergies).toEqual([]);
    for (const n of f.nodes) {
      expect(n.synergies.map((s) => s.id)).toContain('syn.thermal_flux');
      expect(n.effects.potencyMul).toBeGreaterThan(1);
    }
    expect(a.nodes[0].effects.potencyMul).toBe(1); // the compiled casts stay untouched
  });

  it('drops the synergy of an element the fusion had no room for', () => {
    // Poison and Fire in the first cast, Ice in the second: Fire is the first group's first element.
    const { a, f } = fuse('fire poison mire_field ice spark_bolt');
    expect(a.nodes[0].synergies.map((s) => s.id)).toContain('syn.miasma');
    expect(f.nodes[0].elements).toEqual(['fire', 'ice']);
    expect(f.nodes[0].synergies.map((s) => s.id)).not.toContain('syn.miasma');
    expect(f.nodes[0].effects.areaGrowth).toBe(0);
  });
});

describe('warnings', () => {
  it('an element woven twice into one cast is pointed out', () => {
    expect(codes('fire fire spark_bolt')).toEqual(['duplicateElement@1']);
    expect(codes('fire spark_bolt fire spark_bolt')).toEqual([]);
  });

  it('a multicast with nothing after it is wasted', () => {
    expect(codes('spark_bolt twin_cast')).toEqual(['wastedSigil@1']);
  });

  it.each(['piercing', 'homing', 'ricochet', 'splitting', 'delayed_detonation'])('%s on a Boomerang Blade changes nothing, and says so', (m) => {
    expect(codes(`${m} boomerang_blade`)).toEqual(['noEffect@0']);
    expect(codes(`${m} spark_bolt`)).toEqual([]);
    expect(codes(`${m} twin_cast boomerang_blade spark_bolt`)).toEqual([]); // the bolt uses it
  });
});

describe('what a cast costs', () => {
  it('is one rule for the player and for the screens, relics included', () => {
    const w = ready('overcharge spark_bolt');
    w.run.addRelic('relic.void_compass');
    const [cast] = w.run.compiled.casts;
    const stats = w.run.getStats();
    expect(stats.manaCostMul).toBeLessThan(1);
    const ev = record(w, ['cast']);
    const before = w.ps.mana;
    step(w, 1, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
    expect((ev.cast[0] as { mana: number }).mana).toBeCloseTo(manaCostOf(cast, stats), 6);
    expect(Math.abs(before - w.ps.mana - manaCostOf(cast, stats))).toBeLessThan(1); // the tick's regeneration aside
    expect(w.ps.castCooldown).toBeCloseTo(castDelayOf(cast, stats), 6);
  });
});

describe('modifiers reach every part of a spell', () => {
  const blast = (text: string, seconds: number, dx = 5) => {
    const w = ready(text);
    still(w, dx);
    const ev = record(w, ['telegraph']);
    step(w, 1, { castHeld: true, aimX: w.player.x + dx, aimY: w.player.y });
    step(w, Math.round(seconds * 60));
    return (ev.telegraph as Array<{ radius: number; kind: string }>).filter((t) => t.kind === 'ring').map((t) => t.radius);
  };
  it.each([['prism_lance', 1, 5], ['orbit_shards', 7, 1.8], ['wisp_familiar', 10, 5]] as const)('Expansion widens the delayed blast of %s', (d, seconds, dx) => {
    expect(blast(`delayed_detonation ${d}`, seconds, dx)[0]).toBeCloseTo(2);
    expect(blast(`expansion delayed_detonation ${d}`, seconds, dx)[0]).toBeCloseTo(3);
  });

  it('Expansion makes the shots of a familiar larger', () => {
    const shot = (text: string) => { const w = ready(text); still(w, 5); step(w, 1, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y }); step(w, 20); return w.projectiles.find((p) => p.active)!.radius; };
    expect(shot('expansion wisp_familiar') / shot('wisp_familiar')).toBeCloseTo(1.3);
  });

  it('Inward Pull adds to the pull of Gravity instead of hiding behind it', () => {
    const pull = (text: string) => { const w = ready(text); step(w, 1, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y }); return w.projectiles.find((p) => p.active)!.pullRadius; };
    expect(pull('inward_pull gravity spark_bolt')).toBeCloseTo(pull('inward_pull spark_bolt') + pull('gravity spark_bolt'));
  });

  it.each([['lightning', 'shocked'], ['arcane', 'marked'], ['shadow', 'cursed'], ['light', 'exposed']] as const)('potency makes the status of %s last longer', (element, status: StatusId) => {
    const lasts = (potency: number) => {
      const w = makeWorld(4242);
      const a = still(w, 3);
      applyDamage(w, a, makePacket({ amount: 1, sourceTeam: TEAM_PLAYER, elements: [element], potency }));
      return a.status.time[STATUS_INDEX[status]];
    };
    expect(lasts(2)).toBeCloseTo(lasts(1) * 2);
  });

  it("an Echo keeps the critical chance of Orin's stars", () => {
    const w = ready('echo spark_bolt', { character: 'char.orin' });
    w.traits.stars = 3;
    step(w, 1, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
    const first = w.projectiles.find((p) => p.active)!;
    step(w, 15);
    const echo = w.projectiles.find((p) => p.active && p !== first)!;
    expect(echo.packet.critChance).toBeCloseTo(first.packet.critChance);
  });
});
