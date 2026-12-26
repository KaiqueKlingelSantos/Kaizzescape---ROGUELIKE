import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnemy } from '../src/data/enemies';
import { EntityView } from '../src/render/entities';
import { disposeHeroTemplate, type HeroRig } from '../src/render/heroAssets';
import { ParticleSystem } from '../src/render/particles';
import type { Actor } from '../src/sim/types';
import { makeWorld } from './helpers';
import { fakeHeroTemplate } from './heroFixture';
import { realHeroTemplate } from './heroFile';

/** Your Echo is whoever plays: the same model, clips and walk, in shadow (docs/character-movement/BOSS_PRESENCE.md). */
const dt = 1 / 60;
function setup(template = fakeHeroTemplate(), withFile = true) {
  const world = makeWorld(91), particles = new ParticleSystem(64);
  const view = new EntityView(particles, new THREE.PerspectiveCamera(), 'char.kaizz', 0x7cf3ff, withFile ? template : null);
  const echo = world.spawnEnemy('enemy.echo', world.player.x + 3, world.player.y);
  const ai = echo.ai!;
  ai.state = 'chase';
  view.update(dt, world);
  const run = (seconds: number, each?: (t: number) => void): void => { for (let t = dt; t <= seconds + 1e-6; t += dt) { each?.(t); view.update(dt, world); } };
  return { world, view, echo, ai, run, template, done: () => { view.dispose(); particles.dispose(); } };
}
const warn = (s: ReturnType<typeof setup>, share: number): void => {
  const atk = getEnemy('enemy.echo').attacks[0];
  s.ai.state = 'windup';
  s.ai.attack = atk;
  s.run(atk.telegraph * share, (t) => { s.ai.timer = atk.telegraph - t; });
};

describe('Your Echo', () => {
  it('wears the hero being played, dark, with a bright edge and its core over the head', () => {
    const s = setup(), rig = s.view.rigOf(s.echo.id) as HeroRig, hero = s.view.rigOf(s.world.player.id) as HeroRig;
    expect(rig.skinned.length).toBe(hero.skinned.length);
    expect(s.view.animatorOf(s.echo.id)).not.toBeNull();
    const dark = (rig.skinned[0].material as THREE.MeshStandardMaterial).color, lit = (hero.skinned[0].material as THREE.MeshStandardMaterial).color;
    expect(dark.r + dark.g + dark.b).toBeLessThan((lit.r + lit.g + lit.b) * 0.3);
    expect(rig.outlines.length).toBe(1);
    expect((rig.outlines[0].material as THREE.Material).side).toBe(THREE.BackSide);
    expect((rig.outlines[0] as THREE.SkinnedMesh).skeleton).toBe(rig.skinned[0].skeleton);
    expect(rig.parts.core.position.y).toBeGreaterThan(rig.top);
    let meshes = 0;
    rig.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
    expect(meshes).toBeLessThanOrEqual(6);
    s.done();
  });

  it('keeps the modeled shadow while the hero has no file', () => {
    const s = setup(undefined, false);
    expect(s.view.animatorOf(s.echo.id)).toBeNull();
    expect(s.view.rigOf(s.echo.id)!.parts.core).toBeDefined();
    s.done();
  });

  it('raises its hand and draws back in the warning, and throws when the blow leaves', () => {
    const s = setup(), anim = s.view.animatorOf(s.echo.id)!, body = s.view.rigOf(s.echo.id)!.body;
    s.run(0.5);
    const rest = body.rotation.x;
    warn(s, 0.5);
    expect(anim.weightOf('cast')).toBe(1);
    const half = anim.timeOf('cast');
    warn(s, 1);
    expect(anim.timeOf('cast')).toBeGreaterThanOrEqual(half);
    expect(anim.timeOf('cast')).toBeLessThan(0.1);
    expect(body.rotation.x).toBeLessThan(rest - 0.08);
    s.ai.state = 'active';
    s.run(0.1);
    expect(anim.timeOf('cast')).toBeGreaterThan(0.1);
    expect(body.rotation.x).toBeGreaterThan(rest + 0.05);
    s.ai.state = 'chase';
    s.ai.attack = null;
    s.run(0.6);
    expect(anim.weightOf('cast')).toBe(0);
    s.done();
  });

  it('lowers the hand when the warning is broken', () => {
    const s = setup(), anim = s.view.animatorOf(s.echo.id)!;
    warn(s, 0.6);
    s.ai.state = 'stagger';
    s.run(0.5);
    expect(anim.weightOf('cast')).toBe(0);
    s.done();
  });

  it('dashes and dies as the hero does', () => {
    const s = setup(), anim = s.view.animatorOf(s.echo.id)!;
    s.ai.state = 'dash';
    s.run(0.1);
    expect(anim.base).toBe('dash');
    s.ai.state = 'chase';
    s.run(0.2);
    expect(anim.base).toBe('idle');
    (s.echo as Actor).alive = false;
    s.view.onKill(s.echo.id, 0xffffff, 1, 0, 'bossKill');
    s.run(0.2);
    expect(anim.base).toBe('death');
    s.done();
  });

  it('gives back what is its own, and leaves the edge to the hero file', () => {
    const s = setup(), rig = s.view.rigOf(s.echo.id)!, freed: string[] = [];
    const watch = (name: string, o: { addEventListener(t: 'dispose', f: () => void): void }): void => o.addEventListener('dispose', () => freed.push(name));
    watch('edge', rig.outlines[0].geometry);
    watch('edge light', rig.outlines[0].material as THREE.Material);
    watch('core', (rig.parts.core as THREE.Mesh).geometry);
    s.done();
    expect(freed.sort()).toEqual(['core', 'edge light']);
    disposeHeroTemplate(s.template);
    expect(freed).toContain('edge');
  });

  it('has an edge that follows the real body of each hero, and stands on its feet', async () => {
    for (const hero of ['kaizz', 'brann', 'vessa', 'orin', 'sefa', 'ilune']) {
      const s = setup(await realHeroTemplate(hero)), rig = s.view.rigOf(s.echo.id) as HeroRig, edge = rig.outlines[0] as THREE.SkinnedMesh;
      const body = rig.skinned.find((m) => m.geometry.attributes.position.count === edge.geometry.attributes.position.count)!;
      expect(body, hero).toBeDefined();
      s.run(0.4);
      rig.root.updateMatrixWorld(true);
      const p = new THREE.Vector3(), q = new THREE.Vector3();
      let most = 0, least = 9;
      for (let i = 0; i < edge.geometry.attributes.position.count; i += 13) {
        edge.getVertexPosition(i, p); body.getVertexPosition(i, q);
        const d = p.distanceTo(q);
        most = Math.max(most, d); least = Math.min(least, d);
      }
      expect(most, hero).toBeLessThan(0.05);
      expect(most, hero).toBeGreaterThan(0.01);
      expect(edge.geometry.index?.count, hero).toBe(body.geometry.index?.count);
      s.done();
    }
  });
});
