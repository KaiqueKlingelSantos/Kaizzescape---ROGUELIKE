import type { Unsubscribe } from '../core/events';
import type { RunFacts as TrackerFacts } from '../meta/progression';
import type { Actor, Interactable, SimEvents } from '../sim/types';
import type { World } from '../sim/world';
import type { Recorder, RunFacts } from './recorder';
import type { OfferEntry } from './schema';

/**
 * Turns the simulation's events into playtest facts that `RunTracker` does not keep: rooms, bosses met, damage by
 * source, offers. A pure listener: it never changes the World, and an error in it ends the recording, not the run.
 */
export class WorldProbe {
  private world: World | null = null;
  private readonly subs: Unsubscribe[] = [];
  private pending: Array<{ it: Interactable; offer: OfferEntry }> = [];
  /** The `hit` that the next `playerHurt` belongs to has been counted. */
  private hitSeen = false;

  constructor(private readonly rec: Recorder) {}

  /** Follows the run onto `world`: call it for the first floor and for every later one. */
  attach(world: World): void {
    this.detach();
    this.world = world;
    this.on('roomEnter', () => this.syncRoom());
    this.on('roomCleared', () => this.rec.roomCleared());
    this.on('bossIntro', (e) => { this.syncRoom(); this.rec.bossMet(e.id); });
    this.on('hit', (e) => { if (e.toPlayer) this.onHit(e); });
    this.on('playerHurt', (e) => {
      // `hit` always comes first for real damage; a shrine offering only reports the health paid.
      if (!this.hitSeen) this.rec.damage('offering', null, null, 'certain', e.amount);
      this.hitSeen = false;
    });
    this.on('playerDeath', (e) => {
      if (e.revived) this.rec.revived();
      else this.rec.defeated([...new Set(this.foes().map((a) => a.def!.id))]);
    });
    this.on('interact', (e) => this.onInteract(e.interactable));
    this.on('loot', (e) => {
      if (e.id === null) return;
      const p = this.pending.find((x) => x.offer.taken === null && x.it.x === e.x && x.it.y === e.y && x.it.choices.includes(e.id!));
      if (p) p.offer.taken = e.id;
    });
    this.syncRoom();
  }

  detach(): void {
    for (const u of this.subs) u();
    this.subs.length = 0;
    this.pending = [];
    this.world = null;
  }

  /** About once per second: `roomEnter` fires on the first visit only, so walking back is noticed here. */
  tick(): void {
    if (this.world) this.syncRoom();
  }

  get gameOver(): boolean {
    return this.world?.gameOver ?? false;
  }

  private on<K extends keyof SimEvents>(type: K, fn: (e: SimEvents[K]) => void): void {
    this.subs.push(this.world!.events.on(type, (e) => {
      try { fn(e); } catch (err) { this.rec.fail(err); }
    }));
  }

  private syncRoom(): void {
    const w = this.world!;
    const room = w.floor.rooms[w.rooms.current];
    if (room) this.rec.room({ floor: w.run.floorIndex + 1, index: room.index, biome: w.biome.id, type: room.type });
  }

  private foes(): Actor[] {
    const w = this.world!;
    return w.actors.filter((a) => a.alive && a.def !== null && a.team !== w.player.team);
  }

  /**
   * Who did it. The simulation reports where a blow came from, not from whom, so this reads the source point the way
   * each attack writes it (PLAYTEST_AUDIT.md §4) and says how sure it is. Runs only when the player is hurt.
   */
  private onHit(e: SimEvents['hit']): void {
    this.hitSeen = true;
    const w = this.world!;
    const p = w.player;
    if (e.dot && e.srcX === 0 && e.srcY === 0) return this.rec.damage('status', null, e.element, 'certain', e.amount);
    if (e.dot && e.srcX === p.x && e.srcY === p.y) return this.rec.damage('hazard', w.biome.id, e.element, 'certain', e.amount);
    for (const o of w.props) if (o.x === e.srcX && o.y === e.srcY) return this.rec.damage('object', o.def.id, e.element, 'certain', e.amount);
    let only: string | null = null;
    let mixed = false;
    for (const a of w.actors) {
      if (!a.def || a.team === p.team) continue;
      // An exploder is already dead when its blast lands: the dead still count for the exact point.
      if (Math.abs(a.x - e.srcX) < 0.01 && Math.abs(a.y - e.srcY) < 0.01) return this.rec.damage('enemy', a.def.id, e.element, 'certain', e.amount);
      if (!a.alive) continue;
      if (only !== null && only !== a.def.id) mixed = true;
      only = a.def.id;
    }
    if (only !== null && !mixed) this.rec.damage('ranged', only, e.element, 'inferred', e.amount);
    else this.rec.damage('ranged', null, e.element, 'unknown', e.amount);
  }

  private onInteract(it: Interactable): void {
    if (it.kind.startsWith('shop')) { this.rec.shopped(); return; }
    const kind = it.kind === 'sigilChoice' ? 'sigil' : it.kind === 'relicChoice' || it.kind === 'shrine' ? 'relic' : null;
    // Opened again after "decide later": still the same offer.
    if (!kind || it.choices.length === 0 || this.pending.some((x) => x.it === it)) return;
    const offer = this.rec.offer(kind, it.choices);
    if (offer) this.pending.push({ it, offer });
  }
}

/** The run's totals, from the facts the game already keeps for achievements. */
export function runFacts({ run, secretsFound, flawlessRooms }: Pick<TrackerFacts, 'run' | 'secretsFound' | 'flawlessRooms'>): RunFacts {
  return {
    floorsReached: run.floorIndex + 1, simSeconds: run.time, kills: run.kills, elites: run.elitesKilled, relics: [...run.relics], sigils: run.ownedSigils(),
    loom: run.loom.filter((x): x is string => !!x), fusions: [...run.fusionsMade], paths: [...run.paths.values()], secrets: secretsFound, flawlessRooms,
  };
}
