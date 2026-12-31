import { describe, expect, it } from 'vitest';
import { applyDamage, hasStatus, makePacket } from '../src/combat/damage';
import { BOSS_RULES, ROOMS } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { ELEMENTS } from '../src/data/elements';
import { getEnemy } from '../src/data/enemies';
import { DELIVERY_KINDS } from '../src/data/sigils';
import { applyRun, previousLoomOf, riftOpenFor } from '../src/meta/progression';
import { echoRepertoire, echoState, interleave, repertoireOfLoom } from '../src/sim/bossRules';
import { setCooldown } from '../src/sim/enemyAI';
import { worldForRun } from '../src/sim/floorFlow';
import { RunState } from '../src/sim/run';
import { DMG_NO_STATUS, TEAM_ENEMY, TEAM_PLAYER, type Actor } from '../src/sim/types';
import { World } from '../src/sim/world';
import { defaultProfile, MemoryStore, SaveStore, type RunRecord } from '../src/save/save';
import { generateFloor, validateFloor, type Floor, type Room } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { record, step } from './helpers';

const voidBiome = BIOMES.find((b) => b.id === 'biome.void_dimension')!;
const forest = BIOMES.find((b) => b.id === 'biome.forgotten_forest')!;
const VOID_ONLY = [{ biomeId: voidBiome.id, kind: 'floor' as const }];
const E = BOSS_RULES.echo;
const packet = (amount: number) => makePacket({ amount, sourceTeam: TEAM_PLAYER, elements: [], flags: 0, critChance: 0, sourceX: 0, sourceY: 0 });

/** Tiles and rooms of a floor as a string (two floors are the same when their signatures are). */
function signature(f: Floor): string {
  return JSON.stringify({
    tiles: Array.from(f.map.tiles),
    rooms: f.rooms.map((r) => [r.type, r.x, r.y, r.w, r.h, r.reward, r.waves, r.doors]),
  });
}

function riftRoom(f: Floor): Room {
  const rooms = f.rooms.filter((r) => r.type === 'secret');
  expect(rooms).toHaveLength(1);
  return rooms[0];
}

function simFor(w: World, seconds: number): void {
  const end = w.time + seconds;
  while (w.time < end - 1e-9) step(w, 1);
}

/** The rift room opened into an arena, the player south of its center and the Echo north, with a given Loom. */
function echoArena(opts: { loom?: Array<string | null>; previous?: string[] | null; seed?: number } = {}) {
  const seed = opts.seed ?? 4242;
  const run = new RunState(seed, 'char.kaizz', [], [], 0, VOID_ONLY);
  run.riftOpen = true;
  run.previousLoom = opts.previous ?? null;
  if (opts.loom) {
    run.loom = [...opts.loom];
    run.recompile();
  }
  const w = new World(generateFloor(seed, voidBiome, 'floor', { rift: true }), run);
  w.player.maxHp = w.player.hp = 1e6;
  w.player.invuln = 1e9;
  const room = riftRoom(w.floor);
  w.rooms.state[room.index].phase = 'cleared';
  for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) w.map.set(x, y, Tile.Floor);
  w.flow.invalidate();
  w.player.x = room.cx + 0.5;
  w.player.y = room.cy + 4.5;
  const echo = w.spawnEnemy('enemy.echo', room.cx + 0.5, room.cy - 2.5, { room: room.index });
  echo.ai!.state = 'chase';
  echo.ai!.timer = 0;
  echoState(w, echo); // made on its first tick in play; made here so the tests can set cooldowns first
  return { w, room, echo };
}

/** Holds every copy attack back except the current repertoire entry's, which is ready now. */
function readyOnlyCurrent(w: World, a: Actor): void {
  for (const atk of a.def!.attacks) setCooldown(w, a.ai!, atk.id, atk.mimic === a.rule?.mimic ? 0 : 1e6);
}

/** Every copy attack held back (the Echo walks but never casts, so it never dashes on its own). */
function holdCasts(w: World, a: Actor): void {
  for (const atk of a.def!.attacks) setCooldown(w, a.ai!, atk.id, 1e6);
}

/** Steps until the Echo's AI is in `state` (or fails after `maxSeconds`). */
function until(w: World, a: Actor, state: string, maxSeconds = 12): void {
  const end = w.time + maxSeconds;
  while (a.ai!.state !== state && w.time < end) step(w, 1);
  expect(a.ai!.state, `the Echo reaches ${state}`).toBe(state);
}

/** Pushes the Echo into `phase` through its phase clamps and waits out the transitions, casting nothing. */
function toPhase(w: World, a: Actor, phase: number): void {
  while (a.phase < phase) {
    applyDamage(w, a, packet(1e9));
    step(w, 1);
    holdCasts(w, a); // the transition re-rolls the cooldowns
    simFor(w, ROOMS.bossTransition + 0.1);
  }
  expect(a.phase).toBe(phase);
}

describe('Your Echo: data', () => {
  const def = getEnemy('enemy.echo');

  it('is a walking boss with its own rules, drawn from the hero, waiting in the Void rift', () => {
    expect(def.archetype).toBe('boss');
    expect(def.boss?.rules).toBe('echo');
    expect(def.shape).toBe('echo');
    expect(def.hp).toBe(3000);
    expect(def.flying).toBe(false);
    expect(voidBiome.riftBoss).toEqual(['enemy.echo']);
  });

  it('has one copy per delivery kind, each telegraphed 0.7 s or more and dealing at most 16 per hit', () => {
    const copies = def.attacks.filter((a) => a.mimic);
    expect(copies.map((a) => a.mimic).sort()).toEqual([...DELIVERY_KINDS].sort());
    for (const atk of def.attacks) {
      expect(atk.telegraph, atk.id).toBeGreaterThanOrEqual(0.7);
      expect(atk.damage, atk.id).toBeLessThanOrEqual(16);
      if (atk.mimic) expect(atk.phases, atk.id).toEqual([1, 2, 3]);
    }
  });
});

describe('The Void rift: floor and unlock', () => {
  it('a closed rift leaves the Void floor as it was; an open one adds nothing to other biomes', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const plain = generateFloor(seed, voidBiome);
      expect(plain.rift).toBe(false);
      expect(signature(generateFloor(seed, voidBiome, 'floor', { rift: false }))).toBe(signature(plain));
      const f = generateFloor(seed, forest);
      const fr = generateFloor(seed, forest, 'floor', { rift: true });
      expect(fr.rift).toBe(false);
      expect(signature(fr)).toBe(signature(f));
    }
  });

  it('an open rift gives every Void floor exactly one hidden 16 x 16 secret room holding Your Echo', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const f = generateFloor(seed * 7 + 3, voidBiome, 'floor', { rift: true });
      expect(f.rift, `seed ${seed}`).toBe(true);
      expect(validateFloor(f), `seed ${seed}`).toEqual([]);
      const room = riftRoom(f);
      expect([room.w, room.h]).toEqual([16, 16]);
      expect(room.waves).toHaveLength(1);
      expect(room.waves[0].map((s) => s.enemyId)).toEqual(['enemy.echo']);
      expect(room.reward).toBe('chest');
      // Hidden: the room's only way in is a secret wall on its parent's side.
      const secretDoors = f.rooms.flatMap((r) => r.doors).filter((d) => d.secret && d.toRoom === room.index);
      expect(secretDoors.length, `seed ${seed}`).toBe(1);
      for (const t of secretDoors[0].tiles) expect(f.map.get(t.x, t.y)).toBe(Tile.SecretWall);
    }
  });

  it('the same seed and rift give the same floor', () => {
    expect(signature(generateFloor(99, voidBiome, 'floor', { rift: true }))).toBe(signature(generateFloor(99, voidBiome, 'floor', { rift: true })));
  });

  it('the rift opens once the Hollow Sovereign has fallen in any run, and the run floor follows it', () => {
    const p = defaultProfile();
    expect(riftOpenFor(p)).toBe(false);
    p.achievements.push(E.unlockAchievement);
    expect(E.unlockAchievement).toBe('ach.sovereign_slain');
    expect(riftOpenFor(p)).toBe(true);
    const run = new RunState(31, 'char.kaizz', [], [], 0, VOID_ONLY);
    expect(worldForRun(run).floor.rift).toBe(false);
    run.riftOpen = true;
    expect(worldForRun(run).floor.rift).toBe(true);
  });
});

describe('Your Echo: repertoire', () => {
  it("a Loom's repertoire lists its compiled nodes in cast order with their elements", () => {
    // Kaizz's starting Loom: Fire on a Spark Bolt, then an Arc Chain.
    expect(repertoireOfLoom(['sigil.element.fire', 'sigil.spark_bolt', 'sigil.arc_chain', null])).toEqual([
      { kind: 'projectile', element: 'fire' },
      { kind: 'chain', element: null },
    ]);
    expect(repertoireOfLoom(['sigil.prism_lance', 'sigil.rune_burst', 'sigil.wisp_familiar'])).toEqual([
      { kind: 'beam', element: null }, { kind: 'explosion', element: null }, { kind: 'summon', element: null },
    ]);
  });

  it('keeps at most 6 entries, and an empty Loom gives one raw projectile; unknown ids are skipped', () => {
    expect(repertoireOfLoom(Array.from({ length: 9 }, () => 'sigil.spark_bolt'))).toHaveLength(E.maxEntries);
    expect(repertoireOfLoom([null, null])).toEqual([{ kind: 'projectile', element: null }]);
    expect(repertoireOfLoom(['sigil.not_a_sigil', 'sigil.orbit_shards'])).toEqual([{ kind: 'orbital', element: null }]);
  });

  it('phase 1 is the current Loom, phase 2 the previous run (or the starting Loom), phase 3 both interleaved', () => {
    const { w, echo } = echoArena({ loom: ['sigil.prism_lance', 'sigil.rune_burst'], previous: ['sigil.glyph_mine'] });
    const st = echoState(w, echo);
    expect(echoRepertoire(st, 1).map((e) => e.kind)).toEqual(['beam', 'explosion']);
    expect(echoRepertoire(st, 2).map((e) => e.kind)).toEqual(['trap']);
    expect(echoRepertoire(st, 3).map((e) => e.kind)).toEqual(['beam', 'trap', 'explosion']);
    expect(interleave(st.current, st.previous)).toEqual(st.both);
    // No previous record: the hero's starting Loom.
    const fresh = echoArena({ loom: ['sigil.prism_lance'], previous: null });
    expect(echoRepertoire(echoState(fresh.w, fresh.echo), 2)).toEqual(repertoireOfLoom(fresh.w.run.character.startLoom));
  });
});

describe('Your Echo: copies', () => {
  it('casts its repertoire in order, starting over at the end', () => {
    const { w, echo } = echoArena({ loom: ['sigil.spark_bolt', 'sigil.prism_lance', 'sigil.rune_burst'] });
    const ev = record(w, ['echo']);
    for (let i = 0; i < 4; i++) {
      readyOnlyCurrent(w, echo);
      until(w, echo, 'windup');
      until(w, echo, 'chase');
    }
    const casts = (ev.echo as Array<{ kind: string; delivery: string }>).filter((e) => e.kind === 'cast').map((e) => e.delivery);
    expect(casts.slice(0, 4)).toEqual(['projectile', 'beam', 'explosion', 'projectile']);
  });

  it("a Fire copy's bolts deal fire damage in the fire color and never put a status on the player", () => {
    const { w, echo } = echoArena({ loom: ['sigil.element.fire', 'sigil.spark_bolt'] });
    readyOnlyCurrent(w, echo);
    until(w, echo, 'windup');
    expect(echo.ai!.attack!.id).toBe('atk.echo_bolts');
    until(w, echo, 'recover', 3);
    const bolts = w.projectiles.filter((p) => p.active && p.team === TEAM_ENEMY);
    expect(bolts.length).toBe(5);
    for (const b of bolts) {
      expect(b.color).toBe(ELEMENTS.fire.color);
      expect(b.tint).toBe(true); // drawn with a fire rim over the dark hostile core
      expect(b.packet.elements).toEqual(['fire']);
      expect(b.packet.flags & DMG_NO_STATUS).toBeTruthy();
    }
    // Let them land on the player.
    w.player.invuln = 0;
    const hp = w.player.hp;
    simFor(w, 2);
    expect(w.player.hp).toBeLessThan(hp);
    expect(hasStatus(w.player, 'burning')).toBe(false);
  });

  it("a copied explosion's ground strikes carry the element without its status", () => {
    const { w, echo } = echoArena({ loom: ['sigil.element.fire', 'sigil.rune_burst'] });
    readyOnlyCurrent(w, echo);
    until(w, echo, 'windup');
    expect(echo.ai!.attack!.id).toBe('atk.echo_burst');
    expect(w.strikes.length).toBeGreaterThan(0);
    expect(w.strikes[0].element).toBe('fire');
    expect((w.strikes[0].flags ?? 0) & DMG_NO_STATUS).toBeTruthy();
  });
});

describe('Your Echo: dash and hesitation', () => {
  it('dashes at least 4 m sideways after a copy, onto walkable ground, and takes nothing while dashing', () => {
    const { w, echo } = echoArena({ loom: ['sigil.spark_bolt'] });
    readyOnlyCurrent(w, echo);
    until(w, echo, 'windup');
    until(w, echo, 'recover', 3);
    holdCasts(w, echo);
    until(w, echo, 'dash', 3);
    const x0 = echo.x;
    const y0 = echo.y;
    expect(applyDamage(w, echo, packet(100))).toBe(0);
    until(w, echo, 'hesitate', 1);
    const moved = Math.hypot(echo.x - x0, echo.y - y0);
    expect(moved).toBeGreaterThanOrEqual(4);
    expect(w.map.circleFree(echo.x, echo.y, echo.radius, w.map.walkablePredicate)).toBe(true);
  });

  it('stands still for 0.8 s after a dash: no attack starts, and it takes 1.6x damage', () => {
    const { w, echo } = echoArena({ loom: ['sigil.spark_bolt'] });
    const baseline = applyDamage(w, echo, packet(100));
    readyOnlyCurrent(w, echo);
    until(w, echo, 'windup');
    until(w, echo, 'recover', 3);
    until(w, echo, 'dash', 3);
    until(w, echo, 'hesitate', 1);
    // Every copy is ready, yet nothing starts while it hesitates.
    for (const atk of echo.def!.attacks) setCooldown(w, echo.ai!, atk.id, 0);
    const exposed = applyDamage(w, echo, packet(100));
    expect(exposed / baseline).toBeCloseTo(1.6, 5);
    const x = echo.x;
    const y = echo.y;
    const start = w.time;
    while (echo.ai!.state === 'hesitate') {
      step(w, 1);
      expect(echo.ai!.state as string).not.toBe('windup');
    }
    expect(w.time - start).toBeGreaterThan(E.hesitate - 0.05);
    expect(w.time - start).toBeLessThan(E.hesitate + 0.05);
    expect(Math.hypot(echo.x - x, echo.y - y)).toBeLessThan(0.01);
  });

  it('copies a player dash in phase 3, the same way within 0.3 s, and not in phase 1', () => {
    const one = echoArena({ loom: ['sigil.spark_bolt'] });
    holdCasts(one.w, one.echo);
    step(one.w, 1, { dashPressed: true, moveX: 1 });
    for (let i = 0; i < 24; i++) {
      step(one.w, 1);
      expect(one.echo.ai!.state).not.toBe('dash');
    }

    const { w, echo } = echoArena({ loom: ['sigil.spark_bolt'] });
    holdCasts(w, echo);
    toPhase(w, echo, 3);
    expect(echo.ai!.state).toBe('chase');
    w.player.x = echo.x;
    w.player.y = echo.y + 6;
    step(w, 1, { dashPressed: true, moveX: 1 });
    const t0 = w.time;
    while (echo.ai!.state !== 'dash' && w.time - t0 < 0.5) step(w, 1);
    expect(echo.ai!.state).toBe('dash');
    expect(w.time - t0).toBeLessThanOrEqual(0.3);
    const st = echoState(w, echo);
    expect(st.dashDirX).toBeCloseTo(1, 5);
    expect(st.dashDirY).toBeCloseTo(0, 5);
  });
});

describe('Your Echo: phases and death', () => {
  it('always shows three phases: one big hit only reaches the next threshold', () => {
    const { w, echo } = echoArena({ loom: ['sigil.spark_bolt'] });
    applyDamage(w, echo, packet(1e9));
    expect(echo.alive).toBe(true);
    step(w, 1);
    expect(echo.phase).toBe(2);
    simFor(w, ROOMS.bossTransition + 0.1);
    applyDamage(w, echo, packet(1e9));
    step(w, 1);
    expect(echo.phase).toBe(3);
    expect(echo.alive).toBe(true);
  });

  it('its death clears the rift room with the secret reward and does not end the floor', () => {
    const run = new RunState(4242, 'char.kaizz', [], [], 0, VOID_ONLY);
    run.riftOpen = true;
    const w = worldForRun(run);
    w.player.maxHp = w.player.hp = 1e6;
    w.player.invuln = 1e9;
    const room = riftRoom(w.floor);
    // Break the rift's wall and walk in: the room seals and the Echo appears.
    const door = w.floor.rooms.flatMap((r) => r.doors).find((d) => d.secret && d.toRoom === room.index)!;
    w.rooms.tryRevealSecret(door.tiles[0].x + 0.5, door.tiles[0].y + 0.5, 0.5);
    expect(w.map.get(door.tiles[0].x, door.tiles[0].y)).toBe(Tile.DoorOpen);
    w.player.x = room.cx + 0.5;
    w.player.y = room.cy + 4.5;
    const end = w.time + 5;
    let echo: Actor | undefined;
    while (!echo && w.time < end) {
      step(w, 1);
      echo = w.actors.find((a) => a.alive && a.def?.id === 'enemy.echo');
    }
    expect(echo).toBeDefined();
    expect(w.rooms.state[room.index].phase).toBe('active');
    w.killActor(echo!);
    simFor(w, 3);
    expect(w.rooms.state[room.index].phase).toBe('cleared');
    const here = w.interactables.filter((i) => i.room === room.index);
    expect(here.some((i) => i.kind === 'chest')).toBe(true);
    expect(here.some((i) => i.kind === 'relicChoice')).toBe(true);
    expect(w.floorComplete).toBe(false);
    expect(w.interactables.some((i) => i.kind === 'exitPortal')).toBe(false);
  });
});

describe('Your Echo: the saved Loom', () => {
  it("a finished run's record holds its Loom (empty slots dropped), read back for the next run", () => {
    const p = defaultProfile();
    const run = new RunState(5, 'char.kaizz', [], [], 0, VOID_ONLY);
    applyRun(p, { run, victory: false, loomFilled: false } as Parameters<typeof applyRun>[1]);
    const last = p.history[p.history.length - 1];
    expect(last.loom).toEqual(['sigil.element.fire', 'sigil.spark_bolt', 'sigil.arc_chain']);
    expect(previousLoomOf(p)).toEqual(last.loom);
  });

  it('a record without a Loom, or with a malformed one, loads; unknown ids are skipped when read', () => {
    const store = new MemoryStore();
    const saves = new SaveStore(store);
    const p = defaultProfile();
    const base: RunRecord = { character: 'char.kaizz', victory: false, time: 10, kills: 1, rooms: 1, echoes: 2, seed: 1 };
    p.history = [base, { ...base, loom: 'oops' as unknown as string[] }];
    expect(saves.save(p)).toBe(true);
    const loaded = saves.load();
    expect(saves.lastLoadSource).toBe('main');
    expect(loaded.history).toHaveLength(2);
    expect(loaded.history[1].loom).toBeUndefined();
    expect(previousLoomOf(loaded)).toBeNull();
    loaded.history.push({ ...base, loom: ['sigil.spark_bolt', 'sigil.removed_in_a_patch', 7 as unknown as string] });
    expect(saves.save(loaded)).toBe(true);
    const again = saves.load();
    expect(again.history[2].loom).toEqual(['sigil.spark_bolt', 'sigil.removed_in_a_patch']);
    expect(previousLoomOf(again)).toEqual(['sigil.spark_bolt']);
    expect(previousLoomOf(defaultProfile())).toBeNull();
  });
});
