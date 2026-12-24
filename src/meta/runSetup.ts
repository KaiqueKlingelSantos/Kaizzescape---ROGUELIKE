import { noteRun } from '../narrative/progress';
import { EXPEDITION, expeditionPlan, SEAM_BY_BIOME } from '../data/hearth';
import type { FloorPlan } from '../data/runPlan';
import type { Profile } from '../save/save';
import { RunState, type RunKit } from '../sim/run';
import { completeExpedition, expeditionKit, hearthModifiers, seamOpen, traversalKit, type ExpeditionResult } from './hearth';
import { applyRun, metaModifiers, metaUnlockedSigils, previousLoomOf, riftOpenFor, type RunFacts, type RunOutcome } from './progression';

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
  return run;
}

/** The continuous run through every biome (spec D3). `plan` is for debug builds. */
export function makeTraversalRun(profile: Profile, characterId: string, seed: number, plan?: FloorPlan[]): RunState {
  return makeRun(profile, characterId, seed, traversalKit(profile), plan);
}

/** One biome floor at its tier (spec D1, D4), with the tier's catch-up kit and every supply. */
export function makeExpeditionRun(profile: Profile, characterId: string, seed: number, biomeId: string): RunState {
  return makeRun(profile, characterId, seed, expeditionKit(profile, biomeId), expeditionPlan(biomeId));
}

export interface SettledRun {
  outcome: RunOutcome;
  /** What the expedition opened and paid on top of the run's own Echoes; null for the Traversal. */
  expedition: (ExpeditionResult & {
    /** Echoes paid by every clear, by tier (`EXPEDITION.clearPerTier`). */
    tierEchoes: number;
  }) | null;
}

/** Applies a finished run to the profile once: stats, Echoes and unlocks, then the seam it came through. */
export function settleRun(profile: Profile, facts: RunFacts): SettledRun {
  const biomeId = facts.run.expeditionBiome;
  const outcome = applyRun(profile, facts);
  noteRun(profile, facts);
  if (biomeId === null) return { outcome, expedition: null };
  const seam = SEAM_BY_BIOME.get(biomeId);
  const paid = facts.victory && seam !== undefined && seamOpen(profile, biomeId);
  const tierEchoes = paid ? EXPEDITION.clearPerTier * seam.tier : 0;
  const result = completeExpedition(profile, biomeId, { victory: facts.victory, time: facts.run.time });
  profile.echoes += tierEchoes;
  profile.totalEchoes += tierEchoes;
  profile.history[profile.history.length - 1].echoes += result.echoes + tierEchoes;
  return { outcome, expedition: { ...result, tierEchoes } };
}
