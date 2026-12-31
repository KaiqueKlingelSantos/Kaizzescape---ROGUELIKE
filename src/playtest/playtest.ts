import type { RunFacts as TrackerFacts } from '../meta/progression';
import { seamOpen } from '../meta/hearth';
import type { Profile } from '../save/save';
import type { World } from '../sim/world';
import { answer, consentState, type ConsentRecord, type ConsentState } from './consent';
import { exportName, toExport, toJson } from './exporter';
import { contextOf, PLAYABLE_BIOMES, progressOf, unlocksOf } from './progress';
import { closeOpenRun, Recorder, type RecorderEnv, type RunEndHow } from './recorder';
import type { DeviceInfo, GroupCode, InputDevice, Phase, SessionRecord } from './schema';
import { newLedger, PlaytestStore, type Ledger, type PlaytestKv } from './store';
import { runFacts, WorldProbe } from './worldProbe';

/**
 * The playtest collection as the game sees it: consent, one recorder per session, storage and export. The app reports
 * what happens (docs/playtest/INTEGRATION.md) and never waits for an answer. Nothing here can throw into the game.
 */
export interface PlaytestEnv extends RecorderEnv {
  store: PlaytestKv;
  gameVersion: string;
  /** Debug, autopilot, dev server or a driven browser (see `browser.ts`). */
  automated: boolean;
  device(): DeviceInfo;
  /** False while the consent text cannot say who receives the data (`ORGANIZER` in text.ts): nobody is asked. */
  canAsk?: boolean;
}

/** Why nothing is recorded although the player agreed. */
export type PlaytestProblem = 'storage' | 'error' | 'newer';

export class Playtest {
  private readonly store: PlaytestStore;
  private answered: ConsentRecord | null = null;
  private ledger: Ledger | null = null;
  private recorder: Recorder | null = null;
  private probe: WorldProbe | null = null;
  private owned = new Map<string, number>();
  private current: Phase = 'menu';
  private storageFull = false;

  constructor(private readonly env: PlaytestEnv) {
    this.store = new PlaytestStore(env.store);
    ({ consent: this.answered, ledger: this.ledger } = this.store.index());
  }

  // ---------------------------------------------------------------- state
  get consent(): ConsentState {
    return consentState(this.answered);
  }

  /** The consent text is complete: see `PlaytestEnv.canAsk`. */
  get canAsk(): boolean {
    return this.env.canAsk !== false;
  }

  /** The game should show the consent screen: a person, on a build made for playtests, who has not answered yet. */
  get shouldAsk(): boolean {
    return this.consent === 'unasked' && !this.env.automated && this.canAsk && !this.store.blocked;
  }

  /** Drives the "recording" indicator: true only while data is really being kept. */
  get recording(): boolean {
    return this.recorder !== null && !this.recorder.failed;
  }

  get problem(): PlaytestProblem | null {
    if (this.consent !== 'granted') return null;
    if (this.store.blocked) return 'newer';
    if (this.storageFull) return 'storage';
    return this.recorder?.failed ? 'error' : null;
  }

  get participant(): string | null {
    return this.ledger?.participant ?? null;
  }

  get group(): GroupCode | null {
    return this.ledger?.group ?? null;
  }

  sessions(): SessionRecord[] {
    return this.guard(() => this.store.sessions(), []);
  }

  // ---------------------------------------------------------------- consent
  /** At boot, once the profile is loaded: closes what the last page left open and records if the player had agreed. */
  open(profile: Profile): void {
    if (this.consent === 'granted') this.start(profile);
  }

  grant(profile: Profile, group: GroupCode | null = null): void {
    if (!this.canAsk) return;
    this.guard(() => {
      this.stop('closed');
      this.answered = answer('granted', this.env.iso());
      if (group && this.ledger) this.ledger.group = group;
      this.start(profile, group);
    });
  }

  decline(): void {
    this.guard(() => {
      this.stop('stopped');
      this.answered = answer('declined', this.env.iso());
      this.writeIndex();
    });
  }

  /** Stops at once. What was recorded stays on the computer until `erase`. */
  turnOff(): void {
    this.decline();
  }

  /** Deletes every session and the random id. With a profile, goes on recording as a new participant. */
  erase(profile?: Profile): void {
    this.guard(() => {
      const group = this.group;
      const again = profile !== undefined && this.consent === 'granted';
      this.recorder = null; // not stopped: a last write would bring back what is being erased
      this.probe?.detach();
      this.probe = null;
      this.store.clear();
      this.ledger = null;
      this.storageFull = false;
      this.writeIndex();
      if (again) this.start(profile, group);
    });
  }

  /** The next person sits down at the same computer. Nothing is recorded until they answer for themselves. */
  newParticipant(): void {
    this.guard(() => {
      this.stop('closed');
      this.ledger = null;
      this.answered = null;
      this.writeIndex();
    });
  }

  setGroup(group: GroupCode | null): void {
    if (!this.ledger) return;
    this.ledger.group = group;
    if (this.recorder) this.recorder.session.group = group;
    this.recorder?.checkpoint();
  }

  // ---------------------------------------------------------------- what the game reports
  phase(p: Phase): void {
    this.current = p;
    this.recorder?.phase(p);
  }

  input(d: InputDevice): void {
    this.recorder?.input(d);
  }

  visible(on: boolean): void {
    this.recorder?.visible(on);
  }

  /** From a one-second timer. */
  tick(): void {
    if (!this.recording) return;
    this.guard(() => this.probe?.tick());
    this.recorder?.tick();
  }

  runStart(world: World, profile: Profile): void {
    const rec = this.recorder;
    // A floor played on a typed seed is no sample of the game's difficulty.
    if (!rec || world.hub || world.run.retraced) return;
    this.guard(() => {
      const run = world.run;
      const biome = run.expeditionBiome;
      this.probe?.detach();
      this.probe = new WorldProbe(rec);
      rec.runStart({ hero: run.character.id, biome, floorsTotal: run.plan.length, context: contextOf(profile, biome, PLAYABLE_BIOMES.filter((b) => seamOpen(profile, b)).length) });
      rec.liveFacts = () => runFacts({ run, secretsFound: 0, flawlessRooms: 0 });
      this.probe.attach(world);
    });
  }

  /** The run goes on on its next floor. */
  floor(world: World): void {
    this.guard(() => this.probe?.attach(world));
  }

  /** Before `settleRun`'s results are saved. `facts` are the run tracker's own. */
  runEnd(facts: TrackerFacts, how: RunEndHow): void {
    const rec = this.recorder;
    if (!rec || !this.probe) return;
    this.guard(() => {
      rec.liveFacts = null;
      rec.runEnd({ ...runFacts(facts), victory: facts.victory, gameOver: this.probe!.gameOver, how });
      this.probe!.detach();
      this.probe = null;
    });
  }

  /** Whenever the profile is saved: progress, milestones and what was bought since the last time. */
  progress(profile: Profile): void {
    const rec = this.recorder;
    if (!rec) return;
    this.guard(() => {
      // Progress was reset: what follows is a second life of the same person, kept apart from the first one.
      if (rec.session.build === 'human' && this.ledger && profile.runs < this.ledger.profileRuns) {
        this.stop('closed');
        this.start(profile);
        return;
      }
      const now = unlocksOf(profile);
      for (const [id, level] of now) if ((this.owned.get(id) ?? 0) < level) rec.unlocked(id, level);
      this.owned = now;
      rec.settings(settingsOf(profile));
      rec.progress(progressOf(profile), profile.runs);
      rec.checkpoint(); // the save has just been written: the two never disagree for long
    });
  }

  /** The session turned out to be driven by a tool (capture stage, autopilot). */
  markAutomated(): void {
    this.recorder?.automated();
  }

  /** The page goes away. A run in progress must be ended first (`runEnd(..., 'closed')`). */
  close(): void {
    this.stop('closed');
  }

  // ---------------------------------------------------------------- export
  /** Everything recorded on this computer, as a file for the organizer. */
  exportFile(): { name: string; text: string } | null {
    return this.guard(() => {
      this.recorder?.checkpoint();
      const sessions = this.store.sessions();
      if (sessions.length === 0) return null;
      const at = this.env.iso();
      const who = this.participant ?? sessions[sessions.length - 1].participant;
      return { name: exportName(who, at), text: toJson(toExport(sessions, { at, gameVersion: this.env.gameVersion, trimmed: this.store.trimmed })) };
    }, null);
  }

  // ---------------------------------------------------------------- internals
  private start(profile: Profile, group: GroupCode | null = null): void {
    this.guard(() => {
      if (this.store.blocked) return;
      const automated = this.env.automated;
      if (!automated) this.recoverOpenRuns();
      if (!this.ledger) {
        this.ledger = newLedger(this.env.id(), profile.runs === 0, group);
        this.ledger.profileRuns = profile.runs;
      }
      const L = this.ledger;
      // Played while nothing was recorded (a debug build included), or reset: that part is not in the data.
      if (!automated && L.profileRuns !== profile.runs) L.clean = false;
      this.owned = unlocksOf(profile);
      const rec = new Recorder(this.env, {
        ledger: L, group: L.group, build: automated ? 'automated' : 'human', gameVersion: this.env.gameVersion, device: this.env.device(), settings: settingsOf(profile),
      }, (r) => this.write(r));
      this.recorder = rec;
      rec.phase(this.current);
      rec.progress(progressOf(profile), profile.runs);
      rec.checkpoint();
    });
  }

  private stop(end: 'closed' | 'stopped'): void {
    this.guard(() => {
      this.recorder?.stop(end);
      this.recorder = null;
      this.probe?.detach();
      this.probe = null;
    });
  }

  /** A page that died (crash, battery, a tab closed without warning) left its session open. */
  private recoverOpenRuns(): void {
    for (const s of this.store.sessions()) {
      if (s.end !== 'open') continue;
      s.end = 'closed';
      s.revision++;
      const last = new Date(Date.parse(s.startedAt) + 1000 * Object.values(s.time).reduce((a, b) => a + b, 0)).toISOString();
      for (const r of s.runs) if (r.result === 'running') closeOpenRun(r, 'closed', last);
      this.store.saveSession(s);
    }
  }

  private write(r: Recorder): void {
    if (!this.store.saveSession(r.session) || !this.writeIndex()) {
      this.storageFull = true;
      this.recorder = null; // the save needs the space more
    }
  }

  private writeIndex(): boolean {
    return this.store.writeIndex({ consent: this.answered, ledger: this.ledger });
  }

  private guard<T>(fn: () => T): T | undefined;
  private guard<T>(fn: () => T, fallback: T): T;
  private guard<T>(fn: () => T, fallback?: T): T | undefined {
    try { return fn(); } catch (e) {
      this.recorder?.fail(e);
      return fallback;
    }
  }
}

function settingsOf(p: Profile): { quality: string; locale: string; uiScale: number } {
  return { quality: p.settings.quality, locale: p.settings.language, uiScale: p.settings.uiScale };
}
