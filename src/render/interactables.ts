import * as THREE from 'three';
import { glowMat, mesh, rig, std, track, type ModelRig } from './models';
import { blob, block, Hand, join, limb, noise3, paint, plate, put, sculpted, surface, turned, type Paint, type Pieces, type SurfacePaint, type Vec3 } from './sculpt';

/**
 * What the player walks up to and uses: chest, blood shrine, exit gate, Fusion Loom and the pedestals of sigils,
 * relics and shop items (docs/visual-overhaul/ART_DIRECTION_2.md). They stand in every biome, so they are made of
 * worn stone, old wood, dead root, tarnished gold and thread, never of leaves.
 *
 * Each model is sculpted once and kept; a rig gets its own copy of the geometry, because a reward can appear in the
 * middle of play and a rig disposes what it holds. The `color` argument only tints the light, never the geometry.
 */

/** The legendary rarity color (RARITY_HEX in entities.ts, checked by the tests): its pedestal gets a crown of shards. */
export const LEGENDARY_LIGHT = 0xffb347;

// ---------------------------------------------------------------- helpers

/** Moves every point of an unpainted form: dents, leans, broken rims. */
export function warp(g: THREE.BufferGeometry, f: (p: THREE.Vector3) => void): THREE.BufferGeometry {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    f(p.fromBufferAttribute(pos, i));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  return g;
}

/** `paint` plus `aGlow`: the share of its painted color a point gives off as light. */
export function piece(form: THREE.BufferGeometry, how: Paint | number, glow: number | ((p: THREE.Vector3, n: THREE.Vector3) => number) = 0, crease = 32): THREE.BufferGeometry {
  const g = paint(form, how, crease);
  g.deleteAttribute('uv');
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const out = new Float32Array(pos.count);
  if (typeof glow === 'number') out.fill(glow);
  else {
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) out[i] = glow(p.fromBufferAttribute(pos, i), n.fromBufferAttribute(nor, i));
  }
  g.setAttribute('aGlow', new THREE.BufferAttribute(out, 1));
  return g;
}

/** Light that follows the paint: the emissive color times the vertex color times `aGlow`. One program for all of them. */
function lit(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.vertexColors = true;
  m.flatShading = false;
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vKzsGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKzsGlow = aGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vKzsGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb * vKzsGlow;');
  };
  m.customProgramCacheKey = () => 'kzs-interactable';
  return m;
}

export const paintedMat = () => lit(std(0xffffff, { roughness: 0.85, emissive: new THREE.Color(0xffffff) }));
export const metalMat = (metalness = 0.4) => lit(std(0xffffff, { roughness: 0.42, metalness, emissive: new THREE.Color(0xffffff) }));
/** Magic: gives off `color` where its paint is light, and still takes a little light, so facets read. */
export function magicMat(color: number, intensity: number): THREE.MeshStandardMaterial {
  const m = lit(glowMat(color, intensity));
  m.color.set(color).multiplyScalar(0.3);
  return m;
}

export const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
export const tone = (hex: number) => new THREE.Color(hex);
export const polar = (a: number, r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];

/** A band of rectangular section over an arc in the YZ plane, `w` wide along x: straps and hoops. */
function strap(path: ReadonlyArray<readonly [number, number]>, w: number, t: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  path.forEach(([y, z], i) => {
    const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    const [dy, dz] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dy, dz);
    const [ny, nz] = [dz / l, -dy / l];
    for (const [s, k] of [[-1, 0], [-0.7, 1], [0.7, 1], [1, 0]]) pos.push((s * w) / 2, y + ny * t * k, z + nz * t * k);
  });
  for (let i = 0; i < path.length - 1; i++) for (let j = 0; j < 4; j++) {
    const a = i * 4 + j, d = i * 4 + ((j + 1) % 4);
    idx.push(a, a + 4, d, d, a + 4, d + 4);
  }
  const e = (path.length - 1) * 4;
  idx.push(0, 1, 2, 0, 2, 3, e, e + 2, e + 1, e, e + 3, e + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------- materials

const STONE: SurfacePaint = { base: 0x8b867b, mottle: 0x5c5d60, mottleSize: 4, foot: 0x2c2c30, footHeight: 0.16, edge: 0.35 };
export const ROOT: SurfacePaint = { base: 0x6d5340, mottle: 0x35271f, mottleSize: 7, foot: 0x231b18, footHeight: 0.1 };
const IRON: SurfacePaint = { base: 0x8f8a86, mottle: 0x5e4334, mottleSize: 9, edge: 0.6 };
/** Faces turned to the camera are always turned from the key light: a trace of their own color keeps them readable. */
const FILL = 0.1;
const GOLD: SurfacePaint = { base: 0xd9ab52, mottle: 0x7d5a2c, mottleSize: 8, edge: 0.4 };

/** A hewn stone; `cracked` splits it from the top edge down its front face. */
export function hewn(w: number, h: number, d: number, opts: NonNullable<Parameters<typeof block>[3]>, look: SurfacePaint, cracked = false): THREE.BufferGeometry {
  const stone = piece(block(w, h, d, opts), surface(look));
  if (!cracked) return stone;
  const hand = new Hand((opts.seed ?? 1) + 500);
  const x = hand.off(w * 0.2);
  const z = d / 2 + 0.004;
  const path: Vec3[] = [[x + hand.off(0.05), h + 0.002, z - d * 0.45], [x, h - 0.004, z - 0.03], [x + hand.off(0.05), h * 0.66, z], [x + hand.off(0.06), h * 0.42, z], [x + hand.off(0.08), h * 0.16, z]];
  return join([stone, piece(limb(path, [0.004, 0.012, 0.012, 0.01, 0.003], { sides: 3, rings: 6 }), 0x1d1a1c)]);
}

/** Old boards: grain along x (or y), darker toward the ends, pale where the edge has worn. */
export function wood(length: number, along: 'x' | 'y', seed: number, inside?: (p: THREE.Vector3, n: THREE.Vector3) => boolean): Paint {
  const [light, dark, worn, black] = [tone(0xa36f42), tone(0x563722), tone(0xc79c6a), tone(0x120b07)];
  return (p, n, out) => {
    const [l, c] = along === 'x' ? [p.x, p.y] : [p.y, p.x];
    out.copy(light).lerp(dark, noise3(l * 2.2, c * 26, p.z * 9, seed) * 0.95);
    const flat = Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z));
    if (flat < 0.95) out.lerp(worn, 0.55);
    if (along === 'x') out.lerp(dark, 0.6 * smooth((Math.abs(l) / (length / 2) - 0.75) * 4));
    if (inside?.(p, n)) out.copy(black);
  };
}

// ---------------------------------------------------------------- chest

/** Hinge line of the lid: the back top edge of the coffer. */
const HINGE: Vec3 = [0, 0.5, -0.3];

/** A reliquary the roots have claimed: warped boards under iron, a plank missing its corner, a lock tied like a knot. */
function chestPieces(): Pieces {
  const board = (w: number, h: number, d: number, seed: number, inner: Vec3) => piece(block(w, h, d, { chamfer: 0.016, wear: 0.012, seed }),
    wood(w, w > d ? 'x' : 'y', seed, (_p, n) => n.x * inner[0] + n.z * inner[2] > 0.6), FILL);
  const hand = new Hand(12);
  const coins = Array.from({ length: 11 }, (_, i) => {
    const [x, z] = [-0.3 + (i % 5) * 0.15 + hand.off(0.04), [0.13, 0, -0.1][Math.floor(i / 5)] + hand.off(0.03)];
    const light = hand.range(0.6, 1);
    return piece(put(turned([[0.062, 0], [0.062, 0.018], [0, 0.022]], 6), [x, 0.325 - Math.abs(x) * 0.25 - Math.abs(z) * 0.25, z], [hand.off(0.6), 0, hand.off(0.6)]), (_p, n, out) => out.set(0xffb040).multiplyScalar(light * (n.y > 0.5 ? 1 : 0.45)), 0.7, 30);
  });
  const painted = [
    // Front and back in two boards each, one board per side.
    board(0.88, 0.21, 0.06, 2, [0, 0, -1]).translate(0, 0.05, 0.265), board(0.9, 0.21, 0.065, 3, [0, 0, -1]).translate(0.01, 0.275, 0.268),
    board(0.88, 0.44, 0.06, 4, [0, 0, 1]).translate(0, 0.05, -0.265),
    board(0.06, 0.44, 0.52, 5, [1, 0, 0]).translate(-0.42, 0.05, 0), board(0.06, 0.44, 0.52, 6, [-1, 0, 0]).translate(0.42, 0.05, 0),
    piece(block(0.84, 0.05, 0.5, { chamfer: 0.01 }), 0x0e0806).translate(0, 0.05, 0),
    // Inside: old coin and two shards of script, lit by themselves.
    piece(warp(blob([0.38, 0.12, 0.22], { detail: 1, lump: 0.35, grain: 2.6, seed: 4 }), (p) => { p.y = Math.max(p.y, -0.04); }),
      (p, _n, out) => out.set(0x241003).lerp(tone(0x6a4410), smooth(p.y * 8)), 0.6, 20).translate(0, 0.2, 0),
    ...coins,
    piece(put(block(0.09, 0.22, 0.05, { taper: 0.5, wear: 0.01, seed: 8 }), [-0.2, 0.26, 0.0], [0.3, 0.4, 0.45]), 0xffe2a0, 0.9),
    piece(put(block(0.07, 0.17, 0.05, { taper: 0.5, wear: 0.01, seed: 9 }), [0.24, 0.25, -0.08], [-0.4, 0.2, -0.45]), 0xffd080, 0.9),
    // Roots: one climbs the corner toward the lid, the others hold the foot.
    piece(limb([[-0.68, -0.02, 0.4], [-0.58, 0.05, 0.38], [-0.52, 0.2, 0.33], [-0.5, 0.38, 0.27], [-0.47, 0.5, 0.2]], [0.03, 0.1, 0.095, 0.08, 0.075], { sides: 6, rings: 8, knots: 0.2, seed: 2 }), surface(ROOT)),
    piece(limb([[-0.6, 0, 0.3], [-0.3, 0.05, 0.37], [0.1, 0.03, 0.36], [0.42, 0.06, 0.39], [0.64, -0.01, 0.44]], [0.05, 0.065, 0.05, 0.06, 0.012], { sides: 5, rings: 9, knots: 0.25, seed: 5 }), surface({ ...ROOT, seed: 5 })),
    piece(limb([[0.66, -0.01, -0.12], [0.56, 0.08, -0.2], [0.5, 0.26, -0.2], [0.49, 0.42, -0.08], [0.46, 0.36, 0.06]], [0.02, 0.06, 0.05, 0.035, 0.01], { sides: 5, rings: 8, knots: 0.2, seed: 7 }), surface({ ...ROOT, seed: 7 })),
  ];
  const iron = [
    ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z], i) => piece(block(0.12, i === 1 ? 0.44 : 0.49, 0.12, { chamfer: 0.02, wear: 0.014, seed: 20 + i }), surface({ ...IRON, seed: i + 1 }), FILL).translate(x * 0.405, 0, z * 0.255)),
    ...[-0.21, 0.21].map((x, i) => piece(block(0.085, 0.45, 0.03, { chamfer: 0.012, wear: 0.006, seed: 30 + i }), surface({ ...IRON, seed: 6 + i }), FILL).translate(x, 0.045, 0.302)),
    // Lock plate.
    piece(put(turned([[0, 0], [0.13, 0], [0.13, 0.018], [0.1, 0.035], [0, 0.035]], 8), [0, 0.37, 0.295], [Math.PI / 2, 0, 0]), surface(IRON)),
  ];
  // ---- lid, in its own space: the hinge is the origin, the lid reaches toward +z
  const arc = (t: number, r = 1): readonly [number, number] => [0.01 + Math.sin(Math.PI * t) * 0.215 * r, 0.3 - Math.cos(Math.PI * t) * 0.315 * r];
  const [n, lidWood, lidIron] = [5, [] as THREE.BufferGeometry[], [] as THREE.BufferGeometry[]];
  for (let i = 0; i < n; i++) {
    const [y0, z0] = arc(i / n), [y1, z1] = arc((i + 1) / n);
    // The board nearest the lock lost its right end.
    const short = i === 3 ? 0.17 : 0;
    const g = piece(block(0.93 - short, 0.055, Math.hypot(y1 - y0, z1 - z0) + 0.012, { chamfer: 0.016, wear: 0.012, seed: 40 + i }), wood(0.93, 'x', 40 + i), FILL * 0.6);
    lidWood.push(put(g, [-short / 2, (y0 + y1) / 2, (z0 + z1) / 2], [Math.atan2(-(y1 - y0), z1 - z0), 0, 0]));
  }
  // The dark hollow under the boards; its rim is the lid's edge.
  const under = strap([0, 0.17, 0.33, 0.5, 0.67, 0.83, 1].map((t) => arc(t, 0.9)), 0.86, 0.02);
  lidWood.push(piece(under, 0x1c110a));
  for (const s of [-1, 1]) {
    const cheek = warp(turned([[0, -0.02], [0.3, -0.02], [0.3, 0.02], [0, 0.02]], 10), (p) => { p.z = Math.max(p.z, 0); }).rotateZ(Math.PI / 2);
    lidWood.push(piece(warp(cheek, (p) => { p.set(p.x + s * 0.42, 0.01 + p.z * 0.7, 0.3 + p.y * s); }), wood(0.6, 'y', 50 + s, (_p, m) => m.x * -s > 0.6)));
  }
  for (const [x, w, k] of [[-0.43, 0.085, 1], [-0.21, 0.09, 2], [0.21, 0.09, 3], [0.44, 0.08, 4]] as const) {
    const bow = [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map((t) => { const [y, z] = arc(t, 1); const o = arc(t, 1.2); const l = 0.05 / Math.hypot(o[0] - y, o[1] - z); return [y + (o[0] - y) * l, z + (o[1] - z) * l] as const; });
    lidIron.push(piece(strap(bow, w, 0.022), surface({ ...IRON, seed: 60 + k })).translate(x, 0, 0));
    {
      const t = 0.62;
      const [y0, z0] = arc(t), [y1, z1] = arc(t, 1.2);
      const l = 0.07 / Math.hypot(y1 - y0, z1 - z0);
      const [y, z] = [y0 + (y1 - y0) * l, z0 + (z1 - z0) * l];
      lidIron.push(piece(put(turned([[0.024, 0], [0.018, 0.016], [0.003, 0.022]], 5), [x, y, z], [Math.PI * (t - 0.5), 0, 0]), 0xa09888));
    }
  }
  lidWood.push(piece(limb([[-0.47, 0, 0.5], [-0.44, 0.14, 0.5], [-0.33, 0.265, 0.36], [-0.1, 0.29, 0.26], [0.1, 0.27, 0.12], [0.3, 0.13, -0.03]], [0.075, 0.08, 0.07, 0.065, 0.045, 0.012], { sides: 6, rings: 12, knots: 0.22, seed: 9 }), surface({ ...ROOT, footHeight: 0, seed: 9 })),
    piece(limb([[-0.12, 0.28, 0.27], [0.02, 0.27, 0.42], [0.05, 0.2, 0.55], [0.12, 0.1, 0.62]], [0.05, 0.042, 0.032, 0.006], { sides: 5, rings: 5, knots: 0.2, seed: 10 }), surface({ ...ROOT, footHeight: 0, seed: 10 })));
  const knot = piece(new THREE.TorusKnotGeometry(0.062, 0.019, 30, 4, 2, 3), (p, _n, out) => out.setScalar(0.1 + 0.32 * smooth(0.5 + p.z * 20)), 1, 70).translate(0, 0.37, 0.345);
  return { painted: join(painted), iron: join(iron), lidWood: join(lidWood), lidIron: join(lidIron), knot };
}

function chest(r: ModelRig, glow: THREE.MeshStandardMaterial): void {
  const [painted, iron] = [paintedMat(), metalMat(0.25)];
  track(r, painted, iron);
  const g = sculpted('chest', chestPieces);
  const lid = new THREE.Group();
  lid.position.set(...HINGE);
  lid.add(mesh(g.lidWood, painted), mesh(g.lidIron, iron));
  r.body.add(mesh(g.painted, painted), mesh(g.iron, iron), lid, mesh(g.knot, glow));
  r.parts.lid = lid;
}

// ---------------------------------------------------------------- blood shrine

/** A split stone bowl that thorned roots will not let fall; what it holds runs over the break and down the steps. */
function shrinePieces(): Pieces {
  const hand = new Hand(17);
  const BREAK = 0.5;
  const near = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const bowl = warp(turned([[0.17, 0.34], [0.13, 0.43], [0.22, 0.5], [0.4, 0.57], [0.47, 0.67], [0.475, 0.76], [0.38, 0.775], [0.34, 0.69], [0, 0.62]], 13, { wobble: 0.05, seed: 3 }), (p) => {
    const a = Math.atan2(p.x, p.z);
    if (p.y > 0.7) p.y -= near(a, BREAK) < 0.3 ? 0.12 : 0.05 * noise3(a * 2, 1, 1, 6);
  });
  const wet = tone(0x4a0c18);
  const stone = surface({ ...STONE, base: 0x857c78, footHeight: 0 });
  const painted = [
    piece(bowl, (p, n, out) => {
      stone(p, n, out);
      if (p.y > 0.6 && n.y > 0.1 && Math.hypot(p.x, p.z) < 0.4) out.lerp(wet, 0.8);
      if (near(Math.atan2(p.x, p.z), BREAK) < 0.32) out.lerp(wet, 0.55);
    }, 0, 26),
    piece(turned([[0.3, 0], [0.47, 0.14], [0.47, 0.29], [0.42, 0.34], [0, 0.36]], 7, { wobble: 0.1, seed: 9 }), surface({ ...STONE, foot: 0x34303a, footHeight: 0.24 }), 0, 24),
  ];
  // The lower step is loose masonry: seven hewn stones, none level with the next, one gone.
  for (let i = 0; i < 8; i++) {
    if (i === 5) continue;
    const a = (i / 8) * Math.PI * 2 + 0.2 + hand.off(0.06);
    painted.push(put(hewn(0.46, hand.range(0.14, 0.21), 0.34, { chamfer: 0.035, wear: 0.03, seed: 70 + i }, { ...STONE, seed: 70 + i }, i % 3 === 0 || i === 7), polar(a, 0.5 + hand.off(0.03), 0), [hand.off(0.05), a, hand.off(0.05)]));
  }
  painted.push(piece(put(block(0.2, 0.13, 0.17, { chamfer: 0.03, wear: 0.03, seed: 81 }), polar(3.95, 0.62, 0), [0.1, 0.6, 0.2]), surface(STONE)));
  for (const [a, k] of [[-0.55, 1], [1.05, -1], [2.7, 1]]) {
    painted.push(piece(limb([polar(a, 0.38, 0.74), polar(a, 0.43, 0.75), polar(a + 0.06 * k, 0.462, 0.72), polar(a + 0.12 * k, 0.458, 0.65), polar(a - 0.04 * k, 0.385, 0.57), polar(a + 0.1 * k, 0.25, 0.515)], [0.006, 0.012, 0.012, 0.01, 0.003], { sides: 3, rings: 7 }), 0x1d181a));
  }
  // Thorned roots, one of them snapped short.
  const roots: Array<{ a: number; path: Vec3[]; r: number[] }> = [
    { a: 1.55, path: [[0.74, 0, -0.1], [0.6, 0.2, 0], [0.5, 0.42, 0.06], [0.55, 0.7, 0.04], [0.52, 0.95, -0.04], [0.33, 1.1, -0.12]], r: [0.05, 0.085, 0.07, 0.06, 0.045, 0.008] },
    { a: 3.55, path: [[0.72, 0, 0.12], [0.59, 0.22, 0.05], [0.47, 0.46, 0], [0.54, 0.76, -0.05], [0.5, 1.04, 0.02], [0.27, 1.22, 0.12]], r: [0.04, 0.09, 0.075, 0.06, 0.045, 0.008] },
    { a: 5.6, path: [[0.74, 0, -0.12], [0.59, 0.18, -0.04], [0.49, 0.44, 0.02], [0.54, 0.66, 0.06], [0.53, 0.82, 0.02]], r: [0.04, 0.08, 0.065, 0.055, 0.035] },
  ];
  roots.forEach(({ a, path, r }, k) => {
    const turn = (v: Vec3): Vec3 => [Math.sin(a) * v[0] + Math.cos(a) * v[2], v[1], Math.cos(a) * v[0] - Math.sin(a) * v[2]];
    painted.push(piece(limb(path.map(turn), r, { sides: 6, rings: 10, ridge: 0.12, ridges: 2, twist: 1.2, knots: 0.15, seed: 20 + k }), surface({ ...ROOT, base: 0x70483e, mottle: 0x35201f, seed: 20 + k }), FILL));
    for (let i = 1; i < path.length - 1; i++) {
      const at = path[i];
      const side = i % 2 ? 1 : -1;
      const tip: Vec3 = [at[0] + 0.13, at[1] + 0.09, at[2] + side * 0.09];
      painted.push(piece(limb([turn([at[0] + r[i] * 0.4, at[1], at[2] + side * r[i] * 0.4]), turn(tip)], [0.032, 0.002], { sides: 4, rings: 1 }), (p, _n, out) => out.set(0x4a332c).lerp(tone(0xc9a890), smooth((Math.hypot(p.x, p.z) - at[0] - 0.03) * 10))));
    }
  });
  // Blood: the pool, and the run over the break to the floor.
  const over = (r: number, y: number, da = 0) => polar(BREAK + da, r, y);
  const blood = join([
    piece(turned([[0.37, 0.67], [0.2, 0.675], [0, 0.68]], 13), (p, _n, out) => out.setScalar(0.07 + 0.35 * smooth((Math.hypot(p.x, p.z) - 0.22) * 6) + 0.1 * noise3(p.x * 9, 0, p.z * 9, 3)), 1, 60),
    piece(limb([over(0.3, 0.665), over(0.44, 0.65), over(0.475, 0.57), over(0.36, 0.5), over(0.24, 0.44), over(0.46, 0.35, 0.06), over(0.5, 0.2, 0.1), over(0.69, 0.16, 0.08), over(0.71, 0.0, 0.1)], [0.05, 0.05, 0.04, 0.025, 0.02, 0.035, 0.03, 0.035, 0.02], { sides: 4, rings: 16 }), (p, _n, out) => out.setScalar(0.22 + p.y * 0.4), 1, 70),
  ]);
  // The offering above: a drop that burns like a flame.
  const flame = warp(turned([[0, -0.24], [0.1, -0.19], [0.165, -0.08], [0.15, 0.03], [0.09, 0.14], [0.045, 0.24], [0, 0.35]], 7), (p) => {
    const t = p.y * 3.2;
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const lick = 1 + 0.28 * Math.cos(Math.atan2(p.z, p.x) * 3);
    p.set((p.x * c - p.z * s) * lick + 0.05 * smooth(p.y * 4), p.y, (p.x * s + p.z * c) * lick);
  });
  const float = join([
    piece(flame, (p, _n, out) => out.setScalar(0.22 + 0.78 * smooth((0.12 - p.y) * 3) * (1 - smooth((-0.14 - p.y) * 8) * 0.5)), 1, 24),
    ...[0.4, 2.7, 4.6].map((a, i) => piece(blob([0.03, 0.05, 0.03], { detail: 0, seed: i }), 0xffffff, 0.8, 60).translate(...polar(a, 0.25, -0.1 + i * 0.12))),
  ]);
  return { painted: join(painted), blood, float };
}

function shrine(r: ModelRig): void {
  // Blood keeps its own red whatever the caller's color.
  const [painted, blood] = [paintedMat(), magicMat(0xff2a55, 2.4)];
  track(r, painted, blood);
  r.glow.push(blood);
  const g = sculpted('shrine', shrinePieces);
  const flame = mesh(g.float, blood, 0, 1.05, 0);
  r.body.add(mesh(g.painted, painted), mesh(g.blood, blood), flame);
  r.parts.float = flame;
}

// ---------------------------------------------------------------- exit gate

/** Height of the gate's center and radius of its ring. */
const GATE = { y: 1.3, r: 1 } as const;

/** A wound in the Weave held open by what is left of an arch: broken stones, roots wound around them, torn threads. */
function gatePieces(): Pieces {
  const hand = new Hand(5);
  const at = (a: number, r: number, z = 0): Vec3 => [Math.cos(a) * r, GATE.y + Math.sin(a) * r, z];
  const painted: THREE.BufferGeometry[] = [];
  // Voussoirs, counted from the foot on the right, against the clock. The arch has lost its upper right.
  const SLOTS = 10;
  for (let i = 0; i < SLOTS; i++) {
    if (i === 2 || i === 3) continue;
    const a = -Math.PI / 2 + ((i + 0.5) / SLOTS) * Math.PI * 2;
    const slip = i === 4 ? 0.06 : hand.off(0.025);
    painted.push(put(hewn(hand.range(0.5, 0.58), hand.range(0.24, 0.34), hand.range(0.3, 0.4), { chamfer: 0.04, wear: 0.035, taper: -0.14, seed: 90 + i }, { ...STONE, footHeight: 0, seed: 90 + i }, i === 4 || i === 5),
      at(a, 0.9 + slip), [hand.off(0.08), hand.off(0.08), a - Math.PI / 2 + hand.off(0.07)]));
  }
  // A stone still hanging in the gap, held by nothing but thread.
  painted.push(piece(put(block(0.3, 0.2, 0.26, { chamfer: 0.04, wear: 0.05, seed: 103 }), at(0.55, 1.08, 0.04), [0.3, 0.4, 0.9]), surface({ ...STONE, footHeight: 0, seed: 103 })));
  // Footing and what fell from above.
  painted.push(
    piece(put(block(0.62, 0.36, 0.56, { chamfer: 0.06, wear: 0.04, taper: 0.12, seed: 110 }), [-0.62, 0, 0], [0, 0.12, 0]), surface({ ...STONE, foot: 0x26262b, footHeight: 0.3, seed: 110 })),
    piece(put(block(0.56, 0.27, 0.52, { chamfer: 0.06, wear: 0.05, taper: 0.1, seed: 111 }), [0.62, 0, 0.02], [0, -0.2, 0.05]), surface({ ...STONE, foot: 0x26262b, footHeight: 0.25, seed: 111 })),
    piece(put(block(0.9, 0.15, 0.62, { chamfer: 0.04, wear: 0.03, seed: 112 }), [0, 0, 0.03], [0, 0.04, 0]), surface({ ...STONE, seed: 112 })),
    piece(put(block(0.3, 0.2, 0.24, { chamfer: 0.04, wear: 0.05, seed: 113 }), [0.84, 0, 0.36], [0.2, 0.7, 0.3]), surface({ ...STONE, seed: 113 })),
  );
  // Roots wound around the ring: `turns` coils between two angles, thick at the ground and thin at the torn end.
  const coil = (from: number, to: number, turns: number, phase: number, steps: number, wide: number): Vec3[] => Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const w = phase + t * turns * Math.PI * 2;
    return at(from + (to - from) * t, GATE.r + Math.cos(w) * wide, Math.sin(w) * wide * 1.35);
  });
  painted.push(
    piece(limb([[-1.04, -0.03, 0.24], [-1.0, 0.3, 0.2], ...coil(Math.PI * 1.17, Math.PI * 0.3, 2.3, 0.7, 14, 0.19), at(0.72, 0.8, 0.1), at(0.62, 0.62, 0.02)], [0.05, 0.12, 0.11, 0.095, 0.09, 0.08, 0.065, 0.05, 0.008], { sides: 5, rings: 30, ridge: 0.12, ridges: 2, twist: 5, knots: 0.15, seed: 31 }), surface({ ...ROOT, footHeight: 0.3 }), FILL),
    piece(limb([[1.06, -0.03, 0.14], [0.98, 0.3, 0.14], ...coil(-0.55, 0.42, 0.9, 1.3, 6, 0.18), at(0.62, 1.22, -0.1), at(0.78, 1.3, 0.05)], [0.05, 0.1, 0.09, 0.07, 0.045, 0.008], { sides: 5, rings: 16, ridge: 0.12, ridges: 2, twist: 3, knots: 0.15, seed: 32 }), surface({ ...ROOT, footHeight: 0.3, seed: 32 }), FILL),
    // Pale thread sewn around everything, once each way.
    piece(limb(coil(-1.9, 4.1, 6, 0.4, 36, 0.235), [0.02, 0.026, 0.02], { sides: 3, rings: 60 }), (p, _n, out) => out.set(0xd8cdb4).lerp(tone(0x7a6f68), noise3(p.x * 6, p.y * 6, p.z * 6, 2))),
  );
  // Frayed ends drawn toward the middle.
  for (const [a, r1, k] of [[0.2, 0.42, 1], [0.95, 0.5, -1], [1.3, 0.4, 1], [2.5, 0.55, -1], [3.7, 0.5, 1], [5.2, 0.52, -1]]) {
    painted.push(piece(limb([at(a, 0.98, 0.1), at(a + 0.1 * k, 0.84, 0.13), at(a + 0.3 * k, 0.66, 0.08), at(a + 0.62 * k, r1, -0.02)], [0.03, 0.026, 0.018, 0.003], { sides: 3, rings: 5 }), (p, _n, out) => out.set(0xc8f4ff).lerp(tone(0x8c7c6c), smooth((Math.hypot(p.x, p.y - GATE.y) - 0.5) * 3)), (p) => 0.9 * (1 - smooth((Math.hypot(p.x, p.y - GATE.y) - 0.45) * 3))));
  }
  // The torn cloth of the world: a funnel of folds falling away from the player, bright along the tear.
  const [RINGS, COLS] = [7, 30];
  const [pos, idx] = [[] as number[], [] as number[]];
  const fold = (a: number, t: number) => 0.5 + 0.5 * Math.sin(a * 5 + (1 - t) * 6);
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j < COLS; j++) {
    const t = i / RINGS;
    // The grid turns with the folds, so each one is a clean line.
    const a = (j / COLS) * Math.PI * 2 - (1 - t) * 1.2;
    const r = 0.004 + 0.9 * t;
    pos.push(Math.cos(a) * r, Math.sin(a) * r, -0.42 * (1 - t) ** 1.4 + 0.07 * fold(a, t) * Math.sin(Math.PI * t));
  }
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < COLS; j++) {
    const a = i * COLS + j, d = i * COLS + ((j + 1) % COLS);
    idx.push(a, a + COLS, d, d, a + COLS, d + COLS);
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cloth.setIndex(idx);
  const veil = piece(cloth, (p, _n, out) => {
    const t = Math.hypot(p.x, p.y) / 0.9;
    const f = fold(Math.atan2(p.y, p.x), t);
    out.setScalar(0.02 + 0.6 * f ** 4 * (0.35 + 0.65 * t) + 0.9 * smooth((0.24 - t) * 5) + 0.5 * smooth((t - 0.86) * 8) * noise3(p.x * 5, p.y * 5, 1, 4));
  }, 1, 180);
  // Two loose threads being spun into one: turned about the upright axis, the twist seems to climb.
  const spun = (phase: number) => piece(limb(Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const a = phase + t * Math.PI * 3;
    const w = 0.03 + 0.2 * Math.sin(Math.PI * t) ** 1.5;
    return [Math.cos(a) * w, (t - 0.5) * 1.15, Math.sin(a) * w] as Vec3;
  }), [0.003, 0.022, 0.03, 0.022, 0.003], { sides: 3, rings: 22 }), (_p, _n, out) => out.setScalar(0.7), 1, 80);
  const float = join([spun(0), spun(Math.PI), piece(blob([0.05, 0.13, 0.05], { detail: 0, lump: 0.1 }), 0xffffff, 0.9, 10)]);
  return { painted: join(painted), veil, float };
}

function exitGate(r: ModelRig, color: number, glow: THREE.MeshStandardMaterial): void {
  const painted = paintedMat();
  const cloth = magicMat(color, 1.15);
  cloth.side = THREE.DoubleSide;
  track(r, painted, cloth);
  const g = sculpted('gate', gatePieces);
  const float = mesh(g.float, glow, 0, GATE.y, 0);
  const veil = mesh(g.veil, cloth, 0, GATE.y, 0);
  veil.castShadow = false;
  r.body.add(mesh(g.painted, painted), float, veil);
  r.parts.float = float;
  r.parts.spin = veil;
  r.top = 2.5;
}

// ---------------------------------------------------------------- fusion loom

/** Two carved posts grown crooked, a beam, two spools of different thread, and the knot where they become one. */
function loomPieces(): Pieces {
  const [warm, cold] = [tone(0xffc98a), tone(0x9ccaff)];
  const bark: SurfacePaint = { ...ROOT, base: 0x7a5a44, mottle: 0x3c2b22, foot: 0x241b18, footHeight: 0.35 };
  /** Posts are banded where the carver cut them. */
  const carved = (seed: number): Paint => {
    const base = surface({ ...bark, seed });
    return (p, n, out) => { base(p, n, out); const k = Math.abs(((p.y * 5.5) % 1) - 0.5); if (p.y > 0.55 && p.y < 1.6 && k < 0.13) out.multiplyScalar(0.45); };
  };
  const slab = surface({ ...STONE, footHeight: 0.12 });
  const painted: THREE.BufferGeometry[] = [
    piece(turned([[0.3, 0], [0.72, 0], [0.73, 0.08], [0.66, 0.13], [0.62, 0.19], [0.54, 0.205], [0.51, 0.175], [0.46, 0.175], [0.43, 0.21], [0, 0.21]], 9, { wobble: 0.09, seed: 4 }), (p, n, out) => { slab(p, n, out); if (p.y > 0.16 && p.y < 0.2 && Math.hypot(p.x, p.z) < 0.53) out.multiplyScalar(0.4); }, 0, 24),
    piece(put(block(0.3, 0.16, 0.24, { chamfer: 0.035, wear: 0.035, seed: 41 }), [0.55, 0, 0.5], [0.1, 0.8, 0.12]), surface(STONE)),
    piece(limb([[-0.5, 0.1, 0.02], [-0.6, 0.5, 0.05], [-0.55, 0.95, -0.02], [-0.46, 1.35, 0], [-0.52, 1.72, 0.02], [-0.7, 1.98, 0.02]], [0.14, 0.1, 0.085, 0.08, 0.075, 0.012], { sides: 7, rings: 13, ridge: 0.13, ridges: 2, twist: 1.6, knots: 0.1, seed: 3 }), carved(3), FILL),
    piece(limb([[0.5, 0.1, 0], [0.54, 0.45, -0.04], [0.62, 0.9, 0.03], [0.55, 1.35, 0.02], [0.5, 1.7, 0], [0.58, 1.86, 0.0]], [0.13, 0.095, 0.09, 0.08, 0.08, 0.05], { sides: 7, rings: 13, ridge: 0.13, ridges: 2, twist: -1.6, knots: 0.1, seed: 4 }), carved(4), FILL),
    // Roots at the feet.
    ...([[-0.5, 1, 2.6], [-0.5, -1, 3.9], [0.5, 1, 0.5], [0.5, -1, -0.9]] as const).map(([x, , a], i) => piece(limb([[x, 0.3, 0], [x + Math.cos(a) * 0.14, 0.2, Math.sin(a) * 0.14], [x + Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.32]], [0.06, 0.06, 0.012], { sides: 5, rings: 4, seed: i }), surface(bark))),
    // The beam sags, and has cracked near the right post.
    piece(limb([[-0.72, 1.66, 0], [-0.3, 1.7, 0.01], [0.15, 1.66, 0], [0.42, 1.68, 0], [0.74, 1.76, 0]], [0.05, 0.075, 0.07, 0.075, 0.045], { sides: 6, rings: 10, knots: 0.14, seed: 6 }), surface({ ...bark, footHeight: 0 })),
    piece(limb([[-0.62, 0.42, 0.1], [0.05, 0.4, 0.12], [0.64, 0.43, 0.08]], [0.045, 0.05, 0.04], { sides: 6, rings: 4, knots: 0.1, seed: 7 }), surface({ ...bark, footHeight: 0 })),
    // The cloth begun long ago, still hanging from the breast beam.
    piece(warp(plate(0.24, [0.17, 0.2, 0.18, 0.21, 0.21], 0.025, { cols: 6 }), (p) => {
      // Ragged hem, swinging a little forward.
      const low = 1 - p.y / 0.24;
      p.y += low * 0.07 * Math.sin(p.x * 47 + 1);
      p.set(p.x - 0.08, p.y + 0.17, p.z + 0.13 + 0.09 * low * low + 0.02 * Math.sin(p.x * 25));
    }), (p, _n, out) => out.set(0x9a4f74).lerp(tone(0x4c2a50), noise3(p.x * 9, p.y * 22, 1, 2)).lerp(tone(0xd0b070), Math.abs(((p.y * 14) % 1) - 0.5) < 0.14 ? 0.6 : 0), 0.2),
  ];
  const spool = (x: number, z: number) => put(turned([[0, -0.085], [0.12, -0.085], [0.125, -0.055], [0.05, -0.05], [0.05, 0.05], [0.125, 0.055], [0.12, 0.085], [0, 0.085]], 9), [x, 1.3, z], [0, 0, Math.PI / 2]);
  const collar = (x: number, y: number, z: number, r: number) => piece(turned([[r * 0.8, 0], [r, 0.012], [r, 0.06], [r * 0.8, 0.075]], 8), surface(GOLD)).translate(x, y, z);
  const metal = [
    piece(spool(-0.42, 0.16), surface(GOLD), FILL), piece(spool(0.48, 0.18), surface({ ...GOLD, seed: 3 }), FILL),
    collar(-0.6, 0.48, 0.05, 0.125), collar(0.56, 0.52, -0.03, 0.12), collar(-0.495, 1.54, 0.01, 0.105), collar(0.52, 1.5, 0.01, 0.11),
  ];
  // Threads: wound on the spools, drawn to the knot, and strung taut above and below it.
  const strand = (path: Vec3[], r: number, from: THREE.Color, to: THREE.Color, k: number, rings = 1) => {
    const [a, b] = [new THREE.Vector3(...path[0]), new THREE.Vector3(...path[path.length - 1])];
    return piece(limb(path, [r, r], { sides: 3, rings }), (p, _n, out) => out.copy(from).lerp(to, smooth(p.distanceTo(a) / a.distanceTo(b))).multiplyScalar(k), 1, 80);
  };
  const white = tone(0xffffff);
  const wound = (x: number, z: number, c: THREE.Color) => piece(put(turned([[0.06, -0.05], [0.1, -0.045], [0.085, -0.015], [0.1, 0.01], [0.09, 0.03], [0.06, 0.05]], 9), [x, 1.3, z], [0, 0, Math.PI / 2]), (p, _n, out) => out.copy(c).multiplyScalar(0.3 + 0.3 * noise3(p.x * 50, p.y * 9, p.z * 9, 2)), 1);
  const thread = [
    wound(-0.42, 0.16, warm), wound(0.48, 0.18, cold),
    strand([[-0.42, 1.21, 0.17], [-0.22, 1.08, 0.12], [-0.06, 1.0, 0.04]], 0.02, warm, warm, 1, 4), strand([[0.48, 1.21, 0.19], [0.25, 1.07, 0.13], [0.06, 1.0, 0.04]], 0.02, cold, cold, 1, 4),
    ...[-0.34, -0.23, -0.11, 0, 0.12, 0.23, 0.34].map((x) => strand([[x, 1.64, 0.04], [x * 0.16, 1.08, 0]], 0.009, x < 0 ? warm : cold, white, 0.55)),
    ...[-0.36, -0.22, -0.08, 0.08, 0.22, 0.36].map((x) => strand([[x * 0.16, 0.92, 0], [x, 0.44, 0.1]], 0.009, white, x < 0 ? warm : cold, 0.55)),
  ];
  const knot = piece(new THREE.TorusKnotGeometry(0.15, 0.042, 50, 5, 2, 3), (p, n, out) => out.setScalar(0.14 + 0.6 * smooth(0.5 + n.y * 0.5 + p.y * 1.2)), 1, 75);
  return { painted: join(painted), metal: join(metal), thread: join(thread), knot };
}

function fusionLoom(r: ModelRig, glow: THREE.MeshStandardMaterial): void {
  const [painted, metal, thread] = [paintedMat(), metalMat(), magicMat(0xffffff, 1.6)];
  track(r, painted, metal, thread);
  r.glow.push(thread);
  const g = sculpted('loom', loomPieces);
  const knot = mesh(g.knot, glow, 0, 1.0, 0);
  r.body.add(mesh(g.painted, painted), mesh(g.metal, metal), mesh(g.thread, thread), knot);
  r.parts.float = knot;
  r.top = 2.0;
}

// ---------------------------------------------------------------- pedestals

/** A carved stand worn by hands: fins about a waist, a cupped top with a chipped rim, its cracks mended in gold. */
function pedestalPieces(): Pieces {
  const CHIP = 0.75;
  const near = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const column = warp(turned([[0.2, 0], [0.42, 0], [0.43, 0.07], [0.36, 0.12], [0.24, 0.16], [0.2, 0.3], [0.24, 0.41], [0.36, 0.48], [0.4, 0.52], [0.4, 0.6], [0.32, 0.62], [0.25, 0.55], [0, 0.53]], 10, { wobble: 0.05, seed: 8 }), (p) => {
    const a = Math.atan2(p.x, p.z);
    const out = Math.hypot(p.x, p.z);
    if (p.y > 0.5 && out > 0.28 && near(a, CHIP) < 0.4) { p.y -= 0.07; p.x *= 0.88; p.z *= 0.88; }
    if (p.y < 0.1 && near(a, -2.2) < 0.4) { p.x *= 0.87; p.z *= 0.87; }
  });
  const hollow = tone(0x35333a);
  const stone = surface({ ...STONE, seed: 8 });
  const painted = [piece(column, (p, n, out) => {
    stone(p, n, out);
    if (p.y > 0.15 && p.y < 0.42) out.lerp(hollow, 0.45);
    if (p.y > 0.51 && Math.hypot(p.x, p.z) < 0.27) out.lerp(hollow, 0.7);
  }, 0, 28)];
  for (let i = 0; i < 5; i++) {
    const a = 0.32 + (i / 5) * Math.PI * 2;
    // One fin is broken off low.
    const h = i === 3 ? 0.16 : 0.4;
    painted.push(piece(put(block(0.09, h, 0.12, { chamfer: 0.02, wear: 0.012, seed: 50 + i }), polar(a, 0.265, 0.1), [0.06, a, 0]), surface({ ...STONE, base: 0x9a9488, footHeight: 0.04, seed: 50 + i }), FILL));
  }
  painted.push(
    piece(put(block(0.15, 0.09, 0.12, { chamfer: 0.025, wear: 0.02, seed: 61 }), polar(CHIP, 0.47, 0), [0.2, 0.4, 0.15]), surface(STONE)),
    // Thread wound about the waist, its end left hanging.
    piece(limb(Array.from({ length: 19 }, (_, i) => polar(1.2 + i * 0.72, 0.33 - 0.002 * i, 0.27 + i * 0.006 + (i % 2) * 0.012)), [0.014, 0.018, 0.014], { sides: 3, rings: 36 }), 0xc9bda0),
    piece(limb([polar(1.2, 0.33, 0.27), polar(1.1, 0.39, 0.2), polar(1.0, 0.42, 0.11), polar(1.05, 0.5, 0.02)], [0.016, 0.014, 0.004], { sides: 3, rings: 4 }), 0xb5a98c),
  );
  const seam = (path: Vec3[], r: number) => piece(limb(path, [r * 0.6, r, r * 0.3], { sides: 4, rings: path.length * 2 }), surface(GOLD));
  const rim = Array.from({ length: 13 }, (_, i) => polar(CHIP + 0.5 + (i / 12) * 5.3, 0.36, 0.612));
  const metal = [
    seam(rim, 0.026),
    seam([polar(2.4, 0.37, 0.6), polar(2.5, 0.41, 0.55), polar(2.35, 0.38, 0.49), polar(2.5, 0.25, 0.4)], 0.018),
    seam([polar(CHIP - 0.35, 0.36, 0.57), polar(CHIP - 0.45, 0.4, 0.53), polar(CHIP - 0.3, 0.35, 0.47), polar(CHIP - 0.42, 0.24, 0.39)], 0.018),
    seam([polar(5.4, 0.37, 0.6), polar(5.3, 0.41, 0.55), polar(5.45, 0.33, 0.46)], 0.016),
  ];
  const ember = piece(turned([[0.24, 0.558], [0.12, 0.56], [0, 0.562]], 10), (p, _n, out) => out.setScalar(0.02 + 0.08 * smooth((Math.hypot(p.x, p.z) - 0.1) * 9)), 1, 60);
  return { painted: join(painted), metal: join(metal), ember };
}

/** A sigil: a tablet of the old script, snapped at the foot, its strokes burning on both faces. */
function sigilItem(): THREE.BufferGeometry[] {
  const slab: Paint = (p, n, out) => {
    const flat = Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z));
    out.setScalar(flat < 0.95 ? 0.5 : 0.1 + 0.1 * noise3(p.x * 14, p.y * 14, p.z * 14, 3));
  };
  const stroke = (a: readonly [number, number], b: readonly [number, number], z: number) => piece(limb([[a[0], a[1], z], [b[0], b[1], z]], [0.016, 0.013], { sides: 4, rings: 1 }), 0xffffff, 1);
  const RUNE: ReadonlyArray<readonly [readonly [number, number], readonly [number, number]]> = [
    [[0, 0.17], [0, -0.13]], [[0, 0.16], [0.075, 0.07]], [[0.075, 0.07], [-0.075, -0.03]], [[-0.075, -0.03], [0, -0.12]],
  ];
  return [
    piece(put(block(0.27, 0.38, 0.09, { chamfer: 0.035, wear: 0.022, taper: 0.3, seed: 3 }), [0, -0.17, 0]), slab, 1),
    piece(put(block(0.13, 0.09, 0.075, { chamfer: 0.025, wear: 0.02, seed: 6 }), [-0.05, -0.29, 0], [0, 0.2, 0.35]), slab, 1),
    ...[0.047, -0.047].flatMap((z) => RUNE.map(([a, b]) => stroke(a, b, z))),
  ];
}

/** A relic: a cut stone in three claws under a ring, old jewelry rather than magic. */
function relicItem(): THREE.BufferGeometry[] {
  return [
    piece(turned([[0, -0.15], [0.12, -0.02], [0.125, 0.03], [0.07, 0.09], [0, 0.095]], 6), (p, n, out) => out.setScalar(0.18 + 0.4 * smooth(n.y * 0.6 + 0.35 + p.y)), 1, 10),
    ...[0, 1, 2].map((i) => piece(limb([[0.02, -0.23, 0], [0.12, -0.15, 0], [0.165, 0, 0], [0.13, 0.11, 0], [0.07, 0.12, 0]], [0.03, 0.026, 0.024, 0.02, 0.006], { sides: 5, rings: 8, knots: 0.1, seed: i }), (p, _n, out) => out.setScalar(0.1 + 0.18 * smooth(p.y * 4)), 1).rotateY((i / 3) * Math.PI * 2)),
    piece(put(new THREE.TorusGeometry(0.055, 0.016, 5, 10), [0, 0.19, 0]), (_p, _n, out) => out.setScalar(0.25), 1, 60),
    piece(turned([[0, 0.09], [0.06, 0.1], [0.05, 0.13], [0, 0.15]], 6), (_p, _n, out) => out.setScalar(0.2), 1),
    piece(turned([[0, -0.29], [0.03, -0.25], [0.035, -0.22], [0, -0.2]], 6), (_p, _n, out) => out.setScalar(0.3), 1),
  ];
}

/** Healing: a squat flask of living sap, stoppered and tied. */
export function healItem(): THREE.BufferGeometry[] {
  return [
    piece(turned([[0, -0.21], [0.11, -0.2], [0.17, -0.11], [0.165, -0.02], [0.1, 0.06], [0.05, 0.1], [0.046, 0.16], [0.075, 0.175], [0.07, 0.2], [0, 0.2]], 9, { wobble: 0.05, seed: 2 }), (p, _n, out) => out.setScalar(p.y < 0.0 ? 0.3 + 0.4 * smooth(-p.y * 7 - 0.1) : p.y < 0.09 ? 0.16 : 0.3), 1, 40),
    piece(turned([[0.04, 0.19], [0.05, 0.21], [0.045, 0.27], [0, 0.285]], 6, { wobble: 0.1 }), (_p, _n, out) => out.setScalar(0.08), 1),
    piece(put(new THREE.TorusGeometry(0.056, 0.014, 4, 9), [0, 0.12, 0], [Math.PI / 2, 0, 0]), (_p, _n, out) => out.setScalar(0.7), 1, 60),
    piece(limb([[0.05, 0.12, 0.03], [0.12, 0.08, 0.06], [0.17, -0.02, 0.09], [0.16, -0.1, 0.12]], [0.012, 0.012, 0.004], { sides: 3, rings: 4 }), (_p, _n, out) => out.setScalar(0.7), 1),
  ];
}

/** A knot in the Weave: one thread tied in three loops, one per path, its two ends left loose. */
function knotItem(): THREE.BufferGeometry[] {
  return [
    piece(new THREE.TorusKnotGeometry(0.15, 0.036, 42, 5, 2, 3), (p, _n, out) => out.setScalar(0.22 + 0.5 * smooth(Math.hypot(p.x, p.y) * 6 - 0.6)), 1, 60),
    piece(limb([[0.02, -0.2, 0.02], [0.05, -0.27, 0.03], [0.02, -0.33, 0.0]], [0.022, 0.018, 0.005], { sides: 4, rings: 4 }), (_p, _n, out) => out.setScalar(0.6), 1),
    piece(limb([[-0.03, -0.19, -0.02], [-0.07, -0.25, -0.04], [-0.05, -0.31, -0.02]], [0.022, 0.018, 0.005], { sides: 4, rings: 4 }), (_p, _n, out) => out.setScalar(0.6), 1),
  ];
}

/** Three splinters circling a legendary offer. */
const crown = () => [0, 1, 2].map((i) => piece(blob([0.028, 0.09, 0.02], { detail: 0, lump: 0.2, seed: i + 2 }), (_p, _n, out) => out.setScalar(0.8), 1, 10).rotateZ(0.35).translate(0.31, 0.02 + (i - 1) * 0.07, 0).rotateY((i / 3) * Math.PI * 2 + 0.4));

/** Everything a pedestal may need, sculpted together so no first offer pays for it in the middle of a run. */
export function pedestalSet(): Pieces {
  return {
    ...pedestalPieces(),
    sigil: put(join(sigilItem()), [0, 0.01, 0], [0, 0, 0], 1.12), relic: join(relicItem()), heal: join(healItem()), knot: join(knotItem()), sigilCrowned: put(join([...sigilItem(), ...crown()]), [0, 0.01, 0], [0, 0, 0], 1.12), relicCrowned: join([...relicItem(), ...crown()]),
  };
}

function pedestal(r: ModelRig, kind: string, color: number, glow: THREE.MeshStandardMaterial): void {
  const [painted, metal] = [paintedMat(), metalMat()];
  track(r, painted, metal);
  const g = sculpted('pedestal', pedestalSet);
  const item = kind === 'shopHeal' ? 'heal' : kind === 'pathKnot' ? 'knot' : `${kind === 'relicChoice' || kind === 'shopRelic' ? 'relic' : 'sigil'}${color === LEGENDARY_LIGHT ? 'Crowned' : ''}`;
  // The shop's piece of gear is its own thing (gearModels.ts): it brings its own `float`.
  const float = kind === 'shopGear' ? null : mesh(g[item], glow, 0, 1.0, 0);
  const ember = mesh(g.ember, glow);
  ember.castShadow = false;
  r.body.add(mesh(g.painted, painted), mesh(g.metal, metal), ember);
  if (!float) return;
  r.body.add(float);
  r.parts.float = float;
}

/** Interactable props. `color` is the color of the reward (rarity, element or kind). */
export function buildProp(kind: string, color: number): ModelRig {
  const r = rig(1.4);
  const glow = magicMat(color, 2.6);
  track(r, glow);
  r.glow.push(glow);
  switch (kind) {
    case 'chest': chest(r, glow); break;
    case 'shrine': shrine(r); break;
    case 'exitPortal': exitGate(r, color, glow); break;
    case 'fusionLoom': fusionLoom(r, glow); break;
    default: pedestal(r, kind, color, glow);
  }
  return r;
}
