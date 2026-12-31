import { TRAVERSAL } from '../data/hearth';
import type { Profile } from '../save/save';

/**
 * Seeds a player types (docs/specs/HUB_AND_PROGRESSION.md §6b): the same number rebuilds the same floor. Such a run is
 * `RunState.retraced`, and `settleRun` pays nothing for it.
 */
const MAX_SEED = 0xffffffff;
/** Digits a seed may have. */
export const SEED_DIGITS = String(MAX_SEED).length;
const LAST_SEEDS = 3;

/** The one number in what was typed or pasted ("Seed 123"), its digits grouped or not; null when it is not a seed. */
export function parseSeed(text: string): number | null {
  const digits = /^\D*(\d[\d\s]*)$/.exec(text.trim())?.[1].replace(/\s/g, '');
  if (!digits || digits.length > SEED_DIGITS) return null;
  const n = Number(digits);
  return n <= MAX_SEED ? n : null;
}

/** A seam lets a floor be played again only once it was cleared: a first win always counts. */
export function canRetrace(p: Profile, target: string): boolean {
  return target === TRAVERSAL.id ? p.wins > 0 : p.biomesCleared.includes(target);
}

/** The last seeds played behind a seam, newest first. */
export function lastSeeds(p: Profile, target: string): number[] {
  const out: number[] = [];
  for (let i = p.history.length - 1; i >= 0 && out.length < LAST_SEEDS; i--) {
    const r = p.history[i];
    if ((r.biome ?? TRAVERSAL.id) === target && !out.includes(r.seed)) out.push(r.seed);
  }
  return out;
}
