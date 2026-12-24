import * as THREE from 'three';
import { CHARACTERS } from '../data/characters';
import { ENEMIES } from '../data/enemies';
import { HERO_ASSET_BY_CHARACTER } from '../data/heroAssets';
import { buildActorModel } from '../render/actorModels';
import { instantiateHero, setFaceShape } from '../render/heroAssets';
import { parseHeroTemplate } from '../render/heroAssetParse';
import { additiveClip } from '../render/heroAnimator';
import { caps, crown, FOREST_LANDMARKS, glowing, lantern, ridgeRoot, stone, stump, tuft, wood } from '../render/kits/forestKit';
import { box, lit, marble, openBook, page, paper, tome, walnut, brass } from '../render/kits/ruinsKit';
import { RUINS_LANDMARKS } from '../render/kits/ruinsLandmarks';
import { VOID_LANDMARKS } from '../render/kits/voidLandmarks';
import { blob, block, join, limb, paint, put, turned, type Vec3 } from '../render/sculpt';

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

/** The game's sculpted pieces carry no texture coordinates; three's own shapes must match them to be joined. */
const bare = (g: THREE.BufferGeometry): THREE.BufferGeometry => { g.deleteAttribute('uv'); return g; };
const torus = (r: number, w: number, a: number, b: number) => bare(new THREE.TorusGeometry(r, w, a, b));
const octa = (r: number, d = 0) => bare(new THREE.OctahedronGeometry(r, d));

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
type Geo = THREE.BufferGeometry;
function add(s: PlateStage, g: Geo, at: Vec3 = [0, 0, 0], turn = 0, k = 1): THREE.Mesh {
  const m = new THREE.Mesh(g, PAINT);
  m.position.set(...at); m.rotation.y = turn; m.scale.setScalar(k);
  m.castShadow = m.receiveShadow = true;
  s.scene.add(m);
  return m;
}
function ground(s: PlateStage, color: number, bumps = 0.12, size = 60): void {
  const g = new THREE.PlaneGeometry(size, size, 90, 90).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, (Math.sin(x * 1.7 + z) * Math.cos(z * 1.3 - x * 0.4) + Math.sin(x * 0.6) * 0.8) * bumps); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  m.receiveShadow = true;
  s.scene.add(m);
}
function actor(s: PlateStage, enemy: string, at: Vec3, turn = 0, k = 1): ReturnType<typeof buildActorModel> {
  const def = ENEMIES.find((e) => e.id === enemy);
  if (!def) throw new Error(`no enemy ${enemy}`);
  const r = buildActorModel(def, 'char.kaizz');
  for (const o of r.outlines) o.visible = false;
  r.root.position.set(...at); r.root.rotation.y = turn; r.root.scale.setScalar(k);
  s.scene.add(r.root);
  return r;
}
async function hero(s: PlateStage, id: string, at: Vec3, turn: number, pose: { clip: string; t: number; over?: string; ot?: number; face?: string; k?: number }): Promise<THREE.Group> {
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
function lamplight(s: PlateStage, at: Vec3, color: number, power: number, reach = 9): void {
  const l = new THREE.PointLight(color, power, reach, 1.6);
  l.position.set(...at);
  s.scene.add(l);
}
/** A lamp on its cord. */
function hung(s: PlateStage, x: number, y: number, z: number, cord: number, k = 1): void {
  add(s, join([...lantern(0, 0, 0, 1), paint(limb([[0, 0.44, 0], [0.01, 0.44 + cord / k, 0]], [0.014, 0.014], { sides: 4, rings: 1 }), 0x20242a)]), [x, y, z], x * 3, k);
}
function trunks(s: PlateStage, list: ReadonlyArray<readonly [number, number, number, number]>): void {
  // Old trunks taller than the picture: their crowns are out of sight.
  list.forEach(([x, z, r, lean], i) => add(s, join([
    wood([[0, -0.3, 0], [lean * 0.4, 2, 0.1], [lean * 0.2, 5, -0.1], [lean, 10, 0], [lean * 0.6, 20, 0]], [r * 1.7, r, r * 0.86, r * 0.75, r * 0.6], 300 + i, { sides: 12, rings: 24, ridge: 0.16, ridges: 5, foot: 1.4 }),
    ...[0, 1, 2, 3].map((k) => { const a = k * 1.6 + i; return wood([[Math.cos(a) * r * 0.6, 0.9, Math.sin(a) * r * 0.6], [Math.cos(a) * r * 1.9, 0.25, Math.sin(a) * r * 1.9], [Math.cos(a) * r * 3.2, -0.15, Math.sin(a) * r * 3.2]], [r * 0.55, r * 0.35, 0.04], 340 + i * 5 + k, { sides: 7, rings: 7 }); }),
  ]), [x, 0, z], i));
}
const bough = (path: Vec3[], r0: number, seed: number): Geo => wood(path, path.map((_, i) => r0 * (1 - (i / path.length) * 0.8)), seed, { sides: 8, rings: path.length * 5, knots: 0.12 });
const stars = (s: PlateStage, list: ReadonlyArray<readonly [number, number, number, number]>, color: number, power = 1.4): void => {
  add(s, join(list.map(([x, y, z, r]) => paint(octa(r, 0).translate(x, y, z), glowing(color, power)))));
};

const FOREST = { ink: 0x0a1512, paper: 0xe6d9b4, wash: 0x5f7a62, light: 0xffc56e } as const;
const ORIN = { ink: 0x120f22, paper: 0xe6dcc6, wash: 0x6d6790, light: 0xd9b0ff } as const;
const TALL = [900, 1200] as const;
const WIDE = [1600, 1000] as const;
const CARD = [360, 440] as const;

function forestCard(id: string, enemy: string, look: Vec3, dist: number, turn = 0.45, lift = 0.35): PlateScene {
  return {
    id: `forest/${id}`, size: CARD, camera: { at: [look[0] + 0.25 * dist, look[1] + lift * dist * 0.5, look[2] + dist], to: look, fov: 26 },
    key: { from: [-4, 7, 5], color: 0xfff0d0, power: 3.4 }, fill: { sky: 0xbfe0d0, ground: 0x2a3a30, power: 1.3 },
    ...FOREST, from: [0.05, 0.15], haze: 0.2, shafts: 0.2, glow: false, exposure: 1.25, tint: 0.6, seed: id.length,
    build(s) { ground(s, 0x5c6a52, 0.04, 14); actor(s, enemy, [0, 0, 0], turn); },
  };
}

export const PLATES: readonly PlateScene[] = [
  {
    id: 'forest/discovery', size: TALL, camera: { at: [0.3, 1.25, 8.2], to: [0, 2.35, 0], fov: 46 },
    key: { from: [3, 9, -7], color: 0xffe2b0, power: 3.2 }, fill: { sky: 0x9fc4b0, ground: 0x1c2a22, power: 0.75 },
    ...FOREST, from: [0.02, 0.05], haze: 1.5, shafts: 1.2, seed: 3,
    build(s) {
      ground(s, 0x4a5a44);
      trunks(s, [[-3.4, 1.8, 0.62, -0.5], [3.7, 0.9, 0.7, 0.6], [-4.6, -4, 0.8, 0.3], [4.4, -5.5, 0.75, -0.4], [-2.7, -9, 0.6, 0.4], [2.9, -11, 0.6, -0.2], [-6, -13, 0.9, 0], [6.4, -14, 0.9, 0]]);
      add(s, bough([[-3.2, 5.2, 1.8], [-1.8, 4.9, 1.9], [-0.4, 4.6, 1.8], [0.9, 4.85, 1.6]], 0.24, 361));
      hung(s, -0.35, 2.55, 1.85, 1.6, 2.1); lamplight(s, [-0.35, 2.9, 2.2], 0xffb45c, 26);
      // The others, farther and farther in.
      hung(s, 1.35, 2.5, -4, 3, 1.7); hung(s, -1.1, 2.3, -8, 3, 1.6); hung(s, 0.7, 2.2, -13, 3, 1.6); hung(s, -0.3, 2.2, -19, 3, 1.6);
      for (const [x, z] of [[1.35, -4], [-1.1, -8], [0.7, -13]] as const) lamplight(s, [x, 2.4, z + 0.5], 0xffb45c, 14);
      // A road of worn slabs between the roots.
      add(s, join([...Array(9).keys()].map((i) => put(stone(block(1.5 - i * 0.03, 0.14, 0.95, { wear: 0.07, seed: 400 + i }), 400 + i, { moss: 0.5 }), [Math.sin(i * 1.7) * 0.28, 0.05, 3.4 - i * 1.45], [0, Math.sin(i * 2.3) * 0.2, 0]))));
      for (const [x, z] of [[-1.6, 3.2], [1.9, 2.6], [-1.9, -1], [2, -2.4]] as const) add(s, tuft(true), [x, 0.05, z], x, 1.5);
    },
  },
  {
    id: 'forest/past', size: WIDE, camera: { at: [0, 1.6, 15], to: [0, 4.3, 0], fov: 42 },
    key: { from: [-7, 8, 9], color: 0xffdca0, power: 2.6 }, fill: { sky: 0xb6cfc0, ground: 0x24332a, power: 0.9 },
    ...FOREST, wash: 0x7d7f5c, from: [0, 0.25], haze: 1.0, shafts: 0.9, seed: 8,
    build(s) {
      ground(s, 0x5a6548);
      // The first tree, whole, with the city's steps climbing round its foot.
      add(s, join([
        wood([[0, -0.4, 0], [0.3, 2.2, 0], [-0.2, 4.6, 0], [0.2, 7, 0], [0, 10, 0]], [2.1, 1.35, 1.1, 0.95, 0.6], 501, { sides: 18, rings: 22, ridge: 0.16, ridges: 7, twist: 1.1 }),
        ...[[-1, 6.4, 0.6, 7.4], [1, 5.6, 0.9, 7.8], [-1, 7.2, 0.2, 5.4], [1, 7.4, -0.3, 5.2]].map(([d, y, z, l], i) => wood([[0, y - 1.2, 0], [d * l * 0.35, y, z], [d * l * 0.72, y + 0.7, z * 1.2], [d * l, y + 0.35, z * 1.4]], [0.62, 0.44, 0.3, 0.08], 510 + i, { sides: 9, rings: 14 })),
        ...[...Array(7).keys()].map((k) => { const a = (k / 7) * Math.PI * 2; return wood([[Math.cos(a) * 1.2, 1.5, Math.sin(a) * 1.2], [Math.cos(a) * 2.7, 0.5, Math.sin(a) * 2.7], [Math.cos(a) * 4.6, -0.2, Math.sin(a) * 4.6]], [0.75, 0.5, 0.06], 530 + k, { sides: 9, rings: 9 }); }),
        ...crown([0, 9.4, -0.6], [7.6, 1.5, 3], 11, 80, 0.62, 540),
      ]));
      const lamps: ReadonlyArray<readonly [number, number, number]> = [[-6.6, 5.2, 1], [-5.2, 4.4, 1.2], [-3.9, 5.4, 0.9], [-2.7, 4.2, 1.3], [-1.9, 5.9, 0.9], [2.1, 4.5, 1.5], [3.2, 5.5, 1.3], [4.4, 4.3, 1.5], [5.6, 5.3, 1.6], [6.9, 4.7, 1.5], [-4.6, 6.1, 0.4], [4.0, 6.4, 0.2]];
      for (const [x, y, z] of lamps) hung(s, x, y, z, 7.0 - y > 0.5 ? 7.0 - y : 0.6, 1.25);
      for (const [x, y, z] of [[-4.6, 4.8, 2], [0.2, 4, 3], [4.6, 4.8, 2.4]] as const) lamplight(s, [x, y, z], 0xffb45c, 30, 11);
      add(s, FOREST_LANDMARKS['forest.arcade'](), [-9.4, 0, -1], 0.35, 1.25); add(s, FOREST_LANDMARKS['forest.reliquary'](), [9, 0, -0.8], -0.35, 1.3);
      add(s, join([...Array(6).keys()].map((i) => put(stone(block(3.4 - i * 0.2, 0.2, 0.7, { wear: 0.05, seed: 560 + i }), 560 + i, { moss: 0.3 }), [0, 0.1 + i * 0.17, 5.4 - i * 0.55]))));
    },
  },
  {
    id: 'forest/corruption', size: TALL, camera: { at: [-1.3, 1.5, 8.4], to: [0.45, 2.6, 0], fov: 46, roll: 0.03 },
    key: { from: [7, 8, 7], color: 0xf4e6c0, power: 4.4 }, fill: { sky: 0xa6c8ba, ground: 0x26342c, power: 1.2 },
    ...FOREST, wash: 0x4d655c, from: [0.55, 0.65], haze: 1.3, shafts: 1.5, seed: 13,
    build(s) {
      ground(s, 0x3c4a3a);
      // Three wardens at their posts; the nearest is still nearly a man.
      const post = (at: Vec3, turn: number, k: number, grown: number, seed: number) => {
        const g: Geo[] = [
          put(stone(turned([[0, 0], [0.62, 0], [0.5, 0.5], [0.44, 1.3], [0.6, 1.95], [0.42, 2.25], [0, 2.3]], 11, { wobble: 0.09, seed }), seed, { moss: 0.35 + grown * 0.4 }), [0, 0, 0]),
          put(stone(blob([0.3, 0.38, 0.32], { detail: 2, lump: 0.07, seed }), seed + 1, { moss: 0.3 }), [0, 2.56, 0.1], [0.3, 0.1, 0]),
          put(paint(blob([0.2, 0.24, 0.13], { detail: 2, lump: 0 }), 0x0b120f), [0, 2.5, 0.33], [0.3, 0.1, 0]),
          // The staff each of them was given, and the lamp it carries, out.
          wood([[0.86, -0.1, 0.3], [0.84, 1.6, 0.34], [0.8, 3.3, 0.3], [0.5, 3.6, 0.32]], [0.06, 0.055, 0.05, 0.03], seed + 3, { sides: 6, rings: 9, moss: 0.1 }),
          stone(limb([[0.44, 1.95, 0.1], [0.72, 1.6, 0.3], [0.83, 1.72, 0.36]], [0.17, 0.14, 0.1], { sides: 7, rings: 6 }), seed + 4, { moss: 0.4 }),
          ...lantern(0.48, 3.0, 0.32, 1.1).slice(1),
        ];
        for (let i = 0; i < 3 + grown * 5; i++) {
          const a = i * 2.1 + seed, h = 0.9 + ((i * 0.37 + grown) % 1) * (1.2 + grown * 1.4);
          g.push(wood([[Math.cos(a) * 1.3, -0.1, Math.sin(a) * 1.3], [Math.cos(a) * 0.72, 0.4, Math.sin(a) * 0.72], [Math.cos(a + 1) * 0.6, h * 0.6, Math.sin(a + 1) * 0.6], [Math.cos(a + 2.1) * 0.5, h, Math.sin(a + 2.1) * 0.5]], [0.05, 0.13, 0.1, 0.03], seed + 20 + i, { sides: 6, rings: 12, moss: 0.4 }));
        }
        if (grown > 0.4) g.push(wood([[0, 2.2, -0.2], [0.15, 3.2, -0.3], [-0.2, 4.6, -0.2], [0.1, 7, -0.3]], [0.45, 0.38, 0.32, 0.26], seed + 50, { sides: 9, rings: 14 }), ...crown([-0.1, 5, -0.2], [1.2, 0.5, 0.8], 3, 30, 0.32, seed + 60));
        g.push(...crown([-0.5, 2.0, 0.1], [0.4, 0.16, 0.3], 2, 16, 0.18, seed + 70));
        add(s, join(g), at, turn, k);
      };
      post([-0.75, 0, 1.2], 0.55, 1.12, 0.15, 610);
      post([1.75, 0, -1.9], 0.35, 1.15, 0.6, 640);
      post([3.3, 0, -6.4], 0.2, 1.2, 1, 680);
      trunks(s, [[-3.6, -1.5, 0.7, 0.3], [-2.4, -7, 0.7, -0.4], [5.6, -10, 0.9, 0.2], [-5.5, -11, 0.9, 0]]);
      for (const [x, z, r] of [[-2.2, 2.8, 0.7], [0.9, 3.1, 0.3], [2.6, 0.6, 0.5]] as const) add(s, ridgeRoot(true), [x, 0, z], r * 3, 1.2);
    },
  },
  {
    id: 'forest/inhabitants', size: WIDE, camera: { at: [0.6, 1.5, 10.6], to: [0.1, 1.75, 0], fov: 33 },
    key: { from: [-6, 8, 6], color: 0xffe9c4, power: 3.3 }, fill: { sky: 0xb8d8c8, ground: 0x26352c, power: 1.05 },
    ...FOREST, from: [-0.35, 0.35], haze: 0.75, shafts: 0.9, seed: 21, tint: 0.45,
    build(s) {
      ground(s, 0x56664c);
      actor(s, 'enemy.barkhide', [2.9, 0, -1.2], -0.5, 1.12);
      actor(s, 'enemy.sporecaster', [-0.35, 0, 0.9], 0.35, 1.18);
      actor(s, 'enemy.thornling', [-2.35, 0, 2.2], 0.9, 1.02); actor(s, 'enemy.thornling', [-3.7, 0, 1.0], 1.2, 0.95); actor(s, 'enemy.thornling', [-1.6, 0, 3.4], 0.3, 0.85);
      const stag = actor(s, 'enemy.lantern_stag', [-3.4, 0, -2.6], 0.85, 1.25);
      if (stag.parts.lantern) stag.parts.lantern.rotation.x = 0.15;
      lamplight(s, [-2.4, 3.1, -1.4], 0xffc06a, 16, 8);
      add(s, FOREST_LANDMARKS['forest.menhirs'](), [0.3, 0, -5.4], 0.1, 1.3);
      trunks(s, [[-6.6, -4, 0.8, 0.4], [6.7, -3.6, 0.8, -0.4], [4.4, -9, 0.7, 0], [-4.6, -10, 0.7, 0]]);
      hung(s, 5.3, 3.3, -1.5, 4, 1.5); hung(s, -6, 3.0, 0.4, 4, 1.5);
      add(s, tuft(true), [1.4, 0, 2.6], 0, 1.4); add(s, tuft(true), [4.4, 0, 1.2], 1, 1.5);
    },
  },
  {
    id: 'forest/guardian', size: TALL, camera: { at: [0.7, 4.1, 9.6], to: [0, 2.0, 0], fov: 43 },
    key: { from: [-6, 9, 7], color: 0xffdba6, power: 3.8 }, fill: { sky: 0xa8c8b6, ground: 0x24322a, power: 1.1 },
    ...FOREST, wash: 0x6a6a52, light: 0x9dffb0, from: [-0.1, 0.55], haze: 1.35, shafts: 1.6, disc: 0.0, seed: 34,
    build(s) {
      ground(s, 0x46503e);
      // The first tree's stump, the axe still in it, and the lamps that came down with the crown.
      add(s, join([
        wood([[0, -0.3, 0], [0.05, 0.9, 0], [0, 1.75, 0]], [2.7, 1.95, 1.75], 702, { sides: 20, rings: 9, ridge: 0.14, ridges: 8, foot: 0.8 }),
        put(paint(turned([[0, 0], [1.74, 0], [1.7, 0.09], [1.2, 0.05], [0, 0.07]], 20, { wobble: 0.07, seed: 4 }), 0xcbb27e), [0, 1.72, 0]),
        ...[0.35, 0.72, 1.08, 1.42].map((r, i) => put(paint(torus(r, 0.016, 4, 32).rotateX(Math.PI / 2), 0x6a4f30), [0.03 * i, 1.82, -0.02 * i])),
        ...[0.2, 1.1, 2.0, 2.9, 3.9, 5.1].map((a, k) => wood([[Math.cos(a) * 1.7, 0.9, Math.sin(a) * 1.7], [Math.cos(a) * 3, 0.35, Math.sin(a) * 3], [Math.cos(a) * 4.6, -0.2, Math.sin(a) * 4.6]], [0.7, 0.42, 0.05], 720 + k, { sides: 9, rings: 9 })),
        ...[[1.1, 0.9, 0.55], [-1.2, 0.7, 0.7], [0.4, -1.4, 0.9], [-0.6, -1.3, 0.6]].map(([x, z, h], i) => put(paint(limb([[0, 0, 0], [0.03, h * 0.6, 0], [0.08, h, 0]], [0.16, 0.1, 0.01], { sides: 5, rings: 3 }), 0xb7a070), [x, 1.7, z], [0, i, 0])),
      ]), [0, 0, 0], 0.4);
      add(s, join([
        // Handle up and to the right, the bit sunk in the wood.
        put(walnut(limb([[0, 0, 0], [0.06, 1.1, 0], [-0.04, 2.3, 0], [0.05, 2.5, 0]], [0.075, 0.06, 0.07, 0.085], { sides: 8, rings: 10 }), 5), [0, 0, 0]),
        paint(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.2, 0.18], [0.16, 0.2], [0.62, 0.46], [0.74, 0.02], [0.66, -0.42], [0.16, -0.14], [-0.2, -0.12]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 1 }).translate(0, 0, -0.05).deleteAttribute('uv'), 0xb4bab4),
      ]), [0.62, 2.12, 0.75], 0, 1.05).rotation.set(0.1, -0.45, -0.62);
      // What it remembered, going up out of the wood.
      const wisps: Geo[] = [];
      for (let i = 0; i < 7; i++) { const a = i * 0.9, x = Math.cos(a) * 0.75, z = Math.sin(a) * 0.6; wisps.push(paint(limb([[x, 1.8, z], [x * 0.7 + Math.sin(i) * 0.3, 2.7 + i * 0.12, z * 0.7], [x * 0.3 - Math.cos(i) * 0.35, 3.8 + i * 0.16, z * 0.3 - 0.4], [-0.5, 5.2 + i * 0.1, -2.2]], [0.012, 0.035, 0.03, 0.006], { sides: 5, rings: 16 }), glowing(0x8dffb4, 0.75))); }
      add(s, join(wisps));
      lamplight(s, [0, 2.6, 0.3], 0x9dffb0, 16, 7);
      for (const [x, z, k, r] of [[-2.7, 2.5, 1.5, 1.4], [2.5, 3.0, 1.35, -1.2], [1.3, 4.2, 1.2, 0.8], [-1.3, 3.9, 1.1, 1.7]] as const) { const l = add(s, join(lantern(0, 0, 0, 1)), [x, 0.18, z], r, k); l.rotation.z = r; }
      trunks(s, [[-4.4, -5, 0.75, 0.3], [4.6, -6, 0.8, -0.3], [-3, -11, 0.7, 0], [2.6, -12, 0.7, 0]]);
      // Whoever swung it, already leaving: antlers where there were none yesterday.
      const w = actor(s, 'enemy.warden', [-1.5, 0, -7.6], 0.55, 0.92);
      if (w.parts.core) w.parts.core.visible = true;
    },
  },
  {
    id: 'forest/boss', size: [1700, 1150], camera: { at: [1.0, 1.05, 7.7], to: [-0.95, 3.05, 0], fov: 46, roll: -0.02 },
    key: { from: [-5, 9, 5], color: 0xffe6b8, power: 3.0 }, fill: { sky: 0x7fa090, ground: 0x142019, power: 0.6 },
    ...FOREST, wash: 0x48625a, light: 0xb8ff7a, from: [0.42, 0.2], haze: 0.9, shafts: 1.7, seed: 55, tint: 0.5, exposure: 1.1,
    build(s) {
      ground(s, 0x36432f);
      const w = actor(s, 'enemy.warden', [0.6, 0, 0], -0.1, 1.08);
      if (w.parts.cageL) w.parts.cageL.rotation.y = -0.75;
      if (w.parts.cageR) w.parts.cageR.rotation.y = 0.75;
      if (w.parts.armR) w.parts.armR.rotation.x = -0.35;
      lamplight(s, [0.6, 2.4, 1.6], 0xa8ff66, 20, 7);
      trunks(s, [[-5.8, -4, 0.8, 0.5], [5.9, -3.5, 0.9, -0.5], [-3.5, -10, 0.7, 0], [4, -11, 0.7, 0], [0.4, -14, 0.8, 0]]);
      // Every lamp in the forest leaning toward him.
      for (const [x, y, z, k] of [[-4.6, 3.6, 0.6, 1.5], [-3.1, 4.7, -2.6, 1.4], [4.3, 4.5, -0.6, 1.5], [3.2, 5.4, -3.4, 1.4], [-6.2, 4.9, -3, 1.4]] as const) {
        const l = add(s, join([...lantern(0, -0.46, 0, 1), paint(limb([[0, 0, 0], [0, 4, 0]], [0.014, 0.014], { sides: 4, rings: 1 }), 0x20242a)]), [x, y, z], 0, k);
        l.rotation.z = Math.sign(x - 0.6) * -0.38;
        lamplight(s, [x, y - 0.5, z + 0.5], 0xffb45c, 8, 6);
      }
      for (const [x, z] of [[-3.2, 2.6], [3.6, 1.8], [-1.6, 3.4]] as const) add(s, ridgeRoot(true), [x, 0, z], x, 1.5);
      add(s, stump(true), [-3.9, 0, 1.6], 1, 1.1);
    },
  },
  {
    id: 'forest/springhead', size: TALL, camera: { at: [1.1, 2.5, 5.6], to: [0, 1.05, -0.3], fov: 44 },
    key: { from: [-3, 8, 3], color: 0xe8f4d8, power: 2.8 }, fill: { sky: 0x9cc8c0, ground: 0x1a2a26, power: 0.8 },
    ...FOREST, light: 0x8dffe0, wash: 0x55807a, from: [-0.15, 0.2], haze: 0.8, shafts: 1.1, seed: 62,
    build(s) {
      ground(s, 0x44553f);
      add(s, FOREST_LANDMARKS['forest.springhead'](), [0, 0, 0], 0, 1.25);
      lamplight(s, [0, 1.4, 0.4], 0x7dffdc, 14, 6);
      // Four strokes on the rim and a fifth, shorter.
      add(s, join([-0.4, -0.2, 0, 0.2, 0.42].map((x, i) => put(paint(block(0.045, i === 4 ? 0.13 : 0.3, 0.03), i === 4 ? 0xe8dfc0 : 0x1c241e), [x, 0.22, 1.02], [0, 0, (i - 2) * 0.04]))), [0, 0, 0.3]);
      add(s, join(caps([[-1.5, 0, 1.4, 0.18], [-1.25, 0, 1.7, 0.12], [1.7, 0, 1.1, 0.2], [1.45, 0, 1.5, 0.1]], 9)));
      trunks(s, [[-2.9, -2.4, 0.6, 0.6], [3, -2.8, 0.65, -0.6], [0.4, -5, 0.8, 0]]);
      for (const [x, z] of [[-1.9, 0.9], [2.1, 0.4], [0.9, 2.5]] as const) add(s, tuft(true), [x, 0, z], x, 1.3);
    },
  },
  {
    id: 'forest/heart', size: TALL, camera: { at: [-2.6, 0.9, 5.6], to: [0.1, 3.0, 0], fov: 44, roll: 0.05 },
    key: { from: [6, 7, 4], color: 0xffe6b8, power: 2.8 }, fill: { sky: 0x9ab8a8, ground: 0x1c2a22, power: 0.8 },
    ...FOREST, light: 0xc8ff8a, from: [0, 0.05], haze: 0.5, shafts: 1.8, seed: 71, tint: 0.5,
    build(s) {
      ground(s, 0x36432f);
      const w = actor(s, 'enemy.warden', [0, 0, 0], 0.1, 1);
      if (w.parts.cageL) w.parts.cageL.rotation.y = -1.25;
      if (w.parts.cageR) w.parts.cageR.rotation.y = 1.25;
      w.body.rotation.x = 0.16;
      lamplight(s, [-0.4, 2.2, 1.6], 0xb8ff7a, 6, 5);
      const out: Geo[] = [];
      for (let i = 0; i < 9; i++) { const a = -1.3 + i * 0.32; out.push(paint(limb([[Math.sin(a) * 0.1, 2.2, 0.5], [Math.sin(a) * 0.8, 2.3 + Math.cos(a) * 0.5, 1.2], [Math.sin(a) * 1.7, 2.6 + Math.cos(a) * 1.3, 1.3], [Math.sin(a) * 2.4, 3.2 + Math.cos(a) * 1.5, 0.9]], [0.008, 0.016, 0.014, 0.004], { sides: 4, rings: 12 }), glowing(0xd8ff9c, 0.5))); }
      add(s, join(out));
      trunks(s, [[-4.4, -5, 0.8, 0.4], [4.6, -5, 0.8, -0.4]]);
    },
  },
  forestCard('thornling', 'enemy.thornling', [0, 0.62, 0], 3.7),
  forestCard('sporecaster', 'enemy.sporecaster', [0, 0.82, 0], 4.9),
  forestCard('duskstalker', 'enemy.duskstalker', [0, 0.9, 0], 5.2),
  forestCard('barkhide', 'enemy.barkhide', [0, 1.15, 0], 6.6),
  forestCard('shaman', 'enemy.shaman', [0, 1.05, 0], 5.8),
  forestCard('gloomwing', 'enemy.gloomwing', [0, 0.95, 0], 5.2),
  forestCard('bramblebomb', 'enemy.bramblebomb', [0, 0.6, 0], 3.9),
  forestCard('lantern_stag', 'enemy.lantern_stag', [0, 1.35, 0.3], 7.6, 0.75),

  {
    id: 'orin/origin', size: TALL, camera: { at: [0.4, 0.9, 7.4], to: [0, 3.35, 0], fov: 52 },
    key: { from: [3, 8, 6], color: 0xf4e8ff, power: 2.6 }, fill: { sky: 0xb8b0e0, ground: 0x2a2438, power: 0.8 },
    ...ORIN, light: 0xffe2a8, from: [0, 0.42], haze: 0.5, shafts: 0.4, seed: 81, exposure: 1.5,
    async build(s) {
      ground(s, 0x5a5470, 0.0);
      // The painted dome: ribs and stars, seen from the floor.
      const ribs: Geo[] = [];
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.52; ribs.push(marble(limb([[Math.cos(a) * 5.4, 2.6, Math.sin(a) * 5.4], [Math.cos(a) * 4.6, 5.4, Math.sin(a) * 4.6], [Math.cos(a) * 2.6, 7.2, Math.sin(a) * 2.6], [0, 7.9, 0]], [0.2, 0.17, 0.13, 0.1], { sides: 6, rings: 14 }), 800 + i)); ribs.push(marble(limb([[Math.cos(a) * 5.4, 0, Math.sin(a) * 5.4], [Math.cos(a) * 5.4, 2.7, Math.sin(a) * 5.4]], [0.32, 0.26], { sides: 8, rings: 4 }), 820 + i)); }
      ribs.push(brass(torus(2.65, 0.05, 5, 40).rotateX(Math.PI / 2).translate(0, 7.15, 0)), brass(torus(4.6, 0.06, 5, 48).rotateX(Math.PI / 2).translate(0, 5.4, 0)));
      add(s, join(ribs));
      const sky: Array<readonly [number, number, number, number]> = [];
      for (let i = 0; i < 84; i++) { const a = i * 2.399, t = 0.12 + ((i * 0.618) % 1) * 0.85, r = 5.0 * Math.sin(t * 1.35), y = 2.9 + 4.8 * Math.cos(t * 1.35); sky.push([Math.cos(a) * r, y, Math.sin(a) * r, i % 5 === 0 ? 0.13 : 0.065]); }
      stars(s, sky, 0xffe6b0, 1.2);
      // The ladder, and whoever was small enough to be sent up it.
      const rails: Geo[] = [walnut(limb([[-0.36, 0, 1.6], [-0.26, 4.2, -0.35]], [0.05, 0.045], { sides: 6, rings: 3 }), 3), walnut(limb([[0.36, 0, 1.6], [0.26, 4.2, -0.35]], [0.05, 0.045], { sides: 6, rings: 3 }), 4)];
      for (let i = 1; i < 11; i++) { const t = i / 11; rails.push(walnut(limb([[-0.36 + 0.1 * t, 4.2 * t, 1.6 - 1.95 * t], [0.36 - 0.1 * t, 4.2 * t, 1.6 - 1.95 * t]], [0.03, 0.03], { sides: 5, rings: 1 }), 10 + i)); }
      add(s, join(rails), [0.35, 0, 0], 0);
      await hero(s, 'char.orin', [0.35, 2.75, 0.28], Math.PI + 0.35, { clip: 'select', t: 0.55, over: 'cast', ot: 0.12, k: 0.92 });
      add(s, RUINS_LANDMARKS['arc.cabinet'](), [-4.2, 0, -3], 0.7, 0.9); add(s, RUINS_LANDMARKS['arc.fallenLibrary'](), [4.6, 0, -3.2], -0.7, 0.9);
      lamplight(s, [0.4, 5.5, 1], 0xffe2b0, 20, 9);
    },
  },
  {
    id: 'orin/past', size: TALL, camera: { at: [-1.7, 2.1, 6.4], to: [0.25, 1.9, 0], fov: 42 },
    key: { from: [-4, 6, 4], color: 0xffe2b4, power: 2.6 }, fill: { sky: 0x9a92c8, ground: 0x241e34, power: 0.6 },
    ...ORIN, light: 0xffd796, wash: 0x766a7c, from: [0.35, 0.3], haze: 0.7, shafts: 0.8, seed: 93, tint: 0.5, exposure: 1.5,
    async build(s) {
      ground(s, 0x4e475e, 0);
      actor(s, 'enemy.archivist', [1.15, 0.25, -1.5], -0.45, 0.82);
      await hero(s, 'char.orin', [-0.85, 0, 1.7], 2.65, { clip: 'idle', t: 0.4, k: 1 });
      // The ledger between them, being closed.
      add(s, join([marble(block(2.1, 1.0, 0.9, { chamfer: 0.06, wear: 0.03, seed: 5 }), 5), ...openBook([0, 1.08, 0], 0.95, [0, 0, 0], { glow: 0.35, lines: 6 })]), [0.35, 0, 0.35], -0.4);
      add(s, join([...tome([0, 0, 0], 0.6, 0.45, 0.16, 0.3, 0x6b3535), ...tome([0.05, 0.16, 0], 0.55, 0.4, 0.14, -0.2, 0x39466a), ...tome([0, 0.3, 0], 0.5, 0.4, 0.13, 0.6, 0x4f5636)]), [-2.2, 0, 0.4]);
      add(s, RUINS_LANDMARKS['arc.fallenLibrary'](), [-3.4, 0, -4.4], 0.4, 1.15); add(s, RUINS_LANDMARKS['arc.cabinet'](), [4.4, 0, -4.4], -0.5, 1.1);
      lamplight(s, [0.2, 2.2, 1.2], 0xffcf8a, 7, 6); lamplight(s, [-2.6, 2.4, 3.6], 0xd8c8ff, 14, 6);
    },
  },
  {
    id: 'orin/road', size: WIDE, camera: { at: [-0.5, 1.5, 8.6], to: [0.4, 2.75, 0], fov: 42 },
    key: { from: [-3, 8, 8], color: 0xe6dcff, power: 3.2 }, fill: { sky: 0xb4c8cc, ground: 0x303a40, power: 1.3 },
    ...ORIN, wash: 0x5c6c7a, light: 0xffc56e, from: [0.55, 0.62], haze: 1.6, shafts: 1.3, seed: 104, exposure: 1.4,
    async build(s) {
      ground(s, 0x465048);
      trunks(s, [[-5.6, 0.6, 0.8, 0.5], [-3.6, -3, 0.7, -0.3], [5.9, -0.6, 0.8, -0.4], [3.9, -5, 0.7, 0.3], [-6.8, -7, 0.9, 0], [7.4, -8, 0.9, 0], [-1.6, -11, 0.7, 0]]);
      add(s, bough([[-5.4, 5.0, 0.6], [-3.6, 4.7, 0.9], [-1.8, 4.3, 1.0], [-0.3, 4.45, 0.8]], 0.26, 1041));
      hung(s, -1.35, 2.2, 1.0, 2.0, 1.6); lamplight(s, [-1.35, 2.4, 1.6], 0xffb45c, 22, 8);
      await hero(s, 'char.orin', [-0.35, 0, 1.5], -0.75, { clip: 'select', t: 0.6, over: 'cast', ot: 0.1, k: 1.12 });
      // The one star left, and behind the traveler the roots already moving.
      stars(s, [[5.0, 7.0, -8, 0.24]], 0xe8d0ff, 2.0);
      add(s, join([[2.2, 0], [3.0, 1], [3.7, 2], [1.7, 3]].map(([x, i]) => wood([[x + 1.5, -0.2, -1.5], [x + 0.8, 1.7 + i * 0.5, -1.0], [x - 0.3, 2.5 + i * 0.35, -0.5], [x - 1.3, 1.9 + i * 0.3, 0]], [0.34, 0.26, 0.17, 0.02], 1050 + i, { sides: 8, rings: 14, moss: 0.2 }))));
      add(s, FOREST_LANDMARKS['forest.gate'](), [3.4, 0, -4.8], -0.35, 1.3);
    },
  },
  {
    id: 'orin/portrait', size: TALL, camera: { at: [0.5, 1.35, 4.5], to: [0, 1.62, 0], fov: 32 },
    key: { from: [2, 3.5, 6], color: 0xffeedd, power: 3.6 }, fill: { sky: 0xc8baf4, ground: 0x4a3c66, power: 1.6 },
    ...ORIN, from: [0.1, 0.5], haze: 0.35, shafts: 1.2, seed: 117, tint: 0.65, exposure: 1.6,
    async build(s) {
      ground(s, 0x453d5c, 0, 12);
      await hero(s, 'char.orin', [0, 0, 0], 0.18, { clip: 'select', t: 0.62, over: 'cast', ot: 0.12, face: 'expr_determined', k: 1.05 });
      stars(s, [[-0.86, 1.95, 0.1, 0.05], [-0.42, 2.52, -0.2, 0.062], [0.6, 2.46, -0.2, 0.05]], 0xe2c4ff, 2.0);
      add(s, join([[[-0.86, 1.95, 0.1], [-0.42, 2.52, -0.2]], [[-0.42, 2.52, -0.2], [0.6, 2.46, -0.2]]].map((p) => paint(limb(p as unknown as Vec3[], [0.009, 0.009], { sides: 4, rings: 1 }), glowing(0xc79aff, 0.7)))));
      add(s, RUINS_LANDMARKS['arc.orrery'](), [0.4, -0.6, -7.4], 0.2, 1.1);
      lamplight(s, [-0.5, 2.3, 1.2], 0xc79aff, 5, 5);
    },
  },
  {
    id: 'orin/margins', size: TALL, camera: { at: [0.5, 4.0, 3.3], to: [-0.05, 0.7, 0], fov: 37, roll: 0.08 },
    key: { from: [-3, 5, 1], color: 0xffd9a4, power: 3.0 }, fill: { sky: 0xb8a8e0, ground: 0x3a3050, power: 1.7 },
    ...ORIN, light: 0xffd796, from: [-0.45, 0.45], haze: 0.1, shafts: 0.4, seed: 121, tint: 0.55,
    build(s) {
      add(s, join([
        walnut(block(3.6, 0.2, 2.6, { chamfer: 0.04, wear: 0.02, seed: 7 }), 7).translate(0, 0.5, 0),
        ...openBook([0.05, 0.76, 0.1], 0.85, [0, 0.15, 0], { lines: 8 }), ...page([-0.95, 0.72, 0.55], 0.5, [0, 0.5, 0], 3, true), ...page([1.0, 0.73, -0.5], 0.55, [0, -0.4, 0], 5, true),
        ...tome([-1.05, 0.7, -0.6], 0.6, 0.45, 0.16, 0.4, 0x6b3535), ...tome([-1.05, 0.86, -0.6], 0.5, 0.4, 0.13, 0.1, 0x39466a),
        // A stub of chalk, and a sleeve's cuff laid by it.
        put(paint(turned([[0, 0], [0.04, 0], [0.04, 0.3], [0.03, 0.31], [0, 0.31]], 8), 0xf2efe6), [0.75, 0.75, 0.62], [Math.PI / 2, 0, 0.7]),
        ...lantern(-0.25, 0.72, -0.95, 1.3),
      ]));
      add(s, join([[-0.3, 0.98, 0.0], [-0.1, 0.99, -0.22], [0.16, 0.98, -0.1], [0.3, 0.97, 0.16], [0.52, 0.96, 0.02]].map(([x, y, z]) => paint(octa(0.028).translate(x, y, z), glowing(0xc79aff, 0.9)))));
      lamplight(s, [-0.5, 1.7, -0.9], 0xffc56e, 1.6, 4);
      ground(s, 0x2c2638, 0, 14);
    },
  },
  {
    id: 'orin/hands', size: TALL, camera: { at: [-0.7, 2.7, 4.9], to: [0.3, 1.3, 0.6], fov: 38 },
    key: { from: [3, 7, 6], color: 0xe8e4ff, power: 3.4 }, fill: { sky: 0xb8b0e0, ground: 0x3a3252, power: 1.2 },
    ...ORIN, light: 0xa8bcff, wash: 0x61688c, from: [0.5, 0.6], haze: 0.8, shafts: 1.5, seed: 133, exposure: 1.5,
    build(s) {
      ground(s, 0x484258, 0);
      add(s, RUINS_LANDMARKS['arc.lectern'](), [-0.1, 0, -0.6], 0.2, 1.1);
      // The desk, its one drawer open, and a sheet folded small.
      add(s, join([walnut(block(2.2, 1.0, 1.0, { chamfer: 0.05, wear: 0.02, seed: 9 }), 9), walnut(box(0.9, 0.24, 0.7), 10, 0.7).translate(0.3, 0.55, 0.75), ...page([-0.55, 1.03, 0.25], 0.5, [0, 0.35, 0], 9, true), brass(blob([0.06, 0.06, 0.06], { detail: 1, lump: 0 })).translate(0.3, 0.62, 1.14), ...tome([-0.75, 1.0, 0], 0.6, 0.45, 0.16, 0.2, 0x54405e)]), [0.5, 0, 1.5], -0.25);
      // Two gloves: the hands he had before the thousand.
      for (const [x, r] of [[-0.05, 0.4], [0.35, -0.3]] as const) add(s, join([
        paper(blob([0.1, 0.05, 0.13], { detail: 2, lump: 0.06 }), 3), ...[-0.07, -0.025, 0.025, 0.07].map((o, i) => paper(limb([[o, 0, 0.1], [o * 1.2, 0.02, 0.2], [o * 1.3, -0.01, 0.28 - Math.abs(i - 1.5) * 0.02]], [0.026, 0.024, 0.016], { sides: 5, rings: 4 }), 4 + i)), paper(limb([[0.09, 0, 0], [0.16, 0.01, 0.08]], [0.03, 0.02], { sides: 5, rings: 3 }), 9),
      ]), [x * 1.7 + 0.08, 1.06, 1.72], r + 2.8, 1.7);
      lamplight(s, [0.7, 1.7, 2.4], 0xb8c8ff, 9, 5);
      add(s, RUINS_LANDMARKS['arc.fallenLibrary'](), [-3.6, 0, -4], 0.5, 1.1);
    },
  },
  {
    id: 'orin/needle', size: TALL, camera: { at: [0.35, 2.1, 3.0], to: [0, 0.95, 0], fov: 38, roll: -0.05 },
    key: { from: [-3, 5, 2], color: 0xeae2ff, power: 2.7 }, fill: { sky: 0x9a92c8, ground: 0x1c1630, power: 0.6 },
    ...ORIN, from: [0.05, 0.05], haze: 0.1, shafts: 1.3, seed: 142, tint: 0.5,
    build(s) {
      ground(s, 0x2c2540, 0.0, 14);
      const ringOf = (r: number, w: number) => brass(torus(r, w, 8, 48).rotateX(Math.PI / 2), 2);
      add(s, join([
        brass(turned([[0, 0], [1.05, 0], [1.12, 0.1], [1.05, 0.2], [0.95, 0.16], [0, 0.14]], 40), 4), ringOf(1.04, 0.05).translate(0, 0.2, 0), ringOf(0.72, 0.014).translate(0, 0.16, 0),
        ...[...Array(24).keys()].map((i) => { const a = (i / 24) * Math.PI * 2; return paint(block(0.018, 0.02, i % 6 ? 0.08 : 0.2).translate(0, 0, 0.86).rotateY(a), 0x1a1430).translate(0, 0.15, 0); }),
        put(paint(blob([0.07, 0.05, 0.07], { detail: 2, lump: 0 }), 0x1a1430), [0, 0.2, 0]),
      ]), [0, 0.55, 0], 0.3).rotation.x = 0.1;
      // The needle has left the dial and points up, off the page.
      add(s, join([lit(limb([[0, 0.05, 0], [0.02, 0.7, 0], [0.0, 1.5, 0]], [0.012, 0.055, 0.003], { sides: 4, rings: 4 }), 0xd9b0ff, 1.0)]), [0, 0.75, 0], 0.2).rotation.set(-0.35, 0, -0.42);
      stars(s, [[1.05, 2.6, -1.2, 0.06]], 0xf0e0ff, 2.2);
      lamplight(s, [0.2, 1.6, 0.4], 0xc79aff, 6, 4);
      add(s, walnut(block(4, 0.3, 3, { chamfer: 0.05, wear: 0.03, seed: 3 }), 3), [0, 0.22, 0], 0.15);
    },
  },
  {
    id: 'orin/star', size: WIDE, camera: { at: [-1.6, 1.5, 9.2], to: [0.4, 2.9, 0], fov: 44 },
    key: { from: [3, 6, -8], color: 0xf0e4ff, power: 4.2 }, fill: { sky: 0x6a5c9a, ground: 0x120c22, power: 0.4 },
    ...ORIN, ink: 0x0d0a1c, wash: 0x4a3f72, from: [0.32, 0.28], haze: 0.7, shafts: 2.4, disc: 0.15, seed: 155,
    async build(s) {
      // The gap seen from behind: torn cloth around a round hole, and light from the far side.
      const torn: Geo[] = [];
      for (let i = 0; i < 15; i++) { const a = (i / 15) * Math.PI * 2, k = 1.15 + (i % 3) * 0.14; torn.push(paint(limb([[2.0 + Math.cos(a) * k, 4.3 + Math.sin(a) * k, -3], [2.0 + Math.cos(a + 0.12) * 2.6, 4.3 + Math.sin(a + 0.12) * 2.6, -3.4], [2.0 + Math.cos(a + 0.2 + (i % 4) * 0.03) * 16, 4.3 + Math.sin(a + 0.2) * 16, -5]], [0.02, 0.1 + (i % 3) * 0.05, 1.5], { sides: 5, rings: 12, flat: 0.5 }), 0x3a3158)); }
      add(s, join(torn));
      const isle: Geo = join([marble(turned([[0, -2.6], [0.6, -1.8], [1.9, -0.7], [2.9, -0.15], [3.0, 0], [0, 0.04]], 14, { wobble: 0.16, seed: 6 }), 6, { tone: 0.6 }), ...tome([1.6, 0.02, 0.6], 0.6, 0.45, 0.16, 0.3, 0x54405e), ...page([0.9, 0.05, 1.2], 0.45, [0, 0.4, 0], 4, true)]);
      add(s, isle, [-1.4, 0, 0.6]);
      add(s, VOID_LANDMARKS['void.splitArch'](), [6.4, -0.6, -4.5], -0.5, 1.1);
      await hero(s, 'char.orin', [-1.7, 0.03, 0.9], 2.35, { clip: 'idle', t: 1.2, k: 1.15 });
      add(s, marble(turned([[0, -1.1], [0.4, -0.7], [1, -0.1], [0, 0]], 9, { wobble: 0.2, seed: 9 }), 9, { tone: 0.5 }), [3.9, 0.6, -1.4]); add(s, marble(turned([[0, -0.8], [0.3, -0.5], [0.7, -0.1], [0, 0]], 8, { wobble: 0.2, seed: 10 }), 10, { tone: 0.5 }), [1.9, 1.4, -2.2]);
    },
  },
];
