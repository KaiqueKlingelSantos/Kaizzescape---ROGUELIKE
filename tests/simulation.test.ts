import { describe, expect, it } from 'vitest';
import { Autopilot } from '../src/dev/autopilot';
import type { World } from '../src/sim/world';
import { DT, makeWorld, record } from './helpers';

const SEEDS = [8919, 16838, 24757];

function play(world: World, bot: Autopilot, maxSeconds: number): number {
  const maxTicks = maxSeconds * 60;
  let t = 0;
  for (; t < maxTicks && !world.victory && !world.gameOver; t++) {
    world.update(DT, bot.next(DT));
    const p = world.player;
    if (!Number.isFinite(p.x + p.y + p.hp)) throw new Error(`non-finite player state at tick ${t}`);
    for (const a of world.actors) if (a.alive && !Number.isFinite(a.x + a.y + a.hp)) throw new Error(`non-finite actor ${a.def?.id} at tick ${t}`);
  }
  return t;
}

function digest(w: World): string {
  const p = w.player;
  return [
    w.tick, p.x.toFixed(6), p.y.toFixed(6), p.hp.toFixed(6), w.run.kills, w.run.gold, w.run.roomsCleared,
    w.actors.filter((a) => a.alive).length, w.activeProjectiles, w.rngCombat.getState().join(','), w.rngAi.getState().join(','),
  ].join('|');
}

describe('Full-floor simulation (autopilot through real SimInput)', () => {
  it.each(SEEDS)('seed %i: god-mode autopilot clears the critical path, all three boss phases and exits', (seed) => {
    const w = makeWorld(seed);
    const ev = record(w, ['bossPhase', 'bossIntro', 'roomCleared', 'victory', 'kill']);
    const bot = new Autopilot(w, { godMode: true });
    const ticks = play(w, bot, 600);
    const combatOnPath = w.floor.rooms.filter((r) => r.onCriticalPath && r.type !== 'start').length;
    expect(w.victory).toBe(true);
    expect(ticks / 60).toBeLessThan(300);
    expect(ev.bossIntro).toHaveLength(1);
    expect(ev.bossPhase).toEqual([{ phase: 2 }, { phase: 3 }]);
    expect(w.run.roomsCleared).toBeGreaterThanOrEqual(combatOnPath);
    expect(ev.victory).toHaveLength(1);
    expect(w.run.kills).toBeGreaterThan(10);
  });

  it.each(SEEDS.slice(0, 2))('seed %i: mortal run ends in victory or a proper defeat, never a stall', (seed) => {
    const w = makeWorld(seed);
    const ev = record(w, ['playerHurt', 'playerDeath']);
    const bot = new Autopilot(w);
    play(w, bot, 480);
    expect(w.victory || w.gameOver).toBe(true);
    expect(ev.playerHurt.length).toBeGreaterThan(0);
    if (w.gameOver) {
      expect(w.player.alive).toBe(false);
      expect(ev.playerDeath.at(-1)).toEqual({ revived: false });
    }
  });

  it('is bit-for-bit deterministic for the same seed and inputs', () => {
    const run = () => {
      const w = makeWorld(24757);
      const bot = new Autopilot(w);
      for (let t = 0; t < 3600 && !w.gameOver && !w.victory; t++) w.update(DT, bot.next(DT));
      return digest(w);
    };
    expect(run()).toBe(run());
  });
});
