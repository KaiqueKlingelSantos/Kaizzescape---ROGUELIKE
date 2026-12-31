import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, applyRun, buyCharacter, buyNode, CONSTELLATION, metaModifiers, metaUnlockedSigils, nodeState, runEchoes } from '../src/meta/progression';
import { SIGILS } from '../src/data/sigils';
import { RunState } from '../src/sim/run';
import { readFileSync } from 'node:fs';
import { HEARTH_UPGRADE_BY_ID } from '../src/data/hearth';
import { checksum, defaultProfile, MemoryStore, SAVE_VERSION, SaveStore } from '../src/save/save';

describe('Save system', () => {
  it('round-trips a profile through the versioned envelope', () => {
    const store = new MemoryStore();
    const saves = new SaveStore(store);
    const p = defaultProfile('pt');
    p.echoes = 42;
    p.constellation.push('node.kindled');
    p.settings.shake = 0.5;
    expect(saves.save(p)).toBe(true);
    const loaded = saves.load();
    expect(saves.lastLoadSource).toBe('main');
    expect(loaded).toEqual(p);
  });

  it('falls back to the backup when the main save is corrupt, and to a fresh profile when both are', () => {
    const store = new MemoryStore();
    const saves = new SaveStore(store);
    const p = defaultProfile();
    p.echoes = 7;
    saves.save(p);
    p.echoes = 9;
    saves.save(p); // previous good save becomes the backup
    store.setItem('kaizzescape.profile', store.getItem('kaizzescape.profile')!.replace('"echoes":9', '"echoes":999'));
    expect(saves.load().echoes).toBe(7);
    expect(saves.lastLoadSource).toBe('backup');
    expect(saves.lastError).toBe('checksum mismatch');
    store.setItem('kaizzescape.profile.bak', '{not json');
    expect(saves.load().echoes).toBe(0);
    expect(saves.lastLoadSource).toBe('fresh');
  });

  it('migrates a v1 save (no history, keyboard-only bindings) to the current version', () => {
    const store = new MemoryStore();
    const v1data = { echoes: 33, runs: 2, constellation: ['node.kindled'], settings: { music: 0.2, bindings: { keys: { cast: ['Mouse0'] } } } };
    const body = JSON.stringify(v1data);
    store.setItem('kaizzescape.profile', JSON.stringify({ format: 'kzs', version: 1, savedAt: '2026-01-01', checksum: checksum(body), data: v1data }));
    const loaded = new SaveStore(store).load();
    expect(SAVE_VERSION).toBe(7);
    expect(loaded.echoes).toBe(33);
    expect(loaded.history).toEqual([]);
    expect(loaded.settings.music).toBe(0.2);
    expect(loaded.settings.bindings.pad.cast).toEqual([7]);
    expect(loaded.unlockedCharacters).toContain('char.kaizz');
  });

  it('refuses saves from a newer version instead of corrupting them', () => {
    const store = new MemoryStore();
    const body = JSON.stringify({ echoes: 1 });
    store.setItem('kaizzescape.profile', JSON.stringify({ format: 'kzs', version: 99, savedAt: '', checksum: checksum(body), data: { echoes: 1 } }));
    const saves = new SaveStore(store);
    expect(saves.load().echoes).toBe(0);
    expect(saves.lastError).toContain('newer version');
  });
});

/** A store holding `data` as an envelope of `version` under `key`. */
function put(store: MemoryStore, key: string, version: number, data: unknown): string {
  const raw = JSON.stringify({ format: 'kzs', version, savedAt: '', checksum: checksum(JSON.stringify(data)), data });
  store.setItem(key, raw);
  return raw;
}

describe('Save safety', () => {
  it('sets a save from a newer version aside untouched before anything overwrites it', () => {
    const store = new MemoryStore();
    const raw = put(store, 'kaizzescape.profile', 99, { echoes: 777 });
    put(store, 'kaizzescape.profile.bak', 99, { echoes: 700 });
    const saves = new SaveStore(store);
    const p = saves.load();
    expect(saves.newerSaveKept).toBe(true);
    saves.save(p);
    saves.save(p);
    expect(store.getItem('kaizzescape.profile.newer')).toBe(raw);
  });

  it('a normal load keeps nothing aside', () => {
    const store = new MemoryStore();
    const saves = new SaveStore(store);
    saves.save(defaultProfile());
    saves.load();
    expect(saves.newerSaveKept).toBe(false);
    expect(store.getItem('kaizzescape.profile.newer')).toBeNull();
  });

  it('a damaged but readable save loads with usable values', () => {
    const store = new MemoryStore();
    const good = { character: 'char.kaizz', victory: false, time: 10, kills: 1, rooms: 1, echoes: 2, seed: 3 };
    const data = JSON.parse(JSON.stringify(defaultProfile()));
    data.echoes = -5;
    data.history = [null, {}, good];
    data.settings.master = 50;
    data.settings.shake = -3;
    delete data.settings.bindings.keys.map;
    data.settings.bindings.pad.cast = 'RT';
    data.settings.bindings.keys.dash = ['KeyC', 4];
    put(store, 'kaizzescape.profile', SAVE_VERSION, data);
    const p = new SaveStore(store).load();
    expect(p.echoes).toBe(0);
    expect(p.history).toEqual([good]);
    expect(p.settings.master).toBe(1);
    expect(p.settings.shake).toBe(0);
    expect(p.settings.bindings.keys.map).toEqual(['KeyM']);
    expect(p.settings.bindings.pad.cast).toEqual([7]);
    expect(p.settings.bindings.keys.dash).toEqual(['KeyC']);
  });
});

/** Loads a fixture's data as a saved envelope of `version` and returns the loaded profile. */
function loadFixture(name: string, version: number): { loaded: ReturnType<SaveStore['load']>; saves: SaveStore } {
  const data = JSON.parse(readFileSync(new URL(`./fixtures/save/${name}.json`, import.meta.url), 'utf8'));
  const body = JSON.stringify(data);
  const store = new MemoryStore();
  store.setItem('kaizzescape.profile', JSON.stringify({ format: 'kzs', version, savedAt: '2026-12-01', checksum: checksum(body), data }));
  const saves = new SaveStore(store);
  return { loaded: saves.load(), saves };
}

const PLAN_ORDER = ['biome.forgotten_forest', 'biome.abyssal_catacombs', 'biome.crimson_citadel', 'biome.arcane_ruins', 'biome.void_dimension', 'biome.prison_heart'];

describe('Save v3 (Hearth progress, spec §5)', () => {
  it('a fresh profile starts with no seam cleared, no upgrade and no last hero, and round-trips the new fields', () => {
    const p = defaultProfile();
    expect(p.biomesCleared).toEqual([]);
    expect(p.biomeBest).toEqual({});
    expect(p.seamsEntered).toEqual([]);
    expect(p.hearth).toEqual({});
    expect(p.lastCharacter).toBeNull();
    p.biomesCleared.push('biome.forgotten_forest');
    p.biomeBest['biome.forgotten_forest'] = 412.5;
    p.seamsEntered.push('biome.forgotten_forest', 'biome.abyssal_catacombs');
    p.hearth['forge.honed_needle'] = 2;
    p.lastCharacter = 'char.brann';
    const saves = new SaveStore(new MemoryStore());
    saves.save(p);
    expect(saves.load()).toEqual(p);
  });

  it('v7: the Forge joined its small levels, and every Echo of a level that no longer exists comes back', () => {
    const old = { 'forge.thread_mail': [30, 60, 100], 'forge.honed_needle': [25, 50, 80], 'forge.tempered_reservoir': [40, 80] };
    for (const [id, costs] of Object.entries(old)) {
      let paid = 0;
      for (let level = 1; level <= costs.length; level++) {
        paid += costs[level - 1];
        const data = { ...defaultProfile(), echoes: 7, hearth: { [id]: level, 'forge.loom_brace': 1 } } as unknown as Record<string, unknown>;
        const store = new MemoryStore();
        put(store, 'kaizzescape.profile', 6, data);
        const p = new SaveStore(store).load();
        const kept = HEARTH_UPGRADE_BY_ID.get(id)!.costs.slice(0, p.hearth[id] ?? 0).reduce((a, b) => a + b, 0);
        expect(kept + p.echoes - 7, `${id} ${level}`).toBe(paid);
        expect(p.echoesReturned, `${id} ${level}`).toBe(paid - kept);
        expect(p.hearth['forge.loom_brace']).toBe(1);
        if (level === costs.length) expect(p.echoesReturned, `${id} was full and stays full`).toBe(0);
      }
    }
  });

  it('migrates a fresh v2 profile without inventing progress', () => {
    const { loaded, saves } = loadFixture('profile_v2_fresh', 2);
    expect(saves.lastLoadSource).toBe('main');
    expect(loaded.biomesCleared).toEqual([]);
    expect(loaded.seamsEntered).toEqual([]);
    expect(loaded.hearth).toEqual({});
    expect(loaded.lastCharacter).toBeNull();
    expect(loaded.settings.language).toBe('pt');
  });

  it('a run that reached floor 3 clears the first two biomes; old fields are kept', () => {
    const { loaded } = loadFixture('profile_v2_mid_history', 2);
    expect(loaded.biomesCleared).toEqual(PLAN_ORDER.slice(0, 2));
    expect(loaded.seamsEntered).toEqual(PLAN_ORDER.slice(0, 2));
    expect(loaded.biomeBest).toEqual({});
    expect(loaded.echoes).toBe(140);
    expect(loaded.unlockedCharacters).toEqual(['char.kaizz', 'char.brann', 'char.orin']);
    expect(loaded.history).toHaveLength(3);
    expect(loaded.history[1].loom).toEqual(['sigil.bolt']);
  });

  it('a boss achievement clears its biome and every biome before it, even with no record left', () => {
    const { loaded } = loadFixture('profile_v2_mid_achievement', 2);
    expect(loaded.biomesCleared).toEqual(PLAN_ORDER.slice(0, 4));
    expect(loaded.seamsEntered).toEqual(PLAN_ORDER.slice(0, 4));
  });

  it('a won run (wins > 0 or a victorious record) clears all six biomes, which opens the Traversal', () => {
    const { loaded } = loadFixture('profile_v2_finished', 2);
    expect(loaded.biomesCleared).toEqual(PLAN_ORDER);
    expect(loaded.seamsEntered).toEqual(PLAN_ORDER);
    expect(loaded.bestTime).toBe(2711.5);
    expect(loaded.settings.quality).toBe('high');
  });

  it('a v1 save reaches the current version through every migration', () => {
    const { loaded } = loadFixture('profile_v2_fresh', 1);
    expect(loaded.history).toEqual([]);
    expect(loaded.biomesCleared).toEqual([]);
    expect(loaded.settings.bindings.pad.cast).toEqual([7]);
  });

  it('unknown ids are dropped and levels clamped on load, never thrown', () => {
    const p = defaultProfile() as unknown as Record<string, unknown>;
    p.biomesCleared = ['biome.forgotten_forest', 'biome.nowhere', 7];
    p.seamsEntered = ['biome.forgotten_forest', 'biome.nowhere'];
    p.biomeBest = { 'biome.forgotten_forest': 'fast', 'biome.abyssal_catacombs': 120, 'biome.nowhere': 5, 'biome.crimson_citadel': -3 };
    p.hearth = { 'forge.thread_mail': 99, 'forge.unknown': 2, 'shop.purse': -1, 'shop.catalyst': 0.5, 'forge.honed_needle': 2 };
    p.lastCharacter = 'char.nobody';
    const body = JSON.stringify(p);
    const store = new MemoryStore();
    store.setItem('kaizzescape.profile', JSON.stringify({ format: 'kzs', version: 3, savedAt: '', checksum: checksum(body), data: p }));
    const saves = new SaveStore(store);
    const loaded = saves.load();
    expect(saves.lastLoadSource).toBe('main');
    expect(loaded.biomesCleared).toEqual(['biome.forgotten_forest']);
    expect(loaded.seamsEntered).toEqual(['biome.forgotten_forest']);
    expect(loaded.biomeBest).toEqual({ 'biome.abyssal_catacombs': 120 });
    expect(loaded.hearth).toEqual({ 'forge.thread_mail': 1, 'forge.honed_needle': 1 }); // two of the old levels: see v7
    expect(loaded.lastCharacter).toBeNull();
  });
});

describe('Constellation', () => {
  it('every node is reachable, prerequisites exist, and every non-starter sigil is unlockable', () => {
    const ids = new Set(CONSTELLATION.map((n) => n.id));
    for (const n of CONSTELLATION) for (const r of n.requires) expect(ids.has(r)).toBe(true);
    const unlockable = new Set(CONSTELLATION.flatMap((n) => n.unlockSigils ?? []));
    // Fusion sigils are made at a Fusion Loom, never unlocked or dropped.
    for (const s of SIGILS.filter((s) => !s.starter && !s.fusion)) expect(unlockable.has(s.id), s.id).toBe(true);
  });

  it('buying respects cost and prerequisites and feeds run stats and the loot pool', () => {
    const p = defaultProfile();
    p.echoes = 40;
    expect(buyNode(p, 'node.flow')).toBe(false); // requires node.kindled
    expect(buyNode(p, 'node.kindled')).toBe(true);
    expect(p.echoes).toBe(30);
    expect(nodeState(p, CONSTELLATION.find((n) => n.id === 'node.flow')!)).toBe('available');
    expect(buyNode(p, 'node.flow')).toBe(true);
    expect(buyNode(p, 'node.wisp')).toBe(false); // 30 needed, 15 left
    const run = new RunState(1, 'char.kaizz', metaModifiers(p), metaUnlockedSigils(p));
    expect(run.getStats().maxHp).toBe(110);
    expect(run.getStats().manaRegen).toBeCloseTo(32 * 1.12);
  });

  it('unlocks Vessa with Echoes and Orin by slaying the Warden', () => {
    const p = defaultProfile();
    p.echoes = 59;
    expect(buyCharacter(p, 'char.vessa')).toBe(false);
    p.echoes = 60;
    expect(buyCharacter(p, 'char.vessa')).toBe(true);
    expect(buyCharacter(p, 'char.orin')).toBe(false); // achievement unlock only
    const run = new RunState(5, 'char.kaizz', [], []);
    run.noteBossDefeated('enemy.warden');
    run.roomsCleared = 6;
    run.time = 900;
    const out = applyRun(p, { run, victory: true, secretsFound: 0, flawlessRooms: 0, shrinesAccepted: 0, maxGold: 0, loomFilled: false });
    expect(out.newCharacters).toEqual(['char.orin']);
    expect(p.unlockedCharacters).toContain('char.orin');
    expect(out.echoes).toBe(runEchoes(run));
    expect(p.wins).toBe(1);
  });

  it('achievements unlock once and pay their Echoes once', () => {
    const p = defaultProfile();
    const run = new RunState(5, 'char.kaizz', [], []);
    run.roomsCleared = 1;
    const facts = { run, victory: false, secretsFound: 1, flawlessRooms: 0, shrinesAccepted: 0, maxGold: 0, loomFilled: false };
    const first = applyRun(p, facts);
    expect(first.newAchievements.map((a) => a.id).sort()).toEqual(['ach.first_thread', 'ach.secret']);
    const second = applyRun(p, facts);
    expect(second.newAchievements).toEqual([]);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
});
