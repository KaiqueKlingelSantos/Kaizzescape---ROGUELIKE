import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ACTOR_LOOK } from '../src/data/artDirection';
import { EntityView } from '../src/render/entities';
import type { HeroRig } from '../src/render/heroAssets';
import { ParticleSystem } from '../src/render/particles';
import { makeWorld } from './helpers';
import { fakeHeroTemplate } from './heroFixture';

/**
 * The authored hero in a run (CHARACTER_ASSET_PIPELINE.md §10, CHARACTER_ANIMATION_GUIDELINES.md §4–§5): the player
 * is a skinned LOD1 instance driven by the animator from the game's events and state, and the scene around it
 * adapts to its height. Without a file, the procedural hero is unchanged.
 */

const dt = 1 / 60;
const lightOf = (view: EntityView) => {
  let light: THREE.PointLight | null = null;
  view.group.traverse((o) => { if ((o as THREE.PointLight).isPointLight) light = o as THREE.PointLight; });
  return light! as THREE.PointLight;
};

function setup(withFile: boolean) {
  const world = makeWorld(91);
  const particles = new ParticleSystem(64);
  const view = new EntityView(particles, new THREE.PerspectiveCamera(), 'char.kaizz', 0x7cf3ff, withFile ? fakeHeroTemplate() : null);
  view.update(dt, world);
  return { world, view, particles, done: () => { view.dispose(); particles.dispose(); } };
}

describe('EntityView with an authored hero', () => {
  it('makes the player a skinned LOD1 instance with an animator (no face on LOD1)', () => {
    const { world, view, done } = setup(true);
    const rig = view.rigOf(world.player.id) as HeroRig;
    expect(rig.skinned.length).toBe(3);
    expect(rig.face).toBeNull();
    expect(view.animatorOf(world.player.id)?.base).toBe('idle');
    done();
    const plain = setup(false);
    expect(plain.view.animatorOf(plain.world.player.id)).toBeNull();
    plain.done();
  });

  it('names the model the player wears, and none before the view has drawn the player', () => {
    // A new floor's view creates the player on its first update: until then it shows no model at all, and the
    // debug state (`__kzs.state().heroModel`) must not report the procedural fallback (KZS-050).
    for (const withFile of [true, false]) {
      const world = makeWorld(91);
      const particles = new ParticleSystem(64);
      const view = new EntityView(particles, new THREE.PerspectiveCamera(), 'char.kaizz', 0x7cf3ff, withFile ? fakeHeroTemplate() : null);
      expect(view.modelOf(world.player.id)).toBeNull();
      view.update(dt, world);
      expect(view.modelOf(world.player.id)).toBe(withFile ? 'authored' : 'procedural');
      view.dispose();
      particles.dispose();
    }
  });

  it('starts the cast and strike overlays on the event frame, and the hit overlay when the player is hit', () => {
    const { world, view, done } = setup(true);
    const anim = view.animatorOf(world.player.id)!;
    view.onCast();
    view.onStrike();
    view.update(dt, world);
    expect(anim.weightOf('cast')).toBe(1);
    expect(anim.weightOf('strike')).toBe(1);
    expect(anim.weightOf('hit')).toBe(0);
    world.player.flash = ACTOR_LOOK.hitFlash.duration;
    view.update(dt, world);
    expect(anim.weightOf('hit')).toBe(1);
    done();
  });

  it('plays the dash while the sim dashes and the death once the player falls', () => {
    const { world, view, done } = setup(true);
    const anim = view.animatorOf(world.player.id)!;
    world.ps.dashTime = 0.2;
    view.update(dt, world);
    expect(anim.base).toBe('dash');
    world.ps.dashTime = 0;
    world.player.alive = false;
    view.update(dt, world);
    expect(anim.base).toBe('death');
    // The player keeps its body on the floor (no enemy-style dissolve).
    expect(view.rigOf(world.player.id)).toBeDefined();
    done();
  });

  it('keeps the player light above the authored head, with the same light pool on the floor', () => {
    const L = ACTOR_LOOK.playerLight;
    const plain = setup(false);
    expect(lightOf(plain.view).position.y).toBe(L.height);
    expect(lightOf(plain.view).intensity).toBe(L.intensity);
    plain.done();
    const { view, done } = setup(true);
    const light = lightOf(view);
    const head = fakeHeroTemplate().entry.top * ACTOR_LOOK.playerScale;
    expect(light.position.y).toBeGreaterThanOrEqual(head + L.headClearance - 1e-9);
    // Under the light, irradiance goes as intensity / height²: the floor pool stays as bright as before.
    expect(light.intensity / light.position.y ** 2).toBeCloseTo(L.intensity / L.height ** 2, 9);
    done();
  });

  it('prewarms the skinned program with the authored player', () => {
    const { view, done } = setup(true);
    const samples = view.shaderSamples();
    let skinned = 0;
    samples[0].root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned++; });
    expect(skinned).toBe(3);
    EntityView.disposeSamples(samples);
    done();
  });
});
