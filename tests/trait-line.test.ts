import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from '../src/ui/i18n';
import { threadsLine } from '../src/ui/hudText';

afterEach(() => setLanguage('en'));

describe("Kaizz's threads in the HUD (KZS-101)", () => {
  it('never announces a cut of nothing', () => {
    expect(threadsLine(1, 0)).toBe('1 on the floor');
    expect(threadsLine(0, 0)).toBe('');
  });

  it('names the threads, the cut, or both', () => {
    expect(threadsLine(2, 0.16)).toBe('2 on the floor · next recharge −16%');
    expect(threadsLine(0, 0.08)).toBe('next recharge −8%');
    setLanguage('pt');
    expect(threadsLine(2, 0.16)).toBe('2 no chão · próxima recarga −16%');
  });
});
