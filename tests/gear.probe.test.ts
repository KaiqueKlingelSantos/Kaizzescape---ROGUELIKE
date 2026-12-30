/// <reference types="node" />
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { AFFIXES, GEAR, GEAR_ECONOMY, GEAR_SLOTS, getGear, RARITY_POWER, WEAPON_CLASSES, type GearSlot } from '../src/data/gear';
import type { Rarity } from '../src/data/sigils';
import { Autopilot } from '../src/dev/autopilot';
import { makeExpeditionRun } from '../src/meta/runSetup';
import { defaultProfile } from '../src/save/save';
import { worldForRun } from '../src/sim/floorFlow';
import type { GearItem } from '../src/sim/gearItems';
import { DT, makeWorld } from './helpers';
import { loomOf, simulateLoom, type LoomSimOptions } from './loomSim';

/**
 * Opt-in balance report for weapons and equipment (docs/equipment/PROJETO.md §9). `npm run probe:gear` runs the four
 * parts side by side. Same code, same numbers.
 *  - weapons: every weapon in the same hands, with and without spells, against one foe and against six.
 *  - builds:  the five reference builds, against the same hero with nothing on.
 *  - fights:  those builds in the rooms of the first and the fourth world, played by the robot.
 *  - extremes: a climb for the strongest set anybody could wear.
 * Dummies do not die, dodge or hit back, and the robot dodges badly: these numbers compare pieces with each other. They
 * do not say how strong or how pleasant a build is in a person's hands.
 */
const part = process.env.KZS_GEAR_PROBE;
const out: string[] = [];
const say = (s: string) => out.push(s);
const flush = (name: string) => {
  process.stdout.write(`\n=== Gear probe: ${name} ===\n${out.join('\n')}\n`);
  if (process.env.KZS_GEAR_OUT) writeFileSync(`${process.env.KZS_GEAR_OUT}/${name}.txt`, `${out.join('\n')}\n`);
};
const LONG = 600_000;
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];

/** A piece with the first properties its slot can roll, at the middle of their range. */
function piece(id: string, rarity: Rarity = 'rare', affixes?: string[], q = 0.5, temper = 0): GearItem {
  const def = getGear(id.startsWith('gear.') ? id : `gear.${id}`);
  const r: Rarity = def.legendary ? 'legendary' : rarity;
  const fits = affixes ?? AFFIXES.filter((a) => a.slots.includes(def.slot)).map((a) => a.id);
  return { uid: def.id, def: def.id, rarity: r, temper, rolls: fits.slice(0, RARITY_POWER[r].rolls).map((affix) => ({ affix, q })) };
}

/** Two elements and nothing that holds a foe: ice would scatter the pack and blur what the weapons do. */
const LOOM = loomOf('fire spark_bolt arcane rune_burst');
/** Where one stands to fight: the spear at its tip, the other blades close, magic at a distance. */
const stand = (w?: GearItem): number => ({ sword: 1.6, dagger: 1.4, axe: 1.7, spear: 3.2, staff: 5, grimoire: 5 })[w ? getGear(w.def).weapon! : 'sword'];
const run = (gear: GearItem[], o: LoomSimOptions) => simulateLoom(LOOM, { gear, distance: stand(gear.find((g) => getGear(g.def).slot === 'weapon')), warm: 5, duration: 20, ...o });

it.skipIf(part !== 'weapons')('gear probe: weapons', () => {
  const bare = { one: run([], { play: 'strike' }).dps, both: run([], { play: 'both' }).dps, pack: run([], { play: 'both', pack: true }).dps };
  say(`damage per second, Kaizz, rare (or legendary)   sequence: one, six   gathered: one, six   with spells: one, six (against empty hands)`);
  say(`  ${'empty hands'.padEnd(20)}${bare.one.toFixed(0).padStart(7)}${run([], { play: 'strike', pack: true }).dps.toFixed(0).padStart(7)}${''.padStart(16)}${bare.both.toFixed(0).padStart(9)}${bare.pack.toFixed(0).padStart(7)}`);
  // Staff and book fight from afar: what they add shows against the same spells from the same place.
  const far = { one: run([], { distance: 5 }).dps, pack: run([], { distance: 5, pack: true }).dps };
  say(`  ${'spells alone, afar'.padEnd(20)}${''.padStart(30)}${far.one.toFixed(0).padStart(9)}${far.pack.toFixed(0).padStart(7)}`);
  const rows: { c: string; both: number; pack: number }[] = [];
  for (const c of WEAPON_CLASSES) for (const g of GEAR.filter((x) => x.weapon === c)) {
    const it = [piece(g.id)];
    const d = (o: LoomSimOptions) => run(it, o).dps;
    const both = d({ play: 'both' }), pack = d({ play: 'both', pack: true });
    rows.push({ c, both, pack });
    say(`  ${g.name.padEnd(20)}${d({ play: 'strike' }).toFixed(0).padStart(7)}${d({ play: 'strike', pack: true }).toFixed(0).padStart(7)}  ${d({ play: 'gather' }).toFixed(0).padStart(7)}${d({ play: 'gather', pack: true }).toFixed(0).padStart(7)}  ${both.toFixed(0).padStart(7)}${pack.toFixed(0).padStart(7)}   (${(both / bare.both).toFixed(2)}, ${(pack / bare.pack).toFixed(2)})`);
  }
  const m = median(rows.map((r) => r.both)), mp = median(rows.map((r) => r.pack));
  say(`strongest against the median weapon: one ${(Math.max(...rows.map((r) => r.both)) / m).toFixed(2)}, six ${(Math.max(...rows.map((r) => r.pack)) / mp).toFixed(2)}`);
  flush('weapons');
}, LONG);

/** The five reference builds: who wears them, what they weave, and how they fight. */
const BUILDS: Record<string, { hero: string; loom: string; gear: string[]; affixes?: string[]; play: 'both' | 'cast' | 'gather'; health?: number }> = {
  Berserker: { hero: 'char.vessa', loom: 'blood weave_lash fire spark_bolt', gear: ['sanguine_edge', 'iron_brow', 'colossus_cage', 'harvest_hands', 'hunter_boots', 'last_breath', 'duelist_band'], play: 'both', health: 0.4 },
  Arcanist: { hero: 'char.orin', loom: 'fire spark_bolt arcane rune_burst', gear: ['void_catalyst', 'vigil_hood', 'arcanist_mantle', 'quick_wraps', 'hunter_boots', 'tidewater_charm', 'convergence'], play: 'both' },
  Assassin: { hero: 'char.kaizz', loom: 'lightning spark_bolt spark_bolt', gear: ['threadcutters', 'archivists_eye', 'arcanist_mantle', 'harvest_hands', 'void_treads', 'tidewater_charm', 'duelist_band'], play: 'both' },
  Guardian: { hero: 'char.brann', loom: 'fire rune_burst mire_field', gear: ['last_verdict', 'iron_brow', 'guardian_plate', 'smith_grips', 'root_greaves', 'last_breath', 'harvest_ring'], play: 'gather' },
  Elementalist: { hero: 'char.ilune', loom: 'fire spark_bolt arcane rune_burst', gear: ['storm_codex', 'vigil_hood', 'arcanist_mantle', 'quick_wraps', 'void_treads', 'tidewater_charm', 'convergence'], play: 'both' },
};
const worn = (b: (typeof BUILDS)[string]) => b.gear.map((id) => piece(id));

it.skipIf(part !== 'builds')('gear probe: builds', () => {
  say('build          one foe: bare, dressed (x)     six foes: bare, dressed (x)     holds: health / damage taken   walks   heals/s');
  const rows: { name: string; one: number; six: number; tough: number }[] = [];
  for (const [name, b] of Object.entries(BUILDS)) {
    const gear = worn(b);
    const d = (g: GearItem[], pack: boolean) => simulateLoom(loomOf(b.loom), { hero: b.hero, gear: g, play: b.play, pack, health: b.health, distance: stand(gear[0]), warm: 5, duration: 20 });
    const [a, x, ap, xp] = [d([], false), d(gear, false), d([], true), d(gear, true)];
    const plain = makeWorld(1, { character: b.hero }), full = makeWorld(1, { character: b.hero });
    for (const g of gear) full.run.equip(g);
    const tough = (s: typeof plain.stats) => s.maxHp / s.damageTakenMul;
    rows.push({ name, one: x.dps, six: xp.dps, tough: tough(full.stats) });
    say(`  ${name.padEnd(13)}${a.dps.toFixed(0).padStart(6)}${x.dps.toFixed(0).padStart(6)} (${(x.dps / a.dps).toFixed(2)})${ap.dps.toFixed(0).padStart(16)}${xp.dps.toFixed(0).padStart(6)} (${(xp.dps / ap.dps).toFixed(2)})${tough(plain.stats).toFixed(0).padStart(16)} -> ${tough(full.stats).toFixed(0).padStart(4)} (${(tough(full.stats) / tough(plain.stats)).toFixed(2)})${(full.stats.moveSpeed / plain.stats.moveSpeed).toFixed(2).padStart(10)}${xp.healPerSecond.toFixed(1).padStart(9)}`);
  }
  for (const k of ['one', 'six'] as const) say(`${k === 'one' ? 'one foe' : 'six foes'}: each against the median of the other four: ${rows.map((r) => `${r.name} ${(r[k] / median(rows.filter((x) => x !== r).map((x) => x[k]))).toFixed(2)}`).join(', ')}`);
  flush('builds');
}, LONG);

// These two always run: short versions of the report that hold what it found.
it('no reference build is worth twice the median of the other four, and each gains from what it wears', () => {
  for (const pack of [false, true]) {
    const d = Object.values(BUILDS).map((b) => {
      const [plain, dressed] = [[], worn(b)].map((gear) => simulateLoom(loomOf(b.loom), { hero: b.hero, gear, play: b.play, pack, health: b.health, distance: stand(piece(b.gear[0])), warm: 3, duration: 8 }).dps);
      expect(dressed / plain).toBeGreaterThan(1.5);
      return dressed;
    });
    d.forEach((x, i) => expect(x / median(d.filter((_, k) => k !== i)), Object.keys(BUILDS)[i]).toBeLessThan(2));
  }
}, 20_000);

it('no weapon is worth twice the median weapon against one foe, and a staff or a book beats spells alone from the same place', () => {
  const short = { warm: 3, duration: 8 };
  const afar = run([], { ...short, distance: 5 }).dps;
  const weapons = GEAR.filter((g) => g.weapon);
  const d = weapons.map((g) => run([piece(g.id)], { ...short, play: 'both' }).dps);
  weapons.forEach((g, i) => {
    expect(d[i] / median(d), g.id).toBeLessThan(2);
    if (g.weapon === 'staff' || g.weapon === 'grimoire') expect(d[i] / afar, g.id).toBeGreaterThan(1);
  });
}, 20_000);

it.skipIf(!part?.startsWith('fights'))('gear probe: fights', () => {
  const biome = part === 'fights1' ? 'biome.forgotten_forest' : 'biome.arcane_ruins';
  say(`${biome.slice(6)}: seconds a fight and health lost a fight, bare against dressed (robot, ${process.env.KZS_GEAR_RUNS ?? 16} floors)`);
  for (const [name, b] of Object.entries(BUILDS)) {
    const play = (gear: GearItem[]) => {
      let rooms = 0, time = 0, lost = 0;
      for (let i = 0; i < Number(process.env.KZS_GEAR_RUNS ?? 16); i++) {
        const r = makeExpeditionRun(defaultProfile(), b.hero, 500 + i * 7919, biome);
        loomOf(b.loom).forEach((id, k) => { r.loom[k] = id; });
        r.recompile();
        for (const g of gear) r.equip(g);
        const w = worldForRun(r), bot = new Autopilot(w, { armed: true });
        let start = 0, taken = 0, done = false;
        w.events.on('hit', (e) => { if (e.toPlayer) taken += e.amount; });
        w.events.on('roomLocked', (e) => { start = w.time; taken = 0; done = w.floor.rooms[e.room].type === 'boss'; w.player.hp = w.player.maxHp; });
        w.events.on('roomCleared', (e) => { if (w.floor.rooms[e.room].type === 'combat') { rooms++; time += w.time - start; lost += taken / w.player.maxHp; } });
        for (let k = 0; k < 300 * 60 && !done && !w.victory; k++) {
          if (w.player.hp < w.player.maxHp * 0.35) w.player.hp = w.player.maxHp * (b.health ? 0.5 : 1);
          w.update(DT, bot.next(DT));
        }
      }
      return { rooms, time: time / rooms, lost: lost / rooms };
    };
    const a = play([]), x = play(worn(b));
    say(`  ${name.padEnd(13)}${a.time.toFixed(1).padStart(6)} -> ${x.time.toFixed(1).padStart(5)} s (${(a.time / x.time).toFixed(2)}x faster)   ${(100 * a.lost).toFixed(0).padStart(4)} -> ${(100 * x.lost).toFixed(0).padStart(3)} % of its health   (${a.rooms} and ${x.rooms} fights)`);
  }
  flush(part!);
}, LONG);

it.skipIf(!part?.startsWith('extremes'))('gear probe: extremes', () => {
  const pack = part === 'extremes6';
  // The best a piece can ever be: epic or legendary, fully tempered, perfect rolls.
  const top = GEAR_ECONOMY.temper.length;
  const OFFENSE: Record<GearSlot, string[]> = {
    weapon: ['affix.might', 'affix.edge'], head: ['affix.weave', 'affix.flow'], body: ['affix.mana', 'affix.health'], hands: ['affix.haste', 'affix.ruin'],
    feet: ['affix.stride', 'affix.guard'], neck: ['affix.potency', 'affix.shuttle'], ring: ['affix.edge', 'affix.weave'],
  };
  const best = (id: string, slot: GearSlot) => piece(id, 'epic', OFFENSE[slot], 1, top);
  const score = (g: GearItem[]) => Math.max(...(['both', 'gather'] as const).map((play) => simulateLoom(LOOM, { gear: g, play, pack, distance: stand(g[0]), warm: 3, duration: 8 }).dps));
  const bare = score([]);
  say(`${pack ? 'six foes' : 'one foe'}: strongest set per kind of weapon, everything tempered and perfect (empty hands ${bare.toFixed(0)})`);
  for (const c of WEAPON_CLASSES) {
    const set = new Map<GearSlot, string>();
    const items = () => GEAR_SLOTS.filter((s) => set.has(s)).map((s) => best(set.get(s)!, s));
    let most = 0;
    for (const s of GEAR_SLOTS) {
      let pick = '';
      for (const g of GEAR.filter((x) => x.slot === s && (s !== 'weapon' || x.weapon === c))) {
        set.set(s, g.id);
        const v = score(items());
        if (v > most) { most = v; pick = g.id; }
      }
      if (pick) set.set(s, pick); else set.delete(s);
    }
    say(`  ${c.padEnd(9)}${most.toFixed(0).padStart(6)} (${(most / bare).toFixed(2)}x)  ${[...set.values()].map((i) => i.slice(5)).join(', ')}`);
  }
  flush(part!);
}, LONG);
