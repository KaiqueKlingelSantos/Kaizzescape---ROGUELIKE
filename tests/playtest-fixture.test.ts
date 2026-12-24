import { expect, it } from 'vitest';
import { SCHEMA_VERSION, emptyTime, readSession, type RunEntry, type SessionRecord } from '../src/playtest/schema';
import type { PlaytestKv } from '../src/playtest/store';

/** SYNTHETIC records for tests only: invented numbers, never loaded by the dashboard. */
export function fakeRun(over: Partial<RunEntry> = {}): RunEntry {
  return {
    id: `run-${++serial}`, number: 1, attempt: 1, hero: 'char.kaizz', biome: 'biome.forgotten_forest', traversal: false,
    startedAt: '2026-01-01T10:00:00.000Z', endedAt: '2026-01-01T10:10:00.000Z', result: 'victory', reason: null,
    activeSeconds: 600, wallSeconds: 620, simSeconds: 500, floorsReached: 1, floorsTotal: 1, rooms: [], kills: 30, elites: 1, bosses: [], relics: [], sigils: [], loom: [],
    fusions: [], paths: [], offers: [], shopPurchases: 0, secrets: 0, flawlessRooms: 0, revives: 0, damage: [], defeat: null,
    context: { heroes: 1, biomesOpen: 1, constellation: 0, hearthLevels: 0, clearedBefore: false }, ...over,
  };
}
let serial = 0;

export function fakeSession(over: Partial<SessionRecord> = {}): SessionRecord {
  return {
    v: SCHEMA_VERSION, id: `session-${++serial}`, participant: 'p1', group: 'A', build: 'human', gameVersion: '0.1.0', startedAt: '2026-01-01T10:00:00.000Z',
    revision: 1, end: 'closed', clean: true, device: { platform: 'desktop', width: 1920, height: 1080, pixelRatio: 1 }, settings: { quality: 'medium', locale: 'pt', uiScale: 1 },
    inputs: ['kbm'], time: emptyTime(), runs: [], unlocks: [], progress: null, roomsTrimmed: false, ...over,
  };
}

/** Storage with a quota in characters, like the browser's. */
export class FakeKv implements PlaytestKv {
  readonly data = new Map<string, string>();
  writes = 0;
  constructor(public quota = Infinity) {}
  keys(): string[] { return [...this.data.keys()]; }
  getItem(k: string): string | null { return this.data.get(k) ?? null; }
  setItem(k: string, v: string): void {
    let used = v.length;
    for (const [key, val] of this.data) if (key !== k) used += val.length;
    if (used > this.quota) throw new DOMException('full', 'QuotaExceededError');
    this.writes++;
    this.data.set(k, v);
  }
  removeItem(k: string): void { this.data.delete(k); }
}

// The other playtest tests import this file: its own check runs only here.
if (expect.getState().testPath?.endsWith('playtest-fixture.test.ts')) {
  it('the synthetic fixture is a valid record', () => {
    const s = fakeSession({ runs: [fakeRun()] });
    expect(readSession(structuredClone(s))).toEqual(s);
  });
}
