import type { Unsubscribe } from '../core/events';
import type { RunFacts } from '../meta/progression';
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
      ev.on('roomLocked', (e) => { this.trackingRoom = e.room; this.hurtInRoom = false; }),
      ev.on('playerHurt', (e) => { if (e.amount > 0) this.hurtInRoom = true; }),
      ev.on('roomCleared', (e) => {
        if (e.room === this.trackingRoom && !this.hurtInRoom) this.flawlessRooms++;
        this.trackingRoom = -1;
      }),
      ev.on('secretRevealed', () => { this.secretsFound++; }),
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
  }

  facts(victory: boolean): RunFacts {
    return {
      run: this.world.run, victory, secretsFound: this.secretsFound, flawlessRooms: this.flawlessRooms,
      shrinesAccepted: this.shrinesAccepted, maxGold: this.maxGold, loomFilled: this.loomFilled,
    };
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
