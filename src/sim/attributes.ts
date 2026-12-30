import { DEFENSE_HALF, LEAST_TAKEN, STAT_LIMITS, type StrikeForm } from '../data/gear';
import { applyModifiers, getRelic, modified, setProgress, type PlayerStats, type StatKey, type StatModifier } from '../data/relics';
import type { BoonDef } from '../data/props';
import { gearLines, gearModifiers, itemsIn, type WornGear } from './gearItems';

/**
 * What the hero's numbers are made of, in the order they are worked out: hero, permanent upgrades (Constellation and
 * Forge), what is worn, relics, their sets, boons. The game (`finalStats`) and the character screen (`attributeSheet`)
 * read the same layers, so the parts on the screen always add up to the number the game plays with.
 */
export type StatLayer = 'permanent' | 'gear' | 'relic' | 'set' | 'boon';
export interface StatSource {
  layer: StatLayer;
  /** The piece, relic, set or boon; absent for the permanent upgrades, which count as one. */
  id?: string;
}

export interface Build {
  character: { stats: PlayerStats };
  permanent: readonly StatModifier[];
  worn: WornGear;
  relics: readonly string[];
  boons: ReadonlyArray<{ def: BoonDef }>;
}

interface Layer {
  source: StatSource;
  mods: readonly StatModifier[];
}

function layersOf(b: Build): Layer[] {
  return [
    { source: { layer: 'permanent' }, mods: b.permanent },
    { source: { layer: 'gear' }, mods: gearModifiers(itemsIn(b.worn)) },
    ...b.relics.map((id) => ({ source: { layer: 'relic' as const, id }, mods: getRelic(id).modifiers })),
    ...setProgress(b.relics).map((p) => ({ source: { layer: 'set' as const, id: p.set.id }, mods: p.modifiers })),
    ...b.boons.map((x) => ({ source: { layer: 'boon' as const, id: x.def.id }, mods: x.def.modifiers })),
  ];
}

export function finalStats(b: Build): PlayerStats {
  return limitStats(applyModifiers(b.character.stats, layersOf(b).flatMap((l) => l.mods)));
}

/** Holds every stat within what the game can bear, in place. Drawbacks never break the hero: one dash, some health, a step. */
export function limitStats(s: PlayerStats): PlayerStats {
  s.dashCharges = Math.max(1, s.dashCharges);
  s.maxHp = Math.max(10, s.maxHp);
  s.moveSpeed = Math.max(1, s.moveSpeed);
  for (const k in STAT_LIMITS) {
    const { min = -Infinity, max = Infinity } = STAT_LIMITS[k as StatKey]!;
    s[k as StatKey] = Math.min(max, Math.max(min, s[k as StatKey]));
  }
  return s;
}

/** Part of a blow that gets through: defense, then resistance when it carries an element, then relics and braces. */
export function takenShare(s: PlayerStats, elemental: boolean, braced = 1): number {
  // A coat that leaves the hero open (negative defense) costs what it says.
  const guard = s.defense >= 0 ? DEFENSE_HALF / (DEFENSE_HALF + s.defense) : 1 - s.defense / DEFENSE_HALF;
  return Math.max(LEAST_TAKEN, guard * (elemental ? 1 - s.resist : 1) * braced * s.damageTakenMul);
}

export interface SheetRow {
  stat: StatKey;
  /** What the hero brings. */
  base: number;
  value: number;
  /** A limit holds it back: the parts add up to more than `value`. */
  limited: boolean;
  parts: Array<{ source: StatSource; delta: number }>;
}

const EPS = 1e-9;

/** Every stat with where it comes from. For screens: it allocates freely. */
export function attributeSheet(b: Build): SheetRow[] {
  const final = finalStats(b);
  const running = { ...b.character.stats };
  const keys = (Object.keys(running) as Array<keyof PlayerStats>).filter((k): k is StatKey => k !== 'elementDamage');
  const rows = new Map(keys.map((k) => [k, { stat: k, base: running[k], value: final[k], limited: false, parts: [] } as SheetRow]));
  const note = (stat: StatKey, source: StatSource, delta: number) => {
    if (Math.abs(delta) > EPS) rows.get(stat)!.parts.push({ source, delta });
  };
  for (const layer of layersOf(b)) {
    const before = { ...running };
    for (const m of layer.mods) {
      if (m.stat.startsWith('element.')) continue;
      const k = m.stat as StatKey;
      running[k] = modified(b.character.stats[k], running[k], m);
    }
    if (layer.source.layer !== 'gear') {
      for (const k of keys) note(k, layer.source, running[k] - before[k]);
      continue;
    }
    // One layer in the sum, one line per piece on the screen: what each adds, then its percentage of what they add up to.
    const added = { ...before };
    const lines = itemsIn(b.worn).map((it) => ({ id: it.def, list: gearLines(it).filter((l) => !l.stat.startsWith('element.')) }));
    for (const { list } of lines) for (const l of list) if (l.op === 'add') added[l.stat as StatKey] += l.value;
    for (const { id, list } of lines) for (const k of keys) {
      const whole = modified(b.character.stats[k], added[k], { stat: k, op: 'mul', value: 2 }) - added[k];
      note(k, { layer: 'gear', id }, list.reduce((s, l) => (l.stat !== k ? s : s + (l.op === 'add' ? l.value : whole * l.value)), 0));
    }
  }
  for (const k of keys) rows.get(k)!.limited = Math.abs(running[k] - final[k]) > 1e-6;
  return [...rows.values()];
}

/** Elemental damage bonuses with their total, for the same screen. */
export function elementSheet(b: Build): Array<{ element: string; value: number }> {
  return Object.entries(finalStats(b).elementDamage).filter(([, v]) => Math.abs(v ?? 0) > EPS).map(([element, value]) => ({ element, value: value! }));
}

/** What one strike does and how often, before criticals: for screens. */
export function strikeNumbers(s: PlayerStats, form: Readonly<StrikeForm>): { hit: number; perSecond: number; reach: number; crit: number } {
  return { hit: s.strikeDamage * form.damage * s.damageMul * s.strikeMul, perSecond: s.strikeSpeed / form.cooldown, reach: form.reach, crit: Math.min(1, s.critChance + form.crit) };
}
