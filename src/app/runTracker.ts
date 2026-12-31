import type { Unsubscribe } from '../core/events';
import { noteTrace } from '../data/traces';
import type { RunFacts } from '../meta/progression';
import type { SavedNotes } from '../save/openRun';
import { TEAM_ENEMY } from '../sim/types';
import type { World } from '../sim/world';

/**
 * Collects the per-run facts that achievements need but the simulation does not track itself
 * (flawless rooms, secrets, shrine offerings, peak gold, a fully woven Loom). Pure event listener,
 * so it runs identically in the browser and in headless tests.
 */
export class RunTracker {
  secretsFound = 0;
  flawlessRooms = 0;
  shrinesAccepted = 0;
  maxGold = 0;
  loomFilled = false;
  private readonly creatures = new Set<string>();
  private readonly bosses = new Set<string>();
  private readonly secretBiomes = new Set<string>();
  /** Traces found this run, as the codex keeps them. */
  readonly traces: string[] = [];
  private trackingRoom = -1;
  private hurtInRoom = false;
  private readonly subs: Unsubscribe[] = [];
  private world: World;

  constructor(world: World) {
    this.world = world;
    this.attach(world);
  }

  /**
   * Listens to `world`. A run keeps one tracker across all its floors: the app re-attaches it to each
   * new floor's World, so the counters cover the whole run.
   */
  attach(world: World): void {
    this.detach();
    this.world = world;
    this.trackingRoom = -1;
    this.hurtInRoom = false;
    const ev = world.events;
    this.subs.push(
      // Every boss, secret ones too: the run's own list holds only floor bosses, which achievements and times read.
      ev.on('kill', (e) => { if (e.boss) this.bosses.add(e.enemyId); }),
      ev.on('roomLocked', (e) => { this.trackingRoom = e.room; this.hurtInRoom = false; }),
      ev.on('playerHurt', (e) => { if (e.amount > 0) this.hurtInRoom = true; }),
      ev.on('roomCleared', (e) => {
        if (e.room === this.trackingRoom && !this.hurtInRoom) this.flawlessRooms++;
        this.trackingRoom = -1;
      }),
      ev.on('eventResolved', (e) => { if (e.eventId === 'event.shrine') this.shrinesAccepted++; }),
      ev.on('traceFound', (e) => noteTrace(this.traces, e.id, e.mark)),
      ev.on('secretRevealed', () => { this.secretsFound++; this.secretBiomes.add(world.biome.id); }),
    );
  }

  /** Called by the app when a shrine offering is accepted (the sim reports it as plain damage). */
  noteShrineAccepted(): void {
    this.shrinesAccepted++;
  }

  /** Samples run state; call once per simulation tick. */
  update(): void {
    const run = this.world.run;
    if (run.gold > this.maxGold) this.maxGold = run.gold;
    if (!this.loomFilled && run.loom.length > 0 && run.loom.every(Boolean)) this.loomFilled = true;
    // The codex writes down who was met, not who was beaten.
    for (const a of this.world.actors) if (a.team === TEAM_ENEMY && a.def && !this.creatures.has(a.def.id)) this.creatures.add(a.def.id);
  }

  facts(victory: boolean): RunFacts {
    return {
      run: this.world.run, victory, secretsFound: this.secretsFound, flawlessRooms: this.flawlessRooms,
      shrinesAccepted: this.shrinesAccepted, maxGold: this.maxGold, loomFilled: this.loomFilled,
      creaturesMet: [...this.creatures], secretBiomes: [...this.secretBiomes], bossesFelled: [...this.bosses], traces: [...this.traces],
      ...(this.world.gameOver && this.world.wound.by ? { felledBy: this.world.wound.by } : {}),
    };
  }

  /** The counters as plain data, for a journey left open (save/openRun.ts). */
  notes(): SavedNotes {
    return {
      secretsFound: this.secretsFound, flawlessRooms: this.flawlessRooms, shrinesAccepted: this.shrinesAccepted, maxGold: this.maxGold, loomFilled: this.loomFilled,
      creatures: [...this.creatures], bosses: [...this.bosses], secretBiomes: [...this.secretBiomes], traces: [...this.traces],
    };
  }

  restore(n: SavedNotes): this {
    this.secretsFound = n.secretsFound;
    this.flawlessRooms = n.flawlessRooms;
    this.shrinesAccepted = n.shrinesAccepted;
    this.maxGold = n.maxGold;
    this.loomFilled = n.loomFilled;
    for (const [set, ids] of [[this.creatures, n.creatures], [this.bosses, n.bosses], [this.secretBiomes, n.secretBiomes]] as const) for (const id of ids) set.add(id);
    this.traces.splice(0, this.traces.length, ...n.traces);
    return this;
  }

  /** Stops listening to the current World (counters are kept). */
  detach(): void {
    for (const u of this.subs) u();
    this.subs.length = 0;
  }

  dispose(): void {
    this.detach();
  }
}
