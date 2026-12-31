import { BOSS_RULES, ECONOMY, FLOORS } from '../data/balance';
import { CHARACTERS } from '../data/characters';
import { getRelic, setProgress, type StatModifier } from '../data/relics';
import { SIGIL_BY_ID } from '../data/sigils';
import type { RunState } from '../sim/run';
import type { Profile, RunRecord } from '../save/save';

/**
 * Meta progression: the Weaver's Constellation (permanent nodes bought with Echoes), achievements
 * (designed to map 1:1 to Steam achievements once owner credentials exist), Echo rewards and unlocks.
 * Pure functions over the Profile so every rule is unit-testable.
 */
export interface ConstellationNode {
  id: string;
  name: string;
  description: string;
  cost: number;
  requires: string[];
  modifiers?: StatModifier[];
  unlockSigils?: string[];
  /** Layout for the skill-tree screen (0–100 range). */
  x: number;
  y: number;
}

export const CONSTELLATION: ConstellationNode[] = [
  { id: 'node.kindled', name: 'Kindled Thread', description: '+10 max health.', cost: 10, requires: [], modifiers: [{ stat: 'maxHp', op: 'add', value: 10 }], x: 50, y: 88 },
  { id: 'node.flow', name: 'Flowing Mana', description: '+12% mana regeneration.', cost: 15, requires: ['node.kindled'], modifiers: [{ stat: 'manaRegen', op: 'mul', value: 1.12 }], x: 30, y: 72 },
  { id: 'node.edge', name: 'Keen Edge', description: '+4% critical chance.', cost: 15, requires: ['node.kindled'], modifiers: [{ stat: 'critChance', op: 'add', value: 0.04 }], x: 70, y: 72 },
  { id: 'node.vigor', name: "Weaver's Vigor", description: '+15 max health.', cost: 25, requires: ['node.kindled'], modifiers: [{ stat: 'maxHp', op: 'add', value: 15 }], x: 50, y: 66 },
  { id: 'node.fleet', name: 'Fleet Step', description: '+6% movement speed.', cost: 20, requires: ['node.flow'], modifiers: [{ stat: 'moveSpeed', op: 'mul', value: 1.06 }], x: 12, y: 57 },
  { id: 'node.wisp', name: 'Familiar Spark', description: 'Unlocks the Wisp Familiar sigil.', cost: 30, requires: ['node.flow'], unlockSigils: ['sigil.wisp_familiar'], x: 36, y: 50 },
  { id: 'node.orbit', name: 'Circling Shards', description: 'Unlocks the Orbit Shards sigil.', cost: 30, requires: ['node.edge'], unlockSigils: ['sigil.orbit_shards'], x: 66, y: 50 },
  { id: 'node.umbral', name: 'Umbral Thread', description: 'Unlocks the Umbral (Shadow) sigil.', cost: 35, requires: ['node.edge'], unlockSigils: ['sigil.element.shadow'], x: 84, y: 56 },
  { id: 'node.radiant', name: 'Radiant Thread', description: 'Unlocks the Radiant (Light) sigil.', cost: 35, requires: ['node.vigor'], unlockSigils: ['sigil.element.light'], x: 50, y: 44 },
  { id: 'node.gilded', name: 'Gilded Pockets', description: '+15% gold found.', cost: 20, requires: ['node.fleet'], modifiers: [{ stat: 'goldMul', op: 'mul', value: 1.15 }], x: 8, y: 37 },
  { id: 'node.dash', name: 'Third Stride', description: '+1 dash charge.', cost: 80, requires: ['node.fleet'], modifiers: [{ stat: 'dashCharges', op: 'add', value: 1 }], x: 18, y: 22 },
  { id: 'node.echo', name: 'Resonant Loom', description: 'Unlocks Echo and Elemental Conversion.', cost: 50, requires: ['node.wisp'], unlockSigils: ['sigil.echo', 'sigil.conversion'], x: 36, y: 32 },
  { id: 'node.sanguine', name: 'Sanguine Thread', description: 'Unlocks the Sanguine (Blood) sigil.', cost: 45, requires: ['node.umbral'], unlockSigils: ['sigil.element.blood'], x: 88, y: 36 },
  { id: 'node.gravity', name: 'Gravity Thread', description: 'Unlocks the Gravity sigil.', cost: 45, requires: ['node.radiant', 'node.orbit'], unlockSigils: ['sigil.element.gravity'], x: 64, y: 30 },
  { id: 'node.triple', name: 'Threefold Weave', description: 'Unlocks the Triple Cast sigil.', cost: 70, requires: ['node.echo'], unlockSigils: ['sigil.triple_cast'], x: 44, y: 14 },
  { id: 'node.totem', name: 'Rooted Ward', description: 'Unlocks the Bramble Totem sigil.', cost: 40, requires: ['node.wisp'], unlockSigils: ['sigil.bramble_totem'], x: 22, y: 43 },
  { id: 'node.meteor', name: 'Falling Stars', description: 'Unlocks Meteor Rune, Gravity Well and Inward Pull.', cost: 60, requires: ['node.gravity'], unlockSigils: ['sigil.meteor_rune', 'sigil.gravity_well', 'sigil.inward_pull'], x: 76, y: 16 },
  { id: 'node.tithe', name: 'Crimson Tithe', description: 'Unlocks the Blood Tithe sigil.', cost: 50, requires: ['node.sanguine'], unlockSigils: ['sigil.blood_tithe'], x: 91, y: 20 },
  { id: 'node.second', name: 'Second Weave', description: 'Once per run, return from death with half health.', cost: 120, requires: ['node.triple', 'node.gravity'], modifiers: [{ stat: 'revives', op: 'add', value: 1 }], x: 60, y: 7 },
];

export const NODE_BY_ID: ReadonlyMap<string, ConstellationNode> = new Map(CONSTELLATION.map((n) => [n.id, n]));

export type NodeState = 'owned' | 'available' | 'locked';

export function nodeState(profile: Profile, node: ConstellationNode): NodeState {
  if (profile.constellation.includes(node.id)) return 'owned';
  return node.requires.every((r) => profile.constellation.includes(r)) ? 'available' : 'locked';
}

/** Buys a node if affordable and its prerequisites are owned. Returns false otherwise (no change). */
export function buyNode(profile: Profile, id: string): boolean {
  const node = NODE_BY_ID.get(id);
  if (!node || nodeState(profile, node) !== 'available' || profile.echoes < node.cost) return false;
  profile.echoes -= node.cost;
  profile.constellation.push(id);
  profile.newlyBought.push(id);
  return true;
}

export function metaModifiers(profile: Profile): StatModifier[] {
  return profile.constellation.flatMap((id) => NODE_BY_ID.get(id)?.modifiers ?? []);
}

export function metaUnlockedSigils(profile: Profile): string[] {
  return profile.constellation.flatMap((id) => NODE_BY_ID.get(id)?.unlockSigils ?? []);
}

// ------------------------------------------------------------------ characters
export function characterUnlocked(profile: Profile, id: string): boolean {
  return profile.unlockedCharacters.includes(id);
}

export function buyCharacter(profile: Profile, id: string): boolean {
  const ch = CHARACTERS.find((c) => c.id === id);
  if (!ch || characterUnlocked(profile, id) || ch.unlock.kind !== 'echoes' || profile.echoes < ch.unlock.cost) return false;
  profile.echoes -= ch.unlock.cost;
  profile.unlockedCharacters.push(id);
  return true;
}

// ------------------------------------------------------------------ achievements
export interface RunFacts {
  run: RunState;
  victory: boolean;
  secretsFound: number;
  flawlessRooms: number;
  shrinesAccepted: number;
  maxGold: number;
  loomFilled: boolean;
  /** Enemy ids met and biomes whose secret room was found, for the codex (absent: none noted). */
  creaturesMet?: readonly string[];
  secretBiomes?: readonly string[];
  /** Traces found (data/traces.ts), with their marks. */
  traces?: readonly string[];
  /** Every boss killed, the secret ones included (`run.bossesDefeated` holds floor bosses only). */
  bossesFelled?: readonly string[];
  /** The enemy that undid the hero, if one did. */
  felledBy?: string;
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  echoes: number;
  /** Evaluated at the end of every run against the updated profile. */
  test: (f: RunFacts, p: Profile) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'ach.first_thread', name: 'First Thread', description: 'Clear a room.', echoes: 5, test: (f) => f.run.roomsCleared >= 1 },
  { id: 'ach.warden_slain', name: 'Rootbreaker', description: 'Defeat Thornveil, the Rootbound Warden.', echoes: 25, test: (f) => f.run.bossesDefeated.includes('enemy.warden') },
  { id: 'ach.archivist_slain', name: 'Closed Book', description: 'Defeat the Archivist of a Thousand Hands.', echoes: 30, test: (f) => f.run.bossesDefeated.includes('enemy.archivist') },
  { id: 'ach.sovereign_slain', name: 'Empty Throne', description: 'Defeat the Hollow Sovereign.', echoes: 50, test: (f) => f.run.bossesDefeated.includes('enemy.sovereign') },
  { id: 'ach.reactionary', name: 'Chain Reaction', description: 'Trigger 25 elemental reactions in one run.', echoes: 10, test: (f) => f.run.reactions >= 25 },
  { id: 'ach.untouched', name: 'Untouched', description: 'Clear a combat room without taking damage.', echoes: 10, test: (f) => f.flawlessRooms >= 1 },
  { id: 'ach.full_loom', name: 'Full Loom', description: 'Weave a sigil into every Loom slot.', echoes: 5, test: (f) => f.loomFilled },
  { id: 'ach.hoarder', name: 'Hoarder', description: 'Hold 300 gold at once.', echoes: 10, test: (f) => f.maxGold >= 300 },
  { id: 'ach.secret', name: 'Hidden Seam', description: 'Break into a secret room.', echoes: 10, test: (f) => f.secretsFound >= 1 },
  { id: 'ach.elite_hunter', name: 'Elite Hunter', description: 'Slay 3 elites in one run.', echoes: 10, test: (f) => f.run.elitesKilled >= 3 },
  { id: 'ach.swift_escape', name: 'Swift Escape', description: 'Defeat the Warden in under 12 minutes.', echoes: 20, test: (f) => f.run.bossesDefeated[0] === 'enemy.warden' && f.run.firstBossTime >= 0 && f.run.firstBossTime < 720 },
  { id: 'ach.blood_price', name: 'Blood Price', description: 'Accept a shrine offering.', echoes: 5, test: (f) => f.shrinesAccepted >= 1 },
  { id: 'ach.centurion', name: 'Centurion', description: 'Defeat 300 enemies across all runs.', echoes: 15, test: (_f, p) => p.totalKills >= 300 },
  { id: 'ach.collector', name: 'Collector', description: 'Discover 20 different sigils.', echoes: 15, test: (_f, p) => p.discoveredSigils.length >= 20 },
  { id: 'ach.first_fusion', name: 'Two Threads, One Knot', description: 'Make a fusion at a Fusion Loom.', echoes: 10, test: (f) => f.run.fusionsMade.length >= 1 },
  { id: 'ach.full_set', name: 'Matched Set', description: 'Own all three relics of a set in one run.', echoes: 15, test: (f) => setProgress(f.run.relics).some((s) => s.owned >= 3) },
  { id: 'ach.cursed', name: 'Willing Burden', description: 'Carry a cursed relic.', echoes: 5, test: (f) => f.run.relics.some((id) => getRelic(id).category === 'cursed') },
  // One for every boss, for every hero and for the Traversal. They pay no Echoes: what the Hearth sells is priced without them.
  ...([
    ['ach.morvane_slain', 'Silent Bell', 'Defeat Morvane, the Drowned Bellringer.', ['enemy.morvane']],
    ['ach.twins_slain', 'Both Wicks Out', 'Defeat Ember and Tallow, the Wax Twins.', ['enemy.wax_ember', 'enemy.wax_tallow']],
    ['ach.hemora_slain', 'Broken Rapier', 'Defeat Lady Hemora, the Crimson Castellan.', ['enemy.hemora']],
    ['ach.unraveler_slain', 'Loose End', 'Defeat the Unraveler.', ['enemy.unraveler']],
    ['ach.echo_slain', 'Only One of You', 'Defeat Your Echo beyond the rift.', ['enemy.echo']],
  ] as const).map(([id, name, description, bosses]): AchievementDef => ({ id, name, description, echoes: 0, test: (f, p) => bosses.every((b) => felled(f, p, b)) })),
  { id: 'ach.traversal', name: 'Six Seams', description: 'Win the Traversal, from the Forest to the Heart.', echoes: 0, test: (_f, p) => p.wins >= 1 },
  ...CHARACTERS.map((c): AchievementDef => ({
    id: `ach.hero_${c.id.slice(5)}`, name: `${c.name}'s Thread`, description: `Win a journey with ${c.name}.`, echoes: 0, test: (f) => f.victory && f.run.character.id === c.id,
  })),
];

/** Beaten in this journey or, as the codex remembers, in one before it. */
function felled(f: RunFacts, p: Profile, boss: string): boolean {
  return f.run.bossesDefeated.includes(boss) || !!f.bossesFelled?.includes(boss) || p.chronicles.bosses.includes(boss);
}

/**
 * Echoes from a run: rooms, elites, every boss and every floor (defeat still pays, so every run is meaningful),
 * minus what Echo Thieves escaped with. Never negative.
 */
export function runEchoes(run: RunState): number {
  return Math.max(0, run.roomsCleared * ECONOMY.echoesPerRoom + run.elitesKilled * ECONOMY.echoesPerElite
    + run.bossesDefeated.length * ECONOMY.echoesForBoss + run.floorsCleared * FLOORS.echoesPerFloor + Math.floor(run.kills / 10)
    + run.bonusEchoes - run.echoesLost);
}

/** The Void rift is open once the Hollow Sovereign has fallen in any run (spec C7c). */
export function riftOpenFor(profile: Profile): boolean {
  return profile.achievements.includes(BOSS_RULES.echo.unlockAchievement);
}

/**
 * The Loom of the profile's previous run (its latest record), known sigil ids only, for Your Echo's phase 2.
 * Null when there is no record or the record predates the rift (no `loom`).
 */
export function previousLoomOf(profile: Profile): string[] | null {
  const last = profile.history[profile.history.length - 1];
  if (!last || !Array.isArray(last.loom)) return null;
  return last.loom.filter((id) => SIGIL_BY_ID.has(id));
}

export interface RunOutcome {
  echoes: number;
  achievementEchoes: number;
  newAchievements: AchievementDef[];
  newCharacters: string[];
}

/** Applies a finished run to the profile (stats, discoveries, echoes, achievements, unlocks). */
export function applyRun(profile: Profile, facts: RunFacts): RunOutcome {
  const run = facts.run;
  const echoes = runEchoes(run);
  profile.runs++;
  profile.totalKills += run.kills;
  // An escape is a won Traversal; a won expedition counts as a cleared seam (`biomesCleared`, `biomeBest`).
  if (facts.victory && run.expeditionBiome === null) {
    profile.wins++;
    if (profile.bestTime === 0 || run.time < profile.bestTime) profile.bestTime = run.time;
  }
  for (const id of [...run.ownedSigils(), ...run.fusionsMade]) if (!profile.discoveredSigils.includes(id)) profile.discoveredSigils.push(id);
  for (const id of run.relics) if (!profile.discoveredRelics.includes(id)) profile.discoveredRelics.push(id);
  const newAchievements = ACHIEVEMENTS.filter((a) => !profile.achievements.includes(a.id) && a.test(facts, profile));
  for (const a of newAchievements) profile.achievements.push(a.id);
  const achievementEchoes = newAchievements.reduce((s, a) => s + a.echoes, 0);
  profile.echoes += echoes + achievementEchoes;
  profile.totalEchoes += echoes + achievementEchoes;
  const newCharacters: string[] = [];
  for (const ch of CHARACTERS) {
    if (ch.unlock.kind === 'achievement' && profile.achievements.includes(ch.unlock.id) && !profile.unlockedCharacters.includes(ch.id)) {
      profile.unlockedCharacters.push(ch.id);
      newCharacters.push(ch.id);
    }
  }
  const record: RunRecord = {
    character: run.character.id, victory: facts.victory, time: run.time, kills: run.kills, rooms: run.roomsCleared,
    echoes: echoes + achievementEchoes, seed: run.seed, floor: run.floorIndex + 1, loom: run.loom.filter((x): x is string => !!x),
    ...(run.expeditionBiome === null ? {} : { biome: run.expeditionBiome }),
    ...(facts.felledBy ? { by: facts.felledBy } : {}),
  };
  profile.history = [...profile.history, record].slice(-20);
  return { echoes, achievementEchoes, newAchievements, newCharacters };
}
