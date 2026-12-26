import { describe, expect, it } from 'vitest';
import { StepBlend } from '../src/render/stepBlend';
import type { World } from '../src/sim/world';

/** What a frame draws between two steps of the simulation (docs/character-movement/POLISH.md §1). */
const DT = 1 / 60;
interface Thing { id: number; x?: number; y?: number; active?: boolean; angle?: number; radius?: number }
const world = (o: Partial<Record<'actors' | 'projectiles' | 'summons' | 'pickups' | 'areas' | 'orbitals' | 'waves', Thing[]>>): World =>
  ({ actors: [], projectiles: [], summons: [], pickups: [], areas: [], orbitals: [], waves: [], ...o }) as unknown as World;

describe('StepBlend', () => {
  it('draws even steps on a screen faster than the simulation', () => {
    for (const hz of [75, 90, 144, 240]) {
      const a = { id: 1, x: 0, y: 0 }, w = world({ actors: [a] }), blend = new StepBlend();
      const seen: number[] = [];
      let acc = 0;
      for (let f = 0; f < hz; f++) {
        for (acc += 1 / hz; acc >= DT; acc -= DT) { blend.remember(w); a.x += 6.4 * DT; }
        blend.apply(acc / DT);
        seen.push(a.x);
        blend.restore();
      }
      const steps = seen.slice(5).map((x, i) => x - seen[i + 4]), mean = 6.4 / hz;
      for (const s of steps) expect(Math.abs(s - mean) / mean, `${hz} Hz`).toBeLessThan(0.1);
    }
  });

  it('gives the simulation back exactly what it had', () => {
    const a = { id: 1, x: 0.1 + 0.2, y: 1 / 3 }, o = { id: 2, angle: 0.7 }, r = { id: 3, x: 0, y: 0, radius: 1.1 };
    const w = world({ actors: [a], orbitals: [o], waves: [r] }), blend = new StepBlend();
    blend.remember(w);
    a.x += 0.1; a.y -= 0.07; o.angle += 0.05; r.radius += 0.2;
    const was = [a.x, a.y, o.angle, r.radius];
    blend.apply(0.37);
    expect([a.x, a.y, o.angle, r.radius]).not.toEqual(was);
    blend.restore();
    expect([a.x, a.y, o.angle, r.radius]).toEqual(was);
    expect(Object.keys(o)).toEqual(['id', 'angle']);
  });

  it('shows a teleport where it ends', () => {
    const a = { id: 1, x: 0, y: 0 }, w = world({ actors: [a] }), blend = new StepBlend();
    blend.remember(w);
    a.x = 4;
    blend.apply(0.2);
    expect(a.x).toBe(4);
    blend.restore();
  });

  it('never draws a newborn shot from the place its pooled slot had before', () => {
    const p = { id: 7, x: 1, y: 0, active: false }, w = world({ projectiles: [p] }), blend = new StepBlend();
    blend.remember(w);
    p.active = true; p.id = 8; p.x = 1.4;
    blend.apply(0.1);
    expect(p.x).toBe(1.4);
    blend.restore();
    // Reborn in the very step it died in.
    blend.remember(w);
    p.id = 9; p.x = 0.6;
    blend.apply(0.1);
    expect(p.x).toBe(0.6);
    blend.restore();
  });

  it('forgets on a pause: the world is drawn as it is', () => {
    const a = { id: 1, x: 0, y: 0 }, w = world({ actors: [a] }), blend = new StepBlend();
    blend.remember(w);
    a.x = 0.1;
    blend.clear();
    blend.apply(0);
    expect(a.x).toBe(0.1);
    blend.restore();
  });
});
