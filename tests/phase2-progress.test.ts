import { describe, expect, it } from 'vitest';
import { FaultWatch, FAULTS } from '../src/app/faults';
import { RunTracker } from '../src/app/runTracker';
import { makeExpeditionRun, makeTraversalRun, openRunEchoes, resumeRun, settleOpenRun } from '../src/meta/runSetup';
import { defaultProfile, MemoryStore, SaveStore, type Profile } from '../src/save/save';
import type { OpenRun } from '../src/save/openRun';
import { nextFloorWorld, worldForRun } from '../src/sim/floorFlow';
import type { World } from '../src/sim/world';
import { step } from './helpers';

/** Phase 2C of the 10/10 plan: nothing that interrupts the game takes the player's progress with it. */

function openRunOf(w: World, t: RunTracker, startNotes = new RunTracker(w).notes(), won = false): OpenRun {
  return { start: w.run.floorStart!, startNotes, now: w.run.snapshot(), nowNotes: t.notes(), won };
}
const layout = (w: World) => ({ rooms: w.floor.rooms.map((r) => [r.type, r.x, r.y, r.w, r.h]), goods: w.interactables.map((i) => [i.kind, i.itemId, i.price, ...i.choices]), props: w.props.map((p) => [p.x, p.y]) });

/** A Traversal on its second floor, with a build of its own. */
function secondFloor(profile: Profile): World {
  let w = worldForRun(makeTraversalRun(profile, 'char.kaizz', 991));
  step(w, 5);
  w.run.addSigil('sigil.rune_burst');
  w.run.addRelic('relic.ember_heart');
  w.run.placeInSlot(w.run.bag.length - 1, w.run.loom.length - 1);
  w.run.gold = 87;
  w.run.kills = 23;
  w.run.roomsCleared = 6;
  w.run.time = 412;
  w.run.lootRng.next();
  w.player.hp = 41;
  w.floorComplete = true;
  w = nextFloorWorld(w)!;
  return w;
}

describe('an open journey (UX-2)', () => {
  it('continues on the same floor, with the same goods, Loom, relics, gold and health', () => {
    const profile = defaultProfile();
    const w = secondFloor(profile);
    const before = { ...layout(w), hp: w.player.hp };
    // Playing on does not change what the floor began with.
    w.run.gold = 5;
    w.run.addSigil('sigil.heavy_orb');
    step(w, 30);
    profile.openRun = openRunOf(w, new RunTracker(w));
    const saves = new SaveStore(new MemoryStore());
    expect(saves.save(profile)).toBe(true);
    const back = saves.load().openRun!;
    expect(back).toEqual(profile.openRun);
    const again = worldForRun(resumeRun(profile, back.start));
    expect({ ...layout(again), hp: again.player.hp }).toEqual(before);
    expect(again.run).toMatchObject({ gold: 87, kills: 23, floorIndex: 1, floorsCleared: 1, time: 412 });
    expect(again.run.loom.at(-1)).toBe('sigil.rune_burst');
    expect(again.run.relics).toEqual(['relic.ember_heart']);
    expect(again.run.compiled.casts.length).toBe(w.run.compiled.casts.length);
    expect(again.stats.maxHp).toBe(w.stats.maxHp);
  });

  it('given up, pays what it had earned, once', () => {
    const profile = defaultProfile();
    const w = secondFloor(profile);
    w.run.roomsCleared = 9;
    profile.openRun = openRunOf(w, new RunTracker(w));
    const due = openRunEchoes(profile.openRun);
    expect(due).toBeGreaterThan(0);
    const paid = settleOpenRun(profile)!;
    expect(paid.outcome.echoes).toBe(due);
    expect(profile.openRun).toBeNull();
    expect(profile.runs).toBe(1);
    expect(profile.history[0]).toMatchObject({ victory: false, rooms: 9 });
    expect(settleOpenRun(profile)).toBeNull();
    expect(profile.runs).toBe(1);
  });

  it('left between the boss and the portal is a win and opens the next seam', () => {
    const profile = defaultProfile();
    const w = worldForRun(makeExpeditionRun(profile, 'char.kaizz', 12, 'biome.forgotten_forest'));
    w.run.noteBossDefeated(w.biome.bossId);
    profile.openRun = openRunOf(w, new RunTracker(w), undefined, true);
    const paid = settleOpenRun(profile)!;
    expect(profile.biomesCleared).toEqual(['biome.forgotten_forest']);
    expect(paid.expedition!.opened).toContain('biome.abyssal_catacombs');
  });

  it('a tracker put back continues its counters', () => {
    const w = worldForRun(makeTraversalRun(defaultProfile(), 'char.kaizz', 3));
    const t = new RunTracker(w);
    t.flawlessRooms = 3;
    t.maxGold = 140;
    t.loomFilled = true;
    expect(new RunTracker(w).restore(t.notes()).facts(false)).toMatchObject({ flawlessRooms: 3, maxGold: 140, loomFilled: true });
  });

  it('a record that no longer makes a playable run is dropped, and content that left the game leaves a gap', () => {
    const profile = defaultProfile();
    const w = secondFloor(profile);
    const good = openRunOf(w, new RunTracker(w));
    const load = (openRun: unknown) => {
      const saves = new SaveStore(new MemoryStore());
      saves.save({ ...profile, openRun } as Profile);
      return saves.load().openRun;
    };
    for (const bad of ['x', {}, { ...good, start: null }, { ...good, start: { ...good.start, character: 'char.gone' } }, { ...good, start: { ...good.start, plan: [] } },
      { ...good, now: { ...good.now, rng: [1] } }, { ...good, start: { ...good.start, counts: { ...good.start.counts, floorIndex: 40 } } }]) expect(load(bad)).toBeNull();
    const thin = load({ ...good, start: { ...good.start, loom: ['sigil.gone', ...good.start.loom.slice(1)], relics: ['relic.gone'] } })!;
    expect(thin.start.loom[0]).toBeNull();
    expect(thin.start.loom).toHaveLength(good.start.loom.length);
    expect(thin.start.relics).toEqual([]);
  });

  it('a save from before open journeys loads with none', () => {
    const { openRun: _gone, ...older } = defaultProfile();
    const saves = new SaveStore(new MemoryStore());
    saves.save(older as Profile);
    expect(saves.load().openRun).toBeNull();
    expect(saves.lastLoadSource).toBe('main');
  });
});

describe('two windows (STB-3)', () => {
  it('the older window never writes over newer progress, nor over its backup', () => {
    const store = new MemoryStore();
    const first = new SaveStore(store);
    first.save(defaultProfile());
    const old = first.load();
    const second = new SaveStore(store);
    const fresh = second.load();
    fresh.echoes = 500;
    expect(second.save(fresh)).toBe(true);
    for (let i = 0; i < 2; i++) expect(first.save(old)).toBe(false);
    expect(first.superseded).toBe(true);
    expect(new SaveStore(store).load().echoes).toBe(500);
    // The newer window keeps saving; the older one may load the newest progress and go on.
    fresh.echoes = 510;
    expect(second.save(fresh)).toBe(true);
    expect(first.load().echoes).toBe(510);
    expect(first.superseded).toBe(false);
  });

  it('a removed or unreadable save is written again, and erasing progress still works', () => {
    const store = new MemoryStore();
    const saves = new SaveStore(store);
    const p = saves.load();
    expect(saves.save(p)).toBe(true);
    store.setItem('kaizzescape.profile', '{broken');
    expect(saves.save(p)).toBe(true);
    saves.reset();
    expect(saves.save(p)).toBe(true);
  });
});

describe('repeated errors (STB-1)', () => {
  it('skips a hiccup, raises the alarm within a second of failing frames, and is final when the way out fails too', () => {
    const w = new FaultWatch();
    for (let i = 0; i < 20; i++) expect(w.note(i * 2)).toBe('none');
    const run = (from: number) => {
      for (let i = 0; i < FAULTS.limit - 1; i++) expect(w.note(from + i / 60)).toBe('none');
      return w.note(from + FAULTS.limit / 60);
    };
    expect(run(100)).toBe('trouble');
    expect(run(103)).toBe('fatal');
    expect(run(200)).toBe('trouble');
  });
});
