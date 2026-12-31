import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTENT_PT } from '../src/data/contentText';
import { HEARTH_UPGRADES } from '../src/data/hearth';
import { CONSTELLATION } from '../src/meta/progression';
import { ICON_KEYS, iconKeyForSigil } from '../src/ui/icons';
import { STRING_TABLES } from '../src/ui/i18n';
import { NODE_SIGN } from '../src/ui/sanctum';
import { getSigil } from '../src/data/sigils';

/**
 * One rule, one word (docs/quality-audit/GLOSSARIO.md). A player who reads "carga de investida" on a relic, "Esquiva" on the button and
 * "avanço" in the lesson has met three abilities; there is one. Words of the workshop never reach the player either.
 */
type Row = [where: string, text: string];
const ui = (lang: 'en' | 'pt'): Row[] => Object.entries(STRING_TABLES[lang]);
const content: Row[] = Object.entries(CONTENT_PT).flatMap(([id, c]) => Object.entries(c).filter(([, v]) => typeof v === 'string').map(([k, v]): Row => [`${id}.${k}`, v as string]));
const PT: Row[] = [...ui('pt'), ...content];
const found = (rows: Row[], word: RegExp) => rows.filter(([, text]) => word.test(text)).map(([where, text]) => `${where}: ${text}`);

describe('the words of the game (UX-9)', () => {
  it('the workshop stays out of sight, in both languages', () => {
    expect(found([...ui('en'), ...PT], /vertical slice|\bbuild \{|placeholder|\bdebug\b|prototyp|protótipo/i)).toEqual([]);
  });

  it('a run is a "jornada" in Portuguese', () => {
    expect(found(PT, /(?<!\{)\bruns?\b/i)).toEqual([]);
  });

  it('the hero has one dash: "esquiva"', () => {
    // "Investida" and "avançar" belong to what enemies do.
    const hero = PT.filter(([where]) => !/^(atk|enemy|boss|answer|defeat|hazard)\./.test(where));
    expect(found(hero, /investida|\bavanço|\bdash\b|arrancada/i)).toEqual([]);
    expect(found(PT.filter(([where]) => /^(relic|node|gear|trait|syn|ach)\./.test(where)), /investi|avanç/i)).toEqual([]);
  });

  it('"Santuário" is the place of the Constellation; what takes blood is an "altar"', () => {
    const elsewhere = PT.filter(([where]) => !/^(menu\.sanctum|sanctum\.|result\.|toast\.sanctum|hearth\.)/.test(where));
    expect(found(elsewhere, /santuário/i)).toEqual([]);
    expect(STRING_TABLES.pt['room.event']).toBe('Altar');
  });
});

describe('a sign for each thing (UX-10)', () => {
  const own = (id: string) => (ICON_KEYS.includes(id) ? id : undefined);

  it('every upgrade of the forge and of the peddler has an icon that nothing else there wears', () => {
    const signs = HEARTH_UPGRADES.map((u) => own(u.id));
    expect(signs).not.toContain(undefined);
    expect(new Set(signs).size).toBe(HEARTH_UPGRADES.length);
  });

  it('every star of the Constellation shows what it gives', () => {
    const signs = CONSTELLATION.map((n) => (n.unlockSigils ? iconKeyForSigil(getSigil(n.unlockSigils[0])) : NODE_SIGN[n.id]));
    expect(signs.filter((s) => !s || !ICON_KEYS.includes(s))).toEqual([]);
    const traits = CONSTELLATION.filter((n) => !n.unlockSigils).map((n) => NODE_SIGN[n.id]);
    expect(new Set(traits).size).toBe(traits.length);
  });

  it('the names under the stars have room', () => {
    // A name is at most about 15 % of the sky wide and stands 7 % under its star; two stars closer than that in both directions would write over each other.
    for (const a of CONSTELLATION) for (const b of CONSTELLATION) if (a.id < b.id) expect(Math.abs(a.x - b.x) >= 14 || Math.abs(a.y - b.y) >= 14, `${a.id} and ${b.id}`).toBe(true);
  });

  it('the keepers have faces', () => {
    for (const who of ['garrow', 'sel']) expect(existsSync(`public/portraits/${who}.png`), who).toBe(true);
  });
});
