import { CAMERA_DISTANCES, type CameraDistance } from '../data/artDirection';
import { knownNote } from '../data/traces';
import { LESSON_IDS } from '../data/lessons';
import { sanitizeOpenRun, type OpenRun } from './openRun';
import { checksum, isWholeSave, type Envelope } from './envelope';
import type { KeyValueStore } from './envelope';
import { ACTIONS, cloneBindings, DEFAULT_BINDINGS, type Bindings } from '../input/input';
import { QUALITY_PRESETS, type QualityPreset } from '../data/quality';
import { CHARACTER_BY_ID } from '../data/characters';
import { ENEMY_BY_ID } from '../data/enemies';
import { HEARTH_UPGRADE_BY_ID, SEAM_BY_BIOME } from '../data/hearth';
import { emptyArsenal, sanitizeArsenal, type Arsenal } from '../meta/arsenal';
import { chapterOf } from '../narrative/chapters';

/**
 * Profile persistence: versioned envelope { format, version, savedAt, checksum, data } in a key-value
 * store (localStorage in the browser, in-memory in tests; a Steam Cloud-friendly file in the desktop
 * wrapper later). Writes keep the previous good save as a backup; loads verify the checksum and fall
 * back to the backup, then to a fresh profile, never crashing on corrupt data. Migrations run in order.
 */
export { checksum };
export const SAVE_VERSION = 7;
const KEY = 'kaizzescape.profile';
const BACKUP_KEY = 'kaizzescape.profile.bak';
/** A save written by a newer version of the game, set aside before this version writes its own. */
const NEWER_KEY = 'kaizzescape.profile.newer';
/** A save this version could not read, set aside before a fresh profile is written. */
const DAMAGED_KEY = 'kaizzescape.profile.damaged';
/** Characters a copy may have: a full profile is under a tenth of it. */
export const COPY_LIMIT = 1_000_000;

export type Language = 'en' | 'pt';

export const AUTO_QUALITY_STATES = ['pending', 'done', 'off'] as const;
export type AutoQualityState = (typeof AUTO_QUALITY_STATES)[number];

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  ui: number;
  ambience: number;
  /** The same sound in both ears. */
  mono: boolean;
  shake: number;
  hitStop: boolean;
  damageNumbers: boolean;
  uiScale: number;
  reduceFlashing: boolean;
  colorblind: boolean;
  /** One press starts casting, the next stops it. */
  castToggle: boolean;
  /** Sounds that tell something are written too. */
  soundCaptions: boolean;
  /** Size of what is read, over the interface scale (1–1.3). */
  textScale: number;
  highContrast: boolean;
  quality: QualityPreset;
  /** `pending`: the game picks `quality` at the next menu (app/autoQuality.ts). `done`: it did. `off`: the player did. */
  autoQuality: AutoQualityState;
  resolutionScale: number;
  cameraDistance: CameraDistance;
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
  /** The biome of an expedition (one floor). Absent for the Traversal and for every record saved before v4. */
  biome?: string;
  /** The enemy that undid the hero. Absent when none did (a win, a hazard, a journey given up) and before O4. */
  by?: string;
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
  /** Biomes whose seam expedition was won at least once, in clear order (spec HUB_AND_PROGRESSION §5). */
  biomesCleared: string[];
  /** Best expedition clear time per biome, in seconds. */
  biomeBest: Record<string, number>;
  /** Seams the player has stepped through (an open seam not listed here shows "New"). */
  seamsEntered: string[];
  /** Hearth upgrade id → level bought (absent: 0). */
  hearth: Record<string, number>;
  /** What was bought since the last journey, in order: the next one tells it as it starts (meta/hearth.ts takeNews). */
  newlyBought: string[];
  /** Echoes a migration gave back, until the Hearth has said so. */
  echoesReturned: number;
  /** The hero of the last run started, preselected on the hero select; null before the first run. */
  lastCharacter: string | null;
  /** What the codex knows (spec docs/chronicles/CHRONICLES_SPEC.md §5). */
  chronicles: ChroniclesSave;
  /** The journey left before its end, to continue or be paid for (save/openRun.ts); null when none is open. */
  openRun: OpenRun | null;
  /** Weapons and equipment owned, and what each hero wears (meta/arsenal.ts). */
  arsenal: Arsenal;
  /** What the hints have taught, by lesson id (data/lessons.ts). */
  lessons: string[];
  /** The opening has been shown (data/opening.ts): noted as it starts, so that nothing can make it start over. */
  openingSeen: boolean;
  settings: Settings;
}

/** Facts the codex reads its pages from (`narrative/progress.ts`): ids and counts only. */
export interface ChroniclesSave {
  /** Chapters finished, skipped or started from: their portal no longer opens the book by itself. */
  read: string[];
  /** Extra pages and creature records already looked at, as `<chapter>/<page>` (the others are marked new). */
  seen: string[];
  heroesRevealed: string[];
  /** Enemy ids of the bosses defeated and of the creatures met. */
  bosses: string[];
  creatures: string[];
  /** Biomes in which a secret room was found. */
  secrets: string[];
  /** Things found along the way (data/traces.ts), each with what was answered or who found it. */
  traces: string[];
  /** Runs with at least one room cleared, per hero. */
  heroRuns: Record<string, number>;
}

export function defaultSettings(language: Language = 'en'): Settings {
  return {
    master: 0.8, music: 0.6, sfx: 0.8, ui: 0.7, ambience: 0.7, mono: false, shake: 1, hitStop: true, damageNumbers: true, uiScale: 1,
    reduceFlashing: false, colorblind: false, castToggle: false, soundCaptions: false, textScale: 1, highContrast: false, quality: 'medium', autoQuality: 'pending', resolutionScale: 1, cameraDistance: 'normal', bloom: true, aimAssist: 0.5,
    language, bindings: cloneBindings(DEFAULT_BINDINGS),
  };
}

export function defaultProfile(language: Language = 'en'): Profile {
  return {
    echoes: 0, totalEchoes: 0, runs: 0, wins: 0, bestTime: 0, totalKills: 0, unlockedCharacters: ['char.kaizz'],
    constellation: [], discoveredSigils: [], discoveredRelics: [], achievements: [], history: [],
    biomesCleared: [], biomeBest: {}, seamsEntered: [], hearth: {}, newlyBought: [], echoesReturned: 0, lastCharacter: null,
    chronicles: { read: [], seen: [], heroesRevealed: [], bosses: [], creatures: [], secrets: [], traces: [], heroRuns: {} }, openRun: null, arsenal: emptyArsenal(), lessons: [], openingSeen: false, settings: defaultSettings(language),
  };
}

/** A new player's progress with this player's settings: erasing progress must not switch off what protects or fits them. */
export function freshProgress(profile: Profile): Profile {
  return { ...defaultProfile(profile.settings.language), openingSeen: profile.openingSeen, settings: { ...profile.settings, bindings: cloneBindings(profile.settings.bindings) } };
}

/** The progress of `from` with the settings of `here`: a copy from another computer does not bring its volume or screen. */
export function withProgress(here: Profile, from: Profile): Profile {
  return { ...from, settings: { ...here.settings, bindings: cloneBindings(here.settings.bindings) } };
}

export type CopyRefusal = 'large' | 'newer' | 'unreadable';

/** Reads a copy the player picked, with the same check, migration and cleaning as a save being loaded. */
export function readCopy(text: string): { profile: Profile } | { refused: CopyRefusal } {
  if (text.length > COPY_LIMIT) return { refused: 'large' };
  const saves = new SaveStore(new MemoryStore());
  const profile = saves.parse(text);
  if (profile) return { profile };
  return { refused: isWholeSave(text) && (JSON.parse(text) as Envelope).version > SAVE_VERSION ? 'newer' : 'unreadable' };
}

export type { KeyValueStore };

export class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null { return this.data.get(key) ?? null; }
  setItem(key: string, value: string): void { this.data.set(key, value); }
  removeItem(key: string): void { this.data.delete(key); }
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
  // v2 had no Hearth: what the player already did opens its seams.
  2: (d) => {
    const biomesCleared = inferCleared(d);
    return { ...d, biomesCleared, biomeBest: {}, seamsEntered: [...biomesCleared], hearth: {}, lastCharacter: null };
  },
  // v3 had the Hearth's fields, but no way in yet: its runs were all Traversals and never recorded a clear. Infer again
  // before expeditions (which all end on floor 1) make the records ambiguous. Clears already there are kept.
  3: (d) => {
    const inferred = inferCleared(d);
    const add = (v: unknown) => [...new Set([...inferred, ...(Array.isArray(v) ? v : [])])];
    return { ...d, biomesCleared: add(d.biomesCleared), seamsEntered: add(d.seamsEntered) };
  },
  // v4 had no codex. Heroes already unlocked are not news; bosses and expeditions are read from what the save proves.
  // Creatures and secrets start empty: an older save cannot say which ones it met.
  4: (d) => {
    const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
    const bossOf: Record<string, string> = {
      'ach.warden_slain': 'enemy.warden', 'ach.archivist_slain': 'enemy.archivist', 'ach.sovereign_slain': 'enemy.sovereign',
      'biome.forgotten_forest': 'enemy.warden', 'biome.abyssal_catacombs': 'enemy.morvane', 'biome.crimson_citadel': 'enemy.hemora',
      'biome.arcane_ruins': 'enemy.archivist', 'biome.void_dimension': 'enemy.unraveler', 'biome.prison_heart': 'enemy.sovereign',
    };
    const bosses = [...list(d.biomesCleared), ...list(d.achievements)].map((id) => bossOf[id as string]).filter(Boolean);
    const heroRuns: Record<string, number> = {};
    for (const r of list(d.history) as Array<Partial<RunRecord> | null>) {
      if (r && typeof r.character === 'string' && (r.rooms ?? 0) > 0) heroRuns[r.character] = (heroRuns[r.character] ?? 0) + 1;
    }
    return { ...d, chronicles: { read: [], seen: [], heroesRevealed: list(d.unlockedCharacters), bosses, creatures: [], secrets: [], traces: [], heroRuns } };
  },
  // v5 had no weapons or equipment: heroes start with empty hands, exactly as they played.
  5: (d) => ({ ...d, arsenal: { items: [], filings: 0, serial: 0, loadouts: {} } }),
  // v6 sold the Forge's gear in small levels. What was paid buys the joined levels it covers; the rest comes back. The
  // prices are frozen here: later ones must not change what an old save is owed.
  6: (d) => {
    const old: Record<string, number[]> = { 'forge.thread_mail': [30, 60, 100], 'forge.honed_needle': [25, 50, 80], 'forge.tempered_reservoir': [40, 80] };
    const joined: Record<string, number[]> = { 'forge.thread_mail': [190], 'forge.honed_needle': [35, 120], 'forge.tempered_reservoir': [120] };
    const hearth: Record<string, unknown> = { ...((d.hearth ?? {}) as Record<string, unknown>) };
    let back = 0;
    for (const id of Object.keys(old)) {
      const had = hearth[id];
      if (typeof had !== 'number' || !Number.isFinite(had)) continue;
      let paid = old[id].slice(0, Math.max(0, Math.floor(had))).reduce((a, b) => a + b, 0), level = 0;
      while (level < joined[id].length && paid >= joined[id][level]) paid -= joined[id][level++];
      hearth[id] = level;
      back += paid;
    }
    const echoes = typeof d.echoes === 'number' && Number.isFinite(d.echoes) ? d.echoes : 0;
    return { ...d, hearth, echoes: echoes + back, echoesReturned: back };
  },
};

/**
 * The biomes a profile from before expeditions had cleared, read from its boss achievements, wins and floor records, so
 * no one loses content they reached (spec HUB_AND_PROGRESSION §5). Used by migrations only: the plan order and the
 * boss map are frozen here, because later content must not change history.
 */
function inferCleared(d: Record<string, unknown>): string[] {
    const plan = ['biome.forgotten_forest', 'biome.abyssal_catacombs', 'biome.crimson_citadel', 'biome.arcane_ruins', 'biome.void_dimension', 'biome.prison_heart'];
    const bossClears: Record<string, number> = { 'ach.warden_slain': 1, 'ach.archivist_slain': 4, 'ach.sovereign_slain': 6 };
    let cleared = 0;
    for (const id of Array.isArray(d.achievements) ? d.achievements : []) cleared = Math.max(cleared, bossClears[id as string] ?? 0);
    for (const r of Array.isArray(d.history) ? (d.history as Array<Partial<RunRecord>>) : []) {
      if (!r || typeof r !== 'object') continue;
      if (r.victory === true) cleared = plan.length;
      else if (typeof r.floor === 'number' && Number.isFinite(r.floor)) cleared = Math.max(cleared, Math.floor(r.floor) - 1);
    }
    if (typeof d.wins === 'number' && d.wins > 0) cleared = plan.length;
    // Clearing is monotonic: a cleared biome means every biome before it was cleared too.
    return plan.slice(0, Math.min(plan.length, Math.max(0, cleared)));
}

export type LoadSource = 'main' | 'backup' | 'fresh';

export class SaveStore {
  lastLoadSource: LoadSource = 'fresh';
  lastError: string | null = null;
  /** The last load found a save from a newer version and set it aside untouched. */
  newerSaveKept = false;
  /** The last load found a save it could not read and set a copy aside. */
  damagedSaveKept = false;
  /** A newer save could not be set aside (storage full): saving would destroy it, so nothing is written. */
  private blocked = false;
  /** The save as this game last read or wrote it: any other text there now was written by another window (KZS STB-3). */
  private known: string | null = null;
  /** Another window has saved since: this one no longer writes, or it would erase that progress. */
  superseded = false;

  constructor(private readonly store: KeyValueStore) {}

  parse(raw: string | null): Profile | null {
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

  /**
   * An older build must never destroy the progress of a newer one (a player going back a version, or a cloud save
   * from another machine). The first valid newer save found is copied as it is; this version then plays on its own.
   */
  private keepNewerSave(): void {
    this.newerSaveKept = false;
    this.blocked = false;
    for (const key of [KEY, BACKUP_KEY]) {
      const raw = this.store.getItem(key);
      if (!raw) continue;
      try {
        const env = JSON.parse(raw) as Envelope;
        if (env.format !== 'kzs' || !(env.version > SAVE_VERSION) || checksum(JSON.stringify(env.data)) !== env.checksum) continue;
      } catch { continue; } // unreadable: keepDamagedSave() deals with it
      try {
        this.store.setItem(NEWER_KEY, raw);
        this.newerSaveKept = true;
      } catch { this.blocked = true; }
      return;
    }
  }

  load(fallbackLanguage: Language = 'en'): Profile {
    this.keepNewerSave();
    this.known = this.store.getItem(KEY);
    this.superseded = false;
    const main = this.parse(this.store.getItem(KEY));
    if (main) { this.lastLoadSource = 'main'; return main; }
    const backup = this.parse(this.store.getItem(BACKUP_KEY));
    if (backup) { this.lastLoadSource = 'backup'; return backup; }
    this.lastLoadSource = 'fresh';
    this.keepDamagedSave();
    return defaultProfile(fallbackLanguage);
  }

  /** Neither copy could be read: the raw text is kept, so support or a later version may still recover it. */
  private keepDamagedSave(): void {
    this.damagedSaveKept = false;
    const raw = this.store.getItem(KEY) ?? this.store.getItem(BACKUP_KEY);
    if (!raw || this.newerSaveKept || this.blocked) return;
    try {
      this.store.setItem(DAMAGED_KEY, raw);
      this.damagedSaveKept = true;
    } catch { /* storage is full: the damaged text cannot be kept */ }
  }

  save(profile: Profile): boolean {
    try {
      if (this.blocked) throw new Error('a save from a newer version is in the way');
      const body = JSON.stringify(profile);
      const env: Envelope = { format: 'kzs', version: SAVE_VERSION, savedAt: new Date().toISOString(), checksum: checksum(body), data: JSON.parse(body) };
      const previous = this.store.getItem(KEY);
      if (this.writtenElsewhere(previous)) throw new Error('another window has saved since');
      if (previous && this.parse(previous)) this.store.setItem(BACKUP_KEY, previous);
      const text = JSON.stringify(env);
      this.store.setItem(KEY, text);
      this.known = text;
      return true;
    } catch (e) {
      this.lastError = (e as Error).message;
      return false;
    }
  }

  /** Looks for progress another window has saved since this one last read or wrote. */
  checkSuperseded(): boolean {
    return this.superseded || this.writtenElsewhere(this.store.getItem(KEY));
  }

  private writtenElsewhere(raw: string | null): boolean {
    // Only a save that can be read is worth protecting; a removed or broken one is simply written again.
    if (raw !== this.known && this.parse(raw)) this.superseded = true;
    return this.superseded;
  }

  /** The save as it stands, for the player to keep outside the game. Null before the first one. */
  copy(): string | null {
    return this.store.getItem(KEY);
  }

  /** Erases every copy, those set aside from newer or damaged saves included. */
  reset(): void {
    this.known = null;
    this.superseded = false;
    for (const key of [KEY, BACKUP_KEY, NEWER_KEY, DAMAGED_KEY]) this.store.removeItem(key);
  }
}

/** Fills missing fields with defaults and drops wrong types, so partial or older data loads safely. */
function sanitize(d: Record<string, unknown>): Profile {
  const base = defaultProfile();
  const num = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) ? v : def);
  const count = (v: unknown) => Math.max(0, num(v, 0));
  const range = (v: unknown, def: number, min: number, max: number) => Math.min(max, Math.max(min, num(v, def)));
  const strs = (v: unknown, def: string[]) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : def);
  const s = (d.settings ?? {}) as Partial<Settings>;
  const ds = base.settings;
  return {
    echoes: count(d.echoes),
    totalEchoes: count(d.totalEchoes),
    runs: count(d.runs),
    wins: count(d.wins),
    bestTime: count(d.bestTime),
    totalKills: count(d.totalKills),
    unlockedCharacters: ((list) => (list.includes('char.kaizz') ? list : ['char.kaizz', ...list]))(strs(d.unlockedCharacters, [])),
    constellation: strs(d.constellation, []),
    discoveredSigils: strs(d.discoveredSigils, []),
    discoveredRelics: strs(d.discoveredRelics, []),
    achievements: strs(d.achievements, []),
    history: Array.isArray(d.history) ? d.history.map(sanitizeRecord).filter((r): r is RunRecord => r !== null).slice(-20) : [],
    biomesCleared: unique(strs(d.biomesCleared, []).filter((id) => SEAM_BY_BIOME.has(id))),
    biomeBest: sanitizeBest(d.biomeBest),
    seamsEntered: unique(strs(d.seamsEntered, []).filter((id) => SEAM_BY_BIOME.has(id))),
    hearth: sanitizeHearth(d.hearth),
    newlyBought: strs(d.newlyBought, []).slice(0, 64),
    echoesReturned: count(d.echoesReturned),
    lastCharacter: typeof d.lastCharacter === 'string' && CHARACTER_BY_ID.has(d.lastCharacter) ? d.lastCharacter : null,
    chronicles: sanitizeChronicles(d.chronicles),
    openRun: sanitizeOpenRun(d.openRun),
    arsenal: sanitizeArsenal(d.arsenal),
    // A player from before the hints has learned the game without them.
    lessons: Array.isArray(d.lessons) ? unique(strs(d.lessons, []).filter((id) => (LESSON_IDS as readonly string[]).includes(id))) : count(d.runs) > 0 ? [...LESSON_IDS] : [],
    openingSeen: d.openingSeen === true,
    settings: {
      master: range(s.master, ds.master, 0, 1), music: range(s.music, ds.music, 0, 1), sfx: range(s.sfx, ds.sfx, 0, 1), ui: range(s.ui, ds.ui, 0, 1), ambience: range(s.ambience, ds.ambience, 0, 1),
      mono: typeof s.mono === 'boolean' ? s.mono : ds.mono,
      shake: range(s.shake, ds.shake, 0, 1.5), hitStop: typeof s.hitStop === 'boolean' ? s.hitStop : ds.hitStop,
      damageNumbers: typeof s.damageNumbers === 'boolean' ? s.damageNumbers : ds.damageNumbers,
      uiScale: range(s.uiScale, ds.uiScale, 0.8, 1.5),
      reduceFlashing: typeof s.reduceFlashing === 'boolean' ? s.reduceFlashing : ds.reduceFlashing,
      colorblind: typeof s.colorblind === 'boolean' ? s.colorblind : ds.colorblind,
      castToggle: s.castToggle === true, soundCaptions: s.soundCaptions === true, textScale: range(s.textScale, ds.textScale, 1, 1.3), highContrast: s.highContrast === true,
      quality: QUALITY_PRESETS.includes(s.quality as QualityPreset) ? (s.quality as QualityPreset) : ds.quality,
      // A profile from before the automatic choice keeps the quality it was played with.
      autoQuality: AUTO_QUALITY_STATES.includes(s.autoQuality as AutoQualityState) ? (s.autoQuality as AutoQualityState) : 'off',
      cameraDistance: CAMERA_DISTANCES.includes(s.cameraDistance as CameraDistance) ? (s.cameraDistance as CameraDistance) : ds.cameraDistance,
      resolutionScale: range(s.resolutionScale, ds.resolutionScale, 0.5, 1),
      bloom: typeof s.bloom === 'boolean' ? s.bloom : ds.bloom,
      aimAssist: range(s.aimAssist, ds.aimAssist, 0, 1),
      language: s.language === 'pt' || s.language === 'en' ? s.language : ds.language,
      bindings: sanitizeBindings(s.bindings),
    },
  };
}

/** Every action keeps a list of the right type; a missing or malformed one goes back to its default. */
function sanitizeBindings(v: unknown): Bindings {
  const out = cloneBindings(DEFAULT_BINDINGS);
  const b = (v && typeof v === 'object' ? v : {}) as { keys?: Record<string, unknown>; pad?: Record<string, unknown> };
  for (const a of ACTIONS) {
    const keys = b.keys?.[a];
    const pad = b.pad?.[a];
    if (Array.isArray(keys)) out.keys[a] = keys.filter((x): x is string => typeof x === 'string');
    if (Array.isArray(pad)) out.pad[a] = pad.filter((x): x is number => typeof x === 'number');
  }
  return out;
}

/** A run record as saved, or null when it names no hero. Its optional `loom` is kept only as a list of strings. */
function sanitizeRecord(v: unknown): RunRecord | null {
  if (!v || typeof v !== 'object' || typeof (v as RunRecord).character !== 'string') return null;
  const d = v as RunRecord;
  const number = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
  const r: RunRecord = { character: d.character, victory: d.victory === true, time: number(d.time), kills: number(d.kills), rooms: number(d.rooms), echoes: number(d.echoes), seed: number(d.seed) };
  if (typeof d.floor === 'number' && Number.isFinite(d.floor)) r.floor = d.floor;
  if (Array.isArray(d.loom)) r.loom = d.loom.filter((x): x is string => typeof x === 'string');
  if (d.biome !== undefined && SEAM_BY_BIOME.has(d.biome)) r.biome = d.biome;
  if (d.by !== undefined && ENEMY_BY_ID.has(d.by)) r.by = d.by;
  return r;
}

function unique(list: string[]): string[] {
  return [...new Set(list)];
}

/** Known ids only, each once; expedition counts as whole numbers above zero. */
function sanitizeChronicles(v: unknown): ChroniclesSave {
  const c = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const ids = (key: string, known: (id: string) => boolean) => unique((Array.isArray(c[key]) ? c[key] : []).filter((x): x is string => typeof x === 'string' && known(x)));
  const enemy = (id: string) => ENEMY_BY_ID.has(id);
  const heroRuns: Record<string, number> = {};
  for (const [id, n] of Object.entries((c.heroRuns && typeof c.heroRuns === 'object' ? c.heroRuns : {}) as Record<string, unknown>)) {
    if (CHARACTER_BY_ID.has(id) && typeof n === 'number' && Number.isFinite(n) && n >= 1) heroRuns[id] = Math.floor(n);
  }
  return {
    read: ids('read', (id) => chapterOf(id) !== null),
    seen: ids('seen', (id) => chapterOf(id.split('/')[0]) !== null),
    heroesRevealed: ids('heroesRevealed', (id) => CHARACTER_BY_ID.has(id)),
    bosses: ids('bosses', enemy), creatures: ids('creatures', enemy),
    secrets: ids('secrets', (id) => SEAM_BY_BIOME.has(id)),
    traces: ids('traces', knownNote),
    heroRuns,
  };
}

/** Best times for known biomes only, positive finite seconds. */
function sanitizeBest(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [id, t] of Object.entries(v as Record<string, unknown>)) {
    if (SEAM_BY_BIOME.has(id) && typeof t === 'number' && Number.isFinite(t) && t > 0) out[id] = t;
  }
  return out;
}

/** Known Hearth upgrades only, levels as integers clamped to [0, cap]; level 0 is left out. */
function sanitizeHearth(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [id, level] of Object.entries(v as Record<string, unknown>)) {
    const up = HEARTH_UPGRADE_BY_ID.get(id);
    if (!up || typeof level !== 'number' || !Number.isFinite(level)) continue;
    const n = Math.min(up.costs.length, Math.max(0, Math.floor(level)));
    if (n > 0) out[id] = n;
  }
  return out;
}
