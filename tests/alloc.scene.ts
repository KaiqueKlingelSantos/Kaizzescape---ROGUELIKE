/**
 * The fight that the allocation probe measures (tools/alloc-probe.mjs): sixty Forest enemies that do not die, a hero who
 * moves, dodges and casts without pause.
 */
import { EMPTY_INPUT, type SimInput } from '../src/sim/world';
import { DT, makeWorld } from './helpers';

export function allocScene(): (t: number) => void {
  const w = makeWorld(8919);
  const room = w.floor.rooms.find((r) => r.type === 'combat' && r.spawnPoints.length > 0)!;
  w.player.x = room.cx; w.player.y = room.cy;
  const kinds = ['enemy.thornling', 'enemy.sporecaster', 'enemy.duskstalker', 'enemy.barkhide', 'enemy.shaman', 'enemy.gloomwing'];
  for (let i = 0; i < 60; i++) {
    const sp = room.spawnPoints[i % room.spawnPoints.length];
    const a = w.spawnEnemy(kinds[i % 6], sp.x + Math.cos(i) * 0.6, sp.y + Math.sin(i) * 0.6, { room: room.index });
    a.hp = a.maxHp = 1e9;
  }
  const inp: SimInput = { ...EMPTY_INPUT, castHeld: true };
  return (t) => {
    const ang = t * 0.05;
    inp.moveX = Math.cos(ang * 0.3) * 0.5; inp.moveY = Math.sin(ang * 0.3) * 0.5;
    inp.aimX = w.player.x + Math.cos(ang) * 6; inp.aimY = w.player.y + Math.sin(ang) * 6;
    inp.dashPressed = t % 90 === 0;
    w.player.invuln = 10; w.player.hp = w.player.maxHp;
    w.update(DT, inp);
  };
}
