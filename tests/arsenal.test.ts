import { describe, expect, it } from 'vitest';
import { AFFIXES, GEAR_ECONOMY, getGear } from '../src/data/gear';
import { bringHome, dismantle, dismantleGain, inArsenal, loadoutOf, reweave, reweaveCost, setWorn, temper, temperCost, undress } from '../src/meta/arsenal';
import { makeExpeditionRun, dressAtHome, makeHearthRun, makeTraversalRun, resumeRun, settleOpenRun, settleRun } from '../src/meta/runSetup';
import { defaultProfile, MemoryStore, SaveStore, type Profile } from '../src/save/save';
import { checksum } from '../src/save/envelope';
import type { GearItem } from '../src/sim/gearItems';
import type { RunState } from '../src/sim/run';

const FOREST = 'biome.forgotten_forest';
const piece = (def: string, o: Partial<GearItem> = {}): GearItem => ({ uid: def, def, rarity: getGear(def).legendary ? 'legendary' : 'rare', temper: 0, rolls: [{ affix: AFFIXES.find((a) => a.slots.includes(getGear(def).slot))!.id, q: 0.5 }], ...o });
const owned = (...defs: string[]): Profile => {
  const p = defaultProfile();
  p.arsenal.items.push(...defs.map((d, i) => piece(d, { uid: `a.${i + 1}` })));
  p.arsenal.serial = defs.length;
  return p;
};
const facts = (run: RunState, victory = false) => ({ run, victory, secretsFound: 0, flawlessRooms: 0, shrinesAccepted: 0, maxGold: 0, loomFilled: false, creaturesMet: [], bossesFelled: [], secretBiomes: [], traces: [] });
const notes = { secretsFound: 0, flawlessRooms: 0, shrinesAccepted: 0, maxGold: 0, loomFilled: false, creatures: [], bosses: [], secretBiomes: [], traces: [] };

describe('the arsenal', () => {
  it('shows in the Hearth what the hero will set out in, and follows a change made there', () => {
    const p = owned('gear.turnkey_blade', 'gear.iron_brow');
    setWorn(p, 'char.kaizz', 'a.1');
    const run = makeHearthRun(p, 'char.kaizz', 1);
    expect(run.worn).toEqual(loadoutOf(p, 'char.kaizz'));
    expect(run.plan).toEqual([{ biomeId: 'biome.hearth', kind: 'hub' }]);
    setWorn(p, 'char.kaizz', 'a.2');
    dressAtHome(run, p);
    expect(run.worn.head?.uid).toBe('a.2');
    const same = run.worn;
    dressAtHome(run, p);
    expect(run.worn, 'nothing changed: the same clothes').toBe(same);
  });

  it('dresses each hero in what was chosen for them, from one shared store', () => {
    const p = owned('gear.turnkey_blade', 'gear.iron_brow');
    expect(setWorn(p, 'char.kaizz', 'a.1')).toBe(true);
    expect(setWorn(p, 'char.brann', 'a.1')).toBe(true);
    expect(setWorn(p, 'char.brann', 'a.2')).toBe(true);
    expect(setWorn(p, 'char.brann', 'nothing')).toBe(false);
    expect(Object.keys(loadoutOf(p, 'char.kaizz'))).toEqual(['weapon']);
    const run = makeExpeditionRun(p, 'char.brann', 1, FOREST);
    expect(run.worn.weapon?.uid).toBe('a.1');
    expect(run.worn.head?.uid).toBe('a.2');
    expect(run.getStats().critChance).toBeGreaterThan(run.character.stats.critChance);
    undress(p, 'char.brann', 'head');
    expect(makeExpeditionRun(p, 'char.brann', 1, FOREST).worn.head).toBeUndefined();
  });

  it('what a run found comes home, won or lost, once, and stays on', () => {
    for (const victory of [true, false]) {
      const p = owned('gear.turnkey_blade');
      setWorn(p, 'char.kaizz', 'a.1');
      const run = makeExpeditionRun(p, 'char.kaizz', 1, FOREST);
      const [spear, hood] = [piece('gear.toll_pike', { uid: 'run.1' }), piece('gear.vigil_hood', { uid: 'run.2' })];
      run.findGear(spear); run.findGear(hood);
      run.equip(spear);
      const { gear } = settleRun(p, facts(run, victory));
      expect(gear.found.map((g) => g.def)).toEqual(['gear.toll_pike', 'gear.vigil_hood']);
      expect(p.arsenal.items.map((g) => g.def)).toEqual(['gear.turnkey_blade', 'gear.toll_pike', 'gear.vigil_hood']);
      expect(new Set(p.arsenal.items.map((g) => g.uid)).size).toBe(3);
      expect(loadoutOf(p, 'char.kaizz').weapon?.def).toBe('gear.toll_pike');
    }
  });

  it('two runs of one seed bring two pieces, never one that hides the other', () => {
    const p = defaultProfile();
    for (let i = 0; i < 2; i++) {
      const run = makeExpeditionRun(p, 'char.kaizz', 1, FOREST);
      run.findGear(run.rollGearFrom('elite'));
      settleRun(p, facts(run));
    }
    expect(p.arsenal.items).toHaveLength(2);
    expect(new Set(p.arsenal.items.map((g) => g.uid)).size).toBe(2);
  });

  it('when full, the plainest loose pieces become filings; never what someone wears', () => {
    const p = defaultProfile();
    p.arsenal.items = Array.from({ length: GEAR_ECONOMY.room }, (_, i) => piece('gear.iron_brow', { uid: `a.${i + 1}`, rarity: i === 0 ? 'common' : 'rare', rolls: [] }));
    p.arsenal.serial = GEAR_ECONOMY.room;
    setWorn(p, 'char.orin', 'a.1');
    const run = makeExpeditionRun(p, 'char.kaizz', 1, FOREST);
    run.findGear(piece('gear.void_treads', { uid: 'run.1' }));
    run.findGear(piece('gear.quick_wraps', { uid: 'run.2', rarity: 'uncommon', rolls: [] }));
    const out = bringHome(p, run);
    expect(p.arsenal.items).toHaveLength(GEAR_ECONOMY.room);
    expect(inArsenal(p, 'a.1')).toBeTruthy();
    expect(p.arsenal.items.some((g) => g.def === 'gear.void_treads')).toBe(true);
    expect(out.scrapped).toHaveLength(2);
    expect(p.arsenal.filings).toBe(out.filings);
    expect(out.filings).toBe(GEAR_ECONOMY.scrap.uncommon + GEAR_ECONOMY.scrap.rare);
  });
});

describe('the Forge', () => {
  it('takes a piece apart for filings, unless it is worn', () => {
    const p = owned('gear.iron_brow', 'gear.vigil_hood');
    setWorn(p, 'char.sefa', 'a.1');
    expect(dismantle(p, 'a.1')).toBe(false);
    expect(dismantle(p, 'a.2')).toBe(true);
    expect(p.arsenal.filings).toBe(GEAR_ECONOMY.scrap.rare);
    expect(dismantle(p, 'a.2')).toBe(false);
  });

  it('tempers up to three times, for filings, and gives half of it back when dismantled', () => {
    const p = owned('gear.iron_brow');
    const it = p.arsenal.items[0];
    expect(temper(p, 'a.1')).toBe(false);
    p.arsenal.filings = 1000;
    let spent = 0;
    for (let i = 0; i < 3; i++) { spent += temperCost(inArsenal(p, 'a.1')!)!; expect(temper(p, 'a.1')).toBe(true); }
    expect(temperCost(inArsenal(p, 'a.1')!)).toBeNull();
    expect(temper(p, 'a.1')).toBe(false);
    expect(p.arsenal.filings).toBe(1000 - spent);
    expect(dismantleGain(inArsenal(p, 'a.1')!)).toBe(GEAR_ECONOMY.scrap.rare + Math.floor(spent / 2));
    expect(it.temper).toBe(3);
  });

  it('reweaves one property into another, and reloading does not change what comes', () => {
    const roll = () => {
      const p = owned('gear.arcanist_mantle');
      p.arsenal.filings = 100;
      const cost = reweaveCost(p.arsenal.items[0]), was = p.arsenal.items[0].rolls[0].affix;
      expect(reweave(p, 'a.1', 3)).toBe(false);
      expect(reweave(p, 'a.1', 0)).toBe(true);
      expect(p.arsenal.filings).toBe(100 - cost);
      const [r] = p.arsenal.items[0].rolls;
      expect(r.affix).not.toBe(was);
      const first = { ...r };
      reweave(p, 'a.1', 0);
      expect(p.arsenal.items[0].rolls[0]).not.toEqual(first);
      return first;
    };
    expect(roll()).toEqual(roll());
  });

  it('no loop of finding, tempering and dismantling makes filings from nothing', () => {
    const p = owned('gear.iron_brow');
    p.arsenal.filings = 500;
    const before = p.arsenal.filings + dismantleGain(p.arsenal.items[0]);
    for (let i = 0; i < 3; i++) temper(p, 'a.1');
    reweave(p, 'a.1', 0);
    dismantle(p, 'a.1');
    expect(p.arsenal.filings).toBeLessThan(before);
  });
});

describe('gear in a save', () => {
  const roundTrip = (p: Profile): Profile => { const s = new MemoryStore(); new SaveStore(s).save(p); return new SaveStore(s).load(); };

  it('comes back as it was', () => {
    const p = owned('gear.threadcutters', 'gear.iron_brow');
    p.arsenal.filings = 12;
    setWorn(p, 'char.vessa', 'a.1');
    expect(roundTrip(p).arsenal).toEqual(p.arsenal);
  });

  it('a save from before there was gear opens with an empty arsenal and everything else in place', () => {
    const old = JSON.parse(JSON.stringify({ ...defaultProfile(), echoes: 321, biomesCleared: [FOREST], runs: 4 })) as Record<string, unknown>;
    delete old.arsenal;
    const run = makeTraversalRun(defaultProfile(), 'char.kaizz', 5).snapshot() as unknown as Record<string, unknown>;
    delete run.gear;
    old.openRun = { start: run, startNotes: notes, now: run, nowNotes: notes, won: false };
    const store = new MemoryStore();
    store.setItem('kaizzescape.profile', JSON.stringify({ format: 'kzs', version: 5, savedAt: '', checksum: checksum(JSON.stringify(old)), data: old }));
    const s = new SaveStore(store);
    const p = s.load();
    expect(s.lastLoadSource).toBe('main');
    expect(p.echoes).toBe(321);
    expect(p.arsenal).toEqual({ items: [], filings: 0, serial: 0, loadouts: {} });
    const back = resumeRun(p, p.openRun!.start);
    expect(back.worn).toEqual({});
    expect(back.rollGearFrom('boss').def).toBe(makeTraversalRun(p, 'char.kaizz', 5).rollGearFrom('boss').def);
  });

  it('drops what cannot be a piece, and never keeps one twice', () => {
    const p = owned('gear.iron_brow');
    const a = p.arsenal as unknown as { items: unknown[]; loadouts: unknown; filings: unknown; serial: unknown };
    a.items.push({ ...p.arsenal.items[0] }, { uid: 'a.7', def: 'gear.gone', rarity: 'rare' }, null, { uid: 'a.8', def: 'gear.iron_brow', rarity: 'legendary' }, { uid: 'a.9', def: 'gear.hunter_boots', rarity: 'epic', temper: 99, rolls: [{ affix: 'affix.might', q: 1 }, { affix: 'affix.stride', q: 7 }] });
    a.loadouts = { 'char.kaizz': { head: 'a.1', weapon: 'a.1', feet: 'a.55' }, 'char.nobody': { head: 'a.1' } };
    a.filings = -5;
    a.serial = 'x';
    const back = roundTrip(p).arsenal;
    expect(back.items.map((g) => g.uid)).toEqual(['a.1', 'a.9']);
    expect(back.items[1]).toMatchObject({ temper: 3, rolls: [{ affix: 'affix.stride', q: 1 }] });
    expect(back.loadouts).toEqual({ 'char.kaizz': { head: 'a.1' } });
    expect(back.filings).toBe(0);
    // New pieces never take the name of one already there.
    expect(back.serial).toBeGreaterThanOrEqual(9);
  });

  it('a journey left open keeps its gear, and pays it once whether continued or given up', () => {
    const p = owned('gear.turnkey_blade');
    setWorn(p, 'char.kaizz', 'a.1');
    const run = makeExpeditionRun(p, 'char.kaizz', 5, FOREST);
    const start = run.snapshot();
    run.findGear(piece('gear.void_treads', { uid: 'run.1' }));
    run.equip(run.gearPack[0]);
    p.openRun = { start, startNotes: notes, now: run.snapshot(), nowNotes: notes, won: false };
    const saved = roundTrip(p);
    const again = resumeRun(saved, saved.openRun!.now);
    expect(again.worn).toEqual(run.worn);
    expect(again.gearRng.getState()).toEqual(run.gearRng.getState());
    expect(again.getStats()).toEqual(run.getStats());
    expect(resumeRun(saved, saved.openRun!.start).gearFound).toEqual([]);
    settleOpenRun(saved);
    expect(saved.arsenal.items.map((g) => g.def)).toEqual(['gear.turnkey_blade', 'gear.void_treads']);
    settleOpenRun(saved);
    expect(roundTrip(saved).arsenal.items).toHaveLength(2);
  });
});
