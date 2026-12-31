import { BIOME_BY_ID } from '../data/biomes';
import { CHARACTER_BY_ID } from '../data/characters';
import { EXPEDITION, HEARTH_UPGRADE_BY_ID, HEARTH_UPGRADES, SEAM_BY_BIOME, SEAMS, TRAVERSAL, type HearthUpgrade } from '../data/hearth';
import { floorKindOf } from '../data/runPlan';
import { applyModifiers, type StatKey, type StatModifier } from '../data/relics';
import type { Profile } from '../save/save';
import type { RunKit } from '../sim/run';
import { metaModifiers, NODE_BY_ID } from './progression';

/**
 * The Weavers' Hearth rules (spec `docs/specs/HUB_AND_PROGRESSION.md` §4): which seams are open, what a cleared
 * expedition pays and opens, what the Forge and the Peddler sell, and what a run starts with. Pure functions over
 * the Profile, like `progression.ts`, so every rule is unit-testable. Nothing here is random, timed or paid with money.
 */

/** Sealed: its condition is unmet. New: open and never entered. Open: entered before. Cleared: beaten at least once. */
export type SeamState = 'sealed' | 'new' | 'open' | 'cleared';

export function seamState(profile: Profile, biomeId: string): SeamState {
  const seam = SEAM_BY_BIOME.get(biomeId);
  if (!seam || BIOME_BY_ID.get(biomeId)?.implemented !== true) return 'sealed';
  if (profile.biomesCleared.includes(biomeId)) return 'cleared';
  if (seam.requires !== null && !profile.biomesCleared.includes(seam.requires)) return 'sealed';
  return profile.seamsEntered.includes(biomeId) ? 'open' : 'new';
}

export function seamOpen(profile: Profile, biomeId: string): boolean {
  return seamState(profile, biomeId) !== 'sealed';
}

/** The Traversal (today's continuous run) opens once the last seam's biome is cleared (spec D3). */
export function traversalOpen(profile: Profile): boolean {
  return profile.biomesCleared.includes(TRAVERSAL.requires);
}

/** Records that the player stepped through a seam (it stops showing "New"). False, and no change, if it is sealed. */
export function enterSeam(profile: Profile, biomeId: string): boolean {
  if (!seamOpen(profile, biomeId)) return false;
  if (!profile.seamsEntered.includes(biomeId)) profile.seamsEntered.push(biomeId);
  return true;
}

export interface ExpeditionResult {
  /** This clear was the biome's first. */
  firstClear: boolean;
  /** Echoes paid by this clear (the first-clear bonus, or 0). */
  echoes: number;
  /** Seams this clear opened: the next biome's, or the Traversal's id after the last biome. */
  opened: string[];
  /** The time beat the biome's previous best (always true on a first clear). */
  newBest: boolean;
}

export const NOTHING: ExpeditionResult = { firstClear: false, echoes: 0, opened: [], newBest: false };

/**
 * Applies the end of an expedition. Only a victory through an open seam counts: it records the best time and, the
 * first time, pays the seam's bonus and opens what follows (spec D7). Defeats, sealed seams and unknown biomes
 * change nothing; the run's own Echoes are paid by `applyRun` either way.
 */
export function completeExpedition(profile: Profile, biomeId: string, outcome: { victory: boolean; time: number }): ExpeditionResult {
  const seam = SEAM_BY_BIOME.get(biomeId);
  if (!seam || !outcome.victory || !seamOpen(profile, biomeId)) return { ...NOTHING, opened: [] };
  const best = profile.biomeBest[biomeId];
  const newBest = best === undefined || outcome.time < best;
  if (newBest) profile.biomeBest[biomeId] = outcome.time;
  if (!profile.seamsEntered.includes(biomeId)) profile.seamsEntered.push(biomeId);
  if (profile.biomesCleared.includes(biomeId)) return { firstClear: false, echoes: 0, opened: [], newBest };
  const wasOpen = new Set(SEAMS.filter((s) => seamOpen(profile, s.biomeId)).map((s) => s.biomeId));
  const traversalWasOpen = traversalOpen(profile);
  profile.biomesCleared.push(biomeId);
  profile.echoes += seam.firstClearEchoes;
  profile.totalEchoes += seam.firstClearEchoes;
  const opened = SEAMS.filter((s) => !wasOpen.has(s.biomeId) && seamOpen(profile, s.biomeId)).map((s) => s.biomeId);
  if (!traversalWasOpen && traversalOpen(profile)) opened.push(TRAVERSAL.id);
  return { firstClear: true, echoes: seam.firstClearEchoes, opened, newBest };
}

// ------------------------------------------------------------------ Forge and Peddler
export function upgradeLevel(profile: Profile, id: string): number {
  return profile.hearth[id] ?? 0;
}

/** Echo price of the upgrade's next level; null when it is maxed or unknown. */
export function upgradeCost(profile: Profile, id: string): number | null {
  const up = HEARTH_UPGRADE_BY_ID.get(id);
  if (!up) return null;
  return up.costs[upgradeLevel(profile, id)] ?? null;
}

/** Buys the next level if it exists and is affordable. Returns false otherwise (no change). */
export function buyUpgrade(profile: Profile, id: string): boolean {
  const cost = upgradeCost(profile, id);
  if (cost === null || profile.echoes < cost) return false;
  profile.echoes -= cost;
  profile.hearth[id] = upgradeLevel(profile, id) + 1;
  profile.newlyBought.push(id);
  return true;
}

/** What the next level of an upgrade changes, in the hero's real numbers. `after` is null at the last level. */
export interface UpgradePreview {
  before: number;
  after: number | null;
}

/**
 * The exact value an upgrade acts on, now and after the next purchase (spec §4.4): the hero's own stat with the
 * Constellation and gear applied, the Loom's size, or the amount of a supply. Equal values mean no effect on this hero.
 */
export function upgradePreview(profile: Profile, id: string, heroId: string): UpgradePreview {
  const up = HEARTH_UPGRADE_BY_ID.get(id);
  const hero = CHARACTER_BY_ID.get(heroId);
  if (!up || !hero) throw new Error(`No preview for ${id} on ${heroId}`);
  const level = upgradeLevel(profile, id);
  const value = (l: number): number => {
    const e = up.effect;
    if (e.kind === 'stats') {
      const at: Profile = { ...profile, hearth: { ...profile.hearth, [id]: l } };
      return applyModifiers(hero.stats, [...metaModifiers(profile), ...hearthModifiers(at)])[e.modifiers[0].stat as StatKey];
    }
    if (e.kind === 'loomSlot') return Math.min(EXPEDITION.maxLoomSlots, hero.loomSlots + l);
    return e.kind === 'startGold' ? e.amount * l : l;
  };
  return { before: value(level), after: level < up.costs.length ? value(level + 1) : null };
}

/** Something bought since the last journey; `before` and `after` when it moved a value of this hero. */
export interface Bought {
  id: string;
  before?: number;
  after?: number;
}

/** Takes the purchases not told yet, each upgrade once with the whole of its change. An id no longer sold is dropped. */
export function takeNews(profile: Profile, heroId: string): Bought[] {
  const ids = profile.newlyBought;
  profile.newlyBought = [];
  return [...new Set(ids)].flatMap((id): Bought[] => {
    if (NODE_BY_ID.has(id)) return [{ id }];
    if (!HEARTH_UPGRADE_BY_ID.has(id)) return [];
    const level = Math.max(0, upgradeLevel(profile, id) - ids.filter((x) => x === id).length);
    const old: Profile = { ...profile, hearth: { ...profile.hearth, [id]: level } };
    return [{ id, before: upgradePreview(old, id, heroId).before, after: upgradePreview(profile, id, heroId).before }];
  });
}

/** Owned upgrades with their levels, in catalog order. */
function owned(profile: Profile): Array<{ up: HearthUpgrade; level: number }> {
  return HEARTH_UPGRADES.map((up) => ({ up, level: upgradeLevel(profile, up.id) })).filter((o) => o.level > 0);
}

/** Stat modifiers from Forge gear, one copy per level (they stack). Applies to expeditions and the Traversal. */
export function hearthModifiers(profile: Profile): StatModifier[] {
  const mods: StatModifier[] = [];
  for (const { up, level } of owned(profile)) {
    if (up.effect.kind !== 'stats') continue;
    for (let i = 0; i < level; i++) mods.push(...up.effect.modifiers);
  }
  return mods;
}

/** The catch-up kit for tier k (spec D4b): the loot a run would have found on its first k floors. Data in `EXPEDITION.kit`. */
export function catchUpKit(tier: number): RunKit {
  const k = Math.max(0, Math.floor(tier));
  const kit = EXPEDITION.kit;
  return {
    gold: kit.goldPerTier * k,
    catalysts: 0,
    extraLoomSlots: 0,
    sigilChoices: Math.min(k * kit.sigilChoicesPerTier, kit.maxSigilChoices),
    relicChoices: Math.floor(k / kit.tiersPerRelicChoice),
  };
}

/** Adds the owned Hearth upgrades' run effects to a kit; `traversal` keeps only those marked for the Traversal. */
function withSupplies(profile: Profile, kit: RunKit, traversal: boolean): RunKit {
  const out = { ...kit };
  for (const { up, level } of owned(profile)) {
    if (traversal && !up.traversal) continue;
    const e = up.effect;
    if (e.kind === 'startGold') out.gold += e.amount * level;
    else if (e.kind === 'catalyst') out.catalysts += level;
    else if (e.kind === 'loomSlot') out.extraLoomSlots += level;
    else if (e.kind === 'sigilChoice') out.sigilChoices += level;
    else if (e.kind === 'relicChoice') out.relicChoices += level;
  }
  return out;
}

/** What an expedition through the biome's seam starts with: its catch-up kit plus every Hearth supply. */
export function expeditionKit(profile: Profile, biomeId: string): RunKit {
  const seam = SEAM_BY_BIOME.get(biomeId);
  if (!seam) throw new Error(`No seam leads to ${biomeId}`);
  const kit = catchUpKit(seam.tier), { noRooms } = EXPEDITION.kit;
  if (floorKindOf(biomeId) === 'heart') {
    kit.sigilChoices += noRooms.sigilChoices;
    kit.relicChoices += noRooms.relicChoices;
  }
  return withSupplies(profile, kit, false);
}

/** What the Traversal starts with: no catch-up, only supplies that add options (spec §4.4). */
export function traversalKit(profile: Profile): RunKit {
  return withSupplies(profile, catchUpKit(0), true);
}
