import { hdrFor } from '../data/artDirection';
import { MOTES, SPLINTER, SPLINTER_SCALE } from '../data/boltVfx';
import { ELEMENTS, type ElementId } from '../data/elements';
import { PALETTE } from '../data/harmony';
import { GATHERING } from '../data/spellVfx';
import type { CompiledCast } from '../magic/compiler';
import { leadOf } from '../sim/deliveries';
import { castAffordability } from '../sim/traits';
import type { World } from '../sim/world';
import { SHAPE, type ParticleSystem } from './particles';

/** The spell the held button will cast as soon as the Loom has rewound. */
export interface NextCast {
  cast: CompiledCast;
  element: ElementId | null;
  /** 0 as the rewind starts, 1 as the spell leaves. */
  ready: number;
  /** Seconds until then. */
  left: number;
}

const next: NextCast = { cast: null as unknown as CompiledCast, element: null, ready: 0, left: 0 };

/** What is being prepared, or null: nothing held, nothing to wait for, or nothing to pay it with. Reads only. The result is reused. */
export function nextCast(w: World): NextCast | null {
  const ps = w.ps;
  if (!w.castHeld || w.hub || !w.player.alive || ps.recharge <= 0) return null;
  const { casts } = w.run.compiled;
  const i = ps.castIndex < casts.length ? ps.castIndex : 0;
  const cast = casts[i];
  if (!cast || castAffordability(w, casts, i) === 'no') return null;
  next.cast = cast;
  next.element = cast.nodes.length ? leadOf(cast.nodes[0].elements) : null;
  next.left = Math.max(ps.recharge, ps.castCooldown);
  next.ready = 1 - Math.min(1, next.left / Math.max(0.01, ps.rechargeTotal));
  return next;
}

/**
 * This frame's threads to the hand at (x, y), as many on Low as on Ultra: they are few, and they tell something. `owed` is the fraction of a thread left from the frame before; returns the
 * new one. Each arrives before the spell leaves, so none hangs in the air behind it.
 */
export function emitGathering(P: ParticleSystem, at: { x: number; y: number; element: ElementId | null; ready: number; left: number }, dt: number, owed: number): number {
  const G = GATHERING;
  owed += (G.rate[0] + (G.rate[1] - G.rate[0]) * at.ready) * dt;
  const shape = SPLINTER[at.element ?? 'raw'], k = SPLINTER_SCALE[shape], smoke = shape === 'smoke';
  const color = smoke ? MOTES[at.element ?? 'raw'].color : at.element ? ELEMENTS[at.element].color : PALETTE.raw.main;
  const hdr = smoke ? 1 : hdrFor(color, G.hdr);
  for (; owed >= 1; owed--) {
    const life = Math.min(G.life, at.left);
    if (life < G.shortest) continue;
    const a = Math.random() * Math.PI * 2, tilt = (Math.random() - 0.35) * 1.6, d = G.from[0] + (G.from[1] - G.from[0]) * Math.random();
    const ox = Math.cos(a) * Math.cos(tilt) * d, oy = Math.sin(a) * Math.cos(tilt) * d, oh = Math.sin(tilt) * d;
    P.emit(at.x + ox, at.y + oy, G.height + oh, -ox / life, -oy / life, -oh / life, color, life, G.size * k, G.endSize * k, 0, 0, hdr, SHAPE[shape]);
  }
  // A thread fades on its way: what stays to be seen is the knot in the hand, one layer a frame, larger as it gets ready.
  // Each layer barely stirs, its own way: a needle lies along its motion, and a bundle of them must point everywhere.
  // Round pieces pile up into one lamp: theirs is dimmed.
  const size = (G.knot[0] + (G.knot[1] - G.knot[0]) * at.ready) * (shape === 'needle' ? k : 1), a = Math.random() * Math.PI * 2, r = Math.random() - 0.5;
  P.emit(at.x, at.y, G.height, Math.cos(a) * 0.4, Math.sin(a) * 0.4, r * 0.8, color, G.knotLife, size, size * 0.7, 0, 0, shape === 'dot' ? 0.6 : hdr, SHAPE[shape]);
  return owed;
}
