import { applyDamage } from '../combat/damage';
import { BOSS_RULES } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import { hostilePacket } from './arena';
import { summonAround } from './enemyAI';
import { damageMulOf, ruleState } from './enemyRules';
import { DMG_DOT, DMG_LINKED, DMG_REACTION, DMG_SHOCK_ARC, DMG_SUMMON, TEAM_ENEMY, type Actor, type DamagePacket } from './types';
import type { World } from './world';

/**
 * Lady Hemora's duel (docs/enemy-boss-overhaul/HEMORA.md): the guard that answers whoever strikes it, crescents that close
 * on a place, the rain that leaves one dry circle, the pack around the player and the nine watches.
 */
const H = BOSS_RULES.hemora;
/** Hits nobody aimed at her: they pass her guard and set nothing off. */
const UNAIMED = DMG_DOT | DMG_REACTION | DMG_LINKED | DMG_SHOCK_ARC | DMG_SUMMON;
/** How far from the player her hounds come up (m), when a phase begins. */
export const HOUND_RING = 5.5;

const NINTH = 'atk.ninth_watch';
const attackOf = (a: Actor, id: string): AttackDef => a.def!.attacks.find((x) => x.id === id)!;

/** True when she turns this hit aside: a blow the player aimed, on a guard already up. Ice goes through (it breaks guards). */
export function parries(world: World, target: Actor, p: DamagePacket): boolean {
  const ai = target.ai;
  if (ai?.state !== 'active' || ai.attack?.kind !== 'guard' || !world.isPlayerTeam(p.sourceTeam)) return false;
  if (p.flags & UNAIMED || p.elements.includes('ice')) return false;
  const st = ruleState(target), c = Math.cos(target.facing), s = Math.sin(target.facing), x = target.x + c * target.radius, y = target.y + s * target.radius;
  world.events.emit('guarded', { actorId: target.id, x, y, angle: target.facing });
  if (!st.parried) world.events.emit('parried', { actorId: target.id, x, y, angle: target.facing });
  st.parried = true;
  return true;
}

/** Through the nine watches her poise holds (nine lit blades at her back say so); only ice still breaks her guard. */
export function unbroken(a: Actor): boolean {
  const ai = a.ai;
  return (a.rule?.watch ?? 0) > 0 || ((ai?.state === 'windup' || ai?.state === 'active') && (ai.attack?.kind === 'watches' || ai.attack?.id === NINTH));
}

/** What she answers a parried hit with: one blow, warned like any other. */
export function answer(world: World, a: Actor): AttackDef {
  ruleState(a).counter = true;
  return blade(world, a);
}

function blade(world: World, a: Actor): AttackDef {
  const p = world.player;
  return attackOf(a, Math.hypot(p.x - a.x, p.y - a.y) < H.riposteRange ? 'atk.rapier_riposte' : 'atk.crimson_lunge');
}

/** The maze is her own blood: looking for the player she walks through it, and it falls where she touches it. */
export function partMaze(world: World, a: Actor): void {
  const { width } = world.map, reach = a.radius + H.part.reach;
  for (const w of world.waxTiles) {
    const x = w.idx % width, y = (w.idx / width) | 0;
    if (Math.abs(x + 0.5 - a.x) < reach + 0.5 && Math.abs(y + 0.5 - a.y) < reach + 0.5) w.timer = Math.min(w.timer, H.part.time);
  }
}

/** The next of the nine watches. */
export function nextWatch(world: World, a: Actor): AttackDef {
  const st = ruleState(a), what = H.watches.score[H.watches.score.length - st.watch];
  st.watch--;
  world.events.emit('watch', { actorId: a.id, left: st.watch });
  return what === 'blade' ? blade(world, a) : attackOf(a, what === 'crescents' ? 'atk.blood_fan' : NINTH);
}

/** Shots that leave wide to both sides and each fly the arc of a circle that passes through where the player stands. */
export function throwCrescents(world: World, a: Actor, atk: AttackDef): void {
  const spec = atk.projectile!, p = world.player, to = Math.atan2(p.y - a.y, p.x - a.x);
  for (let i = 0; i < spec.count; i++) {
    const side = i % 2 ? -1 : 1, ang = to + (side * (1 + Math.floor(i / 2)) * spec.spreadDeg * Math.PI) / 180;
    const x = a.x + Math.cos(ang) * (a.radius + 0.2), y = a.y + Math.sin(ang) * (a.radius + 0.2);
    const d = Math.max(1.5, Math.hypot(p.x - x, p.y - y)), aim = Math.atan2(p.y - y, p.x - x), off = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
    const turn = (-2 * spec.speed * Math.sin(off)) / d;
    world.spawnProjectile({
      team: TEAM_ENEMY, x, y, vx: Math.cos(ang) * spec.speed, vy: Math.sin(ang) * spec.speed, radius: spec.radius, turn,
      // Spent where they close: past it they would sweep the side the player left for.
      life: Math.min(spec.life, (d * Math.abs(off / Math.sin(off || 1e-3))) / spec.speed + 0.07),
      shape: 'orb', color: spec.color, by: a.def!.id, boss: true, packet: { ...hostilePacket(a, atk), elements: spec.element ? [spec.element] : [] },
    });
  }
}

/** Her hounds come up evenly around the player, on every side. One that finds no room there comes up beside her. */
export function surround(world: World, a: Actor, enemyId: string, count: number, radius: number): void {
  const p = world.player, first = world.rngAi.next() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    let placed = false;
    for (let tries = 0; tries < 9 && !placed; tries++) {
      const ang = first + (i / count) * Math.PI * 2 + (((tries + 1) >> 1) * (tries % 2 ? 1 : -1) * Math.PI) / 24, r = radius - (tries / 8) * (radius - 4.2);
      const x = p.x + Math.cos(ang) * r, y = p.y + Math.sin(ang) * r;
      if (world.map.roomAt(x, y) !== a.roomIndex || !world.map.circleFree(x, y, 0.5, (t) => world.map.isWalkableTile(t))) continue;
      world.spawnEnemy(enemyId, x, y, { room: a.roomIndex, summonerId: a.id });
      a.summonCount++;
      placed = true;
    }
    if (!placed) summonAround(world, a, enemyId, 1);
  }
}

/** Her pack waits while she stands in guard: nobody should have to choose between them and a held hand. */
export function packHeld(world: World, a: Actor): boolean {
  if (!a.summonerId) return false;
  const ai = world.actorById(a.summonerId)?.ai;
  return ai?.attack?.kind === 'guard' && (ai.state === 'windup' || ai.state === 'active');
}

// ------------------------------------------------------------------ the rain
const beyond = (world: World, id: number, duration: number, falling: boolean): void => {
  const r = world.rain;
  world.events.emit('telegraph', { id, kind: 'beyond', x: r.x, y: r.y, radius: H.rain.radius, angle: 0, arcDeg: 0, width: 0, duration, actorId: 0, wide: true, falling, within: r.within });
};

export function warnRain(world: World, a: Actor, id: number, warning: number): void {
  stopRain(world);
  world.rain.x = a.x;
  world.rain.y = a.y;
  const room = world.floor.rooms[a.roomIndex];
  if (room) world.rain.within = [room.x, room.y, room.x + room.w, room.y + room.h];
  beyond(world, id, warning, false);
}

export function startRain(world: World, a: Actor, atk: AttackDef): void {
  const r = world.rain;
  Object.assign(r, { left: H.rain.time, next: 0, damage: atk.damage * damageMulOf(a), telegraphId: world.nextId() });
  beyond(world, r.telegraphId, H.rain.time, true);
}

export function updateRain(world: World, dt: number): void {
  const r = world.rain, p = world.player;
  const boss = world.actors.find((x) => x.alive && x.def?.boss?.rules === 'hemora');
  r.left -= dt;
  r.next -= dt;
  if (r.left <= 0 || !boss) { stopRain(world); return; }
  if (r.next > 0) return;
  r.next = H.rain.every;
  world.events.emit('bloodRain', { x: r.x, y: r.y, radius: H.rain.radius, seconds: r.left, beat: H.rain.every });
  if (p.alive && Math.hypot(p.x - r.x, p.y - r.y) > H.rain.radius) applyDamage(world, p, { ...hostilePacket(boss, boss.def!.attacks.find((x) => x.kind === 'bloodRain')!), amount: r.damage, knockback: 0, sourceX: p.x, sourceY: p.y });
}

export function stopRain(world: World): void {
  const r = world.rain;
  if (r.telegraphId) world.events.emit('telegraphCancel', { id: r.telegraphId });
  if (r.left > 0 || r.telegraphId) world.events.emit('bloodRain', { x: r.x, y: r.y, radius: H.rain.radius, seconds: 0, beat: 0 });
  r.left = 0;
  r.telegraphId = 0;
}
