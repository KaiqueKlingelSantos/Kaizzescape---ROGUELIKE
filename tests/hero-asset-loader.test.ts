import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HERO_ASSETS, type HeroAssetEntry } from '../src/data/heroAssets';
import { HeroAssetLoader, heroAssetMode, type HeroAssetLoaderDeps } from '../src/render/heroAssetLoader';
import type { HeroTemplate } from '../src/render/heroAssets';

/**
 * The hero file loader (docs/characters/CHARACTER_ASSET_PIPELINE.md §10): one fetch per hero, the validator before
 * the parse, a bounded wait for a run start, and the procedural fallback (null) on every failure, with one dev
 * warning naming the reason. Fetch and parse are injected: GLTFLoader's texture path needs a browser.
 */

const kaizz = HERO_ASSETS.entries.find((e) => e.hero === 'kaizz')!;
const bytes = new Uint8Array(readFileSync(new URL(`../public/${kaizz.url}`, import.meta.url)));
const fakeTemplate = (entry: HeroAssetEntry): HeroTemplate => ({ entry, scene: {} as HeroTemplate['scene'], clips: [], palette: null });

function deps(over: Partial<HeroAssetLoaderDeps> = {}) {
  const calls = { fetch: [] as string[], parse: 0, warnings: [] as string[] };
  const d: HeroAssetLoaderDeps = {
    mode: 'on',
    baseUrl: '/base/',
    fetchBytes: async (url) => {
      calls.fetch.push(url);
      if (url !== `/base/${kaizz.url}`) throw new Error(`HTTP 404 for ${url}`);
      return bytes;
    },
    parse: async (entry) => {
      calls.parse++;
      return fakeTemplate(entry);
    },
    warn: (m) => calls.warnings.push(m),
    delay: () => new Promise<void>(() => {}),
    ...over,
  };
  return { d, calls };
}

describe('heroAssetMode', () => {
  it('reads the debug switch from the query string', () => {
    expect(heroAssetMode('')).toBe('on');
    expect(heroAssetMode('?debug=1&heroAsset=off')).toBe('off');
    expect(heroAssetMode('?heroAsset=fail&seed=3')).toBe('fail');
    expect(heroAssetMode('?heroAsset=banana')).toBe('on');
  });
});

describe('HeroAssetLoader', () => {
  it('fetches, validates and parses a hero file once, then serves it synchronously', async () => {
    const { d, calls } = deps();
    const loader = new HeroAssetLoader(d);
    expect(loader.get('char.kaizz')).toBeNull();
    const [a, b] = await Promise.all([loader.request('char.kaizz'), loader.request('char.kaizz')]);
    expect(a).not.toBeNull();
    expect(a).toBe(b);
    expect(loader.get('char.kaizz')).toBe(a);
    expect(calls.fetch).toEqual([`/base/${kaizz.url}`]);
    expect(calls.parse).toBe(1);
    expect(calls.warnings).toEqual([]);
  });

  it('answers null without a fetch or a warning for a hero that has no file', async () => {
    const { d, calls } = deps();
    // An id with no HERO_ASSETS entry (a real hero gains one as Stage 5 authors it, so none is used here).
    const noFile = 'char.no_file';
    expect(HERO_ASSETS.entries.some((e) => e.characterId === noFile)).toBe(false);
    expect(await new HeroAssetLoader(d).request(noFile)).toBeNull();
    expect(calls.fetch).toEqual([]);
    expect(calls.warnings).toEqual([]);
  });

  it('never fetches with ?heroAsset=off', async () => {
    const { d, calls } = deps({ mode: 'off' });
    expect(await new HeroAssetLoader(d).request('char.kaizz')).toBeNull();
    expect(calls.fetch).toEqual([]);
  });

  it('fails for real with ?heroAsset=fail: the fetch of a missing file, then the fallback and a warning', async () => {
    const { d, calls } = deps({ mode: 'fail' });
    expect(await new HeroAssetLoader(d).request('char.kaizz')).toBeNull();
    expect(calls.fetch).toHaveLength(1);
    expect(calls.fetch[0]).not.toBe(`/base/${kaizz.url}`);
    expect(calls.parse).toBe(0);
    expect(calls.warnings).toHaveLength(1);
    expect(calls.warnings[0]).toMatch(/kaizz/);
  });

  it('falls back with a warning naming the validator errors, without parsing the file', async () => {
    const broken = bytes.slice(0, 200);
    const { d, calls } = deps({ fetchBytes: async () => broken });
    expect(await new HeroAssetLoader(d).request('char.kaizz')).toBeNull();
    expect(calls.parse).toBe(0);
    expect(calls.warnings[0]).toMatch(/truncated/);
  });

  it('falls back with a warning when the parse throws', async () => {
    const { d, calls } = deps({ parse: async () => { throw new Error('bad accessor'); } });
    expect(await new HeroAssetLoader(d).request('char.kaizz')).toBeNull();
    expect(calls.warnings[0]).toMatch(/bad accessor/);
  });

  it('asks again after a failure: a network that blinked under the menu does not cost the whole session (KZS-102)', async () => {
    let down = true;
    const { d, calls } = deps({ fetchBytes: async () => { calls.fetch.push('x'); if (down) throw new Error('offline'); return bytes; } });
    const loader = new HeroAssetLoader(d);
    expect(await loader.request('char.kaizz')).toBeNull();
    down = false;
    expect(await loader.request('char.kaizz')).not.toBeNull();
    expect(calls.fetch).toHaveLength(2);
    expect(loader.get('char.kaizz')).not.toBeNull();
  });

  it('bounds the wait of a run start; a later get() still returns the file once it arrives', async () => {
    let release!: (b: Uint8Array) => void;
    const slow = new Promise<Uint8Array>((r) => { release = r; });
    let timeout!: () => void;
    const { d } = deps({ fetchBytes: () => slow, delay: () => new Promise<void>((r) => { timeout = r; }) });
    const loader = new HeroAssetLoader(d);
    const waited = loader.waitFor('char.kaizz', HERO_ASSETS.loadTimeout);
    timeout();
    expect(await waited).toBeNull();
    release(bytes);
    expect(await loader.request('char.kaizz')).not.toBeNull();
    expect(loader.get('char.kaizz')).not.toBeNull();
  });

  it('returns at once from waitFor when the file is already there', async () => {
    const { d } = deps();
    const loader = new HeroAssetLoader(d);
    const t = await loader.request('char.kaizz');
    expect(await loader.waitFor('char.kaizz', HERO_ASSETS.loadTimeout)).toBe(t);
  });
});
