import type * as THREE from 'three';
import { BIOME_BY_ID } from '../src/data/biomes';
import { biomeLook } from '../src/data/artDirection';
import type { QualityPreset } from '../src/data/quality';
import { HearthView } from '../src/render/hearthView';
import { loadSeamArt } from '../src/render/seamWindow';
import { LevelView } from '../src/render/level';
import { GameRenderer } from '../src/render/renderer';
import { generateFloor } from '../src/world/dungeon';

/**
 * Level viewer (development only, never bundled): the scenery of one generated floor through the game's renderer, one
 * picture per room, without the simulation. `?biome=…&seed=8919&rooms=combat,boss&quality=high&zoom=1&up=2`, `mark=1` centers on the focal piece, `at=x,y` on a tile, `stats=1` lists triangles.
 * `window.__shoot(i)` draws room i of the list and returns its label and the frame's cost.
 */
const q = new URLSearchParams(location.search);
const biome = BIOME_BY_ID.get(q.get('biome') ?? 'biome.forgotten_forest')!;
const quality = (q.get('quality') ?? 'high') as QualityPreset;
const canvas = document.getElementById('c') as HTMLCanvasElement;
const r = new GameRenderer(canvas);
r.applySettings({ ...r.currentSettings, quality });
r.resize(innerWidth, innerHeight);
r.setBiomeLook(biomeLook(biome.id));
const floor = generateFloor(Number(q.get('seed') ?? 8919), biome, biome.hub ? 'hub' : undefined);
const t0 = performance.now();
const view = new LevelView(floor, biome, quality);
const buildMs = Math.round(performance.now() - t0);
r.scene.add(view.group);
const hearth = biome.hub ? new HearthView(floor, { surface: view.surface, fine: quality !== 'low' }) : null;
if (hearth) {
  r.scene.add(hearth.group);
  const sealed = (q.get('sealed') ?? '').split(',');
  hearth.showSeams((id) => !sealed.some((s) => s && id.includes(s)));
  hearth.update(Number(q.get('t') ?? 3));
  await loadSeamArt();
}
const wanted = (q.get('rooms') ?? 'start,combat,treasure,boss').split(',');
const list = wanted.flatMap((w) => (/^\d+$/.test(w) ? [floor.rooms[Number(w)]] : w === 'all' ? floor.rooms : floor.rooms.filter((o) => o.type === w).slice(0, 1))).filter(Boolean);
const up = Number(q.get('up') ?? 0);
r.iso.setZoom(Number(q.get('zoom') ?? 1));
Object.assign(window, {
  __rooms: list.length,
  __shoot: (i: number) => {
    const room = list[i];
    const mark = q.has('mark') ? view.landmarks.find((m) => m.room === room.index) : undefined;
    const at = q.get('at')?.split(',').map(Number);
    const x = (at?.[0] ?? mark?.x ?? room.cx + 0.5) - up * Math.SQRT1_2;
    const y = (at?.[1] ?? mark?.y ?? room.cy + 0.5) - up * Math.SQRT1_2;
    r.iso.snap(x, y);
    r.followLight(x, y);
    view.update(0.016);
    r.iso.camera.updateMatrixWorld();
    view.cull(r.iso.camera);
    r.render();
    const s = r.renderer.info.render;
    return { room: room.index, type: room.type, shape: room.shape, size: `${room.w}x${room.h}`, landmark: view.landmarks.find((m) => m.room === room.index)?.spec.id ?? null, draws: s.calls, tris: s.triangles, buildMs };
  },
});
if (q.has('stats')) {
  let sum = 0;
  view.group.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isMesh) return;
    const t = (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
    const n = m.isInstancedMesh ? m.count : 1;
    sum += t * n;
    console.log(`${m.name || '?'} ${t} x${n} = ${t * n}`);
  });
  console.log(`total ${sum}`);
}
document.title = 'ready';
