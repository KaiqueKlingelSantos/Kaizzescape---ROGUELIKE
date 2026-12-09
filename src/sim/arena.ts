import { length } from '../core/math';
import { inflictStatus, applyDamage, makePacket } from '../combat/damage';
import type { AttackDef, RingWaveSpec } from '../data/enemies';
import type { Room } from '../world/dungeon';
import { Tile } from '../world/tilemap';
import { TEAM_ENEMY, type Actor, type DamagePacket } from './types';
import type { World } from './world';
import { damageMulOf } from './enemyRules';

/**
 * Arena mechanics shared by enemies and bosses: expanding ring waves with safe gaps (bell tolls), temporary
 * wax walls, and tiles that turn into the biome hazard after a warning (floods, puddles, bramble rings).
 * Everything here is driven by attack data and boss rules; nothing is specific to one enemy.
 */

/**
 * Launches one ring wave from (x, y) with `spec.gaps` gaps at a random rotation (AI stream). `heavy`
 * marks a boss wave for presentation (deeper bell); it does not change the rules.
 */
export function launchRingWave(world: World, x: number, y: number, spec: RingWaveSpec, packet: DamagePacket, color: number, heavy = false): void {
  const gapAngles: number[] = [];
  const base = world.rngAi.next() * Math.PI * 2;
  for (let g = 0; g < spec.gaps; g++) gapAngles.push(base + (g / Math.max(1, spec.gaps)) * Math.PI * 2);
  const wave = {
    id: world.nextId(), x, y, radius: 0.4, speed: spec.speed, width: spec.width, maxRadius: spec.maxRadius,
    gapAngles, gapHalf: (spec.gapDeg * Math.PI) / 360, stun: spec.stun, packet, hit: false, color,
  };
  world.waves.push(wave);
  world.events.emit('ringWave', { id: wave.id, x, y, color, heavy });
}

/**
 * Starts a ring-wave attack: the first ring now, the rest `interval` apart while the attack is still
 * running (a stagger or phase change stops the remaining rings).
 */
export function startRingWaves(world: World, a: Actor, atk: AttackDef, packet: DamagePacket): void {
  const spec = atk.wave!;
  const color = a.def!.accent;
  const heavy = a.def!.archetype === 'boss';
  launchRingWave(world, a.x, a.y, spec, packet, color, heavy);
  for (let k = 1; k < spec.count; k++) {
    world.addTimer(k * spec.interval, () => {
      if (!a.alive || a.ai?.attack !== atk || a.ai.state !== 'active') return;
      launchRingWave(world, a.x, a.y, spec, packet, color, heavy);
    });
  }
}

/** True when `angle` falls inside one of the wave's gaps. */
export function inRingGap(wave: { gapAngles: number[]; gapHalf: number }, angle: number): boolean {
  for (const g of wave.gapAngles) {
    let d = Math.abs(angle - g) % (Math.PI * 2);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d <= wave.gapHalf) return true;
  }
  return false;
}

function updateRingWaves(world: World, dt: number): void {
  const p = world.player;
  for (let i = world.waves.length - 1; i >= 0; i--) {
    const w = world.waves[i];
    w.radius += w.speed * dt;
    if (w.radius - w.width > w.maxRadius) {
      world.waves.splice(i, 1);
      continue;
    }
    if (w.hit || !p.alive) continue;
    const d = length(p.x - w.x, p.y - w.y);
    if (Math.abs(d - w.radius) > w.width / 2 + p.radius) continue;
    // The band reached the player: it resolves once, whether it lands, misses in a gap or is dodged through.
    w.hit = true;
    if (inRingGap(w, Math.atan2(p.y - w.y, p.x - w.x))) continue;
    const dealt = applyDamage(world, p, w.packet);
    if (dealt > 0 && w.stun > 0) inflictStatus(world, p, 'stunned', w.stun);
  }
}

/** Packet for an enemy attack (shared shape with enemyAI's packets). */
export function hostilePacket(a: Actor, damage: number, element: AttackDef['strikeElement'] = null): DamagePacket {
  return makePacket({ amount: damage * damageMulOf(a), sourceTeam: TEAM_ENEMY, elements: element ? [element] : [], sourceX: a.x, sourceY: a.y, knockback: 5, flags: 0 });
}

// ------------------------------------------------------------------ wax walls
/**
 * Raises wax on the given floor tiles for `life` seconds. Tiles under any actor are skipped, so a wall can
 * never trap the player or an enemy inside it.
 */
export function raiseWax(world: World, tiles: number[], life: number): number[] {
  const map = world.map;
  const raised: number[] = [];
  for (const idx of tiles) {
    if (map.tiles[idx] !== Tile.Floor) continue;
    const cx = (idx % map.width) + 0.5;
    const cy = ((idx / map.width) | 0) + 0.5;
    let blocked = false;
    for (const a of world.actors) {
      if (!a.alive) continue;
      if (Math.abs(a.x - cx) < 0.5 + a.radius && Math.abs(a.y - cy) < 0.5 + a.radius) { blocked = true; break; }
    }
    if (blocked) continue;
    map.tiles[idx] = Tile.Wax;
    world.waxTiles.push({ idx, timer: life });
    raised.push(idx);
  }
  if (raised.length) {
    world.flow.invalidate();
    world.events.emit('waxChanged', { tiles: raised, raised: true });
    world.events.emit('arenaChanged', { room: map.roomOf[raised[0]] });
  }
  return raised;
}

/** Floor tiles under a straight segment (unique, in order). */
export function tilesAlong(world: World, x0: number, y0: number, x1: number, y1: number): number[] {
  const map = world.map;
  const out: number[] = [];
  const len = length(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(len / 0.4));
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const tx = Math.floor(x0 + (x1 - x0) * t);
    const ty = Math.floor(y0 + (y1 - y0) * t);
    if (!map.inBounds(tx, ty)) continue;
    const idx = ty * map.width + tx;
    if (!out.includes(idx)) out.push(idx);
  }
  return out;
}

function updateWax(world: World, dt: number): void {
  if (world.waxTiles.length === 0) return;
  const map = world.map;
  let melted: number[] | null = null;
  for (let i = world.waxTiles.length - 1; i >= 0; i--) {
    const w = world.waxTiles[i];
    w.timer -= dt;
    if (w.timer > 0) continue;
    world.waxTiles.splice(i, 1);
    if (map.tiles[w.idx] === Tile.Wax) {
      map.tiles[w.idx] = Tile.Floor;
      (melted ??= []).push(w.idx);
    }
  }
  if (melted) {
    world.flow.invalidate();
    world.events.emit('waxChanged', { tiles: melted, raised: false });
    world.events.emit('arenaChanged', { room: map.roomOf[melted[0]] });
  }
}

// ------------------------------------------------------------------ hazard conversion
/**
 * Warns the given tiles, then turns the ones still plain floor into the biome hazard after `delay` s.
 * Used for every arena change so the player always sees a change coming.
 */
export function warnThenHazard(world: World, room: Room, tiles: number[], delay: number): void {
  if (tiles.length === 0) return;
  const map = world.map;
  world.events.emit('arenaWarning', { room: room.index, tiles, duration: delay });
  world.addTimer(delay, () => {
    for (const idx of tiles) if (map.tiles[idx] === Tile.Floor) map.tiles[idx] = Tile.Hazard;
    world.flow.invalidate();
    world.events.emit('arenaChanged', { room: room.index });
  });
}

/** True when the tile is within `dist` of any door of the room (doors stay reachable). */
export function nearRoomDoor(room: Room, x: number, y: number, dist: number): boolean {
  return room.doors.some((d) => d.tiles.some((t) => length(t.x - x, t.y - y) < dist));
}

/** Fraction of the room's walkable tiles that are hazard. */
export function hazardFraction(world: World, room: Room): number {
  const map = world.map;
  let floor = 0;
  let hazard = 0;
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const t = map.get(x, y);
      if (t === Tile.Floor || t === Tile.Hazard || t === Tile.Wax) floor++;
      if (t === Tile.Hazard) hazard++;
    }
  }
  return floor ? hazard / floor : 0;
}

export function updateArena(world: World, dt: number): void {
  if (world.waves.length) updateRingWaves(world, dt);
  updateWax(world, dt);
}
