import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../src/data/characters';
import { CONTENT_PT } from '../src/data/contentText';
import { EXPEDITION, HEARTH_UPGRADES, SEAMS, TRAVERSAL } from '../src/data/hearth';
import { buyUpgrade, seamState, takeNews, upgradePreview } from '../src/meta/hearth';
import { buyNode, CONSTELLATION, type RunFacts } from '../src/meta/progression';
import { settleRun, makeExpeditionRun, makeTraversalRun } from '../src/meta/runSetup';
import { checksum, defaultProfile, MemoryStore, SaveStore, type Profile } from '../src/save/save';
import type { RunState } from '../src/sim/run';
import { nextFloorWorld, worldForRun } from '../src/sim/floorFlow';
import { boughtText, upgradeLabel, upgradeValueText } from '../src/ui/hearthText';

const FOREST = 'biome.forgotten_forest';
const facts = (run: RunState, victory: boolean): RunFacts => ({ run, victory, secretsFound: 0, flawlessRooms: 0, shrinesAccepted: 0, maxGold: 0, loomFilled: false });

describe('Starting a run from the Hearth', () => {
  it('gear and supplies the player owns reach both the expedition and the Traversal', () => {
    const p = defaultProfile();
    const bare = makeTraversalRun(p, 'char.kaizz', 1).getStats();
    p.hearth = { 'forge.honed_needle': 2, 'forge.thread_mail': 1, 'forge.tempered_reservoir': 1, 'forge.loom_brace': 1, 'shop.purse': 2, 'shop.catalyst': 1, 'shop.pathfinder': 1 };
    for (const run of [makeTraversalRun(p, 'char.kaizz', 1), makeExpeditionRun(p, 'char.kaizz', 1, FOREST)]) {
      expect(run.getStats().strikeDamage).toBe(bare.strikeDamage + 12);
      expect(run.getStats().maxMana).toBe(bare.maxMana + 20);
      expect(run.getStats().damageTakenMul).toBeCloseTo(bare.damageTakenMul * 0.91, 6);
      expect(run.loom.length).toBe(7);
      expect(run.gold).toBe(50);
      expect(run.fusionCatalysts).toBe(1);
    }
    expect(makeExpeditionRun(p, 'char.kaizz', 1, FOREST).startChoices.sigil).toBe(1);
    expect(makeTraversalRun(p, 'char.kaizz', 1).startChoices.sigil).toBe(0);
  });

  it('an expedition is one floor of its biome and knows it; the Traversal is not an expedition', () => {
    const p = defaultProfile();
    const run = makeExpeditionRun(p, 'char.kaizz', 1, 'biome.crimson_citadel');
    expect(run.plan).toHaveLength(1);
    expect(run.expeditionBiome).toBe('biome.crimson_citadel');
    expect(makeTraversalRun(p, 'char.kaizz', 1).expeditionBiome).toBeNull();
  });
});

describe('Finishing a run', () => {
  const clear = (p: Profile, biomeId: string) => settleRun(p, facts(makeExpeditionRun(p, 'char.kaizz', 1, biomeId), true));

  it('the first clear pays its bonus once and opens the next seam; it survives save and reload', () => {
    const p = defaultProfile();
    const first = clear(p, FOREST);
    expect(first.expedition).toMatchObject({ firstClear: true, echoes: 25, opened: ['biome.abyssal_catacombs'] });
    const second = clear(p, FOREST);
    expect(second.expedition).toMatchObject({ firstClear: false, echoes: 0, opened: [] });
    const saves = new SaveStore(new MemoryStore());
    saves.save(p);
    expect(seamState(saves.load(), 'biome.abyssal_catacombs')).toBe('new');
  });

  it('every clear pays more in a harder biome, so the first biome is not the best farm', () => {
    const p = defaultProfile();
    const paid = SEAMS.map((s) => clear(p, s.biomeId).expedition!.tierEchoes);
    expect(paid).toEqual(SEAMS.map((s) => EXPEDITION.clearPerTier * s.tier));
    expect(clear(p, 'biome.prison_heart').expedition!.tierEchoes).toBe(EXPEDITION.clearPerTier * 5);
  });

  it('the profile, the history record and the totals all count every Echo paid', () => {
    const p = defaultProfile();
    clear(p, FOREST);
    const before = p.echoes;
    const out = clear(p, 'biome.abyssal_catacombs');
    const total = out.outcome.echoes + out.outcome.achievementEchoes + out.expedition!.echoes + out.expedition!.tierEchoes;
    expect(p.echoes - before).toBe(total);
    expect(p.history[p.history.length - 1].echoes).toBe(total);
    expect(p.history[p.history.length - 1].biome).toBe('biome.abyssal_catacombs');
  });

  it('a defeat opens nothing and pays no bonus', () => {
    const p = defaultProfile();
    const out = settleRun(p, facts(makeExpeditionRun(p, 'char.kaizz', 1, FOREST), false));
    expect(out.expedition).toMatchObject({ firstClear: false, echoes: 0, tierEchoes: 0, opened: [] });
    expect(p.biomesCleared).toEqual([]);
  });

  it('only the Traversal counts as an escape and sets the best escape time', () => {
    const p = defaultProfile();
    const short = makeExpeditionRun(p, 'char.kaizz', 1, FOREST);
    short.time = 90;
    settleRun(p, facts(short, true));
    expect(p.bestTime).toBe(0);
    expect(p.wins).toBe(0);
    const long = makeTraversalRun(p, 'char.kaizz', 1);
    long.time = 1800;
    const out = settleRun(p, facts(long, true));
    expect(p.bestTime).toBe(1800);
    expect(p.wins).toBe(1);
    expect(out.expedition).toBeNull();
    expect(p.history[p.history.length - 1].biome).toBeUndefined();
  });

  it('clearing the Heart opens the Traversal', () => {
    const p = defaultProfile();
    for (const s of SEAMS.slice(0, 5)) clear(p, s.biomeId);
    expect(clear(p, 'biome.prison_heart').expedition!.opened).toEqual([TRAVERSAL.id]);
  });
});

describe('Floor Echoes', () => {
  const takePortal = (run: RunState) => {
    const w = worldForRun(run);
    w.rooms.interact(Object.assign({}, { id: -1, kind: 'exitPortal' as const, x: 0, y: 0, room: w.floor.bossRoom, used: false, price: 0, itemId: null, choices: [], paid: false }));
    return w;
  };

  it('are earned at the exit portal, on the last floor too', () => {
    const p = defaultProfile();
    const run = makeExpeditionRun(p, 'char.kaizz', 1, FOREST);
    const w = takePortal(run);
    expect(w.victory).toBe(true);
    expect(run.floorsCleared).toBe(1);
  });

  it('are counted once when the run goes on to the next floor', () => {
    const run = makeTraversalRun(defaultProfile(), 'char.kaizz', 1);
    const w = takePortal(run);
    expect(run.floorsCleared).toBe(1);
    nextFloorWorld(w);
    expect(run.floorsCleared).toBe(1);
    expect(run.floorIndex).toBe(1);
  });
});

describe('What the Hearth shows before a purchase', () => {
  it('has a before and an after value for every upgrade at every level, and none after the last', () => {
    for (const up of HEARTH_UPGRADES) {
      const p = defaultProfile();
      for (let level = 0; level < up.costs.length; level++) {
        p.hearth[up.id] = level;
        const v = upgradePreview(p, up.id, 'char.kaizz');
        expect(v.after, `${up.id} ${level}`).not.toBeNull();
        expect(v.after, `${up.id} ${level}`).not.toBe(v.before);
      }
      p.hearth[up.id] = up.costs.length;
      expect(upgradePreview(p, up.id, 'char.kaizz').after).toBeNull();
    }
  });

  it('shows the values the run really gets', () => {
    const p = defaultProfile();
    const v = upgradePreview(p, 'forge.honed_needle', 'char.brann');
    expect(v.before).toBe(makeTraversalRun(p, 'char.brann', 1).getStats().strikeDamage);
    p.hearth['forge.honed_needle'] = 1;
    expect(v.after).toBe(makeTraversalRun(p, 'char.brann', 1).getStats().strikeDamage);
  });

  it('names the value and both languages for every upgrade, and rounds nothing away', () => {
    for (const up of HEARTH_UPGRADES) {
      expect(upgradeLabel(up).length, up.id).toBeGreaterThan(0);
      expect(CONTENT_PT[up.id]?.name, up.id).toBeTruthy();
      expect(CONTENT_PT[up.id]?.description, up.id).toBeTruthy();
      const p = defaultProfile();
      for (let level = 0; level < up.costs.length; level++) {
        p.hearth[up.id] = level;
        const v = upgradePreview(p, up.id, 'char.kaizz');
        expect(upgradeValueText(up, v.after!), `${up.id} ${level}`).not.toBe(upgradeValueText(up, v.before));
      }
    }
  });

  it('says that the Loom Brace does nothing for a hero whose Loom is already at the limit', () => {
    const p = defaultProfile();
    for (const c of CHARACTERS) {
      const v = upgradePreview(p, 'forge.loom_brace', c.id);
      expect(v.after === v.before, c.id).toBe(c.loomSlots >= EXPEDITION.maxLoomSlots);
    }
  });
});

describe('What was bought since the last journey (PRG-4)', () => {
  it('is told once, as the values this hero had and has now', () => {
    const p = defaultProfile();
    p.echoes = 1000;
    expect(buyNode(p, 'node.kindled')).toBe(true);
    buyUpgrade(p, 'forge.honed_needle');
    buyUpgrade(p, 'forge.honed_needle');
    const strike = CHARACTERS[0].stats.strikeDamage;
    expect(takeNews(p, 'char.kaizz')).toEqual([{ id: 'node.kindled' }, { id: 'forge.honed_needle', before: strike, after: strike + 12 }]);
    expect(takeNews(p, 'char.kaizz')).toEqual([]);
  });

  it('reads as one line for everything sold, with both values where there are any', () => {
    expect(boughtText({ id: 'forge.honed_needle', before: 16, after: 28 })).toMatch(/^Honed Needle: .+ 16 → 28$/);
    expect(boughtText({ id: 'node.kindled' })).toBe('Kindled Thread: +10 max health.');
    for (const id of [...HEARTH_UPGRADES.map((u) => u.id), ...CONSTELLATION.map((n) => n.id)]) {
      const p = defaultProfile();
      if (id.startsWith('node.')) p.newlyBought.push(id);
      else { p.echoes = 1000; buyUpgrade(p, id); }
      const told = takeNews(p, 'char.kaizz');
      expect(told, id).toHaveLength(1);
      expect(boughtText(told[0]), id).not.toMatch(/undefined|NaN|0 → 0/);
    }
  });

  it('a purchase that was refused is no news; news survives a save, and an id nobody knows does not', () => {
    const p = defaultProfile();
    expect(buyUpgrade(p, 'forge.honed_needle') || buyNode(p, 'node.kindled')).toBe(false);
    expect(p.newlyBought).toEqual([]);
    p.newlyBought = ['node.kindled', 'node.gone', 'forge.loom_brace'];
    p.hearth['forge.loom_brace'] = 1;
    const saves = new SaveStore(new MemoryStore());
    saves.save(p);
    expect(takeNews(saves.load(), 'char.kaizz').map((n) => n.id)).toEqual(['node.kindled', 'forge.loom_brace']);
  });
});

describe('Save v4: progress made before the Hearth was playable', () => {
  const load = (data: Record<string, unknown>) => {
    const body = JSON.stringify(data);
    const store = new MemoryStore();
    store.setItem('kaizzescape.profile', JSON.stringify({ format: 'kzs', version: 3, savedAt: '', checksum: checksum(body), data }));
    return new SaveStore(store).load();
  };

  it('a v3 profile that won or advanced a run opens the seams it reached', () => {
    const won = load({ ...defaultProfile(), wins: 1 } as unknown as Record<string, unknown>);
    expect(won.biomesCleared).toHaveLength(6);
    const rec = { character: 'char.kaizz', victory: false, time: 1, kills: 1, rooms: 1, echoes: 1, seed: 1, floor: 3 };
    const mid = load({ ...defaultProfile(), history: [rec], hearth: { 'shop.purse': 1 } } as unknown as Record<string, unknown>);
    expect(mid.biomesCleared).toEqual(SEAMS.slice(0, 2).map((s) => s.biomeId));
    expect(mid.hearth).toEqual({ 'shop.purse': 1 });
  });

  it('never removes a clear the profile already has', () => {
    const p = load({ ...defaultProfile(), biomesCleared: [FOREST], biomeBest: { [FOREST]: 100 }, lastCharacter: 'char.brann' } as unknown as Record<string, unknown>);
    expect(p.biomesCleared).toEqual([FOREST]);
    expect(p.biomeBest).toEqual({ [FOREST]: 100 });
    expect(p.lastCharacter).toBe('char.brann');
  });
});

describe('Damaged and newer saves', () => {
  it('keeps a copy of an unreadable save instead of writing over it, and says so', () => {
    const store = new MemoryStore();
    store.setItem('kaizzescape.profile', '{"format":"kzs","version":4,"checksum":"bad","data":{"echoes":900}}');
    const saves = new SaveStore(store);
    const p = saves.load();
    expect(saves.lastLoadSource).toBe('fresh');
    expect(saves.damagedSaveKept).toBe(true);
    saves.save(p);
    expect(store.getItem('kaizzescape.profile.damaged')).toContain('900');
  });

  it('a first launch reports no damage', () => {
    const saves = new SaveStore(new MemoryStore());
    saves.load();
    expect(saves.damagedSaveKept).toBe(false);
  });

  it('does not save over a newer profile when it could not be set aside', () => {
    class FullStore extends MemoryStore {
      override setItem(key: string, value: string): void {
        if (key.endsWith('.newer')) throw new Error('full');
        super.setItem(key, value);
      }
    }
    const store = new FullStore();
    const data = { echoes: 5 };
    const raw = JSON.stringify({ format: 'kzs', version: 99, savedAt: '', checksum: checksum(JSON.stringify(data)), data });
    store.setItem('kaizzescape.profile', raw);
    const saves = new SaveStore(store);
    expect(saves.save(saves.load())).toBe(false);
    expect(store.getItem('kaizzescape.profile')).toBe(raw);
  });
});
