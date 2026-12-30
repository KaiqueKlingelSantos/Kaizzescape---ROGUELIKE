import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GEAR } from '../src/data/gear';
import { SEAMS } from '../src/data/hearth';
import { RELICS } from '../src/data/relics';
import { SIGILS } from '../src/data/sigils';
import { BIOME_SCENES } from '../src/dev/biomeScenes';
import { RELIC_SCENES } from '../src/dev/relicScenes';
import { gearArtUrl, keyArtUrl, relicArtUrl, sigilArtUrl } from '../src/ui/art';

const kb = (url: string) => statSync(`public/${url}`).size / 1024;

/** The Blender scenes of the sigils: id → the function that builds it, read from the scripts' own tables. */
const scenesIn = (file: string): [string, string][] => {
  const table = readFileSync(`art/blender/${file}.py`, 'utf8').split(/^SCENES = /m)[1];
  return [...table.matchAll(/'([\w.]+)': \(?(\w+)/g)].map((m): [string, string] => [m[1], m[2]]);
};
const sigilScenes = (): [string, string][] => ['deliveries', 'tools', 'elements', 'fusions'].flatMap((file) =>
  scenesIn(`sigils/${file}`).map(([id, make]): [string, string] => [`sigil.${file === 'fusions' ? 'fusion.' : ''}${id}`, `${file}.${make}`]));

describe('Painted art', () => {
  it('every sigil has its own scene and a painting of at most 60 KB', () => {
    const scenes = sigilScenes();
    expect(scenes.map(([id]) => id).sort()).toEqual(SIGILS.map((s) => s.id).sort());
    expect(new Set(scenes.map(([, make]) => make)).size).toBe(SIGILS.length);
    for (const s of SIGILS) {
      expect(existsSync(`public/${sigilArtUrl(s.id)}`), s.id).toBe(true);
      expect(kb(sigilArtUrl(s.id)), s.id).toBeLessThan(60);
    }
  });

  it('every weapon and piece of equipment has its own scene and a painting of at most 60 KB', () => {
    const scenes = ['weapons', 'worn'].flatMap((file) => scenesIn(`gear/${file}`));
    expect(scenes.map(([id]) => `gear.${id}`).sort()).toEqual(GEAR.map((g) => g.id).sort());
    expect(new Set(scenes.map(([, make]) => make)).size).toBe(GEAR.length);
    for (const g of GEAR) {
      expect(existsSync(`public/${gearArtUrl(g.id)}`), g.id).toBe(true);
      expect(kb(gearArtUrl(g.id)), g.id).toBeLessThan(60);
    }
  });

  it('every relic has its own object and a painting of at most 60 KB', () => {
    expect(Object.keys(RELIC_SCENES).sort()).toEqual(RELICS.map((r) => r.id).sort());
    expect(new Set(Object.values(RELIC_SCENES).map((s) => s.map)).size).toBe(RELICS.length);
    for (const r of RELICS) {
      expect(existsSync(`public/${relicArtUrl(r.id)}`), r.id).toBe(true);
      expect(kb(relicArtUrl(r.id)), r.id).toBeLessThan(60);
    }
  });

  it('every seam and the Traversal have key art of at most 250 KB', () => {
    const wanted = [...SEAMS.map((s) => s.biomeId), 'biome.hearth'];
    expect(BIOME_SCENES.map((b) => b.biome).sort()).toEqual(wanted.sort());
    for (const id of wanted) {
      expect(existsSync(`public/${keyArtUrl(id)}`), id).toBe(true);
      expect(kb(keyArtUrl(id)), id).toBeLessThan(250);
    }
  });
});
