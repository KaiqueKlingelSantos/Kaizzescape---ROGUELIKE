import * as THREE from 'three';
import { buildChest } from '../src/render/chestForms';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { EntityView } from '../src/render/entities';
import { FxView } from '../src/render/fx';
import { TRACES } from '../src/data/traces';
import { buildShrine } from '../src/render/shrines';
import { buildTrace } from '../src/render/traces';
import { buildProp } from '../src/render/interactables';
import { buildEnemy, ENEMY_OUTLINE } from '../src/render/models';
import { GEAR } from '../src/data/gear';
import { buildGearDrop } from '../src/render/gearModels';
import { shardRing } from '../src/render/softLight';
import { ParticleSystem } from '../src/render/particles';
import { TelegraphView } from '../src/render/telegraphs';
import type { Interactable } from '../src/sim/types';
import { makeWorld, readyEnemy } from './helpers';
import { fakeHeroTemplate } from './heroFixture';

// KZS-032: every floor builds a new world view. Whatever its layers created (props, effect pools, particles,
// telegraph decals, the player ring) must be released when the floor ends, or GPU buffers pile up run after run.
// Every geometry is tracked from its first attribute; after `dispose()` none may be left undisposed.
const proto = THREE.BufferGeometry.prototype;
const original = { setAttribute: proto.setAttribute, dispose: proto.dispose };
let created: Set<THREE.BufferGeometry>;
let disposed: Set<THREE.BufferGeometry>;
let disposedMaterials: Set<THREE.Material>;
const materialDispose = THREE.Material.prototype.dispose;

// Sculpted models keep one CPU-side template each for the session (`sculpted` in render/sculpt.ts); views draw clones of
// it, and those are what must go with the floor. Build the templates before tracking starts.
beforeAll(() => {
  buildChest('log', true);
  for (const n of [2, 4, 6, 9]) shardRing(n);
  for (const kind of ['chest', 'relicChoice', 'fusionLoom'] as const) buildProp(kind, 0xffffff);
  buildShrine('roots');
  for (const t of TRACES) buildTrace(t.id);
  buildGearDrop(GEAR.map((g) => ({ def: g.id })), null);
  const { shape, color, accent } = getEnemy('enemy.thornling');
  buildEnemy(shape, color, accent);
});

beforeEach(() => {
  created = new Set();
  disposed = new Set();
  disposedMaterials = new Set();
  proto.setAttribute = function (this: THREE.BufferGeometry, ...args: Parameters<typeof original.setAttribute>) {
    created.add(this);
    return original.setAttribute.apply(this, args);
  } as typeof original.setAttribute;
  proto.dispose = function (this: THREE.BufferGeometry) {
    disposed.add(this);
    original.dispose.call(this);
  };
  THREE.Material.prototype.dispose = function (this: THREE.Material) {
    disposedMaterials.add(this);
    materialDispose.call(this);
  };
});

afterEach(() => {
  proto.setAttribute = original.setAttribute;
  proto.dispose = original.dispose;
  THREE.Material.prototype.dispose = materialDispose;
});

const leftOver = (): number => [...created].filter((g) => !disposed.has(g)).length;
const materialsOf = (root: THREE.Object3D): THREE.Material[] => {
  const out = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (Array.isArray(m)) m.forEach((x) => out.add(x)); else if (m) out.add(m);
  });
  return [...out];
};

const gearDrop = (id: number, x: number, y: number): Interactable => ({ ...chest(id, x, y), kind: 'gearDrop', gear: [{ uid: 't.1', def: 'gear.toll_pike', rarity: 'rare', temper: 0, rolls: [] }] });
const chest = (id: number, x: number, y: number): Interactable => ({ id, kind: 'chest', x, y, room: 0, used: false, price: 0, itemId: null, choices: [], paid: false });

describe('render layers release their GPU resources (KZS-032)', () => {
  it('EntityView: props, actor rigs, elite auras, the player ring and the shared parts', () => {
    const world = makeWorld(77);
    readyEnemy(world, 'enemy.thornling', 3, 0).elite = true;
    world.interactables.push(chest(9001, world.player.x + 2, world.player.y), { ...chest(9002, world.player.x - 2, world.player.y), kind: 'relicChoice', choices: ['relic.ember_heart'] }, gearDrop(9003, world.player.x, world.player.y + 2));
    world.run.worn.weapon = { uid: 't.2', def: 'gear.turnkey_blade', rarity: 'common', temper: 0, rolls: [] };
    const particles = new ParticleSystem(256);
    const view = new EntityView(particles, new THREE.PerspectiveCamera(), world.run.character.id, world.run.character.accent);
    view.update(1 / 60, world);
    const owned = materialsOf(view.group).filter((m) => m !== ENEMY_OUTLINE);
    expect(created.size).toBeGreaterThan(10);
    view.dispose();
    particles.dispose(); // the world view owns the particle system and releases it with the layers
    expect(leftOver()).toBe(0);
    for (const m of owned) expect(disposedMaterials.has(m), m.type).toBe(true);
    // The outline material is one module-level instance shared by every model: it must outlive the floor.
    expect(disposedMaterials.has(ENEMY_OUTLINE)).toBe(false);
  });

  it('EntityView with an authored hero: the instance materials and skeletons go, the shared template stays', () => {
    const template = fakeHeroTemplate();
    const templateGeometries = new Set<THREE.BufferGeometry>();
    const templateMaterials = new Set<THREE.Material>();
    template.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { templateGeometries.add(m.geometry); templateMaterials.add(m.material as THREE.Material); }
    });
    const skeletonDispose = vi.spyOn(THREE.Skeleton.prototype, 'dispose');
    const world = makeWorld(78);
    const particles = new ParticleSystem(256);
    const view = new EntityView(particles, new THREE.PerspectiveCamera(), 'char.kaizz', 0x7cf3ff, template);
    view.update(1 / 60, world);
    const skinned: THREE.SkinnedMesh[] = [];
    view.group.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(o as THREE.SkinnedMesh); });
    expect(skinned.length).toBe(3);
    const instanceMaterials = new Set(skinned.map((m) => m.material as THREE.Material));
    const skeletons = new Set(skinned.map((m) => m.skeleton));
    view.dispose();
    particles.dispose();
    for (const g of templateGeometries) expect(disposed.has(g)).toBe(false);
    for (const m of templateMaterials) expect(disposedMaterials.has(m)).toBe(false);
    for (const m of instanceMaterials) expect(disposedMaterials.has(m)).toBe(true);
    // The three primitives of the kept LOD share one skeleton (one bone texture per hero), released with the rig.
    expect(skeletons.size).toBe(1);
    expect(skeletonDispose.mock.contexts).toContain([...skeletons][0]);
    expect([...created].filter((g) => !disposed.has(g) && !templateGeometries.has(g))).toEqual([]);
    skeletonDispose.mockRestore();
  });

  it('FxView: instanced pools and every lazily pooled transient', () => {
    const world = makeWorld(78);
    const particles = new ParticleSystem(256);
    const fx = new FxView(particles);
    fx.shockwave(0, 0, 2, 0xff8844, false, true);
    fx.shockwave(1, 1, 2, 0xff8844, true, false);
    fx.hexMark(0, 0, 1, 0x88aaff, 2, 0.4, 'glyph');
    fx.update(1 / 60, world);
    const owned = materialsOf(fx.group);
    expect(created.size).toBeGreaterThan(5);
    fx.dispose();
    particles.dispose();
    expect(leftOver()).toBe(0);
    for (const m of owned) expect(disposedMaterials.has(m), m.type).toBe(true);
  });

  it('TelegraphView: pooled decals', () => {
    const view = new TelegraphView();
    view.add({ id: 1, kind: 'circle', x: 0, y: 0, radius: 2, angle: 0, arcDeg: 0, width: 0, duration: 1, actorId: 0 });
    view.add({ id: 2, kind: 'cone', x: 0, y: 0, radius: 4, angle: 0, arcDeg: 60, width: 0, duration: 1, actorId: 0 });
    const owned = materialsOf(view.group);
    view.dispose();
    expect(leftOver()).toBe(0);
    for (const m of owned) expect(disposedMaterials.has(m)).toBe(true);
  });

  it('ParticleSystem: the point buffer and its material', () => {
    const p = new ParticleSystem(128);
    const mat = p.points.material as THREE.Material;
    p.dispose();
    expect(leftOver()).toBe(0);
    expect(disposedMaterials.has(mat)).toBe(true);
  });
});
