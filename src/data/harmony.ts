import type { Debris } from './blastVfx';
import type { ElementId } from './elements';

/**
 * Color harmony of the magic (docs/spell-art/HARMONY.md): the one place an element's colors come from, and what two
 * elements become together. Looks only: no rule of the simulation reads this file.
 *
 * Every element has five roles. `main` names it, `second` is its shaded half, `support` the matter it comes with (coal, stone,
 * bark, brass), `light` what it throws on things, `contrast` the dark it stands on.
 */
export interface Palette { main: number; second: number; support: number; light: number; contrast: number }
type Matter = ElementId | 'raw';

export const PALETTE: Readonly<Record<Matter, Palette>> = {
  /** The undyed thread: silver, so that a dyed one is always the more colorful of the two. */
  raw: { main: 0xa9bccb, second: 0x5f7a92, support: 0x6b6a6e, light: 0xf0f5f8, contrast: 0x223448 },
  fire: { main: 0xe2641f, second: 0xa32a10, support: 0x4a342c, light: 0xffd08a, contrast: 0x4e1208 },
  ice: { main: 0x86c4d8, second: 0x4a8ba8, support: 0xa9bcc2, light: 0xeaf7fa, contrast: 0x1c4258 },
  lightning: { main: 0x5f94f5, second: 0x3b5fc4, support: 0x5a5a6c, light: 0xeef2ff, contrast: 0x182850 },
  poison: { main: 0x88a834, second: 0x4d6b2a, support: 0x5c6036, light: 0xe2ea9c, contrast: 0x1f3315 },
  arcane: { main: 0xa86fd8, second: 0x6b3fa6, support: 0xa98a5e, light: 0xecdcfa, contrast: 0x2e1650 },
  shadow: { main: 0x64449a, second: 0x35265f, support: 0x2a2433, light: 0xb3a2dc, contrast: 0x0e091b },
  light: { main: 0xe2c27a, second: 0xb98a45, support: 0xc9bda2, light: 0xfff6df, contrast: 0x583a17 },
  gravity: { main: 0x4458bc, second: 0x333a84, support: 0x7c7a80, light: 0xc2c9f2, contrast: 0x10153a },
  blood: { main: 0xa31c2f, second: 0x7a0f1f, support: 0x5c2f2a, light: 0xf2a49a, contrast: 0x35060e },
  nature: { main: 0x55a365, second: 0x39733f, support: 0x86683f, light: 0xdcecb0, contrast: 0x163722 },
};

/** How the pieces of a union move: up, falling, around, to the middle, away from it, or staying where they came loose. */
export type VestigeMotion = 'rise' | 'fall' | 'orbit' | 'in' | 'out' | 'hang';
export interface Vestige { shape: Debris['shape']; color: number; motion: VestigeMotion }
export interface Union {
  /** What the two become, in a few words: the brief the colors and the pieces were chosen from. */
  idea: string;
  /** Color of the resulting energy: it runs where the second matter meets the first, and tints the light of both. */
  bond: number;
  vestige: Vestige;
}
const u = (idea: string, bond: number, shape: Debris['shape'], color: number, motion: VestigeMotion): Union => ({ idea, bond, vestige: { shape, color, motion } });

export const UNIONS: Readonly<Record<string, Union>> = {
  'fire+ice': u('steam over cracked, heated ice', 0xe6d6c8, 'smoke', 0x9a9c9c, 'rise'),
  'fire+lightning': u('a discharge inside the flame', 0xf7bfa6, 'needle', 0xffd9c0, 'out'),
  'fire+poison': u('sulfur burning in its own fumes', 0xb4a634, 'smoke', 0x5f5a2c, 'rise'),
  'fire+arcane': u('a letter branded with hot copper', 0xe08a72, 'shard', 0xd98a6a, 'orbit'),
  'fire+shadow': u('black fire, lit only at the hem', 0x9c3048, 'smoke', 0x24141a, 'rise'),
  'fire+light': u('gold on the point of melting', 0xffbe4a, 'dot', 0xffcf73, 'fall'),
  'fire+gravity': u('magma pressed out of the stone', 0xbc5844, 'shard', 0x5a4038, 'in'),
  'fire+blood': u('blood that boils and throws embers', 0xf4785e, 'shard', 0xe0503a, 'rise'),
  'fire+nature': u('wood gone to charcoal, seeds still alight', 0xcf9440, 'shard', 0x33281f, 'fall'),
  'ice+lightning': u('an aurora caught between plates', 0xb4b0f4, 'needle', 0xc9c8ff, 'hang'),
  'ice+poison': u('venom set hard as jade', 0x8fcfa0, 'shard', 0x7fbf92, 'fall'),
  'ice+arcane': u('a prism with writing in it', 0xc9b2ea, 'shard', 0xd5c6ee, 'orbit'),
  'ice+shadow': u('black ice over deep water', 0x5f78b0, 'smoke', 0x2c3a52, 'fall'),
  'ice+light': u('morning on fresh frost', 0xe4f0e2, 'shard', 0xf0ecd8, 'hang'),
  'ice+gravity': u('a glacier under its own weight', 0x4f93c4, 'shard', 0x8fa8b8, 'in'),
  'ice+blood': u('garnets: blood that froze as it fell', 0xc06a80, 'shard', 0xb0485c, 'fall'),
  'ice+nature': u('hoarfrost on living leaves', 0xb8dcc0, 'shard', 0xa9d0b4, 'orbit'),
  'lightning+poison': u('acid spitting along a wire', 0xb9cf5c, 'needle', 0xcfe07a, 'fall'),
  'lightning+arcane': u('a sentence written in one stroke', 0x7f6cf2, 'needle', 0xb0a2ff, 'orbit'),
  'lightning+shadow': u('a storm seen from inside the cloud', 0x5650c0, 'smoke', 0x262840, 'out'),
  'lightning+light': u('the white of noon, split', 0xfbe6a8, 'needle', 0xffedc0, 'out'),
  'lightning+gravity': u('a storm folded into its own core', 0x93a2f8, 'needle', 0x98a4ff, 'in'),
  'lightning+blood': u('nerves: blood that obeys a current', 0xdc6a96, 'needle', 0xe07a98, 'hang'),
  'lightning+nature': u('sap turned to wire by the strike', 0x9ccf86, 'needle', 0xb4dc94, 'rise'),
  'poison+arcane': u('alchemy: brass fumes over a rune', 0xc0a65a, 'dot', 0xc9b064, 'orbit'),
  'poison+shadow': u('miasma that puts lamps out', 0x5a7348, 'smoke', 0x1e2618, 'in'),
  'poison+light': u('amber: the cure in the resin', 0xdaa83c, 'dot', 0xe0cc6a, 'hang'),
  'poison+gravity': u('a bog that swallows from below', 0x4a8a7c, 'dot', 0x3f7468, 'in'),
  'poison+blood': u('rust in the wound', 0x9c5c38, 'dot', 0x84482c, 'fall'),
  'poison+nature': u('growth gone wrong: spores and swollen stems', 0xb0b440, 'dot', 0x9a9c3c, 'hang'),
  'arcane+shadow': u('a page that should have stayed shut', 0x8238a4, 'shard', 0x5c2a78, 'in'),
  'arcane+light': u('geometry as pure as a window', 0xf2c2b4, 'shard', 0xf0d2b0, 'orbit'),
  'arcane+gravity': u('an orrery: letters held in orbit', 0x8d8aca, 'shard', 0xb09468, 'orbit'),
  'arcane+blood': u('a pact, sealed and countersigned', 0xc84c88, 'shard', 0xa83868, 'fall'),
  'arcane+nature': u('runes a tree would write', 0x93bf9c, 'shard', 0x8fb48a, 'orbit'),
  'shadow+light': u('an eclipse: gold around nothing', 0xf0d49a, 'dot', 0xe8c078, 'out'),
  'shadow+gravity': u('a horizon nothing comes back from', 0x2f3a88, 'smoke', 0x12142c, 'in'),
  'shadow+blood': u('old blood in an unlit room', 0x8a2450, 'smoke', 0x2c0e1a, 'fall'),
  'shadow+nature': u('nightshade opening after dark', 0x8c5f9c, 'shard', 0x6a4478, 'hang'),
  'light+gravity': u('light bent around a weight', 0xb0bcec, 'needle', 0xc4ccf4, 'orbit'),
  'light+blood': u('sun through red glass', 0xee8a60, 'shard', 0xe07a58, 'hang'),
  'light+nature': u('pollen in a late sunbeam', 0xbfd266, 'dot', 0xe0dc84, 'rise'),
  'gravity+blood': u('a red tide, pulled', 0x84386e, 'shard', 0x6c2a4c, 'in'),
  'gravity+nature': u('a garden hanging from its roots', 0x6c9c86, 'shard', 0x7a6a54, 'rise'),
  'blood+nature': u('heartwood: red sap under the bark', 0xc46a4e, 'shard', 0x8a4a34, 'fall'),
};
const ORDER: readonly ElementId[] = ['fire', 'ice', 'lightning', 'poison', 'arcane', 'shadow', 'light', 'gravity', 'blood', 'nature'];
export const pairKey = (a: ElementId, b: ElementId): string => (ORDER.indexOf(a) < ORDER.indexOf(b) ? `${a}+${b}` : `${b}+${a}`);

/** What two elements become. Null for one element, or the same one twice. */
export const unionOf = (a: ElementId | null | undefined, b: ElementId | null | undefined): Union | null => (a && b && a !== b ? UNIONS[pairKey(a, b)] : null);

// ------------------------------------------------------------------ the arithmetic of the rules
/** OKLab: distances in it are close to what the eye sees. */
function lab(hex: number): [number, number, number] {
  const [r, g, b] = [16, 8, 0].map((s) => { const c = ((hex >> s) & 255) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function hexOf([L, a, b]: readonly [number, number, number]): number {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .reduce((h, c) => { const v = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055; return h * 256 + Math.round(Math.min(1, Math.max(0, v)) * 255); }, 0);
}
export const chroma = (hex: number): number => { const [, a, b] = lab(hex); return Math.hypot(a, b); };
export const distance = (x: number, y: number): number => { const p = lab(x), q = lab(y); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/** From one color to another by way of what lies between them for the eye, not through grey. */
export function blend(x: number, y: number, k: number): number {
  const p = lab(x), q = lab(y);
  return hexOf([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]);
}

/** The element's color where it has to be read as text or as a thin line on a dark panel. */
const INK_LIGHTNESS = 0.68;
const inks = new Map<ElementId, number>();
export function inkOf(e: ElementId): number {
  let c = inks.get(e);
  if (c === undefined) {
    const [l, a, b] = lab(PALETTE[e].main);
    inks.set(e, (c = l >= INK_LIGHTNESS ? PALETTE[e].main : hexOf([INK_LIGHTNESS, a, b])));
  }
  return c;
}

export const HARMONY = {
  /** How far the light of a union leans toward its energy, and its dark toward the second element's. */
  light: 0.5, dark: 0.35,
  /** What is left of the second element's color: it is a detail, and the first one leads. */
  kinChroma: 0.72,
  /** Least difference in lightness between the two matters: where hues are close, tone tells them apart. */
  kinStep: 0.14,
} as const;

/** The colors one cast is drawn in: at most three families (the first element, the second, their energy). */
export interface Look { hot: number; body: number; edge: number; weave: Matter; second: ElementId | null; kin: number | null; bond: number | null; union: Union | null }
const looks = new Map<string, Look>();

/** `lead` is the last element woven into the cast: it gives the shape and the main color; `second` lives inside it. */
export function lookOf(lead: ElementId | null | undefined, second: ElementId | null | undefined): Look {
  const id: Matter = lead ?? 'raw', union = unionOf(lead, second), key = union ? `${id}>${second}` : id;
  let look = looks.get(key);
  if (look) return look;
  const p = PALETTE[id];
  if (!union) look = { hot: p.light, body: p.main, edge: p.contrast, weave: id, second: null, kin: null, bond: null, union: null };
  else {
    const k = PALETTE[second!], body = lab(p.main), [l, a, b] = lab(k.main);
    // Close in tone: the second steps away, to its own side.
    const step = l - body[0], tone = Math.abs(step) >= HARMONY.kinStep ? l : body[0] + (step >= 0 ? 1 : -1) * HARMONY.kinStep;
    look = {
      hot: blend(p.light, union.bond, HARMONY.light), body: p.main, edge: blend(p.contrast, k.contrast, HARMONY.dark), weave: id, second: second!,
      kin: hexOf([Math.min(0.9, Math.max(0.2, tone)), a * HARMONY.kinChroma, b * HARMONY.kinChroma]), bond: union.bond, union,
    };
  }
  looks.set(key, look);
  return look;
}
