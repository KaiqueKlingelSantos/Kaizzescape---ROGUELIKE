import * as THREE from 'three';
import { expect, it } from 'vitest';
import { ENEMIES } from '../src/data/enemies';
import { gaitOf } from '../src/data/bossPresence';
import { buildActorModel } from '../src/render/actorModels';
import { CreatureMotion } from '../src/render/creatureMotion';
import { FxView } from '../src/render/fx';
import { ParticleSystem } from '../src/render/particles';
import { programsOf } from '../src/render/samplePrograms';

it('the creatures need few shader programs between them, so a floor prewarms a handful of models', () => {
  const by = new Map<string, string[]>();
  for (const e of ENEMIES) {
    const r = buildActorModel(e, 'char.kaizz'), g = gaitOf(e);
    if (g) new CreatureMotion(g, r, e.speed, 1);
    for (const p of programsOf(r)) by.set(p, [...(by.get(p) ?? []), e.id]);
  }
  expect(by.size).toBeGreaterThan(1);
  expect(by.size).toBeLessThan(ENEMIES.length / 2);
  if (process.env.SHOW) for (const [p, ids] of by) console.log(ids.length, ids[0], p);
});

it('a floor also prewarms the two bodies of a hostile shot, so the first one fired builds nothing (KZS-099)', () => {
  const fx = new FxView(new ParticleSystem(8));
  const pools = fx.shaderSamples().filter((o): o is THREE.InstancedMesh => (o as THREE.InstancedMesh).isInstancedMesh);
  expect(pools.map((p) => (p.material as THREE.Material).side)).toEqual([THREE.FrontSide, THREE.BackSide]);
  for (const p of pools) {
    expect(p.instanceColor, 'the shots carry a color each').toBeTruthy();
    expect(p.count, 'an empty one is not drawn').toBeGreaterThan(0);
    expect((p.material as THREE.Material).transparent).toBe(false);
  }
});
