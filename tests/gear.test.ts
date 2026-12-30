import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { CONTENT_PT } from '../src/data/contentText';
import { CHARACTERS } from '../src/data/characters';
import { AFFIX_BY_ID, AFFIXES, GEAR, GEAR_LOOT, GEAR_SLOTS, LEAST_TAKEN, NO_VIRTUES, RARITY_POWER, STAT_LIMITS, WEAPON_CLASSES, type GearSource } from '../src/data/gear';
import { comboTime, MOVESETS, type Moveset } from '../src/data/movesets';
import { HEARTH_UPGRADES } from '../src/data/hearth';
import { applyModifiers, RELICS, relicModifiers, type StatKey, type StatModifier } from '../src/data/relics';
import { RARITIES } from '../src/data/sigils';
import { CONSTELLATION } from '../src/meta/progression';
import { attributeSheet, limitStats, takenShare, type StatSource } from '../src/sim/attributes';
import { gearModifiers, itemsIn, rollGear, virtuesOf, type GearItem } from '../src/sim/gearItems';
import { RunState } from '../src/sim/run';
import { SINGLE_FOREST } from './helpers';

const item = (def: string, o: Partial<GearItem> = {}): GearItem => ({ uid: o.uid ?? def, def, rarity: 'common', temper: 0, rolls: [], ...o });
const run = (hero = 'char.kaizz') => new RunState(7, hero, [], [], 0, SINGLE_FOREST);

describe('gear catalog', () => {
  it('fills every slot and every kind of weapon, each with one named piece', () => {
    for (const slot of GEAR_SLOTS) expect(GEAR.filter((g) => g.slot === slot && !g.legendary).length, slot).toBeGreaterThanOrEqual(2);
    for (const c of WEAPON_CLASSES) expect(GEAR.filter((g) => g.weapon === c && g.legendary).length, c).toBe(1);
    for (const g of GEAR) expect(!!g.weapon, g.id).toBe(g.slot === 'weapon');
    expect(new Set(GEAR.map((g) => g.id)).size).toBe(GEAR.length);
  });

  it('gives and takes: every piece has a gift, a price and a rule no other piece has', () => {
    const rules = new Set<string>();
    for (const g of GEAR) {
      expect(g.main.length, g.id).toBeGreaterThan(0);
      expect(g.toll.length, g.id).toBe(1);
      const v = Object.entries(g.virtue);
      expect(v.length, g.id).toBeGreaterThan(0);
      for (const [k, n] of v) {
        expect(k in NO_VIRTUES, `${g.id} ${k}`).toBe(true);
        expect(n, `${g.id} ${k}`).toBeGreaterThan(0);
        expect(rules.has(k), `${g.id} repeats ${k}`).toBe(false);
        rules.add(k);
      }
    }
    // And no rule is written that no piece has.
    expect([...rules].sort()).toEqual(Object.keys(NO_VIRTUES).sort());
  });

  it('is written in Portuguese too', () => {
    for (const g of GEAR) {
      expect(CONTENT_PT[g.id]?.name, g.id).toBeTruthy();
      expect(CONTENT_PT[g.id]?.description, g.id).toBeTruthy();
      expect(CONTENT_PT[g.id]?.title, `${g.id} lore`).toBeTruthy();
    }
  });

  it('strikes in six different ways', () => {
    const sets = WEAPON_CLASSES.map((c) => MOVESETS[c]);
    const ways: ((m: Moveset) => string | number)[] = [(m) => comboTime(m).toFixed(2), (m) => m.combo[0].reach, (m) => m.combo.map((b) => b.shape + b.side + b.hits).join(), (m) => m.heavy.shape + m.heavy.reach];
    for (const by of ways) expect(new Set(sets.map((m) => by(m))).size).toBe(sets.length);
  });
});

describe('items', () => {
  it('a rarer piece gives more and costs the same', () => {
    const at = (rarity: GearItem['rarity']) => gearModifiers([item('gear.guardian_plate', { rarity })]);
    const hp = (m: ReturnType<typeof at>) => m.find((x) => x.stat === 'maxHp')!.value;
    const speed = (m: ReturnType<typeof at>) => m.find((x) => x.stat === 'moveSpeed')!.value;
    expect(hp(at('common'))).toBe(22);
    expect(hp(at('epic'))).toBeCloseTo(35.2);
    expect(speed(at('common'))).toBeCloseTo(0.95);
    expect(speed(at('epic'))).toBeCloseTo(0.95);
  });

  it('tempering raises gifts and rolls, never the price', () => {
    const plain = item('gear.arcanist_mantle', { rarity: 'uncommon', rolls: [{ affix: 'affix.guard', q: 1 }] });
    const m = (t: number) => gearModifiers([{ ...plain, temper: t }]);
    const v = (t: number, s: string) => m(t).find((x) => x.stat === s)!.value;
    expect(v(3, 'maxMana') / v(0, 'maxMana')).toBeCloseTo(1.3);
    expect(v(3, 'defense') / v(0, 'defense')).toBeCloseTo(1.3);
    expect(v(3, 'maxHp')).toBe(v(0, 'maxHp'));
  });

  it('percentages of the same kind add up instead of multiplying', () => {
    const m = gearModifiers([item('gear.turnkey_blade'), item('gear.smith_grips')]).filter((x) => x.stat === 'strikeMul');
    expect(m).toEqual([{ stat: 'strikeMul', op: 'mul', value: expect.closeTo(1.26, 6) }]);
  });

  it('wakes the rule at rare', () => {
    expect(virtuesOf([item('gear.quick_wraps', { rarity: 'uncommon' })]).strikeWinds).toBe(0);
    expect(virtuesOf([item('gear.quick_wraps', { rarity: 'rare' })]).strikeWinds).toBeGreaterThan(0);
    expect(virtuesOf([item('gear.last_breath', { rarity: 'legendary' })]).lastBreath).toBeGreaterThan(0);
  });

  it('rolls only what suits the slot, never twice, within its range', () => {
    const rng = new Rng(11);
    for (let i = 0; i < 4000; i++) {
      const it = rollGear(rng, (['chest', 'hiddenChest', 'elite', 'boss', 'shop'] as GearSource[])[i % 5], i % 6, `t${i}`);
      const def = GEAR.find((g) => g.id === it.def)!;
      expect(!!def.legendary).toBe(it.rarity === 'legendary');
      expect(it.rolls).toHaveLength(RARITY_POWER[it.rarity].rolls);
      expect(new Set(it.rolls.map((r) => AFFIX_BY_ID.get(r.affix)!.stat)).size).toBe(it.rolls.length);
      for (const r of it.rolls) {
        expect(AFFIX_BY_ID.get(r.affix)!.slots).toContain(def.slot);
        expect(r.q).toBeGreaterThanOrEqual(0);
        expect(r.q).toBeLessThanOrEqual(1);
      }
    }
  });

  it('leaves every slot enough properties to choose from', () => {
    for (const s of GEAR_SLOTS) expect(AFFIXES.filter((a) => a.slots.includes(s)).length, s).toBeGreaterThanOrEqual(5);
  });

  it('keeps the odds it is written with (100,000 draws)', () => {
    for (const source of ['chest', 'elite', 'boss'] as GearSource[]) {
      const rng = new Rng(5);
      const n = 100_000;
      const seen: Record<string, number> = {};
      for (let i = 0; i < n; i++) { const r = rollGear(rng, source, 0, 'x').rarity; seen[r] = (seen[r] ?? 0) + 1; }
      const w = GEAR_LOOT[source].weights;
      const total = RARITIES.reduce((s, r) => s + w[r], 0);
      for (const r of RARITIES) expect(((seen[r] ?? 0) / n) * 100, `${source} ${r}`).toBeCloseTo((w[r] / total) * 100, 0);
    }
  });

  it('never drops a named piece from a plain chest or an elite, at any depth', () => {
    const rng = new Rng(3);
    for (let i = 0; i < 20_000; i++) expect(rollGear(rng, i % 2 ? 'chest' : 'elite', 5, 'x').rarity).not.toBe('legendary');
  });
});

describe('attributes', () => {
  const worn = ['gear.guardian_plate', 'gear.iron_brow', 'gear.smith_grips', 'gear.duelist_band', 'gear.turnkey_blade'].map((d) => item(d, { rarity: 'rare', rolls: d === 'gear.guardian_plate' ? [{ affix: 'affix.health', q: 0.5 }] : [] }));

  it('the sheet adds up to the number the game plays with, for every stat', () => {
    for (const hero of CHARACTERS) {
      const r = new RunState(7, hero.id, [{ stat: 'maxHp', op: 'add', value: 10 }], [], 0, SINGLE_FOREST);
      for (const id of ['relic.glass_focus', 'relic.stormglass_lens', 'relic.weaver_spindle', 'relic.weaver_shuttle', 'relic.star_anvil']) r.addRelic(id);
      for (const g of worn) r.equip(g);
      const stats = r.getStats();
      for (const row of attributeSheet(r)) {
        const sum = row.base + row.parts.reduce((s, p) => s + p.delta, 0);
        expect(row.value, `${hero.id} ${row.stat}`).toBeCloseTo(stats[row.stat], 6);
        if (!row.limited) expect(sum, `${hero.id} ${row.stat}`).toBeCloseTo(row.value, 6);
      }
    }
  });

  it('says where each part comes from', () => {
    const r = run();
    r.addRelic('relic.titan_heart');
    r.equip(worn[0]);
    const hp = attributeSheet(r).find((x) => x.stat === 'maxHp')!;
    expect(hp.parts.map((p: { source: StatSource }) => p.source)).toEqual([{ layer: 'gear', id: 'gear.guardian_plate' }, { layer: 'relic', id: 'relic.titan_heart' }]);
  });

  it('without a weapon or equipment nothing changes', () => {
    for (const hero of CHARACTERS) {
      const r = new RunState(7, hero.id, [], [], 0, SINGLE_FOREST);
      for (const id of RELICS.map((x) => x.id)) r.relics.push(id);
      r.recomputeStats();
      const plain = applyModifiers(hero.stats, relicModifiers(r.relics));
      plain.dashCharges = Math.max(1, plain.dashCharges);
      expect(r.getStats()).toEqual(plain);
    }
  });

  it('no build without equipment reaches a limit, not even every gift in the game at once', () => {
    const meta = [...CONSTELLATION.flatMap((n) => n.modifiers ?? []), ...HEARTH_UPGRADES.flatMap((u) => (u.effect.kind === 'stats' ? u.costs.flatMap(() => (u.effect as unknown as { modifiers: StatModifier[] }).modifiers) : []))];
    // Only what pushes a stat toward its limit.
    const toward = relicModifiers(RELICS.map((r) => r.id)).filter((m) => (m.op === 'add' ? m.value > 0 : /Mul$/.test(m.stat) && ['castDelayMul', 'rechargeMul', 'manaCostMul'].includes(m.stat) ? m.value < 1 : m.value > 1));
    for (const hero of CHARACTERS) {
      const s = applyModifiers(hero.stats, [...meta, ...toward]);
      const limited = limitStats({ ...s });
      for (const k of Object.keys(STAT_LIMITS) as StatKey[]) expect(limited[k], `${hero.id} ${k}`).toBe(s[k]);
    }
  });

  it('stops at the limits, and the sheet says so', () => {
    const r = run('char.orin');
    for (const id of ['relic.stormglass_lens', 'relic.ashen_vow', 'relic.prism_core', 'relic.weaver_thimble', 'relic.chorus_bell', 'relic.chorus_horn', 'relic.chorus_drum']) r.addRelic(id);
    r.equip(item('gear.iron_brow', { rarity: 'epic', temper: 3 }));
    r.equip(item('gear.needle_pair', { rarity: 'epic', temper: 3 }));
    expect(r.getStats().critChance).toBe(STAT_LIMITS.critChance!.max);
    expect(attributeSheet(r).find((x) => x.stat === 'critChance')!.limited).toBe(true);
  });

  it('defense has diminishing returns and protection has a floor', () => {
    const base = run().getStats();
    expect(takenShare({ ...base, defense: 0 }, false)).toBe(1);
    expect(takenShare({ ...base, defense: 100 }, false)).toBeCloseTo(0.5);
    const first = takenShare({ ...base, defense: 0 }, false) - takenShare({ ...base, defense: 20 }, false);
    const later = takenShare({ ...base, defense: 80 }, false) - takenShare({ ...base, defense: 100 }, false);
    expect(later).toBeLessThan(first);
    expect(takenShare({ ...base, defense: 100, resist: 0.5, damageTakenMul: 0.6 }, true)).toBe(LEAST_TAKEN);
    expect(takenShare({ ...base, resist: 0.5 }, false)).toBe(1);
  });
});

describe('wearing it', () => {
  it('puts one piece in each slot and hands back the one it replaces', () => {
    const r = run();
    r.findGear(item('gear.turnkey_blade', { uid: 'a' }));
    r.findGear(item('gear.needle_pair', { uid: 'b' }));
    expect(r.equip(r.gearPack[0])).toBe(true);
    expect(r.equip(r.gearPack.find((g) => g.uid === 'b')!)).toBe(true);
    expect(r.worn.weapon?.uid).toBe('b');
    expect(r.gearPack.map((g) => g.uid)).toEqual(['a']);
    r.unequip('weapon');
    expect(r.worn.weapon).toBeUndefined();
    expect(r.gearPack.map((g) => g.uid).sort()).toEqual(['a', 'b']);
  });

  it('putting on and taking off returns every number to where it was', () => {
    const r = run('char.vessa');
    const before = { ...r.getStats() };
    for (const g of GEAR) {
      r.equip(item(g.id, { uid: g.id, rarity: g.legendary ? 'legendary' : 'epic' }));
      r.unequip(g.slot);
      expect(r.getStats()).toEqual(before);
      expect(r.virtues).toEqual(NO_VIRTUES);
    }
  });

  it('changes how the hero strikes', () => {
    const r = run();
    const bare = r.strike;
    r.equip(item('gear.toll_pike', { rarity: 'rare' }));
    expect(r.moves!.combo[0].shape).toBe('line');
    expect(r.moves!.combo[0].reach).toBeCloseTo(MOVESETS.spear.combo[0].reach + 0.6);
    r.unequip('weapon');
    expect(r.strike).toEqual(bare);
    expect(r.moves).toBeNull();
  });

  it('lists what is worn in slot order', () => {
    const r = run();
    r.equip(item('gear.convergence', { rarity: 'legendary' }));
    r.equip(item('gear.turnkey_blade'));
    expect(itemsIn(r.worn).map((g) => g.def)).toEqual(['gear.turnkey_blade', 'gear.convergence']);
  });
});
