import { streamFor, type Rng } from '../core/rng';
import { ECONOMY, ROOMS } from '../data/balance';
import type { ElementId } from '../data/elements';
import { getEvent, type EventCost, type EventDef, type EventEffect, type EventOption } from '../data/events';
import { EXPLORE } from '../data/exploration';
import { RARITIES, getSigil, type Rarity } from '../data/sigils';
import { addElite, addWave, type Room } from '../world/dungeon';
import { gateTiles, type ForkLink } from '../world/explore';
import { Tile } from '../world/tilemap';
import type { Interactable } from './types';
import type { World } from './world';

/** Why an option cannot be chosen now. Every reason has a line on the screen (ui/events.ts). */
export type ClosedReason = 'gold' | 'health' | 'emptyBag' | 'noHigher' | 'element' | 'noFight' | 'unhurt' | 'fighting';

export interface OptionQuote {
  id: string;
  /** Costs and effects in real numbers: `amount` is gold or health, already rounded. */
  costs: QuotedCost[];
  effects: QuotedEffect[];
  needsElement: ElementId | null;
  closed: ClosedReason | null;
  /** Bag sigils that may be given, when a cost asks for one. */
  picks: string[];
}
export type QuotedCost = { op: 'gold' | 'hpShare'; amount: number } | { op: 'bagSigil' };
export type QuotedEffect = Exclude<EventEffect, { op: 'healShare' }> | { op: 'healShare'; amount: number };
export interface EventQuote { eventId: string; options: OptionQuote[] }
export type Resolution = { ok: true } | { ok: false; reason: ClosedReason | 'used' | 'pick' };

/** The best a sigil left at the wall can bring back. */
const TRADE_CEILING: Rarity = 'epic';

/**
 * Exploration in play (docs/biome-exploration/ARCHITECTURE.md §5–§6): events, root gates and what they do to the next
 * fight. Owned by the RoomDirector. The screen shows only what `quote` returns and `resolve` applies the same quote, so
 * a price on screen is always the price paid.
 */
export class ExploreDirector {
  /** The hero hung a lamp: the map shows every room, and the wall of the secret room. */
  floorRead = false;
  private readonly rng: Rng;
  private readonly gates = new Map<number, ForkLink>();
  private readonly nextFight: Array<'wave' | 'elite'> = [];

  constructor(private readonly world: World) {
    this.rng = streamFor(world.floor.seed, 'explore.play');
  }

  /** Stands one interactable at every root gate, so the hero can answer it from either side. */
  placeGates(add: (room: Room, x: number, y: number, eventId: string) => Interactable): void {
    const { floor } = this.world;
    const table = EXPLORE[floor.biomeId];
    if (!table) return;
    for (const fork of floor.forks ?? []) {
      if (!fork.gated) continue;
      const mid = gateTiles(floor.rooms, fork)[1];
      this.gates.set(add(floor.rooms[fork.via], mid.x + 0.5, mid.y + 0.5, table.gate).id, fork);
    }
  }

  // ------------------------------------------------------------------ prices
  quote(id: number): EventQuote | null {
    const it = this.feature(id);
    if (!it) return null;
    const def = getEvent(it.itemId!);
    return { eventId: def.id, options: def.options.map((o) => this.quoteOption(o)) };
  }

  private feature(id: number): Interactable | null {
    const it = this.world.rooms.interactableById(id);
    return it?.kind === 'feature' ? it : null;
  }

  private quoteOption(o: EventOption): OptionQuote {
    const costs = o.costs.map((c) => this.quoteCost(c));
    // A sigil is only taken when it can bring back a full choice above it.
    const above = o.effects.reduce((n, e) => (e.op === 'sigilChoice' && e.aboveGiven ? e.count : n), 0);
    const picks = o.costs.some((c) => c.op === 'bagSigil') ? [...new Set(this.world.run.bag)].filter((s) => this.above(s).length >= above) : [];
    const effects = o.effects.map((e) => this.quoteEffect(e));
    return { id: o.id, costs, effects, needsElement: o.needsElement ?? null, closed: this.closedBy(o, costs, picks), picks };
  }

  private quoteCost(c: EventCost): QuotedCost {
    return c.op === 'hpShare' ? { op: 'hpShare', amount: Math.round(this.world.player.maxHp * c.share) } : c;
  }

  private quoteEffect(e: EventEffect): QuotedEffect {
    const w = this.world;
    switch (e.op) {
      case 'gold':
        return { op: 'gold', amount: Math.round(e.amount * w.stats.goldMul) };
      case 'healShare':
        return { op: 'healShare', amount: Math.min(w.player.maxHp - w.player.hp, w.player.maxHp * e.share * w.stats.healMul) };
      case 'relicChoice': {
        // Every relic already held: half a relic's price in gold, as in the rooms.
        const count = Math.min(e.count, w.run.relicsLeft());
        return count > 0 ? { op: 'relicChoice', count } : { op: 'gold', amount: Math.round(ECONOMY.relicPrice.uncommon * 0.5) };
      }
      case 'sigilChoice': {
        // A profile that has not unlocked enough of the promised rarity is promised the best it can really be offered.
        if (e.aboveGiven) return e;
        let min = RARITIES.indexOf(e.min ?? 'common');
        while (min > 0 && w.run.sigilsBetween(RARITIES[min], 'legendary').length < e.count) min--;
        return { ...e, min: RARITIES[min] };
      }
      default:
        return e;
    }
  }

  private closedBy(o: EventOption, costs: readonly QuotedCost[], picks: readonly string[]): ClosedReason | null {
    const w = this.world;
    if (w.rooms.fighting) return 'fighting';
    if (o.needsElement && !this.weaves(o.needsElement)) return 'element';
    for (const c of costs) {
      if (c.op === 'gold' && w.run.gold < c.amount) return 'gold';
      if (c.op === 'hpShare' && w.player.hp <= c.amount) return 'health';
      if (c.op === 'bagSigil' && picks.length === 0) return w.run.bag.length === 0 ? 'emptyBag' : 'noHigher';
    }
    for (const e of o.effects) {
      if (e.op === 'nextFight' && !this.fightAhead()) return 'noFight';
      if (e.op === 'healShare' && w.player.hp >= w.player.maxHp) return 'unhurt';
    }
    return null;
  }

  /** The Loom holds something of this element. */
  private weaves(element: ElementId): boolean {
    return this.world.run.loom.some((id) => {
      if (!id) return false;
      const s = this.world.run.sigilDef(id);
      return s.element === element || !!s.builtInElements?.includes(element);
    });
  }

  /** A room that will still seal on something other than the boss. */
  private fightAhead(): boolean {
    const { rooms } = this.world.floor;
    return rooms.some((r) => (r.type === 'combat' || r.type === 'elite') && this.world.rooms.state[r.index].phase !== 'cleared');
  }

  /** Sigils at least one rarity above this one, up to the trade's ceiling. */
  private above(sigil: string): string[] {
    const next = RARITIES[RARITIES.indexOf(getSigil(sigil).rarity) + 1];
    return next ? this.world.run.sigilsBetween(next, TRADE_CEILING) : [];
  }

  // ------------------------------------------------------------------ answers
  /** Pays an option and applies what it promises. Refused options change nothing. */
  resolve(id: number, optionId: string, pick?: string): Resolution {
    const it = this.feature(id);
    if (!it || it.used) return { ok: false, reason: 'used' };
    const def = getEvent(it.itemId!);
    const option = def.options.find((o) => o.id === optionId);
    if (!option) return { ok: false, reason: 'used' };
    const quote = this.quoteOption(option);
    if (quote.closed) return { ok: false, reason: quote.closed };
    if (quote.picks.length > 0 && !quote.picks.includes(pick ?? '')) return { ok: false, reason: 'pick' };
    it.used = true;
    it.answer = option.id;
    for (const c of quote.costs) this.pay(c, pick);
    if (def.presentation === 'shrine') this.world.events.emit('offering', { x: it.x, y: it.y });
    for (const e of quote.effects) this.apply(e, it, option, pick);
    this.finish(def, option);
    return { ok: true };
  }

  private finish(def: EventDef, option: EventOption): void {
    const { run, events } = this.world;
    if (def.repeat === 'run' && !run.eventsSeen.includes(def.id)) run.eventsSeen.push(def.id);
    events.emit('eventResolved', { eventId: def.id, optionId: option.id });
  }

  private pay(c: QuotedCost, pick?: string): void {
    const w = this.world;
    if (c.op === 'gold') w.run.spend(c.amount);
    else if (c.op === 'hpShare') {
      w.player.hp -= c.amount;
      w.events.emit('playerHurt', { amount: c.amount, hp: w.player.hp });
    } else w.run.bag.splice(w.run.bag.indexOf(pick!), 1);
  }

  private apply(e: QuotedEffect, it: Interactable, option: EventOption, pick?: string): void {
    const w = this.world;
    const depth = w.floor.rooms[it.room].depth;
    switch (e.op) {
      case 'gold':
        w.run.gold += e.amount;
        w.events.emit('loot', { kind: 'gold', id: null, amount: e.amount, x: it.x, y: it.y });
        break;
      case 'healShare': {
        const before = w.player.hp;
        w.player.hp += e.amount;
        w.events.emit('heal', { x: w.player.x, y: w.player.y, amount: w.player.hp - before });
        w.events.emit('loot', { kind: 'heal', id: null, amount: e.amount, x: it.x, y: it.y });
        break;
      }
      case 'catalyst':
        w.run.fusionCatalysts += e.count;
        w.events.emit('loot', { kind: 'catalyst', id: null, amount: e.count, x: it.x, y: it.y });
        break;
      case 'relicChoice':
        w.rooms.offer('relicChoice', it, w.run.rollRelicChoices(e.count), getEvent(it.itemId!).presentation === 'shrine' ? ROOMS.shrineAnswer : 0);
        break;
      case 'sigilChoice':
        w.rooms.offer('sigilChoice', it, e.aboveGiven
          ? w.run.rollSigilsBetween(depth, e.count, RARITIES[RARITIES.indexOf(getSigil(pick!).rarity) + 1], TRADE_CEILING)
          : w.run.rollSigilsBetween(depth, e.count, e.min ?? 'common', 'legendary'));
        break;
      case 'readTheFloor':
        this.floorRead = true;
        break;
      case 'nextFight':
        this.nextFight.push(e.add);
        break;
      case 'openGate':
        this.openGate(it, option.id);
        break;
    }
  }

  private openGate(it: Interactable, by: string): void {
    const w = this.world;
    const fork = this.gates.get(it.id);
    if (!fork) return;
    for (const t of gateTiles(w.floor.rooms, fork)) w.map.set(t.x, t.y, Tile.DoorOpen);
    w.flow.invalidate();
    w.events.emit('gateOpened', { room: it.room, by });
    w.events.emit('doorsChanged', { room: it.room });
  }

  // ------------------------------------------------------------------ the next fight
  /** Called as a room is about to seal. Whatever the hero called here arrives, unless it is the boss's door. */
  beforeSeal(room: Room): void {
    if (this.nextFight.length === 0 || (room.type !== 'combat' && room.type !== 'elite')) return;
    for (const add of this.nextFight) (add === 'wave' ? addWave : addElite)(room, this.world.biome, this.rng);
    this.nextFight.length = 0;
  }
}
