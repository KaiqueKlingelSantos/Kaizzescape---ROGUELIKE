import { BOSS_RULES, ROOMS } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import type { Room } from '../world/dungeon';
import { Tile } from '../world/tilemap';
import { DELIVERY_KINDS, type DeliveryKind } from '../data/sigils';
import { hazardFraction, hostilePacket, launchRingWave, lowerWax, nearRoomDoor, raiseWax, warnThenHazard } from './arena';
import { cancelTelegraphs, releaseToken, summonAround } from './enemyAI';
import { ruleState } from './enemyRules';
import { DMG_DOT, DMG_REACTION, TEAM_ENEMY, type Actor, type DamagePacket, type Shelf } from './types';
import type { World } from './world';

/**
 * Boss rule modules (docs/specs/CONTENT_EXPANSION.md §3.3). The shared phase machine (HP thresholds,
 * transition invulnerability, threat clearing) lives in rooms.ts; each boss adds its arena change per phase
 * and its own rules here, selected by `def.boss.rules`.
 *
 * - warden (Thornveil): thornbramble grows along the arena edge in phases 2 and 3.
 * - morvane: phase 2 floods half of the arena; phase 3 replays recorded impacts as echoes.
 * - waxTwins: two actors share phases; phase 2 melts slowing puddles near the player; phase 3 the twins stand
 *   back to back at the center. A twin put out relights unless the other is put out within the snuff window.
 * - hemora: phase 2 forms Blood Hounds from her cape; phase 3 raises a shrinking maze of blood walls; Ice hits
 *   coagulate her cape and, at enough charges, break her guard (stagger + exposed core).
 * - archivist: grimoire reads rotate and can be interrupted with damage (stagger + exposed core); phase 2 copies
 *   the player's most-used delivery; phase 3 raises walking shelves that block movement and line of sight.
 */

function bossRoom(world: World, boss: Actor): Room | null {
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
    case 'warden': thornRing(world, room, boss.phase === 2 ? 2 : 3); break;
    case 'morvane': if (boss.phase === 2) flood(world, room); break;
    case 'hemora':
      if (boss.phase === 2) summonAround(world, boss, 'enemy.blood_hound', BOSS_RULES.hemora.hounds);
      else if (boss.phase === 3) raiseMaze(world, room, boss);
      break;
    case 'archivist':
      if (boss.phase === 2) copyDelivery(world, boss);
      else if (boss.phase === 3) raiseShelves(world, room, boss);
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
  st.readIndex++;
  st.readDamage = 0;
  st.readId = boss.ai!.telegraphId;
  world.events.emit('grimoire', { actorId: boss.id, x: boss.x, y: boss.y, state: 'read', school, fill: 0 });
}

/**
 * Damage dealt to the Archivist during a read's windup fills the grimoire (DoT at `dotWeight`). Once it holds
 * `interruptFraction` of its max HP, the next direct hit interrupts the read: the attack is cancelled, it staggers
 * and its core is exposed. DoT alone never interrupts.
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
  ai.timer = cfg.interruptStagger;
  ai.attack = null;
  ai.chainLeft = 0;
  st.readId = 0;
  boss.coreExposed = Math.max(boss.coreExposed, cfg.interruptCore);
  world.events.emit('grimoire', { actorId: boss.id, x: boss.x, y: boss.y, state: 'interrupted', school: st.school, fill: 1 });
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
  const st = boss.rule;
  if (!st || st.shelves.length === 0) return;
  for (const sh of st.shelves) if (sh.telegraphId) world.events.emit('telegraphCancel', { id: sh.telegraphId });
  meltRoomWax(world, boss);
  st.shelves = [];
  world.events.emit('shelves', { room: boss.roomIndex, step: -1 });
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
        const packet = hostilePacket(a, atk.damage);
        world.addTimer(cfg.echoTelegraph, () => {
          if (a.alive) launchRingWave(world, m.x, m.y, { ...toll.wave!, count: 1, gaps: toll.wave!.gaps + 1 }, packet, a.def!.accent, true);
        });
      } else {
        world.strikes.push({ id, x: m.x, y: m.y, radius: m.radius, timer: cfg.echoTelegraph, damage: atk.damage * a.damageMul, team: TEAM_ENEMY, element: null, telegraphId: id });
        world.events.emit('telegraph', { id, kind: 'circle', x: m.x, y: m.y, radius: m.radius, angle: 0, arcDeg: 360, width: 0, duration: cfg.echoTelegraph, actorId: 0 });
      }
    });
  });
}

// ------------------------------------------------------------------ Wax Twins
function isTwin(a: Actor): boolean {
  return a.def?.boss?.rules === 'waxTwins';
}

/**
 * A Wax Twin at 0 HP is put out instead of dying: it goes dormant (inert, immune) and relights after the
 * snuff window, unless its partner is already out, in which case both are extinguished for good.
 */
export function rulePreventsDeath(world: World, a: Actor): boolean {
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
  warnThenHazard(world, room, tiles, BOSS_RULES.waxTwins.puddleWarn);
}

export function updateBossRules(world: World, dt: number): void {
  for (const a of world.actors) {
    if (!a.alive || a.team !== TEAM_ENEMY || !a.ai || !isTwin(a)) continue;
    updateTwin(world, a, dt);
  }
}

// ------------------------------------------------------------------ boss bar
/** HP shown on the boss bar: the sum of both halves for a two-actor boss. */
export function bossBarHp(world: World, boss: Actor): { hp: number; maxHp: number } {
  const partner = pairPartner(world, boss);
  if (!partner) return { hp: boss.hp, maxHp: boss.maxHp };
  const dormantHp = (a: Actor) => (a.ai?.state === 'dormant' ? 0 : a.hp);
  return { hp: dormantHp(boss) + dormantHp(partner), maxHp: boss.maxHp + partner.maxHp };
}
