/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ACTOR_LOOK, BIOME_LOOK, biomeLook, cappedHdr, contrastRatio, FLASH_LIMITS, hueSat, PULSES, pulse,
  relativeLuminance, UI_TOKENS, VALUE_BANDS, VFX, type PulseId,
} from '../src/data/artDirection';
import { BIOMES } from '../src/data/biomes';

const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
const cssVar = (name: string): string => {
  const m = css.match(new RegExp(`--${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`missing --${name}`);
  return m[1].trim();
};
const cssHex = (name: string): number => parseInt(cssVar(name).replace('#', ''), 16);

describe('art direction: photosensitivity', () => {
  it('no pulse exceeds 3 Hz, and large or red areas stay at or below 1.5 Hz with a shallow amplitude', () => {
    for (const [id, p] of Object.entries(PULSES)) {
      expect(p.hz, id).toBeLessThanOrEqual(FLASH_LIMITS.maxHz);
      expect(p.amplitude, id).toBeGreaterThan(0);
      expect(p.amplitude, id).toBeLessThanOrEqual(1);
      if (p.largeArea) {
        expect(p.hz, id).toBeLessThanOrEqual(FLASH_LIMITS.largeAreaMaxHz);
        expect(p.amplitude, id).toBeLessThanOrEqual(FLASH_LIMITS.largeAreaMaxAmplitude);
      }
    }
  });

  it('"Reduce flashing" makes every pulse steady', () => {
    for (const id of Object.keys(PULSES) as PulseId[]) {
      for (let t = 0; t < 2; t += 0.037) expect(pulse(t, id, true)).toBe(0);
    }
  });

  it('pulse stays within its amplitude and completes hz cycles per second', () => {
    const p = PULSES.doorRune;
    let crossings = 0;
    let prev = pulse(0.0001, 'doorRune', false);
    for (let t = 0.001; t <= 10; t += 0.001) {
      const v = pulse(t, 'doorRune', false);
      expect(Math.abs(v)).toBeLessThanOrEqual(p.amplitude + 1e-9);
      if (prev < 0 && v >= 0) crossings++;
      prev = v;
    }
    expect(crossings).toBeGreaterThanOrEqual(Math.floor(p.hz * 10) - 1);
    expect(crossings).toBeLessThanOrEqual(Math.ceil(p.hz * 10));
  });
});

describe('art direction: value structure', () => {
  it('every implemented biome has an art-directed look (no silent fallback)', () => {
    for (const b of BIOMES.filter((x) => x.implemented)) expect(BIOME_LOOK[b.id], b.id).toBeDefined();
  });

  it('implemented biome palettes stay inside the environment value bands', () => {
    const env = VALUE_BANDS.environment;
    for (const b of BIOMES.filter((x) => x.implemented)) {
      const p = b.palette;
      const inBand = (hex: number, band: readonly [number, number]) => {
        const l = relativeLuminance(hex);
        return l >= band[0] && l <= band[1];
      };
      expect(inBand(p.floorA, env.floor), `${b.id} floorA ${relativeLuminance(p.floorA).toFixed(3)}`).toBe(true);
      expect(inBand(p.floorB, env.floor), `${b.id} floorB ${relativeLuminance(p.floorB).toFixed(3)}`).toBe(true);
      expect(inBand(p.wallTop, env.wallTop), `${b.id} wallTop ${relativeLuminance(p.wallTop).toFixed(3)}`).toBe(true);
      expect(inBand(p.wall, env.wallSide), `${b.id} wall ${relativeLuminance(p.wall).toFixed(3)}`).toBe(true);
      // Palette fog is the UI/reference swatch (the rendered fog is BIOME_LOOK.fog): it stays under the
      // play floor like the boundary ground (WORLD_BOUNDARY_SYSTEM §2), no longer in the old void band.
      const floorL = Math.min(relativeLuminance(p.floorA), relativeLuminance(p.floorB));
      expect(relativeLuminance(p.fog), `${b.id} fog`).toBeLessThanOrEqual(floorL * env.boundary.groundToFloorMax);
      // The play floor is the stage: wall tops must not outshine it.
      expect(relativeLuminance(p.wallTop)).toBeLessThan(relativeLuminance(p.floorB));
      const look = biomeLook(b.id);
      expect(inBand(look.materials.rock, env.props), `${b.id} rock`).toBe(true);
      expect(inBand(look.materials.stump, env.props), `${b.id} stump`).toBe(true);
    }
  });

  it('decor and door glow stay below the magic HDR floor', () => {
    expect(VALUE_BANDS.emissiveMax.decor).toBeLessThan(VALUE_BANDS.magicMinHdr);
    expect(VALUE_BANDS.emissiveMax.door).toBeLessThan(VALUE_BANDS.magicMinHdr);
    for (const [id, look] of Object.entries(BIOME_LOOK)) {
      expect(look.materials.decorGlowIntensity * (1 + PULSES.decorGlow.amplitude), id).toBeLessThanOrEqual(VALUE_BANDS.emissiveMax.decor);
      expect(look.materials.doorGlowIntensity * (1 + PULSES.doorRune.amplitude), id).toBeLessThanOrEqual(VALUE_BANDS.emissiveMax.door);
    }
  });

  it('bloom only catches HDR values (threshold at or above 1)', () => {
    for (const [id, look] of Object.entries(BIOME_LOOK)) {
      expect(look.bloom.threshold, id).toBeGreaterThanOrEqual(1);
      expect(look.bloom.strengthReduced, id).toBeLessThan(look.bloom.strength);
    }
  });

  it('decor glow hue stays away from the player accent and the pickup hues', () => {
    for (const [id, look] of Object.entries(BIOME_LOOK)) {
      const decor = hueSat(look.materials.decorGlow).h;
      const playerAccent = hueSat(0x7cf3ff).h;
      const gold = hueSat(0xffc94a).h;
      const dist = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
      expect(dist(decor, gold), id).toBeGreaterThan(40);
      // Decor may share the cool family but must sit visibly apart from the hero's cyan.
      expect(dist(decor, playerAccent), id).toBeGreaterThanOrEqual(25);
      expect(look.materials.decorGlowIntensity, id).toBeLessThan(ACTOR_LOOK.rim.playerStrength);
    }
  });
});

describe('art direction: VFX budgets', () => {
  it('near-white colors get a lower HDR ceiling than saturated ones', () => {
    expect(cappedHdr(0xdff6ff, 2.8)).toBe(VFX.hdr.nearWhiteMax);
    expect(cappedHdr(0xffffff, 2.8)).toBe(VFX.hdr.nearWhiteMax);
    expect(cappedHdr(0xff6a1f, 2.8)).toBe(VFX.hdr.saturatedMax);
    expect(cappedHdr(0xff6a1f, 1.2)).toBe(1.2);
  });

  it('particle caps and densities grow with the preset', () => {
    const order = ['low', 'medium', 'high', 'ultra'] as const;
    for (let i = 1; i < order.length; i++) {
      expect(VFX.particleCap[order[i]]).toBeGreaterThan(VFX.particleCap[order[i - 1]]);
      expect(VFX.density[order[i]]).toBeGreaterThan(VFX.density[order[i - 1]]);
    }
  });

});

describe('art direction: UI tokens', () => {
  it('UI tokens mirror the CSS custom properties', () => {
    expect(cssHex('bg')).toBe(UI_TOKENS.color.bg);
    expect(cssHex('surface-3')).toBe(UI_TOKENS.color.surface3);
    expect(cssHex('text')).toBe(UI_TOKENS.color.text);
    expect(cssHex('muted')).toBe(UI_TOKENS.color.muted);
    expect(cssHex('faint')).toBe(UI_TOKENS.color.faint);
    expect(cssHex('accent')).toBe(UI_TOKENS.color.accent);
    expect(cssHex('gold')).toBe(UI_TOKENS.color.gold);
    expect(cssHex('danger')).toBe(UI_TOKENS.color.danger);
    expect(cssVar('fast')).toBe(`${UI_TOKENS.motionMs.fast}ms`);
    expect(cssVar('normal')).toBe(`${UI_TOKENS.motionMs.normal}ms`);
    expect(cssVar('slow')).toBe(`${UI_TOKENS.motionMs.slow}ms`);
    expect(cssVar('ease')).toBe(UI_TOKENS.ease);
  });

  it('every text color meets WCAG AA for body text on the darkest and lightest panel surfaces', () => {
    const c = UI_TOKENS.color;
    for (const [name, fg] of Object.entries({ text: c.text, muted: c.muted, faint: c.faint, accent: c.accent, gold: c.gold, danger: c.danger })) {
      for (const [sname, bg] of Object.entries({ bg: c.bg, surface: c.surface, surface3: c.surface3 })) {
        expect(contrastRatio(fg, bg), `${name} on ${sname}: ${contrastRatio(fg, bg).toFixed(2)}`).toBeGreaterThanOrEqual(UI_TOKENS.contrast.body);
      }
    }
  });
});
