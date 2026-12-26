/// <reference types="node" />
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { getEnemy } from '../src/data/enemies';
import { RUN_PLAN } from '../src/data/runPlan';
import { Autopilot } from '../src/dev/autopilot';
import { makeExpeditionRun } from '../src/meta/runSetup';
import { defaultProfile } from '../src/save/save';
import { worldForRun } from '../src/sim/floorFlow';
import { generateFloor } from '../src/world/dungeon';
import { DT } from './helpers';

/**
 * Opt-in report on the fights of a floor (ENM-1): `npm run probe:encounters`. Same code, same numbers.
 * The first half counts who a wave holds. The second lets the autopilot walk each floor with its health put back at
 * every new room, so what a room costs does not depend on the rooms before it. The robot dodges badly and never kites
 * well: its numbers compare one version of the game with another, they do not say how hard the game is for a person.
 * `KZS_ENCOUNTER_HERO` picks who it plays (Kaizz unless told).
 */
const part = process.env.KZS_ENCOUNTER_PROBE;
const biomes = RUN_PLAN.filter((f) => f.kind === 'floor').map((f) => BIOMES.find((b) => b.id === f.biomeId)!);

it.skipIf(!part)('encounter probe', () => {
  const out: string[] = [];
  for (const [tier, biome] of biomes.entries()) {
    if (part !== 'all' && part !== biome.id.slice(6)) continue;
    const sizes: number[] = [];
    const kinds: number[] = [];
    let cost = 0;
    let hp = 0;
    let fights = 0;
    for (let s = 1; s <= 300; s++) {
      for (const room of generateFloor(s * 2654435761, biome).rooms) {
        if (room.type !== 'combat') continue;
        fights++;
        for (const wave of room.waves) {
          sizes.push(wave.length);
          kinds.push(new Set(wave.map((e) => e.enemyId)).size);
          for (const e of wave) { cost += getEnemy(e.enemyId).cost; hp += getEnemy(e.enemyId).hp; }
        }
      }
    }
    const share = (n: number) => ((100 * sizes.filter((x) => x === n).length) / sizes.length).toFixed(0);
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    out.push(`${biome.id.slice(6).padEnd(18)} foes per wave ${mean(sizes).toFixed(2)}  alone ${share(1).padStart(2)} %  two ${share(2).padStart(2)} %  most ${Math.max(...sizes)}  kinds ${mean(kinds).toFixed(2)}  per fight: cost ${(cost / fights).toFixed(1)}, health ${(hp / fights).toFixed(0)}`);

    const n = Number(process.env.KZS_ENCOUNTER_RUNS ?? 12);
    let rooms = 0;
    let time = 0;
    let taken = 0;
    let ground = 0;
    let deadly = 0;
    let gold = 0;
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const run = makeExpeditionRun(defaultProfile(), process.env.KZS_ENCOUNTER_HERO ?? 'char.kaizz', 500 + i * 7919, biome.id);
      const w = worldForRun(run);
      const bot = new Autopilot(w);
      let start = 0;
      let lost = 0;
      let burnt = 0;
      let done = false;
      w.events.on('hit', (e) => {
        if (!e.toPlayer) return;
        lost += e.amount;
        // The floor's own hurt is dealt in the step that winds its timer back up.
        if (w.ps.hazardTimer === 0.5) burnt += e.amount;
      });
      w.events.on('roomLocked', (e) => {
        start = w.time;
        lost = 0;
        burnt = 0;
        w.player.hp = w.player.maxHp;
        done = w.floor.rooms[e.room].type === 'boss';
      });
      w.events.on('roomCleared', (e) => {
        if (w.floor.rooms[e.room].type !== 'combat') return;
        rooms++;
        time += w.time - start;
        taken += lost / w.player.maxHp;
        ground += burnt / w.player.maxHp;
        if (lost >= w.player.maxHp) deadly++;
      });
      for (let k = 0; k < 400 * 60 && !done && !w.victory; k++) {
        // Never dies: what a person would have lost is what counts.
        if (w.player.hp < w.player.maxHp * 0.5) w.player.hp = w.player.maxHp;
        w.update(DT, bot.next(DT));
        peak = Math.max(peak, w.actors.filter((a) => a.alive && a.team !== w.player.team).length);
      }
      gold += run.gold;
    }
    out.push(`${''.padEnd(18)} robot, tier ${tier + 1}: ${rooms} fights, ${(time / rooms).toFixed(1)} s each, loses ${((100 * taken) / rooms).toFixed(1)} % of its health a fight (${((100 * ground) / rooms).toFixed(1)} % to the ground), ${((100 * deadly) / rooms).toFixed(0)} % cost a whole life; ${(gold / n).toFixed(0)} gold by the boss; at most ${peak} foes at once`);
  }
  process.stdout.write(`\n=== Encounters ===\n${out.join('\n')}\n`);
  if (process.env.KZS_ENCOUNTER_OUT) writeFileSync(process.env.KZS_ENCOUNTER_OUT, `${out.join('\n')}\n`);
}, 600_000);
