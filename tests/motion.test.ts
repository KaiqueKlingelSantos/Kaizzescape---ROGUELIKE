import { describe, expect, it } from 'vitest';
import { Tile } from '../src/world/tilemap';
import { DT, makeWorld, step } from './helpers';

/** A hero on bare ground in the first room, with stones where told (tiles from the hero's own). */
function ground(stones: Array<[number, number]>, dx = 0, dy = 0) {
  const w = makeWorld(3), p = w.player, x = Math.floor(p.x), y = Math.floor(p.y);
  w.props.length = 0;
  w.interactables.length = 0;
  for (let ty = y - 9; ty <= y + 9; ty++) for (let tx = x - 9; tx <= x + 9; tx++) w.map.set(tx, ty, Tile.Floor);
  for (const [sx, sy] of stones) w.map.set(x + sx, y + sy, Tile.Obstacle);
  p.x = x + 0.5 + dx;
  p.y = y + 0.5 + dy;
  return { w, p, x, y, clear: () => w.map.circleFree(p.x, p.y, p.radius - 1e-6, w.map.walkablePredicate) };
}

describe('the hero against a corner', () => {
  it('goes round it when the way is only grazed, and never into it nor faster than walking', () => {
    for (const graze of [0.32, 0.2, 0.1]) {
      // Walking east; a stone ahead whose lower edge is `graze` above the hero's middle.
      const { w, p, clear } = ground([[3, -1]], 0, -0.5 + graze), from = p.x, top = w.stats.moveSpeed * DT + 1e-6;
      for (let t = 0; t < 70; t++) {
        const [x0, y0] = [p.x, p.y];
        step(w, 1, { moveX: 1 });
        expect(Math.hypot(p.x - x0, p.y - y0)).toBeLessThanOrEqual(top);
        expect(clear()).toBe(true);
      }
      expect(p.x - from, `grazed by ${graze}`).toBeGreaterThan(5);
    }
  });

  it('is stopped by a wall as before, and walks along it at the same pace as before', () => {
    const wall = Array.from({ length: 13 }, (_, i) => [2, i - 6] as [number, number]);
    const ahead = ground(wall), y0 = ahead.p.y;
    step(ahead.w, 60, { moveX: 1 });
    expect(ahead.p.x).toBeLessThan(ahead.x + 2 - ahead.p.radius + 0.001);
    expect(ahead.p.y).toBe(y0);
    const along = ground(wall);
    step(along.w, 30, { moveX: Math.SQRT1_2, moveY: Math.SQRT1_2 });
    const y1 = along.p.y;
    step(along.w, 10, { moveX: Math.SQRT1_2, moveY: Math.SQRT1_2 });
    expect(along.p.y - y1).toBeCloseTo(along.w.stats.moveSpeed * Math.SQRT1_2 * 10 * DT, 3);
  });
});
