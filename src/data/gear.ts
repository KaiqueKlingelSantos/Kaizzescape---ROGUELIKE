import type { ElementId } from './elements';
import type { MoveChanges } from './movesets';
import type { StatKey, StatModifier } from './relics';
import type { Rarity } from './sigils';

/**
 * Weapons and equipment (docs/equipment/PROJETO.md). Pure data: what each piece is, what it gives and takes, and the
 * numbers of its rule. The rules themselves run in `sim/gear.ts`; what a stat ends up as is worked out in
 * `sim/attributes.ts`. Items are permanent (the arsenal, `meta/arsenal.ts`), unlike relics and sigils.
 */
export type GearSlot = 'weapon' | 'head' | 'body' | 'hands' | 'feet' | 'neck' | 'ring';
export const GEAR_SLOTS: readonly GearSlot[] = ['weapon', 'head', 'body', 'hands', 'feet', 'neck', 'ring'];

export type WeaponClass = 'sword' | 'dagger' | 'axe' | 'staff' | 'grimoire' | 'spear';
export const WEAPON_CLASSES: readonly WeaponClass[] = ['sword', 'dagger', 'axe', 'spear', 'staff', 'grimoire'];

/** A strike in numbers: the bare hand's, or what a weapon's sequence comes to (`sim/gearItems.ts` strikeOf). */
export interface StrikeForm {
  /** Share of the hero's strike damage, per blow. */
  damage: number;
  /** Seconds between two strikes. */
  cooldown: number;
  reach: number;
  arcDeg: number;
  knockback: number;
  /** Mana given back per foe struck. */
  mana: number;
  crit: number;
}

/** The rule each kind of weapon plays by, whatever the piece. */
export const WEAPON_RULES = {
  /** Sword: a cast readies the blade; the next strike within `window` s deals this much more. */
  sword: { window: 2, bonus: 0.5 },
  /** Daggers: hits in a row on one foe, at most `window` s apart, each add critical chance to the next. */
  dagger: { window: 1.5, crit: 0.05, max: 5 },
  /** Axe: a foe already off its balance, frozen, stunned or rooted takes this much more. */
  axe: { bonus: 0.25 },
  /** Staff: a blow that lands makes the next cast within `window` s this much stronger; its blows carry the element of a cast of the last `channel` s. */
  staff: { window: 3, bonus: 0.15, channel: 4 },
  /** Grimoire: an elemental reaction gives mana back, at most once per `pause` s. */
  grimoire: { mana: 5, pause: 0.5 },
  /** Spear: foes farther than `from` of its reach take this much more. */
  spear: { from: 0.65, bonus: 0.35 },
} as const;

/**
 * What a piece's own rule is worth. Every field is 0 for a hero without it; the pieces worn add up. Read by `sim/gear.ts`.
 */
export interface Virtues {
  /** A foe felled by a strike readies the blade again. */
  killReadies: number;
  /** A readied strike carries the element of the last cast. */
  readiedElement: number;
  /** Part of a strike's damage that heals. */
  strikeSteal: number;
  /** Extra strike damage while below half health. */
  strikeWounded: number;
  /** Mana from a critical strike. */
  critMana: number;
  /** Seconds after a dash in which the first strike is always critical. */
  dashCrit: number;
  /** Every fifth hit in a row on one foe deals this many times its damage and opens a wound. */
  cutThread: number;
  shotPierce: number;
  shotBounce: number;
  /** Every fourth cast deals this much more and drags foes toward where it is aimed. */
  voidCast: number;
  /** The first cast after a recharge costs this much less. */
  firstCastCut: number;
  reactionDamage: number;
  /** Every third cast calls lightning worth this much on the nearest foes. */
  stormCast: number;
  /** Metres added to the strike. */
  strikeReach: number;
  /** Part of a dash given back by a strike that hits three foes or more. */
  crowdDash: number;
  /** Each further foe under the same blow adds this much to it, up to five. */
  gather: number;
  /** A foe felled by a gathered blow gives back this part of the charge of the next. */
  heavyRush: number;
  /** Extra strike damage against foes low on health. */
  verdict: number;
  /** Seconds a foe struck by the spear's tip is rooted. */
  pin: number;
  /** Faster mana while below a quarter of it. */
  lowManaRegen: number;
  /** Extra critical chance against a foe at full health. */
  openerCrit: number;
  /** Seconds a spell's critical hit takes off the wait for the next cast. */
  critHaste: number;
  /** Less damage taken for two seconds after being hurt. */
  braced: number;
  /** Stronger spells while mana is above four fifths. */
  fullMana: number;
  /** Part of the damage taken that is kept for the next strike. */
  storeHurt: number;
  /** Seconds a strike that lands takes off the Loom's recharge. */
  strikeWinds: number;
  /** Extra strike damage against elites and bosses. */
  bigFoe: number;
  /** Strikes that land in a row quicken strikes and casts by this much each. */
  rhythm: number;
  /** Faster steps for two seconds after a foe falls. */
  killSpeed: number;
  /** Part of what slows or roots the hero that is shrugged off. */
  steady: number;
  /** A dash leaves a rift worth this much damage where it began. */
  dashRift: number;
  /** Part of maximum health given back by a won fight. */
  clearHeal: number;
  /** Mana found when a cast lacks it, once in a while. */
  emptyMana: number;
  /** Part of maximum health given back, once per fight, when health runs low. */
  lastBreath: number;
  killMana: number;
  /** More damage while a single foe is near. */
  duel: number;
  /** More damage for a cast of another element than the last one; less for the same. */
  converge: number;
}

export const NO_VIRTUES: Readonly<Virtues> = {
  killReadies: 0, readiedElement: 0, strikeSteal: 0, strikeWounded: 0, critMana: 0, dashCrit: 0, cutThread: 0, shotPierce: 0, shotBounce: 0,
  voidCast: 0, firstCastCut: 0, reactionDamage: 0, stormCast: 0, strikeReach: 0, crowdDash: 0, gather: 0, heavyRush: 0, verdict: 0, pin: 0, lowManaRegen: 0, openerCrit: 0, critHaste: 0,
  braced: 0, fullMana: 0, storeHurt: 0, strikeWinds: 0, bigFoe: 0, rhythm: 0, killSpeed: 0, steady: 0, dashRift: 0, clearHeal: 0, emptyMana: 0,
  lastBreath: 0, killMana: 0, duel: 0, converge: 0,
};

/** The numbers around the virtues that are the same for every piece. */
export const VIRTUE_RULES = {
  cutEvery: 5,
  voidEvery: 4,
  voidRadius: 3.6,
  voidPull: 8,
  stormEvery: 3,
  stormFoes: 3,
  stormRange: 8,
  /** Part of a circle's damage its lightning adds. */
  stormShare: 0.4,
  crowd: 3,
  gatherMax: 5,
  /** What counts as low on health for the Verdict. */
  verdictBelow: 0.25,
  pinPause: 4,
  lowMana: 0.25,
  fullMana: 0.8,
  hastePause: 0.2,
  bracedTime: 2,
  storeMax: 60,
  /** What is let out, for each point kept: the hero's foes have far more health than the hero. */
  storeForce: 2,
  /** Most health that damage of any kind gives back per second, before healing bonuses. */
  stealPerSecond: 12,
  storeRadius: 2.6,
  rhythmMax: 8,
  rhythmTime: 3,
  killSpeedTime: 2,
  riftDelay: 0.35,
  riftRadius: 2.8,
  riftPull: 7,
  emptyPause: 10,
  breathBelow: 0.3,
  breathPush: 12,
  duelRadius: 7,
  convergeSame: 0.1,
} as const;

export interface GearDef {
  id: string;
  name: string;
  slot: GearSlot;
  /** Weapons only: how it strikes. */
  weapon?: WeaponClass;
  /** Weapons only: what it changes in the blows of its kind. */
  moves?: MoveChanges;
  /** That change in words. */
  moveText?: string;
  /** A line about where it comes from. */
  lore: string;
  /** What it is for, before its rarity: `mul` values are bonuses (0.1 = +10 %). */
  main: StatModifier[];
  /** What it always costs. Never grows. */
  toll: StatModifier[];
  virtue: Partial<Virtues>;
  /** The rule in words. */
  virtueText: string;
  /** A named piece: found only as a legendary, with its rule always awake. */
  legendary?: boolean;
  /** Its own color, for the glint on its picture and on the floor. */
  color: number;
}

const add = (stat: StatKey, value: number): StatModifier => ({ stat, op: 'add', value });
const pct = (stat: StatKey, value: number): StatModifier => ({ stat, op: 'mul', value });

export const GEAR: readonly GearDef[] = [
  // ---- Swords
  { id: 'gear.turnkey_blade', name: "Turnkey's Blade", slot: 'weapon', weapon: 'sword', color: 0xb9c4d2, lore: 'Cut from the bars of a cell nobody was ever let out of.',
    main: [pct('strikeMul', 0.14)], toll: [pct('moveSpeed', -0.02)], virtue: { killReadies: 1 }, virtueText: 'A foe felled by a strike readies the blade again at once.' },
  { id: 'gear.selvage_saber', name: 'Selvage Saber', slot: 'weapon', weapon: 'sword', color: 0x8fb8c9, lore: 'The hem of a banner, folded until it held an edge.',
    main: [pct('strikeMul', 0.07), pct('spellMul', 0.05)], toll: [add('maxHp', -5)], virtue: { readiedElement: 1 }, virtueText: 'A readied strike carries the element of your last cast.' },
  { id: 'gear.sanguine_edge', name: 'Sanguine Edge', slot: 'weapon', weapon: 'sword', legendary: true, moves: { combo: { 2: { shape: 'ring', side: 1, arcDeg: 360, damage: 1.7, active: 0.16, reach: 2.6, lunge: 0 } } }, color: 0xb8304a, lore: 'It was forged dry. It has never been dry since.',
    main: [pct('strikeMul', 0.25)], toll: [add('maxHp', -20)], virtue: { strikeSteal: 0.08, strikeWounded: 0.4 }, moveText: 'The third cut goes all the way round you.', virtueText: 'Strikes heal you for 8% of their damage, and deal 40% more while you are below half health.' },
  // ---- Daggers
  { id: 'gear.needle_pair', name: 'Needle Pair', slot: 'weapon', weapon: 'dagger', color: 0xd9d2bf, lore: 'Two needles of the same Loom. They still try to meet.',
    main: [add('critChance', 0.04)], toll: [add('defense', -4)], virtue: { critMana: 4 }, virtueText: 'A critical strike gives back 4 more mana.' },
  { id: 'gear.moth_knives', name: 'Moth Knives', slot: 'weapon', weapon: 'dagger', color: 0xb09a78, lore: 'So thin that lamplight goes through them, and so does nearly everything else.',
    main: [pct('strikeSpeed', 0.08)], toll: [add('maxHp', -6)], virtue: { dashCrit: 1.5 }, virtueText: 'The first strike within 1.5 s of a dash is always critical.' },
  { id: 'gear.threadcutters', name: 'The Threadcutters', slot: 'weapon', weapon: 'dagger', legendary: true, moves: { combo: { 2: { ender: false }, 3: { hits: 3, damage: 0.45, active: 0.18, recover: 0.2, lunge: 0.6, ender: true } } }, color: 0x7fd6cf, lore: 'Everything hangs by something. These were made to find it.',
    main: [pct('strikeSpeed', 0.12), add('critChance', 0.05)], toll: [pct('spellMul', -0.1)], virtue: { cutThread: 3 }, moveText: 'The sequence has a fourth blow: three cuts at once.', virtueText: 'Every fifth hit in a row on one foe cuts its thread: triple damage and an open wound.' },
  // ---- Axes
  { id: 'gear.woodward_axe', name: "Woodward's Axe", slot: 'weapon', weapon: 'axe', color: 0x8c7a5e, lore: 'It asked every tree for leave. The last one said no.',
    main: [pct('strikeMul', 0.12)], toll: [pct('moveSpeed', -0.03)], virtue: { gather: 0.08 }, virtueText: 'Each further foe under the same blow adds 8% to it, up to 40%.' },
  { id: 'gear.toll_cleaver', name: 'Tollhouse Cleaver', slot: 'weapon', weapon: 'axe', color: 0x9b6f55, lore: 'For those who came without coin, and those who argued.',
    main: [add('maxHp', 12), pct('strikeMul', 0.06)], toll: [pct('strikeSpeed', -0.04)], virtue: { heavyRush: 0.6 }, virtueText: 'A foe felled by a gathered blow gives back 60% of the charge of the next one.' },
  { id: 'gear.last_verdict', name: 'The Last Verdict', slot: 'weapon', weapon: 'axe', legendary: true, moves: { heavy: { wave: { delay: 0.28, reach: 4.8, damage: 0.45 } } }, color: 0xc9843c, lore: 'It fell once on this land, and the land has not been level since.',
    main: [pct('strikeMul', 0.22), add('maxHp', 10)], toll: [pct('strikeSpeed', -0.08)], virtue: { verdict: 0.5 }, moveText: 'A fully gathered blow sends out a second, wider wave.', virtueText: 'Your strikes deal 50% more to foes below a quarter of their health.' },
  // ---- Staves
  { id: 'gear.ashwood_crook', name: 'Ashwood Crook', slot: 'weapon', weapon: 'staff', color: 0xa07a52, lore: 'A shepherd leaned on it in a forest that has forgotten sheep.',
    main: [pct('spellMul', 0.08)], toll: [pct('strikeSpeed', -0.04)], virtue: { shotPierce: 1 }, virtueText: 'Your projectiles pass through one more foe.' },
  { id: 'gear.bellwether_staff', name: 'Bellwether Staff', slot: 'weapon', weapon: 'staff', color: 0xb7924f, lore: 'Its bell has no tongue. Things turn toward it all the same.',
    main: [pct('potencyMul', 0.12)], toll: [add('maxMana', -8)], virtue: { shotBounce: 1 }, virtueText: 'Your projectiles bounce once more off walls.' },
  { id: 'gear.void_catalyst', name: 'Void Catalyst', slot: 'weapon', weapon: 'staff', legendary: true, moves: { heavy: { shot: { pull: 3.2, speed: 6.5, life: 1.35 } } }, color: 0x7a5fd0, lore: 'A hole with a handle. Hold it by the handle.',
    main: [pct('spellMul', 0.12), add('maxMana', 15)], toll: [pct('manaRegen', -0.12)], virtue: { voidCast: 0.4 }, moveText: 'The gathered orb is slow and draws foes in as it goes.', virtueText: 'Every fourth cast deals 40% more and drags foes toward where you aim.' },
  // ---- Grimoires
  { id: 'gear.copyist_ledger', name: "Copyist's Ledger", slot: 'weapon', weapon: 'grimoire', color: 0x9c7b56, lore: 'Every debt of the scriptorium, paid in ink.',
    main: [pct('manaRegen', 0.12)], toll: [pct('strikeMul', -0.06)], virtue: { firstCastCut: 0.5 }, virtueText: 'The first cast after the Loom recharges costs half its mana.' },
  { id: 'gear.marginalia', name: 'Marginalia', slot: 'weapon', weapon: 'grimoire', color: 0x7f9a6a, lore: 'The book is lost. Its margins turned out to be the interesting part.',
    main: [pct('manaCostMul', -0.06)], toll: [add('maxHp', -5)], virtue: { reactionDamage: 0.15 }, virtueText: 'Your elemental reactions deal 15% more damage.' },
  { id: 'gear.storm_codex', name: 'Storm Codex', slot: 'weapon', weapon: 'grimoire', legendary: true, moves: { heavy: { storm: true, reach: 2.6 } }, color: 0xd9c25a, lore: 'Open it indoors and count the seconds.',
    main: [pct('manaRegen', 0.15), pct('manaCostMul', -0.06)], toll: [add('maxHp', -15)], virtue: { stormCast: 14 }, moveText: 'The circle you write calls lightning down on whoever stands in it.', virtueText: 'Every third cast calls lightning on the three nearest foes.' },
  // ---- Spears
  { id: 'gear.toll_pike', name: 'Toll Pike', slot: 'weapon', weapon: 'spear', color: 0x9aa7ae, lore: 'Lowered across a bridge until the bridge itself gave up.',
    main: [pct('strikeMul', 0.12)], toll: [pct('strikeSpeed', -0.04)], virtue: { strikeReach: 0.6 }, virtueText: 'Your strike reaches 0.6 m farther.' },
  { id: 'gear.heron_lance', name: 'Heron Lance', slot: 'weapon', weapon: 'spear', color: 0xa9c0c6, lore: 'It waits, on one leg, for the right moment.',
    main: [pct('moveSpeed', 0.05)], toll: [add('defense', -4)], virtue: { crowdDash: 0.34 }, virtueText: 'A strike that hits three foes or more gives back a third of a dash.' },
  { id: 'gear.looms_needle', name: "The Loom's Needle", slot: 'weapon', weapon: 'spear', legendary: true, moves: { heavy: { reach: 7.5, width: 0.75 } }, color: 0x7fd8e8, lore: 'The first hole in the world was made with this, on purpose.',
    main: [pct('strikeMul', 0.2), add('critChance', 0.04)], toll: [pct('moveSpeed', -0.05)], virtue: { pin: 0.9 }, moveText: 'The gathered thrust reaches 7.5 m, through everyone in its way.', virtueText: "A foe struck by the tip is pinned in place. Each foe, once every 4 s." },

  // ---- Head
  { id: 'gear.vigil_hood', name: 'Hood of the Vigil', slot: 'head', color: 0x6f86a8, lore: 'Whoever wore it was told to stay awake. It is not known until when.',
    main: [add('maxMana', 18)], toll: [add('maxHp', -5)], virtue: { lowManaRegen: 0.5 }, virtueText: 'Below a quarter of your mana, it returns 50% faster.' },
  { id: 'gear.iron_brow', name: 'Iron Brow', slot: 'head', color: 0x8d929a, lore: "A jailer's visor, with the eyes filed wider.",
    main: [add('critChance', 0.04)], toll: [add('maxMana', -8)], virtue: { openerCrit: 0.25 }, virtueText: '+25% critical chance against foes at full health.' },
  { id: 'gear.archivists_eye', name: "Archivist's Eye", slot: 'head', legendary: true, color: 0xd6a85a, lore: 'It reads whatever you look at. It has opinions.',
    main: [add('critChance', 0.05), add('critMul', 0.25)], toll: [add('maxMana', -20)], virtue: { critHaste: 0.08 }, virtueText: 'A critical hit from a spell brings your next cast 0.08 s closer, up to five times a second.' },
  // ---- Body
  { id: 'gear.guardian_plate', name: 'Guardian Plate', slot: 'body', color: 0x8f9bb0, lore: 'The dents are all on the front.',
    main: [add('maxHp', 22), add('defense', 10)], toll: [pct('moveSpeed', -0.05)], virtue: { braced: 0.25 }, virtueText: 'For 2 s after being hurt you take 25% less damage.' },
  { id: 'gear.arcanist_mantle', name: "Arcanist's Mantle", slot: 'body', color: 0x7a6ab0, lore: 'Lined with the inside of a page.',
    main: [add('maxMana', 20), pct('spellMul', 0.06)], toll: [add('maxHp', -10)], virtue: { fullMana: 0.12 }, virtueText: 'Above four fifths of your mana, your spells deal 12% more.' },
  { id: 'gear.colossus_cage', name: 'Cage of the Colossus', slot: 'body', legendary: true, color: 0xc07a4a, lore: 'It was built to keep something in. Now it keeps you.',
    main: [add('maxHp', 30), add('defense', 15)], toll: [pct('moveSpeed', -0.07)], virtue: { storeHurt: 0.6 }, virtueText: 'Keeps 60% of the damage you take. Your next strike that lands lets it all out around you.' },
  // ---- Hands
  { id: 'gear.quick_wraps', name: 'Quick Wraps', slot: 'hands', color: 0xb8a07c, lore: 'Weavers bind their fingers so the thread cannot tell where they end.',
    main: [pct('strikeSpeed', 0.08)], toll: [add('defense', -4)], virtue: { strikeWinds: 0.06 }, virtueText: "A strike that lands takes 0.06 s off the Loom's recharge." },
  { id: 'gear.smith_grips', name: "Smith's Grips", slot: 'hands', color: 0x9a6a48, lore: "Garrow Vane's first pair. He would rather not discuss it.",
    main: [pct('strikeMul', 0.12)], toll: [pct('strikeSpeed', -0.04)], virtue: { bigFoe: 0.2 }, virtueText: 'Your strikes deal 20% more to elites and bosses.' },
  { id: 'gear.harvest_hands', name: 'Hands of the Harvest', slot: 'hands', legendary: true, color: 0xc9a24a, lore: 'They know the rhythm. Let them.',
    main: [pct('strikeSpeed', 0.1), pct('castDelayMul', -0.06)], toll: [add('maxHp', -15)], virtue: { rhythm: 0.03 }, virtueText: 'Each strike that lands quickens strikes and casts by 3%, up to eight times, while you keep striking.' },
  // ---- Feet
  { id: 'gear.hunter_boots', name: "Hunter's Boots", slot: 'feet', color: 0x7a6246, lore: 'Resoled with the hide of whatever they caught last.',
    main: [pct('moveSpeed', 0.06)], toll: [add('defense', -4)], virtue: { killSpeed: 0.12 }, virtueText: 'After a foe falls you move 12% faster for 2 s.' },
  { id: 'gear.root_greaves', name: 'Rootbound Greaves', slot: 'feet', color: 0x7d8a55, lore: 'They took a season to grow and will not be hurried now.',
    main: [add('defense', 12), add('maxHp', 8)], toll: [pct('moveSpeed', -0.03)], virtue: { steady: 0.5 }, virtueText: 'What slows or roots you holds you only half as much.' },
  { id: 'gear.void_treads', name: 'Void Treads', slot: 'feet', legendary: true, color: 0x6a58c0, lore: 'They leave before you do.',
    main: [pct('moveSpeed', 0.08)], toll: [add('maxHp', -15)], virtue: { dashRift: 16 }, virtueText: 'A dash leaves a rift where it began: it pulls foes in and closes on them.' },
  // ---- Neck
  { id: 'gear.ember_locket', name: 'Ember Locket', slot: 'neck', color: 0xd08048, lore: "Someone's hearth, small enough to carry off.",
    main: [add('hpRegen', 0.5)], toll: [pct('spellMul', -0.04)], virtue: { clearHeal: 0.05 }, virtueText: 'Winning a fight gives back 5% of your maximum health.' },
  { id: 'gear.tidewater_charm', name: 'Tidewater Charm', slot: 'neck', color: 0x5fa8a8, lore: 'It is always a little wet. The Catacombs are far from any sea.',
    main: [pct('manaRegen', 0.1)], toll: [add('maxHp', -6)], virtue: { emptyMana: 25 }, virtueText: 'When a cast lacks mana, 25 comes back at once. Every 10 s at most.' },
  { id: 'gear.last_breath', name: 'Reliquary of the Last Breath', slot: 'neck', legendary: true, color: 0xe6dcc0, lore: 'Sealed at the right moment, by someone who was not holding theirs.',
    main: [add('hpRegen', 0.8), add('maxHp', 12)], toll: [pct('manaRegen', -0.08)], virtue: { lastBreath: 0.25 }, virtueText: 'Once per fight, below 30% health: heals a quarter of it and throws back everything around you.' },
  // ---- Ring
  { id: 'gear.harvest_ring', name: 'Ring of the Gleaner', slot: 'ring', color: 0xc9a54a, lore: 'Worn by those who come after the harvest, and are not sorry.',
    main: [pct('goldMul', 0.12)], toll: [pct('damageMul', -0.03)], virtue: { killMana: 3 }, virtueText: 'A foe that falls gives you 3 mana.' },
  { id: 'gear.duelist_band', name: "Duelist's Band", slot: 'ring', color: 0xb5b5c4, lore: 'One of a pair. The other was on the losing hand.',
    main: [add('critMul', 0.15)], toll: [add('defense', -4)], virtue: { duel: 0.12 }, virtueText: 'While a single foe stands within 7 m, you deal 12% more damage.' },
  { id: 'gear.convergence', name: 'Ring of Convergence', slot: 'ring', legendary: true, color: 0x9fd0c0, lore: 'Two metals that should not stay together, and do.',
    main: [pct('potencyMul', 0.12), pct('spellMul', 0.06)], toll: [add('maxMana', -10)], virtue: { converge: 0.25 }, virtueText: 'A cast of another element than your last one deals 25% more; of the same element, 10% less.' },
];

export const GEAR_BY_ID: ReadonlyMap<string, GearDef> = new Map(GEAR.map((g) => [g.id, g]));
export function getGear(id: string): GearDef {
  const g = GEAR_BY_ID.get(id);
  if (!g) throw new Error(`Unknown gear ${id}`);
  return g;
}

/** A property a piece may be rolled with. `min` to `max` at uncommon; rarer pieces roll the same range, scaled. */
export interface AffixDef {
  id: string;
  stat: StatModifier['stat'];
  op: 'add' | 'mul';
  min: number;
  max: number;
  slots: readonly GearSlot[];
}

const el = (e: ElementId): AffixDef => ({ id: `affix.${e}`, stat: `element.${e}`, op: 'add', min: 0.06, max: 0.12, slots: ['weapon', 'ring'] });

export const AFFIXES: readonly AffixDef[] = [
  { id: 'affix.health', stat: 'maxHp', op: 'add', min: 6, max: 12, slots: ['body', 'head', 'feet', 'neck'] },
  { id: 'affix.mana', stat: 'maxMana', op: 'add', min: 6, max: 14, slots: ['head', 'body', 'neck', 'ring'] },
  { id: 'affix.flow', stat: 'manaRegen', op: 'mul', min: 0.04, max: 0.08, slots: ['head', 'neck', 'weapon'] },
  { id: 'affix.might', stat: 'strikeMul', op: 'mul', min: 0.05, max: 0.1, slots: ['weapon', 'hands'] },
  { id: 'affix.weave', stat: 'spellMul', op: 'mul', min: 0.03, max: 0.06, slots: ['weapon', 'head', 'ring'] },
  { id: 'affix.edge', stat: 'critChance', op: 'add', min: 0.02, max: 0.04, slots: ['weapon', 'hands', 'ring'] },
  { id: 'affix.ruin', stat: 'critMul', op: 'add', min: 0.08, max: 0.16, slots: ['hands', 'ring'] },
  { id: 'affix.haste', stat: 'strikeSpeed', op: 'mul', min: 0.03, max: 0.06, slots: ['hands', 'weapon'] },
  { id: 'affix.stride', stat: 'moveSpeed', op: 'mul', min: 0.02, max: 0.04, slots: ['feet'] },
  { id: 'affix.guard', stat: 'defense', op: 'add', min: 3, max: 7, slots: ['body', 'feet', 'hands', 'head'] },
  { id: 'affix.ward', stat: 'resist', op: 'add', min: 0.04, max: 0.08, slots: ['body', 'feet', 'neck'] },
  { id: 'affix.mend', stat: 'hpRegen', op: 'add', min: 0.15, max: 0.3, slots: ['neck', 'body'] },
  { id: 'affix.shuttle', stat: 'castDelayMul', op: 'mul', min: -0.05, max: -0.03, slots: ['hands', 'neck'] },
  { id: 'affix.potency', stat: 'potencyMul', op: 'mul', min: 0.05, max: 0.1, slots: ['ring', 'neck'] },
  { id: 'affix.purse', stat: 'goldMul', op: 'mul', min: 0.05, max: 0.1, slots: ['feet'] },
  ...(['fire', 'ice', 'lightning', 'poison', 'arcane', 'shadow', 'light', 'gravity', 'blood', 'nature'] as const).map(el),
];
export const AFFIX_BY_ID: ReadonlyMap<string, AffixDef> = new Map(AFFIXES.map((a) => [a.id, a]));

/** What a rarity is worth: how much of the main gift, how many rolled properties and how strong, and whether the rule is awake. */
export const RARITY_POWER: Readonly<Record<Rarity, { main: number; rolls: number; roll: number; virtue: boolean }>> = {
  common: { main: 1, rolls: 0, roll: 0, virtue: false },
  uncommon: { main: 1.2, rolls: 1, roll: 1, virtue: false },
  rare: { main: 1.4, rolls: 1, roll: 1.15, virtue: true },
  epic: { main: 1.6, rolls: 2, roll: 1.3, virtue: true },
  legendary: { main: 1, rolls: 2, roll: 1.3, virtue: true },
};

/** Most and least a final stat may be (docs/equipment/PROJETO.md §6). Without equipment nothing reaches them. */
export const STAT_LIMITS: Partial<Record<StatKey, { min?: number; max?: number }>> = {
  critChance: { max: 0.75 },
  strikeSpeed: { min: 0.6, max: 1.6 },
  castDelayMul: { min: 0.4 },
  rechargeMul: { min: 0.4 },
  manaCostMul: { min: 0.55 },
  lifesteal: { max: 0.15 },
  defense: { min: -40, max: 100 },
  resist: { max: 0.5 },
  hpRegen: { min: 0, max: 3 },
  manaRegen: { max: 140 },
};
/** Everything that lowers the damage the hero takes, together, never goes past this. */
export const LEAST_TAKEN = 0.35;
/** Defense that halves a blow. */
export const DEFENSE_HALF = 100;

// ---------------------------------------------------------------- where it comes from
export type GearSource = 'chest' | 'hiddenChest' | 'elite' | 'boss' | 'shop';

export const GEAR_LOOT: Readonly<Record<GearSource, { chance: number; count: number; weights: Readonly<Record<Rarity, number>>; /** Weight moved per floor of depth from common to the rarer ones. */ deeper: number }>> = {
  chest: { chance: 0.35, count: 1, weights: { common: 50, uncommon: 34, rare: 14, epic: 2, legendary: 0 }, deeper: 6 },
  hiddenChest: { chance: 1, count: 1, weights: { common: 0, uncommon: 0, rare: 78, epic: 20, legendary: 2 }, deeper: 4 },
  elite: { chance: 0.45, count: 1, weights: { common: 0, uncommon: 72, rare: 24, epic: 4, legendary: 0 }, deeper: 6 },
  boss: { chance: 1, count: 2, weights: { common: 0, uncommon: 0, rare: 70, epic: 25, legendary: 5 }, deeper: 5 },
  shop: { chance: 1, count: 1, weights: { common: 34, uncommon: 40, rare: 21, epic: 5, legendary: 0 }, deeper: 5 },
};
/** What a weapon weighs against a piece of any other slot when a slot is drawn. */
export const WEAPON_WEIGHT = 2;

export const GEAR_ECONOMY = {
  price: { common: 45, uncommon: 75, rare: 120, epic: 190, legendary: 280 } as Readonly<Record<Rarity, number>>,
  /** Filings from taking a piece apart; each temper level gives half of what it cost back. */
  scrap: { common: 2, uncommon: 4, rare: 9, epic: 18, legendary: 36 } as Readonly<Record<Rarity, number>>,
  /** Filings for the next temper level, times the rarity's scrap. */
  temper: [2, 3, 5] as readonly number[],
  temperStep: 0.1,
  /** Filings to roll one property again: the rarity's scrap times this. */
  reweave: 1.5,
  /** Pieces the arsenal holds. */
  room: 60,
} as const;
