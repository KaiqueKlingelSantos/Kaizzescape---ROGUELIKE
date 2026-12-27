import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BIOME_BY_ID } from '../src/data/biomes';
import { CHARACTER_BY_ID, CHARACTERS } from '../src/data/characters';
import { ENEMY_BY_ID } from '../src/data/enemies';
import { SEAMS } from '../src/data/hearth';
import { RELICS } from '../src/data/relics';
import { settleRun, makeExpeditionRun } from '../src/meta/runSetup';
import { biomeChapter, chapterOf, CHAPTERS, heroChapter } from '../src/narrative/chapters';
import { bookPages, chapterProgress, chapterSealed, markRead, markSeen, opensBook, pendingReveals, unlockMet } from '../src/narrative/progress';
import type { ChapterDef, PageDef } from '../src/narrative/types';
import { checksum, defaultProfile, MemoryStore, SaveStore, type Profile } from '../src/save/save';
import { RunTracker } from '../src/app/runTracker';
import { makeWorld } from './helpers';

/** Spec docs/chronicles/CHRONICLES_SPEC.md. */
const FOREST = 'biome.forgotten_forest';
const ORIN = 'char.orin';
const forest = biomeChapter(FOREST)!;
const orin = heroChapter(ORIN)!;
const all = (c: ChapterDef): PageDef[] => [...c.pages, ...c.extras];
const words = (parts: readonly string[]) => parts.join(' ').split(/\s+/).filter(Boolean).length;
const facts = (p: Profile, o: { hero?: string; biome?: string; victory?: boolean; rooms?: number; creatures?: string[]; secrets?: string[]; bosses?: string[] } = {}) => {
  const run = makeExpeditionRun(p, o.hero ?? 'char.kaizz', 1, o.biome ?? FOREST);
  run.roomsCleared = o.rooms ?? 1;
  run.bossesDefeated.push(...(o.bosses ?? []));
  return { run, victory: o.victory ?? false, secretsFound: 0, flawlessRooms: 0, shrinesAccepted: 0, maxGold: 0, loomFilled: false, creaturesMet: o.creatures ?? [], secretBiomes: o.secrets ?? [] };
};

describe('Chronicles content', () => {
  it('every world with a portal and every hero has a chapter, each with its own hand', () => {
    expect(CHAPTERS.filter((c) => c.kind === 'biome').map((c) => c.id)).toEqual(SEAMS.map((s) => s.biomeId));
    expect(CHAPTERS.filter((c) => c.kind === 'hero').map((c) => c.id)).toEqual(CHARACTERS.map((c) => c.id));
    expect(new Set(CHAPTERS.map((c) => c.ornament)).size).toBe(CHAPTERS.length);
    expect(new Set(CHAPTERS.map((c) => c.ink)).size).toBe(CHAPTERS.length);
  });

  it('every chapter belongs to a real world or hero and names only things that exist', () => {
    for (const c of CHAPTERS) {
      if (c.kind === 'biome') {
        expect(SEAMS.some((s) => s.biomeId === c.id)).toBe(true);
        expect(c.boss).toBe(BIOME_BY_ID.get(c.id)!.bossId);
        // Exactly the creatures an expedition there can meet: none forgotten, none invented.
        expect(c.creatures.map((x) => x.id).sort()).toEqual([...new Set(BIOME_BY_ID.get(c.id)!.encounters.map((e) => e.enemyId))].sort());
      } else expect(CHARACTER_BY_ID.has(c.id)).toBe(true);
      for (const { unlock: u } of c.extras) {
        expect(u).toBeDefined();
        if (u!.kind === 'secret' || u!.kind === 'cleared') expect(SEAMS.some((s) => s.biomeId === u!.biome)).toBe(true);
        if (u!.kind === 'boss') expect(ENEMY_BY_ID.get(u!.enemy)!.boss).toBeTruthy();
        if (u!.kind === 'relic') expect(RELICS.some((r) => r.id === u!.relic)).toBe(true);
        if (u!.kind === 'heroRuns') expect(CHARACTER_BY_ID.has(u!.hero)).toBe(true);
      }
      expect(c.pages.every((p) => !p.unlock)).toBe(true);
    }
  });

  it('every page is written in both languages, short enough to read standing up', () => {
    for (const c of CHAPTERS) for (const lang of ['en', 'pt'] as const) {
      const text = c.text[lang];
      const ids = all(c).map((p) => p.id);
      expect(Object.keys(text.pages).sort()).toEqual([...ids].sort());
      for (const p of all(c)) {
        const n = words(text.pages[p.id].body);
        const least = p.layout === 'boss' || p.layout === 'craft' ? 25 : 40;
        expect([`${lang} ${c.id} ${p.id}`, n >= least && n <= 80, n]).toEqual([`${lang} ${c.id} ${p.id}`, true, n]);
      }
      if (c.kind === 'biome') expect(Object.keys(text.creatures!).sort()).toEqual(c.creatures.map((x) => x.id).sort());
      else expect(text.reveal!.length).toBeGreaterThan(10);
    }
  });

  it('no banned phrase, and no two pages open the same way or share a picture', () => {
    const banned = /ancient evil|mal antigo|darkness (consumed|took)|escuridão tomou|destin(o|y)|legend says|diz a lenda|chosen one|escolhid[oa] /i;
    const plates = CHAPTERS.flatMap((c) => [...all(c).map((p) => p.plate), ...(c.kind === 'biome' ? c.creatures.map((x) => x.plate) : [])]);
    // The hero's portrait is both the craft page and the reveal; no other picture is used twice.
    expect(new Set(plates).size).toBe(plates.length);
    for (const lang of ['en', 'pt'] as const) {
      const pages = CHAPTERS.flatMap((c) => Object.values(c.text[lang].pages));
      for (const p of pages) expect(p.body.join(' ')).not.toMatch(banned);
      const openings = pages.map((p) => p.body[0].split(' ').slice(0, 3).join(' '));
      expect(new Set(openings).size).toBe(openings.length);
    }
  });

  it('every picture and its light layer exist and stay light enough to load on demand', () => {
    const size = (f: string) => { const p = `public/chronicles/${f}.webp`; expect([f, existsSync(p)]).toEqual([f, true]); return statSync(p).size; };
    for (const c of CHAPTERS) {
      for (const p of [...all(c).map((x) => x.plate), ...(c.kind === 'biome' ? c.creatures.map((x) => x.plate) : [])]) expect(size(p)).toBeLessThan(260_000);
      for (const p of all(c)) expect(size(`${p.plate}.glow`)).toBeLessThan(12_000);
      size(c.cover);
    }
  });

  it('every ink reads on the darkest parchment behind the text (4.5:1, spec §7.11)', () => {
    // The darkest 1 % of public/chronicles/book/parchment.webp inside the margins, measured from the picture.
    const parchment = [197, 165, 111];
    const css = readFileSync('src/ui/chronicles/chronicles.css', 'utf8');
    const token = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))![1];
    const light = (c: number[]) => c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    for (const [name, ink] of [['text', token('ink-t')], ['soft', token('ink-soft')], ...CHAPTERS.map((c) => [c.id, c.ink])]) {
      expect((light(parchment) + 0.05) / (light(rgb(ink)) + 0.05), name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('a page never states a rule of the fight as a manual (LORE_BIBLE §7)', () => {
    for (const c of CHAPTERS) if (c.kind === 'biome') for (const lang of ['en', 'pt'] as const) {
      const omen = c.text[lang].pages.omen;
      expect(`${omen.body.join(' ')} ${omen.caption}`).not.toMatch(/\d|damage|\bdano|weak|fraque|phase|\bfase/i);
    }
  });
});

describe('Chronicles rules', () => {
  it('R2, R3: an open portal with an unread chapter opens the book; the others keep the panel', () => {
    const p = defaultProfile();
    expect(opensBook(p, FOREST)).toBe(true);
    markRead(p, FOREST);
    expect(opensBook(p, FOREST)).toBe(false);
    for (const s of SEAMS.slice(1)) expect(opensBook(p, s.biomeId)).toBe(false); // sealed
    SEAMS.slice(1).forEach((s, i) => { // each first clear opens the next portal, and with it the next chapter
      p.biomesCleared.push(SEAMS[i].biomeId);
      expect([s.biomeId, opensBook(p, s.biomeId)]).toEqual([s.biomeId, true]);
      markRead(p, s.biomeId);
      expect(opensBook(p, s.biomeId)).toBe(false);
    });
  });

  it('marks are kept once and only for chapters that exist', () => {
    const p = defaultProfile();
    markRead(p, FOREST); markRead(p, FOREST); markRead(p, 'biome.nowhere');
    expect(p.chronicles.read).toEqual([FOREST]);
    markSeen(p, FOREST, 'past'); markSeen(p, FOREST, 'past');
    expect(p.chronicles.seen).toEqual([`${FOREST}/past`]);
  });

  it('R7: each extra page opens from its own fact and from nothing else', () => {
    const page = (id: string) => [...forest.extras, ...orin.extras].find((x) => x.id === id)!.unlock!;
    const p = defaultProfile();
    for (const id of ['springhead', 'heart', 'margins', 'hands', 'needle', 'hole']) expect([id, unlockMet(p, page(id))]).toEqual([id, false]);
    p.chronicles.secrets.push(FOREST);
    p.chronicles.bosses.push('enemy.warden');
    p.discoveredRelics.push('relic.void_compass');
    p.biomesCleared.push('biome.void_dimension');
    p.chronicles.heroRuns[ORIN] = 2;
    expect(['springhead', 'heart', 'margins', 'hands', 'needle', 'hole'].map((id) => unlockMet(p, page(id)))).toEqual([true, true, false, false, true, true]);
    p.chronicles.heroRuns[ORIN] = 3;
    expect(unlockMet(p, page('margins'))).toBe(true);
  });

  it('R8: a sealed world or hero is a mystery; the open ones list story, creatures and extras in order', () => {
    const p = defaultProfile();
    expect(chapterSealed(p, forest)).toBe(false);
    expect(chapterSealed(p, orin)).toBe(true);
    p.unlockedCharacters.push(ORIN);
    expect(chapterSealed(p, orin)).toBe(false);
    p.chronicles.bosses.push('enemy.warden');
    const pages = bookPages(p, forest);
    expect(pages.map((x) => x.id)).toEqual(['discovery', 'past', 'corruption', 'inhabitants', 'guardian', 'omen', 'springhead', 'heart', 'creatures', 'traces']);
    expect(pages.filter((x) => x.sealed).map((x) => x.id)).toEqual(['springhead']);
    expect(bookPages(p, orin).some((x) => x.id === 'creatures')).toBe(false);
    // Nobody walks in the Prison Heart but its king: no page of records with nothing on it.
    expect(bookPages(p, biomeChapter('biome.prison_heart')!).some((x) => x.id === 'creatures')).toBe(false);
  });

  it('counts pages and creatures found, and marks what is new', () => {
    const p = defaultProfile();
    expect(chapterProgress(p, forest)).toEqual({ found: 6, total: 21, fresh: 0 });
    p.chronicles.creatures.push('enemy.thornling', 'enemy.crawler');
    p.chronicles.bosses.push('enemy.warden');
    expect(chapterProgress(p, forest)).toEqual({ found: 8, total: 21, fresh: 2 });
    markSeen(p, FOREST, 'heart');
    markSeen(p, FOREST, 'enemy.thornling');
    expect(chapterProgress(p, forest).fresh).toBe(0);
  });

  it('R9: the reveal queue holds unlocked heroes with a chapter, once, and never grants one', () => {
    const p = defaultProfile();
    expect(pendingReveals(p)).toEqual([]);
    p.unlockedCharacters.push('char.brann', ORIN);
    expect(pendingReveals(p)).toEqual(['char.brann', ORIN]);
    p.chronicles.heroesRevealed.push(ORIN);
    expect(pendingReveals(p)).toEqual(['char.brann']);
    p.chronicles.heroesRevealed.push('char.brann');
    expect(pendingReveals(p)).toEqual([]); // Kaizz was never locked, so never announced
    expect(p.unlockedCharacters).toEqual(['char.kaizz', 'char.brann', ORIN]);
  });
});

describe('Chronicles discoveries', () => {
  it('an expedition writes down its bosses, creatures, secrets and the hero who walked it', () => {
    const p = defaultProfile();
    settleRun(p, facts(p, { victory: true, bosses: ['enemy.warden'], creatures: ['enemy.thornling', 'enemy.thornling'], secrets: [FOREST] }));
    expect(p.chronicles).toMatchObject({ bosses: ['enemy.warden'], creatures: ['enemy.thornling'], secrets: [FOREST], heroRuns: { 'char.kaizz': 1 } });
    settleRun(p, facts(p, { rooms: 0 }));
    expect(p.chronicles.heroRuns['char.kaizz']).toBe(1); // left before the first room was cleared
    settleRun(p, facts(p, { creatures: ['enemy.barkhide'] }));
    expect(p.chronicles.creatures).toEqual(['enemy.thornling', 'enemy.barkhide']);
    expect(p.chronicles.heroRuns['char.kaizz']).toBe(2);
  });

  it('R10: the codex pays nothing and changes no run', () => {
    const settle = (known: boolean) => {
      const p = defaultProfile();
      if (known) { markRead(p, FOREST); p.chronicles.secrets.push(FOREST); p.chronicles.creatures.push('enemy.thornling'); p.chronicles.heroRuns['char.kaizz'] = 40; }
      settleRun(p, facts(p, { victory: true, bosses: ['enemy.warden'] }));
      const { chronicles: _, ...rest } = p;
      return rest;
    };
    expect(settle(true)).toEqual(settle(false));
  });

  it('the tracker notes each creature once as it appears, and the biome of a secret', () => {
    const w = makeWorld();
    const tr = new RunTracker(w);
    w.spawnEnemy('enemy.thornling', w.player.x + 5, w.player.y);
    w.spawnEnemy('enemy.thornling', w.player.x + 6, w.player.y);
    tr.update(); tr.update();
    w.events.emit('secretRevealed', { x: 0, y: 0, room: 0 });
    const f = tr.facts(false);
    expect(f.creaturesMet).toEqual(['enemy.thornling']);
    expect(f.secretBiomes).toEqual([w.biome.id]);
  });
});

describe('Save v5 (Chronicles)', () => {
  const load = (version: number, data: unknown): Profile => {
    const store = new MemoryStore();
    store.setItem('kaizzescape.profile', JSON.stringify({ format: 'kzs', version, savedAt: '', checksum: checksum(JSON.stringify(data)), data }));
    return new SaveStore(store).load();
  };

  it('a v4 save keeps everything, its heroes are not revealed again and its bosses are remembered', () => {
    const { chronicles: _, ...v4 } = defaultProfile();
    const run = { character: ORIN, victory: true, time: 1, kills: 1, rooms: 4, echoes: 1, seed: 1 };
    Object.assign(v4, { echoes: 120, unlockedCharacters: ['char.kaizz', ORIN], biomesCleared: [FOREST], achievements: ['ach.warden_slain', 'ach.archivist_slain'], history: [run, run, { ...run, character: 'char.kaizz', rooms: 0 }] });
    const p = load(4, v4);
    expect(p.echoes).toBe(120);
    expect(p.biomesCleared).toEqual([FOREST]);
    expect(p.chronicles.heroesRevealed).toEqual(['char.kaizz', ORIN]);
    expect([...p.chronicles.bosses].sort()).toEqual(['enemy.archivist', 'enemy.warden']);
    expect(p.chronicles.heroRuns).toEqual({ [ORIN]: 2 });
    expect(p.chronicles).toMatchObject({ read: [], seen: [], creatures: [], secrets: [] });
    expect(pendingReveals(p)).toEqual([]);
    expect(opensBook(p, FOREST)).toBe(true); // the book is new to this player
  });

  it('a v5 save round-trips; unknown ids and wrong types are dropped', () => {
    const p = defaultProfile();
    Object.assign(p.chronicles, { read: [FOREST], seen: [`${FOREST}/past`], creatures: ['enemy.thornling'], heroRuns: { [ORIN]: 3 } });
    expect(load(5, JSON.parse(JSON.stringify(p))).chronicles).toEqual(p.chronicles);
    const bad = JSON.parse(JSON.stringify(p));
    bad.chronicles = { read: ['x', FOREST, FOREST, 7], seen: 'no', heroesRevealed: ['char.nobody'], bosses: ['enemy.warden', 'enemy.zzz'], creatures: null, secrets: ['biome.zzz'], heroRuns: { [ORIN]: -2, 'char.kaizz': 2.7, 'char.zzz': 4 } };
    expect(load(5, bad).chronicles).toEqual({ read: [FOREST], seen: [], heroesRevealed: [], bosses: ['enemy.warden'], creatures: [], traces: [], secrets: [], heroRuns: { 'char.kaizz': 2 } });
    delete bad.chronicles;
    expect(load(5, bad).chronicles).toEqual(defaultProfile().chronicles);
  });

  it('every chapter lookup is by id', () => {
    expect(chapterOf(FOREST)).toBe(forest);
    expect(chapterOf('nope')).toBeNull();
    expect(biomeChapter(ORIN)).toBeNull();
  });
});
