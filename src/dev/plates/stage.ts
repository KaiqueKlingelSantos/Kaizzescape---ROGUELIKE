import * as THREE from 'three';
import { CHARACTERS } from '../../data/characters';
import { ENEMIES } from '../../data/enemies';
import { HERO_ASSET_BY_CHARACTER } from '../../data/heroAssets';
import { buildActorModel } from '../../render/actorModels';
import { instantiateHero, setFaceShape } from '../../render/heroAssets';
import { parseHeroTemplate } from '../../render/heroAssetParse';
import { additiveClip } from '../../render/heroAnimator';
import { glowing, lantern, wood } from '../../render/kits/forestKit';
import { blob, block, join, limb, paint, put, turned, type Vec3 } from '../../render/sculpt';
import { box, brass, cloth, lit, paper, walnut } from '../../render/kits/ruinsKit';

/**
 * What each page of the Chronicles shows (docs/chronicles/LORE_BIBLE.md §5–6). Every scene is staged for its page
 * with the game's own models: nothing here is a capture of a room, and nothing comes from outside the project.
 */
export interface PlateStage { scene: THREE.Scene; camera: THREE.PerspectiveCamera }
export interface PlateScene {
  id: string;
  size: readonly [number, number];
  camera: { at: Vec3; to: Vec3; fov: number; roll?: number };
  key: { from: Vec3; color: number; power: number };
  fill: { sky: number; ground: number; power: number };
  /** Ink, bare paper, middle wash and the color of light. */
  ink: number; paper: number; wash: number; light: number;
  /** Where the light of the page comes from, in half-heights from the middle. */
  from: readonly [number, number];
  far?: number; haze?: number; shafts?: number; disc?: number; exposure?: number; tint?: number; seed?: number; bleed?: boolean; glow?: boolean;
  build(s: PlateStage): void | Promise<void>;
}

export type Geo = THREE.BufferGeometry;
/** The game's sculpted pieces carry no texture coordinates; three's own shapes must match them to be joined. */
export const bare = (g: THREE.BufferGeometry): THREE.BufferGeometry => { g.deleteAttribute('uv'); return g; };
export const torus = (r: number, w: number, a: number, b: number) => bare(new THREE.TorusGeometry(r, w, a, b));
export const octa = (r: number, d = 0) => bare(new THREE.OctahedronGeometry(r, d));

/** Painted pieces: channels above 2 are light, as in the game's surface shader. */
function solid(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', 'vec3 kOwn = max(vColor.rgb - 2.0, 0.0); float kIs = step(2.0, max(vColor.r, max(vColor.g, vColor.b))); diffuseColor.rgb *= mix(vColor.rgb, vec3(0.0), kIs);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += kOwn * kIs * 3.0;');
  };
  return m;
}
const PAINT = solid();
export function add(s: PlateStage, g: Geo, at: Vec3 = [0, 0, 0], turn = 0, k = 1): THREE.Mesh {
  const m = new THREE.Mesh(g, PAINT);
  m.position.set(...at); m.rotation.y = turn; m.scale.setScalar(k);
  m.castShadow = m.receiveShadow = true;
  s.scene.add(m);
  return m;
}
export function ground(s: PlateStage, color: number, bumps = 0.12, size = 60): void {
  const g = new THREE.PlaneGeometry(size, size, 90, 90).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, (Math.sin(x * 1.7 + z) * Math.cos(z * 1.3 - x * 0.4) + Math.sin(x * 0.6) * 0.8) * bumps); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  m.receiveShadow = true;
  s.scene.add(m);
}
export function actor(s: PlateStage, enemy: string, at: Vec3, turn = 0, k = 1): ReturnType<typeof buildActorModel> {
  const def = ENEMIES.find((e) => e.id === enemy);
  if (!def) throw new Error(`no enemy ${enemy}`);
  const r = buildActorModel(def, 'char.kaizz');
  for (const o of r.outlines) o.visible = false;
  r.root.position.set(...at); r.root.rotation.y = turn; r.root.scale.setScalar(k);
  s.scene.add(r.root);
  return r;
}
export async function hero(s: PlateStage, id: string, at: Vec3, turn: number, pose: { clip: string; t: number; over?: string; ot?: number; face?: string; k?: number }): Promise<THREE.Group> {
  const entry = HERO_ASSET_BY_CHARACTER.get(id)!;
  const def = CHARACTERS.find((c) => c.id === id)!;
  const template = await parseHeroTemplate(entry, await (await fetch(`/${entry.url}`)).arrayBuffer());
  const r = instantiateHero(template, 0, def.accent);
  const mixer = new THREE.AnimationMixer(r.body);
  const base = mixer.clipAction(r.clips.find((c) => c.name === pose.clip)!);
  base.play(); base.time = pose.t;
  if (pose.over) { const o = mixer.clipAction(additiveClip(r.clips.find((c) => c.name === pose.over)!)); o.play(); o.time = pose.ot ?? 0; }
  mixer.update(0);
  if (pose.face) setFaceShape(r, pose.face, 1);
  r.root.position.set(...at); r.root.rotation.y = turn; r.root.scale.setScalar(pose.k ?? 1);
  s.scene.add(r.root);
  return r.root;
}
export function lamplight(s: PlateStage, at: Vec3, color: number, power: number, reach = 9): void {
  const l = new THREE.PointLight(color, power, reach, 1.6);
  l.position.set(...at);
  s.scene.add(l);
}
/** A lamp on its cord. */
export function hung(s: PlateStage, x: number, y: number, z: number, cord: number, k = 1): void {
  add(s, join([...lantern(0, 0, 0, 1), paint(limb([[0, 0.44, 0], [0.01, 0.44 + cord / k, 0]], [0.014, 0.014], { sides: 4, rings: 1 }), 0x20242a)]), [x, y, z], x * 3, k);
}
export function trunks(s: PlateStage, list: ReadonlyArray<readonly [number, number, number, number]>): void {
  // Old trunks taller than the picture: their crowns are out of sight.
  list.forEach(([x, z, r, lean], i) => add(s, join([
    wood([[0, -0.3, 0], [lean * 0.4, 2, 0.1], [lean * 0.2, 5, -0.1], [lean, 10, 0], [lean * 0.6, 20, 0]], [r * 1.7, r, r * 0.86, r * 0.75, r * 0.6], 300 + i, { sides: 12, rings: 24, ridge: 0.16, ridges: 5, foot: 1.4 }),
    ...[0, 1, 2, 3].map((k) => { const a = k * 1.6 + i; return wood([[Math.cos(a) * r * 0.6, 0.9, Math.sin(a) * r * 0.6], [Math.cos(a) * r * 1.9, 0.25, Math.sin(a) * r * 1.9], [Math.cos(a) * r * 3.2, -0.15, Math.sin(a) * r * 3.2]], [r * 0.55, r * 0.35, 0.04], 340 + i * 5 + k, { sides: 7, rings: 7 }); }),
  ]), [x, 0, z], i));
}
export const bough = (path: Vec3[], r0: number, seed: number): Geo => wood(path, path.map((_, i) => r0 * (1 - (i / path.length) * 0.8)), seed, { sides: 8, rings: path.length * 5, knots: 0.12 });
export const stars = (s: PlateStage, list: ReadonlyArray<readonly [number, number, number, number]>, color: number, power = 1.4): void => {
  add(s, join(list.map(([x, y, z, r]) => paint(octa(r, 0).translate(x, y, z), glowing(color, power)))));
};


export const TALL = [900, 1200] as const;
export const WIDE = [1600, 1000] as const;
export const BOSS = [1700, 1150] as const;
export const CARD = [360, 440] as const;

export interface Palette { ink: number; paper: number; wash: number; light: number }

/** A creature's record: the creature alone, lit from its left. */
export function card(id: string, enemy: string, look: Vec3, dist: number, palette: Palette, floor: number, o: { turn?: number; lift?: number; sky?: number; exposure?: number; tint?: number; at?: Vec3; pose?(r: ReturnType<typeof actor>): void } = {}): PlateScene {
  return {
    id, size: CARD, camera: { at: [look[0] + 0.25 * dist, look[1] + (o.lift ?? 0.35) * dist * 0.5, look[2] + dist], to: look, fov: 26 },
    key: { from: [-4, 7, 5], color: 0xfff0d0, power: 3.4 }, fill: { sky: o.sky ?? 0xbfd0e0, ground: 0x30303a, power: 1.3 },
    ...palette, from: [0.05, 0.15], haze: 0.2, shafts: 0.2, glow: false, exposure: o.exposure ?? 1.25, tint: o.tint ?? 0.6, seed: id.length,
    build(s) { ground(s, floor, 0.03, 14); const r = actor(s, enemy, o.at ?? [0, 0, 0], o.turn ?? 0.45); o.pose?.(r); },
  };
}

// ---------------------------------------------------------------- things people leave behind

/** A kitchen chair, facing +z, its seat at 0.46. */
export function chair(seed: number, tone = 1): Geo[] {
  const leg = (x: number, z: number, h: number): Geo => walnut(limb([[x, 0, z], [x * 0.94, h, z * 0.96]], [0.026, 0.03], { sides: 6, rings: 2 }), seed, tone);
  return [
    walnut(block(0.46, 0.05, 0.44, { chamfer: 0.015, wear: 0.01, seed }), seed, tone).translate(0, 0.44, 0),
    leg(-0.2, 0.19, 0.46), leg(0.2, 0.19, 0.46), leg(-0.2, -0.2, 1.02), leg(0.2, -0.2, 1.02),
    ...[0.66, 0.8, 0.95].map((y, i) => walnut(box(0.38, i === 2 ? 0.09 : 0.045, 0.026), seed + i, tone).translate(0, y, -0.195)),
    walnut(limb([[-0.19, 0.2, 0], [0.19, 0.2, 0]], [0.014, 0.014], { sides: 5, rings: 1 }), seed, tone),
  ];
}

/** A table with its top at `h`. */
export function table(w: number, d: number, h: number, seed: number, tone = 1): Geo[] {
  const x = w / 2 - 0.1, z = d / 2 - 0.1;
  return [
    walnut(block(w, 0.07, d, { chamfer: 0.02, wear: 0.015, seed }), seed, tone).translate(0, h - 0.07, 0),
    ...([[-x, z], [x, z], [-x, -z], [x, -z]] as const).map(([a, b]) => walnut(limb([[a, 0, b], [a, h - 0.05, b]], [0.045, 0.055], { sides: 6, rings: 2 }), seed, tone)),
  ];
}

/** A bed 0.95 wide, its head at -z. `slept` leaves the shape of a head and throws the blanket back. */
export function bed(seed: number, blanket: number, slept = false, boots = false): Geo[] {
  return [
    ...([[-0.44, 0.95, 0.42], [0.44, 0.95, 0.42], [-0.44, -0.98, 0.85], [0.44, -0.98, 0.85]] as const).map(([x, z, h]) => walnut(limb([[x, 0, z], [x, h, z]], [0.035, 0.04], { sides: 6, rings: 1 }), seed)),
    walnut(box(0.86, 0.34, 0.04), seed + 1).translate(0, 0.6, -0.98), walnut(box(0.9, 0.12, 1.9), seed + 2).translate(0, 0.26, 0),
    paper(block(0.86, 0.16, 1.86, { chamfer: 0.05, wear: 0.02, seed }), seed).translate(0, 0.32, 0),
    cloth(block(0.92, 0.17, slept ? 1.0 : 1.35, { chamfer: 0.05, wear: 0.03, seed }), blanket, seed).translate(0, 0.34, slept ? 0.42 : 0.27),
    ...(slept ? [cloth(limb([[-0.44, 0.5, -0.06], [0, 0.55, -0.1], [0.44, 0.5, -0.02]], [0.08, 0.1, 0.07], { sides: 7, rings: 8 }), blanket, seed + 3)] : []),
    put(paper(blob([0.32, 0.09, 0.17], { detail: 2, lump: slept ? 0.1 : 0.03, seed }), seed + 2), [0, 0.53, -0.7]),
    ...(boots ? [-0.13, 0.13].flatMap((x) => boot(x, 1.16)) : []),
  ];
}
export const boot = (x: number, z: number, y = 0): Geo[] => [
  put(cloth(limb([[0, 0.05, 0.17], [0, 0.055, 0.02], [0, 0.12, -0.06], [0, 0.36, -0.07]], [0.05, 0.062, 0.07, 0.066], { sides: 8, rings: 8 }), 0x3a2a22, 3), [x, y, z]),
];

/** A door leaf of planks, hinged at x = 0, opening to +x, with its iron. */
export function doorLeaf(w: number, h: number, seed: number, tone = 1): Geo[] {
  const n = 4;
  return [
    ...Array.from({ length: n }, (_, i) => walnut(block(w / n - 0.012, h, 0.08, { chamfer: 0.012, wear: 0.012, seed: seed + i }), seed + i, tone).translate((i + 0.5) * (w / n), 0, 0)),
    ...[0.2, 0.78].map((k) => brass(box(w * 0.86, 0.07, 0.11), seed, 0.6).translate(w * 0.45, h * k, 0)),
    brass(torus(0.075, 0.016, 5, 14), seed).translate(w * 0.86, h * 0.46, 0.09),
  ];
}
/** An arched stone surround for a door `w` × `h`. */
export function surround(w: number, h: number, seed: number, how: (g: Geo, seed: number) => Geo): Geo[] {
  const out: Geo[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) out.push(how(block(0.34, h * 0.2 - 0.015, 0.44, { chamfer: 0.03, wear: 0.025, seed: seed + i + s }), seed + i).translate(s * (w / 2 + 0.16), i * h * 0.2, 0));
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; out.push(put(how(block(0.32, 0.34, 0.46, { chamfer: 0.03, wear: 0.025, seed: seed + 20 + i }), seed + 9 + i), [Math.cos(a) * (w / 2 + 0.16), h * 0.8 + Math.sin(a) * (w / 2 + 0.1) - 0.1, 0], [0, 0, a - Math.PI / 2])); }
  return out;
}

/** A coat hanging from its collar at the origin, `s` metres long. */
export function coat(color: number, s: number, seed: number, lining = 0x2a2026): Geo[] {
  return [
    put(cloth(turned([[0, 0], [0.13, -0.02], [0.24, -0.1], [0.25, -0.35], [0.24, -0.62], [0.33, -1.0], [0.36, -1.02], [0.2, -0.98]], 14, { wobble: 0.09, seed }), color, seed), [0, 0, 0], [0, 0, 0], [s, s, s * 0.5]),
    ...[-1, 1].map((k) => cloth(limb([[k * 0.2 * s, -0.08 * s, 0], [k * 0.31 * s, -0.3 * s, 0.02], [k * 0.3 * s, -0.68 * s, 0.05 * s]], [0.09 * s, 0.075 * s, 0.07 * s], { sides: 8, rings: 8, flat: 0.75 }), color, seed + k)),
    put(cloth(torus(0.11 * s, 0.035 * s, 6, 16).rotateX(Math.PI / 2), lining, seed), [0, 0, 0], [0.25, 0, 0]),
    cloth(limb([[0, -0.1 * s, 0.13 * s], [0.01, -0.55 * s, 0.14 * s], [0, -0.98 * s, 0.19 * s]], [0.012, 0.014, 0.012], { sides: 4, rings: 6 }), lining, seed),
    ...[0.22, 0.36, 0.5].map((y) => put(brass(blob([0.022, 0.022, 0.012], { detail: 1, lump: 0 })), [0.05 * s, -y * s, 0.15 * s])),
  ];
}

export const cushion = (at: Vec3, r: number, color: number, seed: number, flip = 1): Geo[] => [
  put(cloth(turned([[0, 0], [r * 0.85, 0.02], [r, 0.09], [r * 0.86, 0.17], [0, 0.2]], 18, { wobble: 0.05, seed }), color, seed), at, [0, 0, 0], [1, flip, 1]),
  put(brass(blob([0.03, 0.02, 0.03], { detail: 1, lump: 0 })), [at[0], at[1] + 0.2 * flip, at[2]]),
];

/** A key lying along +y from its bow at the origin. Its bit is cut from `teeth`. */
export function key(len: number, teeth: readonly number[], seed: number, tone = 1): Geo[] {
  return [
    brass(torus(len * 0.17, len * 0.035, 6, 18).translate(0, -len * 0.17, 0), seed, tone),
    brass(limb([[0, 0, 0], [0, len * 0.86, 0], [0, len, 0]], [len * 0.036, len * 0.034, len * 0.03], { sides: 7, rings: 4 }), seed, tone),
    brass(turned([[0, 0], [len * 0.06, 0], [len * 0.06, len * 0.05], [0, len * 0.05]], 8), seed, tone).translate(0, len * 0.04, 0),
    ...teeth.map((t, i) => brass(box(len * 0.2 * t, len * 0.05, len * 0.05), seed + i, tone).translate(len * 0.1 * t, len * (0.93 - i * 0.075), 0)),
  ];
}

/** A spool standing at the origin, wound with `color`. */
export const spool = (r: number, h: number, color: number, seed: number, glow = 0): Geo[] => [
  walnut(turned([[0, 0], [r, 0], [r, h * 0.13], [r * 0.45, h * 0.2], [0, h * 0.2]], 18), seed), walnut(turned([[0, h * 0.8], [r * 0.45, h * 0.8], [r, h * 0.87], [r, h], [r * 0.2, h], [0, h * 0.96]], 18), seed + 1),
  ...Array.from({ length: 9 }, (_, i) => { const y = h * (0.21 + i * 0.067), g = torus(r * (0.72 + (i % 2) * 0.02), h * 0.038, 5, 24).rotateX(Math.PI / 2).translate(0, y, 0); return glow ? lit(g, color, glow) : cloth(g, color, seed + i); }),
];

/** Handwriting: `w` wide, starting at the origin along +x, lying in the xy plane. `slant` leans the letters. */
export function scrawl(w: number, h: number, seed: number, color = 0x14121c, o: { slant?: number; weight?: number; glow?: number } = {}): Geo[] {
  const out: Geo[] = [], size = o.weight ?? h * 0.11;
  let x = 0, i = seed;
  while (x < w) {
    const word = Math.min(h * (1.2 + ((i * 0.618) % 1) * 2.4), w - x);
    if (word < h * 0.5) break;
    const path: Vec3[] = [];
    const n = Math.max(3, Math.round(word / (h * 0.34)));
    for (let k = 0; k <= n; k++) { const y = (k % 2 ? 1 : 0) * h * (0.42 + ((i * 7 + k * 5) % 6) * 0.1); path.push([x + (k / n) * word + y * (o.slant ?? 0.25), y - ((i + k) % 7 === 0 ? h * 0.35 : 0), 0]); }
    const g = limb(path, path.map((_, k) => size * (0.7 + (k % 2) * 0.5)), { sides: 4, rings: n * 3 });
    out.push(o.glow ? lit(g, color, o.glow) : paint(g, color));
    x += word + h * 0.75; i++;
  }
  return out;
}

/** An open hand of paper, palm up, fingers along +z. */
export function paperHand(seed: number, curl = 0): Geo[] {
  return [
    paper(blob([0.1, 0.045, 0.13], { detail: 2, lump: 0.05 }), seed),
    ...[-0.075, -0.026, 0.026, 0.074].map((o, i) => paper(limb([[o, 0, 0.1], [o * 1.2, 0.015 + curl * 0.04, 0.21], [o * 1.3, -0.01 + curl * 0.12, 0.3 - Math.abs(i - 1.4) * 0.025]], [0.028, 0.025, 0.016], { sides: 6, rings: 6 }), seed + 1 + i)),
    paper(limb([[0.09, 0, -0.02], [0.17, 0.02 + curl * 0.03, 0.05], [0.19, 0.03 + curl * 0.06, 0.12]], [0.034, 0.028, 0.018], { sides: 6, rings: 5 }), seed + 7),
    paper(limb([[0, 0, -0.1], [0, -0.02, -0.3], [0.02, -0.1, -0.7]], [0.07, 0.065, 0.09], { sides: 8, rings: 6 }), seed + 9),
  ];
}

/** Still, dark water at height y, with a few lines of light on it. */
export function water(s: PlateStage, y: number, color: number, size = 40, streaks: ReadonlyArray<readonly [number, number, number]> = [], light = 0x9fffe0): void {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 0.35 }));
  m.position.y = y; m.receiveShadow = true; s.scene.add(m);
  if (streaks.length) add(s, join(streaks.map(([x, z, w]) => paint(limb([[x - w, y + 0.012, z], [x, y + 0.012, z + 0.02], [x + w, y + 0.012, z]], [0.004, 0.02, 0.004], { sides: 4, rings: 4, flat: 0.3 }), glowing(light, 0.7)))));
}
/** Rings spreading on the water. */
export const ripples = (at: Vec3, radii: readonly number[], color: number, power = 0.6): Geo => join(radii.map((r, i) => lit(torus(r, 0.012 + 0.004 * (i % 2), 4, 56).rotateX(Math.PI / 2).translate(...at), color, power * (1 - i / (radii.length + 1)))));

/** A person of the past: a hooded robe with folded hands. `face` replaces the shadow under the hood. */
export const hooded = (at: Vec3, turn: number, k: number, seed: number, color: number, face?: Geo): Geo[] => [
  cloth(turned([[0, 0], [0.34, 0], [0.3, 0.5], [0.24, 1.0], [0.29, 1.32], [0.17, 1.5], [0, 1.52]], 12, { wobble: 0.1, seed }), color, seed),
  put(cloth(blob([0.18, 0.23, 0.2], { detail: 2, lump: 0.05, seed }), color, seed + 1), [0, 1.6, 0.02]),
  face ?? put(cloth(blob([0.12, 0.16, 0.1], { detail: 2, lump: 0.02 }), 0xc4a184, seed), [0, 1.58, 0.12]),
  ...[-1, 1].map((q) => cloth(limb([[q * 0.26, 1.3, 0], [q * 0.27, 1.02, 0.14], [0.02 * q, 1.0, 0.27]], [0.09, 0.08, 0.05], { sides: 7, rings: 7 }), color, seed + 2)),
].map((g) => put(g, at, [0, turn, 0], k));

/** Someone bareheaded, seen from any side: gown, shoulders, arms, hair. `hand` is where the right hand goes. */
export const person = (at: Vec3, turn: number, k: number, seed: number, color: number, o: { hair?: number; hand?: Vec3; left?: Vec3; bow?: number; legs?: boolean; long?: boolean } = {}): Geo[] => {
  const { hand = [-0.3, 0.86, 0.14], left = [0.3, 0.84, 0.1], bow = 0 } = o, hair = o.hair ?? 0x2c211e;
  const arm = (q: number, to: Vec3): Geo[] => [
    cloth(limb([[q * 0.17, 1.34, 0], [(q * 0.27 + to[0]) / 2 + q * 0.06, (1.3 + to[1]) / 2 - 0.05, to[2] / 2 - 0.04], to], [0.075, 0.065, 0.048], { sides: 8, rings: 8 }), color, seed + 3),
    put(cloth(blob([0.045, 0.055, 0.045], { detail: 1, lump: 0 }), 0xc4a184), to),
  ];
  return [
    ...(o.legs ? [...[-0.09, 0.09].map((x) => cloth(limb([[x, 0.02, 0.03], [x, 0.4, 0], [x * 0.9, 0.8, 0]], [0.05, 0.06, 0.09], { sides: 8, rings: 5 }), 0x3a3230, seed)), cloth(turned([[0, 0.62], [0.24, 0.62], [0.17, 0.95], [0.21, 1.28], [0.1, 1.42], [0, 1.43]], 12, { wobble: 0.07, seed }), color, seed)]
      : [cloth(turned([[0, 0], [0.36, 0], [0.27, 0.45], [0.17, 0.92], [0.21, 1.28], [0.1, 1.42], [0, 1.43]], 14, { wobble: 0.09, seed }), color, seed)]),
    ...arm(-1, hand), ...arm(1, left),
    put(cloth(blob([0.105, 0.135, 0.115], { detail: 2, lump: 0.02 }), 0xc4a184), [0, 1.57 - bow * 0.05, 0.02 + bow * 0.1]),
    put(cloth(blob([0.12, 0.13, 0.12], { detail: 2, lump: 0.07, seed }), hair, seed), [0, 1.62 - bow * 0.05, -0.025 + bow * 0.09]),
    ...(o.long ? [cloth(limb([[0, 1.62, -0.06], [0, 1.35, -0.16], [0.01, 0.95, -0.2]], [0.1, 0.13, 0.05], { sides: 8, rings: 8, flat: 0.6 }), hair, seed)] : []),
  ].map((g) => put(g, at, [0, turn, 0], k));
};

/** Somebody sitting on a step 0.4 high, elbows on knees, head down. The gown runs over the step. */
export const seated = (at: Vec3, turn: number, k: number, seed: number, color: number, o: { hair?: number; long?: boolean } = {}): Geo[] => [
  cloth(turned([[0, 0], [0.42, 0], [0.36, 0.2], [0.3, 0.42], [0, 0.5]], 14, { wobble: 0.12, seed }), color, seed).translate(0, 0, 0.3),
  cloth(limb([[0, 0.38, -0.1], [0, 0.72, -0.06], [0, 1.0, 0.06], [0, 1.1, 0.12]], [0.23, 0.17, 0.2, 0.09], { sides: 12, rings: 10, flat: 0.75 }), color, seed + 1),
  ...[-1, 1].flatMap((q) => [cloth(limb([[q * 0.16, 0.42, 0], [q * 0.2, 0.5, 0.42], [q * 0.17, 0.05, 0.52]], [0.12, 0.12, 0.09], { sides: 8, rings: 8 }), color, seed + 2), cloth(limb([[q * 0.18, 0.98, 0.05], [q * 0.27, 0.62, 0.28], [q * 0.05, 0.6, 0.52]], [0.075, 0.065, 0.045], { sides: 8, rings: 8 }), color, seed + 3)]),
  put(cloth(blob([0.05, 0.045, 0.06], { detail: 1, lump: 0 }), 0xc4a184), [0, 0.62, 0.54]),
  put(cloth(blob([0.1, 0.13, 0.11], { detail: 2, lump: 0.02 }), 0xc4a184), [0, 1.13, 0.27]),
  put(cloth(blob([0.12, 0.135, 0.13], { detail: 2, lump: 0.06, seed }), o.hair ?? 0x2c211e, seed), [0, 1.22, 0.255]),
  ...(o.long ? [cloth(limb([[0, 1.24, 0.12], [0, 1.02, -0.08], [0, 0.62, -0.2]], [0.1, 0.12, 0.04], { sides: 8, rings: 8, flat: 0.6 }), o.hair ?? 0x2c211e, seed)] : []),
].map((g) => put(g, at, [0, turn, 0], k));
/** A thin crown on a head at `at`. */
export const circlet = (at: Vec3, r: number, points = 7): Geo[] => [
  put(brass(torus(r, r * 0.12, 5, 18).rotateX(Math.PI / 2)), at),
  ...Array.from({ length: points }, (_, i) => { const a = (i / points) * Math.PI * 2; return put(brass(turned([[r * 0.16, 0], [0, r * 0.7]], 4)), [at[0] + Math.sin(a) * r, at[1], at[2] + Math.cos(a) * r]); }),
];

/** A sheet of cloth: a grid of `nx` × `ny` cells placed by `at` for u, v in 0..1. `up`: only the side seen from above, for one that lies flat. */
export function sheet(nx: number, ny: number, at: (u: number, v: number) => Vec3, up = false): Geo {
  const pos: number[] = [], index: number[] = [], row = nx + 1;
  for (let side = up ? 1 : 0; side < 2; side++) {
    const base = pos.length / 3;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [x, y, z] = at(i / nx, j / ny); pos.push(x, y, z - side * 0.01); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = base + j * row + i, q = [a, a + 1, a + row + 1, a, a + row + 1, a + row]; index.push(...(side ? [...q].reverse() : q)); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index);
  return g;
}

/** Small household things, origin at their foot. */
export const PIECES = {
  stool: (): Geo[] => [walnut(turned([[0, 0.46], [0.19, 0.46], [0.2, 0.52], [0, 0.52]], 16), 3), ...[0, 1, 2].map((i) => { const a = i * 2.09 + 0.4; return walnut(limb([[Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19], [Math.cos(a) * 0.12, 0.47, Math.sin(a) * 0.12]], [0.022, 0.026], { sides: 6, rings: 1 }), i); })],
  cup: (color: number): Geo[] => [cloth(turned([[0, 0], [0.06, 0], [0.09, 0.05], [0.095, 0.14], [0.08, 0.14], [0.07, 0.05], [0, 0.03]], 14), color), cloth(torus(0.04, 0.012, 5, 12).translate(0.12, 0.08, 0), color)],
  house: (color: number): Geo[] => [paper(box(0.7, 0.5, 0.55), 3, 1.05), put(cloth(turned([[0.62, 0], [0, 0.45]], 4).rotateY(Math.PI / 4), color, 4), [0, 0.48, 0]), paint(box(0.13, 0.26, 0.02), 0x2a2030).translate(0, 0, 0.28), lit(box(0.1, 0.1, 0.02), 0xffd890, 1.3).translate(0.21, 0.24, 0.28), paper(box(0.1, 0.3, 0.1), 4, 0.9).translate(0.2, 0.62, 0)],
};
