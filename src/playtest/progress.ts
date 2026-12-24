import { BIOMES } from '../data/biomes';
import { CHARACTERS } from '../data/characters';
import { ENEMIES, bossTitleOf } from '../data/enemies';
import { HEARTH_UPGRADES } from '../data/hearth';
import { RELICS } from '../data/relics';
import { SIGILS } from '../data/sigils';
import { ACHIEVEMENTS, CONSTELLATION } from '../meta/progression';
import type { Profile } from '../save/save';
import type { ProgressSnapshot, RunContext, Tally } from './schema';

/** What a profile has unlocked, measured against the game's catalogs. Read-only over the Profile. */

/** Boss fights, a pair counting once: the ids `bossIntro` reports. */
export const BOSS_IDS: readonly string[] = [...new Set(ENEMIES.filter((e) => e.archetype === 'boss').map((e) => bossTitleOf(e).id))];
export const PLAYABLE_BIOMES: readonly string[] = BIOMES.filter((b) => b.implemented && !b.hub).map((b) => b.id);

const HEARTH_LEVELS = HEARTH_UPGRADES.reduce((n, u) => n + u.costs.length, 0);

function tally(owned: readonly string[], all: ReadonlyArray<{ id: string }>): Tally {
  return { owned: all.filter((x) => owned.includes(x.id)).length, total: all.length };
}

const hearthLevels = (p: Profile) => Object.values(p.hearth).reduce((n, l) => n + l, 0);

export type ProgressCounts = Omit<ProgressSnapshot, 'activeSeconds' | 'bosses' | 'milestones'>;

export function progressOf(p: Profile): ProgressCounts {
  const counts = {
    heroes: tally(p.unlockedCharacters, CHARACTERS),
    biomes: { owned: PLAYABLE_BIOMES.filter((b) => p.biomesCleared.includes(b)).length, total: PLAYABLE_BIOMES.length },
    constellation: tally(p.constellation, CONSTELLATION),
    hearth: { owned: hearthLevels(p), total: HEARTH_LEVELS },
    achievements: tally(p.achievements, ACHIEVEMENTS),
    sigils: tally(p.discoveredSigils, SIGILS),
    relics: tally(p.discoveredRelics, RELICS),
  };
  const all = Object.values(counts);
  return { ...counts, share: all.reduce((n, t) => n + t.owned, 0) / all.reduce((n, t) => n + t.total, 0), biomeBest: { ...p.biomeBest } };
}

/** Permanent unlocks with their level, to find what a purchase added: heroes, Constellation nodes, Hearth upgrades. */
export function unlocksOf(p: Profile): Map<string, number> {
  const out = new Map<string, number>(Object.entries(p.hearth));
  for (const id of [...p.unlockedCharacters, ...p.constellation]) out.set(id, 1);
  return out;
}

export function contextOf(p: Profile, biome: string | null, biomesOpen: number): RunContext {
  return {
    heroes: p.unlockedCharacters.length, biomesOpen, constellation: p.constellation.length, hearthLevels: hearthLevels(p),
    clearedBefore: biome === null ? p.wins > 0 : p.biomesCleared.includes(biome),
  };
}
