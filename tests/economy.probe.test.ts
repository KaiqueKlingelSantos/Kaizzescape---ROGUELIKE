/// <reference types="node" />
import { it } from 'vitest';
import { RunTracker } from '../src/app/runTracker';
import { CHARACTERS } from '../src/data/characters';
import { HEARTH_UPGRADES, SEAMS } from '../src/data/hearth';
import { Autopilot } from '../src/dev/autopilot';
import { CONSTELLATION } from '../src/meta/progression';
import { makeExpeditionRun, settleRun } from '../src/meta/runSetup';
import { defaultProfile } from '../src/save/save';
import { worldForRun } from '../src/sim/floorFlow';
import { DT } from './helpers';

/**
 * Opt-in pacing report for spec HUB_AND_PROGRESSION §4.4: how many expeditions buy everything Echoes can buy.
 * Plays a career with the real rules (runs, first clears, achievements, tier bonus). The bot cannot die and walks the
 * critical path only, so this is the pace of someone who always clears and never explores; nothing is bought on the
 * way. Run with: npm run probe:economy
 */
it.skipIf(!process.env.KZS_ECONOMY_PROBE)('economy probe: expeditions until every Echo sink is paid', () => {
  const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);
  const heroes = sum(CHARACTERS.map((c) => (c.unlock.kind === 'echoes' ? c.unlock.cost : 0)));
  const sinks = sum(CONSTELLATION.map((n) => n.cost)) + sum(HEARTH_UPGRADES.flatMap((u) => u.costs)) + heroes;
  const profile = defaultProfile();
  const perTier = SEAMS.map(() => ({ runs: 0, echoes: 0, seconds: 0 }));
  let total = 0;
  let clears = 0;
  let played = 0;
  let seconds = 0;
  for (; total < sinks && played < 80; played++) {
    // Each seam once, in order, then the two richest full biomes in turn.
    const seam = played < SEAMS.length ? SEAMS[played] : SEAMS[3 + (played % 2)];
    const run = makeExpeditionRun(profile, 'char.kaizz', 1000 + played * 7919, seam.biomeId);
    const world = worldForRun(run);
    const tracker = new RunTracker(world);
    const bot = new Autopilot(world, { godMode: true });
    for (let t = 0; t < 600 * 60 && !world.victory && !world.gameOver; t++) world.update(DT, bot.next(DT));
    const before = profile.echoes;
    settleRun(profile, tracker.facts(world.victory));
    const paid = profile.echoes - before;
    total += paid;
    seconds += run.time;
    if (world.victory) clears++;
    if (played >= SEAMS.length) { const row = perTier[seam.tier]; row.runs++; row.echoes += paid; row.seconds += run.time; }
    if (played === SEAMS.length - 1) console.log(`after the first clear of each seam: ${total} Echoes in ${(seconds / 60).toFixed(0)} min`);
  }
  console.log(`sinks ${sinks} · paid ${total} after ${played} expeditions (${clears} clears), ${(seconds / 60).toFixed(0)} min of play`);
  perTier.forEach((r, i) => { if (r.runs) console.log(`replay ${SEAMS[i].biomeId}: ${(r.echoes / r.runs).toFixed(0)} Echoes, ${(r.seconds / r.runs).toFixed(0)} s (${r.runs} runs)`); });
}, 600_000);
