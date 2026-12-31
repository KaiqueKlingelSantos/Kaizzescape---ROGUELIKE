import { FEEL, SYNERGY } from '../data/balance';
import { STATUS_INDEX } from '../data/elements';
import { applyDamage, makePacket } from '../combat/damage';
import { length } from '../core/math';
import { canReach, distToSegment } from './motion';
import { hitPropsSegment } from './props';
import { touchGroundLine } from './ground';
import { DMG_NO_CRIT, TEAM_ENEMY, TEAM_PLAYER, type Actor, type BeamSegment, type DamagePacket, type EmberLine } from './types';
import type { World } from './world';

/**
 * Synergies that change what a spell does (docs/specs/LOOM_2.md §3). The damage, delivery and reaction code call the
 * rules below when the packet that hits carries the matching effect (`packet.weave`). Damage created here carries no
 * weave, so a synergy can never set off another one.
 */
export interface WeaveState {
  /** Seconds before each limited synergy can work again. */
  harvestPause: number;
  swallowPause: number;
  thornPause: number;
  /** Burning lines left by lances (oldest first). */
  readonly lines: EmberLine[];
  lineTimer: number;
}

export const createWeaveState = (): WeaveState => ({ harvestPause: 0, swallowPause: 0, thornPause: 0, lines: [], lineTimer: 0 });

const POISON = STATUS_INDEX.poisoned;
const FROZEN = STATUS_INDEX.frozen;
const ROOTED = STATUS_INDEX.rooted;
/** Strongest line under each foe. Scratch: only valid inside `burnLines`. */
const burned = new Map<Actor, EmberLine>();

export function updateWeave(world: World, dt: number): void {
  const s = world.weave;
  if (s.harvestPause > 0) s.harvestPause -= dt;
  if (s.swallowPause > 0) s.swallowPause -= dt;
  if (s.thornPause > 0) s.thornPause -= dt;
  if (s.lines.length === 0) return;
  s.lineTimer -= dt;
  if (s.lineTimer <= 0) {
    s.lineTimer += SYNERGY.lineTick;
    burnLines(world);
  }
  for (let i = s.lines.length - 1; i >= 0; i--) {
    s.lines[i].life -= dt;
    if (s.lines[i].life <= 0) s.lines.splice(i, 1);
  }
}

function giveMana(world: World, amount: number): void {
  world.ps.mana = Math.min(world.stats.maxMana, world.ps.mana + amount);
}

/** Gilded Blight: a direct hit takes the foe's venom and pays the weaver for it. */
export function harvestVenom(world: World, target: Actor, mana: number): void {
  const st = target.status;
  if (world.weave.harvestPause > 0 || st.time[POISON] <= 0 || st.stacks[POISON] < SYNERGY.harvestStacks) return;
  world.weave.harvestPause = SYNERGY.harvestPause;
  st.stacks[POISON] -= SYNERGY.harvestStacks;
  if (st.stacks[POISON] <= 0) st.time[POISON] = 0;
  giveMana(world, mana);
  world.events.emit('synergy', { id: 'syn.gilded_blight', x: target.x, y: target.y, toX: world.player.x, toY: world.player.y, value: mana });
}

/** Winter Briar: called instead of freezing; `control` is the foe's resistance to control. */
export function rootInThorns(world: World, target: Actor, control: number): void {
  const st = target.status;
  const time = SYNERGY.thornRoot * control;
  st.time[ROOTED] = Math.max(st.time[ROOTED], time);
  st.power[FROZEN] = time + SYNERGY.thornFoePause;
  if (world.weave.thornPause <= 0) {
    world.weave.thornPause = SYNERGY.thornPause;
    if (world.ps.dashCharges < world.stats.dashCharges) world.ps.dashRechargeTimer += FEEL.dashRecharge * SYNERGY.thornDash;
  }
  world.events.emit('synergy', { id: 'syn.winter_briar', x: target.x, y: target.y, toX: world.player.x, toY: world.player.y, value: time });
}

/** Nightfall Anchor: a blast swallows the enemy shots inside it (never a boss's). */
export function swallowShots(world: World, x: number, y: number, radius: number): void {
  if (world.weave.swallowPause > 0) return;
  let swallowed = 0;
  for (const p of world.projectiles) {
    if (!p.active || p.team !== TEAM_ENEMY || p.boss || length(p.x - x, p.y - y) > radius + p.radius) continue;
    world.killProjectile(p);
    swallowed++;
    world.events.emit('synergy', { id: 'syn.nightfall_anchor', x, y, toX: p.x, toY: p.y, value: radius });
  }
  if (swallowed > 0) world.weave.swallowPause = SYNERGY.swallowPause;
}

/** Debt Current: the arc comes home from its last foe with mana for each one after the first, for a little health. */
export function returnCurrent(world: World, from: Actor, extraFoes: number, manaPerFoe: number): void {
  const p = world.player;
  if (extraFoes <= 0 || !p.alive || world.ps.mana >= world.stats.maxMana) return;
  const mana = Math.min(SYNERGY.returnMax, extraFoes * manaPerFoe);
  const paid = Math.min(SYNERGY.returnHealth, Math.max(0, p.hp - 1));
  if (paid > 0) {
    p.hp -= paid;
    world.events.emit('hpPaid', { x: p.x, y: p.y, amount: paid });
  }
  giveMana(world, mana);
  world.events.emit('synergy', { id: 'syn.debt_current', x: from.x, y: from.y, toX: p.x, toY: p.y, value: mana });
}

/**
 * Ashen Mirror: the lance's path keeps burning. `share` of the packet's damage goes in each burn; `synergy` names who is
 * announced (null: the caller says it, as the Ember Heart's trail does).
 */
export function leaveLines(world: World, segments: readonly BeamSegment[], packet: DamagePacket, life: number, share: number = SYNERGY.lineDamage, synergy: string | null = 'syn.ashen_mirror'): void {
  const { lines } = world.weave;
  if (lines.length === 0) world.weave.lineTimer = SYNERGY.lineTick;
  for (const s of segments) {
    if (length(s.x1 - s.x0, s.y1 - s.y0) < SYNERGY.lineWidth) continue;
    if (lines.length >= SYNERGY.maxLines) lines.shift();
    lines.push({
      ...s, life, maxLife: life, trail: synergy === null,
      packet: makePacket({ amount: packet.amount * share, sourceTeam: packet.sourceTeam, elements: ['fire'], potency: packet.potency, lifesteal: packet.lifesteal, flags: DMG_NO_CRIT }),
    });
    if (synergy) world.events.emit('synergy', { id: synergy, x: s.x0, y: s.y0, toX: s.x1, toY: s.y1, value: life });
  }
}

/** A foe standing in several lines is burned by the strongest one only. */
function burnLines(world: World): void {
  for (const l of world.weave.lines) {
    const midX = (l.x0 + l.x1) / 2;
    const midY = (l.y0 + l.y1) / 2;
    for (const t of world.queryEnemiesOfTeam(l.packet.sourceTeam, midX, midY, length(l.x1 - l.x0, l.y1 - l.y0) / 2 + SYNERGY.lineWidth)) {
      if (distToSegment(t.x, t.y, l) > SYNERGY.lineWidth + t.radius) continue;
      const held = burned.get(t);
      if (!held || held.packet.amount < l.packet.amount) burned.set(t, l);
    }
    hitPropsSegment(world, l.x0, l.y0, l.x1, l.y1, SYNERGY.lineWidth, l.packet.amount, l.packet.elements);
    touchGroundLine(world, l.x0, l.y0, l.x1, l.y1, l.packet.elements);
  }
  for (const [t, l] of burned) applyDamage(world, t, { ...l.packet, sourceX: t.x, sourceY: t.y });
  burned.clear();
}

/** Silent Command: the foe nearest to the weaver's aim, when the familiar at (x, y) can reach it. */
export function commandedFoe(world: World, x: number, y: number, range: number): Actor | null {
  const t = world.nearestEnemyOf(TEAM_PLAYER, world.aimPointX, world.aimPointY, SYNERGY.commandRadius);
  return t && length(t.x - x, t.y - y) <= range && canReach(world.map, x, y, t) ? t : null;
}
