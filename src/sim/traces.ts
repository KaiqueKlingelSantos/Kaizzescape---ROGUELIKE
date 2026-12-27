import { getTrace, OWN, traceLeft, tracesOf, type TraceDef } from '../data/traces';
import type { TraceSpot } from '../world/traces';
import type { Interactable } from './types';
import type { World } from './world';

/**
 * What was left along the way, in play (docs/world-interaction/NARRATIVE_DISCOVERIES.md). The floor says where and in
 * which order; the run, what this profile has yet to find. Nothing here touches gold, health, dice or doors.
 */
export class TraceDirector {
  constructor(private readonly world: World, private readonly add: (room: number, x: number, y: number, itemId: string) => Interactable) {
    const at = world.floor.traces;
    if (!at) return;
    const own = tracesOf(world.floor.biomeId), left = at.order.map((i) => own[i]).filter((t) => traceLeft(t, world.run.tracesKnown, this.hero));
    this.leave(at.way, left.find((t) => t.kind !== 'chamber' && t.hero === this.hero) ?? left.find((t) => t.kind !== 'chamber'));
    this.leave(at.boss, left.find((t) => t.kind === 'chamber'));
  }

  private get hero(): string {
    return this.world.run.character.id;
  }

  private leave(at: TraceSpot | null, def: TraceDef | undefined): void {
    if (!at || !def) return;
    const w = this.world.map.width;
    this.add(at.room, (at.tile % w) + 0.5, Math.floor(at.tile / w) + 0.5, def.id);
  }

  /** The hero asks for it: a thing is read there and then, an echo waits for `answer`. */
  use(it: Interactable): void {
    if (this.world.rooms.fighting) return;
    const def = getTrace(it.itemId!);
    if (def.answers) this.world.events.emit('interact', { interactable: it });
    else this.found(it, def.hero === this.hero ? OWN : '');
  }

  /** Answers an echo. False when it cannot be, and then nothing changed. */
  answer(id: number, option: string): boolean {
    const it = this.world.rooms.interactableById(id);
    if (it?.kind !== 'trace' || it.used || this.world.rooms.fighting || !getTrace(it.itemId!).answers?.includes(option)) return false;
    it.answer = option;
    this.found(it, option);
    return true;
  }

  private found(it: Interactable, mark: string): void {
    it.used = true;
    this.world.events.emit('traceFound', { id: it.itemId!, mark, x: it.x, y: it.y });
  }
}
