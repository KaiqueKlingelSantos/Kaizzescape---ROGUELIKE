import { FEEL } from './balance';
import type { WeaponClass } from './gear';

/**
 * How each kind of weapon fights (docs/equipment/MAESTRIA_PROJETO.md): a sequence of blows and one that is gathered first.
 * Pure data. `sim/swing.ts` runs any of them by the same rules, `data/swingPoses.ts` says how the weapon travels, and no rule
 * asks for a weapon by name.
 */
export type BlowShape =
  /** An arc in front, swept from one side to the other. */
  | 'arc'
  /** A line in front, `width` m to each side. */
  | 'line'
  /** All around the hero, or around the spot `ahead` m in front. */
  | 'ring'
  /** Something let go: a bolt, a rune, an orb. */
  | 'shot'
  /** Every rune left on a foe bursts. */
  | 'read'
  /** A circle on the ground where the hero aims, that bursts after `delay` s. */
  | 'circle';

export interface Shot {
  speed: number;
  radius: number;
  /** Seconds it flies. */
  life: number;
  pierce: number;
  /** Radius of the burst where it ends, 0 for none. */
  burst: number;
  /** Leaves a rune on the foe. */
  mark: boolean;
  /** Radius within which it draws foes in as it goes. */
  pull: number;
}

export interface Blow {
  shape: BlowShape;
  /** Share of the hero's strike damage. */
  damage: number;
  /** Seconds: getting ready, dealing damage, getting back. The hero's strike speed shortens all three. */
  wind: number;
  active: number;
  recover: number;
  reach: number;
  arcDeg: number;
  width: number;
  /** Ring and circle: how far in front their middle is (circle: at most). */
  ahead: number;
  /** Which side it comes from (1 right to left, -1 back, 0 straight). */
  side: -1 | 0 | 1;
  /** Metres the hero goes forward with it. `through`: past foes instead of up to them. */
  lunge: number;
  through: boolean;
  knockback: number;
  /** Share of its damage that wears down a foe's balance. */
  poise: number;
  /** Mana given back per foe struck. */
  mana: number;
  crit: number;
  /** Times each foe is struck within the active time. */
  hits: number;
  /** Share of full speed while it gets ready and strikes. */
  step: number;
  /** Seconds to gather it (0: it is part of the sequence), and the mana it asks for. */
  charge: number;
  cost: number;
  /** Ends the sequence: carries the weapon's element. */
  ender: boolean;
  /** Spell damage strengthens it as well. */
  magic: boolean;
  /** A second ring this much later, wider and weaker. */
  wave: { delay: number; reach: number; damage: number } | null;
  /** Calls lightning on what it bursts over. */
  storm: boolean;
  delay: number;
  shot: Shot | null;
}

export interface Moveset {
  combo: readonly Blow[];
  heavy: Blow;
  /** Holds its ground: nothing breaks what it gathers, and it takes this much less meanwhile. 0 for the others. */
  steady: number;
}

const BLOW: Blow = {
  shape: 'arc', damage: 1, wind: 0.05, active: 0.08, recover: 0.2, reach: 2.5, arcDeg: 120, width: 0, ahead: 0, side: 1, lunge: 0, through: false,
  knockback: 5, poise: 1, mana: 4, crit: 0, hits: 1, step: 0.8, charge: 0, cost: 0, ender: false, magic: false, wave: null, storm: false, delay: 0, shot: null,
};
/** The strike of bare hands has no parts: `FEEL` has its numbers, and it lands as the button goes down. */
export const BARE_BLOW: Blow = {
  ...BLOW, wind: 0, active: 0, recover: 0, arcDeg: FEEL.strikeArcDeg, reach: FEEL.strikeReach, knockback: FEEL.strikeKnockback, mana: FEEL.strikeManaPerHit, step: 1,
};
const SHOT: Shot = { speed: 16, radius: 0.24, life: 0.6, pierce: 0, burst: 0, mark: false, pull: 0 };
type Part = Partial<Omit<Blow, 'shot'>> & { shot?: Partial<Shot> };
const blow = (base: Part, over: Part = {}): Blow => {
  const { shot: a, ...x } = base;
  const { shot: b, ...y } = over;
  return { ...BLOW, ...x, ...y, shot: a || b ? { ...SHOT, ...a, ...b } : null };
};

const SWORD: Part = { reach: 2.5, arcDeg: 130, knockback: 5, mana: 4 };
const DAGGER: Part = { reach: 1.9, arcDeg: 100, damage: 0.55, wind: 0.02, active: 0.05, recover: 0.11, knockback: 1.5, mana: 3, crit: 0.1, step: 1 };
const AXE: Part = { reach: 2.7, arcDeg: 150, damage: 1.75, wind: 0.15, active: 0.12, recover: 0.3, knockback: 9, poise: 1.5, mana: 5, step: 0.6 };
const SPEAR: Part = { shape: 'line', side: 0, reach: 3.8, arcDeg: 0, width: 0.55, damage: 1, wind: 0.07, active: 0.06, recover: 0.27, knockback: 3, mana: 4 };
const STAFF: Part = { shape: 'shot', side: 0, reach: 9.5, damage: 0.5, wind: 0.07, active: 0.02, recover: 0.33, knockback: 2, mana: 4, magic: true, shot: {} };
const BOOK: Part = { shape: 'shot', side: 0, reach: 8.4, damage: 0.3, wind: 0.05, active: 0.02, recover: 0.28, knockback: 0.5, mana: 4, magic: true, shot: { speed: 14, radius: 0.3, mark: true } };

export const MOVESETS: Readonly<Record<WeaponClass, Moveset>> = {
  sword: {
    combo: [
      blow(SWORD, { damage: 1.1, active: 0.09 }),
      blow(SWORD, { damage: 1.1, active: 0.09, side: -1 }),
      blow(SWORD, { damage: 1.9, wind: 0.12, active: 0.1, recover: 0.3, reach: 2.8, arcDeg: 80, knockback: 10, poise: 2, lunge: 0.5, ender: true }),
    ],
    heavy: blow(SWORD, { shape: 'ring', damage: 2.8, wind: 0.04, active: 0.2, recover: 0.34, reach: 2.8, arcDeg: 360, knockback: 9, poise: 2, charge: 0.55, step: 0.5, ender: true }),
    steady: 0,
  },
  dagger: {
    combo: [
      blow(DAGGER),
      blow(DAGGER, { side: -1 }),
      blow(DAGGER, { damage: 0.5, wind: 0.03, active: 0.12, recover: 0.17, hits: 2, lunge: 0.4, ender: true }),
    ],
    heavy: blow(DAGGER, { shape: 'line', side: 0, damage: 1.7, active: 0.14, recover: 0.2, reach: 1.7, width: 0.7, lunge: 3, through: true, crit: 0.35, charge: 0.35, poise: 1.5, ender: true }),
    steady: 0,
  },
  axe: {
    combo: [
      blow(AXE),
      blow(AXE, { side: -1, wind: 0.12 }),
      blow(AXE, { shape: 'ring', side: 0, damage: 2.9, wind: 0.24, active: 0.06, recover: 0.42, reach: 1.8, arcDeg: 360, ahead: 1.7, knockback: 13, poise: 2.5, step: 0.35, ender: true }),
    ],
    heavy: blow(AXE, { shape: 'ring', side: 0, damage: 4.2, wind: 0.08, active: 0.08, recover: 0.5, reach: 3, arcDeg: 360, knockback: 15, poise: 3, charge: 0.9, step: 0.35, ender: true }),
    steady: 0.2,
  },
  spear: {
    combo: [
      blow(SPEAR),
      blow(SPEAR, { wind: 0.06 }),
      blow(SPEAR, { damage: 1.5, wind: 0.1, active: 0.12, recover: 0.32, lunge: 1.3, knockback: 6, poise: 1.5, ender: true }),
    ],
    heavy: blow(SPEAR, { damage: 2.6, wind: 0.04, active: 0.08, recover: 0.36, reach: 5.6, width: 0.6, knockback: 8, poise: 2, charge: 0.6, step: 0.5, ender: true }),
    steady: 0,
  },
  staff: {
    combo: [
      blow(STAFF),
      blow(STAFF),
      blow(STAFF, { shape: 'ring', damage: 0.8, wind: 0.13, active: 0.1, recover: 0.3, reach: 2.5, arcDeg: 360, knockback: 14, poise: 2, ender: true }),
    ],
    heavy: blow(STAFF, { damage: 1.8, wind: 0.05, recover: 0.4, knockback: 6, poise: 2, charge: 0.75, cost: 14, step: 0.5, ender: true, shot: { speed: 8, radius: 0.45, life: 1.1, pierce: 99, burst: 2.3 } }),
    steady: 0,
  },
  grimoire: {
    combo: [
      blow(BOOK),
      blow(BOOK),
      blow(BOOK, { shape: 'read', damage: 0.5, wind: 0.13, active: 0.02, recover: 0.34, reach: 10, width: 1.3, knockback: 3, poise: 1.5, mana: 2, step: 0.6, ender: true }),
    ],
    heavy: blow(BOOK, { shape: 'circle', damage: 1.7, wind: 0.05, recover: 0.36, reach: 2.3, ahead: 7, delay: 0.45, knockback: 2, poise: 1.5, charge: 0.6, cost: 12, step: 0.5, ender: true }),
    steady: 0,
  },
};
/** `shot` data of a blow that lets nothing go is noise: a ring or a reading carries none. */
for (const { combo, heavy } of Object.values(MOVESETS)) for (const b of [...combo, heavy]) if (b.shape !== 'shot') b.shot = null;

/** What a named weapon changes in the sequence of its kind. */
export interface MoveChanges {
  /** Over the blow at that place in the sequence (a place past its end adds one, made from the last). */
  combo?: Readonly<Record<number, Part>>;
  heavy?: Part;
}

export function movesetOf(kind: WeaponClass, changes?: MoveChanges): Moveset {
  const base = MOVESETS[kind];
  if (!changes) return base;
  const over = (b: Blow, p: Part | undefined): Blow => (p ? { ...b, ...p, shot: b.shot ? { ...b.shot, ...p.shot } : null } : b);
  const combo = base.combo.map((b, i) => over(b, changes.combo?.[i]));
  for (let i = combo.length; changes.combo?.[i]; i++) combo.push(over(combo[i - 1], changes.combo[i]));
  return { combo, heavy: over(base.heavy, changes.heavy), steady: base.steady };
}

export const SWING = {
  /** Seconds after a blow in which the next one carries the sequence on. */
  window: 0.45,
  /** Share of the full charge below which letting go is a plain blow. */
  least: 0.4,
  /** Share of its damage a barely gathered blow has. */
  weakest: 0.5,
  /** Seconds a full charge is held before it goes by itself. */
  hold: 0.5,
  /** Share of full speed while gathering. */
  step: 0.55,
  /** Share of maximum health a hit must take to break what the hero was getting ready, and seconds it costs. */
  breaks: 0.12,
  broken: 0.18,
  /** Share of a gathered blow's recovery after which a cast may cut it. */
  castFrom: 0.5,
  /** A lunge stops this far from a foe's body. */
  stop: 0.35,
  /** Share of a gathered blow a hero without the mana for it lands. */
  unpaid: 0.5,
  marks: { max: 3, time: 5, range: 10 },
} as const;

/** Damage per second of a sequence against one foe within reach, in strikes of the hero. The sheet and the tests read it. */
export function comboRate(m: Moveset): number {
  let dealt = 0, time = 0, runes = 0;
  for (const b of m.combo) {
    time += b.wind + b.active + b.recover;
    if (b.shape === 'read') dealt += b.damage * runes;
    else dealt += b.damage * b.hits;
    if (b.shot?.mark) runes++;
  }
  return dealt / time;
}
export const comboTime = (m: Moveset): number => m.combo.reduce((s, b) => s + b.wind + b.active + b.recover, 0);
