import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ANIMATION, BIOME_LOOK, HEARTH_LOOK, PULSES, seamVeilColor } from '../src/data/artDirection';
import { BIOME_BY_ID } from '../src/data/biomes';
import { HEARTH_BIOME_ID, HEARTH_PLAN, HEARTH_PROPS, HEARTH_STATION_BY_ID, HEARTH_STATIONS } from '../src/data/hearth';
import { EntityView } from '../src/render/entities';
import { HearthView } from '../src/render/hearthView';
import { LevelView } from '../src/render/level';
import { ParticleSystem } from '../src/render/particles';
import { hammerCycle } from '../src/render/procAnim';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';

/**
 * Spec HUB_AND_PROGRESSION H3 (step H3b): the Hearth's props (cabin, forge, anvil, stall, Star Table, Hall, seams,
 * hearth fire) and the Threadsmith and Peddler rigs with idle loops, inside a draw budget and released on dispose.
 */
const floor = generateFloor(1, BIOME_BY_ID.get(HEARTH_BIOME_ID)!);
const center = (p: { x: number; y: number; w: number; h: number }) => ({ x: p.x + p.w / 2, z: p.y + p.h / 2 });
const facing = (yaw: number) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
}

describe("Garrow Vane's hammer cycle (ANIMATION.hearth)", () => {
  const h = ANIMATION.hearth;
  const period = h.lift + h.hold + h.strike + h.rest;

  it('rests on the anvil, lifts slowly, holds, strikes fast and comes back each period', () => {
    expect(hammerCycle(0)).toBe(0);
    let prev = -1;
    for (let t = 0; t <= h.lift; t += 0.01) {
      const v = hammerCycle(t);
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = v;
    }
    expect(hammerCycle(h.lift + h.hold / 2)).toBeCloseTo(1, 6);
    expect(hammerCycle(h.lift + h.hold + h.strike)).toBeCloseTo(0, 6);
    expect(hammerCycle(h.lift + h.hold + h.strike + h.rest / 2)).toBe(0);
    // The strike is fast next to the lift: it reads as a blow, not a wave.
    expect(h.strike).toBeLessThanOrEqual(0.2);
    expect(h.strike * 5).toBeLessThan(h.lift);
    for (const t of [0.3, 1.1, 1.9, 2.2]) expect(hammerCycle(t + period)).toBeCloseTo(hammerCycle(t), 9);
    for (let t = 0; t < 2 * period; t += 0.013) {
      expect(hammerCycle(t)).toBeGreaterThanOrEqual(0);
      expect(hammerCycle(t)).toBeLessThanOrEqual(1);
    }
  });
});

describe('HearthView (render/hearthView.ts)', () => {
  it('builds every prop on its footprint with valid geometry', () => {
    const view = new HearthView(floor);
    const all = meshes(view.group);
    expect(all.length).toBeGreaterThan(5);
    for (const m of all) {
      expect(m.geometry.getAttribute('position'), m.name).toBeTruthy();
      expect(m.geometry.getAttribute('position').count, m.name).toBeGreaterThan(0);
    }
    expect(view.placed.map((p) => p.kind)).toEqual(HEARTH_PROPS.map((p) => p.kind));
    view.placed.forEach((p, i) => {
      const c = center(HEARTH_PROPS[i]);
      expect([p.x, p.z], p.kind).toEqual([c.x, c.z]);
    });
    view.dispose();
  });

  it('dresses each seam with one veil in the color of the layer it opens, facing its prompt', () => {
    const view = new HearthView(floor);
    const seams = HEARTH_STATIONS.filter((s) => s.kind === 'seam');
    expect(view.veils.map((v) => v.station).sort()).toEqual(seams.map((s) => s.id).sort());
    for (const v of view.veils) {
      const station = floor.stations!.find((s) => s.id === v.station)!;
      expect(v.color, v.station).toBe(seamVeilColor(HEARTH_STATION_BY_ID.get(v.station)!.target!));
      const f = facing(v.yaw);
      const dx = station.x + 0.5 - v.x;
      const dz = station.y + 0.5 - v.z;
      expect((f.x * dx + f.z * dz) / Math.hypot(dx, dz), v.station).toBeGreaterThan(0.99);
    }
    view.dispose();
  });

  it('places the Threadsmith at his anvil and the Peddler turned toward her customers and the camera', () => {
    const view = new HearthView(floor);
    expect(view.npcs.map((n) => n.kind)).toEqual(['threadsmith', 'peddler']);
    const [garrow, sel] = view.npcs;
    const anvil = center(HEARTH_PROPS.find((p) => p.kind === 'anvil')!);
    const g = facing(garrow.root.rotation.y);
    const ga = { x: anvil.x - garrow.root.position.x, z: anvil.z - garrow.root.position.z };
    expect((g.x * ga.x + g.z * ga.z) / Math.hypot(ga.x, ga.z)).toBeGreaterThan(0.95);
    const p = floor.stations!.find((s) => s.id === 'station.peddler')!;
    const s = facing(sel.root.rotation.y);
    const sp = { x: p.x + 0.5 - sel.root.position.x, z: p.y + 0.5 - sel.root.position.z };
    expect(s.x * sp.x + s.z * sp.z).toBeGreaterThan(0);
    // Toward the isometric camera (screen-down is +x +z): the face is seen, not the back.
    expect(s.x + s.z).toBeGreaterThan(0);
    view.dispose();
  });

  it('stays within its draw budget (HEARTH_LOOK.maxDraws)', () => {
    const view = new HearthView(floor);
    expect(view.drawCount()).toBeLessThanOrEqual(HEARTH_LOOK.maxDraws);
    expect(view.drawCount()).toBe(meshes(view.group).filter((m) => m.visible).length);
    view.dispose();
  });

  it('animates the idles: the hammer rises and falls, the jars swing, the fire and veils breathe', () => {
    const view = new HearthView(floor);
    const [garrow, sel] = view.npcs;
    const arm: number[] = [];
    const jars: number[] = [];
    const fire: number[] = [];
    const veil: number[] = [];
    for (let i = 0; i < 6 * 60; i++) {
      view.update(1 / 60);
      arm.push(garrow.parts.hammerArm.rotation.x);
      jars.push(sel.parts.jars.rotation.z);
      fire.push(view.fireMaterial.color.r);
      veil.push(view.veilMaterial.color.r);
    }
    const span = (a: number[]) => Math.max(...a) - Math.min(...a);
    expect(span(arm)).toBeGreaterThan(1);
    expect(span(jars)).toBeGreaterThan(0.05);
    expect(Math.max(...jars.map(Math.abs))).toBeLessThanOrEqual(ANIMATION.hearth.jarAngle + 1e-6);
    expect(span(fire)).toBeGreaterThan(0.05);
    expect(Math.max(...fire)).toBeLessThanOrEqual(1 + PULSES.hearthFire.amplitude + 1e-6);
    expect(span(veil)).toBeGreaterThan(0.05);
    view.dispose();
  });

  it('holds every glow steady with "Reduce flashing" (the idles still move)', () => {
    const view = new HearthView(floor);
    view.reduceFlashing = true;
    const fire = new Set<number>();
    const veil = new Set<number>();
    const glow = new Set<number>();
    for (let i = 0; i < 4 * 60; i++) {
      view.update(1 / 60);
      fire.add(view.fireMaterial.color.r);
      veil.add(view.veilMaterial.color.r);
      glow.add(view.glowMaterial.color.r);
    }
    expect([...fire]).toEqual([1]);
    expect([...veil]).toEqual([1]);
    expect([...glow]).toEqual([1]);
    view.dispose();
  });

  it('releases every geometry and material it created on dispose', () => {
    const view = new HearthView(floor);
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    for (const m of meshes(view.group)) {
      geos.add(m.geometry);
      for (const x of Array.isArray(m.material) ? m.material : [m.material]) mats.add(x);
    }
    let disposed = 0;
    for (const x of [...geos, ...mats]) x.addEventListener('dispose', () => { disposed++; });
    view.dispose();
    expect(disposed).toBe(geos.size + mats.size);
    expect(view.group.children).toHaveLength(0);
  });
});

describe('The menu backdrop in the Hearth (HEARTH_LOOK.backdrop, spec D14)', () => {
  const B = HEARTH_LOOK.backdrop;
  const view = new HearthView(floor);
  // The hero stands on the arrival, as in the menu's demo World.
  const px = floor.rooms[0].cx + 0.5;
  const py = floor.rooms[0].cy + 0.5;
  const mean = (pts: Array<{ x: number; y: number }>) => ({
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
  });
  const tileCenter = (s: { x: number; y: number }) => ({ x: s.x + 0.5, y: s.y + 0.5 });
  const plaza = mean(floor.stations!.map(tileCenter));
  const seams = mean(floor.stations!.filter((s) => s.id.startsWith('station.seam.')).map(tileCenter));
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  const focus = (t: number) => {
    const o = { x: 0, y: 0 };
    view.backdropOffset(t, px, py, o);
    return { x: px + o.x, y: py + o.y };
  };

  it('tours a loop of B.radius around the middle of the stations, away from the arrival', () => {
    const n = 360;
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < n; i++) {
      const f = focus((i / n) * B.period);
      expect(dist(f, plaza)).toBeCloseTo(B.radius, 6);
      sx += f.x;
      sy += f.y;
    }
    expect(sx / n).toBeCloseTo(plaza.x, 6);
    expect(sy / n).toBeCloseTo(plaza.y, 6);
    const a = focus(7);
    const b = focus(7 + B.period);
    expect(b.x).toBeCloseTo(a.x, 6);
    expect(b.y).toBeCloseTo(a.y, 6);
    expect(dist(plaza, { x: px, y: py })).toBeGreaterThan(B.radius);
  });

  it('opens on the seams: at boot the camera looks nearer the seam arc than the middle of the plaza does', () => {
    expect(dist(focus(0), seams)).toBeLessThan(dist(plaza, seams));
    // ...and never back toward the arrival, where the menu's demo hero stands.
    expect(dist(focus(0), { x: px, y: py })).toBeGreaterThan(dist(plaza, { x: px, y: py }));
  });

  it("writes the offset into the caller's object, from any hero position", () => {
    const out = { x: 0, y: 0 };
    expect(view.backdropOffset(0, 3, 4, out)).toBeUndefined();
    const f = focus(0);
    expect(3 + out.x).toBeCloseTo(f.x, 6);
    expect(4 + out.y).toBeCloseTo(f.y, 6);
  });
});

describe('Hearth hooks in the level and entity views', () => {
  const obstacleInstances = (view: LevelView) => {
    let n = 0;
    view.group.traverse((o) => { if (o.name.startsWith('level.obstacles') && (o as THREE.InstancedMesh).isInstancedMesh) n += (o as THREE.InstancedMesh).count; });
    return n;
  };

  it('LevelView leaves the prop tiles to the HearthView on the Hearth (no rocks or blocks there)', () => {
    const view = new LevelView(floor, BIOME_BY_ID.get(HEARTH_BIOME_ID)!);
    expect(obstacleInstances(view)).toBe(0);
    view.dispose();
    const forest = BIOME_BY_ID.get('biome.forgotten_forest')!;
    const fview = new LevelView(generateFloor(8919, forest), forest);
    expect(obstacleInstances(fview)).toBeGreaterThan(0);
    fview.dispose();
  });

  it('thins the ring of pillars around the Hearth (kit.ringDensity) without touching the other biomes', () => {
    const ringInstances = (view: LevelView) => {
      let n = 0;
      view.group.traverse((o) => { if (o.name.startsWith('level.ring') && (o as THREE.InstancedMesh).isInstancedMesh) n += (o as THREE.InstancedMesh).count; });
      return n;
    };
    const biome = BIOME_BY_ID.get(HEARTH_BIOME_ID)!;
    const kit = BIOME_LOOK[HEARTH_BIOME_ID].kit;
    const density = kit.ringDensity!;
    expect(density).toBeGreaterThan(0);
    expect(density).toBeLessThan(0.5);
    const count = () => { const v = new LevelView(floor, biome); const n = ringInstances(v); v.dispose(); return n; };
    const thin = count();
    let dense = 0;
    try {
      kit.ringDensity = undefined;
      dense = count();
    } finally {
      kit.ringDensity = density;
    }
    expect(thin).toBeGreaterThan(0);
    // About density / 0.5 of the default ring (the same seeded cells, fewer of them kept).
    expect(thin / dense).toBeGreaterThan(density / 0.5 - 0.15);
    expect(thin / dense).toBeLessThan(density / 0.5 + 0.15);
    for (const [id, look] of Object.entries(BIOME_LOOK)) if (id !== HEARTH_BIOME_ID) expect(look.kit.ringDensity, id).toBeUndefined();
  });

  it('EntityView builds no pedestal for a station (the HearthView dresses them) and hides the aim reticle in the Hearth', () => {
    const world = new World(floor, new RunState(1, 'char.kaizz', [], [], 0, HEARTH_PLAN));
    const particles = new ParticleSystem(256);
    const camera = new THREE.PerspectiveCamera();
    const entities = new EntityView(particles, camera, 'char.kaizz', 0x7cf3ff, null);
    entities.update(1 / 60, world);
    const props = (entities as unknown as { props: Map<number, unknown> }).props;
    expect(world.interactables.filter((i) => i.kind === 'station').length).toBe(HEARTH_STATIONS.length);
    expect(props.size).toBe(0);
    const reticle = (entities as unknown as { reticle: THREE.Object3D }).reticle;
    expect(reticle.visible).toBe(false);
    entities.dispose();
    particles.dispose();
  });
});
