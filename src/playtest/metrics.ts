import { RUN_PLAN } from '../data/runPlan';
import {
  emptyTime, MILESTONES, TIME_BUCKETS,
  type AbandonReason, type DamageCause, type GroupCode, type Milestone, type RunEntry, type SessionRecord, type TimeBucket,
} from './schema';

/**
 * What the recorded sessions say, over any number of imported files. Pure. Three rules hold everywhere:
 * automated sessions stay out unless asked for; every result carries its sample; and people who have not reached
 * something yet are counted, never silently dropped.
 */

/** The least data a result needs to be shown: `n` observations from at least `participants` different people. */
export interface Need { n: number; participants: number }

/**
 * Minimum samples, in one place. They are a floor against reading noise, not a promise of precision: at 20 runs a rate
 * is still uncertain by about ±20 points, which is why every rate also shows its interval.
 */
export const MINIMUMS = {
  /** Rates and lengths over all runs. */
  runs: { n: 20, participants: 5 },
  biome: { n: 12, participants: 5 },
  boss: { n: 10, participants: 5 },
  hero: { n: 10, participants: 4 },
  /** People, one observation each: times to a milestone, first expedition, progress. */
  people: { n: 5, participants: 5 },
  deaths: { n: 10, participants: 5 },
  /** Offers of one sigil or relic, and finished runs that held it. */
  item: { n: 12, participants: 5 },
} as const satisfies Record<string, Need>;

export interface Filter {
  group: GroupCode | null;
  version: string | null;
  hero: string | null;
  /** A biome id, or 'traversal'. */
  biome: string | null;
  includeAutomated: boolean;
}
export const NO_FILTER: Filter = { group: null, version: null, hero: null, biome: null, includeAutomated: false };
export const TRAVERSAL_KEY = 'traversal';

export interface Sample {
  n: number;
  participants: number;
  need: Need;
  sufficient: boolean;
}
/** `hits` of `n`, with its Wilson 95 % interval. */
export interface Rate extends Sample { hits: number; rate: number | null; low: number | null; high: number | null }
export interface Length extends Sample { mean: number | null; median: number | null }
export interface TimeTo extends Sample {
  reached: number;
  notYet: number;
  /** Over those who got there only: always optimistic while some have not. */
  meanOfReached: number | null;
  /** Kaplan–Meier median over everyone; null while fewer than half are known to have got there. */
  median: number | null;
  /** The longest anyone has played without getting there. */
  longestWithout: number | null;
  /** The observations, for comparisons with a target. */
  points: Observation[];
}
export interface AttemptsRow extends Sample {
  key: string;
  winners: number;
  notYet: number;
  /** People left out: their profile was played elsewhere, or their first win is not in the data. */
  unknown: number;
  meanOfWinners: number | null;
  median: number | null;
}
export interface BiomeRow { key: string; victory: Rate; defeat: Rate; abandoned: Rate; length: Length }
export interface BossRow { id: string; won: number; left: number; lost: Rate; medianSeconds: number | null }
export interface HeroRow { id: string; runs: number; share: number; victory: Rate; length: Length }
export interface ItemRow {
  id: string;
  picked: Rate;
  /** Finished runs that held it, and how many were won. Long runs both win more and hold more: not a cause. */
  wins: Rate;
}
export interface DeathPlace { biome: string; floor: number; roomType: string; count: number }
export interface DeathCause extends DamageCause { count: number }

export interface Metrics {
  participants: number;
  sessions: number;
  /** Finished runs. `running` ones were still open when the file was exported. */
  runs: number;
  running: number;
  /** Automated sessions that match the filter, whether or not they are included. */
  automatedSessions: number;
  time: Record<TimeBucket, number>;
  runLength: Length;
  victoryLength: Length;
  /** Each clean participant's first run that ended in victory or defeat. */
  firstExpedition: Length;
  outcomes: Record<'victory' | 'defeat' | 'abandoned', Rate>;
  reasons: Record<AbandonReason, number>;
  biomes: BiomeRow[];
  bosses: BossRow[];
  heroes: HeroRow[];
  attempts: AttemptsRow[];
  milestones: Record<Milestone, TimeTo>;
  progress: Length;
  deaths: { sample: Sample; places: DeathPlace[]; causes: DeathCause[] };
  sigils: ItemRow[];
  relics: ItemRow[];
}

// ------------------------------------------------------------------ statistics
export function mean(v: readonly number[]): number | null {
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export function median(v: readonly number[]): number | null {
  if (v.length === 0) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Wilson score interval, 95 %: unlike the usual ±, it stays inside 0–1 and holds for small samples. */
export function wilson(hits: number, n: number): { low: number; high: number } | null {
  if (n <= 0) return null;
  const z = 1.959964;
  const p = hits / n;
  const d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d;
  const half = (z / d) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return { low: Math.max(0, mid - half), high: Math.min(1, mid + half) };
}

/** `event`: it happened at `t`. Otherwise the person was watched until `t` and it had not happened. */
export interface Observation { t: number; event: boolean }

/** Kaplan–Meier median: the time by which half the people get there, counting those who have not yet. Null if unknown. */
export function kmMedian(obs: readonly Observation[]): number | null {
  // At equal times the events come first: someone last seen at t was still being watched at t.
  const s = [...obs].sort((a, b) => a.t - b.t || Number(b.event) - Number(a.event));
  let alive = 1;
  for (let i = 0; i < s.length; i++) {
    if (!s[i].event) continue;
    alive *= 1 - 1 / (s.length - i);
    if (alive <= 0.5 + 1e-9) return s[i].t;
  }
  return null;
}

// ------------------------------------------------------------------ merging files
/** One copy of every session (the most complete) and of every run, across files and repeated exports. */
export function mergeSessions(sources: ReadonlyArray<readonly SessionRecord[]>): { sessions: SessionRecord[]; duplicates: number } {
  const byId = new Map<string, SessionRecord>();
  let duplicates = 0;
  for (const list of sources) for (const s of list) {
    const have = byId.get(s.id);
    if (have) duplicates++;
    if (!have || s.revision > have.revision) byId.set(s.id, s);
  }
  const seen = new Set<string>();
  const sessions = [...byId.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id));
  return { duplicates, sessions: sessions.map((s) => {
    const runs = s.runs.filter((r) => !seen.has(r.id) && seen.add(r.id));
    return runs.length === s.runs.length ? s : { ...s, runs };
  }) };
}

// ------------------------------------------------------------------ aggregation
interface Row { run: RunEntry; who: string; clean: boolean }

const PLAN = RUN_PLAN.map((f) => f.biomeId);
/** Biomes in the order the game presents them, then anything unknown, the Traversal last. */
const place = (key: string) => (key === TRAVERSAL_KEY ? PLAN.length + 1 : PLAN.includes(key) ? PLAN.indexOf(key) : PLAN.length);
const inOrder = <T extends { key: string }>(rows: T[]): T[] => rows.sort((a, b) => place(a.key) - place(b.key));

const runKey = (r: RunEntry) => (r.traversal ? TRAVERSAL_KEY : r.biome ?? 'unknown');
const people = (rows: readonly Row[]) => new Set(rows.map((r) => r.who)).size;

function sample(n: number, participants: number, need: Need): Sample {
  return { n, participants, need, sufficient: n >= need.n && participants >= need.participants };
}

function rate(rows: readonly Row[], hit: (r: RunEntry) => boolean, need: Need): Rate {
  const hits = rows.filter((r) => hit(r.run)).length;
  return rateOf(hits, rows.length, people(rows), need);
}

function rateOf(hits: number, n: number, participants: number, need: Need): Rate {
  const w = wilson(hits, n);
  return { ...sample(n, participants, need), hits, rate: n ? hits / n : null, low: w?.low ?? null, high: w?.high ?? null };
}

function lengthOf(values: readonly number[], participants: number, need: Need): Length {
  return { ...sample(values.length, participants, need), mean: mean(values), median: median(values) };
}

function groupBy<T>(items: readonly T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of items) {
    const k = key(x);
    const l = out.get(k);
    if (l) l.push(x); else out.set(k, [x]);
  }
  return out;
}

const decided = (r: Row) => r.run.result === 'victory' || r.run.result === 'defeat';
const played = (rows: readonly Row[], need: Need) => lengthOf(rows.filter(decided).map((r) => r.run.activeSeconds), people(rows.filter(decided)), need);

export function computeMetrics(all: readonly SessionRecord[], f: Filter): Metrics {
  const matching = all.filter((s) => (f.group === null || s.group === f.group) && (f.version === null || s.gameVersion === f.version));
  const automated = matching.filter((s) => s.build === 'automated');
  // Facts about a person (first win, attempts, milestones) need all their runs: a hero or biome filter would hide the
  // win that ends an attempt count. Those use `everyone`, and only the group and version filters apply to them.
  const everyone = f.includeAutomated ? matching : matching.filter((s) => s.build === 'human');
  let sessions = everyone;
  const byRun = f.hero !== null || f.biome !== null;
  const fits = (r: RunEntry) => (f.hero === null || r.hero === f.hero) && (f.biome === null || runKey(r) === f.biome);
  if (byRun) sessions = sessions.filter((s) => s.runs.some(fits));

  const rowsOf = (list: readonly SessionRecord[], keep: (r: RunEntry) => boolean): Row[] =>
    list.flatMap((s) => s.runs.filter(keep).map((run) => ({ run, who: s.participant, clean: s.clean })));
  const rows = rowsOf(sessions, fits);
  const allRows = byRun ? rowsOf(everyone, () => true) : rows;
  const ended = rows.filter((r) => r.run.result !== 'running');
  const wins = ended.filter((r) => r.run.result === 'victory');
  const time = emptyTime();
  for (const s of sessions) for (const b of TIME_BUCKETS) time[b] += s.time[b];
  const reasons: Metrics['reasons'] = { menu: 0, closed: 0, stopped: 0 };
  for (const r of ended) if (r.run.reason) reasons[r.run.reason]++;

  return {
    participants: new Set(sessions.map((s) => s.participant)).size, sessions: sessions.length, runs: ended.length, running: rows.length - ended.length, automatedSessions: automated.length, time,
    runLength: played(ended, MINIMUMS.runs),
    victoryLength: played(wins, MINIMUMS.runs),
    firstExpedition: firstExpedition(allRows),
    outcomes: {
      victory: rate(ended, (r) => r.result === 'victory', MINIMUMS.runs), defeat: rate(ended, (r) => r.result === 'defeat', MINIMUMS.runs), abandoned: rate(ended, (r) => r.result === 'abandoned', MINIMUMS.runs),
    },
    reasons,
    biomes: inOrder([...groupBy(ended, (r) => runKey(r.run))].map(([key, l]) => ({
      key, victory: rate(l, (r) => r.result === 'victory', MINIMUMS.biome), defeat: rate(l, (r) => r.result === 'defeat', MINIMUMS.biome), abandoned: rate(l, (r) => r.result === 'abandoned', MINIMUMS.biome),
      length: played(l, MINIMUMS.biome),
    }))),
    bosses: bosses(ended),
    heroes: [...groupBy(ended, (r) => r.run.hero)].map(([id, l]) => ({ id, runs: l.length, share: l.length / ended.length, victory: rate(l, (r) => r.result === 'victory', MINIMUMS.hero), length: played(l, MINIMUMS.hero) }))
      .sort((a, b) => b.runs - a.runs),
    attempts: attempts(allRows).filter((a) => f.biome === null || a.key === f.biome),
    ...participantMetrics(everyone),
    deaths: deaths(ended),
    sigils: items(ended, 'sigil', (r) => r.loom),
    relics: items(ended, 'relic', (r) => r.relics),
  };
}

function firstExpedition(rows: readonly Row[]): Length {
  const firsts: number[] = [];
  for (const l of groupBy(rows.filter((r) => r.clean), (r) => r.who).values()) {
    const first = l.filter((r) => decided(r) && !r.run.traversal).sort((a, b) => a.run.number - b.run.number)[0];
    if (first) firsts.push(first.run.activeSeconds);
  }
  return lengthOf(firsts, firsts.length, MINIMUMS.people);
}

function bosses(rows: readonly Row[]): BossRow[] {
  const met = rows.flatMap((r) => r.run.bosses.map((b) => ({ b, who: r.who })));
  return [...groupBy(met, (m) => m.b.id)].map(([id, l]) => ({
    id, won: l.filter((m) => m.b.outcome === 'won').length, left: l.filter((m) => m.b.outcome === 'left' || m.b.outcome === 'fighting').length,
    lost: rateOf(l.filter((m) => m.b.outcome === 'lost').length, l.length, new Set(l.map((m) => m.who)).size, MINIMUMS.boss),
    medianSeconds: median(l.filter((m) => m.b.outcome === 'won').map((m) => m.b.seconds)),
  })).sort((a, b) => (b.lost.rate ?? 0) - (a.lost.rate ?? 0) || b.lost.n - a.lost.n);
}

/** Attempts up to each person's first win, per biome. Someone still losing is an attempt count that is not over yet. */
function attempts(rows: readonly Row[]): AttemptsRow[] {
  const out: AttemptsRow[] = [];
  for (const [key, l] of groupBy(rows.filter((r) => r.run.result !== 'running'), (r) => runKey(r.run))) {
    const obs: Observation[] = [];
    let unknown = 0;
    for (const mine of groupBy(l, (r) => r.who).values()) {
      const won = mine.filter((r) => r.run.result === 'victory' && !r.run.context.clearedBefore).map((r) => r.run.attempt);
      if (mine.some((r) => !r.clean) || (won.length === 0 && mine.some((r) => r.run.context.clearedBefore))) { unknown++; continue; }
      obs.push(won.length ? { t: Math.min(...won), event: true } : { t: Math.max(...mine.map((r) => r.run.attempt)), event: false });
    }
    const winners = obs.filter((o) => o.event);
    out.push({
      key, ...sample(obs.length, obs.length, MINIMUMS.people), winners: winners.length, notYet: obs.length - winners.length, unknown,
      meanOfWinners: mean(winners.map((o) => o.t)), median: kmMedian(obs),
    });
  }
  return inOrder(out);
}

/** Facts about people rather than runs, from each clean participant's latest snapshot. */
function participantMetrics(sessions: readonly SessionRecord[]): Pick<Metrics, 'milestones' | 'progress'> {
  const latest = new Map<string, SessionRecord>();
  for (const s of sessions) {
    if (!s.clean || !s.progress) continue;
    const have = latest.get(s.participant);
    if (!have || s.startedAt > have.startedAt) latest.set(s.participant, s);
  }
  const snaps = [...latest.values()].map((s) => s.progress!);
  const milestones = {} as Metrics['milestones'];
  for (const m of MILESTONES) {
    const points = snaps.map((p): Observation => (p.milestones[m] !== null ? { t: p.milestones[m], event: true } : { t: p.activeSeconds, event: false }));
    const reached = points.filter((o) => o.event);
    const without = points.filter((o) => !o.event);
    milestones[m] = {
      ...sample(points.length, points.length, MINIMUMS.people), reached: reached.length, notYet: without.length, meanOfReached: mean(reached.map((o) => o.t)), median: kmMedian(points),
      longestWithout: without.length ? Math.max(...without.map((o) => o.t)) : null, points,
    };
  }
  return { milestones, progress: lengthOf(snaps.map((p) => p.share), snaps.length, MINIMUMS.people) };
}

function deaths(rows: readonly Row[]): Metrics['deaths'] {
  const dead = rows.filter((r) => r.run.defeat !== null);
  const count = <T extends object>(key: (r: RunEntry) => string, shape: (r: RunEntry) => T) =>
    [...groupBy(dead, (r) => key(r.run))].map(([, l]) => ({ ...shape(l[0].run), count: l.length })).sort((a, b) => b.count - a.count);
  return {
    sample: sample(dead.length, people(dead), MINIMUMS.deaths),
    places: count((r) => `${r.defeat!.biome}|${r.defeat!.floor}|${r.defeat!.roomType}`, (r) => ({ biome: r.defeat!.biome, floor: r.defeat!.floor, roomType: r.defeat!.roomType })),
    causes: count((r) => { const c = r.defeat!.cause; return `${c.kind}|${c.id}|${c.element}|${c.certainty}`; }, (r) => ({ ...r.defeat!.cause })),
  };
}

function items(rows: readonly Row[], kind: 'sigil' | 'relic', held: (r: RunEntry) => string[]): ItemRow[] {
  const offered = new Map<string, { n: number; hits: number; who: Set<string> }>();
  const holding = new Map<string, Row[]>();
  for (const r of rows) {
    for (const o of r.run.offers) if (o.kind === kind) for (const id of o.offered) {
      let e = offered.get(id);
      if (!e) offered.set(id, e = { n: 0, hits: 0, who: new Set() });
      e.n++;
      if (o.taken === id) e.hits++;
      e.who.add(r.who);
    }
    if (decided(r)) for (const id of new Set(held(r.run))) {
      const l = holding.get(id);
      if (l) l.push(r); else holding.set(id, [r]);
    }
  }
  return [...new Set([...offered.keys(), ...holding.keys()])].sort().map((id) => {
    const o = offered.get(id);
    return { id, picked: rateOf(o?.hits ?? 0, o?.n ?? 0, o?.who.size ?? 0, MINIMUMS.item), wins: rate(holding.get(id) ?? [], (r) => r.result === 'victory', MINIMUMS.item) };
  });
}
