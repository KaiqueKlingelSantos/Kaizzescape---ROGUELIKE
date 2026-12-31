import type { EliteTraitId } from '../data/eliteTraits';
import type { Toll } from './bellAttacks';
import type { SynergyEffects } from '../data/synergies';
import type { ElementId, ReactionId, StatusId } from '../data/elements';
import { STATUS_IDS } from '../data/elements';
import type { AttackDef, AttackKind, EnemyDef } from '../data/enemies';
import type { PropKindId, PropRewardType } from '../data/props';
import type { DeliveryKind, Rarity, VisualShape } from '../data/sigils';
import type { RewardType } from '../world/dungeon';
import type { GearSlot, WeaponClass } from '../data/gear';
import type { BlowShape } from '../data/movesets';
import type { Strength } from './swing';
import type { DeedEventKind } from './deeds';
import type { GearEventKind } from './gear';
import type { GearItem } from './gearItems';

export const TEAM_PLAYER = 0;
export const TEAM_ENEMY = 1;

/** Fixed-size status storage indexed by STATUS_INDEX (no allocation on apply). */
export class StatusSet {
  readonly time = new Float32Array(STATUS_IDS.length);
  readonly stacks = new Uint8Array(STATUS_IDS.length);
  readonly power = new Float32Array(STATUS_IDS.length);
  dotTimer = 0;
  clear(): void {
    this.time.fill(0);
    this.stacks.fill(0);
    this.power.fill(0);
  }
}

/**
 * `dormant`: inert and immune (a snuffed Wax Twin waiting to relight). `dash` and `hesitate`: Your Echo's dash
 * (immune) and the still moment after it (core exposed); bossRules owns both.
 */
export type AIStateId = 'spawning' | 'chase' | 'windup' | 'active' | 'recover' | 'stagger' | 'transition' | 'dormant' | 'latched' | 'dash' | 'hesitate' | 'dead';

export interface AIState {
  state: AIStateId;
  timer: number;
  brainTimer: number;
  attack: AttackDef | null;
  cooldowns: Map<string, number>;
  aimX: number;
  aimY: number;
  dirX: number;
  dirY: number;
  strafeSign: number;
  strafeTimer: number;
  hitDone: boolean;
  /** Id of the last attack begun (bosses avoid repeating it), and the way the current sweep turns (1 or -1). */
  last: string;
  sweep: 1 | -1;
  tokenHeld: boolean;
  telegraphId: number;
  repeatsLeft: number;
  emitTimer: number;
  emitAngle: number;
  /** When set, locomotion walks to (anchorX, anchorY) and holds there instead of keeping a range band. */
  anchored: boolean;
  anchorX: number;
  anchorY: number;
  /** `charge`: distance to the first wall along the charge, fixed when the windup starts. */
  reach: number;
  /** World time since which a wall hides the player from it (-1 while it sees them), and whether it now walks around that wall. */
  hiddenSince: number;
  walled: boolean;
  /** Its stand around the hero (sim/tactics.ts): whether it has one, the angle and how far away (m). */
  orbit: boolean;
  orbitAngle: number;
  orbitRadius: number;
  /** World times: since when it waits for its opening (-1: it does not), until when it was called to answer, and until when it holds. */
  waitSince: number;
  calledUntil: number;
  holdUntil: number;
  /** The blow in hand answers a mate's. */
  answering: boolean;
  /** Seconds of shadow left (Duskstalker), and whether it already went into the shadow since its last blow. */
  veil: number;
  veiled: boolean;
  /** Chained attacks: links left after the current one. */
  chainLeft: number;
  /** Extra telegraphs of the current attack, with the ids right after `telegraphId` (a prism beam's segments). */
  extraTelegraphs: number;
}

/** Boss and special-enemy rule state (sim/bossRules.ts), created on demand. */
/** A wall of Tallow's wax: a line from (x, y) along `angle`, the tiles it covers, and when it melts by itself (world time). */
export interface WaxWall { x: number; y: number; angle: number; length: number; tiles: number[]; until: number; lit: boolean }

export interface RuleState {
  /** Morvane: recent impacts (ring wave origins and ground strikes) for the echo replay. */
  marks: Array<{ kind: 'strike' | 'ring'; x: number; y: number; radius: number }>;
  /** Morvane: the phrase being tolled and where the hush opens (rad). */
  /** Lady Hemora: a hit on her guard waits for its answer, the blow in hand is that answer, and blows left of the nine watches. */
  parried: boolean;
  counter: boolean;
  watch: number;
  phrase: Toll[];
  hush: number;
  /** Echo Thief: Echoes held, and the time left before it escapes with them. */
  held: number;
  escapeTimer: number;
  /** Wax Twins: world time the twin was snuffed (-1 when lit), puddle timer, set once both are out. */
  snuffedAt: number;
  puddleTimer: number;
  extinguished: boolean;
  /** Tallow: her walls still standing. Ember: until when (world time) she answers the corridor with her jet. */
  walls: WaxWall[];
  cueUntil: number;
  /** Bloodletter Gargoyle: time left on the latch, the drain tick timer, and the HP it may lose before letting go. */
  latchTimer: number;
  drainTimer: number;
  latchHp: number;
  /** Lady Hemora: Ice charges on her cape, when the last one landed, and when her guard may break again. */
  coag: number;
  coagAt: number;
  breakReadyAt: number;
  /** Wandering Glyph: the element it has adopted (null until spawned rules set its starting element). */
  adopted: ElementId | null;
  /** Prismatic Sentinel: the traced beam path (x0, y0, x1, y1 per segment) and its segment count. */
  path: number[];
  pathCount: number;
  /** The Archivist: reads started (rotation), damage taken during the current read and that read's telegraph id. */
  readIndex: number;
  readDamage: number;
  readId: number;
  /** School (index among its grimoire attacks) of the current or last read. */
  school: number;
  /** The Archivist: the player delivery copied in phase 2+ (null before), and its walking shelves in phase 3. */
  mimic: DeliveryKind | null;
  shelves: Shelf[];
  /** The Archivist: pages torn out of this chapter (bit per school), the footnote's warning (0: none), the stroke and the page being turned. */
  torn: number;
  noteId: number;
  line: { x: number; y: number; angle: number; length: number };
  page: PageTurn | null;
  /** The Unraveler: open cuts, the ones being pulled shut, the patch in hand, and where a passage comes out, with the windup time left when it does (negative once it has). */
  seams: Seam[];
  sewn: Seam[];
  patch: Patch | null;
  exit: { x: number; y: number; at: number };
  /** Unthreaded Weaver: the weaver whose thread holds this ally (0 when unlinked) and the time left on the link. */
  linkOwner: number;
  linkTimer: number;
  /** Unthreaded Weaver: time to its next link pulse. */
  linkPulse: number;
  /** Unthreaded Weaver: the ally being drawn in (0: none), for how much longer, and the world time of the next pull. */
  tugId: number;
  tugLeft: number;
  tugAt: number;
  /** Bibliophage: how full its belly is (0 to 1). Standard-Bearer: world time its planted banner ends. Shown summons: where they come up (x, y each). */
  belly: number;
  bannerUntil: number;
  places: number[];
  /** Light Devourer: projectiles swallowed since its last volley. */
  charges: number;
  /** Your Echo: its repertoires, rotation and dash (null for every other actor, and until its first tick). */
  echo: EchoState | null;
  /** Lantern Stag: damage taken during the current Mend's windup and that windup's telegraph id (0: none). */
  mendDamage: number;
  mendId: number;
  /** Thornveil: the orientation of its next Rootwall (0 north–south, 1 east–west). */
  wallAxis: number;
  /** Thornveil: the planned Rootwall's tiles (map indices, gap left out) and the world time the standing wall withers. */
  wallTiles: number[];
  wallEnd: number;
  /** Thornveil: wall tiles that rose, and tiles still waiting for an actor to step off them. */
  wallRaised: number[];
  wallPending: number[];
  /** Thornveil uprooted: where its last root patch formed (trailSet false until the first one is placed). */
  trailX: number;
  trailY: number;
  trailSet: boolean;
}

/** A root patch of Thornveil's phase-3 trail: hurts and slows the player like the biome hazard while `life` > 0. */
export interface RootPatch {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
}

/** What a common enemy left on the floor (sim/leavings.ts): one slot of a fixed pool, free when `life` ≤ 0. `span`: the life it began with; `beat`: time to a spore's next pulse. */
export type LeavingKind = 'spore' | 'wet' | 'banner';
export interface Leaving { id: number; kind: LeavingKind; x: number; y: number; radius: number; life: number; span: number; ownerId: number; beat: number; damage: number }

/** One entry of Your Echo's repertoire: a delivery it copies and the element it carries (null: raw). */
export interface EchoEntry {
  kind: DeliveryKind;
  element: ElementId | null;
}

/** A place the player threw or struck from. */
export interface EchoSpot { x: number; y: number; at: number; element: ElementId | null }
/** A shade of the player at such a place: it throws at `fireAt` (world time), and shows where from `id` on (0: not yet). */
export interface EchoHand { x: number; y: number; element: ElementId | null; fireAt: number; angle: number; id: number; up: boolean }
/** The way the player came: points (x, y) in order, metres walked at each, where the Echo was, and how far it has run (-1: not there yet). */
export interface EchoSteps { path: number[]; at: number[]; fromX: number; fromY: number; run: number }

/** Your Echo's rule state (bossRules.ts): repertoires from two Looms, the rotation and the dash. */
export interface EchoState {
  /** The player's Loom when the fight started, the previous run's Loom, and both interleaved (phase 3). */
  current: EchoEntry[];
  previous: EchoEntry[];
  both: EchoEntry[];
  /** Next entry of the phase's repertoire to cast. */
  index: number;
  /** Element of the cast in progress (its strikes, glyphs and bolts carry it). */
  element: ElementId | null;
  /** Casts since the last dash, and the world time the next dash after a cast is allowed. */
  castsSinceDash: number;
  dashReadyAt: number;
  /** The dash in progress: direction and speed (ai.timer holds its time left). */
  dashDirX: number;
  dashDirY: number;
  dashSpeed: number;
  /** Phase 3: the last player dash seen (PlayerState.dashSerial), a copied dash waiting (-1: none) and its direction. */
  seenDash: number;
  mirrorAt: number;
  mirrorDirX: number;
  mirrorDirY: number;
  lastMirrorAt: number;
  /** What it has seen of the player (sim/habits.ts): the way walked (x, y; a ring of samples), the places thrown from, the distance kept. */
  trail: Float32Array;
  trailHead: number;
  trailCount: number;
  spots: EchoSpot[];
  seenAct: number;
  keep: number;
  /** How the player has been going lately (m/s), and how fast that has been turning (rad/s). */
  goX: number;
  goY: number;
  turn: number;
  /** The steps being repeated, and the hands raised. */
  steps: EchoSteps | null;
  /** Coming in with the weapon: where it will strike from (null: it is there). */
  lunge: { x: number; y: number } | null;
  hands: EchoHand[];
}

/** A time bubble (Broken Hourglass): slows the player and the player's projectiles inside it. */
export interface TimeBubble {
  id: number;
  /** The warning of its falling sand (0: not yet). */
  sandId: number;
  ownerId: number;
  x: number;
  y: number;
  radius: number;
  life: number;
}

/** A cut the Unraveler left open: its line, when it closes (world time) and its chasm tiles. */
export interface Seam { x: number; y: number; angle: number; length: number; until: number; tiles: number[] }
/** Ground being cut out: its middle tile, the side or corner left sewn on (-1, 0 or 1 each way), the warning of its fall (0: outline not cut yet) and the outline. */
export interface Patch { x: number; y: number; gateX: number; gateY: number; id: number; outline: number[] }

/** The Unraveler's sever: the slot marked during the telegraph (-1 none) and the slot cut with its time left. */
export interface SeverState {
  ownerId: number;
  mark: number;
  slot: number;
  timer: number;
}

/**
 * The Hollow Sovereign's arena (Prison Heart): the throne that lowers in phase 2 (ownerId is the Crown's actor id,
 * 0 before) and its reel, and the phase-3 hand that closes the arena ring by ring.
 */
export interface HeartState {
  ownerId: number;
  x: number;
  y: number;
  /** Seconds left on the current reel (0: not reeling). */
  reel: number;
  /** Rings closed so far, time to the next close (-1: not closing) and the thread wall tiles raised. */
  closes: number;
  closeTimer: number;
  walls: number[];
  /**
   * Rings that have risen (the open arena starts this many tiles in from its edge). The flying Crown is kept
   * inside it, so it can never hover over a thread wall where the walls would block every spell aimed at it.
   */
  inset: number;
  /** The word being carried out and its place (`within`: the part of the room it reaches), the last one said, and the one to say next (staging). */
  order: { word: OrderWord; x: number; y: number; radius: number; within: readonly [number, number, number, number] } | null;
  lastWord: OrderWord | null;
  nextWord: OrderWord | null;
  /** Where the hand is coming down. */
  hand: { x: number; y: number; angle: number } | null;
  /** Seconds the player is still inside the robe, and presses of Dash since it closed. */
  worn: number;
  tugs: number;
  /** Spells the reel has swallowed, threads it owes, when they come loose and their warning. */
  eaten: number;
  owed: number;
  backTimer: number;
  backId: number;
}

/** What the Hollow Sovereign can say. */
export type OrderWord = 'stay' | 'come' | 'go';

/** The page as wide as the room that the Archivist turns over it, and back (sim/library.ts). */
export interface PageTurn {
  /** The axis it moves along, which way, and where it stands now. */
  axis: 'x' | 'y';
  dir: number;
  pos: number;
  /** The room along that axis (from `start`, `length` m) and across it (from `across`, `breadth` m). */
  start: number;
  length: number;
  across: number;
  breadth: number;
  /** Middles of its holes across the room. */
  gaps: number[];
  /** 0 going, 1 coming back; seconds left before it moves, and of how many. */
  pass: number;
  warn: number;
  warning: number;
  hit: boolean;
  telegraphs: number[];
}

/** One of the Archivist's walking shelves: a line of wall tiles that steps sideways between two offsets. */
export interface Shelf {
  /** Axis the shelf moves along ('y': a horizontal line moving north–south; 'x': a vertical line moving east–west). */
  axis: 'x' | 'y';
  /** Side of the arena center it walks on (-1 or 1). */
  side: number;
  /** Current offset from the center (tiles) and direction of the next step (1 outward, -1 inward). */
  offset: number;
  dir: number;
  /** Wall tiles it holds now (map indices). */
  tiles: number[];
  /** Offset of the step being warned, and the id of its warning telegraph. */
  next: number;
  telegraphId: number;
}

/** A lightning glyph drawn on the floor by an enemy (sim/arena.ts): arms, waits, fuses when the player steps in. */
export interface GlyphTrap {
  id: number;
  ownerId: number;
  x: number;
  y: number;
  /** Time left before it is armed, and before it fades. */
  arm: number;
  life: number;
  /** Fuse time left once the player stepped in (-1 while untouched). */
  fuse: number;
  trigger: number;
  blast: number;
  packet: DamagePacket;
  telegraphId: number;
}

/** Expanding ring of a bell toll: hits the player once where the band overlaps them, except inside a gap. */
export interface RingWave {
  id: number;
  x: number;
  y: number;
  radius: number;
  speed: number;
  width: number;
  maxRadius: number;
  /** Gap centers (rad) and half-width (rad). */
  gapAngles: number[];
  gapHalf: number;
  stun: number;
  packet: DamagePacket;
  hit: boolean;
  color: number;
  /** Morvane's tolls: how the wave looks and sounds (a Carillon's have none). */
  voice?: WaveVoice;
}

export type WaveVoice = 'low' | 'high' | 'hush';

export interface Actor {
  id: number;
  team: number;
  def: EnemyDef | null;
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** External velocity (knockback, pulls); decays every tick. */
  kx: number;
  ky: number;
  radius: number;
  height: number;
  facing: number;
  hp: number;
  maxHp: number;
  poise: number;
  maxPoise: number;
  armor: number;
  status: StatusSet;
  flash: number;
  invuln: number;
  reactionCd: number;
  elite: boolean;
  damageMul: number;
  speedMul: number;
  roomIndex: number;
  summonerId: number;
  summonCount: number;
  ai: AIState | null;
  /** Boss-only: current phase (1-based) and weak-point window. */
  phase: number;
  coreExposed: number;
  /** Rule state of bosses and special enemies (null for ordinary enemies and the player). */
  rule: RuleState | null;
  /** Spawned by a death split: never splits again. */
  splitChild: boolean;
  /** Seconds left on a Standard-Bearer's rally (refreshed every tick while in its aura). */
  rally: number;
  /** An elite's trait (data/eliteTraits.ts) and its state: knot blows left or the share of health of the next step, a timer, a place. */
  trait: EliteTraitId | null;
  traitN: number;
  traitT: number;
  traitX: number;
  traitY: number;
}

export interface DamagePacket {
  amount: number;
  elements: readonly ElementId[];
  potency: number;
  critChance: number;
  critMul: number;
  sourceTeam: number;
  sourceX: number;
  sourceY: number;
  knockback: number;
  lifesteal: number;
  chillBonus: number;
  root: boolean;
  flags: number;
  /** Share of the damage that wears down balance (1 when left out). */
  poise?: number;
  /** Synergies of the cast this damage comes from (null for everything else, so a synergy cannot set off another). */
  weave: Readonly<Required<SynergyEffects>> | null;
  /** What kind of thing deals it (left out: a creature), whose definition it is and which of its attacks; only `World.wound` reads them. */
  cause?: WoundCause;
  by?: string;
  attack?: string;
}

/** `enemy` one of a creature's attacks · `status` a burn, poison or bleeding it left · `hazard` the ground of the world · `object` something that burst. */
export type WoundCause = 'enemy' | 'status' | 'hazard' | 'object';

/** What hurt the hero last: `by` is the id of the creature, world or object (null when nobody can be named). */
export interface Wound {
  cause: WoundCause | null;
  by: string | null;
  attack: string | null;
  element: ElementId | null;
}

/** A burning line on the ground: a lance's path (Ashen Mirror) or a dash's (`trail`, the Ember Heart). */
export interface EmberLine extends BeamSegment {
  trail: boolean;
  life: number;
  maxLife: number;
  packet: DamagePacket;
}

export const DMG_NO_REACT = 1;
export const DMG_NO_STATUS = 2;
export const DMG_DOT = 4;
export const DMG_REACTION = 8;
export const DMG_NO_CRIT = 16;
export const DMG_GUARANTEED_CRIT = 32;
export const DMG_SHOCK_ARC = 64;
/** Damage shared through Brann's chain-links (never shared again). */
export const DMG_LINKED = 128;
/** A summoned ally's shot. */
export const DMG_SUMMON = 256;

export interface Projectile {
  active: boolean;
  id: number;
  team: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  radius: number;
  life: number;
  maxLife: number;
  pierce: number;
  bounces: number;
  homing: number;
  homingTarget: number;
  homingTimer: number;
  splits: number;
  generation: number;
  detonate: boolean;
  shape: VisualShape;
  color: number;
  /**
   * Enemy projectile drawn with `color` as its rim instead of the hostile magenta (Your Echo's copies, recolored by the
   * copied element); its core stays dark, so it still reads as a threat. Player projectiles ignore it.
   */
  tint: boolean;
  /** Definition id of the enemy that fired it, empty for the player's: its silhouette and its sound. */
  by: string;
  /** Fired by a boss: no synergy of the player removes it. */
  boss: boolean;
  pullRadius: number;
  bounceBurst: number;
  areaMul: number;
  /** Boomerang path: flies out for half its life, then homes back to the player. */
  boomerang: boolean;
  returning: boolean;
  /** Sideways weave amplitude (m) and its phase. */
  wave: number;
  wavePhase: number;
  /** Turns this fast as it flies (rad/s; a crescent's arc). */
  turn: number;
  packet: DamagePacket;
  hitIds: number[];
  /** Let go by the hero's weapon (sim/swing.ts): its hits follow the rules of a strike, not of a spell. */
  strike: Strength | null;
}

export interface AreaZone {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  tick: number;
  tickTimer: number;
  growth: number;
  homing: number;
  detonate: boolean;
  color: number;
  elements: readonly ElementId[];
  packet: DamagePacket;
  team: number;
  hazard: boolean;
  /** Pull toward the center (m/s) for enemies of `team` inside the zone (Gravity Well). */
  pull?: number;
}

export interface Trap {
  id: number;
  x: number;
  y: number;
  armTime: number;
  life: number;
  triggerRadius: number;
  blastRadius: number;
  homing: number;
  splits: number;
  color: number;
  packet: DamagePacket;
  rootOnBlast: boolean;
}

/** A rune on its way down (Meteor Rune): where it lands and what it does there. */
export interface Fall {
  id: number;
  x: number;
  y: number;
  /** Seconds left, of `time`. */
  timer: number;
  time: number;
  radius: number;
  heart: number;
  heartMul: number;
  root: boolean;
  splits: number;
  detonate: boolean;
  areaMul: number;
  color: number;
  packet: DamagePacket;
}

export interface Orbital {
  id: number;
  ownerId: number;
  angle: number;
  angularSpeed: number;
  orbitRadius: number;
  radius: number;
  life: number;
  rehit: number;
  lastHit: Map<number, number>;
  homing: number;
  splits: number;
  detonate: boolean;
  /** Widens what it leaves behind (Expansion). */
  areaMul: number;
  /** It waits, and leaps once at a foe this near (m); 0 for one that cuts what it touches. */
  leap: number;
  color: number;
  shape: VisualShape;
  packet: DamagePacket;
  x: number;
  y: number;
}

export interface Summon {
  id: number;
  index: number;
  x: number;
  y: number;
  life: number;
  fireTimer: number;
  interval: number;
  color: number;
  packet: DamagePacket;
  pierce: number;
  bounces: number;
  homing: number;
  detonate: boolean;
  /** Widens what it leaves behind (Expansion). */
  areaMul: number;
  /** Shoots at the foe nearest to the weaver's aim (Silent Command), and the last one it was told to. */
  obeyAim: boolean;
  commandedId: number;
  /** Stays where it was placed instead of circling the player (totems). */
  anchored?: boolean;
  /** Projectiles per shot, fanned out (default 1). */
  volley?: number;
}

export interface GroundStrike {
  id: number;
  x: number;
  y: number;
  radius: number;
  timer: number;
  damage: number;
  team: number;
  element: ElementId | null;
  telegraphId: number;
  /** Definition id of the enemy that called it (its look and sound). */
  by?: string;
  /** The attack it belongs to, and whose it is when that is not `by` (a wax wall lit by the other sister). */
  attack?: string;
  owner?: string;
  /** A straight strip instead of a circle: it runs `radius` m from (x, y) along `angle`, `width` m across. */
  angle?: number;
  width?: number;
  /** Strikes of one blow: together they hit the player at most once. */
  group?: number;
  /** Damage flags of the hit (DMG_NO_STATUS: Your Echo's copied element deals its damage type only). */
  flags?: number;
}

/** `feature`: an event or a root gate (sim/explore.ts); `itemId` is its id in data/events.ts. */
/** `trace`: something left along the way (sim/traces.ts); `itemId` is its id in data/traces.ts. */
/** `station`: a Weavers' Hearth station (spec H3); `itemId` is its `HearthStationDef` id, and it is never used up. */
export type InteractableKind = 'sigilChoice' | 'relicChoice' | 'chest' | 'shopSigil' | 'shopRelic' | 'shopHeal' | 'shrine' | 'exitPortal' | 'fusionLoom' | 'pathKnot' | 'station' | 'feature' | 'mechanism' | 'trace' | 'gearDrop' | 'shopGear';

export interface Interactable {
  id: number;
  kind: InteractableKind;
  x: number;
  y: number;
  room: number;
  used: boolean;
  price: number;
  /** Sigil or relic id for shop items; the station id for Hearth stations. */
  itemId: string | null;
  /** Offered ids for choice interactables (sigil/relic choice, shrine after payment). */
  choices: string[];
  /** Shrine: the HP offering has been made. */
  paid: boolean;
  /** Weapons or equipment offered: one may be taken. */
  gear?: GearItem[];
  /** Event: the option the hero took. */
  answer?: string;
}

export type TraitEventKind =
  | 'threadDrop' | 'threadPull' | 'threadRecharge'
  | 'chainBind' | 'chainShare'
  | 'bloodPrice' | 'bloodHeal'
  | 'starAligned' | 'starsSpent'
  | 'gravityTurn'
  | 'hybridWeave' | 'fusionReady';

/** `mana` and `boon` only drop from destructible objects (sim/props.ts). */
export type PickupKind = 'gold' | 'heal' | 'mana' | 'boon';

export interface Pickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  amount: number;
  /** Boon id of a `boon` pickup. */
  boon: string | null;
  /** Seconds since it was dropped, and seconds it has been coming to the hero (0: at rest). */
  age: number;
  pull: number;
}

export interface TelegraphShape {
  id: number;
  kind: 'circle' | 'cone' | 'line' | 'ring' | 'beyond';
  x: number;
  y: number;
  radius: number;
  angle: number;
  arcDeg: number;
  width: number;
  duration: number;
  /** For attached telegraphs (follows the actor). */
  actorId: number;
  /** A support telegraph (the Lantern Stag's Mend ring): drawn in the caster's accent, never in the threat colors. */
  support?: boolean;
  /** A cone swept by a beam or a vine: it starts at the edge −sweep × arc/2 and turns this way (1 or -1). */
  sweep?: 1 | -1;
  /** Walls stop this attack: the shape is drawn only where it can reach. */
  sheltered?: boolean;
  /** A ring broken where the first wave will open (rad), and each opening's half-width. */
  gaps?: number[];
  gapHalf?: number;
  /** Covers much of the room: its outline is as strong as ever, its inside kept dim so that what stands in it is still seen. */
  wide?: boolean;
  /** Not a blow to step out of but one to hold: Lady Hemora's guard. */
  hold?: boolean;
  /** Already falling: drawn full for its whole duration. */
  falling?: boolean;
  /** `beyond`: everything outside the circle, up to the edges of this room (x0, y0, x1, y1). */
  within?: readonly [number, number, number, number];
}

export interface BeamSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Events consumed by presentation (VFX, audio, UI). Simulation never depends on listeners. */
export interface SimEvents {
  cast: { x: number; y: number; dirX: number; dirY: number; kinds: DeliveryKind[]; elements: ElementId[]; mana: number };
  /**
   * `resist` is the element resist multiplier applied (1 neutral, < 1 resisted, > 1 weak); `element2` is the
   * other element of a fused packet; `srcX/srcY` is the packet's source (impact placement, art bible §8.1).
   */
  hit: { x: number; y: number; amount: number; crit: boolean; element: ElementId | null; element2: ElementId | null; resist: number; srcX: number; srcY: number; targetId: number; toPlayer: boolean; dot: boolean };
  heal: { x: number; y: number; amount: number };
  immune: { x: number; y: number; targetId: number };
  kill: { x: number; y: number; enemyId: string; elite: boolean; boss: boolean; actorId: number; color: number };
  /** `by`: the enemy (definition id) whose blow this is; absent for the player's magic and for objects. `element2`: as in `hit`. */
  explosion: { x: number; y: number; radius: number; color: number; element: ElementId | null; element2?: ElementId | null; enemy: boolean; by?: string };
  /** One per foe that set the reaction off; `lead` marks the first of those that share one burst. */
  reaction: { x: number; y: number; id: ReactionId; name: string; color: number; radius: number; lead: boolean };
  /** `gain` dims a fan of beams that share one origin, whose light adds up (1 when absent). */
  /** A synergy did something, from (x, y) to (toX, toY); `value` is the mana, radius or seconds it was worth. */
  synergy: { id: string; x: number; y: number; toX: number; toY: number; value: number };
  beam: { segments: BeamSegment[]; elements: readonly ElementId[]; width: number; gain?: number };
  /** A lash drew the foes at `from` toward (x, y). */
  gathered: { x: number; y: number; from: ReadonlyArray<{ x: number; y: number }>; elements: readonly ElementId[] };
  /** A blast of the hero's is on its way down and lands in `time` s. */
  blastFalls: { x: number; y: number; heart: number; time: number; element: ElementId | null; color: number };
  /** A waiting spark went for a foe. */
  sparkLeap: { x: number; y: number; element: ElementId | null };
  chainArc: { points: Array<{ x: number; y: number }>; elements: readonly ElementId[] };
  status: { targetId: number; status: StatusId };
  playerHurt: { amount: number; hp: number };
  playerDash: { x: number; y: number; dirX: number; dirY: number };
  /**
   * Your Echo: `repertoire` (fight start or a new phase), `cast` (a copy starts), `dash` (its own dash after a cast),
   * `mirror` (phase 3: a copy of the player's dash), `hesitate` (the still moment after a dash).
   */
  echo: { actorId: number; kind: 'repertoire' | 'cast' | 'dash' | 'mirror' | 'hesitate'; x: number; y: number; dirX: number; dirY: number; phase: number; delivery: DeliveryKind | null; element: ElementId | null };
  /** Your Echo repeats the player's steps: it leaves (`gone`), stands where they began (`rise`), has run them (`end`) or was stopped (`stopped`). `path`: x, y of each corner. */
  steps: { actorId: number; state: 'gone' | 'rise' | 'end' | 'stopped'; x: number; y: number; path: readonly number[]; seconds: number };
  /** A shade of the player: raised where they threw from, showing where it will throw (`aims`), throwing, come apart, or gone with the Echo's balance. */
  hands: { actorId: number; state: 'raised' | 'aims' | 'shot' | 'broken' | 'gone'; index: number; x: number; y: number; angle: number; element: ElementId | null; seconds: number };
  /** Your Echo strikes with the player's weapon: what it covers. */
  echoBlow: { actorId: number; weapon: WeaponClass | null; shape: BlowShape; x: number; y: number; angle: number; reach: number; arcDeg: number; width: number };
  /** The Weave strike, with the shape it covered: an arc, or a line when `width` is above 0. `strong`: a readied blade. */
  playerStrike: { x: number; y: number; angle: number; hits: number; weapon: WeaponClass | null; reach: number; arcDeg: number; width: number; strong: boolean };
  /** A blow begins to deal damage: what it covers, and for how long (`active` s; 0: at once). */
  playerSwing: {
    x: number; y: number; angle: number; weapon: WeaponClass | null; shape: BlowShape; reach: number; arcDeg: number; width: number; ahead: number;
    side: -1 | 0 | 1; active: number; step: number; ender: boolean; heavy: boolean; power: number; strong: boolean; element: ElementId | null;
  };
  /** A foe was met by a blow, coming from `angle`. */
  strikeHit: { x: number; y: number; angle: number; weapon: WeaponClass | null; heavy: boolean; ender: boolean; element: ElementId | null; body: number };
  /** Something a weapon let go bursts, or (`written`) is laid down to burst. */
  blowBurst: { x: number; y: number; radius: number; weapon: WeaponClass | null; kind: 'read' | 'written' | 'circle' | 'orb' | 'wave'; element: ElementId | null };
  /** A strong hit broke what the hero was getting ready. */
  swingBroken: { x: number; y: number };
  /** A weapon or a piece lies on the floor, waiting to be looked at. */
  gearDropped: { x: number; y: number; rarity: Rarity };
  /** A piece was taken along (`worn`: and put on). */
  gearTaken: { item: GearItem; worn: boolean; x: number; y: number };
  /** What the hero wears has changed. */
  gearChanged: { slot: GearSlot };
  /** A weapon's or a piece's rule did something worth showing (sim/gear.ts). */
  gear: { kind: GearEventKind; x: number; y: number; value: number };
  /** A relic's deed was done at (x, y), towards (toX, toY) where it has a way; `value` is its radius, seconds or mana (sim/deeds.ts). */
  deed: { kind: DeedEventKind; x: number; y: number; value: number; toX: number; toY: number };
  playerDeath: { revived: boolean };
  telegraph: TelegraphShape;
  telegraphCancel: { id: number };
  spawnPortal: { x: number; y: number; duration: number; elite: boolean };
  /** An elite arrives with its trait; its knot was struck, undone (0) or tied again; it stepped to the place it had marked. */
  eliteMet: { actorId: number; trait: EliteTraitId };
  eliteKnot: { actorId: number; x: number; y: number; left: number };
  eliteStep: { actorId: number; x: number; y: number; toX: number; toY: number };
  enemyAttack: { actorId: number; kind: string; x: number; y: number };
  /** The warning is over and the attack lands: the numbers its hit test uses. `length` is how far it goes (reach, or the way of a lunge). */
  enemyStrike: { actorId: number; by: string; kind: AttackKind; x: number; y: number; angle: number; radius: number; arcDeg: number; length: number; duration: number };
  stagger: { actorId: number; x: number; y: number };
  roomEnter: { room: number; type: string };
  roomLocked: { room: number };
  roomCleared: { room: number; reward: RewardType };
  doorsChanged: { room: number };
  /** `boon` names the boon taken (null for the other kinds). */
  pickup: { kind: PickupKind; amount: number; x: number; y: number; boon: string | null };
  /** A destructible object took a hit and held, lit its fuse, or broke (`index` into `world.props`). */
  /** `felt`: the share of the blow it took, by element (1 when it neither resists nor fears it). */
  propHit: { index: number; x: number; y: number; srcX: number; srcY: number; felt: number };
  /** A hazard tile stopped hurting, is about to hurt again, or does (sim/ground.ts). */
  groundCalmed: { tile: number; x: number; y: number };
  groundWarns: { tile: number; x: number; y: number };
  groundReturns: { tile: number; x: number; y: number };
  /** Light passed near a wall that hides something. */
  secretGlimpsed: { x: number; y: number };
  propFuse: { index: number; x: number; y: number; duration: number };
  /** A bell-like object rang: its ring shoved everyone within `radius`. */
  propToll: { index: number; x: number; y: number; radius: number };
  propBreak: { index: number; kind: PropKindId; x: number; y: number; reward: PropRewardType };
  interactPrompt: { id: number | null };
  interact: { interactable: Interactable };
  noMana: { needed: number };
  loomRecharge: { duration: number };
  secretRevealed: { x: number; y: number; room: number };
  /** A secret wall was struck while its room was sealed: it stays shut, but it sounds hollow. */
  /**
   * The floor's mechanism: it answers now, a part took its place, a note was sung, the wrong part, something slipped or went
   * dark, it is solved, or the wall was opened without it.
   */
  mechanism: { act: 'wake' | 'part' | 'tune' | 'wrong' | 'fade' | 'solved' | 'rest'; part: number; step: number; x: number; y: number };
  /** The hero's health went to a shrine, which now answers. */
  offering: { x: number; y: number };
  /** A trace was read or an echo answered; `mark` as `data/traces.ts` keeps it. */
  traceFound: { id: string; mark: string; x: number; y: number };
  secretStruck: { x: number; y: number };
  bossIntro: { name: string; id: string };
  bossPhase: { phase: number };
  bossCore: { exposed: boolean };
  arenaChanged: { room: number };
  hitStop: { duration: number };
  shake: { trauma: number };
  victory: Record<string, never>;
  /** The exit portal of floor `floor` (0-based) was taken and another floor follows. */
  floorComplete: { floor: number };
  /** The player paid health for a cast (Blood Tithe). */
  hpPaid: { x: number; y: number; amount: number };
  /** `from: 'chest'`: it comes out of an opened chest. */
  loot: { kind: 'sigil' | 'relic' | 'gold' | 'heal' | 'catalyst' | 'echoes'; id: string | null; amount: number; x: number; y: number; from?: 'chest' };
  /** Something dropped has touched the floor. */
  /** Gold thrown on the floor. `tier`: 0 a few coins, 1 a handful, 2 a hoard. */
  goldSpill: { x: number; y: number; amount: number; tier: number };
  /** What an elite or a boss leaves behind. */
  spoils: { x: number; y: number; tier: 'elite' | 'boss'; color: number };
  pickupLand: { kind: PickupKind; amount: number; x: number; y: number };
  /** The hero touched a chest: its contents (`tier`: how rare) come out after `delay` s. */
  chestOpen: { id: number; x: number; y: number; tier: Rarity; secret: boolean; delay: number };
  /** A Fusion Loom turned two sigils into `result`. `free` when a catalyst paid for it. */
  fusion: { a: string; b: string; result: string; free: boolean; x: number; y: number };
  /** The key was pressed beside something that waits for the room to be won. */
  interactRefused: { kind: 'mechanism' | 'trace'; x: number; y: number };
  purchaseFailed: { id: number; reason: 'gold' | 'full' | 'owned' };
  /** A knot set a sigil on a path (data/sigilPaths.ts). */
  pathTaken: { path: string; sigil: string; x: number; y: number };
  /** An event's option was paid and applied. */
  eventResolved: { eventId: string; optionId: string };
  /** The roots on a fork's side room let go; `by` is the option chosen. */
  gateOpened: { room: number; by: string };
  fusionFailed: { id: number; reason: 'gold' | 'recipe' };
  /** A hero trait did something worth showing (`value` is a count or amount, per kind). */
  trait: { kind: TraitEventKind; x: number; y: number; value: number };
  /** Tiles (map indices) about to turn into hazards: rendered as a pulsing warning. */
  arenaWarning: { room: number; tiles: number[]; duration: number };
  /** A ring wave started (presentation reads the live wave from `world.waves`). */
  ringWave: { id: number; x: number; y: number; color: number; heavy: boolean; voice?: WaveVoice };
  /** Morvane's bell has landed `length` m away on its chain and comes back in `back` s. */
  /** Lady Hemora turned a hit aside and will answer it. */
  parried: { actorId: number; x: number; y: number; angle: number };
  /** The blood rain falls outside this circle for `seconds` more (0: it stopped); sent at each burn, `beat` s before the next. */
  bloodRain: { x: number; y: number; radius: number; seconds: number; beat: number };
  /** One of the nine watches begins: how many are left after it. */
  watch: { actorId: number; left: number };
  /** Ember's fire has reached a wall of wax: it bursts in `seconds`. */
  waxLit: { tiles: readonly number[]; seconds: number };
  bellThrow: { actorId: number; x: number; y: number; angle: number; length: number; back: number };
  /** Morvane holds the bell still for `seconds`, then lets the last toll go; `gap` (rad) is where its wave opens. */
  hush: { actorId: number; x: number; y: number; gap: number; state: 'still' | 'toll'; seconds: number };
  /** An enemy beam segment this tick (sweeping lantern light, fire jets, vine sweeps). */
  /** `tint`: draw the rim in `color` (Your Echo's copies) instead of the hostile magenta; the core stays dark. */
  enemyBeam: { x0: number; y0: number; x1: number; y1: number; color: number; width: number; by: string; tint?: boolean; /** Radians to each side of a sweeping beam that it also hits: it opens with the distance. */ spread?: number };
  /** Echo Thief: Echoes taken from the run, returned (doubled) on its death, or lost when it escapes. */
  echoStolen: { x: number; y: number; amount: number };
  echoReturned: { x: number; y: number; amount: number };
  thiefEscaped: { x: number; y: number; amount: number };
  /** A Wax Twin was put out (`relit` false) or lit again (`relit` true). */
  twinFlame: { actorId: number; x: number; y: number; relit: boolean };
  /** Temporary wax tiles rose or melted (map indices). */
  waxChanged: { tiles: number[]; raised: boolean };
  /** A front guard blocked a hit (Bolt Shieldbearer): spark at the shield. */
  guarded: { actorId: number; x: number; y: number; angle: number };
  /** A charge ended against a wall: the charger is stunned. */
  chargeImpact: { actorId: number; x: number; y: number };
  /** A gargoyle latched onto the player (attached) or let go; `drain` marks one drain tick. */
  latch: { actorId: number; x: number; y: number; attached: boolean; drain: number };
  /** Ice charges on Hemora's cape changed (0 after a guard break or when they fade). */
  coagulate: { actorId: number; charges: number; max: number };
  /** Hemora's guard broke: stagger and exposed core. */
  guardBreak: { actorId: number; x: number; y: number };
  /** Phase 3 maze rose (raised) or a shrink step was announced. */
  maze: { room: number; step: number };
  /** A Standard-Bearer's aura reached an ally that was not rallied a moment ago. */
  rally: { actorId: number; x: number; y: number };
  /** A Wandering Glyph adopted the element of the hit that struck it. */
  glyphAdopt: { actorId: number; x: number; y: number; element: ElementId };
  /** A prism beam fired along its traced path (x0, y0, x1, y1 per segment). */
  prismBeam: { actorId: number; path: number[]; count: number; color: number };
  /** A glyph trap changed state: drawn, armed, fused (player stepped in), struck, or faded. */
  glyph: { id: number; x: number; y: number; radius: number; state: 'drawn' | 'armed' | 'fused' | 'struck' | 'faded' };
  /**
   * The Archivist's grimoire: a read started (`read`, with its school index), filled (`fill`, 0–1), was
   * interrupted, or was cast.
   */
  grimoire: { actorId: number; x: number; y: number; state: 'read' | 'fill' | 'interrupted' | 'cast' | 'blank' | 'rewritten' | 'note' | 'noteCast'; school: number; fill: number };
  /** The Archivist's great page rises (its warning lasts `seconds`), or is gone. */
  pageTurn: { actorId: number; state: 'rise' | 'fall'; seconds: number };
  /** Phase 2: the Archivist copied the player's most-used delivery. */
  mimic: { actorId: number; delivery: DeliveryKind };
  /** Phase 3 shelves rose (`step` 0), stepped (`step` ≥ 1, warned) or fell (`step` -1). */
  shelves: { room: number; step: number };
  /** A summon attack called `count` minions of `enemyId` around its caster (presentation cue only). */
  summon: { actorId: number; enemyId: string; count: number; x: number; y: number };
  /** A Light Devourer swallowed a player projectile (`charges` after it), or spat its charges back (`released`). */
  swallow: { actorId: number; x: number; y: number; charges: number; released: boolean; color: number };
  /** An Unthreaded Weaver threaded an ally (`linked`) or the thread broke. */
  link: { ownerId: number; targetId: number; linked: boolean };
  /** Damage shared along a weaver's thread: `targetId` was hit, `count` allies took a share. */
  linkShare: { targetId: number; x: number; y: number; count: number };
  /** A time bubble formed or popped. */
  /** Something was left on the floor, or is gone. */
  leaving: { id: number; kind: LeavingKind; x: number; y: number; radius: number; laid: boolean };
  /** A Duskstalker goes into the shadow or comes out of it. */
  veil: { actorId: number; x: number; y: number; on: boolean };
  /** An Unthreaded Weaver starts to draw a hurt ally in by its thread. */
  tug: { ownerId: number; targetId: number; x: number; y: number };
  bubble: { id: number; x: number; y: number; radius: number; formed: boolean };
  /** Chasm tiles opened (`opened`) or closed (map indices). */
  rift: { tiles: number[]; opened: boolean };
  /** The Unraveler's cut landed along (x0, y0) → (x1, y1). */
  cut: { actorId: number; x0: number; y0: number; x1: number; y1: number };
  /** The Unraveler goes into a seam (`dive`; (x, y) is where it will come out) and comes out of it (`rise`). */
  seam: { actorId: number; state: 'dive' | 'rise'; x: number; y: number; fromX: number; fromY: number };
  /** Ground cut round the player (`cut`: it hangs `seconds` more), gone (`fall`: back in `seconds`) or sewn back unharmed. (x, y) is its middle tile. */
  patch: { actorId: number; state: 'cut' | 'fall' | 'cancel'; x: number; y: number; seconds: number };
  /**
   * The Unraveler's sever: the HUD mark moved (`mark`), the marked slot was cut (`cut`), the cut ended (`restore`) or
   * the telegraph was cancelled (`cancel`).
   */
  sever: { slot: number; state: 'mark' | 'cut' | 'restore' | 'cancel' };
  /** The Hollow Sovereign's Mantle fell open (`open`) or re-knit. */
  mantle: { actorId: number; x: number; y: number; open: boolean };
  /** The throne of threads lowered over (x, y) in phase 2, or rose away on the Sovereign's death. */
  throne: { x: number; y: number; lowered: boolean };
  /** The throne started reeling the player's projectiles in for `duration` s. */
  reel: { x: number; y: number; radius: number; duration: number };
  /** The throne absorbed a reeled player projectile at (x, y). */
  reelAbsorb: { x: number; y: number };
  /** After a reel: `count` threads will come loose of the throne in `seconds` s. */
  reelBack: { x: number; y: number; count: number; seconds: number };
  /** The Crown gave an order (`seconds` to obey), the room carried it out, or it was withdrawn. */
  order: { actorId: number; state: 'given' | 'carried' | 'withdrawn'; word: OrderWord; x: number; y: number; radius: number; within: readonly [number, number, number, number]; seconds: number };
  /** The robe closed on the player, a press of Dash pulled at it, and how they left: thrown out, by their own hand, or dropped. */
  wear: { actorId: number; state: 'caught' | 'tug' | 'out' | 'freed' | 'dropped'; x: number; y: number };
  /** The hand of cable comes down from (fromX, fromY), closes, or is withdrawn. */
  grasp: { actorId: number; state: 'comes' | 'closes' | 'withdrawn'; x: number; y: number; angle: number; fromX: number; fromY: number; seconds: number };
  /** Phase 3: the hand of threads warned ring `ring` (`landed` false) or closed it. */
  handClose: { ring: number; x: number; y: number; landed: boolean };
  /** An actor was moved inside the closing ring before its walls rose. */
  shoved: { actorId: number; x: number; y: number };
  /**
   * The Lantern Stag's Mend: the windup started (`start`), it healed `count` allies (`heal`), or damage or a stagger
   * interrupted it (`interrupted`). `radius` is the heal ring's.
   */
  mend: { actorId: number; x: number; y: number; state: 'start' | 'heal' | 'interrupted'; count: number; radius: number };
  /** An enemy was healed by `amount` (a Mend). */
  enemyHealed: { actorId: number; x: number; y: number; amount: number };
  /** Thornveil's Rootwall rose (`raised`, with the tiles that rose now) or withered. */
  rootwall: { actorId: number; tiles: number[]; raised: boolean };
  /** Thornveil tore its roots free (phase 3). */
  /** A straight blow landed: `length` m from (x, y) along `angle`, `width` m across. */
  lineStrike: { x: number; y: number; angle: number; length: number; width: number; by: string };
  /** Thornveil's last lantern: lights still burning (all of them as he plants himself). */
  lantern: { actorId: number; left: number };
  uproot: { actorId: number; x: number; y: number };
  /** A root patch of Thornveil's trail burst up (`raised`) or withered. */
  rootPatch: { id: number; x: number; y: number; radius: number; raised: boolean };
}
