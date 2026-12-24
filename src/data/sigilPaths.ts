import { getSigil, type DeliveryStats, type ModifierEffect, type SigilDef } from './sigils';

/**
 * Sigil paths (docs/specs/LOOM_2.md §6): during a run a delivery can take one of three shapes. Each path changes what
 * the delivery does (its reach, its count, what happens at its end), pays for it in the same line, and lasts until the
 * run ends or the sigil is fused. Pure data: a path becomes a sigil the compiler already understands.
 */
export interface SigilPath {
  id: string;
  sigil: string;
  name: string;
  /** What changes, then what it costs. */
  description: string;
  stats?: Partial<DeliveryStats>;
  /** Folded into the delivery alone, like a fusion's built-in modifiers. */
  builtIn?: ModifierEffect;
  mana?: number;
  castDelay?: number;
}

const p = (sigil: string, id: string, name: string, description: string, change: Omit<SigilPath, 'sigil' | 'id' | 'name' | 'description'>): SigilPath =>
  ({ sigil: `sigil.${sigil}`, id: `path.${sigil}.${id}`, name, description, ...change });

export const SIGIL_PATHS: SigilPath[] = [
  p('spark_bolt', 'overcharge', 'Overcharge', 'The bolt swells and ends in a delayed blast. It flies slower, hits for less and holds the Loom longer.',
    { stats: { speed: 14, radius: 0.34, damage: 6.5 }, builtIn: { detonate: true }, mana: 8, castDelay: 0.12 }),
  p('spark_bolt', 'chain_reaction', 'Chain Reaction', 'The bolt breaks into 3 on impact. Each hit is weaker.',
    { stats: { damage: 7 }, builtIn: { splits: 3 }, mana: 6 }),
  p('spark_bolt', 'arcane_precision', 'Arcane Precision', 'A needle: far faster, twice the reach, +35% critical chance. So thin that it needs a true aim.',
    { stats: { speed: 44, radius: 0.12, damage: 10.5 }, builtIn: { critBonus: 0.35 } }),

  p('heavy_orb', 'undertow', 'Undertow', 'The orb drags foes along and passes through the first. Slower and lighter.',
    { stats: { speed: 8, damage: 20 }, builtIn: { pullRadius: 2.4, pierce: 1 } }),
  p('heavy_orb', 'cannonade', 'Cannonade', 'The orb bursts into 5 pieces on impact. The orb itself hits for less.',
    { stats: { damage: 16 }, builtIn: { splits: 5 } }),
  p('heavy_orb', 'millstone', 'Millstone', 'The orb rolls on: 4 wall bounces, 4 more foes, twice the life. Each hit is a third as strong.',
    { stats: { damage: 8, lifetime: 4 }, builtIn: { bounces: 4, pierce: 4 } }),

  p('prism_lance', 'spectrum', 'Spectrum', 'Three narrow lances, fanned out. Each one deals two thirds of the damage.',
    { stats: { damage: 8.5, radius: 0.22 }, builtIn: { extraCopies: 2, spreadDeg: 15 } }),
  p('prism_lance', 'hall_of_mirrors', 'Hall of Mirrors', 'The lance runs half as far again and bounces off walls twice. It costs 3 more mana.',
    { stats: { range: 21 }, builtIn: { bounces: 2 }, mana: 15 }),
  p('prism_lance', 'broadside', 'Broadside', 'A short lance more than twice as wide. It reaches less than half as far.',
    { stats: { range: 6, radius: 0.85 } }),

  p('arc_chain', 'far_thread', 'Far Thread', 'Reaches 12 m and leaps 8 m between foes. One leap fewer.',
    { stats: { range: 12, radius: 8, count: 2 } }),
  p('arc_chain', 'lightning_rod', 'Lightning Rod', 'No leaps: the foe struck becomes the rod, and a blast follows on it.',
    { stats: { damage: 10, count: 0 }, builtIn: { detonate: true } }),
  p('arc_chain', 'swarm', 'Swarm', 'Leaps to 7 foes standing close together. Shorter leaps, a little weaker.',
    { stats: { damage: 10, count: 7, radius: 3 } }),

  p('orbit_shards', 'wide_ring', 'Wide Ring', 'The ring opens to 3.4 m with larger, slower shards. They cut less, and nothing guards your feet.',
    { stats: { range: 3.4, radius: 0.42, speed: 3, damage: 6 } }),
  p('orbit_shards', 'parting_volley', 'Parting Volley', 'The shards circle for 2 s, then fly at the nearest foes. Shorter shelter.',
    { stats: { lifetime: 2 }, builtIn: { homing: 7 } }),
  p('orbit_shards', 'bulwark', 'Bulwark', 'Six shards close to the body: a wall against shots. They reach less far.',
    { stats: { damage: 7, count: 6, range: 1.5 } }),

  p('boomerang_blade', 'twin_edge', 'Twin Edge', 'A second blade flies out behind you. Both are weaker.',
    { stats: { damage: 10.5 }, builtIn: { mirror: true } }),
  p('boomerang_blade', 'great_wheel', 'Great Wheel', 'A great slow wheel that sweeps a wide lane. It comes back late.',
    { stats: { speed: 10, radius: 0.7, lifetime: 1.9, damage: 10 }, castDelay: 0.12 }),
  p('boomerang_blade', 'quick_wrist', 'Quick Wrist', 'Short, fast throws for little mana. It turns back at half the distance, so it cuts fewer foes.',
    { stats: { lifetime: 0.7, damage: 13 }, mana: 7, castDelay: 0 }),
];

const BY_ID = new Map(SIGIL_PATHS.map((x) => [x.id, x]));
const BY_SIGIL = new Map<string, SigilPath[]>();
for (const x of SIGIL_PATHS) BY_SIGIL.set(x.sigil, [...(BY_SIGIL.get(x.sigil) ?? []), x]);

export function getPath(id: string): SigilPath {
  const path = BY_ID.get(id);
  if (!path) throw new Error(`Unknown sigil path: ${id}`);
  return path;
}

/** The three paths of a sigil (none for most). */
export const pathsOf = (sigilId: string): readonly SigilPath[] => BY_SIGIL.get(sigilId) ?? [];

const walked = new Map<string, SigilDef>();

/** The sigil as it is on this path: same id and name, another shape. */
export function onPath(path: SigilPath): SigilDef {
  let def = walked.get(path.id);
  if (!def) {
    const base = getSigil(path.sigil);
    def = {
      ...base, path: path.id, mana: path.mana ?? base.mana, castDelay: path.castDelay ?? base.castDelay,
      stats: { ...base.stats!, ...path.stats }, builtIn: path.builtIn ?? base.builtIn,
    };
    walked.set(path.id, def);
  }
  return def;
}
