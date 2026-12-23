import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PropView } from '../src/render/propView';
import { ParticleSystem } from '../src/render/particles';
import { hitPropsCircle } from '../src/sim/props';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { BIOME_BY_ID } from '../src/data/biomes';
import { generateFloor } from '../src/world/dungeon';
import { makeWorld } from './helpers';

const floorOf = (id: string, seed: number) => new World(generateFloor(seed, BIOME_BY_ID.get(id)!), new RunState(seed, 'char.kaizz', [], []));

const heightOf = (m: THREE.InstancedMesh, i: number) => {
  const s = new THREE.Vector3();
  const mat = new THREE.Matrix4();
  m.getMatrixAt(i, mat);
  mat.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
  return s.y;
};

/** The object view (render/propView.ts): draw budget, husks and an idle view that uploads nothing. */
describe('PropView', () => {
  it.each(['biome.forgotten_forest', 'biome.abyssal_catacombs', 'biome.crimson_citadel', 'biome.arcane_ruins', 'biome.void_dimension'])('%s draws at most one mesh per kind plus the chips, without shadows and inside the triangle budget', (id) => {
    const w = floorOf(id, 4242);
    expect(w.props.length).toBeGreaterThan(0);
    const v = new PropView(w, new ParticleSystem(500));
    const meshes = v.group.children as THREE.InstancedMesh[];
    expect(meshes.length).toBeLessThanOrEqual(4);
    let tris = 0;
    for (const m of meshes) {
      expect(m.castShadow).toBe(false);
      tris += (m.geometry.getAttribute('position').count / 3) * m.count;
    }
    expect(tris).toBeLessThan(16_000);
    expect(meshes.filter((m) => m.name !== 'props.chips').reduce((n, m) => n + m.count, 0)).toBe(w.props.length);
  });

  it('adds nothing to a floor without objects', () => {
    const w = floorOf('biome.prison_heart', 7);
    expect(new PropView(w, new ParticleSystem(10)).group.children).toHaveLength(0);
  });

  it('collapses a broken object into a flat husk, then stops writing', () => {
    const w = makeWorld(4242);
    const v = new PropView(w, new ParticleSystem(500));
    w.events.on('propBreak', (e) => v.onBreak(e.index));
    w.events.on('propHit', (e) => v.onHit(e.index));
    const target = w.props.find((p) => p.kind === 'prop.forest.cocoon')!;
    hitPropsCircle(w, target.x, target.y, 0.05, 999, [], target.x, target.y);
    const mesh = v.group.children.find((m) => m.name === `props.${target.kind}`) as THREE.InstancedMesh;
    const slot = w.props.filter((p) => p.kind === target.kind).indexOf(target);
    for (let i = 0; i < 90; i++) v.update(1 / 60);
    expect(heightOf(mesh, slot)).toBeCloseTo(0.1, 2);
    const version = mesh.instanceMatrix.version;
    v.update(1 / 60);
    expect(mesh.instanceMatrix.version).toBe(version);
    expect((v.group.children.find((m) => m.name === 'props.chips') as THREE.InstancedMesh).count).toBe(0);
  });
});
