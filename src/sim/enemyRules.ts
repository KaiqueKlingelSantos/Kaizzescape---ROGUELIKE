import { declareFractions } from '../core/fractions';
import { QueryBuffer } from '../core/spatialHash';
import { ENEMY_RULES } from '../data/balance';
import { applyDamage, canAct, makePacket } from '../combat/damage';
import type { ElementId } from '../data/elements';
import {
  DMG_DOT, DMG_LINKED, DMG_NO_CRIT, DMG_NO_REACT, DMG_NO_STATUS, DMG_REACTION, TEAM_ENEMY, TEAM_PLAYER,
  type Actor, type DamagePacket, type Projectile, type RuleState,
} from './types';
import { updateTrait } from './eliteTraits';
import type { World } from './world';
import { moveActor, settleActor } from './motion';
import { forgetHabits } from './habits';
import { meltRoomWax, onArchivistKilled, onSovereignKilled, onUnravelerKilled, onWardenKilled } from './bossRules';
import { interruptMend } from './enemyAI';

/**
 * Rules of regular enemies that go beyond an attack timeline:
 * - death splits (`onDeath`: the Vertebra Crawler falls apart into two halves that never split again);
 * - the Echo Thief, which steals Echoes on contact, flees, and escapes with them unless killed in time
 *   (killing it returns `thiefRefundMul` × what it took);
 * - the Standard-Bearer's rally (+damage, +speed to allies near its planted banner, never to itself or a boss);
 * - the Gargoyle's latch: its dive grabs the player, drains HP over time and heals it, until a dash,
 *   enough damage, its timer or a stun knocks it off;
 * - the Wandering Glyph's element adoption (it resists the element of the last direct player hit that carried one);
 * - the Bibliophage's belly, which fills only while few of its birds fly, and its swarm, which falls with it;
 * - the Unthreaded Weaver's threads (linked allies share player damage) and the Light Devourer's swallowing;
 * - the Lantern Stag's Mend interrupt (damage during the windup).
 */
export function ruleState(a: Actor): RuleState {
  return (a.rule ??= emptyRule(a.def?.adopts ?? null));
}

function emptyRule(adopted: RuleState['adopted']): RuleState {
  return {
    marks: [], phrase: [], hush: 0, parried: false, counter: false, watch: 0, held: 0, escapeTimer: 0, snuffedAt: -1, puddleTimer: 0, extinguished: false, walls: [], cueUntil: -1,
    latchTimer: 0, drainTimer: 0, latchHp: 0, coag: 0, coagAt: -99, breakReadyAt: 0,
    adopted, path: [], pathCount: 0, readIndex: 0, readDamage: 0, readId: 0, school: 0, mimic: null, shelves: [], torn: 0, noteId: 0, line: { x: 0, y: 0, angle: 0, length: 0 }, page: null, seams: [], sewn: [], patch: null, exit: { x: 0, y: 0, at: 0 },
    linkOwner: 0, linkTimer: 0, linkPulse: 0, tugId: 0, tugLeft: 0, tugAt: 0, belly: ENEMY_RULES.belly.start, bannerUntil: 0, places: [], charges: 0, echo: null,
    mendDamage: 0, mendId: 0, wallAxis: 0, wallTiles: [], wallEnd: 0, wallRaised: [], wallPending: [], trailX: 0, trailY: 0, trailSet: false,
  };
}

/** The numbers of it that take fractions (core/fractions.ts, tests/fractions.test.ts). */
export const RULE_FRACTIONS = [
  'hush', 'watch', 'escapeTimer', 'snuffedAt', 'puddleTimer', 'cueUntil', 'latchTimer', 'drainTimer', 'latchHp', 'coag', 'coagAt', 'breakReadyAt',
  'readDamage', 'linkTimer', 'linkPulse', 'tugLeft', 'tugAt', 'belly', 'bannerUntil', 'mendDamage', 'wallAxis', 'wallEnd', 'trailX', 'trailY',
] as const satisfies ReadonlyArray<keyof RuleState>;
declareFractions(() => emptyRule(null), RULE_FRACTIONS);

/** The thief's lunge connected: it takes Echoes from the run and starts to flee. */
export function stealEchoes(world: World, a: Actor, amount: number): void {
  const st = ruleState(a);
  st.held += amount;
  st.escapeTimer = ENEMY_RULES.thiefEscapeTime;
  world.run.echoesLost += amount;
  world.events.emit('echoStolen', { x: a.x, y: a.y, amount });
}

/** True while an enemy carries stolen Echoes (it flees instead of attacking). */
export function isFleeing(a: Actor): boolean {
  return (a.rule?.held ?? 0) > 0;
}

export function onEnemyKilled(world: World, a: Actor): void {
  const def = a.def;
  if (!def) return;
  if (def.boss?.rules === 'hemora') meltRoomWax(world, a);
  if (def.boss?.rules === 'warden') onWardenKilled(world, a);
  if (def.boss?.rules === 'archivist') onArchivistKilled(world, a);
  if (def.boss?.rules === 'unraveler') onUnravelerKilled(world, a);
  if (def.boss?.rules === 'echo') forgetHabits(world, a);
  if (def.boss?.rules === 'sovereign' && def.boss.role !== 'mantle') onSovereignKilled(world, a);
  if (def.weaves) unlinkAll(world, a);
  if (def.swarmBound) {
    // The swarm is bound to its book: every summon of this enemy falls on the same tick.
    for (const m of world.actors) if (m.alive && m.summonerId === a.id) world.killActor(m);
  }
  if (a.rule && a.rule.held > 0) {
    const held = a.rule.held;
    a.rule.held = 0;
    world.run.echoesLost = Math.max(0, world.run.echoesLost - held);
    world.run.bonusEchoes += held * ENEMY_RULES.thiefRefundMul;
    world.events.emit('echoReturned', { x: a.x, y: a.y, amount: held * ENEMY_RULES.thiefRefundMul });
  }
  if (def.onDeath && !a.splitChild) {
    const n = def.onDeath.count;
    for (let i = 0; i < n; i++) {
      const ang = a.facing + Math.PI / 2 + (i / n) * Math.PI * 2;
      let x = a.x + Math.cos(ang) * ENEMY_RULES.splitSpread;
      let y = a.y + Math.sin(ang) * ENEMY_RULES.splitSpread;
      if (!world.map.circleFree(x, y, 0.3, world.map.walkablePredicate)) { x = a.x; y = a.y; }
      const child = world.spawnEnemy(def.onDeath.spawnId, x, y, { room: a.roomIndex, grace: ENEMY_RULES.splitGrace });
      child.splitChild = true;
      child.kx = Math.cos(ang) * 4;
      child.ky = Math.sin(ang) * 4;
    }
  }
}

/** Damage multiplier of an enemy's hits, including an active rally. */
export function damageMulOf(a: Actor): number {
  return a.damageMul * (a.rally > 0 ? ENEMY_RULES.rally.damageMul : 1);
}

/** True while some gargoyle holds the player (only one may: a second dive deals its hit without latching). */
export function playerHeld(world: World): boolean {
  for (const a of world.actors) if (a.alive && a.ai?.state === 'latched') return true;
  return false;
}

/** The gargoyle's dive connected: it grabs the player and starts draining. */
export function startLatch(world: World, a: Actor): void {
  const ai = a.ai!;
  const st = ruleState(a);
  const L = ENEMY_RULES.latch;
  ai.state = 'latched';
  a.vx = 0;
  a.vy = 0;
  st.latchTimer = L.duration;
  st.drainTimer = L.tickInterval;
  st.latchHp = a.hp;
  world.events.emit('latch', { actorId: a.id, x: a.x, y: a.y, attached: true, drain: 0 });
}

/** Knocks a latched gargoyle off the player (also called when it is staggered). */
export function detachLatch(world: World, a: Actor): void {
  const ai = a.ai!;
  const p = world.player;
  const L = ENEMY_RULES.latch;
  ai.state = 'recover';
  ai.timer = 0.6;
  ai.chainLeft = 0;
  if (ai.attack) ai.cooldowns.set(ai.attack.id, world.time + L.cooldown);
  ai.attack = null;
  const dx = a.x - p.x;
  const dy = a.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  // It rode without collision: with the player's back to a wall it sits inside the wall.
  settleActor(world.map, a, p.x, p.y, a.def?.flying ? world.map.flyablePredicate : world.map.walkablePredicate);
  a.kx += (dx / d) * 6;
  a.ky += (dy / d) * 6;
  world.events.emit('latch', { actorId: a.id, x: a.x, y: a.y, attached: false, drain: 0 });
}

function updateLatch(world: World, a: Actor, dt: number): void {
  const st = ruleState(a);
  const p = world.player;
  const L = ENEMY_RULES.latch;
  st.latchTimer -= dt;
  if (!p.alive || world.ps.dashTime > 0 || !canAct(a) || st.latchTimer <= 0 || st.latchHp - a.hp >= L.breakDamage) {
    detachLatch(world, a);
    return;
  }
  // It rides on the player's back (behind the aim direction) so it never blocks the view of the hero's front.
  const ax = world.aimPointX - p.x;
  const ay = world.aimPointY - p.y;
  const al = Math.hypot(ax, ay) || 1;
  a.x = p.x - (ax / al) * 0.45;
  a.y = p.y - (ay / al) * 0.45;
  a.facing = Math.atan2(p.y - a.y, p.x - a.x);
  st.drainTimer -= dt;
  if (st.drainTimer > 0) return;
  st.drainTimer += L.tickInterval;
  const dealt = applyDamage(world, p, makePacket({
    by: a.def!.id, attack: a.def!.attacks.find((x) => x.latch)?.id, amount: L.drainPerTick * damageMulOf(a), sourceTeam: TEAM_ENEMY, elements: [], sourceX: a.x, sourceY: a.y,
    knockback: 0, flags: DMG_DOT | DMG_NO_STATUS | DMG_NO_REACT,
  }));
  if (dealt <= 0) return;
  const healed = Math.min(dealt, a.maxHp - a.hp);
  a.hp += healed;
  st.latchHp += healed; // its own healing never counts toward knocking it off
  world.events.emit('latch', { actorId: a.id, x: a.x, y: a.y, attached: true, drain: dealt });
}

const RALLY_NEAR = new QueryBuffer<Actor>();

/** A Standard-Bearer's planted banner at (x, y) keeps the rally on allies inside its circle (never on the bearer or a boss). */
export function rallyAround(world: World, bearer: Actor, x: number, y: number): void {
  const R = ENEMY_RULES.rally;
  const near = world.queryTeamInto(TEAM_ENEMY, x, y, R.radius, RALLY_NEAR);
  for (let i = 0; i < near.count; i++) {
    const o = near.items[i];
    if (o === bearer || !o.alive || o.def?.archetype === 'boss') continue;
    if (Math.hypot(o.x - x, o.y - y) > R.radius) continue;
    if (o.rally <= 0) world.events.emit('rally', { actorId: o.id, x: o.x, y: o.y });
    o.rally = Math.max(o.rally, R.linger);
  }
}

/** A Bibliophage swallows pages again only once its swarm is nearly gone; it lets go of the next one when full (enemyAI). */
function fillBelly(a: Actor, dt: number): void {
  const B = ENEMY_RULES.belly, st = ruleState(a);
  if (st.belly < 1 && a.summonCount <= B.birds) st.belly = Math.min(1, st.belly + dt / B.fill);
}

export function updateEnemyRules(world: World, dt: number): void {
  world.swallowerCount = 0;
  world.bond = null;
  for (const a of world.actors) {
    if (!a.alive || a.team !== TEAM_ENEMY) continue;
    if (a.trait) updateTrait(world, a, dt);
    if (a.def?.swarmBound && a.ai && a.ai.state !== 'spawning') fillBelly(a, dt);
    if (a.def?.swallows && a.ai && a.ai.state !== 'spawning') world.swallowers[world.swallowerCount++] = a;
    if (a.def?.weaves && a.ai && a.ai.state !== 'spawning') updateWeaver(world, a, dt);
    if (a.rule && a.rule.linkOwner) updateLink(world, a, dt);
    if (a.ai?.state === 'latched') updateLatch(world, a, dt);
    if (!a.rule || a.rule.held <= 0) continue;
    a.rule.escapeTimer -= dt;
    if (a.rule.escapeTimer > 0) continue;
    // Escaped: the Echoes it carried are gone for this run.
    world.events.emit('thiefEscaped', { x: a.x, y: a.y, amount: a.rule.held });
    a.rule.held = 0;
    world.despawnActor(a);
  }
}

// ------------------------------------------------------------------ Wandering Glyph
/** The element an adopting enemy currently carries (null for enemies that do not adopt). */
export function adoptedElement(a: Actor): ElementId | null {
  if (!a.def?.adopts) return null;
  return a.rule?.adopted ?? a.def.adopts;
}

/**
 * The element an actor puts on its attacks instead of their own: a Wandering Glyph's adopted element, or Your
 * Echo's copied one (null: a raw copy). Undefined when it imposes none. An imposed element is a damage type and a
 * color only: those hits never put a status on the player.
 */
export function imposedElement(a: Actor): ElementId | null | undefined {
  if (a.def?.adopts) return a.rule?.adopted ?? a.def.adopts;
  if (a.rule?.echo) return a.rule.echo.element;
  return undefined;
}

/** Resist of `a` to `element`: an adopted element is resisted by ENEMY_RULES.adoptResist, the rest by data. */
export function resistOf(a: Actor, element: ElementId): number {
  if (a.def?.adopts && adoptedElement(a) === element) return ENEMY_RULES.adoptResist;
  return a.def?.resist[element] ?? 0;
}

/**
 * After a direct player hit: an adopting enemy takes the hit's element (the last one of a fused packet). DoT ticks,
 * reactions and hits without an element leave it unchanged. The hit itself was already resolved at the old resist.
 */
export function onAdoptingHit(world: World, a: Actor, p: DamagePacket): void {
  if (!a.alive || p.flags & (DMG_DOT | DMG_REACTION) || p.elements.length === 0) return;
  const element = p.elements[p.elements.length - 1];
  const st = ruleState(a);
  if (st.adopted === element) return;
  st.adopted = element;
  world.events.emit('glyphAdopt', { actorId: a.id, x: a.x, y: a.y, element });
}

// ------------------------------------------------------------------ Unthreaded Weaver
const LINK_NEAR = new QueryBuffer<Actor>();
const LINKED: Actor[] = [];
/** Allies taking a share of the current hit (filled by `shareLinkedDamage`, read by `applyLinkShares`). */
const SHARE: Actor[] = [];

/** The weaver's link pulse: every `interval` s it threads the nearest allies within `radius` (never bosses or weavers). */
function updateWeaver(world: World, weaver: Actor, dt: number): void {
  const st = ruleState(weaver);
  tugThread(world, weaver, st, dt);
  st.linkPulse -= dt;
  if (st.linkPulse > 0) return;
  const L = ENEMY_RULES.link;
  st.linkPulse = L.interval;
  const near = world.queryTeamInto(TEAM_ENEMY, weaver.x, weaver.y, L.radius, LINK_NEAR);
  // Nearest first (insertion sort over the small query buffer; ties keep spawn order, so it stays deterministic).
  let n = 0;
  for (let i = 0; i < near.count; i++) {
    const o = near.items[i];
    if (o === weaver || !o.alive || o.def?.archetype === 'boss' || o.def?.weaves || o.ai?.state === 'spawning') continue;
    const d = (o.x - weaver.x) ** 2 + (o.y - weaver.y) ** 2;
    if (d > L.radius * L.radius) continue;
    let k = n++;
    while (k > 0 && (LINKED[k - 1].x - weaver.x) ** 2 + (LINKED[k - 1].y - weaver.y) ** 2 > d) {
      LINKED[k] = LINKED[k - 1];
      k--;
    }
    LINKED[k] = o;
  }
  for (let i = 0; i < Math.min(n, L.maxLinks); i++) {
    const o = LINKED[i];
    const ost = ruleState(o);
    const fresh = ost.linkOwner !== weaver.id;
    ost.linkOwner = weaver.id;
    ost.linkTimer = L.duration;
    if (fresh) world.events.emit('link', { ownerId: weaver.id, targetId: o.id, linked: true });
  }
}

/** A badly hurt ally on the weaver's thread is drawn to her side, one at a time (never in the middle of a blow). */
function tugThread(world: World, weaver: Actor, st: RuleState, dt: number): void {
  const G = ENEMY_RULES.link.tug;
  if (!st.tugId) {
    if (world.time < st.tugAt || !canAct(weaver)) return;
    for (const o of world.actors) {
      if (!o.alive || o.rule?.linkOwner !== weaver.id || o.hp >= o.maxHp * G.below || !tuggable(o)) continue;
      if (Math.hypot(o.x - weaver.x, o.y - weaver.y) <= G.to + 1) continue;
      st.tugId = o.id;
      st.tugLeft = G.time;
      st.tugAt = world.time + G.every;
      world.events.emit('tug', { ownerId: weaver.id, targetId: o.id, x: o.x, y: o.y });
      break;
    }
    return;
  }
  const o = world.actorById(st.tugId);
  st.tugLeft -= dt;
  const dx = o ? weaver.x - o.x : 0, dy = o ? weaver.y - o.y : 0, d = Math.hypot(dx, dy);
  if (!o || st.tugLeft <= 0 || d <= G.to || o.rule?.linkOwner !== weaver.id || !tuggable(o)) { st.tugId = 0; return; }
  moveActor(world.map, o, (dx / d) * G.speed * dt, (dy / d) * G.speed * dt, o.def?.flying);
}

const tuggable = (o: Actor): boolean => o.ai?.state === 'chase' || o.ai?.state === 'recover' || o.ai?.state === 'stagger';

function unlink(world: World, a: Actor): void {
  const st = a.rule!;
  const owner = st.linkOwner;
  st.linkOwner = 0;
  st.linkTimer = 0;
  world.events.emit('link', { ownerId: owner, targetId: a.id, linked: false });
}

/** A link breaks when it times out, its weaver is gone, or the ally strays beyond `breakRange` m. */
function updateLink(world: World, a: Actor, dt: number): void {
  const st = a.rule!;
  st.linkTimer -= dt;
  const owner = world.actorById(st.linkOwner);
  const L = ENEMY_RULES.link;
  if (st.linkTimer <= 0 || !owner || (a.x - owner.x) ** 2 + (a.y - owner.y) ** 2 > L.breakRange * L.breakRange) unlink(world, a);
}

/** The weaver died: every thread it held snaps on the same tick. */
function unlinkAll(world: World, weaver: Actor): void {
  for (const o of world.actors) if (o.alive && o.rule?.linkOwner === weaver.id) unlink(world, o);
}

/**
 * Player damage to a linked ally is shared: the target keeps `keep` of `amount` and the rest is split evenly among the
 * other living allies on the same thread. Returns what the target keeps. Shared hits carry DMG_LINKED (never shared
 * again), keep the DoT flag, and never crit, react or apply statuses.
 */
export function shareLinkedDamage(world: World, target: Actor, amount: number, p: DamagePacket): number {
  const owner = target.rule?.linkOwner ?? 0;
  if (!owner || p.flags & DMG_LINKED || amount <= 0) return amount;
  let n = 0;
  for (const o of world.actors) if (o.alive && o !== target && o.rule?.linkOwner === owner) SHARE[n++] = o;
  if (n === 0) return amount;
  const keep = amount * ENEMY_RULES.link.keep;
  const share = (amount - keep) / n;
  const flags = DMG_LINKED | DMG_NO_REACT | DMG_NO_STATUS | DMG_NO_CRIT | (p.flags & DMG_DOT);
  // Applied after the target's own hit (sim/damage.ts calls `applyLinkShares`), so a kill never edits the list mid-loop.
  pendingShare.count = n;
  pendingShare.amount = share;
  pendingShare.flags = flags;
  pendingShare.x = target.x;
  pendingShare.y = target.y;
  return keep;
}

const pendingShare = { count: 0, amount: 0, flags: 0, x: 0, y: 0 };

/** Deals the shares computed by `shareLinkedDamage` (call right after the target's hit). */
export function applyLinkShares(world: World, targetId: number): void {
  const n = pendingShare.count;
  if (n === 0) return;
  pendingShare.count = 0;
  const { amount, flags, x, y } = pendingShare;
  // Shared hits carry DMG_LINKED, so the nested applyDamage never refills SHARE while this loop reads it.
  for (let i = 0; i < n; i++) applyDamage(world, SHARE[i], makePacket({ amount, sourceTeam: TEAM_PLAYER, flags, sourceX: x, sourceY: y }));
  if (!(flags & DMG_DOT)) world.events.emit('linkShare', { targetId, x, y, count: n });
}

// ------------------------------------------------------------------ Light Devourer
/**
 * A player projectile carrying an element some swallower eats, and within its reach, is swallowed: removed without
 * damage, adding a charge (its next volley spits one more orb per charge). Returns true when swallowed.
 */
export function trySwallow(world: World, p: Projectile): boolean {
  const els = p.packet.elements;
  if (els.length === 0) return false;
  const S = ENEMY_RULES.swallow;
  for (let i = 0; i < world.swallowerCount; i++) {
    const a = world.swallowers[i];
    if (!a.alive || !eatsAny(a.def!.swallows!, els)) continue;
    const reach = a.radius + S.reach + p.radius;
    if ((p.x - a.x) ** 2 + (p.y - a.y) ** 2 > reach * reach) continue;
    const st = ruleState(a);
    st.charges = Math.min(S.maxCharges, st.charges + 1);
    world.killProjectile(p);
    world.events.emit('swallow', { actorId: a.id, x: a.x, y: a.y, charges: st.charges, released: false, color: p.color });
    return true;
  }
  return false;
}

/** True when `eats` and `els` share an element (plain loops: this runs per projectile per tick near a swallower). */
function eatsAny(eats: readonly ElementId[], els: readonly ElementId[]): boolean {
  for (let i = 0; i < eats.length; i++) for (let j = 0; j < els.length; j++) if (eats[i] === els[j]) return true;
  return false;
}

/** Orbs in a swallower's next volley: the data count plus its charges (which this spends). */
export function spendCharges(world: World, a: Actor, base: number): number {
  const st = a.rule;
  if (!a.def?.swallows || !st || st.charges === 0) return base;
  const n = base + st.charges;
  world.events.emit('swallow', { actorId: a.id, x: a.x, y: a.y, charges: 0, released: true, color: a.def.accent });
  st.charges = 0;
  return n;
}

// ------------------------------------------------------------------ Lantern Stag
/**
 * Player damage taken during a Mend's windup adds up (DoT × `dotWeight`); at `interruptFraction` of the stag's max HP
 * the Mend is interrupted (enemyAI.interruptMend). A hit that kills it needs no interrupt.
 */
export function onMendHit(world: World, a: Actor, amount: number, p: DamagePacket): void {
  const ai = a.ai;
  if (!ai || ai.state !== 'windup' || ai.attack?.kind !== 'mend' || a.hp <= 0) return;
  const st = ruleState(a);
  if (st.mendId !== ai.telegraphId) return;
  const M = ENEMY_RULES.mend;
  st.mendDamage += amount * ((p.flags & DMG_DOT) !== 0 ? M.dotWeight : 1);
  if (st.mendDamage >= a.maxHp * M.interruptFraction) interruptMend(world, a);
}
