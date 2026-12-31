import { describe, expect, it } from 'vitest';
import { REACTIONS } from '../src/data/elements';
import { getSigil, SIGILS } from '../src/data/sigils';
import { compileLoom } from '../src/magic/compiler';
import { joinLoom, joinedLoom, possibleReactions, synergiesWithinReach, synergySources } from '../src/magic/insight';
import { Rng } from '../src/core/rng';
import { CHARACTERS } from '../src/data/characters';
import { castAffordability } from '../src/sim/traits';
import { makeWorld, readyEnemy, step } from './helpers';

const s = (id: string) => (id ? getSigil(id.startsWith('sigil.') ? id : `sigil.${id}`) : null);
const loomOf = (...ids: string[]) => ids.map((id) => s(id));
const synIds = (loom: ReturnType<typeof loomOf>) => new Set(compileLoom(loom).casts.flatMap((c) => c.nodes.flatMap((n) => n.synergies.map((x) => x.id))));

describe('what the Loom tells the player (LOOM_2 §5)', () => {
  it('names the cast and the pegs that wove a synergy, and no other peg', () => {
    const loom = loomOf('spark_bolt', 'piercing', 'element.ice', 'rune_burst', '', '');
    expect(synergySources(compileLoom(loom), loom)).toEqual([{ synergy: 'syn.frost_nova', cast: 1, slots: [2, 3] }]);
  });

  it('a sigil from the bag that weaves a synergy is within reach', () => {
    const loom = loomOf('rune_burst', '', '', '', '', '');
    const [hint] = synergiesWithinReach(loom, ['sigil.element.ice'], s);
    expect(hint).toBeUndefined(); // an element after the last delivery would be wasted
    const open = loomOf('', 'rune_burst', '', '', '', '');
    expect(synergiesWithinReach(open, ['sigil.element.ice'], s)).toEqual([{ sigil: 'sigil.element.ice', slot: 0, synergy: 'syn.frost_nova' }]);
  });

  it('every hint keeps its promise and costs no delivery and no synergy (400 random Looms)', () => {
    const rng = new Rng(77);
    let hints = 0;
    for (let i = 0; i < 400; i++) {
      const pick = () => SIGILS[Math.floor(rng.next() * SIGILS.length)];
      const loom = Array.from({ length: 6 }, () => (rng.next() < 0.3 ? null : pick()));
      const bag = Array.from({ length: 8 }, () => pick().id);
      const before = synIds(loom);
      const found = synergiesWithinReach(loom, bag, s);
      expect(found.length).toBeLessThanOrEqual(2);
      const deliveries = (l: typeof loom) => compileLoom(l).casts.reduce((n, c) => n + c.nodes.length, 0);
      for (const hint of found) {
        hints++;
        const next = [...loom];
        next[hint.slot] = s(hint.sigil);
        const after = synIds(next);
        expect(before.has(hint.synergy)).toBe(false);
        expect(after.has(hint.synergy)).toBe(true);
        for (const id of before) expect(after.has(id)).toBe(true);
        expect(deliveries(next)).toBeGreaterThanOrEqual(deliveries(loom));
      }
    }
    expect(hints).toBeGreaterThan(50);
  });

  it('a sigil that must go before another says so: the Loom has room, the peg does not (UX-5)', () => {
    const full = loomOf('rune_burst', 'spark_bolt', '', '', '', '');
    expect(synergiesWithinReach(full, ['sigil.element.ice'], s)).toEqual([]);
    expect(joinLoom(full, s('element.ice')!)).toEqual({ slot: 0, room: 2, how: 'before', other: 'sigil.rune_burst', synergies: ['syn.frost_nova'] });
  });

  it('prefers an empty peg, then making room, and only then a sigil\'s place', () => {
    expect(joinLoom(loomOf('', 'rune_burst', '', '', '', ''), s('element.ice')!)).toMatchObject({ slot: 0, how: 'empty', other: null });
    const packed = loomOf('homing', 'rune_burst', 'spark_bolt', 'spark_bolt', 'spark_bolt', 'spark_bolt');
    expect(joinLoom(packed, s('element.ice')!)).toMatchObject({ slot: 0, how: 'instead', other: 'sigil.homing' });
    expect(joinLoom(loomOf('spark_bolt', '', '', '', '', ''), s('piercing')!)).toBeNull();
  });

  it('never moves a severed peg, nor anything across it', () => {
    const loom = loomOf('rune_burst', 'spark_bolt', '', '', '', '');
    expect(joinLoom(loom, s('element.ice')!, (slot) => slot === 1)).toBeNull();
    expect(joinLoom(loom, s('element.ice')!, (slot) => slot === 0)).toBeNull();
  });

  it('every join keeps its promise, loses at most the sigil it names, and misses none a player could make by hand (600 random Looms)', () => {
    const rng = new Rng(78);
    const deliveries = (l: ReturnType<typeof loomOf>) => compileLoom(l).casts.reduce((n, c) => n + c.nodes.length, 0);
    let joins = 0;
    for (let i = 0; i < 600; i++) {
      const pick = () => SIGILS[Math.floor(rng.next() * SIGILS.length)];
      const loom = Array.from({ length: 6 }, () => (rng.next() < 0.35 ? null : pick()));
      const offered = pick();
      const before = synIds(loom);
      const join = joinLoom(loom, offered);
      const keeps = (next: typeof loom) => [...before].every((id) => synIds(next).has(id)) && deliveries(next) >= deliveries(loom) && [...synIds(next)].some((id) => !before.has(id));
      if (join) {
        joins++;
        const next = joinedLoom(loom, offered, join);
        expect(next[join.slot]!.id).toBe(offered.id);
        expect(keeps(next)).toBe(true);
        expect(join.synergies).toEqual([...synIds(next)].filter((id) => !before.has(id)));
        const ids = (l: typeof loom) => l.flatMap((x) => (x ? [x.id] : [])).sort();
        const lost = join.how === 'instead' ? [join.other!] : [];
        expect(ids([...next, ...lost.map((x) => s(x))])).toEqual(ids([...loom, offered]));
      } else {
        for (let slot = 0; slot < 6; slot++) expect(keeps(loom.map((x, k) => (k === slot ? offered : x))), `${i}: peg ${slot}`).toBe(false);
      }
    }
    expect(joins).toBeGreaterThan(40);
  });

  it('the hint does what it says: the run makes room and nothing is lost', () => {
    const run = makeWorld(9).run;
    run.loom = ['sigil.rune_burst', 'sigil.spark_bolt', null, null, null, null];
    run.bag = ['sigil.homing', 'sigil.element.ice'];
    run.recompile();
    run.insertInSlot(1, 0, 2);
    expect(run.loom).toEqual(['sigil.element.ice', 'sigil.rune_burst', 'sigil.spark_bolt', null, null, null]);
    expect(run.bag).toEqual(['sigil.homing']);
    expect(run.compiled.casts[0].nodes[0].synergies.map((x) => x.id)).toContain('syn.frost_nova');
    // A peg that is taken is no room, and a severed one lets nothing past.
    run.insertInSlot(0, 0, 1);
    expect(run.bag).toEqual(['sigil.homing']);
    run.slotLocked = (slot: number) => slot === 1;
    run.insertInSlot(0, 0, 3);
    expect(run.bag).toEqual(['sigil.homing']);
  });

  it('lists the reactions the woven elements can set off, by the reaction table', () => {
    const of = (...elements: string[]) => possibleReactions(compileLoom(loomOf(...elements.flatMap((e) => [`element.${e}`, 'spark_bolt'])))).map((r) => r.id);
    expect(of('fire')).toEqual([]);
    expect(of('fire', 'ice')).toEqual(['steamBurst', 'thermalShock']);
    expect(of('shadow', 'light')).toEqual(['eclipse']);
    expect(of('arcane')).toEqual([]);
    expect(of('arcane', 'fire')).toEqual(['arcaneDetonation']);
    // Winter Briar roots instead of freezing: nothing is left to shatter.
    const briar = loomOf('element.ice', 'element.nature', 'spark_bolt', 'element.gravity', 'heavy_orb', '');
    expect(possibleReactions(compileLoom(briar)).map((r) => r.id)).not.toContain('shatter');
    expect(REACTIONS.length).toBe(10);
  });

  it.each(CHARACTERS.map((c) => c.id))('%s: what the HUD says about the next cast is what the cast then does', (hero) => {
    for (const mana of [0, 5, 14, 30, 200]) {
      const w = makeWorld(9, { character: hero });
      readyEnemy(w, 'enemy.barkhide', 4, 0);
      w.run.loom = ['sigil.heavy_orb', 'sigil.prism_lance', 'sigil.spark_bolt', null, null, null];
      w.run.recompile();
      w.ps.mana = Math.min(mana, w.stats.maxMana);
      w.ps.recharge = 0;
      w.ps.castCooldown = 0;
      const said = castAffordability(w, w.run.compiled.casts, w.ps.castIndex);
      let cast = 0;
      let blood = 0;
      w.events.on('cast', () => { cast++; });
      w.events.on('hpPaid', () => { blood++; });
      step(w, 1, { castHeld: true });
      expect(cast > 0, `${mana} mana`).toBe(said !== 'no');
      expect(blood > 0, `${mana} mana`).toBe(said === 'blood');
    }
  });
});
