import { describe, expect, it } from 'vitest';
import { FEEL, PICKUPS, ROOMS } from '../src/data/balance';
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

describe('gold (docs/loot-overhaul/LOOT_SYSTEM_AUDIT.md)', () => {
  const coins = (w: World): number[] => w.pickups.filter((k) => k.kind === 'gold').map((k) => k.amount);
  const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);

  it('is split into whole coins that add up to what was owed, for any amount', () => {
    for (let total = 1; total <= 600; total++) {
      const w = makeWorld(5);
      w.dropGold(w.player.x, w.player.y, total);
      const list = coins(w);
      expect(sum(list), `${total}`).toBe(total);
      expect(list.every((n) => Number.isInteger(n) && n >= 1)).toBe(true);
      expect(Math.max(...list) - Math.min(...list)).toBeLessThanOrEqual(1);
      if (total > 60) total += 36;
    }
  });

  it('pays multipliers in full over many drops, not one lost fraction at a time', () => {
    const w = makeWorld(5);
    for (let i = 0; i < 200; i++) w.dropGold(w.player.x, w.player.y, 3 * 1.15);
    expect(coins(w).every(Number.isInteger)).toBe(true);
    expect(Math.abs(sum(coins(w)) - 200 * 3 * 1.15)).toBeLessThan(1);
  });

  it('gives a foe worth less than a coin one coin, and a foe worth nothing none', () => {
    const w = makeWorld(5);
    w.dropGold(w.player.x, w.player.y, 0.4);
    expect(coins(w)).toEqual([1]);
    w.dropGold(w.player.x, w.player.y, 0);
    expect(coins(w)).toEqual([1]);
    const bird = w.spawnEnemy('enemy.paper_bird', w.player.x + 3, w.player.y);
    w.killActor(bird);
    expect(sum(coins(w))).toBe(1);
  });

  it('reaches the purse to the coin', () => {
    const w = makeWorld(5), before = w.run.gold;
    for (const n of [1, 7, 10, 18, 70, 123]) w.dropGold(w.player.x + 1, w.player.y, n);
    step(w, 240);
    expect(coins(w)).toEqual([]);
    expect(w.run.gold - before).toBe(229);
  });

  it('says how big a purse was, so it can be shown and heard as such', () => {
    const w = makeWorld(5), ev = record(w, ['goldSpill']);
    for (const n of [3, 30, 120]) w.dropGold(w.player.x, w.player.y, n);
    expect(ev.goldSpill).toEqual([0, 1, 2].map((tier) => expect.objectContaining({ tier })));
  });

  it('a pile leaves for the hero coin after coin', () => {
    const w = makeWorld(5);
    w.dropGold(w.player.x + 1.5, w.player.y, 40);
    const left = new Map<number, number>();
    for (let i = 0; i < 120; i++) { step(w, 1); for (const k of w.pickups) if (k.pull > 0 && !left.has(k.id)) left.set(k.id, i); }
    expect(new Set(left.values()).size).toBeGreaterThan(3);
  });
});

describe('nothing earned is lost', () => {
  const leave = (w: World): void => {
    w.rooms.interact({ id: w.nextId(), kind: 'exitPortal', x: w.player.x, y: w.player.y, room: w.floor.bossRoom, used: false, price: 0, itemId: null, choices: [], paid: false });
  };

  it('gold still on the floor comes along through the portal, once', () => {
    const w = makeWorld(5), before = w.run.gold, ev = record(w, ['pickup']);
    w.dropGold(w.player.x + 30, w.player.y, 70);
    w.dropPickup('heal', w.player.x + 30, w.player.y, 10);
    leave(w);
    expect(w.run.gold - before).toBe(70);
    expect(w.pickups.map((k) => k.kind)).toEqual(['heal']);
    expect(ev.pickup).toEqual([expect.objectContaining({ kind: 'gold', amount: 70 })]);
    step(w, 60);
    expect(w.run.gold - before).toBe(70);
  });

  it('so does the gold of a chest whose lid is still rising', () => {
    const w = makeWorld(7), before = w.run.gold;
    w.run.rollChestReward = () => 'relic';
    w.rooms.interact(chestAt(w));
    leave(w);
    expect(w.run.gold - before).toBe(ROOMS.chestGold);
    step(w, 60);
    expect(w.run.gold - before).toBe(ROOMS.chestGold);
  });

  it('a thing that ends up inside a stone still comes out', () => {
    const w = makeWorld(5), p = w.player, k = drop(w, 'gold', 2.5);
    for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) w.map.tiles[(Math.floor(k.y) + dy) * w.map.width + Math.floor(k.x) + dx] = Tile.Wall;
    step(w, Math.ceil((PICKUPS.settle.gold + 1.5) / DT));
    expect(w.pickups).not.toContain(k);
    expect(p.alive).toBe(true);
  });

  it("a boss's gold waits for its body to be gone", () => {
    const w = makeWorld(5), ev = record(w, ['goldSpill', 'spoils']);
    const boss = w.spawnEnemy(w.biome.bossId, w.player.x + 3, w.player.y, { room: w.floor.bossRoom });
    w.killActor(boss);
    expect(ev.goldSpill).toHaveLength(0);
    // The kill's own hit stop comes first.
    step(w, Math.ceil((ROOMS.bossSpoilsDelay + FEEL.hitStopBossKill) / DT) + 2);
    expect(ev.goldSpill).toEqual([expect.objectContaining({ tier: 2 })]);
    expect(ev.spoils).toEqual([expect.objectContaining({ tier: 'boss' })]);
    expect(ROOMS.bossSpoilsDelay).toBeLessThan(ROOMS.bossPortalDelay);
  });

  it('an elite says it was one', () => {
    const w = makeWorld(5), ev = record(w, ['spoils']);
    w.killActor(w.spawnEnemy('enemy.thornling', w.player.x + 3, w.player.y, { elite: true }));
    w.killActor(w.spawnEnemy('enemy.thornling', w.player.x + 3, w.player.y));
    expect(ev.spoils).toEqual([expect.objectContaining({ tier: 'elite' })]);
  });
});
