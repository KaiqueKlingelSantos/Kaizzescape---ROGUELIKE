import { getScene, SECRET_RULES, type SceneSpot } from '../data/secrets';
import { stopRain } from './duel';
import { getPath } from '../data/sigilPaths';
import { ExploreDirector } from './explore';
import { MechanismDirector } from './mechanisms';
import { TraceDirector } from './traces';
import { rearmFusion } from './traits';
import { CHEST_REWARDS, ECONOMY, FEEL, HEART, PICKUPS, ROOMS } from '../data/balance';
import { bossTitleOf, getEnemy, type EnemyDef } from '../data/enemies';
import { onBossPhase, pairPartner } from './bossRules';
import { sceneSpot, type Room } from '../world/dungeon';
import { secretDoor } from '../world/hidden';
import { Tile } from '../world/tilemap';
import { cancelTelegraphs, releaseToken, setCooldown } from './enemyAI';
import { clearGlyphs } from './arena';
import { gatherGold, updatePickups } from './pickups';
import { getSigil, RARITIES, type Rarity } from '../data/sigils';
import { getRelic } from '../data/relics';
import { GEAR_LOOT, getGear, type GearSlot, type GearSource } from '../data/gear';
import { gearPrice, type GearItem } from './gearItems';
import { TEAM_ENEMY, type Actor, type Interactable, type InteractableKind, type SimEvents } from './types';
import type { SimInput, World } from './world';
import { length } from '../core/math';

/**
 * Room flow for one floor: arming and sealing doors, encounter waves, clearing, rewards,
 * interactables (choices, chests, shop, shrine, Fusion Loom, exit portal), pickups, secret walls and the boss fight.
 *
 * Lifecycle per combat room: idle → armed (player crossed the threshold) → active (doors sealed,
 * waves spawning) → cleared (doors open, reward placed). Non-combat rooms start cleared.
 */
export type RoomPhase = 'idle' | 'armed' | 'active' | 'cleared';

export interface RoomRuntime {
  phase: RoomPhase;
  wave: number;
  waveDelay: number;
  visited: boolean;
}

/** Combat rooms seal and spawn waves; a secret room with waves holds a secret boss. */
function isCombatRoom(room: Room): boolean {
  return room.type === 'combat' || room.type === 'elite' || room.type === 'boss' || (room.type === 'secret' && room.waves.length > 0);
}

/** The first boss in a room's waves (secret boss rooms), if any. */
function waveBoss(room: Room): EnemyDef | null {
  for (const wave of room.waves) for (const slot of wave) {
    const def = getEnemy(slot.enemyId);
    if (def.archetype === 'boss') return def;
  }
  return null;
}

const introOf = bossTitleOf;

/** An opened chest whose lid is still coming up. */
interface Spill { it: Interactable; wait: number; loot: Pick<SimEvents['loot'], 'kind' | 'id' | 'amount'> | null; purse: number; gear: GearItem[] }

export class RoomDirector {
  readonly state: RoomRuntime[];
  /** When a secret wall last answered a blow it could not open to. */
  private knockedAt = -Infinity;
  /** The wall that hides something, while it stands, and when light last showed it. */
  private readonly secret: { x: number; y: number } | null;
  private glimpsedAt = -Infinity;
  /** Fights won on this floor. */
  private fightsCleared = 0;
  /** Last room the player stood in (corridors keep the previous value). */
  current = -1;
  /** Events, root gates and what they do to the next fight. */
  readonly explore: ExploreDirector;
  /** The second key to the secret wall. */
  readonly mechanism: MechanismDirector;
  readonly traces: TraceDirector;
  private promptId: number | null = null;
  /** What a shrine gave for its price, kept back while the shrine answers, and when it is shown. */
  private answering: { it: Interactable; at: number } | null = null;
  private bossSpawned = false;
  private readonly spills: Spill[] = [];

  constructor(private readonly world: World) {
    this.secret = secretDoor(world.floor);
    const floor = world.floor;
    this.state = floor.rooms.map((r) => ({ phase: isCombatRoom(r) ? 'idle' : 'cleared', wave: 0, waveDelay: 0, visited: false }));
    if (floor.kind === 'hub') this.placeStations();
    else for (const room of floor.rooms) if (!isCombatRoom(room)) this.placeStaticContent(room);
    this.explore = new ExploreDirector(world);
    this.explore.placeGates((room, x, y, itemId) => this.addInteractable('feature', room, x, y, { itemId }));
    this.mechanism = new MechanismDirector(world, (room, x, y, itemId) => this.addInteractable('mechanism', floor.rooms[room], x, y, { itemId }));
    this.traces = new TraceDirector(world, (room, x, y, itemId) => this.addInteractable('trace', floor.rooms[room], x, y, { itemId }));
  }

  /** The Hearth: one reusable interactable per station, on its layout spot (no start kit, shop or chest). */
  private placeStations(): void {
    const floor = this.world.floor;
    const room = floor.rooms[floor.startRoom];
    for (const s of floor.stations ?? []) this.addInteractable('station', room, s.x + 0.5, s.y + 0.5, { itemId: s.id });
  }

  /** The hero stands in a sealed fight. */
  get fighting(): boolean {
    return this.current >= 0 && this.state[this.current].phase === 'active';
  }

  get bossRoom(): Room {
    return this.world.floor.rooms[this.world.floor.bossRoom];
  }

  // ------------------------------------------------------------------ per tick
  update(dt: number, input: SimInput): void {
    const w = this.world;
    const p = w.player;
    const idx = w.map.roomAt(p.x, p.y);
    if (idx >= 0 && idx !== this.current) this.enterRoom(idx);
    if (this.current >= 0) this.updateRoom(w.floor.rooms[this.current], dt);
    updatePickups(w, dt, this.fighting);
    this.spill(dt);
    this.mechanism.update(dt);
    if (this.answering && this.world.time >= this.answering.at) this.interact(this.answering.it);
    this.updateInteraction(input);
  }

  private enterRoom(idx: number): void {
    const w = this.world;
    this.current = idx;
    const st = this.state[idx];
    if (!st.visited) {
      st.visited = true;
      w.events.emit('roomEnter', { room: idx, type: w.floor.rooms[idx].type });
    }
    if (st.phase === 'idle') st.phase = 'armed';
  }

  private updateRoom(room: Room, dt: number): void {
    const w = this.world;
    const st = this.state[room.index];
    if (st.phase === 'armed') {
      if (this.playerInset(room)) this.seal(room);
      return;
    }
    if (st.phase !== 'active') return;
    if (room.type === 'boss') {
      if (!this.bossSpawned) {
        st.waveDelay -= dt;
        if (st.waveDelay <= 0) {
          this.bossSpawned = true;
          this.spawnWave(room, 0);
        }
      }
      return;
    }
    const standing = w.aliveEnemiesInRoom(room.index);
    if (standing > (st.wave < room.waves.length ? w.biome.nextWaveAt ?? 0 : 0)) {
      st.waveDelay = ROOMS.waveDelay;
      return;
    }
    st.waveDelay -= dt;
    if (st.waveDelay > 0) return;
    if (st.wave < room.waves.length) this.spawnWave(room, st.wave++);
    else this.clear(room);
  }

  private playerInset(room: Room): boolean {
    const p = this.world.player;
    const k = ROOMS.lockInset;
    return p.x >= room.x + k && p.x <= room.x + room.w - k && p.y >= room.y + k && p.y <= room.y + room.h - k;
  }

  private seal(room: Room): void {
    const w = this.world;
    const st = this.state[room.index];
    this.explore.beforeSeal(room);
    st.phase = 'active';
    this.setDoors(room, Tile.DoorClosed);
    w.events.emit('roomLocked', { room: room.index });
    if (room.type === 'boss') {
      w.events.emit('bossIntro', introOf(getEnemy(w.biome.bossId)));
      st.waveDelay = ROOMS.bossIntroDelay;
    } else {
      const secretBoss = waveBoss(room);
      if (secretBoss) w.events.emit('bossIntro', introOf(secretBoss));
      st.wave = 1;
      st.waveDelay = ROOMS.waveDelay;
      this.spawnWave(room, 0);
    }
  }

  private setDoors(room: Room, to: typeof Tile.DoorClosed | typeof Tile.DoorOpen): void {
    const map = this.world.map;
    const from = to === Tile.DoorClosed ? Tile.DoorOpen : Tile.DoorClosed;
    for (const door of room.doors) for (const t of door.tiles) if (map.get(t.x, t.y) === from) map.set(t.x, t.y, to);
    this.world.flow.invalidate();
    this.world.events.emit('doorsChanged', { room: room.index });
  }

  private spawnWave(room: Room, index: number): void {
    const w = this.world;
    const p = w.player;
    const wave = room.waves[index];
    if (!wave) return;
    rearmFusion(w);
    const far = room.spawnPoints.filter((sp) => length(sp.x - p.x, sp.y - p.y) >= ROOMS.spawnMinPlayerDistance);
    wave.forEach((slot, i) => {
      let x = slot.x;
      let y = slot.y;
      const radius = getEnemy(slot.enemyId).radius;
      const tooClose = length(x - p.x, y - p.y) < ROOMS.spawnMinPlayerDistance;
      const blocked = !w.map.circleFree(x, y, radius, (t) => w.map.isWalkableTile(t));
      if ((tooClose || blocked) && far.length > 0) {
        const sp = far[(i + index * 3) % far.length];
        x = sp.x;
        y = sp.y;
      }
      w.spawnEnemy(slot.enemyId, x, y, { elite: slot.elite, room: room.index });
    });
  }

  private clear(room: Room): void {
    const w = this.world;
    this.state[room.index].phase = 'cleared';
    this.setDoors(room, Tile.DoorOpen);
    w.run.roomsCleared++;
    w.gear.onFightWon();
    w.events.emit('roomCleared', { room: room.index, reward: room.reward });
    this.grantClearReward(room);
    if (++this.fightsCleared === ROOMS.pathKnotAfter) {
      // A secret boss's room has its relics on that side.
      const s = this.freeSpotNear(room.cx + (room.type === 'secret' ? -1.6 : 2.6), room.cy + 0.5);
      this.addInteractable('pathKnot', room, s.x, s.y);
    }
  }

  // ------------------------------------------------------------------ rewards
  private grantClearReward(room: Room): void {
    const w = this.world;
    const spot = this.freeSpotNear(room.cx + 0.5, room.cy + 0.5);
    switch (room.reward) {
      case 'gold':
        w.dropGold(spot.x, spot.y, (ROOMS.roomGoldBase + room.depth * ROOMS.roomGoldPerDepth) * w.stats.goldMul);
        break;
      case 'heal':
        w.dropPickup('heal', spot.x, spot.y, w.player.maxHp * ROOMS.healRewardFraction);
        break;
      case 'sigil':
        this.addInteractable('sigilChoice', room, spot.x, spot.y, { choices: w.run.rollSigilChoices(room.depth, 3) });
        break;
      case 'relic': {
        const choices = w.run.rollRelicChoices(3);
        if (choices.length) this.addInteractable('relicChoice', room, spot.x, spot.y, { choices });
        else w.dropGold(spot.x, spot.y, ECONOMY.relicPrice.uncommon * 0.5);
        break;
      }
      case 'chest':
        // A secret boss guards the secret room's usual chest and cursed relics.
        this.placeSecretReward(room);
        break;
      default:
        break;
    }
  }

  /** The secret room's chest, plus two cursed relics: one may be taken (or none). */
  private placeSecretReward(room: Room): void {
    const w = this.world;
    const cx = room.cx + 0.5;
    const cy = room.cy + 0.5;
    const scene = room.scene && getScene(room.scene.id);
    const at = (spot: SceneSpot | undefined, x: number, y: number) => {
      if (!spot) return this.freeSpotNear(x, y);
      const t = sceneSpot(room, spot);
      return this.freeSpotNear(t.x + 0.5, t.y + 0.5);
    };
    const s = at(scene?.chest, cx, cy);
    this.addInteractable('chest', room, s.x, s.y);
    const cursed = w.run.rollRelicChoices(2, 'cursed');
    if (cursed.length) {
      const c = at(scene?.relics, cx + 1.6, cy);
      this.addInteractable('relicChoice', room, c.x, c.y, { choices: cursed });
    }
  }

  /**
   * The run's start-kit choices (an expedition's catch-up kit and the Peddler's supplies): one sigil or relic choice
   * each, in a row past the prompt radius so none prompts on arrival. Rolled at the floor's tier.
   */
  private placeStartChoices(room: Room): void {
    const w = this.world;
    const kinds: InteractableKind[] = [
      ...Array.from({ length: w.run.startChoices.sigil }, () => 'sigilChoice' as const),
      ...Array.from({ length: w.run.startChoices.relic }, () => 'relicChoice' as const),
    ];
    const px = w.player.x;
    const py = w.player.y;
    const minD = ROOMS.interactRadius + ROOMS.kitOfferClearance;
    kinds.forEach((kind, i) => {
      const dx = (i - (kinds.length - 1) / 2) * ROOMS.kitOfferSpacing;
      let s = this.freeSpotNear(px + dx, py + ROOMS.kitOfferDistance, px, py, minD);
      if (length(s.x - px, s.y - py) < minD) s = this.freeSpotNear(px + dx, py - ROOMS.kitOfferDistance, px, py, minD);
      const choices = kind === 'sigilChoice' ? w.run.rollSigilChoices(room.depth, 3) : w.run.rollRelicChoices(3);
      if (choices.length) this.addInteractable(kind, room, s.x, s.y, { choices });
    });
  }

  /** Content that exists from the start of the floor (visible before the player arrives). */
  private placeStaticContent(room: Room): void {
    const w = this.world;
    const cx = room.cx + 0.5;
    const cy = room.cy + 0.5;
    switch (room.type) {
      case 'treasure': {
        const s = this.freeSpotNear(cx, cy);
        this.addInteractable('chest', room, s.x, s.y);
        break;
      }
      case 'secret':
        // Cursed relics live only behind secret walls: two offered, one may be taken (or none).
        this.placeSecretReward(room);
        break;
      case 'event': {
        const s = this.freeSpotNear(cx, cy);
        if (room.eventId) this.addInteractable('feature', room, s.x, s.y, { itemId: room.eventId });
        else this.addInteractable('shrine', room, s.x, s.y, { price: ROOMS.shrineHpCost });
        break;
      }
      case 'start':
        // The Prison Heart's antechamber: a healing thread on the way to the throne (it does not expire).
        if (room.reward === 'heal') {
          const door = room.doors[0]?.tiles[1];
          const tx = door ? cx + Math.sign(door.x + 0.5 - cx) * Math.min(3, Math.abs(door.x + 0.5 - cx)) : cx;
          const ty = door ? cy + Math.sign(door.y + 0.5 - cy) * Math.min(3, Math.abs(door.y + 0.5 - cy)) : cy;
          const s = this.freeSpotNear(tx, ty);
          w.pickups.push({ id: w.nextId(), kind: 'heal', x: s.x, y: s.y, vx: 0, vy: 0, amount: w.player.maxHp * HEART.healFraction, boon: null, age: PICKUPS.settle.heal, pull: 0 });
        }
        if (w.run.floorIndex === 0) this.placeStartChoices(room);
        break;
      case 'shop': {
        const sigils = w.run.rollSigilChoices(room.depth + 1, 3);
        const offsets = [-3, -1.5, 0, 1.5, 3];
        const items: Array<{ kind: InteractableKind; itemId: string | null; price: number }> = sigils.map((id) => ({ kind: 'shopSigil' as const, itemId: id, price: w.run.sigilPrice(id) }));
        const relic = w.run.rollRelicChoices(1)[0];
        if (relic) items.push({ kind: 'shopRelic', itemId: relic, price: w.run.relicPrice(relic) });
        items.push({ kind: 'shopHeal', itemId: null, price: w.run.price(ECONOMY.healPrice) });
        items.forEach((item, i) => {
          const s = this.freeSpotNear(cx + offsets[i % offsets.length], cy + (i >= offsets.length ? 1.5 : 0));
          this.addInteractable(item.kind, room, s.x, s.y, { itemId: item.itemId, price: item.price });
        });
        const loom = this.freeSpotNear(cx, cy - 2.2);
        this.addInteractable('fusionLoom', room, loom.x, loom.y, { price: w.run.price(ECONOMY.fusionPrice) });
        const [piece] = this.findIn('shop');
        const g = this.freeSpotNear(cx, cy + 1.8);
        this.addInteractable('shopGear', room, g.x, g.y, { gear: [piece], price: w.run.price(gearPrice(piece)) });
        break;
      }
      default:
        break;
    }
  }

  private addInteractable(kind: InteractableKind, room: Room, x: number, y: number, extra: Partial<Interactable> = {}): Interactable {
    const it: Interactable = { id: this.world.nextId(), kind, x, y, room: room.index, used: false, price: 0, itemId: null, choices: [], paid: false, ...extra };
    this.world.interactables.push(it);
    return it;
  }

  /**
   * Nearest plain floor tile center (not hazard, not obstacle, not taken by another interactable), optionally at
   * least `minD` from (`awayX`, `awayY`).
   */
  private freeSpotNear(x: number, y: number, awayX = 0, awayY = 0, minD = 0): { x: number; y: number } {
    const map = this.world.map;
    const tx0 = Math.floor(x);
    const ty0 = Math.floor(y);
    for (let r = 0; r <= 5; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const tx = tx0 + dx;
          const ty = ty0 + dy;
          if (map.get(tx, ty) !== Tile.Floor) continue;
          const cx = tx + 0.5;
          const cy = ty + 0.5;
          if (!map.circleFree(cx, cy, 0.45, (t) => t === Tile.Floor)) continue;
          if (this.world.interactables.some((i) => length(i.x - cx, i.y - cy) < 1.2)) continue;
          if (this.world.props.some((o) => !o.broken && length(o.x - cx, o.y - cy) < 1.1)) continue;
          if (minD > 0 && length(cx - awayX, cy - awayY) < minD) continue;
          return { x: cx, y: cy };
        }
      }
    }
    return { x, y };
  }

  // ------------------------------------------------------------------ interaction
  private updateInteraction(input: SimInput): void {
    const w = this.world;
    const p = w.player;
    let best: Interactable | null = null;
    let bestD: number = ROOMS.interactRadius;
    if (p.alive) {
      for (let i = 0; i < w.interactables.length; i++) {
        const it = w.interactables[i];
        // A fight is no time to read.
        if (it.used || (it.kind === 'trace' && this.fighting)) continue;
        // The one already named keeps the hint until another is clearly nearer (WI-12).
        const d = length(it.x - p.x, it.y - p.y) + (it.id === this.promptId ? -ROOMS.promptHold : 0);
        if (d < bestD && length(it.x - p.x, it.y - p.y) < ROOMS.interactRadius) {
          bestD = d;
          best = it;
        }
      }
    }
    const id = best ? best.id : null;
    if (id !== this.promptId) {
      this.promptId = id;
      w.events.emit('interactPrompt', { id });
    }
    if (!input.interactPressed) return;
    if (best) this.interact(best);
    else if (p.alive) this.refuse();
  }

  /** The key pressed beside something that waits for the room to be won: it says so, for nothing hints at it meanwhile. */
  private refuse(): void {
    const w = this.world, p = w.player;
    for (const it of w.interactables) {
      if (length(it.x - p.x, it.y - p.y) >= ROOMS.interactRadius) continue;
      if (it.kind !== 'trace' && it.kind !== 'mechanism') continue;
      if (it.kind === 'trace' ? it.used || !this.fighting : !this.mechanism.asleep) continue;
      w.events.emit('interactRefused', { kind: it.kind, x: it.x, y: it.y });
      return;
    }
  }

  interactableById(id: number): Interactable | undefined {
    return this.world.interactables.find((i) => i.id === id);
  }

  interact(it: Interactable): void {
    const w = this.world;
    if (this.answering?.it === it) this.answering = null;
    if (it.used) return;
    switch (it.kind) {
      case 'sigilChoice':
      case 'relicChoice':
      case 'shrine':
        // The presentation layer opens the choice / offering dialog and calls choose() / acceptShrine().
        w.events.emit('interact', { interactable: it });
        break;
      case 'chest':
        this.openChest(it);
        break;
      case 'shopSigil':
      case 'shopRelic':
      case 'shopHeal':
        this.buy(it);
        break;
      case 'gearDrop':
      case 'shopGear':
        // The presentation layer compares it with what is worn and calls takeGear() / buyGear().
        w.events.emit('interact', { interactable: it });
        break;
      case 'pathKnot':
        // The presentation layer opens the path screen and calls choosePath().
        w.events.emit('interact', { interactable: it });
        break;
      case 'fusionLoom':
        // The presentation layer opens the Fusion Loom screen and calls fuse().
        w.events.emit('interact', { interactable: it });
        break;
      case 'feature':
        // The presentation layer shows `explore.quote` and calls `explore.resolve`.
        w.events.emit('interact', { interactable: it });
        break;
      case 'mechanism':
        this.mechanism.use(it);
        break;
      case 'trace':
        this.traces.use(it);
        break;
      case 'station':
        // A Hearth station: the presentation opens its screen (Forge, Peddler, Star Table, Hall, seam). Never used up.
        w.events.emit('interact', { interactable: it });
        break;
      case 'exitPortal':
        it.used = true;
        w.events.emit('interact', { interactable: it });
        this.takeAlong();
        w.run.noteFloorCleared();
        if (w.run.isLastFloor) {
          w.victory = true;
          w.events.emit('victory', {});
        } else {
          // The app (or a test harness) builds the next floor's World from the same RunState.
          w.floorComplete = true;
          w.events.emit('floorComplete', { floor: w.run.floorIndex });
        }
        break;
    }
  }

  /** What the shrine asks, and whether the hero has more health than that (it closes otherwise, KZS-088). */
  shrineOffer(): { cost: number; open: boolean } {
    const p = this.world.player;
    const cost = Math.round(p.maxHp * ROOMS.shrineHpCost);
    return { cost, open: p.hp > cost };
  }

  /** Shrine offering: pay a share of max HP to be offered three relics. Refused unless health is above the price. */
  acceptShrine(id: number): boolean {
    const w = this.world;
    const it = this.interactableById(id);
    if (!it || it.kind !== 'shrine' || it.used || it.paid) return false;
    const { cost, open } = this.shrineOffer();
    if (!open) return false;
    w.player.hp -= cost;
    w.events.emit('playerHurt', { amount: cost, hp: w.player.hp });
    w.events.emit('offering', { x: it.x, y: it.y });
    it.paid = true;
    it.choices = w.run.rollRelicChoices(3);
    if (it.choices.length === 0) {
      it.used = true;
      w.dropGold(it.x, it.y, ECONOMY.relicPrice.uncommon * 0.5);
      return true;
    }
    this.answering = { it, at: w.time + ROOMS.shrineAnswer };
    return true;
  }

  /** Resolves a choice interactable with one of its offered ids. */
  choose(id: number, pick: string): boolean {
    const w = this.world;
    const it = this.interactableById(id);
    if (!it || it.used || !it.choices.includes(pick)) return false;
    if (it.kind === 'sigilChoice') {
      w.run.addSigil(pick);
      w.events.emit('loot', { kind: 'sigil', id: pick, amount: 1, x: it.x, y: it.y });
    } else if (it.kind === 'relicChoice' || (it.kind === 'shrine' && it.paid)) {
      w.run.addRelic(pick);
      w.events.emit('loot', { kind: 'relic', id: pick, amount: 1, x: it.x, y: it.y });
    } else return false;
    it.used = true;
    return true;
  }

  /** Sets a held sigil on one of its paths at a knot; the knot is then used up. */
  choosePath(id: number, pathId: string): boolean {
    const w = this.world;
    const it = this.interactableById(id);
    if (!it || it.kind !== 'pathKnot' || it.used || !w.run.takePath(pathId)) return false;
    it.used = true;
    w.events.emit('pathTaken', { path: pathId, sigil: getPath(pathId).sigil, x: it.x, y: it.y });
    return true;
  }

  /**
   * Fuses two held sigils at a Fusion Loom. Costs `it.price` gold unless a fusion catalyst is held (the
   * catalyst is spent first). One fusion per Loom.
   */
  fuse(id: number, a: string, b: string): boolean {
    const w = this.world;
    const it = this.interactableById(id);
    if (!it || it.kind !== 'fusionLoom' || it.used) return false;
    if (!w.run.fusionOptions().some((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a))) {
      w.events.emit('fusionFailed', { id, reason: 'recipe' });
      return false;
    }
    const free = w.run.fusionCatalysts > 0;
    if (!free && w.run.gold < it.price) {
      w.events.emit('fusionFailed', { id, reason: 'gold' });
      return false;
    }
    const result = w.run.fuse(a, b);
    if (!result) return false;
    if (free) w.run.fusionCatalysts--;
    else w.run.spend(it.price);
    it.used = true;
    w.events.emit('fusion', { a, b, result, free, x: it.x, y: it.y });
    w.events.emit('loot', { kind: 'sigil', id: result, amount: 1, x: it.x, y: it.y });
    return true;
  }

  /**
   * Chest contents roll on CHEST_REWARDS for the current floor; every chest also spills a little gold. The bag has them
   * at the touch, so nothing is lost; they are shown, and the gold falls, once the lid is up (`spill`).
   */
  private openChest(it: Interactable): void {
    const w = this.world;
    const room = w.floor.rooms[it.room];
    const secret = room.type === 'secret';
    it.used = true;
    w.events.emit('interact', { interactable: it });
    const reward = w.run.rollChestReward(secret);
    const out: Spill = { it, wait: ROOMS.chestOpening, loot: null, purse: 0, gear: this.findIn(secret ? 'hiddenChest' : 'chest') };
    let tier: Rarity = 'uncommon';
    switch (reward) {
      case 'sigil': {
        const sigil = w.run.rollSigilChoices(room.depth + 1, 1, secret ? 'rare' : 'uncommon')[0];
        if (sigil) {
          w.run.addSigil(sigil);
          tier = getSigil(sigil).rarity;
          out.loot = { kind: 'sigil', id: sigil, amount: 1 };
        }
        break;
      }
      case 'relic': {
        const relic = w.run.rollRelicChoices(1)[0];
        if (relic) {
          w.run.addRelic(relic);
          tier = getRelic(relic).rarity;
          out.loot = { kind: 'relic', id: relic, amount: 1 };
        } else out.purse = CHEST_REWARDS.purseGold;
        break;
      }
      case 'gold':
        out.purse = CHEST_REWARDS.purseGold;
        out.loot = { kind: 'gold', id: null, amount: CHEST_REWARDS.purseGold };
        break;
      case 'catalyst':
        w.run.fusionCatalysts++;
        tier = 'rare';
        out.loot = { kind: 'catalyst', id: null, amount: 1 };
        break;
      case 'echoCache': {
        const amount = w.run.echoCacheAmount();
        w.run.bonusEchoes += amount;
        tier = 'rare';
        out.loot = { kind: 'echoes', id: null, amount };
        break;
      }
    }
    this.spills.push(out);
    w.events.emit('chestOpen', { id: it.id, x: it.x, y: it.y, tier, secret, delay: ROOMS.chestOpening });
  }

  // ------------------------------------------------------------------ weapons and equipment
  /** What a source gives this time: nothing, a piece, or a choice of them. */
  private findIn(source: GearSource): GearItem[] {
    const { run } = this.world;
    const { chance, count } = GEAR_LOOT[source];
    if (run.gearRng.next() >= chance) return [];
    const out: GearItem[] = [];
    while (out.length < count) out.push(run.rollGearFrom(source, out.map((g) => g.def)));
    return out;
  }

  /** Lays pieces on the floor: one may be taken. */
  dropGear(x: number, y: number, room: number, gear: GearItem[]): void {
    const s = this.freeSpotNear(x, y);
    this.addInteractable('gearDrop', this.world.floor.rooms[room], s.x, s.y, { gear });
    const best = Math.max(...gear.map((g) => RARITIES.indexOf(g.rarity)));
    this.world.events.emit('gearDropped', { x: s.x, y: s.y, rarity: RARITIES[best] });
  }

  onEliteKilled(a: Actor): void {
    const found = this.findIn('elite');
    if (found.length) this.dropGear(a.x, a.y, a.roomIndex >= 0 ? a.roomIndex : Math.max(0, this.current), found);
  }

  /** Takes one of the pieces lying at `id` along; the others are gone. Put on at once only outside a fight. */
  takeGear(id: number, uid: string, wear: boolean): boolean {
    const it = this.interactableById(id);
    const item = it?.kind === 'gearDrop' && !it.used ? it.gear!.find((g) => g.uid === uid) : undefined;
    if (!it || !item) return false;
    this.pickGear(it, item, wear);
    return true;
  }

  /** Buys the shop's piece. */
  buyGear(id: number, wear: boolean): boolean {
    const w = this.world;
    const it = this.interactableById(id);
    if (!it || it.kind !== 'shopGear' || it.used) return false;
    if (!w.run.spend(it.price)) {
      w.events.emit('purchaseFailed', { id, reason: 'gold' });
      return false;
    }
    this.pickGear(it, it.gear![0], wear);
    return true;
  }

  private pickGear(it: Interactable, item: GearItem, wear: boolean): void {
    it.used = true;
    this.world.run.findGear(item);
    const worn = wear && this.wear(item);
    this.world.events.emit('gearTaken', { item, worn, x: it.x, y: it.y });
  }

  /** Puts on a piece from the pack. Not while a fight is on: a change of armour is a decision, not a reflex. */
  wear(item: GearItem): boolean {
    if (this.fighting || !this.world.run.equip(item)) return false;
    this.world.events.emit('gearChanged', { slot: getGear(item.def).slot });
    return true;
  }

  takeOff(slot: GearSlot): boolean {
    if (this.fighting || !this.world.run.worn[slot]) return false;
    this.world.run.unequip(slot);
    this.world.events.emit('gearChanged', { slot });
    return true;
  }

  /** Leaving the floor: gold still lying on it, or under a lid on its way up, comes along. */
  private takeAlong(): void {
    const w = this.world;
    for (const s of this.spills.splice(0)) {
      for (const n of [s.purse, ROOMS.chestGold]) w.dropGold(s.it.x, s.it.y, n * w.stats.goldMul);
      for (const g of s.gear) w.run.findGear(g);
    }
    // Of a choice nobody made, the better piece comes.
    for (const it of w.interactables) if (it.kind === 'gearDrop' && !it.used) {
      it.used = true;
      w.run.findGear(it.gear!.reduce((a, b) => (RARITIES.indexOf(b.rarity) > RARITIES.indexOf(a.rarity) ? b : a)));
    }
    gatherGold(w);
  }

  /** Lids that are up let go of what they held. */
  private spill(dt: number): void {
    const w = this.world;
    for (let i = this.spills.length - 1; i >= 0; i--) {
      const s = this.spills[i], { x, y } = s.it;
      if ((s.wait -= dt) > 0) continue;
      this.spills.splice(i, 1);
      if (s.purse) w.dropGold(x, y, s.purse * w.stats.goldMul);
      if (s.loot) w.events.emit('loot', { ...s.loot, x, y, from: 'chest' });
      w.dropGold(x, y, ROOMS.chestGold * w.stats.goldMul);
      if (s.gear.length) this.dropGear(x, y + 1.4, s.it.room, s.gear);
    }
  }

  private buy(it: Interactable): void {
    const w = this.world;
    if (it.kind === 'shopHeal' && w.player.hp >= w.player.maxHp) {
      w.events.emit('purchaseFailed', { id: it.id, reason: 'full' });
      return;
    }
    if (it.kind === 'shopRelic' && it.itemId && w.run.relics.includes(it.itemId)) {
      w.events.emit('purchaseFailed', { id: it.id, reason: 'owned' });
      return;
    }
    if (!w.run.spend(it.price)) {
      w.events.emit('purchaseFailed', { id: it.id, reason: 'gold' });
      return;
    }
    it.used = true;
    w.events.emit('interact', { interactable: it });
    if (it.kind === 'shopSigil' && it.itemId) {
      w.run.addSigil(it.itemId);
      w.events.emit('loot', { kind: 'sigil', id: it.itemId, amount: 1, x: it.x, y: it.y });
    } else if (it.kind === 'shopRelic' && it.itemId) {
      w.run.addRelic(it.itemId);
      w.events.emit('loot', { kind: 'relic', id: it.itemId, amount: 1, x: it.x, y: it.y });
    } else if (it.kind === 'shopHeal') {
      const amount = w.player.maxHp * ECONOMY.healFraction;
      w.healPlayer(amount);
      w.events.emit('loot', { kind: 'heal', id: null, amount, x: it.x, y: it.y });
    }
  }

  /**
   * A choice an event pays out, beside the place that paid it. It opens after `wait` seconds, or once it is asked for, and
   * stays there if left for later.
   */
  offer(kind: 'sigilChoice' | 'relicChoice', by: Interactable, choices: string[], wait = 0): void {
    const s = this.freeSpotNear(by.x, by.y);
    const it = this.addInteractable(kind, this.world.floor.rooms[by.room], s.x, s.y, { choices });
    if (wait > 0) this.answering = { it, at: this.world.time + wait };
    else this.interact(it);
  }

  /** A rare find in a destructible object: a sigil choice on the spot, through the same dialog as a room's reward. */
  offerSigils(room: number, x: number, y: number, count: number): void {
    const r = this.world.floor.rooms[room];
    const s = this.freeSpotNear(x, y);
    const choices = this.world.run.rollSigilChoices(r.depth, count, 'rare');
    if (choices.length) this.addInteractable('sigilChoice', r, s.x, s.y, { choices });
  }

  // ------------------------------------------------------------------ secrets
  /** Spells and strikes that touch a cracked wall break it open (environmental interaction). */
  tryRevealSecret(x: number, y: number, radius: number): void {
    const map = this.world.map;
    const minX = Math.floor(x - radius);
    const maxX = Math.floor(x + radius);
    const minY = Math.floor(y - radius);
    const maxY = Math.floor(y + radius);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (map.get(tx, ty) !== Tile.SecretWall) continue;
        if (length(tx + 0.5 - x, ty + 0.5 - y) > radius + 0.75) continue;
        if (this.revealAt(tx, ty)) return;
      }
    }
  }

  /** Light near a wall that hides something: it shines through the seams. It opens nothing. */
  glimpseSecret(x: number, y: number): void {
    const w = this.world, d = this.secret;
    if (!d || w.time - this.glimpsedAt < SECRET_RULES.glimpseGap || w.map.get(d.x, d.y) !== Tile.SecretWall) return;
    if (length(d.x + 0.5 - x, d.y + 0.5 - y) > SECRET_RULES.glimpseReach) return;
    this.glimpsedAt = w.time;
    w.events.emit('secretGlimpsed', { x: d.x + 0.5, y: d.y + 0.5 });
  }

  /** The wall opens without a blow (sim/mechanisms.ts). */
  openSecretWall(): void {
    if (this.secret && this.world.map.get(this.secret.x, this.secret.y) === Tile.SecretWall) this.revealAt(this.secret.x, this.secret.y);
  }

  private revealAt(tx: number, ty: number): boolean {
    const w = this.world;
    for (const room of w.floor.rooms) {
      for (const door of room.doors) {
        if (!door.secret || !door.tiles.some((t) => t.x === tx && t.y === ty)) continue;
        // Never open an exit out of a sealed fight.
        if (this.state[room.index].phase === 'active') {
          if (w.time - this.knockedAt >= SECRET_RULES.knockGap) {
            this.knockedAt = w.time;
            w.events.emit('secretStruck', { x: tx + 0.5, y: ty + 0.5 });
          }
          return false;
        }
        for (const t of door.tiles) w.map.set(t.x, t.y, Tile.DoorOpen);
        w.flow.invalidate();
        w.events.emit('secretRevealed', { x: tx + 0.5, y: ty + 0.5, room: door.toRoom });
        w.events.emit('doorsChanged', { room: room.index });
        return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ boss
  /** Called by the world when damage reaches a phase threshold (the boss never skips a phase). */
  beginBossPhase(boss: Actor): void {
    const w = this.world;
    if (!boss.alive || !boss.ai || boss.phase >= 3) return;
    boss.phase++;
    this.enterTransition(boss);
    // A two-actor boss changes phase together.
    const partner = pairPartner(w, boss);
    if (partner && partner.phase < boss.phase) {
      partner.phase = boss.phase;
      this.enterTransition(partner);
    }
    this.clearEnemyThreats();
    w.requestHitStop(FEEL.hitStopBossPhase);
    // No 'shake' here since Phase 6: the view's boss-phase feedback tier (FEEDBACK.tiers.bossPhase) owns the shake,
    // so the two no longer add up to a maxed-out camera.
    w.events.emit('bossPhase', { phase: boss.phase });
    rearmFusion(w);
    onBossPhase(w, boss);
  }

  /** Invulnerable phase transition: the current attack is cancelled and cooldowns are re-rolled. */
  private enterTransition(boss: Actor): void {
    const w = this.world;
    const ai = boss.ai!;
    if (ai.state === 'windup' || ai.state === 'active') cancelTelegraphs(w, ai);
    releaseToken(w, boss);
    ai.attack = null;
    if (ai.state !== 'dormant') {
      ai.state = 'transition';
      ai.timer = ROOMS.bossTransition;
    }
    boss.coreExposed = 0;
    for (const id of ai.cooldowns.keys()) setCooldown(w, ai, id, 0.6 + w.rngAi.next() * 1.2);
  }

  /** Removes hostile projectiles, ring waves and pending ground strikes (phase changes and boss death). */
  clearEnemyThreats(): void {
    const w = this.world;
    for (const pr of w.projectiles) if (pr.active && pr.team === TEAM_ENEMY) w.killProjectile(pr);
    for (const s of w.strikes) w.events.emit('telegraphCancel', { id: s.telegraphId });
    w.strikes.length = 0;
    w.waves.length = 0;
    stopRain(w);
    clearGlyphs(w);
  }

  onBossKilled(boss: Actor): void {
    const w = this.world;
    // Only the biome's floor boss ends the floor. Secret bosses (the Wax Twins) are cleared like any
    // combat room: their room opens when every enemy in it is gone.
    if (boss.def?.id !== w.biome.bossId) return;
    const room = this.bossRoom;
    for (const a of w.actors) if (a.alive && a.team === TEAM_ENEMY && a !== boss) w.killActor(a);
    this.clearEnemyThreats();
    this.state[room.index].phase = 'cleared';
    this.setDoors(room, Tile.DoorOpen);
    w.run.noteBossDefeated(boss.def?.id ?? w.biome.bossId);
    w.run.roomsCleared++;
    // The boss kill's shake comes from the view's boss-kill feedback tier (FEEDBACK.tiers.bossKill), not from here.
    w.events.emit('roomCleared', { room: room.index, reward: 'victory' });
    w.addTimer(ROOMS.bossPortalDelay, () => {
      const cx = room.cx + 0.5;
      const cy = room.cy + 0.5;
      const s = this.freeSpotNear(cx, cy);
      this.addInteractable('exitPortal', room, s.x, s.y);
      // The boss leaves two of its legendary relics (keep one) and a Fusion Loom before the next floor.
      const bossRelics = w.run.rollRelicChoices(2, 'boss');
      if (bossRelics.length) {
        const r = this.freeSpotNear(cx - 2.4, cy);
        this.addInteractable('relicChoice', room, r.x, r.y, { choices: bossRelics });
      }
      const loom = this.freeSpotNear(cx + 2.4, cy);
      this.addInteractable('fusionLoom', room, loom.x, loom.y, { price: w.run.price(ECONOMY.fusionPrice) });
      this.dropGear(cx, cy + 2.4, room.index, this.findIn('boss'));
    });
  }
}
