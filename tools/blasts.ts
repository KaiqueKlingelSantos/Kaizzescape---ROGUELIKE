import * as THREE from 'three';
import { biomeLook } from '../src/data/artDirection';
import { BIOME_BY_ID } from '../src/data/biomes';
import type { ElementId } from '../src/data/elements';
import type { QualityPreset } from '../src/data/quality';
import { BlastView } from '../src/render/blastView';
import { LevelView } from '../src/render/level';
import { ParticleSystem } from '../src/render/particles';
import { GameRenderer } from '../src/render/renderer';
import type { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';

/**
 * Blast sheet (development only, never bundled): one row per element, one column per instant, on a real floor through the
 * game's renderer. `?of=raw,fire,…&at=1,3,6,12,24,48&radius=2.2&cell=260&biome=…&reduce=1`. Instants are frames of 1/60 s.
 */
const q = new URLSearchParams(location.search);
const of = (q.get('of') ?? 'raw,fire,ice,lightning,poison,arcane,shadow,light,gravity,blood,nature').split(',');
const at = (q.get('at') ?? '1,4,9,18,32,60').split(',').map(Number);
const cell = Number(q.get('cell') ?? 260);
const radius = Number(q.get('radius') ?? 2.2);
const biome = BIOME_BY_ID.get(q.get('biome') ?? 'biome.forgotten_forest')!;
const sheet = document.getElementById('s') as HTMLCanvasElement;
sheet.width = cell * at.length;
sheet.height = cell * of.length;
const ink = sheet.getContext('2d')!;
const canvas = document.getElementById('c') as HTMLCanvasElement;
const r = new GameRenderer(canvas);
r.applySettings({ ...r.currentSettings, quality: (q.get('quality') ?? 'medium') as QualityPreset });
r.resize(cell, cell);
r.setBiomeLook(biomeLook(biome.id));
const floor = generateFloor(8919, biome);
const level = new LevelView(floor, biome, 'medium');
const room = floor.rooms.find((o) => o.type === 'combat')!;
const x = room.cx + 0.5, y = room.cy + 0.5;
// Three bodies inside the blast: what stands in it has to stay readable.
const bodies = new THREE.Group();
for (const [dx, dy] of [[1.3, -0.5], [-0.9, 0.9], [-0.6, -1.4]]) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.6, 4, 10), new THREE.MeshLambertMaterial({ color: 0x8a7f70 }));
  m.position.set(x + dx, 0.6, y + dy);
  bodies.add(m);
}
r.scene.add(level.group, bodies);
r.iso.setZoom(Number(q.get('zoom') ?? 3));
r.iso.snap(x, y);
r.followLight(x, y);
let seed = 7;
Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
for (const [row, id] of of.entries()) {
  const particles = new ParticleSystem(3000);
  particles.setScale((cell / 18) * Number(q.get('zoom') ?? 3));
  const view = new BlastView(particles);
  view.reduceFlashing = q.has('reduce');
  r.scene.add(view.group, particles.points);
  view.burst({ map: floor.map } as unknown as World, x, y, radius, id === 'raw' ? null : (id as ElementId));
  let frame = 0;
  for (const [col, want] of at.entries()) {
    for (; frame < want; frame++) { view.update(1 / 60); particles.update(1 / 60); }
    level.update(0.016);
    r.iso.camera.updateMatrixWorld();
    level.cull(r.iso.camera);
    r.render();
    ink.drawImage(canvas, col * cell, row * cell, cell, cell);
    if (!col) { ink.font = '14px sans-serif'; ink.fillStyle = '#fff'; ink.fillText(id, col * cell + 6, row * cell + 18); }
  }
  r.scene.remove(view.group, particles.points);
}
document.title = 'ready';
