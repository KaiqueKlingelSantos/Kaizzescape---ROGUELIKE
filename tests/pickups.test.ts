import { describe, expect, it } from 'vitest';
import { PICKUPS, ROOMS } from '../src/data/balance';
import type { Interactable, Pickup } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { DT, makeWorld, record, step } from './helpers';

/** docs/loot-overhaul/PILOTO.md §7. */
const drop = (w: World, kind: Pickup['kind'], dx: number, amount = 5): Pickup => {
  w.dropPickup(kind, w.player.x + dx, w.player.y, amount);
  const k = w.pickups.at(-1)!;
  k.vx = k.vy = 0;
  return k;
};
const chestAt = (w: World): Interactable => {
  const it: Interactable = { id: w.nextId(), kind: 'chest', x: w.player.x + 1.4, y: w.player.y, room: w.floor.startRoom, used: false, price: 0, itemId: null, choices: [], paid: false };
  w.interactables.push(it);
  return it;
};

describe('what lies on the floor', () => {
  it('lands before it is drawn in, then speeds up without a jump', () => {
    const w = makeWorld(5), k = drop(w, 'gold', 2.4), at = k.x;
    step(w, Math.floor(PICKUPS.settle.gold / DT) - 1);
    expect(k.x).toBe(at);
    let last = 0, most = 0;
    for (let i = 0; i < 120 && w.pickups.includes(k); i++) {
      step(w, 1);
      if (!w.pickups.includes(k)) break;
      const v = Math.hypot(k.vx, k.vy);
      most = Math.max(most, v - last);
      last = v;
    }
    expect(w.pickups).not.toContain(k);
    expect(last).toBeGreaterThan(5);
    expect(most).toBeLessThan(2.5);
  });

  it('reaches a hero who is running away', () => {
    const w = makeWorld(5), k = drop(w, 'gold', -2.2);
    step(w, Math.ceil(PICKUPS.settle.gold / DT) + 6);
    expect(k.pull).toBeGreaterThan(0);
    for (let i = 0; i < 90 && w.pickups.includes(k); i++) step(w, 1, { moveX: 1 });
    expect(w.pickups).not.toContain(k);
  });

  it('does not set off through a wall, but is never lost behind one', () => {
    const w = makeWorld(5), p = w.player, k = drop(w, 'gold', 2.5);
    const wall = Math.floor(p.y) * w.map.width + Math.floor(p.x + 1.3);
    for (const d of [-w.map.width, 0, w.map.width]) w.map.tiles[wall + d] = Tile.Wall;
    step(w, Math.ceil(1.5 / DT));
    expect(k.pull).toBe(0);
    step(w, Math.ceil(PICKUPS.patience / DT));
    expect(k.pull).toBeGreaterThan(0);
  });

  it('waits when it cannot be used', () => {
    const w = makeWorld(5), k = drop(w, 'heal', 1);
    step(w, 120);
    expect(w.pickups).toContain(k);
    expect(k.pull).toBe(0);
    w.player.hp = 20;
    step(w, 60);
    expect(w.pickups).not.toContain(k);
  });
});

describe('a chest', () => {
  it('pays into the bag at the touch, and shows it when the lid is up', () => {
    const w = makeWorld(7), it = chestAt(w), ev = record(w, ['chestOpen', 'loot']);
    w.run.rollChestReward = () => 'relic';
    w.rooms.interact(it);
    expect(it.used).toBe(true);
    expect(w.run.relics).toHaveLength(1);
    expect(ev.chestOpen).toHaveLength(1);
    expect(ev.chestOpen[0]).toMatchObject({ id: it.id, delay: ROOMS.chestOpening });
    expect(ev.loot).toHaveLength(0);
    expect(w.pickups).toHaveLength(0);
    step(w, Math.ceil(ROOMS.chestOpening / DT) + 1);
    expect(ev.loot).toEqual([expect.objectContaining({ kind: 'relic', id: w.run.relics[0], from: 'chest' })]);
    expect(w.pickups.reduce((s, k) => s + k.amount, 0)).toBeCloseTo(ROOMS.chestGold * w.stats.goldMul, 5);
  });

  it('says how rare its contents are before the lid is up', () => {
    const tiers = new Set<string>();
    for (const what of ['sigil', 'relic', 'gold', 'catalyst', 'echoCache'] as const) {
      const w = makeWorld(9), ev = record(w, ['chestOpen']);
      w.run.rollChestReward = () => what;
      w.rooms.interact(chestAt(w));
      tiers.add((ev.chestOpen[0] as { tier: string }).tier);
    }
    expect(tiers.size).toBeGreaterThan(1);
  });
});
