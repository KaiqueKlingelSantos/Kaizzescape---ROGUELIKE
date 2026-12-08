import { CHARACTER_BY_ID, type CharacterDef } from '../data/characters';
import { ECONOMY, FLOORS } from '../data/balance';
import { activeRunPlan, floorSeed, type FloorPlan } from '../data/runPlan';
import { applyModifiers, getRelic, RELICS, type PlayerStats, type StatModifier } from '../data/relics';
import { RARITIES, SIGILS, getSigil, type Rarity, type SigilDef } from '../data/sigils';
import { Rng, streamFor } from '../core/rng';
import { compileLoom, type CompileResult } from '../magic/compiler';

/**
 * State of one run (resets on death). Owns inventory (sigil bag), Loom slots, relics and gold.
 * Meta progression (Sanctum) feeds in through `metaModifiers` and `unlockedSigils`.
 */
export class RunState {
  readonly character: CharacterDef;
  readonly lootRng: Rng;
  gold = 0;
  bag: string[];
  loom: Array<string | null>;
  relics: string[] = [];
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
  time = 0;
  compiled: CompileResult;
  private stats: PlayerStats;
  private readonly unlocked: Set<string>;

  /** The floors this run visits (implemented biomes only). */
  readonly plan: FloorPlan[];

  constructor(
    readonly seed: number, characterId: string, private readonly metaModifiers: StatModifier[], unlockedSigils: string[], startGold = 0,
    plan: FloorPlan[] = activeRunPlan(),
  ) {
    if (plan.length === 0) throw new Error('A run needs at least one implemented floor');
    this.plan = plan;
    const character = CHARACTER_BY_ID.get(characterId);
    if (!character) throw new Error(`Unknown character ${characterId}`);
    this.character = character;
    this.lootRng = streamFor(seed, 'loot');
    this.bag = [...character.startBag];
    this.loom = [...character.startLoom];
    while (this.loom.length < character.loomSlots) this.loom.push(null);
    this.unlocked = new Set([...SIGILS.filter((s) => s.starter).map((s) => s.id), ...unlockedSigils]);
    this.gold = startGold;
    this.stats = this.recomputeStats();
    this.compiled = this.recompile();
  }

  getStats(): PlayerStats {
    return this.stats;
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

  noteBossDefeated(bossId: string): void {
    if (this.bossesDefeated.length === 0) this.firstBossTime = this.time;
    this.bossesDefeated.push(bossId);
  }

  /** Moves the run to the next floor, carrying the player's HP. Returns false on the last floor. */
  advanceFloor(playerHp: number): boolean {
    if (this.isLastFloor) return false;
    this.floorIndex++;
    this.floorsCleared++;
    this.carryHp = playerHp;
    return true;
  }

  /** Enemy HP multiplier for the current floor (bosses are tuned per floor in data and skip it). */
  floorHpMul(): number {
    return 1 + FLOORS.hpPerFloor * this.floorIndex;
  }

  floorDamageMul(): number {
    return 1 + FLOORS.damagePerFloor * this.floorIndex;
  }

  floorGoldMul(): number {
    return 1 + FLOORS.goldPerFloor * this.floorIndex;
  }

  recomputeStats(): PlayerStats {
    const mods = [...this.metaModifiers, ...this.relics.flatMap((id) => getRelic(id).modifiers)];
    this.stats = applyModifiers(this.character.stats, mods);
    return this.stats;
  }

  recompile(): CompileResult {
    this.compiled = compileLoom(this.loom.map((id) => (id ? getSigil(id) : null)));
    return this.compiled;
  }

  /** Moves a sigil between bag and Loom slots (swap semantics). */
  placeInSlot(bagIndex: number, slot: number): void {
    const id = this.bag[bagIndex];
    if (id === undefined || slot < 0 || slot >= this.loom.length) return;
    const previous = this.loom[slot];
    this.loom[slot] = id;
    this.bag.splice(bagIndex, 1);
    if (previous) this.bag.push(previous);
    this.recompile();
  }

  removeFromSlot(slot: number): void {
    const id = this.loom[slot];
    if (!id) return;
    this.loom[slot] = null;
    this.bag.push(id);
    this.recompile();
  }

  swapSlots(a: number, b: number): void {
    if (a === b) return;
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
    const weights = ECONOMY.rarityWeightsByDepth(depth + this.floorIndex * FLOORS.lootDepthPerFloor);
    const min = RARITIES.indexOf(minRarity);
    const list = RARITIES.map((r, i) => (i < min ? 0 : weights[r]));
    return RARITIES[this.lootRng.weightedIndex(list)];
  }

  /** Three distinct sigil choices biased toward the player's current build tags. */
  rollSigilChoices(depth: number, count = 3, minRarity: Rarity = 'common'): string[] {
    const owned = new Set([...this.bag, ...this.loom.filter((x): x is string => !!x)]);
    const ownedTags = new Set([...owned].flatMap((id) => getSigil(id).tags));
    const picks: string[] = [];
    for (let guard = 0; picks.length < count && guard < 50; guard++) {
      const rarity = this.rollRarity(depth, minRarity);
      let pool = SIGILS.filter((s) => s.rarity === rarity && this.unlocked.has(s.id) && !picks.includes(s.id));
      if (pool.length === 0) pool = SIGILS.filter((s) => this.unlocked.has(s.id) && !picks.includes(s.id));
      if (pool.length === 0) break;
      const weights = pool.map((s: SigilDef) => (s.tags.some((t) => ownedTags.has(t)) ? 1.6 : 1) * (s.kind === 'delivery' && !owned.has(s.id) ? 1.3 : 1));
      picks.push(pool[this.lootRng.weightedIndex(weights)].id);
    }
    return picks;
  }

  rollRelicChoices(count = 3): string[] {
    const pool = RELICS.filter((r) => !this.relics.includes(r.id));
    return this.lootRng.shuffle([...pool]).slice(0, count).map((r) => r.id);
  }

  spend(amount: number): boolean {
    if (this.gold < amount) return false;
    this.gold -= amount;
    return true;
  }

  sigilPrice(id: string): number {
    return ECONOMY.sigilPrice[getSigil(id).rarity];
  }
}
