import { ELEMENTS, type ElementId } from '../data/elements';
import { getGear } from '../data/gear';
import { getRelic, RELIC_SET_BY_ID, type StatKey, type StatModifier } from '../data/relics';
import { BOON_BY_ID } from '../data/props';
import { attributeSheet, elementSheet, finalStats, strikeNumbers, type Build, type StatSource } from '../sim/attributes';
import { itemsIn, strikeOf, virtueAwake, virtuesOf, type GearItem, type WornGear } from '../sim/gearItems';
import { contentDescription, contentMove, contentName, contentTitle, language, t, type StringKey } from './i18n';

/**
 * Weapons, equipment and attributes in words and numbers (docs/equipment/PROJETO.md §9). No DOM here: every number the
 * screens show is worked out by the same functions the game plays with, and tested as such.
 */
export const gearName = (id: string): string => contentName(id, getGear(id).name);
export const gearLore = (id: string): string => contentTitle(id, getGear(id).lore);
export const gearVirtue = (id: string): string => contentDescription(id, getGear(id).virtueText);
/** What a named weapon changes in the way its kind strikes ('' for the others). */
export const gearMove = (id: string): string => contentMove(id, getGear(id).moveText ?? '');

/** Numbers of the strike itself: what the weapon and the bonuses behind it come to. */
type StrikeStat = 'strikeHit' | 'strikeRate' | 'strikeReach';
export type ShownStat = StatKey | StrikeStat | `element.${ElementId}`;
/** number · one decimal · percentage · multiplier as a percentage of the base · times · per second */
type Kind = 'n' | 'n1' | 'pct' | 'mul' | 'x' | 'rate' | 'm';

interface StatView {
  stat: StatKey | StrikeStat;
  kind: Kind;
  /** Less of it is better. */
  less?: boolean;
  /** Always on the sheet, moved or not. */
  always?: boolean;
}

/** In the order of the sheet: staying alive, the strike, spells, mana, the rest. */
export const STAT_VIEW: readonly StatView[] = [
  { stat: 'maxHp', kind: 'n', always: true },
  { stat: 'defense', kind: 'n', always: true },
  { stat: 'resist', kind: 'pct' },
  { stat: 'hpRegen', kind: 'n1' },
  { stat: 'damageTakenMul', kind: 'mul', less: true },
  { stat: 'healMul', kind: 'mul' },
  { stat: 'lifesteal', kind: 'pct' },
  { stat: 'strikeHit', kind: 'n1', always: true },
  { stat: 'strikeRate', kind: 'rate', always: true },
  { stat: 'strikeReach', kind: 'm', always: true },
  { stat: 'spellMul', kind: 'mul', always: true },
  { stat: 'damageMul', kind: 'mul' },
  { stat: 'potencyMul', kind: 'mul' },
  { stat: 'critChance', kind: 'pct', always: true },
  { stat: 'critMul', kind: 'x', always: true },
  { stat: 'maxMana', kind: 'n', always: true },
  { stat: 'manaRegen', kind: 'n1', always: true },
  { stat: 'manaCostMul', kind: 'mul', less: true },
  { stat: 'castDelayMul', kind: 'mul', less: true },
  { stat: 'rechargeMul', kind: 'mul', less: true },
  { stat: 'moveSpeed', kind: 'n1', always: true },
  { stat: 'dashCharges', kind: 'n', always: true },
  { stat: 'dashDamage', kind: 'n' },
  { stat: 'echoChance', kind: 'pct' },
  { stat: 'chilledBonus', kind: 'mul' },
  { stat: 'revives', kind: 'n' },
  { stat: 'goldMul', kind: 'mul' },
];
/** The bonuses behind the strike's own numbers: a line on a piece may name them, a total never does. */
const BEHIND: Partial<Record<StatKey, Kind>> = { strikeMul: 'mul', strikeSpeed: 'mul', strikeDamage: 'n' };

const VIEW = new Map(STAT_VIEW.map((v) => [v.stat, v]));
const isElement = (s: string): s is `element.${ElementId}` => s.startsWith('element.');
const kindOf = (s: ShownStat): Kind => (isElement(s) ? 'pct' : VIEW.get(s)?.kind ?? BEHIND[s as StatKey] ?? 'n');

export function statName(s: ShownStat): string {
  if (isElement(s)) { const e = s.slice(8) as ElementId; return t('attr.element', { name: contentName(`sigil.element.${e}`, ELEMENTS[e].name) }); }
  return t(`attr.${s}` as StringKey);
}

function digits(v: number, places: number): string {
  const s = String(Number(v.toFixed(places)));
  return language() === 'pt' ? s.replace('.', ',') : s;
}

/** A total, as the sheet shows it. */
export function statValue(s: ShownStat, v: number): string {
  switch (kindOf(s)) {
    case 'n': return digits(v, 0);
    case 'n1': return digits(v, 1);
    case 'pct': return `${digits(v * 100, 0)}%`;
    case 'mul': return `${digits(v * 100, 0)}%`;
    case 'x': return `×${digits(v, 2)}`;
    case 'rate': return `${digits(v, 1)}/s`;
    case 'm': return `${digits(v, 1)} m`;
  }
}

const signed = (text: string, v: number): string => `${v < 0 ? '−' : '+'}${text.replace('-', '')}`;

/** One property of a piece: "+14% strike damage". `mul` values are bonuses here, as in `gearLines`. */
export function lineText(m: StatModifier): { text: string; good: boolean } {
  const s = m.stat as ShownStat;
  const percent = m.op === 'mul' || ['pct', 'mul', 'x'].includes(kindOf(s));
  const amount = percent ? `${digits(m.value * 100, 0)}%` : digits(m.value, 1);
  const less = !isElement(s) && VIEW.get(s)?.less;
  return { text: `${signed(amount, m.value)} ${statName(s).toLocaleLowerCase(language()).replace(isElement(s) ? /^.*$/ : /$^/, statName(s))}`, good: less ? m.value < 0 : m.value > 0 };
}

const EPS = 1e-6;

export interface CompareRow {
  stat: ShownStat;
  before: number;
  after: number;
  better: boolean;
}
export interface Comparison {
  rows: CompareRow[];
  /** Rules that would wake, and rules that would be lost. */
  gained: string[];
  lost: string[];
  /** What it would take the place of. */
  replaced?: GearItem;
}

function totals(b: Build): Map<ShownStat, number> {
  const stats = finalStats(b);
  const strike = strikeNumbers(stats, strikeOf(b.worn, virtuesOf(itemsIn(b.worn))));
  const out = new Map<ShownStat, number>();
  for (const { stat } of STAT_VIEW) out.set(stat, stat === 'strikeHit' ? strike.hit : stat === 'strikeRate' ? strike.perSecond : stat === 'strikeReach' ? strike.reach : stats[stat]);
  for (const [e, v] of Object.entries(stats.elementDamage)) out.set(`element.${e as ElementId}`, v ?? 0);
  return out;
}

/** What wearing `item` would change, in the numbers the game would play with. */
export function compareGear(b: Build, item: GearItem): Comparison {
  const slot = getGear(item.def).slot;
  const replaced = b.worn[slot];
  const before = totals(b);
  const after = totals({ ...b, worn: { ...b.worn, [slot]: item } });
  const rows: CompareRow[] = [];
  for (const stat of new Set([...before.keys(), ...after.keys()])) {
    const x = before.get(stat) ?? 0;
    const y = after.get(stat) ?? 0;
    if (Math.abs(x - y) < EPS) continue;
    rows.push({ stat, before: x, after: y, better: !isElement(stat) && VIEW.get(stat)?.less ? y < x : y > x });
  }
  const rules = (it?: GearItem) => (it ? [gearMove(it.def), virtueAwake(it) ? gearVirtue(it.def) : ''].filter(Boolean) : []);
  const [now, then] = [rules(replaced), rules(item)];
  return { rows, gained: then.filter((r) => !now.includes(r)), lost: now.filter((r) => !then.includes(r)), replaced };
}

// ------------------------------------------------------------------ the sheet
export interface SheetPart {
  source: StatSource | 'hero' | 'weapon';
  text: string;
}
export interface SheetLine {
  stat: ShownStat;
  text: string;
  /** Held back by a limit. */
  limited: boolean;
  parts: SheetPart[];
}

export function sourceName(s: SheetPart['source']): string {
  if (s === 'hero') return t('attr.fromHero');
  if (s === 'weapon') return t('attr.fromWeapon');
  if (!s.id) return t('attr.fromPermanent');
  if (s.layer === 'gear') return gearName(s.id);
  if (s.layer === 'relic') return contentName(s.id, getRelic(s.id).name);
  if (s.layer === 'set') return contentName(s.id, RELIC_SET_BY_ID.get(s.id)?.name ?? s.id);
  return contentName(s.id, BOON_BY_ID.get(s.id)?.name ?? s.id);
}

export const partText = (p: SheetPart): string => `${sourceName(p.source)}: ${p.text}`;

/** Every attribute worth a line, with where it comes from. */
export function sheetRows(b: Build): SheetLine[] {
  const stats = new Map(attributeSheet(b).map((r) => [r.stat, r]));
  const all = totals(b);
  const bare = strikeOf({}, virtuesOf([]));
  const delta = (s: ShownStat, v: number) => signed(statValue(s, v).replace('×', ''), v);
  const out: SheetLine[] = [];
  for (const { stat, always } of STAT_VIEW) {
    const value = all.get(stat)!;
    if (stat === 'strikeHit' || stat === 'strikeRate' || stat === 'strikeReach') {
      const kind = b.worn.weapon && getGear(b.worn.weapon.def).weapon;
      const form = kind ? strikeOf(b.worn, virtuesOf([])) : bare;
      const parts: SheetPart[] = [];
      if (stat === 'strikeHit') {
        const dmg = stats.get('strikeDamage')!;
        parts.push({ source: 'hero', text: statValue(stat, dmg.value) }, ...(kind ? [{ source: 'weapon' as const, text: `×${digits(form.damage, 2)}` }] : []));
        for (const k of ['strikeMul', 'damageMul'] as const) for (const p of stats.get(k)!.parts) parts.push({ source: p.source, text: delta('spellMul', p.delta) });
      } else if (stat === 'strikeRate') {
        parts.push({ source: kind ? 'weapon' : 'hero', text: statValue(stat, 1 / form.cooldown) });
        for (const p of stats.get('strikeSpeed')!.parts) parts.push({ source: p.source, text: delta('spellMul', p.delta) });
      } else parts.push({ source: kind ? 'weapon' : 'hero', text: statValue(stat, form.reach) });
      out.push({ stat, text: statValue(stat, value), limited: stat === 'strikeRate' && stats.get('strikeSpeed')!.limited, parts });
      continue;
    }
    const row = stats.get(stat)!;
    if (!always && row.parts.length === 0) continue;
    out.push({ stat, text: statValue(stat, value), limited: row.limited, parts: [{ source: 'hero', text: statValue(stat, row.base) }, ...row.parts.map((p) => ({ source: p.source, text: delta(stat, p.delta) }))] });
  }
  for (const e of elementSheet(b)) out.push({ stat: `element.${e.element as ElementId}`, text: signed(statValue(`element.${e.element as ElementId}`, e.value), e.value), limited: false, parts: [] });
  return out;
}

export const wornBuild = (b: Build, worn: WornGear): Build => ({ ...b, worn });
