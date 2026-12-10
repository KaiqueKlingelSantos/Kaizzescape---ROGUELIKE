import { BOSS_RULES, ROOMS } from '../data/balance';
import type { QualityPreset } from '../data/quality';
import { getSigil } from '../data/sigils';
import { echoState, isMantle, startReel } from '../sim/bossRules';
import { EMPTY_INPUT, type SimInput, type World } from '../sim/world';
import type { Actor } from '../sim/types';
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
  startRun(characterId: string): void;
  openScreen(name: 'loom' | 'map' | 'pause'): void;
  /** Applies a render quality preset as if chosen in Settings (not saved to the profile). */
  setQuality(q: QualityPreset): void;
}

/** Input held by the stage each step; aim is relative to the player. */
export interface ScriptedInput {
  moveX?: number;
  moveY?: number;
  aimDx?: number;
  aimDy?: number;
  castHeld?: boolean;
  strikePressed?: boolean;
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

  start(characterId = 'char.kaizz'): void {
    this.host.startRun(characterId);
    this.tainted = true;
  }

  freeze(on = true): void {
    this.frozen = on;
  }

  /** Runs n fixed steps synchronously (simulation + presentation), then stays frozen if it was. */
  step(n = 1): void {
    const w = this.world();
    for (let i = 0; i < n; i++) {
      if (w.gameOver && !w.player.alive) break;
      this.beforeStep(w);
      this.host.stepOnce(this.buildInput(w));
    }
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

  rooms(): Array<{ index: number; type: RoomType; cx: number; cy: number; w: number; h: number }> {
    return this.world().floor.rooms.map((r) => ({ index: r.index, type: r.type, cx: r.cx, cy: r.cy, w: r.w, h: r.h }));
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

  spawn(enemyId: string, dx: number, dy: number, elite = false): number {
    const w = this.world();
    const p = w.player;
    return w.spawnEnemy(enemyId, p.x + dx, p.y + dy, { elite, room: w.rooms.current }).id;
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

  /**
   * Enters the boss room, waits for the boss to finish spawning, then advances it to `phase`
   * (2 or 3) the same way the damage pipeline does: HP set to the phase threshold, then the
   * regular phase transition (arena reshape, cancelled threats) plays out.
   */
  boss(phase: 1 | 2 | 3 = 1): { id: number; phase: number; hp: number; maxHp: number } {
    const w = this.world();
    this.teleport('boss', { dy: 4 });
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

  /** The floor's boss (the Sovereign's Crown, not its Mantle), else any living boss. */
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
