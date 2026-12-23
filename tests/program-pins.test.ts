import { describe, expect, it } from 'vitest';
import { ProgramPins } from '../src/render/programPins';

// three.js deletes a shader program with its last material. The Hearth, a sculpted floor and an older floor share few
// programs, so every change deleted some and the way back compiled them again (soak: 12 entering the Hearth).
describe('program pins', () => {
  it('takes one lasting use of each program, once', () => {
    const pins = new ProgramPins();
    const a = { usedTimes: 2 };
    const b = { usedTimes: 1 };
    pins.keep([a]);
    pins.keep([a, b]);
    expect([a.usedTimes, b.usedTimes, pins.count]).toEqual([3, 2, 2]);
    // A floor that releases its materials leaves the pin.
    a.usedTimes -= 2;
    expect(a.usedTimes).toBe(1);
  });

  it('accepts a renderer that lists no programs yet', () => {
    const pins = new ProgramPins();
    pins.keep(null);
    expect(pins.count).toBe(0);
  });
});
