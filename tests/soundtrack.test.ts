import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BIOMES } from '../src/data/biomes';
import { MODES, THEMES, type InstrumentId, type Theme } from '../src/data/music';
import { BOSS_FORM, PASSAGE_BARS, placeOf, readMelody, scoreBar, type Part } from '../src/audio/score';
import { Conductor, voicesOf, type Played } from '../src/audio/conductor';
import { INSTRUMENTS, RATE, renderInstrument } from '../src/audio/instruments';
import { InstrumentBank } from '../src/audio/instrumentBank';
import { Soundtrack, type MusicState } from '../src/audio/soundtrack';
import { SILENT } from '../src/audio/silence';

// docs/specs/SOUNDTRACK.md. What a machine can check; whether it is good music is for ears.
const themes = Object.entries(THEMES) as Array<[string, Theme]>;
const musicOf = (id: string) => BIOMES.find((b) => b.id === id)!.music;
const conductor = (id: string) => new Conductor(THEMES[id], musicOf(id).root, musicOf(id).bpm);

describe('the soundtrack as written', () => {
  it('every place has its own theme', () => {
    for (const b of BIOMES) expect(THEMES[b.id], b.id).toBeDefined();
    const faces = themes.map(([, t]) => `${t.steps}/${t.mode}`);
    expect(new Set(faces).size).toBeGreaterThanOrEqual(themes.length - 1);
    expect(new Set(themes.map(([, t]) => `${t.steps}/${t.mode}/${t.lead.join()}/${t.pluck}`)).size).toBe(themes.length);
  });

  it.each(themes)('%s: every line adds up to its bar', (_id, t) => {
    for (const p of [...Object.values(t.passages), t.boss.passage]) {
      const bars = readMelody(p.melody);
      expect(bars).toHaveLength(PASSAGE_BARS);
      expect(p.chords).toHaveLength(PASSAGE_BARS);
      for (const b of bars) expect(b.reduce((s, [, l]) => s + l, 0)).toBe(t.steps);
    }
    const lines = [...t.figures, t.fight.bass, t.fight.figure, t.boss.bass, t.boss.figure, ...t.fight.drums.map((d) => d.line), ...t.boss.drums.map((d) => d.line)];
    for (const l of lines) expect(l, l).toHaveLength(t.steps);
    for (const f of t.form) expect(t.passages[f.replace('_', '')], f).toBeDefined();
  });

  it.each(themes)('%s: the first note of a bar mostly belongs to its chord', (_id, t) => {
    let on = 0, all = 0;
    for (const p of [...Object.values(t.passages), t.boss.passage]) readMelody(p.melody).forEach((bar, i) => {
      const d = bar[0][0];
      if (d === null) return;
      all++;
      // A triad, or the seventh that a held melody may stand on.
      if ([0, 2, 4, 6].includes((((d - p.chords[i]) % 7) + 7) % 7)) on++;
    });
    expect(on / all).toBeGreaterThanOrEqual(0.6);
  });

  it.each(themes)('%s: 90 s go by before a passage comes back the same', (id, t) => {
    const { root, bpm } = musicOf(id);
    for (const part of ['calm', 'boss'] as Part[]) {
      const pace = part === 'boss' ? t.pace * t.boss.pace : t.pace;
      const seconds = PASSAGE_BARS * t.steps * (15 / (bpm * pace)), told: string[] = [];
      for (let k = 0; k < BOSS_FORM.length * 4; k++) {
        const notes = Array.from({ length: PASSAGE_BARS }, (_, b) => scoreBar(t, part, root, k * PASSAGE_BARS + b)).flat();
        const face = notes.map((n) => `${n.at}:${n.midi}:${n.voice}`).join(' ');
        for (let back = 1; back * seconds < 90 && back <= told.length; back++) expect(told[told.length - back]).not.toBe(face);
        told.push(face);
      }
    }
  });

  it('keeps to its mode, and gives the same bar the same notes', () => {
    for (const [id, t] of themes) {
      const { root } = musicOf(id), scale = MODES[t.mode];
      for (let b = 0; b < 48; b++) {
        const notes = scoreBar(t, 'calm', root, b);
        expect(scoreBar(t, 'calm', root, b)).toEqual(notes);
        for (const n of notes) if (n.layer !== 'drums') expect(scale).toContain((((n.midi - root) % 12) + 12) % 12);
      }
      expect(placeOf(t, 'calm', 0).bar).toBe(0);
    }
  });
});

describe('the instruments', () => {
  const HELD: InstrumentId[] = ['flute', 'voices', 'strings', 'organ', 'horn'];
  it.each(Object.keys(INSTRUMENTS) as InstrumentId[])('%s: finite, below full scale, never empty', (id) => {
    const d = renderInstrument(id, INSTRUMENTS[id].span >= 100 ? 60 : 55);
    let peak = 0;
    for (const v of d) { if (!Number.isFinite(v)) throw new Error('not finite'); peak = Math.max(peak, Math.abs(v)); }
    expect(peak).toBeGreaterThan(0.2);
    expect(peak).toBeLessThanOrEqual(1);
  });

  it.each([...HELD, 'lute', 'harp', 'dulcimer', 'harpsichord', 'piano'] as InstrumentId[])('%s: in tune', (id) => {
    const midi = 57, f = 440 * 2 ** ((midi - 69) / 12), d = renderInstrument(id, midi);
    // How strongly the first partials answer at the right pitch against a quarter tone off to either side.
    const at = (hz: number): number => {
      let sum = 0;
      for (const k of [1, 2]) {
        let re = 0, im = 0;
        const n = Math.min(d.length, RATE), w = (2 * Math.PI * hz * k) / RATE;
        for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); re += d[i] * h * Math.cos(w * i); im += d[i] * h * Math.sin(w * i); }
        sum += Math.hypot(re, im);
      }
      return sum;
    };
    const right = at(f);
    expect(right).toBeGreaterThan(at(f * 2 ** (0.5 / 12)) * 2);
    expect(right).toBeGreaterThan(at(f * 2 ** (-0.5 / 12)) * 2);
  });
});

describe('the conductor', () => {
  const run = (c: Conductor, until: number, out: Played[] = []): Played[] => { c.advance(until, (n) => out.push({ ...n })); return out; };

  it('plays on without a hole, in order, never twice', () => {
    const c = conductor('biome.forgotten_forest');
    c.begin(1);
    const out: Played[] = [];
    for (let t = 1; t < 40; t += 0.1) run(c, t, out);
    expect(out[0].time).toBeCloseTo(1, 5);
    for (let i = 1; i < out.length; i++) expect(out[i].time).toBeGreaterThanOrEqual(out[i - 1].time - 1e-9);
    const pads = [...new Set(out.filter((n) => n.layer === 'pad').map((n) => n.time))];
    for (let i = 1; i < pads.length; i++) expect(pads[i] - pads[i - 1]).toBeCloseTo(c.barSeconds, 5);
  });

  it('a boss takes the music over within one beat, and gives it back at the end of a bar', () => {
    for (const [id] of themes) {
      const c = conductor(id);
      c.begin(0);
      run(c, 7.3);
      const calm = c.barSeconds, beat = c.beatSeconds;
      c.turn('boss');
      const boss = run(c, 7.3 + calm * 3);
      const first = boss.find((n) => n.part === 'boss')!;
      expect(first.time - 7.3).toBeLessThanOrEqual(beat + 1e-6);
      expect(boss.filter((n) => n.part === 'calm' && n.time >= first.time)).toHaveLength(0);
      c.turn('calm');
      const bar = c.barSeconds;
      const back = run(c, 7.3 + calm * 3 + bar * 2 + 5).find((n) => n.part === 'calm')!;
      const passed = (back.time - first.time) / bar;
      expect(Math.abs(passed - Math.round(passed))).toBeLessThan(1e-6);
    }
  });

  it('goes on from now when the page was asleep, with no burst of late notes', () => {
    const c = conductor('biome.void_dimension');
    c.begin(0);
    run(c, 5);
    c.wake(60);
    const out = run(c, 61);
    expect(out.length).toBeLessThan(30);
    for (const n of out) expect(n.time).toBeGreaterThanOrEqual(60);
  });

  it('knows every instrument it will ask for', () => {
    for (const [id] of themes) {
      const known = voicesOf(THEMES[id], musicOf(id).root), c = conductor(id);
      c.begin(0);
      const heard: Played[] = run(c, 120);
      c.turn('boss');
      run(c, 240, heard);
      for (const n of heard) expect(known.has(n.buffer), n.buffer).toBe(true);
    }
  });
});

describe('the player', () => {
  /** Enough of an AudioContext to see which notes are started, and how loud each gain ends up. */
  function stage() {
    const starts: number[] = [], gains: Array<{ gain: { value: number } }> = [];
    const param = () => { const p = { value: 1, setValueAtTime(v: number) { p.value = v; }, linearRampToValueAtTime(v: number) { p.value = v; }, setTargetAtTime(v: number) { p.value = v; }, cancelScheduledValues() {} }; return p; };
    const node = (extra: object = {}) => ({ connect: (to: unknown) => to, disconnect() {}, addEventListener() {}, gain: param(), pan: param(), ...extra });
    const ctx = {
      currentTime: 0, state: 'running', sampleRate: 8000,
      createGain: () => { const g = node(); gains.push(g); return g; }, createStereoPanner: () => node(), createConvolver: () => node({ buffer: null }),
      createBuffer: (_c: number, n: number) => ({ copyToChannel() {}, getChannelData: () => new Float32Array(n) }),
      createBufferSource: () => node({ playbackRate: param(), start(t: number) { starts.push(t); }, stop() {} }),
    };
    const real = ctx as unknown as AudioContext;
    return { ctx, starts, track: new Soundtrack(real, node() as unknown as AudioNode, new InstrumentBank(real)) };
  }
  const settle = () => new Promise((r) => setTimeout(r, 1500));
  const cue = (world: string, state: MusicState) => ({ world, ...musicOf(world), state });

  it('starts once its instruments are ready, and only the last world asked for is heard', async () => {
    const { starts, track } = stage();
    track.set(cue('biome.forgotten_forest', 'explore'));
    track.set(cue('biome.arcane_ruins', 'combat'));
    track.advance(4);
    expect(starts).toHaveLength(0);
    await settle();
    track.advance(4);
    const theme = conductor('biome.arcane_ruins'), want: number[] = [];
    theme.begin(0.06);
    theme.advance(4, (n) => want.push(n.time));
    expect(starts.map((t) => t.toFixed(4))).toEqual(want.map((t) => t.toFixed(4)));
  });

  it('a chronicle is read in its own music, and the room gets back what it would be playing by now', async () => {
    const { starts, track } = stage();
    track.set(cue('biome.hearth', 'explore'));
    await settle();
    track.read(cue('biome.void_dimension', 'codex'));
    track.set(cue('biome.hearth', 'menu'));
    await settle();
    track.advance(5);
    expect(starts.length).toBeGreaterThan(0);
    starts.length = 0;
    track.read(null);
    await settle();
    track.advance(3);
    expect(starts.length).toBeGreaterThan(0);
    track.set({ world: '', root: 0, bpm: 0, state: 'silent' });
    starts.length = 0;
    track.advance(9);
    expect(starts).toHaveLength(0);
  });
});

describe('silence is a decision', () => {
  it('every event of the simulation has a sound or a written reason to have none', () => {
    const types = readFileSync('src/sim/types.ts', 'utf8');
    const from = types.indexOf('interface SimEvents'), body = types.slice(from, types.indexOf('\n}', from));
    const events = [...body.matchAll(/^ {2}([A-Za-z]\w*):/gm)].map((m) => m[1]);
    const bound = new Set([...readFileSync('src/app/audioBinder.ts', 'utf8').matchAll(/\bon\('(\w+)'/g)].map((m) => m[1]));
    expect(events.length).toBeGreaterThan(100);
    expect(events.filter((e) => !bound.has(e) && !(e in SILENT))).toEqual([]);
    expect(Object.keys(SILENT).filter((e) => bound.has(e) || !events.includes(e))).toEqual([]);
    for (const why of Object.values(SILENT)) expect(why!.length).toBeGreaterThan(10);
  });
});
