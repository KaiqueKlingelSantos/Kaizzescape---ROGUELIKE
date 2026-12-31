/**
 * Art direction tokens: the data side of docs/ART_BIBLE.md.
 * Render, VFX and UI code read their look from here (lighting, grading, value bands, pulses,
 * VFX budgets, material parameters, UI motion), so the look can be tuned without code changes
 * and the readability / photosensitivity rules can be checked by tests (tests/art-direction.test.ts).
 * Pure data + pure helpers: no three.js, no DOM.
 */

import type { StatusId } from './elements';
import type { Rarity } from './sigils';

export type Hex = number;
export type Vec3 = readonly [number, number, number];

// ------------------------------------------------------------------ photosensitivity
/**
 * Flash limits (WCAG 2.3.1 / Harding-style): no luminance oscillation above 3 Hz anywhere, and
 * large or saturated-red areas stay slow and shallow. "Reduce flashing" turns every pulse steady.
 */
export const FLASH_LIMITS = {
  maxHz: 3,
  largeAreaMaxHz: 1.5,
  largeAreaMaxAmplitude: 0.25,
  /** Minimum time between two global full-screen effects (hit-stop flash, phase flash). */
  globalFlashCooldown: 0.4,
} as const;

export interface PulseToken {
  /** Oscillations per second. */
  hz: number;
  /** Peak deviation as a fraction of the base value (0..1). */
  amplitude: number;
  /** True when the pulsing surface can cover a large part of the screen or is saturated red. */
  largeArea: boolean;
}

/** Every luminance pulse in the game. Add a token here instead of writing Math.sin(time * k). */
export const PULSES = {
  doorRune: { hz: 0.45, amplitude: 0.2, largeArea: false },
  arenaWarning: { hz: 1.2, amplitude: 0.22, largeArea: true },
  decorGlow: { hz: 0.2, amplitude: 0.18, largeArea: false },
  pickupGlow: { hz: 0.5, amplitude: 0.2, largeArea: false },
  statusFlicker: { hz: 2, amplitude: 0.15, largeArea: false },
  playerIframes: { hz: 2.5, amplitude: 0.5, largeArea: false },
  bossCoreExposed: { hz: 2.5, amplitude: 0.1, largeArea: false },
  /** Bramblebomb fuse: slow idle smolder, faster (still ≤ 3 Hz) while the explosion winds up. */
  fuseIdle: { hz: 1, amplitude: 0.1, largeArea: false },
  fuseWindup: { hz: 3, amplitude: 0.35, largeArea: false },
  lowHpVignette: { hz: 1, amplitude: 0.2, largeArea: true },
  /** The Weavers' Hearth (spec H3b): the fire's slow breath and the seam veils' slower one. */
  hearthFire: { hz: 0.7, amplitude: 0.12, largeArea: false },
  seamVeil: { hz: 0.3, amplitude: 0.15, largeArea: false },
} as const satisfies Record<string, PulseToken>;

export type PulseId = keyof typeof PULSES;

/** Signed pulse in [-amplitude, amplitude]; steady (0) when flashing is reduced. */
export function pulse(time: number, id: PulseId, reduceFlashing: boolean, phase = 0): number {
  if (reduceFlashing) return 0;
  const p = PULSES[id];
  return Math.sin((time * p.hz + phase) * Math.PI * 2) * p.amplitude;
}

// ------------------------------------------------------------------ color science helpers
/** sRGB channel (0..1) to linear. */
export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG relative luminance of a 0xRRGGBB color. */
export function relativeLuminance(hex: Hex): number {
  const r = srgbToLinear(((hex >> 16) & 255) / 255);
  const g = srgbToLinear(((hex >> 8) & 255) / 255);
  const b = srgbToLinear((hex & 255) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two opaque colors (1..21). */
export function contrastRatio(a: Hex, b: Hex): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** HSL hue in degrees (0..360) and saturation (0..1) of a 0xRRGGBB color. */
export function hueSat(hex: Hex): { h: number; s: number } {
  const r = ((hex >> 16) & 255) / 255;
  const g = ((hex >> 8) & 255) / 255;
  const b = (hex & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return { h: 0, s: 0 };
  const l = (max + min) / 2;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s };
}

// ------------------------------------------------------------------ value structure
/**
 * Readability hierarchy: player > enemy threats > player spells > enemies > environment.
 * Albedo bands are WCAG relative luminance of the base color (before lighting). Emissive values
 * are HDR multipliers: only magic, threats and pickups may reach the bloom threshold.
 */
export const VALUE_BANDS = {
  environment: {
    /**
     * What lies beyond the rooms (docs/world/WORLD_BOUNDARY_SYSTEM.md §2). Replaces the old "void" band
     * (≤ 0.012), which rendered as near-black screen areas: the ground and mist stay under the biome's own
     * play floor (ratios of the darker floor tile) but above near-black; the far fog is never black.
     */
    boundary: { groundMin: 0.012, groundToFloorMax: 0.67, mistToFloorMax: 0.95, fogMin: 0.01 },
    wallSide: [0.006, 0.03] as Vec2,
    wallTop: [0.02, 0.07] as Vec2,
    floor: [0.035, 0.11] as Vec2,
    props: [0.02, 0.1] as Vec2,
  },
  /** Decor / door glow must stay below spells and threats. */
  emissiveMax: { decor: 0.6, door: 0.9, hazardEdge: 1.1 },
  /** Lowest HDR level a spell or threat core may use (above the bloom threshold). */
  magicMinHdr: 1.2,
  /** Rim light keeps actors separated from any floor value. */
  actorRimMin: 0.35,
} as const;
type Vec2 = readonly [number, number];

// ------------------------------------------------------------------ reserved roles
/**
 * Colors with a gameplay meaning. Hostile threats are carried by structure (dark core + magenta
 * rim, filled ground decals), not by hue alone, so player spells of any element never read as hostile.
 */
export const ROLE_COLORS = {
  hostileRim: [2.6, 0.25, 0.75] as Vec3,
  hostileCore: 0x12030a,
  telegraph: [1.5, 0.28, 0.12] as Vec3,
  telegraphColorblind: [1.6, 1.5, 0.9] as Vec3,
  arenaWarning: [1.25, 0.22, 0.1] as Vec3,
  spawnPortal: 0x8a7dff,
  spawnPortalElite: 0xffc94a,
  eliteAura: [2.2, 1.6, 0.4] as Vec3,
  /** One light per kind of drop; each also has its own shape and motion (render/lootView.ts). */
  pickupBurst: { gold: 0xffc94a, heal: 0x5cff8a, mana: 0x5a9cff, boon: 0xd0a8ff },
} as const;

// ------------------------------------------------------------------ biome look
export type RoomMood = 'explore' | 'combat' | 'cleared' | 'boss' | 'bossPhase3';

export interface MoodShift {
  /** Multiplies the grade saturation. */
  saturation: number;
  /** Multiplies the exposure. */
  exposure: number;
  /** Color pushed into the grade gain. */
  tint: Hex;
  tintAmount: number;
  /** Multiplies the vignette strength. */
  vignette: number;
}

export interface BiomeLook {
  /** One dominant, one supporting and one accent color (art bible §2). */
  scheme: { dominant: Hex; support: Hex; accent: Hex };
  light: {
    exposure: number;
    sky: Hex;
    ground: Hex;
    hemiIntensity: number;
    key: Hex;
    keyIntensity: number;
    /** Offset of the key light from its target (world units, y up). */
    keyOffset: Vec3;
    /** Cool back light that rims silhouettes from behind the camera's view direction. */
    rim: Hex;
    rimIntensity: number;
    rimOffset: Vec3;
  };
  fog: {
    color: Hex;
    near: number;
    far: number;
    /** Ground-hugging fog in the void around rooms (world-space height falloff). */
    height: Hex;
    heightDensity: number;
    heightFalloff: number;
    /** World height where the height fog starts (the play floor is y = 0, so it stays clear). */
    heightTop: number;
  };
  /** The forest floor below the raised rooms: rooms read as plateaus over a misty void. */
  terrain: {
    /** Ground plane height (world units, below the play floor). */
    groundY: number;
    /** Ground albedo (void value band) and the ± brightness noise across it. */
    ground: Hex;
    groundVariation: number;
    /** Trees stand on the ground plane, so they are scaled up to keep their crowns above the walls. */
    treeScale: number;
    /** Cliff faces under the room edge: shade at the ground relative to the wall side color. */
    cliffShade: number;
    /** Floor darkening per neighboring wall tile (cheap contact occlusion at wall bases). */
    wallOcclusion: number;
  };
  grade: {
    contrast: number;
    saturation: number;
    lift: Vec3;
    gamma: Vec3;
    gain: Vec3;
    vignette: number;
    vignetteSoftness: number;
  };
  bloom: { strength: number; strengthReduced: number; radius: number; threshold: number };
  materials: {
    canopy: { hue: Vec2; sat: number; light: Vec2 };
    trunk: Hex;
    rock: Hex;
    stump: Hex;
    grass: Hex;
    moss: Hex;
    dirt: Hex;
    /** Decal tints stay in olive / khaki hues, away from the hazard and blood reds (fantasy violence, no gore read). */
    leafLitter: Hex;
    /** Flagstone paths and plazas (Phase 4): lighter and less saturated than the floor, inside the floor value band. */
    paving: Hex;
    decorGlow: Hex;
    decorGlowIntensity: number;
    doorBody: Hex;
    doorGlow: Hex;
    doorGlowIntensity: number;
    hazardTile: Hex;
    hazardEdge: Hex;
    hazardSpike: Hex;
  };
  moods: Record<RoomMood, MoodShift>;
  /**
   * Environment kit: which procedural set dresses the floor (render/level.ts). Material tokens keep their
   * names across kits: `trunk`/`canopy` color the ring silhouettes, `grass` the floor scatter, `stump` the
   * second obstacle and `decorGlow` the glowing decor.
   */
  kit: EnvironmentKit;
}

export interface EnvironmentKit {
  /** Silhouettes on the wall cells around the rooms. */
  ring: 'trees' | 'pillars' | 'spires' | 'shards' | 'shelves' | 'spools';
  /**
   * Share of the ring cells that get a silhouette (seeded per cell). Default 0.5. The Hearth keeps 0.35: one walled
   * room seen whole, where a dense ring would read as clutter around the stations (world rule "no visual pollution").
   */
  ringDensity?: number;
  /** Small scatter on open floor. */
  scatter: 'grass' | 'bones' | 'rubble' | 'pages';
  /** Glowing decor along the walls. */
  glow: 'mushrooms' | 'candles' | 'crystals' | 'braziers';
  /** Second obstacle type (the first is always a rock). */
  obstacle: 'stump' | 'coffin' | 'block' | 'crystal';
  /** Dressing of hazard tiles. */
  hazard: 'spikes' | 'pool' | 'glyph' | 'rift';
  /**
   * Look of temporary boss walls (Tile.Wax): wax pillars by default, coagulated blood in the Citadel, bookshelves
   * in the Ruins, woven blocks in the Heart, gnarled roots in the Forest (Thornveil's Rootwall; they rise and sink).
   */
  raised?: 'wax' | 'blood' | 'shelf' | 'threads' | 'roots';
}

const NEUTRAL_MOOD: MoodShift = { saturation: 1, exposure: 1, tint: 0xffffff, tintAmount: 0, vignette: 1 };

export const BIOME_LOOK: Record<string, BiomeLook> = {
  'biome.forgotten_forest': {
    scheme: { dominant: 0x2f4f45, support: 0x5a4330, accent: 0x9dff5c },
    light: {
      exposure: 1.0,
      sky: 0x9ab8c8,
      ground: 0x233128,
      hemiIntensity: 1.35,
      key: 0xffd6a0,
      keyIntensity: 2.9,
      keyOffset: [-14, 30, 8],
      rim: 0x8fb0d8,
      rimIntensity: 1.0,
      rimOffset: [16, 14, -18],
    },
    fog: { color: 0x14282a, near: 50, far: 96, height: 0x2a473f, heightDensity: 0.6, heightFalloff: 0.9, heightTop: 0 },
    terrain: { groundY: -1.6, ground: 0x2a4433, groundVariation: 0.25, treeScale: 1.35, cliffShade: 0.35, wallOcclusion: 0.045 },
    grade: {
      contrast: 1.08,
      saturation: 0.92,
      lift: [0.012, 0.016, 0.026],
      gamma: [1.0, 1.0, 1.02],
      gain: [1.03, 1.0, 0.96],
      vignette: 0.32,
      vignetteSoftness: 0.55,
    },
    bloom: { strength: 0.7, strengthReduced: 0.45, radius: 0.5, threshold: 1.0 },
    materials: {
      canopy: { hue: [0.37, 0.45], sat: 0.32, light: [0.13, 0.2] },
      trunk: 0x3a2a1e,
      rock: 0x4f5753,
      stump: 0x5a4330,
      grass: 0x557d44,
      moss: 0x3a5f41,
      dirt: 0x4a4636,
      leafLitter: 0x56552f,
      paving: 0x4f6155,
      decorGlow: 0x7dffc4,
      decorGlowIntensity: 0.45,
      doorBody: 0x0c1714,
      doorGlow: 0x9dff5c,
      doorGlowIntensity: 0.72,
      hazardTile: 0x3a1a24,
      hazardEdge: 0xff6a5c,
      hazardSpike: 0x6b2a3a,
    },
    moods: {
      explore: NEUTRAL_MOOD,
      combat: { saturation: 1.05, exposure: 0.97, tint: 0xffe2c8, tintAmount: 0.04, vignette: 1.2 },
      cleared: { saturation: 1.08, exposure: 1.04, tint: 0xfff0c8, tintAmount: 0.06, vignette: 0.8 },
      boss: { saturation: 1.0, exposure: 0.95, tint: 0xd8e6ff, tintAmount: 0.05, vignette: 1.35 },
      bossPhase3: { saturation: 1.1, exposure: 0.93, tint: 0xffb0a0, tintAmount: 0.08, vignette: 1.5 },
    },
    kit: { ring: 'trees', scatter: 'grass', glow: 'mushrooms', obstacle: 'stump', hazard: 'spikes', raised: 'roots' },
  },
  // Drowned ossuary: pale limestone and bone under a warm grave light, violet shade and candle light, black water.
  'biome.abyssal_catacombs': {
    scheme: { dominant: 0x3d4152, support: 0x5a5546, accent: 0xb7a8ff },
    light: {
      exposure: 1.0,
      sky: 0x948cb0,
      ground: 0x221a28,
      hemiIntensity: 1.3,
      key: 0xf0e2cc,
      keyIntensity: 2.6,
      keyOffset: [-12, 30, 10],
      rim: 0xb7a8ff,
      rimIntensity: 1.15,
      rimOffset: [16, 14, -18],
    },
    fog: { color: 0x1d1a24, near: 46, far: 92, height: 0x403a4c, heightDensity: 0.7, heightFalloff: 0.9, heightTop: 0 },
    terrain: { groundY: -2.2, ground: 0x39333f, groundVariation: 0.2, treeScale: 1.25, cliffShade: 0.3, wallOcclusion: 0.05 },
    grade: {
      contrast: 1.1,
      saturation: 0.92,
      lift: [0.016, 0.012, 0.022],
      gamma: [1.0, 1.0, 1.03],
      gain: [1.02, 1.0, 1.0],
      vignette: 0.36,
      vignetteSoftness: 0.55,
    },
    bloom: { strength: 0.75, strengthReduced: 0.5, radius: 0.5, threshold: 1.0 },
    materials: {
      canopy: { hue: [0.68, 0.74], sat: 0.12, light: [0.26, 0.34] },
      trunk: 0x3a3846,
      rock: 0x574f42,
      stump: 0x5a5546,
      grass: 0x8e8670,
      moss: 0x3b3a2e, // grey-olive grave lichen (kept well away from the cold Black Water hues)
      dirt: 0x3a3646,
      leafLitter: 0x4a4436,
      paving: 0x4a4e5e,
      decorGlow: 0xb7a8ff,
      decorGlowIntensity: 0.45,
      doorBody: 0x0c0b14,
      doorGlow: 0xb7a8ff,
      doorGlowIntensity: 0.72,
      hazardTile: 0x0c1518,
      hazardEdge: 0x6bffb0,
      hazardSpike: 0x1f2c36,
    },
    moods: {
      explore: NEUTRAL_MOOD,
      combat: { saturation: 1.0, exposure: 0.97, tint: 0xd8d0ff, tintAmount: 0.05, vignette: 1.2 },
      cleared: { saturation: 1.05, exposure: 1.04, tint: 0xe8e4ff, tintAmount: 0.05, vignette: 0.8 },
      boss: { saturation: 0.95, exposure: 0.94, tint: 0xc8e8ff, tintAmount: 0.06, vignette: 1.35 },
      bossPhase3: { saturation: 1.05, exposure: 0.92, tint: 0xa0fff0, tintAmount: 0.08, vignette: 1.38 },
    },
    kit: { ring: 'pillars', scatter: 'bones', glow: 'candles', obstacle: 'coffin', hazard: 'pool' },
  },
  // Fortress of the Blood Regents: rose-grey granite, black iron and oxblood towers with crimson banners,
  // a warm torch key light against cold blue ward-fire. Crimson stays on banners and the boss, so telegraphs
  // and hostile projectiles keep the strongest reds on screen.
  'biome.crimson_citadel': {
    scheme: { dominant: 0x544648, support: 0x7a1e2c, accent: 0xff3a55 },
    light: {
      exposure: 1.0,
      sky: 0xa898a8,
      ground: 0x2a1a1e,
      hemiIntensity: 1.3,
      key: 0xffc0a0,
      keyIntensity: 2.8,
      keyOffset: [-14, 30, 8],
      rim: 0x8fa8ff,
      rimIntensity: 1.1,
      rimOffset: [16, 14, -18],
    },
    fog: { color: 0x1d2231, near: 48, far: 94, height: 0x37405a, heightDensity: 0.6, heightFalloff: 0.9, heightTop: 0 },
    terrain: { groundY: -2.0, ground: 0x2c3240, groundVariation: 0.22, treeScale: 1.2, cliffShade: 0.32, wallOcclusion: 0.05 },
    grade: {
      contrast: 1.08,
      saturation: 0.9,
      lift: [0.02, 0.012, 0.014],
      gamma: [1.0, 1.0, 1.0],
      gain: [1.04, 0.99, 0.97],
      vignette: 0.34,
      vignetteSoftness: 0.55,
    },
    bloom: { strength: 0.72, strengthReduced: 0.48, radius: 0.5, threshold: 1.0 },
    materials: {
      // Towers: black iron to oxblood, low saturation (the banners carry the crimson).
      canopy: { hue: [0.97, 1.0], sat: 0.16, light: [0.14, 0.21] },
      trunk: 0x2a1c20,
      rock: 0x5a4c50,
      stump: 0x524446,
      grass: 0x6a5c5c,
      moss: 0x3c4032,
      dirt: 0x474434,
      leafLitter: 0x4a4638,
      paving: 0x625456,
      decorGlow: 0x8fb4ff,
      decorGlowIntensity: 0.45,
      doorBody: 0x140a0c,
      doorGlow: 0xffb48a,
      doorGlowIntensity: 0.72,
      hazardTile: 0x2a0a12,
      hazardEdge: 0xff5a4a,
      hazardSpike: 0x4a0c18,
    },
    moods: {
      explore: NEUTRAL_MOOD,
      combat: { saturation: 1.04, exposure: 0.97, tint: 0xffd8c8, tintAmount: 0.05, vignette: 1.2 },
      cleared: { saturation: 1.06, exposure: 1.04, tint: 0xfff0d8, tintAmount: 0.05, vignette: 0.8 },
      boss: { saturation: 0.98, exposure: 0.94, tint: 0xd0d8ff, tintAmount: 0.06, vignette: 1.35 },
      bossPhase3: { saturation: 1.06, exposure: 0.92, tint: 0xffa8a8, tintAmount: 0.07, vignette: 1.45 },
    },
    kit: { ring: 'spires', scatter: 'rubble', glow: 'braziers', obstacle: 'block', hazard: 'pool', raised: 'blood' },
  },
  // Academies of the first Weavers: blue-violet slate under a pale lilac moon, ink-dark bookshelves on the wall
  // ring, scattered pages, cold cyan glyph light and crystal pylons. Cyan stays on glyphs and crystals, so
  // telegraphs (orange-red) and hostile projectiles (dark core, magenta rim) keep their own hues.
  'biome.arcane_ruins': {
    scheme: { dominant: 0x434860, support: 0x6a5a3a, accent: 0x8fa8ff },
    light: {
      exposure: 1.0,
      sky: 0x9aa4d8,
      ground: 0x1a1c2e,
      hemiIntensity: 1.35,
      key: 0xe2d4ff,
      keyIntensity: 2.6,
      keyOffset: [-12, 30, 10],
      rim: 0x9fb4ff,
      rimIntensity: 1.0,
      rimOffset: [16, 14, -18],
    },
    fog: { color: 0x1c2038, near: 48, far: 94, height: 0x2f3654, heightDensity: 0.6, heightFalloff: 0.9, heightTop: 0 },
    terrain: { groundY: -2.0, ground: 0x343951, groundVariation: 0.22, treeScale: 1.15, cliffShade: 0.32, wallOcclusion: 0.05 },
    grade: {
      contrast: 1.07,
      saturation: 0.92,
      lift: [0.012, 0.014, 0.024],
      gamma: [1.0, 1.0, 1.0],
      gain: [0.99, 1.0, 1.04],
      vignette: 0.34,
      vignetteSoftness: 0.55,
    },
    bloom: { strength: 0.72, strengthReduced: 0.48, radius: 0.5, threshold: 1.0 },
    materials: {
      // Bookshelves: ink-dark walnut to deep indigo, low saturation (books and glyphs carry the color).
      canopy: { hue: [0.62, 0.72], sat: 0.14, light: [0.12, 0.19] },
      trunk: 0x2a2430,
      // Crystal pylons (every obstacle here is a crystal the prism beam reflects off).
      rock: 0x525668,
      stump: 0x46527a,
      // Pages: parchment, kept inside the floor value band.
      grass: 0x8a8470,
      moss: 0x3a4050,
      dirt: 0x404258,
      leafLitter: 0x4a4a5a,
      paving: 0x50566e,
      // Periwinkle, not the hero's cyan (art bible: decor stays >= 25 degrees from the player accent).
      decorGlow: 0x8fa8ff,
      decorGlowIntensity: 0.5,
      doorBody: 0x0c0e18,
      doorGlow: 0xb8a8ff,
      doorGlowIntensity: 0.7,
      hazardTile: 0x2a1236,
      hazardEdge: 0xff5a4a,
      hazardSpike: 0x2a2050,
    },
    moods: {
      explore: NEUTRAL_MOOD,
      combat: { saturation: 1.04, exposure: 0.97, tint: 0xd8d8ff, tintAmount: 0.05, vignette: 1.2 },
      cleared: { saturation: 1.06, exposure: 1.04, tint: 0xf0f0ff, tintAmount: 0.05, vignette: 0.8 },
      boss: { saturation: 0.98, exposure: 0.94, tint: 0xc8e8ff, tintAmount: 0.06, vignette: 1.35 },
      bossPhase3: { saturation: 1.06, exposure: 0.92, tint: 0xd8c8ff, tintAmount: 0.07, vignette: 1.45 },
    },
    kit: { ring: 'shelves', scatter: 'pages', glow: 'crystals', obstacle: 'crystal', hazard: 'glyph', raised: 'shelf' },
  },
  'biome.void_dimension': {
    scheme: { dominant: 0x3e3c4c, support: 0x2a2440, accent: 0xc8b0ff },
    light: {
      exposure: 1.0,
      sky: 0xb8b0e0,
      ground: 0x100c1c,
      hemiIntensity: 1.3,
      key: 0xf0ecff,
      keyIntensity: 2.6,
      keyOffset: [-12, 30, 10],
      rim: 0xc8b0ff,
      rimIntensity: 1.1,
      rimOffset: [16, 14, -18],
    },
    // Deeper drop and denser mist below the rooms: the floors read as islands in nothing.
    fog: { color: 0x241c3c, near: 46, far: 92, height: 0x3a2a6c, heightDensity: 0.16, heightFalloff: 0.9, heightTop: 0 },
    terrain: { groundY: -2.6, ground: 0x352a5a, groundVariation: 0.18, treeScale: 1.0, cliffShade: 0.3, wallOcclusion: 0.05 },
    grade: {
      contrast: 1.08,
      saturation: 0.86,
      lift: [0.014, 0.012, 0.022],
      gamma: [1.0, 1.0, 1.0],
      gain: [1.0, 0.99, 1.04],
      vignette: 0.36,
      vignetteSoftness: 0.55,
    },
    bloom: { strength: 0.72, strengthReduced: 0.48, radius: 0.5, threshold: 1.0 },
    materials: {
      // Obsidian shards: near-black violet, low saturation (the floor and the threads carry the value).
      canopy: { hue: [0.7, 0.78], sat: 0.12, light: [0.1, 0.17] },
      trunk: 0x1e1a28,
      // Obsidian obstacles (crystal kit, tinted dark).
      rock: 0x3a3650,
      stump: 0x40385a,
      // Floating rubble, inside the floor value band.
      grass: 0x5a5670,
      // Floor decals lean blue-grey so they stay well apart from the magenta-violet Null Rift pools.
      moss: 0x30364a,
      dirt: 0x383c50,
      leafLitter: 0x3c4054,
      paving: 0x55536a,
      // Pale violet threads, far from the hero's cyan and the gold of pickups.
      decorGlow: 0xc8b0ff,
      decorGlowIntensity: 0.45,
      doorBody: 0x0a0810,
      doorGlow: 0xd8c8ff,
      doorGlowIntensity: 0.7,
      hazardTile: 0x2a0e30,
      hazardEdge: 0xff4f8e,
      hazardSpike: 0x2a2050,
    },
    moods: {
      explore: NEUTRAL_MOOD,
      combat: { saturation: 1.02, exposure: 0.97, tint: 0xe0d8ff, tintAmount: 0.05, vignette: 1.2 },
      cleared: { saturation: 1.05, exposure: 1.04, tint: 0xf4f0ff, tintAmount: 0.05, vignette: 0.8 },
      boss: { saturation: 0.95, exposure: 0.94, tint: 0xd8d0ff, tintAmount: 0.06, vignette: 1.3 },
      bossPhase3: { saturation: 0.9, exposure: 0.92, tint: 0xe8e0ff, tintAmount: 0.08, vignette: 1.38 },
    },
    kit: { ring: 'shards', scatter: 'rubble', glow: 'crystals', obstacle: 'crystal', hazard: 'rift' },
  },
  'biome.prison_heart': {
    // Dark plum woven floor under a warm key, wound-thread spools on the ring, and the Weave's stolen threads glowing a
    // pale weave-green: far from the hero's cyan, the gold of pickups and the magenta rim of hostile projectiles.
    scheme: { dominant: 0x4a3a46, support: 0x2a1c2a, accent: 0xb8ffc8 },
    light: {
      exposure: 1.0,
      sky: 0xe0c8d8,
      ground: 0x140a12,
      hemiIntensity: 1.25,
      key: 0xffe2b0,
      keyIntensity: 2.5,
      keyOffset: [-12, 30, 10],
      rim: 0xb8ffc8,
      rimIntensity: 1.0,
      rimOffset: [16, 14, -18],
    },
    fog: { color: 0x21182d, near: 46, far: 92, height: 0x42304e, heightDensity: 0.6, heightFalloff: 0.9, heightTop: 0 },
    terrain: { groundY: -2.4, ground: 0x3b2c3b, groundVariation: 0.18, treeScale: 1.0, cliffShade: 0.3, wallOcclusion: 0.05 },
    grade: {
      contrast: 1.07,
      saturation: 0.9,
      lift: [0.018, 0.012, 0.016],
      gamma: [1.0, 1.0, 1.0],
      gain: [1.03, 0.99, 1.0],
      vignette: 0.36,
      vignetteSoftness: 0.55,
    },
    bloom: { strength: 0.7, strengthReduced: 0.46, radius: 0.5, threshold: 1.0 },
    materials: {
      // Spool flanges: dark plum lacquer (the thread bands carry the green).
      canopy: { hue: [0.76, 0.84], sat: 0.18, light: [0.12, 0.2] }, // violet-plum spools: kept ≥ 38° off the hostile magenta
      trunk: 0x24161f,
      rock: 0x4a3a4a,
      stump: 0x4c3a48,
      grass: 0x5a4a58,
      // Thread dust on the floor leans grey-green and olive, well apart from the plum hazard and its coral edge.
      moss: 0x34423a,
      dirt: 0x3c4036,
      leafLitter: 0x44402e,
      paving: 0x5e4c5a,
      decorGlow: 0xb8ffc8,
      decorGlowIntensity: 0.42,
      doorBody: 0x120a10,
      doorGlow: 0xc8ffd8,
      doorGlowIntensity: 0.7,
      hazardTile: 0x2a1830,
      hazardEdge: 0xff5a4a,
      hazardSpike: 0x3a2040,
    },
    moods: {
      explore: NEUTRAL_MOOD,
      combat: { saturation: 1.02, exposure: 0.97, tint: 0xffe8f0, tintAmount: 0.05, vignette: 1.2 },
      cleared: { saturation: 1.05, exposure: 1.04, tint: 0xf0fff4, tintAmount: 0.05, vignette: 0.8 },
      boss: { saturation: 0.95, exposure: 0.94, tint: 0xffe0ec, tintAmount: 0.06, vignette: 1.3 },
      bossPhase3: { saturation: 0.9, exposure: 0.92, tint: 0xffd8e8, tintAmount: 0.08, vignette: 1.38 },
    },
    kit: { ring: 'spools', scatter: 'rubble', glow: 'crystals', obstacle: 'block', hazard: 'pool', raised: 'threads' },
  },
  'biome.hearth': {
    // The Weavers' Hearth (spec H3b): warm stone under a low amber key, a colonnade at the pocket's rim, and the
    // Weave's lilac in the candle flames and the rim light: away from the hero's cyan, the pickup gold and the
    // hostile magenta. The hearth fire, the props and the two NPCs come from HEARTH_LOOK (render/hearthView.ts).
    scheme: { dominant: 0x4a4238, support: 0x2c2430, accent: 0xffb45c },
    light: {
      exposure: 1.0,
      sky: 0xd8c8c0,
      ground: 0x1a1410,
      hemiIntensity: 1.3,
      key: 0xffd2a0,
      keyIntensity: 2.6,
      keyOffset: [-12, 30, 10],
      rim: 0xb8a8ff,
      rimIntensity: 1.0,
      rimOffset: [16, 14, -18],
    },
    fog: { color: 0x201d27, near: 46, far: 92, height: 0x41354d, heightDensity: 0.55, heightFalloff: 0.9, heightTop: 0 },
    terrain: { groundY: -2.4, ground: 0x393330, groundVariation: 0.18, treeScale: 1.0, cliffShade: 0.3, wallOcclusion: 0.05 },
    grade: {
      contrast: 1.06,
      saturation: 0.94,
      lift: [0.016, 0.012, 0.018],
      gamma: [1.0, 1.0, 1.0],
      gain: [1.04, 1.0, 0.96],
      vignette: 0.34,
      vignetteSoftness: 0.55,
    },
    bloom: { strength: 0.65, strengthReduced: 0.42, radius: 0.5, threshold: 1.0 },
    materials: {
      // Colonnade stone: warm grey-brown, darker than the plaza floor.
      canopy: { hue: [0.06, 0.1], sat: 0.16, light: [0.16, 0.24] },
      trunk: 0x2e2420,
      rock: 0x5a4a3a,
      stump: 0x524638,
      grass: 0x5e6a40,
      moss: 0x3e4a3a,
      dirt: 0x4a4a36,
      leafLitter: 0x3c3a2c,
      paving: 0x5e544a,
      decorGlow: 0xb49cff,
      decorGlowIntensity: 0.42,
      doorBody: 0x120e10,
      doorGlow: 0xffc890,
      doorGlowIntensity: 0.7,
      hazardTile: 0x2a1830,
      hazardEdge: 0xff5a4a,
      hazardSpike: 0x3a2040,
    },
    moods: {
      explore: NEUTRAL_MOOD,
      combat: NEUTRAL_MOOD,
      cleared: NEUTRAL_MOOD,
      boss: NEUTRAL_MOOD,
      bossPhase3: NEUTRAL_MOOD,
    },
    kit: { ring: 'pillars', ringDensity: 0.35, scatter: 'grass', glow: 'candles', obstacle: 'block', hazard: 'pool' },
  },
};

/** Look for a biome; unimplemented biomes fall back to the Forgotten Forest until they are art-directed. */
export function biomeLook(biomeId: string): BiomeLook {
  return BIOME_LOOK[biomeId] ?? BIOME_LOOK['biome.forgotten_forest'];
}

/**
 * The hero select stage (spec HUB_AND_PROGRESSION D12): a dark hall lit from above, so the heroes, their accent
 * rims and the pedestal rings carry the frame. Only light, fog, grade and bloom are read (no floor is generated).
 */
export const SELECT_STAGE_LOOK: BiomeLook = {
  ...BIOME_LOOK['biome.forgotten_forest'],
  scheme: { dominant: 0x10131c, support: 0x2a2f3c, accent: 0x7cf3ff },
  light: {
    exposure: 1.0,
    sky: 0x8a96b8,
    ground: 0x141824,
    hemiIntensity: 0.95,
    key: 0xffe2bc,
    keyIntensity: 3.1,
    keyOffset: [-6, 26, 7],
    rim: 0x8fb4ff,
    rimIntensity: 1.4,
    rimOffset: [12, 12, -16],
  },
  fog: { color: 0x07080f, near: 52, far: 96, height: 0x0b0e17, heightDensity: 0, heightFalloff: 1, heightTop: -2 },
  grade: { contrast: 1.06, saturation: 0.96, lift: [0.01, 0.012, 0.02], gamma: [1, 1, 1.02], gain: [1.02, 1, 0.98], vignette: 0.42, vignetteSoftness: 0.5 },
  bloom: { strength: 0.6, strengthReduced: 0.4, radius: 0.5, threshold: 1.0 },
  moods: { explore: NEUTRAL_MOOD, combat: NEUTRAL_MOOD, cleared: NEUTRAL_MOOD, boss: NEUTRAL_MOOD, bossPhase3: NEUTRAL_MOOD },
};

/**
 * The hero on the equipment screens (render/heroFigure.ts): height shown and looked at (shares of the hero's), tilt of the camera and
 * turn of the hero (rad), one push of the turn button, where the lights stand, how much stronger the back light is, the ground behind.
 */
export const HERO_FIGURE = { tall: 1.12, middle: 0.47, pitch: 0.16, yaw: 0.42, quarter: Math.PI / 2, drag: 0.012, turnRate: 9, key: [-3, 5, 6], back: [3.5, 4, -5], rim: 1.5, ground: 0x14121c } as const;

// ------------------------------------------------------------------ the Weavers' Hearth (spec H3b)
/**
 * The seams' gates (docs/visual-overhaul/HUB_REDESIGN.md §2), by target. `color`: the gate's light, its window's rim
 * and its thread on the plaza; seven hues that stay apart from each other. `cell`: its picture in the window atlas.
 * `art`: the part of the biome's painted scene seen through it (center and width, share of the picture's width).
 * `top`: where the lantern lines are tied (m).
 */
export const SEAM_GATES = {
  'biome.forgotten_forest': { color: 0x9dff5c, cell: 0, art: { x: 0.695, w: 0.31 }, top: 3.5 },
  'biome.abyssal_catacombs': { color: 0x58d8e8, cell: 1, art: { x: 0.672, w: 0.31 }, top: 3.7 },
  'biome.crimson_citadel': { color: 0xff3a4a, cell: 2, art: { x: 0.675, w: 0.31 }, top: 3.9 },
  'biome.arcane_ruins': { color: 0xffd27a, cell: 3, art: { x: 0.675, w: 0.31 }, top: 3.6 },
  'biome.void_dimension': { color: 0xb468ff, cell: 4, art: { x: 0.71, w: 0.31 }, top: 3.7 },
  'biome.prison_heart': { color: 0x3cffae, cell: 5, art: { x: 0.675, w: 0.31 }, top: 3.9 },
  'seam.traversal': { color: 0xe6dcff, cell: 6, art: null, top: 3.7 },
} as const satisfies Record<string, { color: Hex; cell: number; art: { x: number; w: number } | null; top: number }>;

/** Light of the windows and of the threads in the plaza. `sealed`: what is left of it while a seam is shut. */
export const SEAM_WINDOW = { rim: 0.78, world: 0.62, sealed: 0.3, flow: 0.2, thread: 0.75, threadSealed: 0.16, pool: 0.34 } as const;

/**
 * Set pieces of the Weavers' Hearth (render/hearthView.ts). Prop albedos sit in the environment props band, so the
 * hero and the two NPCs read above them; the hearth fire and the seam veils glow under the door cap and the NPCs'
 * small glows under the decor cap, all below the bloom threshold that magic reaches, and they breathe through the
 * `hearthFire` / `seamVeil` / `decorGlow` pulses (steady with "Reduce flashing"). Tests: tests/hub.test.ts.
 */
export const HEARTH_LOOK = {
  props: { wood: 0x5a4030, woodDark: 0x3a2a22, iron: 0x2e2a2c, stone: 0x5e544a, cloth: 0x5a3a48, canvas: 0x6a5040, brass: 0x6a5440 },
  /** The hearth fire's flames: their brightness at the foot. */
  fire: { flameIntensity: 0.78 },
  /** Garrow Vane, the Threadsmith: soot-dark leathers, heavy forearms, a lilac coil of prison thread on the anvil. */
  garrow: { skin: 0x8a6a56, apron: 0x3a2a22, shirt: 0x8a7c6a, hair: 0x2a2020, hammer: 0x3a3438, thread: 0xb49cff, threadIntensity: 0.48 },
  /** Sel Marrow, the Echo Peddler: layered plum robes, a wide hat hung with small jars of echoes. */
  sel: { robe: 0x4a3a52, robeInner: 0x7e6e58, hat: 0x2c2430, skin: 0x9a7a66, jar: 0xd8ccff, jarIntensity: 0.45 },
  /** The NPCs' rim (actor shader): a warm, friendly rim, apart from the enemies' blue and the hostile magenta. */
  npcRim: { color: 0xffd8a8, strength: 0.5 },
  /** Draw calls the Hearth's set pieces may add to a frame (furniture and gates, windows, threads, flames, two turning pieces, both NPCs). */
  maxDraws: 18,
  /**
   * The menu backdrop (spec D14): the camera leaves the hero at the arrival and slowly loops around the middle of the
   * stations, `radius` tiles out, once per `period` seconds, so the seams, the forge, the stall and the Hall each come
   * into view. `startAngle` (radians, in the floor plane) points the first view toward screen up-right, where the seams
   * arc; the loop then turns toward the stall. With reduced motion the view holds that first framing.
   */
  backdrop: {
    radius: 3, period: 60, startAngle: -Math.PI / 2,
    /** The chosen hero waits by the fire (floor tiles, radians), and the camera comes this much closer than in play. */
    hero: { x: 17.6, y: 14.9, facing: Math.PI * 0.3 }, zoom: 1.25,
  },
} as const;

/** The light of a seam's gate (SEAM_GATES), or the Traversal's pale one. */
export function seamVeilColor(target: string): Hex {
  return SEAM_GATES[target as keyof typeof SEAM_GATES]?.color ?? 0xe6dcff;
}

// ------------------------------------------------------------------ actors
export const ACTOR_LOOK = {
  /** Fresnel rim on every actor (player uses its accent, enemies a cool neutral), added as emission. */
  /** `start`: rim begins where the surface turns this far from the view (1 − N·V); only grazing faces glow. */
  /** `ownColor`: how far the edge of a body with painted relief takes that body's own color (raised by `ownGain`: cloth is darker than light). */
  rim: { enemyColor: 0xa9c4ff, start: 0.5, enemyStrength: 0.55, playerStrength: 0.9, eliteColor: 0xffd27a, ownColor: 0.75, ownGain: 1.6 },
  /**
   * Stylized light ramp mixed into the direct diffuse term: a soft two-band step keeps flat-shaded
   * low-poly forms graphic, and the shadow band floor lifts the dark side so silhouettes never sink.
   */
  ramp: { mix: 0.55, shadowLevel: 0.32, threshold: 0.28, softness: 0.1 },
  /** Bosses have none: they take continuous hits from held casts, so their body would blink (see `struck`). */
  hitFlash: { duration: 0.1, intensity: 0.6 },
  /**
   * The sign of a blow on a boss: its weave opens in veins where it was struck (`radius` m, times the body's), holds and
   * closes. Blows that follow within `hold` keep it open, so a held spell never makes it blink. `open`: a plain blow; a
   * critical adds `crit`. `follow`: how fast it moves to a new place (per second).
   */
  struck: { radius: 0.95, hold: 0.3, close: 0.4, open: 0.6, crit: 0.4, follow: 10, hdr: 5, reduced: 0.5 },
  /** Painted (sculpted) creatures multiply hit flash and status tint by their own colors times this. */
  paintedFlash: 1.8,
  /** Status shows as a rim tint plus a moving band pattern; the base albedo stays visible. */
  status: { rimStrength: 0.9, bodyTint: 0.06, patternScale: 6, bandStrength: 0.22 },
  dissolve: { spawnTime: 0.8, deathTime: 0.45, edgeWidth: 0.08, edgeHdr: 2.4, noiseScale: 3.2, deathSink: 0.35 },
  /** Contact shadow under every actor (blob), scaled by radius. */
  contactShadow: { opacity: 0.42, scale: 1.2 },
  /** Hero proportions: the player reads one notch bigger than a same-radius enemy. */
  playerScale: 1.08,
  /** Bodies with painted relief are lit by a point light as if it were at least this far (m): the hero's own light hangs just over the head. */
  nearestLight: 2.4,
  /**
   * The warm point light that follows the player (readability, art bible §6). It hangs `height` m up, or
   * `headClearance` m over a taller hero's head (an authored model), its intensity raised by (h / height)² so the
   * light pool on the floor under the hero keeps its brightness: a light at the head blew the hood out to white.
   */
  playerLight: { intensity: 6, distance: 7, decay: 2, height: 2.2, headClearance: 0.35 },
} as const;

/** Procedural animation (art bible §9). Curves: `render/procAnim.ts`. Seconds, radians, scale fractions. */
export const ANIMATION = {
  breath: { hz: 0.3, amplitude: 0.02 },
  lean: { perSpeed: 0.03, perAccel: 0.004, max: 0.22, response: 10 },
  squash: { amount: 0.12, attack: 0.08, recover: 0.12, bossScale: 0.5 },
  attack: { crouch: 0.1, stretch: 0.08 },
  cast: { raise: 0.05, hold: 0.06, release: 0.14, handLift: 0.32, handReach: 0.2, recoil: 0.08 },
  /**
   * Hearth NPC idles (spec H3b, render/hearthView.ts). Garrow Vane's hammer: a slow lift, a hold, a fast strike and a
   * rest (seconds; arm angles in radians about the shoulder). Sel Marrow: a slow sway, swinging jars on her hat and
   * an offering gesture of the free arm.
   */
  hearth: {
    lift: 1.35, hold: 0.25, strike: 0.15, rest: 0.65, armRest: -0.75, armRaised: -2.6,
    swayHz: 0.16, swayAngle: 0.045, jarHz: 0.42, jarAngle: 0.16, gestureHz: 0.11, gestureAngle: 0.55,
    /** Turns of the wheel over the fire and of the rings over the Star Table (rad/s). */
    wheelTurn: 0.22, armillaryTurn: 0.3,
  },
} as const;

/** Level composition (art bible §6.4). Planner: `render/composition.ts`. Distances in tiles. */
export const COMPOSITION = {
  /** Worn flagstone strips from each room's center to its doors. */
  paths: { worn: 0.72, stonesPerCell: 2, size: [0.3, 0.44] as Vec2, jitter: 0.14 },
  /** Square flagstone plaza at the center of these room types (never a ring: rings read as telegraphs). */
  plaza: { halfSize: 2, fill: 0.62, roomTypes: ['combat', 'elite', 'treasure', 'shop', 'event', 'start'] as readonly string[] },
  /** No paving or decor this close to a door tile. */
  doorKeepout: 1.5,
  /** Pebble clusters at wall bases frame the arena. */
  edge: { chance: 0.3, pebbles: [2, 4] as Vec2, size: [0.07, 0.16] as Vec2 },
  /** Grass thins toward the room center so the fight area stays clean (multiplier at the center). */
  centerClear: { radius: 3.5, grassAtCenter: 0.3 },
  /** The Weavers' Hearth: no decor this close to a station's prompt or the arrival (worn paths lead to each station). */
  hub: { keepout: 1.5, /** Half width kept clear along the inlaid threads. */ inlay: 0.35 },
} as const;

/**
 * Status overlays (art bible §6): color, band motion (world units per second, negative falls) and a
 * priority (highest shown when several are active). Identity is the color plus the motion, so two
 * statuses that share a hue (stunned / shocked) still differ.
 */
export interface StatusOverlay { color: Hex; bandSpeed: number; priority: number }
export const STATUS_OVERLAY: Record<StatusId, StatusOverlay> = {
  frozen: { color: 0x8fe8ff, bandSpeed: 0, priority: 13 },
  stunned: { color: 0xfff35c, bandSpeed: 0, priority: 12 },
  burning: { color: 0xff6a1f, bandSpeed: 1.6, priority: 11 },
  shocked: { color: 0xfff35c, bandSpeed: 3, priority: 10 },
  poisoned: { color: 0x8cff3a, bandSpeed: 0.5, priority: 9 },
  bleeding: { color: 0xe0123f, bandSpeed: -0.8, priority: 8 },
  cursed: { color: 0x7b4dff, bandSpeed: -0.4, priority: 7 },
  vulnerable: { color: 0xff8a3d, bandSpeed: 0.3, priority: 6 },
  marked: { color: 0xc77dff, bandSpeed: 0.2, priority: 5 },
  exposed: { color: 0xfff1c1, bandSpeed: 0.2, priority: 4 },
  rooted: { color: 0x3ddc84, bandSpeed: -0.3, priority: 3 },
  heavy: { color: 0x4b6bff, bandSpeed: -1, priority: 2 },
  chilled: { color: 0x6fd8ff, bandSpeed: 0.15, priority: 1 },
};

// ------------------------------------------------------------------ environment shaders
/**
 * Wind on foliage (vertex sway, amplitude grows with height above the plant base) and procedural
 * floor decals (atlas generated in code at load, no texture files).
 */
export const ENVIRONMENT = {
  wind: { speed: 1.1, canopyAmplitude: 0.12, grassAmplitude: 0.05, wavelength: 7 },
  decals: {
    /** Chance per floor tile (away from walls the moss chance halves). */
    density: 0.14,
    atlasSize: 256,
    /** Moss, dirt, leaf litter, cracked stone: tinted by the biome materials. */
    opacity: 0.55,
    sizeMin: 0.7,
    sizeMax: 1.6,
  },
  /** Hazard border line (audit R6): a value step plus an edge strip so hazards read without hue. */
  hazardEdge: { width: 0.07, height: 0.03, intensity: 0.6 },
  /**
   * Chunk culling of the floor's static meshes (W3a, render/chunkCuller.ts): ground chunks of `chunkSize` tiles,
   * bounds widened by `margin` tiles (longer than the longest static shadow: a 1.9 m block under the steepest key
   * light throws about 1 m), only for meshes of at least `minInstances` instances (smaller ones are not worth it).
   */
  culling: { chunkSize: 8, margin: 2, minInstances: 48 },
  /**
   * Dressing of the obstacles a room shape places (World Evolution W3b, src/world/roomShapes.ts). Forest groves
   * and ridges are sculpted (render/kits/forestKit.ts). Every piece stays at or below 1.6 m so it never hides an actor
   * behind it for long in the iso view (walls are the only taller blockers).
   */
  shapeProps: {
    root: { yawJitter: 0.12 },
  },
  /**
   * The Unraveler's chasm (Tile.Rift): an unlit near-black cover (a hole at any light level, under every overlay:
   * blob shadows 0.02, telegraphs 0.045) and pale thread rims, cooler and dimmer than the damage-hazard edge.
   */
  rift: { cover: 0x020104, coverY: 0.012, edge: 0xd8c8ff, edgeIntensity: 0.55, edgeWidth: 0.06, edgeHeight: 0.035 },
  /**
   * The Void rift (C7c): a jagged pale-violet seam (Your Echo's rim color) down the middle block of the secret wall
   * that hides it, so a rift floor reads apart from an ordinary secret wall. Steady (no pulse); at the hazard-edge cap (1.1), below magic.
   */
  /** Sealed-door rune frame (audit R3): dark body, glow only on thin edges. */
  door: { bodyOpacity: 0.78, bodyEmissive: 0.08, frameWidth: 0.07, height: 1.7 },
} as const;

// ------------------------------------------------------------------ feedback tiers (Phase 6)
/** Tiers of an offer: the sigil rarities (relics map onto them, see `rewardTier` in render/entities). */
export type RewardTier = Rarity;

/**
 * Feedback tiers (art bible §8.2, combat-feel-designer): camera trauma, directional camera kick (meters) and
 * chromatic aberration per event tier, routed through `WorldView.feedback`. Hit stop stays in `FEEL` (sim side).
 * Mechanic-specific beats of a boss (a wall landing, a throne falling) keep their own trauma next to their effect.
 */
export const FEEDBACK = {
  tiers: {
    kill: { trauma: 0.08, kick: 0.06, aberration: 0 },
    eliteKill: { trauma: 0.25, kick: 0.14, aberration: 0.35 },
    bossKill: { trauma: 0.8, kick: 0.3, aberration: 1 },
    /** Trauma 0 here: the sim's `shake` event already scales it with the damage (0.15 + damage / 60, at most 0.5). */
    playerHurt: { trauma: 0, kick: 0.22, aberration: 0.3 },
    /** The axe on the ground: at the end of its sequence, and gathered. */
    axeSlam: { trauma: 0.14, kick: 0, aberration: 0 },
    axeHeavy: { trauma: 0.28, kick: 0, aberration: 0 },
    bossPhase: { trauma: 0.7, kick: 0, aberration: 1 },
  },
  /** Camera kick: critically damped spring (out fast, back in about 0.3 s); the sum is clamped. */
  kick: { stiffness: 260, damping: 32, max: 0.35 },
  /**
   * The player's hit flash (KZS-034): short and capped so lit albedo + flash stays under the bloom threshold
   * (1.0); the red vignette and sparks carry the hurt. Off under Reduce flashing.
   */
  playerFlash: { duration: 0.06, peak: 0.4 },
  /** Death pop: lurch along the killing blow, a short swell, sparks thrown along the blow, rising soul motes. */
  death: {
    lurch: 0.25, swell: 0.12, swellTime: 0.08,
    kill: { sparks: 18, motes: 2, ring: 0 },
    eliteKill: { sparks: 28, motes: 4, ring: 1.6 },
    /** Three bursts over `bossBurstSpan` seconds, then a large ring. */
    bossKill: { sparks: 56, motes: 4, ring: 4.5, bursts: 3 },
    bossBurstSpan: 0.9,
    /** Trauma added by each later boss burst (0, 0.45, 0.9 s: 2.2 Hz, particles only, under the §11 flash limit). */
    bossBurstTrauma: 0.25,
    /** A boss dissolves over this long (others use `ACTOR_LOOK.dissolve.deathTime`). */
    bossDissolve: 1.1,
    moteColor: 0xe8f4ff,
  },
  /**
   * What is offered on a pedestal: rays behind it and splinters around it, more with the tier (shape, not color only),
   * the language of a prize out of a chest (docs/loot-overhaul/). A legendary offer has its own entrance.
   */
  offer: {
    /** Reach of the rays (meters). */
    rays: { common: 0.34, uncommon: 0.48, rare: 0.62, epic: 0.78, legendary: 0.98 } as Record<RewardTier, number>,
    shards: { common: 0, uncommon: 2, rare: 4, epic: 6, legendary: 9 } as Record<RewardTier, number>,
    opacity: 0.55,
    /** Spawn burst per tier (particles at density 1). */
    burst: { common: 14, uncommon: 20, rare: 28, epic: 36, legendary: 48 } as Record<RewardTier, number>,
    legendaryGather: 0.5,
    /** Small shake and ring when the legendary gather bursts. */
    legendaryTrauma: 0.15,
    legendaryRing: 1.4,
  },
  /** Room cleared relief beat: motes over the room and a puff at each door (no floor ring: rings are telegraphs). */
  cleared: { motes: 36, moteColor: 0xffe6a8, doorPuff: 10, doorColor: 0xcdb98e },
  /** Boss title card (seconds); the simulation and the player's control never stop. */
  bossCard: { fadeIn: 0.3, introHold: 1.85, maxIntro: 2.2, phaseHold: 1.1, fadeOut: 0.35, bars: 0.07 },
  /** Boss intro camera pull toward the boss room center. */
  bossPull: { fraction: 0.35, max: 4 },
  /** The rest of the fight: share of the way to the boss (at most `max` m), look-ahead left, the share of the screen
   *  height the boss bar may take (the boss's head stays below it), and how fast it follows and fades in (1/s). */
  bossFrame: { fraction: 0.5, max: 5, clearLine: 0.14, lookAhead: 0.2, sharpness: 3, ease: 2.2 },
} as const;

/**
 * Metres of height the camera shows, by the player's choice, and in every fight against a boss. In a
 * fight the picture leans toward the middle of the room (`fraction` of the way, at most `max` m), so that a hero with
 * their back to a wall sees the fight and not the wall. Measured over 691 attacks (2026-12-31): at 14.5 m without the lean
 * 1.2 % begin outside the picture, with it 0.4 %, each marked at the edge; nearer than `near` too many do. `ease`: 1/s.
 */
export const CAMERA_VIEW = { near: 13, normal: 14.5, far: 18, boss: 18, ease: 1.8, lean: { fraction: 0.35, max: 3.5, ease: 1.6 } } as const;
export const CAMERA_DISTANCES = ['near', 'normal', 'far'] as const;
export type CameraDistance = (typeof CAMERA_DISTANCES)[number];

// ------------------------------------------------------------------ VFX budgets
/**
 * Particle budgets per event tier and HDR caps. Near-white colors bloom far more than saturated
 * ones, so their HDR multiplier is capped lower (see `cappedHdr`).
 */
export const VFX = {
  hdr: { nearWhiteMax: 1.4, saturatedMax: 2.6, nearWhiteSaturation: 0.35 },
  /**
   * Per-event particle budgets at density 1 and maximum lifetimes (art bible §8.1). The specs in
   * `data/spellVfx.ts` must fit inside them (`tests/spell-vfx.test.ts`).
   */
  budget: {
    cast: { count: 8, life: 0.3 },
    impact: { count: 24, life: 0.6 },
    critStar: { count: 12, life: 0.3 },
    residue: { count: 4, life: 1.8 },
    reaction: { count: 60, life: 1.2 },
    trail: { life: 0.6 },
  },
  /** Residue emissions allowed per second (token bucket), so bullet storms can't evict reaction particles. */
  residuePerSecond: 40,
  reaction: { ringHdr: 1.5, labelMergeWindow: 0.4, labelMergeRadius: 3 },
  kill: { count: 22, size: 0.24, life: 0.55, speed: 5, hdr: 2 },
  spawnPortal: { count: 20, size: 0.24, hdr: 1.8 },
  /** Hard cap of live particles per quality preset. */
  particleCap: { low: 2500, medium: 4500, high: 6000, ultra: 8000 },
  /** Multiplies every event's particle count per preset. */
  density: { low: 0.5, medium: 0.8, high: 1, ultra: 1.2 },
} as const;

/** HDR multiplier for a VFX color, capped by how close to white the color is. */
export function cappedHdr(hex: Hex, wanted: number): number {
  const { s } = hueSat(hex);
  const lum = relativeLuminance(hex);
  const nearWhite = s < VFX.hdr.nearWhiteSaturation || lum > 0.75;
  return Math.min(wanted, nearWhite ? VFX.hdr.nearWhiteMax : VFX.hdr.saturatedMax);
}

const hdrCapCache = new Map<number, number>();
/**
 * Same cap as `cappedHdr`, memoized per color for hot paths (projectiles every frame, every hit): no
 * allocation after the first lookup of a color. The color set is small (elements, reactions, actors).
 */
export function hdrFor(hex: Hex, wanted: number): number {
  let cap = hdrCapCache.get(hex);
  if (cap === undefined) {
    cap = cappedHdr(hex, Infinity);
    hdrCapCache.set(hex, cap);
  }
  return Math.min(wanted, cap);
}

// ------------------------------------------------------------------ post-processing
/**
 * Final pass (tonemap → grade → vignette → reactive chromatic aberration) and mood blending.
 * Aberration is an edge-only radial offset in UV units at the screen corner; the screen center
 * never shifts, so aim and telegraphs stay crisp. "Reduce flashing" turns it off entirely.
 */
export const POST = {
  /** Reactive kicks: `reaction` here; kills, the player's hurt and boss phases read theirs from `FEEDBACK.tiers`. */
  aberration: { maxOffset: 0.0045, decayPerSecond: 3.5, reaction: 0.45 },
  /** Seconds for the grade to blend into a new room mood. */
  moodBlendTime: 1.2,
  /** How long the "cleared" relief mood holds after a room is won, before returning to explore. */
  clearedMoodTime: 5,
} as const;

// ------------------------------------------------------------------ UI
/** Mirrors the CSS custom properties in src/ui/styles.css (a test keeps them in sync). */
export const UI_TOKENS = {
  color: {
    bg: 0x07080f,
    surface: 0x0e1120,
    surface3: 0x1d2240,
    text: 0xecf0fa,
    muted: 0xa3acc6,
    faint: 0x858ea9,
    accent: 0x7cf3ff,
    gold: 0xffd36b,
    danger: 0xff4d6d,
  },
  /** One-shot durations: hover and focus, screen transitions, exits and one-shot pulses, title reveals, card stagger, and the slow
   *  settling of a full-screen painting. */
  motionMs: { fast: 120, normal: 220, slow: 400, reveal: 1200, stagger: 80, scene: 14000 },
  /** Entrance easing (decelerating) and the symmetric easing of looping animations. */
  ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  easeLoop: 'cubic-bezier(0.45, 0, 0.55, 1)',
  /** Periods (s) of every looping UI animation. None is under 1/3 s, the flash limit of ART_BIBLE §11. */
  loops: { legend: 2.4, sever: 1.4, lowHp: 1.1, held: 0.9, thread: 1.8, rays: 60 },
  /** Type scale in rem (ART_BIBLE §10.1): every font size in styles.css is one of these, or a clamp() from them. */
  type: { caption: 0.72, small: 0.85, body: 1, lead: 1.15, h3: 1.3, h2: 1.6, title: 2, display: 3.4 },
  /** Spacing grid in rem: every gap and padding is one of these steps (index = --sp-N), or 0. */
  space: [0.125, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4],
  /**
   * Root size: 1 rem = rootPx at referenceHeight and 100% UI scale, following the window height within
   * [minFit, maxFit], times the UI scale (80–150%). Never under minRootPx, so a caption stays ≥ minTextPx
   * (Steam Deck legibility guideline: 9 px at 1280×800).
   */
  scale: { rootPx: 18, referenceHeight: 1080, minFit: 0.74, maxFit: 2.2, minRootPx: 12.5, minTextPx: 9, uiMin: 0.8, uiMax: 1.5 },
  /** Focus ring: a dark gap, then the accent ring (px). */
  focus: { gapPx: 2, ringPx: 2 },
  /**
   * Menu backdrop framing: where the hero stands across the visible width (0.5 = centered), in the free part of
   * each screen — right of the menu column, and between the hero list and the detail panel on character select.
   * The camera eases between the two (exponential, `sharpness` per second).
   */
  framing: { menu: 0.7, chars: 0.36, sharpness: 3.5 },
  /** Minimum WCAG contrast: body text 4.5:1, large text (≥ 24 px or ≥ 18.7 px bold) 3:1. */
  contrast: { body: 4.5, large: 3 },
  /** Hero select stat bars: the lowest hero's bar keeps this fill, so no bar ever reads as empty (the number sits next to it). */
  statBar: { floor: 0.12 },
} as const;

/**
 * The 3D hero select (`render/heroLineup.ts`, spec HUB_AND_PROGRESSION D12): six pedestals in a shallow arc along
 * the camera's screen-right axis, the focused hero framed where the old select framed it, under a soft light beam.
 * Locked heroes stand as dark stone statues with a pale outline (never just greyed out).
 */
export const HERO_LINEUP = {
  /** Meters between pedestals along screen-right, and how far each step from the middle pushes a pedestal back. */
  spacing: 2.7,
  arc: 0.32,
  pedestal: { radiusTop: 0.95, radiusBottom: 1.12, height: 0.45, sides: 6, color: 0x4a4c56, mottle: 0x2c2d38, dust: 0x6e675c, ringIntensity: 0.85, ringWidth: 0.016, lockedRing: 0x3a3f4c },
  /** Statue look of a locked hero: stone body and a pale inverted-hull outline. */
  statue: { stone: 0x464a55, outline: 0x9aa4b8 },
  floor: { radius: 18, color: 0x0d1017, thread: 0x7cf3ff, threadOpacity: 0.1, threadRadii: [4.2, 9.5] as readonly number[] },
  /**
   * The light beam over the focused hero: additive, fading out toward its top, below the bloom threshold, eased
   * in (never a flash). Kept faint: at 0.14 it washed the hero out in front of it (H2 review).
   */
  beam: { height: 7, radiusTop: 0.7, radiusBottom: 1.7, behind: 0.45, opacity: 0.2, fadePerSecond: 3 },
  contactShadowOpacity: 0.38,
  zoom: 3.7,
  framing: UI_TOKENS.framing.chars,
  /** Meters the camera focus sits past the focused hero along the camera's forward axis: the hero stands lower on screen, above the card row. */
  drop: 0.5,
  /** Camera ease toward the focused hero (exponential, per second); cut instantly with reduced motion. */
  sharpness: 4.2,
  /** Models are authored facing +z; this yaw faces them to the isometric camera. */
  facingYaw: Math.PI / 4,
  /** The focused hero's greeting: a quarter turn toward the panel and a raised hand, once per focus. */
  gesture: { duration: 0.9, turn: 0.3, handLift: 0.42 },
} as const;
