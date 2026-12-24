import type { KeyValueStore } from '../save/save';
import { readConsent, type ConsentRecord } from './consent';
import { GROUP_CODES, MILESTONES, readSession, SCHEMA_VERSION, type GroupCode, type Milestone, type SessionRecord } from './schema';

/**
 * Playtest storage: its own keys, never the save's. One small index (consent, the participant's counters) and one key
 * per session, so a checkpoint rewrites the current session only. Bounded far below the browser's quota, because the
 * save shares it: when space runs out it is the playtest data that gives way.
 */
export interface PlaytestKv extends KeyValueStore {
  keys(): string[];
}

export const PREFIX = 'kaizzescape.playtest.';
const INDEX = `${PREFIX}index`;
const SESSION = `${PREFIX}s.`;

/**
 * Cap for all sessions, in characters (browsers allow about 5 million per site; each takes two bytes). One expedition
 * of the autopilot measures about 2,000 characters and a Traversal 7,300 (docs/playtest/QA_REPORT.md), so this holds some 400
 * expeditions.
 */
export const MAX_CHARS = 1_000_000;

/** A participant's counters across sessions. They outlive trimmed sessions. */
export interface Ledger {
  participant: string;
  group: GroupCode | null;
  /** The profile has only been played while recording, from its first run. */
  clean: boolean;
  /** `Profile.runs` when last seen: a different number at the next boot means it was played elsewhere. */
  profileRuns: number;
  activeSeconds: number;
  runs: number;
  /** Attempts per biome id, and per 'traversal'. */
  attempts: Record<string, number>;
  bosses: string[];
  milestones: Record<Milestone, number | null>;
}

export function newLedger(participant: string, clean: boolean, group: GroupCode | null = null): Ledger {
  const milestones = {} as Ledger['milestones'];
  for (const m of MILESTONES) milestones[m] = null;
  return { participant, group, clean, profileRuns: 0, activeSeconds: 0, runs: 0, attempts: {}, bosses: [], milestones };
}

export interface StoreIndex {
  consent: ConsentRecord | null;
  ledger: Ledger | null;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

function readLedger(v: unknown): Ledger | null {
  const r = v as Partial<Ledger> | null;
  if (typeof r !== 'object' || r === null || typeof r.participant !== 'string' || !r.participant) return null;
  const out = newLedger(r.participant, r.clean === true, GROUP_CODES.includes(r.group as GroupCode) ? r.group : null);
  out.profileRuns = num(r.profileRuns);
  out.activeSeconds = num(r.activeSeconds);
  out.runs = num(r.runs);
  for (const [k, n] of Object.entries(r.attempts ?? {})) out.attempts[k] = num(n);
  out.bosses = Array.isArray(r.bosses) ? r.bosses.filter((x) => typeof x === 'string') : [];
  for (const m of MILESTONES) out.milestones[m] = typeof r.milestones?.[m] === 'number' ? num(r.milestones[m]) : null;
  return out;
}

/** Hundredths of a second are plenty, and long fractions would triple the size. */
const round = (_k: string, v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);

export class PlaytestStore {
  /** Sessions dropped on this device to stay under the cap. */
  trimmed = 0;
  /** The index was written by a newer version: nothing is written over it. */
  readonly blocked: boolean;
  private readonly initial: StoreIndex;
  /** Characters used by every session but the one being recorded, and the key they were measured for. */
  private others = 0;
  private measuredFor = '';

  constructor(private readonly kv: PlaytestKv, private readonly maxChars = MAX_CHARS) {
    let raw: { v?: unknown; consent?: unknown; ledger?: unknown; trimmed?: unknown } = {};
    try { raw = JSON.parse(kv.getItem(INDEX) ?? '{}') ?? {}; } catch { /* damaged: the player is asked again */ }
    this.blocked = typeof raw.v === 'number' && raw.v > SCHEMA_VERSION;
    this.trimmed = num(raw.trimmed);
    this.initial = this.blocked ? { consent: null, ledger: null } : { consent: readConsent(raw.consent), ledger: readLedger(raw.ledger) };
  }

  /** The index as it was when the store was opened. */
  index(): StoreIndex {
    return this.initial;
  }

  writeIndex(index: StoreIndex): boolean {
    return this.put(INDEX, JSON.stringify({ v: SCHEMA_VERSION, trimmed: this.trimmed, ...index }, round), null);
  }

  /** Writes one session, trimming older ones when the cap or the browser's quota is reached. */
  saveSession(s: SessionRecord): boolean {
    const key = sessionKey(s);
    let text = JSON.stringify(s, round);
    if (text.length > this.maxChars) text = this.withoutOldRooms(s);
    // The other sessions do not change while this one records: they are measured once, not on every checkpoint.
    if (this.measuredFor !== key) {
      this.measuredFor = key;
      this.others = this.sessionKeys().reduce((n, k) => n + (k === key ? 0 : this.kv.getItem(k)?.length ?? 0), 0);
    }
    if (this.others + text.length > this.maxChars) {
      for (const k of this.sessionKeys()) {
        if (this.others + text.length <= this.maxChars) break;
        if (k !== key) this.drop(k);
      }
    }
    return this.put(key, text, key);
  }

  /** Every readable session, oldest first. */
  sessions(): SessionRecord[] {
    const out: SessionRecord[] = [];
    for (const k of this.sessionKeys()) {
      try {
        const s = readSession(JSON.parse(this.kv.getItem(k) ?? 'null'));
        if (s) out.push(s);
      } catch { /* damaged: skipped, and trimmed first because its key still sorts by date */ }
    }
    return out;
  }

  /** Removes every session. The index stays: the caller rewrites it without the participant. */
  clear(): void {
    for (const k of this.sessionKeys()) this.kv.removeItem(k);
    this.trimmed = 0;
  }

  /** The key starts with the session's date, so sorting the keys sorts the sessions without reading them. */
  private sessionKeys(): string[] {
    return this.kv.keys().filter((k) => k.startsWith(SESSION)).sort();
  }

  private drop(key: string): void {
    this.others -= this.kv.getItem(key)?.length ?? 0;
    this.kv.removeItem(key);
    this.trimmed++;
  }

  /** Writes, freeing old sessions one by one while the browser reports no space. Any other error frees nothing. */
  private put(key: string, text: string, keep: string | null): boolean {
    if (this.blocked) return false;
    const spare = this.sessionKeys().filter((k) => k !== keep);
    for (let i = 0; ; i++) {
      try {
        this.kv.setItem(key, text);
        return true;
      } catch (e) {
        if (i >= spare.length || !/quota/i.test((e as Error).name)) return false;
        this.drop(spare[i]);
      }
    }
  }

  /** The record without the room lists of its first runs, as many as needed to fit. The live record is not changed. */
  private withoutOldRooms(s: SessionRecord): string {
    const slim: SessionRecord = { ...s, roomsTrimmed: true, runs: [...s.runs] };
    let text = '';
    for (let i = 0; i < slim.runs.length; i++) {
      slim.runs[i] = { ...slim.runs[i], rooms: [] };
      text = JSON.stringify(slim, round);
      if (text.length <= this.maxChars) break;
    }
    return text;
  }
}

function sessionKey(s: SessionRecord): string {
  return `${SESSION}${s.startedAt}.${s.id}`;
}
