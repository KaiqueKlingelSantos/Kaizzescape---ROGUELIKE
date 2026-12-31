import * as THREE from 'three';
import { expect, it } from 'vitest';
import { BOSS_RULES } from '../src/data/balance';
import { SovereignStage } from '../src/render/bosses/sovereignStage';
import type { StageTools } from '../src/render/bosses/bossStage';
import { begin, bossArena, seconds } from './bossArena';
import { DT, step } from './helpers';

const stageOf = (w: ReturnType<typeof bossArena>['w']) => new SovereignStage({ world: w, particles: { burst() {}, emit() {} }, trauma() {} } as unknown as StageTools);

for (const word of ['stay', 'come', 'go'] as const) it(`the threads of "${word}" stand only on ground that hurts`, () => {
  const { w, boss } = bossArena('enemy.sovereign', 4242, 2), stage = stageOf(w), m = new THREE.Matrix4(), at = new THREE.Vector3();
  w.heart.nextWord = word;
  begin(w, boss, 'atk.order');
  step(w, 5);
  stage.update(DT, w);
  const o = w.heart.order!, needles = stage.group.children[0] as THREE.InstancedMesh;
  expect(o.word).toBe(word);
  expect(needles.count).toBeGreaterThan(20);
  for (let i = 0; i < needles.count; i++) {
    needles.getMatrixAt(i, m);
    at.setFromMatrixPosition(m);
    const d = Math.hypot(at.x - o.x, at.z - o.y);
    if (word === 'go') expect(d).toBeLessThan(o.radius); else expect(d).toBeGreaterThan(o.radius);
    expect(at.x >= o.within[0] && at.x <= o.within[2] && at.z >= o.within[1] && at.z <= o.within[3]).toBe(true);
  }
  stage.dispose();
});

it('the hand of cable is as long as the ground it strikes, and lies there when it does', () => {
  const { w, boss } = bossArena('enemy.sovereign', 4242, 3), stage = stageOf(w), H = BOSS_RULES.sovereign.hand;
  const hand = stage.group.children[2] as THREE.Mesh, box = new THREE.Box3().setFromBufferAttribute(hand.geometry.getAttribute('position') as THREE.BufferAttribute);
  expect(box.max.x).toBeGreaterThan((H.palm + H.length) * 0.95);
  expect(box.max.x).toBeLessThan((H.palm + H.length) * 1.1);
  begin(w, boss, 'atk.grasp');
  let closed = false;
  w.events.on('grasp', (e) => { if (e.state === 'closes') closed = true; });
  for (let i = 0; i < seconds(3) && !closed; i++) { step(w, 1); stage.update(DT, w); }
  expect(closed).toBe(true);
  expect(hand.visible).toBe(true);
  expect(hand.position.y).toBeLessThan(0.3);
  stage.dispose();
});
