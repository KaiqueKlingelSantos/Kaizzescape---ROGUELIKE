import { ELEMENTS, REACTIONS, STATUS_INDEX, type ElementId, type ReactionDef, type StatusId } from '../data/elements';
import { COMBAT, FEEL } from '../data/balance';
import { revealed } from '../sim/tactics';
import { onTraitHit, traitShare } from '../sim/eliteTraits';
import type { World } from '../sim/world';
import { length } from '../core/math';
import { onPlayerHitEnemy } from '../sim/traits';
import { takenShare } from '../sim/attributes';
import { harvestVenom, rootInThorns } from '../sim/synergies';
import { crownGuarded, onArchivistHit, onHemoraHit } from '../sim/bossRules';
import { parries, unbroken } from '../sim/duel';
import { applyLinkShares, onAdoptingHit, onMendHit, resistOf, shareLinkedDamage } from '../sim/enemyRules';
import {
  DMG_DOT, DMG_GUARANTEED_CRIT, DMG_LINKED, DMG_NO_CRIT, DMG_NO_REACT, DMG_NO_STATUS, DMG_REACTION, DMG_SHOCK_ARC,
  TEAM_PLAYER, type Actor, type DamagePacket,
} from '../sim/types';

/**
 * Damage pipeline: crit → armor/resist → taken multipliers → reactions (queued) → statuses → HP/poise → feedback.
 * Buckets are fixed: packet.amount already includes additive/multiplicative source bonuses.
 */
export function makePacket(p: Partial<DamagePacket> & { amount: number; sourceTeam: number }): DamagePacket {
  return {
    elements: [], potency: 1, critChance: 0, critMul: 2, sourceX: 0, sourceY: 0, knockback: 0,
    lifesteal: 0, chillBonus: 0, root: false, flags: 0, weave: null, ...p,
  };
}

const S = STATUS_INDEX;

export function hasStatus(a: Actor, id: StatusId): boolean {
  return a.status.time[S[id]] > 0;
}

export function canAct(a: Actor): boolean {
  return !hasStatus(a, 'frozen') && !hasStatus(a, 'stunned');
}

/** Movement speed multiplier from control statuses. */
export function speedFactor(a: Actor): number {
  if (!canAct(a) || hasStatus(a, 'rooted')) return 0;
  let f = 1;
  if (hasStatus(a, 'chilled')) f *= 1 - 0.09 * a.status.stacks[S.chilled];
  if (hasStatus(a, 'heavy')) f *= 0.65;
  return Math.max(0.2, f);
}

/** True when (x, y) lies inside the front arc of `a` (arc given in degrees, centred on its facing). */
export function inFront(a: Actor, x: number, y: number, arcDeg: number): boolean {
  const ang = Math.atan2(y - a.y, x - a.x);
  const d = Math.atan2(Math.sin(ang - a.facing), Math.cos(ang - a.facing));
  return Math.abs(d) <= (arcDeg * Math.PI) / 360;
}

/**
 * True while a guard enemy's shield is raised: not while it spawns, staggers, is stunned or frozen,
 * nor during the recovery of an attack that lowers it (the Shieldbearer's crossbow).
 */
export function guardUp(a: Actor): boolean {
  const ai = a.ai;
  if (!a.def?.guard || !ai || !canAct(a)) return false;
  if (ai.state === 'spawning' || ai.state === 'stagger' || ai.state === 'latched') return false;
  if (ai.state === 'recover' && ai.attack?.lowersGuard) return false;
  return true;
}

/** A raised guard turns aside a direct hit whose source is inside the front arc (DoT and point-blank hits land). */
function blockedByGuard(target: Actor, p: DamagePacket): boolean {
  const guard = target.def?.guard;
  if (!guard || p.flags & DMG_DOT || !guardUp(target)) return false;
  if (length(p.sourceX - target.x, p.sourceY - target.y) <= 0.3) return false;
  return inFront(target, p.sourceX, p.sourceY, guard.arcDeg);
}

/** How long control lasts on a foe: less on elites, little on bosses. */
export function controlScale(a: Actor): number {
  if (a.def?.archetype === 'boss') return 0.4;
  return a.elite ? 0.7 : 1;
}

/**
 * Strength of a damage-over-time status: the strongest hit of the current application. `power` is only cleared here,
 * so a status that has ended must not lend its strength to the next one.
 */
function dotPower(target: Actor, id: StatusId, power: number): number {
  const i = S[id];
  return target.status.time[i] > 0 ? Math.max(target.status.power[i], power) : power;
}

function setTime(a: Actor, id: StatusId, t: number): void {
  const i = S[id];
  if (a.status.time[i] < t) a.status.time[i] = t;
  // Presentation hook: overlays and icons.
}

export interface QueuedReaction {
  def: ReactionDef | null;
  kind: 'reaction' | 'shockArc';
  targetId: number;
  x: number;
  y: number;
  /**
   * Damage it is measured from: what the hit dealt. For a reaction, without the critical hit and the target's
   * weaknesses, which its own damage meets again.
   */
  base: number;
  team: number;
  stacks: number;
  distinct: number;
  /** Incoming element that set the reaction off (null for shock arcs). */
  element: ElementId | null;
  /** Shock arcs: radius within which every Rooted foe is reached (0: the nearest foes, as usual). */
  conduit: number;
}

function findReaction(target: Actor, element: ElementId): ReactionDef | null {
  for (const r of REACTIONS) {
    if (!hasStatus(target, r.requires)) continue;
    if (r.incoming === '*') {
      if (element !== r.excludeIncoming) return r;
    } else if (r.incoming.includes(element)) return r;
  }
  return null;
}

function distinctStatuses(a: Actor): number {
  let n = 0;
  for (let i = 0; i < a.status.time.length; i++) if (a.status.time[i] > 0) n++;
  return n;
}

export function applyStatus(world: World, target: Actor, element: ElementId, p: DamagePacket, base: number): void {
  const potency = p.potency * (world.isPlayerTeam(p.sourceTeam) ? world.stats.potencyMul : 1);
  const c = controlScale(target);
  const st = target.status;
  const dur = ELEMENTS[element].statusDuration;
  switch (element) {
    case 'fire':
      st.power[S.burning] = Math.min(60, dotPower(target, 'burning', 0.35 * base * potency + 1.5));
      setTime(target, 'burning', dur);
      break;
    case 'ice': {
      st.stacks[S.chilled] = Math.min(5, st.stacks[S.chilled] + Math.max(1, Math.round(potency)) + p.chillBonus);
      setTime(target, 'chilled', dur);
      if (st.stacks[S.chilled] >= 5 && st.power[S.frozen] > 0) st.stacks[S.chilled] = 4; // just thawed: chilled only
      if (st.stacks[S.chilled] >= 5) {
        st.stacks[S.chilled] = 0;
        st.time[S.chilled] = 0;
        if (p.weave?.thornFreeze) {
          rootInThorns(world, target, c);
          break;
        }
        setTime(target, 'frozen', 1.4 * c);
        st.power[S.frozen] = 1.4 * c + COMBAT.freezeImmunity; // internal cooldown, decays in tickStatuses
        world.events.emit('status', { targetId: target.id, status: 'frozen' });
      }
      break;
    }
    case 'lightning': setTime(target, 'shocked', dur * potency); break;
    case 'poison':
      st.stacks[S.poisoned] = Math.min(10, st.stacks[S.poisoned] + Math.max(1, Math.round(potency)));
      st.power[S.poisoned] = dotPower(target, 'poisoned', 0.1 * base * potency + 0.8);
      setTime(target, 'poisoned', dur);
      break;
    case 'arcane': if (!hasStatus(target, 'marked')) setTime(target, 'marked', dur * potency); break;
    case 'shadow': setTime(target, 'cursed', dur * potency); break;
    case 'light': setTime(target, 'exposed', dur * potency); break;
    case 'nature':
      if (st.power[S.rooted] <= 0) {
        setTime(target, 'rooted', dur * potency * c);
        st.power[S.rooted] = 4; // internal cooldown, decays in tickStatuses
      }
      break;
    case 'blood':
      st.stacks[S.bleeding] = Math.min(8, st.stacks[S.bleeding] + 1);
      st.power[S.bleeding] = dotPower(target, 'bleeding', 0.12 * base * potency + 0.6);
      setTime(target, 'bleeding', dur);
      break;
    case 'gravity': {
      setTime(target, 'heavy', dur);
      // Drag nearby foes toward the impact (implosion).
      const near = world.queryTeam(target.team, target.x, target.y, 2.6);
      for (const n of near) {
        if (n === target) continue;
        const dx = target.x - n.x;
        const dy = target.y - n.y;
        const d = length(dx, dy) || 1;
        const k = 6 * potency * (1 - (n.def?.knockbackResist ?? 0));
        n.kx += (dx / d) * k;
        n.ky += (dy / d) * k;
      }
      break;
    }
  }
  if (p.root && st.power[S.rooted] <= 0) {
    setTime(target, 'rooted', 1.5 * c);
    st.power[S.rooted] = 3;
  }
}

/**
 * Puts a status on a target directly, without an element (an enemy attack's slow or stun). Chilled stacks
 * stop one short of freezing: only Ice hits can freeze.
 */
export function inflictStatus(world: World, target: Actor, status: StatusId, duration: number, stacks = 0): void {
  if (!target.alive) return;
  const i = S[status];
  if (stacks > 0) target.status.stacks[i] = Math.min(status === 'chilled' ? 4 : 10, target.status.stacks[i] + stacks);
  setTime(target, status, duration);
  world.events.emit('status', { targetId: target.id, status });
}

/**
 * True while nothing can hurt the actor. The Hollow Sovereign's Crown is also immune while its Mantle stands closed
 * (bossRules.crownGuarded); Your Echo while it dashes, as the player is.
 */
export function isImmune(world: World, target: Actor): boolean {
  const st = target.ai?.state;
  return target.invuln > 0 || st === 'spawning' || st === 'transition' || st === 'dormant' || st === 'dash' || crownGuarded(world, target);
}

/** Applies a damage packet; returns damage dealt. */
export function applyDamage(world: World, target: Actor, p: DamagePacket): number {
  if (!target.alive) return 0;
  // The floor is over (exit portal taken or run won): a lingering burn or stray shot must not undo it.
  if (target === world.player && (world.floorComplete || world.victory)) return 0;
  if (isImmune(world, target)) {
    if (!(p.flags & DMG_DOT)) world.events.emit('immune', { x: target.x, y: target.y, targetId: target.id });
    return 0;
  }
  if (blockedByGuard(target, p)) {
    world.events.emit('guarded', { actorId: target.id, x: target.x + Math.cos(target.facing) * target.radius, y: target.y + Math.sin(target.facing) * target.radius, angle: target.facing });
    return 0;
  }
  if (parries(world, target, p)) return 0;
  const fromPlayer = world.isPlayerTeam(p.sourceTeam);
  if (fromPlayer && target.def?.boss?.rules === 'hemora') onHemoraHit(world, target, p);
  const primary: ElementId | null = p.elements.length ? p.elements[p.elements.length - 1] : null;

  // Critical hit.
  let crit = false;
  if (p.flags & DMG_GUARANTEED_CRIT) crit = true;
  else if (!(p.flags & (DMG_NO_CRIT | DMG_DOT))) {
    const chance = p.critChance + (hasStatus(target, 'exposed') ? 0.25 : 0) + (fromPlayer ? world.gear.critAgainst(target) : 0);
    crit = world.rngCombat.next() < chance;
  }

  // Mitigation and taken multipliers.
  let resistMul = 1;
  if (target.def && p.elements.length) {
    let sum = 0;
    for (const e of p.elements) sum += 1 - resistOf(target, e);
    resistMul = sum / p.elements.length;
  }
  let taken = 1;
  if (hasStatus(target, 'cursed')) taken += 0.25;
  if (hasStatus(target, 'vulnerable')) taken += 0.4;
  if (fromPlayer && (hasStatus(target, 'chilled') || hasStatus(target, 'frozen'))) taken += world.stats.chilledBonus;
  if (target.coreExposed > 0) taken += 0.6;
  if (fromPlayer) taken *= world.gear.damageMul(p) * traitShare(world, target);
  if (target === world.player) taken *= takenShare(world.stats, p.elements.length > 0, world.gear.bracedMul());
  const luck = (crit ? p.critMul : 1) * taken;
  let amount = p.amount * luck * resistMul * (1 - target.armor);
  if (target.team === TEAM_PLAYER) amount = Math.round(amount);
  amount = Math.max(target.team === TEAM_PLAYER ? 1 : 0.5, amount);

  // Boss phases are never skipped: clamp at the next threshold.
  amount = world.clampBossDamage(target, amount);
  // A weaver's thread spreads player damage over the linked allies (the shares land after this hit).
  if (fromPlayer && target.rule?.linkOwner) amount = shareLinkedDamage(world, target, amount, p);

  if (p.weave && p.weave.harvestMana > 0 && !(p.flags & DMG_DOT)) harvestVenom(world, target, p.weave.harvestMana);

  // Reactions (at most one per hit, queued to avoid recursion).
  if (!(p.flags & DMG_NO_REACT) && target.reactionCd <= 0) {
    for (const e of p.elements) {
      const r = findReaction(target, e);
      if (!r) continue;
      const stacks = Math.max(target.status.stacks[S[r.requires]], 1);
      const distinct = distinctStatuses(target);
      for (const c of r.consumes) {
        target.status.time[S[c]] = 0;
        target.status.stacks[S[c]] = 0;
      }
      world.reactionQueue.push({ def: r, kind: 'reaction', targetId: target.id, x: target.x, y: target.y, base: amount / luck, team: p.sourceTeam, stacks, distinct, element: e, conduit: 0 });
      target.reactionCd = COMBAT.reactionCooldown;
      break;
    }
  }
  // Damage passed along Brann's chains never discharges: the arc would be shared again, without end.
  if (hasStatus(target, 'shocked') && !(p.flags & (DMG_SHOCK_ARC | DMG_REACTION | DMG_DOT | DMG_LINKED))) {
    target.status.time[S.shocked] = 0; // consumed: one arc per application
    world.reactionQueue.push({ def: null, kind: 'shockArc', targetId: target.id, x: target.x, y: target.y, base: amount, team: p.sourceTeam, stacks: 0, distinct: 0, element: null, conduit: p.weave?.conduitRadius ?? 0 });
  }

  if (!(p.flags & DMG_NO_STATUS)) for (const e of p.elements) applyStatus(world, target, e, p, p.amount);

  // Apply.
  target.hp -= amount;
  if (target === world.player) world.noteWound(p, primary);
  if (fromPlayer && target.trait) onTraitHit(world, target, p);
  if (fromPlayer && target.def) {
    if (target.def.boss?.rules === 'archivist') onArchivistHit(world, target, amount, p);
    if (target.def.adopts) onAdoptingHit(world, target, p);
    if (target.ai?.attack?.kind === 'mend') onMendHit(world, target, amount, p);
    if (target.ai && target.ai.veil > 0 && !(p.flags & DMG_DOT)) revealed(world, target);
  }
  if (!(p.flags & DMG_DOT)) target.flash = 0.1;
  const secondary: ElementId | null = p.elements.length > 1 && p.elements[0] !== primary ? p.elements[0] : null;
  world.events.emit('hit', { x: target.x, y: target.y, amount, crit, element: primary, element2: secondary, resist: resistMul, srcX: p.sourceX, srcY: p.sourceY, targetId: target.id, toPlayer: target.team === TEAM_PLAYER, dot: !!(p.flags & DMG_DOT) });
  if (target.team === TEAM_PLAYER) world.onPlayerDamaged(amount, !!(p.flags & DMG_DOT));
  if (crit && fromPlayer) world.requestHitStop(FEEL.hitStopCrit);

  if (fromPlayer && target.team !== TEAM_PLAYER) {
    onPlayerHitEnemy(world, target, amount, p);
    world.gear.onHit(amount, crit, p);
    if (crit) world.deeds.onCrit(target);
  }

  if (fromPlayer) {
    world.run.damageDealt += amount;
    const steal = p.lifesteal + world.stats.lifesteal + (p.elements.includes('blood') ? 0.03 : 0);
    if (steal > 0) world.gear.steal(amount * steal);
  }

  // Poise / stagger and knockback.
  if (!(p.flags & DMG_DOT) && target.ai && target.def) {
    if (!unbroken(target)) target.poise -= amount * (crit ? 1.5 : 1) * (p.poise ?? 1);
    if (target.poise <= 0) world.staggerActor(target);
    const kb = p.knockback * (1 - target.def.knockbackResist);
    if (kb > 0) {
      const dx = target.x - p.sourceX;
      const dy = target.y - p.sourceY;
      const d = length(dx, dy) || 1;
      target.kx += (dx / d) * kb;
      target.ky += (dy / d) * kb;
    }
  }

  if (fromPlayer && target.rule?.linkOwner) applyLinkShares(world, target.id);
  if (target.hp <= 0) world.killActor(target);
  if (crit && fromPlayer && !target.alive) world.deeds.onCritKill(target);
  return amount;
}

/** Damage over time, decay of statuses, internal cooldowns. */
export function tickStatuses(world: World, a: Actor, dt: number): void {
  const st = a.status;
  for (let i = 0; i < st.time.length; i++) {
    if (st.time[i] > 0) {
      st.time[i] -= dt;
      if (st.time[i] <= 0) {
        st.time[i] = 0;
        st.stacks[i] = 0;
      }
    }
  }
  if (st.power[S.rooted] > 0) st.power[S.rooted] -= dt;
  if (st.power[S.frozen] > 0) st.power[S.frozen] -= dt;
  if (st.power[S.stunned] > 0) st.power[S.stunned] -= dt;
  if (a.reactionCd > 0) a.reactionCd -= dt;

  st.dotTimer -= dt;
  if (st.dotTimer > 0) return;
  st.dotTimer = 0.5;
  let dot = 0;
  let element: ElementId | null = null;
  if (st.time[S.burning] > 0) { dot += st.power[S.burning] * 0.5; element = 'fire'; }
  if (st.time[S.poisoned] > 0) { dot += st.power[S.poisoned] * st.stacks[S.poisoned] * 0.5; element ??= 'poison'; }
  if (st.time[S.bleeding] > 0) {
    const moving = length(a.vx, a.vy) > 0.5 ? 1.6 : 0.6;
    dot += st.power[S.bleeding] * st.stacks[S.bleeding] * 0.5 * moving;
    element ??= 'blood';
  }
  if (dot > 0) {
    applyDamage(world, a, makePacket({
      amount: dot, cause: 'status', sourceTeam: a.team === TEAM_PLAYER ? 1 : 0, elements: element ? [element] : [],
      flags: DMG_DOT | DMG_NO_REACT | DMG_NO_STATUS | DMG_NO_CRIT,
    }));
  }
}
