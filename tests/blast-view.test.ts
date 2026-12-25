import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FEEL } from '../src/data/balance';
import { BLAST, BLAST_VFX, FLINCH } from '../src/data/blastVfx';
import { ELEMENT_IDS, type ElementId } from '../src/data/elements';
import { WEAVES } from '../src/render/blastShapes';
import { BlastView, crownAt, frontAt } from '../src/render/blastView';
import { ParticleSystem } from '../src/render/particles';
import { flashLeft, flinchCurve, flinchStrength } from '../src/render/procAnim';
import { explode } from '../src/sim/deliveries';
import { shelteredReach } from '../src/sim/motion';
import { TEAM_PLAYER } from '../src/sim/types';
import { makePacket } from '../src/combat/damage';
import type { World } from '../src/sim/world';
import { makeWorld, readyEnemy, step } from './helpers';

// The player's explosions (docs/combat-overhaul/COMBAT_ART_DIRECTION.md): looks only, honest about the reach.
const arena = (): World => makeWorld();
const shown = (v: BlastView): THREE.Mesh[] => v.group.children.filter((m) => m.visible) as THREE.Mesh[];

describe('blast shape over time', () => {
  it('the front starts inside, slows down and ends exactly at the radius', () => {
    const at = [0, 0.05, 0.1, 0.2, 0.24, 1].map((t) => frontAt(t, 0.24));
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThanOrEqual(at[i - 1]);
    expect(at[1] - at[0]).toBeGreaterThan(at[3] - at[2]);
    expect(at[4]).toBeCloseTo(1, 6);
    expect(at[5]).toBe(1);
  });

  it('four fifths of the way are behind it in the first half of its run', () => {
    for (const v of Object.values(BLAST_VFX)) expect(frontAt(v!.front / 2, v!.front)).toBeGreaterThan(0.8);
  });

  it('the crown rises at once, sinks and is gone at the end of its life', () => {
    expect(crownAt(0.08, 0.5)).toBeCloseTo(1, 2);
    expect(crownAt(0.4, 0.5)).toBeLessThan(crownAt(0.2, 0.5));
    expect(crownAt(0.5, 0.5)).toBe(0);
  });
});

describe('blast view', () => {
  it('every element has its own material, no two alike', () => {
    const weaves = Object.values(BLAST_VFX).map((v) => v.weave);
    expect(Object.keys(BLAST_VFX).sort()).toEqual(['raw', ...ELEMENT_IDS].sort());
    expect(new Set(weaves).size).toBe(weaves.length);
    expect([...weaves].sort()).toEqual([...WEAVES].sort());
  });

  it('every element bursts, clears the fight within three quarters of a second and ends by itself', () => {
    const w = arena();
    for (const [id, vfx] of Object.entries(BLAST_VFX)) {
      const v = new BlastView(new ParticleSystem(500));
      expect(v.burst(w, w.player.x, w.player.y, 2.2, id === 'raw' ? null : (id as ElementId)), id).toBe(true);
      expect((shown(v)[0].material as THREE.ShaderMaterial).uniforms.uWeave.value, id).toBe(WEAVES.indexOf(vfx.weave));
      for (let t = 0; t < 0.75; t += 1 / 60) v.update(1 / 60);
      expect(shown(v).length, `${id}: only the mark on the floor is left`).toBeLessThanOrEqual(1);
      for (let t = 0; t < 1.2; t += 1 / 60) v.update(1 / 60);
      expect(v.live, id).toBe(0);
    }
  });

  it('small splashes keep the older look', () => {
    const w = arena();
    const v = new BlastView(new ParticleSystem(500));
    expect(v.burst(w, w.player.x, w.player.y, 2.2, null)).toBe(true);
    expect(v.burst(w, w.player.x, w.player.y, 2.2, 'fire')).toBe(true);
    expect(v.burst(w, w.player.x, w.player.y, BLAST.minRadius - 0.1, 'fire')).toBe(false);
    expect(v.live).toBe(2);
  });

  it('every blast ends by itself, and its meshes are used again', () => {
    const w = arena();
    const v = new BlastView(new ParticleSystem(500));
    for (let round = 0; round < 3; round++) {
      v.burst(w, w.player.x, w.player.y, 2.2, 'fire');
      expect(shown(v)).toHaveLength(2);
      for (let t = 0; t < 2; t += 1 / 60) v.update(1 / 60);
      expect(v.live).toBe(0);
      expect(shown(v)).toHaveLength(0);
    }
    expect(v.group.children).toHaveLength(4); // the sign of the next blast, and one blast used three times
  });

  it('never keeps more than the cap alive', () => {
    const w = arena();
    const v = new BlastView(new ParticleSystem(500));
    let drawn = 0;
    for (let i = 0; i < BLAST.cap + 5; i++) if (v.burst(w, w.player.x, w.player.y, 2.2, 'fire')) drawn++;
    expect(drawn).toBe(BLAST.cap);
  });

  it('is told where the walls are: the same reach the telegraphs use', () => {
    const w = arena();
    const v = new BlastView(new ParticleSystem(500));
    const { x, y } = w.player;
    v.burst(w, x, y, 9, 'fire');
    const drawn = (shown(v)[0].material as THREE.ShaderMaterial).uniforms.uReach.value as Float32Array;
    const want = new Float32Array(64);
    shelteredReach(w.map, x, y, 9, want);
    expect([...drawn]).toEqual([...want]);
    expect(Math.min(...want)).toBeLessThan(1);
  });

  it('the sign of the next blast stays well inside its reach and leaves when it is no longer coming', () => {
    const v = new BlastView(new ParticleSystem(10));
    for (let i = 0; i < 30; i++) v.prepare({ x: 5, y: 5, radius: 2, element: 'fire', ready: i / 30 }, 1 / 60);
    expect(shown(v)).toHaveLength(1);
    expect(shown(v)[0].scale.x).toBeLessThanOrEqual(1);
    for (let i = 0; i < 60; i++) v.prepare(null, 1 / 60);
    expect(shown(v)).toHaveLength(0);
  });

  it('"Reduce flashing" takes the brighter first instant away', () => {
    const w = arena();
    const hot = (reduce: boolean): number => {
      const v = new BlastView(new ParticleSystem(10));
      v.reduceFlashing = reduce;
      v.burst(w, w.player.x, w.player.y, 2.2, 'fire');
      return ((shown(v)[0].material as THREE.ShaderMaterial).uniforms.uHot.value as THREE.Color).r;
    };
    expect(hot(true)).toBeLessThan(hot(false));
  });
});

describe('the struck body', () => {
  it('a light one is thrown more than a heavy one, a critical more than a plain blow, a boss barely', () => {
    const light = flinchStrength(0.1, false, 0, false);
    expect(flinchStrength(0.1, false, 0.8, false)).toBeLessThan(light);
    expect(flinchStrength(0.1, true, 0, false)).toBeGreaterThan(light);
    expect(flinchStrength(0.1, false, 1, true)).toBeLessThan(light * 0.15);
    expect(flinchStrength(0, false, 0, false)).toBeGreaterThan(0);
    expect(flinchStrength(9, true, 0, false)).toBeLessThanOrEqual(FLINCH.tilt * FLINCH.crit);
  });

  it('a body that fell stops glowing from its last blow, as a living one does', () => {
    expect(flashLeft(0.1, 0)).toBe(0.1);
    expect(flashLeft(0.1, 0.06)).toBeCloseTo(0.04, 6);
    expect(flashLeft(0.1, 0.2)).toBe(0);
  });

  it('is thrown back in about two frames, held, swings past rest and stops', () => {
    expect(flinchCurve(2 / 60)).toBeGreaterThan(0.95);
    expect(flinchCurve(4 / 60)).toBe(1);
    let least = 1;
    for (let t = 0; t < 0.5; t += 0.01) least = Math.min(least, flinchCurve(t));
    expect(least).toBeLessThan(-0.02);
    expect(least).toBeGreaterThan(-0.4);
    expect(flinchCurve(0.6)).toBe(0);
  });
});

describe('hit stop of a blast', () => {
  const stopOf = (radius: number, foe: boolean): number => {
    const w = arena();
    if (foe) readyEnemy(w, 'enemy.barkhide', 1, 0);
    step(w, 1);
    let asked = 0;
    const ask = w.requestHitStop.bind(w);
    w.requestHitStop = (d: number, force?: boolean): void => { asked = Math.max(asked, d); ask(d, force); };
    explode(w, w.player.x + 1, w.player.y, radius, makePacket({ amount: 1, sourceTeam: TEAM_PLAYER }), 0xffffff);
    return asked;
  };

  it('grows with the blast, stays small, and a miss has none', () => {
    expect(stopOf(2.2, false)).toBe(0);
    expect(stopOf(2.2, true)).toBeCloseTo(2.2 * FEEL.hitStopBlastPerMeter, 6);
    expect(stopOf(9, true)).toBe(FEEL.hitStopBlastMax);
    expect(stopOf(0.9, true)).toBe(0);
  });
});
