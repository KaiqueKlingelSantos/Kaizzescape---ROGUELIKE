import { BIOME_BY_ID } from '../data/biomes';
import { CHARACTER_BY_ID } from '../data/characters';
import { ENEMY_BY_ID } from '../data/enemies';
import { RELICS } from '../data/relics';
import type { FloorPlan } from '../data/runPlan';
import { SIGIL_PATHS } from '../data/sigilPaths';
import { knownNote } from '../data/traces';
import { SIGIL_BY_ID } from '../data/sigils';
import { GEAR_SLOTS, getGear } from '../data/gear';
import { savedGear, type GearItem, type WornGear } from '../sim/gearItems';

/**
 * A journey that was left before it ended (UX-2). It lives inside the profile, so that being paid and being closed are
 * one write: a journey can never be paid twice, or lost between two files.
 *
 * `start` is the run as the current floor began: "Continue" builds the same floor from it. `now` is what it had earned
 * at the last room cleared: paid when the player gives the journey up instead.
 */
export interface OpenRun {
  start: SavedRun;
  startNotes: SavedNotes;
  now: SavedRun;
  nowNotes: SavedNotes;
  /** The last floor's boss had fallen: only the walk to the portal was missing, so it is paid as a win. */
  won: boolean;
}

/**
 * Everything of a RunState (sim/run.ts) that is not derived from the profile or the catalogs. Ids and numbers only.
 * Boons and a severed slot are left out: they never outlive a floor.
 */
export interface SavedRun {
  seed: number;
  character: string;
  plan: FloorPlan[];
  rng: [number, number, number, number];
  explore: boolean;
  riftOpen: boolean;
  /** Played on a typed seed: it pays nothing. */
  retraced: boolean;
  gold: number;
  bag: string[];
  loom: Array<string | null>;
  relics: string[];
  paths: string[];
  fusionsMade: string[];
  bossesDefeated: string[];
  eventsSeen: string[];
  /** What was worn, carried and found. `rng` is null for a journey left before there was any gear. */
  gear: { worn: WornGear; pack: GearItem[]; found: string[]; rng: [number, number, number, number] | null; serial: number };
  startSigils: number;
  startRelics: number;
  carryHp: number | null;
  counts: Record<RunCount, number>;
}

/** Plain counters copied as they are. */
export const RUN_COUNTS = ['revivesUsed', 'kills', 'elitesKilled', 'roomsCleared', 'reactions', 'damageDealt', 'firstBossTime', 'floorIndex', 'floorsCleared', 'fusionCatalysts', 'bonusEchoes', 'echoesLost', 'time'] as const;
export type RunCount = (typeof RUN_COUNTS)[number];

/** The facts the run tracker (app/runTracker.ts) collects beside the run. */
export interface SavedNotes {
  secretsFound: number;
  flawlessRooms: number;
  shrinesAccepted: number;
  maxGold: number;
  loomFilled: boolean;
  creatures: string[];
  bosses: string[];
  secretBiomes: string[];
  traces: string[];
}

const PATH_IDS = new Set(SIGIL_PATHS.map((p) => p.id));
const RELIC_IDS = new Set(RELICS.map((r) => r.id));
type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {});
const num = (v: unknown, def = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : def);
const count = (v: unknown): number => Math.max(0, num(v));
const ids = (v: unknown, known: (id: string) => boolean): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && known(x)) : []);

function savedRunGear(v: unknown): SavedRun['gear'] {
  const d = obj(v);
  const seen = new Set<string>();
  const once = (x: unknown): GearItem | null => {
    const it = savedGear(x);
    if (!it || seen.has(it.uid)) return null;
    seen.add(it.uid);
    return it;
  };
  const worn: WornGear = {};
  for (const slot of GEAR_SLOTS) {
    const it = once(obj(d.worn)[slot]);
    if (it && getGear(it.def).slot === slot) worn[slot] = it;
  }
  const pack = (Array.isArray(d.pack) ? d.pack : []).flatMap((x) => once(x) ?? []);
  const rng = Array.isArray(d.rng) && d.rng.length === 4 ? (d.rng.map((x) => num(x) >>> 0) as [number, number, number, number]) : null;
  return { worn, pack, found: ids(d.found, (id) => seen.has(id)), rng, serial: Math.floor(count(d.serial)) };
}

function savedRun(v: unknown): SavedRun | null {
  const d = obj(v);
  const plan = (Array.isArray(d.plan) ? d.plan : []) as FloorPlan[];
  const rng = Array.isArray(d.rng) ? d.rng.map((x) => num(x) >>> 0) : [];
  const counts = Object.fromEntries(RUN_COUNTS.map((k) => [k, k === 'firstBossTime' ? num(obj(d.counts)[k], -1) : count(obj(d.counts)[k])])) as Record<RunCount, number>;
  // Without a hero, a floor to stand on or its dice there is no journey to go back to.
  if (typeof d.character !== 'string' || !CHARACTER_BY_ID.has(d.character) || rng.length !== 4 || !Array.isArray(d.loom)) return null;
  if (!plan.length || !plan.every((f) => f && BIOME_BY_ID.get(f.biomeId)?.implemented && (f.kind === 'floor' || f.kind === 'heart')) || !Number.isInteger(counts.floorIndex) || counts.floorIndex >= plan.length) return null;
  const sigil = (id: string) => SIGIL_BY_ID.has(id);
  return {
    seed: num(d.seed) >>> 0, character: d.character,
    plan: plan.map((f) => ({ biomeId: f.biomeId, kind: f.kind, ...(typeof f.tier === 'number' ? { tier: f.tier } : {}) })),
    rng: rng as SavedRun['rng'], explore: d.explore === true, riftOpen: d.riftOpen === true, retraced: d.retraced === true, gold: count(d.gold),
    // A sigil or relic that a later version removed leaves its place empty.
    bag: ids(d.bag, sigil), loom: d.loom.map((x) => (typeof x === 'string' && sigil(x) ? x : null)), relics: ids(d.relics, (id) => RELIC_IDS.has(id)),
    paths: ids(d.paths, (id) => PATH_IDS.has(id)), fusionsMade: ids(d.fusionsMade, sigil),
    bossesDefeated: ids(d.bossesDefeated, (id) => ENEMY_BY_ID.has(id)), eventsSeen: ids(d.eventsSeen, () => true),
    gear: savedRunGear(d.gear),
    startSigils: count(d.startSigils), startRelics: count(d.startRelics), carryHp: typeof d.carryHp === 'number' && d.carryHp > 0 ? d.carryHp : null, counts,
  };
}

function savedNotes(v: unknown): SavedNotes {
  const d = obj(v);
  const enemy = (id: string) => ENEMY_BY_ID.has(id);
  return {
    secretsFound: count(d.secretsFound), flawlessRooms: count(d.flawlessRooms), shrinesAccepted: count(d.shrinesAccepted), maxGold: count(d.maxGold),
    loomFilled: d.loomFilled === true, creatures: ids(d.creatures, enemy), bosses: ids(d.bosses, enemy), secretBiomes: ids(d.secretBiomes, (id) => BIOME_BY_ID.has(id)),
    traces: ids(d.traces, knownNote),
  };
}

/** What a save says about an open journey; anything that no longer makes a playable run is dropped, never a crash. */
export function sanitizeOpenRun(v: unknown): OpenRun | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as Raw;
  const start = savedRun(d.start);
  const now = savedRun(d.now);
  if (!start || !now) return null;
  return { start, startNotes: savedNotes(d.startNotes), now, nowNotes: savedNotes(d.nowNotes), won: d.won === true };
}
