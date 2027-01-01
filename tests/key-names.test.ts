import { describe, expect, it } from 'vitest';
import { RARITIES } from '../src/data/sigils';
import { keyLabel } from '../src/input/input';
import { decimal, setLanguage, t } from '../src/ui/i18n';
import { rarityPip } from '../src/ui/widgets';

/** KZS-016: nothing on a key or a chip stays in English when the game is in Portuguese. */
describe('small names in each language', () => {
  it('a fraction with a comma in Portuguese, whoever writes it', () => {
    setLanguage('pt');
    expect([decimal(0.28, 2), decimal(2.5, 2), decimal(6, 1), decimal(6, 1, false)]).toEqual(['0,28', '2,5', '6', '6,0']);
    expect(t('loom.delay', { n: 0.25 })).toBe('0,25 s de atraso');
    setLanguage('en');
    expect(decimal(0.28, 2)).toBe('0.28');
  });

  it('keys whose name is a word', () => {
    const codes = ['Mouse0', 'Mouse1', 'Mouse2', 'Space', 'ShiftRight'];
    for (const c of codes) expect(keyLabel(c, 'pt'), c).not.toBe(keyLabel(c, 'en'));
    expect(keyLabel('Space', 'pt')).toBe('Espaço');
    for (const c of ['KeyQ', 'Digit1', 'ShiftLeft', 'Escape']) expect(keyLabel(c, 'pt')).toBe(keyLabel(c, 'en'));
  });

  it('the letter of a rarity is the first of its name, each one different', () => {
    for (const [lang, letters] of [['en', 'CUREL'], ['pt', 'CIRÉL']] as const) {
      setLanguage(lang);
      expect(RARITIES.map(rarityPip).join('')).toBe(letters);
    }
    setLanguage('en');
  });
});
