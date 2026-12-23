import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SEAMS } from '../src/data/hearth';
import { RELICS } from '../src/data/relics';
import { SIGILS } from '../src/data/sigils';
import { BIOME_SCENES } from '../src/dev/biomeScenes';
import { RELIC_SCENES } from '../src/dev/relicScenes';
import { SIGIL_SCENES } from '../src/dev/sigilScenes';
import { keyArtUrl, relicArtUrl, sigilArtUrl } from '../src/ui/art';

const kb = (url: string) => statSync(`public/${url}`).size / 1024;

describe('Painted art', () => {
  it('every sigil has its own scene and a painting of at most 60 KB', () => {
    expect(Object.keys(SIGIL_SCENES).sort()).toEqual(SIGILS.map((s) => s.id).sort());
    expect(new Set(Object.values(SIGIL_SCENES).map((s) => s.body)).size).toBe(SIGILS.length);
    for (const s of SIGILS) {
      expect(existsSync(`public/${sigilArtUrl(s.id)}`), s.id).toBe(true);
      expect(kb(sigilArtUrl(s.id)), s.id).toBeLessThan(60);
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
