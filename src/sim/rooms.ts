import { CHEST_REWARDS, ECONOMY, FEEL, ROOMS, type ChestReward } from '../data/balance';
import { getEnemy } from '../data/enemies';
import type { Room } from '../world/dungeon';
import { Tile } from '../world/tilemap';
import { releaseToken, setCooldown } from './enemyAI';
import { TEAM_ENEMY, type Actor, type Interactable, type InteractableKind } from './types';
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

function isCombatRoom(room: Room): boolean {
  return room.type === 'combat' || room.type === 'elite' || room.type === 'boss';
}

export class RoomDirector {
  readonly state: RoomRuntime[];
  /** Last room the player stood in (corridors keep the previous value). */
  current = -1;
  private promptId: number | null = null;
  private bossSpawned = false;

  constructor(private readonly world: World) {
    const floor = world.floor;
    this.state = floor.rooms.map((r) => ({ phase: isCombatRoom(r) ? 'idle' : 'cleared', wave: 0, waveDelay: 0, visited: false }));
    for (const room of floor.rooms) if (!isCombatRoom(room)) this.placeStaticContent(room);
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
    this.updatePickups(dt);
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
    if (w.aliveEnemiesInRoom(room.index) > 0) {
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
    st.phase = 'active';
    this.setDoors(room, Tile.DoorClosed);
    w.events.emit('roomLocked', { room: room.index });
    if (room.type === 'boss') {
      w.events.emit('bossIntro', { name: getEnemy(w.biome.bossId).name, id: w.biome.bossId });
      st.waveDelay = ROOMS.bossIntroDelay;
    } else {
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
    w.events.emit('roomCleared', { room: room.index, reward: room.reward });
    this.grantClearReward(room);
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
        else w.dropGold(spot.x, spot.y, ECONOMY.relicPrice * 0.5);
        break;
      }
      default:
        break;
    }
  }

  /** Content that exists from the start of the floor (visible before the player arrives). */
  private placeStaticContent(room: Room): void {
    const w = this.world;
    const cx = room.cx + 0.5;
    const cy = room.cy + 0.5;
    switch (room.type) {
      case 'treasure':
      case 'secret': {
        const s = this.freeSpotNear(cx, cy);
        this.addInteractable('chest', room, s.x, s.y);
        if (room.type === 'secret') {
          // Cursed relics live only behind secret walls: two offered, one may be taken (or none).
          const cursed = w.run.rollRelicChoices(2, 'cursed');
          if (cursed.length) {
            const c = this.freeSpotNear(cx + 1.6, cy);
            this.addInteractable('relicChoice', room, c.x, c.y, { choices: cursed });
          }
        }
        break;
      }
      case 'event': {
        const s = this.freeSpotNear(cx, cy);
        this.addInteractable('shrine', room, s.x, s.y, { price: ROOMS.shrineHpCost });
        break;
      }
      case 'shop': {
        const sigils = w.run.rollSigilChoices(room.depth + 1, 3);
        const offsets = [-3, -1.5, 0, 1.5, 3];
        const items: Array<{ kind: InteractableKind; itemId: string | null; price: number }> = sigils.map((id) => ({ kind: 'shopSigil' as const, itemId: id, price: w.run.sigilPrice(id) }));
        const relic = w.run.rollRelicChoices(1)[0];
        if (relic) items.push({ kind: 'shopRelic', itemId: relic, price: ECONOMY.relicPrice });
        items.push({ kind: 'shopHeal', itemId: null, price: ECONOMY.healPrice });
        items.forEach((item, i) => {
          const s = this.freeSpotNear(cx + offsets[i % offsets.length], cy + (i >= offsets.length ? 1.5 : 0));
          this.addInteractable(item.kind, room, s.x, s.y, { itemId: item.itemId, price: item.price });
        });
        const loom = this.freeSpotNear(cx, cy - 2.2);
        this.addInteractable('fusionLoom', room, loom.x, loom.y, { price: ECONOMY.fusionPrice });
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

  /** Nearest plain floor tile center (not hazard, not obstacle, not taken by another interactable). */
  private freeSpotNear(x: number, y: number): { x: number; y: number } {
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
    let bestD = ROOMS.interactRadius * ROOMS.interactRadius;
    if (p.alive) {
      for (const it of w.interactables) {
        if (it.used) continue;
        const d = (it.x - p.x) ** 2 + (it.y - p.y) ** 2;
        if (d < bestD) {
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
    if (best && input.interactPressed) this.interact(best);
  }

  interactableById(id: number): Interactable | undefined {
    return this.world.interactables.find((i) => i.id === id);
  }

  interact(it: Interactable): void {
    const w = this.world;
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
      case 'fusionLoom':
        // The presentation layer opens the Fusion Loom screen and calls fuse().
        w.events.emit('interact', { interactable: it });
        break;
      case 'exitPortal':
        it.used = true;
        w.events.emit('interact', { interactable: it });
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

  /** Shrine offering: pay a share of max HP (never lethal) to be offered three relics. */
  acceptShrine(id: number): boolean {
    const w = this.world;
    const it = this.interactableById(id);
    if (!it || it.kind !== 'shrine' || it.used || it.paid) return false;
    const cost = Math.round(w.player.maxHp * ROOMS.shrineHpCost);
    w.player.hp = Math.max(1, w.player.hp - cost);
    w.events.emit('playerHurt', { amount: cost, hp: w.player.hp });
    it.paid = true;
    it.choices = w.run.rollRelicChoices(3);
    if (it.choices.length === 0) {
      it.used = true;
      w.dropGold(it.x, it.y, ECONOMY.relicPrice * 0.5);
      return true;
    }
    w.events.emit('interact', { interactable: it });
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

  /** Chest contents roll on CHEST_REWARDS for the current floor; every chest also spills a little gold. */
  private openChest(it: Interactable): void {
    const w = this.world;
    const room = w.floor.rooms[it.room];
    const secret = room.type === 'secret';
    it.used = true;
    w.events.emit('interact', { interactable: it });
    const reward = this.rollChestReward(secret);
    const floor = w.run.floorIndex;
    switch (reward) {
      case 'sigil': {
        const sigil = w.run.rollSigilChoices(room.depth + 1, 1, secret ? 'rare' : 'uncommon')[0];
        if (sigil) {
          w.run.addSigil(sigil);
          w.events.emit('loot', { kind: 'sigil', id: sigil, amount: 1, x: it.x, y: it.y });
        }
        break;
      }
      case 'relic': {
        const relic = w.run.rollRelicChoices(1)[0];
        if (relic) {
          w.run.addRelic(relic);
          w.events.emit('loot', { kind: 'relic', id: relic, amount: 1, x: it.x, y: it.y });
        } else w.dropGold(it.x, it.y, CHEST_REWARDS.purseGold * w.stats.goldMul);
        break;
      }
      case 'gold':
        w.dropGold(it.x, it.y, CHEST_REWARDS.purseGold * w.stats.goldMul);
        w.events.emit('loot', { kind: 'gold', id: null, amount: CHEST_REWARDS.purseGold, x: it.x, y: it.y });
        break;
      case 'catalyst':
        w.run.fusionCatalysts++;
        w.events.emit('loot', { kind: 'catalyst', id: null, amount: 1, x: it.x, y: it.y });
        break;
      case 'echoCache': {
        const amount = CHEST_REWARDS.echoCacheBase + CHEST_REWARDS.echoCachePerFloor * floor;
        w.run.bonusEchoes += amount;
        w.events.emit('loot', { kind: 'echoes', id: null, amount, x: it.x, y: it.y });
        break;
      }
    }
    w.dropGold(it.x, it.y, ROOMS.chestGold * w.stats.goldMul);
  }

  private rollChestReward(secret: boolean): ChestReward {
    const weights = CHEST_REWARDS.weightsByFloor(this.world.run.floorIndex);
    if (secret) weights.gold = 0;
    const keys = Object.keys(weights) as ChestReward[];
    return keys[this.world.run.lootRng.weightedIndex(keys.map((k) => weights[k]))];
  }

  private buy(it: Interactable): void {
    const w = this.world;
    if (it.kind === 'shopHeal' && w.player.hp >= w.player.maxHp) {
      w.events.emit('purchaseFailed', { id: it.id, reason: 'full' });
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

  // ------------------------------------------------------------------ pickups
  private updatePickups(dt: number): void {
    const w = this.world;
    const p = w.player;
    const map = w.map;
    const fighting = this.current >= 0 && this.state[this.current].phase === 'active';
    const magnet = fighting ? ROOMS.magnetRadius : ROOMS.clearedMagnetRadius;
    const decay = Math.exp(-6 * dt);
    for (let i = w.pickups.length - 1; i >= 0; i--) {
      const k = w.pickups[i];
      const dx = p.x - k.x;
      const dy = p.y - k.y;
      const d = length(dx, dy) || 0.001;
      const wanted = p.alive && (k.kind === 'gold' || p.hp < p.maxHp);
      if (wanted && d < magnet) {
        const speed = 9 + (magnet - d) * 1.5;
        k.vx = (dx / d) * speed;
        k.vy = (dy / d) * speed;
      } else {
        k.vx *= decay;
        k.vy *= decay;
      }
      const nx = k.x + k.vx * dt;
      const ny = k.y + k.vy * dt;
      if (map.isFlyableTile(map.get(Math.floor(nx), Math.floor(k.y)))) k.x = nx;
      else k.vx = 0;
      if (map.isFlyableTile(map.get(Math.floor(k.x), Math.floor(ny)))) k.y = ny;
      else k.vy = 0;
      if (wanted && length(p.x - k.x, p.y - k.y) <= ROOMS.collectRadius + p.radius) {
        if (k.kind === 'gold') {
          const amount = Math.max(1, Math.round(k.amount));
          w.run.gold += amount;
          w.events.emit('pickup', { kind: 'gold', amount, x: k.x, y: k.y });
        } else {
          w.healPlayer(k.amount);
          w.events.emit('pickup', { kind: 'heal', amount: k.amount, x: k.x, y: k.y });
        }
        w.pickups.splice(i, 1);
      }
    }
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

  private revealAt(tx: number, ty: number): boolean {
    const w = this.world;
    for (const room of w.floor.rooms) {
      for (const door of room.doors) {
        if (!door.secret || !door.tiles.some((t) => t.x === tx && t.y === ty)) continue;
        // Never open an exit out of a sealed fight.
        if (this.state[room.index].phase === 'active') return false;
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
    const ai = boss.ai;
    if (!boss.alive || !ai || boss.phase >= 3) return;
    boss.phase++;
    if (ai.state === 'windup' || ai.state === 'active') w.events.emit('telegraphCancel', { id: ai.telegraphId });
    releaseToken(w, boss);
    ai.attack = null;
    ai.state = 'transition';
    ai.timer = ROOMS.bossTransition;
    boss.coreExposed = 0;
    for (const id of ai.cooldowns.keys()) setCooldown(w, ai, id, 0.6 + w.rngAi.next() * 1.2);
    this.clearEnemyThreats();
    w.requestHitStop(FEEL.hitStopBossPhase);
    w.events.emit('shake', { trauma: 0.6 });
    w.events.emit('bossPhase', { phase: boss.phase });
    this.reshapeArena(boss.phase);
  }

  /** Removes hostile projectiles and pending ground strikes (phase changes and boss death). */
  private clearEnemyThreats(): void {
    const w = this.world;
    for (const pr of w.projectiles) if (pr.active && pr.team === TEAM_ENEMY) w.killProjectile(pr);
    for (const s of w.strikes) w.events.emit('telegraphCancel', { id: s.telegraphId });
    w.strikes.length = 0;
  }

  /** Phase 2 and 3 grow a ring of thornbramble along the arena edge, warned before it lands. */
  private reshapeArena(phase: number): void {
    const w = this.world;
    const room = this.bossRoom;
    const width = phase === 2 ? 2 : 3;
    const map = w.map;
    const tiles: number[] = [];
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        const edge = Math.min(x - room.x, room.x + room.w - 1 - x, y - room.y, room.y + room.h - 1 - y);
        if (edge >= width || map.get(x, y) !== Tile.Floor) continue;
        if (room.doors.some((d) => d.tiles.some((t) => length(t.x - x, t.y - y) < 3))) continue;
        tiles.push(y * map.width + x);
      }
    }
    const delay = ROOMS.bossTransition * 0.85;
    w.events.emit('arenaWarning', { room: room.index, tiles, duration: delay });
    w.addTimer(delay, () => {
      for (const idx of tiles) if (map.tiles[idx] === Tile.Floor) map.tiles[idx] = Tile.Hazard;
      w.flow.invalidate();
      w.events.emit('arenaChanged', { room: room.index });
    });
  }

  onBossKilled(boss: Actor): void {
    const w = this.world;
    const room = this.bossRoom;
    for (const a of w.actors) if (a.alive && a.team === TEAM_ENEMY && a !== boss) w.killActor(a);
    this.clearEnemyThreats();
    this.state[room.index].phase = 'cleared';
    this.setDoors(room, Tile.DoorOpen);
    w.run.noteBossDefeated(boss.def?.id ?? w.biome.bossId);
    w.run.roomsCleared++;
    w.events.emit('shake', { trauma: 0.8 });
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
      this.addInteractable('fusionLoom', room, loom.x, loom.y, { price: ECONOMY.fusionPrice });
    });
  }
}
