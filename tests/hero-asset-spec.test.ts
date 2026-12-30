import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FACE_SHAPES, HERO_ASSET_BUDGET, HERO_ASSETS, HERO_CLIPS, type HeroAssetEntry } from '../src/data/heroAssets';
import { readGlb, validateHeroAsset } from '../src/render/heroAssetSpec';

/**
 * The hero file validator (docs/characters/CHARACTER_ASSET_PIPELINE.md §8, criterion A2): every committed hero
 * file passes, and broken files fail with a message naming what is wrong.
 */

const entry = HERO_ASSETS.entries.find((e) => e.hero === 'kaizz')!;
const load = (e: HeroAssetEntry) => new Uint8Array(readFileSync(new URL(`../public/${e.url}`, import.meta.url)));
const file = load(entry);
/** A hero colored by a palette of flat cells: every hero of the game is sculpted now, so this is Ilunë's file from before. */
const flat: HeroAssetEntry = { ...HERO_ASSETS.entries.find((e) => e.hero === 'ilune')!, budget: HERO_ASSET_BUDGET, surface: undefined };
const flatFile = new Uint8Array(readFileSync(new URL('./fixtures/hero/flat.glb', import.meta.url)));

/** Re-encodes a GLB after editing its JSON (the binary chunk is kept as is). Test-only. */
type Json = Record<string, any>;
function rewrite(bytes: Uint8Array, edit: (json: Json) => void): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLen = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen))) as Json;
  edit(json);
  const rest = bytes.subarray(20 + jsonLen);
  let text = new TextEncoder().encode(JSON.stringify(json));
  const pad = (4 - (text.length % 4)) % 4;
  if (pad) {
    const padded = new Uint8Array(text.length + pad).fill(0x20);
    padded.set(text);
    text = padded;
  }
  const out = new Uint8Array(12 + 8 + text.length + rest.length);
  const w = new DataView(out.buffer);
  w.setUint32(0, 0x46546c67, true);
  w.setUint32(4, 2, true);
  w.setUint32(8, out.length, true);
  w.setUint32(12, text.length, true);
  w.setUint32(16, 0x4e4f534a, true);
  out.set(text, 20);
  out.set(rest, 20 + text.length);
  return out;
}
const node = (json: Json, name: string) => json.nodes.find((n: Json) => n.name === name);
const mesh = (json: Json, name: string) => json.meshes.find((m: Json) => m.name === name);
const budget = (over: Partial<HeroAssetEntry['budget']>): HeroAssetEntry => ({ ...entry, budget: { ...entry.budget, ...over } });
const errorsOf = (bytes: Uint8Array, e: HeroAssetEntry = entry) => validateHeroAsset(e, bytes).errors.join('\n');

describe('hero asset validator — committed files', () => {
  it('still accepts a hero of flat cells', () => {
    expect(validateHeroAsset(flat, flatFile).errors).toEqual([]);
  });

  it.each(HERO_ASSETS.entries.map((e) => [e.hero, e] as const))('%s passes with no errors', (_name, e) => {
    const r = validateHeroAsset(e, load(e));
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('reports the measured numbers within budget', () => {
    const s = validateHeroAsset(entry, file).stats!;
    expect(s.fileBytes).toBe(file.length);
    expect(s.triangles.lod0).toBeGreaterThan(s.triangles.lod1);
    expect(s.triangles.lod0).toBeLessThanOrEqual(entry.budget.lod0Triangles);
    expect(s.triangles.lod1).toBeLessThanOrEqual(entry.budget.lod1Triangles);
    expect(s.bones).toBeLessThanOrEqual(entry.budget.maxBones);
    expect(s.materials).toEqual(['kaizz_body', 'kaizz_accent', 'kaizz_eyes']);
    expect([...s.faceShapes].sort()).toEqual([...FACE_SHAPES].sort());
    for (const c of HERO_CLIPS) expect(s.clips[c.name]).toBeCloseTo(c.length, 1);
  });

  it('reads the pictures: one palette of a flat hero; color, relief and surface of a sculpted one', () => {
    const f = validateHeroAsset(flat, flatFile).stats!;
    expect(f.palette).toEqual({ width: 256, height: 256 });
    expect(f.surface).toBeNull();
    const s = validateHeroAsset(entry, file).stats!;
    expect(entry.surface).toBe('sculpted');
    expect(s.surface).toEqual({ color: { width: 1024, height: 1024 }, relief: { width: 1024, height: 1024 }, matter: { width: 512, height: 512 } });
  });

  it('reads the container: JSON and binary chunks', () => {
    const g = readGlb(file);
    expect(g.json.asset.version).toBe('2.0');
    expect(g.bin?.length).toBeGreaterThan(0);
  });
});

/**
 * Stage 5 (pipeline doc §13): the heroes are authored one per commit in unlock order. This list grows with each
 * commit; every hero on it must have an entry (so the validator, portrait and icon tests above and below cover it).
 */
const AUTHORED = ['char.kaizz', 'char.brann', 'char.vessa', 'char.orin', 'char.sefa', 'char.ilune'];

describe('authored heroes (Stage 5)', () => {
  it.each(AUTHORED)('%s has a hero file entry', (id) => {
    const e = HERO_ASSETS.entries.find((x) => x.characterId === id);
    expect(e, `${id} has no HERO_ASSETS entry`).toBeDefined();
    expect(e!.url).toBe(`models/heroes/${e!.hero}.glb`);
  });

  it('entries follow the unlock order, with no hero skipped', () => {
    expect(HERO_ASSETS.entries.map((e) => e.characterId)).toEqual(AUTHORED);
  });

  it('Ilunë is the one veiled hero: her file carries no face shapes and her veil takes the expressions', () => {
    const veiled = HERO_ASSETS.entries.filter((e) => e.face === 'veil').map((e) => e.characterId);
    expect(veiled).toEqual(['char.ilune']);
    const ilune = HERO_ASSETS.entries.find((e) => e.characterId === 'char.ilune')!;
    const s = validateHeroAsset(ilune, load(ilune)).stats!;
    expect(s.faceShapes).toEqual([]);
    expect(s.materials).toEqual(['ilune_body', 'ilune_accent', 'ilune_eyes']);
  });
});

describe('hero asset validator — broken files', () => {
  it('rejects a truncated download', () => {
    const r = validateHeroAsset(entry, file.subarray(0, file.length - 1000));
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/truncated/);
  });

  it('rejects bytes that are not a binary glTF', () => {
    const r = validateHeroAsset(entry, new TextEncoder().encode('<html>404</html>'));
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/not a binary glTF/);
  });

  it('names a missing shared bone and a missing socket', () => {
    const bad = rewrite(file, (j) => { node(j, 'hand_L').name = 'hand_X'; node(j, 'socket_back').name = 'socket_x'; });
    const e = errorsOf(bad);
    expect(e).toMatch(/missing bone hand_L/);
    expect(e).toMatch(/missing socket socket_back/);
  });

  it('names a missing clip and a clip of the wrong length', () => {
    const bad = rewrite(file, (j) => {
      j.animations = j.animations.filter((a: Json) => a.name !== 'dash');
      const run = j.animations.find((a: Json) => a.name === 'run');
      for (const s of run.samplers) j.accessors[s.input].max = [0.9];
    });
    const e = errorsOf(bad);
    expect(e).toMatch(/missing clip dash/);
    expect(e).toMatch(/clip run lasts 0\.9 s, expected 0\.6 s/);
  });

  it('names a missing or unskinned LOD mesh', () => {
    expect(errorsOf(rewrite(file, (j) => { node(j, 'kaizz_lod1').name = 'other'; }))).toMatch(/missing mesh node kaizz_lod1/);
    expect(errorsOf(rewrite(file, (j) => { delete node(j, 'kaizz_lod0').skin; }))).toMatch(/kaizz_lod0 is not skinned/);
  });

  it('checks the triangle, bone, palette and file-size budgets', () => {
    expect(errorsOf(file, budget({ lod0Triangles: 1000 }))).toMatch(/kaizz_lod0 has \d+ triangles, budget 1000/);
    expect(errorsOf(file, budget({ lod1Triangles: 1000 }))).toMatch(/kaizz_lod1 has \d+ triangles, budget 1000/);
    expect(errorsOf(file, budget({ maxBones: 10 }))).toMatch(/\d+ bones, budget 10/);
    expect(errorsOf(flatFile, { ...flat, budget: { ...flat.budget, maxPaletteSize: 128 } })).toMatch(/palette is 256×256, budget 128/);
    expect(errorsOf(file, budget({ maxFileBytes: 1000 }))).toMatch(/file is \d+ bytes, budget 1000/);
  });

  it('checks the material names and count', () => {
    const e = errorsOf(rewrite(file, (j) => { j.materials[2].name = 'Material.001'; }));
    expect(e).toMatch(/missing material kaizz_eyes/);
    expect(e).toMatch(/unexpected material Material\.001/);
    expect(errorsOf(file, budget({ maxMaterials: 2 }))).toMatch(/3 materials, budget 2/);
  });

  it('requires the palette image', () => {
    expect(errorsOf(rewrite(flatFile, (j) => { delete j.images; delete j.textures; }), flat)).toMatch(/missing palette image/);
  });

  it('a sculpted hero needs its three pictures, each within its size', () => {
    const body = (j: Json) => j.materials.find((m: Json) => m.name === 'kaizz_body');
    expect(errorsOf(rewrite(file, (j) => { delete body(j).normalTexture; }))).toMatch(/kaizz_body has no relief picture/);
    expect(errorsOf(rewrite(file, (j) => { delete body(j).pbrMetallicRoughness.metallicRoughnessTexture; }))).toMatch(/kaizz_body has no matter picture/);
    expect(errorsOf(rewrite(file, (j) => { delete body(j).pbrMetallicRoughness.baseColorTexture; }))).toMatch(/kaizz_body has no color picture/);
    expect(errorsOf(file, budget({ maxTextureSize: 512 }))).toMatch(/color picture is 1024×1024, budget 512/);
  });

  it('checks the face shapes: all present on LOD0, resting at zero, none on LOD1', () => {
    const missing = rewrite(file, (j) => {
      const m = mesh(j, 'kaizz_lod0');
      m.extras.targetNames = m.extras.targetNames.map((n: string) => (n === 'blink_half' ? 'blink_x' : n));
    });
    expect(errorsOf(missing)).toMatch(/missing face shape blink_half/);
    const awake = rewrite(file, (j) => { mesh(j, 'kaizz_lod0').weights[0] = 1; });
    expect(errorsOf(awake)).toMatch(/face shape blink rests at 1/);
    const lod1 = rewrite(file, (j) => { mesh(j, 'kaizz_lod1').extras = { targetNames: ['blink'] }; });
    expect(errorsOf(lod1)).toMatch(/kaizz_lod1 carries face shapes/);
  });

  it('a veiled hero (face: veil) needs no face shapes and may carry none (pipeline §13.2)', () => {
    const veiled: HeroAssetEntry = { ...entry, face: 'veil' };
    const bare = rewrite(file, (j) => {
      const m = mesh(j, 'kaizz_lod0');
      delete m.extras;
      delete m.weights;
      for (const p of m.primitives) delete p.targets;
    });
    expect(errorsOf(bare, veiled)).toBe('');
    expect(errorsOf(bare)).toMatch(/missing face shape blink/);
    expect(errorsOf(file, veiled)).toMatch(/kaizz_lod0 carries face shapes, but the hero is veiled/);
  });

  it('reports every failure at once', () => {
    const bad = rewrite(file, (j) => {
      node(j, 'head').name = 'skull';
      j.animations = j.animations.filter((a: Json) => a.name !== 'hit');
    });
    const r = validateHeroAsset(entry, bad);
    expect(r.ok).toBe(false);
    expect(r.errors.length).toBeGreaterThanOrEqual(2);
  });
});
