import { QueryBuffer } from '../core/spatialHash';
import { ENEMY_RULES } from '../data/balance';
import { applyDamage, canAct, makePacket } from '../combat/damage';
import type { ElementId } from '../data/elements';
import { DMG_DOT, DMG_NO_REACT, DMG_NO_STATUS, DMG_REACTION, TEAM_ENEMY, type Actor, type DamagePacket, type RuleState } from './types';
import type { World } from './world';
import { meltRoomWax, onArchivistKilled } from './bossRules';

/**
 * Rules of regular enemies that go beyond an attack timeline:
 * - death splits (`onDeath`: the Vertebra Crawler falls apart into two halves that never split again);
 * - the Echo Thief, which steals Echoes on contact, flees, and escapes with them unless killed in time
 *   (killing it returns `thiefRefundMul` × what it took);
 * - the Standard-Bearer's rally aura (+damage, +speed to allies near it, never to itself or a boss);
 * - the Gargoyle's latch: its dive grabs the player, drains HP over time and heals it, until a dash,
 *   enough damage, its timer or a stun knocks it off;
 * - the Wandering Glyph's element adoption (it resists the element of the last direct player hit that carried one);
 * - the Bibliophage's swarm, which falls with it.
 */
export function ruleState(a: Actor): RuleState {
  return (a.rule ??= {
    marks: [], held: 0, escapeTimer: 0, snuffedAt: -1, puddleTimer: 0, extinguished: false,
    latchTimer: 0, drainTimer: 0, latchHp: 0, coag: 0, coagAt: -99, breakReadyAt: 0,
    adopted: a.def?.adopts ?? null, path: [], pathCount: 0, readIndex: 0, readDamage: 0, readId: 0, school: 0, mimic: null, shelves: [],
  });
}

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
  if (def.boss?.rules === 'archivist') onArchivistKilled(world, a);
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
    amount: L.drainPerTick * damageMulOf(a), sourceTeam: TEAM_ENEMY, elements: [], sourceX: a.x, sourceY: a.y,
    knockback: 0, flags: DMG_DOT | DMG_NO_STATUS | DMG_NO_REACT,
  }));
  if (dealt <= 0) return;
  const healed = Math.min(dealt, a.maxHp - a.hp);
  a.hp += healed;
  st.latchHp += healed; // its own healing never counts toward knocking it off
  world.events.emit('latch', { actorId: a.id, x: a.x, y: a.y, attached: true, drain: dealt });
}

const RALLY_NEAR = new QueryBuffer<Actor>();

/** Every living Standard-Bearer refreshes the rally on allies within its radius (never on itself or a boss). */
function refreshRally(world: World, bearer: Actor): void {
  const R = ENEMY_RULES.rally;
  const near = world.queryTeamInto(TEAM_ENEMY, bearer.x, bearer.y, R.radius, RALLY_NEAR);
  for (let i = 0; i < near.count; i++) {
    const o = near.items[i];
    if (o === bearer || !o.alive || o.def?.archetype === 'boss') continue;
    if (Math.hypot(o.x - bearer.x, o.y - bearer.y) > R.radius) continue;
    if (o.rally <= 0) world.events.emit('rally', { actorId: o.id, x: o.x, y: o.y });
    o.rally = Math.max(o.rally, R.linger);
  }
}

export function updateEnemyRules(world: World, dt: number): void {
  for (const a of world.actors) {
    if (!a.alive || a.team !== TEAM_ENEMY) continue;
    if (a.def?.rallies && a.ai && a.ai.state !== 'spawning') refreshRally(world, a);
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
