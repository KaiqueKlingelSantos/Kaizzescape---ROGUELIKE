import { describe, expect, it } from 'vitest';
import { Coach } from '../src/app/coach';
import { COACH, LESSON_IDS, LESSONS } from '../src/data/lessons';
import { HEARTH_PLAN } from '../src/data/hearth';
import { briefBook, markRead, opensBook } from '../src/narrative/progress';
import { defaultProfile, MemoryStore, SaveStore, type Profile } from '../src/save/save';
import { worldForRun } from '../src/sim/floorFlow';
import { RunState } from '../src/sim/run';
import { setLanguage, t, type StringKey } from '../src/ui/i18n';
import { DT, makeWorld, readyEnemy, step } from './helpers';

/** Learning by playing (docs/specs/ONBOARDING.md). */
function setup(learned: string[] = [], world = makeWorld(5)) {
  let saves = 0;
  const coach = new Coach(() => learned, () => { saves++; });
  coach.bind(world);
  const run = (seconds: number) => { for (let i = 0; i < seconds / DT; i++) coach.update(DT); };
  return { coach, learned, world, run, saves: () => saves };
}
const SWING = { weapon: null, reach: 2.3, arcDeg: 120, width: 0, strong: false };
const at = (c: Coach) => c.current?.id ?? null;

describe('the coach', () => {
  /** One frame of a walk at the hero's pace, `frame` seconds long. */
  const walk = (coach: Coach, world: ReturnType<typeof makeWorld>, frame: number, steps = Math.round(frame / DT)) => {
    world.time += steps * DT;
    world.player.x += 6.4 * steps * DT;
    coach.update(frame);
  };

  it('shows how to walk first, and stops once the player walks', () => {
    const { coach, world, run, learned } = setup();
    run(0.1);
    expect(at(coach)).toBe('move');
    for (let i = 0; i < COACH.walk / (6.4 * DT) + 1; i++) walk(coach, world, DT);
    expect(learned).toContain('move');
    expect(at(coach)).toBeNull();
  });

  it('counts the same walk whatever the frame rate: six steps in one frame, or one step in every third', () => {
    const slow = setup();
    for (let i = 0; i < 6; i++) walk(slow.coach, slow.world, 0.1);
    expect(slow.learned).toContain('move');
    const fast = setup();
    for (let i = 0; i < 100; i++) walk(fast.coach, fast.world, 1 / 180, i % 3 === 0 ? 1 : 0);
    expect(fast.learned).toContain('move');
  });

  it('a teleport or a dash is not a walk', () => {
    const { coach, world, learned } = setup();
    for (let i = 0; i < 5; i++) { world.time += DT; world.player.x += 4; coach.update(DT); }
    expect(learned).not.toContain('move');
  });

  it('teaches casting when a foe is awake, then dashing on an announced attack, then striking up close', () => {
    const { coach, world, run, learned } = setup(['move']);
    run(0.1);
    expect(at(coach)).toBeNull();
    const foe = readyEnemy(world, 'enemy.thornling', 8, 0);
    run(0.1);
    expect(at(coach)).toBe('cast');
    for (let i = 0; i < COACH.casts; i++) world.events.emit('cast', { x: 0, y: 0, dirX: 1, dirY: 0, kinds: [], elements: [], mana: 1 });
    expect(learned).toContain('cast');
    run(COACH.gap + 0.1);
    expect(at(coach)).toBeNull();
    world.events.emit('telegraph', { id: 1, kind: 'circle', x: world.player.x + 2, y: world.player.y, radius: 1, angle: 0, arcDeg: 0, width: 0, duration: 1, actorId: foe.id });
    run(0.1);
    expect(at(coach)).toBe('dash');
    world.events.emit('playerDash', { x: 0, y: 0, dirX: 1, dirY: 0 });
    foe.x = world.player.x + 2;
    foe.y = world.player.y;
    run(COACH.gap + 0.1);
    expect(at(coach)).toBe('strike');
    world.events.emit('playerStrike', { x: 0, y: 0, angle: 0, hits: 0, ...SWING });
    expect(learned).not.toContain('strike');
    world.events.emit('playerStrike', { x: 0, y: 0, angle: 0, hits: 1, ...SWING });
    expect(learned).toContain('strike');
  });

  it('never teaches what the player already did unprompted', () => {
    const { coach, world, run, learned } = setup(['move']);
    world.events.emit('playerDash', { x: 0, y: 0, dirX: 1, dirY: 0 });
    expect(learned).toContain('dash');
    readyEnemy(world, 'enemy.thornling', 3, 0);
    learned.push('cast', 'strike');
    world.events.emit('telegraph', { id: 1, kind: 'circle', x: world.player.x, y: world.player.y, radius: 1, angle: 0, arcDeg: 0, width: 0, duration: 1, actorId: 1 });
    run(0.2);
    expect(at(coach)).toBeNull();
  });

  it('names the first reaction for a while, over any quieter lesson', () => {
    const { coach, world, run, learned } = setup(['move', 'cast']);
    world.events.emit('reaction', { x: 0, y: 0, id: 'shatter', name: '', color: 0, radius: 0, lead: true });
    run(1);
    expect([at(coach), coach.reaction]).toEqual(['reaction', 'shatter']);
    // The next one does not change the words being read.
    world.events.emit('reaction', { x: 0, y: 0, id: 'wildfire', name: '', color: 0, radius: 0, lead: true });
    expect(coach.reaction).toBe('shatter');
    run(COACH.read);
    expect(learned).toContain('reaction');
  });

  it('points at the Loom when a sigil waits for a free slot, and is learned by filling one', () => {
    const { coach, world, run, learned } = setup(['move']);
    world.run.addSigil('sigil.heavy_orb');
    run(0.1);
    expect(at(coach)).toBeNull(); // the first fight comes first
    world.run.roomsCleared = 1;
    run(0.1);
    expect(at(coach)).toBe('loom');
    world.run.placeInSlot(world.run.bag.length - 1, world.run.loom.indexOf(null));
    run(0.1);
    expect(learned).toContain('loom');
  });

  it('in the Hearth it shows the way out, learned by leaving; a fight never brings it', () => {
    const hub = worldForRun(new RunState(1, 'char.kaizz', [], [], 0, HEARTH_PLAN));
    const { coach, run, learned } = setup(['move'], hub);
    run(0.1);
    expect(at(coach)).toBe('seam');
    coach.bind(makeWorld(5));
    expect(learned).toContain('seam');
  });

  it('is silent for captures, for a fallen hero, and costs nothing once all is learned', () => {
    const quiet = setup();
    quiet.coach.quiet = true;
    quiet.run(0.2);
    expect(at(quiet.coach)).toBeNull();
    const fallen = setup();
    fallen.world.player.alive = false;
    fallen.run(0.2);
    expect(at(fallen.coach)).toBeNull();
    const done = setup([...LESSON_IDS]);
    step(done.world, 2);
    done.run(0.2);
    expect(at(done.coach)).toBeNull();
    expect(done.saves()).toBe(0);
  });

  it('starts over at once in the world being played, even for a player who knew it all', () => {
    const { coach, world, run, learned } = setup([...LESSON_IDS]);
    coach.restart(world);
    // Bound to an expedition, the way out of the Hearth is behind the player.
    expect(learned).toEqual(['seam']);
    run(0.1);
    expect(at(coach)).toBe('move');
  });

  it('every lesson has its sentence in both languages, with a place for its key', () => {
    for (const lang of ['en', 'pt'] as const) {
      setLanguage(lang);
      for (const l of LESSONS) for (const k of [`lesson.${l.id}`, ...(l.pad ? [`lesson.${l.id}.pad`] : [])]) {
        const text = t(k as StringKey);
        expect(text, `${lang} ${k}`).not.toBe(k);
        expect(text.includes('{0}'), `${lang} ${k}`).toBe(l.keys.length > 0);
      }
    }
    setLanguage('en');
  });
});

describe('what a save remembers of it', () => {
  const load = (p: unknown) => { const s = new SaveStore(new MemoryStore()); s.save(p as Profile); return s.load(); };
  it('a new player has learned nothing, a player from before the hints everything', () => {
    expect(load(defaultProfile()).lessons).toEqual([]);
    const { lessons: _gone, ...older } = { ...defaultProfile(), runs: 4 };
    expect(load(older).lessons).toEqual([...LESSON_IDS]);
    const { lessons: _none, ...untouched } = defaultProfile();
    expect(load(untouched).lessons).toEqual([]);
    expect(load({ ...defaultProfile(), lessons: ['cast', 'cast', 'lesson.gone', 3] }).lessons).toEqual(['cast']);
  });
});

describe('the first portal (NAR-3)', () => {
  it('opens on one page, and the chapter opens whole on the next visit', () => {
    const p = defaultProfile();
    expect(briefBook(p) && opensBook(p, 'biome.forgotten_forest')).toBe(true);
    p.runs = 1;
    expect(briefBook(p)).toBe(false);
    expect(opensBook(p, 'biome.forgotten_forest')).toBe(true);
    markRead(p, 'biome.forgotten_forest');
    expect(opensBook(p, 'biome.forgotten_forest')).toBe(false);
  });
});
