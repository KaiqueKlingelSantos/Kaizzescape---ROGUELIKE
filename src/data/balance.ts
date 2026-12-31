import type { Rarity } from './sigils';

/** Feel and combat tuning (see combat-feel-designer skill). All gameplay constants live here. */
export const FEEL = {
  accelTime: 0.07,
  decelTime: 0.05,
  dashDuration: 0.2,
  dashDistance: 5.2,
  dashInvuln: 0.24,
  dashRecharge: 0.9,
  inputBuffer: 0.15,
  strikeCooldown: 0.36,
  strikeReach: 2.3,
  strikeArcDeg: 120,
  strikeKnockback: 7,
  strikeManaPerHit: 5,
  playerRadius: 0.4,
  hurtInvuln: 0.5,
  hitStopCrit: 0.035,
  /** An explosion that connects, by its size: seconds at a radius of 1 m, and the most. */
  hitStopBlastPerMeter: 0.01,
  hitStopBlastMax: 0.04,
  hitStopBlastFrom: 1.6,
  /** A common foe falling. A plain hit has none: with one, a fight would stand still 3.5 % of the time (AUDITORIA.md, CMB-3). */
  hitStopKill: 0.02,
  hitStopKillElite: 0.07,
  hitStopReaction: 0.045,
  hitStopBossPhase: 0.16,
  hitStopBossKill: 0.16,
  hitStopRateLimit: 0.25,
} as const;

export const LOOM = {
  baseCastDelay: 0.16,
  baseRecharge: 0.45,
  minCastDelay: 0.05,
  spreadDeg: 2.5,
  maxSummons: 3,
} as const;

export const COMBAT = {
  enemyMeleeTokens: 2,
  enemyRangedTokens: 3,
  spawnPortalTime: 0.8,
  staggerTime: 0.55,
  bossStaggerTime: 1.6,
  reactionCooldown: 0.35,
  /** Part of an area reaction that reaches the foes around the one that set it off (that one takes all of it). */
  reactionSplash: 0.6,
  /** Seconds after a Steam Burst stun before steam can stun the same foe again. */
  steamStunPause: 1.6,
  /** Seconds a thawed foe cannot be frozen again (it is still chilled): Ice controls a fight, it does not end it. */
  freezeImmunity: 3,
  /** Shortest warning of a boss attack that phase 3 has sped up (an attack that is already shorter keeps its own). */
  bossMinTelegraph: 0.6,
  /** A boss that has another blow ready rarely repeats its last one: that one's weight is cut to this share. */
  bossRepeat: 0.2,
  /** Distances (m) beyond and within which an attack's `far` and `near` factors count. */
  bossFar: 6.5,
  bossNear: 4.5,
  shockArcTargets: 2,
  shockArcRange: 4.2,
  shockArcDamage: 0.45,
  detonateFuse: 0.45,
  detonateRadius: 2,
  detonateDamage: 0.6,
  splitDamage: 0.5,
  globalProjectileCap: 1800,
  /** Shards alive at once; a new ring replaces the oldest ones. Every live shard is drawn (render/fx.ts). */
  orbitalCap: 96,
  /** Fields and traps on the floor at once: past it the oldest field fades and the oldest armed trap goes off. */
  areaCap: 40,
  trapCap: 16,
} as const;

/** Limits and prices of the synergies that change what a spell does (docs/specs/LOOM_2.md §3; rules in sim/synergies.ts). */
export const SYNERGY = {
  /** Briar Conduit: part of the discharging hit that each rooted foe takes. */
  conduitDamage: 1,
  /** Gilded Blight: venom stacks taken, seconds between harvests. */
  harvestStacks: 5,
  harvestPause: 0.5,
  /** Nightfall Anchor: seconds between two blasts that swallow shots. */
  swallowPause: 1.5,
  /** Winter Briar: seconds rooted, part of a dash given back, seconds between two of those, pause per foe after the root. */
  thornRoot: 2,
  thornDash: 0.5,
  thornPause: 1,
  thornFoePause: COMBAT.freezeImmunity,
  /** Debt Current: most mana and the health one returning arc is worth. */
  returnMax: 8,
  returnHealth: 2,
  /** Ashen Mirror: part of the lance's damage per tick, seconds per tick, half width (m), lines alive at once. */
  lineDamage: 0.2,
  lineTick: 0.5,
  lineWidth: 0.45,
  maxLines: 3,
  /** Silent Command: how far from the aim a foe can stand and still be the target (m). */
  commandRadius: 4,
} as const;

export const ECONOMY = {
  sigilPrice: { common: 35, uncommon: 60, rare: 100, epic: 160, legendary: 240 } as Record<Rarity, number>,
  /** The middle rarity's price is also what a relic is worth in gold when none is left to give. */
  relicPrice: { common: 110, uncommon: 140, rare: 190, epic: 240, legendary: 300 } as Record<Rarity, number>,
  healPrice: 45,
  healFraction: 0.35,
  rarityWeightsByDepth: (depth: number): Record<Rarity, number> => ({
    common: Math.max(20, 60 - depth * 7),
    uncommon: 28 + depth * 1.5,
    rare: 9 + depth * 3,
    epic: 2 + depth * 1.5,
    legendary: depth >= 4 ? 1 + (depth - 4) : 0,
  }),
  echoesPerRoom: 2,
  echoesPerElite: 6,
  echoesForBoss: 35,
  /** Gold a fusion costs at a Fusion Loom (a fusion catalyst pays it instead). */
  fusionPrice: 50,
} as const;

export type ChestReward = 'sigil' | 'relic' | 'gold' | 'catalyst' | 'echoCache';

/**
 * What a treasure chest holds, weighted per floor (docs/specs/CONTENT_EXPANSION.md §3.4). Every chest
 * also spills `ROOMS.chestGold`; the `gold` outcome adds a bigger purse on top. Secret-room chests never
 * roll `gold` and draw sigils at rare or better.
 */
export const CHEST_REWARDS = {
  weightsByFloor: (floorIndex: number): Record<ChestReward, number> => ({
    sigil: 46,
    relic: 10 + floorIndex * 3,
    gold: Math.max(8, 20 - floorIndex * 3),
    catalyst: floorIndex >= 1 ? 12 : 8,
    echoCache: 10 + floorIndex * 2,
  }),
  /** Extra gold of the `gold` outcome (× gold multiplier). */
  purseGold: 70,
  /** Echoes in an Echo cache: base + per floor. */
  echoCacheBase: 8,
  echoCachePerFloor: 4,
} as const;

/** Room flow tuning (RoomDirector). */
/** Group fights (docs/specs/GROUP_FIGHTS.md): only worlds that name squads use these. */
export const ENCOUNTERS = {
  /** Times the plain encounter budget a wave of a world with squads may spend. */
  squadBudget: 1.8,
  /** A poor wave may still take any squad at most this much dearer than the world's cheapest, so it has a choice. */
  squadSlack: 2,
  /** Most foes one wave brings. */
  maxWave: 6,
} as const;

/** Things on the floor (docs/loot-overhaul/PILOTO.md §5): they land, then come to the hero. Reach: `ROOMS.magnetRadius`. */
export const PICKUPS = {
  /** Seconds after a drop before it can be drawn in or taken: the fall is seen. */
  settle: { gold: 0.65, heal: 0.5, mana: 0.45, boon: 0.5 },
  /** Seconds after a drop when it first touches the floor (0: it never does, it floats). */
  land: { gold: 0.34, heal: 0.4, mana: 0, boon: 0 },
  /** Speed (m/s) after `t` seconds of pull: start + gain × t², up to top, well over a running hero. */
  pull: { start: 2, gain: 46, top: 20 },
  /** How fast the flight bends toward the hero (1/s), growing by the second, so it curves in and never circles. */
  turn: { start: 8, gain: 60 },
  /** In a fight, a hero this many times the reach away has left it behind. */
  release: 1.5,
  /** Behind a wall it waits this long (s), then comes anyway: nothing is ever lost. */
  patience: 3,
  /** Coins of one pile set off this long after each other (s), in `lanes` turns: a stream, not a lump. */
  stagger: 0.045,
  lanes: 6,
  /** A purse is a handful from the first amount up and a hoard from the second (docs/loot-overhaul/LOOT_ART_DIRECTION.md). */
  purse: [14, 40],
  /** How much farther its coins are thrown, by size. */
  scatter: [0.85, 1.1, 1.6],
} as const;

export const ROOMS = {
  /** Distance inside the room bounds the player must reach before doors seal. */
  lockInset: 1.3,
  waveDelay: 0.7,
  spawnMinPlayerDistance: 4,
  interactRadius: 1.7,
  /** How much nearer (tiles) another thing must be to take the key hint over. */
  promptHold: 0.35,
  magnetRadius: 2.8,
  clearedMagnetRadius: 14,
  collectRadius: 0.6,
  bossIntroDelay: 1.4,
  bossTransition: 1.8,
  bossPortalDelay: 1.6,
  /** A boss lets go of its gold once its body is gone, before the way out opens. */
  bossSpoilsDelay: 1,
  shrineHpCost: 0.15,
  /** Seconds a paid shrine answers for before it shows what it gives (render/shrines.ts). */
  shrineAnswer: 0.9,
  roomGoldBase: 18,
  roomGoldPerDepth: 5,
  chestGold: 25,
  /** Seconds from the touch to the contents coming out; the bag has them at the touch. */
  chestOpening: 0.45,
  /** The knot that sets a sigil on a path (LOOM_2 §6) waits after this many cleared fights of a floor. */
  pathKnotAfter: 2,
  healRewardFraction: 0.25,
  /** Start-kit choices (spec HUB_AND_PROGRESSION D4b) stand in a row this far from the spawn, past the prompt radius. */
  kitOfferDistance: 2.6,
  kitOfferSpacing: 1.6,
  /** Least distance between a start-kit choice and the spawn, beyond the prompt radius. */
  kitOfferClearance: 0.3,
} as const;

/**
 * Multi-floor run tuning (docs/specs/CONTENT_EXPANSION.md §3.2). Floor index is 0-based. Regular enemies
 * and bosses scale with the floor. Bosses did not until the balance overhaul, and every world after the first was easier
 * than the one before it: what the hero gains between worlds outgrew them (docs/balance/AUDITORIA.md, C2).
 */
/** The Prison Heart, the boss-only final floor (docs/specs/CONTENT_EXPANSION.md, "Design for C7b"). */
export const HEART = {
  /** The antechamber's healing thread restores this fraction of max HP. */
  healFraction: 0.35,
} as const;

export const FLOORS = {
  /** Enemy max HP: × (1 + hpPerFloor × floorIndex). */
  hpPerFloor: 0.45,
  /** Enemy damage: × (1 + damagePerFloor × floorIndex). */
  damagePerFloor: 0.12,
  /** Boss max HP: × (1 + bossHpPerFloor × floorIndex). Gentler than their servants': a longer fight is not a better one. */
  bossHpPerFloor: 0.15,
  /**
   * The Traversal opens once every world has fallen, to heroes with the upgrades and the arsenal of all six: its first
   * floor is as hard as the third portal, and pays like it.
   */
  traversalTier: 2,
  /** Gold dropped by enemies: × (1 + goldPerFloor × floorIndex). */
  goldPerFloor: 0.25,
  /** Everything on sale and the Fusion Loom: × (1 + pricePerFloor × floorIndex), so a purse that grows still has to choose. */
  pricePerFloor: 0.2,
  /** Loot rarity rolls treat a room as this much deeper per floor. */
  lootDepthPerFloor: 2,
  /** Fraction of missing HP restored when the player steps onto the next floor. */
  healOnArrive: 0.4,
  /** Share of max HP a second life starts with. */
  secondLife: 0.5,
  /** Echoes for every floor completed (on top of rooms, elites and bosses). */
  echoesPerFloor: 12,
} as const;

/**
 * Enemy and boss rule tuning for the biome content steps (docs/specs/CONTENT_EXPANSION.md §3.2–3.3).
 * Attack timelines live in `data/enemies.ts`; these are the numbers of the rules around them.
 */
export const ENEMY_RULES = {
  /** Seconds a foe (never a boss or a healer) holds its distance with a wall between it and the hero before it comes around. */
  patience: 3,
  /** Enemies spawned by a death split (Vertebra Crawler) skip the portal but keep a short grace. */
  splitGrace: 0.75,
  splitSpread: 0.7,
  /** Echo Thief: flees once it holds Echoes, vanishes after `escapeTime`; killing it returns `refundMul` ×. */
  thiefEscapeTime: 9,
  thiefFleeRange: [9, 14] as readonly [number, number],
  thiefFleeSpeedMul: 1.15,
  thiefRefundMul: 2,
  /** Standard-Bearer: allies within `radius` m of its planted banner deal `damageMul` × damage and move `speedMul` × faster; the rally lingers `linger` s.
   * The banner stands `bannerLife` s, `plantAhead` m in front; meanwhile the bearer fights with the pole, at `fightRange`. */
  rally: { radius: 5, damageMul: 1.25, speedMul: 1.15, linger: 0.3, bannerLife: 9, plantAhead: 0.7, fightRange: [0, 1.7] as readonly [number, number] },
  /** Gear Executioner: charge speed (m/s); the charge stops one step before a wall. */
  chargeSpeed: 11,
  /** Bloodletter Gargoyle: latch length, drain per tick and tick interval, damage that knocks it off, dive lockout after. */
  latch: { duration: 4, drainPerTick: 2, tickInterval: 0.5, breakDamage: 12, cooldown: 3 },
  /** Wandering Glyph: resist to the element it has adopted (the last direct player hit that carried one). */
  adoptResist: 0.8,
  /** Prismatic Sentinel: beam width (m) and the step used to trace reflections off crystal obstacles. */
  prism: { width: 0.6, traceStep: 0.1 },
  /**
   * Glyph traps (Faceless Scribe, the Archivist's copy of a trap): a drawn glyph arms after `arm` s and lies for
   * `life` s; the player entering `trigger` m starts a `fuse` s fuse (telegraphed), then it strikes its blast radius.
   * Glyphs are drawn `spacing` m apart across the player's position; one caster keeps at most `maxPerOwner`.
   */
  glyph: { arm: 0.6, life: 8, trigger: 1, fuse: 0.45, spacing: 1.8, maxPerOwner: 6 },
  /**
   * Inverse Shard: during the implode windup a player within `pullRadius` m is drawn in at `pullSpeed` m/s (never during
   * a dash). The pull stays below every hero's move speed (a test checks it), so walking out always works.
   */
  implode: { pullRadius: 5, pullSpeed: 2.6 },
  /** Light Devourer: swallows matching player projectiles within body radius + `reach`; at most `maxCharges` charges. */
  swallow: { reach: 0.9, maxCharges: 5 },
  /**
   * Unthreaded Weaver: every `interval` s it threads up to `maxLinks` allies within `radius` m for `duration` s; a link
   * breaks beyond `breakRange` m. A linked ally hit by the player keeps `keep` of the damage; the rest is split evenly
   * among the other living allies on the same thread.
   */
  link: {
    interval: 5, duration: 6, radius: 7, breakRange: 10, maxLinks: 3, keep: 0.5,
    /** An ally under `below` of its health is drawn in at `speed` m/s to `to` m from her, for `time` s at most, one every `every` s. */
    tug: { below: 0.4, speed: 5, to: 2, time: 1.6, every: 3 },
  },
  /** Broken Hourglass: a `radius` m time bubble for `life` s; inside, the player moves × `moveMul` and player projectiles fly × `projectileMul`. */
  /** ... and as it ends, its sand falls in the whole circle, warned `sandWarn` s (a slowed hero still walks out from the middle). */
  bubble: { radius: 3, life: 5, moveMul: 0.55, projectileMul: 0.5, maxPerOwner: 2, sandWarn: 1.2, sandDamage: 10 },
  /**
   * Lantern Stag's Mend: allies (never itself, never a boss) within the attack's radius heal `healFraction` of their max
   * HP when the windup ends; it only starts while one of them is below `woundedBelow` of its max HP. Damage taken during
   * the windup adding up to `interruptFraction` of its max HP (DoT × `dotWeight`), or any stagger, stun or freeze,
   * cancels it: the stag staggers `interruptStagger` s and the Mend goes on its full cooldown.
   */
  mend: { healFraction: 0.3, woundedBelow: 0.9, interruptFraction: 0.2, dotWeight: 0.5, interruptStagger: 1 },
  /** Barkhide's slam: `count` roots `step` m apart from `after` m past the slam's edge, each warned `warn` s, `every` s apart; together they hurt once. */
  rootRow: { count: 4, step: 1.35, after: 0.3, radius: 0.95, warn: 0.55, every: 0.1, damage: 10 },
  /** Drowned Lamplighter: the beam drops wet `every` s, at one of `at` m from it; it slows the hero for `life` s, at most `max` on the floor. */
  wet: { radius: 0.9, life: 3, moveMul: 0.7, max: 12, every: 0.17, at: [2.6, 4.3, 6] as readonly number[] },
  /** Sporecaster: a spore where the hero stood pulses `pulses` times, `every` s apart, each warned `warn` s. */
  spore: { radius: 1.3, warn: 0.9, every: 1.2, pulses: 2, damage: 6, maxPerOwner: 2 },
  /** Bibliophage: its belly starts this full, takes `fill` s to fill, and fills only while at most `birds` of its birds fly. */
  belly: { start: 0.6, fill: 6, birds: 2 },
  /** Hollow Shaman: the circles that show where the called come up (m). */
  shownRadius: 0.75,
  /** Vertebra Crawler: how wide the lash is as it turns (rad): ahead of its line and behind it. */
  lash: { ahead: 0.12, behind: 0.5 },
  /** Where common enemies stand around the hero and when they may strike (sim/tactics.ts). `near`: how much farther than its stand one may be to walk to it (m). */
  tactics: {
    near: 6,
    /** A called mate has `answer` s to begin, `beat` s after the call; after an answer the pack holds `breath` s. */
    pack: { answer: 0.5, beat: 0.08, breath: 0.6 },
    /** Behind is more than `behindDeg` from the aim. Watched for `watched` s it fades for `veil` s at `veilSpeed` ×; after `patience` s it attacks from anywhere. Hit in the shadow: `daze` s. */
    flank: { radius: 4.2, behindDeg: 70, watched: 2.5, veil: 1.4, veilSpeed: 1.6, patience: 6, daze: 0.8 },
    surround: { radius: 3, patience: 1.2 },
    /** Behind an ally `least` to `most` m from the hero, `behind` m farther than it, never nearer than `radius`. */
    cover: { least: 1.5, most: 11, behind: 2.2, radius: 6.5 },
  },
} as const;

export const BOSS_RULES = {
  warden: {
    /**
     * Rootwall: a line of roots across the arena through its center (alternating north–south and east–west) with one
     * `gap`-tile opening never within `gapDoorClearance` tiles of a door. It stands `life` s. A player on the line when it
     * rises takes the attack's damage and is shoved `shoveMargin` m clear of it; tiles under an actor rise once it leaves.
     */
    rootwall: { gap: 3, gapDoorClearance: 3, life: 7, shoveMargin: 0.05 },
    /**
     * Phase 3 (uprooted): a root patch every `spacing` m it moves, `radius` m, lasting `life` s, at most `max` (the oldest
     * withers first), never within `doorClearance` tiles of a door. A patch hurts and slows the player as the biome hazard.
     */
    trail: { spacing: 0.9, radius: 0.7, life: 4, max: 24, doorClearance: 3 },
    /**
     * Hunting root: `count` eruptions `step` m apart, one every `every` s, each warned `warn` s. The furrow turns toward the
     * player by at most `turnDeg` a step. From phase `twinPhase` on two of them leave `spreadDeg` to either side.
     */
    hunt: { count: 11, step: 1.3, every: 0.17, warn: 0.6, turnDeg: 13, twinPhase: 2, spreadDeg: 38 },
    /**
     * The last lantern: `waves` waves of `spokes` strips, the first warned `first` s, the next ones `every` s, each turned half
     * a gap from the one before. The first comes `after` s after he tears free.
     */
    lanterns: { waves: 3, spokes: 8, first: 1.3, every: 1.0, after: 4 },
  },
  morvane: {
    /** Impacts remembered for the phase-3 echo (oldest dropped first). */
    echoMarks: 6,
    /** Delay between replayed strikes, and the telegraph of each replayed strike. */
    echoStagger: 0.3,
    echoTelegraph: 1.0,
    /** The bell's two voices: speed (m/s), thickness of the wave (m) and share of the toll's damage. */
    voices: { low: { speed: 4.6, width: 1.25, damage: 1 }, high: { speed: 9, width: 0.5, damage: 0.7 } },
    /** One phrase per phase: when each toll sounds (s) and in which voice. */
    phrases: [
      [[0, 'high'], [0.5, 'high'], [1.1, 'low']],
      [[0, 'high'], [0.6, 'low'], [1.7, 'high'], [2.2, 'high'], [2.9, 'low']],
      [[0, 'low'], [1.1, 'high'], [2.3, 'high'], [2.8, 'high'], [3.4, 'low']],
    ] as ReadonlyArray<ReadonlyArray<readonly [at: number, voice: 'low' | 'high']>>,
    /** The gaps walk this far per toll; a high toll that catches a low one within `reach` m opens where that one does. */
    turnDeg: 30,
    reach: 16,
    /** The bell lies at the end of its chain for `back` s, then comes back for this much damage. */
    chain: { back: 0.9, damage: 14 },
    /** Bands of the resonance (m), the time between two beats (s) and how many there are (one more in phase 3). */
    resonance: { band: 2.4, beat: 1.05, beats: 3 },
    /** The hush opens `nearDeg` to `farDeg` to one side of the player; the first comes `after` s into phase 3. */
    hush: { nearDeg: 50, farDeg: 110, after: 4 },
  },
  waxTwins: {
    /** Both twins must be put out within this many seconds of each other. */
    snuffWindow: 5,
    /** A twin left alone relights with this fraction of its max HP. */
    relightFraction: 0.35,
    /** Wax wall: tiles per wall and how long they stand. */
    wallLength: 7,
    wallLife: 6,
    /** Phase 2+: a slowing wax puddle forms near the player every `puddleInterval` s, warned for `puddleWarn` s. */
    puddleInterval: 4.5,
    puddleWarn: 1.1,
    puddleMaxFraction: 0.3,
    /** Phase 3: the twins stand back to back this far from the room center. */
    fuseOffset: 0.95,
    /** Wax her fire touches stands `time` s more, then bursts along its whole length, `width` m across. */
    burn: { time: 0.9, width: 2, damage: 10 },
    /** The corridor: each wall stands `aside` m from the player and is `length` m long; her jet must begin within `cue` s. */
    channel: { aside: 2.2, length: 6, life: 5, cue: 2.5 },
    /** The candle's turn: `count` screens `length` m long rise `radius` m from her, the first before the player. */
    screens: { count: 3, radius: 4.2, length: 3.4, life: 8 },
  },
  hemora: {
    /** Ice hits that break her guard, the window between two of them, and the minimum time between breaks. */
    coagulateHits: 5,
    coagulateWindow: 4,
    breakCooldown: 8,
    /** A guard break staggers her for `breakStagger` s and exposes her core for `breakCore` s. */
    breakStagger: 1.4,
    breakCore: 3.5,
    /** Nearer than this (m) she answers a parried hit with the blade, farther with a lunge; the answer leaves her this long to rest (s). */
    riposteRange: 3.4,
    counterRest: 0.5,
    /** The rain falls beyond `radius` m of where she called it, for `time` s, and burns every `every` s. */
    rain: { radius: 6.2, time: 6, every: 0.7 },
    /**
     * The nine watches: her own blows in this order (`blade` is the riposte up close and the lunge farther off), `rest` s
     * between them. The first time comes `after` s into phase 3. Only ice cuts them short.
     */
    watches: { score: ['blade', 'blade', 'crescents', 'blade', 'blade', 'crescents', 'blade', 'blade', 'ninth'] as const, rest: 0.12, after: 3 },
    /** She does not duel whom she cannot reach: lost for this long (s), she walks to the player and only the hounds go ahead. */
    seek: 1,
    /** Walking to the player she parts the blood walls within `reach` m of her body, in `time` s. */
    part: { reach: 0.35, time: 0.3 },
    /** Phase 2: Blood Hounds formed from the cape. */
    hounds: 3,
    /**
     * Phase 3 maze: square rings (Chebyshev distance from the arena center) with openings `gapHalf` tiles to each
     * side of a ring's midline, the inner ring turned 90° from the outer one. Shrink steps turn the floor beyond
     * `beyond` tiles into Bloodfont after `warn` s; the inner ring falls with the second step.
     */
    maze: { rings: [7, 4] as readonly number[], gapHalf: 1, doorClearance: 2.5, warn: 2.5, steps: [{ at: 8, beyond: 7 }, { at: 16, beyond: 5 }] as ReadonlyArray<{ at: number; beyond: number }> },
  },
  archivist: {
    /**
     * Grimoire reads: damage dealt during a read's windup fills the grimoire; at `interruptFraction` of its max HP
     * the read is interrupted (stagger `interruptStagger` s, core exposed `interruptCore` s). DoT counts × `dotWeight`.
     * The Storm school's strikes are called when the read ends, each telegraphed `strikeTelegraph` s.
     */
    interruptFraction: 0.04,
    dotWeight: 0.5,
    interruptStagger: 1.5,
    interruptCore: 3,
    strikeTelegraph: 0.9,
    /** The last page torn: the Archivist rests and writes the book again, its core open longer. */
    blank: { rest: 3.2, core: 4.2 },
    /** Phase 2: the footnote after a read, how long it warns and how much shorter it is. */
    note: { warn: 0.8, bolts: 3, shards: 8, lines: 3 },
    /** The Storm page: ruled lines this far apart; the second set, across, is called `second` s after the first. */
    ruled: { count: 5, apart: 3.4, width: 1.4, second: 0.75 },
    /** The correction starts this far behind a running player (m). */
    correction: { behind: 3 },
    /**
     * The turned page: speed (m/s), depth of what it hits, width of each hole; a hole always opens between `least` and
     * `near` m from the player (going, coming back), and coming back is warned for `back` s.
     */
    page: { speed: 8, thick: 0.9, gap: 3.6, least: 2.4, near: [7, 5], back: 1.1 },
    /**
     * Phase 3 shelves: `count` lines of `length` wall tiles that step `step` tiles sideways every `interval` s
     * (warned `warn` s before), between `inner` and `outer` tiles from the arena center.
     */
    shelves: { count: 3, length: 3, step: 2, interval: 4, warn: 0.8, inner: 3, outer: 7, doorClearance: 2.5 },
  },
  unraveler: {
    /** Cut: line width (m) and the door clearance (tiles) its chasm keeps. */
    cutWidth: 1.0,
    /** From this phase on the single cut goes where the player is running, as the second of the twin cut always does. */
    measures: 2,
    cutDoorClearance: 2.5,
    /** Phase 2: a cross of chasm `width` tiles wide through the arena center, warned `warn` s, clear of the door by `doorClearance` tiles. */
    cross: { width: 2, warn: 1.5, doorClearance: 3 },
    /** The passage comes out of a seam `near` m from the player, `ideal` if it can, which stirs `sign` s before. */
    passage: { near: [2.2, 6], ideal: 3, sign: 0.5 },
    /** The patch: (2 half + 1) tiles a side inside its outline, back `life` s after it falls. */
    patch: { half: 2, life: 4 },
    /** The drawn stitch: needs `least` open cuts, pulls at most `max`, and takes whoever is within `reach` m of one. */
    stitch: { least: 2, max: 4, reach: 1.3 },
    /** A dash that would end over the chasm carries on for at most `dashCarry` m to reach ground. */
    dashCarry: 3,
    /** With the start of the dash gone too, ground is looked for around it: up to `radius` m, in `directions` directions. */
    groundSearch: { radius: 8, directions: 24 },
    /** Phase 3 sever: the marked Loom slot is cut for `duration` s; skipped while fewer than `minFilled` slots hold a sigil. */
    sever: { duration: 10, minFilled: 2 },
  },
  sovereign: {
    /** The Mantle at 0 guard falls open for `openTime` s (inert, immune; the Crown is open with its core exposed), then re-knits. */
    openTime: 5,
    /** Then it knits itself for this long (s): whole, and nothing hurts it. */
    knit: 1.5,
    /**
     * An order: how far (m) the safe place of "Stay" and "Come" reaches, and the forbidden one of "Out" (which always leaves `edge` m
     * of room around it). Whoever obeys has `react` s and then the walk at `pace` of their speed, `spare` m past the line; no order
     * takes longer than `longest` s. The Crown goes to its seat at `seat` m/s.
     */
    order: { stay: 2.6, come: 3, go: 6.5, edge: 1.6, react: 0.6, pace: 0.87, spare: 0.4, longest: 3.2, seat: 12 },
    /** The robe's fitting: runs at `speed` m/s, holds for `hold` s, hurts as it closes and as it opens; `tugs` presses of Dash get out before that. */
    fitting: { speed: 16, hold: 1.2, close: 8, open: 12, tugs: 3, throwTo: 2.6, grace: 0.6 },
    /** The hand: palm radius (m), and each finger's length, width (m) and angle from the way it points (degrees). */
    hand: { palm: 1.4, length: 4.6, width: 0.9, fingers: [-84, -36, -12, 12, 36] },
    /**
     * Phase 2 throne (hangs `height` m over the arena center, blocks nothing). Reel: player projectiles within
     * `reelRadius` m turn toward it at `reelTurn` per second (speed kept, capped at `reelMaxSpeed` m/s) and are absorbed
     * within `absorbRadius` m.
     */
    throne: { height: 2.6, /** Drawn that much lower (m) while an order lasts. */ sits: 1.75, reelRadius: 7, reelTurn: 5, reelMaxSpeed: 16, absorbRadius: 1.0, /** Threads given back: one a spell swallowed, up to `backMost`, `backWarn` s after the reel. */ backMost: 14, backWarn: 0.9 },
    /** Phase 3 hand: the outermost open ring closes `first` s into the phase, then every `interval` s, warned `warn` s; at most `max` rings. */
    close: { first: 1, interval: 6, warn: 1.5, max: 5 },
  },
  echo: {
    /** Repertoire entries kept from one Loom (one per compiled cast node, in cast order). */
    maxEntries: 6,
    /**
     * The dash after a cast (every `cooldown` s): `distance` m in `duration` s, sideways to the player, immune.
     * A dash shorter than `minDistance` (no room either side) is not taken.
     */
    dash: { distance: 4.5, duration: 0.2, cooldown: 3, minDistance: 2 },
    /** The player's weapon: from up to `from` m it comes in first, to `near` of its reach, at `speed` m/s; the ground it will cover is shown as it sets off, and the warning is that much longer. */
    weapon: { from: 7.5, near: 0.7, speed: 24 },
    /** Seconds it stands still after every dash: no attacks, core exposed (+60%). */
    hesitate: 0.8,
    /** Phase 3: it copies a player dash `delay` s later, at most once per `minGap` s. */
    mirror: { delay: 0.25, minGap: 1 },
    /** The way the player came: the last `seconds` of it, run at `speed` m/s; under `least` m, or starting less than `clear` m from them, there is nothing to repeat. */
    steps: { seconds: 2.6, speed: 14, least: 3, clear: 2, /** It is at the start this long (s) before it runs. */ rise: 0.45 },
    /**
     * Places the player threw or struck from: up to `max`, `apart` m from one another, `clear`..`far` m from the player, not
     * older than `memory` s. Their gaps are the player's own, kept within `beat`. Each shows where it throws `aim` s before
     * it does; one the player comes within `touch` m of comes apart.
     */
    hands: { max: 3, least: 2, apart: 2, clear: 2.5, far: 13, memory: 14, beat: [0.15, 0.6], aim: 0.45, touch: 1.3, lineLength: 4, lineWidth: 0.7 },
    /**
     * It aims where the player is heading: the way they have been going (evened over `over` s) followed for this share of the
     * time its blow takes to arrive, by phase; never more than `most` m ahead. A curve is followed too, up to `bend` rad/s.
     */
    foresee: { over: 0.5, share: [0.6, 0.85, 1], most: 6, bend: 2 },
    /** Phase 3: it stands as far off as the player has (evened over `over` s), within `range` m, `slack` m either way. */
    keep: { over: 2.5, range: [2.5, 9], slack: 0.8 },
    /** Achievement that opens the rift (the Hollow Sovereign defeated in any run). */
    unlockAchievement: 'ach.sovereign_slain',
  },
} as const;
