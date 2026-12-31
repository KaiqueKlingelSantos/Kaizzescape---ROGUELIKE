import { castDelayOf } from '../magic/compiler';
import { ENEMY_RULES, FEEL, LOOM } from '../data/balance';
import type { ElementId } from '../data/elements';
import type { PlayerStats } from '../data/relics';
import { applyDamage, canAct, makePacket, speedFactor } from '../combat/damage';
import { length, moveTowards } from '../core/math';
import { Tile } from '../world/tilemap';
import { moveActor, moveActorWith, roundCorners } from './motion';
import { pushOffProps, shatterPropsAround } from './props';
import { isCalm } from './ground';
import { onWet } from './leavings';
import { inBubble, inRootPatch, settleAfterDash } from './arena';
import { spawnCast } from './spells';
import { adjustRecharge, beginCast, dashContactReach, endCast, onDashContact, onDashStart, onDashTick, payShortfall, planCast } from './traits';
import { DMG_DOT, DMG_NO_REACT, DMG_NO_STATUS, TEAM_ENEMY, TEAM_PLAYER, type Actor } from './types';
import { QueryBuffer } from '../core/spatialHash';
import type { SimInput, World } from './world';

/** This tick's step on foot (reused). */
const stride = { x: 0, y: 0 };
/** Reused by the dash contact test (no allocation per tick). */
const dashScratch = new QueryBuffer<Actor>();

export interface PlayerState {
  mana: number;
  dashCharges: number;
  dashRechargeTimer: number;
  dashTime: number;
  dashDirX: number;
  dashDirY: number;
  /** Where the current dash started (it lands back here if it would end over the chasm with no ground in reach). */
  dashStartX: number;
  dashStartY: number;
  dashHits: Set<number>;
  strikeCooldown: number;
  castCooldown: number;
  recharge: number;
  rechargeTotal: number;
  castIndex: number;
  bufferDash: number;
  bufferStrike: number;
  bufferCast: number;
  aimDirX: number;
  aimDirY: number;
  hazardTimer: number;
  noManaCooldown: number;
  /** Dashes started this floor (Your Echo's phase 3 watches it to copy each dash). */
  dashSerial: number;
  /** Casts and blows this floor, and the element of the last (Your Echo watches them). */
  actSerial: number;
  actElement: ElementId | null;
}

export function createPlayerState(stats: PlayerStats): PlayerState {
  return {
    mana: stats.maxMana, dashCharges: stats.dashCharges, dashRechargeTimer: 0, dashTime: 0, dashDirX: 0, dashDirY: 1,
    dashStartX: 0, dashStartY: 0, dashHits: new Set(), strikeCooldown: 0, castCooldown: 0, recharge: 0, rechargeTotal: 1, castIndex: 0,
    bufferDash: 0, bufferStrike: 0, bufferCast: 0, aimDirX: 0, aimDirY: 1, hazardTimer: 0, noManaCooldown: 0, dashSerial: 0, actSerial: 0, actElement: null,
  };
}

/** What a blow leaves on the hero, its flash and its grace, wears off with time: also while they fall. */
export function settlePlayer(p: Actor, dt: number): void {
  if (p.invuln > 0) p.invuln -= dt;
  if (p.flash > 0) p.flash -= dt;
}

export function updatePlayer(world: World, input: SimInput, dt: number): void {
  const p = world.player;
  const ps = world.ps;
  const stats = world.stats;
  if (p.maxHp !== stats.maxHp) {
    p.hp = Math.min(stats.maxHp, p.hp * (stats.maxHp / p.maxHp));
    p.maxHp = stats.maxHp;
  }
  settlePlayer(p, dt);
  if (ps.noManaCooldown > 0) ps.noManaCooldown -= dt;
  ps.mana = Math.min(stats.maxMana, ps.mana + stats.manaRegen * world.gear.regenMul() * dt);

  if (ps.dashCharges < stats.dashCharges) {
    ps.dashRechargeTimer += dt;
    if (ps.dashRechargeTimer >= FEEL.dashRecharge) {
      ps.dashCharges++;
      ps.dashRechargeTimer = 0;
    }
  } else ps.dashRechargeTimer = 0;

  // Aim: direction from the player to the aim point on the gameplay plane.
  world.castHeld = input.castHeld;
  world.aimPointX = input.aimX;
  world.aimPointY = input.aimY;
  const ax = input.aimX - p.x;
  const ay = input.aimY - p.y;
  const alen = length(ax, ay);
  if (alen > 0.05) {
    ps.aimDirX = ax / alen;
    ps.aimDirY = ay / alen;
  }
  p.facing = Math.atan2(ps.aimDirY, ps.aimDirX);

  ps.bufferDash = input.dashPressed ? FEEL.inputBuffer : ps.bufferDash - dt;
  // A dash lasts longer than the buffer: a press made during it waits for its end.
  if (ps.dashTime > dt) {
    if (ps.bufferDash > 0) ps.bufferDash = FEEL.inputBuffer;
    if (ps.bufferStrike > 0) ps.bufferStrike = FEEL.inputBuffer;
  }
  // A press made during a blow is kept until the blow lets it through (sim/swing.ts).
  const { swing } = world;
  if (swing.holdsDash() && ps.bufferDash > 0) ps.bufferDash = FEEL.inputBuffer;
  ps.bufferStrike = input.strikePressed || (ps.bufferStrike > 0 && swing.holdsStrike()) ? FEEL.inputBuffer : ps.bufferStrike - dt;
  ps.bufferCast = input.castPressed || (ps.bufferCast > 0 && swing.holdsCast()) ? FEEL.inputBuffer : ps.bufferCast - dt;

  // Thornveil's root patches (phase 3) act as the biome hazard too.
  const under = Math.floor(p.y) * world.map.width + Math.floor(p.x);
  const onHazard = (world.map.tiles[under] === Tile.Hazard && !isCalm(world, under)) || inRootPatch(world, p.x, p.y);
  updateHazard(world, onHazard, dt);

  if (ps.dashTime > 0) updateDash(world, dt);
  else {
    if (ps.bufferDash > 0 && ps.dashCharges > 0 && canAct(p) && !swing.holdsDash()) startDash(world, input);
    else updateMovement(world, input, onHazard, dt);
  }

  swing.update(input, dt);

  ps.castCooldown -= dt;
  if (ps.recharge > 0) ps.recharge -= dt;
  if ((input.castHeld || ps.bufferCast > 0) && ps.castCooldown <= 0 && ps.recharge <= 0 && canAct(p) && !swing.holdsCast()) {
    ps.bufferCast = 0; // one press, one cast (or one "no mana")
    tryCast(world);
  }
}

function updateHazard(world: World, onHazard: boolean, dt: number): void {
  const ps = world.ps;
  // The timer runs off the hazard too: stepping out and back in must not hurt more often than standing in it.
  if (ps.hazardTimer > 0) ps.hazardTimer -= dt;
  if (!onHazard || ps.hazardTimer > 0) return;
  ps.hazardTimer = 0.5;
  applyDamage(world, world.player, makePacket({ cause: 'hazard', by: world.biome.id, amount: world.biome.hazard.dps * 0.5, sourceTeam: TEAM_ENEMY, elements: ['nature'], flags: DMG_NO_REACT | DMG_NO_STATUS | DMG_DOT, sourceX: world.player.x, sourceY: world.player.y }));
}

function updateMovement(world: World, input: SimInput, onHazard: boolean, dt: number): void {
  const p = world.player;
  let mx = input.moveX;
  let my = input.moveY;
  const len = length(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  const slowed = world.bubbles.length > 0 && inBubble(world, p.x, p.y);
  const free = speedFactor(p) * (onHazard ? 1 - world.biome.hazard.slow : 1) * (slowed ? ENEMY_RULES.bubble.moveMul : 1) * (onWet(world, p.x, p.y) ? ENEMY_RULES.wet.moveMul : 1);
  const speed = world.stats.moveSpeed * world.gear.steadied(free) * world.gear.speedMul() * world.swing.stepMul();
  const tvx = mx * speed;
  const tvy = my * speed;
  const accel = (len > 0.01 ? world.stats.moveSpeed / FEEL.accelTime : world.stats.moveSpeed / FEEL.decelTime) * dt;
  p.vx = moveTowards(p.vx, tvx, accel);
  p.vy = moveTowards(p.vy, tvy, accel);
  stride.x = (p.vx + p.kx) * dt;
  stride.y = (p.vy + p.ky) * dt;
  roundCorners(world.map, p, stride);
  moveActor(world.map, p, stride.x, stride.y);
  pushOffProps(world, p);
  const decay = Math.exp(-10 * dt);
  p.kx *= decay;
  p.ky *= decay;
}

function startDash(world: World, input: SimInput): void {
  const p = world.player;
  const ps = world.ps;
  const len = length(input.moveX, input.moveY);
  ps.dashDirX = len > 0.1 ? input.moveX / len : ps.aimDirX;
  ps.dashDirY = len > 0.1 ? input.moveY / len : ps.aimDirY;
  ps.dashCharges--;
  ps.dashSerial++;
  ps.dashTime = FEEL.dashDuration;
  ps.dashStartX = p.x;
  ps.dashStartY = p.y;
  ps.bufferDash = 0;
  ps.dashHits.clear();
  p.invuln = Math.max(p.invuln, FEEL.dashInvuln);
  world.events.emit('playerDash', { x: p.x, y: p.y, dirX: ps.dashDirX, dirY: ps.dashDirY });
  onDashStart(world);
  world.gear.onDashStart();
  world.deeds.onDashStart();
  world.swing.onDash();
}

function updateDash(world: World, dt: number): void {
  const p = world.player;
  const ps = world.ps;
  const speed = FEEL.dashDistance / FEEL.dashDuration;
  // The dash crosses the chasm (Tile.Rift) but never ends over it.
  moveActorWith(world.map, p, ps.dashDirX * speed * dt, ps.dashDirY * speed * dt, world.map.dashablePredicate);
  shatterPropsAround(world, p);
  p.vx = ps.dashDirX * world.stats.moveSpeed;
  p.vy = ps.dashDirY * world.stats.moveSpeed;
  ps.dashTime -= dt;
  if (ps.dashTime <= 0) settleAfterDash(world, p, ps.dashDirX, ps.dashDirY, ps.dashStartX, ps.dashStartY);
  onDashTick(world);
  world.deeds.onDashTick();
  const reach = dashContactReach(world);
  if (reach > 0) {
    const near = world.queryTeamInto(TEAM_ENEMY, p.x, p.y, p.radius + reach, dashScratch);
    for (let i = 0; i < near.count; i++) if (near.items[i].ai?.state !== 'spawning') onDashContact(world, near.items[i]);
  }
  const dashDamage = world.stats.dashDamage;
  if (dashDamage > 0) {
    for (const e of world.queryTeam(TEAM_ENEMY, p.x, p.y, p.radius + 0.3)) {
      if (ps.dashHits.has(e.id)) continue;
      ps.dashHits.add(e.id);
      applyDamage(world, e, makePacket({ amount: dashDamage * world.stats.damageMul, sourceTeam: TEAM_PLAYER, elements: ['nature'], sourceX: p.x, sourceY: p.y, knockback: 3 }));
    }
  }
}

function tryCast(world: World): void {
  const ps = world.ps;
  const p = world.player;
  const { casts } = world.run.compiled;
  if (casts.length === 0) return;
  if (ps.castIndex >= casts.length) ps.castIndex = 0;
  // Traits may change what fires (Ilunë fuses two casts) and how a shortfall is paid (Vessa pays in HP).
  const plan = planCast(world, casts, ps.castIndex, world.stats);
  const cast = plan.cast;
  const manaCost = plan.manaCost * world.gear.costMul();
  const held = ps.mana;
  if (ps.mana >= manaCost || world.gear.callTide(manaCost - ps.mana)) ps.mana -= manaCost;
  else if (!payShortfall(world, manaCost)) {
    if (ps.noManaCooldown <= 0) {
      world.events.emit('noMana', { needed: manaCost });
      ps.noManaCooldown = 0.6;
    }
    ps.castCooldown = 0.1;
    return;
  }
  if (cast.hpCost > 0) {
    // Blood Tithe: paid in health, never lethal, and not counted as being hurt (no i-frames, no flawless break).
    const paid = Math.min(cast.hpCost, Math.max(0, p.hp - 1));
    if (paid > 0) {
      p.hp -= paid;
      world.events.emit('hpPaid', { x: p.x, y: p.y, amount: paid });
    }
  }
  const ox = p.x + ps.aimDirX * 0.6;
  const oy = p.y + ps.aimDirY * 0.6;
  // Delivery use on this floor, per cast node (the Archivist copies the most used one).
  for (const n of cast.nodes) world.deliveryUse[n.kind]++;
  const scale = beginCast(world, plan) * world.gear.beginCast(cast, held);
  spawnCast(world, cast, ox, oy, ps.aimDirX, ps.aimDirY, scale);
  endCast(world);
  world.deeds.onCast(cast);
  if (world.stats.echoChance > 0 && world.rngCombat.next() < world.stats.echoChance) {
    world.addTimer(0.22, () => spawnCast(world, cast, world.player.x, world.player.y, world.ps.aimDirX, world.ps.aimDirY, 0.8));
  }
  const threw = cast.nodes[cast.nodes.length - 1]?.elements;
  ps.actSerial++;
  ps.actElement = threw?.length ? threw[threw.length - 1] : null;
  world.events.emit('cast', {
    x: ox, y: oy, dirX: ps.aimDirX, dirY: ps.aimDirY,
    kinds: cast.nodes.map((n) => n.kind), elements: [...new Set(cast.nodes.flatMap((n) => n.elements))], mana: manaCost,
  });
  ps.castCooldown = castDelayOf(cast, world.stats) / world.gear.tempo();
  ps.castIndex += plan.consumed;
  if (ps.castIndex >= casts.length) {
    ps.castIndex = 0;
    ps.rechargeTotal = adjustRecharge(world, (LOOM.baseRecharge + 0.03 * world.run.loom.filter(Boolean).length) * world.stats.rechargeMul);
    ps.recharge = ps.rechargeTotal;
    world.gear.onRecharge();
    world.events.emit('loomRecharge', { duration: ps.recharge });
  }
}
