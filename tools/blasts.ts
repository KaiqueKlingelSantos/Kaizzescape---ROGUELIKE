import * as THREE from 'three';
import { biomeLook } from '../src/data/artDirection';
import { BIOME_BY_ID } from '../src/data/biomes';
import type { ElementId } from '../src/data/elements';
import type { QualityPreset } from '../src/data/quality';
import { BlastView } from '../src/render/blastView';
import { LevelView } from '../src/render/level';
import { ParticleSystem } from '../src/render/particles';
import { ThreatView } from '../src/render/threatView';
import { threatShotGeometry } from '../src/render/threatShots';
import { ENEMY_MATTER as OWNER, MATTERS, SHOT_OF, type Matter } from '../src/data/threatVfx';
import { GameRenderer } from '../src/render/renderer';
import type { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';

/**
 * Blast sheet (development only, never bundled): one row per element, one column per instant, on a real floor through the
 * game's renderer. With `&what=burst|slash|dash|beam` the rows are the enemies' matters instead; `what=shots` shows every
 * shot's outline. `?of=raw,fire,…&at=1,3,6,12,24,48&radius=2.2&cell=260&biome=…&reduce=1`. Instants are frames of 1/60 s.
 */
const q = new URLSearchParams(location.search);
const what = q.get('what');
const of = what === 'shots' ? [...new Set(Object.values(SHOT_OF))] : (q.get('of') ?? (what ? MATTERS.join(',') : 'raw,fire,ice,lightning,poison,arcane,shadow,light,gravity,blood,nature')).split(',');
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
  const view = what ? new ThreatView(particles) : new BlastView(particles);
  view.reduceFlashing = q.has('reduce');
  if (view instanceof ThreatView) view.bursts.reduceFlashing = view.reduceFlashing;
  r.scene.add(view.group, particles.points);
  const world = { map: floor.map } as unknown as World, matter = id as Matter;
  if (view instanceof BlastView) view.burst(world, x, y, radius, id === 'raw' ? null : (id as ElementId));
  else if (what === 'burst') view.burst(world, x, y, radius, matter);
  else if (what === 'slash') view.slash(world, x - radius * 0.35, y, 0.3, radius, Number(q.get('arc') ?? 120), matter);
  else if (what === 'dash') view.dash(x - 2, y + 1, -0.5, 4.4, 1, 0.3, matter);
  else if (what === 'shots') {
    const geo = threatShotGeometry(id as never);
    for (let i = 0; i < 3; i++) {
      const parts = [[0.8, new THREE.MeshBasicMaterial({ color: 0x12030a })], [1.04, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.25, 0.75), side: THREE.BackSide })]] as const;
      for (const [k, m] of parts) { const o = new THREE.Mesh(geo, m); o.scale.setScalar(k * 0.33); o.position.set(x + (i - 1) * 1.4, 0.8, y); o.rotation.y = i * 1.1; view.group.add(o); }
    }
  }
  let frame = 0;
  for (const [col, want] of at.entries()) {
    for (; frame < want; frame++) {
      if (what === 'beam' && view instanceof ThreatView && frame % 2 === 0) view.beam({ x0: x - 2.5, y0: y + 0.6, x1: x + 2.5, y1: y - 0.8 + frame * 0.02, color: 0, width: 0.32, by: Object.entries(OWNER).find(([, m]) => m === id)![0] }, frame / 60);
      view.update(1 / 60); particles.update(1 / 60); }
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
