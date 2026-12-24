import { describe, expect, it } from 'vitest';
import { computeMetrics, kmMedian, mean, median, mergeSessions, MINIMUMS, NO_FILTER, wilson } from '../src/playtest/metrics';
import { compareTargets, TARGETS } from '../src/playtest/targets';
import { MILESTONES, type ProgressSnapshot, type RunEntry, type SessionRecord } from '../src/playtest/schema';
import { fakeRun, fakeSession } from './playtest-fixture.test';

const FOREST = 'biome.forgotten_forest';
const VOID = 'biome.void_dimension';
const tally = { owned: 1, total: 2 };
const progress = (over: Partial<ProgressSnapshot> = {}): ProgressSnapshot => ({
  activeSeconds: 3600, heroes: tally, biomes: tally, bosses: tally, constellation: tally, hearth: tally, achievements: tally, sigils: tally, relics: tally, share: 0.5, biomeBest: {},
  milestones: Object.fromEntries(MILESTONES.map((m) => [m, null])) as ProgressSnapshot['milestones'], ...over,
});
/** One session per participant with the given runs. */
const people = (n: number, runs: (i: number) => RunEntry[], over: (i: number) => Partial<SessionRecord> = () => ({})) =>
  Array.from({ length: n }, (_, i) => fakeSession({ participant: `p${i}`, runs: runs(i), ...over(i) }));

describe('Playtest statistics', () => {
  it('mean, median and Wilson interval', () => {
    expect(mean([])).toBeNull();
    expect(median([])).toBeNull();
    expect(median([9, 1, 5])).toBe(5);
    expect(median([1, 2, 3, 100])).toBe(2.5);
    expect(mean([1, 2, 3, 100])).toBe(26.5);
    const w = wilson(5, 10)!;
    expect(w.low).toBeCloseTo(0.2366, 3);
    expect(w.high).toBeCloseTo(0.7634, 3);
    expect(wilson(0, 10)!.low).toBe(0);
    expect(wilson(0, 10)!.high).toBeCloseTo(0.2775, 3);
    expect(wilson(0, 0)).toBeNull();
  });

  it('the median time to an event counts the people who are not there yet', () => {
    const at = (t: number, event = true) => ({ t, event });
    expect(kmMedian([at(1), at(2), at(3)])).toBe(2);
    // Two fast winners among six people do not make the typical player fast.
    expect(kmMedian([at(1), at(2), at(50, false), at(50, false), at(50, false), at(50, false)])).toBeNull();
    // Someone who stopped early says nothing about later times.
    expect(kmMedian([at(1, false), at(10), at(20), at(30)])).toBe(20);
    expect(kmMedian([])).toBeNull();
  });
});

describe('Playtest metrics: which data counts', () => {
  it('keeps one copy of a session, the most complete one, and one copy of a run', () => {
    const run = fakeRun({ id: 'r1' });
    const early = fakeSession({ id: 's1', revision: 3, runs: [] });
    const late = fakeSession({ id: 's1', revision: 9, runs: [run] });
    const other = fakeSession({ id: 's2', runs: [{ ...run }] });
    const m = mergeSessions([[late], [early, other]]);
    expect(m.sessions.map((s) => [s.id, s.revision, s.runs.length])).toEqual([['s1', 9, 1], ['s2', 1, 0]]);
    expect(m.duplicates).toBe(1);
  });

  it('leaves automated sessions out unless asked, and says how many there were', () => {
    const data = [...people(2, () => [fakeRun()]), fakeSession({ participant: 'bot', build: 'automated', runs: [fakeRun(), fakeRun()] })];
    const m = computeMetrics(data, NO_FILTER);
    expect([m.participants, m.sessions, m.runs, m.automatedSessions]).toEqual([2, 2, 2, 1]);
    expect(computeMetrics(data, { ...NO_FILTER, includeAutomated: true }).runs).toBe(4);
  });

  it('filters by group, version, hero and biome', () => {
    const data = [
      fakeSession({ participant: 'a', group: 'A', runs: [fakeRun({ hero: 'char.kaizz' }), fakeRun({ hero: 'char.brann', biome: VOID })] }),
      fakeSession({ participant: 'c', group: 'C', gameVersion: '0.2.0', runs: [fakeRun({ biome: null, traversal: true })] }),
    ];
    const runs = (f: object) => computeMetrics(data, { ...NO_FILTER, ...f }).runs;
    expect(runs({ group: 'A' })).toBe(2);
    expect(runs({ version: '0.2.0' })).toBe(1);
    expect(runs({ hero: 'char.brann' })).toBe(1);
    expect(runs({ biome: VOID })).toBe(1);
    expect(runs({ biome: 'traversal' })).toBe(1);
    expect(computeMetrics(data, { ...NO_FILTER, hero: 'char.brann' }).participants).toBe(1);
  });

  it('an open run is counted apart, not as a result', () => {
    const m = computeMetrics([fakeSession({ runs: [fakeRun(), fakeRun({ result: 'running', endedAt: null })] })], NO_FILTER);
    expect([m.runs, m.running]).toEqual([1, 1]);
  });

  it('says insufficient until there are enough runs from enough people', () => {
    const need = MINIMUMS.runs;
    const many = Array.from({ length: need.n * 2 }, () => fakeRun());
    // One tireless player is not a sample of players.
    expect(computeMetrics([fakeSession({ runs: many })], NO_FILTER).outcomes.victory).toMatchObject({ sufficient: false, participants: 1, n: need.n * 2, need });
    const few = people(need.participants, () => [fakeRun()]);
    expect(computeMetrics(few, NO_FILTER).outcomes.victory.sufficient).toBe(false);
    const enough = people(need.participants, () => Array.from({ length: Math.ceil(need.n / need.participants) }, () => fakeRun()));
    expect(computeMetrics(enough, NO_FILTER).outcomes.victory.sufficient).toBe(true);
    expect(computeMetrics([], NO_FILTER).runLength).toMatchObject({ n: 0, mean: null, median: null, sufficient: false });
  });
});

describe('Playtest metrics: results', () => {
  it('victory, defeat and abandon add up; abandoned runs do not shorten the run length', () => {
    const data = [fakeSession({ runs: [
      fakeRun({ activeSeconds: 600 }), fakeRun({ result: 'defeat', activeSeconds: 300 }), fakeRun({ result: 'defeat', activeSeconds: 1200 }),
      fakeRun({ result: 'abandoned', reason: 'menu', activeSeconds: 10 }), fakeRun({ result: 'abandoned', reason: 'closed', activeSeconds: 10 }),
    ] })];
    const m = computeMetrics(data, NO_FILTER);
    expect([m.outcomes.victory.hits, m.outcomes.defeat.hits, m.outcomes.abandoned.hits]).toEqual([1, 2, 2]);
    expect(m.outcomes.victory.rate! + m.outcomes.defeat.rate! + m.outcomes.abandoned.rate!).toBeCloseTo(1);
    expect(m.reasons).toEqual({ menu: 1, closed: 1, stopped: 0 });
    expect(m.runLength).toMatchObject({ n: 3, mean: 700, median: 600 });
  });

  it('defeats by biome, with the Traversal as its own row', () => {
    const d = (biome: string | null) => fakeRun({ biome, traversal: biome === null, result: 'defeat' });
    const m = computeMetrics([fakeSession({ runs: [d(FOREST), fakeRun(), d(VOID), d(null)] })], NO_FILTER);
    expect(m.biomes.map((b) => [b.key, b.defeat.hits, b.defeat.n])).toEqual([[FOREST, 1, 2], [VOID, 1, 1], ['traversal', 1, 1]]);
  });

  it('bosses by encounters lost; leaving is not a loss', () => {
    const b = (outcome: 'won' | 'lost' | 'left') => fakeRun({ bosses: [{ id: 'enemy.warden', biome: FOREST, floor: 1, outcome, seconds: 60, damage: 0 }] });
    const [boss] = computeMetrics([fakeSession({ runs: [b('lost'), b('won'), b('won'), b('left')] })], NO_FILTER).bosses;
    expect(boss).toMatchObject({ id: 'enemy.warden', won: 2, left: 1, lost: { hits: 1, n: 4, rate: 0.25 } });
  });

  it('attempts until the first win keep the people who have not won', () => {
    const lose = (attempt: number) => fakeRun({ result: 'defeat', attempt });
    const win = (attempt: number) => fakeRun({ attempt });
    const data = [
      fakeSession({ participant: 'a', runs: [win(1), lose(2)] }),
      fakeSession({ participant: 'b', runs: [lose(1), lose(2), win(3)] }),
      fakeSession({ participant: 'c', runs: [lose(1), lose(2), lose(3), lose(4), lose(5)] }),
      // Won before the recording of this biome that survived: the attempt count is not known.
      fakeSession({ participant: 'd', runs: [fakeRun({ attempt: 7, context: { heroes: 1, biomesOpen: 2, constellation: 0, hearthLevels: 0, clearedBefore: true } })] }),
      fakeSession({ participant: 'e', clean: false, runs: [win(1)] }),
    ];
    const [row] = computeMetrics(data, NO_FILTER).attempts;
    expect(row).toMatchObject({ key: FOREST, n: 3, winners: 2, notYet: 1, unknown: 2, meanOfWinners: 2, median: 3 });
  });

  it('biomes come in the order of the game, the Traversal last, whatever was played first', () => {
    const runs = [fakeRun({ biome: null, traversal: true }), fakeRun({ biome: 'biome.crimson_citadel' }), fakeRun()];
    const m = computeMetrics([fakeSession({ runs })], NO_FILTER);
    const order = ['biome.forgotten_forest', 'biome.crimson_citadel', 'traversal'];
    expect(m.biomes.map((b) => b.key)).toEqual(order);
    expect(m.attempts.map((b) => b.key)).toEqual(order);
  });

  it('a hero filter does not hide the win that ended an attempt count', () => {
    const data = [fakeSession({ participant: 'a', runs: [fakeRun({ hero: 'char.brann', result: 'defeat', attempt: 1 }), fakeRun({ hero: 'char.kaizz', attempt: 2 })], progress: progress() }), fakeSession({ participant: 'b', runs: [], progress: progress() })];
    const m = computeMetrics(data, { ...NO_FILTER, hero: 'char.brann' });
    expect(m.runs).toBe(1);
    expect(m.attempts[0]).toMatchObject({ winners: 1, notYet: 0 });
    expect(m.progress.n).toBe(2);
  });

  it('time to a milestone uses each person\'s latest snapshot and leaves out profiles played elsewhere', () => {
    const at = (firstVictory: number | null, activeSeconds = 7200) => progress({ activeSeconds, milestones: { ...progress().milestones, firstVictory } });
    const data = [
      fakeSession({ participant: 'a', startedAt: '2026-01-01T00:00:00.000Z', progress: at(null, 100) }),
      fakeSession({ participant: 'a', startedAt: '2026-01-02T00:00:00.000Z', progress: at(900) }),
      fakeSession({ participant: 'b', progress: at(1500) }),
      fakeSession({ participant: 'c', progress: at(null, 5000) }),
      fakeSession({ participant: 'old', clean: false, progress: at(5) }),
    ];
    const t = computeMetrics(data, NO_FILTER).milestones.firstVictory;
    expect(t).toMatchObject({ n: 3, reached: 2, notYet: 1, meanOfReached: 1200, median: 1500, longestWithout: 5000 });
  });

  it('where people die, and by what', () => {
    const dead = (roomType: string, id: string | null) => fakeRun({ result: 'defeat', defeat: { biome: FOREST, floor: 1, roomType, cause: { kind: id ? 'enemy' : 'ranged', id, element: null, certainty: id ? 'certain' : 'unknown' }, foes: [] } });
    const m = computeMetrics([fakeSession({ runs: [dead('boss', 'enemy.warden'), dead('boss', 'enemy.warden'), dead('elite', null)] })], NO_FILTER);
    expect(m.deaths.places.map((p) => [p.roomType, p.count])).toEqual([['boss', 2], ['elite', 1]]);
    expect(m.deaths.causes[0]).toMatchObject({ id: 'enemy.warden', certainty: 'certain', count: 2 });
    expect(m.deaths.sample.n).toBe(3);
  });

  it('pick rate is over offers, win rate over finished runs that held it', () => {
    const offer = (taken: string | null) => ({ kind: 'sigil' as const, offered: ['sigil.echo', 'sigil.multishot'], taken });
    const data = [fakeSession({ runs: [
      fakeRun({ offers: [offer('sigil.echo'), offer(null)], loom: ['sigil.echo'] }),
      fakeRun({ result: 'defeat', offers: [offer('sigil.echo')], loom: ['sigil.echo', 'sigil.echo'] }),
      fakeRun({ result: 'abandoned', loom: ['sigil.echo'] }),
    ] })];
    const echo = computeMetrics(data, NO_FILTER).sigils.find((s) => s.id === 'sigil.echo')!;
    expect(echo.picked).toMatchObject({ hits: 2, n: 3 });
    expect(echo.wins).toMatchObject({ hits: 1, n: 2 });
    expect(computeMetrics(data, NO_FILTER).sigils.find((s) => s.id === 'sigil.multishot')!.picked).toMatchObject({ hits: 0, n: 3 });
  });
});

describe('Playtest targets', () => {
  const h = 3600;
  it('compares with the owner\'s hypotheses, or says there is not enough data', () => {
    expect(TARGETS.every((t) => t.min < t.max)).toBe(true);
    const verdict = (minutes: number, n = 6) => compareTargets(computeMetrics(people(n, () => [fakeRun({ activeSeconds: minutes * 60 })], () => ({ progress: progress() })), NO_FILTER)).find((r) => r.target.id === 'firstExpedition')!.verdict;
    expect(verdict(12, 1)).toBe('insufficient');
    expect(verdict(5)).toBe('below');
    expect(verdict(12)).toBe('within');
    expect(verdict(30)).toBe('above');
  });

  it('nobody finished yet: insufficient, unless most already played past the target', () => {
    const verdict = (hours: number) => compareTargets(computeMetrics(people(6, () => [], () => ({ progress: progress({ activeSeconds: hours * h }) })), NO_FILTER)).find((r) => r.target.id === 'mainCampaign')!.verdict;
    expect(verdict(2)).toBe('insufficient');
    expect(verdict(9)).toBe('above');
  });
});
