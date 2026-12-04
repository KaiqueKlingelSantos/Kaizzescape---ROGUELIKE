/// <reference types="node" />
import { Session } from 'node:inspector/promises';
import { it } from 'vitest';

/**
 * Opt-in allocation profiler for the combat simulation (V8 sampling heap profiler, including
 * objects already collected by minor/major GCs). Prints the top allocating functions.
 * Run with: npm run probe:alloc   (sets KZS_ALLOC_PROBE=1). Line numbers refer to the
 * Vite-transformed module and point at the function, not the exact allocation site.
 */
import { EMPTY_INPUT, type SimInput } from '../src/sim/world';
import { DT, makeWorld } from './helpers';

it.skipIf(!process.env.KZS_ALLOC_PROBE)('allocation probe: 60-enemy stress, 1800 ticks', async () => {
  const w = makeWorld(8919);
  const room = w.floor.rooms.find((r) => r.type === 'combat' && r.spawnPoints.length > 0)!;
  w.player.x = room.cx; w.player.y = room.cy;
  const kinds = ['enemy.thornling', 'enemy.sporecaster', 'enemy.duskstalker', 'enemy.barkhide', 'enemy.shaman', 'enemy.gloomwing'];
  for (let i = 0; i < 60; i++) { const sp = room.spawnPoints[i % room.spawnPoints.length]; const a = w.spawnEnemy(kinds[i % 6], sp.x + Math.cos(i) * 0.6, sp.y + Math.sin(i) * 0.6, { room: room.index }); a.hp = a.maxHp = 1e9; }
  const inp: SimInput = { ...EMPTY_INPUT, castHeld: true };
  const tick = (t: number) => { const ang = t * 0.05; inp.moveX = Math.cos(ang * 0.3) * 0.5; inp.moveY = Math.sin(ang * 0.3) * 0.5; inp.aimX = w.player.x + Math.cos(ang) * 6; inp.aimY = w.player.y + Math.sin(ang) * 6; inp.dashPressed = t % 90 === 0; w.player.invuln = 10; w.player.hp = w.player.maxHp; w.update(DT, inp); };
  for (let t = 0; t < 240; t++) tick(t);
  const s = new Session(); s.connect();
  await s.post('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true } as never);
  for (let t = 240; t < 2040; t++) tick(t);
  const { profile } = await s.post('HeapProfiler.stopSampling') as { profile: { head: Node } };
  type Node = { callFrame: { functionName: string; url: string; lineNumber: number }; selfSize: number; children: Node[] };
  const agg = new Map<string, number>();
  let total = 0;
  const walk = (n: Node) => { if (n.selfSize) { const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-2).join('/')}:${n.callFrame.lineNumber + 1}`; agg.set(k, (agg.get(k) ?? 0) + n.selfSize); total += n.selfSize; } n.children.forEach(walk); };
  walk(profile.head);
  const top = [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25);
  process.stdout.write(`\nTOTAL sampled ${(total / 1024).toFixed(0)} KB over 1800 ticks\n` + top.map(([k, v]) => `${(v / 1024).toFixed(1).padStart(8)} KB  ${k}`).join('\n') + '\n');
});
