import { canReach } from './motion';
import { length } from '../core/math';
import { inflictStatus, applyDamage, makePacket } from '../combat/damage';
import { BOSS_RULES, ENEMY_RULES } from '../data/balance';
import type { AttackDef, RingWaveSpec } from '../data/enemies';
import type { Room } from '../world/dungeon';
import { Tile, type TileMap } from '../world/tilemap';
import { TEAM_ENEMY, type Actor, type DamagePacket, type Projectile, type TimeBubble, type WaveVoice } from './types';
import type { World } from './world';
import { damageMulOf } from './enemyRules';
import { dropSand, warnSand } from './leavings';

/**
 * Arena mechanics shared by enemies and bosses: expanding ring waves with safe gaps (bell tolls), temporary
 * wax walls, tiles that turn into the biome hazard after a warning (floods, puddles, bramble rings), lightning
 * glyph traps, beams that reflect off crystal obstacles, the chasm (Tile.Rift) and time bubbles.
 * Everything here is driven by attack data and boss rules; nothing is specific to one enemy.
 */

/**
 * Launches one ring wave from (x, y) with `spec.gaps` gaps at a random rotation (AI stream). `heavy`
 * marks a boss wave for presentation (deeper bell); it does not change the rules. Morvane's tolls name their `voice` and where
 * the `first` gap opens.
 */
export function launchRingWave(world: World, x: number, y: number, spec: RingWaveSpec, packet: DamagePacket, color: number, heavy = false, toll?: { voice: WaveVoice; first: number }): void {
  const gapAngles: number[] = [];
  const base = toll ? toll.first : world.rngAi.next() * Math.PI * 2;
  for (let g = 0; g < spec.gaps; g++) gapAngles.push(base + (g / Math.max(1, spec.gaps)) * Math.PI * 2);
  const wave = {
    id: world.nextId(), x, y, radius: 0.4, speed: spec.speed, width: spec.width, maxRadius: spec.maxRadius,
    gapAngles, gapHalf: (spec.gapDeg * Math.PI) / 360, stun: spec.stun, packet, hit: false, color, voice: toll?.voice,
  };
  world.waves.push(wave);
  world.events.emit('ringWave', { id: wave.id, x, y, color, heavy, voice: toll?.voice });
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

/** Packet for one of an enemy's attacks (shared shape with enemyAI's packets). */
export function hostilePacket(a: Actor, atk: Pick<AttackDef, 'id' | 'damage'>, damage = atk.damage, element: AttackDef['strikeElement'] = null): DamagePacket {
  return makePacket({ by: a.def!.id, attack: atk.id, amount: damage * damageMulOf(a), sourceTeam: TEAM_ENEMY, elements: element ? [element] : [], sourceX: a.x, sourceY: a.y, knockback: 5, flags: 0 });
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

/**
 * Lowers the given wax tiles at once (a walking shelf leaving its old place). Tiles that are no longer wax are
 * ignored; their melt timers are dropped.
 */
export function lowerWax(world: World, tiles: readonly number[]): void {
  const map = world.map;
  const lowered: number[] = [];
  for (const idx of tiles) {
    if (map.tiles[idx] !== Tile.Wax) continue;
    map.tiles[idx] = Tile.Floor;
    lowered.push(idx);
  }
  if (lowered.length === 0) return;
  for (let i = world.waxTiles.length - 1; i >= 0; i--) if (lowered.includes(world.waxTiles[i].idx)) world.waxTiles.splice(i, 1);
  world.flow.invalidate();
  world.events.emit('waxChanged', { tiles: lowered, raised: false });
  world.events.emit('arenaChanged', { room: map.roomOf[lowered[0]] });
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
 * Nothing changes if `still` no longer holds by then (its maker has fallen). Used for every arena change so the player always sees a change coming.
 */
export function warnThenHazard(world: World, room: Room, tiles: number[], delay: number, still: () => boolean = () => true): void {
  if (tiles.length === 0) return;
  const map = world.map;
  world.events.emit('arenaWarning', { room: room.index, tiles, duration: delay });
  world.addTimer(delay, () => {
    if (!still()) return;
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

// ------------------------------------------------------------------ prism beams
/**
 * Traces a beam from (x, y) along `ang`: it reflects off obstacle tiles (crystals) up to `bounces` times and ends
 * at the first other solid tile or after `maxLen` m. Writes x0, y0, x1, y1 per segment into `out`; returns the
 * segment count. The reflection mirrors the axis whose tile boundary was crossed (both at a corner).
 */
export function tracePrism(world: World, x: number, y: number, ang: number, maxLen: number, bounces: number, out: number[]): number {
  const map = world.map;
  const step = ENEMY_RULES.prism.traceStep;
  let dx = Math.cos(ang);
  let dy = Math.sin(ang);
  let sx = x;
  let sy = y;
  let px = x;
  let py = y;
  let left = bounces;
  let n = 0;
  for (let travelled = 0; travelled < maxLen; travelled += step) {
    const nx = px + dx * step;
    const ny = py + dy * step;
    const tx = Math.floor(nx);
    const ty = Math.floor(ny);
    const t = map.get(tx, ty);
    if (map.isSolidTile(t)) {
      out[n * 4] = sx; out[n * 4 + 1] = sy; out[n * 4 + 2] = px; out[n * 4 + 3] = py;
      n++;
      if (t !== Tile.Obstacle || left <= 0) return n;
      left--;
      if (tx !== Math.floor(px)) dx = -dx;
      if (ty !== Math.floor(py)) dy = -dy;
      sx = px;
      sy = py;
      continue;
    }
    px = nx;
    py = ny;
  }
  out[n * 4] = sx; out[n * 4 + 1] = sy; out[n * 4 + 2] = px; out[n * 4 + 3] = py;
  return n + 1;
}

/** Distance from (x, y) to the segment (x0, y0)–(x1, y1). */
export function segmentDistance(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const vx = x1 - x0;
  const vy = y1 - y0;
  const l2 = vx * vx + vy * vy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / l2)) : 0;
  return length(x - (x0 + vx * t), y - (y0 + vy * t));
}

// ------------------------------------------------------------------ glyph traps
/**
 * Draws `atk.glyphs` lightning glyphs across (cx, cy): one on it, the others `spacing` m apart along the line
 * perpendicular to `ang`, alternating sides. Glyphs on solid tiles are skipped. A caster keeps at most
 * `maxPerOwner` glyphs (its oldest fade first).
 */
export function drawGlyphs(world: World, a: Actor, atk: AttackDef, cx: number, cy: number, ang: number, packet: DamagePacket): void {
  const G = ENEMY_RULES.glyph;
  const n = atk.glyphs ?? 1;
  const px = -Math.sin(ang);
  const py = Math.cos(ang);
  for (let i = 0; i < n; i++) {
    const k = Math.ceil(i / 2) * (i % 2 === 1 ? 1 : -1);
    const x = cx + px * k * G.spacing;
    const y = cy + py * k * G.spacing;
    if (world.map.solidAt(x, y)) continue;
    let mine = 0;
    for (const g of world.glyphs) if (g.ownerId === a.id) mine++;
    if (mine >= G.maxPerOwner) {
      const oldest = world.glyphs.findIndex((g) => g.ownerId === a.id && g.fuse < 0);
      if (oldest < 0) continue;
      fadeGlyph(world, oldest);
    }
    const g = { id: world.nextId(), ownerId: a.id, x, y, arm: G.arm, life: G.life, fuse: -1, trigger: G.trigger, blast: atk.radius, packet, telegraphId: 0 };
    world.glyphs.push(g);
    world.events.emit('glyph', { id: g.id, x, y, radius: g.blast, state: 'drawn' });
  }
}

function fadeGlyph(world: World, i: number): void {
  const g = world.glyphs[i];
  if (g.fuse >= 0) world.events.emit('telegraphCancel', { id: g.telegraphId });
  world.events.emit('glyph', { id: g.id, x: g.x, y: g.y, radius: g.blast, state: 'faded' });
  world.glyphs.splice(i, 1);
}

/** Removes every glyph (phase changes, boss death) or only those of one caster. */
export function clearGlyphs(world: World, ownerId = 0): void {
  for (let i = world.glyphs.length - 1; i >= 0; i--) if (!ownerId || world.glyphs[i].ownerId === ownerId) fadeGlyph(world, i);
}

function updateGlyphs(world: World, dt: number): void {
  const p = world.player;
  for (let i = world.glyphs.length - 1; i >= 0; i--) {
    const g = world.glyphs[i];
    if (g.fuse >= 0) {
      g.fuse -= dt;
      if (g.fuse > 0) continue;
      // The blast resolves where the player is when the fuse runs out: stepping clear in time avoids it.
      world.glyphs.splice(i, 1);
      world.events.emit('glyph', { id: g.id, x: g.x, y: g.y, radius: g.blast, state: 'struck' });
      if (p.alive && length(p.x - g.x, p.y - g.y) <= g.blast + p.radius && canReach(world.map, g.x, g.y, p)) applyDamage(world, p, g.packet);
      continue;
    }
    const owner = world.actorById(g.ownerId);
    g.life -= dt;
    if (!owner || g.life <= 0) {
      fadeGlyph(world, i);
      continue;
    }
    if (g.arm > 0) {
      g.arm -= dt;
      if (g.arm <= 0) world.events.emit('glyph', { id: g.id, x: g.x, y: g.y, radius: g.blast, state: 'armed' });
      continue;
    }
    if (!p.alive || length(p.x - g.x, p.y - g.y) > g.trigger + p.radius) continue;
    g.fuse = ENEMY_RULES.glyph.fuse;
    g.telegraphId = world.nextId();
    world.events.emit('telegraph', { id: g.telegraphId, kind: 'circle', x: g.x, y: g.y, radius: g.blast, angle: 0, arcDeg: 360, width: 0, duration: g.fuse, actorId: 0, sheltered: true });
    world.events.emit('glyph', { id: g.id, x: g.x, y: g.y, radius: g.blast, state: 'fused' });
  }
}

// ------------------------------------------------------------------ the chasm
/** True when a ground actor (alive, not flying) overlaps the tile, so the chasm must wait before opening there. */
function tileOccupied(world: World, idx: number): boolean {
  const map = world.map;
  const cx = (idx % map.width) + 0.5;
  const cy = ((idx / map.width) | 0) + 0.5;
  for (const a of world.actors) {
    if (!a.alive || a.def?.flying) continue;
    if (Math.abs(a.x - cx) < 0.5 + a.radius && Math.abs(a.y - cy) < 0.5 + a.radius) return true;
  }
  return false;
}

/** Floor or hazard tiles can open into the chasm (walls, doors, obstacles and wax never do). */
function riftable(t: number): boolean {
  return t === Tile.Floor || t === Tile.Hazard;
}

/**
 * Opens the chasm on the given tiles for `life` s. A tile under a ground actor waits until it is clear (it never
 * opens under anyone); tiles already open or not floor are skipped.
 */
export function openRift(world: World, tiles: readonly number[], life: number): void {
  const map = world.map;
  const opened: number[] = [];
  for (const idx of tiles) {
    if (!riftable(map.tiles[idx])) continue;
    if (tileOccupied(world, idx)) {
      if (!world.riftPending.some((p) => p.idx === idx)) world.riftPending.push({ idx, life });
      continue;
    }
    world.riftTiles.push({ idx, timer: life, was: map.tiles[idx] });
    map.tiles[idx] = Tile.Rift;
    opened.push(idx);
  }
  if (opened.length) riftChanged(world, opened, true);
}

function riftChanged(world: World, tiles: number[], opened: boolean): void {
  world.flow.invalidate();
  world.events.emit('rift', { tiles, opened });
  world.events.emit('arenaChanged', { room: world.map.roomOf[tiles[0]] });
}

/** A chasm open longer than this (s) belongs to the arena: only its owner's death closes it. */
const LASTING = 600;

/** Closes every chasm tile (and forgets pending ones) in room `room`, or everywhere when `room` is -1; `only`: just these tiles, unless they are the arena's own. */
export function closeRifts(world: World, room = -1, only?: readonly number[]): void {
  const map = world.map;
  const closed: number[] = [];
  for (let i = world.riftTiles.length - 1; i >= 0; i--) {
    const r = world.riftTiles[i];
    if (room >= 0 && map.roomOf[r.idx] !== room) continue;
    if (only && (r.timer > LASTING || !only.includes(r.idx))) continue;
    world.riftTiles.splice(i, 1);
    if (map.tiles[r.idx] === Tile.Rift) {
      map.tiles[r.idx] = r.was;
      closed.push(r.idx);
    }
  }
  for (let i = world.riftPending.length - 1; i >= 0; i--) {
    const { idx, life } = world.riftPending[i];
    if ((room < 0 || map.roomOf[idx] === room) && (!only || (life <= LASTING && only.includes(idx)))) world.riftPending.splice(i, 1);
  }
  if (closed.length) riftChanged(world, closed, false);
}

function updateRifts(world: World, dt: number): void {
  const map = world.map;
  if (world.riftPending.length) {
    let opened: number[] | null = null;
    for (let i = world.riftPending.length - 1; i >= 0; i--) {
      const p = world.riftPending[i];
      p.life -= dt;
      if (p.life <= 0 || !riftable(map.tiles[p.idx])) { world.riftPending.splice(i, 1); continue; }
      if (tileOccupied(world, p.idx)) continue;
      world.riftPending.splice(i, 1);
      world.riftTiles.push({ idx: p.idx, timer: p.life, was: map.tiles[p.idx] });
      map.tiles[p.idx] = Tile.Rift;
      (opened ??= []).push(p.idx);
    }
    if (opened) riftChanged(world, opened, true);
  }
  if (world.riftTiles.length === 0) return;
  let closed: number[] | null = null;
  for (let i = world.riftTiles.length - 1; i >= 0; i--) {
    const r = world.riftTiles[i];
    r.timer -= dt;
    if (r.timer > 0) continue;
    world.riftTiles.splice(i, 1);
    if (map.tiles[r.idx] === Tile.Rift) {
      map.tiles[r.idx] = r.was;
      (closed ??= []).push(r.idx);
    }
  }
  if (closed) riftChanged(world, closed, false);
}

/** Warns the given tiles, then opens the chasm on them after `delay` s, unless `stillValid` says otherwise. */
export function warnThenRift(world: World, room: Room, tiles: number[], delay: number, life: number, stillValid: () => boolean): void {
  if (tiles.length === 0) return;
  world.events.emit('arenaWarning', { room: room.index, tiles, duration: delay });
  world.addTimer(delay, () => {
    if (stillValid()) openRift(world, tiles, life);
  });
}

/**
 * The dash may cross the chasm but never ends over it: carry on along the dash for up to `dashCarry` m to reach
 * ground, else land back at (fallbackX, fallbackY), where the dash started. A cut under the hero opens the moment they
 * leave it, so the start may be chasm by then (KZS-080): the nearest ground to it takes them instead.
 */
export function settleAfterDash(world: World, a: Actor, dirX: number, dirY: number, fallbackX: number, fallbackY: number): void {
  const map = world.map;
  if (map.circleFree(a.x, a.y, a.radius, map.walkablePredicate)) return;
  const max = BOSS_RULES.unraveler.dashCarry;
  for (let d = 0.1; d <= max + 1e-6; d += 0.1) {
    const x = a.x + dirX * d;
    const y = a.y + dirY * d;
    if (!map.circleFree(x, y, a.radius, map.dashablePredicate)) break;
    if (map.circleFree(x, y, a.radius, map.walkablePredicate)) {
      a.x = x;
      a.y = y;
      return;
    }
  }
  // Landing back at the start: the dash's momentum is spent (no slide back toward the chasm).
  a.x = fallbackX;
  a.y = fallbackY;
  a.vx = 0;
  a.vy = 0;
  if (!map.circleFree(a.x, a.y, a.radius, map.walkablePredicate)) moveToGround(map, a);
}

/** Moves `a` to the nearest ground it could have dashed to in a straight line (never across a wall or a shut door). */
function moveToGround(map: TileMap, a: Actor): void {
  const { x, y } = a;
  const { radius, directions } = BOSS_RULES.unraveler.groundSearch;
  for (let d = 0.25; d <= radius; d += 0.25) {
    for (let i = 0; i < directions; i++) {
      const ang = (i / directions) * Math.PI * 2;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      if (!map.circleFree(x + dx * d, y + dy * d, a.radius, map.walkablePredicate)) continue;
      let open = true;
      for (let s = 0.5; s < d && open; s += 0.5) open = map.dashablePredicate(map.get(Math.floor(x + dx * s), Math.floor(y + dy * s)));
      if (!open) continue;
      a.x = x + dx * d;
      a.y = y + dy * d;
      return;
    }
  }
}

// ------------------------------------------------------------------ the Sovereign's throne
/**
 * During a reel, a player projectile within the throne's radius is pulled toward it (speed capped) and absorbed once
 * it reaches the throne. Returns true when it was absorbed. Allocation-free (runs per projectile per tick).
 */
export function reelProjectile(world: World, p: Projectile, dt: number): boolean {
  const T = BOSS_RULES.sovereign.throne;
  const h = world.heart;
  const dx = h.x - p.x;
  const dy = h.y - p.y;
  const d = length(dx, dy);
  if (d > T.reelRadius) return false;
  if (d <= T.absorbRadius) {
    h.eaten++;
    world.events.emit('reelAbsorb', { x: p.x, y: p.y });
    world.killProjectile(p);
    return true;
  }
  // Steer, don't pull: the velocity turns toward the throne at `reelTurn` per second (speed kept, capped). A plain
  // central pull conserves the projectile's angular momentum, so bolts passing to the side would orbit the throne
  // until they expired instead of being reeled in (seen in the reel benchmark).
  const sp = Math.min(length(p.vx, p.vy), T.reelMaxSpeed);
  const k = Math.min(1, T.reelTurn * dt);
  p.vx += ((dx / d) * sp - p.vx) * k;
  p.vy += ((dy / d) * sp - p.vy) * k;
  return false;
}

// ------------------------------------------------------------------ time bubbles
/** Forms a time bubble at (x, y) for `owner` (its oldest pops past `maxPerOwner`). */
export function addBubble(world: World, owner: Actor, x: number, y: number, radius: number): void {
  const cfg = ENEMY_RULES.bubble;
  let mine = 0;
  for (const b of world.bubbles) if (b.ownerId === owner.id) mine++;
  if (mine >= cfg.maxPerOwner) {
    const oldest = world.bubbles.findIndex((b) => b.ownerId === owner.id);
    popBubble(world, oldest);
  }
  const b: TimeBubble = { id: world.nextId(), sandId: 0, ownerId: owner.id, x, y, radius, life: cfg.life };
  world.bubbles.push(b);
  world.events.emit('bubble', { id: b.id, x, y, radius, formed: true });
}

function popBubble(world: World, i: number): void {
  const b = world.bubbles[i];
  world.bubbles.splice(i, 1);
  if (b.sandId) world.events.emit('telegraphCancel', { id: b.sandId });
  world.events.emit('bubble', { id: b.id, x: b.x, y: b.y, radius: b.radius, formed: false });
}

/** True when (x, y) lies inside a time bubble. */
export function inBubble(world: World, x: number, y: number): boolean {
  for (const b of world.bubbles) if ((x - b.x) ** 2 + (y - b.y) ** 2 <= b.radius * b.radius) return true;
  return false;
}

function updateBubbles(world: World, dt: number): void {
  for (let i = world.bubbles.length - 1; i >= 0; i--) {
    const b = world.bubbles[i];
    b.life -= dt;
    const owner = world.actorById(b.ownerId);
    if (!b.sandId && owner && b.life <= ENEMY_RULES.bubble.sandWarn + dt) warnSand(world, b);
    if (b.life > 0 && owner) continue;
    if (owner) { b.sandId = 0; dropSand(world, b, owner); }
    popBubble(world, i);
  }
}

// ------------------------------------------------------------------ Thornveil's root trail
/**
 * A root patch bursts up at (x, y) for BOSS_RULES.warden.trail.life s. The pool holds `max` patches: when all are
 * live, the oldest (least life left) withers to make room.
 */
export function addRootPatch(world: World, x: number, y: number): void {
  const T = BOSS_RULES.warden.trail;
  let slot = world.rootPatches[0];
  for (const r of world.rootPatches) {
    if (r.life <= 0) { slot = r; break; }
    if (r.life < slot.life) slot = r;
  }
  if (slot.life > 0) world.events.emit('rootPatch', { id: slot.id, x: slot.x, y: slot.y, radius: slot.radius, raised: false });
  slot.id = world.nextId();
  slot.x = x;
  slot.y = y;
  slot.radius = T.radius;
  slot.life = T.life;
  world.events.emit('rootPatch', { id: slot.id, x, y, radius: slot.radius, raised: true });
}

/** True when (x, y) lies inside a live root patch (the player's hazard check, every tick: no allocation). */
export function inRootPatch(world: World, x: number, y: number): boolean {
  // By index: V8 kept compiling and throwing away the iterator over these mostly empty slots.
  for (let i = 0; i < world.rootPatches.length; i++) {
    const r = world.rootPatches[i];
    if (r.life <= 0) continue;
    const dx = x - r.x;
    const dy = y - r.y;
    if (dx * dx + dy * dy <= r.radius * r.radius) return true;
  }
  return false;
}

/** Withers every live root patch at once (Thornveil slain). */
export function clearRootPatches(world: World): void {
  for (const r of world.rootPatches) {
    if (r.life <= 0) continue;
    r.life = 0;
    world.events.emit('rootPatch', { id: r.id, x: r.x, y: r.y, radius: r.radius, raised: false });
  }
}

function updateRootPatches(world: World, dt: number): void {
  for (let i = 0; i < world.rootPatches.length; i++) {
    const r = world.rootPatches[i];
    if (r.life <= 0) continue;
    r.life -= dt;
    if (r.life <= 0) world.events.emit('rootPatch', { id: r.id, x: r.x, y: r.y, radius: r.radius, raised: false });
  }
}

export function updateArena(world: World, dt: number): void {
  updateRootPatches(world, dt);
  if (world.waves.length) updateRingWaves(world, dt);
  if (world.glyphs.length) updateGlyphs(world, dt);
  if (world.bubbles.length) updateBubbles(world, dt);
  if (world.riftTiles.length || world.riftPending.length) updateRifts(world, dt);
  updateWax(world, dt);
}
