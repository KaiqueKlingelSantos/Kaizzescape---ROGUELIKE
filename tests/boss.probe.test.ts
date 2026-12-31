/// <reference types="node" />
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { ENEMIES } from '../src/data/enemies';
import { RUN_PLAN } from '../src/data/runPlan';
import { Autopilot } from '../src/dev/autopilot';
import { canReach } from '../src/sim/motion';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';
import { DT } from './helpers';

/**
 * Opt-in report on the boss fights: `npm run probe:bosses` (KZS_BOSS_PROBE=all or one rules name, e.g. warden).
 * The autopilot fights each boss alone in its own room with one fixed Loom and a quarter more damage per floor of
 * the run (about what a run brings), its health put back whenever it falls under half. Same code, same numbers: it compares two versions of a fight. The robot misreads
 * rings and gaps and never plans, so nothing here says how hard or how good a fight is for a person.
 */
const part = process.env.KZS_BOSS_PROBE;
const LOOM = ['sigil.empower', 'sigil.multishot', 'sigil.spark_bolt'];
const LIMIT = 240;
/** KZS_BOSS_ROBOT=person: watches the floor and lets a quarter of the threats go unanswered, as in docs/balance. */
const PERSON = process.env.KZS_BOSS_ROBOT === 'person';

interface Row { casts: number; hits: number; damage: number }

it.skipIf(!part)('boss probe', () => {
  const out: string[] = [];
  const runs = Number(process.env.KZS_BOSS_RUNS ?? 10);
  for (const [tier, { biomeId, kind }] of RUN_PLAN.entries()) {
    const biome = BIOMES.find((b) => b.id === biomeId)!;
    const fights = [[biome.bossId, 'boss'], ...(biome.secretBoss ? [[biome.secretBoss[0], 'secret']] : []), ...(biome.riftBoss ? [[biome.riftBoss[0], 'rift']] : [])];
    for (const [bossId, where] of fights) {
      const def = ENEMIES.find((e) => e.id === bossId);
      if (!def?.boss || (part !== 'all' && part !== def.boss.rules)) continue;
      const pair = [bossId, def.boss.pair].filter(Boolean) as string[];
      const attacks = ENEMIES.filter((e) => pair.includes(e.id)).flatMap((e) => e.attacks);
      const rows = new Map<string, Row>(attacks.map((a) => [a.id, { casts: 0, hits: 0, damage: 0 }]));
      const others = new Map<string, Row>();
      const phase = [0, 0, 0];
      let fought = 0, seconds = 0, open = 0, resting = 0, repeats = 0, casts = 0, gap = 0, won = 0, walked = 0, shut = 0, reeling = 0, broken = 0;
      for (let i = 0; i < runs; i++) {
        const seed = 900 + i * 7919;
        const run = new RunState(seed, 'char.kaizz', [{ stat: 'damageMul', op: 'add', value: tier * 0.25 }], [], 0, [{ biomeId: biome.id, kind, tier }]);
        LOOM.forEach((id, k) => { run.loom[k] = id; });
        run.recompile();
        const w = new World(generateFloor(seed, biome, kind, { rift: where === 'rift' }), run);
        const room = where === 'boss' ? w.floor.rooms[w.floor.bossRoom] : w.floor.rooms.find((r) => r.waves.some((v) => v.some((s) => s.enemyId === bossId)));
        if (!room) continue;
        fought++;
        w.player.x = room.cx + 0.5;
        w.player.y = room.cy + 2.5;
        const bot = new Autopilot(w, PERSON ? { wary: true, slips: Number(process.env.KZS_BOSS_SLIPS ?? 0.25), circles: process.env.KZS_BOSS_CIRCLES === '1' } : {});
        const last = new Map<number, string>();
        let began = -1, quiet = 0, done = false;
        const state = new Map<number, string>();
        // Shut away: over 4 s with no way straight to the player and without having gone a meter.
        const post = { x: 0, y: 0, since: -1 };
        w.events.on('hit', (h) => {
          if (!h.toPlayer) return;
          // The world keeps the name of the last blow: its cause, whose it is and which attack.
          const { cause, by, attack } = w.wound;
          const key = attack && rows.has(attack) ? attack : cause === 'enemy' ? `${by}: ${attack}` : `${cause}${attack ? `: ${attack}` : ''}`;
          let row = rows.get(key) ?? others.get(key);
          if (!row) others.set(key, row = { casts: 0, hits: 0, damage: 0 });
          row.hits++;
          row.damage += h.amount;
        });
        w.events.on('kill', (k) => { if (k.boss && w.actors.every((a) => !a.alive || a.id === k.actorId || a.def?.archetype !== 'boss')) done = true; });
        for (let t = 0; t < LIMIT / DT && !done; t++) {
          if (w.player.hp < w.player.maxHp * 0.5) w.player.hp = w.player.maxHp;
          w.update(DT, bot.next(DT));
          const bosses = w.actors.filter((a) => a.alive && a.def?.archetype === 'boss');
          if (!bosses.length || bosses.every((b) => b.ai!.state === 'spawning')) continue;
          if (began < 0) began = w.time;
          phase[bosses[0].phase - 1] += DT;
          seconds += DT;
          if (bosses.some((b) => b.coreExposed > 0)) open += DT;
          if (bosses[0].ai!.state === 'stagger') reeling += DT;
          if (bosses.every((b) => b.ai!.state === 'recover' || b.ai!.state === 'stagger')) resting += DT;
          if (bosses.every((b) => b.ai!.state === 'chase')) quiet += DT; else quiet = 0;
          gap = Math.max(gap, quiet);
          const b0 = bosses[0];
          if (canReach(w.map, b0.x, b0.y, w.player) || Math.hypot(b0.x - post.x, b0.y - post.y) > 1) { post.x = b0.x; post.y = b0.y; post.since = w.time; }
          else if (w.time - post.since > 4) shut += DT;
          for (const b of bosses) {
            const s = b.ai!.state;
            if (s === 'stagger' && state.get(b.id) === 'windup') broken++;
            if (s === 'chase') walked += DT / bosses.length;
            if (s === 'windup' && state.get(b.id) !== 'windup') {
              const id = b.ai!.attack!.id;
              // A chain (three lunges in a row) is one decision.
              if (b.ai!.chainLeft < (b.ai!.attack!.chain ?? 1) - 1) { state.set(b.id, s); continue; }
              rows.get(id)!.casts++;
              casts++;
              if (last.get(b.id) === id) repeats++;
              last.set(b.id, id);
            }
            state.set(b.id, s);
          }
        }
        if (done) won++;
      }
      if (!fought) continue;
      const pct = (n: number) => `${((100 * n) / seconds).toFixed(0)} %`;
      out.push(`${def.boss.title ?? def.name} · ${won}/${fought} won in ${LIMIT} s · ${(seconds / fought).toFixed(0)} s a fight (${phase.map((p) => (p / fought).toFixed(0)).join(' / ')} by phase)`);
      out.push(`  ${((60 * casts) / seconds).toFixed(1)} attacks a minute, ${((100 * repeats) / casts).toFixed(0)} % repeat the one before · core open ${pct(open)} · resting ${pct(resting)} · walking ${pct(walked)} · longest quiet ${gap.toFixed(1)} s · shut away ${pct(shut)} · reeling ${pct(reeling)} · ${((100 * broken) / casts).toFixed(0)} % of attacks broken off`);
      for (const [id, r] of rows) if (r.casts) out.push(`    ${id.slice(4).padEnd(17)} ${((100 * r.casts) / casts).toFixed(0).padStart(3)} % of attacks  hits ${(r.hits / r.casts).toFixed(2)} each  ${(r.damage / fought).toFixed(0).padStart(4)} damage a fight`);
      for (const [id, r] of rows) if (!r.casts) out.push(`    ${id.slice(4).padEnd(17)} never used`);
      for (const [key, r] of others) out.push(`    (${key})  ${r.hits} hits, ${(r.damage / fought).toFixed(0)} damage a fight`);
    }
  }
  process.stdout.write(`\n=== Bosses ===\n${out.join('\n')}\n`);
  if (process.env.KZS_BOSS_OUT) writeFileSync(process.env.KZS_BOSS_OUT, `${out.join('\n')}\n`);
}, 600_000);
