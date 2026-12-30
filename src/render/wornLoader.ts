import { HERO_ASSET_BY_CHARACTER } from '../data/heroAssets';
import { parseWornFile, wornFile, type WornModels } from './wornGear';

export interface WornLoaderDeps {
  /** Prefix of the public folder (Vite's base URL). */
  baseUrl: string;
  fetchBytes(url: string): Promise<Uint8Array>;
  /** Reads the pictures into textures (`paintWorn`). */
  paint(file: WornModels): Promise<WornModels>;
  /** Lets go of the pictures (`forgetWorn`). */
  forget(file: WornModels): void;
  warn(message: string): void;
}

/**
 * The clothes of one hero at a time: asked for with the hero who sets out, let go of when another one does (their pictures take some
 * 12 MB of video memory). A file that fails leaves the hero in their own clothes; the next journey asks again.
 */
export class WornLoader {
  private readonly pending = new Map<string, Promise<WornModels | null>>();
  private readonly loaded = new Map<string, WornModels>();

  constructor(private readonly deps: WornLoaderDeps) {}

  get(characterId: string): WornModels | null {
    return this.loaded.get(characterId) ?? null;
  }

  request(characterId: string): Promise<WornModels | null> {
    const asked = this.pending.get(characterId), entry = HERO_ASSET_BY_CHARACTER.get(characterId), d = this.deps;
    if (asked) return asked;
    if (!entry) return Promise.resolve(null);
    const mine = (): boolean => this.pending.get(characterId) === p;
    const p = this.load(entry.hero).then((file) => {
      if (mine()) this.loaded.set(characterId, file);
      else d.forget(file);
      return mine() ? file : null;
    }).catch((e: unknown) => {
      if (mine()) this.pending.delete(characterId);
      d.warn(`clothes of ${entry.hero} not used: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    });
    this.pending.set(characterId, p);
    return p;
  }

  /** Call once nothing on screen wears the others any more. */
  keepOnly(characterId: string): void {
    for (const id of [...this.pending.keys()]) if (id !== characterId) this.pending.delete(id);
    for (const [id, file] of [...this.loaded]) if (id !== characterId) {
      this.loaded.delete(id);
      this.deps.forget(file);
    }
  }

  private async load(hero: string): Promise<WornModels> {
    return this.deps.paint(parseWornFile(await this.deps.fetchBytes(`${this.deps.baseUrl}${wornFile(hero)}`)));
  }
}
