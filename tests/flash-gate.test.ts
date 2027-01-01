import { describe, expect, it } from 'vitest';
import { FlashGate } from '../src/core/flashGate';
import { calmShake } from '../src/render/isoCamera';

describe('the red edge of a wounded hero', () => {
  it('lights at once, and then never more than three times in any second however often the hero is hurt', () => {
    const gate = new FlashGate(), lit: number[] = [];
    for (let t = 0; t < 10; t += 1 / 60) if (gate.open(t)) lit.push(t);
    expect(lit[0]).toBe(0);
    for (const t of lit) expect(lit.filter((u) => u >= t && u < t + 1).length).toBeLessThanOrEqual(3);
  });

  it('a blow every half second, the fastest blows can come, lights every time', () => {
    const gate = new FlashGate();
    for (let i = 0; i < 20; i++) expect(gate.open(i * 0.5)).toBe(true);
  });

  it('a new world, whose clock starts again, lights at the first blow', () => {
    const gate = new FlashGate();
    gate.open(500);
    gate.reset();
    expect(gate.open(0.1)).toBe(true);
  });
});

it('"Reduce flashing" softens the shake the player chose, and never makes it stronger', () => {
  expect(calmShake(1, false)).toBe(1);
  expect(calmShake(1, true)).toBeLessThanOrEqual(0.5);
  expect(calmShake(0, true)).toBe(0);
  expect(calmShake(1.5, true)).toBeLessThan(1);
});
