import { applyDamage } from '../combat/damage';
import { ENEMY_RULES } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import { hostilePacket } from './arena';
import { damageMulOf, rallyAround } from './enemyRules';
import { TEAM_ENEMY, type Actor, type Leaving, type LeavingKind, type TimeBubble } from './types';
import type { World } from './world';

/**
 * What common enemies leave on the floor (docs/enemy-boss-overhaul/INIMIGOS_COMUNS.md §3): a Sporecaster's spore, the wet of a
 * Lamplighter's beam and a Standard-Bearer's planted banner share one fixed pool; a Barkhide's row of roots and the sand of an
 * ended time bubble are blows with a warning of their own.
 */
export const LEAVINGS = 28;
export const emptyLeavings = (): Leaving[] => Array.from({ length: LEAVINGS }, () => ({ id: 0, kind: 'wet' as LeavingKind, x: 0, y: 0, radius: 0, life: 0, span: 1, ownerId: 0, beat: 0, damage: 0 }));

/** Lays one down; a full pool gives up the one with the least life left. */
function lay(world: World, kind: LeavingKind, x: number, y: number, radius: number, life: number, owner: Actor): Leaving {
  let slot = world.leavings[0];
  for (const l of world.leavings) {
    if (l.life <= 0) { slot = l; break; }
    if (l.life < slot.life) slot = l;
  }
  if (slot.life > 0) take(world, slot);
  Object.assign(slot, { id: world.nextId(), kind, x, y, radius, life, span: life, ownerId: owner.id, beat: 0, damage: 0 });
  world.events.emit('leaving', { id: slot.id, kind, x, y, radius, laid: true });
  return slot;
}

function take(world: World, l: Leaving): void {
  l.life = 0;
  world.events.emit('leaving', { id: l.id, kind: l.kind, x: l.x, y: l.y, radius: l.radius, laid: false });
}

function count(world: World, kind: LeavingKind, ownerId = 0): number {
  let n = 0;
  for (const l of world.leavings) if (l.life > 0 && l.kind === kind && (!ownerId || l.ownerId === ownerId)) n++;
  return n;
}

export function plantSpore(world: World, a: Actor): void {
  const S = ENEMY_RULES.spore, p = world.player;
  if (count(world, 'spore', a.id) >= S.maxPerOwner || world.map.solidAt(p.x, p.y)) return;
  // It lives to its last pulse: the first is warned as it lands, the next ones `every` s apart.
  lay(world, 'spore', p.x, p.y, S.radius, S.warn + S.every * (S.pulses - 1), a).damage = S.damage * damageMulOf(a);
}

/** A drop of the Lamplighter's beam. */
export function wetFloor(world: World, a: Actor, x: number, y: number): void {
  const W = ENEMY_RULES.wet;
  if (world.map.solidAt(x, y)) return;
  if (count(world, 'wet') >= W.max) {
    let oldest: Leaving | null = null;
    for (const l of world.leavings) if (l.life > 0 && l.kind === 'wet' && (!oldest || l.life < oldest.life)) oldest = l;
    take(world, oldest!);
  }
  lay(world, 'wet', x, y, W.radius, W.life, a);
}

/** True where the floor is still wet (the hero's every step: no allocation). */
export function onWet(world: World, x: number, y: number): boolean {
  for (let i = 0; i < world.leavings.length; i++) {
    const l = world.leavings[i];
    if (l.life <= 0 || l.kind !== 'wet') continue;
    const dx = x - l.x, dy = y - l.y;
    if (dx * dx + dy * dy <= l.radius * l.radius) return true;
  }
  return false;
}

export function plantBanner(world: World, a: Actor): void {
  const R = ENEMY_RULES.rally, x = a.x + a.ai!.dirX * R.plantAhead, y = a.y + a.ai!.dirY * R.plantAhead, open = !world.map.solidAt(x, y);
  a.rule!.bannerUntil = world.time + R.bannerLife;
  lay(world, 'banner', open ? x : a.x, open ? y : a.y, R.radius, R.bannerLife, a);
}

/** Someone for the banner to rally: without a comrade in the room there is nothing to plant it for. */
export function bannerWanted(world: World, a: Actor): boolean {
  if (a.rule && a.rule.bannerUntil > world.time) return false;
  for (const o of world.actors) if (o !== a && o.alive && o.team === TEAM_ENEMY && o.roomIndex === a.roomIndex && o.def?.archetype !== 'boss') return true;
  return false;
}

export function updateLeavings(world: World, dt: number): void {
  for (let i = 0; i < world.leavings.length; i++) {
    const l = world.leavings[i];
    if (l.life <= 0) continue;
    l.life -= dt;
    if (l.kind !== 'wet') {
      const owner = world.actorById(l.ownerId);
      if (!owner) { take(world, l); continue; }
      if (l.kind === 'banner') rallyAround(world, owner, l.x, l.y);
      else if ((l.beat -= dt) <= 0 && l.life > ENEMY_RULES.spore.warn - 1e-3 - dt) pulse(world, l, owner);
    }
    if (l.life <= 0) take(world, l);
  }
}

function pulse(world: World, l: Leaving, owner: Actor): void {
  const S = ENEMY_RULES.spore, id = world.nextId();
  l.beat += S.every;
  world.strikes.push({ id, x: l.x, y: l.y, radius: S.radius, timer: S.warn, damage: l.damage, team: TEAM_ENEMY, element: 'poison', telegraphId: id, by: owner.def!.id, attack: 'atk.spore_pulse' });
  world.events.emit('telegraph', { id, kind: 'circle', x: l.x, y: l.y, radius: S.radius, angle: 0, arcDeg: 360, width: 0, duration: S.warn, actorId: 0 });
}

/** The ground in front of a Barkhide's slam: roots one after another the way it looked, up to a wall; together they hurt once. */
export function rootRow(world: World, a: Actor, atk: AttackDef): void {
  const R = ENEMY_RULES.rootRow, { dirX, dirY } = a.ai!, group = world.nextId(), x0 = a.x, y0 = a.y;
  let blocked = false;
  const rise = (k: number): void => {
    if (blocked || !a.alive || a.ai!.state === 'stagger') return;
    const at = atk.radius + R.after + k * R.step, x = x0 + dirX * at, y = y0 + dirY * at;
    for (let d = a.radius; d <= at && !blocked; d += 0.4) blocked = world.map.solidAt(x0 + dirX * d, y0 + dirY * d);
    if (blocked || (blocked = world.map.solidAt(x, y))) return;
    const id = world.nextId();
    world.strikes.push({ id, x, y, radius: R.radius, timer: R.warn, damage: R.damage * damageMulOf(a), team: TEAM_ENEMY, element: 'nature', telegraphId: id, by: a.def!.id, attack: 'atk.root_row', group });
    world.events.emit('telegraph', { id, kind: 'circle', x, y, radius: R.radius, angle: 0, arcDeg: 360, width: 0, duration: R.warn, actorId: 0 });
  };
  rise(0);
  for (let k = 1; k < R.count; k++) world.addTimer(k * R.every, () => rise(k));
}

/** The last moments of a time bubble: its sand is about to fall in the whole circle. */
export function warnSand(world: World, b: TimeBubble): void {
  b.sandId = world.nextId();
  world.events.emit('telegraph', { id: b.sandId, kind: 'circle', x: b.x, y: b.y, radius: b.radius, angle: 0, arcDeg: 360, width: 0, duration: b.life, actorId: 0 });
}

export function dropSand(world: World, b: TimeBubble, owner: Actor): void {
  const p = world.player;
  world.events.emit('explosion', { x: b.x, y: b.y, radius: b.radius, color: owner.def!.accent, element: null, enemy: true, by: owner.def!.id });
  world.events.emit('shake', { trauma: 0.2 });
  if (p.alive && Math.hypot(p.x - b.x, p.y - b.y) <= b.radius + p.radius) {
    applyDamage(world, p, { ...hostilePacket(owner, { id: 'atk.sand_fall', damage: ENEMY_RULES.bubble.sandDamage }), sourceX: b.x, sourceY: b.y });
  }
}
