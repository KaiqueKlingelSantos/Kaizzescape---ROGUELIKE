import { hdrFor, VFX } from '../data/artDirection';
import { ELEMENTS, type ElementId, type ReactionId } from '../data/elements';
import { ELEMENT_VFX, HIT_READS, RAW_VFX, REACTION_VFX, SYNERGY_VFX, type ElementVfx, type EmitterSpec, type TrailSpec } from '../data/spellVfx';
import { DEED_RULES } from '../data/relics';
import { DEED_VFX } from '../data/relicVfx';
import type { DeedEventKind } from '../sim/deeds';
import { vestigeOf } from '../data/blastVfx';
import { MOTES, SPLINTER, SPLINTER_SCALE } from '../data/boltVfx';
import { lookOf, PALETTE, unionOf, type Union } from '../data/harmony';
import { TEAM_ENEMY, type Projectile } from '../sim/types';
import type { World } from '../sim/world';
import type { FxView } from './fx';
import { SHAPE, type ParticleSystem } from './particles';

/**
 * Spell VFX composer (art bible §8.1): turns simulation events into layered visuals from the data in
 * `data/spellVfx.ts`: cast flare, per-element trail motion, impact at the contact point, ground residue,
 * crit / resisted / immune reads, and one shape program per reaction. Nothing is authored per spell
 * combination: the first element gives a pair its motion and most of its pieces, and the pair adds a few of its own, the same
 * everywhere (data/harmony.ts). Two elements never take turns.
 * Allocation-free per event and per frame (module scratch objects, memoized HDR caps).
 */
export type HitRead = 'crit' | 'resisted' | 'normal';

/** Read of a hit from the damage event: a crit always wins; a resist multiplier at or below the threshold reads as resisted. */
export function hitRead(crit: boolean, resist: number): HitRead {
  if (crit) return 'crit';
  return resist <= HIT_READS.resist.threshold ? 'resisted' : 'normal';
}

/** Impact point on the target's silhouette edge facing the source (audit R7); the center if the source is on the target. */
export function contactPoint(tx: number, ty: number, sx: number, sy: number, radius: number, out: { x: number; y: number }): { x: number; y: number } {
  const dx = sx - tx;
  const dy = sy - ty;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) { out.x = tx; out.y = ty; return out; }
  const k = (radius * HIT_READS.contactOffset) / len;
  out.x = tx + dx * k;
  out.y = ty + dy * k;
  return out;
}

/** Token bucket for residue emissions: full at start, refills at `perSecond`, never above one second's worth. */
export class ResidueBudget {
  private tokens: number;
  constructor(private readonly perSecond: number) {
    this.tokens = perSecond;
  }
  take(): boolean {
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
  refill(dt: number): void {
    this.tokens = Math.min(this.perSecond, this.tokens + dt * this.perSecond);
  }
}

/** The subset of the `hit` event the composer needs. */
export interface HitLike {
  x: number;
  y: number;
  crit: boolean;
  element: ElementId | null;
  element2: ElementId | null;
  resist: number;
  srcX: number;
  srcY: number;
  toPlayer: boolean;
  dot: boolean;
}

const PLAYER_HURT_COLOR = 0xff3d5a;
const pt = { x: 0, y: 0 };
const desatCache = new Map<number, number>();

/** Color pulled toward its own luminance grey (resisted puff): reads "dull" without a new hue. */
function desaturate(hex: number, k: number): number {
  let c = desatCache.get(hex);
  if (c !== undefined) return c;
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  const mix = (v: number) => Math.round(v + (l - v) * k);
  c = (mix(r) << 16) | (mix(g) << 8) | mix(b);
  desatCache.set(hex, c);
  return c;
}

export class SpellVfx {
  private readonly residue = new ResidueBudget(VFX.residuePerSecond);
  private time = 0;
  private frame = 0;
  /** When the last swallowing ring was drawn: one per blast, however many shots it took. */
  private swallowAt = -1;

  constructor(private readonly particles: ParticleSystem, private readonly fx: FxView) {}

  private spec(e: ElementId | null): ElementVfx {
    return e ? ELEMENT_VFX[e] : RAW_VFX;
  }

  private color(e: ElementId | null, fallback: number): number {
    return e ? ELEMENTS[e].color : fallback;
  }

  /** Burst from a spec, its count scaled and clamped to the per-event budget. */
  private emitSpec(s: EmitterSpec, element: ElementId | null, color: number, x: number, y: number, h: number, scale: number, budget: number): void {
    if (s.count <= 0) return;
    const count = Math.min(budget, s.count * scale), shape = SPLINTER[element ?? 'raw'], k = SPLINTER_SCALE[shape];
    // Smoke covers instead of glowing: it takes the dark of its matter, not the color of the element.
    if (shape === 'smoke') color = MOTES[element ?? 'raw'].color;
    this.particles.burst(x, y, h, color, {
      count, speed: s.speed, life: s.life, size: s.size * k, gravity: s.gravity, drag: s.drag, up: s.up,
      flat: s.flat, inward: s.inward, spread: s.spread, endSize: (s.endSize ?? 0) * k, shape: SHAPE[shape],
    }, shape === 'smoke' ? 1 : hdrFor(color, s.hdr));
  }

  // ------------------------------------------------------------------ events
  cast(x: number, y: number, dirX: number, dirY: number, elements: readonly ElementId[], fallback: number): void {
    const e = elements.length ? elements[elements.length - 1] : null;
    const s = this.spec(e).cast;
    const union = unionOf(e, elements[0]);
    if (union) this.vestige(union, x + dirX * 0.7, y + dirY * 0.7, 1.0, 2, 0.35);
    this.emitSpec(s, e, this.color(e, fallback), x + dirX * 0.6, y + dirY * 0.6, 1.0, 1, VFX.budget.cast.count - (union ? 2 : 0));
  }

  impact(h: HitLike, targetRadius: number): void {
    if (h.dot) return;
    contactPoint(h.x, h.y, h.srcX, h.srcY, targetRadius, pt);
    const H = HIT_READS.impactHeight;
    const budget = VFX.budget.impact.count;
    if (h.toPlayer) {
      this.emitSpec(RAW_VFX.impact, h.element, this.color(h.element, PLAYER_HURT_COLOR), pt.x, pt.y, H, HIT_READS.normalScale, budget);
      return;
    }
    const read = hitRead(h.crit, h.resist);
    const color = this.color(h.element, 0xdff6ff);
    if (read === 'resisted') {
      const R = HIT_READS.resist;
      const dull = desaturate(color, R.desaturate);
      this.particles.burst(pt.x, pt.y, H, dull, { count: R.count, speed: R.speed, life: R.life, size: R.size, drag: R.drag, endSize: R.size * 1.3 }, hdrFor(dull, R.hdr));
      return;
    }
    const scale = read === 'crit' ? HIT_READS.crit.impactScale : HIT_READS.normalScale;
    const spec = this.spec(h.element);
    const union = unionOf(h.element, h.element2), extra = union ? HIT_READS.vestiges : 0;
    this.emitSpec(spec.impact, h.element, color, pt.x, pt.y, H, scale, budget - extra);
    if (union) this.vestige(union, pt.x, pt.y, H, extra, targetRadius);
    if (spec.impactGlyph) this.fx.hexMark(h.x, h.y, Math.max(0.42, targetRadius * 0.85), union?.bond ?? color, 1.05, 0.28, 'glyph');
    if (read === 'crit') {
      const C = HIT_READS.crit;
      const core = lookOf(h.element, h.element2).hot;
      this.particles.star(pt.x, pt.y, H, color, C.points, C.speed, C.life, C.size, C.drag, hdrFor(color, C.hdr), Math.random());
      this.particles.emit(pt.x, pt.y, H, 0, 0, 0, core, C.coreLife, C.coreSize, 0, 0, 0, hdrFor(core, C.hdr));
    }
    if (spec.residue.count > 0 && this.residue.take()) {
      this.emitSpec(spec.residue, h.element, color, h.x, h.y, 0.15, 1, VFX.budget.residue.count);
    }
  }

  immune(x: number, y: number, targetRadius: number): void {
    const I = HIT_READS.immune;
    this.fx.hexMark(x, y, Math.max(0.5, targetRadius * I.radiusMul), I.color, I.hdr, I.life, 'ripple');
  }

  explosion(x: number, y: number, radius: number, color: number, element: ElementId | null, second: ElementId | null): void {
    if (radius < 0.8) return;
    const union = unionOf(element, second);
    if (union) this.vestige(union, x, y, 0.6, HIT_READS.vestiges, radius);
    const s = this.spec(element).impact;
    this.emitSpec(s, element, color, x, y, 0.6, Math.min(2, 0.6 + radius * 0.5), VFX.budget.impact.count);
  }

  /** A synergy did something, from (x, y) to (toX, toY): each has its own motion (LOOM_2 §3). */
  synergy(e: { id: string; x: number; y: number; toX: number; toY: number; value: number }): void {
    const v = SYNERGY_VFX[e.id];
    if (!v) return;
    const p = this.particles;
    const hdr = hdrFor(v.color, v.hdr);
    const n = Math.max(1, Math.round(v.count * p.density));
    const dx = e.toX - e.x;
    const dy = e.toY - e.y;
    const rnd = Math.random;
    switch (v.motion) {
      case 'splinters': // roots tear: chips thrown up and falling back
        for (let i = 0; i < n; i++) {
          const a = rnd() * Math.PI * 2;
          p.emit(e.x + Math.cos(a) * 0.5, e.y + Math.sin(a) * 0.5, 0.1, Math.cos(a) * 2.4, Math.sin(a) * 2.4, 4 + rnd() * 2, v.color, v.life * (0.7 + rnd() * 0.3), v.size, v.size * 0.6, 14, 0.6, hdr);
        }
        break;
      case 'harvest': // spores drawn to the weaver, one after the other
        for (let i = 0; i < n; i++) {
          const life = v.life * (0.6 + (0.4 * i) / n);
          p.emit(e.x + (rnd() - 0.5) * 0.5, e.y + (rnd() - 0.5) * 0.5, 0.7 + rnd() * 0.5, dx / life, dy / life, 0.3, v.color, life, v.size, v.size * 0.4, 0, 0, hdr);
        }
        break;
      case 'swallow':
        // The shot goes out as a wisp falling into the blast; the ring closes once per blast.
        for (let i = 0; i < 4; i++) p.emit(e.toX, e.toY, 0.8, (-dx / v.life) * (0.7 + i * 0.1), (-dy / v.life) * (0.7 + i * 0.1), -0.6, v.color, v.life, v.size * 1.2, 0.03, 0, 0, hdr);
        if (this.swallowAt !== this.time) {
          this.swallowAt = this.time;
          p.ring(e.x, e.y, 0.25, e.value, v.color, v.count, { out: (-e.value * 0.85) / v.life, up: 0, life: v.life, size: v.size, endSize: 0.04, drag: 0 }, hdr);
        }
        break;
      case 'thorns': // stand up around the foe and stay a moment
        p.ring(e.x, e.y, 0.1, 0.7, v.color, v.count * 0.6, { out: -0.2, up: 3.4, life: v.life, size: v.size, endSize: v.size * 0.7, drag: 4 }, hdr);
        p.ring(e.x, e.y, 0.1, 0.95, v.color, v.count * 0.4, { out: 0.5, up: 1.4, life: v.life * 0.8, size: v.size * 0.8, drag: 4 }, hdr);
        break;
      case 'return': // the thread itself is drawn by strandView.ts
        for (let i = 0; i < n; i++) { // drops along the arc, all arriving together
          const k = i / n;
          p.emit(e.x + dx * k, e.y + dy * k, 0.9, (dx * (1 - k)) / v.life, (dy * (1 - k)) / v.life, 0, v.color, v.life, v.size, v.size * 0.5, 0, 0, hdr);
        }
        break;
      case 'embers': // the whole line catches at once; FxView keeps it burning
        for (let i = 0; i < n; i++) {
          const k = (i + rnd()) / n;
          p.emit(e.x + dx * k, e.y + dy * k, 0.1, 0, 0, 1 + rnd() * 1.4, v.color, v.life * (0.6 + rnd() * 0.4), v.size, v.size * 0.3, -1.5, 1.2, hdr);
        }
        break;
      case 'rune':
        this.fx.hexMark(e.toX, e.toY, Math.max(0.7, e.value * 1.4), v.color, v.hdr, v.life, 'glyph');
        break;
    }
  }

  /** What a relic's deed shows (data/relicVfx.ts): hollow at the center, so the foes in it stay readable. */
  deed(e: { kind: DeedEventKind; x: number; y: number; toX: number; toY: number; value: number }): void {
    const v = DEED_VFX[e.kind], p = this.particles, rnd = Math.random;
    const hdr = hdrFor(v.color, v.hdr), n = Math.max(1, Math.round(v.count * p.density));
    const dx = e.toX - e.x, dy = e.toY - e.y;
    switch (v.motion) {
      case 'briars': // stand up around who was caught and lean in
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r = e.value + 0.4 + (i % 3) * 0.12;
          p.emit(e.x + c * r, e.y + s * r, 0.05, -c * 1.1 - s * 0.9, -s * 1.1 + c * 0.9, 3.4 - (i % 3) * 0.8, v.color, v.life * (0.8 + rnd() * 0.3), v.size, v.size * 0.75, 0, 4.5, hdr, SHAPE[SPLINTER.nature]);
        }
        break;
      case 'toll': // two rings leave as one stroke and its hum
        this.fx.shockwave(e.x, e.y, e.value, v.color, false, false, false, v.hdr);
        this.fx.shockwave(e.x, e.y, e.value * 0.6, v.color, false, false, false, v.hdr * 0.6);
        p.ring(e.x, e.y, 0.9, 0.7, v.color, n, { out: e.value / v.life, up: 0, life: v.life, size: v.size, endSize: 0.03, drag: 1.5 }, hdr);
        break;
      case 'fallingStar': {
        // It comes down in the time the rule gives it, over a mark as wide as it strikes.
        const fall = DEED_RULES.star.delay, from = 7;
        this.fx.hexMark(e.x, e.y, e.value, v.color, v.hdr * 0.7, fall + 0.15, 'glyph');
        for (let i = 0; i < n; i++) {
          const k = i / n; // a head, then its tail
          p.emit(e.x, e.y, from + k * 2.2, 0, 0, -(from + k * 2.2) / fall, v.color, fall, v.size * (2.2 - 1.6 * k), v.size * (1.4 - k), 0, 0, hdr * (1 - k * 0.6));
        }
        break;
      }
      case 'hammer':
        this.fx.shockwave(e.x, e.y, e.value, v.color, false, true, false, v.hdr);
        p.star(e.x, e.y, 0.3, v.color, 5, e.value * 6, v.life, v.size, 7, hdr, rnd());
        p.star(e.x, e.y, 0.3, v.color, 5, e.value * 3.5, v.life, v.size * 0.8, 7, hdr, rnd());
        for (let i = 0; i < n; i++) p.emit(e.x, e.y, 0.2, (rnd() - 0.5) * 6, (rnd() - 0.5) * 6, 4 + rnd() * 3, v.color, v.life * (0.8 + rnd() * 0.5), v.size * 0.6, 0.03, 14, 0.5, hdr);
        break;
      case 'unravel': // the shot comes apart into threads that reach the hero
        for (let i = 0; i < n; i++) {
          const life = v.life * (0.7 + (0.5 * i) / n);
          p.emit(e.x + (rnd() - 0.5) * 0.4, e.y + (rnd() - 0.5) * 0.4, 0.9 + rnd() * 0.3, dx / life + (rnd() - 0.5) * 2, dy / life + (rnd() - 0.5) * 2, 0.2, v.color, life, v.size, v.size * 0.3, 0, 0, hdr);
        }
        break;
      case 'spill':
        this.fx.shockwave(e.x, e.y, e.value, v.color, false, true, false, v.hdr);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + rnd() * 0.3, sp = e.value * (1.6 + rnd() * 0.9);
          p.emit(e.x + Math.cos(a) * 0.4, e.y + Math.sin(a) * 0.4, 1, Math.cos(a) * sp, Math.sin(a) * sp, 2 + rnd() * 1.5, v.color, v.life * (0.7 + rnd() * 0.4), v.size, v.size * 0.5, 11, 1, hdr, SHAPE[SPLINTER.blood]);
        }
        break;
      case 'brim': // drops rise around the hero and hang
        p.ring(e.x, e.y, 0.2, 0.6, v.color, n, { out: -0.15, up: 2.4, life: v.life, size: v.size, drag: 1.8, tangent: 0.9 }, hdr);
        break;
      case 'handOver':
        for (let i = 0; i < n; i++) {
          const life = v.life * (0.6 + (0.4 * i) / n), side = ((i % 3) - 1) * 1.6;
          p.emit(e.x, e.y, 1, dx / life - (dy / (e.value || 1)) * side, dy / life + (dx / (e.value || 1)) * side, 0.6, v.color, life, v.size, v.size * 0.6, 1.5, 0, hdr);
        }
        p.ring(e.toX, e.toY, 0.3, 0.7, v.color, Math.ceil(n * 0.7), { out: -0.6, up: 0.8, life: v.life * 1.4, size: v.size * 0.8, drag: 1 }, hdr);
        break;
      case 'drawIn':
        p.ring(e.x, e.y, 0.3, e.value, v.color, n, { out: -(e.value * 0.9) / v.life, tangent: 3, up: 0, life: v.life, size: v.size, endSize: 0.04, drag: 0 }, hdr);
        this.fx.hexMark(e.x, e.y, 0.8, v.color, v.hdr, v.life, 'ripple');
        break;
      case 'afterimage': // a figure of threads stands where the hero was, until the echo leaves
        for (let i = 0; i < n; i++) {
          const a = rnd() * Math.PI * 2, r = 0.22 + rnd() * 0.12;
          p.emit(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 0.15 + (1.55 * i) / n, 0, 0, 0.15, v.color, v.life, v.size, v.size * 0.6, 0, 0, hdr);
        }
        this.fx.hexMark(e.x, e.y, 0.6, v.color, v.hdr, v.life, 'glyph');
        break;
      case 'embers': // FxView keeps the line burning
        for (let i = 0; i < n; i++) {
          const k = (i + rnd()) / n;
          p.emit(e.x + dx * k, e.y + dy * k, 0.1, 0, 0, 1.2 + rnd() * 1.8, v.color, v.life * (0.6 + rnd() * 0.4), v.size, v.size * 0.3, -1.5, 1.2, hdr, SHAPE[SPLINTER.fire]);
        }
        break;
      case 'shards':
        this.fx.shockwave(e.x, e.y, e.value, v.color, false, false, false, v.hdr);
        p.star(e.x, e.y, 0.5, v.color, 7, e.value * 5, v.life, v.size, 6, hdr, rnd());
        for (let i = 0; i < n; i++) {
          const a = rnd() * Math.PI * 2, sp = e.value * (1.4 + rnd());
          p.emit(e.x, e.y, 0.7, Math.cos(a) * sp, Math.sin(a) * sp, 2.5 + rnd() * 1.5, v.color, v.life * (0.7 + rnd() * 0.4), v.size, v.size * 0.5, 12, 0.6, hdr, SHAPE[SPLINTER.ice]);
        }
        break;
      case 'heartbeat': // two beats, the second smaller
        this.fx.shockwave(e.x, e.y, e.value, v.color, false, false, false, v.hdr);
        this.fx.shockwave(e.x, e.y, e.value * 0.55, v.color, false, false, false, v.hdr);
        p.ring(e.x, e.y, 0.7, 0.5, v.color, n, { out: e.value * 2.4, up: 0, life: v.life, size: v.size, endSize: 0.04, drag: 3 }, hdr);
        break;
      case 'spark':
        for (let i = 0; i < n; i++) {
          const life = v.life * (0.7 + (0.3 * i) / n);
          p.emit(e.x, e.y, 0.8, dx / life, dy / life, 0.8 - i * 0.1, v.color, life, v.size, v.size * 0.3, 0, 0, hdr);
        }
        p.ring(e.toX, e.toY, 0.1, 0.5, v.color, 6, { out: 0.8, up: 0.3, life: v.life, size: v.size * 0.8, drag: 2 }, hdr);
        break;
    }
  }

  /** One shape program per reaction (art bible §8.1): center kept clear, no filled disc, HDR capped (audit R1). */
  reaction(id: ReactionId, x: number, y: number, radius: number, color: number): void {
    const v = REACTION_VFX[id];
    const R = Math.max(1.2, radius);
    const hdr = hdrFor(color, v.hdr);
    const n = Math.max(1, Math.round(v.count * this.particles.density));
    const clear = v.clearCenter * R;
    const p = this.particles;
    const rnd = Math.random;
    for (let k = 0; k < v.rings; k++) this.fx.shockwave(x, y, k === 0 ? R : R * 0.6, color, false, k === 0, false, VFX.reaction.ringHdr);
    switch (v.shape) {
      case 'steamColumns': {
        // Rising plumes on a ring around the target: the target stays visible in the middle.
        const cols = 8;
        const per = Math.max(1, Math.round(n / cols));
        for (let c = 0; c < cols; c++) {
          const a = (c / cols) * Math.PI * 2 + rnd() * 0.3;
          const r = clear + (R * 0.75 - clear) * rnd();
          for (let i = 0; i < per; i++) {
            p.emit(x + Math.cos(a) * r + (rnd() - 0.5) * 0.25, y + Math.sin(a) * r + (rnd() - 0.5) * 0.25, 0.2 + rnd() * 0.3, 0, 0, 2.5 + rnd() * 1.8, color, v.life * (0.7 + rnd() * 0.4), v.size, v.size * 1.9, -1, 1.5, hdr);
          }
        }
        break;
      }
      case 'crackStar':
        p.star(x, y, 0.25, color, 8, R * 5, v.life, v.size, 7, hdr, rnd());
        p.star(x, y, 0.25, color, 8, R * 3, v.life * 0.8, v.size * 0.8, 7, hdr, rnd());
        break;
      case 'shardSpray':
        for (let i = 0; i < n; i++) {
          const a = rnd() * Math.PI * 2;
          const sp = 5 + rnd() * 3;
          p.emit(x + Math.cos(a) * clear, y + Math.sin(a) * clear, 0.9, Math.cos(a) * sp, Math.sin(a) * sp, 2.5 + rnd() * 1.5, color, v.life * (0.7 + rnd() * 0.4), v.size, v.size * 0.5, 12, 0.8, hdr);
        }
        break;
      case 'doubleRing':
        p.ring(x, y, 0.3, R * 0.95, color, n * 0.6, { out: 0.6, up: 0.4, life: v.life, size: v.size, drag: 3 }, hdr);
        p.ring(x, y, 0.3, R * 0.6, color, n * 0.4, { out: 0.4, up: 0.4, life: v.life * 0.8, size: v.size * 0.8, drag: 3 }, hdr);
        break;
      case 'bubbleField':
        for (let i = 0; i < n; i++) {
          const a = rnd() * Math.PI * 2;
          const r = clear + (R * 0.8 - clear) * Math.sqrt(rnd());
          p.emit(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.1, 0, 0, 0.8 + rnd() * 1.2, color, v.life * (0.6 + rnd() * 0.5), v.size * (0.6 + rnd() * 0.6), v.size * 1.5, -0.8, 1.5, hdr);
        }
        break;
      case 'flameRing':
        p.ring(x, y, 0.15, R * 0.9, color, n, { out: 0.4, up: 2.2, life: v.life, size: v.size, endSize: v.size * 0.2, gravity: -3, drag: 2 }, hdr);
        break;
      case 'rayHalo':
        p.ring(x, y, 0.9, clear, color, n, { out: (R * 1.1) / v.life, up: 0, life: v.life, size: v.size, endSize: v.size * 0.3, drag: 1.5 }, hdr);
        break;
      case 'dropletFountain':
        for (let i = 0; i < n; i++) {
          const a = rnd() * Math.PI * 2;
          const sp = 1.5 + rnd() * 1.8;
          p.emit(x, y, 1.1, Math.cos(a) * sp, Math.sin(a) * sp, 4 + rnd() * 2.5, color, v.life * (0.7 + rnd() * 0.4), v.size, v.size * 0.6, 14, 0.6, hdr);
        }
        break;
      case 'stormSpiral':
        p.ring(x, y, 0.9, R * 0.9, color, n, { out: -(R * 0.9 - clear) / v.life, tangent: R * 1.6, up: 0, life: v.life, size: v.size, endSize: v.size * 0.4, drag: 0.5 }, hdr);
        break;
      case 'runeGlyph':
        this.fx.hexMark(x, y, R * 0.8, color, v.hdr, v.life * 1.2, 'glyph');
        p.ring(x, y, 0.15, Math.max(clear, R * 0.45), color, n, { out: R * 1.2, up: 0, life: v.life, size: v.size, endSize: v.size * 0.3, drag: 4 }, hdr);
        break;
    }
  }

  // ------------------------------------------------------------------ per frame
  update(dt: number, world: World): void {
    this.time += dt;
    this.residue.refill(dt);
    // The body and the tail are painted (boltView.ts); these are the crumbs that fall off, from every shot every other frame,
    // and every fourth past 260 live shots.
    this.frame++;
    const every = world.activeProjectiles >= 260 ? 4 : 2;
    for (const p of world.projectiles) {
      if (!p.active || p.team === TEAM_ENEMY || (p.id + this.frame) % every) continue;
      this.trail(p);
    }
  }

  /** One trail particle for a player projectile, in its element's motion mode. */
  private trail(p: Projectile): void {
    const els = p.packet.elements;
    const primary = els.length ? els[els.length - 1] : null;
    const union = unionOf(primary, els[0]);
    // One crumb in three is of the pair.
    if (union && (p.id + this.frame) % 3 === 0) { this.vestige(union, p.x, p.y, 0.95, 1, p.radius); return; }
    const piece = SPLINTER[primary ?? 'raw'];
    const color = piece === 'smoke' ? MOTES[primary ?? 'raw'].color : primary ? ELEMENTS[primary].color : p.color;
    this.emitTrail(this.spec(primary).trail, p, 0.95, color, piece);
  }

  /** Where a lance ends or a chain strikes: a few pieces of the matter it is made of. */
  touch(x: number, y: number, elements: readonly ElementId[]): void {
    const e = elements.length ? elements[elements.length - 1] : null, union = unionOf(e, elements[0]);
    this.emitSpec(this.spec(e).impact, e, this.color(e, PALETTE.raw.main), x, y, 0.9, 0.35, 6);
    if (union) this.vestige(union, x, y, 0.9, 2, 0.3);
  }

  /** A lash draws its foes to (x, y): a ring that closes there (LOOM_2 §7). */
  drawnTogether(x: number, y: number, element: ElementId | null): void {
    const color = this.color(element, PALETTE.raw.main), reach = 1.5, life = 0.32;
    this.particles.ring(x, y, 0.5, reach, color, Math.max(6, Math.round(14 * this.particles.density)), { out: -(reach * 0.9) / life, tangent: 2, up: 0, life, size: 0.13, endSize: 0.04, drag: 0 }, hdrFor(color, 1.6));
  }

  /** `n` pieces of what two elements leave together, around a point, in the pair's own motion. */
  private vestige(union: Union, x: number, y: number, h: number, n: number, radius: number): void {
    const d = vestigeOf(union), P = this.particles, rnd = Math.random, hdr = d.shape === 'smoke' ? d.hdr : hdrFor(d.color, d.hdr);
    // The same pieces as a blast's, thrown for something the size of a body.
    const k = 0.45, count = Math.max(1, Math.round(n * P.density));
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), from = (d.from[0] + (d.from[1] - d.from[0]) * rnd()) * radius;
      const speed = (d.speed[0] + (d.speed[1] - d.speed[0]) * rnd()) * k, turn = speed * (d.spin ?? 0), size = (d.size[0] + (d.size[1] - d.size[0]) * rnd()) * 0.75;
      P.emit(x + c * from, y + s * from, h, c * speed - s * turn, s * speed + c * turn, (d.up[0] + (d.up[1] - d.up[0]) * rnd()) * k, d.color,
        Math.min(VFX.budget.impact.life, d.life[0] * 0.7), size, size * d.grow, d.gravity * k, d.drag, hdr, SHAPE[d.shape]);
    }
  }

  private emitTrail(t: TrailSpec, p: Projectile, h: number, color: number, piece: keyof typeof SPLINTER_SCALE): void {
    const sp = Math.hypot(p.vx, p.vy) || 1;
    const nx = -p.vy / sp;
    const ny = p.vx / sp;
    const r = p.radius * SPLINTER_SCALE[piece];
    const shape = SHAPE[piece];
    const size = t.size * r;
    const end = t.endSize * r;
    const hdr = piece === 'smoke' ? 1 : hdrFor(color, t.hdr);
    const P = this.particles;
    const rnd = Math.random;
    const a = t.amount;
    switch (t.mode) {
      case 'rise':
        P.emit(p.x + (rnd() - 0.5) * 0.12, p.y + (rnd() - 0.5) * 0.12, h, -p.vx * 0.03, -p.vy * 0.03, a, color, t.life, size, end, t.gravity, t.drag, hdr, shape);
        break;
      case 'streak':
        P.emit(p.x, p.y, h, 0, 0, 0, color, t.life, size, end, 0, 0, hdr, shape);
        break;
      case 'crackle': {
        const off = (rnd() * 2 - 1) * a;
        P.emit(p.x + nx * off, p.y + ny * off, h + (rnd() - 0.5) * a, 0, 0, 0, color, t.life, size, end, 0, 0, hdr, shape);
        break;
      }
      case 'drip':
        P.emit(p.x, p.y, h, nx * (rnd() - 0.5) * a, ny * (rnd() - 0.5) * a, -a * 0.5, color, t.life, size, end, t.gravity, t.drag, hdr, shape);
        break;
      case 'orbit': {
        const ang = this.time * 14 + p.id * 1.7;
        const c = Math.cos(ang) * a;
        P.emit(p.x + nx * c, p.y + ny * c, h + Math.sin(ang) * a, -p.vx * 0.02, -p.vy * 0.02, 0, color, t.life, size, end, 0, t.drag, hdr, shape);
        break;
      }
      case 'sink':
        P.emit(p.x, p.y, h, -p.vx * 0.04, -p.vy * 0.04, -a, color, t.life, size, end, t.gravity, t.drag, hdr, shape);
        break;
      case 'ribbon':
        P.emit(p.x, p.y, h, 0, 0, 0, color, t.life, size, end, 0, 0, hdr, shape);
        break;
      case 'spiralIn': {
        const ang = rnd() * Math.PI * 2;
        const ox = nx * Math.cos(ang) * a;
        const oy = ny * Math.cos(ang) * a;
        const oh = Math.sin(ang) * a;
        P.emit(p.x + ox, p.y + oy, h + oh, -ox / t.life, -oy / t.life, -oh / t.life, color, t.life, size, end, 0, 0, hdr, shape);
        break;
      }
      case 'arc':
        P.emit(p.x, p.y, h, nx * (rnd() - 0.5) * 1.4, ny * (rnd() - 0.5) * 1.4, a, color, t.life, size, end, t.gravity, t.drag, hdr, shape);
        break;
      case 'flutter': {
        const side = Math.sin(this.time * 7 + p.id) * a;
        P.emit(p.x, p.y, h, nx * side, ny * side, 0.3, color, t.life, size, end, t.gravity, t.drag, hdr, shape);
        break;
      }
      default:
        P.emit(p.x, p.y, h, -p.vx * 0.05, -p.vy * 0.05, 0.2, color, t.life, size, end, 0, t.drag, hdr, shape);
    }
  }
}
