import { LOOM } from '../data/balance';
import type { ElementId } from '../data/elements';
import type { DeliveryKind, ModifierEffect, SigilDef } from '../data/sigils';
import { SYNERGIES, type SynergyDef, type SynergyEffects } from '../data/synergies';

/**
 * The Loom compiler turns ordered sigil slots into an immutable list of casts.
 * Rules (documented for players in the Loom UI):
 *  - Modifiers and elements accumulate until a delivery is drawn.
 *  - Accumulated modifiers/elements apply to EVERY delivery of the same draw group
 *    (a multicast group shares them).
 *  - A multicast sigil adds draws to the current group.
 *  - Max 2 elements per group: a third replaces the oldest.
 *  - Leftover modifiers without a delivery are wasted (still cost mana).
 * Compiles on Loom change, never per cast.
 */
export const LOOM_LIMITS = {
  maxNodesPerCast: 12,
  maxElements: 2,
  maxExtraCopies: 8,
  maxEchoes: 3,
  maxSplitGeneration: 1,
  /** Least share of its damage a cast keeps, whatever is taken from it. */
  minDamage: 0.2,
} as const;

export interface ModifierStack {
  extraCopies: number;
  spreadDeg: number;
  bounces: number;
  pierce: number;
  homing: number;
  splits: number;
  detonate: boolean;
  speedMul: number;
  areaMul: number;
  /** What the cast's damage is multiplied by: `copyMul` × (1 + `damageBonus`), kept up to date by `applyEffect`. */
  damageMul: number;
  /** Sum of the "+X % damage" bonuses. */
  damageBonus: number;
  /** Product of the prices paid in damage ("copies deal 85 %"). */
  copyMul: number;
  echoes: number;
  conversion: boolean;
  hpCost: number;
  lifetimeMul: number;
  mirror: boolean;
  wave: number;
  critBonus: number;
  pullRadius: number;
  tags: string[];
}

export function emptyStack(): ModifierStack {
  return {
    extraCopies: 0, spreadDeg: 0, bounces: 0, pierce: 0, homing: 0, splits: 0, detonate: false,
    speedMul: 1, areaMul: 1, damageMul: 1, damageBonus: 0, copyMul: 1, echoes: 0, conversion: false,
    hpCost: 0, lifetimeMul: 1, mirror: false, wave: 0, critBonus: 0, pullRadius: 0, tags: [],
  };
}

export function addModifier(stack: ModifierStack, sigil: SigilDef): void {
  if (sigil.mod) applyEffect(stack, sigil.mod);
  for (const t of sigil.tags) if (!stack.tags.includes(t)) stack.tags.push(t);
}

/** Folds one modifier effect into a stack (modifier sigils and fusion built-ins share these rules). */
export function applyEffect(stack: ModifierStack, e: ModifierEffect): void {
  stack.extraCopies = Math.min(LOOM_LIMITS.maxExtraCopies, stack.extraCopies + (e.extraCopies ?? 0));
  stack.spreadDeg = Math.max(stack.spreadDeg, e.spreadDeg ?? 0);
  stack.bounces += e.bounces ?? 0;
  stack.pierce += e.pierce ?? 0;
  stack.homing += e.homing ?? 0;
  stack.splits = Math.max(stack.splits, e.splits ?? 0);
  stack.detonate ||= !!e.detonate;
  stack.speedMul *= e.speedMul ?? 1;
  stack.areaMul *= e.areaMul ?? 1;
  stack.damageBonus += e.damageBonus ?? 0;
  stack.copyMul *= e.damageMul ?? 1;
  stack.damageMul = stack.copyMul * Math.max(LOOM_LIMITS.minDamage, 1 + stack.damageBonus);
  stack.echoes = Math.min(LOOM_LIMITS.maxEchoes, stack.echoes + (e.echoes ?? 0));
  stack.conversion ||= !!e.conversion;
  stack.hpCost += e.hpCost ?? 0;
  stack.lifetimeMul *= e.lifetimeMul ?? 1;
  stack.mirror ||= !!e.mirror;
  stack.wave = Math.max(stack.wave, e.wave ?? 0);
  stack.critBonus += e.critBonus ?? 0;
  stack.pullRadius = Math.max(stack.pullRadius, e.pullRadius ?? 0);
}

export interface CastNode {
  delivery: SigilDef;
  kind: DeliveryKind;
  slot: number;
  mods: ModifierStack;
  elements: ElementId[];
  synergies: SynergyDef[];
  effects: Required<SynergyEffects>;
}

export interface CompiledCast {
  nodes: CastNode[];
  mana: number;
  /** HP paid per cast (Blood Tithe); never lethal. */
  hpCost: number;
  castDelay: number;
  /** Slot indices consumed by this cast, in order (for UI bracket display). */
  slots: number[];
}

export type DiagnosticCode =
  | 'emptyLoom'
  | 'wastedSigil'
  | 'noEffect'
  | 'drawOverflow'
  | 'elementReplaced'
  | 'conversionWithoutElement'
  | 'duplicateElement'
  | 'nodeLimit';

export interface Diagnostic {
  code: DiagnosticCode;
  slot: number;
  severity: 'warning' | 'info';
  message: string;
}

export interface CompileResult {
  casts: CompiledCast[];
  diagnostics: Diagnostic[];
  /** Mana needed to fire every cast once (one full Loom cycle). */
  cycleMana: number;
}

/** Mana one cast takes, relics included: what the player pays and what the screens show. */
export function manaCostOf(cast: { mana: number }, stats: { manaCostMul: number }): number {
  return cast.mana * stats.manaCostMul;
}

/** Seconds before the next cast, relics included. */
export function castDelayOf(cast: { castDelay: number }, stats: { castDelayMul: number }): number {
  return Math.max(LOOM.minCastDelay, (LOOM.baseCastDelay + cast.castDelay) * stats.castDelayMul);
}

export function neutralEffects(): Required<SynergyEffects> {
  return {
    bounceBurst: 0, chillOnHit: 0, extraJumps: 0, pullRadius: 0, areaGrowth: 0, potencyMul: 1,
    lifesteal: 0, widthMul: 1, rootOnBlast: false, echoDamageMul: 1, damageMul: 1, critBonus: 0,
    conduitRadius: 0, harvestMana: 0, swallowShots: false, thornFreeze: false, returnMana: 0, emberLine: 0, obeyAim: false,
  };
}

function mergeEffects(into: Required<SynergyEffects>, e: SynergyEffects): void {
  into.bounceBurst = Math.max(into.bounceBurst, e.bounceBurst ?? 0);
  into.chillOnHit += e.chillOnHit ?? 0;
  into.extraJumps += e.extraJumps ?? 0;
  into.pullRadius = Math.max(into.pullRadius, e.pullRadius ?? 0);
  into.areaGrowth = Math.max(into.areaGrowth, e.areaGrowth ?? 0);
  into.potencyMul *= e.potencyMul ?? 1;
  into.lifesteal += e.lifesteal ?? 0;
  into.widthMul *= e.widthMul ?? 1;
  into.rootOnBlast ||= !!e.rootOnBlast;
  into.echoDamageMul *= e.echoDamageMul ?? 1;
  into.damageMul *= e.damageMul ?? 1;
  into.critBonus += e.critBonus ?? 0;
  into.conduitRadius = Math.max(into.conduitRadius, e.conduitRadius ?? 0);
  into.harvestMana = Math.max(into.harvestMana, e.harvestMana ?? 0);
  into.swallowShots ||= !!e.swallowShots;
  into.thornFreeze ||= !!e.thornFreeze;
  into.returnMana = Math.max(into.returnMana, e.returnMana ?? 0);
  into.emberLine = Math.max(into.emberLine, e.emberLine ?? 0);
  into.obeyAim ||= !!e.obeyAim;
}

export function synergyMatches(syn: SynergyDef, kind: DeliveryKind, elements: readonly ElementId[], tags: readonly string[]): boolean {
  const r = syn.requires;
  if (r.deliveries && !r.deliveries.includes(kind)) return false;
  if (r.elements && !r.elements.every((e) => elements.includes(e))) return false;
  if (r.modifierTags && !r.modifierTags.every((t) => tags.includes(t))) return false;
  return true;
}

/** Finds the synergies of a node from its delivery, elements and modifiers, and folds their effects together. */
export function weaveSynergies(node: CastNode): void {
  node.effects = neutralEffects();
  node.synergies = SYNERGIES.filter((s) => synergyMatches(s, node.kind, node.elements, node.mods.tags));
  for (const s of node.synergies) mergeEffects(node.effects, s.effects);
}

/** Whether a modifier changes anything about a delivery. */
export function modifierReaches(sigil: SigilDef, delivery: SigilDef): boolean {
  if (sigil.affects && !sigil.affects.includes(delivery.delivery!)) return false;
  return !(sigil.lostOnBoomerang && delivery.stats!.trajectory === 'boomerang');
}

/** Built-in elements first, then the group's, capped at the 2-element limit (the newest group element wins). */
function mergeElements(builtIn: readonly ElementId[], group: readonly ElementId[]): ElementId[] {
  const out = [...builtIn];
  for (const e of group) if (!out.includes(e)) out.push(e);
  while (out.length > LOOM_LIMITS.maxElements) out.splice(builtIn.length > 0 && out.length - builtIn.length > 0 ? builtIn.length : 0, 1);
  return out;
}

function cloneStack(s: ModifierStack): ModifierStack {
  return { ...s, tags: [...s.tags] };
}

interface GroupState {
  mods: ModifierStack;
  elements: ElementId[];
  modifierSlots: Array<{ slot: number; sigil: SigilDef }>;
  pendingSlots: number[];
}

export function compileLoom(slots: ReadonlyArray<SigilDef | null>): CompileResult {
  const diagnostics: Diagnostic[] = [];
  const order: number[] = [];
  slots.forEach((s, i) => s && order.push(i));
  const casts: CompiledCast[] = [];
  if (order.length === 0) {
    diagnostics.push({ code: 'emptyLoom', slot: -1, severity: 'warning', message: 'The Loom is empty: weave at least one delivery sigil.' });
    return { casts, diagnostics, cycleMana: 0 };
  }

  let cursor = 0;
  while (cursor < order.length) {
    const cast: CompiledCast = { nodes: [], mana: 0, hpCost: 0, castDelay: 0, slots: [] };
    cursor = drawGroup(slots, order, cursor, cast, diagnostics);
    if (cast.nodes.length > 0) casts.push(cast);
    else if (casts.length > 0) {
      // Trailing sigils without a delivery: still part of the last cast's mana bill.
      const last = casts[casts.length - 1];
      last.mana += cast.mana;
      last.hpCost += cast.hpCost;
      last.castDelay += cast.castDelay;
      last.slots.push(...cast.slots);
    }
  }

  const cycleMana = casts.reduce((sum, c) => sum + c.mana, 0);
  return { casts, diagnostics, cycleMana };
}

function drawGroup(
  slots: ReadonlyArray<SigilDef | null>,
  order: number[],
  start: number,
  cast: CompiledCast,
  diagnostics: Diagnostic[],
): number {
  const g: GroupState = { mods: emptyStack(), elements: [], modifierSlots: [], pendingSlots: [] };
  let draws = 1;
  let cursor = start;
  let multicastPending = false;

  while (draws > 0 && cursor < order.length) {
    const slot = order[cursor++];
    const sigil = slots[slot]!;
    cast.mana += sigil.mana;
    cast.castDelay += sigil.castDelay;
    cast.slots.push(slot);

    switch (sigil.kind) {
      case 'modifier':
        addModifier(g.mods, sigil);
        g.modifierSlots.push({ slot, sigil });
        g.pendingSlots.push(slot);
        break;
      case 'element':
        if (g.elements.includes(sigil.element!)) {
          diagnostics.push({ code: 'duplicateElement', slot, severity: 'warning', message: `${sigil.name} is already woven into this cast.` });
          break;
        }
        if (g.elements.length >= LOOM_LIMITS.maxElements) {
          const replaced = g.elements.shift()!;
          diagnostics.push({ code: 'elementReplaced', slot, severity: 'info', message: `${sigil.name} replaces ${replaced}: a cast holds at most 2 elements.` });
        }
        g.elements.push(sigil.element!);
        g.pendingSlots.push(slot);
        break;
      case 'multicast':
        draws += (sigil.draws ?? 1) - 1;
        multicastPending = true;
        g.pendingSlots.push(slot);
        break;
      case 'delivery':
        if (cast.nodes.length >= LOOM_LIMITS.maxNodesPerCast) {
          diagnostics.push({ code: 'nodeLimit', slot, severity: 'warning', message: 'Too many deliveries in one cast; this one is ignored.' });
        } else {
          cast.nodes.push({
            delivery: sigil, kind: sigil.delivery!, slot,
            mods: g.mods, elements: g.elements, synergies: [], effects: neutralEffects(),
          });
        }
        g.pendingSlots.length = 0;
        draws--;
        break;
    }
  }

  if (draws > 0 && multicastPending && cursor >= order.length && cast.nodes.length > 0) {
    diagnostics.push({ code: 'drawOverflow', slot: order[order.length - 1], severity: 'info', message: 'A multicast wanted more deliveries than the Loom has left.' });
  }
  if (cast.nodes.length === 0) {
    for (const slot of g.pendingSlots) {
      diagnostics.push({ code: 'wastedSigil', slot, severity: 'warning', message: 'No delivery follows this sigil: it is wasted (but still costs mana).' });
    }
    return cursor;
  }

  // Finalize: every node in the group shares the accumulated modifiers/elements.
  for (const { slot, sigil } of g.modifierSlots) {
    if (!cast.nodes.some((n) => modifierReaches(sigil, n.delivery))) {
      diagnostics.push({ code: 'noEffect', slot, severity: 'warning', message: `${sigil.name} has no effect on ${cast.nodes.map((n) => n.delivery.name).join(', ')}.` });
    }
    if (sigil.mod?.conversion && g.elements.length === 0) {
      diagnostics.push({ code: 'conversionWithoutElement', slot, severity: 'warning', message: 'Elemental Conversion needs an element sigil in the same cast.' });
    }
  }
  cast.hpCost += g.mods.hpCost;
  for (const node of cast.nodes) {
    node.mods = cloneStack(g.mods);
    // Fusion built-ins are node-local: they never leak into sibling deliveries of the same group.
    if (node.delivery.builtIn) applyEffect(node.mods, node.delivery.builtIn);
    node.elements = mergeElements(node.delivery.builtInElements ?? [], g.elements);
    weaveSynergies(node);
  }
  return cursor;
}
