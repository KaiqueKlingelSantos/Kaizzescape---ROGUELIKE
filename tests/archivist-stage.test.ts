import { expect, it } from 'vitest';
import type * as THREE from 'three';
import { ArchivistStage } from '../src/render/bosses/archivistStage';
import type { StageTools } from '../src/render/bosses/bossStage';
import { ruleState } from '../src/sim/enemyRules';
import { begin, bossArena, seconds } from './bossArena';
import { DT, step } from './helpers';

it('the great page is drawn where it strikes, with its holes where the blow leaves them, both ways', () => {
  const { w, boss } = bossArena('enemy.archivist', 4242, 3);
  boss.maxHp = boss.hp = 1e6;
  ruleState(boss).torn = 0b010;
  const stage = new ArchivistStage({ world: w, particles: { burst() {}, emit() {} }, trauma() {} } as unknown as StageTools);
  begin(w, boss, 'atk.page_turn');
  const passes = new Set<number>();
  for (let i = 0; i < seconds(12) && boss.rule!.page; i++) {
    stage.update(DT, w);
    const page = boss.rule!.page, u = stage.great.material.uniforms, along = page.axis === 'x';
    passes.add(page.pass);
    expect(stage.great.visible).toBe(true);
    expect(along ? stage.great.position.x : stage.great.position.z).toBe(page.pos);
    expect(along ? stage.great.position.z : stage.great.position.x).toBe(page.across);
    expect(u.uCount.value).toBe(2);
    (u.uGaps.value as THREE.Vector3).toArray().slice(0, 2).forEach((g, k) => expect(g + page.across).toBeCloseTo(page.gaps[k], 9));
    step(w, 1);
  }
  expect([...passes]).toEqual([0, 1]);
  for (let i = 0; i < seconds(1); i++) stage.update(DT, w);
  expect(stage.great.visible).toBe(false);
  stage.dispose();
});
