import type { EliteTraitId } from '../data/eliteTraits';
import { EventBus } from '../core/events';
import { declareFractions } from '../core/fractions';
import { QueryBuffer, SpatialHash } from '../core/spatialHash';
import { streamFor, type Rng } from '../core/rng';
import { BIOME_BY_ID, type BiomeDef } from '../data/biomes';
import { BOSS_RULES, COMBAT, FEEL, FLOORS, PICKUPS, ROOMS } from '../data/balance';
import { ELITE_AFFIX, getEnemy } from '../data/enemies';
import type { PlayerStats } from '../data/relics';
import type { ElementId } from '../data/elements';
import { tickStatuses, type QueuedReaction } from '../combat/damage';
import { processReactions } from '../combat/reactions';
import type { Floor } from '../world/dungeon';
import type { TileMap } from '../world/tilemap';
import { updateDeliveries } from './deliveries';
import { cancelTelegraphs, interruptMend, updateEnemies, releaseToken } from './enemyAI';
import { FlowField } from './flowField';
import { createPlayerState, settlePlayer, updatePlayer, type PlayerState } from './player';
import { updateProjectiles } from './projectiles';
import { createProps, updateProps, type Prop } from './props';
import { RelicDeeds } from './deeds';
import { GearRules } from './gear';
import { Swing } from './swing';
import { createGround, updateGround, type Ground } from './ground';
import { RoomDirector } from './rooms';
import { createWeaveState, updateWeave, type WeaveState } from './synergies';
import { createTraitState, updateTraits, type TraitState } from './traits';
import { updateArena } from './arena';
import { emptyLeavings, updateLeavings } from './leavings';
import { cycleSeverMark, rulePreventsDeath, severMarking, updateBossRules } from './bossRules';
import { wornInput } from './decrees';
import { giveTrait, onTraitDeath, traitOf } from './eliteTraits';
import { detachLatch, onEnemyKilled, updateEnemyRules } from './enemyRules';
import type { RunState } from './run';
import {
  StatusSet, DMG_NO_STATUS, TEAM_ENEMY, TEAM_PLAYER,
  type Actor, type AIState, type AreaZone, type DamagePacket, type GlyphTrap, type GroundStrike, type HeartState, type Interactable, type Fall, type Orbital,
  type Pickup, type PickupKind, type Projectile, type RingWave, type RootPatch, type SeverState, type SimEvents, type Summon, type TimeBubble, type Trap, type Wound,
} from './types';
import { DELIVERY_KINDS, type DeliveryKind } from '../data/sigils';

export interface SimInput {
  /** World-space movement direction (camera-relative conversion happens in the input layer). */
  moveX: number;
  moveY: number;
  /** World-space aim point on the gameplay plane. */
  aimX: number;
  aimY: number;
  castHeld: boolean;
  /** Cast went down this step: a tap shorter than the Loom's pause still fires (it is buffered like a dash). */
  castPressed: boolean;
  strikePressed: boolean;
  /** Held: one strike after another, at the weapon's pace. */
  strikeHeld: boolean;
  dashPressed: boolean;
  interactPressed: boolean;
}

export const EMPTY_INPUT: SimInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 1, castHeld: false, castPressed: false, strikePressed: false, strikeHeld: false, dashPressed: false, interactPressed: false };

const PROJECTILE_POOL = COMBAT.globalProjectileCap;
/** `input` without the Interact press (allocates only on that rare press). */
const NO_INTERACT = (input: SimInput): SimInput => ({ ...input, interactPressed: false });

/**
 * The deterministic simulation of one floor. Fixed timestep, no rendering, no DOM:
 * runs identically in the browser and in headless tests.
 */
export class World {
  readonly events = new EventBus<SimEvents>();
  readonly map: TileMap;
  readonly biome: BiomeDef;
  readonly rngCombat: Rng;
  readonly rngAi: Rng;
  /** Hero-trait rolls (Kaizz's threads) draw from their own stream so other streams keep their sequence. */
  readonly rngTrait: Rng;
  /** Scatter of what objects drop: its own stream, so breaking one never shifts combat rolls. */
  readonly rngProps: Rng;
  /** State of the hero's trait on this floor (sim/traits.ts). */
  readonly traits: TraitState = createTraitState();
  /** Cooldowns and burning lines of the synergies (sim/synergies.ts). */
  readonly weave: WeaveState = createWeaveState();
  /** The rules of the weapon and of what is worn (sim/gear.ts). */
  readonly gear: GearRules = new GearRules(this);
  /** What the relics held do when the hero acts (sim/deeds.ts). */
  readonly deeds: RelicDeeds = new RelicDeeds(this);
  /** What the hero's weapon is doing (sim/swing.ts). */
  readonly swing: Swing = new Swing(this);
  time = 0;
  tick = 0;
  readonly actors: Actor[] = [];
  readonly player: Actor;
  readonly ps: PlayerState;
  readonly projectiles: Projectile[] = [];
  activeProjectiles = 0;
  readonly areas: AreaZone[] = [];
  readonly traps: Trap[] = [];
  readonly orbitals: Orbital[] = [];
  /** When the next waiting spark may leap (Crown of Sparks). */
  leapReady = 0;
  readonly falls: Fall[] = [];
  readonly summons: Summon[] = [];
  readonly strikes: GroundStrike[] = [];
  /** The last group of ground strikes that hit the player (GroundStrike.group). */
  strikeGroup = 0;
  /** Expanding ring waves (bell tolls). */
  readonly waves: RingWave[] = [];
  /** Temporary wax tiles (map index) and the time before each melts. */
  readonly waxTiles: Array<{ idx: number; timer: number }> = [];
  /** Lightning glyph traps drawn by enemies. */
  readonly glyphs: GlyphTrap[] = [];
  /** Open chasm tiles (map index), the time before each closes and the tile it replaced. */
  readonly riftTiles: Array<{ idx: number; timer: number; was: number }> = [];
  /** Chasm tiles waiting for an actor to step off them before they open. */
  readonly riftPending: Array<{ idx: number; life: number }> = [];
  /** Time bubbles (Broken Hourglass). */
  readonly bubbles: TimeBubble[] = [];
  /** Thornveil's phase-3 root trail: a fixed pool (BOSS_RULES.warden.trail.max); a patch with `life` ≤ 0 is free. */
  readonly rootPatches: RootPatch[] = Array.from({ length: BOSS_RULES.warden.trail.max }, () => ({ id: 0, x: 0, y: 0, radius: 0, life: 0 }));
  /** Spores, wet floor and planted banners: a fixed pool (sim/leavings.ts). */
  readonly leavings = emptyLeavings();
  /** The Unraveler's sever (mark and cut Loom slot). */
  /** Lady Hemora's rain: time left, where it does not fall and when it next burns. */
  readonly rain = { left: 0, x: 0, y: 0, next: 0, damage: 0, telegraphId: 0, within: [0, 0, 0, 0] as [number, number, number, number] };
  readonly sever: SeverState = { ownerId: 0, mark: -1, slot: -1, timer: 0 };
  /** The Hollow Sovereign's throne, reel and closing hand (Prison Heart). */
  readonly heart: HeartState = { ownerId: 0, x: 0, y: 0, reel: 0, closes: 0, closeTimer: -1, walls: [], inset: 0, order: null, lastWord: null, nextWord: null, hand: null, worn: 0, tugs: 0, eaten: 0, owed: 0, backTimer: 0, backId: 0 };
  /** Living enemies that swallow projectiles (Light Devourers), refreshed every tick; `swallowerCount` are valid. */
  readonly swallowers: Actor[] = [];
  /** The living elite whose bond shields its allies (refreshed every tick). */
  bond: Actor | null = null;
  swallowerCount = 0;
  /** Cast nodes fired on this floor per delivery kind (the Archivist copies the most used one). */
  readonly deliveryUse = Object.fromEntries(DELIVERY_KINDS.map((k) => [k, 0])) as Record<DeliveryKind, number>;
  readonly pickups: Pickup[] = [];
  /** Destructible objects of the floor and how many still stand (sim/props.ts). */
  readonly props: Prop[];
  propsLeft: number;
  readonly interactables: Interactable[] = [];
  readonly reactionQueue: QueuedReaction[] = [];
  readonly tokens = { melee: 0, ranged: 0 };
  readonly flow: FlowField;
  readonly rooms: RoomDirector;
  /** Aim point on the gameplay plane (placed deliveries target it). */
  /** Cast was held on the last step: the view draws the next spell being prepared (looks only). */
  castHeld = false;
  /** Hazard tiles the hero's magic has calmed. */
  readonly ground: Ground;
  aimPointX = 0;
  aimPointY = 0;
  hitStop = 0;
  /** Accessibility/feel setting: hit stop can be disabled without affecting anything else. */
  hitStopEnabled = true;
  private hitStopCooldown = 0;
  private timers: Array<{ t: number; fn: () => void }> = [];
  private readonly byId = new Map<number, Actor>();
  private readonly hash = new SpatialHash<Actor>(2);
  private readonly scratch = new QueryBuffer<Actor>();
  private nextIdValue = 1;
  pendingPhase: Actor | null = null;
  victory = false;
  /** Set when the exit portal of a non-final floor is taken; the run continues on a new World. */
  floorComplete = false;
  gameOver = false;
  /** What hurt the hero last: the defeat names it. One object, rewritten in place. */
  readonly wound: Wound = { cause: null, by: null, attack: null, element: null };
  /** Whose blow left the last lingering status on the hero. */
  private readonly affliction: { by: string | null; attack: string | null } = { by: null, attack: null };
  /** The Weavers' Hearth (spec D11): casting and strikes are off; movement, dash and Interact work as anywhere. */
  readonly hub: boolean;
  /** The Hearth's input with cast and strike cleared, reused every tick (no allocation). */
  private readonly calmInput: SimInput = { ...EMPTY_INPUT };
  /** Presses made while a hit stop froze the simulation (see `latchPresses`), and the input that delivers them. */
  private readonly latchInput: SimInput = { ...EMPTY_INPUT };
  private readonly mergedInput: SimInput = { ...EMPTY_INPUT };
  private pressLatched = false;

  constructor(readonly floor: Floor, readonly run: RunState) {
    this.map = floor.map;
    this.hub = floor.kind === 'hub';
    const biome = BIOME_BY_ID.get(floor.biomeId);
    if (!biome) throw new Error(`Unknown biome ${floor.biomeId}`);
    this.biome = biome;
    this.rngCombat = streamFor(floor.seed, 'combat');
    this.rngAi = streamFor(floor.seed, 'ai');
    this.rngTrait = streamFor(floor.seed, 'trait');
    this.rngProps = streamFor(floor.seed, 'props.scatter');
    this.props = createProps(floor);
    this.propsLeft = this.props.length;
    this.ground = createGround(floor);
    // A boon never outlives its floor.
    run.clearBoons();
    for (let i = 0; i < PROJECTILE_POOL; i++) this.projectiles.push(emptyProjectile());
    const start = floor.rooms[floor.startRoom];
    this.player = this.createActor(TEAM_PLAYER, start.cx + 0.5, start.cy + 0.5, FEEL.playerRadius);
    const stats = run.getStats();
    this.player.maxHp = this.player.hp = stats.maxHp;
    if (run.carryHp !== null) {
      // Arriving on a new floor restores part of the missing health (FLOORS.healOnArrive).
      const carried = Math.min(stats.maxHp, Math.max(1, run.carryHp));
      this.player.hp = Math.min(stats.maxHp, carried + (stats.maxHp - carried) * FLOORS.healOnArrive);
    }
    this.player.height = 1.6;
    this.ps = createPlayerState(stats);
    // A Loom slot cut by the Unraveler never outlives its floor.
    if (run.severedSlot !== null) run.restoreSlot();
    this.flow = new FlowField(this.map);
    this.rooms = new RoomDirector(this);
  }

  get stats(): PlayerStats {
    return this.run.getStats();
  }

  nextId(): number {
    return this.nextIdValue++;
  }

  isPlayerTeam(team: number): boolean {
    return team === TEAM_PLAYER;
  }

  actorById(id: number): Actor | undefined {
    const a = this.byId.get(id);
    return a && a.alive ? a : undefined;
  }

  private createActor(team: number, x: number, y: number, radius: number): Actor {
    const a = emptyActor(this.nextId(), team, x, y, radius);
    this.actors.push(a);
    this.byId.set(a.id, a);
    return a;
  }

  /**
   * `grace`: spawn without a portal and act after this many seconds (death splits); otherwise the portal
   * time is the grace period.
   */
  spawnEnemy(defId: string, x: number, y: number, opts: { elite?: boolean; room?: number; summonerId?: number; grace?: number; trait?: EliteTraitId } = {}): Actor {
    const def = getEnemy(defId);
    const elite = !!opts.elite;
    const a = this.createActor(TEAM_ENEMY, x, y, def.radius * (elite ? ELITE_AFFIX.sizeMul : 1));
    a.def = def;
    a.elite = elite;
    a.height = def.height * (elite ? ELITE_AFFIX.sizeMul : 1);
    const boss = def.archetype === 'boss';
    a.maxHp = a.hp = def.hp * (elite ? ELITE_AFFIX.hpMul : 1) * this.depthHpScale(opts.room ?? -1) * this.run.floorHpMul(boss);
    a.maxPoise = a.poise = def.poise * (elite ? ELITE_AFFIX.poiseMul : 1);
    a.armor = def.armor;
    a.damageMul = (elite ? ELITE_AFFIX.damageMul : 1) * this.run.floorDamageMul();
    a.roomIndex = opts.room ?? this.map.roomAt(x, y);
    a.summonerId = opts.summonerId ?? 0;
    if (elite) {
      giveTrait(a, opts.trait ?? traitOf(def, this.floor.seed, a.roomIndex));
      this.events.emit('eliteMet', { actorId: a.id, trait: a.trait! });
    }
    a.ai = createAI(this.rngAi.next());
    if (opts.grace !== undefined) a.ai.timer = opts.grace;
    else this.events.emit('spawnPortal', { x, y, duration: COMBAT.spawnPortalTime, elite });
    return a;
  }

  private depthHpScale(room: number): number {
    const depth = room >= 0 ? this.floor.rooms[room].depth : 0;
    return 1 + Math.max(0, depth - 1) * 0.08;
  }

  aliveEnemiesInRoom(room: number): number {
    let n = 0;
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a.alive && a.team === TEAM_ENEMY && a.roomIndex === room) n++;
    }
    return n;
  }

  /** All living actors of `team` within radius (fresh array — safe to nest). */
  /** Live actors of `team` overlapping the circle, as a new array (for event-driven callers). */
  queryTeam(team: number, x: number, y: number, r: number): Actor[] {
    const buf = this.scratch;
    this.hash.query(x, y, r, buf);
    const out: Actor[] = [];
    for (let i = 0; i < buf.count; i++) {
      const a = buf.items[i];
      if (a.alive && a.team === team) out.push(a);
    }
    return out;
  }

  /** Allocation-free variant for per-tick callers: fills `out` (reset first) and returns it. */
  queryTeamInto(team: number, x: number, y: number, r: number, out: QueryBuffer<Actor>): QueryBuffer<Actor> {
    const buf = this.scratch;
    this.hash.query(x, y, r, buf);
    out.reset();
    for (let i = 0; i < buf.count; i++) {
      const a = buf.items[i];
      if (a.alive && a.team === team) out.push(a);
    }
    return out;
  }

  /** Living actors of `a`'s own team within `gap` of its body, `a` included, for its every step: fills `out` and returns it. */
  neighboursOf(a: Actor, gap: number, out: QueryBuffer<Actor>): QueryBuffer<Actor> {
    const buf = this.hash.near(a, a.radius + gap, this.scratch);
    out.reset();
    for (let i = 0; i < buf.count; i++) if (buf.items[i].alive && buf.items[i].team === a.team) out.push(buf.items[i]);
    return out;
  }

  queryEnemiesOfTeam(team: number, x: number, y: number, r: number): Actor[] {
    return this.queryTeam(team === TEAM_PLAYER ? TEAM_ENEMY : TEAM_PLAYER, x, y, r);
  }

  nearestEnemyOf(team: number, x: number, y: number, r: number, exclude?: ReadonlySet<number> | readonly number[]): Actor | null {
    let best: Actor | null = null;
    let bestD = r * r;
    const targetTeam = team === TEAM_PLAYER ? TEAM_ENEMY : TEAM_PLAYER;
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (!a.alive || a.team !== targetTeam || a.ai?.state === 'spawning') continue;
      if (exclude && (Array.isArray(exclude) ? (exclude as readonly number[]).includes(a.id) : (exclude as ReadonlySet<number>).has(a.id))) continue;
      const d = (a.x - x) ** 2 + (a.y - y) ** 2;
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  addTimer(t: number, fn: () => void): void {
    this.timers.push({ t, fn });
  }

  /** Global hit stop, rate-limited (`FEEL.hitStopRateLimit`); `force` ignores the rate limit (a boss falling), never the setting. */
  requestHitStop(duration: number, force = false): void {
    if (!this.hitStopEnabled || (this.hitStopCooldown > 0 && !force)) return;
    this.hitStop = Math.max(this.hitStop, duration);
    this.hitStopCooldown = FEEL.hitStopRateLimit;
    this.events.emit('hitStop', { duration });
  }

  spawnProjectile(init: Partial<Projectile> & { team: number; x: number; y: number; vx: number; vy: number; packet: DamagePacket }): Projectile | null {
    if (this.activeProjectiles >= PROJECTILE_POOL) return null;
    for (const p of this.projectiles) {
      if (p.active) continue;
      const hitIds = p.hitIds;
      hitIds.length = 0; // reuse the pooled array unless the caller provides one
      Object.assign(p, PROJECTILE_DEFAULTS, init);
      if (!init.hitIds) p.hitIds = hitIds;
      p.active = true;
      p.id = this.nextId();
      p.speed = Math.sqrt(init.vx * init.vx + init.vy * init.vy);
      p.maxLife = p.life;
      this.activeProjectiles++;
      return p;
    }
    return null;
  }

  killProjectile(p: Projectile): void {
    if (!p.active) return;
    p.active = false;
    this.activeProjectiles--;
  }

  onPlayerDamaged(amount: number, dot: boolean): void {
    if (!dot) this.player.invuln = Math.max(this.player.invuln, FEEL.hurtInvuln);
    this.events.emit('playerHurt', { amount, hp: this.player.hp });
    this.events.emit('shake', { trauma: Math.min(0.5, 0.15 + amount / 60) });
    this.gear.onHurt(amount, dot);
    if (!dot) this.deeds.onHurt();
    if (!dot) this.swing.onHurt(amount);
  }

  healPlayer(amount: number, silent = false): void {
    if (!this.player.alive || amount <= 0) return;
    amount *= this.stats.healMul;
    const before = this.player.hp;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + amount);
    const healed = this.player.hp - before;
    this.deeds.onSpareHealing(amount - healed);
    if (!silent && healed > 0.5) this.events.emit('heal', { x: this.player.x, y: this.player.y, amount: healed });
  }

  staggerActor(a: Actor): void {
    if (!a.ai || !a.def) return;
    a.poise = a.maxPoise;
    if (a.def.archetype === 'exploder') return;
    if (a.ai.state === 'latched') detachLatch(this, a);
    const boss = a.def.archetype === 'boss';
    // A stagger during a Lantern Stag's Mend windup interrupts it (its own stagger time and full cooldown).
    if (a.ai.state === 'windup' && a.ai.attack?.kind === 'mend') {
      interruptMend(this, a);
      return;
    }
    if (a.ai.state === 'windup' || a.ai.state === 'active') {
      cancelTelegraphs(this, a.ai);
    }
    releaseToken(this, a);
    // Thrown off balance again while already down: a longer rest is never cut short.
    a.ai.timer = Math.max(a.ai.state === 'stagger' ? a.ai.timer : 0, boss ? COMBAT.bossStaggerTime : COMBAT.staggerTime);
    a.ai.state = 'stagger';
    if (boss) a.coreExposed = Math.max(a.coreExposed, COMBAT.bossStaggerTime);
    this.events.emit('stagger', { actorId: a.id, x: a.x, y: a.y });
    this.deeds.onStagger(a);
  }

  clampBossDamage(target: Actor, amount: number): number {
    // The Sovereign's Mantle is a guard: its damage never moves the phases.
    if (target.def?.archetype !== 'boss' || target.phase >= 3 || target.def.boss?.role === 'mantle') return amount;
    const threshold = target.maxHp * (target.phase === 1 ? 0.66 : 0.33);
    if (target.hp - amount <= threshold) {
      this.pendingPhase = target;
      return Math.max(0, target.hp - threshold);
    }
    return amount;
  }

  /** A blow that got through to the hero. A reaction or an arc has no author of its own: it belongs to the blow before it. */
  noteWound(p: DamagePacket, element: ElementId | null): void {
    const cause = p.cause ?? 'enemy';
    if (cause === 'enemy' && !p.by) return;
    const w = this.wound;
    w.cause = cause;
    w.element = element;
    w.by = cause === 'status' ? this.affliction.by : p.by ?? null;
    w.attack = cause === 'status' ? this.affliction.attack : p.attack ?? null;
    if (cause !== 'enemy' || p.flags & DMG_NO_STATUS || p.elements.length === 0) return;
    this.affliction.by = w.by;
    this.affliction.attack = w.attack;
  }

  killActor(a: Actor): void {
    if (!a.alive) return;
    if (a.team === TEAM_PLAYER) {
      if (this.run.revivesLeft() > 0) {
        this.run.revivesUsed++;
        a.hp = a.maxHp * FLOORS.secondLife;
        a.invuln = 2;
        this.events.emit('playerDeath', { revived: true });
        return;
      }
      a.alive = false;
      a.hp = 0;
      this.gameOver = true;
      this.events.emit('playerDeath', { revived: false });
      return;
    }
    if (rulePreventsDeath(this, a)) return;
    a.alive = false;
    a.hp = 0;
    releaseToken(this, a);
    if (a.ai && (a.ai.state === 'windup' || a.ai.state === 'active')) cancelTelegraphs(this, a.ai);
    const def = a.def!;
    const boss = def.archetype === 'boss';
    this.run.kills++;
    if (a.elite) {
      this.run.elitesKilled++;
      this.requestHitStop(FEEL.hitStopKillElite);
    } else if (!boss) this.requestHitStop(FEEL.hitStopKill);
    // A boss falling is the biggest beat of a floor: its hit stop ignores the rate limit (art bible §8.2).
    if (boss) this.requestHitStop(FEEL.hitStopBossKill, true);
    if (a.summonerId) {
      const summoner = this.byId.get(a.summonerId);
      if (summoner) summoner.summonCount = Math.max(0, summoner.summonCount - 1);
    }
    this.events.emit('kill', { x: a.x, y: a.y, enemyId: def.id, elite: a.elite, boss, actorId: a.id, color: def.accent });
    const gold = def.gold * (a.elite ? ELITE_AFFIX.goldMul : boss ? 1 : this.biome.foeGold ?? 1) * this.stats.goldMul * this.run.floorGoldMul();
    if (boss) this.addTimer(ROOMS.bossSpoilsDelay, () => { this.events.emit('spoils', { x: a.x, y: a.y, tier: 'boss', color: def.accent }); this.dropGold(a.x, a.y, gold); });
    else this.dropGold(a.x, a.y, gold);
    if (a.elite) this.events.emit('spoils', { x: a.x, y: a.y, tier: 'elite', color: def.accent });
    if (this.rngCombat.next() < (a.elite ? 0.6 : 0.06)) this.dropPickup('heal', a.x, a.y, 12);
    onEnemyKilled(this, a);
    onTraitDeath(this, a);
    this.gear.onKill(a);
    this.deeds.onKill(a);
    if (a.elite) this.rooms.onEliteKilled(a);
    if (boss) this.rooms.onBossKilled(a);
  }

  /** Removes an enemy without a kill (an Echo Thief escaping): no reward, no kill count. */
  despawnActor(a: Actor): void {
    if (!a.alive || a.team === TEAM_PLAYER) return;
    a.alive = false;
    releaseToken(this, a);
    if (a.ai && (a.ai.state === 'windup' || a.ai.state === 'active')) cancelTelegraphs(this, a.ai);
    if (a.summonerId) {
      const summoner = this.byId.get(a.summonerId);
      if (summoner) summoner.summonCount = Math.max(0, summoner.summonCount - 1);
    }
  }

  /** Part of a coin still owed: multipliers pay in full over many drops. */
  private goldOwed = 0;

  /** Throws `total` gold on the floor in whole coins that add up to it. Whatever is worth something pays at least one. */
  dropGold(x: number, y: number, total: number, rng = this.rngCombat): void {
    if (total <= 0) return;
    const coins = Math.min(8, Math.max(1, Math.round(total / 4))), whole = Math.max(1, Math.floor(total + this.goldOwed + 1e-9));
    this.goldOwed = Math.max(0, total + this.goldOwed - whole);
    const tier = whole >= PICKUPS.purse[1] ? 2 : whole >= PICKUPS.purse[0] ? 1 : 0, each = Math.floor(whole / coins), more = whole % coins;
    for (let i = 0; i < coins; i++) {
      const k = this.dropPickup('gold', x, y, each + (i < more ? 1 : 0), rng);
      k.vx *= PICKUPS.scatter[tier];
      k.vy *= PICKUPS.scatter[tier];
    }
    this.events.emit('goldSpill', { x, y, amount: whole, tier });
  }

  dropPickup(kind: PickupKind, x: number, y: number, amount: number, rng = this.rngCombat, boon: string | null = null): Pickup {
    const ang = rng.next() * Math.PI * 2;
    const sp = 2 + rng.next() * 3;
    const k: Pickup = { id: this.nextId(), kind, x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, amount, boon, age: 0, pull: 0 };
    this.pickups.push(k);
    return k;
  }

  /** Advances the simulation by one fixed step. */
  update(dt: number, input: SimInput): void {
    if (this.hub) input = this.calm(input);
    if (this.hitStopCooldown > 0) this.hitStopCooldown -= dt;
    // To the nearest step: counted to zero, a pause of two steps and a crumb held the picture for three.
    if (this.hitStop > dt / 2) {
      this.hitStop -= dt;
      // The caller has already consumed these presses: hold them, so a hit stop never eats input.
      this.latchPresses(input);
      return;
    }
    if (this.pressLatched) input = this.releaseLatch(input);
    if (this.heart.worn > 0) input = wornInput(this, input);
    this.time += dt;
    this.tick++;
    this.run.time += dt;
    this.run.tickBoons(dt);

    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t -= dt;
      if (t.t <= 0) {
        this.timers.splice(i, 1);
        t.fn();
      }
    }

    this.hash.clear();
    for (let i = 0; i < this.actors.length; i++) if (this.actors[i].alive) this.hash.insert(this.actors[i]);

    if (this.player.alive) {
      this.gear.update(dt);
      this.deeds.update();
      updatePlayer(this, input, dt);
    } else settlePlayer(this.player, dt);
    updateTraits(this, dt);
    updateWeave(this, dt);
    updateEnemies(this, dt);
    updateEnemyRules(this, dt);
    updateBossRules(this, dt);
    updateArena(this, dt);
    updateLeavings(this, dt);
    updateProjectiles(this, dt);
    updateDeliveries(this, dt);
    updateProps(this, dt);
    updateGround(this, dt);
    for (let i = 0; i < this.actors.length; i++) if (this.actors[i].alive) tickStatuses(this, this.actors[i], dt);
    processReactions(this);
    if (this.pendingPhase) {
      const boss = this.pendingPhase;
      this.pendingPhase = null;
      this.rooms.beginBossPhase(boss);
    }
    // While the Unraveler's sever is marking a slot, Interact moves the mark instead of reaching the room.
    this.rooms.update(dt, input.interactPressed && severMarking(this) ? (cycleSeverMark(this), NO_INTERACT(input)) : input);
    this.compactActors();
  }

  /** Keeps the presses of a frozen tick for the first tick after it. */
  private latchPresses(input: SimInput): void {
    const l = this.latchInput;
    l.dashPressed ||= input.dashPressed;
    l.strikePressed ||= input.strikePressed;
    l.interactPressed ||= input.interactPressed;
    l.castPressed ||= input.castPressed;
    this.pressLatched = l.castPressed || l.dashPressed || l.strikePressed || l.interactPressed;
  }

  /** The live input of this tick plus the presses made during the hit stop that just ended (a reused object). */
  private releaseLatch(input: SimInput): SimInput {
    const l = this.latchInput;
    const m = Object.assign(this.mergedInput, input);
    m.dashPressed ||= l.dashPressed;
    m.strikePressed ||= l.strikePressed;
    m.interactPressed ||= l.interactPressed;
    m.castPressed ||= l.castPressed;
    l.castPressed = l.dashPressed = l.strikePressed = l.interactPressed = false;
    this.pressLatched = false;
    return m;
  }

  /** `input` with casting and strikes off (the Hearth), copied into a reused object. */
  private calm(input: SimInput): SimInput {
    const c = this.calmInput;
    c.moveX = input.moveX;
    c.moveY = input.moveY;
    c.aimX = input.aimX;
    c.aimY = input.aimY;
    c.dashPressed = input.dashPressed;
    c.interactPressed = input.interactPressed;
    c.castHeld = false;
    c.castPressed = false;
    c.strikePressed = false;
    c.strikeHeld = false;
    return c;
  }

  private compactActors(): void {
    if (this.tick % 120 !== 0) return;
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const a = this.actors[i];
      if (!a.alive && a.team !== TEAM_PLAYER) {
        this.actors.splice(i, 1);
        this.byId.delete(a.id);
      }
    }
  }
}

/** Scalar defaults applied when a pooled projectile is reused (packet and hitIds come from the spawner/pool). */
const PROJECTILE_DEFAULTS: Readonly<Omit<Projectile, 'packet' | 'hitIds'>> = {
  strike: null, active: false, id: 0, team: 0, x: 0, y: 0, vx: 0, vy: 0, speed: 0, radius: 0.2, life: 1, maxLife: 1, pierce: 0,
  bounces: 0, homing: 0, homingTarget: 0, homingTimer: 0, splits: 0, generation: 0, detonate: false, shape: 'orb',
  color: 0xffffff, boss: false, tint: false, by: '', pullRadius: 0, bounceBurst: 0, areaMul: 1, boomerang: false, returning: false, wave: 0, wavePhase: 0, turn: 0,
};

function emptyProjectile(): Projectile {
  return {
    strike: null, active: false, id: 0, team: 0, x: 0, y: 0, vx: 0, vy: 0, speed: 0, radius: 0.2, life: 1, maxLife: 1, pierce: 0,
    bounces: 0, homing: 0, homingTarget: 0, homingTimer: 0, splits: 0, generation: 0, detonate: false, shape: 'orb',
    color: 0xffffff, tint: false, by: '', boss: false, pullRadius: 0, bounceBurst: 0, areaMul: 1, boomerang: false, returning: false, wave: 0, wavePhase: 0, turn: 0,
    packet: { amount: 0, elements: [], potency: 1, critChance: 0, critMul: 2, sourceTeam: 0, sourceX: 0, sourceY: 0, knockback: 0, lifesteal: 0, chillBonus: 0, root: false, flags: 0, weave: null },
    hitIds: [],
  };
}

function emptyActor(id: number, team: number, x: number, y: number, radius: number): Actor {
  return {
    id, team, def: null, alive: true, x, y, vx: 0, vy: 0, kx: 0, ky: 0, radius, height: 1,
    facing: Math.PI / 2, hp: 1, maxHp: 1, poise: 1, maxPoise: 1, armor: 0, status: new StatusSet(), flash: 0,
    invuln: 0, reactionCd: 0, elite: false, damageMul: 1, speedMul: 1, roomIndex: -1, summonerId: 0, summonCount: 0,
    ai: null, phase: 1, coreExposed: 0, rule: null, splitChild: false, rally: 0,
    trait: null, traitN: 0, traitT: 0, traitX: x, traitY: y,
  };
}

function createAI(phase: number): AIState {
  return {
    state: 'spawning', timer: COMBAT.spawnPortalTime, brainTimer: phase * 0.1, attack: null, cooldowns: new Map(),
    aimX: 0, aimY: 0, dirX: 0, dirY: 1, strafeSign: phase > 0.5 ? 1 : -1, strafeTimer: 1 + phase, hitDone: false,
    tokenHeld: false, telegraphId: 0, repeatsLeft: 0, emitTimer: 0, emitAngle: 0, anchored: false, anchorX: 0, anchorY: 0,
    reach: 0, hiddenSince: -1, walled: false, chainLeft: 0, extraTelegraphs: 0, last: '', sweep: 1,
    orbit: false, orbitAngle: 0, orbitRadius: 0, waitSince: -1, calledUntil: -1, holdUntil: -1, answering: false, veil: 0, veiled: false,
  };
}

/** The numbers of each shape that take fractions (core/fractions.ts). A new timer, angle or place goes on its list: tests/fractions.test.ts. */
export const ACTOR_FRACTIONS = [
  'x', 'y', 'vx', 'vy', 'kx', 'ky', 'radius', 'height', 'facing', 'hp', 'maxHp', 'poise', 'maxPoise', 'armor', 'flash', 'invuln', 'reactionCd',
  'damageMul', 'speedMul', 'coreExposed', 'rally', 'traitN', 'traitT', 'traitX', 'traitY',
] as const satisfies ReadonlyArray<keyof Actor>;
export const AI_FRACTIONS = [
  'timer', 'brainTimer', 'aimX', 'aimY', 'dirX', 'dirY', 'strafeTimer', 'emitTimer', 'emitAngle', 'anchorX', 'anchorY', 'reach', 'hiddenSince',
  'orbitAngle', 'orbitRadius', 'waitSince', 'calledUntil', 'holdUntil', 'veil', 'sweep',
] as const satisfies ReadonlyArray<keyof AIState>;
export const PROJECTILE_FRACTIONS = [
  'x', 'y', 'vx', 'vy', 'speed', 'radius', 'life', 'maxLife', 'homing', 'homingTimer', 'pullRadius', 'bounceBurst', 'areaMul', 'wave', 'wavePhase', 'turn',
] as const satisfies ReadonlyArray<keyof Projectile>;
declareFractions(() => emptyActor(0, 0, 0, 0, 0), ACTOR_FRACTIONS);
declareFractions(() => createAI(0), AI_FRACTIONS);
declareFractions(emptyProjectile, PROJECTILE_FRACTIONS);
