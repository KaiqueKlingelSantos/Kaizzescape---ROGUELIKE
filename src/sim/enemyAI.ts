import { COMBAT } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import { applyDamage, canAct, hasStatus, makePacket, speedFactor } from '../combat/damage';
import { explode } from './deliveries';
import { hasLineOfSight, moveActor } from './motion';
import { TEAM_ENEMY, type Actor, type AIState } from './types';
import type { World } from './world';

/**
 * Enemy brains: a finite state machine (spawning → chase → windup → active → recover, with stagger
 * and boss transitions) driven by data-defined attack timelines. Fairness rules: every damaging
 * attack is telegraphed, attack tokens cap simultaneous attackers, and spawns have a grace period.
 */
const tmp = { x: 0, y: 0 };

export function releaseToken(world: World, a: Actor): void {
  const ai = a.ai;
  if (!ai || !ai.tokenHeld || !ai.attack) return;
  if (ai.attack.token === 'melee') world.tokens.melee = Math.max(0, world.tokens.melee - 1);
  else if (ai.attack.token === 'ranged') world.tokens.ranged = Math.max(0, world.tokens.ranged - 1);
  ai.tokenHeld = false;
}

function tryAcquireToken(world: World, atk: AttackDef): boolean {
  if (atk.token === 'melee') {
    if (world.tokens.melee >= COMBAT.enemyMeleeTokens) return false;
    world.tokens.melee++;
  } else if (atk.token === 'ranged') {
    if (world.tokens.ranged >= COMBAT.enemyRangedTokens) return false;
    world.tokens.ranged++;
  }
  return true;
}

export function updateEnemies(world: World, dt: number): void {
  const p = world.player;
  world.flow.update(p.x, p.y);
  for (const a of world.actors) {
    if (!a.alive || a.team !== TEAM_ENEMY || !a.ai) continue;
    updateEnemy(world, a, a.ai, dt);
  }
}

function isBoss(a: Actor): boolean {
  return a.def?.archetype === 'boss';
}

function updateEnemy(world: World, a: Actor, ai: AIState, dt: number): void {
  if (a.flash > 0) a.flash -= dt;
  if (a.coreExposed > 0) {
    a.coreExposed -= dt;
    if (a.coreExposed <= 0) world.events.emit('bossCore', { exposed: false });
  }
  for (const [id, t] of ai.cooldowns) if (t > 0) ai.cooldowns.set(id, t - dt);

  if (ai.state === 'spawning' || ai.state === 'transition') {
    ai.timer -= dt;
    if (ai.timer <= 0) {
      if (ai.state === 'spawning') for (const atk of a.def!.attacks) ai.cooldowns.set(atk.id, 0.5 + world.rngAi.next() * 0.9);
      ai.state = 'chase';
    }
    return;
  }

  if (!canAct(a)) {
    if (ai.state === 'windup' || ai.state === 'active') cancelAttack(world, a, ai);
    applyExternalMotion(world, a, dt);
    return;
  }

  switch (ai.state) {
    case 'stagger':
      ai.timer -= dt;
      if (ai.timer <= 0) ai.state = 'chase';
      a.vx *= 0.8;
      a.vy *= 0.8;
      break;
    case 'chase':
      think(world, a, ai, dt);
      if (ai.state === 'chase') locomotion(world, a, ai, dt);
      break;
    case 'windup':
      ai.timer -= dt;
      a.vx *= 0.7;
      a.vy *= 0.7;
      if (ai.timer <= 0) beginActive(world, a, ai);
      break;
    case 'active':
      updateActive(world, a, ai, dt);
      break;
    case 'recover':
      ai.timer -= dt;
      a.vx *= 0.75;
      a.vy *= 0.75;
      if (ai.timer <= 0) ai.state = 'chase';
      break;
    default:
      break;
  }
  applyExternalMotion(world, a, dt);
}

function applyExternalMotion(world: World, a: Actor, dt: number): void {
  const flying = !!a.def?.flying;
  moveActor(world.map, a, (a.vx + a.kx) * dt, (a.vy + a.ky) * dt, flying);
  const decay = Math.exp(-9 * dt);
  a.kx *= decay;
  a.ky *= decay;
}

function cancelAttack(world: World, a: Actor, ai: AIState): void {
  world.events.emit('telegraphCancel', { id: ai.telegraphId });
  releaseToken(world, a);
  if (ai.attack) ai.cooldowns.set(ai.attack.id, ai.attack.cooldown * 0.5);
  ai.state = 'chase';
  ai.attack = null;
}

function think(world: World, a: Actor, ai: AIState, dt: number): void {
  ai.brainTimer -= dt;
  if (ai.brainTimer > 0) return;
  ai.brainTimer = 0.1 + world.rngAi.next() * 0.06;
  const p = world.player;
  if (!p.alive) return;
  const d = Math.hypot(p.x - a.x, p.y - a.y);
  const def = a.def!;
  const options: AttackDef[] = [];
  for (const atk of def.attacks) {
    if ((ai.cooldowns.get(atk.id) ?? 0) > 0) continue;
    if (d < atk.minRange || d > atk.maxRange) continue;
    if (atk.phases && !atk.phases.includes(a.phase)) continue;
    if (atk.kind === 'summon' && a.summonCount >= (isBoss(a) ? 6 : 4)) continue;
    if ((atk.kind === 'volley' || atk.kind === 'lunge' || atk.kind === 'dive') && !hasLineOfSight(world.map, a.x, a.y, p.x, p.y)) continue;
    options.push(atk);
  }
  if (options.length === 0) return;
  const atk = options[world.rngAi.weightedIndex(options.map((o) => o.weight))];
  if (!tryAcquireToken(world, atk)) return;
  ai.tokenHeld = atk.token !== 'none';
  startWindup(world, a, ai, atk);
}

function startWindup(world: World, a: Actor, ai: AIState, atk: AttackDef): void {
  const p = world.player;
  ai.attack = atk;
  ai.state = 'windup';
  ai.hitDone = false;
  const phaseSpeed = isBoss(a) && a.phase >= 3 ? 0.85 : 1;
  ai.timer = atk.telegraph * phaseSpeed * (hasStatus(a, 'exposed') ? 1.25 : 1);
  // Intentional aim error for ranged attacks: never perfect.
  const err = atk.kind === 'volley' ? (world.rngAi.next() - 0.5) * 0.12 : 0;
  const ang = Math.atan2(p.y - a.y, p.x - a.x) + err;
  ai.dirX = Math.cos(ang);
  ai.dirY = Math.sin(ang);
  ai.aimX = p.x;
  ai.aimY = p.y;
  a.facing = ang;
  ai.telegraphId = world.nextId();
  const base = { id: ai.telegraphId, x: a.x, y: a.y, angle: ang, duration: ai.timer, actorId: a.id, width: 0, arcDeg: 0, radius: 0 };
  switch (atk.kind) {
    case 'swipe': world.events.emit('telegraph', { ...base, kind: 'cone', radius: atk.radius, arcDeg: atk.arcDeg }); break;
    case 'lunge':
    case 'dive': world.events.emit('telegraph', { ...base, kind: 'line', radius: atk.radius, width: a.radius * 2.2 }); break;
    case 'slam':
    case 'explode': world.events.emit('telegraph', { ...base, kind: 'circle', radius: atk.radius }); break;
    case 'vineSweep': world.events.emit('telegraph', { ...base, kind: 'cone', radius: atk.radius, arcDeg: atk.arcDeg, actorId: 0 }); break;
    case 'rootSlam': scheduleRootSlams(world, a, atk, ai.timer); world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + 0.8 }); break;
    default: world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + 0.7 }); break;
  }
  world.events.emit('enemyAttack', { actorId: a.id, kind: atk.kind, x: a.x, y: a.y });
}

function scheduleRootSlams(world: World, a: Actor, atk: AttackDef, telegraph: number): void {
  const repeats = atk.repeats ?? 1;
  const strike = () => {
    if (!a.alive) return;
    const p = world.player;
    const id = world.nextId();
    world.strikes.push({ id, x: p.x, y: p.y, radius: atk.radius, timer: telegraph, damage: atk.damage * a.damageMul, team: TEAM_ENEMY, element: 'nature', telegraphId: id });
    world.events.emit('telegraph', { id, kind: 'circle', x: p.x, y: p.y, radius: atk.radius, angle: 0, arcDeg: 360, width: 0, duration: telegraph, actorId: 0 });
  };
  strike();
  for (let k = 1; k < repeats; k++) world.addTimer(k * 0.5, strike);
}

function enemyPacket(a: Actor, atk: AttackDef, x = a.x, y = a.y) {
  return makePacket({ amount: atk.damage * a.damageMul, sourceTeam: TEAM_ENEMY, elements: atk.projectile?.element ? [atk.projectile.element] : [], sourceX: x, sourceY: y, knockback: 5, flags: 0 });
}

function hitPlayerIfInCone(world: World, a: Actor, atk: AttackDef): void {
  const p = world.player;
  const d = Math.hypot(p.x - a.x, p.y - a.y);
  if (d > atk.radius + p.radius) return;
  const ang = Math.atan2(p.y - a.y, p.x - a.x);
  let diff = Math.abs(ang - Math.atan2(a.ai!.dirY, a.ai!.dirX)) % (Math.PI * 2);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  if (diff <= (atk.arcDeg * Math.PI) / 360 + 0.15) applyDamage(world, p, enemyPacket(a, atk));
}

function spawnEnemyProjectiles(world: World, a: Actor, atk: AttackDef, baseAngle: number, spreadTotalDeg: number): void {
  const spec = atk.projectile!;
  const n = spec.count;
  const full = spreadTotalDeg >= 360;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : full ? i / n : i / (n - 1) - 0.5;
    const ang = baseAngle + (full ? t * Math.PI * 2 : t * (spreadTotalDeg * Math.PI) / 180);
    world.spawnProjectile({
      team: TEAM_ENEMY, x: a.x + Math.cos(ang) * (a.radius + 0.2), y: a.y + Math.sin(ang) * (a.radius + 0.2),
      vx: Math.cos(ang) * spec.speed, vy: Math.sin(ang) * spec.speed, radius: spec.radius, life: spec.life,
      shape: 'orb', color: spec.color, packet: enemyPacket(a, atk),
    });
  }
}

function beginActive(world: World, a: Actor, ai: AIState): void {
  const atk = ai.attack!;
  ai.state = 'active';
  ai.timer = atk.active;
  ai.emitTimer = 0;
  ai.emitAngle = Math.atan2(ai.dirY, ai.dirX);
  const baseAngle = ai.emitAngle;
  switch (atk.kind) {
    case 'swipe': hitPlayerIfInCone(world, a, atk); break;
    case 'slam':
      world.events.emit('explosion', { x: a.x, y: a.y, radius: atk.radius, color: a.def!.accent, element: null, enemy: true });
      world.events.emit('shake', { trauma: 0.25 });
      if (Math.hypot(world.player.x - a.x, world.player.y - a.y) <= atk.radius + world.player.radius) applyDamage(world, world.player, enemyPacket(a, atk));
      break;
    case 'explode':
      explode(world, a.x, a.y, atk.radius, enemyPacket(a, atk), a.def!.accent, { hitsAll: true });
      world.killActor(a);
      break;
    case 'volley': spawnEnemyProjectiles(world, a, atk, baseAngle, atk.projectile!.spreadDeg * (atk.projectile!.count - 1)); break;
    case 'radial': spawnEnemyProjectiles(world, a, atk, baseAngle, 360); break;
    case 'summon': summonMinions(world, a, atk); break;
    default: break;
  }
}

function summonMinions(world: World, a: Actor, atk: AttackDef): void {
  const count = atk.summonCount ?? 1;
  for (let i = 0; i < count; i++) {
    const ang = world.rngAi.next() * Math.PI * 2;
    for (let tries = 0; tries < 6; tries++) {
      const r = a.radius + 1.2 + tries * 0.4;
      const x = a.x + Math.cos(ang + tries) * r;
      const y = a.y + Math.sin(ang + tries) * r;
      if (!world.map.circleFree(x, y, 0.5, (t) => world.map.isWalkableTile(t))) continue;
      world.spawnEnemy(atk.summonId!, x, y, { room: a.roomIndex, summonerId: a.id });
      a.summonCount++;
      break;
    }
  }
}

function updateActive(world: World, a: Actor, ai: AIState, dt: number): void {
  const atk = ai.attack!;
  const p = world.player;
  ai.timer -= dt;
  switch (atk.kind) {
    case 'lunge':
    case 'dive': {
      const speed = atk.radius / atk.active;
      a.vx = ai.dirX * speed;
      a.vy = ai.dirY * speed;
      if (!ai.hitDone && Math.hypot(p.x - a.x, p.y - a.y) <= a.radius + p.radius + 0.25) {
        ai.hitDone = true;
        applyDamage(world, p, enemyPacket(a, atk));
      }
      break;
    }
    case 'spiral':
      ai.emitTimer -= dt;
      if (ai.emitTimer <= 0) {
        ai.emitTimer = 0.13;
        ai.emitAngle += 0.37;
        spawnEnemyProjectiles(world, a, atk, ai.emitAngle, 360);
      }
      break;
    case 'vineSweep': {
      const progress = 1 - Math.max(0, ai.timer) / atk.active;
      const start = Math.atan2(ai.dirY, ai.dirX) - (atk.arcDeg * Math.PI) / 360;
      ai.emitAngle = start + progress * ((atk.arcDeg * Math.PI) / 180);
      const d = Math.hypot(p.x - a.x, p.y - a.y);
      if (!ai.hitDone && d <= atk.radius) {
        let diff = Math.abs(Math.atan2(p.y - a.y, p.x - a.x) - ai.emitAngle) % (Math.PI * 2);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < 0.12 + p.radius / Math.max(1, d)) {
          ai.hitDone = true;
          applyDamage(world, p, enemyPacket(a, atk));
        }
      }
      break;
    }
    default:
      a.vx *= 0.8;
      a.vy *= 0.8;
  }
  if (ai.timer <= 0) beginRecover(world, a, ai);
}

function beginRecover(world: World, a: Actor, ai: AIState): void {
  const atk = ai.attack!;
  releaseToken(world, a);
  ai.state = 'recover';
  ai.timer = atk.recovery;
  ai.cooldowns.set(atk.id, atk.cooldown * (isBoss(a) && a.phase >= 3 ? 0.75 : 1));
  if (isBoss(a) && (atk.kind === 'rootSlam' || atk.kind === 'swipe' || atk.kind === 'spiral')) {
    a.coreExposed = atk.recovery + 0.4;
    world.events.emit('bossCore', { exposed: true });
  }
}

function locomotion(world: World, a: Actor, ai: AIState, dt: number): void {
  const p = world.player;
  const def = a.def!;
  const dx = p.x - a.x;
  const dy = p.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  let [minR, maxR] = def.preferredRange;
  const meleeNoToken = def.attacks.every((x) => x.token === 'melee') && world.tokens.melee >= COMBAT.enemyMeleeTokens;
  if (meleeNoToken) { minR = 2.4; maxR = 3.4; }
  let mx = 0;
  let my = 0;
  if (d > maxR) {
    if (def.flying || !world.flow.direction(a.x, a.y, tmp)) { tmp.x = dx / d; tmp.y = dy / d; }
    mx = tmp.x;
    my = tmp.y;
  } else if (d < minR) {
    mx = -dx / d;
    my = -dy / d;
  } else {
    ai.strafeTimer -= dt;
    if (ai.strafeTimer <= 0) {
      ai.strafeTimer = 1.4 + world.rngAi.next() * 1.4;
      ai.strafeSign = -ai.strafeSign;
    }
    mx = (-dy / d) * ai.strafeSign * 0.7;
    my = (dx / d) * ai.strafeSign * 0.7;
  }
  // Separation keeps crowds readable.
  for (const o of world.queryTeam(TEAM_ENEMY, a.x, a.y, a.radius + 0.9)) {
    if (o === a) continue;
    const ox = a.x - o.x;
    const oy = a.y - o.y;
    const od = Math.hypot(ox, oy) || 0.01;
    mx += (ox / od) * 0.8;
    my += (oy / od) * 0.8;
  }
  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  const speed = def.speed * a.speedMul * speedFactor(a) * (isBoss(a) && a.phase >= 3 ? 1.25 : 1);
  const k = Math.min(1, dt * 8);
  a.vx += (mx * speed - a.vx) * k;
  a.vy += (my * speed - a.vy) * k;
  a.facing = Math.atan2(dy, dx);
}
