import { HERO_ASSET_BY_CHARACTER, type HeroAssetEntry } from '../data/heroAssets';
import { validateHeroAsset } from './heroAssetSpec';
import type { HeroTemplate } from './heroAssets';

/**
 * Lazy loading of authored hero files (docs/characters/CHARACTER_ASSET_PIPELINE.md §10). Nothing is fetched at
 * boot; a hero's file is requested when the hero select opens or a run starts with that hero, validated before it
 * is parsed, parsed once and cached. Every failure (no file, fetch error, validator rejection, parse error, the
 * debug switch) answers null and the caller keeps the procedural model; a debug build logs one warning.
 */

/** `?heroAsset=off` never fetches; `?heroAsset=fail` fetches a missing file on purpose (E2E of the fallback). */
export type HeroAssetMode = 'on' | 'off' | 'fail';

export function heroAssetMode(search: string): HeroAssetMode {
  const v = new URLSearchParams(search).get('heroAsset');
  return v === 'off' || v === 'fail' ? v : 'on';
}

export interface HeroAssetLoaderDeps {
  mode: HeroAssetMode;
  /** Prefix of the public folder (Vite's base URL). */
  baseUrl: string;
  fetchBytes(url: string): Promise<Uint8Array>;
  parse(entry: HeroAssetEntry, data: ArrayBuffer): Promise<HeroTemplate>;
  warn(message: string): void;
  /** Resolves after `seconds` (the run-start wait). */
  delay(seconds: number): Promise<void>;
}

/** Browser defaults: `fetch` with a status check and a timer. */
export const browserFetchBytes = async (url: string): Promise<Uint8Array> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return new Uint8Array(await res.arrayBuffer());
};
export const browserDelay = (seconds: number): Promise<void> => new Promise((r) => setTimeout(r, seconds * 1000));

export class HeroAssetLoader {
  private readonly pending = new Map<string, Promise<HeroTemplate | null>>();
  private readonly loaded = new Map<string, HeroTemplate>();

  constructor(private readonly deps: HeroAssetLoaderDeps) {}

  /** The hero's template once it has loaded, else null (never waits). */
  get(characterId: string): HeroTemplate | null {
    return this.loaded.get(characterId) ?? null;
  }

  /** Starts (once) and returns the load of a hero's file; null means "use the procedural model". A failed load is asked for again next time. */
  request(characterId: string): Promise<HeroTemplate | null> {
    let p = this.pending.get(characterId);
    if (!p) {
      p = this.load(characterId);
      this.pending.set(characterId, p);
    }
    return p;
  }

  /** The load, bounded to `timeoutS` seconds (a run start); the load itself goes on and `get` sees it later. */
  waitFor(characterId: string, timeoutS: number): Promise<HeroTemplate | null> {
    const ready = this.get(characterId);
    if (ready) return Promise.resolve(ready);
    return Promise.race([this.request(characterId), this.deps.delay(timeoutS).then(() => null)]);
  }

  private async load(characterId: string): Promise<HeroTemplate | null> {
    const entry = HERO_ASSET_BY_CHARACTER.get(characterId);
    const d = this.deps;
    if (!entry || d.mode === 'off') return null;
    const url = `${d.baseUrl}${entry.url}${d.mode === 'fail' ? '.missing' : ''}`;
    try {
      const bytes = await d.fetchBytes(url);
      const report = validateHeroAsset(entry, bytes);
      if (!report.ok) throw new Error(`rejected by the validator: ${report.errors.join('; ')}`);
      const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const template = await d.parse(entry, data);
      this.loaded.set(characterId, template);
      return template;
    } catch (e) {
      this.pending.delete(characterId);
      d.warn(`hero file ${entry.hero} (${url}) not used, procedural model kept: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }
}
