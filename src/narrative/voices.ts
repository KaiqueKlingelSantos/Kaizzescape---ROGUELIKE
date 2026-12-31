import { BOSS_VOICES, KEEPER_VOICES, voiceIdOf, type BossMoment, type Line } from '../data/voices';
import { HEARTH_UPGRADES, type HearthVendor } from '../data/hearth';
import { upgradeCost } from '../meta/hearth';
import type { Profile } from '../save/save';

/** Which line is said (docs/quality-audit/VOZES.md). By rule, never by chance: the count of journeys takes turns. */

const turn = (lines: readonly Line[], n: number): Line => lines[n % lines.length];

/** What a boss says as the fight begins: to a stranger, to someone who lost, to someone who won, or to an old acquaintance. */
export function bossGreeting(voice: string, profile: Profile, hero: string): Line | null {
  const v = BOSS_VOICES[voice];
  if (!v) return null;
  const known = (ids: readonly string[]) => ids.some((id) => voiceIdOf(id) === voice);
  const beaten = known(profile.chronicles.bosses);
  const met = beaten || known(profile.chronicles.creatures);
  const own = v.heroes?.[hero];
  if (own && (!met || profile.runs % 2 === 0)) return own;
  const n = profile.runs >> (own ? 1 : 0); // the journeys its own line took are not turns of the others
  return turn(v.lines[beaten ? 'rematch' : met ? 'again' : 'meet']!, n);
}

export function bossLine(voice: string | null, moment: BossMoment, runs: number): Line | null {
  const lines = voice ? BOSS_VOICES[voice]?.lines[moment] : undefined;
  return lines ? turn(lines, runs) : null;
}

const lossesInARow = (p: Profile): number => {
  let n = 0;
  for (let i = p.history.length - 1; i >= 0 && !p.history[i].victory; i--) n++;
  return n;
};

/** Everything a keeper has to say now, the news first. Each visit says the next. */
export function keeperLines(vendor: HearthVendor, profile: Profile, hero: string): Line[] {
  const v = KEEPER_VOICES[vendor];
  const last = profile.history.at(-1);
  const boss = voiceIdOf(last?.by);
  const costs = HEARTH_UPGRADES.filter((u) => u.vendor === vendor).map((u) => upgradeCost(profile, u.id)).filter((c) => c !== null);
  const news = !last ? v.first
    : last.victory ? (last.biome === undefined ? v.escaped : [turn(v.won, profile.runs)])
      : boss ? [v.lostTo[boss]]
        : lossesInARow(profile) >= 3 ? v.streak : [turn(v.lost, profile.runs)];
  const purse = !costs.length ? v.soldOut : costs.every((c) => c > profile.echoes) ? v.poor : [];
  const own = v.heroes[hero];
  return [...news, ...(own ? [own] : []), ...purse, ...v.idle];
}

export const keeperThanks = (vendor: HearthVendor, sold: number): Line => turn(KEEPER_VOICES[vendor].bought, sold);
