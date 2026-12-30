import { describe, expect, it } from 'vitest';
import { RunTracker } from '../src/app/runTracker';
import { Autopilot } from '../src/dev/autopilot';
import { makeExpeditionRun, makeTraversalRun, settleRun } from '../src/meta/runSetup';
import { CHARACTERS } from '../src/data/characters';
import { HEARTH_UPGRADES, SEAMS } from '../src/data/hearth';
import { RELICS } from '../src/data/relics';
import { SIGILS } from '../src/data/sigils';
import { ACHIEVEMENTS, buyNode, CONSTELLATION } from '../src/meta/progression';
import { Playtest } from '../src/playtest/playtest';
import { progressOf } from '../src/playtest/progress';
import { defaultProfile, type Profile } from '../src/save/save';
import { nextFloorWorld, worldForRun } from '../src/sim/floorFlow';
import type { RunState } from '../src/sim/run';
import type { World } from '../src/sim/world';
import { applyDamage, makePacket } from '../src/combat/damage';
import { DMG_DOT, TEAM_ENEMY, type DamagePacket } from '../src/sim/types';
import { DT, readyEnemy, step } from './helpers';
import { FakeKv } from './playtest-fixture.test';

/**
 * The collection against the real simulation. The autopilot stands in for the app's input so the events are the real
 * ones; it says nothing about how people play (the sessions here live in memory and are thrown away).
 */
const FOREST = 'biome.forgotten_forest';

function setup(profile: Profile = defaultProfile('pt')) {
  let ms = 0;
  let n = 0;
  const p = new Playtest({
    store: new FakeKv(), now: () => ms, iso: () => new Date(Date.UTC(2026, 0, 1) + ms).toISOString(), id: () => `id-${++n}`, gameVersion: '0.1.0', automated: false,
    device: () => ({ platform: 'desktop', width: 1920, height: 1080, pixelRatio: 1 }),
  });
  p.grant(profile);
  /** Plays a run to its end like `App` does, one timer tick per simulated second. */
  const play = (run: RunState, godMode: boolean, seconds = 1200): { world: World; tracker: RunTracker } => {
    let world = worldForRun(run);
    const tracker = new RunTracker(world);
    p.runStart(world, profile);
    p.phase('play');
    let bot = new Autopilot(world, { godMode });
    for (let t = 1; t <= seconds * 60 && !world.gameOver && !world.victory; t++) {
      world.update(DT, bot.next(DT));
      tracker.update();
      if (t % 60 === 0) { ms += 1000; p.input('pad'); p.tick(); }
      if (world.floorComplete) {
        world = nextFloorWorld(world)!;
        tracker.attach(world);
        p.floor(world);
        bot = new Autopilot(world, { godMode });
      }
    }
    return { world, tracker };
  };
  const last = () => p.sessions().at(-1)!.runs.at(-1)!;
  return { p, profile, play, last, advance: (s: number) => { ms += s * 1000; } };
}

describe('Playtest collection on the real simulation', () => {
  it('a won expedition: rooms, boss, kills, offers and time agree with the run', () => {
    const { p, profile, play, last } = setup();
    const run = makeExpeditionRun(profile, 'char.kaizz', 4242, FOREST);
    const { world, tracker } = play(run, true);
    expect(world.victory).toBe(true);
    const facts = tracker.facts(true);
    p.runEnd(facts, 'played');
    settleRun(profile, facts);
    p.progress(profile);
    const r = last();
    expect(r).toMatchObject({ hero: 'char.kaizz', biome: FOREST, traversal: false, number: 1, attempt: 1, result: 'victory', reason: null, floorsReached: 1, floorsTotal: 1, kills: run.kills, defeat: null });
    expect(r.context).toMatchObject({ biomesOpen: 1, heroes: 1, clearedBefore: false });
    expect(r.rooms.filter((x) => x.cleared)).toHaveLength(run.roomsCleared);
    expect(new Set(r.rooms.map((x) => x.index)).size).toBe(r.rooms.length);
    expect(r.rooms.reduce((s, x) => s + x.seconds, 0)).toBeCloseTo(r.activeSeconds, 5);
    expect(r.bosses).toEqual([expect.objectContaining({ id: 'enemy.warden', outcome: 'won', biome: FOREST })]);
    expect(r.loom).toEqual(run.loom.filter(Boolean));
    expect(r.offers.length).toBeGreaterThan(0);
    for (const o of r.offers) if (o.taken) expect(o.offered).toContain(o.taken);
    expect(r.offers.some((o) => o.taken)).toBe(true);
    const progress = p.sessions().at(-1)!.progress!;
    expect(progress.milestones.firstVictory).toBeCloseTo(r.activeSeconds, 0);
    expect(progress.milestones.firstTraversal).toBeNull();
    expect(progress.biomes).toEqual({ owned: 1, total: 6 });
    expect(progress.bosses.owned).toBe(1);
  }, 60_000);

  it('a lost expedition names the place, and the damage adds up to the health lost', () => {
    const { p, profile, last } = setup();
    let hurt = 0;
    const run = makeExpeditionRun(profile, 'char.kaizz', 11, 'biome.void_dimension');
    const world = worldForRun(run);
    world.events.on('playerHurt', (e) => { hurt += e.amount; });
    p.runStart(world, profile);
    p.phase('play');
    const tracker = new RunTracker(world);
    // The bot's hero is kept frail, so a real blow ends the run whatever the balance of the day.
    // It never sees a blow coming either: without one there is no lost run to look at.
    const bot = new Autopilot(world, { slips: 1 });
    for (let t = 0; t < 1200 * 60 && !world.gameOver && !world.victory; t++) {
      world.player.hp = Math.min(world.player.hp, 8);
      world.update(DT, bot.next(DT));
    }
    expect(world.gameOver).toBe(true);
    p.runEnd(tracker.facts(false), 'played');
    const r = last();
    expect(r.result).toBe('defeat');
    expect(r.defeat).toMatchObject({ biome: 'biome.void_dimension', floor: 1 });
    expect(r.defeat!.roomType).toBe(world.floor.rooms[world.rooms.current].type);
    expect(r.damage.reduce((s, d) => s + d.amount, 0)).toBeCloseTo(hurt, 0);
  }, 60_000);

  it('the Traversal is one run over several floors', () => {
    const { p, profile, play, last } = setup();
    const plan = [{ biomeId: FOREST, kind: 'floor' as const }, { biomeId: 'biome.abyssal_catacombs', kind: 'floor' as const }];
    const { tracker } = play(makeTraversalRun(profile, 'char.brann', 8919, plan), true);
    p.runEnd(tracker.facts(true), 'played');
    const r = last();
    expect(r).toMatchObject({ traversal: true, biome: null, result: 'victory', floorsReached: 2, floorsTotal: 2 });
    expect([...new Set(r.rooms.map((x) => x.floor))]).toEqual([1, 2]);
    expect([...new Set(r.rooms.map((x) => x.biome))]).toEqual(plan.map((f) => f.biomeId));
    expect(r.bosses.map((b) => [b.id, b.outcome])).toEqual([['enemy.warden', 'won'], ['enemy.morvane', 'won']]);
  }, 60_000);

  it('tells who hurt the player when the simulation allows it, and admits when it does not', () => {
    const { p, profile, last } = setup();
    const world = worldForRun(makeExpeditionRun(profile, 'char.kaizz', 11, FOREST));
    p.runStart(world, profile);
    step(world, 5);
    const hero = world.player;
    hero.maxHp = hero.hp = 10_000;
    const hit = (over: Partial<DamagePacket>) => { hero.invuln = 0; applyDamage(world, hero, makePacket({ ...over, amount: 10, sourceTeam: TEAM_ENEMY })); };
    const thorn = readyEnemy(world, 'enemy.thornling', 4);
    hit({ sourceX: thorn.x, sourceY: thorn.y });
    hit({ sourceX: hero.x + 0.4, sourceY: hero.y }); // a projectile, only thornlings alive
    readyEnemy(world, 'enemy.sporecaster', 6);
    hit({ sourceX: hero.x + 0.4, sourceY: hero.y }); // the same, with two kinds alive
    hit({ flags: DMG_DOT, elements: ['fire'] });
    hit({ flags: DMG_DOT, elements: ['nature'], sourceX: hero.x, sourceY: hero.y });
    const shrine = { id: 999, kind: 'shrine' as const, x: hero.x, y: hero.y, room: 0, used: false, price: 0, itemId: null, choices: [], paid: false };
    world.interactables.push(shrine);
    world.rooms.acceptShrine(999);
    world.rooms.interact(shrine); // it answers for a moment first; a second press asks at once
    p.close();
    expect(last().damage.map((d) => [d.kind, d.id, d.certainty])).toEqual([
      ['enemy', 'enemy.thornling', 'certain'], ['ranged', 'enemy.thornling', 'inferred'], ['ranged', null, 'unknown'],
      ['status', null, 'certain'], ['hazard', FOREST, 'certain'], ['offering', null, 'certain'],
    ]);
    expect(last().offers.at(-1)).toMatchObject({ kind: 'relic', taken: null });
  });

  it('closing the page mid-run records what had been done so far', () => {
    const { p, profile, last } = setup();
    const run = makeExpeditionRun(profile, 'char.kaizz', 5, FOREST);
    const world = worldForRun(run);
    p.runStart(world, profile);
    step(world, 5);
    run.kills = 12;
    p.close();
    expect(last()).toMatchObject({ result: 'abandoned', reason: 'closed', kills: 12 });
  });

  it('purchases in the Hearth are found by comparing the profile', () => {
    const profile = defaultProfile();
    profile.echoes = 500;
    const { p, advance } = setup(profile);
    p.phase('hearth'); p.input('kbm'); advance(20);
    buyNode(profile, 'node.kindled');
    p.progress(profile);
    p.progress(profile);
    expect(p.sessions()).toHaveLength(1);
    p.close();
    expect(p.sessions()[0].unlocks).toEqual([{ id: 'node.kindled', level: 1, at: 20 }]);
  });

  it('a listener that throws never reaches the simulation', () => {
    const { p, profile } = setup();
    const world = worldForRun(makeExpeditionRun(profile, 'char.kaizz', 5, FOREST));
    p.runStart(world, profile);
    Object.defineProperty(world, 'props', { get: () => { throw new Error('boom'); } });
    expect(() => world.events.emit('hit', { x: 0, y: 0, amount: 1, crit: false, element: null, element2: null, resist: 1, srcX: 1, srcY: 1, targetId: 1, toPlayer: true, dot: false })).not.toThrow();
    expect(p.recording).toBe(false);
    expect(p.problem).toBe('error');
  });

  it('a fresh profile is near zero, and owning every entry of the catalogs is exactly 100 %', () => {
    const fresh = progressOf(defaultProfile());
    expect(fresh.heroes).toEqual({ owned: 1, total: 6 });
    expect(fresh.share).toBeLessThan(0.02);
    const all = defaultProfile();
    all.unlockedCharacters = CHARACTERS.map((c) => c.id);
    all.constellation = CONSTELLATION.map((c) => c.id);
    all.achievements = ACHIEVEMENTS.map((a) => a.id);
    all.discoveredSigils = SIGILS.map((x) => x.id);
    all.discoveredRelics = RELICS.map((x) => x.id);
    all.biomesCleared = SEAMS.map((x) => x.biomeId);
    all.hearth = Object.fromEntries(HEARTH_UPGRADES.map((u) => [u.id, u.costs.length]));
    expect(progressOf(all).share).toBe(1);
    all.discoveredRelics.pop();
    expect(progressOf(all).share).toBeLessThan(1);
  });

  it('reporting input every frame costs microseconds at most', () => {
    const { p, profile } = setup();
    const world = worldForRun(makeExpeditionRun(profile, 'char.kaizz', 5, FOREST));
    p.runStart(world, profile);
    const t0 = performance.now();
    for (let i = 0; i < 1_000_000; i++) p.input('kbm');
    const perCall = (performance.now() - t0) / 1_000_000;
    // Milliseconds per call, one call per frame: a loose ceiling, the measured value is in QA_REPORT.md.
    expect(perCall).toBeLessThan(0.005);
  });
});
