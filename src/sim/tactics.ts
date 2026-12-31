import { ENEMY_RULES } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import { canReach } from './motion';
import type { Actor, AIState } from './types';
import type { World } from './world';

/**
 * Where some common enemies stand and when they may strike, seen from the hero (docs/enemy-boss-overhaul/INIMIGOS_COMUNS.md §3):
 * - `pack` (Thornling): one at a time, and the nearest mate answers a blow;
 * - `flank` (Duskstalker): only from behind; watched too long, it goes there through the shadow;
 * - `surround` (Blood Hound): they share out the circle around the hero, and the one behind bites first;
 * - `cover` (Lantern Stag): stands behind another enemy.
 * A stand is an angle around the hero and a distance (`ai.orbit*`), which locomotion walks to; everything is decided in the
 * brain tick, from world time and the actors' order, so the same seed gives the same fight.
 */
const T = ENEMY_RULES.tactics;
const TAU = Math.PI * 2;
/** Radians from one angle to another, -π to π. */
function turn(from: number, to: number): number {
  const d = (to - from) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
}
const around = (world: World, a: Actor): number => Math.atan2(a.y - world.player.y, a.x - world.player.x);
const aimed = (world: World): number => Math.atan2(world.aimPointY - world.player.y, world.aimPointX - world.player.x);
/** How far from where the hero looks this enemy stands (0 straight ahead, π behind). */
const offAim = (world: World, a: Actor): number => Math.abs(turn(aimed(world), around(world, a)));
const near = (world: World, a: Actor): number => Math.hypot(world.player.x - a.x, world.player.y - a.y);
const mateOf = (a: Actor, o: Actor): boolean => o !== a && o.alive && o.def === a.def && o.roomIndex === a.roomIndex && !!o.ai;
const ready = (world: World, a: Actor): boolean => (a.ai!.cooldowns.get(a.def!.attacks[0].id) ?? 0) <= world.time;

/** Takes its stand and says whether it may begin a blow now. */
export function tacticMay(world: World, a: Actor, ai: AIState, reached: boolean): boolean {
  switch (a.def!.tactic) {
    case 'pack': return packMay(world, a, ai);
    case 'flank': return flankMay(world, a, ai, reached);
    case 'surround': return surroundMay(world, a, ai, reached);
    case 'cover': takeCover(world, a, ai); return true;
    default: return true;
  }
}

// ------------------------------------------------------------------ one, then the other
function packMay(world: World, a: Actor, ai: AIState): boolean {
  if (world.time < ai.holdUntil) return false;
  const { actors } = world;
  for (let i = 0; i < actors.length; i++) {
    const o = actors[i];
    if (mateOf(a, o) && (o.ai!.state === 'windup' || (o.ai!.calledUntil > world.time && ai.calledUntil <= world.time))) return false;
  }
  return true;
}

/** A blow of the pack came out: the nearest mate that can answers it; after an answer the pack draws breath. */
export function onPackBlow(world: World, a: Actor, ai: AIState, atk: AttackDef): void {
  const { actors } = world;
  if (ai.answering) {
    for (let i = 0; i < actors.length; i++) if (mateOf(a, actors[i]) || actors[i] === a) actors[i].ai!.holdUntil = world.time + T.pack.breath;
    return;
  }
  let best: Actor | null = null, bestD = atk.maxRange;
  for (let i = 0; i < actors.length; i++) {
    const o = actors[i];
    if (!mateOf(a, o) || o.ai!.state !== 'chase' || !ready(world, o) || !canReach(world.map, o.x, o.y, world.player)) continue;
    const d = near(world, o);
    if (d <= bestD) { bestD = d; best = o; }
  }
  if (!best) return;
  best.ai!.calledUntil = world.time + T.pack.answer;
  best.ai!.brainTimer = Math.min(best.ai!.brainTimer, T.pack.beat);
}

// ------------------------------------------------------------------ never from the front
function flankMay(world: World, a: Actor, ai: AIState, reached: boolean): boolean {
  const F = T.flank;
  ai.orbit = reached;
  ai.orbitAngle = aimed(world) + Math.PI;
  ai.orbitRadius = F.radius;
  if (!reached || !ready(world, a) || near(world, a) > a.def!.attacks[0].maxRange) return false;
  if (offAim(world, a) > (F.behindDeg * Math.PI) / 180) return true;
  if (ai.waitSince < 0) ai.waitSince = world.time;
  const waited = world.time - ai.waitSince;
  if (waited > F.patience) return true;
  if (waited > F.watched && !ai.veiled) {
    ai.veiled = true;
    ai.veil = F.veil;
    world.events.emit('veil', { actorId: a.id, x: a.x, y: a.y, on: true });
  }
  return false;
}

/** The shadow lifts by itself, as it strikes, or because it was hit (then it is dazed). */
export function liftVeil(world: World, a: Actor, ai: AIState): void {
  if (ai.veil <= 0) return;
  ai.veil = 0;
  world.events.emit('veil', { actorId: a.id, x: a.x, y: a.y, on: false });
}

export function revealed(world: World, a: Actor): void {
  const ai = a.ai!;
  liftVeil(world, a, ai);
  ai.waitSince = -1;
  if (ai.state !== 'chase') return;
  ai.state = 'stagger';
  ai.timer = T.flank.daze;
  world.events.emit('stagger', { actorId: a.id, x: a.x, y: a.y });
}

// ------------------------------------------------------------------ they surround
function surroundMay(world: World, a: Actor, ai: AIState, reached: boolean): boolean {
  const { actors } = world;
  let first: Actor | null = null, n = 0;
  for (let i = 0; i < actors.length; i++) {
    const o = actors[i];
    if (o !== a && !mateOf(a, o)) continue;
    first ??= o;
    n++;
  }
  ai.orbit = reached && n > 1;
  if (!ai.orbit) return true;
  // The oldest keeps its side; the others take the next ones in the order they already stand in, so none crosses another.
  const base = around(world, first!), mine = (turn(base, around(world, a)) + TAU) % TAU;
  let rank = a === first ? 0 : 1, behind = true;
  const off = offAim(world, a), reach = a.def!.attacks[0].maxRange;
  for (let i = 0; i < actors.length; i++) {
    const o = actors[i];
    if (!mateOf(a, o)) continue;
    if (a !== first && o !== first) {
      const other = (turn(base, around(world, o)) + TAU) % TAU;
      if (other < mine || (other === mine && o.id < a.id)) rank++;
    }
    if (o.ai!.state === 'chase' && ready(world, o) && near(world, o) <= reach && offAim(world, o) > off) behind = false;
  }
  ai.orbitAngle = base + (rank * TAU) / n;
  ai.orbitRadius = T.surround.radius;
  if (!ready(world, a) || behind) return true;
  if (ai.waitSince < 0) ai.waitSince = world.time;
  return world.time - ai.waitSince > T.surround.patience;
}

// ------------------------------------------------------------------ behind the others
function takeCover(world: World, a: Actor, ai: AIState): void {
  const p = world.player, { actors } = world, C = T.cover;
  let bestD = Infinity;
  ai.orbit = false;
  for (let i = 0; i < actors.length; i++) {
    const o = actors[i];
    if (o === a || !o.alive || !o.def || o.team !== a.team || o.roomIndex !== a.roomIndex || o.def.archetype === 'support' || o.ai?.state === 'spawning') continue;
    const ox = o.x - p.x, oy = o.y - p.y, d = Math.hypot(ox, oy);
    if (d < C.least || d > C.most) continue;
    const r = Math.max(C.radius, d + C.behind), gx = p.x + (ox / d) * r, gy = p.y + (oy / d) * r;
    if (world.map.solidAt(gx, gy)) continue;
    const far = Math.hypot(gx - a.x, gy - a.y);
    if (far >= bestD) continue;
    bestD = far;
    ai.orbit = true;
    ai.orbitAngle = Math.atan2(oy, ox);
    ai.orbitRadius = r;
  }
}

/** Any blow of theirs begins: whatever it waited for is over. */
export function onTacticWindup(world: World, a: Actor, ai: AIState): void {
  ai.answering = ai.calledUntil > world.time;
  ai.calledUntil = -1;
  ai.waitSince = -1;
  ai.veiled = false;
  liftVeil(world, a, ai);
}

/**
 * The step toward its stand, written into `out`: along the circle and in or out at once, never straight through the hero.
 * False when it has none or is too far away for it (then it comes nearer like any other).
 */
export function standStep(ai: AIState, dx: number, dy: number, d: number, out: { x: number; y: number }): boolean {
  if (!ai.orbit || d > ai.orbitRadius + T.near) return false;
  const ux = -dx / d, uy = -dy / d;
  const along = Math.max(-1, Math.min(1, turn(Math.atan2(uy, ux), ai.orbitAngle) * d * 0.9));
  const away = Math.max(-1, Math.min(1, (ai.orbitRadius - d) * 0.9));
  out.x = ux * away - uy * along;
  out.y = uy * away + ux * along;
  return true;
}
