/// <reference types="node" />
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { Rng } from '../src/core/rng';
import { pathsOf } from '../src/data/sigilPaths';
import { CHARACTERS } from '../src/data/characters';
import { ELEMENT_IDS } from '../src/data/elements';
import { LOOT_SIGILS, SIGILS, type SigilDef } from '../src/data/sigils';
import { loomOf, loomRarity, shortLoom, simulateLoom, type LoomSimResult } from './loomSim';

/**
 * Opt-in balance report for The Loom (docs/specs/LOOM_2.md). `npm run probe:loom` runs the five parts side by side
 * and prints each; KZS_LOOM_OUT=<folder> also writes them as JSON. Same code, same numbers: every draw is seeded.
 *  - random: 800 Looms of loot sigils; what an average run holds, and how far the best ones stray from it.
 *  - best:   a hill climb for the strongest Loom; what a player who optimises ends up with.
 *  - parts:  every modifier and element on every delivery, against the delivery alone.
 *  - pairs:  the 45 pairs of elements on five deliveries, against the better of the two elements alone.
 *  - heroes: the same Looms in the six heroes' hands, with the trait and without.
 */
const part = process.env.KZS_LOOM_PROBE;
const out: string[] = [];
const say = (s: string) => out.push(s);
const flush = (name: string, data: unknown) => {
  process.stdout.write(`\n=== Loom probe: ${name} ===\n${out.join('\n')}\n`);
  if (process.env.KZS_LOOM_OUT) writeFileSync(`${process.env.KZS_LOOM_OUT}/${name}.json`, JSON.stringify(data));
};
const both = (loom: string[]) => ({ loom, one: simulateLoom(loom), pack: simulateLoom(loom, { pack: true }), walk: simulateLoom(loom, { pack: true, walking: true }) });
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
const at = (a: number[], q: number) => sorted(a)[Math.min(a.length - 1, Math.floor(q * a.length))];
const n0 = (n: number, w = 7) => n.toFixed(0).padStart(w);
const LONG = 1_800_000;

it.skipIf(part !== 'random')('loom probe: random Looms', () => {
  const rng = new Rng(20261222);
  const runs: Array<ReturnType<typeof both>> = [];
  while (runs.length < 800) {
    const loom = Array.from({ length: rng.int(4, 7) }, () => rng.pick(LOOT_SIGILS).id);
    if (loom.some((id) => SIGILS.find((s) => s.id === id)!.kind === 'delivery')) runs.push(both(loom));
  }
  for (const [name, key] of [['one foe', 'one'], ['pack of six', 'pack'], ['walking pack', 'walk']] as const) {
    for (const rarity of ['all', 'common', 'uncommon', 'rare', 'epic'] as const) {
      const set = runs.filter((r) => rarity === 'all' || loomRarity(r.loom) === rarity);
      if (set.length < 20) continue;
      const dps = set.map((r) => r[key].dps);
      const med = at(dps, 0.5);
      const above = dps.filter((d) => d > 3 * med).length;
      say(`${name.padEnd(12)} ${rarity.padEnd(9)} n${String(set.length).padStart(5)}  median${n0(med)}  p90${n0(at(dps, 0.9))}  p99${n0(at(dps, 0.99))}  max${n0(at(dps, 1))} (${(at(dps, 1) / med).toFixed(1)}x)  above 3x ${above} (${((100 * above) / set.length).toFixed(1)} %)`);
    }
      for (const r of [...runs].sort((a, b) => b[key].dps - a[key].dps).slice(0, 8)) say(`   strongest${n0(r[key].dps)}  ${r[key].reactionsPerSecond.toFixed(1)} reactions/s  ${shortLoom(r.loom)}`);
    const med = (set: typeof runs) => at(set.map((r) => r[key].dps), 0.5);
    const lift = LOOT_SIGILS.map((s) => ({ s, x: med(runs.filter((r) => r.loom.includes(s.id))) / med(runs.filter((r) => !r.loom.includes(s.id))) })).sort((a, b) => b.x - a.x);
    say(`  median with a sigil / without: ${lift.map((l) => `${shortLoom([l.s.id])} ${l.x.toFixed(2)}`).join(', ')}`);
  }
  say(`most objects alive ${Math.max(...runs.map((r) => Math.max(r.one.peakObjects, r.pack.peakObjects)))}`);
  flush('random', runs);
}, LONG);

it.skipIf(part !== 'best')('loom probe: strongest Looms', () => {
  const rng = new Rng(77);
  const rows: Array<ReturnType<typeof both>> = [];
  for (const [tag, pool] of [['all loot', LOOT_SIGILS], ['starters', LOOT_SIGILS.filter((s) => s.starter)]] as Array<[string, SigilDef[]]>) {
    for (const pack of [false, true]) for (let climb = 0; climb < 3; climb++) {
      const score = (l: string[]) => simulateLoom(l, { pack, warm: 5, duration: 10 }).dps;
      let loom = Array.from({ length: 6 }, () => rng.pick(pool).id);
      let best = score(loom);
      for (let k = 0; k < 160; k++) {
        const next = [...loom];
        const a = rng.int(0, 6);
        const b = rng.int(0, 6);
        if (rng.next() < 0.25) [next[a], next[b]] = [next[b], next[a]];
        else next[a] = rng.pick(pool).id;
        const v = score(next);
        if (v > best) { best = v; loom = next; }
      }
      const r = both(loom);
      rows.push(r);
      say(`${tag.padEnd(9)} for ${pack ? 'a pack ' : 'one foe'}  one${n0(r.one.dps)}  pack${n0(r.pack.dps)}  walk${n0(r.walk.dps)}  per mana ${r.pack.damagePerMana.toFixed(1).padStart(6)}  health/s ${r.pack.healthPerSecond.toFixed(1)}  ${shortLoom(loom)}`);
    }
  }
  flush('best', rows);
}, LONG);

it.skipIf(part !== 'parts')('loom probe: each modifier and element on each delivery', () => {
  const deliveries = SIGILS.filter((s) => s.kind === 'delivery' && !s.fusion);
  const alone = new Map(deliveries.map((d) => [d.id, both([d.id])]));
  say('delivery alone            one   pack   walk   per mana one / pack / walk');
  for (const [id, r] of alone) say(`  ${shortLoom([id]).padEnd(18)}${n0(r.one.dps)}${n0(r.pack.dps)}${n0(r.walk.dps)}   ${r.one.damagePerMana.toFixed(2)} / ${r.pack.damagePerMana.toFixed(2)} / ${r.walk.damagePerMana.toFixed(2)}`);
  const rows: unknown[] = [];
  say('sigil               median change in damage: one, pack, walk   (deliveries it helps by 3 % or more)');
  for (const s of SIGILS.filter((x) => x.kind === 'modifier' || x.kind === 'element')) {
    const change = (r: LoomSimResult, base: LoomSimResult) => r.dps / base.dps;
    const fits = deliveries.filter((d) => !s.affects || s.affects.includes(d.delivery!));
    const rs = fits.map((d) => { const r = both([s.id, d.id]); const a = alone.get(d.id)!; return { d: shortLoom([d.id]), one: change(r.one, a.one), pack: change(r.pack, a.pack), walk: change(r.walk, a.walk) }; });
    rows.push({ sigil: s.id, rs });
    const helped = rs.filter((r) => r.one > 1.03 || r.pack > 1.03 || r.walk > 1.03).map((r) => r.d);
    say(`  ${shortLoom([s.id]).padEnd(20)}${at(rs.map((r) => r.one), 0.5).toFixed(2)}  ${at(rs.map((r) => r.pack), 0.5).toFixed(2)}  ${at(rs.map((r) => r.walk), 0.5).toFixed(2)}   ${helped.length}/${fits.length} ${helped.join(', ')}`);
  }
  flush('parts', rows);
}, LONG);

it.skipIf(part !== 'pairs')('loom probe: the 45 pairs of elements', () => {
  const deliveries = ['heavy_orb', 'rune_burst', 'mire_field', 'glyph_mine', 'arc_chain'];
  const alone = new Map<string, ReturnType<typeof both>>();
  for (const e of ELEMENT_IDS) for (const d of deliveries) alone.set(`${e} ${d}`, both(loomOf(`${e} ${d}`)));
  const rows = ELEMENT_IDS.flatMap((a, i) => ELEMENT_IDS.slice(i + 1).map((b) => {
    const rs = deliveries.map((d) => {
      const r = both(loomOf(`${a} ${b} ${d}`));
      const best = (k: 'one' | 'walk') => Math.max(alone.get(`${a} ${d}`)![k].dps, alone.get(`${b} ${d}`)![k].dps);
      return { d, one: r.one.dps / best('one'), walk: r.walk.dps / best('walk'), locked: r.one.locked, reacts: r.one.reactionsPerSecond > 0 };
    });
    return { pair: `${a} + ${b}`, one: at(rs.map((r) => r.one), 0.5), walk: at(rs.map((r) => r.walk), 0.5), locked: at(rs.map((r) => r.locked), 0.5), reacts: rs.some((r) => r.reacts), rs };
  }));
  say('pair                    median against the better element alone: one foe, walking pack   (each delivery, walking pack)');
  for (const r of [...rows].sort((x, y) => y.walk - x.walk)) say(`  ${r.pair.padEnd(22)}${r.one.toFixed(2)}  ${r.walk.toFixed(2)}  ${r.reacts ? 'reacts' : '      '}  held ${(100 * r.locked).toFixed(0).padStart(3)} %   ${r.rs.map((x) => x.walk.toFixed(2)).join(' ')}`);
  flush('pairs', rows);
}, LONG);

/** One Loom per family a player starts with or finds early. */
const HERO_LOOMS: Record<string, string> = {
  sparks: 'fire spark_bolt spark_bolt spark_bolt', burst: 'overcharge arcane rune_burst fire rune_burst', mire: 'poison mire_field mire_field',
  chain: 'lightning arc_chain ice weave_lash', orbit: 'blood orbit_shards crown_of_sparks', meteor: 'overcharge light meteor_rune',
};
it.skipIf(part !== 'heroes')('loom probe: the same Looms in six pairs of hands', () => {
  const rows: unknown[] = [];
  say('damage with the trait / without it, dashing every 2 s at 3 m (pack of six)');
  say(`  ${'hero'.padEnd(12)}${Object.keys(HERO_LOOMS).map((k) => k.padStart(9)).join('')}`);
  for (const c of CHARACTERS) {
    const cells = Object.entries(HERO_LOOMS).map(([name, l]) => {
      const loom = loomOf(l);
      const o = { hero: c.id, pack: true, dashEvery: 120, realHealth: true, distance: name === 'orbit' ? 1.8 : 3 };
      const x = simulateLoom(loom, o).dps / simulateLoom(loom, { ...o, noTrait: true }).dps;
      rows.push({ hero: c.id, loom: name, x });
      return x.toFixed(2).padStart(9);
    });
    say(`  ${c.id.replace('char.', '').padEnd(12)}${cells.join('')}`);
  }
  flush('heroes', rows);
}, LONG);

it.skipIf(part !== 'paths')('loom probe: random Looms with their sigils on a path', () => {
  const rng = new Rng(20261224);
  const rows: Array<{ loom: string[]; paths: string[]; one: number; pack: number; plainOne: number; plainPack: number }> = [];
  while (rows.length < 400) {
    const loom = Array.from({ length: rng.int(4, 7) }, () => rng.pick(LOOT_SIGILS).id);
    const paths = [...new Set(loom)].filter((id) => pathsOf(id).length > 0).map((id) => rng.pick(pathsOf(id)).id);
    if (paths.length === 0) continue;
    const dps = (pack: boolean, p?: string[]) => simulateLoom(loom, { pack, paths: p }).dps;
    rows.push({ loom, paths, one: dps(false, paths), pack: dps(true, paths), plainOne: dps(false), plainPack: dps(true) });
  }
  for (const key of ['plainOne', 'one', 'plainPack', 'pack'] as const) {
    const d = rows.map((r) => r[key]);
    say(`${key.padEnd(10)} median${n0(at(d, 0.5))}  p90${n0(at(d, 0.9))}  p99${n0(at(d, 0.99))}  max${n0(at(d, 1))}`);
  }
  for (const key of ['one', 'pack'] as const) for (const r of [...rows].sort((a, b) => b[key] - a[key]).slice(0, 5)) say(`   ${key.padEnd(5)}${n0(r[key])}  ${shortLoom(r.loom)}  | ${r.paths.map((p) => p.replace('path.', '')).join(' ')}`);
  const all = [...new Set(rows.flatMap((r) => r.paths))].sort();
  for (const p of all) {
    const own = rows.filter((r) => r.paths.length === 1 && r.paths[0] === p && r.plainOne > 1 && r.plainPack > 1);
    const x = (a: 'one' | 'pack', b: 'plainOne' | 'plainPack') => own.map((r) => r[a] / r[b]);
    say(`  ${p.padEnd(34)} n${String(own.length).padStart(3)}  one ${at(x('one', 'plainOne'), 0.5).toFixed(2)} (max ${at(x('one', 'plainOne'), 1).toFixed(2)})  pack ${at(x('pack', 'plainPack'), 0.5).toFixed(2)} (max ${at(x('pack', 'plainPack'), 1).toFixed(2)})`);
  }
  flush('paths', rows);
}, LONG);
