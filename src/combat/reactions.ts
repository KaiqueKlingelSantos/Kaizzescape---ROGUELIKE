import { STATUS_INDEX } from '../data/elements';
import { COMBAT, FEEL } from '../data/balance';
import type { World } from '../sim/world';
import { DMG_GUARANTEED_CRIT, DMG_NO_REACT, DMG_NO_STATUS, DMG_REACTION, DMG_SHOCK_ARC } from '../sim/types';
import { applyDamage, hasStatus, makePacket } from './damage';
import { length } from '../core/math';
import { onReaction } from '../sim/traits';

/**
 * Resolves queued reactions once per tick. Reaction damage carries DMG_NO_REACT so reactions
 * can never chain into other reactions in the same pass (termination guarantee).
 */
export function processReactions(world: World): void {
  const queue = world.reactionQueue;
  if (queue.length === 0) return;
  const pending = queue.splice(0, queue.length);
  for (const q of pending) {
    const target = world.actorById(q.targetId);
    if (q.kind === 'shockArc') {
      shockArc(world, q.x, q.y, q.base, q.team, q.targetId);
      continue;
    }
    const r = q.def!;
    world.run.reactions++;
    onReaction(world, r.requires, q.element, q.team);
    world.events.emit('reaction', { x: q.x, y: q.y, id: r.id, name: r.name, color: r.color, radius: r.radius });
    world.requestHitStop(FEEL.hitStopReaction);
    world.events.emit('shake', { trauma: 0.18 });
    const flags = DMG_NO_REACT | DMG_REACTION;
    const base = q.base * r.damageMul;
    switch (r.id) {
      case 'thermalShock':
        if (target) applyDamage(world, target, makePacket({ amount: base, sourceTeam: q.team, elements: ['fire'], flags, sourceX: q.x, sourceY: q.y }));
        break;
      case 'hemorrhage':
        if (target) applyDamage(world, target, makePacket({ amount: base + q.stacks * 6, sourceTeam: q.team, elements: ['blood'], flags, sourceX: q.x, sourceY: q.y }));
        break;
      case 'shatter':
        if (target) applyDamage(world, target, makePacket({ amount: base, sourceTeam: q.team, elements: ['ice'], flags: flags | DMG_GUARANTEED_CRIT }));
        areaBurst(world, q.x, q.y, r.radius, base * 0.5, q.team, q.targetId, ['ice']);
        break;
      case 'stormCore': {
        const heavy = world.queryEnemiesOfTeam(q.team, q.x, q.y, r.radius).filter((a) => a.id === q.targetId || hasStatus(a, 'heavy'));
        const points = [{ x: q.x, y: q.y }];
        for (const a of heavy) {
          points.push({ x: a.x, y: a.y });
          applyDamage(world, a, makePacket({ amount: base, sourceTeam: q.team, elements: ['lightning'], flags }));
        }
        world.events.emit('chainArc', { points, color: r.color });
        break;
      }
      case 'wildfire':
        for (const a of world.queryEnemiesOfTeam(q.team, q.x, q.y, r.radius)) {
          applyDamage(world, a, makePacket({ amount: base, sourceTeam: q.team, elements: ['fire'], flags, sourceX: q.x, sourceY: q.y }));
        }
        break;
      case 'arcaneDetonation':
        // No status: the burst would mark every foe again, and each mark is another detonation.
        areaBurst(world, q.x, q.y, r.radius, base * (1 + 0.25 * q.distinct), q.team, -1, ['arcane'], DMG_NO_STATUS);
        break;
      case 'toxicBlaze':
        areaBurst(world, q.x, q.y, r.radius, base + q.stacks * 3, q.team, -1, ['poison']);
        break;
      default:
        areaBurst(world, q.x, q.y, r.radius, base, q.team, -1, []);
    }
    // Secondary status effects of specific reactions (data-like, per reaction not per combination).
    if (r.id === 'steamBurst' || r.id === 'superconduct') {
      for (const a of world.queryEnemiesOfTeam(q.team, q.x, q.y, r.radius)) {
        if (r.id === 'steamBurst') a.status.time[STATUS_INDEX.stunned] = Math.max(a.status.time[STATUS_INDEX.stunned], a.def?.archetype === 'boss' ? 0.25 : 0.7);
        else a.status.time[STATUS_INDEX.vulnerable] = 4;
      }
    }
  }
}

function areaBurst(world: World, x: number, y: number, radius: number, amount: number, team: number, skipId: number, elements: Array<'ice' | 'arcane' | 'poison'>, extraFlags = 0): void {
  for (const a of world.queryEnemiesOfTeam(team, x, y, radius)) {
    if (a.id === skipId) continue;
    applyDamage(world, a, makePacket({ amount, sourceTeam: team, elements, flags: DMG_NO_REACT | DMG_REACTION | extraFlags, sourceX: x, sourceY: y, knockback: 4 }));
  }
}

function shockArc(world: World, x: number, y: number, base: number, team: number, sourceId: number): void {
  const candidates = world.queryEnemiesOfTeam(team, x, y, COMBAT.shockArcRange).filter((a) => a.id !== sourceId);
  candidates.sort((a, b) => length(a.x - x, a.y - y) - length(b.x - x, b.y - y));
  const targets = candidates.slice(0, COMBAT.shockArcTargets);
  if (targets.length === 0) return;
  for (const t of targets) {
    world.events.emit('chainArc', { points: [{ x, y }, { x: t.x, y: t.y }], color: 0xfff35c });
    applyDamage(world, t, makePacket({ amount: base * COMBAT.shockArcDamage, sourceTeam: team, elements: ['lightning'], flags: DMG_SHOCK_ARC | DMG_NO_REACT }));
  }
}
