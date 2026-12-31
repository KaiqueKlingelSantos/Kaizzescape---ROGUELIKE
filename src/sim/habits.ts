import { applyDamage } from '../combat/damage';
import { length } from '../core/math';
import { BOSS_RULES } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import { getGear, type WeaponClass } from '../data/gear';
import type { Blow } from '../data/movesets';
import { hostilePacket } from './arena';
import { dashReach } from './bossRules';
import { spawnEnemyProjectiles } from './enemyAI';
import { canReach, touchesStrip } from './motion';
import { hitPropsArc, hitPropsCircle, hitPropsSegment } from './props';
import type { Actor, AIState, EchoHand, EchoSpot, EchoState } from './types';
import type { World } from './world';

/**
 * Your Echo only does what the player has done (docs/enemy-boss-overhaul/SEU_ECO.md): it strikes with the weapon they carry
 * (`weapon`), runs the way they came (`steps`), raises a shade of them wherever they threw from (`hands`), and in its last
 * phase stands as far off as they like to. It takes shapes and habits, never strength: every number is its own.
 */
const E = BOSS_RULES.echo;
/** The way walked is noted every so many ticks. */
const EVERY = 3;
const SAMPLES = Math.ceil((E.steps.seconds * 60) / EVERY);
/** A step longer than this (m) was no step: the player was put somewhere else. */
const LEAP = 2.5;
/** How far a corner may be from the straight way and still not count as one (m). */
const STRAIGHT = 0.25;

const FORESEEN = { x: 0, y: 0 };
/** Turning faster than this (rad/s) is doubling back, not a curve. */
const F_SHARP = 4;

export function noHabits(): Pick<EchoState, 'trail' | 'trailHead' | 'trailCount' | 'spots' | 'seenAct' | 'keep' | 'goX' | 'goY' | 'turn' | 'steps' | 'lunge' | 'hands'> {
  return { trail: new Float32Array(SAMPLES * 2), trailHead: 0, trailCount: 0, spots: [], seenAct: 0, keep: 7, goX: 0, goY: 0, turn: 0, steps: null, lunge: null, hands: [] };
}

// ------------------------------------------------------------------ watching
/** Notes where the player walks and throws from, and how far off they stay. */
export function watchPlayer(world: World, a: Actor, st: EchoState, dt: number): void {
  const { player: p, ps } = world;
  if (!p.alive) return;
  // A dash is no way of walking: it counts at walking pace.
  const v = length(p.vx, p.vy), pace = v > world.stats.moveSpeed ? world.stats.moveSpeed / v : 1, k = Math.min(1, dt / E.foresee.over);
  const was = length(st.goX, st.goY), wasX = st.goX, wasY = st.goY;
  st.goX += (p.vx * pace - st.goX) * k;
  st.goY += (p.vy * pace - st.goY) * k;
  // Turned a little: a curve. Turned about, or hardly moving: none.
  const now = length(st.goX, st.goY), bend = was > 1 && now > 1 ? Math.asin(Math.max(-1, Math.min(1, (wasX * st.goY - wasY * st.goX) / (was * now)))) / dt : 0;
  st.turn += ((Math.abs(bend) < F_SHARP ? Math.max(-E.foresee.bend, Math.min(E.foresee.bend, bend)) : 0) - st.turn) * k;
  if (world.tick % EVERY === 0) {
    const last = (st.trailHead + SAMPLES - 1) % SAMPLES;
    if (st.trailCount && Math.abs(p.x - st.trail[last * 2]) + Math.abs(p.y - st.trail[last * 2 + 1]) > LEAP) st.trailCount = 0;
    st.trail[st.trailHead * 2] = p.x;
    st.trail[st.trailHead * 2 + 1] = p.y;
    st.trailHead = (st.trailHead + 1) % SAMPLES;
    st.trailCount = Math.min(SAMPLES, st.trailCount + 1);
  }
  if (ps.actSerial !== st.seenAct) {
    st.seenAct = ps.actSerial;
    const s: EchoSpot = st.spots.length < 12 ? { x: 0, y: 0, at: 0, element: null } : st.spots.shift()!;
    s.x = p.x;
    s.y = p.y;
    s.at = world.time;
    s.element = ps.actElement;
    st.spots.push(s);
  }
  // Its own runs do not count: only where the player puts themself.
  if (a.ai!.state === 'chase' || a.ai!.state === 'recover') st.keep += ((length(p.x - a.x, p.y - a.y) - st.keep) * dt) / E.keep.over;
}

/** Writes into `out` where the player will be `time` s from now if they go on as they have, as far as this phase has learnt it and the ground allows. */
export function foresee(world: World, a: Actor, time: number, out: { x: number; y: number }): void {
  const st = a.rule!.echo!, p = world.player, F = E.foresee, speed = length(st.goX, st.goY);
  const far = Math.min(F.most, speed * time * F.share[Math.min(F.share.length, a.phase) - 1]);
  out.x = p.x;
  out.y = p.y;
  if (far < 0.2) return;
  // The averaged way lags behind a curve: what they do now is where it has got to.
  let angle = length(p.vx, p.vy) > 1 ? Math.atan2(p.vy, p.vx) : Math.atan2(st.goY, st.goX);
  for (let d = 0.25; d <= far; d += 0.25) {
    angle += (st.turn * 0.25) / speed;
    const cx = Math.cos(angle), cy = Math.sin(angle), x = out.x + cx * 0.25, y = out.y + cy * 0.25;
    if (!world.map.isWalkableTile(world.map.get(Math.floor(x + cx * p.radius), Math.floor(y + cy * p.radius)))) return;
    out.x = x;
    out.y = y;
  }
}

/** Phase 3: the nearest and farthest it stands from the player (its data before). */
export function keptRange(a: Actor, band: readonly [number, number]): readonly [number, number] {
  const st = a.rule?.echo;
  if (!st || a.phase < 3) return band;
  const mid = Math.min(E.keep.range[1], Math.max(E.keep.range[0], st.keep));
  return [mid - E.keep.slack, mid + E.keep.slack];
}

// ------------------------------------------------------------------ the weapon
const weaponOf = (world: World): WeaponClass | null => {
  const def = world.run.worn.weapon?.def;
  return def ? getGear(def).weapon ?? null : null;
};

/** What the player's own weapon covers in one blow: its first that is no shot, or bare hands. */
export function echoWeapon(world: World): Pick<Blow, 'shape' | 'reach' | 'arcDeg' | 'width' | 'ahead'> {
  const { moves, strike } = world.run;
  if (moves) for (const b of [...moves.combo, moves.heavy]) if (b.shape !== 'shot' && b.shape !== 'read') return b;
  return { shape: 'arc', reach: strike.reach, arcDeg: strike.arcDeg, width: 0, ahead: 0 };
}

/** How far it has to come in before the weapon reaches: 0 when it already does or needs not, -1 without ground to do it on. */
function comeIn(world: World, a: Actor, x: number, y: number): number {
  const b = echoWeapon(world), d = length(x - a.x, y - a.y);
  if (b.shape === 'circle' || d <= b.reach) return 0;
  const far = d - b.reach * E.weapon.near;
  return dashReach(world, a, (x - a.x) / d, (y - a.y) / d, far) < far - 0.15 ? -1 : far;
}

/** It shows the ground the weapon will cover, from where it will stand, and goes there. */
export function beginWeapon(world: World, a: Actor, ai: AIState): void {
  const b = echoWeapon(world), circle = b.shape === 'circle', far = Math.max(0, comeIn(world, a, ai.aimX, ai.aimY));
  const x = a.x + ai.dirX * far, y = a.y + ai.dirY * far;
  a.rule!.echo!.lunge = far > 0 ? { x, y } : null;
  ai.timer += far / E.weapon.speed;
  const duration = ai.timer;
  if (far > 0) world.events.emit('echo', { actorId: a.id, kind: 'dash', x: a.x, y: a.y, dirX: ai.dirX, dirY: ai.dirY, phase: a.phase, delivery: null, element: null });
  world.events.emit('telegraph', {
    id: ai.telegraphId, kind: b.shape === 'arc' ? 'cone' : b.shape === 'line' ? 'line' : 'circle', x: circle ? ai.aimX : x, y: circle ? ai.aimY : y,
    radius: b.reach, angle: a.facing, arcDeg: b.arcDeg, width: b.width * 2, duration, actorId: 0, sheltered: !circle,
  });
}

export function landWeapon(world: World, a: Actor, ai: AIState, atk: AttackDef): void {
  const b = echoWeapon(world), p = world.player, angle = a.facing, circle = b.shape === 'circle', x = circle ? ai.aimX : a.x, y = circle ? ai.aimY : a.y;
  const dx = p.x - x, dy = p.y - y, d = length(dx, dy), half = (b.arcDeg * Math.PI) / 360;
  let hit = d <= b.reach + p.radius;
  if (b.shape === 'arc') {
    let off = Math.abs(Math.atan2(dy, dx) - angle) % (Math.PI * 2);
    if (off > Math.PI) off = Math.PI * 2 - off;
    hit &&= off <= half + 0.15;
    hitPropsArc(world, x, y, b.reach, angle, half, atk.damage);
  } else if (b.shape === 'line') {
    hit = touchesStrip(p.x, p.y, p.radius, x, y, angle, b.reach, b.width * 2);
    hitPropsSegment(world, x, y, x + Math.cos(angle) * b.reach, y + Math.sin(angle) * b.reach, b.width, atk.damage, []);
  } else hitPropsCircle(world, x, y, b.reach, atk.damage, [], x, y);
  world.events.emit('echoBlow', { actorId: a.id, weapon: weaponOf(world), shape: b.shape, x, y, angle, reach: b.reach, arcDeg: b.arcDeg, width: b.width });
  if (hit && p.alive && (circle || canReach(world.map, a.x, a.y, p))) applyDamage(world, p, hostilePacket(a, atk));
}

// ------------------------------------------------------------------ the steps
/** Leaves out of `pts` (x, y) every point that lies on the way between its neighbours. */
function corners(pts: number[], from: number, to: number, out: number[]): void {
  const ax = pts[from * 2], ay = pts[from * 2 + 1], bx = pts[to * 2] - ax, by = pts[to * 2 + 1] - ay, len = length(bx, by);
  let far = 0, at = -1;
  for (let i = from + 1; i < to; i++) {
    const px = pts[i * 2] - ax, py = pts[i * 2 + 1] - ay, t = len > 1e-6 ? Math.min(len, Math.max(0, (px * bx + py * by) / len)) : 0;
    const d = len > 1e-6 ? length(px - (bx / len) * t, py - (by / len) * t) : length(px, py);
    if (d > far) { far = d; at = i; }
  }
  if (far > STRAIGHT) {
    corners(pts, from, at, out);
    corners(pts, at, to, out);
  } else out.push(pts[to * 2], pts[to * 2 + 1]);
}

/** The way the player came: its corners and the metres walked at each. Null when there is hardly any, or it begins beside them. */
function wayOf(world: World, st: EchoState): { path: number[]; at: number[] } | null {
  if (st.trailCount < 2) return null;
  const pts: number[] = [], p = world.player;
  for (let k = 0; k < st.trailCount; k++) {
    const i = (st.trailHead - st.trailCount + k + SAMPLES) % SAMPLES;
    pts.push(st.trail[i * 2], st.trail[i * 2 + 1]);
  }
  if (length(pts[0] - p.x, pts[1] - p.y) < E.steps.clear) return null;
  const path = [pts[0], pts[1]], at = [0];
  corners(pts, 0, st.trailCount - 1, path);
  for (let i = 2; i < path.length; i += 2) at.push(at[at.length - 1] + length(path[i] - path[i - 2], path[i + 1] - path[i - 1]));
  return at[at.length - 1] >= E.steps.least ? { path, at } : null;
}

/** Warns of the whole way, each stretch for as long as it takes the Echo to have run it. Returns the warnings after the first. */
export function beginSteps(world: World, a: Actor, ai: AIState): number {
  const st = a.rule!.echo!, way = wayOf(world, st)!;
  st.steps = { ...way, fromX: a.x, fromY: a.y, run: -1 };
  const { path, at } = way;
  for (let i = 1; i < at.length; i++) {
    const x = path[i * 2 - 2], y = path[i * 2 - 1];
    world.events.emit('telegraph', {
      id: i === 1 ? ai.telegraphId : world.nextId(), kind: 'line', x, y, radius: at[i] - at[i - 1], angle: Math.atan2(path[i * 2 + 1] - y, path[i * 2] - x),
      arcDeg: 0, width: a.radius * 2, duration: ai.timer + at[i] / E.steps.speed, actorId: 0,
    });
  }
  world.events.emit('steps', { actorId: a.id, state: 'gone', x: a.x, y: a.y, path, seconds: ai.timer });
  return at.length - 2;
}

/** Seconds the way takes to run. */
export const stepsTime = (a: Actor): number => {
  const at = a.rule!.echo!.steps!.at;
  return at[at.length - 1] / E.steps.speed;
};

function stand(a: Actor, st: EchoState, run: number): void {
  const { path, at } = st.steps!;
  let i = 1;
  while (i < at.length - 1 && at[i] < run) i++;
  const k = Math.min(1, Math.max(0, (run - at[i - 1]) / Math.max(1e-6, at[i] - at[i - 1]))), x = path[i * 2 - 2], y = path[i * 2 - 1];
  a.x = x + (path[i * 2] - x) * k;
  a.y = y + (path[i * 2 + 1] - y) * k;
  a.vx = a.vy = 0;
  a.facing = Math.atan2(path[i * 2 + 1] - y, path[i * 2] - x);
}

export function runSteps(world: World, a: Actor, ai: AIState, atk: AttackDef, dt: number): void {
  const st = a.rule!.echo!, s = st.steps, p = world.player;
  if (!s) return;
  s.run += E.steps.speed * dt;
  stand(a, st, s.run);
  if (!ai.hitDone && p.alive && length(p.x - a.x, p.y - a.y) <= a.radius + p.radius) {
    ai.hitDone = true;
    applyDamage(world, p, hostilePacket(a, atk));
  }
}

/** The run is over or was stopped: the Echo stands on the last firm ground of the way. */
function leaveSteps(world: World, a: Actor, st: EchoState, done: boolean): void {
  const s = st.steps!, free = (): boolean => world.map.circleFree(a.x, a.y, a.radius, world.map.walkablePredicate);
  if (s.run >= 0) {
    for (let run = s.run; run > 0 && !free(); run -= 0.2) stand(a, st, run);
    if (!free()) { a.x = s.fromX; a.y = s.fromY; }
  }
  st.steps = null;
  world.events.emit('steps', { actorId: a.id, state: done ? 'end' : 'stopped', x: a.x, y: a.y, path: s.path, seconds: 0 });
}

// ------------------------------------------------------------------ the hands
/** The places it can raise a shade at now, the oldest first. */
function placesOf(world: World, a: Actor, st: EchoState): EchoSpot[] {
  const H = E.hands, p = world.player, out: EchoSpot[] = [], { map } = world;
  for (let i = st.spots.length - 1; i >= 0 && out.length < H.max; i--) {
    const s = st.spots[i], d = length(s.x - p.x, s.y - p.y);
    if (world.time - s.at > H.memory) break;
    if (d < H.clear || d > H.far || map.roomOf[Math.floor(s.y) * map.width + Math.floor(s.x)] !== a.roomIndex) continue;
    if (out.every((o) => length(o.x - s.x, o.y - s.y) >= H.apart)) out.unshift(s);
  }
  return out;
}

export function raiseHands(world: World, a: Actor, ai: AIState): void {
  const st = a.rule!.echo!, places = placesOf(world, a, st), [least, most] = E.hands.beat, p = world.player;
  let at = world.time + ai.timer;
  st.hands = places.map((s, i): EchoHand => {
    if (i > 0) at += Math.min(most, Math.max(least, s.at - places[i - 1].at));
    return { x: s.x, y: s.y, element: s.element, fireAt: at, angle: Math.atan2(p.y - s.y, p.x - s.x), id: 0, up: true };
  });
  world.events.emit('telegraph', { id: ai.telegraphId, kind: 'ring', x: a.x, y: a.y, radius: a.radius + 0.8, angle: 0, arcDeg: 0, width: 0, duration: ai.timer, actorId: a.id });
  st.hands.forEach((h, i) => tell(world, a, h, i, 'raised', h.fireAt - world.time));
}

function tell(world: World, a: Actor, h: EchoHand, index: number, state: 'raised' | 'aims' | 'shot' | 'broken' | 'gone', seconds = 0): void {
  world.events.emit('hands', { actorId: a.id, state, index, x: h.x, y: h.y, angle: h.angle, element: h.element, seconds });
}

/** Seconds from the first throw to a little after the last. */
export function handsTime(world: World, a: Actor): number {
  const { hands } = a.rule!.echo!;
  return Math.max(0.15, (hands.length ? hands[hands.length - 1].fireAt : world.time) - world.time + 0.1);
}

function updateHands(world: World, a: Actor, st: EchoState, atk: AttackDef): void {
  const p = world.player, H = E.hands;
  for (let i = 0; i < st.hands.length; i++) {
    const h = st.hands[i], left = h.fireAt - world.time;
    if (!h.up) continue;
    if (p.alive && length(p.x - h.x, p.y - h.y) < H.touch) {
      h.up = false;
      if (h.id) world.events.emit('telegraphCancel', { id: h.id });
      tell(world, a, h, i, 'broken');
    } else if (left <= 0) {
      h.up = false;
      st.element = h.element;
      spawnEnemyProjectiles(world, a, atk, h.angle, atk.projectile!.spreadDeg, atk.projectile!.count, h.x, h.y);
      tell(world, a, h, i, 'shot');
    } else if (!h.id && left <= H.aim) {
      h.id = world.nextId();
      foresee(world, a, left + length(p.x - h.x, p.y - h.y) / atk.projectile!.speed, FORESEEN);
      h.angle = Math.atan2(FORESEEN.y - h.y, FORESEEN.x - h.x);
      world.events.emit('telegraph', { id: h.id, kind: 'line', x: h.x, y: h.y, radius: H.lineLength, angle: h.angle, arcDeg: 0, width: H.lineWidth, duration: left, actorId: 0 });
      tell(world, a, h, i, 'aims', left);
    }
  }
}

function dropHands(world: World, a: Actor, st: EchoState): void {
  st.hands.forEach((h, i) => {
    if (!h.up) return;
    if (h.id) world.events.emit('telegraphCancel', { id: h.id });
    tell(world, a, h, i, 'gone');
  });
  st.hands.length = 0;
}

// ------------------------------------------------------------------ every tick
/** True when one of the player's habits is there to be repeated. */
export function habitReady(world: World, a: Actor, atk: AttackDef, d: number): boolean {
  const st = a.rule?.echo;
  switch (atk.kind) {
    case 'weapon': {
      const b = echoWeapon(world);
      return b.shape === 'circle' ? d <= b.ahead : comeIn(world, a, world.player.x, world.player.y) >= 0;
    }
    case 'steps': return !!st && wayOf(world, st) !== null;
    case 'hands': return !!st && placesOf(world, a, st).length >= E.hands.least;
    default: return true;
  }
}

/** Returns true on the tick a run over the player's steps ends. */
export function updateHabits(world: World, a: Actor, st: EchoState, dt: number): boolean {
  const ai = a.ai!, kind = ai.attack?.kind, busy = ai.state === 'windup' || ai.state === 'active';
  if (st.hands.length) {
    if (busy && kind === 'hands') updateHands(world, a, st, ai.attack!);
    else dropHands(world, a, st);
  }
  if (st.lunge) {
    const { x, y } = st.lunge, d = length(x - a.x, y - a.y), go = E.weapon.speed * dt;
    if (!busy || kind !== 'weapon') st.lunge = null;
    else if (d <= go) { a.x = x; a.y = y; st.lunge = null; }
    else { a.x += ((x - a.x) / d) * go; a.y += ((y - a.y) / d) * go; }
    a.vx = a.vy = 0;
  }
  if (!st.steps) return false;
  if (busy && kind === 'steps') {
    if (st.steps.run < 0 && ai.timer <= E.steps.rise) {
      st.steps.run = 0;
      stand(a, st, 0);
      world.events.emit('steps', { actorId: a.id, state: 'rise', x: a.x, y: a.y, path: st.steps.path, seconds: ai.timer });
    }
    return false;
  }
  const done = ai.state === 'recover' && kind === 'steps';
  leaveSteps(world, a, st, done);
  return done;
}

/** The Echo has fallen: nothing of the player's stays up. */
export function forgetHabits(world: World, a: Actor): void {
  const st = a.rule?.echo;
  if (!st) return;
  dropHands(world, a, st);
  if (st.steps) leaveSteps(world, a, st, false);
}
