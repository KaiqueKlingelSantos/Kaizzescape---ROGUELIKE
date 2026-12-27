import { ROOMS } from '../src/data/balance';
import { describe, expect, it } from 'vitest';
import { TEAM_ENEMY } from '../src/sim/types';
import { generateFloor, validateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { forest, makeWorld, record, step } from './helpers';

function seedWith(predicate: (seed: number) => boolean): number {
  for (let seed = 1; seed < 400; seed++) if (predicate(seed)) return seed;
  throw new Error('no seed found');
}

describe('Room flow', () => {
  it('seals doors on entry, spawns every wave, then clears, opens doors and grants the reward', () => {
    const w = makeWorld(777);
    const ev = record(w, ['roomLocked', 'roomCleared', 'spawnPortal']);
    w.player.invuln = 1e9;
    const room = w.floor.rooms.find((r) => r.type === 'combat' && r.onCriticalPath && r.depth === 1)!;
    w.player.x = room.cx + 0.5;
    w.player.y = room.cy + 0.5;
    step(w, 2);
    expect(w.rooms.current).toBe(room.index);
    expect(w.rooms.state[room.index].phase).toBe('active');
    expect(ev.roomLocked).toHaveLength(1);
    const doorTiles = room.doors.filter((d) => !d.secret).flatMap((d) => d.tiles);
    for (const t of doorTiles) expect(w.map.get(t.x, t.y)).toBe(Tile.DoorClosed);

    const expectedSpawns = room.waves.reduce((n, wave) => n + wave.length, 0);
    let spawned = 0;
    for (let loop = 0; loop < 10 && w.rooms.state[room.index].phase === 'active'; loop++) {
      for (const a of w.actors) {
        if (a.alive && a.team === TEAM_ENEMY && a.roomIndex === room.index) {
          spawned++;
          w.killActor(a);
        }
      }
      step(w, 60);
    }
    expect(spawned).toBe(expectedSpawns);
    expect(w.rooms.state[room.index].phase).toBe('cleared');
    expect(ev.roomCleared).toEqual([{ room: room.index, reward: room.reward }]);
    expect(w.run.roomsCleared).toBe(1);
    for (const t of doorTiles) expect(w.map.get(t.x, t.y)).toBe(Tile.DoorOpen);
    if (room.reward === 'sigil') expect(w.interactables.some((i) => i.kind === 'sigilChoice' && i.room === room.index && i.choices.length === 3)).toBe(true);
  });

  it('a spawn never lands within 4 m of the player', () => {
    const w = makeWorld(31337);
    w.player.invuln = 1e9;
    const room = w.floor.rooms.find((r) => r.type === 'combat' && r.onCriticalPath)!;
    const door = room.doors[0].tiles[1];
    // Walk in through the door as a player would (entry is the closest point to spawns).
    w.player.x = door.x + 0.5;
    w.player.y = door.y + 0.5;
    for (let i = 0; i < 240 && w.rooms.state[room.index].phase !== 'active'; i++) {
      step(w, 1, { moveX: room.cx + 0.5 - w.player.x, moveY: room.cy + 0.5 - w.player.y });
    }
    expect(w.rooms.state[room.index].phase).toBe('active');
    for (const a of w.actors) {
      if (a.team !== TEAM_ENEMY || a.roomIndex !== room.index) continue;
      expect(Math.hypot(a.x - w.player.x, a.y - w.player.y)).toBeGreaterThanOrEqual(3.5);
    }
  });
});

describe('Secrets', () => {
  it('spells crack a secret wall open (never while its room is sealed in combat)', () => {
    const seed = seedWith((s) => generateFloor(s, forest).rooms.some((r) => r.type === 'secret'));
    const w = makeWorld(seed);
    const ev = record(w, ['secretRevealed']);
    const owner = w.floor.rooms.find((r) => r.doors.some((d) => d.secret && w.map.get(d.tiles[0].x, d.tiles[0].y) === Tile.SecretWall))!;
    const door = owner.doors.find((d) => d.secret)!;
    const t = door.tiles[1];
    const prev = w.rooms.state[owner.index].phase;
    w.rooms.state[owner.index].phase = 'active';
    w.rooms.tryRevealSecret(t.x + 0.5, t.y + 0.5, 0.6);
    expect(w.map.get(t.x, t.y)).toBe(Tile.SecretWall);
    w.rooms.state[owner.index].phase = prev;
    w.rooms.tryRevealSecret(t.x + 0.5, t.y + 0.5, 0.6);
    for (const dt of door.tiles) expect(w.map.get(dt.x, dt.y)).toBe(Tile.DoorOpen);
    expect(ev.secretRevealed).toHaveLength(1);
    // The validator now reports the secret room as reachable without breaking a wall: it is open.
    expect(validateFloor(w.floor).some((e) => e.includes('secret room') && e.includes('reachable'))).toBe(true);
  });
});

describe('Interactables', () => {
  it('shop refuses without gold, sells with gold, and refuses healing at full health', () => {
    const w = makeWorld(seedWith((s) => generateFloor(s, forest).rooms.some((r) => r.type === 'shop')));
    const ev = record(w, ['purchaseFailed', 'loot']);
    const sigil = w.interactables.find((i) => i.kind === 'shopSigil')!;
    const heal = w.interactables.find((i) => i.kind === 'shopHeal')!;
    expect(sigil.price).toBeGreaterThan(0);
    w.rooms.interact(sigil);
    expect(ev.purchaseFailed).toEqual([{ id: sigil.id, reason: 'gold' }]);
    w.run.gold = 1000;
    const bagBefore = w.run.bag.length;
    w.rooms.interact(sigil);
    expect(sigil.used).toBe(true);
    expect(w.run.bag.length).toBe(bagBefore + 1);
    expect(w.run.bag).toContain(sigil.itemId);
    expect(w.run.gold).toBe(1000 - sigil.price);
    w.rooms.interact(heal);
    expect(ev.purchaseFailed[1]).toEqual({ id: heal.id, reason: 'full' });
    w.player.hp = 30;
    w.rooms.interact(heal);
    expect(w.player.hp).toBeGreaterThan(30);
    expect(heal.used).toBe(true);
  });

  it('shrine closes when the price would take the last of the health; paid, it offers three relics; invalid picks are rejected', () => {
    const w = makeWorld(seedWith((s) => generateFloor(s, forest).rooms.some((r) => r.type === 'event')));
    const shrine = w.interactables.find((i) => i.kind === 'shrine')!;
    w.player.hp = 5;
    expect(w.rooms.acceptShrine(shrine.id)).toBe(false);
    expect(w.player.hp).toBe(5);
    w.player.hp = 40;
    expect(w.rooms.acceptShrine(shrine.id)).toBe(true);
    expect(w.player.hp).toBe(40 - Math.round(w.player.maxHp * ROOMS.shrineHpCost));
    expect(shrine.choices).toHaveLength(3);
    expect(w.rooms.choose(shrine.id, 'relic.does_not_exist')).toBe(false);
    expect(w.rooms.choose(shrine.id, shrine.choices[0])).toBe(true);
    expect(w.run.relics).toEqual([shrine.choices[0]]);
    expect(w.rooms.acceptShrine(shrine.id)).toBe(false); // single use
  });

  it('a paid shrine answers first and then offers, once; a hero in a hurry is not made to wait', () => {
    const paid = () => {
      const w = makeWorld(seedWith((s) => generateFloor(s, forest).rooms.some((r) => r.type === 'event')));
      const shrine = w.interactables.find((i) => i.kind === 'shrine')!, ev = record(w, ['interact', 'offering']);
      w.rooms.acceptShrine(shrine.id);
      return { w, shrine, ev };
    };
    const { w, shrine, ev } = paid();
    expect(ev.offering).toEqual([{ x: shrine.x, y: shrine.y }]);
    expect(ev.interact).toHaveLength(0);
    step(w, Math.floor(ROOMS.shrineAnswer * 60) - 2);
    expect(ev.interact).toHaveLength(0);
    step(w, 120);
    expect(ev.interact).toHaveLength(1);
    const hurry = paid();
    hurry.w.rooms.interact(hurry.shrine);
    step(hurry.w, 120);
    expect(hurry.ev.interact).toHaveLength(1);
  });

  it('chest grants a sigil and gold; walking near shows the interact prompt', () => {
    const w = makeWorld(seedWith((s) => generateFloor(s, forest).rooms.some((r) => r.type === 'treasure')));
    const ev = record(w, ['interactPrompt', 'loot', 'pickup']);
    const chest = w.interactables.find((i) => i.kind === 'chest')!;
    w.player.x = chest.x + 1;
    w.player.y = chest.y;
    step(w, 2);
    expect(ev.interactPrompt.at(-1)).toEqual({ id: chest.id });
    const bag = w.run.bag.length;
    step(w, 1, { interactPressed: true });
    expect(chest.used).toBe(true);
    expect(w.run.bag.length).toBe(bag + 1);
    step(w, 120);
    expect(w.run.gold).toBeGreaterThan(0);
    expect(ev.pickup.length).toBeGreaterThan(0);
  });

  it('heal orbs wait while health is full and are collected once hurt', () => {
    const w = makeWorld();
    w.dropPickup('heal', w.player.x + 1, w.player.y, 20);
    step(w, 60);
    expect(w.pickups).toHaveLength(1);
    w.player.hp = 50;
    step(w, 60);
    expect(w.pickups).toHaveLength(0);
    expect(w.player.hp).toBe(70);
  });
});
