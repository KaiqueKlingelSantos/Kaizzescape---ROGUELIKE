import { ELEMENTS } from '../data/elements';
import { LOOM } from '../data/balance';
import { PALETTE } from '../data/harmony';
import { makePacket } from '../combat/damage';
import type { CastNode, CompiledCast } from '../magic/compiler';
import { castBeam, castChain, dropBlast, explode, scheduleDetonation, shotScale, spawnArea, spawnOrbitals, spawnSummon, spawnTrap } from './deliveries';
import { rayFreeDistance } from './motion';
import { TEAM_PLAYER, type DamagePacket } from './types';
import type { World } from './world';
import { length } from '../core/math';

/** Neutral Weave color used when a cast carries no element. */
export const RAW_WEAVE_COLOR = PALETTE.raw.main;

export function nodeColor(node: CastNode): number {
  return node.elements.length ? ELEMENTS[node.elements[node.elements.length - 1]].color : RAW_WEAVE_COLOR;
}

/** Builds the damage packet for one cast node from sigil stats, modifiers, synergies and player stats. */
export function buildPacket(world: World, node: CastNode, scale: number): DamagePacket {
  const stats = world.stats;
  let elementBonus = 0;
  for (const e of node.elements) elementBonus += stats.elementDamage[e] ?? 0;
  const base = node.delivery.stats!.damage;
  return makePacket({
    amount: base * node.mods.damageMul * node.effects.damageMul * stats.damageMul * stats.spellMul * (1 + elementBonus) * scale,
    sourceTeam: TEAM_PLAYER,
    elements: node.elements,
    potency: (node.mods.conversion ? 2 : 1) * node.effects.potencyMul,
    critChance: stats.critChance + node.effects.critBonus + node.mods.critBonus + world.traits.castCritBonus,
    critMul: stats.critMul,
    lifesteal: node.effects.lifesteal,
    chillBonus: node.effects.chillOnHit,
    root: !!node.delivery.stats!.root,
    weave: node.synergies.length > 0 ? node.effects : null,
    knockback: node.delivery.stats!.shape === 'heavyOrb' ? 7 : 1.5,
  });
}

export function spawnCast(world: World, cast: CompiledCast, ox: number, oy: number, dirX: number, dirY: number, scale: number): void {
  const crit = world.traits.castCritBonus; // the echoes come after the cast has ended
  for (const node of cast.nodes) {
    spawnNode(world, node, ox, oy, dirX, dirY, scale);
    for (let k = 1; k <= node.mods.echoes; k++) {
      world.addTimer(0.22 * k, () => {
        const p = world.player;
        if (!p.alive) return;
        world.traits.castCritBonus = crit;
        spawnNode(world, node, p.x + world.ps.aimDirX * 0.6, p.y + world.ps.aimDirY * 0.6, world.ps.aimDirX, world.ps.aimDirY, scale * 0.9 * node.effects.echoDamageMul);
        world.traits.castCritBonus = 0;
      });
    }
  }
}

/**
 * Aim point for placed deliveries: clamped to range and stopped before walls. The cast origin sits a little ahead of
 * the player, so against a wall it can lie inside it: the spell then lands at the player's feet instead of fizzling.
 */
export function placementPoint(world: World, ox: number, oy: number, dirX: number, dirY: number, range: number, out = { x: 0, y: 0 }): { x: number; y: number } {
  const p = world.player;
  const dx = world.aimPointX - p.x;
  const dy = world.aimPointY - p.y;
  if (world.map.solidAt(ox, oy)) {
    out.x = p.x;
    out.y = p.y;
    return out;
  }
  // Measured from the hero, like the aim: the origin's lead would carry the spell that much past the cursor.
  const lead = (ox - p.x) * dirX + (oy - p.y) * dirY;
  const want = Math.min(range, Math.max(1.2, length(dx, dy)) - lead);
  const free = rayFreeDistance(world.map, ox, oy, dirX, dirY, want);
  out.x = ox + dirX * free;
  out.y = oy + dirY * free;
  return out;
}

export function spawnNode(world: World, node: CastNode, ox: number, oy: number, dirX: number, dirY: number, scale: number): void {
  const stats = node.delivery.stats!;
  const mods = node.mods;
  const { virtues } = world.run;
  const copies = 1 + mods.extraCopies;
  const color = nodeColor(node);
  const packet = buildPacket(world, node, scale);
  const spreadRad = ((mods.spreadDeg || 10) * Math.PI) / 180;
  const jitter = ((world.rngCombat.next() - 0.5) * LOOM.spreadDeg * Math.PI) / 180;
  const baseAngle = Math.atan2(dirY, dirX) + jitter;
  // Mirror Shard: the fan is fired a second time, backwards (projectiles, lances, chains).
  const directed = node.kind === 'projectile' || node.kind === 'beam' || node.kind === 'chain';
  const shots = mods.mirror && directed ? copies * 2 : copies;
  const angleFor = (i: number) => (i >= copies ? Math.PI : 0) + baseAngle + ((i % copies) - (copies - 1) / 2) * spreadRad;

  switch (node.kind) {
    case 'projectile': {
      const boomerang = stats.trajectory === 'boomerang';
      for (let i = 0; i < shots; i++) {
        const a = angleFor(i);
        const speed = stats.speed * mods.speedMul;
        world.spawnProjectile({
          team: TEAM_PLAYER, x: ox, y: oy, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
          radius: stats.radius * shotScale(mods.areaMul),
          life: stats.lifetime * (mods.homing > 0 && !boomerang ? 1.6 : 1) * mods.lifetimeMul,
          // A boomerang passes through foes on both legs of its path.
          pierce: boomerang ? Math.max(mods.pierce, 99) : mods.pierce + virtues.shotPierce, bounces: mods.bounces + virtues.shotBounce, homing: boomerang ? 0 : mods.homing,
          splits: mods.splits, detonate: mods.detonate, shape: stats.shape, color,
          pullRadius: node.effects.pullRadius + mods.pullRadius, bounceBurst: node.effects.bounceBurst, areaMul: mods.areaMul,
          boomerang, returning: false, wave: mods.wave, wavePhase: (i % copies) * 1.3,
          packet: { ...packet },
        });
      }
      break;
    }
    case 'beam':
      for (let i = 0; i < shots; i++) {
        const a = angleFor(i);
        castBeam(world, ox, oy, Math.cos(a), Math.sin(a), stats.range * mods.speedMul, stats.radius * mods.areaMul * node.effects.widthMul, mods.bounces, mods.detonate, color, packet, mods.areaMul);
      }
      break;
    case 'explosion': {
      const target = placementPoint(world, ox, oy, dirX, dirY, stats.range);
      for (let i = 0; i < copies; i++) {
        const ring = i === 0 ? 0 : 1.4 + 0.25 * i;
        const a = baseAngle + (i * Math.PI * 2) / Math.max(1, copies - 1);
        const x = target.x + Math.cos(a) * ring;
        const y = target.y + Math.sin(a) * ring;
        if (world.map.solidAt(x, y)) continue;
        if (stats.fall) {
          dropBlast(world, x, y, node, { ...packet, knockback: 5 }, color);
          continue;
        }
        explode(world, x, y, stats.radius * mods.areaMul, { ...packet, knockback: 5 }, color, { root: node.effects.rootOnBlast, splits: mods.splits });
        if (mods.detonate) scheduleDetonation(world, x, y, packet, color, mods.areaMul);
      }
      break;
    }
    case 'area':
    case 'trap': {
      const target = placementPoint(world, ox, oy, dirX, dirY, stats.range);
      for (let i = 0; i < copies; i++) {
        const ring = i === 0 ? 0 : 1.8;
        const a = baseAngle + (i * Math.PI * 2) / Math.max(1, copies - 1);
        const x = target.x + Math.cos(a) * ring;
        const y = target.y + Math.sin(a) * ring;
        if (world.map.solidAt(x, y)) continue;
        if (node.kind === 'area') spawnArea(world, x, y, node, packet, color);
        else spawnTrap(world, x, y, node, packet, color);
      }
      break;
    }
    case 'summon':
      for (let i = 0; i < copies; i++) spawnSummon(world, node, packet, color);
      break;
    case 'orbital':
      spawnOrbitals(world, node, packet, color, stats.count * copies);
      break;
    case 'chain':
      castChain(world, ox, oy, dirX, dirY, node, packet, color, copies);
      if (shots > copies) castChain(world, ox, oy, -dirX, -dirY, node, packet, color, copies);
      break;
  }
}
