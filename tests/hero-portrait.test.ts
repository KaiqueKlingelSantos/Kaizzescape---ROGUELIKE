import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { HERO_ASSETS, HERO_PORTRAIT } from '../src/data/heroAssets';

/**
 * Hero portraits (design guidelines §7): every hero entry with a portrait has its PNG in the public folder, square
 * at the portrait size, RGBA, with a transparent background and a bust that fills the frame's middle.
 */

interface Png { width: number; height: number; bitDepth: number; colorType: number; interlace: number; rgba: Uint8Array }

/** Decodes a non-interlaced 8-bit RGBA PNG (the only kind the portrait script writes); other kinds return no pixels. */
function decodePng(buf: Buffer): Png {
  expect(buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
  let off = 8;
  let ihdr: Buffer | null = null;
  const idat: Buffer[] = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('latin1', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') ihdr = data;
    else if (type === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  if (!ihdr) throw new Error('no IHDR');
  const png: Png = {
    width: ihdr.readUInt32BE(0), height: ihdr.readUInt32BE(4), bitDepth: ihdr[8], colorType: ihdr[9], interlace: ihdr[12],
    rgba: new Uint8Array(0),
  };
  if (png.bitDepth !== 8 || png.colorType !== 6 || png.interlace !== 0) return png;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = png.width * 4;
  const out = new Uint8Array(stride * png.height);
  for (let y = 0; y < png.height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= 4 ? out[y * stride + x - 4] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= 4 && y > 0 ? out[(y - 1) * stride + x - 4] : 0;
      let p = 0;
      if (filter === 1) p = a;
      else if (filter === 2) p = b;
      else if (filter === 3) p = (a + b) >> 1;
      else if (filter === 4) {
        const e = a + b - c;
        const pa = Math.abs(e - a), pb = Math.abs(e - b), pc = Math.abs(e - c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * stride + x] = (v + p) & 0xff;
    }
  }
  png.rgba = out;
  return png;
}

const withPortrait = HERO_ASSETS.entries.filter((e) => e.portrait);

describe('hero portraits', () => {
  it('every authored hero has a portrait (Stage 5, criterion S9)', () => {
    expect(withPortrait.map((e) => e.hero)).toEqual(HERO_ASSETS.entries.map((e) => e.hero));
  });

  for (const entry of withPortrait) {
    const file = path.resolve(__dirname, '..', 'public', entry.portrait!.url);

    it(`${entry.hero}: the file exists, within its size budget`, () => {
      expect(existsSync(file), `${file} missing: run node e2e/portraits.mjs`).toBe(true);
      expect(readFileSync(file).length).toBeLessThanOrEqual(HERO_PORTRAIT.maxBytes);
    });

    it(`${entry.hero}: square RGBA PNG at the portrait size`, () => {
      const png = decodePng(readFileSync(file));
      expect([png.width, png.height]).toEqual([HERO_PORTRAIT.size, HERO_PORTRAIT.size]);
      expect([png.bitDepth, png.colorType, png.interlace]).toEqual([8, 6, 0]);
    });

    it(`${entry.hero}: transparent background, a bust that fills the middle and runs off the bottom edge`, () => {
      const png = decodePng(readFileSync(file));
      const s = png.width;
      const alpha = (x: number, y: number) => png.rgba[(y * s + x) * 4 + 3];
      // The two top corners are background.
      for (const [x0, y0] of [[0, 0], [s - 16, 0]]) {
        for (let y = y0; y < y0 + 16; y++) for (let x = x0; x < x0 + 16; x++) expect(alpha(x, y)).toBe(0);
      }
      let opaque = 0;
      for (let i = 3; i < png.rgba.length; i += 4) if (png.rgba[i] > 200) opaque++;
      const coverage = opaque / (s * s);
      expect(coverage).toBeGreaterThan(0.2);
      expect(coverage).toBeLessThan(0.8);
      // The middle of the frame is the hero.
      expect(alpha(s >> 1, s >> 1)).toBeGreaterThan(200);
      // A bust: the body is cut by the bottom edge.
      let bottom = 0;
      for (let x = 0; x < s; x++) if (alpha(x, s - 1) > 200) bottom++;
      expect(bottom / s).toBeGreaterThan(0.15);
    });
  }
});
