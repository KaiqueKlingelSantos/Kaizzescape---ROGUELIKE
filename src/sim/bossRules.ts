import { HOUND_RING, surround, updateRain } from './duel';
import { BOSS_RULES, ROOMS } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import type { Room } from '../world/dungeon';
import { Tile } from '../world/tilemap';
import { DELIVERY_KINDS, SIGIL_BY_ID, type DeliveryKind } from '../data/sigils';
import { compileLoom, type CompileResult } from '../magic/compiler';
import { length } from '../core/math';
import { moveActor } from './motion';
import { applyDamage } from '../combat/damage';
import {
  addRootPatch, clearRootPatches, closeRifts, hazardFraction, hostilePacket, launchRingWave, lowerWax, nearRoomDoor, openRift, raiseWax, tilesAlong,
  warnThenHazard, warnThenRift,
} from './arena';
import { cancelTelegraphs, releaseToken } from './enemyAI';
import { ruleState } from './enemyRules';
import { DMG_DOT, DMG_REACTION, TEAM_ENEMY, type Actor, type DamagePacket, type EchoEntry, type EchoState, type Shelf } from './types';
import { closeBook, openBook, tearPage, updatePage } from './library';
import { dismissCourt, forgive, oweThreads, updateCourt, updateOwed } from './decrees';
import { noHabits, updateHabits, watchPlayer } from './habits';
import { releasePatch, rememberSeam, updateSeams } from './seams';
import { isTwin } from './twins';
import type { World } from './world';

/**
 * Boss rule modules (docs/specs/CONTENT_EXPANSION.md §3.3). The shared phase machine (HP thresholds,
 * transition invulnerability, threat clearing) lives in rooms.ts; each boss adds its arena change per phase
 * and its own rules here, selected by `def.boss.rules`.
 *
 * - warden (Thornveil): thornbramble grows along the arena edge in phases 2 and 3; its Rootwall splits the arena with
 *   one gap (phases 1–2); in phase 3 it uproots, chases and trails root patches that act as the biome hazard.
 * - morvane: phase 2 floods half of the arena; phase 3 replays recorded impacts as echoes.
 * - waxTwins: two actors share phases; phase 2 melts slowing puddles near the player; phase 3 the twins stand
 *   back to back at the center. A twin put out relights unless the other is put out within the snuff window.
 * - hemora: phase 2 forms Blood Hounds from her cape; phase 3 raises a shrinking maze of blood walls; Ice hits
 *   coagulate her cape and, at enough charges, break her guard (stagger + exposed core).
 * - archivist: grimoire reads rotate and can be interrupted with damage (stagger + exposed core), which tears the page out
 *   (sim/library.ts: footnotes, ruled lines, the correction and the turned page live there too); phase 2 copies
 *   the player's most-used delivery; phase 3 raises walking shelves that block movement and line of sight.
 * - unraveler: cuts leave a chasm for a while; phase 2 opens a cross of chasm that splits the arena into islands
 *   (the dash crosses it); phase 3 severs the Loom slot the player marks for a while.
 * - sovereign (the Hollow Sovereign, two actors): the Crown takes damage only while its Mantle is open; the Mantle
 *   falls open at 0 guard and re-knits. Phase 2 lowers a throne whose reel steers the player's projectiles in; phase 3
 *   a hand of threads closes the arena ring by ring.
 * - echo (Your Echo, the Void rift): casts copies of the player's Loom in order (phase 1), of the previous run's Loom
 *   (phase 2), of both interleaved (phase 3, where it also copies the player's dash); it dashes after its casts and
 *   hesitates after every dash with its core exposed.
 */

export function bossRoom(world: World, boss: Actor): Room | null {
  return boss.roomIndex >= 0 ? world.floor.rooms[boss.roomIndex] : null;
}

/** The other half of a two-actor boss, alive or snuffed (null otherwise). */
export function pairPartner(world: World, boss: Actor): Actor | null {
  const pair = boss.def?.boss?.pair;
  if (!pair) return null;
  for (const a of world.actors) if (a.alive && a.def?.id === pair) return a;
  return null;
}

// ------------------------------------------------------------------ phases
/** Arena change and rule setup when `boss` enters `boss.phase` (called once per phase change). */
export function onBossPhase(world: World, boss: Actor): void {
  const room = bossRoom(world, boss);
  if (!room) return;
  switch (boss.def?.boss?.rules) {
    case 'warden':
      thornRing(world, room, boss.phase === 2 ? 2 : 3);
      if (boss.phase === boss.def.boss.uproot?.phase) uproot(world, boss);
      break;
    case 'morvane':
      if (boss.phase === 2) flood(world, room);
      // The hush waits until the player has heard the last phrase.
      else if (boss.phase === 3) boss.ai?.cooldowns.set('atk.hush', world.time + ROOMS.bossTransition + BOSS_RULES.morvane.hush.after);
      break;
    case 'hemora':
      if (boss.phase === 2) surround(world, boss, 'enemy.blood_hound', BOSS_RULES.hemora.hounds, HOUND_RING);
      else if (boss.phase === 3) {
        raiseMaze(world, room, boss);
        boss.ai?.cooldowns.set('atk.nine_watches', world.time + ROOMS.bossTransition + BOSS_RULES.hemora.watches.after);
      }
      break;
    case 'archivist':
      closeBook(world, boss);
      openBook(world, boss);
      if (boss.phase === 2) copyDelivery(world, boss);
      else if (boss.phase === 3) raiseShelves(world, room, boss);
      break;
    case 'unraveler':
      releasePatch(world, boss);
      if (boss.phase === 2) openCross(world, room, boss);
      break;
    case 'echo': beginRepertoire(world, boss); break;
    case 'sovereign':
      // The throne belongs to the Crown even if a phase is ever started from the Mantle (dev staging).
      forgive(world);
      if (boss.phase === 2) lowerThrone(world, room, isMantle(boss) ? pairPartner(world, boss) ?? boss : boss);
      else if (boss.phase === 3) world.heart.closeTimer = BOSS_RULES.sovereign.close.first;
      break;
    case 'waxTwins':
      if (boss.phase === 2) {
        ruleState(boss).puddleTimer = 0.5;
      } else if (boss.phase === 3) {
        fuseTwins(world, room, boss);
      }
      break;
    default: break;
  }
}

/** Thornveil: a ring of thornbramble `width` tiles deep along the arena edge, warned before it lands. */
function thornRing(world: World, room: Room, width: number): void {
  const map = world.map;
  const tiles: number[] = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const edge = Math.min(x - room.x, room.x + room.w - 1 - x, y - room.y, room.y + room.h - 1 - y);
      if (edge >= width || map.get(x, y) !== Tile.Floor) continue;
      if (nearRoomDoor(room, x, y, 3)) continue;
      tiles.push(y * map.width + x);
    }
  }
  warnThenHazard(world, room, tiles, ROOMS.bossTransition * 0.85);
}

/** Thornveil tears its roots free: from now on locomotion uses BossConfig.uproot and it trails root patches. */
function uproot(world: World, boss: Actor): void {
  ruleState(boss).trailSet = false;
  // His climax waits until the player has met him loose.
  boss.ai?.cooldowns.set('atk.last_lantern', world.time + ROOMS.bossTransition + BOSS_RULES.warden.lanterns.after);
  world.events.emit('uproot', { actorId: boss.id, x: boss.x, y: boss.y });
}

/**
 * Plans a Rootwall as its windup starts: the room's floor tiles on the line through the arena center (north–south and
 * east–west in turn), minus one gap of `gap` consecutive tiles placed at random (AI stream) where no gap tile lies within
 * `gapDoorClearance` tiles of a door. Emits one line telegraph per run of wall tiles (the first with `id`, the others
 * with the ids right after it) and returns how many it emitted.
 */
export function planRootwall(world: World, boss: Actor, id: number, duration: number): number {
  const st = ruleState(boss);
  st.wallTiles.length = 0;
  const room = bossRoom(world, boss);
  if (!room) return 0;
  const R = BOSS_RULES.warden.rootwall;
  const map = world.map;
  const vertical = st.wallAxis === 0;
  st.wallAxis = vertical ? 1 : 0;
  // Floor tiles along the line and their positions along it (solid tiles already block and are left out).
  const line: number[] = [];
  const along: number[] = [];
  const n = vertical ? room.h : room.w;
  for (let k = 0; k < n; k++) {
    const x = vertical ? room.cx : room.x + k;
    const y = vertical ? room.y + k : room.cy;
    if (map.get(x, y) !== Tile.Floor) continue;
    line.push(y * map.width + x);
    along.push(k);
  }
  const starts: number[] = [];
  for (let i = 0; i + R.gap <= line.length; i++) {
    if (along[i + R.gap - 1] - along[i] !== R.gap - 1) continue;
    let clear = true;
    for (let j = i; j < i + R.gap && clear; j++) {
      if (nearRoomDoor(room, line[j] % map.width, (line[j] / map.width) | 0, R.gapDoorClearance)) clear = false;
    }
    if (clear) starts.push(i);
  }
  const gapAt = starts.length ? starts[Math.floor(world.rngAi.next() * starts.length)] : -1;
  let emitted = 0;
  let runFrom = -1;
  for (let i = 0; i <= line.length; i++) {
    const wall = i < line.length && (gapAt < 0 || i < gapAt || i >= gapAt + R.gap);
    if (wall) st.wallTiles.push(line[i]);
    const continues = wall && runFrom >= 0 && along[i] === along[i - 1] + 1;
    if (wall && runFrom < 0) { runFrom = i; continue; }
    if (continues) continue;
    if (runFrom >= 0) {
      // Close the run [runFrom, i - 1]: a line telegraph one tile wide along it.
      const a0 = along[runFrom];
      const len = along[i - 1] - a0 + 1;
      world.events.emit('telegraph', {
        id: emitted === 0 ? id : world.nextId(), kind: 'line', duration, actorId: 0, arcDeg: 0, width: 1, radius: len,
        x: vertical ? room.cx + 0.5 : room.x + a0, y: vertical ? room.y + a0 : room.cy + 0.5, angle: vertical ? Math.PI / 2 : 0,
      });
      emitted++;
    }
    runFrom = wall ? i : -1;
  }
  return emitted;
}

/** True when the actor's circle overlaps any of the tiles (the same test raiseWax uses to keep walls off actors). */
function touchesTiles(world: World, a: Actor, tiles: readonly number[]): boolean {
  const w = world.map.width;
  for (const idx of tiles) {
    if (Math.abs(a.x - ((idx % w) + 0.5)) < 0.5 + a.radius && Math.abs(a.y - (((idx / w) | 0) + 0.5)) < 0.5 + a.radius) return true;
  }
  return false;
}

/**
 * The Rootwall rises. A player on its line takes the attack's damage and is shoved clear of it first (to the side they
 * stand on, else the other); tiles still under an actor wait and rise once it steps off. The wall stands
 * `rootwall.life` s (the shared wax timers lower it).
 */
export function raiseRootwall(world: World, boss: Actor, atk: AttackDef): void {
  const st = ruleState(boss);
  if (st.wallTiles.length === 0) return;
  const R = BOSS_RULES.warden.rootwall;
  const p = world.player;
  if (p.alive && touchesTiles(world, p, st.wallTiles)) {
    applyDamage(world, p, hostilePacket(boss, atk, atk.damage, atk.strikeElement ?? 'nature'));
    shoveOffLine(world, p, st.wallTiles, R.shoveMargin);
  }
  const raised = raiseWax(world, st.wallTiles, R.life);
  st.wallEnd = world.time + R.life;
  st.wallRaised = raised;
  st.wallPending = st.wallTiles.filter((idx) => !raised.includes(idx));
  world.events.emit('rootwall', { actorId: boss.id, tiles: raised, raised: true });
}

/** Moves `a` off a straight line of tiles, perpendicular to it, to `margin` m beyond its edge. */
function shoveOffLine(world: World, a: Actor, tiles: readonly number[], margin: number): void {
  const w = world.map.width;
  const vertical = tiles.length < 2 || tiles[0] % w === tiles[1] % w;
  const centre = vertical ? (tiles[0] % w) + 0.5 : ((tiles[0] / w) | 0) + 0.5;
  const pos = vertical ? a.x : a.y;
  const clear = 0.5 + a.radius + margin;
  const first = pos >= centre ? 1 : -1;
  for (const side of [first, -first]) {
    const d = centre + side * clear - (vertical ? a.x : a.y);
    moveActor(world.map, a, vertical ? d : 0, vertical ? 0 : d);
    if (!touchesTiles(world, a, tiles)) break;
  }
  world.events.emit('shoved', { actorId: a.id, x: a.x, y: a.y });
}

/** Thornveil every tick: wall tiles waiting under an actor rise once free; uprooted, it trails root patches. */
function updateWarden(world: World, boss: Actor): void {
  const st = boss.rule;
  if (st) {
    if (st.wallPending.length) risePendingWall(world, boss, st.wallPending);
    if (st.wallRaised.length && world.time >= st.wallEnd) {
      st.wallRaised = [];
      world.events.emit('rootwall', { actorId: boss.id, tiles: [], raised: false });
    }
  }
  const up = boss.def!.boss!.uproot;
  if (up && boss.phase >= up.phase && boss.ai?.state !== 'transition') updateTrail(world, boss);
}

function risePendingWall(world: World, boss: Actor, pending: number[]): void {
  const st = ruleState(boss);
  const left = st.wallEnd - world.time;
  if (left <= BOSS_RULES.warden.rootwall.life * 0.1) {
    pending.length = 0;
    return;
  }
  // Allocation-free check first: raiseWax runs (and allocates) only when a waiting tile is actually free.
  const w = world.map.width;
  let free = false;
  for (const idx of pending) {
    let taken = false;
    const cx = (idx % w) + 0.5;
    const cy = ((idx / w) | 0) + 0.5;
    for (const a of world.actors) {
      if (a.alive && Math.abs(a.x - cx) < 0.5 + a.radius && Math.abs(a.y - cy) < 0.5 + a.radius) { taken = true; break; }
    }
    if (!taken) { free = true; break; }
  }
  if (!free) return;
  const raised = raiseWax(world, pending, left);
  for (const idx of raised) st.wallRaised.push(idx);
  st.wallPending = pending.filter((idx) => !raised.includes(idx) && world.map.tiles[idx] === Tile.Floor);
  if (raised.length) world.events.emit('rootwall', { actorId: boss.id, tiles: raised, raised: true });
}

/** A root patch every `trail.spacing` m Thornveil moves, never within `trail.doorClearance` tiles of a door. */
function updateTrail(world: World, boss: Actor): void {
  const st = ruleState(boss);
  const T = BOSS_RULES.warden.trail;
  if (!st.trailSet) {
    st.trailX = boss.x;
    st.trailY = boss.y;
    st.trailSet = true;
    return;
  }
  if (length(boss.x - st.trailX, boss.y - st.trailY) < T.spacing) return;
  st.trailX = boss.x;
  st.trailY = boss.y;
  const room = bossRoom(world, boss);
  if (room && nearRoomDoor(room, Math.floor(boss.x), Math.floor(boss.y), T.doorClearance)) return;
  addRootPatch(world, boss.x, boss.y);
}

/** Thornveil slain: its Rootwall and root patches go at once, so nothing stands between the player and the exit. */
export function onWardenKilled(world: World, boss: Actor): void {
  const st = boss.rule;
  if (st) {
    lowerWax(world, st.wallRaised);
    st.wallRaised = [];
    st.wallPending.length = 0;
    world.events.emit('rootwall', { actorId: boss.id, tiles: [], raised: false });
  }
  clearRootPatches(world);
}

/** Morvane: black water floods the west or east half of the arena (AI stream picks the side). */
function flood(world: World, room: Room): void {
  const map = world.map;
  const west = world.rngAi.next() < 0.5;
  const mid = room.x + room.w / 2;
  const tiles: number[] = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if (map.get(x, y) !== Tile.Floor) continue;
      if (west ? x + 0.5 >= mid : x + 0.5 < mid) continue;
      if (nearRoomDoor(room, x, y, 3)) continue;
      tiles.push(y * map.width + x);
    }
  }
  warnThenHazard(world, room, tiles, ROOMS.bossTransition * 0.85);
}

/** Wax Twins phase 3: both walk to the room center and hold there, back to back. */
function fuseTwins(world: World, room: Room, boss: Actor): void {
  const off = BOSS_RULES.waxTwins.fuseOffset;
  const cx = room.cx + 0.5;
  const cy = room.cy + 0.5;
  for (const t of [boss, pairPartner(world, boss)]) {
    if (!t?.ai) continue;
    const left = t.def?.id === 'enemy.wax_ember';
    t.ai.anchored = true;
    t.ai.anchorX = cx + (left ? -off : off);
    t.ai.anchorY = cy;
  }
}

// ------------------------------------------------------------------ Hemora
/** Chebyshev distance of a tile from the room center (the maze rings are squares). */
function ringDist(room: Room, x: number, y: number): number {
  return Math.max(Math.abs(x - room.cx), Math.abs(y - room.cy));
}

/**
 * Phase 3: two square rings of blood walls rise around the arena center, the outer one open to the north and
 * south, the inner one to the east and west. Walls never rise on an actor (raiseWax skips those tiles) nor near
 * a door. Each shrink step warns its tiles and turns them to Bloodfont exactly at `step.at` s; the inner ring
 * falls with the second step.
 */
function raiseMaze(world: World, room: Room, boss: Actor): void {
  const cfg = BOSS_RULES.hemora.maze;
  const map = world.map;
  cfg.rings.forEach((r, k) => {
    const outer = k === 0;
    const tiles: number[] = [];
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        if (ringDist(room, x, y) !== r || map.get(x, y) !== Tile.Floor) continue;
        // Openings: the outer ring's in the middle of its north and south sides, the inner ring's east and west.
        const opening = outer ? Math.abs(y - room.cy) === r && Math.abs(x - room.cx) <= cfg.gapHalf
                              : Math.abs(x - room.cx) === r && Math.abs(y - room.cy) <= cfg.gapHalf;
        if (opening || nearRoomDoor(room, x, y, cfg.doorClearance)) continue;
        tiles.push(y * map.width + x);
      }
    }
    // The outer ring stands until she falls (meltRoomWax melts it); the inner one falls at the last step.
    raiseWax(world, tiles, outer ? 9999 : cfg.steps[cfg.steps.length - 1].at);
  });
  world.events.emit('maze', { room: room.index, step: 0 });
  cfg.steps.forEach((step, i) => {
    world.addTimer(Math.max(0, step.at - cfg.warn), () => {
      if (!boss.alive || boss.phase < 3) return;
      const tiles: number[] = [];
      for (let y = room.y; y < room.y + room.h; y++) {
        for (let x = room.x; x < room.x + room.w; x++) {
          if (ringDist(room, x, y) <= step.beyond || map.get(x, y) !== Tile.Floor) continue;
          if (nearRoomDoor(room, x, y, 3)) continue;
          tiles.push(y * map.width + x);
        }
      }
      warnThenHazard(world, room, tiles, cfg.warn);
      world.events.emit('maze', { room: room.index, step: i + 1 });
    });
  });
}

/** A boss that raised walls fell: every wall in its room melts at once so the way to the exit is open. */
export function meltRoomWax(world: World, boss: Actor): void {
  const room = bossRoom(world, boss);
  if (!room) return;
  const map = world.map;
  for (const w of world.waxTiles) if (map.roomOf[w.idx] === room.index) w.timer = Math.min(w.timer, 0.3);
}

/**
 * Ice coagulates Hemora's cape: each player hit carrying Ice adds a charge (charges reset after
 * `coagulateWindow` s without one). At `coagulateHits` her guard breaks, at most once per `breakCooldown` s.
 */
export function onHemoraHit(world: World, boss: Actor, p: DamagePacket): void {
  if (p.flags & (DMG_DOT | DMG_REACTION) || !p.elements.includes('ice')) return;
  const cfg = BOSS_RULES.hemora;
  const st = ruleState(boss);
  if (world.time - st.coagAt > cfg.coagulateWindow) st.coag = 0;
  st.coagAt = world.time;
  st.coag = Math.min(cfg.coagulateHits, st.coag + 1);
  world.events.emit('coagulate', { actorId: boss.id, charges: st.coag, max: cfg.coagulateHits });
  if (st.coag < cfg.coagulateHits || world.time < st.breakReadyAt || !boss.ai || boss.ai.state === 'transition') return;
  st.coag = 0;
  st.breakReadyAt = world.time + cfg.breakCooldown;
  const ai = boss.ai;
  if (ai.state === 'windup' || ai.state === 'active') cancelTelegraphs(world, ai);
  releaseToken(world, boss);
  ai.state = 'stagger';
  ai.timer = cfg.breakStagger;
  ai.attack = null;
  ai.chainLeft = 0;
  boss.coreExposed = Math.max(boss.coreExposed, cfg.breakCore);
  world.events.emit('guardBreak', { actorId: boss.id, x: boss.x, y: boss.y });
  world.events.emit('bossCore', { exposed: true });
  world.events.emit('coagulate', { actorId: boss.id, charges: 0, max: cfg.coagulateHits });
}

// ------------------------------------------------------------------ the Archivist
/** A grimoire read started: the rotation advances and the grimoire starts to fill from empty. */
export function onArchivistRead(world: World, boss: Actor, atk: AttackDef): void {
  const st = ruleState(boss);
  let school = 0;
  for (const x of boss.def!.attacks) {
    if (x === atk) break;
    if (x.grimoire) school++;
  }
  st.school = school;
  st.readIndex = school + 1;
  st.readDamage = 0;
  st.readId = boss.ai!.telegraphId;
  world.events.emit('grimoire', { actorId: boss.id, x: boss.x, y: boss.y, state: 'read', school, fill: 0 });
}

/**
 * Damage dealt to the Archivist during a read's windup fills the grimoire (DoT at `dotWeight`). Once it holds
 * `interruptFraction` of its max HP, the next direct hit interrupts the read: the attack is cancelled, it staggers
 * and its core is exposed; the page is torn out of the chapter (sim/library.ts). DoT alone never interrupts.
 */
export function onArchivistHit(world: World, boss: Actor, amount: number, p: DamagePacket): void {
  const ai = boss.ai;
  if (!ai || ai.state !== 'windup' || !ai.attack?.grimoire) return;
  const st = ruleState(boss);
  if (st.readId !== ai.telegraphId) return;
  const cfg = BOSS_RULES.archivist;
  const dot = (p.flags & DMG_DOT) !== 0;
  st.readDamage += amount * (dot ? cfg.dotWeight : 1);
  const need = boss.maxHp * cfg.interruptFraction;
  world.events.emit('grimoire', { actorId: boss.id, x: boss.x, y: boss.y, state: 'fill', school: st.school, fill: Math.min(1, st.readDamage / need) });
  if (st.readDamage < need || dot || !boss.alive) return;
  cancelTelegraphs(world, ai);
  releaseToken(world, boss);
  ai.state = 'stagger';
  ai.attack = null;
  ai.chainLeft = 0;
  st.readId = 0;
  world.events.emit('grimoire', { actorId: boss.id, x: boss.x, y: boss.y, state: 'interrupted', school: st.school, fill: 1 });
  const blank = tearPage(world, boss, st.school);
  ai.timer = blank ? cfg.blank.rest : cfg.interruptStagger;
  boss.coreExposed = Math.max(boss.coreExposed, blank ? cfg.blank.core : cfg.interruptCore);
  world.events.emit('bossCore', { exposed: true });
}

/** The delivery kind the player fired most on this floor (ties keep the catalog order; none yet: projectile). */
export function mostUsedDelivery(world: World): DeliveryKind {
  let best: DeliveryKind = 'projectile';
  let most = 0;
  for (const k of DELIVERY_KINDS) {
    if (world.deliveryUse[k] > most) {
      best = k;
      most = world.deliveryUse[k];
    }
  }
  return best;
}

/** Phase 2: the Archivist copies the player's most-used delivery (its `mimic` attack for it becomes available). */
function copyDelivery(world: World, boss: Actor): void {
  const delivery = mostUsedDelivery(world);
  ruleState(boss).mimic = delivery;
  world.events.emit('mimic', { actorId: boss.id, delivery });
}

const SHELF_LAYOUT: ReadonlyArray<{ axis: 'x' | 'y'; side: number }> = [{ axis: 'y', side: -1 }, { axis: 'x', side: 1 }, { axis: 'y', side: 1 }];

/** Floor tiles a shelf covers at `offset` (door clearance kept; raiseWax also skips tiles under actors). */
function shelfTiles(world: World, room: Room, sh: Shelf, offset: number): number[] {
  const cfg = BOSS_RULES.archivist.shelves;
  const map = world.map;
  const half = (cfg.length - 1) >> 1;
  const out: number[] = [];
  for (let k = -half; k <= half; k++) {
    const x = sh.axis === 'y' ? room.cx + k : room.cx + sh.side * offset;
    const y = sh.axis === 'y' ? room.cy + sh.side * offset : room.cy + k;
    if (map.get(x, y) !== Tile.Floor || nearRoomDoor(room, x, y, cfg.doorClearance)) continue;
    out.push(y * map.width + x);
  }
  return out;
}

/** Phase 3: shelves rise around the center and walk sideways between `inner` and `outer`, warned before each step. */
function raiseShelves(world: World, room: Room, boss: Actor): void {
  const cfg = BOSS_RULES.archivist.shelves;
  const st = ruleState(boss);
  st.shelves = SHELF_LAYOUT.slice(0, cfg.count).map((l) => ({ axis: l.axis, side: l.side, offset: cfg.inner, dir: 1, tiles: [], next: cfg.inner, telegraphId: 0 }));
  for (const sh of st.shelves) sh.tiles = raiseWax(world, shelfTiles(world, room, sh, sh.offset), 9999);
  world.events.emit('shelves', { room: room.index, step: 0 });
  const half = (cfg.length - 1) >> 1;
  const step = (n: number): void => {
    world.addTimer(cfg.interval - cfg.warn, () => {
      if (!boss.alive || boss.phase < 3) return;
      for (const sh of st.shelves) {
        let o = sh.offset + sh.dir * cfg.step;
        if (o > cfg.outer || o < cfg.inner) {
          sh.dir = -sh.dir;
          o = sh.offset + sh.dir * cfg.step;
        }
        sh.next = o;
        sh.telegraphId = world.nextId();
        const row = sh.axis === 'y' ? room.cy + sh.side * o : 0;
        const col = sh.axis === 'x' ? room.cx + sh.side * o : 0;
        world.events.emit('telegraph', sh.axis === 'y'
          ? { id: sh.telegraphId, kind: 'line', x: room.cx - half, y: row + 0.5, angle: 0, radius: cfg.length, arcDeg: 0, width: 1, duration: cfg.warn, actorId: 0 }
          : { id: sh.telegraphId, kind: 'line', x: col + 0.5, y: room.cy - half, angle: Math.PI / 2, radius: cfg.length, arcDeg: 0, width: 1, duration: cfg.warn, actorId: 0 });
      }
      world.events.emit('shelves', { room: room.index, step: n });
      world.addTimer(cfg.warn, () => {
        if (!boss.alive) return;
        for (const sh of st.shelves) {
          lowerWax(world, sh.tiles);
          sh.offset = sh.next;
          sh.tiles = raiseWax(world, shelfTiles(world, room, sh, sh.offset), 9999);
        }
        step(n + 1);
      });
    });
  };
  step(1);
}

/** The Archivist fell: its shelves fall and any warning still showing is withdrawn. */
export function onArchivistKilled(world: World, boss: Actor): void {
  closeBook(world, boss);
  const st = boss.rule;
  if (!st || st.shelves.length === 0) return;
  for (const sh of st.shelves) if (sh.telegraphId) world.events.emit('telegraphCancel', { id: sh.telegraphId });
  meltRoomWax(world, boss);
  st.shelves = [];
  world.events.emit('shelves', { room: boss.roomIndex, step: -1 });
}

// ------------------------------------------------------------------ the Unraveler
/** A cut landed: a 1-tile chasm opens along its line for `riftLife` s (door clearance kept, boss room only). */
export function landCut(world: World, boss: Actor, atk: AttackDef, x1: number, y1: number): void {
  world.events.emit('cut', { actorId: boss.id, x0: boss.x, y0: boss.y, x1, y1 });
  world.events.emit('shake', { trauma: 0.22 });
  const room = bossRoom(world, boss);
  if (!room || !atk.riftLife) return;
  const map = world.map;
  const clear = BOSS_RULES.unraveler.cutDoorClearance;
  const tiles = tilesAlong(world, boss.x, boss.y, x1, y1).filter((idx) => map.roomOf[idx] === room.index
    && !nearRoomDoor(room, idx % map.width, (idx / map.width) | 0, clear));
  openRift(world, tiles, atk.riftLife);
  rememberSeam(world, boss, x1, y1, atk.riftLife, tiles);
}

/**
 * Phase 2: a cross of chasm `cross.width` tiles wide opens through the arena center after a warning and stays until the
 * Unraveler dies. It keeps `cross.doorClearance` tiles from the door; tiles under an actor open once they are clear.
 */
function openCross(world: World, room: Room, boss: Actor): void {
  const cfg = BOSS_RULES.unraveler.cross;
  const map = world.map;
  const lo = -Math.floor(cfg.width / 2);
  const hi = lo + cfg.width - 1;
  const tiles: number[] = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const dx = x - room.cx;
      const dy = y - room.cy;
      if (!((dx >= lo && dx <= hi) || (dy >= lo && dy <= hi))) continue;
      const t = map.get(x, y);
      if ((t !== Tile.Floor && t !== Tile.Hazard) || nearRoomDoor(room, x, y, cfg.doorClearance)) continue;
      tiles.push(y * map.width + x);
    }
  }
  warnThenRift(world, room, tiles, cfg.warn, 9999, () => boss.alive);
}

function filledSlots(world: World): number {
  let n = 0;
  for (const id of world.run.loom) if (id) n++;
  return n;
}

/** A sever may start: no slot is cut or being marked, and the Loom keeps a spell after the cut. */
export function severAvailable(world: World): boolean {
  const sv = world.sever;
  return sv.ownerId === 0 && filledSlots(world) >= BOSS_RULES.unraveler.sever.minFilled;
}

/** True while the sever telegraph is marking a slot (Interact moves the mark). */
export function severMarking(world: World): boolean {
  return world.sever.ownerId !== 0 && world.sever.slot < 0 && world.sever.mark >= 0;
}

/** The next filled Loom slot after `from` (wrapping), or -1 when none is filled. */
function nextFilled(world: World, from: number): number {
  const loom = world.run.loom;
  for (let k = 1; k <= loom.length; k++) {
    const i = (from + k + loom.length) % loom.length;
    if (loom[i]) return i;
  }
  return -1;
}

function lastFilled(world: World): number {
  const loom = world.run.loom;
  for (let i = loom.length - 1; i >= 0; i--) if (loom[i]) return i;
  return -1;
}

/** The sever telegraph starts: the mark goes to the last filled slot. */
export function startSever(world: World, boss: Actor): void {
  const sv = world.sever;
  sv.ownerId = boss.id;
  sv.slot = -1;
  sv.timer = 0;
  sv.mark = lastFilled(world);
  world.events.emit('sever', { slot: sv.mark, state: 'mark' });
}

/** Interact during the telegraph: the mark moves to the next filled slot. */
export function cycleSeverMark(world: World): void {
  const sv = world.sever;
  const next = nextFilled(world, sv.mark);
  if (next < 0) return;
  sv.mark = next;
  world.events.emit('sever', { slot: next, state: 'mark' });
}

/** The sever lands: the marked slot is cut for `sever.duration` s (skipped if the Loom changed under it). */
export function landSever(world: World, boss: Actor): void {
  const sv = world.sever;
  if (sv.ownerId !== boss.id || sv.mark < 0 || !world.run.loom[sv.mark] || filledSlots(world) < BOSS_RULES.unraveler.sever.minFilled) {
    clearSever(world, 'cancel');
    return;
  }
  sv.slot = sv.mark;
  sv.mark = -1;
  sv.timer = BOSS_RULES.unraveler.sever.duration;
  world.run.severSlot(sv.slot);
  world.events.emit('sever', { slot: sv.slot, state: 'cut' });
  world.events.emit('shake', { trauma: 0.25 });
}

function clearSever(world: World, state: 'cancel' | 'restore'): void {
  const sv = world.sever;
  const slot = sv.slot >= 0 ? sv.slot : sv.mark;
  if (sv.slot >= 0) world.run.restoreSlot();
  sv.ownerId = 0;
  sv.mark = -1;
  sv.slot = -1;
  sv.timer = 0;
  world.events.emit('sever', { slot, state });
}

/** The cut ends after its time or when the Unraveler is gone; a mark ends if its telegraph was interrupted. */
function updateSever(world: World, dt: number): void {
  const sv = world.sever;
  const owner = world.actorById(sv.ownerId);
  if (sv.slot >= 0) {
    sv.timer -= dt;
    if (sv.timer <= 0 || !owner) clearSever(world, 'restore');
    return;
  }
  if (!owner || owner.ai?.state !== 'windup' || owner.ai.attack?.kind !== 'sever') clearSever(world, 'cancel');
}

/** The Unraveler fell: every chasm in its room closes and a cut slot comes back. */
export function onUnravelerKilled(world: World, boss: Actor): void {
  releasePatch(world, boss);
  closeRifts(world, boss.roomIndex);
  if (world.sever.ownerId === boss.id) clearSever(world, world.sever.slot >= 0 ? 'restore' : 'cancel');
}

// ------------------------------------------------------------------ Morvane's echoes
/** Remembers where an `echo` attack landed (oldest dropped past `BOSS_RULES.morvane.echoMarks`). */
export function recordMark(a: Actor, kind: 'strike' | 'ring', x: number, y: number, radius: number): void {
  const marks = ruleState(a).marks;
  marks.push({ kind, x, y, radius });
  while (marks.length > BOSS_RULES.morvane.echoMarks) marks.shift();
}

/**
 * Phase 3 echo: every remembered impact strikes again, one after another, each with its own telegraph.
 * With nothing remembered yet, the echo falls on the player's position.
 */
export function startEchoReplay(world: World, a: Actor, atk: AttackDef): void {
  const cfg = BOSS_RULES.morvane;
  const marks = ruleState(a).marks.length ? [...ruleState(a).marks] : [{ kind: 'strike' as const, x: world.player.x, y: world.player.y, radius: atk.radius }];
  const toll = a.def?.attacks.find((x) => x.kind === 'ringWave' && x.wave);
  marks.forEach((m, i) => {
    world.addTimer(i * cfg.echoStagger, () => {
      if (!a.alive || a.ai?.state === 'transition') return;
      const id = world.nextId();
      if (m.kind === 'ring' && toll?.wave) {
        world.events.emit('telegraph', { id, kind: 'ring', x: m.x, y: m.y, radius: 1.4, angle: 0, arcDeg: 360, width: 0, duration: cfg.echoTelegraph, actorId: 0 });
        const packet = hostilePacket(a, atk);
        world.addTimer(cfg.echoTelegraph, () => {
          if (a.alive) launchRingWave(world, m.x, m.y, { ...toll.wave!, count: 1, gaps: toll.wave!.gaps + 1 }, packet, a.def!.accent, true);
        });
      } else {
        world.strikes.push({ id, x: m.x, y: m.y, radius: m.radius, timer: cfg.echoTelegraph, damage: atk.damage * a.damageMul, team: TEAM_ENEMY, element: null, telegraphId: id, by: a.def!.id, attack: atk.id });
        world.events.emit('telegraph', { id, kind: 'circle', x: m.x, y: m.y, radius: m.radius, angle: 0, arcDeg: 360, width: 0, duration: cfg.echoTelegraph, actorId: 0 });
      }
    });
  });
}

// ------------------------------------------------------------------ Wax Twins
/**
 * A Wax Twin at 0 HP is put out instead of dying: it goes dormant (inert, immune) and relights after the
 * snuff window, unless its partner is already out, in which case both are extinguished for good.
 */
export function rulePreventsDeath(world: World, a: Actor): boolean {
  if (isMantle(a)) return mantleFallsOpen(world, a);
  if (!isTwin(a) || !a.ai) return false;
  const st = ruleState(a);
  if (st.extinguished) return false;
  const partner = pairPartner(world, a);
  if (!partner) return false;
  const pst = ruleState(partner);
  if (partner.ai?.state === 'dormant' && world.time - pst.snuffedAt <= BOSS_RULES.waxTwins.snuffWindow) {
    st.extinguished = true;
    pst.extinguished = true;
    world.killActor(partner);
    return false;
  }
  if (a.ai.state === 'windup' || a.ai.state === 'active') cancelTelegraphs(world, a.ai);
  releaseToken(world, a);
  a.hp = 1;
  a.coreExposed = 0;
  a.ai.attack = null;
  a.ai.state = 'dormant';
  a.ai.timer = BOSS_RULES.waxTwins.snuffWindow;
  st.snuffedAt = world.time;
  world.events.emit('twinFlame', { actorId: a.id, x: a.x, y: a.y, relit: false });
  return true;
}

function updateTwin(world: World, a: Actor, dt: number): void {
  const ai = a.ai!;
  const st = ruleState(a);
  if (ai.state === 'dormant') {
    a.vx = 0;
    a.vy = 0;
    ai.timer -= dt;
    if (ai.timer <= 0) {
      a.hp = a.maxHp * BOSS_RULES.waxTwins.relightFraction;
      ai.state = 'chase';
      st.snuffedAt = -1;
      world.events.emit('twinFlame', { actorId: a.id, x: a.x, y: a.y, relit: true });
    }
    return;
  }
  // Phase 2+: Ember (the leader of the pair) melts a puddle near the player now and then.
  if (a.phase < 2 || a.def?.id !== 'enemy.wax_ember') return;
  st.puddleTimer -= dt;
  if (st.puddleTimer > 0) return;
  st.puddleTimer = BOSS_RULES.waxTwins.puddleInterval;
  const room = bossRoom(world, a);
  if (!room || hazardFraction(world, room) >= BOSS_RULES.waxTwins.puddleMaxFraction) return;
  const map = world.map;
  const p = world.player;
  const cx = Math.floor(p.x + (world.rngAi.next() - 0.5) * 3);
  const cy = Math.floor(p.y + (world.rngAi.next() - 0.5) * 3);
  const tiles: number[] = [];
  for (let y = cy - 1; y <= cy + 1; y++) {
    for (let x = cx - 1; x <= cx + 1; x++) {
      if (map.roomOf[y * map.width + x] !== room.index || map.get(x, y) !== Tile.Floor) continue;
      if (nearRoomDoor(room, x, y, 2.5)) continue;
      tiles.push(y * map.width + x);
    }
  }
  warnThenHazard(world, room, tiles, BOSS_RULES.waxTwins.puddleWarn, () => a.alive);
}

export function updateBossRules(world: World, dt: number): void {
  for (const a of world.actors) {
    if (!a.alive || a.team !== TEAM_ENEMY || !a.ai) continue;
    if (a.def?.boss?.rules === 'warden') updateWarden(world, a);
    else if (isTwin(a)) updateTwin(world, a, dt);
    else if (a.rule?.page) updatePage(world, a, dt);
    else if (a.def?.boss?.rules === 'unraveler') updateSeams(world, a, dt);
    else if (isSovereign(a)) {
      if (a.ai.state === 'dormant' && isMantle(a)) updateOpenMantle(world, a, dt);
      updateCourt(world, a, dt);
    }
    else if (isEcho(a)) updateEcho(world, a, dt);
  }
  if (world.rain.left > 0) updateRain(world, dt);
  if (world.sever.ownerId) updateSever(world, dt);
  if (world.heart.ownerId) updateHeart(world, dt);
}

// ------------------------------------------------------------------ The Hollow Sovereign
function isSovereign(a: Actor): boolean {
  return a.def?.boss?.rules === 'sovereign';
}

/** The Hollow Sovereign's Mantle: a guard, not a life (its damage never moves the phases). */
export function isMantle(a: Actor): boolean {
  return a.def?.boss?.role === 'mantle';
}

/** The Mantle is open when it has fallen open (dormant) or while its sweep throws it open (exposed core). */
export function mantleOpen(mantle: Actor): boolean {
  return mantle.ai?.state === 'dormant' || mantle.coreExposed > 0;
}

/** The Crown takes nothing while its Mantle stands closed (a lone Crown, as in a debug spawn, is never guarded). */
export function crownGuarded(world: World, a: Actor): boolean {
  if (!isSovereign(a) || isMantle(a)) return false;
  const mantle = pairPartner(world, a);
  return !!mantle && !mantleOpen(mantle);
}

/**
 * The Mantle at 0 guard falls open instead of dying: inert and immune for `openTime` s, while the Crown's core is
 * exposed. Once the Crown has fallen there is nothing left to guard, and the Mantle collapses for good.
 */
function mantleFallsOpen(world: World, a: Actor): boolean {
  if (!a.ai) return false;
  const crown = pairPartner(world, a);
  if (!crown) return false;
  if (a.ai.state === 'windup' || a.ai.state === 'active') cancelTelegraphs(world, a.ai);
  releaseToken(world, a);
  const open = BOSS_RULES.sovereign.openTime;
  a.hp = 1;
  a.coreExposed = 0;
  a.vx = 0;
  a.vy = 0;
  a.ai.attack = null;
  a.ai.state = 'dormant';
  a.ai.timer = open;
  crown.coreExposed = open;
  world.events.emit('mantle', { actorId: a.id, x: a.x, y: a.y, open: true });
  world.events.emit('bossCore', { exposed: true });
  return true;
}

function updateOpenMantle(world: World, a: Actor, dt: number): void {
  const ai = a.ai!;
  a.vx = 0;
  a.vy = 0;
  ai.timer -= dt;
  if (ai.timer > 0) return;
  a.hp = a.maxHp;
  // It knits itself: whole, but not yet at anybody's service.
  ai.state = 'transition';
  ai.timer = BOSS_RULES.sovereign.knit;
  world.events.emit('mantle', { actorId: a.id, x: a.x, y: a.y, open: false });
}

/** Phase 2: the throne of threads lowers over the arena center (it hangs overhead and blocks nothing). */
function lowerThrone(world: World, room: Room, crown: Actor): void {
  const h = world.heart;
  h.ownerId = crown.id;
  h.x = room.cx + 0.5;
  h.y = room.cy + 0.5;
  h.reel = 0;
  world.events.emit('throne', { x: h.x, y: h.y, lowered: true });
}

/** The Crown's reel (attack `reel`): the throne reels the player's projectiles in for `duration` s. */
export function startReel(world: World, duration: number): void {
  const h = world.heart;
  if (!h.ownerId) return;
  h.reel = duration;
  h.eaten = 0;
  world.events.emit('reel', { x: h.x, y: h.y, radius: BOSS_RULES.sovereign.throne.reelRadius, duration });
}

function updateHeart(world: World, dt: number): void {
  const h = world.heart;
  const crown = world.actorById(h.ownerId);
  if (!crown || !crown.alive) return;
  if (h.reel > 0) {
    h.reel = Math.max(0, h.reel - dt);
    if (h.reel === 0) oweThreads(world);
  }
  updateOwed(world, crown, dt);
  if (h.inset > 0) keepInside(world, crown, h.inset);
  if (h.closeTimer < 0) return;
  h.closeTimer -= dt;
  if (h.closeTimer > 0) return;
  const C = BOSS_RULES.sovereign.close;
  const room = bossRoom(world, crown);
  if (!room || h.closes >= C.max) {
    h.closeTimer = -1;
    return;
  }
  h.closeTimer = C.interval;
  const ring = h.closes++;
  const tiles = ringTiles(world, room, ring);
  world.events.emit('handClose', { ring, x: room.cx + 0.5, y: room.cy + 0.5, landed: false });
  world.events.emit('arenaWarning', { room: room.index, tiles, duration: C.warn });
  world.addTimer(C.warn, () => {
    if (!crown.alive || world.heart.ownerId !== crown.id) return;
    shoveInside(world, room, ring + 1);
    world.heart.inset = ring + 1;
    const raised = raiseWax(world, tiles, Infinity);
    for (const idx of raised) world.heart.walls.push(idx);
    world.events.emit('handClose', { ring, x: room.cx + 0.5, y: room.cy + 0.5, landed: true });
  });
}

/** Clamps a flyer to the open arena `inset` tiles in from the edge (ground actors are stopped by the walls). */
function keepInside(world: World, a: Actor, inset: number): void {
  const room = bossRoom(world, a);
  if (!room) return;
  const r = a.radius;
  const x0 = room.x + inset + r;
  const y0 = room.y + inset + r;
  const x1 = room.x + room.w - inset - r;
  const y1 = room.y + room.h - inset - r;
  if (a.x < x0) a.x = x0; else if (a.x > x1) a.x = x1;
  if (a.y < y0) a.y = y0; else if (a.y > y1) a.y = y1;
}

/** Plain floor tiles exactly `ring` tiles in from the arena edge. */
function ringTiles(world: World, room: Room, ring: number): number[] {
  const map = world.map;
  const tiles: number[] = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const edge = Math.min(x - room.x, room.x + room.w - 1 - x, y - room.y, room.y + room.h - 1 - y);
      if (edge === ring && map.get(x, y) === Tile.Floor) tiles.push(y * map.width + x);
    }
  }
  return tiles;
}

/**
 * Before a ring closes, every living actor on it or outside it is moved to the nearest open floor at least `inset`
 * tiles in from the edge, so the walls never trap anyone outside the shrinking arena or inside a wall.
 */
function shoveInside(world: World, room: Room, inset: number): void {
  const x0 = room.x + inset;
  const y0 = room.y + inset;
  const x1 = room.x + room.w - inset;
  const y1 = room.y + room.h - inset;
  for (const a of world.actors) {
    if (!a.alive) continue;
    if (a.x < room.x || a.y < room.y || a.x > room.x + room.w || a.y > room.y + room.h) continue;
    const r = a.radius + 0.05;
    if (a.x - r >= x0 && a.x + r <= x1 && a.y - r >= y0 && a.y + r <= y1) continue;
    const tx = Math.min(Math.max(a.x, x0 + r), x1 - r);
    const ty = Math.min(Math.max(a.y, y0 + r), y1 - r);
    const spot = freeSpotInside(world, tx, ty, r, x0, y0, x1, y1);
    a.x = spot.x;
    a.y = spot.y;
    a.vx = 0;
    a.vy = 0;
    world.events.emit('shoved', { actorId: a.id, x: a.x, y: a.y });
  }
}

/** Nearest point to (x, y) inside the rectangle where a circle of radius r stands on walkable floor. */
function freeSpotInside(world: World, x: number, y: number, r: number, x0: number, y0: number, x1: number, y1: number): { x: number; y: number } {
  const map = world.map;
  for (let ring = 0; ring <= 8; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const px = Math.min(Math.max(x + dx * 0.5, x0 + r), x1 - r);
        const py = Math.min(Math.max(y + dy * 0.5, y0 + r), y1 - r);
        if (map.circleFree(px, py, r, map.walkablePredicate)) return { x: px, y: py };
      }
    }
  }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
}

/** The Crown has fallen: the walls drop, the throne rises away (the Mantle collapses through rulePreventsDeath). */
export function onSovereignKilled(world: World, crown: Actor): void {
  const h = world.heart;
  if (h.ownerId !== crown.id && h.ownerId !== 0) return;
  dismissCourt(world);
  if (h.walls.length) lowerWax(world, h.walls);
  h.walls.length = 0;
  h.closeTimer = -1;
  h.reel = 0;
  h.inset = 0;
  if (h.ownerId) world.events.emit('throne', { x: h.x, y: h.y, lowered: false });
  h.ownerId = 0;
}

// ------------------------------------------------------------------ boss bar
/** HP shown on the boss bar: the sum of both halves for a two-actor boss. */
export function bossBarHp(world: World, boss: Actor): { hp: number; maxHp: number } {
  const partner = pairPartner(world, boss);
  // The Sovereign's bar is the Crown alone: the Mantle is a guard that re-knits, not a life.
  if (!partner || isMantle(partner) || isMantle(boss)) return { hp: boss.hp, maxHp: boss.maxHp };
  const dormantHp = (a: Actor) => (a.ai?.state === 'dormant' ? 0 : a.hp);
  return { hp: dormantHp(boss) + dormantHp(partner), maxHp: boss.maxHp + partner.maxHp };
}

// ------------------------------------------------------------------ Your Echo
function isEcho(a: Actor): boolean {
  return a.def?.boss?.rules === 'echo';
}

/**
 * One repertoire entry per compiled cast node, in cast order: the node's delivery and its last element (the one
 * the player's spell color shows), at most BOSS_RULES.echo.maxEntries. A Loom with no node gives one raw projectile.
 */
export function repertoireOf(compiled: CompileResult): EchoEntry[] {
  const max = BOSS_RULES.echo.maxEntries;
  const out: EchoEntry[] = [];
  for (const cast of compiled.casts) {
    for (const node of cast.nodes) {
      if (out.length >= max) return out;
      out.push({ kind: node.kind, element: node.elements.length ? node.elements[node.elements.length - 1] : null });
    }
  }
  if (out.length === 0) out.push({ kind: 'projectile', element: null });
  return out;
}

/** The repertoire of a Loom given as sigil ids (unknown ids are skipped). */
export function repertoireOfLoom(loom: ReadonlyArray<string | null>): EchoEntry[] {
  return repertoireOf(compileLoom(loom.map((id) => (id ? SIGIL_BY_ID.get(id) ?? null : null))));
}

/** Two repertoires interleaved (a0, b0, a1, b1, …): Your Echo's phase 3. */
export function interleave(a: readonly EchoEntry[], b: readonly EchoEntry[]): EchoEntry[] {
  const out: EchoEntry[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

/**
 * Your Echo's rule state, made on its first tick (the fight start): the player's Loom as it is now, and the previous
 * run's Loom (or the hero's starting Loom when no record has one).
 */
export function echoState(world: World, a: Actor): EchoState {
  const rule = ruleState(a);
  if (rule.echo) return rule.echo;
  const current = repertoireOf(world.run.compiled);
  const previous = repertoireOfLoom(world.run.previousLoom ?? world.run.character.startLoom);
  rule.echo = {
    current, previous, both: interleave(current, previous), index: 0, element: null, castsSinceDash: 0, dashReadyAt: 0,
    dashDirX: 0, dashDirY: 0, dashSpeed: 0, seenDash: world.ps.dashSerial, mirrorAt: -1, mirrorDirX: 0, mirrorDirY: 0, lastMirrorAt: -99,
    ...noHabits(), seenAct: world.ps.actSerial,
  };
  beginRepertoire(world, a);
  return rule.echo;
}

/** The repertoire Your Echo casts in its current phase. */
export function echoRepertoire(st: EchoState, phase: number): EchoEntry[] {
  return phase >= 3 ? st.both : phase === 2 ? st.previous : st.current;
}

/** A phase starts (or the fight does): the rotation restarts on the phase's repertoire. */
function beginRepertoire(world: World, a: Actor): void {
  const st = ruleState(a).echo;
  if (!st) return; // made on the first tick, which calls back here
  const rep = echoRepertoire(st, a.phase);
  st.index = 0;
  ruleState(a).mimic = rep[0].kind;
  world.events.emit('echo', { actorId: a.id, kind: 'repertoire', x: a.x, y: a.y, dirX: 0, dirY: 0, phase: a.phase, delivery: rep[0].kind, element: rep[0].element });
}

/**
 * A copy starts (enemyAI's windup, before its strikes or packets exist): it carries the current entry's element,
 * and the rotation moves on to the next entry.
 */
export function onEchoCast(world: World, a: Actor): void {
  const st = echoState(world, a);
  const rep = echoRepertoire(st, a.phase);
  const entry = rep[st.index % rep.length];
  st.element = entry.element;
  st.castsSinceDash++;
  st.index = (st.index + 1) % rep.length;
  ruleState(a).mimic = rep[st.index].kind;
  world.events.emit('echo', { actorId: a.id, kind: 'cast', x: a.x, y: a.y, dirX: 0, dirY: 0, phase: a.phase, delivery: entry.kind, element: entry.element });
}

/** Free walking distance from the Echo along a direction, up to the dash distance (0.1 m steps). */
export function dashReach(world: World, a: Actor, dx: number, dy: number, max: number = BOSS_RULES.echo.dash.distance): number {
  const walk = world.map.walkablePredicate;
  let d = 0;
  while (d + 0.1 <= max && world.map.circleFree(a.x + dx * (d + 0.1), a.y + dy * (d + 0.1), a.radius, walk)) d += 0.1;
  return d;
}

/** Starts a dash along (dx, dy) if at least `minDistance` m of walkable ground lies that way. */
function startEchoDash(world: World, a: Actor, st: EchoState, dx: number, dy: number, kind: 'dash' | 'mirror'): boolean {
  const cfg = BOSS_RULES.echo.dash;
  const len = length(dx, dy);
  if (len < 1e-6) return false;
  dx /= len;
  dy /= len;
  const reach = dashReach(world, a, dx, dy);
  if (reach < cfg.minDistance) return false;
  const ai = a.ai!;
  ai.state = 'dash';
  ai.attack = null;
  ai.timer = cfg.duration * (reach / cfg.distance);
  st.dashDirX = dx;
  st.dashDirY = dy;
  st.dashSpeed = cfg.distance / cfg.duration;
  st.castsSinceDash = 0;
  st.dashReadyAt = world.time + cfg.cooldown;
  a.vx = 0;
  a.vy = 0;
  a.facing = Math.atan2(dy, dx);
  world.events.emit('echo', { actorId: a.id, kind, x: a.x, y: a.y, dirX: dx, dirY: dy, phase: a.phase, delivery: null, element: null });
  return true;
}

/** Its own dash after a cast: sideways to the player (a random side first), else straight away from them. */
function dashAfterCast(world: World, a: Actor, st: EchoState): void {
  const p = world.player;
  const tx = p.x - a.x;
  const ty = p.y - a.y;
  const side = world.rngAi.next() < 0.5 ? 1 : -1;
  if (startEchoDash(world, a, st, -ty * side, tx * side, 'dash')) return;
  if (startEchoDash(world, a, st, ty * side, -tx * side, 'dash')) return;
  if (startEchoDash(world, a, st, -tx, -ty, 'dash')) return;
  st.dashReadyAt = world.time + 0.5; // boxed in: try again shortly
}

/** The hesitation: it stands still, cannot attack, and its core is open. */
function hesitate(world: World, a: Actor, st: EchoState): void {
  const ai = a.ai!, { hesitate: rest } = BOSS_RULES.echo;
  ai.state = 'hesitate';
  ai.attack = null;
  ai.timer = rest;
  a.coreExposed = rest;
  world.events.emit('bossCore', { exposed: true });
  world.events.emit('echo', { actorId: a.id, kind: 'hesitate', x: a.x, y: a.y, dirX: st.dashDirX, dirY: st.dashDirY, phase: a.phase, delivery: null, element: null });
}

function updateEcho(world: World, a: Actor, dt: number): void {
  const cfg = BOSS_RULES.echo;
  const st = echoState(world, a);
  const ai = a.ai!;
  watchPlayer(world, a, st, dt);
  if (updateHabits(world, a, st, dt)) {
    hesitate(world, a, st);
    return;
  }
  // Phase 3 copies each player dash a moment later (at most once per `minGap`).
  if (world.ps.dashSerial !== st.seenDash) {
    st.seenDash = world.ps.dashSerial;
    if (a.phase >= 3 && st.mirrorAt < 0 && world.time - st.lastMirrorAt >= cfg.mirror.minGap) {
      st.mirrorAt = world.time + cfg.mirror.delay;
      st.mirrorDirX = world.ps.dashDirX;
      st.mirrorDirY = world.ps.dashDirY;
    }
  }
  if (ai.state === 'dash') {
    moveActor(world.map, a, st.dashDirX * st.dashSpeed * dt, st.dashDirY * st.dashSpeed * dt);
    ai.timer -= dt;
    if (ai.timer <= 0) {
      hesitate(world, a, st);
    }
    return;
  }
  if (ai.state === 'hesitate') {
    a.vx = 0;
    a.vy = 0;
    ai.timer -= dt;
    if (ai.timer <= 0) ai.state = 'chase';
    return;
  }
  if (st.mirrorAt >= 0 && world.time >= st.mirrorAt) {
    st.mirrorAt = -1;
    // Never during its own windup or active time (nor while staggered or changing phase).
    if ((ai.state === 'chase' || ai.state === 'recover') && startEchoDash(world, a, st, st.mirrorDirX, st.mirrorDirY, 'mirror')) st.lastMirrorAt = world.time;
    return;
  }
  if (ai.state === 'chase' && st.castsSinceDash > 0 && world.time >= st.dashReadyAt && world.player.alive) dashAfterCast(world, a, st);
}
