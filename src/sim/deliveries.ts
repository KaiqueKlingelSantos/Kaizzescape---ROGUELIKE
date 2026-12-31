import { FEEL, COMBAT, LOOM } from '../data/balance';
import type { ElementId } from '../data/elements';
import { applyDamage } from '../combat/damage';
import type { CastNode } from '../magic/compiler';
import { canReach, moveActor, rayFreeDistance, distToSegment, touchesStrip } from './motion';
import { commandedFoe, leaveLines, returnCurrent, swallowShots } from './synergies';
import { hitPropsCircle, hitPropsSegment } from './props';
import { touchGround, touchGroundLine } from './ground';
import { DMG_SUMMON, TEAM_ENEMY, TEAM_PLAYER, type Actor, type AreaZone, type BeamSegment, type DamagePacket, type Orbital, type Projectile } from './types';
import type { World } from './world';
import { length } from '../core/math';

/**
 * Non-projectile deliveries: explosions, beams, chains, areas, traps, orbitals, summons and
 * enemy ground strikes. Each behavior is implemented once and parameterized by the cast node.
 */
export interface ExplodeOptions {
  root?: boolean;
  splits?: number;
  /** Hits every team (enemy exploders hurt their allies too). */
  hitsAll?: boolean;
  /** Within `radius` m of the middle the damage counts `mul` times (Meteor Rune). */
  heart?: { radius: number; mul: number };
  /** The enemy (definition id) that blows up, for its look and sound. */
  by?: string;
}

/** How far a familiar sees (m). */
const SUMMON_RANGE = 9.5;

/** Key of an orbital's last object hit in `lastHit` (actor ids start at 1). */
const PROP_HIT = 0;

/** The last element woven in leads: it names the hit, gives the magic its shape, and the other one lives inside it. */
export const leadOf = (els: readonly ElementId[]): ElementId | null => els[els.length - 1] ?? null;
export const secondOf = (els: readonly ElementId[]): ElementId | null => (els.length > 1 && els[0] !== els[els.length - 1] ? els[0] : null);

export function explode(world: World, x: number, y: number, radius: number, packet: DamagePacket, color: number, opts: ExplodeOptions = {}): void {
  const enemyCaused = packet.sourceTeam === TEAM_ENEMY;
  world.events.emit('explosion', { x, y, radius, color, element: leadOf(packet.elements), element2: secondOf(packet.elements), enemy: enemyCaused, by: opts.by });
  if (!enemyCaused) world.events.emit('shake', { trauma: Math.min(0.3, 0.06 + radius * 0.04) });
  if (packet.weave?.swallowShots) swallowShots(world, x, y, radius);
  const targets = opts.hitsAll
    ? [...world.queryTeam(TEAM_PLAYER, x, y, radius), ...world.queryTeam(TEAM_ENEMY, x, y, radius)]
    : world.queryEnemiesOfTeam(packet.sourceTeam, x, y, radius);
  let struck = false;
  for (const t of targets) {
    if (!canReach(world.map, x, y, t)) continue;
    struck = true;
    const d = length(t.x - x, t.y - y);
    const falloff = opts.heart && d <= opts.heart.radius ? opts.heart.mul : d <= radius * 0.5 ? 1 : 1 - 0.4 * ((d - radius * 0.5) / (radius * 0.5));
    applyDamage(world, t, { ...packet, amount: packet.amount * falloff, sourceX: x, sourceY: y, root: packet.root || !!opts.root });
  }
  // After the blows, so a critical among them keeps its own (longer) stop.
  if (struck && !enemyCaused && radius >= FEEL.hitStopBlastFrom) world.requestHitStop(Math.min(FEEL.hitStopBlastMax, radius * FEEL.hitStopBlastPerMeter));
  hitPropsCircle(world, x, y, radius, packet.amount, packet.elements, x, y);
  if (!enemyCaused) touchGround(world, x, y, radius, packet.elements);
  world.rooms.tryRevealSecret(x, y, radius);
  const splits = opts.splits ?? 0;
  if (splits > 0) {
    world.addTimer(0.22, () => {
      for (let i = 0; i < splits; i++) {
        const a = (i / splits) * Math.PI * 2 + 0.4;
        const cx = x + Math.cos(a) * radius * 0.95;
        const cy = y + Math.sin(a) * radius * 0.95;
        if (world.map.solidAt(cx, cy)) continue;
        explode(world, cx, cy, radius * 0.55, { ...packet, amount: packet.amount * COMBAT.splitDamage }, color, { ...opts, splits: 0, heart: undefined });
      }
    });
  }
}

export function scheduleDetonation(world: World, x: number, y: number, packet: DamagePacket, color: number, areaMul = 1): void {
  world.events.emit('telegraph', { id: world.nextId(), kind: 'ring', x, y, radius: COMBAT.detonateRadius * areaMul, angle: 0, arcDeg: 360, width: 0, duration: COMBAT.detonateFuse, actorId: 0 });
  world.addTimer(COMBAT.detonateFuse, () =>
    explode(world, x, y, COMBAT.detonateRadius * areaMul, { ...packet, amount: packet.amount * COMBAT.detonateDamage }, color),
  );
}

export function castBeam(
  world: World, ox: number, oy: number, dx: number, dy: number, length: number, width: number,
  bounces: number, detonate: boolean, color: number, packet: DamagePacket, areaMul = 1,
): void {
  const segments: BeamSegment[] = [];
  const hit = new Set<number>();
  let x = ox;
  let y = oy;
  let remaining = length;
  for (let seg = 0; seg <= bounces && remaining > 0.3; seg++) {
    let d = 0;
    let wall = false;
    while (d < remaining) {
      const nx = x + dx * (d + 0.2);
      const ny = y + dy * (d + 0.2);
      if (world.map.solidAt(nx, ny)) { wall = true; break; }
      d += 0.2;
    }
    const s: BeamSegment = { x0: x, y0: y, x1: x + dx * d, y1: y + dy * d };
    segments.push(s);
    const midX = (s.x0 + s.x1) / 2;
    const midY = (s.y0 + s.y1) / 2;
    for (const t of world.queryEnemiesOfTeam(packet.sourceTeam, midX, midY, d / 2 + width + 1.5)) {
      if (hit.has(t.id) || distToSegment(t.x, t.y, s) > width + t.radius) continue;
      hit.add(t.id);
      applyDamage(world, t, { ...packet, sourceX: s.x0, sourceY: s.y0 });
    }
    hitPropsSegment(world, s.x0, s.y0, s.x1, s.y1, width, packet.amount, packet.elements);
    touchGroundLine(world, s.x0, s.y0, s.x1, s.y1, packet.elements);
    remaining -= d;
    x = s.x1;
    y = s.y1;
    if (!wall) break;
    world.rooms.tryRevealSecret(x + dx * 0.4, y + dy * 0.4, 0.8);
    const hitX = world.map.solidAt(x + dx * 0.3, y);
    const hitY = world.map.solidAt(x, y + dy * 0.3);
    if (hitX || !hitY) dx = -dx;
    if (hitY || !hitX) dy = -dy;
  }
  world.events.emit('beam', { segments, elements: packet.elements, width });
  if (packet.weave && packet.weave.emberLine > 0) leaveLines(world, segments, packet, packet.weave.emberLine);
  if (detonate) {
    const last = segments[segments.length - 1];
    scheduleDetonation(world, last.x1, last.y1, packet, color, areaMul);
  }
}

export function castChain(
  world: World, ox: number, oy: number, dx: number, dy: number, node: CastNode, packet: DamagePacket, color: number, copies: number,
): void {
  const stats = node.delivery.stats!;
  const range = stats.range * node.mods.speedMul;
  const jumpRange = stats.radius * node.mods.areaMul;
  const jumps = stats.count + Math.round((node.mods.bounces / 3) * 2) + node.effects.extraJumps;
  const cone = Math.cos((75 * Math.PI) / 180);
  const candidates = world.queryEnemiesOfTeam(TEAM_PLAYER, ox, oy, range)
    .filter((e) => e.ai?.state !== 'spawning' && canReach(world.map, ox, oy, e))
    .map((e) => ({ e, d: length(e.x - ox, e.y - oy) }))
    .filter(({ e, d }) => ((e.x - ox) * dx + (e.y - oy) * dy) / (d || 1) >= cone)
    .sort((a, b) => a.d - b.d);
  if (candidates.length === 0) {
    world.events.emit('chainArc', { points: [{ x: ox, y: oy }, { x: ox + dx * 2.5, y: oy + dy * 2.5 }], elements: packet.elements });
    const free = rayFreeDistance(world.map, ox, oy, dx, dy, 2.5);
    hitPropsSegment(world, ox, oy, ox + dx * free, oy + dy * free, 0.3, packet.amount, packet.elements);
    touchGroundLine(world, ox, oy, ox + dx * free, oy + dy * free, packet.elements);
    return;
  }
  const globalHit = new Set<number>();
  // Whoever is drawn to the middle is not also pushed off it.
  const blow = stats.gather ? { ...packet, knockback: 0 } : packet;
  let extraFoes = 0;
  let last = candidates[0].e;
  for (let c = 0; c < Math.min(copies, candidates.length); c++) {
    let current = candidates[c].e;
    if (globalHit.has(current.id)) continue;
    const hit = new Set<number>([current.id]);
    globalHit.add(current.id);
    const points = [{ x: ox, y: oy }, { x: current.x, y: current.y }];
    let amount = packet.amount;
    applyDamage(world, current, { ...blow, sourceX: ox, sourceY: oy });
    for (let j = 0; j < jumps; j++) {
      const next = world.nearestEnemyOf(TEAM_PLAYER, current.x, current.y, jumpRange, hit);
      if (!next || !canReach(world.map, current.x, current.y, next)) break;
      amount *= 0.9;
      hit.add(next.id);
      points.push({ x: next.x, y: next.y });
      applyDamage(world, next, { ...blow, amount, sourceX: current.x, sourceY: current.y });
      current = next;
    }
    for (let k = 1; k < points.length; k++) {
      hitPropsSegment(world, points[k - 1].x, points[k - 1].y, points[k].x, points[k].y, 0, packet.amount, packet.elements);
      touchGroundLine(world, points[k - 1].x, points[k - 1].y, points[k].x, points[k].y, packet.elements);
    }
    if (stats.gather && hit.size > 1) gatherFoes(world, hit, stats.gather, packet.elements);
    extraFoes += hit.size - 1;
    last = current;
    world.events.emit('chainArc', { points, elements: packet.elements });
    if (node.mods.detonate) scheduleDetonation(world, current.x, current.y, packet, color, node.mods.areaMul);
  }
  if (node.effects.returnMana > 0) returnCurrent(world, last, extraFoes, node.effects.returnMana);
}

/** External speed is worn off at this rate (enemyAI.ts), so this many m/s carry a body one meter. */
const PER_METER = 9;

/** Weave Lash: pulls the foes `ids` toward the middle between them, `share` of the way; weight resists. */
function gatherFoes(world: World, ids: ReadonlySet<number>, share: number, elements: readonly ElementId[]): void {
  const tied: Actor[] = [];
  let x = 0, y = 0;
  for (const id of ids) {
    const a = world.actorById(id);
    if (!a?.alive || !a.def) continue;
    tied.push(a);
    x += a.x;
    y += a.y;
  }
  if (tied.length < 2) return;
  x /= tied.length;
  y /= tied.length;
  for (const a of tied) {
    // They end up around the middle, side by side: the more of them, the wider that circle.
    const dx = x - a.x, dy = y - a.y, d = length(dx, dy), way = Math.min(d * share, d - a.radius * Math.sqrt(tied.length));
    if (way <= 0) continue;
    const speed = (way * PER_METER * (1 - a.def!.knockbackResist)) / d;
    a.kx += dx * speed;
    a.ky += dy * speed;
  }
  world.events.emit('gathered', { x, y, from: tied.map((a) => ({ x: a.x, y: a.y })), elements });
}

/** Meteor Rune: a blast that comes down on (x, y) after a moment. */
export function dropBlast(world: World, x: number, y: number, node: CastNode, packet: DamagePacket, color: number): void {
  const fall = node.delivery.stats!.fall!;
  const radius = node.delivery.stats!.radius * node.mods.areaMul, heart = fall.heart * node.mods.areaMul;
  world.falls.push({
    id: world.nextId(), x, y, timer: fall.time, time: fall.time, radius, heart, heartMul: fall.heartMul,
    root: node.effects.rootOnBlast, splits: node.mods.splits, detonate: node.mods.detonate, areaMul: node.mods.areaMul, color, packet,
  });
  world.events.emit('blastFalls', { x, y, heart, time: fall.time, element: leadOf(packet.elements), color });
}

function updateFalls(world: World, dt: number): void {
  for (let i = world.falls.length - 1; i >= 0; i--) {
    const f = world.falls[i];
    f.timer -= dt;
    if (f.timer > 0) continue;
    world.falls.splice(i, 1);
    explode(world, f.x, f.y, f.radius, f.packet, f.color, { root: f.root, splits: f.splits, heart: { radius: f.heart, mul: f.heartMul } });
    if (f.detonate) scheduleDetonation(world, f.x, f.y, f.packet, f.color, f.areaMul);
  }
}

export function spawnArea(world: World, x: number, y: number, node: CastNode, packet: DamagePacket, color: number): void {
  const s = node.delivery.stats!;
  if (world.areas.length >= COMBAT.areaCap) world.areas.shift();
  world.areas.push({
    id: world.nextId(), x, y, radius: s.radius * node.mods.areaMul, life: s.lifetime * node.mods.lifetimeMul, maxLife: s.lifetime * node.mods.lifetimeMul, tick: s.tick,
    tickTimer: 0, growth: node.effects.areaGrowth, homing: node.mods.homing > 0 ? 1.5 : 0, detonate: node.mods.detonate,
    color, elements: node.elements, packet, team: TEAM_PLAYER, hazard: false, pull: s.pull ?? 0,
  });
}

export function spawnTrap(world: World, x: number, y: number, node: CastNode, packet: DamagePacket, color: number): void {
  const s = node.delivery.stats!;
  world.traps.push({
    id: world.nextId(), x, y, armTime: s.tick, life: s.lifetime * node.mods.lifetimeMul, triggerRadius: 1.6 * node.mods.areaMul,
    blastRadius: s.radius * node.mods.areaMul, homing: node.mods.homing > 0 ? 1.3 : 0, splits: node.mods.splits,
    color, packet: { ...packet, knockback: 6 }, rootOnBlast: node.effects.rootOnBlast || !!s.root,
  });
}

/** How much Expansion enlarges a projectile's body: less than an area, or it would fill the room. */
export const shotScale = (areaMul: number): number => (areaMul > 1 ? 1 + (areaMul - 1) * 0.6 : 1);

export function spawnSummon(world: World, node: CastNode, packet: DamagePacket, color: number): void {
  const s = node.delivery.stats!;
  if (world.summons.length >= LOOM.maxSummons) world.summons.shift();
  world.summons.push({
    id: world.nextId(), index: world.summons.length, x: world.player.x, y: world.player.y, life: s.lifetime * node.mods.lifetimeMul, fireTimer: 0.3,
    interval: s.speed / node.mods.speedMul, color, packet, pierce: node.mods.pierce, bounces: node.mods.bounces,
    homing: node.mods.homing, detonate: node.mods.detonate, areaMul: node.mods.areaMul, obeyAim: node.effects.obeyAim, commandedId: 0, anchored: !!s.anchored, volley: Math.max(1, s.count),
  });
  world.summons.forEach((m, i) => (m.index = i));
}

export function spawnOrbitals(world: World, node: CastNode, packet: DamagePacket, color: number, count: number): void {
  const s = node.delivery.stats!;
  const capped = Math.min(count, 12);
  const excess = world.orbitals.length + capped - COMBAT.orbitalCap;
  if (excess > 0) world.orbitals.splice(0, excess);
  for (let i = 0; i < capped; i++) {
    world.orbitals.push({
      id: world.nextId(), ownerId: world.player.id, angle: (i / capped) * Math.PI * 2 + world.time * 2,
      angularSpeed: s.speed * node.mods.speedMul, orbitRadius: s.range * (1 + (node.mods.areaMul - 1) * 0.5),
      radius: s.radius * node.mods.areaMul, life: s.lifetime * node.mods.lifetimeMul, rehit: s.tick, lastHit: new Map(), homing: node.mods.homing,
      splits: node.mods.splits, detonate: node.mods.detonate, areaMul: node.mods.areaMul, leap: s.leap ?? 0, color, shape: s.shape, packet, x: world.player.x, y: world.player.y,
    });
  }
}

export function updateDeliveries(world: World, dt: number): void {
  updateFalls(world, dt);
  updateAreas(world, dt);
  updateTraps(world, dt);
  updateOrbitals(world, dt);
  updateSummons(world, dt);
  updateStrikes(world, dt);
}

function updateAreas(world: World, dt: number): void {
  for (let i = world.areas.length - 1; i >= 0; i--) {
    const a = world.areas[i];
    a.life -= dt;
    a.radius += a.growth * dt;
    if (a.homing > 0) {
      const t = world.nearestEnemyOf(a.team, a.x, a.y, 8);
      if (t) {
        const d = length(t.x - a.x, t.y - a.y) || 1;
        const nx = a.x + ((t.x - a.x) / d) * a.homing * dt;
        const ny = a.y + ((t.y - a.y) / d) * a.homing * dt;
        if (!world.map.solidAt(nx, ny)) { a.x = nx; a.y = ny; }
      }
    }
    if (a.pull) pullTowardArea(world, a, dt);
    a.tickTimer -= dt;
    if (a.tickTimer <= 0) {
      a.tickTimer = a.tick;
      for (const t of world.queryEnemiesOfTeam(a.team, a.x, a.y, a.radius)) applyDamage(world, t, { ...a.packet, sourceX: a.x, sourceY: a.y, knockback: 0 });
      hitPropsCircle(world, a.x, a.y, a.radius, a.packet.amount, a.packet.elements, a.x, a.y);
      if (a.team === TEAM_PLAYER) touchGround(world, a.x, a.y, a.radius, a.packet.elements);
    }
    if (a.life <= 0) {
      if (a.detonate) explode(world, a.x, a.y, a.radius * 1.1, { ...a.packet, amount: a.packet.amount * 4 }, a.color);
      world.areas.splice(i, 1);
    }
  }
}

/** Gravity Well: enemies inside the zone drift toward its center (knockback-resistant foes less). */
function pullTowardArea(world: World, a: AreaZone, dt: number): void {
  for (const e of world.queryEnemiesOfTeam(a.team, a.x, a.y, a.radius)) {
    const dx = a.x - e.x;
    const dy = a.y - e.y;
    const d = length(dx, dy);
    if (d < 0.25) continue;
    const k = a.pull! * dt * (1 - (e.def?.knockbackResist ?? 0));
    // Moved like any other motion: a center-only check wedged bodies into corners and over chasms for good.
    const m = Math.min(k, d);
    moveActor(world.map, e, (dx / d) * m, (dy / d) * m, !!e.def?.flying);
  }
}

function updateTraps(world: World, dt: number): void {
  for (let i = world.traps.length - 1; i >= 0; i--) {
    const t = world.traps[i];
    t.armTime -= dt;
    t.life -= dt;
    if (t.homing > 0) {
      const e = world.nearestEnemyOf(TEAM_PLAYER, t.x, t.y, 7);
      if (e) {
        const d = length(e.x - t.x, e.y - t.y) || 1;
        const nx = t.x + ((e.x - t.x) / d) * t.homing * dt;
        const ny = t.y + ((e.y - t.y) / d) * t.homing * dt;
        if (!world.map.solidAt(nx, ny)) { t.x = nx; t.y = ny; }
      }
    }
    // One trap too many sets off the oldest.
    const crowded = i < world.traps.length - COMBAT.trapCap;
    const triggered = t.armTime <= 0 && (crowded || world.queryTeam(TEAM_ENEMY, t.x, t.y, t.triggerRadius).some((e) => e.ai?.state !== 'spawning'));
    if (triggered) {
      explode(world, t.x, t.y, t.blastRadius, t.packet, t.color, { root: t.rootOnBlast, splits: t.splits });
      world.traps.splice(i, 1);
    } else if (t.life <= 0) world.traps.splice(i, 1);
  }
}

/** Enemy projectiles alive this tick, gathered once for all shards. Scratch: only valid inside updateOrbitals. */
const hostileShots: Projectile[] = [];

function updateOrbitals(world: World, dt: number): void {
  if (world.orbitals.length === 0) return;
  const owner = world.player;
  let shots = 0; // a count, not `length = 0`: that would drop the array's storage every tick
  for (const p of world.projectiles) if (p.active && p.team === TEAM_ENEMY) hostileShots[shots++] = p;
  for (let i = world.orbitals.length - 1; i >= 0; i--) {
    const o = world.orbitals[i];
    o.life -= dt;
    o.angle += o.angularSpeed * dt;
    o.x = owner.x + Math.cos(o.angle) * o.orbitRadius;
    o.y = owner.y + Math.sin(o.angle) * o.orbitRadius;
    if (o.leap > 0 && o.life > 0 && leapAtFoe(world, o)) {
      world.orbitals.splice(i, 1);
      continue;
    }
    if (o.leap === 0) for (const e of world.queryTeam(TEAM_ENEMY, o.x, o.y, o.radius)) {
      const last = o.lastHit.get(e.id) ?? -99;
      if (world.time - last < o.rehit) continue;
      o.lastHit.set(e.id, world.time);
      applyDamage(world, e, { ...o.packet, sourceX: owner.x, sourceY: owner.y, knockback: 3 });
    }
    hitPropsOrbital(world, o);
    touchGround(world, o.x, o.y, 0, o.packet.elements);
    // Orbitals shield the weaver from enemy projectiles.
    for (let k = 0; k < shots; k++) {
      const p = hostileShots[k];
      if (p.active && length(p.x - o.x, p.y - o.y) < o.radius + p.radius) world.killProjectile(p);
    }
    if (o.life <= 0) {
      if (o.homing > 0 || o.splits > 0) launchShard(world, o.x, o.y, o.angle, o);
      if (o.detonate) scheduleDetonation(world, o.x, o.y, o.packet, o.color, o.areaMul);
      world.orbitals.splice(i, 1);
    }
  }
}

/** Seconds between two sparks of the crown, so that they do not all spend themselves on one foe. */
const LEAP_PAUSE = 0.05;
const LEAP_HOMING = 9;

/** Crown of Sparks: the spark goes for the nearest foe in its reach that no wall hides. */
function leapAtFoe(world: World, o: Orbital): boolean {
  if (world.time < world.leapReady) return false;
  const target = world.nearestEnemyOf(TEAM_PLAYER, o.x, o.y, o.leap);
  if (!target || target.ai?.state === 'spawning' || !canReach(world.map, o.x, o.y, target)) return false;
  world.leapReady = world.time + LEAP_PAUSE;
  launchShard(world, o.x, o.y, o.angle, o, target);
  world.events.emit('sparkLeap', { x: o.x, y: o.y, element: leadOf(o.packet.elements) });
  return true;
}

/** A shard hits an object at the pace it hits a foe (`rehit`), so a slow orbit is not a grinder. */
function hitPropsOrbital(world: World, o: Orbital): void {
  if (world.propsLeft === 0 || world.time - (o.lastHit.get(PROP_HIT) ?? -99) < o.rehit) return;
  const left = world.propsLeft;
  for (const p of world.props) {
    if (p.broken || length(p.x - o.x, p.y - o.y) > o.radius + p.def.radius) continue;
    o.lastHit.set(PROP_HIT, world.time);
    hitPropsCircle(world, o.x, o.y, o.radius, o.packet.amount, o.packet.elements, o.x, o.y);
    if (world.propsLeft < left) return;
    break;
  }
}

function launchShard(world: World, x: number, y: number, angle: number, o: { homing: number; splits: number; color: number; packet: DamagePacket; radius: number; detonate?: boolean; areaMul?: number }, at?: Actor): void {
  const target = at ?? world.nearestEnemyOf(TEAM_PLAYER, x, y, 12);
  const dir = target ? Math.atan2(target.y - y, target.x - x) : angle + Math.PI / 2;
  const speed = 18;
  world.spawnProjectile({
    team: TEAM_PLAYER, x, y, vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed, radius: o.radius, life: 1.4,
    // A spark was let go at one foe: it follows that foe's step.
    homing: at ? Math.max(o.homing, LEAP_HOMING) : o.homing, splits: o.splits, detonate: at ? !!o.detonate : false, areaMul: o.areaMul, shape: 'shard', color: o.color, packet: { ...o.packet },
  });
}

function updateSummons(world: World, dt: number): void {
  const p = world.player;
  for (let i = world.summons.length - 1; i >= 0; i--) {
    const s = world.summons[i];
    s.life -= dt;
    if (!s.anchored) {
      const ang = world.time * 1.6 + (s.index / Math.max(1, world.summons.length)) * Math.PI * 2;
      const tx = p.x + Math.cos(ang) * 1.5;
      const ty = p.y + Math.sin(ang) * 1.5;
      s.x += (tx - s.x) * Math.min(1, dt * 8);
      s.y += (ty - s.y) * Math.min(1, dt * 8);
    }
    s.fireTimer -= dt;
    if (s.fireTimer <= 0) {
      const told = s.obeyAim ? commandedFoe(world, s.x, s.y, SUMMON_RANGE) : null;
      if (told && told.id !== s.commandedId) world.events.emit('synergy', { id: 'syn.silent_command', x: s.x, y: s.y, toX: told.x, toY: told.y, value: told.radius });
      if (s.obeyAim) s.commandedId = told?.id ?? 0;
      const target = told ?? world.nearestEnemyOf(TEAM_PLAYER, s.x, s.y, SUMMON_RANGE);
      if (target && canReach(world.map, s.x, s.y, target)) {
        s.fireTimer = s.interval;
        const base = Math.atan2(target.y - s.y, target.x - s.x);
        const n = s.volley ?? 1;
        for (let k = 0; k < n; k++) {
          const a = base + (k - (n - 1) / 2) * 0.21;
          world.spawnProjectile({
            team: TEAM_PLAYER, x: s.x, y: s.y, vx: Math.cos(a) * 17, vy: Math.sin(a) * 17, radius: 0.16 * shotScale(s.areaMul),
            life: 0.9, pierce: s.pierce, bounces: s.bounces, homing: s.homing, shape: 'orb', color: s.color, packet: { ...s.packet, flags: s.packet.flags | DMG_SUMMON },
          });
        }
      } else s.fireTimer = 0.15;
    }
    if (s.life <= 0) {
      if (s.detonate) scheduleDetonation(world, s.x, s.y, s.packet, s.color, s.areaMul);
      world.summons.splice(i, 1);
    }
  }
}

function updateStrikes(world: World, dt: number): void {
  for (let i = world.strikes.length - 1; i >= 0; i--) {
    const s = world.strikes[i];
    s.timer -= dt;
    if (s.timer > 0) continue;
    world.strikes.splice(i, 1);
    const strip = s.angle !== undefined;
    const x1 = strip ? s.x + Math.cos(s.angle!) * s.radius : s.x;
    const y1 = strip ? s.y + Math.sin(s.angle!) * s.radius : s.y;
    if (strip) {
      world.events.emit('lineStrike', { x: s.x, y: s.y, angle: s.angle!, length: s.radius, width: s.width!, by: s.by ?? '' });
      hitPropsSegment(world, s.x, s.y, x1, y1, s.width! / 2, s.damage, s.element ? [s.element] : []);
    } else {
      world.events.emit('explosion', { x: s.x, y: s.y, radius: s.radius, color: 0xb6ff4a, element: s.element, enemy: true, by: s.by });
      hitPropsCircle(world, s.x, s.y, s.radius, s.damage, s.element ? [s.element] : [], s.x, s.y);
    }
    world.events.emit('shake', { trauma: s.group || s.radius < 1.3 ? 0.1 : 0.2 });
    for (const t of world.queryEnemiesOfTeam(s.team, s.x, s.y, s.radius + (strip ? s.width! : 0))) {
      if (strip && !touchesStrip(t.x, t.y, t.radius, s.x, s.y, s.angle!, s.radius, s.width!)) continue;
      if (s.group && t === world.player) {
        if (world.strikeGroup === s.group) continue;
        world.strikeGroup = s.group;
      }
      applyDamage(world, t, { amount: s.damage, elements: s.element ? [s.element] : [], potency: 1, critChance: 0, critMul: 1, sourceTeam: s.team, sourceX: s.x, sourceY: s.y, knockback: 6, lifesteal: 0, chillBonus: 0, root: false, flags: s.flags ?? 0, weave: null, by: s.owner ?? s.by, attack: s.attack });
    }
  }
}

