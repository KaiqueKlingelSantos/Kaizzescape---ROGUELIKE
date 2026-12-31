import { describe, expect, it } from 'vitest';
import { onlyTouch } from '../src/ui/notice';

/** PRF-5: whoever cannot play is told before the first screen; whoever can is never stopped. */
describe('a screen that can only be touched', () => {
  it.each([
    ['a phone', { fine: false, coarse: true, pads: 0 }, true],
    ['a phone with a controller', { fine: false, coarse: true, pads: 1 }, false],
    ['a tablet with a mouse', { fine: true, coarse: true, pads: 0 }, false],
    ['a laptop whose screen also takes touch', { fine: true, coarse: true, pads: 0 }, false],
    ['a computer', { fine: true, coarse: false, pads: 0 }, false],
    ['a machine that says nothing of its pointers', { fine: false, coarse: false, pads: 0 }, false],
  ])('%s', (_, pointers, told) => expect(onlyTouch(pointers)).toBe(told));
});
