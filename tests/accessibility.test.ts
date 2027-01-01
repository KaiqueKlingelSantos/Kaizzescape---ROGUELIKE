import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CastHold } from '../src/input/castHold';
import { SOUND_CAPTIONS, type CaptionId } from '../src/data/soundCaptions';
import { CaptionFeed } from '../src/ui/captions';
import { checksum, defaultProfile, MemoryStore, SAVE_VERSION, SaveStore } from '../src/save/save';
import { readingSizes } from '../src/ui/scale';
import { setLanguage, t, type StringKey } from '../src/ui/i18n';

describe('casting with a tap (ACC-03)', () => {
  it('a press starts, the next one stops, and the one that stops sends no spell of its own', () => {
    const c = new CastHold();
    expect(c.read(true, true, true)).toEqual({ held: true, pressed: true });
    expect(c.read(false, false, true)).toEqual({ held: true, pressed: false });
    expect(c.read(true, true, true)).toEqual({ held: false, pressed: false });
    expect(c.read(true, false, true)).toEqual({ held: false, pressed: false });
  });

  it('letting go stops it, and without the option the button speaks for itself', () => {
    const c = new CastHold();
    c.read(true, true, true);
    c.release();
    expect(c.read(false, false, true).held).toBe(false);
    c.read(true, true, true);
    expect(c.read(false, false, false).held).toBe(false);
    expect(c.read(true, true, false)).toEqual({ held: true, pressed: true });
    expect(c.read(false, false, true).held).toBe(false);
  });
});

describe('sound captions (ACC-04)', () => {
  it('a sound is written with its side, and not again within its gap', () => {
    const f = new CaptionFeed();
    f.say('fuse', -0.8, 10);
    f.say('fuse', 0.8, 10 + SOUND_CAPTIONS.fuse.gap * 0.5);
    expect(f.lines(10.1)).toEqual([{ id: 'fuse', side: -1 }]);
    f.say('fuse', 0.8, 10 + SOUND_CAPTIONS.fuse.gap + 0.01);
    expect(f.lines(10 + SOUND_CAPTIONS.fuse.gap + 0.02).at(-1)).toEqual({ id: 'fuse', side: 1 });
  });

  it('keeps three at most, the newest, and lets each go', () => {
    const f = new CaptionFeed();
    (['fuse', 'mend', 'veil', 'hollow'] as const).forEach((id, i) => f.say(id, 0, 1 + i * 0.1));
    expect(f.lines(1.5).map((l) => l.id)).toEqual(['mend', 'veil', 'hollow']);
    expect(f.lines(20)).toEqual([]);
    f.say('fuse', 0, 21);
    f.clear();
    expect(f.lines(21)).toEqual([]);
  });

  it('every sound on the list has its words in both languages', () => {
    const words = (lang: 'en' | 'pt') => { setLanguage(lang); return (Object.keys(SOUND_CAPTIONS) as CaptionId[]).map((id) => t(`caption.${id}` as StringKey)); };
    const en = words('en'), pt = words('pt');
    setLanguage('en');
    for (const [i, w] of en.entries()) { expect(w).not.toContain('caption.'); expect(pt[i]).not.toBe(w); }
  });
});

describe('the options in the profile', () => {
  const load = (data: unknown) => {
    const store = new MemoryStore();
    store.setItem('kaizzescape.profile', JSON.stringify({ format: 'kzs', version: SAVE_VERSION, savedAt: '', checksum: checksum(JSON.stringify(data)), data }));
    return new SaveStore(store).load();
  };

  it('an older profile loads with all of them off, and a damaged value falls back', () => {
    const old = JSON.parse(JSON.stringify(defaultProfile())) as { settings: Record<string, unknown> };
    for (const k of ['castToggle', 'soundCaptions', 'textScale', 'highContrast']) delete old.settings[k];
    expect(load(old).settings).toMatchObject({ castToggle: false, soundCaptions: false, textScale: 1, highContrast: false });
    Object.assign(old.settings, { castToggle: 'yes', textScale: 9, highContrast: true });
    expect(load(old).settings).toMatchObject({ castToggle: false, textScale: 1.3, highContrast: true });
  });
});

describe('text size (ACC-05)', () => {
  it('what is read grows, and the sizes keep their order under the titles', () => {
    const big = readingSizes(1.3), now = readingSizes(1);
    expect(now).toEqual({ caption: 0.72, small: 0.85, body: 1, lead: 1.15, h3: 1.3 });
    expect(big.body).toBeCloseTo(1.3);
    const order = [big.caption, big.small, big.body, big.lead, big.h3, 1.6];
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

describe('high contrast (ACC-05)', () => {
  const css = readFileSync('src/ui/styles.css', 'utf8');
  const block = css.slice(css.indexOf(':root.high-contrast {'), css.indexOf('}', css.indexOf(':root.high-contrast {')));
  const color = (name: string): number[] => { const hex = new RegExp(`--${name}: #([0-9a-f]{6})`).exec(block)![1]; return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); };
  const light = (c: number[]): number => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a: string, b: string): number => { const [x, y] = [light(color(a)), light(color(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

  it('reading text stands at 7:1 and the faintest at 4.5:1, on a solid panel', () => {
    expect(ratio('text', 'surface')).toBeGreaterThanOrEqual(7);
    expect(ratio('muted', 'surface')).toBeGreaterThanOrEqual(7);
    expect(ratio('faint', 'surface')).toBeGreaterThanOrEqual(4.5);
    expect(ratio('surface', 'bg')).toBeLessThan(1.5);
  });
});
