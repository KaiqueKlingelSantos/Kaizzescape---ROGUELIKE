/**
 * Headless soak + throughput benchmark: the autopilot plays full floors through the real simulation.
 * Usage: bun scripts/soak.ts [seedCount=5] [--god] [--minutes=20]
 */
import { BIOMES } from '../src/data/biomes';
import { Autopilot } from '../src/dev/autopilot';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';

const args = process.argv.slice(2);
const seeds = Number(args.find((a) => !a.startsWith('--')) ?? 5);
const god = args.includes('--god');
const minutes = Number(args.find((a) => a.startsWith('--minutes='))?.split('=')[1] ?? 20);
const DT = 1 / 60;
const forest = BIOMES.find((b) => b.id === 'biome.forgotten_forest')!;

let totalTicks = 0;
let totalMs = 0;
for (let s = 1; s <= seeds; s++) {
  const seed = 1000 + s * 7919;
  const floor = generateFloor(seed, forest);
  const run = new RunState(seed, 'char.kaizz', [], []);
  const world = new World(floor, run);
  const bot = new Autopilot(world, { godMode: god });
  const counts: Record<string, number> = {};
  for (const ev of ['playerStrike', 'hit', 'kill', 'reaction', 'playerHurt', 'roomCleared', 'bossPhase', 'cast', 'playerDash', 'loot', 'pickup', 'secretRevealed'] as const) {
    counts[ev] = 0;
    world.events.on(ev, () => counts[ev]++);
  }
  let maxProjectiles = 0;
  const t0 = performance.now();
  const maxTicks = minutes * 60 * 60;
  let ticks = 0;
  for (; ticks < maxTicks && !world.victory && !world.gameOver; ticks++) {
    world.update(DT, bot.next(DT));
    maxProjectiles = Math.max(maxProjectiles, world.activeProjectiles);
    const p = world.player;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.hp)) throw new Error(`NaN player state at tick ${ticks}`);
  }
  const ms = performance.now() - t0;
  totalTicks += ticks;
  totalMs += ms;
  const critical = floor.rooms.filter((r) => r.onCriticalPath).length;
  console.log(
    `seed ${seed}: ${world.victory ? 'VICTORY' : world.gameOver ? 'DEFEAT' : 'TIMEOUT'} after ${(ticks / 60).toFixed(0)}s sim | room ${world.rooms.current} ` +
      `cleared ${run.roomsCleared}/${critical} critical | kills ${run.kills} | hp ${world.player.hp.toFixed(0)} | gold ${run.gold} | loom ${run.loom.filter(Boolean).length} | ` +
      `events ${JSON.stringify(counts)} | maxProj ${maxProjectiles} | ${(ms / ticks * 1000).toFixed(1)}µs/tick`,
  );
}
console.log(`throughput: ${(totalTicks / (totalMs / 1000)).toFixed(0)} ticks/s (${(totalMs / totalTicks).toFixed(3)} ms per 16.7 ms tick)`);
