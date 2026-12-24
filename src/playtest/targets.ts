import type { Metrics, Sample, TimeTo } from './metrics';

/**
 * The owner's first guesses of how long the game should take. They are HYPOTHESES to be tested with people, not
 * measurements and not acceptance criteria: when the data disagrees, either the game or the guess may be wrong.
 */
export interface Target {
  id: 'firstExpedition' | 'mainCampaign' | 'relevantUnlocks' | 'completionist';
  /** Seconds of active time (play and Hearth; menus, pauses and idle time excluded). */
  min: number;
  max: number;
}

const MIN = 60;
const HOUR = 3600;

export const TARGETS: readonly Target[] = [
  // The first run that ends in victory or defeat.
  { id: 'firstExpedition', min: 10 * MIN, max: 20 * MIN },
  // Every biome cleared once (milestone `allBiomes`).
  { id: 'mainCampaign', min: 4 * HOUR, max: 8 * HOUR },
  // 90 % of everything that can be unlocked (milestone `nearlyAll`).
  { id: 'relevantUnlocks', min: 15 * HOUR, max: 25 * HOUR },
  // All of it (milestone `full`).
  { id: 'completionist', min: 25 * HOUR, max: 40 * HOUR },
];

export type Verdict = 'insufficient' | 'below' | 'within' | 'above';

export interface TargetRow {
  target: Target;
  sample: Sample;
  /** Typical time in seconds, or null when it is not known yet. */
  value: number | null;
  verdict: Verdict;
}

export function compareTargets(m: Metrics): TargetRow[] {
  return TARGETS.map((target) => {
    if (target.id === 'firstExpedition') return row(target, m.firstExpedition, m.firstExpedition.median, false);
    const t = m.milestones[target.id === 'mainCampaign' ? 'allBiomes' : target.id === 'relevantUnlocks' ? 'nearlyAll' : 'full'];
    return row(target, t, t.median, mostPast(t, target.max));
  });
}

/** Even with nobody there yet, the target is beaten once more than half have played past it. */
function mostPast(t: TimeTo, max: number): boolean {
  return t.points.filter((o) => o.t > max).length > t.points.length / 2;
}

function row(target: Target, sample: Sample, value: number | null, past: boolean): TargetRow {
  const verdict: Verdict = !sample.sufficient ? 'insufficient' : value === null ? (past ? 'above' : 'insufficient') : value < target.min ? 'below' : value > target.max ? 'above' : 'within';
  return { target, sample, value, verdict };
}
