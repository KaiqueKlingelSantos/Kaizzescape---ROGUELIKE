import { describe, expect, it } from 'vitest';
import { ROOMS } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { GEAR_ECONOMY, GEAR_LOOT, getGear, type GearSlot } from '../src/data/gear';
import { gearPrice, type GearItem } from '../src/sim/gearItems';
import { RunState } from '../src/sim/run';
import type { Interactable } from '../src/sim/types';
import { EMPTY_INPUT, World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';
import { DT, makeWorld, readyEnemy, record, step } from './helpers';

const drops = (w: World): Interactable[] => w.interactables.filter((i) => i.kind === 'gearDrop' && !i.used);
const chestIn = (w: World, type: 'treasure' | 'secret') => w.interactables.find((i) => i.kind === 'chest' && w.floor.rooms[i.room].type === type);
/** Worlds that hold a chest of this kind. */
function* worlds(n: number, from = 1): Generator<World> {
  for (let s = from; s < from + n; s++) yield makeWorld(s);
}
const open = (w: World, it: Interactable) => { w.rooms.interact(it); step(w, Math.ceil(ROOMS.chestOpening / DT) + 2); };
const rare = (g: GearItem) => ['rare', 'epic', 'legendary'].includes(g.rarity);

describe('where gear comes from', () => {
  it('a treasure chest holds a piece now and then, beside its usual prize', () => {
    let chests = 0, found = 0;
    for (const w of worlds(260)) {
      const it = chestIn(w, 'treasure');
      if (!it) continue;
      chests++;
      open(w, it);
      const d = drops(w);
      expect(d.length).toBeLessThanOrEqual(1);
      if (d.length) { found++; expect(d[0].gear).toHaveLength(1); expect(Math.hypot(d[0].x - it.x, d[0].y - it.y)).toBeLessThan(3); }
    }
    expect(chests).toBeGreaterThan(150);
    expect(found / chests).toBeGreaterThan(GEAR_LOOT.chest.chance - 0.1);
    expect(found / chests).toBeLessThan(GEAR_LOOT.chest.chance + 0.1);
  }, 30000); // 260 whole floors

  it('a hidden chest always holds a rare one or better', () => {
    let n = 0;
    for (const w of worlds(60)) {
      const it = chestIn(w, 'secret');
      if (!it) continue;
      n++;
      open(w, it);
      expect(drops(w)).toHaveLength(1);
      expect(rare(drops(w)[0].gear![0])).toBe(true);
    }
    expect(n).toBeGreaterThan(5);
  });

  it('elites leave one at times; common foes never do', () => {
    let left = 0;
    for (const w of worlds(150)) {
      const common = readyEnemy(w, 'enemy.thornling', 2);
      w.killActor(common);
      expect(drops(w)).toHaveLength(0);
      const e = readyEnemy(w, 'enemy.thornling', 2);
      e.elite = true;
      w.killActor(e);
      left += drops(w).length;
      for (const d of drops(w)) expect(d.gear![0].rarity).not.toBe('common');
    }
    expect(left / 150).toBeGreaterThan(GEAR_LOOT.elite.chance - 0.12);
    expect(left / 150).toBeLessThan(GEAR_LOOT.elite.chance + 0.12);
  });

  it('a boss leaves two different pieces, rare or better: one may be kept', () => {
    const w = makeWorld(5);
    const room = w.rooms.bossRoom;
    w.player.x = room.cx + 0.5; w.player.y = room.cy + 3.5;
    const boss = w.spawnEnemy(w.biome.bossId, room.cx + 0.5, room.cy + 0.5, { room: room.index });
    boss.ai!.state = 'chase'; boss.phase = 3;
    w.killActor(boss);
    step(w, Math.ceil((ROOMS.bossPortalDelay + 1) / DT)); // the kill's hit stop holds time first
    const [d] = drops(w);
    expect(d.gear).toHaveLength(2);
    expect(d.gear!.every(rare)).toBe(true);
    expect(d.gear![0].def).not.toBe(d.gear![1].def);
    const pick = d.gear![1];
    expect(w.rooms.takeGear(d.id, pick.uid, false)).toBe(true);
    expect(w.run.gearPack).toEqual([pick]);
    expect(w.rooms.takeGear(d.id, d.gear![0].uid, false)).toBe(false);
    expect(w.run.gearFound).toEqual([pick.uid]);
  });

  it('the shop of a journey sells one, at a price its worth sets', () => {
    let n = 0;
    for (const w of worlds(20)) {
      const it = w.interactables.find((i) => i.kind === 'shopGear');
      if (!w.floor.rooms.some((r) => r.type === 'shop')) continue;
      n++;
      expect(it!.gear).toHaveLength(1);
      expect(it!.price).toBe(w.run.price(gearPrice(it!.gear![0])));
      const ev = record(w, ['purchaseFailed', 'gearTaken']);
      w.run.gold = it!.price - 1;
      expect(w.rooms.buyGear(it!.id, true)).toBe(false);
      expect(ev.purchaseFailed).toHaveLength(1);
      w.run.gold = it!.price;
      expect(w.rooms.buyGear(it!.id, true)).toBe(true);
      expect(w.run.gold).toBe(0);
      expect(w.run.worn[getGear(it!.gear![0].def).slot as GearSlot]).toBe(it!.gear![0]);
      expect(w.rooms.buyGear(it!.id, true)).toBe(false);
    }
    expect(n).toBeGreaterThan(5);
  });

  it('prices grow with rarity and with what was rolled', () => {
    const at = (rarity: GearItem['rarity'], q: number): GearItem => ({ uid: 'x', def: 'gear.iron_brow', rarity, temper: 0, rolls: rarity === 'common' ? [] : [{ affix: 'affix.mana', q }] });
    expect(gearPrice(at('common', 0))).toBe(GEAR_ECONOMY.price.common);
    expect(gearPrice(at('rare', 1))).toBeGreaterThan(gearPrice(at('rare', 0)));
    expect(gearPrice(at('epic', 0))).toBeGreaterThan(gearPrice(at('rare', 1)));
  });
});

describe('what was left behind', () => {
  it('comes along through the portal: single pieces as they are, the better of a choice', () => {
    const w = makeWorld(9);
    const e = readyEnemy(w, 'enemy.thornling', 2);
    w.rooms.dropGear(e.x, e.y, 0, [{ uid: 'run.90', def: 'gear.iron_brow', rarity: 'uncommon', temper: 0, rolls: [] }]);
    w.rooms.dropGear(e.x, e.y, 0, [{ uid: 'run.91', def: 'gear.hunter_boots', rarity: 'rare', temper: 0, rolls: [] }, { uid: 'run.92', def: 'gear.void_treads', rarity: 'legendary', temper: 0, rolls: [] }]);
    w.rooms.interact({ id: 1, kind: 'exitPortal', x: 0, y: 0, room: 0, used: false, price: 0, itemId: null, choices: [], paid: false });
    expect(w.run.gearFound.sort()).toEqual(['run.90', 'run.92']);
  });

  it('a chest still opening gives its piece too', () => {
    for (const w of worlds(60)) {
      const it = chestIn(w, 'secret');
      if (!it) continue;
      w.rooms.interact(it);
      w.rooms.interact({ id: 1, kind: 'exitPortal', x: 0, y: 0, room: 0, used: false, price: 0, itemId: null, choices: [], paid: false });
      expect(w.run.gearFound).toHaveLength(1);
      return;
    }
    throw new Error('no secret chest');
  });
});

describe('the rest of the loot', () => {
  it('falls exactly as it did: gear rolls on its own dice', () => {
    // Every shop, kit and chest roll of a floor, with the gear dice in different states.
    const contents = (skip: number) => BIOMES.filter((b) => b.implemented && !b.hub).map((b) => {
      const run = new RunState(77, 'char.kaizz', [], [], 0, [{ biomeId: b.id, kind: 'floor' }]);
      for (let i = 0; i < skip; i++) run.gearRng.next();
      const w = new World(generateFloor(77, b), run);
      for (const it of [...w.interactables]) if (it.kind === 'chest') w.rooms.interact(it);
      return JSON.stringify([w.interactables.filter((i) => i.kind !== 'gearDrop' && i.kind !== 'shopGear').map((i) => [i.kind, i.x, i.y, i.itemId, i.choices, i.price]), run.bag, run.relics, run.gold, run.fusionCatalysts, run.lootRng.getState()]);
    });
    expect(contents(5)).toEqual(contents(0));
  });

  it('gear is not to be changed while a fight is on', () => {
    const w = makeWorld(3);
    w.rooms.dropGear(w.player.x, w.player.y, w.floor.startRoom, [{ uid: 'run.1', def: 'gear.iron_brow', rarity: 'uncommon', temper: 0, rolls: [] }]);
    w.update(DT, EMPTY_INPUT);
    w.rooms.state[w.rooms.current].phase = 'active';
    readyEnemy(w, 'enemy.thornling', 6);
    const [d] = drops(w);
    expect(w.rooms.takeGear(d.id, 'run.1', true)).toBe(true);
    // Taken, but it waits in the pack.
    expect(w.run.worn.head).toBeUndefined();
    expect(w.rooms.wear(w.run.gearPack[0])).toBe(false);
    w.rooms.state[w.rooms.current].phase = 'cleared';
    expect(w.rooms.wear(w.run.gearPack[0])).toBe(true);
    expect(w.run.worn.head?.uid).toBe('run.1');
    expect(w.rooms.takeOff('head')).toBe(true);
    expect(w.run.worn.head).toBeUndefined();
  });
});
