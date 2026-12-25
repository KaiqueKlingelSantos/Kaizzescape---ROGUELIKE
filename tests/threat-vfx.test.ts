import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../src/data/enemies';
import { ENEMY_MATTER, MATTERS, SHOT_OF, THREAT_VFX, shotOf } from '../src/data/threatVfx';
import { THREAT_SOUNDS } from '../src/audio/threatSounds';
import { ThreatView, STROKE, sweepAt } from '../src/render/threatView';
import { ParticleSystem } from '../src/render/particles';
import { threatShotGeometry } from '../src/render/threatShots';
import type { Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { makeWorld, readyEnemy, step } from './helpers';

/** docs/combat-overhaul/COMBAT_ART_DIRECTION.md, "O golpe inimigo é matéria". */
describe('what enemies strike with', () => {
  it('every enemy has a matter, every matter a look and three sounds, and none is left without an owner', () => {
    for (const e of ENEMIES) expect(MATTERS, e.id).toContain(ENEMY_MATTER[e.id]);
    expect(new Set(ENEMIES.map((e) => ENEMY_MATTER[e.id])).size).toBe(MATTERS.length);
    for (const m of MATTERS) {
      expect(THREAT_VFX[m].burst.weave).toBe(m);
      expect(Object.keys(THREAT_SOUNDS[m]).sort()).toEqual(['burst', 'loose', 'swing']);
    }
  });

  it('everyone who shoots has a silhouette of its own, never smaller than what hits', () => {
    for (const e of ENEMIES) if (e.attacks.some((a) => a.projectile)) expect(SHOT_OF[e.id], e.id).toBeDefined();
    for (const shot of new Set(Object.values(SHOT_OF))) {
      const g = threatShotGeometry(shot);
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      expect(max.x - min.x, shot).toBeGreaterThanOrEqual(1.7);
      expect(max.z - min.z, shot).toBeGreaterThanOrEqual(0.7);
    }
    expect(shotOf('enemy.nobody')).toBe('orb');
  });

  it('a stroke is over before the next warning can matter', () => {
    expect(STROKE.life).toBeLessThanOrEqual(0.35);
    expect(sweepAt(0)).toBeGreaterThan(0.2);
    expect(sweepAt(STROKE.sweep)).toBe(1);
    for (const m of MATTERS) expect(THREAT_VFX[m].burst.crown, m).toBeLessThanOrEqual(0.5);
  });
});

const arena = (): World => makeWorld();
/** Runs until the foe's attack lands (its own AI, its own warning). */
function untilStrike(w: World, foe: Actor): void {
  let struck = false;
  w.events.on('enemyStrike', (e) => { if (e.actorId === foe.id) struck = true; });
  for (let i = 0; i < 600 && !struck; i++) step(w, 1);
  expect(struck, foe.def!.id).toBe(true);
}

describe('the simulation says what struck', () => {
  it('a swipe and a slam name their attacker, reach and arc in the tick they land', () => {
    const w = arena();
    const seen: Array<Record<string, unknown>> = [];
    w.events.on('enemyStrike', (e) => seen.push({ ...e }));
    const foe = readyEnemy(w, 'enemy.thornling', 1.2);
    untilStrike(w, foe);
    expect(seen).toHaveLength(1);
    const atk = foe.def!.attacks[0];
    expect(seen[0]).toMatchObject({ actorId: foe.id, by: 'enemy.thornling', kind: 'swipe', radius: atk.radius, arcDeg: atk.arcDeg });
  });

  it('a lunge says how far it goes: the way its warning drew', () => {
    for (const id of ['enemy.duskstalker', 'enemy.blood_hound', 'enemy.gloomwing']) {
      const w = arena();
      const seen: Array<{ length: number }> = [];
      w.events.on('enemyStrike', (e) => seen.push({ ...e }));
      const foe = readyEnemy(w, id, 3);
      untilStrike(w, foe);
      expect(seen[0].length, id).toBeCloseTo(foe.def!.attacks[0].radius, 1);
    }
  });

  it('a charge says how long it really runs, not how long it may', () => {
    const w = arena();
    const seen: Array<{ length: number; duration: number }> = [];
    w.events.on('enemyStrike', (e) => seen.push({ ...e }));
    const foe = readyEnemy(w, 'enemy.executioner', 5);
    untilStrike(w, foe);
    expect(seen[0].duration).toBeCloseTo(foe.ai!.timer, 1);
    expect(seen[0].duration).toBeLessThan(foe.def!.attacks[0].active);
  });

  it('shots and blasts carry who made them', () => {
    const w = arena();
    const blasts: string[] = [];
    w.events.on('explosion', (e) => { if (e.enemy) blasts.push(e.by ?? ''); });
    untilStrike(w, readyEnemy(w, 'enemy.sporecaster', 5));
    expect(w.projectiles.filter((p) => p.active).map((p) => p.by)).toEqual(['enemy.sporecaster', 'enemy.sporecaster', 'enemy.sporecaster']);
    untilStrike(w, readyEnemy(w, 'enemy.barkhide', 1.5));
    expect(blasts).toContain('enemy.barkhide');
  });
});

describe('ThreatView', () => {
  const view = () => new ThreatView(new ParticleSystem(500));

  it('draws a sweeping beam as wide as it hits, near and far', () => {
    const w = arena();
    const seen: Array<{ spread?: number }> = [];
    w.events.on('enemyBeam', (e) => seen.push({ ...e }));
    const foe = readyEnemy(w, 'enemy.lamplighter', 4);
    untilStrike(w, foe);
    step(w, 4);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[0].spread).toBe(0.12);
    const v = view();
    v.beam({ x0: 0, y0: 0, x1: 8, y1: 0, color: 0, width: 0.32, by: 'enemy.lamplighter', spread: 0.12 }, 0);
    const mesh = v.group.children.find((c) => c.visible && 'material' in c) as unknown as { material: { uniforms: Record<string, { value: number }> } };
    const half = (d: number) => Math.max(mesh.material.uniforms.uWide.value, mesh.material.uniforms.uFan.value * d) * STROKE.beamFill / 2;
    for (const d of [1, 3, 5, 8]) expect(half(d), `${d} m`).toBeGreaterThanOrEqual(d * Math.tan(0.12) - 1e-6);
    v.dispose();
  });

  it('draws a swipe as wide and as long as the hit, and lets it go', () => {
    const w = arena();
    const v = view();
    v.slash(w, w.player.x, w.player.y, 0.4, 1.9, 110, 'root');
    expect(v.live).toBe(1);
    const mesh = v.group.children.find((c) => c.visible && 'material' in c) as unknown as { material: { uniforms: Record<string, { value: number }> } };
    expect(mesh.material.uniforms.uLength.value).toBe(1.9);
    expect(mesh.material.uniforms.uArc.value).toBeCloseTo((55 * Math.PI) / 180);
    for (let t = 0; t < STROKE.life + 0.05; t += 1 / 60) v.update(1 / 60);
    expect(v.live).toBe(0);
  });

  it('never drops a blow: when all its meshes are busy, the oldest gives way', () => {
    const w = arena();
    const v = view();
    for (let i = 0; i < 60; i++) v.slash(w, w.player.x, w.player.y, i, 2, 90, 'blood');
    expect(v.live).toBe(STROKE.cap);
  });
});
