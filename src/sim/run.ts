import { CHARACTER_BY_ID, type CharacterDef } from '../data/characters';
import { CHEST_REWARDS, ECONOMY, FLOORS, type ChestReward } from '../data/balance';
import { EXPLORE_DEFAULT } from '../data/exploration';
import { EXPEDITION } from '../data/hearth';
import { getBoon, type BoonDef } from '../data/props';
import { activeRunPlan, floorSeed, type FloorPlan } from '../data/runPlan';
import { getRelic, relicCategory, RELICS, type DeedId, type PlayerStats, type RelicCategory, type StatModifier } from '../data/relics';
import { getGear, type GearSlot, type GearSource, type StrikeForm, type Virtues } from '../data/gear';
import { LOOT_SIGILS, RARITIES, getSigil, type Rarity, type SigilDef } from '../data/sigils';
import { getPath, onPath, pathsOf } from '../data/sigilPaths';
import { availableFusions, fusionOf, type FusionRecipe } from '../data/fusions';
import { Rng, streamFor } from '../core/rng';
import { compileLoom, type CompileResult } from '../magic/compiler';
import { RUN_COUNTS, type SavedRun } from '../save/openRun';
import { finalStats } from './attributes';
import { itemsIn, rollGear, elementOf, movesOf, strikeOf, virtuesOf, type GearItem, type WornGear } from './gearItems';
import type { Moveset } from '../data/movesets';
import type { ElementId } from '../data/elements';

/**
 * What a run starts with beyond the hero's own kit (spec HUB_AND_PROGRESSION D4b, §4.2–§4.3): an expedition's
 * catch-up kit plus the Hearth's supplies. Built by `meta/hearth.ts`, applied once with `RunState.applyKit`.
 */
export interface RunKit {
  gold: number;
  /** Fusion catalysts (each makes one fusion free). */
  catalysts: number;
  /** Loom slots added to the hero's own, never past `EXPEDITION.maxLoomSlots`. */
  extraLoomSlots: number;
  /** Sigil choices waiting in the first floor's start room. */
  sigilChoices: number;
  /** Relic choices waiting in the first floor's start room. */
  relicChoices: number;
}

/**
 * State of one run (resets on death). Owns inventory (sigil bag), Loom slots, relics and gold.
 * Meta progression (Sanctum) feeds in through `permanent` and `unlockedSigils`.
 */
export class RunState {
  readonly character: CharacterDef;
  readonly lootRng: Rng;
  gold = 0;
  bag: string[];
  loom: Array<string | null>;
  relics: string[] = [];
  /** Timed upgrades found in destructible objects, with the seconds each has left. */
  readonly boons: Array<{ def: BoonDef; left: number }> = [];
  revivesUsed = 0;
  kills = 0;
  elitesKilled = 0;
  roomsCleared = 0;
  reactions = 0;
  damageDealt = 0;
  /** Boss ids defeated this run, in order. */
  readonly bossesDefeated: string[] = [];
  /** Run time when the first boss fell (-1 until then). */
  firstBossTime = -1;
  /** 0-based index into `plan`. */
  floorIndex = 0;
  /** Floors whose exit portal the player took. */
  floorsCleared = 0;
  /** Player HP carried into the next floor (null on the first floor). */
  carryHp: number | null = null;
  /** Fusion catalysts held: each makes one fusion at a Fusion Loom free. */
  fusionCatalysts = 0;
  /** Fusion sigil ids made this run, in order. */
  readonly fusionsMade: string[] = [];
  /** Extra Echoes found in Echo caches this run (paid out with the run's Echoes). */
  bonusEchoes = 0;
  /** Echoes carried off by Echo Thieves (subtracted from the payout; a killed thief gives them back doubled). */
  echoesLost = 0;
  time = 0;
  /**
   * The Void rift is open for this run (spec C7c): the profile has defeated the Hollow Sovereign at least once.
   * Set by the app from the profile when the run starts; the Void floor then holds Your Echo in its secret room.
   */
  riftOpen = false;
  /** Biomes with exploration get forks, root gates and events (data/exploration.ts). Set before the first floor is built. */
  explore = EXPLORE_DEFAULT;
  /** Played on a seed the player typed (meta/seeds.ts): it pays nothing. Set when the run is made. */
  retraced = false;
  /** Events answered this run that must not come back (data/events.ts, `repeat: 'run'`). */
  readonly eventsSeen: string[] = [];
  /** Traces the profile already holds (data/traces.ts): they are not left out again. Set when the run is made. */
  readonly tracesKnown: string[] = [];
  /**
   * The Loom (sigil ids) the player held at the end of their previous run, for Your Echo's phase 2; null when no
   * record has one (the Echo then uses the hero's starting Loom).
   */
  previousLoom: string[] | null = null;
  /** Choices from the run's kit that the first floor's start room offers (placed by the RoomDirector on floor 0). */
  readonly startChoices = { sigil: 0, relic: 0 };
  /** Loom slot cut by the Unraveler's sever (compiled as empty until restored); never saved, never outlives a floor. */
  severedSlot: number | null = null;
  /** Paths taken this run, by sigil id (data/sigilPaths.ts). */
  readonly paths = new Map<string, string>();
  /** The run as the current floor began, kept by `worldForRun`: what "Continue" goes back to. */
  floorStart: SavedRun | null = null;
  /** What the hero wears, by slot, and the pieces carried along (sim/gearItems.ts). */
  worn: WornGear = {};
  gearPack: GearItem[] = [];
  /** Pieces found on this run: they join the arsenal when it ends, however it ends. */
  readonly gearFound: string[] = [];
  /** Finds roll on their own dice, so sigils, relics and gold fall as they always did. */
  readonly gearRng: Rng;
  compiled: CompileResult;
  /** The rules awake in what is worn, and how the hero strikes with it. */
  virtues!: Virtues;
  strike!: StrikeForm;
  /** What the relics held do when the hero acts (sim/deeds.ts). */
  deeds: ReadonlySet<DeedId> = new Set();
  /** The blows of the weapon in hand, or null for bare hands. */
  moves: Moveset | null = null;
  /** The element rolled into the weapon, if any: the end of a sequence carries it. */
  weaponElement: ElementId | null = null;
  private stats: PlayerStats;
  private readonly unlocked: Set<string>;
  private gearSerial = 0;

  /** The floors this run visits (implemented biomes only). */
  readonly plan: FloorPlan[];

  constructor(
    readonly seed: number, characterId: string, readonly permanent: readonly StatModifier[], unlockedSigils: string[], startGold = 0,
    plan: FloorPlan[] = activeRunPlan(),
  ) {
    if (plan.length === 0) throw new Error('A run needs at least one implemented floor');
    this.plan = plan;
    const character = CHARACTER_BY_ID.get(characterId);
    if (!character) throw new Error(`Unknown character ${characterId}`);
    this.character = character;
    this.lootRng = streamFor(seed, 'loot');
    this.gearRng = streamFor(seed, 'gear');
    this.bag = [...character.startBag];
    this.loom = [...character.startLoom];
    while (this.loom.length < character.loomSlots) this.loom.push(null);
    this.unlocked = new Set([...LOOT_SIGILS.filter((s) => s.starter).map((s) => s.id), ...unlockedSigils]);
    this.gold = startGold;
    this.stats = this.recomputeStats();
    this.compiled = this.recompile();
  }

  getStats(): PlayerStats {
    return this.stats;
  }

  /** The run as plain data (save/openRun.ts). */
  snapshot(): SavedRun {
    return {
      seed: this.seed, character: this.character.id, plan: this.plan.map((f) => ({ ...f })), rng: this.lootRng.getState(),
      explore: this.explore, riftOpen: this.riftOpen, retraced: this.retraced, gold: this.gold, bag: [...this.bag], loom: [...this.loom], relics: [...this.relics],
      paths: [...this.paths.values()], fusionsMade: [...this.fusionsMade], bossesDefeated: [...this.bossesDefeated], eventsSeen: [...this.eventsSeen],
      gear: { worn: { ...this.worn }, pack: [...this.gearPack], found: [...this.gearFound], rng: this.gearRng.getState(), serial: this.gearSerial },
      startSigils: this.startChoices.sigil, startRelics: this.startChoices.relic, carryHp: this.carryHp,
      counts: Object.fromEntries(RUN_COUNTS.map((k) => [k, this[k]])) as SavedRun['counts'],
    };
  }

  /** Puts a run just made for the same seed, hero and plan back where `s` left it. */
  restore(s: SavedRun): this {
    for (const k of RUN_COUNTS) this[k] = s.counts[k];
    this.lootRng.setState(s.rng);
    this.explore = s.explore;
    this.riftOpen = s.riftOpen;
    this.retraced = s.retraced;
    this.gold = s.gold;
    this.bag = [...s.bag];
    this.loom = [...s.loom];
    this.relics = [...s.relics];
    this.carryHp = s.carryHp;
    this.startChoices.sigil = s.startSigils;
    this.startChoices.relic = s.startRelics;
    this.worn = { ...s.gear.worn };
    this.gearPack = [...s.gear.pack];
    this.gearFound.splice(0, this.gearFound.length, ...s.gear.found);
    if (s.gear.rng) this.gearRng.setState(s.gear.rng);
    this.gearSerial = s.gear.serial;
    this.paths.clear();
    for (const id of s.paths) this.paths.set(getPath(id).sigil, id);
    for (const [list, saved] of [[this.fusionsMade, s.fusionsMade], [this.bossesDefeated, s.bossesDefeated], [this.eventsSeen, s.eventsSeen]] as const) list.splice(0, list.length, ...saved);
    this.recomputeStats();
    this.recompile();
    return this;
  }

  /** True once any boss has fallen this run. */
  get bossDefeated(): boolean {
    return this.bossesDefeated.length > 0;
  }

  get floorPlan(): FloorPlan {
    return this.plan[this.floorIndex];
  }

  get isLastFloor(): boolean {
    return this.floorIndex >= this.plan.length - 1;
  }

  /** Seed of the current floor's generation and simulation streams. */
  get currentFloorSeed(): number {
    return floorSeed(this.seed, this.floorIndex);
  }

  /** The exit portal of the current floor was taken: it counts once, on the last floor too. */
  noteFloorCleared(cleared = this.floorIndex + 1): void {
    this.floorsCleared = Math.max(this.floorsCleared, cleared);
  }

  /** The biome of an expedition (a one-floor plan with a tier, spec D1), or null on the Traversal and in the Hearth. */
  get expeditionBiome(): string | null {
    return this.plan[0].tier === undefined ? null : this.plan[0].biomeId;
  }

  noteBossDefeated(bossId: string): void {
    if (this.bossesDefeated.length === 0) this.firstBossTime = this.time;
    this.bossesDefeated.push(bossId);
  }

  /** Moves the run to the next floor, carrying the player's HP. Returns false on the last floor. */
  advanceFloor(playerHp: number): boolean {
    if (this.isLastFloor) return false;
    this.floorIndex++;
    this.noteFloorCleared(this.floorIndex);
    this.carryHp = playerHp;
    return true;
  }

  /**
   * How hard the current floor is: its plan tier on an expedition (spec D4), else its place in the Traversal, which starts
   * `FLOORS.traversalTier` tiers up. Every per-floor scaling reads this, rewards included.
   */
  get difficultyIndex(): number {
    return this.floorPlan.tier ?? this.floorIndex + FLOORS.traversalTier;
  }

  /** Enemy HP multiplier for the current floor. */
  floorHpMul(boss = false): number {
    return 1 + (boss ? FLOORS.bossHpPerFloor : FLOORS.hpPerFloor) * this.difficultyIndex;
  }

  floorDamageMul(): number {
    return 1 + FLOORS.damagePerFloor * this.difficultyIndex;
  }

  floorGoldMul(): number {
    return 1 + FLOORS.goldPerFloor * this.difficultyIndex;
  }

  /** Applies a start kit once, before the first floor is built (its choices are placed in the start room). */
  applyKit(kit: RunKit): void {
    this.gold += kit.gold;
    this.fusionCatalysts += kit.catalysts;
    const slots = Math.min(EXPEDITION.maxLoomSlots, this.loom.length + Math.max(0, kit.extraLoomSlots));
    while (this.loom.length < slots) this.loom.push(null);
    this.startChoices.sigil += kit.sigilChoices;
    this.startChoices.relic += kit.relicChoices;
    this.recompile();
  }

  /** What a chest holds, rolled on CHEST_REWARDS for the current difficulty (a secret room's chest never holds gold). */
  rollChestReward(secret: boolean): ChestReward {
    const weights = CHEST_REWARDS.weightsByFloor(this.difficultyIndex);
    if (secret) weights.gold = 0;
    const keys = Object.keys(weights) as ChestReward[];
    return keys[this.lootRng.weightedIndex(keys.map((k) => weights[k]))];
  }

  /** Echoes in an Echo cache at the current difficulty. */
  echoCacheAmount(): number {
    return CHEST_REWARDS.echoCacheBase + CHEST_REWARDS.echoCachePerFloor * this.difficultyIndex;
  }

  recomputeStats(): PlayerStats {
    this.virtues = virtuesOf(itemsIn(this.worn));
    this.strike = strikeOf(this.worn, this.virtues);
    this.moves = movesOf(this.worn, this.virtues);
    this.weaponElement = elementOf(this.worn.weapon);
    this.deeds = new Set(this.relics.flatMap((id) => getRelic(id).deed ?? []));
    this.stats = finalStats(this);
    return this.stats;
  }

  /** A piece from `source` at the current difficulty. It belongs to nobody until `findGear`. */
  rollGearFrom(source: GearSource, without: readonly string[] = []): GearItem {
    return rollGear(this.gearRng, source, this.difficultyIndex, `run.${++this.gearSerial}`, without);
  }

  /** Takes a found piece along. */
  findGear(item: GearItem): void {
    this.gearPack.push(item);
    this.gearFound.push(item.uid);
  }

  /** What the hero sets out in (the loadout chosen in the Hearth). */
  dress(worn: WornGear): void {
    this.worn = { ...worn };
    this.recomputeStats();
  }

  /** Puts a piece on; the one it replaces goes to the pack. */
  equip(item: GearItem): boolean {
    const slot = getGear(item.def).slot;
    const old = this.worn[slot];
    if (old === item) return false;
    const at = this.gearPack.indexOf(item);
    if (at >= 0) this.gearPack.splice(at, 1);
    if (old) this.gearPack.push(old);
    this.worn = { ...this.worn, [slot]: item };
    this.recomputeStats();
    return true;
  }

  unequip(slot: GearSlot): void {
    const old = this.worn[slot];
    if (!old) return;
    this.gearPack.push(old);
    const { [slot]: _off, ...rest } = this.worn;
    this.worn = rest;
    this.recomputeStats();
  }

  /** Starts a boon, or restarts its time when it is already running (it never stacks). */
  grantBoon(id: string): void {
    const running = this.boons.find((b) => b.def.id === id);
    const def = getBoon(id);
    if (running) running.left = def.duration;
    else {
      this.boons.push({ def, left: def.duration });
      this.recomputeStats();
    }
  }

  tickBoons(dt: number): void {
    let ended = false;
    for (let i = this.boons.length - 1; i >= 0; i--) {
      this.boons[i].left -= dt;
      if (this.boons[i].left > 0) continue;
      this.boons.splice(i, 1);
      ended = true;
    }
    if (ended) this.recomputeStats();
  }

  clearBoons(): void {
    if (this.boons.length === 0) return;
    this.boons.length = 0;
    this.recomputeStats();
  }

  /** Cuts Loom slot `index` (the Unraveler's sever): the Loom compiles without it until `restoreSlot`. */
  severSlot(index: number): void {
    this.severedSlot = index;
    this.recompile();
  }

  restoreSlot(): void {
    this.severedSlot = null;
    this.recompile();
  }

  /** The sigil as this run plays it: on the path it took, if any. */
  sigilDef(id: string): SigilDef {
    const path = this.paths.get(id);
    return path ? onPath(getPath(path)) : getSigil(id);
  }

  /** Held sigils that can still take a path, the Loom's first. */
  pathOptions(): string[] {
    const held = new Set([...this.loom.filter((x): x is string => !!x), ...this.bag]);
    return [...held].filter((id) => pathsOf(id).length > 0 && !this.paths.has(id));
  }

  /** Sets a held sigil on a path for the rest of the run. A path is never changed for another. */
  takePath(pathId: string): boolean {
    const path = getPath(pathId);
    if (!this.pathOptions().includes(path.sigil)) return false;
    this.paths.set(path.sigil, path.id);
    this.recompile();
    return true;
  }

  recompile(): CompileResult {
    this.compiled = compileLoom(this.loom.map((id, i) => (id && i !== this.severedSlot ? this.sigilDef(id) : null)));
    return this.compiled;
  }

  /** A severed slot is locked: its sigil cannot be moved out (or another moved in) until it is restored. */
  slotLocked(slot: number): boolean {
    return slot === this.severedSlot;
  }

  /** Moves a sigil between bag and Loom slots (swap semantics). */
  placeInSlot(bagIndex: number, slot: number): void {
    const id = this.bag[bagIndex];
    if (id === undefined || slot < 0 || slot >= this.loom.length || this.slotLocked(slot)) return;
    const previous = this.loom[slot];
    this.loom[slot] = id;
    this.bag.splice(bagIndex, 1);
    if (previous) this.bag.push(previous);
    this.recompile();
  }

  /** Puts a sigil from the bag on a peg and moves the ones up to the empty peg `room` one along. */
  insertInSlot(bagIndex: number, slot: number, room: number): void {
    const id = this.bag[bagIndex];
    if (id === undefined || slot < 0 || slot >= this.loom.length || this.loom[room] !== null) return;
    for (let i = Math.min(slot, room); i <= Math.max(slot, room); i++) if (this.slotLocked(i)) return;
    this.loom.splice(room, 1);
    this.loom.splice(slot, 0, id);
    this.bag.splice(bagIndex, 1);
    this.recompile();
  }

  removeFromSlot(slot: number): void {
    const id = this.loom[slot];
    if (!id || this.slotLocked(slot)) return;
    this.loom[slot] = null;
    this.bag.push(id);
    this.recompile();
  }

  swapSlots(a: number, b: number): void {
    if (a === b || this.slotLocked(a) || this.slotLocked(b)) return;
    [this.loom[a], this.loom[b]] = [this.loom[b], this.loom[a]];
    this.recompile();
  }

  /** New sigils go to the bag; the player decides where to weave them. */
  addSigil(id: string): void {
    this.bag.push(id);
  }

  addRelic(id: string): void {
    if (!this.relics.includes(id)) this.relics.push(id);
    this.recomputeStats();
  }

  revivesLeft(): number {
    return this.stats.revives - this.revivesUsed;
  }

  isUnlocked(id: string): boolean {
    return this.unlocked.has(id);
  }

  private rollRarity(depth: number, minRarity: Rarity = 'common'): Rarity {
    const weights = ECONOMY.rarityWeightsByDepth(depth + this.difficultyIndex * FLOORS.lootDepthPerFloor);
    const min = RARITIES.indexOf(minRarity);
    const list = RARITIES.map((r, i) => (i < min ? 0 : weights[r]));
    return RARITIES[this.lootRng.weightedIndex(list)];
  }

  /** Droppable sigils of these rarities that this run may find. */
  sigilsBetween(min: Rarity, max: Rarity): string[] {
    const [lo, hi] = [RARITIES.indexOf(min), RARITIES.indexOf(max)];
    return LOOT_SIGILS.filter((s) => { const r = RARITIES.indexOf(s.rarity); return r >= lo && r <= hi && this.unlocked.has(s.id); }).map((s) => s.id);
  }

  /** Distinct sigils of these rarities only, by the depth's own odds: fewer than `count` when no more exist. */
  rollSigilsBetween(depth: number, count: number, min: Rarity, max: Rarity): string[] {
    const odds = ECONOMY.rarityWeightsByDepth(depth + this.difficultyIndex * FLOORS.lootDepthPerFloor);
    const left = this.sigilsBetween(min, max);
    const picks: string[] = [];
    while (picks.length < count && left.length > 0) {
      const inTier = RARITIES.map((r) => left.filter((id) => getSigil(id).rarity === r));
      const pool = inTier[this.lootRng.weightedIndex(RARITIES.map((r, i) => (inTier[i].length ? Math.max(odds[r], 1e-6) : 0)))];
      const id = this.lootRng.pick(pool);
      picks.push(id);
      left.splice(left.indexOf(id), 1);
    }
    return picks;
  }

  /** Three distinct sigil choices biased toward the player's current build tags. */
  rollSigilChoices(depth: number, count = 3, minRarity: Rarity = 'common'): string[] {
    const owned = new Set([...this.bag, ...this.loom.filter((x): x is string => !!x)]);
    const ownedTags = new Set([...owned].flatMap((id) => getSigil(id).tags));
    const picks: string[] = [];
    for (let guard = 0; picks.length < count && guard < 50; guard++) {
      const rarity = this.rollRarity(depth, minRarity);
      // Fusion sigils never drop: they are made at a Fusion Loom.
      let pool = LOOT_SIGILS.filter((s) => s.rarity === rarity && this.unlocked.has(s.id) && !picks.includes(s.id));
      if (pool.length === 0) pool = LOOT_SIGILS.filter((s) => this.unlocked.has(s.id) && !picks.includes(s.id));
      if (pool.length === 0) break;
      const weights = pool.map((s: SigilDef) => (s.tags.some((t) => ownedTags.has(t)) ? 1.6 : 1) * (s.kind === 'delivery' && !owned.has(s.id) ? 1.3 : 1));
      picks.push(pool[this.lootRng.weightedIndex(weights)].id);
    }
    return picks;
  }

  /**
   * Distinct relic choices the player does not own. `standard` draws regular relics and set pieces;
   * `cursed` and `boss` draw only from their own pools.
   */
  rollRelicChoices(count = 3, from: Exclude<RelicCategory, 'set'> = 'standard'): string[] {
    const pool = RELICS.filter((r) => {
      if (this.relics.includes(r.id)) return false;
      const c = relicCategory(r);
      return from === 'standard' ? c === 'standard' || c === 'set' : c === from;
    });
    return this.lootRng.shuffle([...pool]).slice(0, count).map((r) => r.id);
  }

  /** Standard relics (set pieces included) the player does not hold yet. */
  relicsLeft(): number {
    return RELICS.filter((r) => !this.relics.includes(r.id) && ['standard', 'set'].includes(relicCategory(r))).length;
  }

  /** Sigil ids the player holds (bag and Loom). */
  ownedSigils(): string[] {
    return [...this.bag, ...this.loom.filter((x): x is string => !!x)];
  }

  /** Recipes the player can fuse right now (both ingredients held). */
  fusionOptions(): FusionRecipe[] {
    return availableFusions(this.ownedSigils());
  }

  /**
   * Fuses two held sigils into their fusion sigil. Ingredients come from the bag first; if one was in the
   * Loom, the fusion takes that slot so the woven spell keeps its shape. Returns the fusion id or null.
   */
  fuse(a: string, b: string): string | null {
    const recipe = fusionOf(a, b);
    if (!recipe) return null;
    const owned = this.ownedSigils();
    if (a === b ? owned.filter((x) => x === a).length < 2 : !owned.includes(a) || !owned.includes(b)) return null;
    let loomSlot = -1;
    for (const id of [a, b]) {
      const bi = this.bag.indexOf(id);
      if (bi >= 0) { this.bag.splice(bi, 1); continue; }
      const li = this.loom.indexOf(id);
      this.loom[li] = null;
      if (loomSlot < 0) loomSlot = li;
    }
    if (loomSlot >= 0) this.loom[loomSlot] = recipe.result;
    else this.bag.push(recipe.result);
    this.fusionsMade.push(recipe.result);
    // A path belongs to the sigil that took it: with its last copy gone, it is gone too.
    for (const id of [a, b]) if (!this.ownedSigils().includes(id)) this.paths.delete(id);
    this.recompile();
    return recipe.result;
  }

  spend(amount: number): boolean {
    if (this.gold < amount) return false;
    this.gold -= amount;
    return true;
  }

  /** What something worth `base` on the first floor sells for on this one. */
  price(base: number): number {
    return Math.round(base * (1 + FLOORS.pricePerFloor * this.difficultyIndex));
  }

  sigilPrice(id: string): number {
    return this.price(ECONOMY.sigilPrice[getSigil(id).rarity]);
  }

  relicPrice(id: string): number {
    return this.price(ECONOMY.relicPrice[getRelic(id).rarity]);
  }
}
