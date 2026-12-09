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
  hitStopKillElite: 0.07,
  hitStopReaction: 0.045,
  hitStopBossPhase: 0.16,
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
  shockArcTargets: 2,
  shockArcRange: 4.2,
  shockArcDamage: 0.45,
  detonateFuse: 0.45,
  detonateRadius: 2,
  detonateDamage: 0.6,
  splitDamage: 0.5,
  globalProjectileCap: 1800,
} as const;

export const ECONOMY = {
  sigilPrice: { common: 35, uncommon: 60, rare: 100, epic: 160, legendary: 240 } as Record<Rarity, number>,
  relicPrice: 140,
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
export const ROOMS = {
  /** Distance inside the room bounds the player must reach before doors seal. */
  lockInset: 1.3,
  waveDelay: 0.7,
  spawnMinPlayerDistance: 4,
  interactRadius: 1.7,
  magnetRadius: 2.8,
  clearedMagnetRadius: 14,
  collectRadius: 0.6,
  bossIntroDelay: 1.4,
  bossTransition: 1.8,
  bossPortalDelay: 1.6,
  shrineHpCost: 0.15,
  roomGoldBase: 18,
  roomGoldPerDepth: 5,
  chestGold: 25,
  healRewardFraction: 0.25,
} as const;

/**
 * Multi-floor run tuning (docs/specs/CONTENT_EXPANSION.md §3.2). Floor index is 0-based. Regular enemies
 * scale with the floor; bosses carry their own per-floor stats in data and are not scaled again.
 */
export const FLOORS = {
  /** Enemy max HP: × (1 + hpPerFloor × floorIndex). */
  hpPerFloor: 0.45,
  /** Enemy damage: × (1 + damagePerFloor × floorIndex). */
  damagePerFloor: 0.12,
  /** Gold dropped by enemies: × (1 + goldPerFloor × floorIndex). */
  goldPerFloor: 0.25,
  /** Loot rarity rolls treat a room as this much deeper per floor. */
  lootDepthPerFloor: 2,
  /** Fraction of missing HP restored when the player steps onto the next floor. */
  healOnArrive: 0.4,
  /** Echoes for every floor completed (on top of rooms, elites and bosses). */
  echoesPerFloor: 12,
} as const;

/**
 * Enemy and boss rule tuning for the biome content steps (docs/specs/CONTENT_EXPANSION.md §3.2–3.3).
 * Attack timelines live in `data/enemies.ts`; these are the numbers of the rules around them.
 */
export const ENEMY_RULES = {
  /** Enemies spawned by a death split (Vertebra Crawler) skip the portal but keep a short grace. */
  splitGrace: 0.75,
  splitSpread: 0.7,
  /** Echo Thief: flees once it holds Echoes, vanishes after `escapeTime`; killing it returns `refundMul` ×. */
  thiefEscapeTime: 9,
  thiefFleeRange: [9, 14] as readonly [number, number],
  thiefFleeSpeedMul: 1.15,
  thiefRefundMul: 2,
} as const;

export const BOSS_RULES = {
  morvane: {
    /** Impacts remembered for the phase-3 echo (oldest dropped first). */
    echoMarks: 6,
    /** Delay between replayed strikes, and the telegraph of each replayed strike. */
    echoStagger: 0.3,
    echoTelegraph: 1.0,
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
  },
} as const;
