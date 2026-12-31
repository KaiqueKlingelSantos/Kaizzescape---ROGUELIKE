import { STATUS_INDEX, type ElementId, type ReactionDef } from '../data/elements';
import { COMBAT, FEEL, SYNERGY } from '../data/balance';
import type { World } from '../sim/world';
import { DMG_GUARANTEED_CRIT, DMG_NO_REACT, DMG_NO_STATUS, DMG_REACTION, DMG_SHOCK_ARC, TEAM_PLAYER, type Actor } from '../sim/types';
import { applyDamage, hasStatus, makePacket, type QueuedReaction } from './damage';
import { length } from '../core/math';
import { onReaction } from '../sim/traits';

/** Strongest burst that reaches each foe, for the group being resolved. Scratch: only valid inside `resolveGroup`. */
const strongest = new Map<Actor, { amount: number; x: number; y: number }>();
/** Reactions of one kind and side that resolve together. Scratch, as above. */
const group: QueuedReaction[] = [];

/**
 * Resolves queued reactions once per tick. Reaction damage carries DMG_NO_REACT so reactions
 * can never chain into other reactions in the same pass (termination guarantee).
 *
 * Foes that set off the same reaction in the same tick share ONE burst: it covers every place it started, and a foe
 * takes the strongest part that reaches it, once. A spell that hits N foes therefore adds N reaction hits, not N².
 * The foe that set it off takes all of it, the foes around it COMBAT.reactionSplash.
 */
export function processReactions(world: World): void {
  const queue = world.reactionQueue;
  if (queue.length === 0) return;
  const pending = queue.splice(0, queue.length);
  for (let i = 0; i < pending.length; i++) {
    const q = pending[i];
    if (q.kind === 'shockArc') {
      if (!(q.conduit > 0 && rootConduit(world, q))) shockArc(world, q.x, q.y, q.base, q.team, q.targetId);
      continue;
    }
    if (pending.findIndex((o) => sameGroup(o, q)) < i) continue; // resolved with the first of its kind
    group.length = 0;
    for (let k = i; k < pending.length; k++) if (sameGroup(pending[k], q)) group.push(pending[k]);
    resolveGroup(world, q.def!, q.team);
  }
}

const sameGroup = (a: QueuedReaction, b: QueuedReaction): boolean => a.kind === 'reaction' && a.def === b.def && a.team === b.team;

function resolveGroup(world: World, r: ReactionDef, team: number): void {
  world.run.reactions += group.length;
  onReaction(world, r.requires, group, team);
  world.gear.onReaction(team);
  for (let i = 0; i < group.length; i++) world.events.emit('reaction', { x: group[i].x, y: group[i].y, id: r.id, name: r.name, color: r.color, radius: r.radius, lead: i === 0 });
  world.requestHitStop(FEEL.hitStopReaction);
  world.events.emit('shake', { trauma: 0.18 });
  switch (r.id) {
    case 'thermalShock':
      for (const q of group) strikeTarget(world, q, q.base * r.damageMul, 'fire');
      break;
    case 'hemorrhage':
      for (const q of group) strikeTarget(world, q, q.base * r.damageMul + q.stacks * 6, 'blood');
      break;
    case 'shatter':
      for (const q of group) strikeTarget(world, q, q.base * r.damageMul, 'ice', DMG_GUARANTEED_CRIT);
      for (const q of group) for (const a of world.queryEnemiesOfTeam(team, q.x, q.y, r.radius)) if (a.id !== q.targetId) keepStrongest(a, q.base * r.damageMul * COMBAT.reactionSplash, q.x, q.y);
      burst(world, team, ['ice']);
      break;
    case 'stormCore': {
      for (const q of group) for (const a of world.queryEnemiesOfTeam(team, q.x, q.y, r.radius)) {
        if (a.id === q.targetId || hasStatus(a, 'heavy')) keepStrongest(a, q.base * r.damageMul, q.x, q.y);
      }
      const points = [{ x: group[0].x, y: group[0].y }];
      for (const a of strongest.keys()) points.push({ x: a.x, y: a.y });
      burst(world, team, ['lightning'], 0, 0);
      world.events.emit('chainArc', { points, elements: ['gravity', 'lightning'] });
      break;
    }
    case 'wildfire':
      for (const q of group) spread(world, q, r.radius, q.base * r.damageMul);
      burst(world, team, ['fire'], 0, 0);
      break;
    case 'arcaneDetonation':
      for (const q of group) spread(world, q, r.radius, q.base * r.damageMul * (1 + 0.25 * q.distinct));
      // No status: the burst would mark every foe again, and each mark is another detonation.
      burst(world, team, ['arcane'], DMG_NO_STATUS);
      break;
    case 'toxicBlaze':
      for (const q of group) spread(world, q, r.radius, q.base * r.damageMul + q.stacks * 3);
      burst(world, team, ['poison']);
      break;
    default:
      for (const q of group) spread(world, q, r.radius, q.base * r.damageMul);
      burst(world, team, []);
  }
  // Secondary status effects of specific reactions (data-like, per reaction not per combination).
  if (r.id === 'steamBurst' || r.id === 'superconduct') {
    for (const q of group) for (const a of world.queryEnemiesOfTeam(team, q.x, q.y, r.radius)) {
      if (r.id === 'steamBurst') steamStun(a);
      else a.status.time[STATUS_INDEX.vulnerable] = 4;
    }
  }
}

/** Steam stuns, then leaves the foe alone for a while: burning it and chilling it in turn must not hold it for good. */
function steamStun(a: Actor): void {
  // The hero never loses the controls to a reaction: nothing on the floor would have warned of it.
  if (a.team === TEAM_PLAYER) return;
  const i = STATUS_INDEX.stunned;
  if (a.status.power[i] > 0) return;
  const time = a.def?.archetype === 'boss' ? 0.25 : 0.7;
  a.status.time[i] = Math.max(a.status.time[i], time);
  a.status.power[i] = time + COMBAT.steamStunPause; // internal cooldown, decays in tickStatuses
}

/** The part of a reaction that only strikes the foe that set it off. */
function strikeTarget(world: World, q: QueuedReaction, amount: number, element: ElementId, extraFlags = 0): void {
  const target = world.actorById(q.targetId);
  if (target) applyDamage(world, target, makePacket({ amount, sourceTeam: q.team, elements: [element], flags: DMG_NO_REACT | DMG_REACTION | extraFlags, sourceX: q.x, sourceY: q.y }));
}

function keepStrongest(a: Actor, amount: number, x: number, y: number): void {
  const held = strongest.get(a);
  if (!held || held.amount < amount) strongest.set(a, { amount, x, y });
}

/** Offers one starting point's burst: all of it to the foe that set it off, a part to every foe around. */
function spread(world: World, q: QueuedReaction, radius: number, amount: number): void {
  for (const a of world.queryEnemiesOfTeam(q.team, q.x, q.y, radius)) keepStrongest(a, a.id === q.targetId ? amount : amount * COMBAT.reactionSplash, q.x, q.y);
}

/** Lands the shared burst: one hit per foe. */
function burst(world: World, team: number, elements: ElementId[], extraFlags = 0, knockback = 4): void {
  for (const [a, b] of strongest) {
    applyDamage(world, a, makePacket({ amount: b.amount, sourceTeam: team, elements, flags: DMG_NO_REACT | DMG_REACTION | extraFlags, sourceX: b.x, sourceY: b.y, knockback }));
  }
  strongest.clear();
}

/** Briar Conduit: the arc runs through the roots to every Rooted foe around, and tears them out. False when there is none. */
function rootConduit(world: World, q: QueuedReaction): boolean {
  let reached = 0;
  for (const t of world.queryEnemiesOfTeam(q.team, q.x, q.y, q.conduit)) {
    if (t.id === q.targetId || !hasStatus(t, 'rooted')) continue;
    t.status.time[STATUS_INDEX.rooted] = 0;
    reached++;
    world.events.emit('chainArc', { points: [{ x: q.x, y: q.y }, { x: t.x, y: t.y }], elements: ['nature', 'lightning'] });
    applyDamage(world, t, makePacket({ amount: q.base * SYNERGY.conduitDamage, sourceTeam: q.team, elements: ['lightning'], flags: DMG_SHOCK_ARC | DMG_NO_REACT }));
  }
  if (reached > 0) world.events.emit('synergy', { id: 'syn.briar_conduit', x: q.x, y: q.y, toX: q.x, toY: q.y, value: reached });
  return reached > 0;
}

function shockArc(world: World, x: number, y: number, base: number, team: number, sourceId: number): void {
  const candidates = world.queryEnemiesOfTeam(team, x, y, COMBAT.shockArcRange).filter((a) => a.id !== sourceId);
  candidates.sort((a, b) => length(a.x - x, a.y - y) - length(b.x - x, b.y - y));
  const targets = candidates.slice(0, COMBAT.shockArcTargets);
  if (targets.length === 0) return;
  for (const t of targets) {
    world.events.emit('chainArc', { points: [{ x, y }, { x: t.x, y: t.y }], elements: ['lightning'] });
    applyDamage(world, t, makePacket({ amount: base * COMBAT.shockArcDamage, sourceTeam: team, elements: ['lightning'], flags: DMG_SHOCK_ARC | DMG_NO_REACT }));
  }
}
