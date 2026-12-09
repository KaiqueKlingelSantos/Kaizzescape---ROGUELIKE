import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, applyRun, buyCharacter, buyNode, CONSTELLATION, metaModifiers, metaUnlockedSigils, nodeState, runEchoes } from '../src/meta/progression';
import { SIGILS } from '../src/data/sigils';
import { RunState } from '../src/sim/run';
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
    expect(SAVE_VERSION).toBe(2);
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
