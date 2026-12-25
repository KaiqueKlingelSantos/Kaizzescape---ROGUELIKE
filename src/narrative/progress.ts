import { CHARACTER_BY_ID } from '../data/characters';
import { seamOpen } from '../meta/hearth';
import type { RunFacts } from '../meta/progression';
import type { Profile } from '../save/save';
import { biomeChapter, chapterOf, heroChapter } from './chapters';
import type { ChapterDef, PageDef, Unlock } from './types';

/**
 * The codex's rules (CHRONICLES_SPEC §3), pure over the profile. A page opens because the profile proves something, so
 * nothing here can drift from what the player did, and nothing here pays, costs or changes a run (R10).
 */

/** The page of creature records, bound at the end of a world's chapter. */
export const CREATURES_PAGE = 'creatures';

export interface BookPage {
  /** A `PageDef` id, or `CREATURES_PAGE`. */
  id: string;
  /** Null for the creature records. */
  def: PageDef | null;
  /** The page is bound but closed: the book shows what opens it (R8). */
  sealed: boolean;
}

function add(list: string[], id: string): void {
  if (!list.includes(id)) list.push(id);
}

export function unlockMet(profile: Profile, u: Unlock): boolean {
  const c = profile.chronicles;
  switch (u.kind) {
    case 'secret': return c.secrets.includes(u.biome);
    case 'boss': return c.bosses.includes(u.enemy);
    case 'cleared': return profile.biomesCleared.includes(u.biome);
    case 'heroRuns': return (c.heroRuns[u.hero] ?? 0) >= u.runs;
    case 'relic': return profile.discoveredRelics.includes(u.relic);
  }
}

/** A world behind a sealed portal, or a hero not yet found: the codex shows a mystery and how to end it. */
export function chapterSealed(profile: Profile, chapter: ChapterDef): boolean {
  return chapter.kind === 'biome' ? !seamOpen(profile, chapter.id) : !profile.unlockedCharacters.includes(chapter.id);
}

/** R3: only an open portal whose chapter was never finished, skipped or started from opens the book by itself. */
export function opensBook(profile: Profile, target: string): boolean {
  const c = biomeChapter(target);
  return c !== null && !chapterSealed(profile, c) && !profile.chronicles.read.includes(target);
}

/** The whole chapter as the codex binds it: the story, the pages play opens, then the creatures. */
export function bookPages(profile: Profile, chapter: ChapterDef): BookPage[] {
  const pages: BookPage[] = [...chapter.pages, ...chapter.extras].map((def) => ({ id: def.id, def, sealed: def.unlock !== undefined && !unlockMet(profile, def.unlock) }));
  if (chapter.kind === 'biome' && chapter.creatures.length > 0) pages.push({ id: CREATURES_PAGE, def: null, sealed: false });
  return pages;
}

/** A newcomer's very first portal shows one page: the chapter waits for the next visit, after a first fight (NAR-3). */
export function briefBook(profile: Profile): boolean {
  return profile.runs === 0 && profile.chronicles.read.length === 0 && profile.openRun === null;
}

/** The story alone, as a portal or a hero's arrival opens it. */
export function storyPages(chapter: ChapterDef): BookPage[] {
  return chapter.pages.map((def) => ({ id: def.id, def, sealed: false }));
}

/** Extra pages and creature records found so far, by the id they are marked with. */
function finds(profile: Profile, chapter: ChapterDef): string[] {
  const pages = chapter.extras.filter((p) => unlockMet(profile, p.unlock!)).map((p) => p.id);
  return chapter.kind === 'biome' ? [...pages, ...chapter.creatures.filter((c) => profile.chronicles.creatures.includes(c.id)).map((c) => c.id)] : pages;
}

export function isFresh(profile: Profile, chapter: ChapterDef, id: string): boolean {
  return !profile.chronicles.seen.includes(`${chapter.id}/${id}`) && finds(profile, chapter).includes(id);
}

export function chapterProgress(profile: Profile, chapter: ChapterDef): { found: number; total: number; fresh: number } {
  const found = finds(profile, chapter);
  return {
    found: chapter.pages.length + found.length,
    total: chapter.pages.length + chapter.extras.length + (chapter.kind === 'biome' ? chapter.creatures.length : 0),
    fresh: found.filter((id) => isFresh(profile, chapter, id)).length,
  };
}

export function markRead(profile: Profile, chapterId: string): void {
  if (chapterOf(chapterId)) add(profile.chronicles.read, chapterId);
}

export function markSeen(profile: Profile, chapterId: string, page: string): void {
  if (chapterOf(chapterId)) add(profile.chronicles.seen, `${chapterId}/${page}`);
}

/** Heroes to present, in roster order: unlocked by play or Echoes, with a chapter, never presented (R9). */
export function pendingReveals(profile: Profile): string[] {
  return profile.unlockedCharacters.filter((id) => heroChapter(id) !== null && CHARACTER_BY_ID.get(id)?.unlock.kind !== 'default' && !profile.chronicles.heroesRevealed.includes(id));
}

export function markRevealed(profile: Profile, heroId: string): void {
  add(profile.chronicles.heroesRevealed, heroId);
}

/** What one finished run adds to the codex. A run left before its first cleared room is not a journey. */
export function noteRun(profile: Profile, facts: RunFacts): void {
  const c = profile.chronicles;
  for (const id of facts.run.bossesDefeated) add(c.bosses, id);
  for (const id of facts.bossesFelled ?? []) add(c.bosses, id);
  for (const id of facts.creaturesMet ?? []) add(c.creatures, id);
  for (const id of facts.secretBiomes ?? []) add(c.secrets, id);
  if (facts.run.roomsCleared > 0) c.heroRuns[facts.run.character.id] = (c.heroRuns[facts.run.character.id] ?? 0) + 1;
}
