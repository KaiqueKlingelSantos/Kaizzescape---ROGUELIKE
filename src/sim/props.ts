import { DMG_NO_CRIT, DMG_NO_REACT, DMG_NO_STATUS, TEAM_ENEMY, TEAM_PLAYER, type Actor, type BeamSegment } from './types';
import type { ElementId } from '../data/elements';
import { getProp, PROP_RULES, type PropCollapse, type PropDef, type PropExplosion, type PropShove, type PropSplit } from '../data/props';
import { applyDamage, makePacket } from '../combat/damage';
import { length } from '../core/math';
import type { Floor } from '../world/dungeon';
import type { PropSpec } from '../world/props';
import { canReach, distToSegment, hasLineOfSight, moveActor, rayFreeDistance } from './motion';
import type { World } from './world';

/**
 * Destructible objects (docs/world/DESTRUCTIBLE_OBJECTS.md). They are not actors: spells never aim at them, home on
 * them or spend pierce and bounces on them. Every attack that lands, from either side, reports its shape here.
 * An object breaks once and pays the reward that floor generation gave it.
 */
export interface Prop extends Omit<PropSpec, 'x' | 'y'> {
  x: number;
  y: number;
  readonly def: PropDef;
  hp: number;
  /** One-way: set when it breaks, before its reward is paid. */
  broken: boolean;
  /** Seconds until a dangerous object bursts; −1 while its fuse is not lit. */
  fuse: number;
  /** What lit a prism: the direction of the blow and its element, kept for the rays. */
  lit?: { readonly angle: number; readonly element: ElementId };
}

export function createProps(floor: Floor): Prop[] {
  return floor.props.map((s) => {
    const def = getProp(s.kind);
    return { ...s, def, hp: def.hp, broken: false, fuse: -1 };
  });
}

/** Objects overlapping a circle take `amount`, unless a wall stands between them and (`x`, `y`). */
export function hitPropsCircle(world: World, x: number, y: number, r: number, amount: number, elements: readonly ElementId[], srcX: number, srcY: number): void {
  if (world.propsLeft === 0) return;
  for (let i = 0; i < world.props.length; i++) {
    const p = world.props[i];
    if (p.broken) continue;
    const reach = r + p.def.radius;
    if ((p.x - x) ** 2 + (p.y - y) ** 2 > reach * reach || !hasLineOfSight(world.map, x, y, p.x, p.y)) continue;
    damageProp(world, p, amount, elements, srcX, srcY);
  }
}

/** Objects within `halfWidth` of a segment that is already clipped to walls (beams, chain arcs, cuts). */
export function hitPropsSegment(world: World, x0: number, y0: number, x1: number, y1: number, halfWidth: number, amount: number, elements: readonly ElementId[]): void {
  if (world.propsLeft === 0) return;
  const vx = x1 - x0;
  const vy = y1 - y0;
  const len2 = vx * vx + vy * vy || 1;
  for (let i = 0; i < world.props.length; i++) {
    const p = world.props[i];
    if (p.broken) continue;
    const t = Math.max(0, Math.min(1, ((p.x - x0) * vx + (p.y - y0) * vy) / len2));
    if (length(p.x - (x0 + vx * t), p.y - (y0 + vy * t)) > halfWidth + p.def.radius) continue;
    damageProp(world, p, amount, elements, x0, y0);
  }
}

/** Objects inside a cone (`halfArc` radians either side of `angle`): strikes and swipes. */
export function hitPropsArc(world: World, x: number, y: number, reach: number, angle: number, halfArc: number, amount: number): void {
  if (world.propsLeft === 0) return;
  for (let i = 0; i < world.props.length; i++) {
    const p = world.props[i];
    if (p.broken) continue;
    const d = length(p.x - x, p.y - y);
    if (d > reach + p.def.radius) continue;
    const off = Math.atan2(p.y - y, p.x - x) - angle;
    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > halfArc + Math.atan2(p.def.radius, Math.max(0.5, d))) continue;
    if (!hasLineOfSight(world.map, x, y, p.x, p.y)) continue;
    damageProp(world, p, amount, [], x, y);
  }
}

/** One flying projectile's step: each object is hit once per projectile (ids below zero never clash with actors). */
export function hitPropsProjectile(world: World, x: number, y: number, r: number, amount: number, elements: readonly ElementId[], hitIds: number[]): void {
  if (world.propsLeft === 0) return;
  for (let i = 0; i < world.props.length; i++) {
    const p = world.props[i];
    const reach = r + p.def.radius;
    if (p.broken || (p.x - x) ** 2 + (p.y - y) ** 2 > reach * reach || hitIds.includes(-1 - p.index)) continue;
    hitIds.push(-1 - p.index);
    damageProp(world, p, amount, elements, x, y);
  }
}

/** A dashing hero or a charging enemy shatters what it runs through. */
export function shatterPropsAround(world: World, a: Actor): void {
  hitPropsCircle(world, a.x, a.y, a.radius + PROP_RULES.bodyReach, PROP_RULES.bodyDamage, [], a.x, a.y);
}

function damageProp(world: World, p: Prop, amount: number, elements: readonly ElementId[], srcX: number, srcY: number): void {
  if (p.broken || p.fuse >= 0) return;
  let mul = 1;
  if (elements.length) {
    mul = 0;
    for (const e of elements) mul += (1 - (p.def.resist[e] ?? 0)) / elements.length;
  }
  p.hp -= amount * mul;
  if (p.hp > 0) {
    world.events.emit('propHit', { index: p.index, x: p.x, y: p.y, srcX, srcY, felt: mul });
    return;
  }
  p.hp = 0;
  if (p.def.blast) lightFuse(world, p, elements, srcX, srcY);
  else breakProp(world, p);
}

function lightFuse(world: World, p: Prop, elements: readonly ElementId[], srcX: number, srcY: number): void {
  const blast = p.def.blast!;
  p.fuse = blast.fuse;
  world.events.emit('propFuse', { index: p.index, x: p.x, y: p.y, duration: blast.fuse });
  if (blast.effect.kind === 'split') {
    const fx = blast.effect;
    p.lit = { angle: Math.atan2(p.y - srcY, p.x - srcX), element: elements[0] ?? fx.element };
    for (let i = 0; i < fx.rays; i++) {
      const angle = rayAngle(p, fx, i);
      const reach = rayFreeDistance(world.map, p.x, p.y, Math.cos(angle), Math.sin(angle), fx.length);
      world.events.emit('telegraph', { id: world.nextId(), kind: 'line', x: p.x, y: p.y, radius: reach, angle, arcDeg: 0, width: fx.width * 2, duration: blast.fuse, actorId: 0 });
    }
    return;
  }
  world.events.emit('telegraph', { id: world.nextId(), kind: 'circle', x: p.x, y: p.y, radius: blast.radius, angle: 0, arcDeg: 360, width: 0, duration: blast.fuse, actorId: 0 });
}

/** Burns the fuses down. A burst lights the dangerous objects it reaches, so a chain runs one fuse at a time. */
export function updateProps(world: World, dt: number): void {
  if (world.propsLeft === 0) return;
  for (const p of world.props) {
    if (p.broken || p.fuse < 0) continue;
    p.fuse = Math.max(0, p.fuse - dt);
    if (p.fuse > 1e-6) {
      const { effect, radius } = p.def.blast!;
      if (effect.kind === 'collapse') pullIn(world, p, radius, effect, dt);
      continue;
    }
    breakProp(world, p);
    burst(world, p);
  }
}

function burst(world: World, p: Prop): void {
  const blast = p.def.blast!;
  if (blast.effect.kind === 'shove') toll(world, p, blast.radius, blast.effect);
  else if (blast.effect.kind === 'split') splitSpell(world, p, blast.effect);
  else detonate(world, p, blast.radius, blast.effect, blast.effect.kind === 'collapse' ? blast.effect.knockback : BLAST_KNOCKBACK);
}

/** Push of an ordinary explosion. */
const BLAST_KNOCKBACK = 6;

/** A lit knot draws everyone in reach toward it, up to its side. A dash slips through; heavy foes hold their ground. */
function pullIn(world: World, p: Prop, radius: number, fx: PropCollapse, dt: number): void {
  for (const team of [TEAM_ENEMY, TEAM_PLAYER]) {
    for (const a of world.queryTeam(team, p.x, p.y, radius)) {
      if (a.invuln > 0 || a.ai?.state === 'spawning' || (a === world.player && world.ps.dashTime > 0) || !canReach(world.map, p.x, p.y, a)) continue;
      const dx = p.x - a.x;
      const dy = p.y - a.y;
      const d = length(dx, dy);
      const step = Math.min(d - (a.radius + p.def.radius), fx.pull * (1 - (a.def?.knockbackResist ?? 0)) * dt);
      if (step > 0) moveActor(world.map, a, (dx / d) * step, (dy / d) * step, a.def?.flying);
    }
  }
}

/** Share of a burst's strength that reaches `a`: full inside the core, then falling to the edge. */
function falloff(p: Prop, radius: number, a: Actor): number {
  const k = Math.max(0, length(a.x - p.x, a.y - p.y) / radius - PROP_RULES.blastCore) / (1 - PROP_RULES.blastCore);
  return 1 - (1 - PROP_RULES.blastEdge) * Math.min(1, k);
}

function detonate(world: World, p: Prop, radius: number, fx: PropExplosion | PropCollapse, knockback: number): void {
  world.events.emit('explosion', { x: p.x, y: p.y, radius, color: p.def.accent, element: fx.element, enemy: true });
  world.events.emit('shake', { trauma: 0.22 });
  const base = { cause: 'object' as const, by: p.def.id, sourceTeam: TEAM_ENEMY, sourceX: p.x, sourceY: p.y, knockback };
  for (const a of world.queryTeam(TEAM_ENEMY, p.x, p.y, radius)) {
    if (!canReach(world.map, p.x, p.y, a)) continue;
    applyDamage(world, a, makePacket({ ...base, amount: fx.enemyDamage * world.run.floorHpMul() * falloff(p, radius, a), elements: [fx.element], flags: DMG_NO_REACT | DMG_NO_CRIT }));
  }
  for (const a of world.queryTeam(TEAM_PLAYER, p.x, p.y, radius)) {
    if (!canReach(world.map, p.x, p.y, a)) continue;
    applyDamage(world, a, makePacket({ ...base, amount: fx.playerDamage * world.run.floorDamageMul() * falloff(p, radius, a), flags: DMG_NO_REACT | DMG_NO_CRIT | DMG_NO_STATUS }));
  }
  hitPropsCircle(world, p.x, p.y, radius, fx.enemyDamage, [fx.element], p.x, p.y);
}

/** The bell's ring: outward speed through the same external velocity as any knockback, so walls stop it as usual. */
function toll(world: World, p: Prop, radius: number, fx: PropShove): void {
  world.events.emit('propToll', { index: p.index, x: p.x, y: p.y, radius });
  world.events.emit('shake', { trauma: 0.18 });
  for (const team of [TEAM_ENEMY, TEAM_PLAYER]) {
    for (const a of world.queryTeam(team, p.x, p.y, radius)) {
      if (a.invuln > 0 || a.ai?.state === 'spawning' || !canReach(world.map, p.x, p.y, a)) continue;
      const dx = a.x - p.x;
      const dy = a.y - p.y;
      const d = length(dx, dy) || 1;
      const speed = fx.speed * falloff(p, radius, a) * (1 - (a.def?.knockbackResist ?? 0));
      a.kx += (dx / d) * speed;
      a.ky += (dy / d) * speed;
    }
  }
  hitPropsCircle(world, p.x, p.y, radius, PROP_RULES.bodyDamage, [], p.x, p.y);
}

/** Ray `i` of a lit prism: evenly spaced, the first one carrying on from the blow. */
const rayAngle = (p: Prop, fx: PropSplit, i: number) => p.lit!.angle + (i / fx.rays) * Math.PI * 2;

/** The prism lets the spell go: each ray stops at a wall and nobody is hurt by two of them. */
function splitSpell(world: World, p: Prop, fx: PropSplit): void {
  const { element } = p.lit!;
  const segments: BeamSegment[] = [];
  for (let i = 0; i < fx.rays; i++) {
    const a = rayAngle(p, fx, i);
    const reach = rayFreeDistance(world.map, p.x, p.y, Math.cos(a), Math.sin(a), fx.length);
    segments.push({ x0: p.x, y0: p.y, x1: p.x + Math.cos(a) * reach, y1: p.y + Math.sin(a) * reach });
  }
  world.events.emit('beam', { segments, elements: [element], width: fx.width, gain: 0.32 });
  world.events.emit('shake', { trauma: 0.18 });
  const base = { cause: 'object' as const, by: p.def.id, sourceTeam: TEAM_ENEMY, sourceX: p.x, sourceY: p.y, knockback: 4 };
  const crossed = (a: Actor) => segments.some((s) => distToSegment(a.x, a.y, s) <= fx.width + a.radius);
  for (const a of world.queryTeam(TEAM_ENEMY, p.x, p.y, fx.length + fx.width)) {
    if (crossed(a)) applyDamage(world, a, makePacket({ ...base, amount: fx.enemyDamage * world.run.floorHpMul(), elements: [element], flags: DMG_NO_REACT | DMG_NO_CRIT }));
  }
  for (const a of world.queryTeam(TEAM_PLAYER, p.x, p.y, fx.length + fx.width)) {
    if (crossed(a)) applyDamage(world, a, makePacket({ ...base, amount: fx.playerDamage * world.run.floorDamageMul(), flags: DMG_NO_REACT | DMG_NO_CRIT | DMG_NO_STATUS }));
  }
  for (const s of segments) hitPropsSegment(world, s.x0, s.y0, s.x1, s.y1, fx.width, fx.enemyDamage, [element]);
}

function breakProp(world: World, p: Prop): void {
  if (p.broken) return;
  p.broken = true;
  p.fuse = -1;
  world.propsLeft--;
  world.events.emit('propBreak', { index: p.index, kind: p.kind, x: p.x, y: p.y, reward: p.reward.type });
  payReward(world, p);
}

/** Pays through the systems the run already has: coins, pickups, the timed boons and the sigil choice. */
function payReward(world: World, p: Prop): void {
  const { type, amount, boon } = p.reward;
  switch (type) {
    case 'gold': world.dropGold(p.x, p.y, amount * world.stats.goldMul * world.run.floorGoldMul(), world.rngProps); break;
    case 'heal': world.dropPickup('heal', p.x, p.y, amount * world.player.maxHp, world.rngProps); break;
    case 'mana': world.dropPickup('mana', p.x, p.y, amount, world.rngProps); break;
    case 'boon': world.dropPickup('boon', p.x, p.y, 0, world.rngProps, boon); break;
    case 'sigil': world.rooms.offerSigils(p.room, p.x, p.y, amount); break;
    case 'none': break;
  }
}

/**
 * The hero walks around an object: pushed out along the line between the two centers, but only onto free ground, so an
 * object against a wall lets them through instead of pinning them.
 */
export function pushOffProps(world: World, a: Actor): void {
  if (world.propsLeft === 0) return;
  for (const p of world.props) {
    if (p.broken) continue;
    const dx = a.x - p.x;
    const dy = a.y - p.y;
    const min = a.radius + p.def.radius * 0.8;
    const d2 = dx * dx + dy * dy;
    if (d2 >= min * min || d2 < 1e-6) continue;
    const d = Math.sqrt(d2);
    const nx = p.x + (dx / d) * min;
    const ny = p.y + (dy / d) * min;
    if (!world.map.circleFree(nx, ny, a.radius, world.map.walkablePredicate)) continue;
    a.x = nx;
    a.y = ny;
  }
}
