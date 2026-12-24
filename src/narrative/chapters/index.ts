import type { BiomeChapter, ChapterDef, HeroChapter } from '../types';
import { ABYSSAL_CATACOMBS } from './abyssal_catacombs/chapter';
import { ARCANE_RUINS } from './arcane_ruins/chapter';
import { BRANN } from './brann/chapter';
import { CRIMSON_CITADEL } from './crimson_citadel/chapter';
import { FORGOTTEN_FOREST } from './forgotten_forest/chapter';
import { ILUNE } from './ilune/chapter';
import { KAIZZ } from './kaizz/chapter';
import { ORIN } from './orin/chapter';
import { PRISON_HEART } from './prison_heart/chapter';
import { SEFA } from './sefa/chapter';
import { VESSA } from './vessa/chapter';
import { VOID_DIMENSION } from './void_dimension/chapter';

/** Every chapter of the codex, in shelf order. A new chapter is a folder and one line here. */
export const CHAPTERS: readonly ChapterDef[] = [
  FORGOTTEN_FOREST, ABYSSAL_CATACOMBS, CRIMSON_CITADEL, ARCANE_RUINS, VOID_DIMENSION, PRISON_HEART,
  KAIZZ, BRANN, VESSA, ORIN, SEFA, ILUNE,
];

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
