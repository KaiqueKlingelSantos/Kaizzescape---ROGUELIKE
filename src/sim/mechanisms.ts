import { getMechanism, MECHANISM_RULES as R, type MechanismDef } from '../data/mechanisms';
import { secretDoor } from '../world/hidden';
import { Tile } from '../world/tilemap';
import type { Interactable, SimEvents } from './types';
import type { World } from './world';

export interface MechanismPart {
  x: number;
  y: number;
  /** Its interactable, or -1 for a plate. */
  id: number;
  /** Lit lamp, rung bell or plate that is down. */
  on: boolean;
  /** `together`: when it goes dark. */
  until: number;
}

export interface MechanismState {
  readonly def: MechanismDef;
  readonly room: number;
  readonly parts: MechanismPart[];
  readonly order: readonly number[];
  /** Bells rung or plates down in order; teeth of the winch; 0–1 of the ring; lamps alight. */
  progress: number;
  /** The room is won: it answers. */
  awake: boolean;
  /** It has opened the wall, or the wall was opened without it. */
  done: boolean;
}

/**
 * The floor's mechanism (docs/world-interaction/ENVIRONMENTAL_MECHANISMS.md): one small machine for five rules. It opens
 * the secret wall through the same door as a blow does, once, and has nothing else to give.
 */
export class MechanismDirector {
  readonly state: MechanismState | null;
  private readonly wall: { x: number; y: number } | null;
  private openAt = Infinity;
  /** Bells: the note being sung (-1: none), and when the next thing happens. */
  private note = -1;
  private singAt = 0;
  /** When a try is forgotten, or the winch slips. */
  private lapseAt = Infinity;
  /** Plate the hero stands on. */
  private under = -1;

  constructor(private readonly world: World, add: (room: number, x: number, y: number, itemId: string) => Interactable) {
    const m = world.floor.mechanism, w = world.map.width;
    this.wall = secretDoor(world.floor);
    if (!m) { this.state = null; return; }
    const def = getMechanism(m.id);
    const parts = m.tiles.map((t) => ({ x: (t % w) + 0.5, y: Math.floor(t / w) + 0.5, id: -1, on: false, until: 0 }));
    if (def.part === 'post') for (const p of parts) { const it = add(m.room, p.x, p.y, def.id); it.used = true; p.id = it.id; }
    this.state = { def, room: m.room, parts, order: m.order, progress: 0, awake: false, done: false };
  }

  /** Still to be woken by the room being won. */
  get asleep(): boolean {
    return !!this.state && !this.state.done && !this.state.awake;
  }

  update(dt: number): void {
    const s = this.state, w = this.world;
    if (!s) return;
    if (this.openAt < Infinity) {
      if (w.time >= this.openAt) { this.openAt = Infinity; w.rooms.openSecretWall(); }
      return;
    }
    if (s.done) return;
    if (w.map.get(this.wall!.x, this.wall!.y) !== Tile.SecretWall) { s.done = true; this.offer(); this.emit('rest', 0, 0); return; }
    const awake = w.rooms.state[s.room].phase === 'cleared';
    if (awake !== s.awake) { s.awake = awake; this.offer(); if (awake && w.rooms.current === s.room) this.emit('wake', 0, 0); }
    if (!awake || !w.player.alive) return;
    switch (s.def.rule) {
      case 'together': this.burn(s); break;
      case 'echo': this.sing(s); break;
      case 'haul': if (s.progress > 0 && w.time >= this.lapseAt) { s.progress--; this.lapseAt = w.time + R.slip; this.emit('fade', 0, s.progress); } break;
      case 'sequence': this.tread(s); break;
      case 'still': this.gather(s, dt); break;
    }
  }

  /** The hero uses a post by hand. */
  use(it: Interactable): void {
    const s = this.state, w = this.world;
    if (!s || s.done || !s.awake) return;
    const i = s.parts.findIndex((p) => p.id === it.id), part = s.parts[i];
    if (!part || part.on && s.def.rule === 'together') return;
    if (s.def.rule === 'together') {
      part.on = true;
      part.until = w.time + s.def.amount;
      s.progress++;
      this.offer();
      this.emit('part', i, s.progress);
      if (s.progress === s.parts.length) this.solve(i);
    } else if (s.def.rule === 'haul') {
      s.progress++;
      this.lapseAt = w.time + R.grace;
      this.emit('part', i, s.progress);
      if (s.progress === s.def.amount) this.solve(i);
    } else {
      this.note = -1;
      this.next(s, i);
    }
  }

  /** The part that comes next in the order, or a wrong one. */
  private next(s: MechanismState, i: number): void {
    if (s.order[s.progress] !== i) { this.clear(s); this.singAt = this.world.time + R.afterWrong; this.emit('wrong', i, 0); return; }
    s.parts[i].on = true;
    s.progress++;
    this.lapseAt = this.world.time + R.forget;
    this.emit('part', i, s.progress);
    if (s.progress === s.parts.length) this.solve(i);
  }

  private clear(s: MechanismState): void {
    s.progress = 0;
    for (const p of s.parts) p.on = false;
  }

  private burn(s: MechanismState): void {
    s.parts.forEach((p, i) => {
      if (!p.on || this.world.time < p.until) return;
      p.on = false;
      s.progress--;
      this.offer();
      this.emit('fade', i, s.progress);
    });
  }

  private sing(s: MechanismState): void {
    const { time, player } = this.world;
    if (s.progress > 0) { if (time >= this.lapseAt) { this.clear(s); this.singAt = time; this.emit('fade', 0, 0); } return; }
    if (time < this.singAt) return;
    if (this.note < 0 && !s.parts.some((p) => Math.hypot(p.x - player.x, p.y - player.y) < R.hear)) return;
    this.note++;
    this.emit('tune', s.order[this.note], this.note);
    if (this.note === s.order.length - 1) { this.note = -1; this.singAt = time + R.again; } else this.singAt = time + R.note;
  }

  private tread(s: MechanismState): void {
    const { player: p } = this.world, under = s.parts.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < R.plate), was = this.under;
    this.under = under;
    if (under >= 0 && under !== was && !s.parts[under].on) this.next(s, under);
  }

  private gather(s: MechanismState, dt: number): void {
    const { player: p } = this.world, [ring] = s.parts, was = s.progress;
    const still = Math.hypot(ring.x - p.x, ring.y - p.y) < R.ring && Math.hypot(p.vx, p.vy) < R.stillSpeed;
    s.progress = still ? Math.min(1, was + dt / s.def.amount) : Math.max(0, was - (dt * R.scatter) / s.def.amount);
    if (still !== ring.on) { ring.on = still; if (still || was > 0.1) this.emit(still ? 'part' : 'fade', 0, 0); }
    if (s.progress >= 1) this.solve(0);
  }

  private solve(part: number): void {
    const s = this.state!;
    s.done = true;
    for (const p of s.parts) p.on = true;
    this.openAt = this.world.time + R.payoff;
    this.offer();
    this.emit('solved', part, s.progress);
  }

  /** Which posts a hand can be put to now. */
  private offer(): void {
    const s = this.state!;
    for (const p of s.parts) {
      const it = p.id >= 0 && this.world.rooms.interactableById(p.id);
      if (it) it.used = s.done || !s.awake || (s.def.rule === 'together' && p.on);
    }
  }

  private emit(act: SimEvents['mechanism']['act'], part: number, step: number): void {
    const p = this.state!.parts[part];
    this.world.events.emit('mechanism', { act, part, step, x: p.x, y: p.y });
  }
}
