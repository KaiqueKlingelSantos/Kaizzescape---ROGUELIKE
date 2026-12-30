import { COMBAT, ENEMY_RULES } from '../data/balance';
import { applyDamage } from '../combat/damage';
import { LOOM_LIMITS } from '../magic/compiler';
import { explode, leadOf, scheduleDetonation, secondOf } from './deliveries';
import { TEAM_ENEMY, TEAM_PLAYER, type Actor, type Projectile } from './types';
import { inBubble, reelProjectile } from './arena';
import { trySwallow } from './enemyRules';
import { hitPropsProjectile } from './props';
import { touchGround } from './ground';
import { lightWax } from './twins';
import type { World } from './world';
import { length } from '../core/math';

/**
 * Kinematic projectile simulation: homing → pull → sub-stepped sweep against tiles (bounce/impact)
 * and actors (pierce/impact) → lifetime. No physics engine involvement; nothing tunnels.
 */
export function updateProjectiles(world: World, frameDt: number): void {
  const bubbles = world.bubbles.length > 0;
  for (const p of world.projectiles) {
    if (!p.active) continue;
    // Inside a time bubble the player's projectiles live and fly at a fraction of normal time.
    const dt = bubbles && p.team === TEAM_PLAYER && inBubble(world, p.x, p.y) ? frameDt * ENEMY_RULES.bubble.projectileMul : frameDt;
    p.life -= dt;
    if (p.life <= 0) {
      onExpire(world, p);
      world.killProjectile(p);
      continue;
    }
    if (p.boomerang && steerBoomerang(world, p)) continue;
    if (p.homing > 0) steerHoming(world, p, dt);
    if (p.pullRadius > 0) pullEnemies(world, p, dt);
    if (p.turn) {
      const c = Math.cos(p.turn * dt), s = Math.sin(p.turn * dt), vx = p.vx;
      p.vx = vx * c - p.vy * s;
      p.vy = vx * s + p.vy * c;
    }
    if (p.wave > 0) weave(world, p, dt);
    // A Light Devourer swallows matching player projectiles within its reach (body + ENEMY_RULES.swallow.reach). The
    // check runs before the move: no projectile covers that margin in one tick, so none reaches the body unswallowed.
    if (world.swallowerCount > 0 && p.team === TEAM_PLAYER && trySwallow(world, p)) continue;
    // The Sovereign's throne reels the player's projectiles in (and absorbs those that reach it).
    if (world.heart.reel > 0 && p.team === TEAM_PLAYER && reelProjectile(world, p, dt)) continue;
    stepProjectile(world, p, dt);
  }
}

/**
 * Boomerang path: past half its life the projectile turns back toward the player and may hit the same foes
 * again. Returns true when it was caught (removed without an expire burst).
 */
function steerBoomerang(world: World, p: Projectile): boolean {
  if (!p.returning && p.life <= p.maxLife * 0.5) {
    p.returning = true;
    p.hitIds.length = 0;
    p.life = p.maxLife; // the return leg gets a fresh timer so it can always reach the caster
  }
  if (!p.returning) return false;
  const owner = world.player;
  const dx = owner.x - p.x;
  const dy = owner.y - p.y;
  const d = length(dx, dy);
  if (d < 0.6 || !owner.alive) {
    world.killProjectile(p);
    return true;
  }
  p.vx = (dx / d) * p.speed;
  p.vy = (dy / d) * p.speed;
  return false;
}

/** Sideways weave: displaces the projectile across its heading without changing the heading itself. */
function weave(world: World, p: Projectile, dt: number): void {
  const before = Math.sin(p.wavePhase);
  p.wavePhase += dt * 11;
  const off = (Math.sin(p.wavePhase) - before) * p.wave;
  const nx = p.x - (p.vy / p.speed) * off;
  const ny = p.y + (p.vx / p.speed) * off;
  if (!world.map.solidAt(nx, ny)) { p.x = nx; p.y = ny; }
}

function steerHoming(world: World, p: Projectile, dt: number): void {
  p.homingTimer -= dt;
  let target = p.homingTarget ? world.actorById(p.homingTarget) : undefined;
  if (!target || p.homingTimer <= 0) {
    p.homingTimer = 0.12;
    target = world.nearestEnemyOf(p.team, p.x, p.y, 11, p.hitIds.length ? p.hitIds : undefined) ?? undefined;
    p.homingTarget = target?.id ?? 0;
  }
  if (!target) return;
  const desired = Math.atan2(target.y - p.y, target.x - p.x);
  const current = Math.atan2(p.vy, p.vx);
  let delta = desired - current;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  const maxTurn = p.homing * dt;
  const turn = Math.max(-maxTurn, Math.min(maxTurn, delta));
  const a = current + turn;
  p.vx = Math.cos(a) * p.speed;
  p.vy = Math.sin(a) * p.speed;
}

function pullEnemies(world: World, p: Projectile, dt: number): void {
  for (const e of world.queryEnemiesOfTeam(p.team, p.x, p.y, p.pullRadius)) {
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = length(dx, dy) || 1;
    const k = 22 * dt * (1 - d / p.pullRadius) * (1 - (e.def?.knockbackResist ?? 0));
    e.kx += (dx / d) * k * 4;
    e.ky += (dy / d) * k * 4;
  }
}

function stepProjectile(world: World, p: Projectile, dt: number): void {
  const dist = p.speed * dt;
  const steps = Math.max(1, Math.ceil(dist / Math.max(0.15, p.radius)));
  const sx = (p.vx * dt) / steps;
  const sy = (p.vy * dt) / steps;
  for (let i = 0; i < steps; i++) {
    const nx = p.x + sx;
    const ny = p.y + sy;
    if (world.map.solidAt(nx, ny)) {
      if (handleWall(world, p, nx, ny)) return;
      continue;
    }
    p.x = nx;
    p.y = ny;
    hitPropsProjectile(world, nx, ny, p.radius, p.packet.amount, p.packet.elements, p.hitIds);
    if (p.team !== TEAM_ENEMY) touchGround(world, nx, ny, 0, p.packet.elements);
    const target = findTarget(world, p);
    if (target) {
      p.hitIds.push(target.id);
      p.packet.sourceX = p.x - p.vx * 0.05;
      p.packet.sourceY = p.y - p.vy * 0.05;
      if (p.strike) world.swing.shotHit(target, p.strike, p.packet.sourceX, p.packet.sourceY);
      else applyDamage(world, target, p.packet);
      if (p.pierce > 0) {
        p.pierce--;
        continue;
      }
      onImpact(world, p);
      world.killProjectile(p);
      return;
    }
  }
}

/** Returns true if the projectile died. */
function handleWall(world: World, p: Projectile, nx: number, ny: number): boolean {
  if (p.team !== TEAM_ENEMY) world.rooms.tryRevealSecret(nx, ny, 0.6);
  if (p.boomerang && !p.returning) {
    // A boomerang that meets a wall on the way out turns back early instead of breaking.
    p.returning = true;
    p.hitIds.length = 0;
    p.life = p.maxLife;
    p.vx = -p.vx;
    p.vy = -p.vy;
    world.events.emit('explosion', { x: p.x, y: p.y, radius: 0.35, color: p.color, element: null, enemy: false });
    return false;
  }
  if (p.by === 'enemy.wax_ember') lightWax(world, nx, ny);
  if (p.bounces > 0) {
    p.bounces--;
    const blockX = world.map.solidAt(nx, p.y);
    const blockY = world.map.solidAt(p.x, ny);
    if (blockX || !blockY) p.vx = -p.vx;
    if (blockY || !blockX) p.vy = -p.vy;
    p.hitIds.length = 0; // a ricochet may strike the same foe again
    if (p.bounceBurst > 0) explode(world, p.x, p.y, p.bounceBurst, { ...p.packet, amount: p.packet.amount * 0.5, knockback: 2 }, p.color);
    world.events.emit('explosion', { x: p.x, y: p.y, radius: 0.35, color: p.color, element: null, enemy: p.team === TEAM_ENEMY, by: p.by });
    return false;
  }
  onImpact(world, p);
  world.killProjectile(p);
  return true;
}

function findTarget(world: World, p: Projectile): Actor | null {
  const targets = world.queryEnemiesOfTeam(p.team, p.x, p.y, p.radius);
  let best: Actor | null = null;
  let bestD = Infinity;
  for (const t of targets) {
    if (t.ai?.state === 'spawning' || p.hitIds.includes(t.id)) continue;
    if (t.team !== TEAM_ENEMY && t.invuln > 0) continue; // dodged: projectile passes through the dashing weaver
    const d = (t.x - p.x) ** 2 + (t.y - p.y) ** 2;
    if (d < bestD) { bestD = d; best = t; }
  }
  return best;
}

function onImpact(world: World, p: Projectile): void {
  world.events.emit('explosion', { x: p.x, y: p.y, radius: p.radius * 1.6, color: p.color, element: leadOf(p.packet.elements), element2: secondOf(p.packet.elements), enemy: p.team === TEAM_ENEMY, by: p.by });
  spawnSplits(world, p);
  if (p.detonate) scheduleDetonation(world, p.x, p.y, p.packet, p.color, p.areaMul);
  if (p.strike) world.swing.shotEnd(p.strike, p.x, p.y);
}

function onExpire(world: World, p: Projectile): void {
  if (p.team === TEAM_ENEMY) return;
  if (p.strike) world.swing.shotEnd(p.strike, p.x, p.y);
  spawnSplits(world, p);
  if (p.detonate) scheduleDetonation(world, p.x, p.y, p.packet, p.color, p.areaMul);
}

function spawnSplits(world: World, p: Projectile): void {
  if (p.splits <= 0 || p.generation >= LOOM_LIMITS.maxSplitGeneration) return;
  const base = Math.atan2(p.vy, p.vx);
  // Step back out of walls before splitting.
  const bx = p.x - (p.vx / (p.speed || 1)) * 0.3;
  const by = p.y - (p.vy / (p.speed || 1)) * 0.3;
  for (let i = 0; i < p.splits; i++) {
    const a = base + Math.PI + ((i + 0.5) / p.splits - 0.5) * Math.PI * 1.6 + Math.PI;
    const speed = Math.max(10, p.speed * 0.85);
    world.spawnProjectile({
      team: p.team, x: bx, y: by, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, radius: p.radius * 0.7, life: 0.55,
      generation: p.generation + 1, homing: p.homing, shape: p.shape, color: p.color, areaMul: p.areaMul,
      packet: { ...p.packet, amount: p.packet.amount * COMBAT.splitDamage }, hitIds: [], pierce: 0, bounces: 0,
    });
  }
}
