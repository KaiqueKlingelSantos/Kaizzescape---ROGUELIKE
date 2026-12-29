import { inkOf, PALETTE, unionOf } from './harmony';
/** The ten elements of the Weave and their status effects / reactions (pure data). */
export const ELEMENT_IDS = [
  'fire',
  'ice',
  'lightning',
  'poison',
  'arcane',
  'shadow',
  'light',
  'nature',
  'blood',
  'gravity',
] as const;
export type ElementId = (typeof ELEMENT_IDS)[number];

export const STATUS_IDS = [
  'burning',
  'chilled',
  'frozen',
  'shocked',
  'poisoned',
  'marked',
  'cursed',
  'exposed',
  'rooted',
  'bleeding',
  'heavy',
  'vulnerable',
  'stunned',
] as const;
export type StatusId = (typeof STATUS_IDS)[number];
export const STATUS_INDEX: Record<StatusId, number> = Object.fromEntries(
  STATUS_IDS.map((id, i) => [id, i]),
) as Record<StatusId, number>;

export interface ElementDef {
  id: ElementId;
  name: string;
  /** Main and light colors (data/harmony.ts), shared by the effects, the interface and the damage numbers. */
  color: number;
  core: number;
  status: StatusId;
  /** Base duration of the applied status in seconds (scaled by potency). */
  statusDuration: number;
  blurb: string;
}

export const ELEMENTS: Record<ElementId, ElementDef> = {
  fire: { id: 'fire', name: 'Fire', color: PALETTE.fire.main, core: PALETTE.fire.light, status: 'burning', statusDuration: 3, blurb: 'Burns over time. Spreads from burning foes.' },
  ice: { id: 'ice', name: 'Ice', color: PALETTE.ice.main, core: PALETTE.ice.light, status: 'chilled', statusDuration: 3, blurb: 'Chills (slow). Five chill stacks freeze solid.' },
  lightning: { id: 'lightning', name: 'Lightning', color: PALETTE.lightning.main, core: PALETTE.lightning.light, status: 'shocked', statusDuration: 3, blurb: 'Shocked foes arc damage to nearby enemies.' },
  poison: { id: 'poison', name: 'Poison', color: PALETTE.poison.main, core: PALETTE.poison.light, status: 'poisoned', statusDuration: 5, blurb: 'Stacking venom damage over time.' },
  arcane: { id: 'arcane', name: 'Arcane', color: PALETTE.arcane.main, core: PALETTE.arcane.light, status: 'marked', statusDuration: 6, blurb: 'Marks foes; any other element detonates the mark.' },
  shadow: { id: 'shadow', name: 'Shadow', color: PALETTE.shadow.main, core: PALETTE.shadow.light, status: 'cursed', statusDuration: 4, blurb: 'Curses: cursed foes take 25% more damage.' },
  light: { id: 'light', name: 'Light', color: PALETTE.light.main, core: PALETTE.light.light, status: 'exposed', statusDuration: 3, blurb: 'Exposes weak points: +25% critical chance.' },
  nature: { id: 'nature', name: 'Nature', color: PALETTE.nature.main, core: PALETTE.nature.light, status: 'rooted', statusDuration: 1.2, blurb: 'Roots foes in place briefly.' },
  blood: { id: 'blood', name: 'Blood', color: PALETTE.blood.main, core: PALETTE.blood.light, status: 'bleeding', statusDuration: 4, blurb: 'Bleeds and heals you for 3% of damage dealt.' },
  gravity: { id: 'gravity', name: 'Gravity', color: PALETTE.gravity.main, core: PALETTE.gravity.light, status: 'heavy', statusDuration: 2.5, blurb: 'Weighs foes down and drags them to the impact.' },
};

/** Color of each status in the HUD and over foes: its element's, or its own where no element applies it. */
export const STATUS_COLOR = {
  frozen: PALETTE.ice.light, vulnerable: 0xe89470, stunned: PALETTE.light.light,
  ...Object.fromEntries(Object.values(ELEMENTS).map((e) => [e.status, inkOf(e.id)])),
} as Record<StatusId, number>;

export type ReactionId =
  | 'steamBurst'
  | 'thermalShock'
  | 'shatter'
  | 'superconduct'
  | 'toxicBlaze'
  | 'wildfire'
  | 'eclipse'
  | 'hemorrhage'
  | 'stormCore'
  | 'arcaneDetonation';

/** A reaction fires when an incoming element hits a target carrying `requires`. */
export interface ReactionDef {
  id: ReactionId;
  name: string;
  requires: StatusId;
  /** Incoming elements that trigger it. `'*'` = any element except the one that applied the status. */
  incoming: ElementId[] | '*';
  excludeIncoming?: ElementId;
  /** Statuses removed when the reaction fires. */
  consumes: StatusId[];
  /** Damage as a multiple of the triggering hit. */
  damageMul: number;
  /** Area radius in meters (0 = single target). */
  radius: number;
  color: number;
  description: string;
}

export const REACTIONS: ReactionDef[] = [
  { id: 'steamBurst', name: 'Steam Burst', requires: 'burning', incoming: ['ice'], consumes: ['burning'], damageMul: 0.8, radius: 2.6, color: unionOf('fire', 'ice')!.bond, description: 'Ice on a burning foe erupts in scalding steam that stuns nearby enemies.' },
  { id: 'thermalShock', name: 'Thermal Shock', requires: 'frozen', incoming: ['fire'], consumes: ['frozen'], damageMul: 2.5, radius: 0, color: 0xf0a878, description: 'Fire on a frozen foe deals 250% bonus damage.' },
  { id: 'shatter', name: 'Shatter', requires: 'frozen', incoming: ['gravity', 'blood'], consumes: ['frozen'], damageMul: 2.0, radius: 1.8, color: PALETTE.ice.light, description: 'Heavy force shatters frozen foes into piercing shards.' },
  { id: 'superconduct', name: 'Superconduct', requires: 'shocked', incoming: ['ice'], consumes: ['shocked'], damageMul: 0.5, radius: 3, color: unionOf('lightning', 'ice')!.bond, description: 'Leaves enemies Vulnerable: +40% damage taken.' },
  { id: 'toxicBlaze', name: 'Toxic Blaze', requires: 'poisoned', incoming: ['fire'], consumes: ['poisoned'], damageMul: 1.2, radius: 3.2, color: unionOf('poison', 'fire')!.bond, description: 'Ignites venom: damage scales with poison stacks.' },
  { id: 'wildfire', name: 'Wildfire', requires: 'rooted', incoming: ['fire'], consumes: ['rooted'], damageMul: 1.5, radius: 4.5, color: unionOf('nature', 'fire')!.bond, description: 'Burning spreads to every enemy nearby.' },
  { id: 'eclipse', name: 'Eclipse', requires: 'cursed', incoming: ['light'], consumes: ['cursed'], damageMul: 1.2, radius: 3, color: unionOf('shadow', 'light')!.bond, description: 'Light purges the curse in a radiant burst.' },
  { id: 'hemorrhage', name: 'Hemorrhage', requires: 'bleeding', incoming: ['shadow'], consumes: ['bleeding'], damageMul: 0.4, radius: 0, color: unionOf('blood', 'shadow')!.bond, description: 'Consumes bleed stacks for instant damage.' },
  { id: 'stormCore', name: 'Storm Core', requires: 'heavy', incoming: ['lightning'], consumes: ['heavy'], damageMul: 0.9, radius: 6, color: unionOf('gravity', 'lightning')!.bond, description: 'Lightning chains through every weighed-down foe.' },
  { id: 'arcaneDetonation', name: 'Arcane Detonation', requires: 'marked', incoming: '*', excludeIncoming: 'arcane', consumes: ['marked'], damageMul: 0.8, radius: 2.5, color: PALETTE.arcane.light, description: 'Any other element detonates the arcane mark.' },
];
