import { describe, expect, it } from 'vitest';
import { CHECKPOINT_SECONDS, IDLE_SECONDS, Recorder, RECORDER_METHODS, runResult, type RecorderInit } from '../src/playtest/recorder';
import { newLedger } from '../src/playtest/store';
import { sessionSeconds, type RunContext } from '../src/playtest/schema';

const CONTEXT: RunContext = { heroes: 1, biomesOpen: 1, constellation: 0, hearthLevels: 0, clearedBefore: false };
const FOREST = 'biome.forgotten_forest';
const END = { floorsReached: 1, simSeconds: 1, kills: 3, elites: 0, relics: [], sigils: [], loom: [], fusions: [], paths: [], secrets: 0, flawlessRooms: 0 };

function setup(over: Partial<RecorderInit> = {}) {
  let ms = 0;
  let id = 0;
  let saves = 0;
  const rec = new Recorder(
    { now: () => ms, iso: () => new Date(Date.UTC(2026, 0, 1) + ms).toISOString(), id: () => `id-${++id}` },
    { ledger: newLedger('p1', true), group: 'A', build: 'human', gameVersion: '0.1.0', device: { platform: 'desktop', width: 1, height: 1, pixelRatio: 1 }, settings: { quality: 'medium', locale: 'pt', uiScale: 1 }, ...over },
    () => { saves++; },
  );
  /** Advances the clock with one tick per second, like the page's timer. */
  const wait = (s: number) => { for (let i = 0; i < s; i++) { ms += 1000; rec.tick(); } };
  const start = () => rec.runStart({ hero: 'char.kaizz', biome: FOREST, floorsTotal: 1, context: CONTEXT });
  return { rec, wait, start, skip: (s: number) => { ms += s * 1000; }, saves: () => saves, time: rec.session.time };
}

describe('Playtest recorder: time', () => {
  it('gives every second to exactly one bucket', () => {
    const { rec, wait, time } = setup();
    rec.phase('menu'); wait(10);
    rec.phase('loading'); wait(5);
    rec.phase('hearth'); rec.input('kbm'); wait(20);
    rec.phase('play'); rec.input('kbm'); wait(30);
    rec.phase('paused'); rec.input('kbm'); wait(7);
    expect(time).toMatchObject({ menu: 10, loading: 5, hearth: 20, play: 30, paused: 7, idle: 0, hidden: 0 });
    expect(sessionSeconds(time)).toBe(72);
  });

  it('idle starts after 60 s without input and takes back the time since the last input', () => {
    const { rec, wait, start, time } = setup();
    rec.phase('play'); start();
    wait(30); rec.input('kbm');
    wait(IDLE_SECONDS - 1);
    expect(time.idle).toBe(0);
    expect(time.play).toBe(89);
    wait(1);
    expect(time.play).toBe(30);
    expect(time.idle).toBe(60);
    wait(40);
    expect(time.idle).toBe(100);
    expect(rec.session.runs[0].activeSeconds).toBe(30);
    rec.input('kbm'); wait(5);
    expect(time.play).toBe(35);
    expect(rec.session.runs[0].activeSeconds).toBe(35);
  });

  it('takes idle time back from every phase it crossed, and from a run that ended meanwhile', () => {
    const { rec, wait, start, time } = setup();
    rec.phase('play'); start(); wait(10); rec.input('kbm');
    wait(40); // away from the keyboard: the hero dies alone
    rec.runEnd({ ...END, victory: false, gameOver: true, how: 'played' });
    rec.phase('menu'); wait(20);
    expect(time).toMatchObject({ play: 10, menu: 0, idle: 60 });
    expect(rec.session.runs[0]).toMatchObject({ result: 'defeat', activeSeconds: 10, wallSeconds: 50 });
  });

  it('a hidden page counts as hidden, and coming back is a sign of life', () => {
    const { rec, wait, time } = setup();
    rec.phase('play'); rec.input('kbm'); wait(50);
    rec.visible(false); wait(300);
    rec.visible(true); wait(50);
    expect(time).toMatchObject({ play: 100, hidden: 300, idle: 0 });
  });

  it('loading never turns into idle time', () => {
    const { rec, wait, time } = setup();
    rec.phase('loading'); wait(90);
    expect(time).toMatchObject({ loading: 90, idle: 0 });
  });

  it('a long gap without ticks (a sleeping computer) is idle, not play', () => {
    const { rec, wait, skip, time } = setup();
    rec.phase('play'); rec.input('kbm'); wait(5);
    skip(8 * 3600); rec.tick();
    expect(time.play).toBe(0);
    expect(time.idle).toBe(8 * 3600 + 5);
  });

  it('writes on a period, not on every tick, and ignores ticks closer than a second', () => {
    const { rec, wait, saves, skip } = setup();
    const before = saves();
    wait(CHECKPOINT_SECONDS * 3);
    expect(saves() - before).toBe(3);
    const revision = rec.session.revision;
    for (let i = 0; i < 100; i++) { skip(0.01); rec.tick(); }
    expect(rec.session.revision - revision).toBeLessThanOrEqual(1);
  });
});

describe('Playtest recorder: runs', () => {
  it('tells victory, defeat and the ways of leaving apart', () => {
    expect(runResult(true, false, 'played')).toEqual({ result: 'victory', reason: null });
    expect(runResult(false, true, 'played')).toEqual({ result: 'defeat', reason: null });
    // The portal was taken, or the hero had already fallen: closing the page afterwards changes nothing.
    expect(runResult(true, false, 'closed')).toEqual({ result: 'victory', reason: null });
    expect(runResult(false, true, 'closed')).toEqual({ result: 'defeat', reason: null });
    expect(runResult(false, false, 'menu')).toEqual({ result: 'abandoned', reason: 'menu' });
    expect(runResult(false, false, 'closed')).toEqual({ result: 'abandoned', reason: 'closed' });
  });

  it('counts attempts per biome and runs overall across sessions', () => {
    const ledger = newLedger('p1', true);
    for (let k = 1; k <= 2; k++) {
      const { rec, start } = setup({ ledger });
      start(); rec.runEnd({ ...END, victory: false, gameOver: true, how: 'played' });
      rec.runStart({ hero: 'char.kaizz', biome: null, floorsTotal: 6, context: CONTEXT });
      rec.runEnd({ ...END, victory: false, gameOver: false, how: 'menu' });
      expect(rec.session.runs.map((r) => [r.number, r.attempt, r.traversal])).toEqual([[k * 2 - 1, k, false], [k * 2, k, true]]);
    }
  });

  it('shares play time among rooms, also when the player walks back', () => {
    const { rec, wait, start } = setup();
    rec.phase('play'); start();
    rec.room({ floor: 1, index: 0, biome: FOREST, type: 'start' }); wait(3);
    rec.room({ floor: 1, index: 1, biome: FOREST, type: 'combat' }); wait(10); rec.roomCleared();
    rec.room({ floor: 1, index: 0, biome: FOREST, type: 'start' }); wait(2);
    expect(rec.session.runs[0].rooms).toEqual([
      { floor: 1, index: 0, biome: FOREST, type: 'start', seconds: 5, cleared: false, damage: 0 },
      { floor: 1, index: 1, biome: FOREST, type: 'combat', seconds: 10, cleared: true, damage: 0 },
    ]);
  });

  it('a boss that is met is won, lost or left', () => {
    const { rec, wait, start } = setup();
    const fight = (end: () => void) => { start(); rec.room({ floor: 1, index: 5, biome: FOREST, type: 'boss' }); rec.bossMet('enemy.warden'); wait(4); end(); return rec.session.runs.at(-1)!.bosses[0]; };
    rec.phase('play');
    expect(fight(() => { rec.roomCleared(); wait(3); rec.runEnd({ ...END, victory: true, gameOver: false, how: 'played' }); })).toMatchObject({ outcome: 'won', seconds: 4 });
    expect(fight(() => rec.runEnd({ ...END, victory: false, gameOver: true, how: 'played' })).outcome).toBe('lost');
    expect(fight(() => rec.runEnd({ ...END, victory: false, gameOver: false, how: 'menu' })).outcome).toBe('left');
  });

  it('adds damage up by source and keeps the last blow as the cause of a defeat', () => {
    const { rec, start } = setup();
    start(); rec.room({ floor: 2, index: 1, biome: FOREST, type: 'elite' });
    rec.damage('enemy', 'enemy.thornling', null, 'certain', 5);
    rec.damage('enemy', 'enemy.thornling', null, 'certain', 7);
    rec.damage('hazard', FOREST, 'nature', 'certain', 2);
    rec.defeated(['enemy.thornling']);
    rec.runEnd({ ...END, victory: false, gameOver: true, how: 'played' });
    const run = rec.session.runs[0];
    expect(run.damage.map((d) => [d.id, d.amount, d.hits])).toEqual([['enemy.thornling', 12, 2], [FOREST, 2, 1]]);
    expect(run.defeat).toEqual({ biome: FOREST, floor: 2, roomType: 'elite', cause: { kind: 'hazard', id: FOREST, element: 'nature', certainty: 'certain' }, foes: ['enemy.thornling'] });
  });

  it('a run whose hero fell and rose again keeps no defeat when it is won', () => {
    const { rec, start } = setup();
    start(); rec.damage('ranged', null, 'fire', 'unknown', 50); rec.revived();
    rec.runEnd({ ...END, victory: true, gameOver: false, how: 'played' });
    expect(rec.session.runs[0]).toMatchObject({ revives: 1, defeat: null, result: 'victory' });
  });

  it('turning the recording off in the middle of a run closes the run as stopped', () => {
    const { rec, start } = setup();
    start(); rec.stop('stopped');
    expect(rec.session).toMatchObject({ end: 'stopped', runs: [{ result: 'abandoned', reason: 'stopped' }] });
    const revision = rec.session.revision;
    rec.phase('play'); rec.input('pad'); rec.tick();
    expect(rec.session.revision).toBe(revision);
  });

  it('an automated session leaves the participant\'s own counters untouched', () => {
    const ledger = newLedger('p1', true);
    const { rec, wait, start } = setup({ ledger });
    rec.phase('play'); start(); wait(20);
    rec.automated();
    expect(rec.session.build).toBe('automated');
    expect(ledger).toEqual(newLedger('p1', true));
    start();
    expect(ledger).toEqual(newLedger('p1', true));
  });
});

describe('Playtest recorder: safety', () => {
  it('no public method lets an exception out, and the first one ends the recording', () => {
    for (const name of RECORDER_METHODS) {
      const { rec } = setup();
      // The clock is the one thing every method reads: a broken one makes each of them fail inside.
      Object.assign(rec, { env: { now: () => { throw new Error('boom'); }, iso: () => { throw new Error('boom'); }, id: () => { throw new Error('boom'); } } });
      const call = rec[name] as (...a: unknown[]) => unknown;
      expect(() => call.call(rec, undefined, undefined), name).not.toThrow();
    }
    const { rec, start } = setup();
    Object.assign(rec, { env: { now: () => { throw new Error('boom'); } } });
    start();
    expect(rec.failed).toBe(true);
    expect(rec.error).toBe('boom');
  });

  it('a storage error inside a checkpoint does not reach the game', () => {
    const rec = new Recorder({ now: () => 0, iso: () => '2026-01-01T00:00:00.000Z', id: () => 'x' },
      { ledger: newLedger('p1', true), group: null, build: 'human', gameVersion: '1', device: { platform: 'desktop', width: 1, height: 1, pixelRatio: 1 }, settings: { quality: 'low', locale: 'en', uiScale: 1 } },
      () => { throw new Error('disk'); });
    expect(() => rec.visible(false)).not.toThrow();
    expect(rec.failed).toBe(true);
  });
});
