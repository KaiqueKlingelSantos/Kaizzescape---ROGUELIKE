import { describe, expect, it } from 'vitest';
import { relativeLuminance } from '../src/data/artDirection';
import { BLAST_VFX } from '../src/data/blastVfx';
import { ELEMENTS, ELEMENT_IDS, REACTIONS, type ElementId } from '../src/data/elements';
import { chroma, distance, inkOf, lookOf, PALETTE, pairKey, UNIONS, unionOf } from '../src/data/harmony';
import { LOOM_LIMITS } from '../src/magic/compiler';

const PAIRS: Array<[ElementId, ElementId]> = ELEMENT_IDS.flatMap((a, i) => ELEMENT_IDS.slice(i + 1).map((b): [ElementId, ElementId] => [a, b]));
const PANEL = 0x12141c;
const contrast = (a: number, b: number): number => {
  const [x, y] = [relativeLuminance(a), relativeLuminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('Color harmony of the elements (docs/spell-art/HARMONY.md)', () => {
  it('gives every element five roles, from the light it throws to the dark it stands on', () => {
    for (const id of [...ELEMENT_IDS, 'raw'] as const) {
      const p = PALETTE[id];
      expect(new Set(Object.values(p)).size, id).toBe(5);
      expect(relativeLuminance(p.light), id).toBeGreaterThan(relativeLuminance(p.main) * 1.5);
      expect(relativeLuminance(p.contrast), id).toBeLessThan(relativeLuminance(p.main) * 0.5);
      expect(relativeLuminance(p.contrast), id).toBeLessThan(0.06);
    }
  });

  it('keeps the color in the matter: no neon, and the light is pale rather than saturated', () => {
    for (const id of [...ELEMENT_IDS, 'raw'] as const) {
      const p = PALETTE[id];
      expect(chroma(p.main), id).toBeLessThan(0.2);
      expect(chroma(p.light), id).toBeLessThan(0.12);
      expect(chroma(p.support), id).toBeLessThan(0.1);
    }
  });

  it('keeps any two elements apart', () => {
    for (const [a, b] of PAIRS) expect(distance(PALETTE[a].main, PALETTE[b].main), `${a} ${b}`).toBeGreaterThan(0.07);
  });

  it('is the only source: blasts, words and status marks take their colors from it', () => {
    for (const id of ELEMENT_IDS) {
      expect(ELEMENTS[id].color, id).toBe(PALETTE[id].main);
      expect(ELEMENTS[id].core, id).toBe(PALETTE[id].light);
      expect(BLAST_VFX[id].body, id).toBe(PALETTE[id].main);
      expect(BLAST_VFX[id].hot, id).toBe(PALETTE[id].light);
      expect(BLAST_VFX[id].edge, id).toBe(PALETTE[id].contrast);
      expect(contrast(inkOf(id), PANEL), id).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('Unions of two elements', () => {
  it('has one entry for each pair the Loom can make, and the Loom makes no more than pairs', () => {
    expect(LOOM_LIMITS.maxElements).toBe(2);
    expect(PAIRS).toHaveLength(45);
    expect(Object.keys(UNIONS).sort()).toEqual(PAIRS.map(([a, b]) => pairKey(a, b)).sort());
    for (const [a, b] of PAIRS) expect(unionOf(a, b)).toBe(unionOf(b, a));
    expect(unionOf('fire', 'fire')).toBeNull();
    expect(unionOf('fire', null)).toBeNull();
  });

  it('makes a third thing: its energy has a color that neither parent has, and no other pair of theirs', () => {
    for (const [a, b] of PAIRS) {
      const { bond } = unionOf(a, b)!;
      for (const e of [a, b]) {
        expect(distance(bond, PALETTE[e].main), `${a}+${b} is just ${e}`).toBeGreaterThan(0.05);
        for (const c of ELEMENT_IDS) if (c !== a && c !== b) expect(distance(bond, unionOf(e, c)!.bond), `${a}+${b} looks like ${e}+${c}`).toBeGreaterThan(0.03);
      }
    }
    expect(new Set(Object.values(UNIONS).map((u) => `${u.vestige.shape} ${u.vestige.color} ${u.vestige.motion}`)).size).toBe(45);
    expect(new Set(Object.values(UNIONS).map((u) => u.idea)).size).toBe(45);
  });

  it('lets one color lead: the second is quieter than the first and the look holds three families at most', () => {
    for (const [a, b] of PAIRS) for (const [lead, kin] of [[a, b], [b, a]] as const) {
      const look = lookOf(lead, kin), alone = lookOf(lead, null), n = `${lead} over ${kin}`;
      expect(look.body, n).toBe(alone.body);
      expect(look.weave, n).toBe(alone.weave);
      expect(chroma(look.kin!), n).toBeLessThanOrEqual(chroma(PALETTE[kin].main) + 0.001);
      expect(distance(look.kin!, look.body), n).toBeGreaterThan(0.05);
      // The lights lean toward the energy of the pair, so the whole reads as lit by one source.
      expect(distance(look.hot, look.bond!), n).toBeLessThan(distance(alone.hot, look.bond!) + 0.001);
      expect(relativeLuminance(look.edge), n).toBeLessThan(0.06);
    }
  });

  it('gives the same objects every time: nothing is made per shot', () => {
    expect(lookOf('fire', 'ice')).toBe(lookOf('fire', 'ice'));
    expect(lookOf('fire', 'ice')).not.toBe(lookOf('ice', 'fire'));
    expect(lookOf('fire', 'fire')).toBe(lookOf('fire', null));
    expect(lookOf(null, null).kin).toBeNull();
  });

  it('colors a reaction with the energy of its two elements', () => {
    const made: Record<string, [ElementId, ElementId]> = {
      steamBurst: ['fire', 'ice'], superconduct: ['lightning', 'ice'], toxicBlaze: ['poison', 'fire'], wildfire: ['nature', 'fire'],
      eclipse: ['shadow', 'light'], hemorrhage: ['blood', 'shadow'], stormCore: ['gravity', 'lightning'],
    };
    for (const [id, [a, b]] of Object.entries(made)) expect(REACTIONS.find((r) => r.id === id)!.color, id).toBe(unionOf(a, b)!.bond);
  });
});
