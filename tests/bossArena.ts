import { expect } from 'vitest';
import type { Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { DT, makeWorld, step } from './helpers';

/** A bare boss room for the boss identity tests (docs/enemy-boss-overhaul/): the boss stands still at its center, the player 6 m east. */
export function bossArena(id: string, seed = 4242, phase = 1) {
  const w = makeWorld(seed);
  w.stats.maxHp = w.player.maxHp = w.player.hp = 1e6;
  const room = w.floor.rooms[w.floor.bossRoom];
  w.rooms.state[room.index].phase = 'cleared';
  for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) w.map.set(x, y, Tile.Floor);
  w.flow.invalidate();
  const boss = w.spawnEnemy(id, room.cx, room.cy, { room: room.index });
  boss.ai!.state = 'chase';
  boss.ai!.timer = 0;
  boss.phase = phase;
  boss.speedMul = 0;
  w.player.x = room.cx + 6;
  w.player.y = room.cy;
  return { w, room, boss };
}

export interface Heard { type: string; at: number; e: Record<string, unknown> }
/** Every event of these types in the order it came, with the world time. */
export function record(w: World, names: string[]): Heard[] {
  const out: Heard[] = [];
  for (const type of names) (w.events as unknown as { on(k: string, f: (e: object) => void): void }).on(type, (e) => out.push({ type, at: w.time, e: { ...e } }));
  return out;
}
/** Leaves the boss only this attack to choose. */
export const only = (a: Actor, id: string): void => { for (const atk of a.def!.attacks) a.ai!.cooldowns.set(atk.id, atk.id === id ? 0 : 1e9); };
/** Steps until the boss begins to warn of `id`, which it will not choose again. */
export function begin(w: World, boss: Actor, id: string): void {
  only(boss, id);
  for (let t = 0; t < 600 && !(boss.ai!.state === 'windup' && boss.ai!.attack?.id === id); t++) step(w, 1);
  expect(boss.ai!.attack?.id).toBe(id);
  boss.ai!.cooldowns.set(id, 1e9);
}
export const seconds = (s: number): number => Math.ceil(s / DT);
export const hits = (ev: Heard[], w: World): number => ev.filter((x) => x.type === 'hit' && x.e.targetId === w.player.id && !x.e.dot).length;
