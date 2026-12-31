import { describe, expect, it } from 'vitest';
import { clearOfHero } from '../src/ui/damageNumbers';

/** On the screen, in pixels: y grows downward. */
const HERO = { x: 640, top: 340, bottom: 430, halfWidth: 26 };

describe('a reaction names itself beside or above the hero, never over them (ART-5)', () => {
  it('a name that would cover the hero stands just over the head', () => {
    const y = clearOfHero(660, 380, 120, 28, HERO);
    expect(y + 14).toBeLessThan(HERO.top);
    expect(y + 14).toBeGreaterThan(HERO.top - 12);
  });

  it('one beside, above or below them stays where the reaction was', () => {
    expect(clearOfHero(760, 380, 120, 28, HERO)).toBe(380);
    expect(clearOfHero(640, 300, 120, 28, HERO)).toBe(300);
    expect(clearOfHero(640, 470, 120, 28, HERO)).toBe(470);
  });

  it('rises without a jump once it is over the head', () => {
    let last = clearOfHero(640, 400, 120, 28, HERO);
    for (let y = 399; y > 280; y--) {
      const at = clearOfHero(640, y, 120, 28, HERO);
      expect(last - at).toBeLessThanOrEqual(1);
      expect(at).toBeLessThanOrEqual(last);
      last = at;
    }
  });
});
