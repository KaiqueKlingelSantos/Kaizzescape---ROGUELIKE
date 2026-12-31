import { describe, expect, it } from 'vitest';
import { GATHERING } from '../src/data/spellVfx';
import { emitGathering, nextCast } from '../src/render/gathering';
import type { ParticleSystem } from '../src/render/particles';
import { makeWorld } from './helpers';

/** The hero with a loom that has just run out: one cast, rewinding. */
function rewinding(slots: string[]) {
  const w = makeWorld();
  w.run.loom = [...slots, null, null, null, null, null, null].slice(0, w.run.loom.length);
  w.run.recompile();
  w.ps.mana = 999;
  w.castHeld = true;
  w.ps.recharge = w.ps.rechargeTotal = 0.6;
  return w;
}

describe('the next spell gathers in the hand while the Loom rewinds (combat audit CA-3)', () => {
  it('only while the button is held, the Loom rewinds and the spell can be paid', () => {
    const w = rewinding(['sigil.spark_bolt']);
    expect(nextCast(w)).not.toBeNull();
    w.castHeld = false;
    expect(nextCast(w)).toBeNull();
    w.castHeld = true;
    w.ps.recharge = 0;
    expect(nextCast(w)).toBeNull();
    w.ps.recharge = 0.3;
    w.ps.mana = 0;
    expect(nextCast(w)).toBeNull();
  });

  it('is ready exactly as the spell leaves, and carries its element', () => {
    const w = rewinding(['sigil.element.fire', 'sigil.spark_bolt']);
    expect(nextCast(w)!.ready).toBeCloseTo(0, 5);
    expect(nextCast(w)!.element).toBe('fire');
    w.ps.recharge = 0.15;
    expect(nextCast(w)!.ready).toBeCloseTo(0.75, 5);
  });

  it('asks the simulation for nothing: a held button casts on the same ticks with or without it', () => {
    const w = rewinding(['sigil.spark_bolt']);
    const before = JSON.stringify([w.ps.recharge, w.ps.castCooldown, w.ps.mana, w.time]);
    nextCast(w);
    expect(JSON.stringify([w.ps.recharge, w.ps.castCooldown, w.ps.mana, w.time])).toBe(before);
  });

  it('every thread ends in the hand, before the spell leaves, and a whole rewind costs few particles', () => {
    let n = 0;
    const strands: number[] = [];
    const P = {
      density: 0.3,
      emit(x: number, y: number, h: number, vx: number, vy: number, vh: number, _c: number, life: number, _s: number, _e: number, gravity: number, drag: number) {
        n++;
        expect(gravity).toBe(0);
        expect(drag).toBe(0);
        const end = Math.hypot(x + vx * life - 5, y + vy * life - 7, h + vh * life - GATHERING.height);
        expect(end).toBeLessThan(0.06);
        strands.push(life);
      },
    } as unknown as ParticleSystem;
    let owed = 0;
    for (let t = 0; t < 0.6; t += 1 / 60) owed = emitGathering(P, { x: 5, y: 7, element: 'ice', ready: t / 0.6, left: 0.6 - t }, 1 / 60, owed);
    expect(n).toBeGreaterThan(36 + 10);
    expect(n).toBeLessThanOrEqual(60);
    expect(Math.max(...strands)).toBeLessThanOrEqual(GATHERING.life * 1.1);
  });
});
