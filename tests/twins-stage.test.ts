import { expect, it } from 'vitest';
import { BOSS_RULES } from '../src/data/balance';
import { lightsLit } from '../src/render/bosses/twinsStage';

it('one light a second counts a sister back: none as she goes out, one short of all just before she returns', () => {
  const w = BOSS_RULES.waxTwins.snuffWindow;
  expect(lightsLit(w)).toBe(0);
  for (let s = 1; s < w; s++) expect(lightsLit(w - s)).toBe(s);
  expect(lightsLit(0.01)).toBe(w - 1);
  expect(lightsLit(0)).toBe(w);
});
