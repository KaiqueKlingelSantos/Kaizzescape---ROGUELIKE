import { expect, it } from 'vitest';
import { openRift } from '../src/sim/arena';
import { passageDepth, UnravelerStage } from '../src/render/bosses/unravelerStage';
import type { StageTools } from '../src/render/bosses/bossStage';
import { begin, bossArena, seconds } from './bossArena';
import { DT, step } from './helpers';

it('the body is under the floor when it changes place, and wholly out well before the blow', () => {
  const { w, boss } = bossArena('enemy.unraveler', 4242, 2), p = w.player;
  openRift(w, [Math.floor(p.y - 3) * w.map.width + Math.floor(p.x)], 30);
  const stage = new UnravelerStage({ world: w, particles: { burst() {}, emit() {} }, trauma() {} } as unknown as StageTools);
  begin(w, boss, 'atk.passage');
  expect(passageDepth(boss)).toBeLessThan(0.1);
  let x = boss.x, before = 0, moved = false;
  for (let i = 0; i < seconds(3) && boss.ai!.state === 'windup'; i++) {
    stage.update(DT, w);
    const deep = passageDepth(boss);
    if (Math.abs(boss.x - x) > 1) { moved = true; expect(before).toBeGreaterThan(4); expect(deep).toBeGreaterThan(4); }
    if (moved && boss.ai!.timer < 0.45) expect(deep).toBe(0);
    x = boss.x;
    before = deep;
    step(w, 1);
  }
  expect(moved).toBe(true);
  expect(passageDepth(boss)).toBe(0);
  stage.dispose();
});
