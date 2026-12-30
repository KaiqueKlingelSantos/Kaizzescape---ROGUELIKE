import { afterEach, describe, expect, it } from 'vitest';
import { CHARACTERS } from '../src/data/characters';
import { CONTENT_PT } from '../src/data/contentText';
import { GEAR, getGear } from '../src/data/gear';
import { finalStats, strikeNumbers, type Build } from '../src/sim/attributes';
import { strikeOf, virtuesOf, itemsIn, type GearItem, type WornGear } from '../src/sim/gearItems';
import { compareGear, gearMove, gearName, lineText, partText, sheetRows, STAT_VIEW, statValue } from '../src/ui/gearText';
import { setLanguage } from '../src/ui/i18n';

const piece = (def: string, o: Partial<GearItem> = {}): GearItem => ({ uid: def, def, rarity: getGear(def).legendary ? 'legendary' : 'rare', temper: 0, rolls: [], ...o });
const build = (worn: WornGear = {}, relics: string[] = []): Build => ({ character: CHARACTERS[0], permanent: [], worn, relics, boons: [] });
afterEach(() => setLanguage('en'));

describe('comparing a piece with what is worn', () => {
  it('shows the final numbers before and after, and says which way is better', () => {
    const cmp = compareGear(build(), piece('gear.guardian_plate'));
    const hp = cmp.rows.find((r) => r.stat === 'maxHp')!;
    expect(hp.before).toBe(finalStats(build()).maxHp);
    expect(hp.after).toBe(finalStats(build({ body: piece('gear.guardian_plate') })).maxHp);
    expect(hp.better).toBe(true);
    expect(cmp.rows.find((r) => r.stat === 'moveSpeed')!.better).toBe(false);
    expect(cmp.rows.some((r) => r.stat === 'maxMana')).toBe(false);
    expect(cmp.replaced).toBeUndefined();
  });

  it('a lower cost or wait is better', () => {
    const cost = compareGear(build(), piece('gear.marginalia')).rows.find((r) => r.stat === 'manaCostMul')!;
    expect(cost.after).toBeLessThan(cost.before);
    expect(cost.better).toBe(true);
  });

  it('a weapon is compared by what its strike does, not by the bonus behind it', () => {
    const worn = { weapon: piece('gear.turnkey_blade') };
    const cmp = compareGear(build(worn), piece('gear.needle_pair'));
    const hit = cmp.rows.find((r) => r.stat === 'strikeHit')!;
    const stats = finalStats(build(worn));
    expect(hit.before).toBeCloseTo(strikeNumbers(stats, strikeOf(worn, virtuesOf(itemsIn(worn)))).hit, 6);
    expect(hit.better).toBe(false);
    expect(cmp.rows.find((r) => r.stat === 'strikeRate')!.better).toBe(true);
    expect(cmp.rows.find((r) => r.stat === 'strikeReach')!.better).toBe(false);
    expect(cmp.rows.some((r) => r.stat === 'strikeMul' || r.stat === 'strikeSpeed')).toBe(false);
    expect(cmp.replaced).toBe(worn.weapon);
  });

  it('says which rules come and which go; a rule still asleep does neither', () => {
    const worn = { feet: piece('gear.void_treads') };
    const cmp = compareGear(build(worn), piece('gear.hunter_boots'));
    expect(cmp.gained).toEqual([getGear('gear.hunter_boots').virtueText]);
    expect(cmp.lost).toEqual([getGear('gear.void_treads').virtueText]);
    expect(compareGear(build(worn), piece('gear.hunter_boots', { rarity: 'common' })).gained).toEqual([]);
    // The same piece, better rolled, changes no rule.
    const same = compareGear(build(worn), piece('gear.void_treads', { uid: 'b' }));
    expect([same.gained, same.lost]).toEqual([[], []]);
  });
});

describe('what a named weapon does with its blows', () => {
  it('every weapon that changes its moves says so in both languages, and no other does', () => {
    for (const g of GEAR) {
      expect(Boolean(g.moveText), g.id).toBe(Boolean(g.moves));
      expect(Boolean(CONTENT_PT[g.id]?.move), g.id).toBe(Boolean(g.moves));
      if (!g.moves) continue;
      expect(gearMove(g.id)).toBe(g.moveText);
      setLanguage('pt');
      expect(gearMove(g.id)).toBe(CONTENT_PT[g.id].move);
      setLanguage('en');
    }
    expect(GEAR.filter((g) => g.legendary && g.weapon).every((g) => g.moves)).toBe(true);
  });

  it('the comparison counts it among what comes and goes', () => {
    const axe = piece('gear.last_verdict'), sword = piece('gear.sanguine_edge');
    const cmp = compareGear(build({ weapon: sword }), axe);
    expect(cmp.gained).toContain(gearMove('gear.last_verdict'));
    expect(cmp.lost).toContain(gearMove('gear.sanguine_edge'));
    expect(compareGear(build({ weapon: axe }), piece('gear.last_verdict', { uid: 'other' })).gained).toEqual([]);
  });
});

describe('the words', () => {
  it('a line says how much of what, and whether it helps', () => {
    expect(lineText({ stat: 'strikeMul', op: 'mul', value: 0.14 })).toEqual({ text: '+14% strike damage', good: true });
    expect(lineText({ stat: 'maxHp', op: 'add', value: -5 })).toEqual({ text: '−5 health', good: false });
    expect(lineText({ stat: 'manaCostMul', op: 'mul', value: -0.06 })).toEqual({ text: '−6% mana cost', good: true });
    expect(lineText({ stat: 'critChance', op: 'add', value: 0.04 })).toEqual({ text: '+4% critical chance', good: true });
    expect(lineText({ stat: 'hpRegen', op: 'add', value: 0.5 })).toEqual({ text: '+0.5 health per second', good: true });
    expect(lineText({ stat: 'element.fire', op: 'add', value: 0.08 })).toEqual({ text: '+8% Fire damage', good: true });
  });

  it('every piece and stat has words in both languages, with the decimal mark of each', () => {
    for (const g of GEAR) for (const lang of ['en', 'pt'] as const) {
      setLanguage(lang);
      for (const m of [...g.main, ...g.toll]) expect(lineText(m).text, g.id).toMatch(/^[+−][\d.,]+%? \S/);
      expect(gearName(g.id)).toBe(lang === 'pt' ? CONTENT_PT[g.id]!.name : g.name);
    }
    expect(lineText({ stat: 'hpRegen', op: 'add', value: 0.5 }).text).toBe('+0,5 vida por segundo');
    expect(new Set(STAT_VIEW.map((s) => s.stat)).size).toBe(STAT_VIEW.length);
  });
});

describe('the attributes on the screen', () => {
  it('list what matters, with where each part comes from adding up to the value', () => {
    const worn = { weapon: piece('gear.sanguine_edge'), body: piece('gear.guardian_plate'), ring: piece('gear.duelist_band') };
    const b = build(worn, ['relic.hungering_crown']);
    const rows = sheetRows(b);
    const stats = finalStats(b);
    for (const r of rows) if (!r.stat.startsWith('strike') && !r.stat.startsWith('element.')) {
      expect(r.text, r.stat).toBe(statValue(r.stat, stats[r.stat as keyof typeof stats] as number));
    }
    const hp = rows.find((r) => r.stat === 'maxHp')!;
    expect(hp.parts.map(partText).join('|')).toContain('Guardian Plate');
    // Things that never moved are not shown, except the ones every hero is measured by.
    expect(rows.some((r) => r.stat === 'goldMul')).toBe(false);
    expect(rows.map((r) => r.stat)).toEqual(expect.arrayContaining(['maxHp', 'maxMana', 'strikeHit', 'spellMul', 'critChance', 'moveSpeed']));
  });
});
