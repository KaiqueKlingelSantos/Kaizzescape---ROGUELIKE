/**
 * Authored hero models (docs/characters/CHARACTER_ASSET_PIPELINE.md): one skinned glTF per hero, built by the
 * Blender scripts in `art/blender/`. A hero without an entry, or whose file fails to load or validate, keeps its
 * procedural model (`render/heroes.ts`). Budgets mirror the pipeline doc §9; the validator
 * (`render/heroAssetSpec.ts`) enforces them in `npm test` and before the game uses a file.
 */

/** The shared skeleton (pipeline doc §5): every hero file must carry these bones, by these names. */
export const SHARED_BONES: readonly string[] = [
  'root', 'hips', 'spine', 'chest', 'neck', 'head',
  'clavicle_L', 'upperarm_L', 'forearm_L', 'hand_L', 'thumb_01_L', 'thumb_02_L', 'index_01_L', 'index_02_L', 'fingers_01_L', 'fingers_02_L',
  'clavicle_R', 'upperarm_R', 'forearm_R', 'hand_R', 'thumb_01_R', 'thumb_02_R', 'index_01_R', 'index_02_R', 'fingers_01_R', 'fingers_02_R',
  'thigh_L', 'shin_L', 'foot_L', 'toe_L', 'thigh_R', 'shin_R', 'foot_R', 'toe_R',
];

/** Attachment points (pipeline doc §5): VFX and props hang from these, never from deforming bones. */
export const SOCKETS: readonly string[] = ['socket_hand_L', 'socket_hand_R', 'socket_back', 'socket_head', 'socket_hip'];

/**
 * Face shapes on LOD0 (animation guidelines §6). The expressions follow the clips; the blink is driven by code
 * through `blink_half` then `blink` (a straight morph of the whole lid turn would sink the lid into the eye).
 */
export const EXPRESSIONS = ['expr_determined', 'expr_hurt', 'expr_joy', 'expr_defeat', 'expr_surprise'] as const;
export type Expression = (typeof EXPRESSIONS)[number];
export const FACE_SHAPES: readonly string[] = ['blink', 'blink_half', ...EXPRESSIONS];

export interface HeroClipSpec {
  name: string;
  /** Base clips replace each other; overlays are additive on top of the base (animation guidelines §3). */
  layer: 'base' | 'overlay';
  loop: boolean;
  /** Seconds; the validator accepts ±1 frame at 30 fps. */
  length: number;
}

/** Clips every hero file must carry (animation guidelines §3). */
export const HERO_CLIPS: readonly HeroClipSpec[] = [
  { name: 'idle', layer: 'base', loop: true, length: 3.2 },
  { name: 'idle_flourish', layer: 'base', loop: false, length: 2.4 },
  { name: 'run', layer: 'base', loop: true, length: 0.6 },
  { name: 'dash', layer: 'base', loop: false, length: 0.32 },
  { name: 'death', layer: 'base', loop: false, length: 1.2 },
  { name: 'entrance', layer: 'base', loop: false, length: 1.4 },
  { name: 'select', layer: 'base', loop: false, length: 1.2 },
  { name: 'victory', layer: 'base', loop: false, length: 2.2 },
  { name: 'defeat', layer: 'base', loop: false, length: 2.0 },
  { name: 'cast', layer: 'overlay', loop: false, length: 0.3 },
  { name: 'strike', layer: 'overlay', loop: false, length: 0.34 },
  { name: 'hit', layer: 'overlay', loop: false, length: 0.3 },
];
export const REQUIRED_CLIPS: readonly string[] = HERO_CLIPS.map((c) => c.name);
/** Frames per second the clips are authored and sampled at. */
export const HERO_CLIP_FPS = 30;

export interface HeroAssetBudget {
  lod0Triangles: number;
  lod1Triangles: number;
  maxBones: number;
  maxMaterials: number;
  maxPaletteSize: number;
  /** Longest side of a sculpted hero's color and relief pictures, and of its matter picture (default: none allowed). */
  maxTextureSize?: number;
  maxMatterSize?: number;
  maxFileBytes: number;
}

export interface HeroAssetEntry {
  characterId: string;
  /** Short name used in file, mesh and material names (`<hero>_lod0`, `<hero>_body`, …). */
  hero: string;
  /** URL under the public folder. */
  url: string;
  /** Height of the model's top (health bar anchor), meters before the actor scale. */
  top: number;
  budget: HeroAssetBudget;
  /**
   * `'sculpted'` (docs/hero-overhaul/DIRECAO_ARTISTICA.md): the body wears three pictures baked from a sculpture
   * (color, relief, and matter = shade, roughness, metal). Without it, a palette of flat cells.
   */
  surface?: 'sculpted';
  /**
   * `'face'` (default): LOD0 carries the face shapes. `'veil'`: a faceless hero (pipeline doc §13.2); LOD0 carries
   * no shapes, and the clip's expression sets the glow of the `<hero>_eyes` material (the veil) instead.
   */
  face?: 'face' | 'veil';
  /** Share of the drawn edge light in play, for a hero whose colors are the colors of the floors (default: `sculpted.rim.play`). */
  rimPlay?: number;
  /** The rendered portrait (design guidelines §7), or none yet. */
  portrait?: HeroPortraitSpec;
}

/**
 * How a hero's portrait is framed (design guidelines §7, the roster's "Portrait" row): LOD0 in a held pose and
 * expression, seen from a three-quarter angle, lit by the portrait key light and by the hero's own prop from below.
 * `e2e/portraits.mjs` renders it through `portrait.html`; `tests/hero-portrait.test.ts` checks the file.
 */
export interface HeroPortraitSpec {
  /** Output PNG under the public folder. */
  url: string;
  /** The face in that picture, for the HUD's round medallion: center x, center y and side, as shares of the picture. */
  face: readonly [number, number, number];
  /** Held pose: a base clip at `t` seconds. */
  clip: HeroBaseClip;
  t: number;
  expression: Expression;
  weight: number;
  /** Camera yaw from straight in front of the hero, degrees (positive: the hero's left side). */
  yaw: number;
  /** Height of the frame's center and the frame's height, meters in model space (before the actor scale). */
  center: number;
  height: number;
  /** Socket or prop bone whose position carries the accent light (the prop that lights the face). */
  lightSocket: string;
}

/** Portrait output and lighting, shared by every hero (design guidelines §7). */
export const HERO_PORTRAIT = {
  /** Square PNG, transparent background. */
  size: 512,
  maxBytes: 400_000,
  /** Vertical field of view (degrees): long-lens, so the face is not distorted. */
  fov: 22,
  /** Warm key light from above, in front, on the camera's left (direction toward the light, camera space). */
  key: { color: 0xffe2bc, intensity: 2.4, dir: [-0.55, 0.75, 0.9] as const },
  /** Soft ambient so the shadow side keeps its form. */
  sky: 0x8a96b8,
  ground: 0x141824,
  hemiIntensity: 0.8,
  /**
   * Accent-colored point light at the light socket, offset toward the camera (m); lights the face from below. Kept
   * low: the socket sits a hand's width from the face, and a stronger light turned the skin green and the hand white.
   */
  under: { intensity: 0.25, distance: 0.9, decay: 2, forward: 0.12 },
  exposure: 1.0,
} as const;

export const HERO_ASSET_BUDGET: HeroAssetBudget = {
  lod0Triangles: 12_000,
  lod1Triangles: 5_000,
  maxBones: 64,
  maxMaterials: 3,
  maxPaletteSize: 256,
  maxFileBytes: 1_500_000,
};

/** A sculpted hero: the close-up model is seen by one hero at a time; the model of play stays near the old close-up. */
export const SCULPTED_HERO_BUDGET: HeroAssetBudget = {
  lod0Triangles: 34_000,
  lod1Triangles: 12_000,
  maxBones: 64,
  maxMaterials: 3,
  maxPaletteSize: 0,
  maxTextureSize: 1024,
  maxMatterSize: 512,
  maxFileBytes: 3_000_000,
};

export const HERO_ASSETS = {
  /** Seconds a run start waits for a hero file before it uses the procedural model for that run. */
  loadTimeout: 4,
  /**
   * Emissive intensities of the rebuilt materials (pipeline doc §7.2). The eyes peak under the bloom threshold
   * (animation guidelines §6): `eyesCast` × the brightest hero accent's luminance stays below it, with room for
   * the scene light on top (tested).
   */
  accentIntensity: 2.2,
  eyesRest: 0.3,
  eyesCast: 1.1,
  /** Body material roughness (the palette carries the color). */
  bodyRoughness: 0.78,
  /**
   * A sculpted hero's body. The scene has no surroundings to reflect, so full metal would turn black: `metalness` scales
   * what the picture says. `rim`: its share of the drawn edge light (`ACTOR_LOOK.rim`), which a painted surface needs less: hardly
   * any in a portrait, more in play, where it lifts the figure off a dark floor.
   */
  sculpted: { metalness: 0.45, relief: 1.0, shade: 0.7, rim: { close: 0.1, play: 0.45 }, accentIntensity: 1.7 },
  entries: [
    {
      characterId: 'char.kaizz', hero: 'kaizz', url: 'models/heroes/kaizz.glb', top: 2.0, budget: SCULPTED_HERO_BUDGET, surface: 'sculpted',
      // Roster §2.1: three-quarter bust, face lit from below by the forearm threads (the select pose raises them).
      portrait: { url: 'portraits/kaizz.png', face: [0.47, 0.39, 0.46], clip: 'select', t: 0.6, expression: 'expr_determined', weight: 0.4, yaw: 20,
        center: 1.6, height: 0.95, lightSocket: 'socket_hand_L' },
    },
    {
      characterId: 'char.brann', hero: 'brann', url: 'models/heroes/brann.glb', top: 2.25, budget: SCULPTED_HERO_BUDGET, surface: 'sculpted', rimPlay: 0.85,
      // Roster §2.2: three-quarter bust, half visor up, lit from the side by the lantern over his left shoulder.
      portrait: { url: 'portraits/brann.png', face: [0.49, 0.41, 0.46], clip: 'idle', t: 0, expression: 'expr_determined', weight: 0.5, yaw: 24,
        center: 1.72, height: 0.84, lightSocket: 'lantern_02' },
    },
    {
      characterId: 'char.vessa', hero: 'vessa', url: 'models/heroes/vessa.glb', top: 2.15, budget: SCULPTED_HERO_BUDGET, surface: 'sculpted',
      // Roster §2.3: near profile, the collar framing the face from behind, red light from the needle's eye along the thread.
      portrait: { url: 'portraits/vessa.png', face: [0.53, 0.35, 0.5], clip: 'idle', t: 0, expression: 'expr_determined', weight: 0.4, yaw: 65,
        center: 1.66, height: 0.74, lightSocket: 'thread_a' },
    },
    {
      characterId: 'char.orin', hero: 'orin', url: 'models/heroes/orin.glb', top: 2.15, budget: SCULPTED_HERO_BUDGET, surface: 'sculpted',
      // Roster §2.4: three-quarter bust, lenses down, the sphere's rings behind the head, lavender light from its core.
      portrait: { url: 'portraits/orin.png', face: [0.37, 0.6, 0.52], clip: 'select', t: 0.7, expression: 'expr_determined', weight: 0.4, yaw: 30,
        center: 1.65, height: 0.6, lightSocket: 'sphere_02' },
    },
    {
      characterId: 'char.sefa', hero: 'sefa', url: 'models/heroes/sefa.glb', top: 2.25, budget: SCULPTED_HERO_BUDGET, surface: 'sculpted',
      // Roster §2.5: three-quarter bust, the shaved head under the floating stone ring, the scarf rising behind; the
      // light comes from the head socket, under the ring's runes. She hovers, so the frame sits higher than the others'.
      portrait: { url: 'portraits/sefa.png', face: [0.52, 0.52, 0.46], clip: 'select', t: 0.7, expression: 'expr_joy', weight: 0.3, yaw: 30,
        center: 2.0, height: 0.72, lightSocket: 'socket_head' },
    },
    {
      characterId: 'char.ilune', hero: 'ilune', url: 'models/heroes/ilune.glb', top: 2.25, budget: SCULPTED_HERO_BUDGET, surface: 'sculpted',
      face: 'veil',
      // Roster §2.6: front view, the veil and the loom wheel behind it centred, the light from the head socket gold on
      // the veil's thread. Faceless: the expression sets the veil's glow (pipeline §13.2).
      portrait: { url: 'portraits/ilune.png', face: [0.49, 0.5, 0.74], clip: 'select', t: 0.7, expression: 'expr_joy', weight: 0.4, yaw: 0,
        center: 1.9, height: 0.78, lightSocket: 'socket_head' },
    },
  ] as readonly HeroAssetEntry[],
};

export const HERO_ASSET_BY_CHARACTER: ReadonlyMap<string, HeroAssetEntry> = new Map(HERO_ASSETS.entries.map((e) => [e.characterId, e]));

/** Base clips the animator plays from the game state, and the one-shots a screen can ask for. */
export type HeroBaseClip = 'idle' | 'run' | 'dash' | 'death' | 'entrance' | 'select' | 'idle_flourish' | 'victory' | 'defeat';
export type HeroOneShot = 'entrance' | 'select' | 'idle_flourish' | 'victory' | 'defeat';
export type HeroOverlay = 'cast' | 'strike' | 'hit';

/** What a clip does to the face (animation guidelines §4): an expression at a weight, optionally only early in the clip. */
export interface ClipExpression {
  expression: Expression;
  weight: number;
  /** Fraction of the clip after which the face returns to neutral (1 = the whole clip). */
  until: number;
}

/** Runtime animation rules (animation guidelines §4 and §6); `render/heroAnimator.ts` applies them. */
export const HERO_ANIMATION = {
  /** Ground speed (m/s) above which the hero starts running and below which a run stops (hysteresis). */
  runStart: 0.6,
  runStop: 0.3,
  /** The run clip's ground speed at rate 1 (m/s, measured from its stride), and the playback rate range. */
  runClipSpeed: 6.0,
  runRateMin: 0.6,
  runRateMax: 1.5,
  /** Crossfade seconds into a base clip: dash reads on the press frame, death almost as fast. */
  fade: { base: 0.15, dash: 0.06, death: 0.1 } as Readonly<{ base: number; dash: number; death: number }>,
  /** Overlays play at full weight and fade out over their last seconds. */
  overlayFadeOut: 0.08,
  /** The casting hand is fully out this far into the `cast` clip (s). */
  castOut: 0.05,
  /** Seconds to blend the face from one expression to the next. */
  expressionBlend: 0.12,
  /** Blink (LOD0): interval range and length, seconds. */
  blink: { min: 2.6, max: 5.4, length: 0.14 },
  /** `idle_flourish` interval while idle, where it is enabled (select and Hearth only), seconds. */
  flourish: { min: 9, max: 14 },
  /** One-shots that hold their last frame instead of returning to idle (results and Hearth scenes, Stage 6). */
  holds: ['victory', 'defeat'] as readonly HeroOneShot[],
  /**
   * Eye glow envelope (0 rest … 1 casting): rises over `rise` s, falls over `fall` s, and asks for the cast
   * level for `hold` s after each cast event. A 10% dip needs a gap of hold + 0.06 s between casts, so the glow
   * cannot swing faster than 1 / (hold + 0.06) ≈ 2.4 Hz, under the 3 Hz flash limit (tested).
   */
  eyes: { rise: 0.05, fall: 0.6, hold: 0.35 },
  /**
   * A veiled hero (pipeline doc §13.2): the clip's expression sets the veil's resting glow, as a multiple of
   * `eyesRest` (neutral 1). A change ramps over `blend` s and a new target waits for the ramp to end, so the veil
   * turns at most every `blend` s: under the 3 Hz flash limit (tested). The cast envelope rides on top.
   */
  veil: {
    levels: { expr_determined: 1.0, expr_joy: 1.25, expr_surprise: 1.1, expr_hurt: 0.6, expr_defeat: 0.25 } as Readonly<Record<Expression, number>>,
    blend: 0.2,
  },
  /** Faces per base clip; base clips not listed keep the face neutral. */
  baseFaces: {
    select: { expression: 'expr_determined', weight: 1, until: 1 },
    death: { expression: 'expr_defeat', weight: 1, until: 1 },
    defeat: { expression: 'expr_defeat', weight: 1, until: 1 },
    victory: { expression: 'expr_joy', weight: 1, until: 1 },
    entrance: { expression: 'expr_surprise', weight: 1, until: 0.5 },
    idle_flourish: { expression: 'expr_joy', weight: 0.4, until: 1 },
  } as Readonly<Partial<Record<HeroBaseClip, ClipExpression>>>,
  /** Faces per overlay, in priority order (a hit outranks a cast); used while the base clip keeps a neutral face. */
  overlayFaces: [
    { overlay: 'hit', expression: 'expr_hurt', weight: 1 },
    { overlay: 'cast', expression: 'expr_determined', weight: 1 },
    { overlay: 'strike', expression: 'expr_determined', weight: 1 },
  ] as readonly { overlay: HeroOverlay; expression: Expression; weight: number }[],
} as const;
