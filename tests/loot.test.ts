import { describe, expect, it } from 'vitest';
import { CHEST_REWARDS, ECONOMY } from '../src/data/balance';
import { CONTENT_PT } from '../src/data/contentText';
import { availableFusions, FUSION_RECIPES, fusionOf, recipesUsing, validateRecipes } from '../src/data/fusions';
import { RELIC_SETS, RELICS, relicCategory, relicModifiers, setProgress } from '../src/data/relics';
import { getSigil, LOOT_SIGILS, SIGILS } from '../src/data/sigils';
import { compileLoom } from '../src/magic/compiler';
import { REACTIONS } from '../src/data/elements';
import { SYNERGIES } from '../src/data/synergies';
import { ACHIEVEMENTS, CONSTELLATION } from '../src/meta/progression';
import { spawnCast } from '../src/sim/spells';
import { RunState } from '../src/sim/run';
import type { Interactable } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { DT, makeWorld, readyEnemy, record, step } from './helpers';

const compile = (...ids: Array<string | null>) => compileLoom(ids.map((id) => (id ? getSigil(id) : null)));
const activeProjectiles = (w: World) => w.projectiles.filter((p) => p.active);

/** Casts the first compiled cast of `ids` from the player toward +y. */
function cast(w: World, ...ids: string[]): void {
  const c = compile(...ids).casts[0];
  spawnCast(w, c, w.player.x, w.player.y, 0, 1, 1);
}

describe('Loot catalog (spec §3.4 and §6)', () => {
  it('has at least 48 loot sigils, 16 fusions and 40 relics with unique ids', () => {
    expect(LOOT_SIGILS.length).toBeGreaterThanOrEqual(48);
    expect(SIGILS.filter((s) => s.fusion).length).toBe(16);
    expect(RELICS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(SIGILS.map((s) => s.id)).size).toBe(SIGILS.length);
    expect(new Set(RELICS.map((r) => r.id)).size).toBe(RELICS.length);
  });

  it('every pillar component kind is covered by at least two sigils', () => {
    const tags = (t: string) => SIGILS.filter((s) => s.tags.includes(t) || s.delivery === t).length;
    for (const kind of ['projectile', 'beam', 'area', 'summon', 'trap', 'trajectory', 'pierce', 'split', 'multishot', 'ricochet']) {
      expect(tags(kind), kind).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Fusion recipes', () => {
  it('validate: ids exist, results are fusions, ingredients are not', () => {
    expect(validateRecipes()).toEqual([]);
  });

  it('are symmetric, with no duplicate pair and no duplicate result', () => {
    const pairs = new Set<string>();
    const results = new Set<string>();
    for (const r of FUSION_RECIPES) {
      expect(fusionOf(r.a, r.b)).toBe(r);
      expect(fusionOf(r.b, r.a)).toBe(r);
      const key = [r.a, r.b].sort().join('|');
      expect(pairs.has(key), key).toBe(false);
      expect(results.has(r.result), r.result).toBe(false);
      pairs.add(key);
      results.add(r.result);
    }
    expect(fusionOf('sigil.spark_bolt', 'sigil.spark_bolt')).toBeUndefined();
  });

  it('every fusion sigil has exactly one recipe, and fusions never drop as loot', () => {
    for (const s of SIGILS.filter((x) => x.fusion)) expect(FUSION_RECIPES.filter((r) => r.result === s.id), s.id).toHaveLength(1);
    expect(LOOT_SIGILS.some((s) => s.fusion)).toBe(false);
    const run = new RunState(3, 'char.kaizz', [], SIGILS.map((s) => s.id));
    for (let i = 0; i < 40; i++) for (const id of run.rollSigilChoices(6, 3)) expect(getSigil(id).fusion).toBeFalsy();
  });

  it('availableFusions needs both ingredients; one copy cannot fill both sides', () => {
    expect(availableFusions(['sigil.spark_bolt'])).toEqual([]);
    expect(availableFusions(['sigil.spark_bolt', 'sigil.multishot']).map((r) => r.result)).toEqual(['sigil.fusion.spark_volley']);
    expect(recipesUsing('sigil.homing').map((r) => r.result).sort()).toEqual(['sigil.fusion.creeping_bog', 'sigil.fusion.seeker_coil']);
  });
});

describe('RunState.fuse', () => {
  it('consumes both ingredients from the bag and adds the fusion', () => {
    const run = new RunState(1, 'char.kaizz', [], []);
    run.bag = ['sigil.spark_bolt', 'sigil.multishot', 'sigil.homing'];
    expect(run.fuse('sigil.multishot', 'sigil.spark_bolt')).toBe('sigil.fusion.spark_volley');
    expect(run.bag).toEqual(['sigil.homing', 'sigil.fusion.spark_volley']);
    expect(run.fusionsMade).toEqual(['sigil.fusion.spark_volley']);
  });

  it('a woven ingredient hands its Loom slot to the fusion, and the Loom recompiles', () => {
    const run = new RunState(1, 'char.kaizz', [], []);
    run.loom = ['sigil.coil_bolt', null, null, null];
    run.bag = ['sigil.homing'];
    run.recompile();
    expect(run.fuse('sigil.coil_bolt', 'sigil.homing')).toBe('sigil.fusion.seeker_coil');
    expect(run.loom[0]).toBe('sigil.fusion.seeker_coil');
    expect(run.bag).toEqual([]);
    expect(run.compiled.casts[0].nodes[0].delivery.id).toBe('sigil.fusion.seeker_coil');
  });

  it('refuses pairs without a recipe or with a missing ingredient', () => {
    const run = new RunState(1, 'char.kaizz', [], []);
    run.bag = ['sigil.spark_bolt', 'sigil.homing'];
    expect(run.fuse('sigil.spark_bolt', 'sigil.homing')).toBeNull();
    expect(run.fuse('sigil.spark_bolt', 'sigil.multishot')).toBeNull();
    expect(run.bag).toEqual(['sigil.spark_bolt', 'sigil.homing']);
  });
});

describe('Fusion Loom interactable', () => {
  function loomWorld(): { w: World; loom: Interactable } {
    const w = makeWorld();
    const loom: Interactable = { id: w.nextId(), kind: 'fusionLoom', x: w.player.x, y: w.player.y, room: w.floor.startRoom, used: false, price: ECONOMY.fusionPrice, itemId: null, choices: [], paid: false };
    w.interactables.push(loom);
    w.run.bag.push('sigil.spark_bolt', 'sigil.multishot');
    return { w, loom };
  }

  it('charges gold, emits fusion + loot, and works once', () => {
    const { w, loom } = loomWorld();
    w.run.gold = 80;
    const ev = record(w, ['fusion', 'loot']);
    expect(w.rooms.fuse(loom.id, 'sigil.spark_bolt', 'sigil.multishot')).toBe(true);
    expect(w.run.gold).toBe(80 - ECONOMY.fusionPrice);
    expect(loom.used).toBe(true);
    expect(ev.fusion).toHaveLength(1);
    expect(ev.loot).toEqual([expect.objectContaining({ kind: 'sigil', id: 'sigil.fusion.spark_volley' })]);
    w.run.bag.push('sigil.spark_bolt', 'sigil.multishot');
    expect(w.rooms.fuse(loom.id, 'sigil.spark_bolt', 'sigil.multishot')).toBe(false);
  });

  it('a catalyst pays instead of gold; without either it fails with a reason', () => {
    const { w, loom } = loomWorld();
    w.run.gold = 0;
    const ev = record(w, ['fusionFailed']);
    expect(w.rooms.fuse(loom.id, 'sigil.spark_bolt', 'sigil.multishot')).toBe(false);
    expect(ev.fusionFailed).toEqual([{ id: loom.id, reason: 'gold' }]);
    w.run.fusionCatalysts = 1;
    expect(w.rooms.fuse(loom.id, 'sigil.spark_bolt', 'sigil.multishot')).toBe(true);
    expect(w.run.fusionCatalysts).toBe(0);
    expect(w.run.gold).toBe(0);
  });

  it('shop rooms place a Fusion Loom', () => {
    for (const seed of [11, 12, 13, 14, 15, 16]) {
      const w = makeWorld(seed);
      const shops = w.floor.rooms.filter((r) => r.type === 'shop').map((r) => r.index);
      for (const room of shops) expect(w.interactables.some((i) => i.kind === 'fusionLoom' && i.room === room), `seed ${seed}`).toBe(true);
    }
  });
});

describe('New sigil behaviors', () => {
  it('Coil Bolt carries its built-in weave; built-ins stay on their own node', () => {
    const c = compile('sigil.twin_cast', 'sigil.coil_bolt', 'sigil.spark_bolt').casts[0];
    expect(c.nodes[0].mods.wave).toBeGreaterThan(0);
    expect(c.nodes[1].mods.wave).toBe(0);
  });

  it('fusion built-in elements merge with woven elements, never more than two', () => {
    for (const s of SIGILS.filter((x) => x.fusion)) {
      const c = compile('sigil.element.fire', 'sigil.element.ice', s.id).casts[0];
      expect(c.nodes[0].elements.length, s.id).toBeLessThanOrEqual(2);
      for (const e of s.builtInElements ?? []) expect(c.nodes[0].elements, s.id).toContain(e);
    }
  });

  it('Boomerang Blade flies out, turns back and is caught by the player', () => {
    const w = makeWorld();
    cast(w, 'sigil.boomerang_blade'); // toward +y: in this room it meets a wall and must turn back early
    const [b] = activeProjectiles(w);
    expect(b.boomerang).toBe(true);
    const y0 = w.player.y;
    let maxOut = 0;
    let returned = false;
    for (let i = 0; i < 600 && b.active; i++) {
      step(w, 1);
      maxOut = Math.max(maxOut, b.y - y0);
      if (b.returning) returned = true;
    }
    expect(maxOut).toBeGreaterThan(2);
    expect(returned).toBe(true);
    expect(b.active).toBe(false);
    expect(Math.hypot(b.x - w.player.x, b.y - w.player.y)).toBeLessThan(1); // caught, not broken on a wall
  });

  it('Boomerang Blade with open space turns back at half its life', () => {
    const w = makeWorld();
    const c = compile('sigil.boomerang_blade').casts[0];
    spawnCast(w, c, w.player.x, w.player.y, 1, 0, 1); // +x is open for > 8 m in this room
    const [b] = activeProjectiles(w);
    const x0 = w.player.x;
    let turnAt = -1;
    for (let i = 0; i < 600 && b.active; i++) {
      step(w, 1);
      if (b.returning && turnAt < 0) turnAt = b.x - x0;
    }
    expect(turnAt).toBeGreaterThan(b.speed * b.maxLife * 0.5 * 0.8);
    expect(b.active).toBe(false);
  });

  it('Mirror Shard also fires every projectile backwards', () => {
    const w = makeWorld();
    cast(w, 'sigil.mirror_shard', 'sigil.spark_bolt');
    const shots = activeProjectiles(w);
    expect(shots).toHaveLength(2);
    expect(Math.sign(shots[0].vy)).toBe(-Math.sign(shots[1].vy));
  });

  it('Blood Tithe costs health per cast but never the last point', () => {
    const c = compile('sigil.blood_tithe', 'sigil.spark_bolt').casts[0];
    expect(c.hpCost).toBe(3);
    const w = makeWorld();
    w.run.loom = ['sigil.blood_tithe', 'sigil.spark_bolt', null, null];
    w.run.recompile();
    const ev = record(w, ['hpPaid']);
    w.player.hp = 2;
    step(w, 30, { castHeld: true });
    expect(w.player.hp).toBe(1);
    expect(ev.hpPaid.length).toBeGreaterThanOrEqual(1);
    step(w, 60, { castHeld: true });
    expect(w.player.hp).toBe(1);
    expect(w.player.alive).toBe(true);
  });

  it('Gravity Well drags enemies toward its center', () => {
    const w = makeWorld();
    const c = compile('sigil.gravity_well').casts[0];
    spawnCast(w, c, w.player.x, w.player.y, 1, 0, 1);
    const zone = w.areas[w.areas.length - 1];
    expect(zone.pull).toBeGreaterThan(0);
    // A light foe at the edge of the field, held in place so only the pull moves it. On the player's side: the field
    // lands against the corridor's end wall, and a body overlapping that wall cannot move (pulls respect walls).
    const a = readyEnemy(w, 'enemy.thornling', zone.x - w.player.x - zone.radius * 0.8, 0);
    expect(w.map.circleFree(a.x, a.y, a.radius, w.map.walkablePredicate)).toBe(true);
    a.ai!.state = 'stagger';
    a.ai!.timer = 5;
    const d0 = Math.hypot(a.x - zone.x, a.y - zone.y);
    step(w, 30);
    expect(Math.hypot(a.x - zone.x, a.y - zone.y)).toBeLessThan(d0 - 0.5);
  });

  it('Bramble Totem is anchored where it was planted', () => {
    const w = makeWorld();
    cast(w, 'sigil.bramble_totem');
    const totem = w.summons[w.summons.length - 1];
    expect(totem.anchored).toBe(true);
    const x0 = totem.x;
    const y0 = totem.y;
    step(w, 40, { moveX: 1 });
    expect(totem.x).toBeCloseTo(x0, 5);
    expect(totem.y).toBeCloseTo(y0, 5);
  });

  it('Grove Warden fires a three-thorn volley', () => {
    const w = makeWorld();
    cast(w, 'sigil.fusion.grove_warden');
    expect(w.summons[w.summons.length - 1].volley).toBe(3);
  });

  it('Thread Snare roots what its blast catches', () => {
    const w = makeWorld();
    cast(w, 'sigil.thread_snare');
    expect(w.traps[w.traps.length - 1].rootOnBlast).toBe(true);
  });
});

describe('Relics: categories, sets, curses', () => {
  it('has 4 sets of 3, 6 cursed relics with a drawback, 8 boss relics', () => {
    expect(RELIC_SETS).toHaveLength(4);
    for (const set of RELIC_SETS) for (const id of set.pieces) expect(RELICS.find((r) => r.id === id)?.set).toBe(set.id);
    const cursed = RELICS.filter((r) => relicCategory(r) === 'cursed');
    expect(cursed).toHaveLength(6);
    const hurts = (m: { stat: string; op: string; value: number }) =>
      (m.op === 'add' && m.value < 0) || (m.op === 'mul' && (m.stat === 'damageTakenMul' || m.stat === 'manaCostMul' ? m.value > 1 : m.value < 1));
    for (const r of cursed) expect(r.modifiers.some(hurts), r.id).toBe(true);
    expect(RELICS.filter((r) => relicCategory(r) === 'boss')).toHaveLength(8);
  });

  it('set bonuses apply at 2 and 3 pieces', () => {
    const [a, b, c] = RELIC_SETS[0].pieces;
    expect(setProgress([a])[0].modifiers).toEqual([]);
    expect(setProgress([a, b])[0].modifiers).toEqual(RELIC_SETS[0].bonus2.modifiers);
    expect(setProgress([a, b, c])[0].modifiers).toEqual([...RELIC_SETS[0].bonus2.modifiers, ...RELIC_SETS[0].bonus3.modifiers]);
    const run = new RunState(1, 'char.kaizz', [], []);
    const base = run.getStats().rechargeMul;
    run.addRelic(a);
    run.addRelic(b);
    expect(run.getStats().rechargeMul).toBeCloseTo(base * 0.85, 6);
    const own = [a, b].flatMap((id) => RELICS.find((r) => r.id === id)!.modifiers);
    expect(relicModifiers([a, b])).toEqual([...own, ...RELIC_SETS[0].bonus2.modifiers]);
  });

  it('standard relic rolls never offer cursed or boss relics; each pool draws only its own', () => {
    const run = new RunState(5, 'char.kaizz', [], []);
    for (let i = 0; i < 50; i++) {
      for (const id of run.rollRelicChoices(3)) expect(['standard', 'set']).toContain(relicCategory(RELICS.find((r) => r.id === id)!));
      for (const id of run.rollRelicChoices(2, 'cursed')) expect(relicCategory(RELICS.find((r) => r.id === id)!)).toBe('cursed');
      for (const id of run.rollRelicChoices(2, 'boss')) expect(relicCategory(RELICS.find((r) => r.id === id)!)).toBe('boss');
    }
  });

  it('curses are real: more damage taken, less healing, pricier casts; drawbacks never break the hero', () => {
    const w = makeWorld();
    w.run.addRelic('relic.hungering_crown');
    w.run.addRelic('relic.bleeding_quill');
    w.run.addRelic('relic.ashen_vow');
    w.run.addRelic('relic.split_mirror');
    expect(w.stats.damageTakenMul).toBeCloseTo(1.25, 6);
    expect(w.stats.dashCharges).toBeGreaterThanOrEqual(1);
    w.player.hp = 50;
    w.healPlayer(20);
    expect(w.player.hp).toBeCloseTo(60, 6);
    expect(w.stats.manaCostMul).toBeCloseTo(1.15, 6);
  });

  it('a defeated boss leaves a choice of two boss relics and a Fusion Loom', () => {
    const w = makeWorld();
    const boss = w.spawnEnemy(w.biome.bossId, w.player.x + 4, w.player.y, { room: w.floor.rooms.find((r) => r.type === 'boss')!.index });
    w.rooms.onBossKilled(boss);
    step(w, Math.ceil(3 / DT));
    const bossRoom = w.floor.rooms.find((r) => r.type === 'boss')!.index;
    const offer = w.interactables.find((i) => i.kind === 'relicChoice' && i.room === bossRoom);
    expect(offer?.choices).toHaveLength(2);
    for (const id of offer!.choices) expect(relicCategory(RELICS.find((r) => r.id === id)!)).toBe('boss');
    expect(w.interactables.some((i) => i.kind === 'fusionLoom' && i.room === bossRoom)).toBe(true);
    expect(w.interactables.some((i) => i.kind === 'exitPortal')).toBe(true);
  });
});

describe('Chest reward table', () => {
  it('weights are positive per floor and shift toward relics and Echoes deeper in', () => {
    const f0 = CHEST_REWARDS.weightsByFloor(0);
    const f4 = CHEST_REWARDS.weightsByFloor(4);
    for (const v of [...Object.values(f0), ...Object.values(f4)]) expect(v).toBeGreaterThan(0);
    expect(f4.relic).toBeGreaterThan(f0.relic);
    expect(f4.echoCache).toBeGreaterThan(f0.echoCache);
    expect(f4.gold).toBeLessThan(f0.gold);
  });

  it('chests roll every outcome across seeds, and Echo caches pay out with the run', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const w = makeWorld(seed);
      const chest: Interactable = { id: w.nextId(), kind: 'chest', x: w.player.x, y: w.player.y, room: w.floor.startRoom, used: false, price: 0, itemId: null, choices: [], paid: false };
      w.interactables.push(chest);
      const ev = record(w, ['loot']);
      w.rooms.interact(chest);
      step(w, 30); // the lid comes up
      const kinds = (ev.loot as Array<{ kind: string }>).map((e) => e.kind);
      for (const k of kinds) seen.add(k);
      if (kinds.includes('echoes')) expect(w.run.bonusEchoes).toBeGreaterThan(0);
      if (kinds.includes('catalyst')) expect(w.run.fusionCatalysts).toBe(1);
    }
    for (const k of ['sigil', 'relic', 'gold', 'catalyst', 'echoes']) expect(seen.has(k), k).toBe(true);
  });
});

describe('PT-BR loot text', () => {
  it('every sigil, fusion, relic, relic set (with both bonuses) and achievement has PT-BR text', () => {
    for (const s of SIGILS) {
      expect(CONTENT_PT[s.id]?.name, s.id).toBeTruthy();
      expect(CONTENT_PT[s.id]?.description, s.id).toBeTruthy();
    }
    for (const r of RELICS) {
      expect(CONTENT_PT[r.id]?.name, r.id).toBeTruthy();
      expect(CONTENT_PT[r.id]?.description, r.id).toBeTruthy();
    }
    for (const set of RELIC_SETS) {
      expect(CONTENT_PT[set.id]?.name, set.id).toBeTruthy();
      expect(CONTENT_PT[`${set.id}.2`]?.description, set.id).toBeTruthy();
      expect(CONTENT_PT[`${set.id}.3`]?.description, set.id).toBeTruthy();
    }
    for (const a of ACHIEVEMENTS) expect(CONTENT_PT[a.id]?.name, a.id).toBeTruthy();
  });

  it('every synergy, reaction and Constellation node has a PT-BR name and description', () => {
    const ids = [...SYNERGIES.map((s) => s.id), ...REACTIONS.map((r) => `react.${r.id}`), ...CONSTELLATION.map((n) => n.id)];
    for (const id of ids) {
      expect(CONTENT_PT[id]?.name, id).toBeTruthy();
      expect(CONTENT_PT[id]?.description, id).toBeTruthy();
    }
  });
});
