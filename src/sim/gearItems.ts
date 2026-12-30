import type { Rng } from '../core/rng';
import { FEEL } from '../data/balance';
import {
  AFFIX_BY_ID, AFFIXES, GEAR, GEAR_ECONOMY, GEAR_LOOT, GEAR_SLOTS, getGear, NO_VIRTUES, RARITY_POWER, WEAPON_WEIGHT,
  type GearSlot, type GearSource, type StrikeForm, type Virtues,
} from '../data/gear';
import type { ElementId } from '../data/elements';
import { comboRate, comboTime, movesetOf, type Blow, type Moveset } from '../data/movesets';
import type { StatModifier } from '../data/relics';
import { RARITIES, type Rarity } from '../data/sigils';

/** One piece as it was found: which one, how rare, how far it was tempered and what it rolled. Plain data, saved as it is. */
export interface GearItem {
  /** Names this very piece among all others the profile holds. */
  uid: string;
  def: string;
  rarity: Rarity;
  /** Levels gained at the Forge (0 to `GEAR_ECONOMY.temper.length`). */
  temper: number;
  /** Rolled properties; `q` (0 to 1) is where each fell within its range. */
  rolls: Array<{ affix: string; q: number }>;
}

export type WornGear = Partial<Record<GearSlot, GearItem>>;

export const itemsIn = (worn: WornGear): GearItem[] => GEAR_SLOTS.flatMap((s) => worn[s] ?? []);

export interface GearLine extends StatModifier {
  /** Where on the piece it stands: what it is for, what it costs, or what it rolled. */
  from: 'main' | 'toll' | 'roll';
  affix?: string;
}

/** What one piece gives and takes. `mul` values are bonuses (0.1 = +10 %), not factors. */
export function gearLines(it: GearItem): GearLine[] {
  const def = getGear(it.def);
  const power = RARITY_POWER[it.rarity];
  const temper = 1 + GEAR_ECONOMY.temperStep * it.temper;
  return [
    ...def.main.map((m) => ({ ...m, value: m.value * power.main * temper, from: 'main' as const })),
    ...it.rolls.map((r) => {
      const a = AFFIX_BY_ID.get(r.affix)!;
      return { stat: a.stat, op: a.op, value: (a.min + (a.max - a.min) * r.q) * power.roll * temper, from: 'roll' as const, affix: a.id };
    }),
    ...def.toll.map((m) => ({ ...m, from: 'toll' as const })),
  ];
}

/** All worn pieces as stat modifiers: percentages of one stat are added together first, so pieces never multiply each other. */
export function gearModifiers(items: readonly GearItem[]): StatModifier[] {
  const out: StatModifier[] = [];
  const pct = new Map<StatModifier['stat'], number>();
  for (const it of items) for (const l of gearLines(it)) {
    if (l.op === 'add') out.push({ stat: l.stat, op: 'add', value: l.value });
    else pct.set(l.stat, (pct.get(l.stat) ?? 0) + l.value);
  }
  for (const [stat, v] of pct) out.push({ stat, op: 'mul', value: 1 + v });
  return out;
}

export const virtueAwake = (it: GearItem): boolean => RARITY_POWER[it.rarity].virtue;

export function virtuesOf(items: readonly GearItem[]): Virtues {
  const v = { ...NO_VIRTUES };
  for (const it of items) if (virtueAwake(it)) for (const [k, n] of Object.entries(getGear(it.def).virtue)) v[k as keyof Virtues] += n;
  return v;
}

/** The strike of a hero with empty hands. */
export const BARE_STRIKE: Readonly<StrikeForm> = {
  damage: 1, cooldown: FEEL.strikeCooldown, reach: FEEL.strikeReach, arcDeg: FEEL.strikeArcDeg,
  knockback: FEEL.strikeKnockback, mana: FEEL.strikeManaPerHit, crit: 0,
};

/** The element rolled into a weapon (the stronger, had it two). */
export function elementOf(it: GearItem | null | undefined): ElementId | null {
  let best: ElementId | null = null, most = 0;
  for (const { affix, q } of it?.rolls ?? []) {
    const { stat } = AFFIX_BY_ID.get(affix)!;
    if (stat.startsWith('element.') && q >= most) { best = stat.slice(8) as ElementId; most = q; }
  }
  return best;
}

/** The blows of the weapon in hand, with what its rule adds to their reach; null for bare hands. */
export function movesOf(worn: WornGear, virtues: Virtues): Moveset | null {
  const def = worn.weapon && getGear(worn.weapon.def);
  if (!def?.weapon) return null;
  const set = movesetOf(def.weapon, def.moves);
  if (virtues.strikeReach === 0) return set;
  const longer = (b: Blow): Blow => (b.shape === 'arc' || b.shape === 'line' || b.shape === 'ring' ? { ...b, reach: b.reach + virtues.strikeReach } : b);
  return { ...set, combo: set.combo.map(longer), heavy: longer(set.heavy) };
}

/** What the strikes come to, for screens and for comparing: a sequence's damage, pace and reach per blow. */
export function strikeOf(worn: WornGear, virtues: Virtues): StrikeForm {
  const set = movesOf(worn, virtues);
  if (!set) return { ...BARE_STRIKE, reach: BARE_STRIKE.reach + virtues.strikeReach };
  const n = set.combo.length, time = comboTime(set), [first] = set.combo;
  return { ...BARE_STRIKE, damage: (comboRate(set) * time) / n, cooldown: time / n, reach: Math.max(...set.combo.map((b) => b.reach)), mana: first.mana, crit: first.crit, knockback: first.knockback };
}

// ---------------------------------------------------------------- finding
/** The odds of a source at a depth: each floor moves some weight from its commonest rarity to the rarer ones it has. */
export function gearOdds(source: GearSource, depth: number): Record<Rarity, number> {
  const loot = GEAR_LOOT[source];
  const w = { ...loot.weights };
  const [first, ...rest] = RARITIES.filter((r) => w[r] > 0);
  const moved = Math.min(w[first] * 0.7, loot.deeper * depth);
  const total = rest.reduce((s, r) => s + w[r], 0);
  w[first] -= moved;
  for (const r of rest) w[r] += (moved * loot.weights[r]) / total;
  return w;
}

/** A new piece from a source, `without` some pieces (a choice never shows the same one twice). */
export function rollGear(rng: Rng, source: GearSource, depth: number, uid: string, without: readonly string[] = []): GearItem {
  const odds = gearOdds(source, depth);
  const rarity = RARITIES[rng.weightedIndex(RARITIES.map((r) => odds[r]))];
  const slot = GEAR_SLOTS[rng.weightedIndex(GEAR_SLOTS.map((s) => (s === 'weapon' ? WEAPON_WEIGHT : 1)))];
  const fits = (g: (typeof GEAR)[number]) => !!g.legendary === (rarity === 'legendary') && !without.includes(g.id);
  let pool = GEAR.filter((g) => g.slot === slot && fits(g));
  if (pool.length === 0) pool = GEAR.filter(fits);
  const def = rng.pick(pool);
  return { uid, def: def.id, rarity, temper: 0, rolls: rollAffixes(rng, slot === def.slot ? slot : def.slot, RARITY_POWER[rarity].rolls) };
}

export function rollAffixes(rng: Rng, slot: GearSlot, count: number, without: readonly string[] = []): GearItem['rolls'] {
  const pool = AFFIXES.filter((a) => a.slots.includes(slot) && !without.includes(a.id));
  const rolls: GearItem['rolls'] = [];
  // Elements stand for one property between them, or a weapon would mostly roll one of ten.
  while (rolls.length < count && pool.length > 0) {
    const elements = pool.filter((a) => a.stat.startsWith('element.')).length;
    const a = pool[rng.weightedIndex(pool.map((x) => (x.stat.startsWith('element.') ? 2 / elements : 1)))];
    pool.splice(pool.indexOf(a), 1);
    rolls.push({ affix: a.id, q: Math.round(rng.next() * 100) / 100 });
  }
  return rolls;
}

/** What the shop of a journey asks: by rarity, and up to a fifth more for good rolls. */
export function gearPrice(it: GearItem): number {
  const luck = it.rolls.length ? it.rolls.reduce((s, r) => s + r.q, 0) / it.rolls.length : 0;
  return Math.round(GEAR_ECONOMY.price[it.rarity] * (1 + 0.2 * luck));
}

const RARITY_SET = new Set<unknown>(RARITIES);

/** A piece as a save says it is, or null when it cannot be one (a removed piece, a broken entry). Never throws. */
export function savedGear(v: unknown): GearItem | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as Record<string, unknown>;
  const def = GEAR.find((g) => g.id === d.def);
  if (!def || typeof d.uid !== 'string' || !d.uid || !RARITY_SET.has(d.rarity) || (d.rarity === 'legendary') !== !!def.legendary) return null;
  const rarity = d.rarity as Rarity;
  const seen = new Set<string>();
  const rolls = (Array.isArray(d.rolls) ? d.rolls : []).flatMap((r: unknown) => {
    const { affix, q } = (r && typeof r === 'object' ? r : {}) as { affix?: unknown; q?: unknown };
    const a = typeof affix === 'string' ? AFFIX_BY_ID.get(affix) : undefined;
    if (!a || seen.has(a.id) || !a.slots.includes(def.slot) || typeof q !== 'number' || !Number.isFinite(q)) return [];
    seen.add(a.id);
    return [{ affix: a.id, q: Math.min(1, Math.max(0, q)) }];
  }).slice(0, RARITY_POWER[rarity].rolls);
  const temper = typeof d.temper === 'number' && Number.isFinite(d.temper) ? Math.floor(d.temper) : 0;
  return { uid: d.uid, def: def.id, rarity, temper: Math.min(GEAR_ECONOMY.temper.length, Math.max(0, temper)), rolls };
}
