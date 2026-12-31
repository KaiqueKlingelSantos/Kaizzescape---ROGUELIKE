import { noteRun } from '../narrative/progress';
import { GEAR_SLOTS } from '../data/gear';
import { EXPEDITION, expeditionPlan, HEARTH_PLAN, SEAM_BY_BIOME } from '../data/hearth';
import type { FloorPlan } from '../data/runPlan';
import type { Profile } from '../save/save';
import type { OpenRun, SavedRun } from '../save/openRun';
import { CHARACTER_BY_ID } from '../data/characters';
import type { Build } from '../sim/attributes';
import { RunState, type RunKit } from '../sim/run';
import { bringHome, loadoutOf, type Homecoming } from './arsenal';
import { NOTHING, completeExpedition, expeditionKit, hearthModifiers, seamOpen, traversalKit, type ExpeditionResult } from './hearth';
import { applyRun, metaModifiers, metaUnlockedSigils, previousLoomOf, riftOpenFor, runEchoes, type RunFacts, type RunOutcome } from './progression';

/**
 * How a profile starts and ends a run (spec `docs/specs/HUB_AND_PROGRESSION.md` §3, §4.4): the one place where the
 * Constellation, the Forge, the Peddler and the catch-up kit meet a RunState, and where a finished run is paid.
 */

function makeRun(profile: Profile, characterId: string, seed: number, kit: RunKit, plan?: FloorPlan[]): RunState {
  const run = new RunState(seed, characterId, [...metaModifiers(profile), ...hearthModifiers(profile)], metaUnlockedSigils(profile), 0, plan);
  run.applyKit(kit);
  // The Void rift (spec C7c) opens once the Hollow Sovereign has fallen, on expeditions too (D6).
  run.riftOpen = riftOpenFor(profile);
  run.previousLoom = previousLoomOf(profile);
  run.tracesKnown.push(...profile.chronicles.traces);
  run.dress(loadoutOf(profile, characterId));
  return run;
}

/** A hero as they would set out now: for the Arsenal's numbers. */
export function heroBuild(profile: Profile, characterId: string): Build {
  return { character: CHARACTER_BY_ID.get(characterId)!, permanent: [...metaModifiers(profile), ...hearthModifiers(profile)], worn: loadoutOf(profile, characterId), relics: [], boons: [] };
}

/** The continuous run through every biome (spec D3). `plan` is for debug builds. */
export function makeTraversalRun(profile: Profile, characterId: string, seed: number, plan?: FloorPlan[]): RunState {
  return makeRun(profile, characterId, seed, traversalKit(profile), plan);
}

/** The hero at home in the Hearth, dressed as they would set out. The Forge and the Peddler count only once they do. */
export function makeHearthRun(profile: Profile, characterId: string, seed: number): RunState {
  const run = new RunState(seed, characterId, metaModifiers(profile), metaUnlockedSigils(profile), 0, HEARTH_PLAN);
  dressAtHome(run, profile);
  return run;
}

/** After the arsenal may have changed: the hero at home wears what it says. Another object only when a piece is another one. */
export function dressAtHome(run: RunState, profile: Profile): void {
  const next = loadoutOf(profile, run.character.id);
  if (GEAR_SLOTS.some((s) => next[s] !== run.worn[s])) run.dress(next);
}

/** One biome floor at its tier (spec D1, D4), with the tier's catch-up kit and every supply. */
export function makeExpeditionRun(profile: Profile, characterId: string, seed: number, biomeId: string): RunState {
  return makeRun(profile, characterId, seed, expeditionKit(profile, biomeId), expeditionPlan(biomeId));
}

/** The run of an open journey, as the floor it was left on began. */
export function resumeRun(profile: Profile, saved: SavedRun): RunState {
  const run = makeRun(profile, saved.character, saved.seed, { gold: 0, catalysts: 0, extraLoomSlots: 0, sigilChoices: 0, relicChoices: 0 }, saved.plan);
  // What was found is found, even on the floor that starts over.
  for (const note of profile.openRun?.nowNotes.traces ?? []) run.tracesKnown.push(note);
  return run.restore(saved);
}

/** What an open journey pays when it is given up instead of continued. */
export function openRunEchoes(open: OpenRun): number {
  return open.now.retraced ? 0 : runEchoes(savedAsRun(open.now));
}

function savedAsRun(saved: SavedRun): RunState {
  return new RunState(saved.seed, saved.character, [], [], 0, saved.plan).restore(saved);
}

/** Ends the profile's open journey, if any: it is paid like an abandoned run, or like the win it was one step from. */
export function settleOpenRun(profile: Profile): SettledRun | null {
  const open = profile.openRun;
  if (!open) return null;
  const { creatures, bosses, ...notes } = open.nowNotes;
  return settleRun(profile, { run: savedAsRun(open.now), victory: open.won, ...notes, creaturesMet: creatures, bossesFelled: bosses });
}

export interface SettledRun {
  outcome: RunOutcome;
  /** What came home to the arsenal. */
  gear: Homecoming;
  /** What the expedition opened and paid on top of the run's own Echoes; null for the Traversal. */
  expedition: (ExpeditionResult & {
    /** Echoes paid by every clear, by tier (`EXPEDITION.clearPerTier`). */
    tierEchoes: number;
  }) | null;
}

/** Applies a finished run to the profile once: stats, Echoes and unlocks, then the seam it came through. A retraced one only closes. */
export function settleRun(profile: Profile, facts: RunFacts): SettledRun {
  profile.openRun = null; // paid and closed in the same write
  const biomeId = facts.run.expeditionBiome;
  if (facts.run.retraced) return { outcome: { echoes: 0, achievementEchoes: 0, newAchievements: [], newCharacters: [] }, gear: { found: [], scrapped: [], filings: 0 }, expedition: biomeId === null ? null : { ...NOTHING, tierEchoes: 0 } };
  const outcome = applyRun(profile, facts);
  noteRun(profile, facts);
  const gear = bringHome(profile, facts.run);
  if (biomeId === null) return { outcome, gear, expedition: null };
  const seam = SEAM_BY_BIOME.get(biomeId);
  const paid = facts.victory && seam !== undefined && seamOpen(profile, biomeId);
  const tierEchoes = paid ? EXPEDITION.clearPerTier * seam.tier : 0;
  const result = completeExpedition(profile, biomeId, { victory: facts.victory, time: facts.run.time });
  profile.echoes += tierEchoes;
  profile.totalEchoes += tierEchoes;
  profile.history[profile.history.length - 1].echoes += result.echoes + tierEchoes;
  return { outcome, gear, expedition: { ...result, tierEchoes } };
}
