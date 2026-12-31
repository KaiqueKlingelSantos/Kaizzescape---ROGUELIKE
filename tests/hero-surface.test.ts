import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ACTOR_LOOK } from '../src/data/artDirection';
import { HERO_ASSETS } from '../src/data/heroAssets';
import { disposeHeroTemplate, heroRim, instantiateHero, type HeroTemplate } from '../src/render/heroAssets';

/** What a sculpted hero's surface becomes in the game (docs/hero-overhaul/DIRECAO_ARTISTICA.md §3). */
const entry = HERO_ASSETS.entries.find((e) => e.hero === 'kaizz')!;
const tex = () => new THREE.Texture();
function template(sculpted: boolean): HeroTemplate {
  const scene = new THREE.Group();
  const bone = new THREE.Bone();
  const m = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ name: 'kaizz_body' }));
  m.name = 'kaizz_lod1';
  m.add(bone);
  m.bind(new THREE.Skeleton([bone]));
  scene.add(m);
  return { entry, scene, clips: [], palette: tex(), ...(sculpted ? { relief: tex(), matter: tex() } : {}) };
}

describe('a sculpted hero in the game', () => {
  it('wears its color, relief and matter pictures, shared with the file, never copied', () => {
    const t = template(true);
    const [a] = instantiateHero(t, 1, 0x7cf3ff).materials as THREE.MeshStandardMaterial[];
    const [b] = instantiateHero(t, 1, 0x7cf3ff).materials as THREE.MeshStandardMaterial[];
    expect(a).not.toBe(b);
    for (const m of [a, b]) {
      expect(m.map).toBe(t.palette);
      expect(m.normalMap).toBe(t.relief);
      expect(m.roughnessMap).toBe(t.matter);
      expect(m.metalnessMap).toBe(t.matter);
      expect(m.aoMap).toBe(t.matter);
      expect(m.roughness).toBe(1);
      expect(m.metalness).toBe(HERO_ASSETS.sculpted.metalness);
    }
  });

  it('a flat hero keeps its palette and one roughness', () => {
    const [m] = instantiateHero(template(false), 1, 0x7cf3ff).materials as THREE.MeshStandardMaterial[];
    expect(m.normalMap).toBeNull();
    expect(m.roughness).toBe(HERO_ASSETS.bodyRoughness);
  });

  it('takes less of the drawn edge light, which would wash its materials out', () => {
    const full = ACTOR_LOOK.rim.playerStrength;
    expect(heroRim(instantiateHero(template(false), 1, 0x7cf3ff))).toBe(full);
    const lit = (lod: 0 | 1) => { const t = template(true); t.scene.children[0].name = `kaizz_lod${lod}`; return heroRim(instantiateHero(t, lod, 0x7cf3ff)); };
    expect(lit(0)).toBeCloseTo(full * HERO_ASSETS.sculpted.rim.close);
    expect(lit(1)).toBeCloseTo(full * HERO_ASSETS.sculpted.rim.play);
    // In play it has a dark floor to stand out from; in a portrait it would only whiten the fingers.
    expect(lit(1)).toBeGreaterThan(lit(0));
    expect(lit(1)).toBeLessThan(full);
  });

  it('a hero whose colors are the colors of the floors takes more of it in play, never in a portrait', () => {
    const plain = HERO_ASSETS.entries.find((e) => e.hero === 'kaizz')!, brown = HERO_ASSETS.entries.find((e) => e.hero === 'brann')!;
    const rim = (e: typeof plain, lod: 0 | 1) => { const t = template(true); t.entry = e; const m = t.scene.children[0] as THREE.SkinnedMesh; m.name = `${e.hero}_lod${lod}`; (m.material as THREE.Material).name = `${e.hero}_body`; return heroRim(instantiateHero(t, lod, 0x7cf3ff)); };
    expect(rim(brown, 1)).toBeGreaterThan(rim(plain, 1));
    expect(rim(brown, 1)).toBeLessThan(ACTOR_LOOK.rim.playerStrength);
    expect(rim(brown, 0)).toBe(rim(plain, 0));
  });

  it('frees every picture with the file', () => {
    const t = template(true);
    const freed: string[] = [];
    for (const k of ['palette', 'relief', 'matter'] as const) t[k]!.addEventListener('dispose', () => freed.push(k));
    disposeHeroTemplate(t);
    expect(freed.sort()).toEqual(['matter', 'palette', 'relief']);
  });
});
