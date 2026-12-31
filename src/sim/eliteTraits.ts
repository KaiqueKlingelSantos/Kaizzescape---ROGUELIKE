import { canAct } from '../combat/damage';
import { streamFor } from '../core/rng';
import { ELITE_TRAIT_IDS, ELITE_TRAITS, traitFits, type EliteTraitId } from '../data/eliteTraits';
import type { EnemyDef } from '../data/enemies';
import { cancelTelegraphs, releaseToken } from './enemyAI';
import { damageMulOf } from './enemyRules';
import { DMG_DOT, TEAM_ENEMY, type Actor, type DamagePacket } from './types';
import type { World } from './world';

/** The trait of an elite in room `room` of a floor: its own stream of the seed, so nothing else the seed decides moves. */
export function traitOf(def: EnemyDef, seed: number, room: number): EliteTraitId {
  const fits = ELITE_TRAIT_IDS.filter((t) => traitFits(def, t));
  return fits[Math.floor(streamFor(seed, `elite:${room}`).next() * fits.length)];
}

export function giveTrait(a: Actor, trait: EliteTraitId): void {
  a.trait = trait;
  a.traitN = trait === 'knot' ? ELITE_TRAITS.knot.hits : trait === 'step' ? 1 - ELITE_TRAITS.step.share : 0;
  a.traitX = a.x;
  a.traitY = a.y;
}

/** A warned burst on the ground that only the hero can be hurt by. */
function burst(world: World, a: Actor, trait: 'wick' | 'trail' | 'echo', x: number, y: number): void {
  const { delay, radius, damage } = ELITE_TRAITS[trait];
  const id = world.nextId();
  world.strikes.push({
    id, x, y, radius, timer: delay, damage: damage * damageMulOf(a), team: TEAM_ENEMY, element: null, telegraphId: id, by: a.def!.id, attack: `trait.${trait}`,
  });
  world.events.emit('telegraph', { id, kind: 'circle', x, y, radius, angle: 0, arcDeg: 360, width: 0, duration: delay, actorId: 0 });
}

/** The share of the hero's damage an elite's knot or bond lets through. */
export function traitShare(world: World, target: Actor): number {
  if (target.trait === 'knot') return target.traitN > 0 ? ELITE_TRAITS.knot.taken : 1;
  return bondOf(world, target) ? ELITE_TRAITS.bond.taken : 1;
}

/** The living elite whose bond covers `a`, or null. */
export function bondOf(world: World, a: Actor): Actor | null {
  const b = world.bond, r = ELITE_TRAITS.bond.radius;
  if (!b || !b.alive || a.elite || a.team !== TEAM_ENEMY) return null;
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= r * r ? b : null;
}

/** After the hero's hit landed: a blow loosens the knot, the last one undoes it and throws the elite off balance. */
export function onTraitHit(world: World, a: Actor, p: DamagePacket): void {
  if (a.trait !== 'knot' || a.traitN <= 0 || p.flags & DMG_DOT) return;
  a.traitN--;
  world.events.emit('eliteKnot', { actorId: a.id, x: a.x, y: a.y, left: a.traitN });
  if (a.traitN > 0) return;
  a.traitT = ELITE_TRAITS.knot.mend;
  world.staggerActor(a);
}

/** Its blow starts: the echo of it is warned where the hero stands now. */
export function onTraitBlow(world: World, a: Actor, damage: number): void {
  if (a.trait === 'echo' && damage > 0) burst(world, a, 'echo', world.player.x, world.player.y);
}

export function onTraitDeath(world: World, a: Actor): void {
  if (a.trait === 'wick') burst(world, a, 'wick', a.x, a.y);
}

export function updateTrait(world: World, a: Actor, dt: number): void {
  if (!a.ai || a.ai.state === 'spawning') return;
  switch (a.trait) {
    case 'knot':
      if (a.traitN > 0) break;
      a.traitT -= dt;
      if (a.traitT > 0) break;
      a.traitN = ELITE_TRAITS.knot.hits;
      world.events.emit('eliteKnot', { actorId: a.id, x: a.x, y: a.y, left: a.traitN });
      break;
    case 'bond': world.bond = a; break;
    case 'trail': {
      if ((a.x - a.traitX) ** 2 + (a.y - a.traitY) ** 2 < ELITE_TRAITS.trail.every ** 2) break;
      a.traitX = a.x;
      a.traitY = a.y;
      burst(world, a, 'trail', a.x, a.y);
      break;
    }
    case 'step': updateStep(world, a, dt); break;
    default: break;
  }
}

function updateStep(world: World, a: Actor, dt: number): void {
  const ai = a.ai!;
  if (a.traitT > 0) {
    // Thrown off balance or frozen on the mark, it stays where it is.
    if (!canAct(a) || ai.state === 'stagger') { a.traitT = 0; return; }
    a.traitT -= dt;
    if (a.traitT > 0) return;
    world.events.emit('eliteStep', { actorId: a.id, x: a.x, y: a.y, toX: a.traitX, toY: a.traitY });
    a.x = a.traitX;
    a.y = a.traitY;
    a.vx = a.vy = a.kx = a.ky = 0;
    return;
  }
  const left = a.hp / a.maxHp;
  // It finishes a blow already thrown, and a stagger or a freeze still holds it: the hero earned those.
  if (left > a.traitN || !canAct(a) || (ai.state !== 'chase' && ai.state !== 'windup' && ai.state !== 'recover')) return;
  a.traitN = left - ELITE_TRAITS.step.share;
  if (!markStep(world, a)) return;
  if (ai.state === 'windup') cancelTelegraphs(world, ai);
  releaseToken(world, a);
  ai.state = 'recover';
  ai.chainLeft = 0;
  ai.timer = a.traitT = ELITE_TRAITS.step.delay;
  world.events.emit('spawnPortal', { x: a.traitX, y: a.traitY, duration: ELITE_TRAITS.step.delay, elite: true });
}

/** The first free place around the hero, in its own room, starting from the side the hero does not have it on. */
function markStep(world: World, a: Actor): boolean {
  const { near, far } = ELITE_TRAITS.step, p = world.player, map = world.map;
  const from = Math.atan2(p.y - a.y, p.x - a.x);
  for (let k = 0; k < 24; k++) {
    const angle = from + (k % 2 ? 1 : -1) * Math.ceil((k % 12) / 2) * (Math.PI / 6), d = k < 12 ? far : near;
    const x = p.x + Math.cos(angle) * d, y = p.y + Math.sin(angle) * d;
    if (map.roomAt(x, y) !== a.roomIndex || !map.circleFree(x, y, a.radius, map.walkablePredicate)) continue;
    a.traitX = x;
    a.traitY = y;
    return true;
  }
  return false;
}
