import { describe, expect, it } from 'vitest';
import { codeToSeed, deriveSeed, Rng, seedToCode, streamFor } from '../src/core/rng';

describe('Rng', () => {
  it('is deterministic for a seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 1000; i++) expect(a.nextU32()).toBe(b.nextU32());
  });

  it('streams are independent and stable', () => {
    expect(deriveSeed(7, 'loot')).not.toBe(deriveSeed(7, 'graph'));
    expect(streamFor(7, 'loot').next()).toBe(streamFor(7, 'loot').next());
  });

  it('state round-trips (needed for run resume)', () => {
    const a = new Rng(99);
    a.next();
    const state = a.getState();
    const b = new Rng(1);
    b.setState(state);
    for (let i = 0; i < 100; i++) expect(b.nextU32()).toBe(a.nextU32());
  });

  it('distribution is roughly uniform', () => {
    const r = new Rng(5);
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 100_000; i++) buckets[Math.floor(r.next() * 10)]++;
    for (const b of buckets) expect(b / 100_000).toBeCloseTo(0.1, 1);
  });

  it('weightedIndex respects weights', () => {
    const r = new Rng(8);
    const counts = [0, 0, 0];
    for (let i = 0; i < 60_000; i++) counts[r.weightedIndex([1, 2, 0])]++;
    expect(counts[2]).toBe(0);
    expect(counts[1] / counts[0]).toBeCloseTo(2, 0);
  });

  it('seed codes round-trip', () => {
    expect(codeToSeed(seedToCode(123456789))).toBe(123456789);
  });
});
