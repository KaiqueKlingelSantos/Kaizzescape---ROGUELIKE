import { applyDamage, speedFactor } from '../combat/damage';
import { length } from '../core/math';
import { BOSS_RULES } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import { hostilePacket } from './arena';
import { bossRoom, isMantle } from './bossRules';
import { moveActor, rayFreeDistance, touchesStrip } from './motion';
import { TEAM_ENEMY, type Actor, type AIState, type OrderWord } from './types';
import type { SimInput, World } from './world';

/**
 * The Hollow Sovereign's court (docs/enemy-boss-overhaul/SOBERANO.md): nobody is in there, so nothing strikes. The Crown sits
 * and says one word and the room carries it out (`order`); the empty robe tries on whoever it meets (`fitting`); a hand of
 * cable comes down from the throne (`grasp`); and the reel gives back what it swallowed.
 */
const S = BOSS_RULES.sovereign, O = S.order, F = S.fitting, H = S.hand;

const isCourt = (a: Actor): boolean => a.def?.boss?.rules === 'sovereign';
const doing = (a: Actor, kind: AttackDef['kind']): boolean => a.ai?.attack?.kind === kind && (a.ai.state === 'windup' || a.ai.state === 'active');

function crownOf(world: World): Actor | null {
  for (const a of world.actors) if (a.alive && isCourt(a) && !isMantle(a)) return a;
  return null;
}

/** One voice at a time: the robe kneels while there is an order, the Crown is silent while the robe has somebody in it. */
export function courtMay(world: World, a: Actor): boolean {
  if (!isCourt(a)) return true;
  return isMantle(a) ? !world.heart.order : world.heart.worn <= 0;
}

/** True when a choice of the Crown's makes sense now: no order while the robe is at its own work. */
export function courtReady(world: World, a: Actor, atk: AttackDef): boolean {
  if (atk.kind !== 'order') return true;
  for (const m of world.actors) if (m.alive && isMantle(m) && (m.ai?.state === 'windup' || m.ai?.state === 'active')) return false;
  return !!bossRoom(world, a);
}

// ------------------------------------------------------------------ the order
interface Place { x: number; y: number; radius: number; within: readonly [number, number, number, number] }

/** Where `word` tells the player to be (or, for "Out", not to be), inside the part of the room that will still be open. */
function placeOf(world: World, a: Actor, word: OrderWord): Place {
  const room = bossRoom(world, a)!, p = world.player, inset = a.phase >= 3 ? Math.min(S.close.max, world.heart.closes + 1) : 0;
  const x0 = room.x + inset, y0 = room.y + inset, x1 = room.x + room.w - inset, y1 = room.y + room.h - inset, cx = room.cx + 0.5, cy = room.cy + 0.5;
  const within = [x0, y0, x1, y1] as const;
  if (word === 'come') return { x: cx, y: cy, radius: O.come, within };
  if (word === 'go') return { x: cx, y: cy, radius: Math.min(O.go, Math.min(cx - x0, x1 - cx, cy - y0, y1 - cy) - O.edge), within };
  const hold = (v: number, lo: number, hi: number): number => (hi - lo < 2 * O.stay ? (lo + hi) / 2 : Math.min(hi - O.stay, Math.max(lo + O.stay, v)));
  return { x: hold(p.x, x0, x1), y: hold(p.y, y0, y1), radius: O.stay, within };
}

/** Seconds somebody walking, never dashing, needs to obey. */
function timeFor(world: World, word: OrderWord, at: Place): number {
  const p = world.player, d = length(p.x - at.x, p.y - at.y), off = word === 'go' ? at.radius - d : d - at.radius;
  return O.react + Math.max(0, off + O.spare) / Math.max(1, world.stats.moveSpeed * speedFactor(p) * O.pace);
}

/** What it says next: never the same word twice running, never one there is no time for or nobody would notice. */
function chooseWord(world: World, a: Actor): OrderWord {
  const h = world.heart, words: OrderWord[] = [];
  if (h.nextWord) { const w = h.nextWord; h.nextWord = null; return w; }
  const room = bossRoom(world, a)!, far = length(world.player.x - room.cx - 0.5, world.player.y - room.cy - 0.5);
  for (const w of ['stay', 'come', 'go'] as const) {
    if (w === h.lastWord || (w === 'come' && (a.phase < 2 || far < O.come + 2))) continue;
    const at = placeOf(world, a, w);
    if ((w === 'go' && far > at.radius + 2.5) || timeFor(world, w, at) > O.longest) continue;
    words.push(w);
  }
  return words.length ? words[world.rngAi.int(0, words.length)] : h.lastWord === 'stay' ? 'go' : 'stay';
}

/** The Crown goes to its seat and says the word: the ground outside the place (inside it, for "Out") is warned. */
export function beginOrder(world: World, a: Actor, ai: AIState): void {
  const h = world.heart, word = chooseWord(world, a), at = placeOf(world, a, word);
  ai.timer = Math.max(ai.timer, ai.attack!.telegraph, Math.min(O.longest, timeFor(world, word, at)));
  h.lastWord = word;
  h.order = { word, ...at };
  world.events.emit('telegraph', {
    id: ai.telegraphId, kind: word === 'go' ? 'circle' : 'beyond', x: at.x, y: at.y, radius: at.radius, angle: 0, arcDeg: 0, width: 0, duration: ai.timer, actorId: 0, wide: true, within: at.within,
  });
  world.events.emit('order', { actorId: a.id, state: 'given', word, x: at.x, y: at.y, radius: at.radius, within: at.within, seconds: ai.timer });
}

/** The room carries it out. */
export function landOrder(world: World, a: Actor, atk: AttackDef): void {
  const h = world.heart, o = h.order, p = world.player;
  if (!o) return;
  const inside = length(p.x - o.x, p.y - o.y) <= o.radius;
  if (p.alive && inside === (o.word === 'go')) applyDamage(world, p, { ...hostilePacket(a, atk), sourceX: p.x, sourceY: p.y, knockback: 0 });
  h.order = null;
  world.events.emit('order', { actorId: a.id, state: 'carried', word: o.word, x: o.x, y: o.y, radius: o.radius, within: o.within, seconds: 0 });
  world.events.emit('shake', { trauma: 0.32 });
}

// ------------------------------------------------------------------ the hand
/** A hand of cable, wrist toward the throne: a palm where the player stood and five fingers past it. Returns the warnings after the first. */
export function beginGrasp(world: World, a: Actor, ai: AIState): number {
  const h = world.heart, p = world.player, fromX = h.ownerId ? h.x : a.x, fromY = h.ownerId ? h.y : a.y;
  const angle = length(p.x - fromX, p.y - fromY) > 0.4 ? Math.atan2(p.y - fromY, p.x - fromX) : a.facing;
  h.hand = { x: p.x, y: p.y, angle };
  const base = { arcDeg: 0, duration: ai.timer, actorId: 0 };
  world.events.emit('telegraph', { ...base, id: ai.telegraphId, kind: 'circle', x: p.x, y: p.y, radius: H.palm, angle, width: 0 });
  for (const f of H.fingers) {
    const t = angle + (f * Math.PI) / 180;
    world.events.emit('telegraph', { ...base, id: world.nextId(), kind: 'line', x: p.x + Math.cos(t) * H.palm, y: p.y + Math.sin(t) * H.palm, radius: H.length, angle: t, width: H.width });
  }
  world.events.emit('grasp', { actorId: a.id, state: 'comes', x: p.x, y: p.y, angle, fromX, fromY, seconds: ai.timer });
  return H.fingers.length;
}

export function landGrasp(world: World, a: Actor, atk: AttackDef): void {
  const h = world.heart, hand = h.hand, p = world.player;
  if (!hand) return;
  let hit = length(p.x - hand.x, p.y - hand.y) <= H.palm + p.radius;
  for (let i = 0; i < H.fingers.length && !hit; i++) {
    const t = hand.angle + (H.fingers[i] * Math.PI) / 180;
    hit = touchesStrip(p.x, p.y, p.radius, hand.x + Math.cos(t) * H.palm, hand.y + Math.sin(t) * H.palm, t, H.length, H.width);
  }
  if (p.alive && hit) applyDamage(world, p, { ...hostilePacket(a, atk), sourceX: hand.x, sourceY: hand.y });
  h.hand = null;
  world.events.emit('grasp', { actorId: a.id, state: 'closes', x: hand.x, y: hand.y, angle: hand.angle, fromX: h.x, fromY: h.y, seconds: 0 });
  world.events.emit('shake', { trauma: 0.4 });
}

// ------------------------------------------------------------------ the fitting
/** One tick of the robe's run; true once it is over. It closes on the player it meets, unless they are dashing. */
export function runFitting(world: World, a: Actor, ai: AIState, dt: number): boolean {
  const h = world.heart, p = world.player;
  if (h.worn > 0) return holdWorn(world, a, ai, dt);
  a.vx = ai.dirX * F.speed;
  a.vy = ai.dirY * F.speed;
  if (p.alive && world.ps.dashTime <= 0 && length(p.x - a.x, p.y - a.y) <= a.radius + p.radius && applyDamage(world, p, { ...hostilePacket(a, ai.attack!), knockback: 0 }) > 0 && p.alive) {
    h.worn = F.hold;
    h.tugs = 0;
    a.vx = a.vy = 0;
    world.events.emit('wear', { actorId: a.id, state: 'caught', x: a.x, y: a.y });
    return false;
  }
  return ai.timer <= 0;
}

/** Inside the robe: nothing else can hurt them. Pulling free leaves before the second blow. */
function holdWorn(world: World, a: Actor, ai: AIState, dt: number): boolean {
  const h = world.heart, p = world.player, free = h.tugs >= F.tugs;
  a.vx = a.vy = p.vx = p.vy = 0;
  p.x += (a.x - p.x) * 0.3;
  p.y += (a.y - p.y) * 0.3;
  p.invuln = Math.max(p.invuln, dt * 3);
  h.worn -= dt;
  if (h.worn > 0 && !free) return false;
  letGo(world, a, ai, free ? 'freed' : 'out');
  return true;
}

/** Puts the player down in front of the robe, or behind it when a wall stands there. */
function letGo(world: World, a: Actor, ai: AIState | null, state: 'out' | 'freed' | 'dropped'): void {
  const h = world.heart, p = world.player, dx = ai?.dirX ?? Math.cos(a.facing), dy = ai?.dirY ?? Math.sin(a.facing);
  h.worn = 0;
  p.x = a.x;
  p.y = a.y;
  const ahead = rayFreeDistance(world.map, a.x, a.y, dx, dy, F.throwTo + 1) - 1, side = ahead >= F.throwTo * 0.6 ? 1 : -1;
  const far = side > 0 ? Math.min(F.throwTo, ahead) : Math.min(F.throwTo, Math.max(0, rayFreeDistance(world.map, a.x, a.y, -dx, -dy, F.throwTo + 1) - 1));
  moveActor(world.map, p, dx * side * far, dy * side * far);
  if (state === 'out') {
    p.invuln = p.invuln > 1 ? p.invuln : 0;
    applyDamage(world, p, { ...hostilePacket(a, a.def!.attacks.find((x) => x.kind === 'fitting')!, F.open), knockback: 0 });
  }
  p.invuln = Math.max(p.invuln, F.grace);
  world.events.emit('wear', { actorId: a.id, state, x: p.x, y: p.y });
}

const STILL: SimInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, castHeld: false, castPressed: false, dashPressed: false, interactPressed: false, strikePressed: false, strikeHeld: false };
/** What of the player's input gets through the cloth: the aim. A press of Dash pulls at it. */
export function wornInput(world: World, input: SimInput): SimInput {
  if (input.dashPressed) {
    world.heart.tugs++;
    world.events.emit('wear', { actorId: 0, state: 'tug', x: world.player.x, y: world.player.y });
  }
  STILL.aimX = input.aimX;
  STILL.aimY = input.aimY;
  return STILL;
}

// ------------------------------------------------------------------ every tick
export function updateCourt(world: World, a: Actor, dt: number): void {
  const h = world.heart;
  if (isMantle(a)) {
    if (h.order) a.vx = a.vy = 0;
    if (h.worn > 0 && !(doing(a, 'fitting') && world.player.alive)) letGo(world, a, null, 'dropped');
    return;
  }
  if (h.order && !doing(a, 'order')) {
    const o = h.order;
    h.order = null;
    world.events.emit('order', { actorId: a.id, state: 'withdrawn', word: o.word, x: o.x, y: o.y, radius: o.radius, within: o.within, seconds: 0 });
  }
  if (h.hand && !doing(a, 'grasp')) {
    world.events.emit('grasp', { actorId: a.id, state: 'withdrawn', x: h.hand.x, y: h.hand.y, angle: h.hand.angle, fromX: h.x, fromY: h.y, seconds: 0 });
    h.hand = null;
  }
  if (a.ai!.attack?.kind !== 'order') return;
  // To command, it sits: the middle of the room, where whoever fights hand to hand can reach it.
  const room = bossRoom(world, a);
  if (!room) return;
  const dx = room.cx + 0.5 - a.x, dy = room.cy + 0.5 - a.y, d = length(dx, dy), go = Math.min(d, O.seat * dt);
  if (d > 1e-3) { a.x += (dx / d) * go; a.y += (dy / d) * go; }
}

/** The reel is over: what it swallowed comes loose of the throne, warned first. */
export function oweThreads(world: World): void {
  const h = world.heart, n = Math.min(S.throne.backMost, h.eaten);
  h.eaten = 0;
  if (!n) return;
  h.owed = n;
  h.backTimer = S.throne.backWarn;
  h.backId = world.nextId();
  world.events.emit('telegraph', { id: h.backId, kind: 'ring', x: h.x, y: h.y, radius: 1.7, angle: 0, arcDeg: 0, width: 0, duration: h.backTimer, actorId: 0 });
  world.events.emit('reelBack', { x: h.x, y: h.y, count: n, seconds: h.backTimer });
}

export function updateOwed(world: World, crown: Actor, dt: number): void {
  const h = world.heart;
  if (!h.owed) return;
  if (crown.ai?.state === 'stagger' || crown.ai?.state === 'transition') { forgive(world); return; }
  h.backTimer -= dt;
  if (h.backTimer > 0) return;
  const atk = crown.def!.attacks.find((x) => x.kind === 'reel')!, spec = atk.projectile!, first = world.rngAi.next() * Math.PI * 2;
  for (let i = 0; i < h.owed; i++) {
    const t = first + (i / h.owed) * Math.PI * 2;
    world.spawnProjectile({
      team: TEAM_ENEMY, x: h.x + Math.cos(t) * 0.6, y: h.y + Math.sin(t) * 0.6, vx: Math.cos(t) * spec.speed, vy: Math.sin(t) * spec.speed, radius: spec.radius, life: spec.life,
      shape: 'orb', color: spec.color, by: crown.def!.id, boss: true, packet: { ...hostilePacket(crown, atk), sourceX: h.x, sourceY: h.y },
    });
  }
  h.owed = 0;
}

/** Nothing comes back: a stagger, a new phase or its death. */
export function forgive(world: World): void {
  const h = world.heart;
  if (h.owed) world.events.emit('telegraphCancel', { id: h.backId });
  h.owed = h.eaten = 0;
}

/** Its death lets everything go. */
export function dismissCourt(world: World): void {
  const h = world.heart, crown = crownOf(world);
  forgive(world);
  if (crown) updateCourt(world, crown, 0);
  h.order = h.hand = null;
  if (h.worn > 0) for (const m of world.actors) if (isMantle(m)) { letGo(world, m, null, 'dropped'); break; }
  h.worn = 0;
}
