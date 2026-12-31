import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { echoState } from '../src/sim/bossRules';
import { EchoStage, feetAlong } from '../src/render/bosses/echoStage';
import type { StageTools } from '../src/render/bosses/bossStage';
import { EchoSwing } from '../src/render/echoSwing';
import { throwingShade } from '../src/render/shade';
import { MOVESETS } from '../src/data/movesets';
import { begin, bossArena, only, seconds } from './bossArena';
import { DT, step } from './helpers';

function scene(phase = 2) {
  const s = bossArena('enemy.echo', 4242, phase);
  echoState(s.w, s.boss);
  const stage = new EchoStage({ world: s.w, particles: { burst() {}, emit() {} }, trauma() {}, shade: () => throwingShade(null, 'char.kaizz') } as unknown as StageTools);
  stage.prewarm(true);
  stage.prewarm(false);
  const [prints, door, shades] = stage.group.children as [THREE.InstancedMesh, THREE.Group, THREE.InstancedMesh];
  return { ...s, stage, prints, door, shades, run: (n: number) => { for (let i = 0; i < n; i++) { step(s.w, 1); stage.update(DT, s.w); } } };
}
const m = new THREE.Matrix4(), at = new THREE.Vector3();

describe('Your Echo: what is seen of it', () => {
  it('its two shaders outlive the floor: three.js would give them a new program, kept for good, on every visit (KZS-105)', () => {
    const drawn = (s: ReturnType<typeof scene>): THREE.Material[] => {
      const all: THREE.Material[] = [];
      s.stage.group.traverse((o) => { const mat = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined; if (mat?.isShaderMaterial && !(mat as THREE.Material as THREE.RawShaderMaterial).isRawShaderMaterial) all.push(mat); });
      return all;
    };
    const first = scene(), mats = drawn(first);
    expect(mats).toHaveLength(2);
    let gone = 0;
    for (const mat of mats) mat.addEventListener('dispose', () => { gone++; });
    first.stage.dispose();
    expect(gone).toBe(0);
    expect(drawn(scene())).toEqual(mats);
  });

  it('feet fall either side of the way, left and right in turn, one a stride', () => {
    const feet = feetAlong([0, 0, 5, 0, 5, 4]);
    expect(feet.length).toBe(Math.floor((9 - 0.31) / 0.62) + 1);
    const first = feet.filter((f) => f.d < 4.8);
    first.forEach((f, i) => { expect(Math.sign(f.y)).toBe(i % 2 ? -1 : 1); expect(Math.abs(f.y)).toBeLessThan(0.3); });
    for (const f of feet.filter((x) => x.d > 5.2)) expect(Math.abs(f.x - 5)).toBeLessThan(0.3);
  });

  it('the prints light up one after another, are all lit before it runs, and go once it has', () => {
    const { w, boss, room, prints, run } = scene();
    for (let i = 0; i < 90; i++) { w.player.x = room.cx + 5; w.player.y = room.cy - 4 + i * 0.09; run(1); }
    begin(w, boss, 'atk.echo_steps');
    run(20);
    const some = prints.count;
    expect(some).toBeGreaterThan(1);
    while (boss.ai!.state === 'windup') run(1);
    expect(prints.count).toBeGreaterThan(some);
    run(seconds(2.5));
    expect(prints.count).toBe(0);
  });

  it('a shade stands where the simulation has it, looking where it will throw, and is gone after', () => {
    const { w, boss, room, shades, run } = scene();
    for (const [x, y] of [[5, -4], [5, 2]]) { w.player.x = room.cx + x; w.player.y = room.cy + y; w.ps.actSerial++; run(20); }
    w.player.x = room.cx - 5;
    w.player.y = room.cy;
    begin(w, boss, 'atk.echo_hands');
    // The events came while the stage only listened.
    run(1);
    const hands = boss.rule!.echo!.hands;
    expect(shades.count).toBe(2);
    hands.forEach((h, i) => { shades.getMatrixAt(i, m); at.setFromMatrixPosition(m); expect([at.x, at.z]).toEqual([Math.fround(h.x), Math.fround(h.y)]); });
    // Models look along +z: turned, that is the way it throws.
    shades.getMatrixAt(0, m);
    at.set(0, 0, 1).transformDirection(m);
    expect(Math.atan2(at.z, at.x)).toBeCloseTo(hands[0].angle, 3);
    run(seconds(3));
    expect(shades.count).toBe(0);
  });

  it('running, it leaves itself behind for a moment, and nothing while it stands', () => {
    const { w, boss, room, shades, run } = scene();
    // Nothing of its own while we watch.
    echoState(w, boss).dashReadyAt = Infinity;
    only(boss, '');
    run(20);
    expect(shades.count).toBe(0);
    for (let i = 0; i < 90; i++) { w.player.x = room.cx + 5; w.player.y = room.cy - 4 + i * 0.09; run(1); }
    begin(w, boss, 'atk.echo_steps');
    while ((boss.rule!.echo!.steps?.run ?? -1) <= 2) run(1);
    expect(shades.count).toBeGreaterThan(1);
    while (boss.ai!.state === 'active') run(1);
    run(seconds(0.5));
    expect(shades.count).toBe(0);
  });

  it('when it falls a door opens on the far side from the player, and shuts', () => {
    const { w, boss, door, prints, run } = scene();
    run(1);
    w.killActor(boss);
    run(seconds(1.5));
    expect(door.visible).toBe(true);
    expect(Math.hypot(door.position.x - w.player.x, door.position.z - w.player.y)).toBeGreaterThan(Math.hypot(boss.x - w.player.x, boss.y - w.player.y));
    expect(prints.count).toBeGreaterThan(0);
    run(seconds(2.5));
    expect(door.visible).toBe(false);
    expect(prints.count).toBe(0);
  });

  it('its arms are told the blow of the weapon the player carries, as it is being done', () => {
    const { w, boss, room } = scene(1), swing = new EchoSwing();
    w.run.moves = MOVESETS.staff;
    w.player.x = room.cx + 2;
    expect(swing.read(w, boss)).toBeNull();
    begin(w, boss, 'atk.echo_weapon');
    expect(swing.read(w, boss)).toMatchObject({ phase: 'wind', part: 0, step: 2, heavy: false });
    while (boss.ai!.state === 'windup') step(w, 1);
    expect(swing.read(w, boss)).toMatchObject({ phase: 'active' });
    while (boss.ai!.state === 'active') step(w, 1);
    expect(swing.read(w, boss)).toMatchObject({ phase: 'recover' });
  });
});
