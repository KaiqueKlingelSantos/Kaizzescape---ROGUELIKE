import type { BiomeChapter, ChapterDef, HeroChapter } from '../types';
import { FORGOTTEN_FOREST } from './forgotten_forest/chapter';
import { ORIN } from './orin/chapter';

/** Every chapter of the codex, in shelf order. A new chapter is a folder and one line here. */
export const CHAPTERS: readonly ChapterDef[] = [FORGOTTEN_FOREST, ORIN];

const BY_ID: ReadonlyMap<string, ChapterDef> = new Map(CHAPTERS.map((c) => [c.id, c]));

export function chapterOf(id: string): ChapterDef | null {
  return BY_ID.get(id) ?? null;
}

export function biomeChapter(id: string): BiomeChapter | null {
  const c = BY_ID.get(id);
  return c?.kind === 'biome' ? c : null;
}

export function heroChapter(id: string): HeroChapter | null {
  const c = BY_ID.get(id);
  return c?.kind === 'hero' ? c : null;
}
