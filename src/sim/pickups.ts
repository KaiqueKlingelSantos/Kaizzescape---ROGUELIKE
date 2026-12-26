import { PICKUPS, ROOMS } from '../data/balance';
import { length } from '../core/math';
import { hasLineOfSight } from './motion';
import type { Pickup, PickupKind } from './types';
import type { World } from './world';

/**
 * What lies on the floor (docs/loot-overhaul/PILOTO.md §5): it lands, waits for a hero who can use it and has nothing
 * solid in between, then comes, slowly at first. Height is the view's own (render/lootView.ts): this is a flat world.
 */

/** Heals and mana wait until some is missing: nothing is wasted. */
export function wantsPickup(world: World, kind: PickupKind): boolean {
  if (kind === 'heal') return world.player.hp < world.player.maxHp;
  if (kind === 'mana') return world.ps.mana < world.stats.maxMana - 1;
  return true;
}

export function updatePickups(world: World, dt: number, fighting: boolean): void {
  const { map, player: p } = world, reach = fighting ? ROOMS.magnetRadius : ROOMS.clearedMagnetRadius, decay = Math.exp(-6 * dt);
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const k = world.pickups[i];
    const landed = k.age >= PICKUPS.land[k.kind];
    k.age += dt;
    if (!landed && k.age >= PICKUPS.land[k.kind]) world.events.emit('pickupLand', { kind: k.kind, amount: k.amount, x: k.x, y: k.y });
    const dx = p.x - k.x, dy = p.y - k.y, d = length(dx, dy) || 0.001;
    const wanted = k.age >= PICKUPS.settle[k.kind] && p.alive && wantsPickup(world, k.kind);
    if (!wanted || d > reach * (k.pull > 0 ? PICKUPS.release : 1)) k.pull = 0;
    else if (k.pull > 0 || k.age > PICKUPS.patience || map.solidAt(k.x, k.y) || hasLineOfSight(map, k.x, k.y, p.x, p.y)) k.pull += dt;
    if (k.pull > 0) {
      const speed = Math.min(PICKUPS.pull.top, PICKUPS.pull.start + PICKUPS.pull.gain * k.pull * k.pull);
      const bend = 1 - Math.exp(-(PICKUPS.turn.start + PICKUPS.turn.gain * k.pull) * dt);
      k.vx += ((dx / d) * speed - k.vx) * bend;
      k.vy += ((dy / d) * speed - k.vy) * bend;
    } else {
      k.vx *= decay;
      k.vy *= decay;
    }
    const nx = k.x + k.vx * dt, ny = k.y + k.vy * dt;
    if (map.isFlyableTile(map.get(Math.floor(nx), Math.floor(k.y)))) k.x = nx;
    else k.vx = 0;
    if (map.isFlyableTile(map.get(Math.floor(k.x), Math.floor(ny)))) k.y = ny;
    else k.vy = 0;
    if (!wanted || length(p.x - k.x, p.y - k.y) > ROOMS.collectRadius + p.radius) continue;
    world.pickups.splice(i, 1);
    take(world, k);
  }
}

function take(world: World, k: Pickup): void {
  let amount = k.amount;
  if (k.kind === 'gold') world.run.gold += amount = Math.max(1, Math.round(amount));
  else if (k.kind === 'heal') world.healPlayer(amount);
  else if (k.kind === 'mana') world.ps.mana = Math.min(world.stats.maxMana, world.ps.mana + amount);
  else if (k.boon) world.run.grantBoon(k.boon);
  world.events.emit('pickup', { kind: k.kind, amount, x: k.x, y: k.y, boon: k.boon });
}
