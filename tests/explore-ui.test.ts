import { afterEach, describe, expect, it } from 'vitest';
import { EVENTS } from '../src/data/events';
import { EVENT_TEXT } from '../src/data/eventText';
import type { ClosedReason } from '../src/sim/explore';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { eventText, optionLines } from '../src/ui/events';
import { setLanguage } from '../src/ui/i18n';
import { roomKnown } from '../src/ui/map';
import { generateFloor } from '../src/world/dungeon';
import { forest, SINGLE_FOREST } from './helpers';

/** What the player reads before paying (docs/biome-exploration/ARCHITECTURE.md §8.2). */
const floor = () => generateFloor(7717, forest, undefined, { explore: { seenEvents: [] } });
const worldFor = (f: ReturnType<typeof floor>) => new World(f, new RunState(f.seed, 'char.kaizz', [], [], 0, SINGLE_FOREST));

describe('Event screen lines', () => {
  afterEach(() => setLanguage('en'));

  it('state every cost and every effect of every option, in both languages', () => {
    const f = floor();
    const fork = f.forks!.find((k) => k.gated) ?? f.forks![0];
    fork.gated = true;
    const w = worldFor(f);
    const gate = w.interactables.find((i) => i.itemId === 'event.gate.forest')!;
    for (const lang of ['en', 'pt'] as const) {
      setLanguage(lang);
      for (const e of EVENTS) {
        gate.itemId = e.id;
        const quote = w.rooms.explore.quote(gate.id)!;
        expect(eventText(e.id)).toBe(EVENT_TEXT[lang][e.id]);
        quote.options.forEach((q, i) => {
          const lines = optionLines(q, { hp: 80, gold: 12 });
          const def = e.options[i];
          expect(lines.costs, `${lang} ${e.id} ${q.id}`).toHaveLength(def.costs.length + (def.needsElement ? 1 : 0));
          expect(lines.gains.length + lines.later.length).toBe(def.effects.length);
          expect(lines.later).toHaveLength(def.effects.filter((x) => x.op === 'nextFight').length);
          for (const s of [...lines.costs, ...lines.gains, ...lines.later]) {
            expect(s, `${lang} ${e.id} ${q.id}`).toBeTruthy();
            expect(s).not.toMatch(/[{}]|undefined|NaN/);
          }
        });
      }
    }
  });

  it('show the health a price leaves the hero with', () => {
    const lines = optionLines({ id: 'x', costs: [{ op: 'hpShare', amount: 15 }], effects: [], needsElement: null, closed: null, picks: [] }, { hp: 81.6, gold: 0 });
    expect(lines.costs[0]).toContain('15');
    expect(lines.costs[0]).toContain('82 → 67');
  });

  it('give a reason for every closed option', () => {
    const reasons: ClosedReason[] = ['gold', 'health', 'emptyBag', 'noHigher', 'element', 'noFight', 'unhurt', 'fighting'];
    for (const lang of ['en', 'pt'] as const) {
      setLanguage(lang);
      const lines = reasons.map((closed) => optionLines({ id: 'x', costs: [], effects: [], needsElement: 'fire', closed, picks: [] }, { hp: 50, gold: 12 }).closed!);
      expect(new Set(lines).size).toBe(reasons.length);
      for (const s of lines) expect(s).not.toMatch(/[{}]/);
    }
  });
});

describe('Map of a floor that was read', () => {
  it('shows every room but the secret one, whose wall is marked instead', () => {
    const f = floor();
    const w = worldFor(f);
    const hidden = f.rooms.filter((r) => roomKnown(w, r) === 'hidden');
    expect(hidden.length).toBeGreaterThan(2);
    w.rooms.explore.floorRead = true;
    for (const r of f.rooms) expect(roomKnown(w, r) === 'hidden', r.type).toBe(r.type === 'secret');
  });
});
