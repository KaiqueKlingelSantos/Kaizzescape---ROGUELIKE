import { REACTIONS, type ElementId, type ReactionDef, type StatusId, ELEMENTS } from '../data/elements';
import type { SigilDef } from '../data/sigils';
import { compileLoom, type CompileResult } from './compiler';

/**
 * What the Loom screen says about a weave, read from the real compiler (docs/specs/LOOM_2.md §5): who wove each
 * synergy, which ones a single move would add, and which reactions the elements can set off. Runs when the screen is
 * drawn, never in a fight.
 */
type Loom = ReadonlyArray<SigilDef | null>;

export interface SynergySource {
  synergy: string;
  cast: number;
  /** The pegs that wove it: its delivery, and the elements and modifiers it asks for. */
  slots: number[];
}

export function synergySources(compiled: CompileResult, loom: Loom): SynergySource[] {
  const out: SynergySource[] = [];
  compiled.casts.forEach((c, cast) => {
    for (const node of c.nodes) {
      for (const { id, requires: r } of node.synergies) {
        const wove = (slot: number): boolean => {
          const s = loom[slot];
          if (slot === node.slot) return true;
          if (s?.kind === 'element') return !!r.elements?.includes(s.element!);
          return s?.kind === 'modifier' && !!r.modifierTags && s.tags.some((x) => r.modifierTags!.includes(x));
        };
        const slots = c.slots.filter(wove).sort((a, b) => a - b);
        const same = out.find((x) => x.synergy === id && x.cast === cast);
        if (same) same.slots = [...new Set([...same.slots, ...slots])].sort((a, b) => a - b);
        else out.push({ synergy: id, cast, slots });
      }
    }
  });
  return out;
}

export interface WithinReach {
  sigil: string;
  slot: number;
  synergy: string;
}

const synergyIds = (c: CompileResult): Set<string> => new Set(c.casts.flatMap((x) => x.nodes.flatMap((n) => n.synergies.map((s) => s.id))));
const deliveries = (c: CompileResult): number => c.casts.reduce((n, x) => n + x.nodes.length, 0);

/**
 * Moves of one sigil from the bag onto a peg that weave a new synergy and cost no delivery and no other synergy.
 * Empty pegs come first. Each one is compiled for real, so a hint cannot promise what the Loom would not do.
 */
export function synergiesWithinReach(loom: Loom, bag: readonly string[], def: (id: string) => SigilDef | null, limit = 2, locked: (slot: number) => boolean = () => false): WithinReach[] {
  const now = compileLoom(loom);
  const had = synergyIds(now);
  const count = deliveries(now);
  const slots = loom.map((_, i) => i).filter((i) => !locked(i)).sort((a, b) => Number(!!loom[a]) - Number(!!loom[b]) || a - b);
  const out: WithinReach[] = [];
  const next = [...loom];
  for (const slot of slots) {
    for (const sigil of new Set(bag)) {
      next[slot] = def(sigil);
      const c = compileLoom(next);
      const has = synergyIds(c);
      if (deliveries(c) < count || [...had].some((id) => !has.has(id))) continue;
      const found = [...has].find((id) => !had.has(id) && !out.some((o) => o.synergy === id));
      if (found) out.push({ sigil, slot, synergy: found });
      if (out.length >= limit) return out;
    }
    next[slot] = loom[slot];
  }
  return out;
}

/** Reactions that the elements woven in this Loom can set off between them (the player's other sources not counted). */
export function possibleReactions(compiled: CompileResult): ReactionDef[] {
  const incoming = new Set<ElementId>();
  const statuses = new Set<StatusId>();
  for (const c of compiled.casts) {
    for (const n of c.nodes) {
      for (const e of n.elements) {
        incoming.add(e);
        statuses.add(ELEMENTS[e].status);
        if (e === 'ice') statuses.add(n.effects.thornFreeze ? 'rooted' : 'frozen');
      }
    }
  }
  return REACTIONS.filter((r) => statuses.has(r.requires)
    && [...incoming].some((e) => (r.incoming === '*' ? e !== r.excludeIncoming : r.incoming.includes(e))));
}
