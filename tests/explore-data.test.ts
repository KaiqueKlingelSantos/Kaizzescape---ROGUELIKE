import { describe, expect, it } from 'vitest';
import { BIOME_BY_ID } from '../src/data/biomes';
import { ELEMENT_IDS } from '../src/data/elements';
import { EVENTS, getEvent } from '../src/data/events';
import { EVENT_TEXT } from '../src/data/eventText';
import { EXPLORE, EXPLORE_DEFAULT } from '../src/data/exploration';

/** The tables of biome exploration (docs/biome-exploration/ARCHITECTURE.md §3). */
describe('Exploration tables', () => {
  it('stay switched off until the owner has played them', () => {
    expect(EXPLORE_DEFAULT).toBe(false);
  });

  it('name real biomes and real events, with positive weights', () => {
    for (const [biome, table] of Object.entries(EXPLORE)) {
      expect(BIOME_BY_ID.has(biome), biome).toBe(true);
      expect(table.events.length).toBeGreaterThan(0);
      for (const e of table.events) {
        expect(e.weight, e.id).toBeGreaterThan(0);
        const def = getEvent(e.id);
        expect(def.biomes.length === 0 || def.biomes.includes(biome), `${e.id} in ${biome}`).toBe(true);
        expect(def.presentation, e.id).not.toBe('gate');
      }
      expect(getEvent(table.gate).presentation).toBe('gate');
      expect(table.forks.max.short).toBeLessThanOrEqual(table.forks.max.long);
    }
  });

  it('give every event an id of its own and options a player can tell apart', () => {
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
    for (const e of EVENTS) {
      expect(e.options.length, e.id).toBeGreaterThan(0);
      expect(new Set(e.options.map((o) => o.id)).size, e.id).toBe(e.options.length);
      for (const o of e.options) {
        expect(o.effects.length, `${e.id} ${o.id}`).toBeGreaterThan(0);
        if (o.needsElement) expect(ELEMENT_IDS).toContain(o.needsElement);
        // Nothing is free: an option without a cost brings a harder fight.
        expect(o.costs.length > 0 || o.effects.some((x) => x.op === 'nextFight'), `${e.id} ${o.id} has no price`).toBe(true);
        for (const x of o.effects) if (x.op === 'sigilChoice' && x.aboveGiven) expect(o.costs.some((c) => c.op === 'bagSigil')).toBe(true);
      }
    }
  });

  it('have texts in both languages, with the same keys as the rules', () => {
    for (const lang of ['en', 'pt'] as const) {
      expect(Object.keys(EVENT_TEXT[lang]).sort()).toEqual(EVENTS.map((e) => e.id).sort());
      for (const e of EVENTS) {
        const text = EVENT_TEXT[lang][e.id];
        expect(text.name && text.prompt && text.text, `${lang} ${e.id}`).toBeTruthy();
        expect(Object.keys(text.options).sort(), `${lang} ${e.id}`).toEqual(e.options.map((o) => o.id).sort());
      }
    }
  });
});
