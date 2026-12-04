// Dev tool: prints a generated floor as ASCII. Usage: bun scripts/print-floor.ts [seed]
import { generateFloor } from '../src/world/dungeon';
import { BIOMES } from '../src/data/biomes';
const seed = Number(process.argv[2] ?? 42);
const f = generateFloor(seed, BIOMES[0]);
const ch = ['#', '.', 'o', '+', 'X', 'S', '~'];
for (let y = 0; y < f.height; y++) {
  let s = '';
  for (let x = 0; x < f.width; x++) {
    const r = f.rooms.find((r) => r.cx === x && r.cy === y);
    s += r ? r.type[0].toUpperCase() : ch[f.map.get(x, y)];
  }
  if (s.replace(/#/g, '').length) console.log(s);
}
console.log(`seed ${seed} attempts ${f.attempts}`);
for (const r of f.rooms) console.log(`${r.index}:${r.type} d${r.depth} reward=${r.reward} waves=${r.waves.map((w) => w.map((s) => s.enemyId.split('.')[1] + (s.elite ? '*' : '')).join(',')).join(' / ')} spawns=${r.spawnPoints.length}`);
