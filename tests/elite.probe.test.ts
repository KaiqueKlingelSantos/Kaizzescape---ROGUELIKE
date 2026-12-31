/// <reference types="node" />
import { it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { RUN_PLAN } from '../src/data/runPlan';
import { Autopilot } from '../src/dev/autopilot';
import { makeExpeditionRun } from '../src/meta/runSetup';
import { defaultProfile } from '../src/save/save';
import { worldForRun } from '../src/sim/floorFlow';
import { DT } from './helpers';

/**
 * Opt-in report on elite rooms (ENM-3): `KZS_ELITE_PROBE=all npx vitest run tests/elite.probe.test.ts --disable-console-intercept`.
 * The robot starts each fight whole, with the hero's first Loom, and never dies: what it would have lost is what counts. It
 * neither reads a trait nor answers it, so its numbers compare versions; they do not say how hard a room is for a person.
 */
const part = process.env.KZS_ELITE_PROBE;
const biomes = RUN_PLAN.filter((f) => f.kind === 'floor').map((f) => BIOMES.find((b) => b.id === f.biomeId)!);

it.skipIf(!part)('elite probe', () => {
  const out: string[] = [];
  const by = new Map<string, number[][]>();
  for (const [tier, biome] of biomes.entries()) {
    if (part !== 'all' && part !== biome.id.slice(6)) continue;
    const all: number[][] = [];
    for (let i = 0; i < Number(process.env.KZS_ELITE_RUNS ?? 60); i++) {
      const w = worldForRun(makeExpeditionRun(defaultProfile(), 'char.kaizz', 500 + i * 7919, biome.id));
      const room = w.floor.rooms.find((r) => r.type === 'elite')!;
      const bot = new Autopilot(w);
      let lost = 0, over = false, trait = '-';
      w.player.x = room.cx + 0.5;
      w.player.y = room.cy + 0.5;
      w.events.on('hit', (e) => { if (e.toPlayer) lost += e.amount; });
      w.events.on('roomCleared', () => { over = true; });
      const start = w.time;
      while (!over && w.time - start < 120) {
        if (w.player.hp < w.player.maxHp * 0.5) w.player.hp = w.player.maxHp;
        w.update(DT, bot.next(DT));
        const e = w.actors.find((a) => a.elite) as { trait?: string | null } | undefined;
        if (e?.trait) trait = e.trait;
      }
      const row = [w.time - start, (100 * lost) / w.player.maxHp];
      all.push(row);
      by.set(trait, [...(by.get(trait) ?? []), row]);
    }
    const mean = (k: number) => all.reduce((s, r) => s + r[k], 0) / all.length;
    out.push(`tier ${tier + 1} ${biome.id.slice(6).padEnd(18)} ${mean(0).toFixed(1)} s, loses ${mean(1).toFixed(1)} %, ${((100 * all.filter((r) => r[1] >= 100).length) / all.length).toFixed(0)} % cost a whole life`);
  }
  for (const [id, rows] of [...by].sort()) out.push(`  ${id.padEnd(8)} ${String(rows.length).padStart(3)} fights, ${(rows.reduce((s, r) => s + r[0], 0) / rows.length).toFixed(1)} s, loses ${(rows.reduce((s, r) => s + r[1], 0) / rows.length).toFixed(1)} %`);
  process.stdout.write(`\n${out.join('\n')}\n`);
}, 600_000);

/** How much of a fight stands still (CMB-3: under 3 %): `KZS_PAUSE_PROBE=1 npx vitest run tests/elite.probe.test.ts --disable-console-intercept`. */
it.skipIf(!process.env.KZS_PAUSE_PROBE)('pause probe', () => {
  for (const biome of biomes) for (const hero of ['char.kaizz', 'char.brann']) {
    let fight = 0, stop = 0, stops = 0;
    for (let i = 0; i < 6; i++) {
      const w = worldForRun(makeExpeditionRun(defaultProfile(), hero, 500 + i * 7919, biome.id));
      const bot = new Autopilot(w);
      let on = false;
      w.events.on('roomLocked', () => { on = true; });
      w.events.on('roomCleared', () => { on = false; });
      w.events.on('hitStop', (e) => { stop += e.duration; stops++; });
      for (let k = 0; k < 150 * 60 && !w.victory; k++) {
        if (w.player.hp < w.player.maxHp * 0.5) w.player.hp = w.player.maxHp;
        w.update(DT, bot.next(DT));
        if (on) fight += DT;
      }
    }
    process.stdout.write(`${biome.id.slice(6).padEnd(18)} ${hero.slice(5)}: ${fight.toFixed(0)} s of fight, ${stops} pauses, ${((100 * stop) / fight).toFixed(2)} % of it\n`);
  }
}, 600_000);
