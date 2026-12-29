import * as THREE from 'three';
import { biomeLook } from '../src/data/artDirection';
import { BIOME_BY_ID } from '../src/data/biomes';
import type { ElementId } from '../src/data/elements';
import type { QualityPreset } from '../src/data/quality';
import { BlastView } from '../src/render/blastView';
import { LevelView } from '../src/render/level';
import { ParticleSystem } from '../src/render/particles';
import { MATTER_OF } from '../src/data/boltVfx';
import { ELEMENT_IDS } from '../src/data/elements';
import { BoltView } from '../src/render/boltView';
import { SpellVfx } from '../src/render/spellVfx';
import { FxView } from '../src/render/fx';
import { StrandView } from '../src/render/strandView';
import { FieldView } from '../src/render/fieldView';
import { TEAM_PLAYER } from '../src/sim/types';
import { ThreatView } from '../src/render/threatView';
import { threatShotGeometry } from '../src/render/threatShots';
import { ENEMY_MATTER as OWNER, MATTERS, SHOT_OF, type Matter } from '../src/data/threatVfx';
import { GameRenderer } from '../src/render/renderer';
import type { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';

/**
 * Blast sheet (development only, never bundled): one row per element, one column per instant, on a real floor through the
 * game's renderer. With `&what=burst|slash|dash|beam` the rows are the enemies' matters instead; `what=shots` shows every
 * shot's outline. `what=bolts|areas|traps`: the player's shots (a bolt, a heavy orb, a blade; they end at frame 40), areas, traps. `?of=raw,fire,…&at=1,3,6,12,24,48&radius=2.2&cell=260&biome=…&reduce=1`. Instants are frames of 1/60 s.
 * `what=pairs&kind=blast|bolt|area|trap|lance|chain|hit`: a square of every pair, the leading element down and the other across (alone on the diagonal),
 * at the frame `at`; `with=ice,fire` keeps some columns.
 */
const q = new URLSearchParams(location.search);
const what = q.get('what');
const MINE = ['bolts', 'areas', 'traps'];
const of = MINE.includes(what ?? '') ? (q.get('of')?.split(',') ?? [...MATTER_OF]) : what === 'shots' ? [...new Set(Object.values(SHOT_OF))] : (q.get('of') ?? (what && what !== 'pairs' ? MATTERS.join(',') : 'raw,fire,ice,lightning,poison,arcane,shadow,light,gravity,blood,nature')).split(',').filter((id) => what !== 'pairs' || id !== 'raw');
const at = (q.get('at') ?? '1,4,9,18,32,60').split(',').map(Number);
const cell = Number(q.get('cell') ?? 260);
const radius = Number(q.get('radius') ?? 2.2);
const biome = BIOME_BY_ID.get(q.get('biome') ?? 'biome.forgotten_forest')!;
const PAIRS = what === 'pairs', across = (q.get('with')?.split(',') ?? [...ELEMENT_IDS]) as ElementId[];
const sheet = document.getElementById('s') as HTMLCanvasElement;
sheet.width = cell * (PAIRS ? across.length : at.length);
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
  if (PAIRS) { across.forEach((second, col) => pair(row, col, id as ElementId, second)); continue; }
  if (MINE.includes(what ?? '')) { mine(row, id); continue; }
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
/** The player's own magic, fed by hand-made shots and zones. */
function mine(row: number, id: string): void {
  const particles = new ParticleSystem(3000);
  particles.setScale((cell / 18) * Number(q.get('zoom') ?? 3));
  const bolts = new BoltView(particles), fields = new FieldView(particles);
  bolts.reduceFlashing = fields.reduceFlashing = q.has('reduce');
  r.scene.add(bolts.group, fields.group, particles.points);
  const elements = [...(q.has('with') ? [q.get('with')] : []), ...(id === 'raw' ? [] : [id])], packet = { elements };
  const stop = 40;
  const kinds = [['orb', 0.24, 17, 0, -1.1], ['heavyOrb', 0.45, 11, 0.55, 0.3], ['shard', 0.34, 13, -0.35, 1.6]] as const;
  const world = { map: floor.map, player: { x: x - 50, y }, orbitals: [], summons: [], areas: [] as object[], traps: [] as object[], projectiles: what !== 'bolts' ? [] : kinds.map(([shape, size, speed, a, off], i) => {
    const vx = Math.cos(a) * speed, vy = Math.sin(a) * speed;
    return { active: true, id: row * 10 + i + 1, team: TEAM_PLAYER, shape, radius: size, speed, vx, vy, x: x + 1.1 - (vx * stop) / 60, y: y + off - (vy * stop) / 60, life: 9, maxLife: 9, packet, boomerang: i === 2, returning: false };
  }) };
  if (what === 'areas') world.areas.push({ id: row * 3 + 1, x, y, radius, life: 3.5, maxLife: 3.5, tick: 0.4, tickTimer: 0, elements, pull: q.has('pull') ? 3 : 0 });
  if (what === 'traps') world.traps.push({ id: row * 3 + 1, x, y, armTime: 0.5, life: 12, triggerRadius: 1.6, packet, rootOnBlast: q.has('net') });
  let frame = 0;
  for (const [col, want] of at.entries()) {
    for (; frame < want; frame++) {
      for (const p of world.projectiles) { if (frame >= stop) p.active = false; else { p.x += p.vx / 60; p.y += p.vy / 60; } }
      for (const a of world.areas as Array<{ life: number; tick: number; tickTimer: number }>) { a.life -= 1 / 60; a.tickTimer -= 1 / 60; if (a.tickTimer <= 0) a.tickTimer = a.tick; }
      for (const t of world.traps as Array<{ armTime: number }>) t.armTime -= 1 / 60;
      bolts.update(1 / 60, world as never); fields.update(1 / 60, world as never); particles.update(1 / 60);
    }
    level.update(0.016);
    r.iso.camera.updateMatrixWorld();
    level.cull(r.iso.camera);
    r.render();
    ink.drawImage(canvas, col * cell, row * cell, cell, cell);
    if (!col) { ink.font = '14px sans-serif'; ink.fillStyle = '#fff'; ink.fillText(id, 6, row * cell + 18); }
  }
  r.scene.remove(bolts.group, fields.group, particles.points);
}
/** One pair in one cell, at one instant. */
function pair(row: number, col: number, lead: ElementId, second: ElementId): void {
  const particles = new ParticleSystem(3000);
  particles.setScale((cell / 18) * Number(q.get('zoom') ?? 3));
  const kind = q.get('kind') ?? 'blast', elements = second === lead ? [lead] : [second, lead], packet = { elements }, end = at[0], other = second === lead ? null : second;
  const blasts = new BlastView(particles), bolts = new BoltView(particles), fields = new FieldView(particles), strands = new StrandView(), fx = new FxView(particles), vfx = new SpellVfx(particles, fx);
  blasts.reduceFlashing = bolts.reduceFlashing = fields.reduceFlashing = strands.reduceFlashing = q.has('reduce');
  const groups = [blasts.group, bolts.group, fields.group, strands.group, fx.group, particles.points];
  r.scene.add(...groups);
  const shot = { active: true, id: 5, team: TEAM_PLAYER, shape: 'heavyOrb', radius: 0.42, speed: 12, vx: 12, vy: 0, x: x + 0.7 - (12 * end) / 60, y, life: 9, maxLife: 9, packet, color: 0xffffff, boomerang: false, returning: false };
  const world = { map: floor.map, player: { x: x - 50, y }, actors: [], orbitals: [], summons: [], activeProjectiles: 1, projectiles: kind === 'bolt' ? [shot] : [],
    areas: kind === 'area' ? [{ id: 4, x, y, radius, life: 3.5, maxLife: 3.5, tick: 0.4, tickTimer: 0.2, elements, pull: 0 }] : [],
    traps: kind === 'trap' ? [{ id: 4, x, y, armTime: 0.3, life: 12, triggerRadius: 1.6, packet, rootOnBlast: false }] : [] };
  if (kind === 'blast') blasts.burst(world as never, x, y, radius, lead, other);
  if (kind === 'hit') vfx.impact({ x, y, srcX: x - 4, srcY: y, amount: 10, crit: q.has('crit'), element: lead, element2: other, resist: 1, targetId: 1, toPlayer: false, dot: false } as never, 0.5);
  for (let f = 0; f < end; f++) {
    if ((kind === 'lance' || kind === 'chain') && f === Math.max(0, end - 4)) {
      if (kind === 'lance') strands.lance([{ x0: x - 2.2, y0: y + 1, x1: x + 2.2, y1: y - 1 }], Number(q.get('width') ?? 0.4), elements);
      else strands.chain([{ x: x - 2, y: y + 1.2 }, { x: x + 0.2, y: y - 0.6 }, { x: x + 2, y: y + 0.4 }], elements);
    }
    shot.x += shot.vx / 60;
    if (kind === 'bolt') vfx.update(1 / 60, world as never);
    for (const t of world.traps) t.armTime -= 1 / 60;
    for (const a of world.areas) a.life -= 1 / 60;
    blasts.update(1 / 60); bolts.update(1 / 60, world as never); fields.update(1 / 60, world as never); strands.update(1 / 60); particles.update(1 / 60);
  }
  level.update(0.016);
  r.iso.camera.updateMatrixWorld();
  level.cull(r.iso.camera);
  r.render();
  ink.drawImage(canvas, col * cell, row * cell, cell, cell);
  ink.font = '12px sans-serif'; ink.fillStyle = '#fff'; ink.fillText(elements.join(' + '), col * cell + 5, row * cell + 14);
  // Not disposed: the next cell would have to compile the same programs again.
  r.scene.remove(...groups);
}
document.title = 'ready';
