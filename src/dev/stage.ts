import type { Settings } from '../save/save';
import type { EliteTraitId } from '../data/eliteTraits';
import { applyDamage, inflictStatus, makePacket } from '../combat/damage';
import type { StatusId } from '../data/elements';
import { BOSS_RULES, ROOMS } from '../data/balance';
import type { QualityPreset } from '../data/quality';
import { getSigil, SIGILS } from '../data/sigils';
import { echoState, isMantle, startReel } from '../sim/bossRules';
import { hitPropsCircle } from '../sim/props';
import { EMPTY_INPUT, type SimInput, type World } from '../sim/world';
import { ruleState } from '../sim/enemyRules';
import { place } from '../world/traces';
import { Rng } from '../core/rng';
import { DMG_GUARANTEED_CRIT, DMG_NO_CRIT, TEAM_ENEMY, TEAM_PLAYER } from '../sim/types';
import type { Actor, Interactable } from '../sim/types';
import type { DoorDef, Room, RoomType } from '../world/dungeon';
import { Tile } from '../world/tilemap';

/**
 * Debug-only "stage" for deterministic visual captures (art audit, before/after sheets).
 * Exposed as `window.__kzs.stage` when the debug hooks are on (dev builds or `?debug`).
 * It drives the real simulation and presentation through the same fixed step as the game loop,
 * so a capture shows exactly what a player would see; it never changes game rules.
 * Any stage manipulation marks the session as tainted: the run then never reports to the platform layer.
 */
export interface StageHost {
  currentWorld(): World | null;
  /** Advances simulation and presentation by exactly one fixed step with this input. */
  stepOnce(input: SimInput): void;
  snapCamera(): void;
  setHudVisible(visible: boolean): void;
  /** Settles once the run is on (a hero file may load first, at most `HERO_ASSETS.loadTimeout` s). */
  startRun(characterId: string): Promise<void>;
  /** Settles once the Weavers' Hearth is on with this hero (debug entry until H5 wires Play). */
  startHearth(characterId: string): Promise<void>;
  /** Loads a hero's authored file with no time limit; true when the hero has one and it loaded. */
  loadHero(characterId: string): Promise<boolean>;
  openScreen(name: 'loom' | 'map' | 'pause'): void;
  /** Applies a render quality preset as if chosen in Settings (not saved to the profile). */
  setQuality(q: QualityPreset): void;
  /** Applies these settings as if chosen on the screen (not saved by itself). */
  setSettings(patch: Partial<Settings>): void;
  /** Brings the camera closer (1 = the game's distance), for pictures of bodies in motion. */
  setZoom(k: number): void;
  lookAt(x: number, y: number): void;
  /** World positions of named bones of an actor's model (a missing bone is left out). */
  bones(actorId: number, names: readonly string[]): Record<string, [number, number, number]>;
}

/** Input held by the stage each step; aim is relative to the player. */
export interface ScriptedInput {
  moveX?: number;
  moveY?: number;
  aimDx?: number;
  aimDy?: number;
  castHeld?: boolean;
  strikePressed?: boolean;
  /** Keeps the button down: a gathered blow. Without it a press is held as long as it is scripted. */
  strikeHeld?: boolean;
  dashPressed?: boolean;
}

export interface StageCounters {
  hits: number;
  kills: number;
  reactions: string[];
  casts: number;
}

const STEPS_PER_SECOND = 60;

/** A door's `dir` as a unit step out of the room that owns it. */
const DOOR_DIR: Record<DoorDef['dir'], [number, number]> = { e: [1, 0], w: [-1, 0], s: [0, 1], n: [0, -1] };

function findEcho(w: World): Actor | null {
  return w.actors.find((a) => a.alive && a.def?.boss?.rules === 'echo') ?? null;
}

export class Stage {
  frozen = false;
  god = false;
  scripted: ScriptedInput | null = null;
  /** True once anything was staged in the current session (see class doc). */
  tainted = false;
  private readonly input: SimInput = { ...EMPTY_INPUT };
  private boundWorld: World | null = null;
  private tally: StageCounters = { hits: 0, kills: 0, reactions: [], casts: 0 };
  private unsubs: Array<() => void> = [];

  constructor(private readonly host: StageHost) {}

  /** Called by the app when a new session starts. */
  onSession(world: World | null): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.tainted = false;
    this.scripted = null;
    this.god = false;
    this.frozen = false;
    this.boundWorld = world;
    this.resetCounters();
    if (!world) return;
    this.unsubs.push(
      world.events.on('hit', () => { this.tally.hits++; }),
      world.events.on('kill', () => { this.tally.kills++; }),
      world.events.on('reaction', (e) => { this.tally.reactions.push(e.id); }),
      world.events.on('cast', () => { this.tally.casts++; }),
    );
  }

  /** Builds this step's input from the scripted hold (aim relative to the player). */
  buildInput(world: World): SimInput {
    const s = this.scripted ?? {};
    const p = world.player;
    const inp = this.input;
    inp.moveX = s.moveX ?? 0;
    inp.moveY = s.moveY ?? 0;
    inp.aimX = p.x + (s.aimDx ?? 0);
    inp.aimY = p.y + (s.aimDy ?? 4);
    inp.castHeld = !!s.castHeld;
    inp.strikePressed = !!s.strikePressed;
    inp.strikeHeld = s.strikeHeld ?? inp.strikePressed;
    inp.dashPressed = !!s.dashPressed;
    inp.interactPressed = false;
    return inp;
  }

  /** Per-step hook used by the app loop. */
  beforeStep(world: World): void {
    // God mode refills health instead of granting i-frames: i-frames make the hero blink white,
    // which would pollute every capture. Hits still land and show their normal feedback.
    if (this.god && world.player.alive) world.player.hp = world.player.maxHp;
  }

  // ------------------------------------------------------------------ API (window.__kzs.stage)
  private world(): World {
    const w = this.host.currentWorld();
    if (!w) throw new Error('stage: no running session (call stage.start first)');
    this.tainted = true;
    return w;
  }

  async start(characterId = 'char.kaizz'): Promise<void> {
    this.tainted = true;
    await this.host.startRun(characterId);
  }

  /** Opens the Weavers' Hearth (the hub floor) with this hero: captures and checks of step H3b. */
  async hearth(characterId = 'char.kaizz'): Promise<void> {
    this.tainted = true;
    await this.host.startHearth(characterId);
  }

  /**
   * Waits for the hero's authored file with no time limit, so the next `start` uses it. A run start only waits
   * `HERO_ASSETS.loadTimeout` s, which a software renderer can exceed at Medium and above (each frame of the menu is
   * a long task); measurements call this first so they measure the authored model, not the fallback.
   */
  async heroReady(characterId = 'char.kaizz'): Promise<'authored' | 'procedural'> {
    return (await this.host.loadHero(characterId)) ? 'authored' : 'procedural';
  }

  freeze(on = true): void {
    this.frozen = on;
  }

  /** Runs n fixed steps synchronously (simulation + presentation), then stays frozen if it was. `fallen`: goes on after the hero's death, as the game does until the defeat screen. */
  step(n = 1, fallen = false): void {
    const w = this.world();
    for (let i = 0; i < n; i++) {
      if (w.gameOver && !w.player.alive && !fallen) break;
      this.beforeStep(w);
      this.host.stepOnce(this.buildInput(w));
    }
  }

  /** Steps until a synergy shows itself, then `after` steps more. Returns the steps taken, or -1 when none did in `max`. */
  untilSynergy(id: string, after = 4, max = 400): number {
    let seen = false;
    const off = this.world().events.on('synergy', (e) => { seen ||= e.id === id; });
    let n = 0;
    while (!seen && n < max) { this.step(1); n++; }
    off();
    this.step(after);
    return seen ? n : -1;
  }

  seconds(s: number): void {
    this.step(Math.round(s * STEPS_PER_SECOND));
  }

  script(s: ScriptedInput | null): void {
    this.world();
    this.scripted = s;
  }

  setGod(on = true): void {
    this.world();
    this.god = on;
  }

  hud(visible: boolean): void {
    this.host.setHudVisible(visible);
  }

  rooms(): Array<{ index: number; type: RoomType; cx: number; cy: number; w: number; h: number; shape: string | null }> {
    return this.world().floor.rooms.map((r) => ({ index: r.index, type: r.type, cx: r.cx, cy: r.cy, w: r.w, h: r.h, shape: r.shape ?? null }));
  }

  /**
   * Boundary probe (WORLD_BOUNDARY_QA): for each sim point, the Chebyshev distance in tiles to the
   * nearest non-Wall tile, capped at `cap` (0 = the point is on a walkable or open tile).
   */
  wallDepth(points: Array<[number, number]>, cap = 6): number[] {
    const map = this.world().floor.map;
    return points.map(([px, py]) => {
      const x0 = Math.floor(px), y0 = Math.floor(py);
      for (let r = 0; r <= cap; r++) {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (map.get(x0 + dx, y0 + dy) !== Tile.Wall) return r;
        }
      }
      return cap + 1;
    });
  }

  /**
   * Moves the player into a room (by index or the first room of a type). `quiet` marks a combat room
   * as already cleared so no wave spawns (clean composition shots); otherwise the room arms and seals
   * exactly as it would for a player walking in.
   */
  teleport(target: RoomType | number, opts: { quiet?: boolean; dx?: number; dy?: number } = {}): number {
    const w = this.world();
    const room = typeof target === 'number' ? w.floor.rooms[target] : w.floor.rooms.find((r) => r.type === target);
    if (!room) throw new Error(`stage: no room ${String(target)}`);
    if (opts.quiet) {
      const st = w.rooms.state[room.index];
      if (st.phase === 'idle' || st.phase === 'armed') st.phase = 'cleared';
    }
    const p = w.player;
    p.x = room.cx + (opts.dx ?? 0);
    p.y = room.cy + (opts.dy ?? 0);
    p.vx = p.vy = 0;
    this.host.snapCamera();
    this.step(1);
    return room.index;
  }

  /** Moves the player by (dx, dy) and lets the camera and the body settle there. */
  shift(dx: number, dy: number): void {
    const p = this.world().player;
    p.x += dx;
    p.y += dy;
    p.vx = p.vy = 0;
    this.host.snapCamera();
    this.step(30);
  }

  zoom(k: number): void {
    this.host.setZoom(k);
  }

  /** Points the camera at the nearest foe for the next picture (the game takes it back on its next step). */
  look(): void {
    const w = this.world();
    const p = w.player;
    let best: Actor | null = null;
    for (const a of w.actors) if (a.alive && a !== p && (!best || Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y))) best = a;
    if (best) this.host.lookAt(best.x, best.y);
  }

  /** Where the player's feet, hips and head are now (measurements of foot slide). */
  body(actorId = this.world().player.id): Record<string, [number, number, number]> {
    return this.host.bones(actorId, ['toe_L', 'toe_R', 'foot_L', 'foot_R', 'hips', 'chest', 'head']);
  }

  /** Adds gold and bag sigils to the run (event prices). */
  give(gold: number, sigils: string[] = []): void {
    const { run } = this.world();
    run.gold += gold;
    for (const id of sigils) run.bag.push(getSigil(id).id);
  }

  /** Exploration: stands the hero in front of an event of this floor, its room quiet. Null when the floor has none. */
  feature(eventId: string): { id: number; x: number; y: number } | null {
    const w = this.world();
    const it = w.interactables.find((i) => i.kind === 'feature' && i.itemId === eventId);
    if (!it) return null;
    // From the room's side of the thing, so a gate is met from inside.
    const room = w.floor.rooms[it.room];
    const l = Math.hypot(room.cx - it.x, room.cy - it.y);
    const [dx, dy] = l > 1 ? [((room.cx - it.x) / l) * 1.7, ((room.cy - it.y) / l) * 1.7] : [-1.2, 1.1];
    this.teleport(room.index, { quiet: true, dx: it.x + dx - room.cx, dy: it.y + dy - room.cy });
    return { id: it.id, x: it.x, y: it.y };
  }

  /** Leaves one of the world's traces in a room that has none yet, where the generator would, the hero beside it. */
  trace(id: string): { id: number; x: number; y: number } {
    const w = this.world(), { floor } = w, taken = new Set(w.interactables.filter((i) => i.kind === 'trace').map((i) => i.room));
    for (const room of floor.rooms) {
      const at = taken.has(room.index) || room.type === 'boss' || room.type === 'start' ? null : place(floor, room, new Rng(room.index + 1));
      if (!at) continue;
      const it: Interactable = { id: 9000 + w.interactables.length, kind: 'trace', x: (at.tile % floor.map.width) + 0.5, y: Math.floor(at.tile / floor.map.width) + 0.5, room: room.index, used: false, price: 0, itemId: id, choices: [], paid: false };
      w.interactables.push(it);
      this.teleport(room.index, { quiet: true, dx: it.x - room.cx - 0.1, dy: it.y - room.cy + 1.2 });
      return { id: it.id, x: it.x, y: it.y };
    }
    throw new Error('stage: no room left for a trace');
  }

  /**
   * Hearth only: puts the player on a station's prompt tile (`HEARTH_STATIONS` id), facing nothing in particular, with
   * the camera snapped there. Returns the player's position.
   */
  station(id: string): { x: number; y: number } {
    const w = this.world();
    const s = w.floor.stations?.find((x) => x.id === id);
    if (!s) throw new Error(`stage: no station ${id} on this floor`);
    const p = w.player;
    p.x = s.x + 0.5;
    p.y = s.y + 0.5;
    p.vx = p.vy = 0;
    this.host.snapCamera();
    this.step(1);
    return { x: p.x, y: p.y };
  }

  spawn(enemyId: string, dx: number, dy: number, elite = false, trait?: EliteTraitId): number {
    const w = this.world();
    const p = w.player;
    return w.spawnEnemy(enemyId, p.x + dx, p.y + dy, { elite, room: w.rooms.current, trait }).id;
  }

  /** One plain hit from the hero on a foe, worth `share` of its health before armor; `crit` makes it a critical one. */
  wound(id: number, share: number, crit = false): void {
    const w = this.world(), a = w.actorById(id);
    if (a) applyDamage(w, a, makePacket({ amount: a.maxHp * share, sourceTeam: w.player.team, sourceX: w.player.x, sourceY: w.player.y, flags: crit ? DMG_GUARANTEED_CRIT : DMG_NO_CRIT }));
  }

  /** Puts a status on a foe. */
  inflict(id: number, status: StatusId, seconds: number, stacks = 0): void {
    const w = this.world(), a = w.actorById(id);
    if (a) inflictStatus(w, a, status, seconds, stacks);
  }

  /** A blow on the hero from the side (dx, dy), worth a share of the hero's health. Immortality must be off. */
  hurt(share: number, dx: number, dy: number): void {
    const w = this.world(), p = w.player;
    applyDamage(w, p, makePacket({ amount: p.maxHp * share, sourceTeam: TEAM_ENEMY, sourceX: p.x + dx, sourceY: p.y + dy, flags: DMG_NO_CRIT }));
  }

  /** A foe beside a pillar with the hero in the open next to it, so its next blow is cut by the pillar (FAIR_COMBAT.md §2). */
  besidePillar(enemyId: string): number {
    const w = this.world();
    const { map } = w;
    const open = (x: number, y: number): boolean => map.circleFree(x, y, 0.95, (t) => t === Tile.Floor);
    for (const room of w.floor.rooms) for (let ty = room.y; ty < room.y + room.h; ty++) for (let tx = room.x; tx < room.x + room.w; tx++) {
      if (map.get(tx, ty) !== Tile.Obstacle || !open(tx + 2, ty + 0.5) || !open(tx + 2, ty + 2.5) || !open(tx - 1, ty + 0.5)) continue;
      this.teleport(room.index, { quiet: true, dx: tx + 2 - room.cx, dy: ty + 2.6 - room.cy });
      return this.spawn(enemyId, 0, -2.1);
    }
    throw new Error('stage: no free-standing pillar on this floor');
  }

  /** Replaces the Loom (missing slots become empty) and recompiles. Unknown ids throw. */
  loom(ids: Array<string | null>): number {
    const run = this.world().run;
    if (ids.length > run.loom.length) throw new Error(`stage: the Loom has ${run.loom.length} slots, got ${ids.length} sigils`);
    for (const id of ids) if (id) getSigil(id);
    for (let i = 0; i < run.loom.length; i++) run.loom[i] = ids[i] ?? null;
    return run.recompile().casts.length;
  }

  enemies(): Array<{ id: number; def: string; x: number; y: number; hp: number; state: string | null; statuses: number }> {
    const w = this.world();
    return w.actors
      .filter((a) => a.alive && a !== w.player)
      .map((a) => ({ id: a.id, def: a.def?.id ?? '?', x: a.x, y: a.y, hp: a.hp, state: a.ai?.state ?? null, statuses: activeStatuses(a) }));
  }

  /** Freezes every enemy in place without touching rules (for composition shots). */
  holdEnemies(): void {
    const w = this.world();
    for (const a of w.actors) if (a.alive && a !== w.player) a.speedMul = 0;
  }

  /** Slow enemy shots around a point relative to the player: something for a blast to swallow. */
  shots(count: number, dx: number, dy: number, radius = 1.5): void {
    const w = this.world();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      w.spawnProjectile({
        team: TEAM_ENEMY, x: w.player.x + dx + Math.cos(a) * radius, y: w.player.y + dy + Math.sin(a) * radius, vx: Math.cos(a) * 0.3, vy: Math.sin(a) * 0.3,
        radius: 0.24, life: 8, shape: 'orb', packet: makePacket({ amount: 1, sourceTeam: TEAM_ENEMY }),
      });
    }
  }

  /** Enemies with this much health and no attacks: targets for pictures of spells. */
  dummies(hp = 1e6): void {
    const w = this.world();
    for (const a of w.actors) if (a.alive && a !== w.player && a.def) {
      a.def = { ...a.def, attacks: [] };
      a.hp = a.maxHp = a.poise = a.maxPoise = hp;
      a.speedMul = 0;
    }
  }

  setPlayerHp(fraction: number): void {
    const p = this.world().player;
    p.hp = Math.max(1, Math.round(p.maxHp * fraction));
  }

  counters(): StageCounters {
    return { ...this.tally, reactions: [...this.tally.reactions] };
  }

  resetCounters(): void {
    this.tally = { hits: 0, kills: 0, reactions: [], casts: 0 };
  }

  /** The floor's destructible objects (captures and measurements). */
  objects(): Array<{ index: number; kind: string; x: number; y: number; room: number; reward: string; broken: boolean }> {
    return this.world().props.map((p) => ({ index: p.index, kind: p.kind, x: p.x, y: p.y, room: p.room, reward: p.reward.type, broken: p.broken }));
  }

  /** One hit of `damage` on object `index` (1000 breaks it, or lights its fuse). */
  hitObject(index: number, damage = 1000): void {
    const w = this.world();
    const p = w.props[index];
    hitPropsCircle(w, p.x, p.y, 0.01, damage, [], p.x, p.y);
  }

  /**
   * Enters the boss room, waits for the boss to finish spawning, then advances it to `phase`
   * (2 or 3) the same way the damage pipeline does: HP set to the phase threshold, then the
   * regular phase transition (arena reshape, cancelled threats) plays out.
   */
  boss(phase: 1 | 2 | 3 = 1, where: 'boss' | 'secret' = 'boss'): { id: number; phase: number; hp: number; maxHp: number } {
    const w = this.world();
    this.teleport(where, { dy: 4 });
    let boss = this.findBoss(w);
    for (let i = 0; i < 1200 && (!boss || boss.ai?.state === 'spawning'); i++) {
      this.step(1);
      boss = this.findBoss(w);
    }
    if (!boss) throw new Error('stage: boss did not spawn');
    while (boss.phase < phase) {
      boss.hp = boss.maxHp * (boss.phase === 1 ? 0.66 : 0.33);
      w.rooms.beginBossPhase(boss);
      this.seconds(ROOMS.bossTransition + 0.2);
    }
    return { id: boss.id, phase: boss.phase, hp: boss.hp, maxHp: boss.maxHp };
  }

  /**
   * Hollow Sovereign staging (captures, render-cost scenes): `open` breaks the Mantle open through the regular
   * kill path (it falls open instead of dying), `reel` starts a reel now, `warn` starts the hand's next ring now and
   * stops inside its warning, `close` closes `n` rings now (each warned and raised by the real rule). Call after
   * `boss(...)`.
   */
  sovereign(action: 'open' | 'reel' | 'warn' | 'close', n = 1): void {
    const w = this.world();
    if (action === 'open') {
      const mantle = w.actors.find((a) => a.alive && isMantle(a));
      if (!mantle) throw new Error('stage: no Mantle');
      w.killActor(mantle);
    } else if (action === 'reel') {
      if (!w.heart.ownerId) throw new Error('stage: no throne (reel needs phase 2+)');
      startReel(w, 2.5);
    } else if (action === 'warn') {
      if (!w.heart.ownerId) throw new Error('stage: no throne (the hand needs phase 3)');
      w.heart.closeTimer = 1e-3;
      this.seconds(BOSS_RULES.sovereign.close.warn * 0.5);
    } else {
      if (!w.heart.ownerId) throw new Error('stage: no throne (the hand needs phase 3)');
      for (let i = 0; i < n && w.heart.closes < BOSS_RULES.sovereign.close.max; i++) {
        w.heart.closeTimer = 1e-3;
        this.seconds(BOSS_RULES.sovereign.close.warn + 0.1);
      }
    }
  }

  /**
   * Your Echo staging (the Void rift, C7c) on a run whose rift is open (`?debug&rift=1` on the Void):
   * `wall` stands the player before the rift's breakable wall, still closed (the seam), and returns 0; `open` also
   * breaks it through the regular reveal (the tear) and returns 0; `enter` then walks into the rift, waits for the
   * Echo to spawn and advances it to `phase` like `boss(phase)`; `dash` lets it take its next dash now (the real rule: sideways to the
   * player) and stops mid-dash; `hesitate` lets that dash end and stops in its hesitation (core open).
   * `enter` returns the Echo's id; `dash` and `hesitate` need it in play.
   */
  echo(action: 'wall' | 'open' | 'enter' | 'dash' | 'hesitate', phase: 1 | 2 | 3 = 1): number {
    const w = this.world();
    if (!w.floor.rift) throw new Error('stage: this floor has no rift (open it with ?debug&rift=1 on the Void)');
    if (action === 'wall' || action === 'open' || action === 'enter') {
      let parent: Room | null = null;
      let door: DoorDef | null = null;
      // Both sides of a secret corridor are marked secret; the wall is on the parent's side, facing the rift.
      for (const r of w.floor.rooms) for (const d of r.doors) if (d.secret && w.floor.rooms[d.toRoom].type === 'secret') { parent = r; door = d; }
      if (!parent || !door) throw new Error('stage: no rift wall');
      const t = door.tiles[Math.floor(door.tiles.length / 2)];
      const [ox, oy] = DOOR_DIR[door.dir];
      this.teleport(parent.index, { quiet: true, dx: t.x + 0.5 - ox * 2.5 - parent.cx, dy: t.y + 0.5 - oy * 2.5 - parent.cy });
      if (action === 'wall') return 0;
      w.rooms.tryRevealSecret(t.x + 0.5, t.y + 0.5, 1);
      if (w.map.get(t.x, t.y) === Tile.SecretWall) throw new Error('stage: the rift wall did not open');
      if (action === 'open') return 0;
      this.teleport(door.toRoom, { dy: 4 });
      let echo = findEcho(w);
      for (let i = 0; i < 1200 && (!echo || echo.ai?.state === 'spawning'); i++) {
        this.step(1);
        echo = findEcho(w);
      }
      if (!echo) throw new Error('stage: Your Echo did not spawn');
      while (echo.phase < phase) {
        echo.hp = echo.maxHp * (echo.phase === 1 ? 0.66 : 0.33);
        w.rooms.beginBossPhase(echo);
        this.seconds(ROOMS.bossTransition + 0.2);
      }
      return echo.id;
    }
    const echo = findEcho(w);
    if (!echo) throw new Error('stage: no Echo in play (call echo(\'enter\') first)');
    const st = echoState(w, echo);
    // Read through a call: the stepping below changes the state behind the type checker's back.
    const state = (): string | undefined => echo.ai?.state;
    for (let i = 0; i < 600 && state() !== 'dash'; i++) {
      st.castsSinceDash = Math.max(1, st.castsSinceDash);
      st.dashReadyAt = Math.min(st.dashReadyAt, w.time);
      this.step(1);
    }
    if (state() !== 'dash') throw new Error('stage: the Echo found no room to dash');
    if (action === 'dash') return echo.id;
    for (let i = 0; i < 120 && state() !== 'hesitate'; i++) this.step(1);
    this.step(12); // let the slump settle
    return echo.id;
  }

  /**
   * Forest staging (C8 captures, render-cost scenes). `mend` spawns a Lantern Stag and two half-health thornlings
   * beside the player (all held in place) and stops halfway through its Mend (the pale-green ring half filled).
   * After `boss(1)` or `boss(2)` on the Forest: `wallWarn` has Thornveil start its Rootwall now and stops inside the
   * telegraph; `wall` lets it rise and stops while it stands; `cage` stops inside a Thorn Ring windup with the cage
   * open. After `boss(3)`: `trail` moves the player to the far side of the room and lets the uprooted boss walk for
   * 2.5 s, so its thorn trail is down. Returns the stag's or the boss's id. Attacks are forced through the real AI
   * (every other attack waits), never by calling a rule directly.
   */
  forest(action: 'mend' | 'wallWarn' | 'wall' | 'cage' | 'trail'): number {
    const w = this.world();
    const only = (a: Actor, id: string): void => {
      for (const atk of a.def!.attacks) a.ai!.cooldowns.set(atk.id, atk.id === id ? 0 : 1e9);
    };
    const until = (pred: () => boolean, steps: number, what: string): void => {
      for (let i = 0; i < steps && !pred(); i++) this.step(1);
      if (!pred()) throw new Error(`stage: ${what}`);
    };
    const winding = (a: Actor, id: string): boolean => a.ai?.state === 'windup' && a.ai.attack?.id === id;
    if (action === 'mend') {
      const p = w.player;
      const room = w.rooms.current;
      // On open floor (a generated rock under an offset would hide the stag).
      const spot = (dx: number, dy: number): [number, number] => this.openSpot(w, p.x + dx, p.y + dy);
      const stag = w.spawnEnemy('enemy.lantern_stag', ...spot(3, -2.5), { room });
      const pack = [w.spawnEnemy('enemy.thornling', ...spot(-1.5, -4), { room }), w.spawnEnemy('enemy.thornling', ...spot(1.8, -5.5), { room })];
      for (const a of [stag, ...pack]) { a.ai!.state = 'chase'; a.ai!.timer = 0; a.speedMul = 0; }
      for (const a of pack) a.hp = Math.round(a.maxHp * 0.5);
      only(stag, 'atk.mend');
      until(() => winding(stag, 'atk.mend'), 300, 'the Lantern Stag did not start its Mend');
      this.seconds(0.6);
      return stag.id;
    }
    const boss = this.findBoss(w);
    if (!boss || boss.def?.boss?.rules !== 'warden') throw new Error('stage: no Thornveil in play (call boss(...) on the Forest first)');
    if (action === 'trail') {
      if (boss.phase < 3) throw new Error('stage: the trail needs phase 3 (boss(3))');
      const r = w.floor.rooms[w.rooms.current];
      const side = boss.x < r.cx ? 1 : -1;
      // Inside the phase-3 Thornbramble rim (the edge ring of hazard tiles), on open floor.
      [w.player.x, w.player.y] = this.openSpot(w, r.cx + 0.5 + side * (r.w / 2 - 5), r.cy + 0.5 + (r.h / 2 - 5));
      for (const atk of boss.def.attacks) boss.ai!.cooldowns.set(atk.id, 1e9);
      this.seconds(2.5);
      return boss.id;
    }
    const id = action === 'cage' ? 'atk.call_brood' : 'atk.rootwall';
    only(boss, id);
    until(() => winding(boss, id), 900, `Thornveil did not start ${id}`);
    if (action === 'cage') { this.seconds(0.45); return boss.id; }
    this.seconds(action === 'wallWarn' ? 0.7 : 1.2 + 0.1 + 0.5);
    return boss.id;
  }

  /** Opens the Archivist's book at a page (0 Fire, 1 Ice, 2 Storm). */
  readFrom(page: number): void {
    const boss = this.findBoss(this.world());
    if (boss) ruleState(boss).readIndex = page;
  }

  /** Strikes the reading Archivist hard enough to tear the page. */
  tear(): void {
    const w = this.world(), boss = this.findBoss(w);
    if (boss) applyDamage(w, boss, makePacket({ amount: (boss.maxHp * BOSS_RULES.archivist.interruptFraction * 1.1) / (1 - boss.def!.armor), sourceTeam: TEAM_PLAYER, sourceX: w.player.x, sourceY: w.player.y }));
  }

  /**
   * Phase 6 feedback scenes (art bible §8.2), through the regular rules:
   * - `kill` / `eliteKill`: a thornling (elite for `eliteKill`) 2.6 m east of the player is killed by the kill path,
   *   then the stage stops 4 steps into its death pop;
   * - `rewards`: one single-choice sigil altar per rarity in a row north of the player, 1 s after they appear
   *   (past the legendary entrance);
   * - `cleared`: the nearest combat room is entered and every wave is killed until it clears, then 0.35 s;
   * - `intro`: the boss room is entered, 0.6 s into the title card; `phase`: then phase 2 begins, 0.5 s in.
   * Returns the number of actors killed (or props placed).
   */
  feel(action: 'kill' | 'eliteKill' | 'rewards' | 'cleared' | 'intro' | 'phase'): number {
    const w = this.world();
    const p = w.player;
    if (action === 'kill' || action === 'eliteKill') {
      const a = w.spawnEnemy('enemy.thornling', p.x + 2.6, p.y, { elite: action === 'eliteKill', room: w.rooms.current });
      for (let i = 0; i < 120 && a.ai?.state === 'spawning'; i++) this.step(1);
      a.speedMul = 0;
      this.step(2);
      w.killActor(a);
      this.step(4);
      return 1;
    }
    if (action === 'rewards') {
      const order = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
      order.forEach((rarity, i) => {
        // Legendary sigils are all fusions: fall back to any sigil of the rarity.
        const sigil = (SIGILS.find((sd) => sd.rarity === rarity && !sd.fusion) ?? SIGILS.find((sd) => sd.rarity === rarity))!;
        w.interactables.push({ id: w.nextId(), kind: 'sigilChoice', x: p.x - 4 + i * 2, y: p.y - 3, room: w.rooms.current, used: false, price: 0, itemId: null, choices: [sigil.id], paid: false });
      });
      this.seconds(1);
      return order.length;
    }
    if (action === 'cleared') {
      const room = w.floor.rooms.find((r) => r.type === 'combat' && w.rooms.state[r.index].phase !== 'cleared');
      if (!room) throw new Error('stage: no uncleared combat room');
      this.teleport(room.index);
      let killed = 0;
      for (let i = 0; i < 3000 && w.rooms.state[room.index].phase !== 'cleared'; i++) {
        for (const a of w.actors) {
          if (a.alive && a !== p && a.team !== p.team && a.ai?.state !== 'spawning') { w.killActor(a); killed++; }
        }
        this.step(1);
      }
      if (w.rooms.state[room.index].phase !== 'cleared') throw new Error('stage: the room did not clear');
      this.seconds(0.35);
      return killed;
    }
    this.teleport('boss', { dy: 4 });
    this.seconds(0.6);
    if (action === 'phase') {
      let boss = this.findBoss(w);
      for (let i = 0; i < 1200 && (!boss || boss.ai?.state === 'spawning'); i++) {
        this.step(1);
        boss = this.findBoss(w);
      }
      if (!boss) throw new Error('stage: boss did not spawn');
      this.seconds(2.5); // the intro card has ended
      boss.hp = boss.maxHp * 0.66;
      w.rooms.beginBossPhase(boss);
      this.seconds(0.5);
    }
    return 0;
  }

  /** Ends the run with a win (boss killed by the regular kill path) or a loss. */
  finish(victory: boolean): void {
    const w = this.world();
    if (victory) {
      let boss = this.findBoss(w);
      if (!boss) { this.boss(1); boss = this.findBoss(w); }
      if (boss) w.killActor(boss);
      // The exit portal appears after a delay; stepping through it is what wins the run.
      this.seconds(ROOMS.bossPortalDelay + 0.2);
      const portal = w.interactables.find((i) => i.kind === 'exitPortal' && !i.used);
      if (!portal) throw new Error('stage: exit portal did not appear');
      w.rooms.interact(portal);
    } else {
      for (let i = 0; i < 8 && !w.gameOver; i++) w.killActor(w.player);
    }
  }

  open(name: 'loom' | 'map' | 'pause'): void {
    this.world();
    this.host.openScreen(name);
  }

  /** Render quality preset for captures and render-cost measurements. */
  quality(q: QualityPreset): void {
    this.host.setQuality(q);
  }

  /** UI scale for the resolution matrix (`e2e/uimatrix.mjs`), clamped to the Settings range. */
  uiScale(k: number): void {
    this.host.setSettings({ uiScale: Math.max(0.8, Math.min(1.5, k)) });
  }

  settings(patch: Partial<Settings>): void {
    this.host.setSettings(patch);
  }

  /** The floor's boss (the Sovereign's Crown, not its Mantle), else any living boss. */
  /** The nearest tile centre to (x, y) whose 3×3 neighbourhood is plain floor (staging only; falls back to (x, y)). */
  private openSpot(w: World, x0: number, y0: number): [number, number] {
    for (let r = 0; r <= 4; r++) {
      for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
        const x = Math.floor(x0) + ox;
        const y = Math.floor(y0) + oy;
        let open = true;
        for (let ny = -1; ny <= 1 && open; ny++) for (let nx = -1; nx <= 1; nx++) if (w.map.get(x + nx, y + ny) !== Tile.Floor) { open = false; break; }
        if (open) return [x + 0.5, y + 0.5];
      }
    }
    return [x0, y0];
  }

  private findBoss(w: World): Actor | null {
    let any: Actor | null = null;
    for (const a of w.actors) {
      if (!a.alive || a.def?.archetype !== 'boss') continue;
      if (a.def.id === w.biome.bossId) return a;
      any ??= a;
    }
    return any;
  }

  /** The world the stage counters are bound to (null between sessions). */
  get bound(): World | null {
    return this.boundWorld;
  }
}

function activeStatuses(a: Actor): number {
  let n = 0;
  for (let i = 0; i < a.status.time.length; i++) if (a.status.time[i] > 0) n++;
  return n;
}
