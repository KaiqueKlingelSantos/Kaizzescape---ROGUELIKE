import { BOSS_IDS, type ProgressCounts } from './progress';
import {
  activeSeconds, emptyTime, NEARLY_ALL, SCHEMA_VERSION, sessionSeconds,
  type AbandonReason, type BossEntry, type BuildKind, type Certainty, type DamageCause, type DamageKind, type DefeatEntry, type DeviceInfo, type GroupCode,
  type InputDevice, type Milestone, type OfferEntry, type Phase, type RoomEntry, type RunContext, type RunEntry, type RunResult, type SessionRecord, type SettingsInfo,
} from './schema';
import type { Ledger } from './store';

/**
 * Records one session (a page load, or from the moment recording was turned on). Driven by calls from the app and by
 * one timer; the clock, the date and the ids are injected.
 *
 * Time: every second goes to one bucket. After `IDLE_SECONDS` without input, the time since the last input is taken back
 * from wherever it was counted and becomes idle, so nobody's walk to the kitchen counts as play.
 *
 * Cost: a call is a few additions. Objects are created per room, boss, offer and new damage source, never per frame.
 */
export const IDLE_SECONDS = 60;
export const TICK_SECONDS = 1;
export const CHECKPOINT_SECONDS = 5;

export interface RecorderEnv {
  /** Monotonic milliseconds. */
  now(): number;
  /** The date, ISO 8601. */
  iso(): string;
  /** A new random id. */
  id(): string;
}

export interface RecorderInit {
  ledger: Ledger;
  group: GroupCode | null;
  build: BuildKind;
  gameVersion: string;
  device: DeviceInfo;
  settings: SettingsInfo;
}

export interface RunStart {
  hero: string;
  /** Biome of an expedition, null for the Traversal. */
  biome: string | null;
  floorsTotal: number;
  context: RunContext;
}

export type RunFacts = Pick<RunEntry, 'floorsReached' | 'simSeconds' | 'kills' | 'elites' | 'relics' | 'sigils' | 'loom' | 'fusions' | 'paths' | 'secrets' | 'flawlessRooms'>;
/** `played`: the run ended by itself (portal or death). `menu`: the pause menu. `closed`: the page went away. */
export type RunEndHow = 'played' | 'menu' | 'closed';

export interface RunEnd extends RunFacts {
  victory: boolean;
  gameOver: boolean;
  how: RunEndHow;
}

/** How a run ended. A portal taken or a hero fallen decides it, even if the page closed a second later. */
export function runResult(victory: boolean, gameOver: boolean, how: RunEndHow): { result: RunResult; reason: AbandonReason | null } {
  if (victory) return { result: 'victory', reason: null };
  if (gameOver) return { result: 'defeat', reason: null };
  return { result: 'abandoned', reason: how === 'menu' ? 'menu' : 'closed' };
}

/** Closes a run that nobody closed: the page died, or the recording was turned off. */
export function closeOpenRun(run: RunEntry, reason: AbandonReason, at: string): void {
  run.result = 'abandoned';
  run.reason = reason;
  run.endedAt = at;
  run.defeat = null;
  for (const b of run.bosses) if (b.outcome === 'fighting') b.outcome = 'left';
}

/** The methods the game calls. Each one is made safe in the constructor: see `fail`. */
export const RECORDER_METHODS = [
  'phase', 'input', 'visible', 'tick', 'runStart', 'room', 'roomCleared', 'bossMet', 'damage', 'defeated', 'revived', 'offer', 'shopped', 'runEnd', 'progress',
  'unlocked', 'settings', 'automated', 'checkpoint', 'stop',
] as const;

export class Recorder {
  readonly session: SessionRecord;
  /** The first error: from then on nothing is recorded. */
  error: string | null = null;
  /** Reads the running run's totals (kills, relics, Loom), so a page that dies leaves more than zeros behind. */
  liveFacts: (() => RunFacts) | null = null;
  private readonly env: RecorderEnv;
  private ledger: Ledger;
  /** The ledger as it was, restored when the session turns out to be automated. */
  private readonly before: string;
  private readonly baseActive: number;
  private current: Phase = 'menu';
  private hidden = false;
  private idle = false;
  private over = false;
  private last: number;
  private lastTick: number;
  private lastSave: number;
  // Time since the last input, still provisional: per bucket, and its share in the run, room and boss below.
  private readonly since = emptyTime();
  private sinceTotal = 0;
  private sinceRun = 0;
  private run: RunEntry | null = null;
  private runStarted = 0;
  private at: RoomEntry | null = null;
  private boss: BossEntry | null = null;
  private cause: DamageCause | null = null;
  private fallen: DefeatEntry | null = null;

  constructor(env: RecorderEnv, init: RecorderInit, private readonly save: (r: Recorder) => void) {
    this.env = env;
    this.ledger = init.ledger;
    this.before = JSON.stringify(init.ledger);
    this.baseActive = init.ledger.activeSeconds;
    this.last = this.lastTick = this.lastSave = env.now();
    this.session = {
      v: SCHEMA_VERSION, id: env.id(), participant: init.ledger.participant, group: init.group, build: init.build, gameVersion: init.gameVersion,
      startedAt: env.iso(), revision: 0, end: 'open', clean: init.ledger.clean, device: init.device, settings: init.settings, inputs: [], time: emptyTime(),
      runs: [], unlocks: [], progress: null, roomsTrimmed: false,
    };
    if (init.build === 'automated') this.detachLedger();
    // The game must never see an error of the recording, so no call site has to remember a try/catch.
    for (const name of RECORDER_METHODS) {
      const raw = this[name] as (a?: unknown, b?: unknown, c?: unknown, d?: unknown, e?: unknown) => unknown;
      (this as unknown as Record<string, unknown>)[name] = (a?: unknown, b?: unknown, c?: unknown, d?: unknown, e?: unknown) => {
        if (this.error !== null || this.over) return undefined;
        try { return raw.call(this, a, b, c, d, e); } catch (err) { this.fail(err); return undefined; }
      };
    }
  }

  get failed(): boolean {
    return this.error !== null;
  }

  /** Accumulated active time of the participant, this session included. */
  get activeTotal(): number {
    return this.baseActive + activeSeconds(this.session.time);
  }

  fail(err: unknown): void {
    this.error ??= err instanceof Error ? err.message : String(err);
  }

  // ---------------------------------------------------------------- time
  /** What the app shows from now on. */
  phase(p: Phase): void {
    this.advance();
    this.current = p;
  }

  /** The player did something: any key, button, stick or pointer movement. Cheap enough to call every frame. */
  input(d: InputDevice): void {
    this.advance();
    this.present();
    if (!this.session.inputs.includes(d)) this.session.inputs.push(d);
  }

  visible(on: boolean): void {
    this.advance();
    // Both leaving and coming back are things a person did.
    if (!this.idle || on) this.present();
    this.hidden = !on;
    if (!on) this.checkpoint();
  }

  /** From a timer, about once per second. */
  tick(): void {
    const now = this.env.now();
    if (now - this.lastTick < TICK_SECONDS * 900) return; // timers jitter: 0.9 s is close enough
    this.lastTick = now;
    this.advance();
    if (now - this.lastSave >= CHECKPOINT_SECONDS * 1000) this.checkpoint();
  }

  private advance(): void {
    const now = this.env.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) return;
    const time = this.session.time;
    if (this.hidden) { time.hidden += dt; return; }
    if (this.current === 'loading') { time.loading += dt; return; }
    if (this.idle) { time.idle += dt; return; }
    time[this.current] += dt;
    this.since[this.current] += dt;
    this.sinceTotal += dt;
    if (this.current === 'play' && this.run) this.addPlay(dt);
    if (this.sinceTotal >= IDLE_SECONDS) this.goIdle();
  }

  private addPlay(dt: number): void {
    this.sinceRun += dt;
    this.run!.activeSeconds += dt;
    if (this.at) this.at.seconds += dt;
    if (this.boss) this.boss.seconds += dt;
  }

  /** Nobody has been here since the last input: that time was not play. */
  private goIdle(): void {
    const { time } = this.session;
    time.play -= this.since.play;
    time.menu -= this.since.menu;
    time.hearth -= this.since.hearth;
    time.paused -= this.since.paused;
    time.idle += this.sinceTotal;
    const run = this.session.runs[this.session.runs.length - 1];
    // The run may have ended meanwhile (the hero died alone): its room and boss are still the last ones.
    if (run && this.sinceRun > 0) {
      run.activeSeconds -= this.sinceRun;
      if (this.at) this.at.seconds = Math.max(0, this.at.seconds - this.sinceRun);
      if (this.boss) this.boss.seconds = Math.max(0, this.boss.seconds - this.sinceRun);
    }
    this.idle = true;
    this.clearSince();
  }

  private present(): void {
    this.idle = false;
    if (this.sinceTotal > 0) this.clearSince();
  }

  private clearSince(): void {
    const s = this.since;
    s.play = s.menu = s.hearth = s.paused = 0;
    this.sinceTotal = 0;
    this.sinceRun = 0;
  }

  // ---------------------------------------------------------------- runs
  runStart(f: RunStart): void {
    this.advance();
    this.present();
    if (this.run) closeOpenRun(this.run, 'closed', this.env.iso());
    const key = f.biome ?? 'traversal';
    const L = this.ledger;
    L.runs++;
    L.attempts[key] = (L.attempts[key] ?? 0) + 1;
    this.run = {
      id: this.env.id(), number: L.runs, attempt: L.attempts[key], hero: f.hero, biome: f.biome, traversal: f.biome === null,
      startedAt: this.env.iso(), endedAt: null, result: 'running', reason: null, activeSeconds: 0, wallSeconds: 0, simSeconds: 0,
      floorsReached: 1, floorsTotal: f.floorsTotal, rooms: [], kills: 0, elites: 0, bosses: [], relics: [], sigils: [], loom: [], fusions: [], paths: [], offers: [],
      shopPurchases: 0, secrets: 0, flawlessRooms: 0, revives: 0, damage: [], defeat: null, context: f.context,
    };
    this.runStarted = this.env.now();
    this.at = this.boss = this.cause = this.fallen = null;
    this.session.runs.push(this.run);
    this.checkpoint();
  }

  /** The room the player stands in: a new one, or one walked back into. */
  room(r: Pick<RoomEntry, 'floor' | 'index' | 'biome' | 'type'>): void {
    const run = this.run;
    if (!run || (this.at && this.at.index === r.index && this.at.floor === r.floor)) return;
    this.advance();
    this.present(); // walking is input
    this.at = run.rooms.find((x) => x.index === r.index && x.floor === r.floor) ?? null;
    if (!this.at) {
      this.at = { floor: r.floor, index: r.index, biome: r.biome, type: r.type, seconds: 0, cleared: false, damage: 0 };
      run.rooms.push(this.at);
      run.floorsReached = Math.max(run.floorsReached, r.floor);
    }
  }

  roomCleared(): void {
    this.advance();
    if (this.at) this.at.cleared = true;
    if (!this.boss) return;
    this.boss.outcome = 'won';
    if (!this.ledger.bosses.includes(this.boss.id)) this.ledger.bosses.push(this.boss.id);
    this.present();
    this.boss = null;
  }

  bossMet(id: string): void {
    if (!this.run) return;
    this.advance();
    this.present();
    this.boss = { id, biome: this.at?.biome ?? this.run.biome ?? 'unknown', floor: this.at?.floor ?? 1, outcome: 'fighting', seconds: 0, damage: 0 };
    this.run.bosses.push(this.boss);
  }

  damage(kind: DamageKind, id: string | null, element: string | null, certainty: Certainty, amount: number): void {
    const run = this.run;
    if (!run) return;
    let e = null;
    for (const d of run.damage) if (d.kind === kind && d.id === id && d.element === element && d.certainty === certainty) { e = d; break; }
    if (!e) {
      e = { kind, id, element, certainty, amount: 0, hits: 0 };
      run.damage.push(e);
    }
    e.amount += amount;
    e.hits++;
    if (this.at) this.at.damage += amount;
    if (this.boss) this.boss.damage += amount;
    this.cause = e;
  }

  /** The hero fell for good; `foes` are the enemy types still alive. */
  defeated(foes: string[]): void {
    if (!this.run) return;
    const c = this.cause;
    this.fallen = {
      biome: this.at?.biome ?? this.run.biome ?? 'unknown', floor: this.at?.floor ?? 1, roomType: this.at?.type ?? 'unknown',
      cause: c ? { kind: c.kind, id: c.id, element: c.element, certainty: c.certainty } : { kind: 'ranged', id: null, element: null, certainty: 'unknown' }, foes,
    };
  }

  revived(): void {
    if (this.run) this.run.revives++;
  }

  /** An offer shown for the first time. The caller fills `taken` when something is picked. */
  offer(kind: OfferEntry['kind'], offered: readonly string[]): OfferEntry | null {
    if (!this.run) return null;
    const o: OfferEntry = { kind, offered: [...offered], taken: null };
    this.run.offers.push(o);
    return o;
  }

  shopped(): void {
    if (this.run) this.run.shopPurchases++;
  }

  runEnd(f: RunEnd): void {
    const run = this.run;
    if (!run) return;
    this.advance();
    const { victory, gameOver, how, ...facts } = f;
    Object.assign(run, facts);
    const { result, reason } = runResult(victory, gameOver, how);
    run.result = result;
    run.reason = reason;
    run.endedAt = this.env.iso();
    run.wallSeconds = (this.env.now() - this.runStarted) / 1000;
    run.defeat = result === 'defeat' ? this.fallen : null;
    for (const b of run.bosses) if (b.outcome === 'fighting') b.outcome = result === 'defeat' ? 'lost' : 'left';
    this.run = null;
    if (result === 'victory') {
      this.reach('firstVictory');
      if (run.traversal) this.reach('firstTraversal');
    }
    this.checkpoint();
  }

  // ---------------------------------------------------------------- participant
  progress(c: ProgressCounts, profileRuns: number): void {
    this.advance();
    const L = this.ledger;
    L.profileRuns = profileRuns;
    if (c.heroes.owned >= c.heroes.total) this.reach('allHeroes');
    if (c.biomes.owned >= c.biomes.total) this.reach('allBiomes');
    if (c.share >= NEARLY_ALL) this.reach('nearlyAll');
    if (c.share >= 1) this.reach('full');
    this.session.progress = { ...c, activeSeconds: this.activeTotal, bosses: { owned: L.bosses.length, total: BOSS_IDS.length }, milestones: { ...L.milestones } };
  }

  unlocked(id: string, level: number): void {
    this.advance();
    this.session.unlocks.push({ id, level, at: this.activeTotal });
  }

  settings(s: SettingsInfo): void {
    Object.assign(this.session.settings, s);
  }

  /** The session is driven by a tool (capture stage, autopilot): marked for good, and it leaves the person's counters. */
  automated(): void {
    if (this.session.build === 'automated') return;
    this.session.build = 'automated';
    // Undone in place: the owner of the ledger keeps the same object.
    Object.assign(this.ledger, JSON.parse(this.before) as Ledger);
    this.detachLedger();
  }

  private detachLedger(): void {
    this.ledger = structuredClone(this.ledger);
  }

  private reach(m: Milestone): void {
    if (this.ledger.milestones[m] === null && this.ledger.clean) this.ledger.milestones[m] = this.activeTotal;
  }

  // ---------------------------------------------------------------- writing
  checkpoint(): void {
    this.advance();
    this.lastSave = this.env.now();
    if (this.run) {
      this.run.wallSeconds = (this.lastSave - this.runStarted) / 1000;
      if (this.liveFacts) Object.assign(this.run, this.liveFacts());
    }
    this.ledger.activeSeconds = this.activeTotal;
    if (this.session.progress) this.session.progress.activeSeconds = this.activeTotal;
    this.session.revision++;
    this.save(this);
  }

  /** Ends the session: the page closes, or the player turned the recording off. */
  stop(end: 'closed' | 'stopped'): void {
    this.advance();
    if (this.run) {
      this.checkpoint(); // the last totals, before the run is closed
      closeOpenRun(this.run, end, this.env.iso());
      this.run = null;
    }
    this.session.end = end;
    this.checkpoint();
    this.over = true;
  }

  get seconds(): number {
    return sessionSeconds(this.session.time);
  }
}
