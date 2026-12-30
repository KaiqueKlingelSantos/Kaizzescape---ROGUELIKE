import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GEAR } from '../src/data/gear';
import { WORN_LOOK } from '../src/data/gearVfx';
import { HERO_ASSETS } from '../src/data/heroAssets';
import { instantiateHero } from '../src/render/heroAssets';
import { disposeRig } from '../src/render/dispose';
import { dress, parseWornFile, wornFile, type WornModels } from '../src/render/wornGear';
import { realHeroTemplate } from './heroFile';

const HEROES = HERO_ASSETS.entries.map((e) => e.hero);
const WORN = GEAR.filter((g) => g.slot !== 'weapon');
const file = (hero: string) => new Uint8Array(readFileSync(`public/${wornFile(hero)}`));
const files = new Map<string, WornModels>(HEROES.filter((h) => existsSync(`public/${wornFile(h)}`)).map((h) => [h, parseWornFile(file(h))]));
const put = (def: string, rarity: 'common' | 'rare' | 'epic' | 'legendary' = 'common') => ({ def, rarity });
const FULL = ['gear.iron_brow', 'gear.guardian_plate', 'gear.smith_grips', 'gear.hunter_boots', 'gear.ember_locket', 'gear.harvest_ring'].map((d) => put(d));

describe('worn pieces, one file per hero', () => {
  it.each(HEROES)('%s: every piece, whole, within its budget, on bones the hero has', async (hero) => {
    const f = files.get(hero)!;
    expect(file(hero).length).toBeLessThanOrEqual(WORN_LOOK.budget.bytes);
    const t = await realHeroTemplate(hero);
    const bones = new Set<string>();
    t.scene.traverse((o) => { if ((o as THREE.Bone).isBone) bones.add(o.name); });
    const body = t.scene.getObjectByName(`${hero}_lod1`)!;
    let bodyTris = 0;
    // The painted body, its lights and its eyes, in that order: a piece may cover any of them.
    body.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && /_(body|accent|eyes)$/.test((m.material as THREE.Material).name)) bodyTris += m.geometry.index!.count / 3; });
    expect(bodyTris).toBeGreaterThan(1000);
    for (const b of f.bones) expect(bones.has(b), b).toBe(true);
    for (const g of WORN) {
      const m = f.models.get(g.id);
      expect(m, g.id).toBeDefined();
      const n = m!.position.length / 3;
      expect(m!.index.length / 3, g.id).toBeGreaterThan(40);
      expect(m!.index.length / 3, g.id).toBeLessThanOrEqual(WORN_LOOK.budget.piece);
      expect(m!.index.every((i) => i < n), g.id).toBe(true);
      expect(m!.position.every(Number.isFinite), g.id).toBe(true);
      for (let i = 0; i < n; i++) {
        const w = m!.weight.subarray(i * 4, i * 4 + 4);
        expect(w[0] + w[1] + w[2] + w[3], g.id).toBe(255);
      }
      expect(m!.joint.every((j) => j < f.bones.length), g.id).toBe(true);
      expect(m!.hide.every((i) => i < bodyTris), g.id).toBe(true);
    }
  });

  it('refuses a file cut short or of another kind', () => {
    const b = file('kaizz');
    expect(() => parseWornFile(b.slice(0, b.length - 4000))).toThrow(/cut short/);
    expect(() => parseWornFile(new Uint8Array(64))).toThrow(/not a worn/);
  });
});

describe('dressing a hero', () => {
  const rigOf = async (hero = 'kaizz') => instantiateHero(await realHeroTemplate(hero), 1, 0x33ccff);

  it('puts all pieces on in one mesh over the same bones', async () => {
    const rig = await rigOf();
    const before = rig.skinned.length;
    dress(rig, files.get('kaizz')!, FULL);
    expect(rig.skinned.length).toBe(before + 1);
    const worn = rig.skinned[before];
    expect(worn.skeleton).toBe(rig.skinned[0].skeleton);
    expect(rig.materials).toContain(worn.material);
    const tris = worn.geometry.index!.count / 3;
    expect(tris).toBeLessThanOrEqual(WORN_LOOK.budget.set);
    const names = rig.skinned[0].skeleton.bones.length;
    expect([...worn.geometry.getAttribute('skinIndex').array].every((j) => j < names)).toBe(true);
  });

  it('does not draw what a piece covers, and gives it back when the piece comes off', async () => {
    const rig = await rigOf();
    const body = rig.skinned.find((m) => m.material === rig.materials[0])!;
    const shared = body.geometry, bare = shared.index!.count;
    dress(rig, files.get('kaizz')!, [put('gear.iron_brow')]);
    const hidden = files.get('kaizz')!.models.get('gear.iron_brow')!.hide.length;
    expect(hidden).toBeGreaterThan(0);
    expect(body.geometry.index!.count).toBe(bare - hidden * 3);
    expect(shared.index!.count).toBe(bare);
    const n = rig.skinned.length, mats = rig.materials.length;
    dress(rig, files.get('kaizz')!, []);
    expect(body.geometry).toBe(shared);
    expect([rig.skinned.length, rig.materials.length]).toEqual([n - 1, mats - 1]);
  });

  it('changes clothes a hundred times and leaves nothing behind', async () => {
    const rig = await rigOf();
    const gone = { geometry: 0, material: 0 };
    const [meshes, mats, children] = [rig.skinned.length, rig.materials.length, rig.skinned[0].parent!.children.length];
    for (let i = 0; i < 100; i++) {
      dress(rig, files.get('kaizz')!, i % 2 ? FULL : FULL.slice(0, 2));
      const m = rig.skinned[meshes];
      m.geometry.addEventListener('dispose', () => gone.geometry++);
      (m.material as THREE.Material).addEventListener('dispose', () => gone.material++);
    }
    dress(rig, files.get('kaizz')!, []);
    expect(gone).toEqual({ geometry: 100, material: 100 });
    expect([rig.skinned.length, rig.materials.length, rig.skinned[0].parent!.children.length]).toEqual([meshes, mats, children]);
  });

  it('lets go of the clothes with the hero, and never of the hero file', async () => {
    const rig = await rigOf();
    const body = rig.skinned.find((m) => m.material === rig.materials[0])!, shared = body.geometry;
    dress(rig, files.get('kaizz')!, FULL);
    let worn = 0, own = 0, file = 0;
    rig.skinned.at(-1)!.geometry.addEventListener('dispose', () => worn++);
    body.geometry.addEventListener('dispose', () => own++);
    shared.addEventListener('dispose', () => file++);
    disposeRig(rig);
    expect([worn, own, file]).toEqual([1, 1, 0]);
  });

  it('shows the rarity in the metal of a piece: a color for each, the legendary its own', async () => {
    const rig = await rigOf(), f = files.get('kaizz')!;
    const trim = (rarity: 'common' | 'epic' | 'legendary') => { dress(rig, f, [put('gear.guardian_plate', rarity)]); return [...rig.skinned.at(-1)!.geometry.getAttribute('aTrim').array.slice(0, 4)]; };
    const [common, epic, legendary] = [trim('common'), trim('epic'), trim('legendary')];
    expect(common[3]).toBe(0);
    expect(epic[3]).toBeGreaterThan(0);
    expect(epic.slice(0, 3)).not.toEqual(common.slice(0, 3));
    expect(legendary).toEqual([0, 0, 0, 0]);
  });

  it('gives a piece its stones only from rare on', async () => {
    const f = files.get('kaizz')!, [def, m] = [...f.models].find(([, x]) => x.rare > 0)!;
    const rig = await rigOf();
    const tris = (rarity: 'common' | 'rare') => { dress(rig, f, [{ def, rarity }]); return rig.skinned.at(-1)!.geometry.index!.count / 3; };
    expect(tris('rare') - tris('common')).toBe(m.rare);
  });

  it('skips a weapon and a piece the file does not know', async () => {
    const rig = await rigOf(), n = rig.skinned.length;
    dress(rig, files.get('kaizz')!, [put('gear.turnkey_blade'), put('gear.nothing')]);
    expect(rig.skinned.length).toBe(n);
  });
});
