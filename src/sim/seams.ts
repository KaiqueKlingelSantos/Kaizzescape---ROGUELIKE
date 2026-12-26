import { applyDamage } from '../combat/damage';
import { length } from '../core/math';
import { BOSS_RULES } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import { Tile } from '../world/tilemap';
import { closeRifts, hostilePacket, openRift } from './arena';
import { bossRoom } from './bossRules';
import { ruleState } from './enemyRules';
import { hasLineOfSight, touchesStrip } from './motion';
import type { Actor, AIState, Patch, Seam } from './types';
import type { World } from './world';

/**
 * The Unraveler's seams (docs/enemy-boss-overhaul/DESFIADOR.md): a cut is not over when it lands. The boss goes in by one
 * seam and comes out of another (`seam`), cuts out the ground the player stands on (`patch`) and pulls every open cut shut
 * at once (`stitch`).
 */
const U = BOSS_RULES.unraveler;
/** Where a patch can stay sewn on: the middle of a side or a corner, counter-clockwise from east. */
const HOLDS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;

// ------------------------------------------------------------------ the passage
/** The open chasm tile the passage comes out of (map index), nearest to `passage.ideal` m from the player; -1 without one. */
export function passageExit(world: World, a: Actor): number {
  const { map, player: p } = world, [lo, hi] = U.passage.near;
  let best = -1, off = 1e9;
  for (const r of world.riftTiles) {
    if (map.roomOf[r.idx] !== a.roomIndex) continue;
    const x = (r.idx % map.width) + 0.5, y = ((r.idx / map.width) | 0) + 0.5, d = length(x - p.x, y - p.y), k = Math.abs(d - U.passage.ideal);
    if (d < lo || d > hi || k >= off || !hasLineOfSight(map, x, y, p.x, p.y)) continue;
    best = r.idx;
    off = k;
  }
  return best;
}

/** It dives: the seam it will come out of stirs for the first part of the windup. */
export function beginPassage(world: World, a: Actor, ai: AIState): void {
  const idx = passageExit(world, a), { exit } = ruleState(a), w = world.map.width;
  exit.x = idx < 0 ? a.x : (idx % w) + 0.5;
  exit.y = idx < 0 ? a.y : ((idx / w) | 0) + 0.5;
  exit.at = ai.timer * (1 - U.passage.sign / ai.attack!.telegraph);
  ai.extraTelegraphs = 1;
  world.events.emit('telegraph', { id: ai.telegraphId, kind: 'ring', x: exit.x, y: exit.y, radius: a.radius, angle: 0, arcDeg: 0, width: 0, duration: ai.timer - exit.at, actorId: 0 });
  world.events.emit('seam', { actorId: a.id, state: 'dive', x: exit.x, y: exit.y, fromX: a.x, fromY: a.y });
}

function risePassage(world: World, a: Actor, ai: AIState): void {
  const { exit } = ruleState(a), p = world.player, fromX = a.x, fromY = a.y;
  a.x = exit.x;
  a.y = exit.y;
  a.vx = a.vy = 0;
  exit.at = -ai.timer;
  a.facing = Math.atan2(p.y - a.y, p.x - a.x);
  ai.dirX = Math.cos(a.facing);
  ai.dirY = Math.sin(a.facing);
  const atk = ai.attack!;
  world.events.emit('telegraph', { id: ai.telegraphId + 1, kind: 'cone', x: a.x, y: a.y, radius: atk.radius, angle: a.facing, arcDeg: atk.arcDeg, width: 0, duration: ai.timer, actorId: a.id, sheltered: true });
  world.events.emit('seam', { actorId: a.id, state: 'rise', x: a.x, y: a.y, fromX, fromY });
}

// ------------------------------------------------------------------ the patch
/** Which hold leads straight from the player to ground outside the outline (index in HOLDS); -1: none. */
export function patchHold(world: World): number {
  const { map, player: p } = world, out = U.patch.half + 2, px = Math.floor(p.x) + 0.5, py = Math.floor(p.y) + 0.5;
  // The one behind the player first: leaving is seldom through what they were facing.
  const behind = Math.round((p.facing + Math.PI) / (Math.PI / 4));
  for (let k = 0; k < 8; k++) {
    const h = (behind + (k % 2 ? -(k + 1) / 2 : k / 2) + 16) % 8, [gx, gy] = HOLDS[h];
    let free = true;
    for (let d = 0; d <= out && free; d += 0.4) free = map.circleFree(px + gx * d, py + gy * d, p.radius, map.walkablePredicate);
    if (free) return h;
  }
  return -1;
}

/** True for the outline tile (dx, dy) from the middle when it is part of the hold. */
const held = (dx: number, dy: number, gateX: number, gateY: number, r: number): boolean => Math.max(Math.abs(dx - gateX * r), Math.abs(dy - gateY * r)) <= 1;

/** Draws the outline round the player, one hold left alone. Returns the number of warnings after the first. */
export function beginPatch(world: World, a: Actor, ai: AIState): number {
  const h = patchHold(world), p = world.player, r = U.patch.half + 1;
  if (h < 0) return 0;
  const [gateX, gateY] = HOLDS[h], x = Math.floor(p.x), y = Math.floor(p.y);
  ruleState(a).patch = { x, y, gateX, gateY, id: 0, outline: [] };
  let n = 0;
  // One strip a run of outline tiles; the rows take the corners.
  for (const rows of [true, false]) for (const s of [-1, 1]) {
    const end = rows ? r : r - 1;
    for (let i = -end, from = -end; i <= end + 1; i++) {
      if (i <= end && !held(rows ? i : s * r, rows ? s * r : i, gateX, gateY, r)) continue;
      if (i > from) world.events.emit('telegraph', {
        id: n++ === 0 ? ai.telegraphId : world.nextId(), kind: 'line', x: x + (rows ? from : s * r + 0.5), y: y + (rows ? s * r + 0.5 : from),
        radius: i - from, angle: rows ? 0 : Math.PI / 2, arcDeg: 0, width: 1, duration: ai.timer, actorId: 0,
      });
      from = i + 1;
    }
  }
  return n - 1;
}

/** The outline is cut: the ground inside hangs by its hold until the active time ends. */
export function cutPatch(world: World, a: Actor, ai: AIState): void {
  const patch = ruleState(a).patch, room = bossRoom(world, a), { map } = world, { half, life } = U.patch, r = half + 1;
  if (!patch || !room) return;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || held(dx, dy, patch.gateX, patch.gateY, r)) continue;
    const idx = (patch.y + dy) * map.width + patch.x + dx;
    if (map.inBounds(patch.x + dx, patch.y + dy) && map.roomOf[idx] === room.index) patch.outline.push(idx);
  }
  openRift(world, patch.outline, ai.timer + life);
  patch.id = world.nextId();
  world.events.emit('telegraph', { id: patch.id, kind: 'line', x: patch.x - half, y: patch.y + 0.5, radius: 2 * half + 1, angle: 0, arcDeg: 0, width: 2 * half + 1, duration: ai.timer, actorId: 0, wide: true });
  world.events.emit('patch', { actorId: a.id, state: 'cut', x: patch.x, y: patch.y, seconds: ai.timer });
  world.events.emit('shake', { trauma: 0.22 });
}

/** The ground inside goes. Nobody falls: whoever stands there is struck once and left on a scrap of it. */
function dropPatch(world: World, a: Actor, patch: Patch, atk: AttackDef): void {
  const room = bossRoom(world, a), { map, player: p } = world, { half, life } = U.patch, tiles: number[] = [];
  ruleState(a).patch = null;
  for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
    const idx = (patch.y + dy) * map.width + patch.x + dx;
    if (map.inBounds(patch.x + dx, patch.y + dy) && map.roomOf[idx] === room?.index) tiles.push(idx);
  }
  if (p.alive && Math.max(Math.abs(p.x - patch.x - 0.5), Math.abs(p.y - patch.y - 0.5)) <= half + 0.5) applyDamage(world, p, hostilePacket(a, atk.damage));
  openRift(world, tiles, life);
  world.events.emit('patch', { actorId: a.id, state: 'fall', x: patch.x, y: patch.y, seconds: life });
  world.events.emit('shake', { trauma: 0.4 });
}

/** Withdraws a patch not yet dropped: its outline is sewn back. */
export function releasePatch(world: World, a: Actor): void {
  const patch = a.rule?.patch;
  if (!patch) return;
  a.rule!.patch = null;
  if (patch.id) world.events.emit('telegraphCancel', { id: patch.id });
  closeRifts(world, a.roomIndex, patch.outline);
  world.events.emit('patch', { actorId: a.id, state: 'cancel', x: patch.x, y: patch.y, seconds: 0 });
}

// ------------------------------------------------------------------ the drawn stitch
/** A cut left this seam open. */
export function rememberSeam(world: World, a: Actor, x1: number, y1: number, life: number, tiles: number[]): void {
  const { seams } = ruleState(a);
  for (let i = seams.length - 1; i >= 0; i--) if (seams[i].until <= world.time) seams.splice(i, 1);
  seams.push({ x: a.x, y: a.y, angle: Math.atan2(y1 - a.y, x1 - a.x), length: length(x1 - a.x, y1 - a.y), until: world.time + life, tiles });
}

/** Seams that will still be open `seconds` from now. */
export function openSeams(world: World, a: Actor, seconds: number): number {
  let n = 0;
  for (const s of a.rule?.seams ?? []) if (s.until > world.time + seconds) n++;
  return n;
}

/** The threads go tight along the newest open cuts. Returns the number of warnings after the first. */
export function beginStitch(world: World, a: Actor, ai: AIState): number {
  const st = ruleState(a);
  st.sewn = st.seams.filter((s) => s.until > world.time + ai.timer).slice(-U.stitch.max);
  st.sewn.forEach((s, i) => world.events.emit('telegraph', {
    id: i === 0 ? ai.telegraphId : world.nextId(), kind: 'line', x: s.x, y: s.y, radius: s.length, angle: s.angle, arcDeg: 0, width: 2 * U.stitch.reach, duration: ai.timer, actorId: 0, wide: true,
  }));
  return Math.max(0, st.sewn.length - 1);
}

export function pullStitch(world: World, a: Actor, atk: AttackDef): void {
  const st = ruleState(a), p = world.player, width = 2 * U.stitch.reach;
  if (p.alive && st.sewn.some((s) => touchesStrip(p.x, p.y, p.radius, s.x, s.y, s.angle, s.length, width))) applyDamage(world, p, hostilePacket(a, atk.damage));
  for (const s of st.sewn) {
    closeRifts(world, a.roomIndex, s.tiles);
    world.events.emit('lineStrike', { x: s.x, y: s.y, angle: s.angle, length: s.length, width, by: a.def!.id });
  }
  st.seams = st.seams.filter((s: Seam) => !st.sewn.includes(s));
  st.sewn = [];
  world.events.emit('shake', { trauma: 0.35 });
}

// ------------------------------------------------------------------ every tick
export function updateSeams(world: World, a: Actor, dt: number): void {
  const ai = a.ai!, st = a.rule, kind = ai.attack?.kind;
  if (!st) return;
  if (ai.state === 'windup' && kind === 'seam' && st.exit.at > 0 && ai.timer - dt < st.exit.at) risePassage(world, a, ai);
  if (!st.patch) return;
  if (kind === 'patch' && ai.state === 'recover') dropPatch(world, a, st.patch, ai.attack!);
  else if (kind !== 'patch' || (ai.state !== 'windup' && ai.state !== 'active')) releasePatch(world, a);
}

/** True when a choice of the Unraveler's makes sense now. */
export function seamReady(world: World, a: Actor, atk: AttackDef): boolean {
  switch (atk.kind) {
    case 'seam': return passageExit(world, a) >= 0;
    case 'patch': return world.map.get(Math.floor(world.player.x), Math.floor(world.player.y)) === Tile.Floor && patchHold(world) >= 0;
    case 'stitch': return openSeams(world, a, atk.telegraph) >= U.stitch.least;
    default: return true;
  }
}
