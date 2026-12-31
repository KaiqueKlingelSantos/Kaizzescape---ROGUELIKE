import { describe, expect, it } from 'vitest';
import { AUTO_QUALITY, AutoQuality, type Place, type Verdict } from '../src/app/autoQuality';
import type { QualityPreset } from '../src/data/quality';
import { defaultProfile, MemoryStore, SaveStore } from '../src/save/save';

/** Runs frames until a verdict or `seconds` pass. `cost` gives the frame time for what is on. */
function run(auto: AutoQuality, cost: (q: QualityPreset, twice: boolean) => number, place: Place = 'calm', seconds = 30): Verdict[] {
  const out: Verdict[] = [];
  let q: QualityPreset = auto.quality, twice = false;
  for (let t = 0; t < seconds * 1000;) {
    const ms = cost(q, twice);
    t += ms;
    const v = auto.frame(ms, place);
    if (v) { out.push(v); q = v.quality; twice = v.twice; if (v.settled) break; }
  }
  return out;
}
/** A screen of 60 Hz: a frame waits for the next refresh. */
const vsync = (ms: number) => Math.max(1, Math.ceil(ms / 16.7)) * 16.7;

describe('Quality chosen for the machine (PRF-3)', () => {
  it('a machine that cannot hold Medium gets Low, within a few seconds of the menu', () => {
    const auto = new AutoQuality(null);
    let spent = 0;
    const out = run(auto, () => { spent += 90; return 90; });
    expect(out).toEqual([{ quality: 'low', twice: false, settled: true }]);
    expect(spent).toBeLessThan(5000);
  });

  it('a very slow one is not made to wait for sixty frames', () => {
    const auto = new AutoQuality(null);
    let spent = 0;
    run(auto, () => { spent += 260; return 260; });
    expect(spent).toBeLessThan(3500);
  });

  it('a strong one is tried on High drawn twice, and keeps it', () => {
    expect(run(new AutoQuality(null), (q, twice) => vsync((q === 'high' ? 6 : 3) * (twice ? 2 : 1)))).toEqual([
      { quality: 'high', twice: true, settled: false }, { quality: 'high', twice: false, settled: true },
    ]);
  });

  it('one that holds Medium, and High only without room to spare, stays on Medium', () => {
    const out = run(new AutoQuality(null), (q, twice) => vsync((q === 'high' ? 11 : 8) * (twice ? 2 : 1)));
    expect(out.at(-1)).toEqual({ quality: 'medium', twice: false, settled: true });
  });

  it('single long frames, as a file arriving makes, change nothing', () => {
    let i = 0;
    expect(run(new AutoQuality(null), () => (i++ % 9 === 0 ? 180 : 16.7)).at(-1)!.quality).toBe('high');
  });

  it('listens only in a calm place before the choice, and starts over when the place changes', () => {
    const auto = new AutoQuality(null);
    expect(run(auto, () => 90, 'fight', 10)).toEqual([]);
    expect(run(auto, () => 90, 'other', 10)).toEqual([]);
    for (let i = 0; i < 25; i++) auto.frame(90, 'calm');
    auto.frame(90, 'other');
    let n = 0;
    while (!auto.frame(90, 'calm')) n++;
    expect(n).toBeGreaterThan(AUTO_QUALITY.settle.ms / 90 + AUTO_QUALITY.sample.ms / 90 - 3);
  });

  it('puts Medium back when the player sets out in the middle of the trial, and tries again at the next calm', () => {
    const auto = new AutoQuality(null);
    let v: Verdict | null = null;
    while (!v) v = auto.frame(16.7, 'calm');
    expect(v).toEqual({ quality: 'high', twice: true, settled: false });
    expect(auto.frame(16.7, 'fight')).toEqual({ quality: 'medium', twice: false, settled: false });
    expect(auto.frame(16.7, 'fight')).toBeNull();
    expect(run(auto, () => 16.7).at(-1)).toEqual({ quality: 'high', twice: false, settled: true });
  });

  it('in a fight that drags it asks for one step down, and takes it only when the fight is over', () => {
    const auto = new AutoQuality('high');
    expect(run(auto, () => 40, 'fight', 20)).toEqual([]);
    expect(auto.pause()).toEqual({ quality: 'medium', twice: false, settled: true });
    expect(auto.pause()).toBeNull();
    run(auto, () => 40, 'fight', 20);
    expect(auto.pause()!.quality).toBe('low');
    run(auto, () => 40, 'fight', 20);
    expect(auto.pause()).toBeNull();
  });

  it('never steps up during play, and leaves a fight that holds alone', () => {
    const auto = new AutoQuality('medium');
    run(auto, () => 8, 'fight', 20);
    expect(auto.pause()).toBeNull();
  });
});

describe('Who chose the quality, in the save', () => {
  it('a new profile lets the game choose; one from before keeps what it was played with', () => {
    expect(defaultProfile().settings.autoQuality).toBe('pending');
    const store = new MemoryStore(), saves = new SaveStore(store), p = saves.load();
    p.settings.quality = 'high';
    delete (p.settings as { autoQuality?: unknown }).autoQuality;
    saves.save(p);
    expect(new SaveStore(store).load().settings).toMatchObject({ quality: 'high', autoQuality: 'off' });
  });

  it('is kept once made, and an unknown value means the player chose', () => {
    const store = new MemoryStore(), saves = new SaveStore(store), p = saves.load();
    p.settings.autoQuality = 'done';
    saves.save(p);
    expect(new SaveStore(store).load().settings.autoQuality).toBe('done');
    (p.settings as { autoQuality: unknown }).autoQuality = 'maybe';
    saves.save(p);
    expect(new SaveStore(store).load().settings.autoQuality).toBe('off');
  });
});
