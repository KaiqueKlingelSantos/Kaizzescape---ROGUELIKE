import { TRAVELLING_KINDS } from '../data/enemies';
import type { IsoCamera } from '../render/isoCamera';
import { TEAM_ENEMY, type Actor, type EchoHand } from '../sim/types';
import type { World } from '../sim/world';
import { h } from './dom';

/**
 * Marks at the edge of the screen for attacks that travel and begin outside it (docs/specs/FAIR_COMBAT.md §3): an
 * arrowhead on the line from the hero to the attacker that fills with the windup. Foes that only stand or walk there are
 * the minimap's business.
 */
export const MAX_THREATS = 4;

export interface Threat {
  id: number;
  /** Position on the edge box (CSS px) and the direction it points (radians, screen space). */
  x: number;
  y: number;
  angle: number;
  /** 0 → 1 over the windup, 1 while the attack is live. */
  progress: number;
}

/** The box the marks sit on (CSS px): inside the screen, clear of the bars, the minimap and the Loom. */
export interface EdgeBox { left: number; right: number; top: number; bottom: number }

export function makeThreats(): Threat[] {
  return Array.from({ length: MAX_THREATS }, () => ({ id: 0, x: 0, y: 0, angle: 0, progress: 0 }));
}

/** Windup progress of a travelling attack, 1 while it is live, -1 when the foe threatens nothing. */
function urgency(a: Actor): number {
  const ai = a.ai;
  if (!a.alive || a.team !== TEAM_ENEMY || !ai?.attack || !TRAVELLING_KINDS.has(ai.attack.kind)) return -1;
  if (ai.state === 'active') return 1;
  return ai.state === 'windup' ? Math.max(0, Math.min(1, 1 - ai.timer / Math.max(0.01, ai.attack.telegraph))) : -1;
}

const FOE = { x: 0, y: 0 };
const HERO = { x: 0, y: 0 };
const NONE: readonly EchoHand[] = [];
/** Height (m) of the point that counts as the foe: about its chest. */
const CHEST = 0.8;

/** Writes the most urgent threats outside the screen into `out`, most urgent first; returns how many. Allocates nothing. */
export function findThreats(world: World, cam: IsoCamera, width: number, height: number, box: EdgeBox, out: Threat[]): number {
  let n = 0;
  for (const a of world.actors) {
    const progress = urgency(a);
    if (progress < 0 || (n === out.length && progress <= out[n - 1].progress)) continue;
    if (seen(a, cam, width, height)) continue;
    // Insertion into the short sorted list; the slot that falls off the end is reused.
    let i = n < out.length ? n++ : n - 1;
    const slot = out[i];
    while (i > 0 && out[i - 1].progress < progress) { out[i] = out[i - 1]; i--; }
    out[i] = slot;
    slot.id = a.id;
    slot.progress = progress;
    toEdge(world, cam, width, height, box, slot);
  }
  return n;
}

const onScreen = (cam: IsoCamera, x: number, y: number, width: number, height: number): boolean => {
  cam.toScreen(x, y, CHEST, width, height, FOE);
  return FOE.x >= 0 && FOE.x <= width && FOE.y >= 0 && FOE.y <= height;
};

/** True when all this attack comes from is on the screen; else `FOE` is where it comes from (Your Echo throws from its shades). */
function seen(a: Actor, cam: IsoCamera, width: number, height: number): boolean {
  if (a.ai!.attack!.kind !== 'hands') return onScreen(cam, a.x, a.y, width, height);
  const hands = a.rule?.echo?.hands ?? NONE;
  for (let i = 0; i < hands.length; i++) if (hands[i].up && !onScreen(cam, hands[i].x, hands[i].y, width, height)) return false;
  return true;
}

/** Where the line from the hero to `FOE` leaves the box. */
function toEdge(world: World, cam: IsoCamera, width: number, height: number, box: EdgeBox, t: Threat): void {
  cam.toScreen(world.player.x, world.player.y, CHEST, width, height, HERO);
  const hx = Math.max(box.left, Math.min(box.right, HERO.x));
  const hy = Math.max(box.top, Math.min(box.bottom, HERO.y));
  const dx = FOE.x - hx;
  const dy = FOE.y - hy;
  const kx = dx > 0 ? (box.right - hx) / dx : dx < 0 ? (box.left - hx) / dx : Infinity;
  const ky = dy > 0 ? (box.bottom - hy) / dy : dy < 0 ? (box.top - hy) / dy : Infinity;
  const k = Math.min(kx, ky, 1);
  t.x = hx + dx * k;
  t.y = hy + dy * k;
  t.angle = Math.atan2(dy, dx);
}

/** The marks' elements. Writes to the page only while something is marked, and once when the last mark goes. */
export class ThreatMarks {
  readonly root = h('div', { class: 'threats', 'aria-hidden': 'true' });
  private readonly found = makeThreats();
  private readonly box: EdgeBox = { left: 0, right: 0, top: 0, bottom: 0 };
  private readonly fills: HTMLElement[] = [];
  private shown = 0;

  constructor() {
    for (let i = 0; i < MAX_THREATS; i++) {
      const fill = h('b');
      this.fills.push(fill);
      this.root.append(h('div', { class: 'threat' }, h('i', {}, h('i', {}, fill))));
    }
  }

  update(world: World, cam: IsoCamera, width: number, height: number, rem: number): void {
    const b = this.box;
    b.left = 2.4 * rem;
    b.right = width - 2.4 * rem;
    b.top = Math.min(10 * rem, 0.26 * height);
    b.bottom = height - Math.min(7.5 * rem, 0.2 * height);
    const n = world.player.alive ? findThreats(world, cam, width, height, b, this.found) : 0;
    for (let i = 0; i < Math.max(n, this.shown); i++) {
      const el = this.root.children[i] as HTMLElement;
      if ((i < n) !== (i < this.shown)) el.classList.toggle('on', i < n);
      if (i >= n) continue;
      const t = this.found[i];
      el.style.transform = `translate(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px) rotate(${t.angle.toFixed(3)}rad)`;
      this.fills[i].style.transform = `scaleX(${t.progress.toFixed(2)})`;
    }
    this.shown = n;
  }

  clear(): void {
    for (let i = 0; i < this.shown; i++) this.root.children[i].classList.remove('on');
    this.shown = 0;
  }
}
