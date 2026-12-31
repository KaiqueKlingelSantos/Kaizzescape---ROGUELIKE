import { describe, expect, it } from 'vitest';
import { OpeningFlow, OPENING_WAIT, type Beat } from '../src/app/openingFlow';
import { filmShot } from '../src/app/openingShots';
import { OPENING, openingBeats, openingPlays } from '../src/data/opening';
import { STRING_TABLES } from '../src/ui/i18n';
import { defaultProfile, freshProgress, MemoryStore, SaveStore } from '../src/save/save';
import { LETTER_SHAPES } from '../src/ui/letters';
import { InstrumentBank } from '../src/audio/instrumentBank';
import { OpeningMusic } from '../src/audio/openingMusic';
import { AMBIENCE } from '../src/data/ambience';
import { OPENING_SCORE } from '../src/data/openingScore';
import { SEAMS } from '../src/data/hearth';

const DT = 1 / 60;

const BEATS: Beat[] = [
  { kind: 'title', seconds: 2, covered: true, hold: 0 },
  { kind: 'shot', id: 'a', seconds: 3, covered: false, hold: 0 },
  { kind: 'shot', id: 'b', seconds: 3, covered: false, hold: 0 },
  { kind: 'arrival', seconds: 0, covered: false, hold: 1 },
];

/** The flow with everything it asked for written down; `slow` beats wait for the test to say they are ready. */
function watched(slow: string[] = []) {
  const log: string[] = [];
  const pending: Array<() => void> = [];
  const name = (b: Beat) => b.id ?? b.kind;
  const flow = new OpeningFlow(BEATS, {
    prepare: (b, ready) => { log.push(`prepare ${name(b)}`); if (slow.includes(name(b))) pending.push(ready); else ready(); },
    close: () => log.push('close'),
    begin: (b) => log.push(`begin ${name(b)}`),
    finish: (how) => log.push(`finish ${how}`),
  });
  const run = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) flow.tick(0.05); };
  return { flow, log, pending, run };
}

describe('the opening, step by step', () => {
  it('goes through every beat once and ends at the menu', () => {
    const { flow, log, run } = watched();
    flow.start();
    run(20);
    expect(log).toEqual(['prepare title', 'begin title', 'prepare a', 'begin a', 'close', 'prepare b', 'begin b', 'close', 'prepare arrival', 'begin arrival', 'finish seen']);
    expect(flow.phase).toBe('done');
  });

  it('builds nothing before the cloth covers the window', () => {
    const { flow, log, run } = watched();
    flow.start();
    run(2.1); run(3.02);
    expect(log.at(-1)).toBe('close');
    expect(flow.phase).toBe('closing');
  });

  it('goes on to the next beat when asked, and only once per press', () => {
    const { flow, log } = watched();
    flow.start();
    flow.advance();
    flow.tick(0.05);
    expect(log.at(-1)).toBe('begin a');
    flow.advance(); flow.advance(); flow.advance(); // the cloth is closing: nothing more to skip
    expect(log.filter((l) => l === 'close')).toHaveLength(1);
    expect(log).not.toContain('begin b');
  });

  it.each([0.5, 2.2, 3.5, 5.3, 8])('leaves for the menu from any moment (%s s), straight and only once', (at) => {
    const { flow, log, run } = watched();
    flow.start();
    run(at);
    const before = log.length;
    flow.skip(); flow.skip();
    run(1);
    flow.skip(); flow.advance();
    run(3);
    const after = log.slice(before);
    expect(after.filter((l) => l.startsWith('begin'))).toEqual(['begin arrival']);
    expect(log.filter((l) => l === 'prepare arrival')).toHaveLength(1);
    expect(log.filter((l) => l.startsWith('finish'))).toEqual(['finish skipped']);
  });

  it('does not wait for the last line when it is skipped', () => {
    const { flow, log, run } = watched();
    flow.start();
    run(2.2);
    flow.skip();
    run(0.8);
    expect(log.at(-1)).toBe('finish skipped');
  });

  it('gives up on a world that does not come, and goes on', () => {
    const { flow, log, run } = watched(['a']);
    flow.start();
    run(2.2 + OPENING_WAIT + 0.2);
    expect(log).toContain('begin b');
    expect(log).not.toContain('begin a');
  });

  it('ignores a world that arrives after it was given up', () => {
    const { flow, log, pending, run } = watched(['a']);
    flow.start();
    run(2.2);
    flow.skip();
    run(0.2);
    pending[0]();
    run(2);
    expect(log).not.toContain('begin a');
    expect(log.at(-1)).toBe('finish skipped');
  });

  it('ends by itself when something breaks, or when the menu itself does not come', () => {
    const broken = watched();
    broken.flow.start();
    broken.run(3);
    broken.flow.fail();
    broken.flow.fail();
    broken.run(5);
    expect(broken.log.filter((l) => l.startsWith('finish'))).toEqual(['finish failed']);
    const stuck = watched(['arrival']);
    stuck.flow.start();
    stuck.run(2.2);
    stuck.flow.skip();
    stuck.run(OPENING_WAIT + 2);
    expect(stuck.log.at(-1)).toBe('finish failed');
  });
});

describe('the script', () => {
  it('has no studio act while the owner has not given one', () => {
    expect(OPENING.studio).toBeNull();
    expect(openingBeats().map((b) => b.kind)).toEqual(['title', 'shot', 'shot', 'shot', 'arrival']);
  });

  it('would show a studio first, if there were one', () => {
    expect(openingBeats({ name: 'x', seconds: 2 })[0]).toMatchObject({ kind: 'studio', seconds: 2, covered: true });
  });

  it('keeps each act in the length that was asked', () => {
    const b = openingBeats(), title = b[0].seconds, shots = b.filter((x) => x.kind === 'shot').reduce((n, x) => n + x.seconds, 0);
    expect(title).toBeGreaterThanOrEqual(2); expect(title).toBeLessThanOrEqual(4);
    expect(shots).toBeGreaterThanOrEqual(8); expect(shots).toBeLessThanOrEqual(15);
  });

  it('says one short line per shot, in both languages', () => {
    for (const key of [...OPENING.shots.map((s) => s.caption), OPENING.arrival.caption]) for (const lang of ['en', 'pt'] as const) {
      const text = STRING_TABLES[lang][key];
      expect(text, `${lang} ${key}`).toBeTruthy();
      expect(text.split(' ').length, text).toBeLessThanOrEqual(9);
    }
  });

  it('has a drawing for every letter of the name', () => {
    for (const c of 'KAIZZESCAPE') expect(LETTER_SHAPES[c]?.path.length).toBeGreaterThan(40);
  });
});

describe('what is filmed', () => {
  it.each(OPENING.shots.map((s) => [s.id, s] as const))('%s: the hero is alive to the end, on the floor, and the same every time', (_id, def) => {
    const play = () => {
      const shot = filmShot(def);
      const trail: number[] = [];
      for (let t = 0; t < def.seconds + 1; t += DT) {
        shot.step();
        trail.push(shot.world.player.x, shot.world.player.y);
      }
      const p = shot.world.player;
      expect(p.alive).toBe(true);
      expect(shot.world.map.walkableAt(p.x, p.y)).toBe(true);
      return { trail, shot };
    };
    const a = play(), b = play();
    expect(a.trail).toEqual(b.trail);
  });

  it('shows Kaizz walking in, a fight that is won, and the king on his feet', () => {
    const [walk, fight, throne] = OPENING.shots.map((def) => {
      const shot = filmShot(def), from = { x: shot.world.player.x, y: shot.world.player.y };
      let casts = 0, kills = 0;
      shot.world.events.on('cast', () => casts++);
      shot.world.events.on('kill', () => kills++);
      for (let t = 0; t < def.seconds; t += DT) shot.step();
      const p = shot.world.player;
      return { moved: Math.hypot(p.x - from.x, p.y - from.y), casts, kills, boss: shot.world.actors.some((a) => a.alive && a.def?.archetype === 'boss') };
    });
    expect(walk.moved).toBeGreaterThan(3);
    expect(fight.casts).toBeGreaterThan(3);
    expect(fight.kills).toBeGreaterThan(1);
    expect(throne.boss).toBe(true);
  });

  it('moves the camera smoothly from the first framing to the last', () => {
    for (const def of OPENING.shots) {
      const shot = filmShot(def), at = { x: 0, y: 0, zoom: 1 };
      shot.camera(0, at);
      expect(at.zoom).toBeCloseTo(def.camera.from.zoom);
      let last = { ...at };
      for (let t = 0; t <= def.seconds; t += 1 / 30) {
        shot.camera(t, at);
        expect(Math.hypot(at.x - last.x, at.y - last.y), `${def.id} at ${t.toFixed(2)}`).toBeLessThan(0.75);
        last = { ...at };
      }
      expect(at.zoom).toBeCloseTo(def.camera.to.zoom, 1);
      const still = { x: 0, y: 0, zoom: 1 }, later = { x: 0, y: 0, zoom: 1 };
      shot.camera(0.4, still, true); shot.camera(2.4, later, true);
      expect(still).toEqual(later);
    }
  });
});

describe('when it plays', () => {
  it('plays once per profile, never in a debug session', () => {
    const p = defaultProfile();
    expect(openingPlays(p, false)).toBe(true);
    expect(openingPlays(p, true)).toBe(false);
    p.openingSeen = true;
    expect(openingPlays(p, false)).toBe(false);
  });

  it('is remembered in the save, and by a player who erases the progress', () => {
    const store = new MemoryStore(), saves = new SaveStore(store), p = saves.load();
    expect(p.openingSeen).toBe(false);
    p.openingSeen = true;
    saves.save(p);
    expect(new SaveStore(store).load().openingSeen).toBe(true);
    expect(freshProgress(p).openingSeen).toBe(true);
  });

  it('plays once for a save from before it existed', () => {
    const store = new MemoryStore(), saves = new SaveStore(store), p = saves.load() as unknown as Record<string, unknown>;
    p.runs = 9;
    delete p.openingSeen;
    saves.save(p as never);
    const back = new SaveStore(store).load();
    expect(back.runs).toBe(9);
    expect(back.openingSeen).toBe(false);
  });
});

describe('the music of the opening', () => {
  /** Enough of an AudioContext to see what is started and stopped. */
  function fakeContext() {
    const live = new Set<object>();
    const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} });
    const node = (extra: object = {}) => { const n = { connect: (to: unknown) => to, disconnect() {}, gain: param(), pan: param(), addEventListener() {}, ...extra }; return n; };
    const starts: number[] = [];
    const ctx = {
      currentTime: 10,
      createGain: () => node(), createStereoPanner: () => node(),
      createBuffer: () => ({ copyToChannel() {} }),
      createBufferSource: () => { const s: Record<string, unknown> = node({ playbackRate: param(), start(t: number) { live.add(s); starts.push(t); }, stop(t: number) { if (!live.has(s)) throw new Error('stop before start'); (s as { end?: number }).end = t; } }); return s; },
    };
    return { ctx: ctx as unknown as AudioContext, live, starts, out: node() as unknown as AudioNode };
  }

  it('plays each beat, and a skip ends every note within half a second', async () => {
    const { ctx, live, out } = fakeContext();
    const music = new OpeningMusic(ctx, out, new InstrumentBank(ctx));
    await music.load();
    for (const beat of Object.keys(OPENING_SCORE)) music.play(beat);
    expect(live.size).toBe(Object.values(OPENING_SCORE).flat().length);
    music.stop();
    for (const s of live) expect((s as { end?: number }).end).toBeLessThanOrEqual(10.5);
  });

  it('joins a beat already running with only the notes still to come', async () => {
    const { ctx, live, starts, out } = fakeContext();
    const music = new OpeningMusic(ctx, out, new InstrumentBank(ctx));
    await music.load();
    music.play('title', 1.5);
    expect(live.size).toBe(OPENING_SCORE.title.filter((n) => n[0] >= 1.5).length);
    expect(Math.min(...starts)).toBeGreaterThanOrEqual(10);
  });

  it('has a part for every beat', () => {
    expect(Object.keys(OPENING_SCORE).sort()).toEqual(['title', 'arrival', ...OPENING.shots.map((s) => s.id)].sort());
  });
});

describe('the sound of each place', () => {
  it('gives the Hearth and every world a bed and at least three small sounds of its own', () => {
    const places = ['biome.hearth', ...SEAMS.map((s) => s.biomeId)];
    const beds = new Set<string>();
    for (const id of places) {
      const a = AMBIENCE[id];
      expect(a, id).toBeDefined();
      beds.add(JSON.stringify(a));
      expect(Object.values(a).filter(Array.isArray).some((l) => l.length >= 3), id).toBe(true);
    }
    expect(beds.size).toBe(places.length);
  });
});
