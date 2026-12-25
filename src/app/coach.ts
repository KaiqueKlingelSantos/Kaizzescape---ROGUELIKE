import type { Unsubscribe } from '../core/events';
import { COACH, LESSONS, type LessonDef, type LessonId } from '../data/lessons';
import type { ReactionId } from '../data/elements';
import { TEAM_ENEMY } from '../sim/types';
import type { World } from '../sim/world';

/**
 * Teaches one thing at a time while the player plays (docs/specs/ONBOARDING.md). It only listens: what the player does
 * unprompted is learned too, so nobody is taught what they already know.
 */
export class Coach {
  current: LessonDef | null = null;
  /** The reaction that has just happened, named by its lesson. */
  reaction: ReactionId | null = null;
  /** Captures and scripted runs show no lessons. */
  quiet = false;
  private world: World | null = null;
  private readonly subs: Unsubscribe[] = [];
  private lastX = 0;
  private lastY = 0;
  private lastTime = 0;
  private walked = 0;
  private casts = 0;
  private threat = 0;
  private reading = 0;
  private filled = 0;
  private wait = 0;

  constructor(private readonly learned: () => string[], private readonly onLearn: () => void) {}

  get done(): boolean {
    return LESSONS.every((l) => this.learned().includes(l.id));
  }

  bind(world: World): void {
    this.unbind();
    if (!world.hub) this.learn('seam');
    if (this.done) return;
    this.world = world;
    this.lastX = world.player.x;
    this.lastY = world.player.y;
    this.lastTime = world.time;
    this.threat = 0;
    this.filled = world.run.loom.filter(Boolean).length;
    const ev = world.events;
    this.subs.push(
      ev.on('cast', () => { if (++this.casts >= COACH.casts) this.learn('cast'); }),
      ev.on('playerDash', () => { this.learn('dash'); }),
      ev.on('playerStrike', (e) => { if (e.hits > 0) this.learn('strike'); }),
      ev.on('telegraph', (e) => { if (Math.hypot(e.x - world.player.x, e.y - world.player.y) < COACH.threatRange) this.threat = COACH.threatTime; }),
      ev.on('reaction', (e) => {
        if (this.reading > 0 || this.learned().includes('reaction')) return;
        this.reaction = e.id;
        this.reading = COACH.read;
      }),
    );
  }

  /** Everything is taught again, starting now in the world being played, if any. */
  restart(world: World | null): void {
    this.learned().length = 0;
    this.walked = 0;
    this.casts = 0;
    this.reading = 0;
    this.wait = 0;
    this.unbind();
    if (world) this.bind(world);
    this.onLearn();
  }

  unbind(): void {
    for (const u of this.subs) u();
    this.subs.length = 0;
    this.world = null;
    this.current = null;
  }

  /** The player did it: the lesson goes, and does not come back. */
  learn(id: LessonId): void {
    const list = this.learned();
    if (list.includes(id)) return;
    list.push(id);
    if (this.current?.id === id) {
      this.current = null;
      this.wait = COACH.gap;
    }
    this.onLearn();
  }

  /** Once per frame of play (never behind a menu). */
  update(dt: number): void {
    const w = this.world;
    if (!w) return;
    const p = w.player;
    const step = Math.hypot(p.x - this.lastX, p.y - this.lastY);
    this.lastX = p.x;
    this.lastY = p.y;
    // Faster than any walk: a dash or a teleport. Judged by the simulation's own clock, since a frame
    // may hold none of its steps or six.
    if (step < COACH.fastest * (w.time - this.lastTime)) this.walked += step;
    this.lastTime = w.time;
    if (this.walked >= COACH.walk) this.learn('move');
    this.threat -= dt;
    if (this.reading > 0) {
      if (this.current?.id === 'reaction') this.reading -= dt;
      if (this.reading <= 0) this.learn('reaction');
    }
    let filled = 0;
    for (const s of w.run.loom) if (s) filled++;
    if (filled > this.filled) this.learn('loom');
    this.filled = filled;
    this.wait -= dt;
    if (this.quiet || this.wait > 0) { this.current = null; return; }
    // The one on screen stays while it still helps, so two never trade places; then the most urgent.
    if (this.current && this.current.id !== 'reaction' && this.reading > 0 && this.wanted('reaction', w)) this.current = null;
    if (this.current && this.wanted(this.current.id, w)) return;
    this.current = LESSONS.find((l) => this.wanted(l.id, w)) ?? null;
  }

  private wanted(id: LessonId, w: World): boolean {
    const learned = this.learned();
    if (learned.includes(id) || !w.player.alive) return false;
    switch (id) {
      case 'move': return true;
      case 'seam': return w.hub && learned.includes('move');
      case 'cast': return this.foeWithin(w, Infinity);
      case 'dash': return learned.includes('cast') && this.threat > 0;
      case 'strike': return learned.includes('cast') && this.foeWithin(w, COACH.strikeRange);
      case 'reaction': return this.reading > 0;
      case 'loom': return !this.fighting(w) && w.run.roomsCleared > 0 && w.run.bag.length > 0 && w.run.loom.includes(null);
      case 'map': return !this.fighting(w) && w.run.roomsCleared > 0;
    }
  }

  private fighting(w: World): boolean {
    return w.hub || (w.rooms.current >= 0 && w.rooms.state[w.rooms.current].phase === 'active');
  }

  private foeWithin(w: World, range: number): boolean {
    for (const a of w.actors) if (a.alive && a.team === TEAM_ENEMY && Math.hypot(a.x - w.player.x, a.y - w.player.y) < range) return true;
    return false;
  }
}
