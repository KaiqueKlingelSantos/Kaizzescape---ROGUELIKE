import type { ElementId, StatusId } from './elements';
import type { DeliveryKind } from './sigils';

/** `support`: heals or buffs allies from the back line (Lantern Stag); waves never lead with one. */
export type Archetype = 'melee' | 'ranged' | 'assassin' | 'tank' | 'summoner' | 'support' | 'flyer' | 'exploder' | 'boss';
/**
 * Attack timelines. `rootSlam` drops telegraphed ground strikes on the player's position; `vineSweep` and
 * `beamSweep` sweep a line across the telegraphed arc; `ringWave` launches expanding rings with safe gaps;
 * `wall` raises a line of temporary wax tiles; `echoReplay` re-strikes the boss's recorded impacts; `charge` runs in a
 * straight line up to the first wall (its whole path is telegraphed) and stuns the charger if it reaches the wall;
 * `prism` fires a beam that reflects off crystal obstacles (every segment telegraphed); `glyph` draws lightning glyph
 * traps across the player's position (sim/arena.ts); `implode` pulls the player in during its windup, then bursts;
 * `bubble` forms a time bubble at the player's position; `cut` slashes a straight line through the player that can
 * leave a chasm; `sever` cuts one Loom slot the player picks (the Unraveler); `mend` heals wounded allies around the
 * caster when its windup ends and can be interrupted (Lantern Stag, sim/enemyAI.ts); `rootwall` raises a line of roots
 * across the arena through its center with one gap (Thornveil, sim/bossRules.ts); `bough` fells a limb along a straight
 * strip; `rootHunt` sends a furrow of eruptions after the player and `lanterns` waves of root spokes (Thornveil, sim/rootAttacks.ts);
 * `bellThrow` flings the bell down a strip and drags it back, `resonance` strikes the room in alternating bands and `hush`
 * warns the whole floor but for one opening (Morvane, sim/bellAttacks.ts); `guard` waits and answers
 * whoever strikes it, `crescents` are shots that arc in from both sides, `bloodRain` falls outside a circle around her and
 * `watches` is a score of nine blows (Lady Hemora, sim/duel.ts); `ruled` strikes along ruled lines, `correction` crosses out the
 * way the player was running and `pageTurn` sweeps the room with a page that has holes (the Archivist, sim/library.ts); `seam`
 * comes out of an open cut beside the player, `patch` cuts out the ground they stand on and `stitch` pulls the open cuts shut
 * (the Unraveler, sim/seams.ts).
 */
export type AttackKind =
  | 'swipe' | 'lunge' | 'volley' | 'slam' | 'summon' | 'dive' | 'explode' | 'radial' | 'spiral' | 'rootSlam' | 'vineSweep'
  | 'beamSweep' | 'ringWave' | 'wall' | 'echoReplay' | 'charge' | 'prism' | 'glyph' | 'implode' | 'bubble' | 'cut' | 'sever'
  | 'reel' | 'mend' | 'rootwall' | 'bough' | 'rootHunt' | 'lanterns' | 'bellThrow' | 'resonance' | 'hush'
  | 'guard' | 'crescents' | 'bloodRain' | 'watches'
  | 'channel' | 'surge' | 'vigil'
  | 'ruled' | 'correction' | 'pageTurn'
  | 'seam' | 'patch' | 'stitch'
  | 'order' | 'fitting' | 'grasp'
  /** Your Echo: the weapon the player carries, the way the player came, the places the player threw from. */
  | 'weapon' | 'steps' | 'hands'
  /** The Standard-Bearer's banner goes into the floor. */
  | 'plant';
/** Attacks of a body at arm's length: a wall in between stops them, and none is begun through one (docs/specs/FAIR_COMBAT.md §2). */
export const SHELTERED_KINDS: ReadonlySet<AttackKind> = new Set<AttackKind>(['swipe', 'slam', 'implode', 'explode']);
/** Attacks that cross the room from their owner: begun outside the screen, they get a mark at its edge (FAIR_COMBAT.md §3). */
export const TRAVELLING_KINDS: ReadonlySet<AttackKind> = new Set<AttackKind>([
  'volley', 'lunge', 'dive', 'charge', 'beamSweep', 'vineSweep', 'prism', 'cut', 'radial', 'spiral', 'ringWave', 'bough', 'rootHunt', 'lanterns', 'bellThrow', 'resonance', 'hush', 'crescents', 'bloodRain', 'vigil', 'pageTurn', 'fitting', 'reel', 'steps', 'hands',
]);
export type TokenType = 'melee' | 'ranged' | 'none';
export type EnemyShape =
  | 'thornling' | 'sporecaster' | 'duskstalker' | 'barkhide' | 'shaman' | 'gloomwing' | 'bramblebomb' | 'warden' | 'lanternStag'
  | 'lamplighter' | 'carillon' | 'crawler' | 'crawlerHalf' | 'echoThief' | 'morvane' | 'waxTwin'
  | 'standardBearer' | 'shieldbearer' | 'executioner' | 'gargoyle' | 'bloodHound' | 'hemora'
  | 'wanderingGlyph' | 'prismSentinel' | 'bibliophage' | 'paperBird' | 'scribe' | 'archivist'
  | 'inverseShard' | 'lightDevourer' | 'unthreadedWeaver' | 'brokenHourglass' | 'unraveler'
  | 'sovereignCrown' | 'sovereignMantle'
  /** Your Echo: drawn from the player's own hero model (render/actorModels.ts), never from `buildEnemy`. */
  | 'echo';

/** Expanding ring wave (bell tolls): `gaps` safe openings of `gapDeg` each, at a random rotation per ring. */
export interface RingWaveSpec {
  speed: number;
  /** Band thickness (m): the ring hits while the player's circle overlaps it. */
  width: number;
  maxRadius: number;
  gaps: number;
  gapDeg: number;
  /** Rings per attack, launched `interval` seconds apart. */
  count: number;
  interval: number;
  /** Stun applied to the player on hit (s), 0 for none. */
  stun: number;
}

/** Boss rule modules (sim/bossRules.ts): arena changes per phase and boss-specific rules. */
export type BossRuleId = 'warden' | 'morvane' | 'waxTwins' | 'hemora' | 'archivist' | 'unraveler' | 'sovereign' | 'echo';

export interface BossConfig {
  rules: BossRuleId;
  /** Name shown on the boss bar when it differs from the actor's name (a pair of bosses). */
  title?: string;
  /** Content-text id of `title` (PT-BR name lookup). */
  titleId?: string;
  /** The other half of a two-actor boss: phases advance together and the bar shows both (unless `role` says otherwise). */
  pair?: string;
  /**
   * 'mantle' (the Hollow Sovereign's Mantle): a guard, not a life. Its damage never moves the phases, it is left
   * off the boss bar, and at 0 HP it falls open instead of dying (bossRules.ts).
   */
  role?: 'mantle';
  /**
   * From `phase` on the boss moves at `speed` m/s (replacing the shared phase-3 ×1.25) and keeps `preferredRange` from
   * the player (Thornveil tears its roots free in phase 3; its root trail is in BOSS_RULES.warden.trail). After each
   * attack it strides (chases without choosing a new attack) for `stride` seconds, so the chase and its trail happen.
   */
  uproot?: { phase: number; speed: number; preferredRange: readonly [number, number]; stride: number };
}

export interface ProjectileSpec {
  speed: number;
  radius: number;
  count: number;
  spreadDeg: number;
  life: number;
  color: number;
  element?: ElementId;
  /** Turn rate (rad/s) toward the player; 0 or absent flies straight (Your Echo's homing wisps). */
  homing?: number;
  /** `spiral`: how far the arms turn between two emissions (rad, default 0.37); smaller turns more slowly. */
  spin?: number;
}

/** One attack timeline: telegraph → active → recovery → cooldown. Drives logic, telegraph VFX and audio. */
export interface AttackDef {
  id: string;
  kind: AttackKind;
  minRange: number;
  maxRange: number;
  telegraph: number;
  active: number;
  recovery: number;
  cooldown: number;
  damage: number;
  /** Swipe reach, slam/explosion radius, lunge distance, a bough's length. */
  radius: number;
  /** `summon`: they come up evenly around the player, this far away (m), instead of beside the summoner. */
  surrounds?: number;
  /** Full width of the strip of a `bough` or a `bellThrow` (m). */
  width?: number;
  arcDeg: number;
  token: TokenType;
  weight: number;
  /** Bosses: the weight's factor when the player is farther than `COMBAT.bossFar` m, and nearer than `COMBAT.bossNear` m. */
  far?: number;
  near?: number;
  projectile?: ProjectileSpec;
  summonId?: string;
  summonCount?: number;
  /** Boss phases (1-based) in which the attack is available. */
  phases?: number[];
  /** Number of repeated strikes (root slams). */
  repeats?: number;
  /** Ring wave launched by `ringWave` attacks. */
  wave?: RingWaveSpec;
  /** Status put on the player by a hit (the Lamplighter's slowing light, a stun). */
  inflict?: { status: StatusId; duration: number; stacks?: number };
  /** Echoes taken from the run when this attack connects (Echo Thief). */
  steal?: number;
  /** The boss's weak point opens during this attack's recovery. */
  exposesCore?: boolean;
  /** The boss's weak point opens from the start of this attack's windup to the end of its active time (Thornveil's cage). */
  cageOpen?: boolean;
  /** Knockback of the attack's hits on the player (default 5; a charge's 10). */
  knockback?: number;
  /** Element of `rootSlam` strikes and sweep hits (strikes default to nature, sweeps to none); null for physical. */
  strikeElement?: ElementId | null;
  /** The boss records where this attack landed, for an `echoReplay` attack to strike there again. */
  echo?: boolean;
  /** The attack is chained this many times in a row (`recovery` between links, `finalRecovery` after the last). */
  chain?: number;
  finalRecovery?: number;
  /** A summon is skipped while this many of the summoner's minions are alive. */
  summonCap?: number;
  /** A shield-bearer's guard is down during this attack's recovery (the reload). */
  lowersGuard?: boolean;
  /** A dive that connects latches onto the player and drains (Bloodletter Gargoyle). */
  latch?: boolean;
  /** `charge`: seconds the charger is stunned (and Vulnerable) when it reaches a wall. */
  wallStun?: number;
  /** `prism`: reflections off crystal obstacles before the beam ends. */
  bounces?: number;
  /** `glyph`: glyph traps drawn per attack. */
  glyphs?: number;
  /** A grimoire read (the Archivist): reads rotate in data order and damage during the windup can interrupt them. */
  grimoire?: boolean;
  /**
   * A copy of a player delivery, used only while the boss's rule state names this delivery: the Archivist from
   * phase 2, Your Echo for the current entry of its repertoire.
   */
  mimic?: DeliveryKind;
  /** Common enemies' own twists (sim/leavings.ts, sim/enemyAI.ts): a slam sends a row of roots ahead, a beam leaves the floor wet, a volley plants a spore, a summon shows where they come up, a swipe turns across its cone. */
  row?: boolean;
  wets?: boolean;
  spore?: boolean;
  shown?: boolean;
  sweeps?: boolean;
  /** `cut`: seconds the chasm left along the cut stays open (none when absent). */
  riftLife?: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  archetype: Archetype;
  shape: EnemyShape;
  hp: number;
  speed: number;
  radius: number;
  height: number;
  poise: number;
  /** Flat damage reduction fraction for all damage (armor). */
  armor: number;
  resist: Partial<Record<ElementId, number>>;
  attacks: AttackDef[];
  /** Encounter budget cost. */
  cost: number;
  gold: number;
  color: number;
  accent: number;
  flying: boolean;
  /** Distance band the AI tries to keep from the player. */
  preferredRange: [number, number];
  knockbackResist: number;
  /** Spawned where the enemy dies (the Vertebra Crawler splits in two). Spawned enemies never split again. */
  onDeath?: { spawnId: string; count: number };
  /** Boss-only configuration. */
  boss?: BossConfig;
  /** Front guard (Bolt Shieldbearer): non-DoT hits from inside `arcDeg` of its facing deal nothing; it turns at `turnRate` rad/s. */
  guard?: { arcDeg: number; turnRate: number };
  /** How it stands around the hero and takes turns (sim/tactics.ts). */
  tactic?: 'pack' | 'flank' | 'surround' | 'cover';
  /** Rallies allies around its planted banner (Standard-Bearer; numbers in ENEMY_RULES.rally). */
  rallies?: boolean;
  /** Adopts the element of the last direct player hit that carried one, starting with this one (Wandering Glyph). */
  adopts?: ElementId;
  /** Its summons fall when it dies (Bibliophage's paper swarm). */
  swarmBound?: boolean;
  /** Swallows player projectiles carrying any of these elements and spits them back (Light Devourer). */
  swallows?: ElementId[];
  /** Threads nearby allies together so they share player damage (Unthreaded Weaver; numbers in ENEMY_RULES.link). */
  weaves?: boolean;
}

export const ENEMIES: EnemyDef[] = [
  {
    id: 'enemy.thornling', name: 'Thornling', archetype: 'melee', shape: 'thornling', tactic: 'pack',
    hp: 34, speed: 3.4, radius: 0.45, height: 1.0, poise: 20, armor: 0, resist: { nature: 0.5, fire: -0.25 },
    cost: 2, gold: 3, color: 0x4f7d3a, accent: 0xb7ff5c, flying: false, preferredRange: [0, 1.3], knockbackResist: 0,
    attacks: [{ id: 'atk.thorn_swipe', kind: 'swipe', minRange: 0, maxRange: 1.9, telegraph: 0.45, active: 0.12, recovery: 0.55, cooldown: 1.1, damage: 10, radius: 1.9, arcDeg: 110, token: 'melee', weight: 1 }],
  },
  {
    id: 'enemy.sporecaster', name: 'Sporecaster', archetype: 'ranged', shape: 'sporecaster',
    hp: 26, speed: 2.6, radius: 0.5, height: 1.1, poise: 14, armor: 0, resist: { poison: 0.6, fire: -0.3 },
    cost: 3, gold: 4, color: 0x7a3f8f, accent: 0xff7af0, flying: false, preferredRange: [6, 9], knockbackResist: 0,
    attacks: [{ id: 'atk.spore_volley', kind: 'volley', minRange: 2, maxRange: 11, telegraph: 0.6, active: 0.1, recovery: 0.6, cooldown: 2.4, damage: 8, radius: 0, arcDeg: 0, token: 'ranged', weight: 1, spore: true,
      projectile: { speed: 7.5, radius: 0.32, count: 3, spreadDeg: 16, life: 2.2, color: 0xff5fd8, element: 'poison' } }],
  },
  {
    id: 'enemy.duskstalker', name: 'Duskstalker', archetype: 'assassin', shape: 'duskstalker', tactic: 'flank',
    hp: 24, speed: 5.2, radius: 0.4, height: 0.9, poise: 12, armor: 0, resist: { shadow: 0.5, light: -0.4 },
    cost: 3, gold: 4, color: 0x3a2a5c, accent: 0x9b6bff, flying: false, preferredRange: [3, 6], knockbackResist: 0,
    attacks: [{ id: 'atk.shadow_lunge', kind: 'lunge', minRange: 2.2, maxRange: 7, telegraph: 0.5, active: 0.32, recovery: 0.9, cooldown: 2.2, damage: 14, radius: 6.5, arcDeg: 0, token: 'melee', weight: 1 }],
  },
  {
    id: 'enemy.barkhide', name: 'Barkhide Brute', archetype: 'tank', shape: 'barkhide',
    hp: 125, speed: 1.9, radius: 0.85, height: 1.8, poise: 85, armor: 0.25, resist: { nature: 0.4, fire: -0.35, poison: 0.3 },
    cost: 6, gold: 9, color: 0x5a3d26, accent: 0xffb347, flying: false, preferredRange: [0, 1.8], knockbackResist: 0.8,
    attacks: [{ id: 'atk.ground_slam', kind: 'slam', minRange: 0, maxRange: 6, telegraph: 0.85, active: 0.1, recovery: 1.0, cooldown: 2.8, damage: 18, radius: 2.8, arcDeg: 0, token: 'melee', weight: 1, row: true }],
  },
  {
    id: 'enemy.shaman', name: 'Hollow Shaman', archetype: 'summoner', shape: 'shaman',
    hp: 44, speed: 2.4, radius: 0.5, height: 1.4, poise: 18, armor: 0, resist: { arcane: 0.5, light: -0.3 },
    cost: 5, gold: 7, color: 0x3e536b, accent: 0x7cf3ff, flying: false, preferredRange: [7, 11], knockbackResist: 0,
    attacks: [
      { id: 'atk.call_thornlings', kind: 'summon', minRange: 0, maxRange: 16, telegraph: 1.0, active: 0.1, recovery: 0.8, cooldown: 7, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 2, summonId: 'enemy.thornling', summonCount: 2, shown: true },
      { id: 'atk.hollow_bolt', kind: 'volley', minRange: 2, maxRange: 12, telegraph: 0.55, active: 0.1, recovery: 0.5, cooldown: 2.6, damage: 7, radius: 0, arcDeg: 0, token: 'ranged', weight: 1,
        projectile: { speed: 9, radius: 0.28, count: 1, spreadDeg: 0, life: 2, color: 0x7cf3ff, element: 'arcane' } },
    ],
  },
  {
    id: 'enemy.gloomwing', name: 'Gloomwing', archetype: 'flyer', shape: 'gloomwing',
    hp: 20, speed: 4.4, radius: 0.45, height: 2.2, poise: 10, armor: 0, resist: { gravity: -0.5, lightning: -0.2 },
    cost: 2, gold: 3, color: 0x2e4258, accent: 0x5cf2c8, flying: true, preferredRange: [3, 5], knockbackResist: 0,
    attacks: [{ id: 'atk.gloom_dive', kind: 'dive', minRange: 1.5, maxRange: 6, telegraph: 0.5, active: 0.35, recovery: 0.7, cooldown: 2, damage: 9, radius: 5.5, arcDeg: 0, token: 'melee', weight: 1 }],
  },
  {
    id: 'enemy.bramblebomb', name: 'Bramblebomb', archetype: 'exploder', shape: 'bramblebomb',
    hp: 16, speed: 3.9, radius: 0.42, height: 0.8, poise: 999, armor: 0, resist: {},
    cost: 2, gold: 2, color: 0x6b2f1a, accent: 0xff4d1f, flying: false, preferredRange: [0, 1], knockbackResist: 0,
    attacks: [{ id: 'atk.burst', kind: 'explode', minRange: 0, maxRange: 1.7, telegraph: 0.8, active: 0.05, recovery: 0, cooldown: 99, damage: 20, radius: 2.5, arcDeg: 0, token: 'none', weight: 1 }],
  },
  {
    id: 'enemy.warden', name: 'Thornveil, the Rootbound Warden', archetype: 'boss', shape: 'warden',
    hp: 2400, speed: 1.7, radius: 1.7, height: 4.2, poise: 420, armor: 0.1, resist: { nature: 0.6, poison: 0.4, fire: -0.4 },
    cost: 0, gold: 120, color: 0x3b2a1c, accent: 0x9dff5c, flying: false, preferredRange: [3, 8], knockbackResist: 1,
    boss: { rules: 'warden', uproot: { phase: 3, speed: 3.2, preferredRange: [0, 3], stride: 1.6 } },
    attacks: [
      // The brood, the spiral and the lanterns open its cage from windup to the end of their active time; the fallen bough, while it lies.
      { id: 'atk.root_slam', kind: 'rootSlam', minRange: 0, maxRange: 22, telegraph: 0.9, active: 0.12, recovery: 0.9, cooldown: 4.5, damage: 20, radius: 2.2, arcDeg: 0, token: 'none', weight: 2, repeats: 3, phases: [1, 2, 3] },
      { id: 'atk.root_hunt', kind: 'rootHunt', minRange: 3, maxRange: 22, telegraph: 0.8, active: 0.15, recovery: 0.7, cooldown: 6.5, damage: 14, radius: 1.25, arcDeg: 0, token: 'none', weight: 2, far: 2, near: 0.5, phases: [1, 2, 3] },
      { id: 'atk.bough_fall', kind: 'bough', minRange: 2.5, maxRange: 10, telegraph: 1.0, active: 0.12, recovery: 1.3, cooldown: 6, damage: 21, radius: 9, width: 1.8, arcDeg: 0, token: 'none', weight: 3, near: 0.5, phases: [1, 2, 3], exposesCore: true },
      { id: 'atk.thorn_ring', kind: 'radial', minRange: 0, maxRange: 22, telegraph: 0.8, active: 0.1, recovery: 1.0, cooldown: 5, damage: 10, radius: 0, arcDeg: 0, token: 'none', weight: 2, phases: [1, 2, 3],
        projectile: { speed: 6.5, radius: 0.38, count: 18, spreadDeg: 360, life: 4, color: 0xb6ff4a, element: 'nature' } },
      { id: 'atk.warden_swipe', kind: 'swipe', minRange: 0, maxRange: 4.2, telegraph: 0.7, active: 0.15, recovery: 0.8, cooldown: 2.5, damage: 22, radius: 4.4, arcDeg: 140, token: 'none', weight: 3, near: 1.5, phases: [1, 2, 3] },
      { id: 'atk.rootwall', kind: 'rootwall', minRange: 0, maxRange: 30, telegraph: 1.2, active: 0.1, recovery: 0.9, cooldown: 9, damage: 12, radius: 0, arcDeg: 0, token: 'none', weight: 2, phases: [1, 2], strikeElement: 'nature' },
      { id: 'atk.call_brood', kind: 'summon', minRange: 0, maxRange: 22, telegraph: 1.1, active: 0.1, recovery: 1.0, cooldown: 11, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 2, summonId: 'enemy.bramblebomb', summonCount: 3, phases: [2, 3], cageOpen: true },
      { id: 'atk.vine_sweep', kind: 'vineSweep', minRange: 0, maxRange: 22, telegraph: 1.0, active: 1.6, recovery: 1.0, cooldown: 8, damage: 16, radius: 13, arcDeg: 180, token: 'none', weight: 2, phases: [2, 3] },
      // The climax of phase 3 (docs/enemy-boss-overhaul/THORNVEIL.md): 2.4 s of warning at the phase's speed, the heart bare to the end of its rest.
      { id: 'atk.last_lantern', kind: 'lanterns', minRange: 0, maxRange: 30, telegraph: 2.8, active: 2.1, recovery: 2.2, cooldown: 18, damage: 18, radius: 13, width: 1.2, arcDeg: 0, token: 'none', weight: 12, phases: [3], cageOpen: true, exposesCore: true },
      { id: 'atk.thorn_spiral', kind: 'spiral', minRange: 0, maxRange: 22, telegraph: 0.9, active: 3, recovery: 1.0, cooldown: 9, damage: 9, radius: 0, arcDeg: 0, token: 'none', weight: 3, phases: [2, 3], cageOpen: true,
        projectile: { speed: 6, radius: 0.34, count: 4, spreadDeg: 360, life: 4.5, color: 0xc6ff5a, element: 'nature', spin: 0.12 } },
    ],
  },
  {
    // Spec C8: a back-line healer. Its Mend heals wounded allies around it and is interrupted by damage or any stagger.
    id: 'enemy.lantern_stag', name: 'Lantern Stag', archetype: 'support', shape: 'lanternStag', tactic: 'cover',
    hp: 46, speed: 3.0, radius: 0.55, height: 2.1, poise: 22, armor: 0, resist: { nature: 0.4, fire: -0.3 },
    cost: 4, gold: 5, color: 0x5b4630, accent: 0xc8ffb0, flying: false, preferredRange: [7, 10], knockbackResist: 0.2,
    attacks: [
      { id: 'atk.mend', kind: 'mend', minRange: 0, maxRange: 40, telegraph: 1.2, active: 0.1, recovery: 0.6, cooldown: 6, damage: 0, radius: 6, arcDeg: 0, token: 'none', weight: 3 },
      { id: 'atk.antler_toss', kind: 'swipe', minRange: 0, maxRange: 2, telegraph: 0.5, active: 0.12, recovery: 0.6, cooldown: 3, damage: 8, radius: 2.2, arcDeg: 140, token: 'melee', weight: 2, knockback: 12 },
    ],
  },
  // ---------------------------------------------------------------- Abyssal Catacombs (content step C4)
  {
    id: 'enemy.lamplighter', name: 'Drowned Lamplighter', archetype: 'ranged', shape: 'lamplighter',
    hp: 30, speed: 2.4, radius: 0.48, height: 1.8, poise: 16, armor: 0, resist: { ice: 0.4, lightning: -0.35 },
    cost: 3, gold: 4, color: 0x2e4650, accent: 0x9fffe0, flying: false, preferredRange: [4.5, 7], knockbackResist: 0,
    attacks: [{ id: 'atk.lantern_sweep', kind: 'beamSweep', minRange: 1.5, maxRange: 7.5, telegraph: 0.7, active: 1.1, recovery: 0.8, cooldown: 3.4, damage: 7, radius: 7.5, arcDeg: 90, token: 'ranged', weight: 1, wets: true,
      inflict: { status: 'chilled', duration: 2.5, stacks: 2 } }],
  },
  {
    id: 'enemy.carillon', name: 'Bone Carillon', archetype: 'tank', shape: 'carillon',
    hp: 80, speed: 1.5, radius: 0.7, height: 2.0, poise: 60, armor: 0.15, resist: { shadow: 0.3, gravity: -0.4, light: -0.25 },
    cost: 5, gold: 7, color: 0x7d745f, accent: 0xc7b8ff, flying: false, preferredRange: [2.5, 5.5], knockbackResist: 0.7,
    attacks: [{ id: 'atk.carillon_toll', kind: 'ringWave', minRange: 0, maxRange: 6.5, telegraph: 0.9, active: 0.1, recovery: 1.0, cooldown: 4.2, damage: 6, radius: 7, arcDeg: 0, token: 'ranged', weight: 1,
      wave: { speed: 5.5, width: 0.6, maxRadius: 7, gaps: 2, gapDeg: 50, count: 1, interval: 0, stun: 0.6 } }],
  },
  {
    id: 'enemy.crawler', name: 'Vertebra Crawler', archetype: 'melee', shape: 'crawler',
    hp: 40, speed: 3.2, radius: 0.5, height: 0.7, poise: 22, armor: 0, resist: { poison: 0.3, fire: -0.25 },
    cost: 3, gold: 3, color: 0x6d6352, accent: 0xffb070, flying: false, preferredRange: [0, 1.3], knockbackResist: 0.2,
    onDeath: { spawnId: 'enemy.crawler_half', count: 2 },
    attacks: [{ id: 'atk.vertebra_lash', kind: 'swipe', minRange: 0, maxRange: 1.8, telegraph: 0.45, active: 0.3, recovery: 0.5, cooldown: 1.2, damage: 9, radius: 1.8, arcDeg: 180, token: 'melee', weight: 1, sweeps: true }],
  },
  {
    id: 'enemy.crawler_half', name: 'Crawler Half', archetype: 'melee', shape: 'crawlerHalf',
    hp: 14, speed: 4.0, radius: 0.34, height: 0.5, poise: 8, armor: 0, resist: { poison: 0.3, fire: -0.25 },
    cost: 1, gold: 1, color: 0x6d6352, accent: 0xffb070, flying: false, preferredRange: [0, 1.1], knockbackResist: 0,
    attacks: [{ id: 'atk.half_nip', kind: 'swipe', minRange: 0, maxRange: 1.3, telegraph: 0.4, active: 0.1, recovery: 0.5, cooldown: 1.1, damage: 5, radius: 1.3, arcDeg: 80, token: 'melee', weight: 1 }],
  },
  {
    id: 'enemy.echo_thief', name: 'Echo Thief', archetype: 'assassin', shape: 'echoThief',
    hp: 26, speed: 5.6, radius: 0.4, height: 1.1, poise: 12, armor: 0, resist: { shadow: 0.5, light: -0.5 },
    cost: 3, gold: 2, color: 0x2a2440, accent: 0xb98cff, flying: false, preferredRange: [3, 6], knockbackResist: 0,
    attacks: [{ id: 'atk.echo_snatch', kind: 'lunge', minRange: 1.8, maxRange: 6.5, telegraph: 0.5, active: 0.3, recovery: 0.7, cooldown: 3, damage: 5, radius: 6, arcDeg: 0, token: 'melee', weight: 1, steal: 5 }],
  },
  {
    id: 'enemy.morvane', name: 'Morvane, the Drowned Bellringer', archetype: 'boss', shape: 'morvane',
    hp: 3000, speed: 1.6, radius: 1.6, height: 4.4, poise: 450, armor: 0.1, resist: { ice: 0.5, fire: 0.2, lightning: -0.3 },
    cost: 0, gold: 140, color: 0x2a3640, accent: 0x9fffe0, flying: false, preferredRange: [3, 9], knockbackResist: 1,
    boss: { rules: 'morvane' },
    attacks: [
      { id: 'atk.bell_toll', kind: 'ringWave', minRange: 0, maxRange: 22, telegraph: 1.0, active: 1.6, recovery: 1.1, cooldown: 5.5, damage: 14, radius: 21, arcDeg: 0, token: 'none', weight: 3, phases: [1, 2, 3], exposesCore: true, echo: true,
        wave: { speed: 6.5, width: 0.75, maxRadius: 21, gaps: 3, gapDeg: 36, count: 3, interval: 0.75, stun: 0 } },
      { id: 'atk.clapper_swing', kind: 'swipe', minRange: 0, maxRange: 4.2, telegraph: 0.75, active: 0.15, recovery: 0.9, cooldown: 2.8, damage: 20, radius: 4.3, arcDeg: 150, token: 'none', weight: 3, near: 2, phases: [1, 2, 3] },
      { id: 'atk.bell_throw', kind: 'bellThrow', minRange: 2.5, maxRange: 12, telegraph: 1.0, active: 1.0, recovery: 0.9, cooldown: 6, damage: 20, radius: 11, width: 2.2, arcDeg: 0, token: 'none', weight: 2, far: 1.5, phases: [1, 2, 3] },
      { id: 'atk.resonance', kind: 'resonance', minRange: 0, maxRange: 22, telegraph: 1.45, active: 2.2, recovery: 0.8, cooldown: 11, damage: 15, radius: 0, arcDeg: 0, token: 'none', weight: 3, phases: [2, 3] },
      { id: 'atk.hush', kind: 'hush', minRange: 0, maxRange: 30, telegraph: 2.8, active: 1.4, recovery: 2.2, cooldown: 20, damage: 24, radius: 21, arcDeg: 0, token: 'none', weight: 12, phases: [3], exposesCore: true,
        wave: { speed: 5.5, width: 1.8, maxRadius: 21, gaps: 1, gapDeg: 52, count: 1, interval: 0, stun: 0 } },
      { id: 'atk.bell_drop', kind: 'rootSlam', minRange: 0, maxRange: 22, telegraph: 0.9, active: 0.12, recovery: 0.9, cooldown: 4.8, damage: 18, radius: 2.4, arcDeg: 0, token: 'none', weight: 1.4, repeats: 2, phases: [1, 2, 3], strikeElement: null, echo: true },
      { id: 'atk.drowned_chorus', kind: 'summon', minRange: 0, maxRange: 22, telegraph: 1.1, active: 0.1, recovery: 1.0, cooldown: 12, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 2, summonId: 'enemy.lamplighter', summonCount: 2, phases: [2, 3] },
      { id: 'atk.tide_ring', kind: 'radial', minRange: 0, maxRange: 22, telegraph: 0.8, active: 0.1, recovery: 1.0, cooldown: 6, damage: 9, radius: 0, arcDeg: 0, token: 'none', weight: 2, phases: [2, 3],
        projectile: { speed: 6, radius: 0.36, count: 16, spreadDeg: 360, life: 4, color: 0x9fffe0 } },
      { id: 'atk.echo_knell', kind: 'echoReplay', minRange: 0, maxRange: 22, telegraph: 0.8, active: 0.1, recovery: 1.0, cooldown: 7, damage: 16, radius: 2.4, arcDeg: 0, token: 'none', weight: 3, phases: [3] },
    ],
  },
  {
    id: 'enemy.wax_ember', name: 'Ember, the Red Wick', archetype: 'boss', shape: 'waxTwin',
    hp: 900, speed: 2.2, radius: 0.9, height: 2.7, poise: 200, armor: 0, resist: { fire: 0.7, ice: -0.4 },
    cost: 0, gold: 60, color: 0x8a3b22, accent: 0xff8a3a, flying: false, preferredRange: [4, 7.5], knockbackResist: 0.9,
    boss: { rules: 'waxTwins', title: 'The Wax Twins', titleId: 'boss.wax_twins', pair: 'enemy.wax_tallow' },
    attacks: [
      { id: 'atk.fire_jet', kind: 'beamSweep', minRange: 0, maxRange: 6.5, telegraph: 0.75, active: 1.0, recovery: 0.9, cooldown: 3.6, damage: 12, radius: 6.5, arcDeg: 80, token: 'none', weight: 3, phases: [1, 2, 3], exposesCore: true, strikeElement: 'fire' },
      { id: 'atk.ember_spit', kind: 'volley', minRange: 2, maxRange: 12, telegraph: 0.6, active: 0.1, recovery: 0.6, cooldown: 2.8, damage: 8, radius: 0, arcDeg: 0, token: 'none', weight: 2, phases: [1, 2, 3],
        projectile: { speed: 8, radius: 0.3, count: 3, spreadDeg: 14, life: 2.2, color: 0xff8a3a, element: 'fire' } },
      // The jet comes right round once, from the far side of her; only Tallow's wax hides the player (src/sim/twins.ts).
      { id: 'atk.candle_turn', kind: 'vigil', minRange: 0, maxRange: 14, telegraph: 1.6, active: 5, recovery: 1.6, cooldown: 13, damage: 14, radius: 12, arcDeg: 360, token: 'none', weight: 5, phases: [3], exposesCore: true, strikeElement: 'fire' },
    ],
  },
  {
    id: 'enemy.wax_tallow', name: 'Tallow, the Pale Wick', archetype: 'boss', shape: 'waxTwin',
    hp: 900, speed: 2.0, radius: 0.9, height: 2.7, poise: 200, armor: 0.05, resist: { fire: 0.4, ice: -0.4 },
    cost: 0, gold: 60, color: 0x9a8a68, accent: 0xfff0c0, flying: false, preferredRange: [1.5, 4], knockbackResist: 0.9,
    boss: { rules: 'waxTwins', title: 'The Wax Twins', titleId: 'boss.wax_twins', pair: 'enemy.wax_ember' },
    attacks: [
      { id: 'atk.wax_wall', kind: 'wall', minRange: 1.5, maxRange: 10, telegraph: 0.9, active: 0.1, recovery: 1.0, cooldown: 6, damage: 0, radius: 7, arcDeg: 0, token: 'none', weight: 3, phases: [1, 2, 3] },
      { id: 'atk.tallow_slam', kind: 'slam', minRange: 0, maxRange: 2.6, telegraph: 0.85, active: 0.1, recovery: 1.0, cooldown: 3, damage: 16, radius: 2.6, arcDeg: 0, token: 'none', weight: 2, phases: [1, 2, 3] },
      // She sinks, slides to where the player stood and rises there, heavy.
      { id: 'atk.tallow_surge', kind: 'surge', minRange: 3, maxRange: 10, telegraph: 1.0, active: 0.5, recovery: 1.2, cooldown: 5, damage: 18, radius: 2.3, arcDeg: 0, token: 'none', weight: 3, phases: [1, 2, 3], exposesCore: true },
      // A wall on either side of the player, for his sister to breathe down.
      { id: 'atk.wax_channel', kind: 'channel', minRange: 1.5, maxRange: 12, telegraph: 1.1, active: 0.1, recovery: 0.9, cooldown: 10, damage: 0, radius: 6, arcDeg: 0, token: 'none', weight: 5, phases: [2] },
    ],
  },
  // ---------------------------------------------------------------- Crimson Citadel (content step C5)
  {
    id: 'enemy.standard_bearer', name: 'Standard-Bearer', archetype: 'summoner', shape: 'standardBearer',
    hp: 46, speed: 2.5, radius: 0.5, height: 2.2, poise: 20, armor: 0.05, resist: { blood: 0.3, ice: -0.25 },
    cost: 4, gold: 6, color: 0x4a2228, accent: 0xffb86b, flying: false, preferredRange: [5, 8], knockbackResist: 0.3,
    rallies: true,
    attacks: [{ id: 'atk.banner_thrust', kind: 'swipe', minRange: 0, maxRange: 2.2, telegraph: 0.5, active: 0.12, recovery: 0.6, cooldown: 1.6, damage: 9, radius: 2.3, arcDeg: 60, token: 'melee', weight: 1 },
      { id: 'atk.plant_banner', kind: 'plant', minRange: 0, maxRange: 14, telegraph: 0.8, active: 0.12, recovery: 0.5, cooldown: 10, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 4 }],
  },
  {
    id: 'enemy.shieldbearer', name: 'Bolt Shieldbearer', archetype: 'tank', shape: 'shieldbearer',
    hp: 70, speed: 1.8, radius: 0.62, height: 1.7, poise: 55, armor: 0.1, resist: { lightning: -0.3, gravity: -0.2 },
    cost: 5, gold: 7, color: 0x3c3a40, accent: 0xff6b4a, flying: false, preferredRange: [4, 7], knockbackResist: 0.75,
    guard: { arcDeg: 120, turnRate: 1.6 },
    attacks: [
      { id: 'atk.crossbow_bolt', kind: 'volley', minRange: 2, maxRange: 11, telegraph: 0.65, active: 0.1, recovery: 1.1, cooldown: 2.6, damage: 11, radius: 0, arcDeg: 0, token: 'ranged', weight: 2, lowersGuard: true,
        projectile: { speed: 13, radius: 0.24, count: 1, spreadDeg: 0, life: 1.4, color: 0xff6b4a } },
      { id: 'atk.shield_bash', kind: 'swipe', minRange: 0, maxRange: 1.9, telegraph: 0.55, active: 0.12, recovery: 0.7, cooldown: 2.2, damage: 12, radius: 2.0, arcDeg: 70, token: 'melee', weight: 1 },
    ],
  },
  {
    id: 'enemy.executioner', name: 'Gear Executioner', archetype: 'tank', shape: 'executioner',
    hp: 110, speed: 2.0, radius: 0.8, height: 2.1, poise: 80, armor: 0.2, resist: { fire: 0.3, lightning: -0.35, ice: -0.2 },
    cost: 6, gold: 9, color: 0x4a3a34, accent: 0xffa040, flying: false, preferredRange: [3, 9], knockbackResist: 0.85,
    attacks: [
      { id: 'atk.gear_charge', kind: 'charge', minRange: 2.5, maxRange: 12, telegraph: 0.9, active: 2.0, recovery: 0.8, cooldown: 4.5, damage: 24, radius: 14, arcDeg: 0, token: 'melee', weight: 3, wallStun: 2 },
      { id: 'atk.cleaver_sweep', kind: 'swipe', minRange: 0, maxRange: 2.4, telegraph: 0.7, active: 0.15, recovery: 0.9, cooldown: 2.6, damage: 16, radius: 2.5, arcDeg: 130, token: 'melee', weight: 1 },
    ],
  },
  {
    id: 'enemy.gargoyle', name: 'Bloodletter Gargoyle', archetype: 'flyer', shape: 'gargoyle',
    hp: 32, speed: 4.2, radius: 0.5, height: 2.3, poise: 14, armor: 0.1, resist: { blood: 0.5, gravity: -0.4, light: -0.3 },
    cost: 3, gold: 4, color: 0x4a4448, accent: 0xff3a5a, flying: true, preferredRange: [3.5, 6], knockbackResist: 0.1,
    attacks: [{ id: 'atk.bloodletter_dive', kind: 'dive', minRange: 1.5, maxRange: 6.5, telegraph: 0.55, active: 0.4, recovery: 0.8, cooldown: 3, damage: 6, radius: 6, arcDeg: 0, token: 'melee', weight: 1, latch: true }],
  },
  {
    id: 'enemy.blood_hound', name: 'Blood Hound', archetype: 'melee', shape: 'bloodHound', tactic: 'surround',
    hp: 70, speed: 5.0, radius: 0.5, height: 0.9, poise: 20, armor: 0, resist: { blood: 0.5, ice: -0.3 },
    cost: 4, gold: 1, color: 0x5a1420, accent: 0xff5a6a, flying: false, preferredRange: [0, 1.4], knockbackResist: 0.2,
    attacks: [{ id: 'atk.hound_bite', kind: 'lunge', minRange: 1.2, maxRange: 4.5, telegraph: 0.45, active: 0.22, recovery: 0.7, cooldown: 2.2, damage: 9, radius: 3.5, arcDeg: 0, token: 'melee', weight: 1 }],
  },
  {
    id: 'enemy.hemora', name: 'Lady Hemora, the Crimson Castellan', archetype: 'boss', shape: 'hemora',
    hp: 3200, speed: 2.4, radius: 1.1, height: 3.4, poise: 400, armor: 0.1, resist: { blood: 0.6, shadow: 0.3, ice: -0.2 },
    cost: 0, gold: 150, color: 0x3a0e18, accent: 0xff4a6a, flying: false, preferredRange: [2.5, 7], knockbackResist: 1,
    boss: { rules: 'hemora' },
    attacks: [
      { id: 'atk.crimson_lunge', kind: 'lunge', minRange: 2, maxRange: 9, telegraph: 0.72, active: 0.28, recovery: 0.3, cooldown: 4, damage: 18, radius: 7.5, arcDeg: 0, token: 'none', weight: 2.5, phases: [1, 2, 3], chain: 3, finalRecovery: 1.3, exposesCore: true },
      { id: 'atk.rapier_riposte', kind: 'swipe', minRange: 0, maxRange: 3, telegraph: 0.6, active: 0.15, recovery: 0.8, cooldown: 2.6, damage: 16, radius: 3.2, arcDeg: 120, token: 'none', weight: 2, near: 2, phases: [1, 2, 3] },
      { id: 'atk.en_garde', kind: 'guard', minRange: 0, maxRange: 14, telegraph: 0.6, active: 1.9, recovery: 2.3, cooldown: 10, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 2.5, phases: [1, 2, 3], exposesCore: true },
      { id: 'atk.blood_fan', kind: 'crescents', minRange: 2, maxRange: 14, telegraph: 0.8, active: 0.1, recovery: 0.8, cooldown: 4.5, damage: 10, radius: 0, arcDeg: 0, token: 'none', weight: 2, phases: [1, 2, 3],
        projectile: { speed: 9, radius: 0.32, count: 4, spreadDeg: 34, life: 3, color: 0xff4a6a, element: 'blood' } },
      { id: 'atk.call_hounds', kind: 'summon', minRange: 0, maxRange: 22, telegraph: 1.0, active: 0.1, recovery: 0.9, cooldown: 14, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 2, summonId: 'enemy.blood_hound', summonCount: 3, summonCap: 3, surrounds: 5.5, phases: [2, 3] },
      { id: 'atk.sanguine_rain', kind: 'bloodRain', minRange: 0, maxRange: 22, telegraph: 1.4, active: 0.15, recovery: 0.5, cooldown: 15, damage: 8, radius: 0, arcDeg: 0, token: 'none', weight: 2.5, phases: [2] },
      { id: 'atk.nine_watches', kind: 'watches', minRange: 0, maxRange: 30, telegraph: 1.5, active: 0.1, recovery: 0.15, cooldown: 26, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 12, phases: [3] },
      // The ninth blow of the nine watches: never chosen by itself.
      { id: 'atk.ninth_watch', kind: 'lunge', minRange: 0, maxRange: 30, telegraph: 1.1, active: 0.3, recovery: 3, cooldown: 1, damage: 24, radius: 9, arcDeg: 0, token: 'none', weight: 0, phases: [], exposesCore: true },
    ],
  },
  // ---------------------------------------------------------------- Arcane Ruins (content step C6)
  {
    id: 'enemy.wandering_glyph', name: 'Wandering Glyph', archetype: 'ranged', shape: 'wanderingGlyph',
    hp: 30, speed: 2.8, radius: 0.45, height: 1.7, poise: 14, armor: 0, resist: { gravity: -0.3 },
    cost: 3, gold: 4, color: 0x2c3150, accent: 0xc9b8ff, flying: false, preferredRange: [5, 8], knockbackResist: 0.1,
    adopts: 'arcane',
    attacks: [{ id: 'atk.glyph_bolt', kind: 'volley', minRange: 2, maxRange: 11, telegraph: 0.55, active: 0.1, recovery: 0.6, cooldown: 2.2, damage: 7, radius: 0, arcDeg: 0, token: 'ranged', weight: 1,
      projectile: { speed: 9, radius: 0.28, count: 2, spreadDeg: 10, life: 2, color: 0xc9b8ff, element: 'arcane' } }],
  },
  {
    id: 'enemy.prism_sentinel', name: 'Prismatic Sentinel', archetype: 'ranged', shape: 'prismSentinel',
    hp: 54, speed: 1.6, radius: 0.55, height: 1.9, poise: 30, armor: 0.15, resist: { arcane: 0.4, lightning: 0.2, gravity: -0.35 },
    cost: 4, gold: 6, color: 0x3a4466, accent: 0x7fe8ff, flying: false, preferredRange: [6, 10], knockbackResist: 0.6,
    attacks: [{ id: 'atk.prism_beam', kind: 'prism', minRange: 2, maxRange: 14, telegraph: 0.85, active: 0.3, recovery: 0.9, cooldown: 3.6, damage: 13, radius: 16, arcDeg: 0, token: 'ranged', weight: 1, bounces: 2 }],
  },
  {
    id: 'enemy.bibliophage', name: 'Bibliophage', archetype: 'summoner', shape: 'bibliophage',
    hp: 50, speed: 2.2, radius: 0.55, height: 1.2, poise: 20, armor: 0, resist: { arcane: 0.3, fire: -0.35 },
    cost: 5, gold: 7, color: 0x4a3a2c, accent: 0xffe6a8, flying: false, preferredRange: [7, 11], knockbackResist: 0.2,
    swarmBound: true,
    attacks: [
      { id: 'atk.release_swarm', kind: 'summon', minRange: 0, maxRange: 16, telegraph: 0.9, active: 0.1, recovery: 0.8, cooldown: 6, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 2, summonId: 'enemy.paper_bird', summonCount: 4, summonCap: 6 },
      { id: 'atk.page_snap', kind: 'swipe', minRange: 0, maxRange: 1.9, telegraph: 0.5, active: 0.12, recovery: 0.6, cooldown: 1.8, damage: 8, radius: 2.0, arcDeg: 90, token: 'melee', weight: 1 },
    ],
  },
  {
    id: 'enemy.paper_bird', name: 'Paper Bird', archetype: 'flyer', shape: 'paperBird',
    hp: 10, speed: 5.2, radius: 0.3, height: 1.8, poise: 4, armor: 0, resist: { fire: -1 },
    cost: 1, gold: 0, color: 0xd8ccb0, accent: 0xffe6a8, flying: true, preferredRange: [2.5, 4.5], knockbackResist: 0,
    attacks: [{ id: 'atk.paper_dive', kind: 'dive', minRange: 1.2, maxRange: 5, telegraph: 0.45, active: 0.3, recovery: 0.6, cooldown: 2.4, damage: 4, radius: 4.5, arcDeg: 0, token: 'melee', weight: 1 }],
  },
  {
    id: 'enemy.scribe', name: 'Faceless Scribe', archetype: 'ranged', shape: 'scribe',
    hp: 40, speed: 2.4, radius: 0.48, height: 1.9, poise: 18, armor: 0, resist: { lightning: 0.5, shadow: -0.3 },
    cost: 4, gold: 6, color: 0x2a2a3a, accent: 0x8fd0ff, flying: false, preferredRange: [6, 9], knockbackResist: 0.1,
    attacks: [
      { id: 'atk.draw_glyphs', kind: 'glyph', minRange: 2, maxRange: 10, telegraph: 0.7, active: 0.1, recovery: 0.8, cooldown: 4.5, damage: 14, radius: 1.6, arcDeg: 0, token: 'ranged', weight: 2, glyphs: 3, strikeElement: 'lightning' },
      { id: 'atk.quill_flick', kind: 'volley', minRange: 2, maxRange: 10, telegraph: 0.5, active: 0.1, recovery: 0.5, cooldown: 2.4, damage: 6, radius: 0, arcDeg: 0, token: 'ranged', weight: 1,
        projectile: { speed: 10, radius: 0.24, count: 1, spreadDeg: 0, life: 1.8, color: 0x8fd0ff } },
    ],
  },
  {
    id: 'enemy.archivist', name: 'The Archivist of a Thousand Hands', archetype: 'boss', shape: 'archivist',
    hp: 3400, speed: 1.8, radius: 1.4, height: 3.8, poise: 600, armor: 0.1, resist: { arcane: 0.5, light: 0.2, shadow: -0.3, fire: -0.15 },
    cost: 0, gold: 160, color: 0x2a2a44, accent: 0x9fd8ff, flying: false, preferredRange: [3, 8], knockbackResist: 1,
    boss: { rules: 'archivist' },
    attacks: [
      // Grimoire reads rotate in this order (Fire → Ice → Storm); damage during the windup can interrupt them.
      { id: 'atk.school_fire', kind: 'volley', minRange: 0, maxRange: 22, telegraph: 1.3, active: 0.1, recovery: 0.75, cooldown: 2.5, damage: 14, radius: 0, arcDeg: 0, token: 'none', weight: 3, phases: [1, 2, 3], grimoire: true,
        projectile: { speed: 9, radius: 0.32, count: 7, spreadDeg: 11, life: 2.6, color: 0xff8a3a, element: 'fire' } },
      { id: 'atk.school_ice', kind: 'radial', minRange: 0, maxRange: 22, telegraph: 1.3, active: 0.1, recovery: 0.8, cooldown: 2.5, damage: 13, radius: 0, arcDeg: 0, token: 'none', weight: 3, phases: [1, 2, 3], grimoire: true,
        projectile: { speed: 5.5, radius: 0.38, count: 14, spreadDeg: 360, life: 4, color: 0x8fdcff, element: 'ice' } },
      { id: 'atk.school_storm', kind: 'ruled', minRange: 0, maxRange: 22, telegraph: 1.3, active: 0.12, recovery: 1.05, cooldown: 2.5, damage: 19, radius: 0, arcDeg: 0, token: 'none', weight: 3, phases: [1, 2, 3], grimoire: true, strikeElement: 'lightning' },
      { id: 'atk.paper_hands', kind: 'swipe', minRange: 0, maxRange: 3.6, telegraph: 0.7, active: 0.15, recovery: 0.9, cooldown: 2.8, damage: 21, radius: 3.8, arcDeg: 140, token: 'none', weight: 3, phases: [1, 2, 3], exposesCore: true, knockback: 13 },
      // A quill stroke along the way the player is running: turning aside is the answer.
      { id: 'atk.correction', kind: 'correction', minRange: 3, maxRange: 18, telegraph: 0.9, active: 0.2, recovery: 0.7, cooldown: 7, damage: 20, radius: 12, width: 1.8, arcDeg: 0, token: 'none', weight: 2, phases: [1, 2, 3] },
      // The page as wide as the room, over it and back; the active time lasts as long as it does (sim/library.ts).
      { id: 'atk.page_turn', kind: 'pageTurn', minRange: 0, maxRange: 22, telegraph: 1.6, active: 0.5, recovery: 1.6, cooldown: 18, damage: 24, radius: 0, arcDeg: 0, token: 'none', weight: 6, phases: [3], exposesCore: true },
      // Phase 2+: one copy of the player's most-used delivery (fixed damage and rate: the shape is copied, not the numbers).
      { id: 'atk.mimic_bolts', kind: 'volley', minRange: 2, maxRange: 18, telegraph: 0.75, active: 0.1, recovery: 0.7, cooldown: 3.5, damage: 13, radius: 0, arcDeg: 0, token: 'none', weight: 3, phases: [2, 3], mimic: 'projectile',
        projectile: { speed: 11, radius: 0.3, count: 5, spreadDeg: 9, life: 2.2, color: 0x9fd8ff, element: 'arcane' } },
      { id: 'atk.mimic_beam', kind: 'beamSweep', minRange: 0, maxRange: 11, telegraph: 0.9, active: 1.2, recovery: 0.9, cooldown: 5, damage: 17, radius: 11, arcDeg: 100, token: 'none', weight: 3, phases: [2, 3], mimic: 'beam', strikeElement: 'arcane' },
      { id: 'atk.mimic_burst', kind: 'rootSlam', minRange: 0, maxRange: 22, telegraph: 0.9, active: 0.12, recovery: 0.9, cooldown: 4.5, damage: 18, radius: 2.4, arcDeg: 0, token: 'none', weight: 3, repeats: 3, phases: [2, 3], mimic: 'explosion', strikeElement: 'arcane' },
      { id: 'atk.mimic_field', kind: 'rootSlam', minRange: 0, maxRange: 22, telegraph: 1.1, active: 0.12, recovery: 0.9, cooldown: 4.5, damage: 20, radius: 3.4, arcDeg: 0, token: 'none', weight: 3, repeats: 1, phases: [2, 3], mimic: 'area', strikeElement: 'arcane' },
      { id: 'atk.mimic_swarm', kind: 'summon', minRange: 0, maxRange: 22, telegraph: 1.0, active: 0.1, recovery: 0.9, cooldown: 10, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 3, phases: [2, 3], mimic: 'summon', summonId: 'enemy.paper_bird', summonCount: 4, summonCap: 6 },
      { id: 'atk.mimic_glyphs', kind: 'glyph', minRange: 0, maxRange: 18, telegraph: 0.8, active: 0.1, recovery: 0.9, cooldown: 6, damage: 18, radius: 1.6, arcDeg: 0, token: 'none', weight: 3, phases: [2, 3], mimic: 'trap', glyphs: 4, strikeElement: 'lightning' },
      { id: 'atk.mimic_orbit', kind: 'spiral', minRange: 0, maxRange: 22, telegraph: 0.9, active: 2.2, recovery: 1.0, cooldown: 7, damage: 12, radius: 0, arcDeg: 0, token: 'none', weight: 3, phases: [2, 3], mimic: 'orbital',
        projectile: { speed: 6, radius: 0.32, count: 3, spreadDeg: 120, life: 4, color: 0x9fd8ff, element: 'arcane' } },
      { id: 'atk.mimic_chain', kind: 'volley', minRange: 2, maxRange: 18, telegraph: 0.7, active: 0.1, recovery: 0.7, cooldown: 3, damage: 12, radius: 0, arcDeg: 0, token: 'none', weight: 3, phases: [2, 3], mimic: 'chain',
        projectile: { speed: 14, radius: 0.26, count: 3, spreadDeg: 6, life: 1.6, color: 0xbfe8ff, element: 'lightning' } },
    ],
  },
  // ---------------------------------------------------------------- Void Dimension (content step C7a)
  {
    id: 'enemy.inverse_shard', name: 'Inverse Shard', archetype: 'melee', shape: 'inverseShard',
    hp: 36, speed: 3.0, radius: 0.5, height: 1.6, poise: 18, armor: 0, resist: { gravity: 0.5, light: -0.3 },
    cost: 3, gold: 4, color: 0x1c1a2a, accent: 0xd0b8ff, flying: false, preferredRange: [1.5, 3], knockbackResist: 0.3,
    // The windup pulls the player in (ENEMY_RULES.implode), then the burst hits inside `radius`.
    attacks: [{ id: 'atk.implode', kind: 'implode', minRange: 0, maxRange: 3.4, telegraph: 1.0, active: 0.1, recovery: 1.0, cooldown: 3.5, damage: 16, radius: 2.4, arcDeg: 0, token: 'melee', weight: 1 }],
  },
  {
    id: 'enemy.light_devourer', name: 'Light Devourer', archetype: 'tank', shape: 'lightDevourer',
    hp: 90, speed: 1.8, radius: 0.75, height: 1.6, poise: 60, armor: 0.15, resist: { shadow: 0.4, fire: -0.25 },
    cost: 5, gold: 7, color: 0x14121e, accent: 0xb8a0ff, flying: false, preferredRange: [4, 7], knockbackResist: 0.7,
    swallows: ['light', 'arcane'],
    attacks: [
      // Spits 3 orbs plus one per swallowed projectile (ENEMY_RULES.swallow).
      { id: 'atk.regurgitate', kind: 'volley', minRange: 1.5, maxRange: 10, telegraph: 0.7, active: 0.1, recovery: 0.7, cooldown: 3.2, damage: 9, radius: 0, arcDeg: 0, token: 'ranged', weight: 2,
        projectile: { speed: 7.5, radius: 0.34, count: 3, spreadDeg: 14, life: 2.6, color: 0xc49cff } },
      { id: 'atk.maw_bite', kind: 'swipe', minRange: 0, maxRange: 1.9, telegraph: 0.55, active: 0.12, recovery: 0.6, cooldown: 1.8, damage: 14, radius: 2.0, arcDeg: 100, token: 'melee', weight: 1 },
    ],
  },
  {
    id: 'enemy.unthreaded_weaver', name: 'Unthreaded Weaver', archetype: 'summoner', shape: 'unthreadedWeaver',
    hp: 38, speed: 2.5, radius: 0.45, height: 1.9, poise: 16, armor: 0, resist: { arcane: 0.3, fire: -0.3 },
    cost: 4, gold: 6, color: 0x2a2638, accent: 0xe8dcff, flying: false, preferredRange: [7, 10], knockbackResist: 0.1,
    weaves: true,
    attacks: [{ id: 'atk.needle_cast', kind: 'volley', minRange: 2, maxRange: 11, telegraph: 0.5, active: 0.1, recovery: 0.5, cooldown: 2.4, damage: 6, radius: 0, arcDeg: 0, token: 'ranged', weight: 1,
      projectile: { speed: 10, radius: 0.24, count: 2, spreadDeg: 8, life: 1.8, color: 0xe8dcff } }],
  },
  {
    id: 'enemy.broken_hourglass', name: 'Broken Hourglass', archetype: 'tank', shape: 'brokenHourglass',
    hp: 110, speed: 1.6, radius: 0.8, height: 1.9, poise: 80, armor: 0.2, resist: { gravity: 0.4, lightning: -0.3 },
    cost: 5, gold: 8, color: 0x3a3446, accent: 0xd8c4a0, flying: false, preferredRange: [1.8, 5], knockbackResist: 0.8,
    attacks: [
      // A time bubble at the player's position (ENEMY_RULES.bubble): it slows, it does not hurt.
      { id: 'atk.time_bubble', kind: 'bubble', minRange: 2, maxRange: 11, telegraph: 0.9, active: 0.1, recovery: 0.8, cooldown: 5.5, damage: 0, radius: 3, arcDeg: 0, token: 'none', weight: 2 },
      { id: 'atk.sand_slam', kind: 'slam', minRange: 0, maxRange: 2.4, telegraph: 0.8, active: 0.1, recovery: 0.9, cooldown: 2.8, damage: 16, radius: 2.4, arcDeg: 0, token: 'melee', weight: 1 },
    ],
  },
  {
    id: 'enemy.unraveler', name: 'The Unraveler', archetype: 'boss', shape: 'unraveler',
    hp: 3600, speed: 2.2, radius: 1.3, height: 3.6, poise: 640, armor: 0.1, resist: { shadow: 0.4, gravity: 0.3, light: -0.25 },
    cost: 0, gold: 170, color: 0x1a1824, accent: 0xd8c8ff, flying: true, preferredRange: [3, 7], knockbackResist: 1,
    boss: { rules: 'unraveler' },
    attacks: [
      // Cuts leave a chasm along their line for `riftLife` s (BOSS_RULES.unraveler).
      { id: 'atk.unravel_cut', kind: 'cut', minRange: 0, maxRange: 18, telegraph: 0.9, active: 0.15, recovery: 0.6, cooldown: 3.2, damage: 22, radius: 16, arcDeg: 0, token: 'none', weight: 3, phases: [1, 2, 3], riftLife: 6 },
      // The blades open: the central pin is exposed for the recovery.
      { id: 'atk.shear', kind: 'swipe', minRange: 0, maxRange: 3.6, telegraph: 0.8, active: 0.15, recovery: 1.1, cooldown: 3, damage: 24, radius: 3.8, arcDeg: 130, token: 'none', weight: 3, phases: [1, 2, 3], exposesCore: true },
      { id: 'atk.needle_ring', kind: 'radial', minRange: 0, maxRange: 22, telegraph: 0.9, active: 0.1, recovery: 0.65, cooldown: 4.5, damage: 14, radius: 0, arcDeg: 0, token: 'none', weight: 2, phases: [1, 2, 3],
        projectile: { speed: 5, radius: 0.3, count: 12, spreadDeg: 360, life: 4.2, color: 0xd8c8ff } },
      { id: 'atk.twin_cut', kind: 'cut', minRange: 0, maxRange: 18, telegraph: 0.75, active: 0.15, recovery: 0.35, cooldown: 5, damage: 20, radius: 16, arcDeg: 0, token: 'none', weight: 3, phases: [2, 3], riftLife: 6, chain: 2, finalRecovery: 0.9 },
      // Into one open seam and out of another beside the player: the shears for those who keep away, and then the pin.
      { id: 'atk.passage', kind: 'seam', minRange: 0, maxRange: 30, telegraph: 1.3, active: 0.15, recovery: 1.1, cooldown: 9, damage: 24, radius: 3.8, arcDeg: 130, token: 'none', weight: 4, phases: [2, 3], exposesCore: true },
      // The ground under the player, cut round and dropped; the active time is how long it hangs.
      { id: 'atk.patch', kind: 'patch', minRange: 0, maxRange: 30, telegraph: 1.0, active: 1.6, recovery: 0.75, cooldown: 14, damage: 22, radius: 0, arcDeg: 0, token: 'none', weight: 4, phases: [2, 3] },
      // Every open cut pulled shut at once.
      { id: 'atk.stitch', kind: 'stitch', minRange: 0, maxRange: 30, telegraph: 1.3, active: 0.15, recovery: 1.2, cooldown: 9, damage: 22, radius: 0, arcDeg: 0, token: 'none', weight: 9, phases: [3], exposesCore: true },
      // Phase 3: cuts the Loom slot the player marks (BOSS_RULES.unraveler.sever); no damage.
      { id: 'atk.sever', kind: 'sever', minRange: 0, maxRange: 30, telegraph: 2.5, active: 0.1, recovery: 0.6, cooldown: 16, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 4, phases: [3] },
    ],
  },
  // ---------------------------------------------------------------- The Prison Heart (C7b)
  {
    // The Hollow Sovereign's Crown: the boss. It takes damage only while its Mantle is open (BOSS_RULES.sovereign).
    id: 'enemy.sovereign', name: 'The Hollow Crown', archetype: 'boss', shape: 'sovereignCrown',
    hp: 3400, speed: 2.6, radius: 0.9, height: 3.4, poise: 400, armor: 0, resist: { arcane: 0.25, shadow: 0.25 },
    cost: 0, gold: 220, color: 0x2a1e2c, accent: 0xb8ffc8, flying: true, preferredRange: [6, 10], knockbackResist: 1,
    boss: { rules: 'sovereign', title: 'The Hollow Sovereign', titleId: 'boss.hollow_sovereign', pair: 'enemy.sovereign_mantle' },
    attacks: [
      { id: 'atk.decree', kind: 'volley', minRange: 0, maxRange: 18, telegraph: 0.7, active: 0.1, recovery: 0.6, cooldown: 2.6, damage: 12, radius: 0, arcDeg: 0, token: 'none', weight: 3, phases: [1, 2, 3],
        projectile: { speed: 9, radius: 0.32, count: 5, spreadDeg: 44, life: 2.6, color: 0xb8ffc8 } },
      { id: 'atk.halo', kind: 'radial', minRange: 0, maxRange: 22, telegraph: 0.9, active: 0.1, recovery: 0.8, cooldown: 4.4, damage: 10, radius: 0, arcDeg: 0, token: 'none', weight: 2, phases: [1, 2, 3],
        projectile: { speed: 4.6, radius: 0.34, count: 16, spreadDeg: 360, life: 4.6, color: 0xb8ffc8 } },
      // One word, and the room carries it out (sim/decrees.ts). It never warns for less than its telegraph, nor for less than the walk takes.
      { id: 'atk.order', kind: 'order', minRange: 0, maxRange: 30, telegraph: 1.4, active: 0.15, recovery: 0.8, cooldown: 9, damage: 20, radius: 0, arcDeg: 0, token: 'none', weight: 6, phases: [1, 2] },
      { id: 'atk.two_orders', kind: 'order', minRange: 0, maxRange: 30, telegraph: 1.4, active: 0.15, recovery: 0.35, finalRecovery: 1.0, chain: 2, cooldown: 11, damage: 20, radius: 0, arcDeg: 0, token: 'none', weight: 6, phases: [3] },
      // Phase 2: the throne reels the player's projectiles in for the active window, then gives a thread back for each.
      { id: 'atk.reel', kind: 'reel', minRange: 0, maxRange: 30, telegraph: 1.0, active: 2.5, recovery: 0.5, cooldown: 8, damage: 8, radius: 7, arcDeg: 0, token: 'none', weight: 4, phases: [2, 3],
        projectile: { speed: 5, radius: 0.32, count: 14, spreadDeg: 360, life: 4, color: 0xb8ffc8 } },
      // Phase 3: the hand comes down from the throne, wrist, palm and fingers.
      { id: 'atk.grasp', kind: 'grasp', minRange: 0, maxRange: 30, telegraph: 1.1, active: 0.12, recovery: 0.9, cooldown: 5, damage: 26, radius: 6, arcDeg: 0, token: 'none', weight: 3, phases: [3] },
    ],
  },
  {
    // The Mantle: an 800-HP guard that chases. At 0 it falls open for a while and re-knits; it never dies from damage.
    id: 'enemy.sovereign_mantle', name: 'The Hollow Mantle', archetype: 'boss', shape: 'sovereignMantle',
    hp: 800, speed: 2.4, radius: 1.3, height: 3.8, poise: 300, armor: 0.1, resist: { fire: -0.2, nature: 0.2 },
    cost: 0, gold: 0, color: 0x241a28, accent: 0xb8ffc8, flying: false, preferredRange: [0, 2.6], knockbackResist: 1,
    boss: { rules: 'sovereign', title: 'The Hollow Sovereign', titleId: 'boss.hollow_sovereign', pair: 'enemy.sovereign', role: 'mantle' },
    attacks: [
      // The sweep throws the Mantle open for its recovery: the Crown can be hit then.
      { id: 'atk.mantle_sweep', kind: 'swipe', minRange: 0, maxRange: 3.6, telegraph: 0.8, active: 0.15, recovery: 1.2, cooldown: 3.2, damage: 20, radius: 4, arcDeg: 140, token: 'none', weight: 3, phases: [1, 2, 3], exposesCore: true },
      { id: 'atk.threadfall', kind: 'slam', minRange: 0, maxRange: 3, telegraph: 0.9, active: 0.1, recovery: 0.9, cooldown: 4, damage: 18, radius: 3, arcDeg: 0, token: 'none', weight: 2, phases: [1, 2, 3] },
      // It runs open and closes on whoever it meets, to see if they fit (sim/decrees.ts). Open afterwards either way.
      { id: 'atk.fitting', kind: 'fitting', minRange: 2.5, maxRange: 12, telegraph: 1.0, active: 1, recovery: 1.5, cooldown: 9, damage: 8, radius: 10, arcDeg: 0, token: 'none', weight: 4, phases: [2, 3], exposesCore: true },
    ],
  },
  // ---------------------------------------------------------------- The Void rift (content step C7c)
  {
    // Your Echo: the player's hero and Loom, cast back (bossRules.ts). The shape of each delivery is copied; the
    // numbers are its own (at most 16 per hit, telegraphs of 0.7 s or more), and the copied element never puts a
    // status on the player. It dashes after its casts and hesitates after every dash (its weak point).
    id: 'enemy.echo', name: 'Your Echo', archetype: 'boss', shape: 'echo',
    hp: 3000, speed: 3.6, radius: 0.5, height: 2.0, poise: 610, armor: 0.05, resist: {},
    cost: 0, gold: 150, color: 0x16141e, accent: 0xc8b0ff, flying: false, preferredRange: [5, 9], knockbackResist: 1,
    boss: { rules: 'echo' },
    attacks: [
      { id: 'atk.echo_bolts', kind: 'volley', minRange: 0, maxRange: 18, telegraph: 0.75, active: 0.1, recovery: 0.7, cooldown: 1.8, damage: 10, radius: 0, arcDeg: 0, token: 'none', weight: 1, phases: [1, 2, 3], mimic: 'projectile',
        projectile: { speed: 11, radius: 0.3, count: 5, spreadDeg: 9, life: 2.2, color: 0xc8b0ff } },
      { id: 'atk.echo_beam', kind: 'beamSweep', minRange: 0, maxRange: 10, telegraph: 0.9, active: 1.2, recovery: 0.9, cooldown: 3, damage: 13, radius: 10, arcDeg: 100, token: 'none', weight: 1, phases: [1, 2, 3], mimic: 'beam', strikeElement: null },
      { id: 'atk.echo_burst', kind: 'rootSlam', minRange: 0, maxRange: 22, telegraph: 0.9, active: 0.12, recovery: 0.9, cooldown: 3, damage: 14, radius: 2.2, arcDeg: 0, token: 'none', weight: 1, repeats: 3, phases: [1, 2, 3], mimic: 'explosion', strikeElement: null },
      { id: 'atk.echo_field', kind: 'rootSlam', minRange: 0, maxRange: 22, telegraph: 1.1, active: 0.12, recovery: 0.9, cooldown: 3, damage: 16, radius: 3.2, arcDeg: 0, token: 'none', weight: 1, repeats: 1, phases: [1, 2, 3], mimic: 'area', strikeElement: null },
      { id: 'atk.echo_wisps', kind: 'volley', minRange: 0, maxRange: 18, telegraph: 0.8, active: 0.1, recovery: 0.8, cooldown: 3, damage: 9, radius: 0, arcDeg: 0, token: 'none', weight: 1, phases: [1, 2, 3], mimic: 'summon',
        projectile: { speed: 4.5, radius: 0.36, count: 3, spreadDeg: 50, life: 4, color: 0xc8b0ff, homing: 1.3 } },
      { id: 'atk.echo_glyphs', kind: 'glyph', minRange: 0, maxRange: 18, telegraph: 0.8, active: 0.1, recovery: 0.9, cooldown: 3.5, damage: 14, radius: 1.6, arcDeg: 0, token: 'none', weight: 1, phases: [1, 2, 3], mimic: 'trap', glyphs: 3, strikeElement: null },
      { id: 'atk.echo_orbit', kind: 'spiral', minRange: 0, maxRange: 22, telegraph: 0.9, active: 2.0, recovery: 1.0, cooldown: 4, damage: 9, radius: 0, arcDeg: 0, token: 'none', weight: 1, phases: [1, 2, 3], mimic: 'orbital',
        projectile: { speed: 6, radius: 0.32, count: 3, spreadDeg: 120, life: 4, color: 0xc8b0ff } },
      { id: 'atk.echo_chain', kind: 'volley', minRange: 0, maxRange: 18, telegraph: 0.7, active: 0.1, recovery: 0.7, cooldown: 1.8, damage: 9, radius: 0, arcDeg: 0, token: 'none', weight: 1, phases: [1, 2, 3], mimic: 'chain',
        projectile: { speed: 14, radius: 0.26, count: 3, spreadDeg: 6, life: 1.6, color: 0xc8b0ff } },
      // It repeats what the player did (sim/habits.ts): the weapon carried, the way walked, the places thrown from.
      { id: 'atk.echo_weapon', kind: 'weapon', minRange: 0, maxRange: 7.5, telegraph: 0.7, active: 0.14, recovery: 0.25, finalRecovery: 0.9, chain: 2, cooldown: 4.5, damage: 14, radius: 0, arcDeg: 0, token: 'none', weight: 2.2, phases: [1, 2, 3], strikeElement: null },
      { id: 'atk.echo_steps', kind: 'steps', minRange: 0, maxRange: 30, telegraph: 0.9, active: 1, recovery: 0.8, cooldown: 8, damage: 14, radius: 0, arcDeg: 0, token: 'none', weight: 1.4, phases: [1, 2, 3], strikeElement: null },
      { id: 'atk.echo_hands', kind: 'hands', minRange: 0, maxRange: 30, telegraph: 0.9, active: 1, recovery: 0.8, cooldown: 7, damage: 9, radius: 0, arcDeg: 0, token: 'none', weight: 1.6, phases: [2, 3], strikeElement: null,
        projectile: { speed: 10, radius: 0.3, count: 3, spreadDeg: 14, life: 2.2, color: 0xc8b0ff } },
    ],
  },
];

export const ENEMY_BY_ID: ReadonlyMap<string, EnemyDef> = new Map(ENEMIES.map((e) => [e.id, e]));
/** Display title of a boss: a pair's shared title (and its text id) or the enemy's own name. */
export function bossTitleOf(def: EnemyDef): { name: string; id: string } {
  return { name: def.boss?.title ?? def.name, id: def.boss?.titleId ?? def.id };
}

export function getEnemy(id: string): EnemyDef {
  const e = ENEMY_BY_ID.get(id);
  if (!e) throw new Error(`Unknown enemy id: ${id}`);
  return e;
}

/** Elite affix: applied by data to any archetype in elite rooms. */
export const ELITE_AFFIX = { hpMul: 2.6, damageMul: 1.3, sizeMul: 1.25, goldMul: 3, poiseMul: 2 } as const;
