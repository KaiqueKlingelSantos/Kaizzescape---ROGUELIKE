import type { TraceDef } from '../data/traces';
import type { Language } from '../save/save';

/**
 * The Chronicles (spec docs/chronicles/CHRONICLES_SPEC.md): a chapter is data. `chapter.ts` holds its structure, `text.en.ts`
 * and `text.pt.ts` its words; the rules are in `progress.ts` and the book that shows them in `ui/chronicles`.
 */

/** What opens an extra page. Always a fact the profile already holds (spec R7). */
export type Unlock =
  | { kind: 'secret'; biome: string }
  | { kind: 'boss'; enemy: string }
  | { kind: 'cleared'; biome: string }
  | { kind: 'heroRuns'; hero: string; runs: number }
  | { kind: 'relic'; relic: string };

/** How a spread is laid out: the picture on one side, across both, or the boss's own page. */
export type PageLayout = 'plateLeft' | 'plateRight' | 'wide' | 'boss' | 'craft';

export interface PageDef {
  id: string;
  layout: PageLayout;
  /** Picture under `public/chronicles`, without extension; `<plate>.glow.webp` holds its lights. */
  plate: string;
  /** Absent: part of the story, readable from the start. */
  unlock?: Unlock;
}

export interface CreatureDef {
  /** The enemy id, met in an expedition. */
  id: string;
  plate: string;
}

/** The hand that drew the ornaments, one per chapter (borders, corners, dividers, page mark). */
export type OrnamentId = 'roots' | 'bells' | 'ramparts' | 'script' | 'shards' | 'warp' | 'thread' | 'chain' | 'stitches' | 'stars' | 'orbits' | 'knots';

interface ChapterBase {
  /** The biome or hero id (spec R1). */
  id: string;
  ornament: OrnamentId;
  /** Ink of the ornaments and the light of the pictures (CSS colors, on parchment). */
  ink: string;
  light: string;
  /** Picture on the codex's index card. */
  cover: string;
  /** Read in order the first time. The last one closes the chapter. */
  pages: readonly PageDef[];
  /** Opened by playing; bound after the story. */
  extras: readonly PageDef[];
  text: Readonly<Record<Language, ChapterText>>;
}

export interface BiomeChapter extends ChapterBase {
  kind: 'biome';
  boss: string;
  creatures: readonly CreatureDef[];
  /** What can be found left along the way there (data/traces.ts). */
  traces: readonly TraceDef[];
}

export interface HeroChapter extends ChapterBase {
  kind: 'hero';
  /** The hero as the reveal shows it. */
  portrait: string;
}

export type ChapterDef = BiomeChapter | HeroChapter;

export interface PageText {
  title: string;
  /** Paragraphs. A story page holds 45 to 80 words (LORE_BIBLE §7). */
  body: readonly string[];
  /** The line under the picture, in the voice of whoever keeps the book. */
  caption?: string;
}

/** A thing left along the way. */
export interface TraceText {
  title: string;
  /** Said on the spot and kept in the codex. */
  text: string;
  /** What the hero it belongs to says on finding it. */
  own?: string;
  /** An echo: what one can answer, and what it does then. */
  options?: Readonly<Record<string, string>>;
  answers?: Readonly<Record<string, string>>;
}

export interface ChapterText {
  /** Over the chapter's first page and on its index card. */
  subtitle: string;
  pages: Readonly<Record<string, PageText>>;
  /** One or two sentences per creature id (biomes only). */
  creatures?: Readonly<Record<string, string>>;
  /** One per trace id (biomes only). */
  traces?: Readonly<Record<string, TraceText>>;
  /** What the hero says when the codex finds them (heroes only). */
  reveal?: string;
}
