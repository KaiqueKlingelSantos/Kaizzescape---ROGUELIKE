/// <reference types="node" />
import { PerformanceObserver } from 'node:perf_hooks';
import { afterAll, describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { SIGILS } from '../src/data/sigils';
import { compileLoom } from '../src/magic/compiler';
import { Rng } from '../src/core/rng';
import { startReel } from '../src/sim/bossRules';
import { applyDamage, makePacket } from '../src/combat/damage';
import { RunState } from '../src/sim/run';
import { TEAM_ENEMY, TEAM_PLAYER } from '../src/sim/types';
import { EMPTY_INPUT, World, type SimInput } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';
import { IsoCamera } from '../src/render/isoCamera';
import { LevelView } from '../src/render/level';
import { defaultProfile } from '../src/save/save';
import { makeExpeditionRun } from '../src/meta/runSetup';
import { worldForRun } from '../src/sim/floorFlow';
import { DT, forest, makeWorld } from './helpers';

/**
 * Headless performance benchmark of the simulation (no rendering). These numbers bound the CPU
 * cost of gameplay per 60 Hz tick; rendering cost must be measured on real GPUs (see
 * docs/PERFORMANCE_REPORT.md). Budgets are deliberately generous for shared CI machines, but
 * still well under the 16.6 ms frame: the sim gets at most 4 ms on average.
 */
const report: string[] = [];
afterAll(() => {
  process.stdout.write(`\n=== KAIZZESCAPE sim benchmark (node ${process.version}) ===\n${report.join("\n")}\n\n`);
});

let gcCount = 0;
let gcMs = 0;
const gcObserver = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) { gcCount++; gcMs += e.duration; }
});
gcObserver.observe({ entryTypes: ['gc'] });
/** GC entries are delivered to the observer asynchronously: yield one macrotask before reading. */
const flushGc = () => new Promise<void>((r) => setTimeout(r, 30));

/** Twice what this machine measures when nothing else runs on it: a floor that takes this long has lost what was won. */
const FLOOR_VIEW_LIMIT_MS = 300;

function stats(samples: number[]): { avg: number; p50: number; p99: number; max: number } {
  const s = samples.slice().sort((a, b) => a - b);
  const avg = s.reduce((a, b) => a + b, 0) / s.length;
  return { avg, p50: s[Math.floor(s.length * 0.5)], p99: s[Math.floor(s.length * 0.99)], max: s[s.length - 1] };
}

const fmt = (n: number) => n.toFixed(3);

/** Puts the player in the first combat room and surrounds it with immortal enemies of every archetype. */
const FOREST_KINDS = ['enemy.thornling', 'enemy.sporecaster', 'enemy.duskstalker', 'enemy.barkhide', 'enemy.shaman', 'enemy.gloomwing'];
/** Catacomb mechanics under load: lantern beams, toll ring waves, split-capable crawlers and echo thieves. */
const CATACOMB_KINDS = ['enemy.lamplighter', 'enemy.carillon', 'enemy.crawler', 'enemy.echo_thief', 'enemy.lamplighter', 'enemy.crawler_half'];
/** Citadel mechanics under load: rally auras (neighbour queries), guards, wall charges, latches and hounds. */
const CITADEL_KINDS = ['enemy.shieldbearer', 'enemy.gargoyle', 'enemy.standard_bearer', 'enemy.executioner', 'enemy.blood_hound', 'enemy.gargoyle'];

/** Ruins mechanics under load: element adoption, reflected prism traces, paper swarms (summons) and glyph traps. */
const RUINS_KINDS = ['enemy.wandering_glyph', 'enemy.prism_sentinel', 'enemy.bibliophage', 'enemy.scribe', 'enemy.wandering_glyph', 'enemy.prism_sentinel'];

/** Forest C8 under load: Lantern Stags mending wounded packs (ally scans), next to every other forest archetype. */
const FOREST_C8_KINDS = ['enemy.thornling', 'enemy.lantern_stag', 'enemy.barkhide', 'enemy.sporecaster', 'enemy.lantern_stag', 'enemy.duskstalker'];

/** Void mechanics under load: implode pulls, swallowing (the player casts Arcane and Light), weaver links (shared damage) and time bubbles. */
const VOID_KINDS = ['enemy.inverse_shard', 'enemy.light_devourer', 'enemy.unthreaded_weaver', 'enemy.broken_hourglass', 'enemy.inverse_shard', 'enemy.light_devourer'];

function stressWorld(enemyCount: number, kinds = FOREST_KINDS): World {
  const w = makeWorld(8919);
  const room = w.floor.rooms.find((r) => r.type === 'combat' && r.spawnPoints.length > 0)!;
  const p = w.player;
  p.x = room.cx; p.y = room.cy;
  for (let i = 0; i < enemyCount; i++) {
    const sp = room.spawnPoints[i % room.spawnPoints.length];
    const ang = (i / enemyCount) * Math.PI * 2;
    const a = w.spawnEnemy(kinds[i % kinds.length], sp.x + Math.cos(ang) * 0.6, sp.y + Math.sin(ang) * 0.6, { room: room.index });
    a.hp = a.maxHp = 1e9; // keep the load constant for the whole measurement
  }
  return w;
}

function runTicks(w: World, ticks: number, input: (t: number) => SimInput): number[] {
  const samples: number[] = new Array(ticks).fill(0);
  for (let t = 0; t < ticks; t++) {
    w.player.invuln = 10; // god mode: the measurement must not end in a game over
    w.player.hp = w.player.maxHp;
    const t0 = performance.now();
    w.update(DT, input(t));
    samples[t] = performance.now() - t0;
  }
  return samples;
}

describe('Simulation performance benchmark', () => {
  it('generates floors fast enough for an instant loading transition', () => {
    const times: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const t0 = performance.now();
      generateFloor(seed * 7919, forest);
      times.push(performance.now() - t0);
    }
    const s = stats(times);
    report.push(`generateFloor         avg ${fmt(s.avg)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  (40 seeds)`);
    expect(s.p99).toBeLessThan(250);
  });

  // Every world shapes its rooms and its ways and checks the floor again. The limit is measured here and not in the shape tests,
  // which share the processor with other files.
  for (const id of ['forgotten_forest', 'abyssal_catacombs', 'crimson_citadel', 'arcane_ruins', 'void_dimension']) {
    it(`shapes a floor of ${id} in time for the transition`, () => {
      const biome = BIOMES.find((b) => b.id === `biome.${id}`)!;
      const times: number[] = [];
      for (let seed = 1; seed <= 110; seed++) {
        const t0 = performance.now();
        generateFloor(seed * 7919, biome);
        if (seed > 10) times.push(performance.now() - t0);
      }
      const s = stats(times);
      report.push(`floor ${id.padEnd(18)} avg ${fmt(s.avg)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  (100 seeds)`);
      expect(s.p99).toBeLessThan(50);
    });
  }

  it('compiles a full Loom in well under a millisecond', () => {
    const rng = new Rng(99);
    const looms = Array.from({ length: 500 }, () => Array.from({ length: 10 }, () => SIGILS[Math.floor(rng.next() * SIGILS.length)]));
    for (const l of looms) compileLoom(l); // warm-up (JIT)
    const t0 = performance.now();
    let casts = 0;
    for (let rep = 0; rep < 4; rep++) for (const l of looms) casts += compileLoom(l).casts.length;
    const per = (performance.now() - t0) / (looms.length * 4);
    report.push(`compileLoom (10 slots) avg ${fmt(per * 1000)} µs  (2000 random looms, ${casts} casts)`);
    expect(per).toBeLessThan(0.5);
  });

  it('holds the 60 Hz sim budget with 60 enemies attacking and the player casting continuously', async () => {
    const w = stressWorld(60);
    // One mutable input object: the benchmark itself must not allocate per tick, or it pollutes the GC count.
    const inp: SimInput = { ...EMPTY_INPUT, castHeld: true };
    const input = (t: number): SimInput => {
      const ang = t * 0.05;
      inp.moveX = Math.cos(ang * 0.3) * 0.5; inp.moveY = Math.sin(ang * 0.3) * 0.5;
      inp.aimX = w.player.x + Math.cos(ang) * 6; inp.aimY = w.player.y + Math.sin(ang) * 6;
      inp.dashPressed = t % 90 === 0;
      return inp;
    };
    runTicks(w, 240, input); // warm-up: JIT, pools, room lock
    await flushGc();
    const gc0 = gcCount; const gcMs0 = gcMs;
    let peakProjectiles = 0;
    let peakEnemies = 0;
    const samples = runTicks(w, 1800, (t) => {
      peakProjectiles = Math.max(peakProjectiles, w.activeProjectiles);
      let n = 0;
      for (const a of w.actors) if (a.alive && a.team === TEAM_ENEMY) n++;
      peakEnemies = Math.max(peakEnemies, n);
      return input(t);
    });
    await flushGc();
    const s = stats(samples);
    report.push(`stress 60 enemies     avg ${fmt(s.avg)} ms  p50 ${fmt(s.p50)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  ` +
      `(1800 ticks, peak ${peakEnemies} enemies / ${peakProjectiles} projectiles, ${gcCount - gc0} GCs = ${fmt(gcMs - gcMs0)} ms)`);
    expect(peakEnemies).toBeGreaterThanOrEqual(60);
    expect(s.avg).toBeLessThan(4);
    expect(s.p99).toBeLessThan(10);
  });

  it('holds the budget with 60 catacomb enemies (beams, ring waves, thieves)', async () => {
    const w = stressWorld(60, CATACOMB_KINDS);
    const inp: SimInput = { ...EMPTY_INPUT, castHeld: true };
    const input = (t: number): SimInput => {
      const ang = t * 0.05;
      inp.moveX = Math.cos(ang * 0.3) * 0.5; inp.moveY = Math.sin(ang * 0.3) * 0.5;
      inp.aimX = w.player.x + Math.cos(ang) * 6; inp.aimY = w.player.y + Math.sin(ang) * 6;
      return inp;
    };
    runTicks(w, 240, input);
    await flushGc();
    const gc0 = gcCount; const gcMs0 = gcMs;
    let peakWaves = 0;
    const samples = runTicks(w, 1800, (t) => { peakWaves = Math.max(peakWaves, w.waves.length); return input(t); });
    await flushGc();
    const s = stats(samples);
    report.push(`stress catacombs 60  avg ${fmt(s.avg)} ms  p50 ${fmt(s.p50)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  ` +
      `(1800 ticks, peak ${peakWaves} ring waves, ${gcCount - gc0} GCs = ${fmt(gcMs - gcMs0)} ms)`);
    expect(peakWaves).toBeGreaterThan(0);
    expect(s.avg).toBeLessThan(4);
    expect(s.p99).toBeLessThan(10);
  });

  it('holds the budget with 60 citadel enemies (rally auras, guards, charges, latches)', async () => {
    const w = stressWorld(60, CITADEL_KINDS);
    const inp: SimInput = { ...EMPTY_INPUT, castHeld: true };
    const input = (t: number): SimInput => {
      const ang = t * 0.05;
      inp.moveX = Math.cos(ang * 0.3) * 0.5; inp.moveY = Math.sin(ang * 0.3) * 0.5;
      inp.aimX = w.player.x + Math.cos(ang) * 6; inp.aimY = w.player.y + Math.sin(ang) * 6;
      return inp;
    };
    runTicks(w, 240, input);
    await flushGc();
    const gc0 = gcCount; const gcMs0 = gcMs;
    let rallied = 0;
    const samples = runTicks(w, 1800, (t) => {
      if (t === 900) for (const a of w.actors) if (a.alive && a.rally > 0) rallied++;
      return input(t);
    });
    await flushGc();
    const s = stats(samples);
    report.push(`stress citadel 60    avg ${fmt(s.avg)} ms  p50 ${fmt(s.p50)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  ` +
      `(1800 ticks, ${rallied} rallied at mid-run, ${gcCount - gc0} GCs = ${fmt(gcMs - gcMs0)} ms)`);
    expect(rallied).toBeGreaterThan(0);
    expect(s.avg).toBeLessThan(4);
    expect(s.p99).toBeLessThan(10);
  });

  it('holds the budget with 60 ruins enemies (prism traces, paper swarms, glyph traps, adoption)', async () => {
    const w = stressWorld(60, RUINS_KINDS);
    const inp: SimInput = { ...EMPTY_INPUT, castHeld: true };
    const input = (t: number): SimInput => {
      const ang = t * 0.05;
      inp.moveX = Math.cos(ang * 0.3) * 0.5; inp.moveY = Math.sin(ang * 0.3) * 0.5;
      inp.aimX = w.player.x + Math.cos(ang) * 6; inp.aimY = w.player.y + Math.sin(ang) * 6;
      return inp;
    };
    runTicks(w, 240, input);
    await flushGc();
    const gc0 = gcCount; const gcMs0 = gcMs;
    let peakGlyphs = 0;
    let peakBirds = 0;
    const samples = runTicks(w, 1800, (t) => {
      peakGlyphs = Math.max(peakGlyphs, w.glyphs.length);
      if ((t & 63) === 0) {
        let birds = 0;
        for (const a of w.actors) if (a.alive && a.def?.id === 'enemy.paper_bird') birds++;
        peakBirds = Math.max(peakBirds, birds);
      }
      return input(t);
    });
    await flushGc();
    const s = stats(samples);
    report.push(`stress ruins 60      avg ${fmt(s.avg)} ms  p50 ${fmt(s.p50)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  ` +
      `(1800 ticks, peak ${peakGlyphs} glyphs, ${peakBirds} paper birds, ${gcCount - gc0} GCs = ${fmt(gcMs - gcMs0)} ms)`);
    expect(peakGlyphs).toBeGreaterThan(0);
    expect(s.avg).toBeLessThan(4);
    expect(s.p99).toBeLessThan(10);
  });

  it('holds the budget with 60 void enemies (implode pulls, swallowing, weaver links, time bubbles)', async () => {
    const w = stressWorld(60, VOID_KINDS);
    w.run.loom = ['sigil.element.arcane', 'sigil.spark_bolt', 'sigil.element.light', 'sigil.spark_bolt', null, null];
    w.run.recompile();
    const inp: SimInput = { ...EMPTY_INPUT, castHeld: true };
    const input = (t: number): SimInput => {
      const ang = t * 0.05;
      inp.moveX = Math.cos(ang * 0.3) * 0.5; inp.moveY = Math.sin(ang * 0.3) * 0.5;
      inp.aimX = w.player.x + Math.cos(ang) * 6; inp.aimY = w.player.y + Math.sin(ang) * 6;
      return inp;
    };
    let swallows = 0;
    let shares = 0;
    w.events.on('swallow', (e) => { if (!e.released) swallows++; });
    w.events.on('linkShare', () => { shares++; });
    runTicks(w, 240, input);
    await flushGc();
    const gc0 = gcCount; const gcMs0 = gcMs;
    let peakBubbles = 0;
    let peakLinked = 0;
    const samples = runTicks(w, 1800, (t) => {
      peakBubbles = Math.max(peakBubbles, w.bubbles.length);
      if ((t & 63) === 0) {
        let linked = 0;
        for (const a of w.actors) if (a.alive && a.rule?.linkOwner) linked++;
        peakLinked = Math.max(peakLinked, linked);
      }
      return input(t);
    });
    await flushGc();
    const s = stats(samples);
    report.push(`stress void 60       avg ${fmt(s.avg)} ms  p50 ${fmt(s.p50)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  ` +
      `(1800 ticks, peak ${peakBubbles} bubbles, ${peakLinked} linked, ${swallows} swallowed, ${shares} shared hits, ${gcCount - gc0} GCs = ${fmt(gcMs - gcMs0)} ms)`);
    expect(peakLinked).toBeGreaterThan(0);
    expect(swallows).toBeGreaterThan(0);
    expect(s.avg).toBeLessThan(4);
    expect(s.p99).toBeLessThan(10);
  });

  it('handles projectile saturation (1,500 live projectiles) inside the budget', () => {
    const w = stressWorld(10);
    const p = w.player;
    const room = w.floor.rooms.find((r) => r.type === 'combat' && r.spawnPoints.length > 0)!;
    const rng = new Rng(7);
    const fill = () => {
      while (w.activeProjectiles < 1500) {
        const ang = rng.next() * Math.PI * 2;
        const team = rng.next() < 0.5 ? TEAM_PLAYER : TEAM_ENEMY;
        w.spawnProjectile({ team, x: room.cx + (rng.next() - 0.5) * (room.w - 4), y: room.cy + (rng.next() - 0.5) * (room.h - 4),
          vx: Math.cos(ang) * 9, vy: Math.sin(ang) * 9, life: 1.5, radius: 0.2, bounces: 2,
          packet: { amount: 1, elements: [], potency: 1, critChance: 0, critMul: 2, sourceTeam: team, sourceX: p.x, sourceY: p.y, knockback: 0, lifesteal: 0, chillBonus: 0, root: false, flags: 0, weave: null } });
      }
    };
    fill();
    runTicks(w, 60, () => { fill(); return EMPTY_INPUT; });
    const samples: number[] = [];
    for (let t = 0; t < 600; t++) {
      fill(); // keep the count saturated; spawning cost is excluded from the timing
      p.invuln = 10; p.hp = p.maxHp;
      const t0 = performance.now();
      w.update(DT, { ...EMPTY_INPUT, aimX: p.x, aimY: p.y + 1 });
      samples.push(performance.now() - t0);
    }
    const s = stats(samples);
    report.push(`1500 projectiles      avg ${fmt(s.avg)} ms  p50 ${fmt(s.p50)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  (600 ticks)`);
    expect(s.avg).toBeLessThan(6);
  });

  it("keeps the Sovereign's reel cheap with 1,500 player projectiles inside its ring (phase 3, walls closing)", async () => {
    const heart = BIOMES.find((b) => b.id === 'biome.prison_heart')!;
    const w = new World(generateFloor(31, heart), new RunState(31, 'char.kaizz', [], [], 0, [{ biomeId: heart.id, kind: 'heart' }]));
    const p = w.player;
    const room = w.floor.rooms[w.floor.bossRoom];
    w.rooms.state[room.index].phase = 'cleared';
    p.x = room.cx + 0.5;
    p.y = room.cy + 3.5;
    const crown = w.spawnEnemy('enemy.sovereign', room.cx + 0.5, room.cy - 3.5, { room: room.index });
    const mantle = w.spawnEnemy('enemy.sovereign_mantle', room.cx + 2.5, room.cy + 2.5, { room: room.index });
    for (const a of [crown, mantle]) { a.ai!.state = 'chase'; a.ai!.timer = 0; a.phase = 3; }
    const h = w.heart;
    h.ownerId = crown.id;
    h.x = room.cx + 0.5;
    h.y = room.cy + 0.5;
    h.closeTimer = 1;
    const rng = new Rng(11);
    let absorbed = 0;
    w.events.on('reelAbsorb', () => absorbed++);
    const fill = () => {
      while (w.activeProjectiles < 1500) {
        const ang = rng.next() * Math.PI * 2;
        const r = 1.5 + rng.next() * 5;
        w.spawnProjectile({ team: TEAM_PLAYER, x: h.x + Math.cos(ang) * r, y: h.y + Math.sin(ang) * r,
          vx: Math.cos(ang + 1.6) * 9, vy: Math.sin(ang + 1.6) * 9, life: 1.5, radius: 0.2,
          packet: { amount: 1, elements: [], potency: 1, critChance: 0, critMul: 2, sourceTeam: TEAM_PLAYER, sourceX: p.x, sourceY: p.y, knockback: 0, lifesteal: 0, chillBonus: 0, root: false, flags: 0, weave: null } });
      }
    };
    fill();
    runTicks(w, 60, () => { fill(); return EMPTY_INPUT; });
    await flushGc();
    const gc0 = gcCount;
    const gcMs0 = gcMs;
    const samples: number[] = [];
    for (let t = 0; t < 900; t++) {
      fill();
      if (h.reel <= 0) startReel(w, 2.5);
      p.invuln = 10; p.hp = p.maxHp;
      crown.hp = crown.maxHp;
      const t0 = performance.now();
      w.update(DT, { ...EMPTY_INPUT, aimX: p.x, aimY: p.y + 1 });
      samples.push(performance.now() - t0);
    }
    await flushGc();
    const s = stats(samples);
    report.push(`reel 1500 (heart)     avg ${fmt(s.avg)} ms  p50 ${fmt(s.p50)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  ` +
      `(900 ticks, ${absorbed} absorbed, ${h.closes} rings closed, ${gcCount - gc0} GCs = ${fmt(gcMs - gcMs0)} ms incl. the bench's respawns)`);
    // Most bolts start inside the ring, so the reel must actually reel them in (not leave them circling).
    expect(absorbed).toBeGreaterThan(1500);
    expect(h.closes).toBeGreaterThan(0);
    expect(s.avg).toBeLessThan(6);
    expect(s.p99).toBeLessThan(12);
  });

  it('holds the budget with 60 forest enemies (Lantern Stags mending) and Thornveil uprooted with a full thorn trail', async () => {
    // Part 1: twenty stags among forty allies kept wounded (half health), the player casting into them.
    const w = stressWorld(60, FOREST_C8_KINDS);
    const wound = () => { for (const a of w.actors) if (a.alive && a.team === TEAM_ENEMY && a.def?.id !== 'enemy.lantern_stag') a.hp = a.maxHp * 0.5; };
    wound();
    const inp: SimInput = { ...EMPTY_INPUT, castHeld: true };
    const input = (t: number): SimInput => {
      const ang = t * 0.05;
      if (t % 120 === 0) wound();
      inp.moveX = Math.cos(ang * 0.3) * 0.5; inp.moveY = Math.sin(ang * 0.3) * 0.5;
      inp.aimX = w.player.x + Math.cos(ang) * 6; inp.aimY = w.player.y + Math.sin(ang) * 6;
      return inp;
    };
    let mends = 0;
    let healed = 0;
    w.events.on('mend', (e) => { if (e.state === 'heal') mends++; });
    w.events.on('enemyHealed', () => { healed++; });
    runTicks(w, 240, input);
    await flushGc();
    let gc0 = gcCount; let gcMs0 = gcMs;
    const samples = runTicks(w, 1800, input);
    await flushGc();
    const s = stats(samples);
    report.push(`stress forest 60     avg ${fmt(s.avg)} ms  p50 ${fmt(s.p50)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  ` +
      `(1800 ticks, ${mends} mends, ${healed} allies healed, ${gcCount - gc0} GCs = ${fmt(gcMs - gcMs0)} ms)`);
    expect(mends).toBeGreaterThan(0);
    expect(s.avg).toBeLessThan(4);
    expect(s.p99).toBeLessThan(10);

    // Part 2: Thornveil in phase 3 (uprooted) chasing a circling player, its trail at the 24-patch cap.
    const b = makeWorld(4242);
    const room = b.floor.rooms[b.floor.bossRoom];
    b.rooms.state[room.index].phase = 'cleared';
    b.player.x = room.cx + 3.5;
    b.player.y = room.cy + 3.5;
    const boss = b.spawnEnemy('enemy.warden', room.cx + 0.5, room.cy - 3.5, { room: room.index });
    boss.ai!.state = 'chase';
    boss.ai!.timer = 0;
    while (boss.phase < 3) {
      b.player.invuln = 1e9;
      applyDamage(b, boss, makePacket({ amount: 1e6, sourceTeam: TEAM_PLAYER, elements: [], flags: 0, critChance: 0, sourceX: boss.x, sourceY: boss.y }));
      for (let i = 0; i < Math.ceil(2.4 / DT); i++) b.update(DT, EMPTY_INPUT);
    }
    const binp: SimInput = { ...EMPTY_INPUT, castHeld: true };
    const binput = (t: number): SimInput => {
      const ang = t * 0.012;
      binp.moveX = -Math.sin(ang); binp.moveY = Math.cos(ang);
      binp.aimX = boss.x; binp.aimY = boss.y;
      boss.hp = Math.max(boss.hp, boss.maxHp * 0.3); // stays in phase 3
      return binp;
    };
    let patches = 0;
    let peak = 0;
    b.events.on('rootPatch', (e) => { if (e.raised) patches++; });
    runTicks(b, 240, binput);
    await flushGc();
    gc0 = gcCount; gcMs0 = gcMs;
    const bs = stats(runTicks(b, 1800, (t) => {
      if ((t & 31) === 0) { let n = 0; for (const r of b.rootPatches) if (r.life > 0) n++; peak = Math.max(peak, n); }
      return binput(t);
    }));
    await flushGc();
    report.push(`thornveil phase 3    avg ${fmt(bs.avg)} ms  p50 ${fmt(bs.p50)} ms  p99 ${fmt(bs.p99)} ms  max ${fmt(bs.max)} ms  ` +
      `(1800 ticks, ${patches} patches, peak ${peak} live, ${gcCount - gc0} GCs = ${fmt(gcMs - gcMs0)} ms)`);
    expect(boss.alive).toBe(true);
    expect(boss.phase).toBe(3);
    expect(patches).toBeGreaterThan(10); // the stride makes it walk between attacks (2 patches in 30 s without it)
    expect(bs.avg).toBeLessThan(4);
    expect(bs.p99).toBeLessThan(10);
  });

  it('keeps Your Echo cheap in its last phase (both Looms, dashes, mirrored dashes) against a multishot Loom', async () => {
    const voidBiome = BIOMES.find((b) => b.id === 'biome.void_dimension')!;
    const run = new RunState(77, 'char.kaizz', [], [], 0, [{ biomeId: voidBiome.id, kind: 'floor' }]);
    run.riftOpen = true;
    run.previousLoom = ['sigil.element.ice', 'sigil.multishot', 'sigil.spark_bolt', 'sigil.glyph_mine'];
    run.loom = ['sigil.twin_cast', 'sigil.multishot', 'sigil.element.fire', 'sigil.spark_bolt', 'sigil.element.lightning', 'sigil.orbit_shards'];
    run.recompile();
    const w = new World(generateFloor(77, voidBiome, 'floor', { rift: true }), run);
    const room = w.floor.rooms.find((r) => r.type === 'secret')!;
    w.rooms.state[room.index].phase = 'cleared';
    const p = w.player;
    p.x = room.cx + 0.5;
    p.y = room.cy + 4.5;
    const echo = w.spawnEnemy('enemy.echo', room.cx + 0.5, room.cy - 2.5, { room: room.index });
    echo.ai!.state = 'chase';
    echo.ai!.timer = 0;
    echo.phase = 3;
    const counts = { cast: 0, dash: 0, mirror: 0 };
    w.events.on('echo', (e) => { if (e.kind === 'cast' || e.kind === 'dash' || e.kind === 'mirror') counts[e.kind]++; });
    const inp: SimInput = { ...EMPTY_INPUT, castHeld: true };
    const input = (t: number): SimInput => {
      const ang = t * 0.02;
      inp.moveX = Math.cos(ang); inp.moveY = Math.sin(ang);
      inp.aimX = echo.x; inp.aimY = echo.y;
      inp.dashPressed = t % 90 === 0; // a dash every 1.5 s, for the phase-3 mirror
      echo.hp = echo.maxHp; // immortal: stays in phase 3 for the whole measurement
      return inp;
    };
    runTicks(w, 240, input);
    await flushGc();
    const gc0 = gcCount; const gcMs0 = gcMs;
    const samples = runTicks(w, 1800, input);
    await flushGc();
    const s = stats(samples);
    report.push(`echo phase 3          avg ${fmt(s.avg)} ms  p50 ${fmt(s.p50)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  ` +
      `(2040 ticks, ${counts.cast} copies, ${counts.dash} dashes, ${counts.mirror} mirrored, ${gcCount - gc0} GCs = ${fmt(gcMs - gcMs0)} ms)`);
    expect(echo.alive).toBe(true);
    expect(counts.dash).toBeGreaterThan(0);
    expect(counts.mirror).toBeGreaterThan(0);
    expect(s.avg).toBeLessThan(4);
    expect(s.p99).toBeLessThan(10);
  });

  it('builds the view of a new floor quickly in every world (KZS-087, docs/quality-audit/TECNICA.md)', () => {
    // The floor's own geometry, on the processor alone, at the default quality; the first floor of a world also carves its pieces.
    for (const b of BIOMES) {
      if (b.id.endsWith('hearth')) continue;
      const samples: number[] = [];
      for (let i = 0; i < 6; i++) {
        const w = worldForRun(makeExpeditionRun(defaultProfile(), 'char.kaizz', 100 + i * 77, b.id));
        const t0 = performance.now();
        const view = new LevelView(w.floor, w.biome, 'medium');
        samples.push(performance.now() - t0);
        view.dispose();
      }
      const [first, ...later] = samples;
      const s = stats(later);
      report.push(`floor view ${b.id.slice(6).padEnd(18)} first ${fmt(first)} ms  then p50 ${fmt(s.p50)} ms  max ${fmt(s.max)} ms`);
      // Before the shelf of pieces and the tile bake: about 520 ms in every world but the Heart.
      expect(s.p50, b.id).toBeLessThan(FLOOR_VIEW_LIMIT_MS);
    }
  }, 60_000);

  it('keeps the per-frame level chunk cull cheap and allocation-free while the camera walks the floor (W3a)', async () => {
    // Presentation, measured on the CPU only: the culler's frustum tests and repacks (render/chunkCuller.ts).
    const f = generateFloor(8919, forest);
    const view = new LevelView(f, forest);
    const iso = new IsoCamera();
    iso.resize(1920, 1080);
    const rooms = f.rooms;
    // 0.1 tile per frame (6 tiles/s, about the player's run speed) from room to room, back and forth.
    let leg = 0;
    let along = 0;
    const step = (): void => {
      const a = rooms[leg % rooms.length];
      const b = rooms[(leg + 1) % rooms.length];
      const len = Math.max(1, Math.hypot(b.cx - a.cx, b.cy - a.cy));
      along += 0.1;
      if (along >= len) { along = 0; leg++; }
      const k = along / len;
      iso.snap(a.cx + (b.cx - a.cx) * k, a.cy + (b.cy - a.cy) * k);
      view.cull(iso.camera);
    };
    for (let i = 0; i < 600; i++) step(); // warm-up: JIT and the first full packs
    await flushGc();
    const gc0 = gcCount; const gcMs0 = gcMs;
    const samples = new Array<number>(6000).fill(0); // preallocated: the bench must not allocate per frame either
    for (let i = 0; i < 6000; i++) {
      const t0 = performance.now();
      step();
      samples[i] = performance.now() - t0;
    }
    await flushGc();
    const s = stats(samples);
    const cs = view.cullStats();
    report.push(`level chunk cull      avg ${fmt(s.avg)} ms  p50 ${fmt(s.p50)} ms  p99 ${fmt(s.p99)} ms  max ${fmt(s.max)} ms  ` +
      `(6000 frames walking ${rooms.length} rooms, ${cs.meshes} meshes / ${cs.chunks} chunks, ${gcCount - gc0} GCs = ${fmt(gcMs - gcMs0)} ms)`);
    view.dispose();
    expect(s.avg).toBeLessThan(0.3);
    expect(s.p99).toBeLessThan(1);
  });
});
