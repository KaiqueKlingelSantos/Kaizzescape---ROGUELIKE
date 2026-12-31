import { describe, expect, it } from 'vitest';
import { TRAVERSAL } from '../src/data/hearth';
import { canRetrace, lastSeeds, parseSeed } from '../src/meta/seeds';
import type { RunFacts } from '../src/meta/progression';
import { makeExpeditionRun, makeTraversalRun, openRunEchoes, settleOpenRun, settleRun } from '../src/meta/runSetup';
import { checksum, defaultProfile, MemoryStore, SaveStore, type Profile } from '../src/save/save';
import { worldForRun } from '../src/sim/floorFlow';
import type { RunState } from '../src/sim/run';

/** Seeds (docs/specs/HUB_AND_PROGRESSION.md §6b). */
const FOREST = 'biome.forgotten_forest';
const CATACOMBS = 'biome.abyssal_catacombs';
const notes = { secretsFound: 2, flawlessRooms: 3, shrinesAccepted: 1, maxGold: 900, loomFilled: true };
const facts = (run: RunState, victory: boolean): RunFacts => ({ run, victory, ...notes, creaturesMet: ['enemy.thornling'], bossesFelled: ['enemy.warden'], traces: [] });
const retraced = (run: RunState): RunState => {
  run.retraced = true;
  run.roomsCleared = 9; run.elitesKilled = 2; run.kills = 60; run.floorsCleared = 1; run.time = 12; run.bossesDefeated.push('enemy.warden');
  return run;
};
const floorOf = (p: Profile, hero: string, seed: number, biome: string) => {
  const w = worldForRun(makeExpeditionRun(p, hero, seed, biome));
  return JSON.stringify({ tiles: Array.from(w.floor.map.tiles), rooms: w.floor.rooms.map((r) => [r.type, r.x, r.y, r.w, r.h, r.reward, r.waves]) });
};

describe('a seed', () => {
  it('is read from what a person types or pastes, and nothing else', () => {
    expect(parseSeed('0')).toBe(0);
    expect(parseSeed(' 1 234 567 ')).toBe(1234567);
    expect(parseSeed('Semente 4294967295')).toBe(4294967295);
    for (const no of ['', 'abc', '4294967296', '99999999999', '12 or 13']) expect(parseSeed(no), no).toBeNull();
  });

  it('rebuilds the same floor for another hero, and another seed does not', () => {
    const p = defaultProfile();
    const one = floorOf(p, 'char.kaizz', 987654321, CATACOMBS);
    expect(floorOf(p, 'char.brann', 987654321, CATACOMBS)).toBe(one);
    expect(floorOf(p, 'char.kaizz', 987654322, CATACOMBS)).not.toBe(one);
  });

  it('is offered only where a seam was cleared, and in the Traversal once it was won', () => {
    const p = defaultProfile();
    expect(canRetrace(p, FOREST)).toBe(false);
    settleRun(p, facts(makeExpeditionRun(p, 'char.kaizz', 1, FOREST), true));
    expect(canRetrace(p, FOREST)).toBe(true);
    expect(canRetrace(p, CATACOMBS)).toBe(false);
    expect(canRetrace(p, TRAVERSAL.id)).toBe(false);
    p.wins = 1;
    expect(canRetrace(p, TRAVERSAL.id)).toBe(true);
  });

  it('the last ones played there are at hand: newest first, each once, three at most', () => {
    const p = defaultProfile();
    for (const [seed, biome] of [[5, FOREST], [6, FOREST], [7, CATACOMBS], [5, FOREST], [8, FOREST], [9, FOREST]] as const) settleRun(p, facts(makeExpeditionRun(p, 'char.kaizz', seed, biome), false));
    settleRun(p, facts(makeTraversalRun(p, 'char.kaizz', 77), false));
    expect(lastSeeds(p, FOREST)).toEqual([9, 8, 5]);
    expect(lastSeeds(p, CATACOMBS)).toEqual([7]);
    expect(lastSeeds(p, TRAVERSAL.id)).toEqual([77]);
  });
});

describe('a seeded run', () => {
  it('pays nothing, won or lost, and leaves the profile as it was', () => {
    for (const make of [(p: Profile) => makeExpeditionRun(p, 'char.kaizz', 3, FOREST), (p: Profile) => makeTraversalRun(p, 'char.kaizz', 3)]) {
      for (const victory of [true, false]) {
        const p = defaultProfile();
        const before = checksum(JSON.stringify(p));
        const { outcome, gear, expedition } = settleRun(p, facts(retraced(make(p)), victory));
        expect(checksum(JSON.stringify(p))).toBe(before);
        expect(outcome).toEqual({ echoes: 0, achievementEchoes: 0, newAchievements: [], newCharacters: [] });
        expect(gear.found).toEqual([]);
        if (expedition) expect(expedition).toEqual({ firstClear: false, echoes: 0, opened: [], newBest: false, tierEchoes: 0 });
      }
    }
  });

  it('left open, it comes back as what it is and still pays nothing', () => {
    const p = defaultProfile();
    const saved = retraced(makeExpeditionRun(p, 'char.kaizz', 3, FOREST)).snapshot();
    const n = { ...notes, creatures: [], bosses: ['enemy.warden'], secretBiomes: [], traces: [] };
    p.openRun = { start: saved, startNotes: n, now: saved, nowNotes: n, won: true };
    const saves = new SaveStore(new MemoryStore());
    saves.save(p);
    const back = saves.load();
    expect(back.openRun!.now.retraced).toBe(true);
    expect(openRunEchoes(back.openRun!)).toBe(0);
    settleOpenRun(back);
    expect(back.openRun).toBeNull();
    expect([back.echoes, back.runs, back.biomesCleared.length]).toEqual([0, 0, 0]);
  });
});
