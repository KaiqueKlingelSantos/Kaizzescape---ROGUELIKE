import { describe, expect, it } from 'vitest';
import { compileLoom, LOOM_LIMITS } from '../src/magic/compiler';
import { getSigil, SIGILS } from '../src/data/sigils';
import { Rng } from '../src/core/rng';

const S = (id: string) => getSigil(`sigil.${id}`);

describe('Loom compiler', () => {
  it('reports an empty loom', () => {
    const r = compileLoom([null, null]);
    expect(r.casts).toHaveLength(0);
    expect(r.diagnostics[0].code).toBe('emptyLoom');
  });

  it('one delivery per cast without multicast; modifiers apply only to the next delivery', () => {
    const r = compileLoom([S('multishot'), S('spark_bolt'), S('rune_burst')]);
    expect(r.casts).toHaveLength(2);
    expect(r.casts[0].nodes[0].mods.extraCopies).toBe(2);
    expect(r.casts[1].nodes[0].mods.extraCopies).toBe(0);
    expect(r.casts[0].mana).toBe(S('multishot').mana + S('spark_bolt').mana);
    expect(r.cycleMana).toBe(S('multishot').mana + S('spark_bolt').mana + S('rune_burst').mana);
  });

  it('multicast siblings share group modifiers and elements', () => {
    const r = compileLoom([S('twin_cast'), S('piercing'), S('element.fire'), S('spark_bolt'), S('arc_chain')]);
    expect(r.casts).toHaveLength(1);
    const [a, b] = r.casts[0].nodes;
    expect(a.mods.pierce).toBe(3);
    expect(b.mods.pierce).toBe(3);
    expect(a.elements).toEqual(['fire']);
    expect(b.elements).toEqual(['fire']);
  });

  it('nodes do not share mutable modifier objects', () => {
    const r = compileLoom([S('twin_cast'), S('empower'), S('spark_bolt'), S('spark_bolt')]);
    const [a, b] = r.casts[0].nodes;
    expect(a.mods).not.toBe(b.mods);
    a.mods.damageMul = 99;
    expect(b.mods.damageMul).toBeCloseTo(1.4);
  });

  it('caps elements at 2 and reports replacement', () => {
    const r = compileLoom([S('element.fire'), S('element.ice'), S('element.poison'), S('spark_bolt')]);
    expect(r.casts[0].nodes[0].elements).toEqual(['ice', 'poison']);
    expect(r.diagnostics.some((d) => d.code === 'elementReplaced')).toBe(true);
  });

  it('flags trailing modifiers as wasted but bills their mana', () => {
    const r = compileLoom([S('spark_bolt'), S('homing')]);
    expect(r.casts).toHaveLength(1);
    expect(r.diagnostics.find((d) => d.code === 'wastedSigil')?.slot).toBe(1);
    expect(r.casts[0].mana).toBe(S('spark_bolt').mana + S('homing').mana);
  });

  it('flags modifiers with no effect on the delivery', () => {
    const r = compileLoom([S('piercing'), S('rune_burst')]);
    expect(r.diagnostics.find((d) => d.code === 'noEffect')?.slot).toBe(0);
  });

  it('flags conversion without an element', () => {
    const r = compileLoom([S('conversion'), S('spark_bolt')]);
    expect(r.diagnostics.some((d) => d.code === 'conversionWithoutElement')).toBe(true);
  });

  it('reports multicast overflow', () => {
    const r = compileLoom([S('triple_cast'), S('spark_bolt')]);
    expect(r.casts[0].nodes).toHaveLength(1);
    expect(r.diagnostics.some((d) => d.code === 'drawOverflow')).toBe(true);
  });

  it('activates data-driven synergies (Fire + Multishot + Ricochet → Cinder Volley)', () => {
    const r = compileLoom([S('multishot'), S('ricochet'), S('element.fire'), S('spark_bolt')]);
    const node = r.casts[0].nodes[0];
    expect(node.synergies.map((s) => s.id)).toContain('syn.cinder_volley');
    expect(node.effects.bounceBurst).toBeGreaterThan(0);
  });

  it('activates Ice + Explosion, Lightning + Chain and Gravity + Projectile synergies', () => {
    expect(compileLoom([S('element.ice'), S('rune_burst')]).casts[0].nodes[0].effects.chillOnHit).toBe(3);
    expect(compileLoom([S('element.lightning'), S('arc_chain')]).casts[0].nodes[0].effects.extraJumps).toBe(2);
    expect(compileLoom([S('element.gravity'), S('spark_bolt')]).casts[0].nodes[0].effects.pullRadius).toBeGreaterThan(0);
    expect(compileLoom([S('element.poison'), S('mire_field')]).casts[0].nodes[0].effects.areaGrowth).toBeGreaterThan(0);
  });

  it('property: 5,000 random looms compile within limits, every slot accounted for', () => {
    const rng = new Rng(1234);
    for (let i = 0; i < 5000; i++) {
      const size = rng.int(1, 13);
      const slots = Array.from({ length: size }, () => (rng.chance(0.15) ? null : rng.pick(SIGILS)));
      const r = compileLoom(slots);
      const consumed = r.casts.flatMap((c) => c.slots);
      const filled = slots.map((s, idx) => (s ? idx : -1)).filter((x) => x >= 0);
      if (r.casts.length > 0) expect([...consumed].sort((a, b) => a - b)).toEqual(filled.filter((s) => consumed.includes(s)).sort((a, b) => a - b));
      for (const c of r.casts) {
        expect(c.nodes.length).toBeGreaterThan(0);
        expect(c.nodes.length).toBeLessThanOrEqual(LOOM_LIMITS.maxNodesPerCast);
        for (const n of c.nodes) {
          expect(n.elements.length).toBeLessThanOrEqual(2);
          expect(n.mods.extraCopies).toBeLessThanOrEqual(LOOM_LIMITS.maxExtraCopies);
          expect(n.mods.echoes).toBeLessThanOrEqual(LOOM_LIMITS.maxEchoes);
        }
      }
    }
  });
});
