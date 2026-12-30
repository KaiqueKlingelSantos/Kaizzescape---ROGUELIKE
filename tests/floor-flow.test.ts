import { describe, expect, it } from 'vitest';
import { RunTracker } from '../src/app/runTracker';
import { FLOORS, ECONOMY } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { CHARACTERS } from '../src/data/characters';
import { CONTENT_PT } from '../src/data/contentText';
import { ENEMIES } from '../src/data/enemies';
import { activeRunPlan, floorSeed, RUN_PLAN, type FloorPlan } from '../src/data/runPlan';
import { Autopilot } from '../src/dev/autopilot';
import { runEchoes } from '../src/meta/progression';
import { nextFloorWorld, worldForRun } from '../src/sim/floorFlow';
import { RunState } from '../src/sim/run';
import { EMPTY_INPUT, type World } from '../src/sim/world';
import { applyDamage, applyStatus, makePacket } from '../src/combat/damage';
import { DT, record } from './helpers';

const FOREST: FloorPlan = { biomeId: 'biome.forgotten_forest', kind: 'floor' };

/** Plays until the floor ends (exit portal, victory or death). */
function playFloor(world: World, seconds: number): void {
  const bot = new Autopilot(world, { godMode: true });
  for (let t = 0; t < seconds * 60 && !world.victory && !world.gameOver && !world.floorComplete; t++) world.update(DT, bot.next(DT));
}

describe('Run plan', () => {
  it('lists the canvas order: five biomes, then the Prison Heart', () => {
    expect(RUN_PLAN.map((f) => f.biomeId)).toEqual([
      'biome.forgotten_forest', 'biome.abyssal_catacombs', 'biome.crimson_citadel', 'biome.arcane_ruins', 'biome.void_dimension', 'biome.prison_heart',
    ]);
    expect(RUN_PLAN[RUN_PLAN.length - 1].kind).toBe('heart');
    for (const f of RUN_PLAN) expect(BIOMES.some((b) => b.id === f.biomeId), f.biomeId).toBe(true);
  });

  it('a run visits only implemented biomes, in plan order', () => {
    const active = activeRunPlan();
    expect(active.length).toBeGreaterThan(0);
    for (const f of active) expect(BIOMES.find((b) => b.id === f.biomeId)!.implemented).toBe(true);
    const order = active.map((f) => RUN_PLAN.indexOf(RUN_PLAN.find((p) => p.biomeId === f.biomeId)!));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('floor 0 keeps the run seed; later floors get distinct deterministic seeds', () => {
    expect(floorSeed(8919, 0)).toBe(8919);
    const seeds = [0, 1, 2, 3, 4, 5].map((i) => floorSeed(8919, i));
    expect(new Set(seeds).size).toBe(6);
    expect(floorSeed(8919, 3)).toBe(seeds[3]);
    expect(floorSeed(8920, 1)).not.toBe(seeds[1]);
  });
});

describe('Multi-floor run (two Forest floors as a test plan)', () => {
  it('the first exit portal continues the run; the last one wins it', () => {
    const run = new RunState(16838, 'char.kaizz', [], [], 0, [FOREST, FOREST]);
    const w1 = worldForRun(run);
    const ev1 = record(w1, ['floorComplete', 'victory']);
    playFloor(w1, 600);
    expect(w1.floorComplete).toBe(true);
    expect(w1.victory).toBe(false);
    expect(ev1.floorComplete).toEqual([{ floor: 0 }]);
    expect(ev1.victory).toHaveLength(0);
    expect(run.bossesDefeated).toEqual(['enemy.warden']);

    const hpBefore = 40;
    w1.player.hp = hpBefore;
    const w2 = nextFloorWorld(w1)!;
    expect(w2).not.toBeNull();
    expect(w2.run).toBe(run);
    expect(run.floorIndex).toBe(1);
    expect(run.floorsCleared).toBe(1);
    expect(w2.floor.seed).toBe(floorSeed(16838, 1));
    const max = w2.player.maxHp;
    expect(w2.player.hp).toBeCloseTo(hpBefore + (max - hpBefore) * FLOORS.healOnArrive, 6);

    const ev2 = record(w2, ['floorComplete', 'victory']);
    playFloor(w2, 600);
    expect(w2.victory).toBe(true);
    expect(ev2.victory).toHaveLength(1);
    expect(ev2.floorComplete).toHaveLength(0);
    expect(nextFloorWorld(w2)).toBeNull();
    expect(run.bossesDefeated).toEqual(['enemy.warden', 'enemy.warden']);
    expect(run.firstBossTime).toBeGreaterThan(0);
    expect(run.firstBossTime).toBeLessThan(run.time);
  });

  it('enemies and bosses scale with the floor, bosses more gently in health', () => {
    const run = new RunState(4242, 'char.kaizz', [], [], 0, [{ ...FOREST, tier: 0 }, { ...FOREST, tier: 1 }]);
    const w1 = worldForRun(run);
    const p1 = w1.player;
    const thorn1 = w1.spawnEnemy('enemy.thornling', p1.x + 3, p1.y, { room: w1.floor.startRoom });
    const boss1 = w1.spawnEnemy('enemy.warden', p1.x + 6, p1.y, { room: w1.floor.startRoom });
    run.advanceFloor(p1.hp);
    const w2 = worldForRun(run);
    const p2 = w2.player;
    const thorn2 = w2.spawnEnemy('enemy.thornling', p2.x + 3, p2.y, { room: w2.floor.startRoom });
    const boss2 = w2.spawnEnemy('enemy.warden', p2.x + 6, p2.y, { room: w2.floor.startRoom });
    expect(thorn2.maxHp / thorn1.maxHp).toBeCloseTo(1 + FLOORS.hpPerFloor, 6);
    expect(thorn2.damageMul / thorn1.damageMul).toBeCloseTo(1 + FLOORS.damagePerFloor, 6);
    expect(boss2.maxHp / boss1.maxHp).toBeCloseTo(1 + FLOORS.bossHpPerFloor, 6);
    expect(boss2.damageMul / boss1.damageMul).toBeCloseTo(1 + FLOORS.damagePerFloor, 6);
  });

  it('Echoes pay for every boss and every floor', () => {
    const run = new RunState(5, 'char.kaizz', [], [], 0, [FOREST, FOREST]);
    const base = runEchoes(run);
    run.noteBossDefeated('enemy.warden');
    run.advanceFloor(50);
    expect(runEchoes(run) - base).toBe(ECONOMY.echoesForBoss + FLOORS.echoesPerFloor);
    expect(run.advanceFloor(50)).toBe(false);
    expect(run.floorsCleared).toBe(1);
  });

  it('the run tracker keeps its counters when attached to the next floor', () => {
    const run = new RunState(5, 'char.kaizz', [], [], 0, [FOREST, FOREST]);
    const w1 = worldForRun(run);
    const tracker = new RunTracker(w1);
    w1.events.emit('secretRevealed', { room: 1 } as never);
    tracker.noteShrineAccepted();
    run.advanceFloor(w1.player.hp);
    const w2 = worldForRun(run);
    tracker.attach(w2);
    w1.events.emit('secretRevealed', { room: 1 } as never); // detached: ignored
    w2.events.emit('secretRevealed', { room: 2 } as never);
    const facts = tracker.facts(false);
    expect(facts.secretsFound).toBe(2);
    expect(facts.shrinesAccepted).toBe(1);
    expect(facts.run).toBe(run);
    tracker.dispose();
  });
});

describe('PT-BR content text', () => {
  it('every biome, hero and enemy has a PT-BR name; heroes also have a title and lore', () => {
    for (const b of BIOMES) expect(CONTENT_PT[b.id]?.name, b.id).toBeTruthy();
    for (const e of ENEMIES) expect(CONTENT_PT[e.id]?.name, e.id).toBeTruthy();
    for (const c of CHARACTERS) {
      expect(CONTENT_PT[c.id]?.name, c.id).toBeTruthy();
      expect(CONTENT_PT[c.id]?.title, c.id).toBeTruthy();
      expect(CONTENT_PT[c.id]?.description, c.id).toBeTruthy();
    }
  });
});

describe('Once the floor is over', () => {
  it('nothing can hurt the player between the exit portal and the next floor', () => {
    const run = new RunState(5, 'char.kaizz', [], [], 0, [FOREST, FOREST]);
    const w = worldForRun(run);
    w.player.hp = 3;
    applyStatus(w, w.player, 'fire', makePacket({ amount: 60, sourceTeam: 1, elements: ['fire'] }), 60);
    w.floorComplete = true;
    for (let i = 0; i < 90; i++) w.update(DT, EMPTY_INPUT);
    expect(w.gameOver).toBe(false);
    expect(w.player.hp).toBe(3);
  });

  it('nor after the final victory', () => {
    const w = worldForRun(new RunState(5, 'char.kaizz', [], [], 0, [FOREST]));
    w.victory = true;
    applyDamage(w, w.player, makePacket({ amount: 9999, sourceTeam: 1 }));
    expect(w.player.alive).toBe(true);
  });

  it('a run lost before the portal never goes on to the next floor', () => {
    const w = worldForRun(new RunState(5, 'char.kaizz', [], [], 0, [FOREST, FOREST]));
    w.killActor(w.player);
    w.floorComplete = true;
    expect(nextFloorWorld(w)).toBeNull();
  });
});
