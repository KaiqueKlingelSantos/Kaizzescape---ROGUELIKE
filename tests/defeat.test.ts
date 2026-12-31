import { afterEach, describe, expect, it } from 'vitest';
import { ANSWERS, ATTACK_TEXT } from '../src/data/attackText';
import { BIOMES } from '../src/data/biomes';
import { CONTENT_PT } from '../src/data/contentText';
import { ENEMIES } from '../src/data/enemies';
import { PROPS } from '../src/data/props';
import type { Wound } from '../src/sim/types';
import { defeatCause } from '../src/ui/defeat';
import { LEFT_BLOWS } from './helpers';
import { setLanguage } from '../src/ui/i18n';

/** What the defeat screen says (docs/quality-audit/AUDITORIA.md, O3: "Toda derrota mostra a causa"). */

const wound = (w: Partial<Wound>): Wound => ({ cause: null, by: null, attack: null, element: null, ...w });
const LANGS = ['en', 'pt'] as const;
const TRAITS = (['wick', 'trail', 'echo'] as const).map((t) => `trait.${t}`);
const hurting = [...ENEMIES.flatMap((d) => d.attacks.filter((a) => a.damage > 0).map((a) => [d.id, a.id] as const)), ...TRAITS.map((t) => ['enemy.barkhide', t] as const), ...Object.entries(LEFT_BLOWS).map(([atk, by]) => [by, atk] as const)];

afterEach(() => setLanguage('en'));

describe('The cause of a defeat', () => {
  it.each(hurting)('%s, %s has a name and an answer in both languages', (by, attack) => {
    expect(ATTACK_TEXT[attack], attack).toBeTruthy();
    expect(CONTENT_PT[attack]?.name, attack).toBeTruthy();
    const said = LANGS.map((l) => { setLanguage(l); return defeatCause(wound({ cause: 'enemy', by, attack }))!; });
    for (const c of said) {
      expect(c.who.length).toBeGreaterThan(2);
      expect(c.how!.length).toBeGreaterThan(2);
      expect(c.answer.length).toBeGreaterThan(15);
    }
    expect(said[0].how).not.toBe(said[1].how);
    expect(said[0].answer).not.toBe(said[1].answer);
  });

  it('no attack text is left without an attack', () => {
    const ids = new Set([...ENEMIES.flatMap((d) => d.attacks.map((a) => a.id)), ...TRAITS, ...Object.keys(LEFT_BLOWS)]);
    for (const id of Object.keys(ATTACK_TEXT)) expect(ids.has(id), id).toBe(true);
    const used = new Set(Object.values(ATTACK_TEXT).map((x) => x.answer));
    for (const a of ANSWERS) expect(used.has(a) || a.startsWith('left_') || a === 'ground' || a === 'object', a).toBe(true);
  });

  it.each(['fire', 'poison', 'blood'] as const)('a lingering %s names itself and who left it', (element) => {
    for (const l of LANGS) {
      setLanguage(l);
      const c = defeatCause(wound({ cause: 'status', by: 'enemy.sporecaster', attack: 'atk.spore_volley', element }))!;
      expect(c.how).toContain(l === 'pt' ? CONTENT_PT['enemy.sporecaster'].name : 'Sporecaster');
      expect(c.answer.length).toBeGreaterThan(15);
    }
  });

  it('the ground of each world has a name in both languages', () => {
    for (const b of BIOMES.filter((x) => x.hazard.dps > 0)) {
      const [en, pt] = LANGS.map((l) => { setLanguage(l); return defeatCause(wound({ cause: 'hazard', by: b.id }))!.who; });
      expect(en).toBe(b.hazard.name);
      expect(pt, b.id).not.toBe(en);
    }
  });

  it('an object that burst is named', () => {
    setLanguage('pt');
    for (const p of PROPS) expect(defeatCause(wound({ cause: 'object', by: p.id }))!.who).toBe(CONTENT_PT[p.id].name);
  });

  it('says nothing when nothing is known, rather than guessing', () => {
    expect(defeatCause(wound({}))).toBeNull();
    expect(defeatCause(wound({ cause: 'enemy', by: 'enemy.unknown' }))).toBeNull();
  });
});
