import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HERO_ASSETS, type HeroAssetEntry } from '../src/data/heroAssets';
import type { HeroTemplate } from '../src/render/heroAssets';

/** A shipped hero file parsed in Node: the real skeleton, meshes and clips, without the palette (images need a browser). */
export async function realHeroTemplate(hero: string): Promise<HeroTemplate> {
  const entry = HERO_ASSETS.entries.find((e: HeroAssetEntry) => e.hero === hero)!;
  const file = readFileSync(resolve('public', entry.url.replace(/^\.?\//, '')));
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + jsonLength).toString('utf8'));
  delete json.images;
  delete json.textures;
  delete json.samplers;
  for (const m of json.materials ?? []) {
    if (m.pbrMetallicRoughness) {
      delete m.pbrMetallicRoughness.baseColorTexture;
      delete m.pbrMetallicRoughness.metallicRoughnessTexture;
    }
    delete m.normalTexture;
    delete m.occlusionTexture;
    delete m.emissiveTexture;
  }
  let text = Buffer.from(JSON.stringify(json), 'utf8');
  if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - (text.length % 4), 0x20)]);
  const rest = file.subarray(20 + jsonLength);
  const head = Buffer.alloc(20);
  file.copy(head, 0, 0, 20);
  head.writeUInt32LE(20 + text.length + rest.length, 8);
  head.writeUInt32LE(text.length, 12);
  const glb = Buffer.concat([head, text, rest]);
  const data = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer;
  const gltf = await new GLTFLoader().parseAsync(data, '');
  return { entry, scene: gltf.scene, clips: gltf.animations, palette: null };
}
