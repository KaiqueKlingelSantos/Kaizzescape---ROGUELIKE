import { cloneBindings, DEFAULT_BINDINGS, type Bindings } from '../input/input';
import { QUALITY_PRESETS, type QualityPreset } from '../data/quality';

/**
 * Profile persistence: versioned envelope { format, version, savedAt, checksum, data } in a key-value
 * store (localStorage in the browser, in-memory in tests; a Steam Cloud-friendly file in the desktop
 * wrapper later). Writes keep the previous good save as a backup; loads verify the checksum and fall
 * back to the backup, then to a fresh profile, never crashing on corrupt data. Migrations run in order.
 */
export const SAVE_VERSION = 2;
const KEY = 'kaizzescape.profile';
const BACKUP_KEY = 'kaizzescape.profile.bak';

export type Language = 'en' | 'pt';

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  ui: number;
  shake: number;
  hitStop: boolean;
  damageNumbers: boolean;
  uiScale: number;
  reduceFlashing: boolean;
  colorblind: boolean;
  quality: QualityPreset;
  resolutionScale: number;
  bloom: boolean;
  aimAssist: number;
  language: Language;
  bindings: Bindings;
}

export interface RunRecord {
  character: string;
  victory: boolean;
  time: number;
  kills: number;
  rooms: number;
  echoes: number;
  seed: number;
  /** Floor reached (1-based). Absent in records saved before multi-floor runs, which were all floor 1. */
  floor?: number;
  /**
   * Sigil ids in the Loom at the end of the run, empty slots dropped (Your Echo's phase 2 copies it). Absent in
   * records saved before the Void rift; a malformed value is dropped on load.
   */
  loom?: string[];
}

export interface Profile {
  echoes: number;
  totalEchoes: number;
  runs: number;
  wins: number;
  bestTime: number;
  totalKills: number;
  unlockedCharacters: string[];
  constellation: string[];
  discoveredSigils: string[];
  discoveredRelics: string[];
  achievements: string[];
  history: RunRecord[];
  settings: Settings;
}

export function defaultSettings(language: Language = 'en'): Settings {
  return {
    master: 0.8, music: 0.6, sfx: 0.8, ui: 0.7, shake: 1, hitStop: true, damageNumbers: true, uiScale: 1,
    reduceFlashing: false, colorblind: false, quality: 'medium', resolutionScale: 1, bloom: true, aimAssist: 0.5,
    language, bindings: cloneBindings(DEFAULT_BINDINGS),
  };
}

export function defaultProfile(language: Language = 'en'): Profile {
  return {
    echoes: 0, totalEchoes: 0, runs: 0, wins: 0, bestTime: 0, totalKills: 0, unlockedCharacters: ['char.kaizz'],
    constellation: [], discoveredSigils: [], discoveredRelics: [], achievements: [], history: [], settings: defaultSettings(language),
  };
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null { return this.data.get(key) ?? null; }
  setItem(key: string, value: string): void { this.data.set(key, value); }
  removeItem(key: string): void { this.data.delete(key); }
}

/** FNV-1a 32-bit over the serialized data (detects truncation and accidental edits). */
export function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

interface Envelope {
  format: 'kzs';
  version: number;
  savedAt: string;
  checksum: string;
  data: unknown;
}

type Migration = (data: Record<string, unknown>) => Record<string, unknown>;

/** MIGRATIONS[n] upgrades data from version n to n + 1. */
const MIGRATIONS: Record<number, Migration> = {
  // v1 had no run history and no per-action gamepad bindings.
  1: (d) => {
    const settings = (d.settings ?? {}) as Record<string, unknown>;
    const bindings = settings.bindings as Partial<Bindings> | undefined;
    return {
      ...d,
      history: [],
      settings: { ...settings, bindings: { keys: bindings?.keys ?? cloneBindings(DEFAULT_BINDINGS).keys, pad: cloneBindings(DEFAULT_BINDINGS).pad } },
    };
  },
};

export type LoadSource = 'main' | 'backup' | 'fresh';

export class SaveStore {
  lastLoadSource: LoadSource = 'fresh';
  lastError: string | null = null;

  constructor(private readonly store: KeyValueStore) {}

  private parse(raw: string | null): Profile | null {
    if (!raw) return null;
    try {
      const env = JSON.parse(raw) as Envelope;
      if (env.format !== 'kzs' || typeof env.version !== 'number') throw new Error('not a KAIZZESCAPE save');
      const body = JSON.stringify(env.data);
      if (checksum(body) !== env.checksum) throw new Error('checksum mismatch');
      if (env.version > SAVE_VERSION) throw new Error(`save from a newer version (${env.version})`);
      let data = env.data as Record<string, unknown>;
      for (let v = env.version; v < SAVE_VERSION; v++) {
        const m = MIGRATIONS[v];
        if (!m) throw new Error(`no migration from v${v}`);
        data = m(data);
      }
      return sanitize(data);
    } catch (e) {
      this.lastError = (e as Error).message;
      return null;
    }
  }

  load(fallbackLanguage: Language = 'en'): Profile {
    const main = this.parse(this.store.getItem(KEY));
    if (main) { this.lastLoadSource = 'main'; return main; }
    const backup = this.parse(this.store.getItem(BACKUP_KEY));
    if (backup) { this.lastLoadSource = 'backup'; return backup; }
    this.lastLoadSource = 'fresh';
    return defaultProfile(fallbackLanguage);
  }

  save(profile: Profile): boolean {
    try {
      const body = JSON.stringify(profile);
      const env: Envelope = { format: 'kzs', version: SAVE_VERSION, savedAt: new Date().toISOString(), checksum: checksum(body), data: JSON.parse(body) };
      const previous = this.store.getItem(KEY);
      if (previous && this.parse(previous)) this.store.setItem(BACKUP_KEY, previous);
      this.store.setItem(KEY, JSON.stringify(env));
      return true;
    } catch (e) {
      this.lastError = (e as Error).message;
      return false;
    }
  }

  reset(): void {
    this.store.removeItem(KEY);
    this.store.removeItem(BACKUP_KEY);
  }
}

/** Fills missing fields with defaults and drops wrong types, so partial or older data loads safely. */
function sanitize(d: Record<string, unknown>): Profile {
  const base = defaultProfile();
  const num = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) ? v : def);
  const strs = (v: unknown, def: string[]) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : def);
  const s = (d.settings ?? {}) as Partial<Settings>;
  const ds = base.settings;
  const bindings = s.bindings && s.bindings.keys && s.bindings.pad ? s.bindings : ds.bindings;
  return {
    echoes: num(d.echoes, 0),
    totalEchoes: num(d.totalEchoes, 0),
    runs: num(d.runs, 0),
    wins: num(d.wins, 0),
    bestTime: num(d.bestTime, 0),
    totalKills: num(d.totalKills, 0),
    unlockedCharacters: ((list) => (list.includes('char.kaizz') ? list : ['char.kaizz', ...list]))(strs(d.unlockedCharacters, [])),
    constellation: strs(d.constellation, []),
    discoveredSigils: strs(d.discoveredSigils, []),
    discoveredRelics: strs(d.discoveredRelics, []),
    achievements: strs(d.achievements, []),
    history: Array.isArray(d.history) ? (d.history as RunRecord[]).slice(-20).map(sanitizeRecord) : [],
    settings: {
      master: num(s.master, ds.master), music: num(s.music, ds.music), sfx: num(s.sfx, ds.sfx), ui: num(s.ui, ds.ui),
      shake: num(s.shake, ds.shake), hitStop: typeof s.hitStop === 'boolean' ? s.hitStop : ds.hitStop,
      damageNumbers: typeof s.damageNumbers === 'boolean' ? s.damageNumbers : ds.damageNumbers,
      uiScale: Math.min(1.5, Math.max(0.8, num(s.uiScale, ds.uiScale))),
      reduceFlashing: typeof s.reduceFlashing === 'boolean' ? s.reduceFlashing : ds.reduceFlashing,
      colorblind: typeof s.colorblind === 'boolean' ? s.colorblind : ds.colorblind,
      quality: QUALITY_PRESETS.includes(s.quality as QualityPreset) ? (s.quality as QualityPreset) : ds.quality,
      resolutionScale: Math.min(1, Math.max(0.5, num(s.resolutionScale, ds.resolutionScale))),
      bloom: typeof s.bloom === 'boolean' ? s.bloom : ds.bloom,
      aimAssist: Math.min(1, Math.max(0, num(s.aimAssist, ds.aimAssist))),
      language: s.language === 'pt' || s.language === 'en' ? s.language : ds.language,
      bindings,
    },
  };
}

/** A run record as saved, with its optional `loom` kept only when it is a list of strings. */
function sanitizeRecord(r: RunRecord): RunRecord {
  if (!r || typeof r !== 'object' || r.loom === undefined) return r;
  if (!Array.isArray(r.loom)) {
    const rest = { ...r };
    delete rest.loom;
    return rest;
  }
  return { ...r, loom: r.loom.filter((x): x is string => typeof x === 'string') };
}
