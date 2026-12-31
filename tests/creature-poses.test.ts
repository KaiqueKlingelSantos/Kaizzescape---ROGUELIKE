import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CREATURE_GAITS } from '../src/data/creatureGait';
import { CREATURE_POSES } from '../src/data/creaturePoses';
import { gaitOf, type BossPose } from '../src/data/bossPresence';
import { ENEMIES, type AttackDef, type EnemyDef } from '../src/data/enemies';
import { CREATURE_VOICES } from '../src/audio/creatureVoices';
import type { Voices } from '../src/audio/blastSounds';
import { CreatureMotion, type MotionInput } from '../src/render/creatureMotion';
import { buildEnemy } from '../src/render/models';

/** Every common enemy has a body and a voice behind its blows (docs/enemy-boss-overhaul/INIMIGOS_COMUNS.md §2). */
const COMMON = ENEMIES.filter((e) => e.archetype !== 'boss');
const flat = (p: BossPose): number[] => [p.lean ?? 0, p.side ?? 0, p.twist ?? 0, p.y ?? 0, ...(p.L ?? [0, 0, 0]), ...(p.R ?? [0, 0, 0])];
const far = (a: ArrayLike<number>, b: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };

function make(def: EnemyDef) {
  const rig = buildEnemy(def.shape, def.color, def.accent);
  const motion = new CreatureMotion(gaitOf(def)!, rig, def.speed, 3, null, CREATURE_POSES[def.shape]);
  const i: MotionInput = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, scale: 1, frozen: false, leap: false, act: { state: 'chase', kind: null, wind: 0, back: 0, phase: 1 } };
  const go = (seconds: number, fps = 60, each?: (t: number) => void): void => { for (let k = 1; k <= Math.round(seconds * fps); k++) { each?.(k / fps); motion.update(1 / fps, i); } };
  return { rig, motion, act: i.act!, go };
}
function wind(b: ReturnType<typeof make>, a: AttackDef, fps = 60): void {
  b.act.state = 'windup'; b.act.kind = a.kind;
  b.go(a.telegraph, fps, (t) => { b.act.wind = Math.min(1, t / a.telegraph); });
}

describe('the body of a common enemy', () => {
  it('has a pose of its own for each blow, like nobody else\'s', () => {
    expect(Object.keys(CREATURE_POSES).sort()).toEqual(Object.keys(CREATURE_GAITS).sort());
    const all = new Set<string>();
    let blows = 0;
    for (const def of COMMON) {
      const p = CREATURE_POSES[def.shape]!, kinds = [...new Set(def.attacks.map((a) => a.kind))];
      expect(Object.keys(p.acts).sort(), def.id).toEqual(kinds.sort());
      for (const k of kinds) {
        const [w, h] = p.acts[k]!;
        expect(far(flat(w), flat(h)), `${def.id} ${k}`).toBeGreaterThan(0.3);
        all.add(JSON.stringify([flat(w), flat(h)]));
        blows++;
      }
    }
    expect(all.size).toBe(blows);
  });

  it('is drawn back when the warning ends and has struck a tenth of a second later, at 30 and 60 fps', () => {
    for (const def of COMMON) for (const a of def.attacks) for (const fps of [30, 60]) {
      const b = make(def), p = CREATURE_POSES[def.shape]!, [w, h] = p.acts[a.kind]!, s = flat(p.stance[0]), name = `${a.id} at ${fps}`;
      const back = flat(w).map((v, i) => v + s[i]), blow = flat(h).map((v, i) => v + s[i]);
      b.go(1, fps);
      wind(b, a, fps);
      expect(far(b.motion.poser!.at, back) / far(back, s), name).toBeLessThan(0.2);
      b.act.state = 'active';
      b.go(0.1, fps);
      expect(far(b.motion.poser!.at, blow) / far(back, blow), name).toBeLessThan(0.3);
      b.act.state = 'chase'; b.act.kind = null;
      b.go(0.9, fps);
      expect(far(b.motion.poser!.at, s), name).toBeLessThan(0.06);
    }
  });

  it('does not push its body under the floor', () => {
    const p = new THREE.Vector3();
    const low = (b: ReturnType<typeof make>, y: number): number => {
      b.rig.body.position.y = y + b.motion.y;
      b.rig.body.rotation.set(b.motion.pitch, b.motion.yaw, b.motion.roll);
      b.motion.pose();
      b.rig.root.updateMatrixWorld(true);
      let min = Infinity;
      b.rig.body.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || b.rig.outlines.includes(m)) return;
        for (let k = 0; k < m.geometry.attributes.position.count; k += 2) min = Math.min(min, m.getVertexPosition(k, p).applyMatrix4(m.matrixWorld).y);
      });
      return min;
    };
    const deep: string[] = [];
    const check = (name: string, at: number, rest: number): void => { if (at < Math.min(rest, 0) - 0.16) deep.push(`${name} ${at.toFixed(2)} (${rest.toFixed(2)})`); };
    for (const def of COMMON) for (const a of def.attacks) {
      const b = make(def), y = b.rig.body.position.y;
      b.go(1);
      const rest = low(b, y);
      wind(b, a);
      check(`${a.id} drawn`, low(b, y), rest);
      b.act.state = 'active';
      b.go(0.1);
      check(`${a.id} struck`, low(b, y), rest);
    }
    expect(deep).toEqual([]);
  });
});

describe('the voice of a common enemy', () => {
  const heard = (play: (v: Voices) => void): Array<[number, number, number, number]> => {
    const out: Array<[number, number, number, number]> = [];
    play({ tone: (f, d, o = {}) => out.push([f, o.delay ?? 0, d, o.gain ?? 0.1]), hiss: (d, o = {}) => out.push([-(o.freq ?? 0), o.delay ?? 0, d, o.gain ?? 0.1]) });
    return out;
  };

  it('warns of each blow in its own way, never over the danger beep, and nothing new begins after it lands', () => {
    const said = new Set<string>();
    let blows = 0;
    for (const def of COMMON) for (const a of def.attacks) {
      const warn = CREATURE_VOICES[def.id]?.warn[a.kind];
      expect(warn, a.id).toBeDefined();
      const sounds = heard((v) => warn!(v, a.telegraph));
      expect(sounds.length, a.id).toBeGreaterThan(0);
      for (const [, from, , gain] of sounds) { expect(from, a.id).toBeLessThan(a.telegraph); expect(gain, a.id).toBeLessThanOrEqual(0.2); }
      said.add(JSON.stringify(sounds));
      blows++;
    }
    expect(said.size).toBe(blows);
  });

  it('has a cry when it is hurt and another when it falls', () => {
    const hurt = new Set<string>(), fall = new Set<string>();
    for (const def of COMMON) {
      const v = CREATURE_VOICES[def.id];
      const h = heard((x) => v.hurt(x)), f = heard((x) => v.fall(x));
      expect(h.length, def.id).toBeGreaterThan(0);
      expect(f.length, def.id).toBeGreaterThan(1);
      for (const [, from, d, gain] of h) { expect(from + d, def.id).toBeLessThanOrEqual(0.4); expect(gain, def.id).toBeLessThanOrEqual(0.12); }
      hurt.add(JSON.stringify(h)); fall.add(JSON.stringify(f));
    }
    expect(hurt.size).toBe(COMMON.length);
    expect(fall.size).toBe(COMMON.length);
  });
});
