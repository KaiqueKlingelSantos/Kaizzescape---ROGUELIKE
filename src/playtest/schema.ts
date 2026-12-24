/**
 * Playtest records (docs/playtest/SPEC.md): what is kept about how a person plays, and nothing about who they are.
 * Plain versioned data: ids from the game's catalogs, numbers and one random participant id. No free text, no user
 * agent, no name. Times are seconds.
 */
export const PLAYTEST_FORMAT = 'kzs-playtest';
export const SCHEMA_VERSION = 1;

/** What the app is showing. In-run decisions (Loom, choices, map) are `play`; only the pause menu is `paused`. */
export type Phase = 'play' | 'menu' | 'hearth' | 'loading' | 'paused';
export const PHASES: readonly Phase[] = ['play', 'menu', 'hearth', 'loading', 'paused'];
/** Every second belongs to exactly one bucket. */
export type TimeBucket = Phase | 'idle' | 'hidden';
export const TIME_BUCKETS: readonly TimeBucket[] = [...PHASES, 'idle', 'hidden'];

export type InputDevice = 'kbm' | 'pad' | 'touch';
export type GroupCode = 'A' | 'B' | 'C';
export const GROUP_CODES: readonly GroupCode[] = ['A', 'B', 'C'];
/** `automated`: autopilot, debug, dev server, capture stage or a driven browser. Never mixed with people. */
export type BuildKind = 'human' | 'automated';

export interface DeviceInfo {
  /** From capabilities (pointer, gamepads), never from the user agent. */
  platform: 'desktop' | 'touch' | 'gamepad';
  width: number;
  height: number;
  pixelRatio: number;
}

export interface SettingsInfo {
  quality: string;
  locale: string;
  uiScale: number;
}

export type RunResult = 'running' | 'victory' | 'defeat' | 'abandoned';
/** How a run was left: the pause menu, the page closed (or found unfinished at the next boot), recording turned off. */
export type AbandonReason = 'menu' | 'closed' | 'stopped';

export interface RoomEntry {
  floor: number;
  index: number;
  biome: string;
  type: string;
  /** Play time spent in the room, revisits included. */
  seconds: number;
  cleared: boolean;
  damage: number;
}

export interface BossEntry {
  id: string;
  biome: string;
  floor: number;
  outcome: 'fighting' | 'won' | 'lost' | 'left';
  seconds: number;
  damage: number;
}

/**
 * `enemy`: a blow whose attacker is known. `ranged`: a projectile, ground strike or ring, whose owner the simulation
 * does not report. `status`: burning, poison or bleeding. `offering`: health paid at a shrine.
 */
export type DamageKind = 'enemy' | 'ranged' | 'status' | 'hazard' | 'object' | 'offering';
export const DAMAGE_KINDS: readonly DamageKind[] = ['enemy', 'ranged', 'status', 'hazard', 'object', 'offering'];
export type Certainty = 'certain' | 'inferred' | 'unknown';

export interface DamageCause {
  kind: DamageKind;
  /** Enemy, biome or object id; null when it is not known. */
  id: string | null;
  element: string | null;
  certainty: Certainty;
}

export interface DamageEntry extends DamageCause {
  amount: number;
  hits: number;
}

export interface DefeatEntry {
  biome: string;
  floor: number;
  roomType: string;
  cause: DamageCause;
  /** Enemy types alive at that moment. */
  foes: string[];
}

export interface OfferEntry {
  kind: 'sigil' | 'relic';
  offered: string[];
  /** What was picked; null when the offer was left. */
  taken: string | null;
}

/** What the player already owned when the run started. */
export interface RunContext {
  heroes: number;
  biomesOpen: number;
  constellation: number;
  hearthLevels: number;
  /** The biome (or the Traversal) had already been won before this run. */
  clearedBefore: boolean;
}

export interface RunEntry {
  id: string;
  /** 1 for the participant's first run ever, in any mode. */
  number: number;
  /** 1 for the first try at this biome (or at the Traversal). */
  attempt: number;
  hero: string;
  /** Biome of an expedition; null for the Traversal. */
  biome: string | null;
  traversal: boolean;
  startedAt: string;
  endedAt: string | null;
  result: RunResult;
  reason: AbandonReason | null;
  /** Play time, decisions included, idle time excluded. */
  activeSeconds: number;
  /** Clock time from start to end, whatever happened in between. */
  wallSeconds: number;
  /** The game's own run clock (simulated time only, as shown on the results screen). */
  simSeconds: number;
  floorsReached: number;
  floorsTotal: number;
  rooms: RoomEntry[];
  kills: number;
  elites: number;
  bosses: BossEntry[];
  relics: string[];
  /** Sigils held at the end, bag and Loom. */
  sigils: string[];
  loom: string[];
  fusions: string[];
  paths: string[];
  offers: OfferEntry[];
  shopPurchases: number;
  secrets: number;
  flawlessRooms: number;
  revives: number;
  damage: DamageEntry[];
  defeat: DefeatEntry | null;
  context: RunContext;
}

/** A permanent unlock gained during a session (Constellation node, Hearth level, hero). */
export interface UnlockEntry {
  id: string;
  level: number;
  /** The participant's accumulated active time when it happened. */
  at: number;
}

export const MILESTONES = ['firstVictory', 'firstTraversal', 'allHeroes', 'allBiomes', 'nearlyAll', 'full'] as const;
export type Milestone = (typeof MILESTONES)[number];
/** `nearlyAll` is reached at this share of everything that can be unlocked. */
export const NEARLY_ALL = 0.9;

export interface Tally { owned: number; total: number }

export interface ProgressSnapshot {
  /** Active time (play and Hearth) this participant has accumulated over every recorded session. */
  activeSeconds: number;
  heroes: Tally;
  biomes: Tally;
  bosses: Tally;
  constellation: Tally;
  hearth: Tally;
  achievements: Tally;
  sigils: Tally;
  relics: Tally;
  /** Owned over total of everything above except bosses (they are already in the achievements). */
  share: number;
  biomeBest: Record<string, number>;
  /** Accumulated active seconds at each milestone; null while not reached. */
  milestones: Record<Milestone, number | null>;
}

export interface SessionRecord {
  v: number;
  id: string;
  participant: string;
  group: GroupCode | null;
  build: BuildKind;
  gameVersion: string;
  startedAt: string;
  /** Grows with every write: of two copies of a session, the higher one is the more complete. */
  revision: number;
  /** `open`: still running, or never closed properly. */
  end: 'open' | 'closed' | 'stopped';
  /** False when the profile was played outside the recording: times to a milestone and attempt counts would be wrong. */
  clean: boolean;
  device: DeviceInfo;
  settings: SettingsInfo;
  inputs: InputDevice[];
  time: Record<TimeBucket, number>;
  runs: RunEntry[];
  unlocks: UnlockEntry[];
  progress: ProgressSnapshot | null;
  /** Room lists of older runs were dropped to respect the storage cap. */
  roomsTrimmed: boolean;
}

export interface PlaytestExport {
  format: typeof PLAYTEST_FORMAT;
  version: number;
  exportedAt: string;
  gameVersion: string;
  /** Oldest sessions dropped on that device to respect the storage cap. */
  trimmedSessions: number;
  sessions: SessionRecord[];
}

/** Total length of a session: every bucket. */
export function sessionSeconds(time: Record<TimeBucket, number>): number {
  let s = 0;
  for (const b of TIME_BUCKETS) s += time[b];
  return s;
}

/** Active time: playing or walking the Hearth. */
export function activeSeconds(time: Record<TimeBucket, number>): number {
  return time.play + time.hearth;
}

export function emptyTime(): Record<TimeBucket, number> {
  return { play: 0, menu: 0, hearth: 0, loading: 0, paused: 0, idle: 0, hidden: 0 };
}

// ------------------------------------------------------------------ reading untrusted data
type Raw = Record<string, unknown>;
/** Everything stored is a catalog id, a random id or an ISO time: other text is not ours and is refused. */
const ID = /^[A-Za-z0-9._:-]{1,80}$/;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, def: string) => (typeof v === 'string' && ID.test(v) ? v : def);
const textOrNull = (v: unknown) => (typeof v === 'string' && ID.test(v) ? v : null);
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && ID.test(x)) : []);
const oneOf = <T extends string>(v: unknown, all: readonly T[], def: T): T => (all.includes(v as T) ? (v as T) : def);
const list = <T>(v: unknown, read: (r: Raw) => T | null): T[] => (Array.isArray(v) ? v.map((x) => (isObj(x) ? read(x) : null)).filter((x): x is T & {} => x !== null) : []);
const isoOrNull = (v: unknown) => (typeof v === 'string' && ID.test(v) && Number.isFinite(Date.parse(v)) ? v : null);

function readCause(r: Raw): DamageCause {
  return { kind: oneOf(r.kind, DAMAGE_KINDS, 'ranged'), id: textOrNull(r.id), element: textOrNull(r.element), certainty: oneOf(r.certainty, ['certain', 'inferred', 'unknown'] as const, 'unknown') };
}

function readRun(r: Raw): RunEntry | null {
  const id = textOrNull(r.id);
  const hero = textOrNull(r.hero);
  const startedAt = isoOrNull(r.startedAt);
  if (!id || !hero || !startedAt) return null;
  const c = isObj(r.context) ? r.context : {};
  const d = isObj(r.defeat) ? r.defeat : null;
  return {
    id, hero, startedAt,
    number: count(r.number), attempt: count(r.attempt), biome: textOrNull(r.biome), traversal: r.traversal === true,
    endedAt: isoOrNull(r.endedAt),
    result: oneOf(r.result, ['running', 'victory', 'defeat', 'abandoned'] as const, 'running'),
    reason: r.reason === 'menu' || r.reason === 'closed' || r.reason === 'stopped' ? r.reason : null,
    activeSeconds: count(r.activeSeconds), wallSeconds: count(r.wallSeconds), simSeconds: count(r.simSeconds),
    floorsReached: count(r.floorsReached), floorsTotal: count(r.floorsTotal),
    rooms: list(r.rooms, (x) => ({ floor: count(x.floor), index: count(x.index), biome: text(x.biome, 'unknown'), type: text(x.type, 'unknown'), seconds: count(x.seconds), cleared: x.cleared === true, damage: count(x.damage) })),
    kills: count(r.kills), elites: count(r.elites),
    bosses: list(r.bosses, (x) => ({ id: text(x.id, 'unknown'), biome: text(x.biome, 'unknown'), floor: count(x.floor), outcome: oneOf(x.outcome, ['fighting', 'won', 'lost', 'left'] as const, 'left'), seconds: count(x.seconds), damage: count(x.damage) })),
    relics: ids(r.relics), sigils: ids(r.sigils), loom: ids(r.loom), fusions: ids(r.fusions), paths: ids(r.paths),
    offers: list(r.offers, (x) => ({ kind: oneOf(x.kind, ['sigil', 'relic'] as const, 'sigil'), offered: ids(x.offered), taken: textOrNull(x.taken) })),
    shopPurchases: count(r.shopPurchases), secrets: count(r.secrets), flawlessRooms: count(r.flawlessRooms), revives: count(r.revives),
    damage: list(r.damage, (x) => ({ ...readCause(x), amount: count(x.amount), hits: count(x.hits) })),
    defeat: d ? { biome: text(d.biome, 'unknown'), floor: count(d.floor), roomType: text(d.roomType, 'unknown'), cause: readCause(isObj(d.cause) ? d.cause : {}), foes: ids(d.foes) } : null,
    context: { heroes: count(c.heroes), biomesOpen: count(c.biomesOpen), constellation: count(c.constellation), hearthLevels: count(c.hearthLevels), clearedBefore: c.clearedBefore === true },
  };
}

function readProgress(r: Raw): ProgressSnapshot {
  const tally = (v: unknown): Tally => (isObj(v) ? { owned: count(v.owned), total: count(v.total) } : { owned: 0, total: 0 });
  const best: Record<string, number> = {};
  if (isObj(r.biomeBest)) for (const [k, v] of Object.entries(r.biomeBest)) if (ID.test(k) && count(v) > 0) best[k] = count(v);
  const ms = isObj(r.milestones) ? r.milestones : {};
  const milestones = {} as Record<Milestone, number | null>;
  for (const m of MILESTONES) milestones[m] = typeof ms[m] === 'number' && Number.isFinite(ms[m]) ? (ms[m] as number) : null;
  return {
    activeSeconds: count(r.activeSeconds), heroes: tally(r.heroes), biomes: tally(r.biomes), bosses: tally(r.bosses), constellation: tally(r.constellation),
    hearth: tally(r.hearth), achievements: tally(r.achievements), sigils: tally(r.sigils), relics: tally(r.relics),
    share: Math.min(1, count(r.share)), biomeBest: best, milestones,
  };
}

/**
 * A session from storage or from a file: missing fields get neutral values, wrong types are dropped. Null when it
 * names no session or participant, or comes from a newer schema.
 */
export function readSession(v: unknown): SessionRecord | null {
  if (!isObj(v) || typeof v.v !== 'number' || v.v > SCHEMA_VERSION) return null;
  const id = textOrNull(v.id);
  const participant = textOrNull(v.participant);
  const startedAt = isoOrNull(v.startedAt);
  if (!id || !participant || !startedAt) return null;
  const d = isObj(v.device) ? v.device : {};
  const s = isObj(v.settings) ? v.settings : {};
  const t = isObj(v.time) ? v.time : {};
  const time = emptyTime();
  for (const b of TIME_BUCKETS) time[b] = count(t[b]);
  return {
    v: SCHEMA_VERSION, id, participant, startedAt,
    group: GROUP_CODES.includes(v.group as GroupCode) ? (v.group as GroupCode) : null,
    // Only an explicit "human" counts as a person: a damaged field must not let a bot in.
    build: v.build === 'human' ? 'human' : 'automated',
    gameVersion: text(v.gameVersion, 'unknown'), revision: count(v.revision),
    end: oneOf(v.end, ['open', 'closed', 'stopped'] as const, 'open'), clean: v.clean === true,
    device: { platform: oneOf(d.platform, ['desktop', 'touch', 'gamepad'] as const, 'desktop'), width: count(d.width), height: count(d.height), pixelRatio: count(d.pixelRatio) },
    settings: { quality: text(s.quality, 'unknown'), locale: text(s.locale, 'unknown'), uiScale: count(s.uiScale) },
    inputs: Array.isArray(v.inputs) ? (['kbm', 'pad', 'touch'] as const).filter((x) => (v.inputs as unknown[]).includes(x)) : [],
    time, runs: list(v.runs, readRun),
    unlocks: list(v.unlocks, (x) => (textOrNull(x.id) ? { id: text(x.id, ''), level: count(x.level), at: count(x.at) } : null)),
    progress: isObj(v.progress) ? readProgress(v.progress) : null,
    roomsTrimmed: v.roomsTrimmed === true,
  };
}

export type ExportProblem = 'json' | 'format' | 'version';
export type ReadExport = { ok: true; data: PlaytestExport; dropped: number } | { ok: false; problem: ExportProblem };

/** Reads an exported file. `dropped` counts sessions too damaged to use. */
export function readExport(raw: string): ReadExport {
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return { ok: false, problem: 'json' }; }
  if (!isObj(v) || v.format !== PLAYTEST_FORMAT || !Array.isArray(v.sessions)) return { ok: false, problem: 'format' };
  if (typeof v.version !== 'number' || v.version > SCHEMA_VERSION) return { ok: false, problem: 'version' };
  const sessions = v.sessions.map(readSession).filter((s): s is SessionRecord => s !== null);
  return {
    ok: true, dropped: v.sessions.length - sessions.length,
    data: { format: PLAYTEST_FORMAT, version: SCHEMA_VERSION, exportedAt: isoOrNull(v.exportedAt) ?? '', gameVersion: text(v.gameVersion, 'unknown'), trimmedSessions: count(v.trimmedSessions), sessions },
  };
}
