/// <reference types="node" />
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { CHARACTERS } from '../src/data/characters';
import { AFFIXES, getGear, RARITY_POWER } from '../src/data/gear';
import { HEARTH_UPGRADES, SEAMS } from '../src/data/hearth';
import { RELIC_SETS, RELICS, relicCategory } from '../src/data/relics';
import { Autopilot } from '../src/dev/autopilot';
import { buyNode, CONSTELLATION, nodeState } from '../src/meta/progression';
import { makeExpeditionRun, makeTraversalRun, settleRun } from '../src/meta/runSetup';
import { buyUpgrade } from '../src/meta/hearth';
import { defaultProfile, type Profile } from '../src/save/save';
import { nextFloorWorld, worldForRun } from '../src/sim/floorFlow';
import type { GearItem } from '../src/sim/gearItems';
import type { RunState } from '../src/sim/run';
import { DT, makeWorld } from './helpers';
import { loomOf, simulateLoom, type LoomSimOptions } from './loomSim';

/**
 * Opt-in baseline of the whole game's balance (docs/balance): `npm run probe:balance -- <parts>`. Same code, same numbers.
 *  - worlds-<hero>:    that hero's expeditions, played by a robot that can die, with nothing bought, with
 *                      what is usually bought by then, and with everything.
 *  - traversal-<hero>: the same for the whole Traversal.
 *  - journey-<hero>:   whole profiles, portal by portal, with purchases and equipment kept between runs, then the Traversal
 *    (`-thrifty`: nothing is ever bought).
 *  - progress:         what each kind of permanent purchase is worth.
 *  - relics:           what each relic adds to three Looms.
 *  - deeds-<hero>:     whole expeditions with each relic that acts, its deed on and off (docs/balance/RELIQUIAS_QUE_AGEM.md).
 *  - stack:            the most damage and healing eight relics can pile up.
 *  - heroes:           the six in the same Loom and in their own.
 *  - builds:           eleven ways of playing at three moments of a run, on dummies and against that world's boss.
 * The robot reads warnings and fails to answer a quarter of them (KZS_BALANCE_SLIPS), takes the first thing it is offered,
 * wears and buys what it finds, and never plans a build. Its victories compare heroes, worlds and
 * versions with each other; they say nothing about how often a person wins.
 */
const part = process.env.KZS_BALANCE ?? '';
const RUNS = Number(process.env.KZS_BALANCE_RUNS ?? 40);
/** Share of threats the robot fails to answer. */
const SLIPS = Number(process.env.KZS_BALANCE_SLIPS ?? 0.25);
const LONG = 900_000;
const out: string[] = [];
const say = (s: string) => out.push(s);
const flush = () => {
  process.stdout.write(`\n=== Balance: ${part} ===\n${out.join('\n')}\n`);
  if (process.env.KZS_BALANCE_OUT) writeFileSync(`${process.env.KZS_BALANCE_OUT}/${part}.txt`, `${out.join('\n')}\n`);
};
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const num = (n: number, w = 6, d = 0) => n.toFixed(d).padStart(w);

/** Everything Echoes can buy. */
function everything(): Profile {
  const p = defaultProfile();
  p.constellation = CONSTELLATION.map((n) => n.id);
  p.hearth = Object.fromEntries(HEARTH_UPGRADES.map((u) => [u.id, u.costs.length]));
  p.biomesCleared = SEAMS.map((s) => s.biomeId);
  return p;
}

/** Echoes a player who clears each seam once has earned on reaching tier k (probe:economy), spent on the cheapest first. */
const EARNED = [0, 90, 200, 350, 550, 780, 996];
function usual(tier: number): Profile {
  const p = defaultProfile();
  let left = EARNED[tier];
  p.hearth = {};
  for (;;) {
    const nodes = CONSTELLATION.filter((n) => nodeState(p, n) === 'available').map((n) => ({ cost: n.cost, buy: () => { p.constellation.push(n.id); } }));
    const ups = HEARTH_UPGRADES.filter((u) => (p.hearth[u.id] ?? 0) < u.costs.length)
      .map((u) => ({ cost: u.costs[p.hearth[u.id] ?? 0], buy: () => { p.hearth[u.id] = (p.hearth[u.id] ?? 0) + 1; } }));
    const next = [...nodes, ...ups].sort((a, b) => a.cost - b.cost)[0];
    if (!next || next.cost > left) return p;
    left -= next.cost;
    next.buy();
  }
}
const PROFILES: ReadonlyArray<readonly [string, (tier: number) => Profile]> = [['nothing bought', () => defaultProfile()], ['the usual', usual], ['everything bought', everything]];

interface Floor { biome: string; seconds: number; boss: number; lost: number; bossLost: number }
interface Played { won: boolean; floors: number; seconds: number; lost: number; healed: number; ground: number; boss: number; bossLost: number; killer: string; relics: number; gold: number; earned: number; by: Floor[] }

/** One run, to its end or its death. */
function play(run: RunState): Played {
  const r: Played = { won: false, floors: 0, seconds: 0, lost: 0, healed: 0, ground: 0, boss: 0, bossLost: 0, killer: '', relics: 0, gold: 0, earned: 0, by: [] };
  let w = worldForRun(run);
  for (;;) {
    const bot = new Autopilot(w, { wary: true, slips: SLIPS, armed: true });
    let inBoss = -1, last = w.player.hp;
    w.events.on('roomLocked', (e) => { if (w.floor.rooms[e.room].type === 'boss') inBoss = w.time; });
    w.events.on('hit', (e) => { if (e.toPlayer) { r.lost += e.amount / w.player.maxHp; if (w.ps.hazardTimer === 0.5) r.ground += e.amount / w.player.maxHp; if (inBoss >= 0) r.bossLost += e.amount / w.player.maxHp; } });
    let gold = run.gold;
    const was = { lost: r.lost, bossLost: r.bossLost, boss: r.boss };
    for (let t = 0; t < 900 * 60 && !w.victory && !w.gameOver && !w.floorComplete; t++) {
      w.update(DT, bot.next(DT));
      if (w.player.hp > last) r.healed += (w.player.hp - last) / w.player.maxHp;
      last = w.player.hp;
      if (run.gold > gold) r.earned += run.gold - gold;
      gold = run.gold;
    }
    if (inBoss >= 0) r.boss += w.time - inBoss;
    r.by.push({ biome: w.biome.id.slice(6), seconds: w.time, boss: r.boss - was.boss, lost: r.lost - was.lost, bossLost: r.bossLost - was.bossLost });
    if (w.victory || w.floorComplete) r.floors++;
    else r.killer = `${w.biome.id.slice(6)}:${inBoss >= 0 ? 'boss' : w.gameOver ? w.floor.rooms[w.rooms.current]?.type ?? '?' : 'time'}`;
    r.won = w.victory;
    if (w.victory || w.gameOver || !w.floorComplete) break;
    const next = nextFloorWorld(w);
    if (!next) break;
    w = next;
  }
  r.seconds = run.time;
  r.relics = run.relics.length;
  r.gold = run.gold;
  return r;
}

const tally = (a: string[]) => [...new Set(a)].map((k) => [k, a.filter((x) => x === k).length] as const).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join(', ');

it.skipIf(!part.startsWith('worlds-'))('balance probe: worlds', () => {
  const hero = `char.${part.split('-')[1]}`;
  say(`${hero}, ${RUNS} expeditions each. Victories; seconds a run; health lost a run (bars), of it to the boss; boss seconds; healed (bars); where it fell`);
  for (const [name, profileAt] of PROFILES) for (const seam of SEAMS.filter((x) => x.biomeId.includes(process.env.KZS_BALANCE_WORLD ?? ''))) {
    const profile = profileAt(seam.tier);
    const rows = Array.from({ length: RUNS }, (_, i) => play(makeExpeditionRun(profile, hero, 500 + i * 7919, seam.biomeId)));
    const m = (f: (r: Played) => number) => mean(rows.map(f));
    say(`  ${name.padEnd(18)}${seam.biomeId.slice(6).padEnd(20)}${num((100 * rows.filter((r) => r.won).length) / RUNS, 4)} %${num(m((r) => r.seconds))} s  lost ${num(m((r) => r.lost), 5, 2)} (boss ${num(m((r) => r.bossLost), 4, 2)}, ground ${num(m((r) => r.ground), 4, 2)})  boss ${num(m((r) => r.boss), 4)} s  healed ${num(m((r) => r.healed), 5, 2)}  gold ${num(m((r) => r.earned), 4)}  relics ${num(m((r) => r.relics), 4, 1)}  ${tally(rows.filter((r) => !r.won).map((r) => r.killer.split(':')[1]))}`);
  }
  flush();
}, LONG);

it.skipIf(!part.startsWith('deeds-'))('balance probe: relic deeds', () => {
  const hero = `char.${part.split('-')[1]}`;
  const seams = SEAMS.filter((x) => (process.env.KZS_BALANCE_WORLD ?? 'catacombs,citadel').split(',').some((k) => x.biomeId.includes(k)));
  say(`${hero}, ${RUNS} expeditions in each of ${seams.map((s) => s.biomeId.slice(6)).join(' and ')}, the relic held from the start: without its deed > with it`);
  for (const r of RELICS.filter((x) => x.deed)) {
    const [off, on] = [false, true].map((acts) => {
      const rows = seams.flatMap((seam) => Array.from({ length: RUNS }, (_, i) => {
        const run = makeExpeditionRun(usual(seam.tier), hero, 500 + i * 7919, seam.biomeId);
        if (!acts) Object.defineProperty(run, 'deeds', { get: () => new Set(), set: () => {} });
        run.addRelic(r.id);
        return { ...play(run), kills: run.kills };
      }));
      const kills = rows.reduce((n, x) => n + x.kills, 0);
      return { won: (100 * rows.filter((x) => x.won).length) / rows.length, pace: rows.reduce((n, x) => n + x.seconds, 0) / kills, lost: rows.reduce((n, x) => n + x.lost, 0) / rows.reduce((n, x) => n + x.seconds, 0) * 60, boss: mean(rows.filter((x) => x.boss > 0).map((x) => x.boss)) };
    });
    say(`  ${r.name.padEnd(20)} won ${num(off.won, 4)} > ${num(on.won, 3)} %   seconds a kill ${num(off.pace, 5, 2)} > ${num(on.pace, 5, 2)}   bars lost a minute ${num(off.lost, 5, 2)} > ${num(on.lost, 5, 2)}   boss ${num(off.boss)} > ${num(on.boss)} s`);
  }
  flush();
}, LONG);

it.skipIf(!part.startsWith('traversal-'))('balance probe: traversal', () => {
  const hero = `char.${part.split('-')[1]}`;
  say(`${hero}, ${RUNS} Traversals each. Floors cleared (of 6), victories, minutes, gold earned and left, relics, where it fell`);
  for (const [name, profileAt] of PROFILES) {
    const profile = profileAt(SEAMS.length);
    const rows = Array.from({ length: RUNS }, (_, i) => play(makeTraversalRun(profile, hero, 900 + i * 7919)));
    const m = (f: (r: Played) => number) => mean(rows.map(f));
    say(`  ${name.padEnd(18)} floors ${num(m((r) => r.floors), 4, 2)}  won ${num((100 * rows.filter((r) => r.won).length) / RUNS, 3)} %  ${num(m((r) => r.seconds) / 60, 5, 1)} min  gold ${num(m((r) => r.earned), 5)}/${num(m((r) => r.gold), 5)}  relics ${num(m((r) => r.relics), 4, 1)}  ${tally(rows.filter((r) => !r.won).map((r) => r.killer))}`);
    SEAMS.forEach((_, k) => {
      const f = rows.map((r) => r.by[k]).filter(Boolean), avg = (g: (x: Floor) => number) => mean(f.map(g));
      if (f.length) say(`      ${f[0].biome.padEnd(20)}reached ${num(f.length, 3)}  ${num(avg((x) => x.seconds), 4)} s  lost ${num(avg((x) => x.lost), 5, 2)} (boss ${num(avg((x) => x.bossLost), 4, 2)})  boss ${num(avg((x) => x.boss), 4)} s`);
    });
  }
  flush();
}, LONG);

/** Buys the cheapest thing on sale for as long as there are Echoes. */
function shop(p: Profile): void {
  for (;;) {
    const nodes = CONSTELLATION.filter((n) => nodeState(p, n) === 'available').map((n) => ({ cost: n.cost, buy: () => buyNode(p, n.id) }));
    const ups = HEARTH_UPGRADES.filter((u) => (p.hearth[u.id] ?? 0) < u.costs.length).map((u) => ({ cost: u.costs[p.hearth[u.id] ?? 0], buy: () => buyUpgrade(p, u.id) }));
    const next = [...nodes, ...ups].sort((a, b) => a.cost - b.cost)[0];
    if (!next || next.cost > p.echoes || !next.buy()) return;
  }
}

it.skipIf(!part.startsWith('journey-'))('balance probe: journey', () => {
  const hero = `char.${part.split('-')[1]}`, thrifty = part.endsWith('-thrifty'), MOST = 12;
  const at = SEAMS.map(() => ({ tries: [] as number[], first: 0, never: 0, lost: [] as number[], boss: [] as number[], seconds: 0, worn: [] as number[], bought: [] as number[] }));
  const across = { won: 0, floors: [] as number[], boss: SEAMS.map(() => [] as number[]), lost: SEAMS.map(() => [] as number[]) };
  let minutes = 0;
  for (let i = 0; i < RUNS; i++) {
    const p = defaultProfile();
    let seed = 500 + i * 7919;
    const go = (run: RunState) => {
      const r = play(run);
      minutes += r.seconds / 60 / RUNS;
      settleRun(p, { run, victory: r.won, secretsFound: 0, flawlessRooms: 0, shrinesAccepted: 0, maxGold: run.gold, loomFilled: false });
      if (!thrifty) shop(p);
      return r;
    };
    SEAMS.forEach((seam, k) => {
      at[k].worn.push(Object.keys(p.arsenal.loadouts[hero] ?? {}).length);
      at[k].bought.push(p.constellation.length + Object.values(p.hearth).reduce((a, b) => a + b, 0));
      let n = 0, won = false;
      while (!won && n < MOST) {
        const r = go(makeExpeditionRun(p, hero, (seed += 101), seam.biomeId));
        n++;
        won = r.won;
        at[k].lost.push(r.lost);
        at[k].boss.push(r.boss);
        if (won && n === 1) at[k].first++;
      }
      at[k].tries.push(n);
      if (!won) at[k].never++;
      if (n > 5) say(`  hard luck: ${seam.biomeId.slice(6)} ${won ? 'fell' : 'stood'} after ${n}, wearing ${Object.values(p.arsenal.loadouts[hero] ?? {}).map((uid) => p.arsenal.items.find((g) => g.uid === uid)).map((g) => `${g?.def.slice(5)}:${g?.rarity}`).join(' ')}`);
    });
    for (let t = 0; t < 2; t++) {
      const r = go(makeTraversalRun(p, hero, (seed += 101)));
      if (r.won) across.won++;
      across.floors.push(r.floors);
      r.by.forEach((f, k) => { across.boss[k].push(f.boss); across.lost[k].push(f.lost); });
    }
  }
  say(`${hero}: ${RUNS} profiles from nothing, each portal until it falls (${MOST} tries at most), ${thrifty ? 'buying nothing' : 'buying the cheapest'} and wearing what is found; then two Traversals. ${num(minutes, 4)} min of fighting each`);
  SEAMS.forEach((seam, k) => { const a = at[k]; say(`  ${seam.biomeId.slice(6).padEnd(20)}tries ${num(mean(a.tries), 5, 2)}  first try ${num((100 * a.first) / RUNS, 3)} %  never ${a.never}  lost ${num(mean(a.lost), 5, 2)}  boss ${num(mean(a.boss), 4)} s   on arrival: ${num(mean(a.worn), 3, 1)} pieces worn, ${num(mean(a.bought), 4, 1)} upgrades`); });
  say(`  Traversal: won ${num((100 * across.won) / across.floors.length, 3)} %, floors ${num(mean(across.floors), 4, 2)}; health lost by floor ${across.lost.map((x) => mean(x).toFixed(2)).join(' ')}; boss seconds ${across.boss.map((x) => mean(x).toFixed(0)).join(' ')}`);
  flush();
}, LONG);

it.skipIf(part !== 'progress')('balance probe: progress', () => {
  say(`share of ${RUNS} expeditions won and health lost, by what was bought (Kaizz, Brann, Orin together)`);
  const all = everything();
  const some = (keep: (id: string) => boolean): Profile => ({ ...everything(), constellation: all.constellation.filter(keep), hearth: Object.fromEntries(Object.entries(all.hearth).filter(([id]) => keep(id))) });
  const sets: [string, Profile][] = [['nothing', some(() => false)], ['Constellation', some((id) => id.startsWith('node.'))], ['  its stats, no second life', some((id) => id.startsWith('node.') && id !== 'node.second')],
    ['Forge', some((id) => id.startsWith('forge.'))], ['  only the Loom Brace', some((id) => id === 'forge.loom_brace')], ['Peddler', some((id) => id.startsWith('shop.'))], ['everything', all]];
  for (const [name, profile] of sets) {
    const cells = SEAMS.map((seam) => {
      const rows = ['kaizz', 'brann', 'orin'].flatMap((h) => Array.from({ length: Math.ceil(RUNS / 3) }, (_, i) => play(makeExpeditionRun(profile, `char.${h}`, 500 + i * 7919, seam.biomeId))));
      return `${num((100 * rows.filter((r) => r.won).length) / rows.length, 4)} % ${num(mean(rows.map((r) => r.lost)), 4, 2)}`;
    });
    say(`  ${name.padEnd(30)}${cells.join('  ')}`);
  }
  flush();
}, LONG);

/** Three Looms a run can end up with: cheap bolts, a blast that sets off reactions, shards that circle the hero. */
const LOOMS = ['fire empower spark_bolt lightning arc_chain', 'arcane fire multishot rune_burst ice mire_field', 'blood orbit_shards poison heavy_orb'];

// `relics`: a long fight, where mana decides. `relics-short`: twelve seconds from full mana, as in most rooms.
it.skipIf(!part.startsWith('relics'))('balance probe: relics', () => {
  const long = part === 'relics' ? { warm: 4, duration: 24 } : { warm: 0, duration: 12 };
  const base = LOOMS.map((l) => [false, true].map((pack) => simulateLoom(loomOf(l), { pack, ...long, health: 0.5, gear: [] })));
  const row = (label: string, ids: string[]) => {
    const got = LOOMS.map((l) => [false, true].map((pack) => simulateLoom(loomOf(l), { pack, ...long, health: 0.5, relics: ids })));
    const ratio = (k: number) => got.map((g, i) => g[k].dps / base[i][k].dps);
    const plain = makeWorld(1), full = makeWorld(1);
    for (const id of ids) full.run.addRelic(id);
    const tough = (w: typeof plain) => w.stats.maxHp / w.stats.damageTakenMul;
    say(`  ${label.padEnd(44)} one ${ratio(0).map((x) => x.toFixed(2)).join(' ')}  six ${ratio(1).map((x) => x.toFixed(2)).join(' ')}   mean ${mean([...ratio(0), ...ratio(1)]).toFixed(2)}  heals ${got.map((g) => num(g[1].healPerSecond, 5, 1)).join('')}  holds ${(tough(full) / tough(plain)).toFixed(2)}`);
  };
  say(`damage against the same Loom without it (Looms: ${LOOMS.join(' | ')}); health a second against six; toughness`);
  for (const r of RELICS) row(`${r.rarity.slice(0, 4)} ${relicCategory(r).slice(0, 4)} ${r.name}`, [r.id]);
  for (const s of RELIC_SETS) { row(`set of 2 ${s.name}`, s.pieces.slice(0, 2)); row(`set of 3 ${s.name}`, [...s.pieces]); }
  flush();
}, LONG);

it.skipIf(part !== 'heroes')('balance probe: heroes', () => {
  const same = 'fire spark_bolt arcane rune_burst';
  say('hero      same Loom: one, six, surrounded, strikes+spells one   own first Loom: one, six   damage per mana   holds');
  for (const c of CHARACTERS) {
    const o: LoomSimOptions = { hero: c.id, warm: 5, duration: 25 };
    const a = simulateLoom(loomOf(same), o), b = simulateLoom(loomOf(same), { ...o, pack: true }), s = simulateLoom(loomOf(same), { ...o, surround: true, distance: 3 });
    const k = simulateLoom(loomOf(same), { ...o, play: 'both', distance: 1.6 });
    const own = c.startLoom.filter((x): x is string => !!x);
    const d = simulateLoom(own, o), e = simulateLoom(own, { ...o, pack: true });
    say(`  ${c.name.padEnd(8)}${[a, b, s, k, d, e].map((x) => num(x.dps, 7)).join('')}${num(a.damagePerMana, 8, 1)}   ${c.stats.maxHp} hp, ${c.stats.moveSpeed} m/s, ${c.stats.dashCharges} dashes`);
  }
  flush();
}, LONG);

it.skipIf(part !== 'stack')('balance probe: stack', () => {
  say('eight relics chosen one by one for the most of one thing, over the late gear of a build; damage to six and health a second');
  const ids = RELICS.map((r) => r.id);
  for (const name of ['lifesteal', 'magic damage', 'high critical', 'damage over time']) for (const goal of ['damage', 'healing'] as const) {
    const b = WAYS[name], gear = wearing(b, 2), loom = loomOf(b.loom[2]);
    const sim = (relics: string[], duration: number) => simulateLoom(loom, { hero: b.hero, gear, relics, play: b.play, pack: true, health: 0.5, distance: b.play === 'cast' ? undefined : 1.7, warm: 2, duration });
    const value = (r: string[]) => { const x = sim(r, 5); return goal === 'damage' ? x.dps : x.healPerSecond; };
    const got: string[] = [];
    let most = value(got);
    for (let k = 0; k < 8; k++) {
      let pick = '';
      for (const id of ids) if (!got.includes(id)) { const v = value([...got, id]); if (v > most * 1.005 + 0.01) { most = v; pick = id; } }
      if (!pick) break;
      got.push(pick);
    }
    const none = sim([], 20), all = sim(got, 20);
    say(`  ${name.padEnd(18)}${goal.padEnd(9)} damage ${num(none.dps)} -> ${num(all.dps)} (${(all.dps / none.dps).toFixed(2)}x)   health a second ${num(none.healPerSecond, 5, 1)} -> ${num(all.healPerSecond, 6, 1)}   ${got.map((g) => g.slice(6)).join(', ')}`);
  }
  flush();
}, LONG);

/**
 * The eleven ways of playing the balance brief asks about, at three moments of a run: with the first finds, half way (the
 * third world) and at the end (the fifth). Each has what such a player would have gathered by then, nothing perfect.
 */
interface Way { hero: string; loom: [string, string, string]; relics: [string[], string[], string[]]; gear: [string[], string[], string[]]; affixes: string[]; play: 'both' | 'cast' | 'gather' }
const NONE: string[] = [];
const WAYS: Record<string, Way> = {
  'high critical': { hero: 'char.kaizz', loom: ['lightning spark_bolt', 'keen_weave lightning spark_bolt spark_bolt', 'keen_weave keen_weave lightning spark_bolt spark_bolt'], relics: [NONE, ['stormglass_lens', 'weaver_thimble'], ['stormglass_lens', 'weaver_thimble', 'ashen_vow', 'prism_core']], gear: [NONE, ['needle_pair'], ['threadcutters', 'archivists_eye', 'arcanist_mantle', 'quick_wraps', 'hunter_boots', 'tidewater_charm', 'duelist_band']], affixes: ['affix.edge', 'affix.ruin', 'affix.might'], play: 'both' },
  'attack speed': { hero: 'char.kaizz', loom: ['lightning spark_bolt', 'lightning spark_bolt spark_bolt', 'quick_hands lightning spark_bolt spark_bolt spark_bolt'], relics: [NONE, ['swift_weave', 'mana_lotus'], ['swift_weave', 'mana_lotus', 'loomkeeper_seal', 'weaver_spindle']], gear: [NONE, ['moth_knives', 'quick_wraps'], ['threadcutters', 'vigil_hood', 'arcanist_mantle', 'harvest_hands', 'hunter_boots', 'tidewater_charm', 'duelist_band']], affixes: ['affix.haste', 'affix.shuttle'], play: 'both' },
  'magic damage': { hero: 'char.orin', loom: ['fire spark_bolt', 'fire empower spark_bolt arcane rune_burst', 'fire empower heavy_orb arcane empower rune_burst'], relics: [NONE, ['mana_lotus', 'ember_heart'], ['mana_lotus', 'ember_heart', 'star_anvil', 'glass_focus']], gear: [NONE, ['ashwood_crook', 'vigil_hood'], ['void_catalyst', 'vigil_hood', 'arcanist_mantle', 'quick_wraps', 'hunter_boots', 'ember_locket', 'convergence']], affixes: ['affix.weave', 'affix.flow', 'affix.mana'], play: 'cast' },
  'crowd control': { hero: 'char.ilune', loom: ['ice spark_bolt', 'ice mire_field gravity rune_burst', 'ice expansion mire_field gravity rune_burst nature arc_chain'], relics: [NONE, ['frost_lattice', 'prism_shard'], ['frost_lattice', 'prism_shard', 'chorus_bell', 'prism_core']], gear: [NONE, ['bellwether_staff'], ['bellwether_staff', 'vigil_hood', 'guardian_plate', 'smith_grips', 'root_greaves', 'tidewater_charm', 'harvest_ring']], affixes: ['affix.potency', 'affix.flow'], play: 'cast' },
  'damage over time': { hero: 'char.sefa', loom: ['poison spark_bolt', 'poison mire_field fire spark_bolt', 'poison expansion mire_field fire mire_field blood orbit_shards'], relics: [NONE, ['prism_shard', 'ember_heart'], ['prism_shard', 'ember_heart', 'prism_core', 'mana_lotus']], gear: [NONE, ['ember_locket'], ['copyist_ledger', 'vigil_hood', 'arcanist_mantle', 'quick_wraps', 'hunter_boots', 'ember_locket', 'convergence']], affixes: ['affix.potency', 'affix.flow'], play: 'cast' },
  lifesteal: { hero: 'char.vessa', loom: ['blood weave_lash', 'blood weave_lash blood orbit_shards', 'blood orbit_shards blood weave_lash fire spark_bolt'], relics: [NONE, ['leech_fang', 'titan_heart'], ['leech_fang', 'titan_heart', 'crimson_grail', 'hungering_crown']], gear: [NONE, ['selvage_saber'], ['sanguine_edge', 'iron_brow', 'colossus_cage', 'harvest_hands', 'hunter_boots', 'last_breath', 'duelist_band']], affixes: ['affix.mend', 'affix.might', 'affix.health'], play: 'both' },
  survival: { hero: 'char.brann', loom: ['fire rune_burst', 'fire rune_burst mire_field', 'fire rune_burst light mire_field'], relics: [NONE, ['titan_heart', 'pilgrim_cowl'], ['titan_heart', 'pilgrim_cowl', 'second_breath', 'crimson_grail']], gear: [NONE, ['guardian_plate', 'iron_brow'], ['turnkey_blade', 'iron_brow', 'guardian_plate', 'smith_grips', 'root_greaves', 'last_breath', 'harvest_ring']], affixes: ['affix.health', 'affix.guard'], play: 'both' },
  'elemental explosions': { hero: 'char.orin', loom: ['fire rune_burst', 'arcane fire rune_burst ice rune_burst', 'arcane fire multishot rune_burst ice rune_burst'], relics: [NONE, ['ember_heart', 'mana_lotus'], ['ember_heart', 'mana_lotus', 'void_compass', 'echo_chime']], gear: [NONE, ['ember_locket', 'vigil_hood'], ['void_catalyst', 'vigil_hood', 'arcanist_mantle', 'quick_wraps', 'hunter_boots', 'ember_locket', 'convergence']], affixes: ['affix.weave', 'affix.potency'], play: 'cast' },
  'element combinations': { hero: 'char.ilune', loom: ['fire spark_bolt ice spark_bolt', 'arcane fire spark_bolt ice rune_burst', 'arcane fire multishot rune_burst lightning arc_chain'], relics: [NONE, ['prism_shard', 'chorus_horn'], ['prism_shard', 'chorus_horn', 'chorus_bell', 'prism_core']], gear: [NONE, ['marginalia'], ['storm_codex', 'vigil_hood', 'arcanist_mantle', 'quick_wraps', 'void_treads', 'tidewater_charm', 'convergence']], affixes: ['affix.weave', 'affix.flow'], play: 'cast' },
  'heavy weapons': { hero: 'char.brann', loom: ['fire rune_burst', 'fire rune_burst', 'fire rune_burst mire_field'], relics: [NONE, ['titan_heart', 'stormglass_lens'], ['titan_heart', 'stormglass_lens', 'star_anvil', 'hungering_crown']], gear: [NONE, ['woodward_axe', 'smith_grips'], ['last_verdict', 'iron_brow', 'colossus_cage', 'smith_grips', 'root_greaves', 'last_breath', 'duelist_band']], affixes: ['affix.might', 'affix.ruin'], play: 'gather' },
  'long range': { hero: 'char.sefa', loom: ['light prism_lance', 'light prism_lance empower spark_bolt', 'light empower prism_lance piercing spark_bolt'], relics: [NONE, ['mana_lotus', 'wanderer_soles'], ['mana_lotus', 'wanderer_soles', 'void_compass', 'glass_focus']], gear: [NONE, ['ashwood_crook'], ['void_catalyst', 'vigil_hood', 'arcanist_mantle', 'quick_wraps', 'hunter_boots', 'tidewater_charm', 'convergence']], affixes: ['affix.weave', 'affix.flow'], play: 'cast' },
};
const STAGES = [['early', 'biome.forgotten_forest'], ['middle', 'biome.crimson_citadel'], ['late', 'biome.void_dimension']] as const;
const piece = (id: string, affixes: string[]): GearItem => {
  const def = getGear(`gear.${id}`), rarity = def.legendary ? 'legendary' : 'uncommon';
  const fits = AFFIXES.filter((a) => a.slots.includes(def.slot)).map((a) => a.id).sort((a, b) => Number(affixes.includes(b)) - Number(affixes.includes(a)));
  return { uid: id, def: def.id, rarity, temper: 0, rolls: fits.slice(0, RARITY_POWER[rarity].rolls).map((affix) => ({ affix, q: 0.5 })) };
};
const wearing = (b: Way, stage: number) => b.gear[stage].map((id) => piece(id, b.affixes));
const relicsOf = (b: Way, stage: number) => b.relics[stage].map((r) => `relic.${r}`);

it.skipIf(part !== 'builds')('balance probe: builds', () => {
  say(`stage: damage a second to one and to six, health back a second, then ${RUNS} fights with that world's boss (from full health, robot slipping ${SLIPS}): won, seconds, health lost and healed (bars)`);
  for (const [name, b] of Object.entries(WAYS)) {
    say(name);
    STAGES.forEach(([stage, biome], k) => {
      const gear = wearing(b, k), relics = relicsOf(b, k), loom = loomOf(b.loom[k]);
      const o: LoomSimOptions = { hero: b.hero, gear, relics, play: gear.length ? b.play : b.play === 'gather' ? 'both' : b.play, health: 0.5, distance: b.play === 'cast' ? undefined : 1.7, warm: 5, duration: 20 };
      const one = simulateLoom(loom, o), six = simulateLoom(loom, { ...o, pack: true });
      let won = 0, seconds = 0, lost = 0, healed = 0;
      for (let i = 0; i < RUNS; i++) {
        const run = makeExpeditionRun(defaultProfile(), b.hero, 500 + i * 7919, biome);
        run.relics.length = 0;
        for (const id of relics) run.addRelic(id);
        for (let s = 0; s < run.loom.length; s++) run.loom[s] = loom[s] ?? null;
        run.recompile();
        for (const g of gear) run.equip(g);
        const w = worldForRun(run), room = w.floor.rooms[w.floor.bossRoom], bot = new Autopilot(w, { wary: true, slips: SLIPS, armed: true });
        w.player.x = room.cx + 0.5;
        w.player.y = room.cy + 2.5;
        w.player.hp = w.player.maxHp;
        let done = false, last = w.player.hp;
        w.events.on('hit', (e) => { if (e.toPlayer) lost += e.amount / w.player.maxHp; });
        w.events.on('kill', (e) => { if (e.boss) done = true; });
        for (let t = 0; t < 400 * 60 && !done && !w.gameOver; t++) {
          w.update(DT, bot.next(DT));
          if (w.player.hp > last) healed += (w.player.hp - last) / w.player.maxHp;
          last = w.player.hp;
          seconds += DT;
        }
        if (done) won++;
      }
      say(`  ${stage.padEnd(8)}${num(one.dps)}${num(six.dps)}${num(six.healPerSecond, 7, 1)}   ${num((100 * won) / RUNS, 4)} %${num(seconds / RUNS)} s  lost ${num(lost / RUNS, 5, 2)}  healed ${num(healed / RUNS, 5, 2)}`);
    });
  }
  flush();
}, LONG);
