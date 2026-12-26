import * as THREE from 'three';
import { glowMat, mesh, rig, std, track, type ModelRig } from '../models';
import { bump, fade, finish, hide, hinge, leaf, loft, stand, strand, tone } from './anatomy';
import { join, noise3, put, sculpted, surface, type Paint, type Pieces, type Vec3 } from '../sculpt';

/**
 * The Arcane Ruins' sculpted servants (docs/visual-overhaul/CREATURE_REDESIGN.md §4): Wandering Glyph, Prismatic
 * Sentinel, Bibliophage, Paper Bird and Faceless Scribe. One rule joins them: nothing here has joints. Paper, brass and
 * crystal keep their places because a sentence says so, with a visible gap where a joint should be, and light sits only
 * in the writing. The floor is cool marble, so bodies are dark and their edges are brass or paper. Models face +z.
 */

const BRASS = 0xd0a050, BRASS_DARK = 0x5a4022;
const PAPER = 0xe2d2a8, PAPER_DARK = 0x9c8052;
const WALNUT = 0x4a2e22, WALNUT_DARK = 0x1e1210;
const INK = 0x12131f;
const VOID = 0x08080f;

// ---------------------------------------------------------------- local forms (creatures/anatomy.ts does the rest)

type Point = readonly [number, number];

export const around = (n: number, f: (a: number, j: number) => Vec3): Vec3[] => Array.from({ length: n }, (_, j) => f((j / n) * Math.PI * 2, j));
/** A level ring: center height, half-widths across and along, and an optional shift forward. */
export const level = (n: number, y: number, a: number, b = a, z = 0, turn = 0): Vec3[] => around(n, (t) => [Math.cos(t + turn) * a, y, z + Math.sin(t + turn) * b]);
export const white = (g: THREE.BufferGeometry): THREE.BufferGeometry => finish(g, 0xffffff);
const brass = (seed = 1): Paint => surface({ base: BRASS, mottle: BRASS_DARK, mottleSize: 7, edge: 0.3, seed });
export const thorn = (a: Vec3, b: Vec3, r: number, how: Paint | number, sides = 4): THREE.BufferGeometry => finish(strand([a, b], [r, 0.004], { sides, rings: 1 }), how, 30);
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The light of a creature: its accent, deep enough to keep its hue once the tone curve has had it. */
export function light(accent: number, intensity: number): THREE.MeshStandardMaterial {
  const c = new THREE.Color(accent);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return glowMat(new THREE.Color().setHSL(hsl.h, 1, Math.min(hsl.l, 0.62)).getHex(), intensity);
}

/**
 * A stroke of a flat pen along `path` in the XY plane, `widths` across. `ridge` > 0 gives it a chiseled ridge that
 * high on both faces, `flat` > 0 a plain ribbon that thick. It ends in points wherever a width is 0.
 */
function stroke(path: readonly Point[], widths: readonly number[], depth: number, flat: boolean, shade = 1): THREE.BufferGeometry {
  const last = path.length - 1;
  const loops = path.map(([x, y], i): Vec3[] => {
    const w = widths[i];
    if (w === 0) return [[x, y, 0]];
    const [ax, ay] = path[Math.max(0, i - 1)], [bx, by] = path[Math.min(last, i + 1)];
    const l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l, ny = (bx - ax) / l;
    return flat
      ? [[x + nx * w, y + ny * w, depth], [x - nx * w, y - ny * w, depth], [x - nx * w, y - ny * w, -depth], [x + nx * w, y + ny * w, -depth]]
      : [[x + nx * w, y + ny * w, 0], [x, y, depth], [x - nx * w, y - ny * w, 0], [x, y, -depth]];
  });
  // Blunt ends bulge a little.
  const cap = (i: number, k: number): Vec3[] => [[path[i][0] * 1.15 - path[k][0] * 0.15, path[i][1] * 1.15 - path[k][1] * 0.15, 0]];
  if (widths[0] > 0) loops.unshift(cap(0, 1));
  if (widths[last] > 0) loops.push(cap(last, last - 1));
  return loft(loops, () => shade);
}

/** A sheet with a thickness: rows of `at(u, v)` seen from its face, a back `thick` behind it. `shade` paints the face, then the back. */
function sheet(cols: number, rows: number, at: (u: number, v: number, j: number) => Vec3, thick: Vec3, shade: (v: number, j: number, back: boolean) => number | THREE.Color, how: Paint | number, crease = 34): THREE.BufferGeometry {
  const loops: Vec3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const row: Vec3[] = Array.from({ length: cols + 1 }, (_, j) => at(j / cols, i / rows, j));
    const back = row.slice().reverse().map((p) => [p[0] - thick[0], p[1] - thick[1], p[2] - thick[2]] as Vec3);
    loops.push([...row, ...back]);
  }
  const middle = (l: Vec3[]): Vec3 => [0, 1, 2].map((k) => l.reduce((s, p) => s + p[k], 0) / l.length) as unknown as Vec3;
  const cap = (i: number, k: number): Vec3[] => [mix(middle(loops[i]), middle(loops[k]), -0.03)];
  return finish(loft([cap(0, 1), ...loops, cap(rows, rows - 1)], (i, j) => {
    const r = Math.min(rows, Math.max(0, i - 1));
    return shade(r / rows, j > cols ? 2 * cols + 1 - j : j, j > cols);
  }), how, crease);
}

/** Flat facets, each with its own color: folded paper. */
function facets(faces: ReadonlyArray<readonly [Vec3, Vec3, Vec3, number]>): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const tint = new THREE.Color();
  for (const [p, q, r, hex] of faces) {
    a.set(...p); b.set(...q); c.set(...r);
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    tint.set(hex);
    for (const v of [p, q, r]) { pos.push(...v); nor.push(n.x, n.y, n.z); col.push(tint.r, tint.g, tint.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.userData.sculpted = true;
  return g;
}

// ---------------------------------------------------------------- Wandering Glyph

/** How far the word leans back. The camera looks down at 52°: at this lean the word shows its face whichever way it turns. */
const GLYPH_TILT = -1.0;

function glyphPieces(color: number): Pieces {
  // The word: strokes that never meet, hung around the core. Point lists run from the core outward.
  const word: Array<{ path: Point[]; w: number[] }> = [
    { path: [[0.02, 0.25], [0.06, 0.44], [0.03, 0.66], [-0.12, 0.88]], w: [0.05, 0.085, 0.07, 0] },
    { path: [[-0.02, -0.25], [-0.05, -0.42], [0.01, -0.58], [-0.03, -0.76]], w: [0.05, 0.09, 0.07, 0] },
    { path: [[-0.23, 0.08], [-0.36, 0.2], [-0.35, 0.38], [-0.2, 0.5]], w: [0.045, 0.075, 0.06, 0] },
    { path: [[0.24, 0.05], [0.4, 0.02], [0.52, 0.16], [0.7, 0.44]], w: [0.045, 0.08, 0.075, 0] },
    { path: [[-0.2, -0.2], [-0.36, -0.28], [-0.5, -0.2], [-0.62, -0.02]], w: [0.04, 0.07, 0.05, 0] },
    { path: [[0.2, -0.22], [0.34, -0.36], [0.33, -0.52]], w: [0.045, 0.07, 0] },
  ];
  const at = (g: THREE.BufferGeometry) => put(g, [0, 1.15, 0], [GLYPH_TILT, 0, 0]);
  const ink = fade(tone(color, 0.9), INK, (p) => 0.5 - p.y * 0.5, 3);
  const body: THREE.BufferGeometry[] = [];
  const lit: THREE.BufferGeometry[] = [];
  for (const { path, w } of word) {
    // Wet ink around the light, a little longer than the light itself.
    const [e, f] = [path[path.length - 1], path[path.length - 2]];
    const long = [...path.slice(0, -1), [e[0] + (e[0] - f[0]) * 0.16, e[1] + (e[1] - f[1]) * 0.16] as Point];
    body.push(at(finish(stroke(long, w.map((v) => (v ? v + 0.045 : 0)), 0.035, true), ink, 40)));
    lit.push(at(white(stroke(path, w, 0.08, false))));
  }
  // The ink it still loses: it runs off the long stroke, lets go, and falls.
  const drip = (path: Vec3[], radii: number[], sides = 5) => body.push(finish(strand(path, radii, { sides, rings: path.length * 2 - 1 }), (_p, n, out) => { out.set(INK).lerp(tmp.set(0x4a5078), Math.max(0, n.y) * 0.6 + 0.12); }, 60));
  const tmp = new THREE.Color();
  drip([[-0.03, 0.42, 0.09], [-0.03, 0.32, 0.09], [-0.03, 0.19, 0.09]], [0.05, 0.075, 0.01]);
  drip([[-0.36, 0.84, 0.03], [-0.36, 0.68, 0.03], [-0.36, 0.5, 0.03]], [0.05, 0.05, 0.01], 4);
  drip([[0.33, 0.62, 0.06], [0.33, 0.52, 0.06], [0.33, 0.34, 0.06]], [0.04, 0.055, 0.01], 4);
  for (const [x, y, z, s] of [[-0.03, 0.08, 0.09, 0.055], [0.33, 0.22, 0.06, 0.04]] as const) {
    drip([[x, y + s * 1.6, z], [x, y - s * 0.2, z], [x, y - s, z]], [0.004, s, s * 0.6]);
  }

  // ---- the ring, broken in three, local to its axle: bands of brass engraved on both faces, one of them knocked loose
  const ring: THREE.BufferGeometry[] = [];
  const metal = brass(4);
  const band = (from: number, to: number, r: number, wide: number, z = 0): void => {
    const n = Math.max(3, Math.round((to - from) / 0.27));
    const loops = Array.from({ length: n + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / n, c = Math.cos(a), s = Math.sin(a);
      // The ends are torn, not cut.
      const w = wide * (i === 0 || i === n ? 0.6 : 1), t = 0.042;
      return ([[r - w, -t], [r - w, t], [r - w * 0.35, t * 0.3], [r + w * 0.35, t * 0.3], [r + w, t], [r + w, -t]] as const).map(([q, h]) => [c * q, s * q, z + h] as Vec3);
    });
    const mid = (i: number, da: number): Vec3[] => { const a = (i ? to : from) + da; return [[Math.cos(a) * (r + (i ? 0.05 : -0.05)), Math.sin(a) * (r + (i ? 0.05 : -0.05)), z]]; };
    ring.push(finish(loft([mid(0, -0.16), ...loops, mid(1, 0.16)], (i, j) => (j === 2 || j === 3 ? (i % 2 ? 0.25 : 0.55) : j === 1 || j === 4 ? 1.55 : 0.8)), metal, 24));
  };
  band(0.45, 2.1, 0.64, 0.075);
  band(2.62, 4.2, 0.64, 0.075);
  band(4.78, 5.75, 0.71, 0.075, 0.07);
  // Pen nibs stand off the ring like the hours of a clock, one missing.
  for (const a of [1.25, 3.42, 5.24]) {
    const c = Math.cos(a), s = Math.sin(a), r = a > 5 ? 0.82 : 0.75;
    const p = (q: number): Vec3 => [c * q, s * q, a > 5 ? 0.07 : 0];
    ring.push(finish(leaf(p(r), p(r + 0.16), 0.13, [0, 0, 1], 0, 0.4), metal, 28));
  }

  // The core: a full stop, cut as a four-pointed stop so its color reads at once.
  const star = (z: number, k: number): Vec3[] => around(8, (a, j) => { const q = (j % 2 ? 0.115 : 0.21) * k; return [Math.cos(a) * q, Math.sin(a) * q, z]; });
  const core = put(white(loft([[[0, 0, -0.13]], star(0, 1), [[0, 0, 0.13]]])), [0, 0, 0], [GLYPH_TILT, 0, 0]);
  return { body: join(body), lit: join(lit), ring: join(ring), core };
}

/**
 * Wandering Glyph: a word that left its page. Thick strokes of lit ink hang around a core that takes the color of the
 * element it has adopted (entities.ts recolors the `adopt` part); a brass ring broken in three turns around them, and
 * ink still runs off the longest stroke.
 */
export function wanderingGlyph(color: number, accent: number): ModelRig {
  const g = sculpted(`wanderingGlyph ${color}`, () => glyphPieces(color));
  const r = rig(1.7);
  const flesh = hide();
  const glow = light(accent, 1.5);
  const coreMat = light(accent, 2.2);
  coreMat.userData.adopt = true;
  track(r, flesh, glow, coreMat);
  r.glow.push(glow);
  r.body.add(mesh(g.body, flesh), mesh(g.lit, glow));
  const core = mesh(g.core, coreMat, 0, 1.15, 0);
  r.body.add(core);
  r.parts.adopt = core;
  // The view turns `halo` about its own axle, which leans back with the word.
  const tilt = new THREE.Group();
  tilt.position.set(0, 1.15, 0);
  tilt.rotation.x = GLYPH_TILT;
  const ring = new THREE.Group();
  ring.add(mesh(g.ring, flesh));
  tilt.add(ring);
  r.body.add(tilt);
  r.parts.halo = ring;
  return r;
}

// ---------------------------------------------------------------- Prismatic Sentinel

function sentinelPieces(color: number): Pieces {
  const parts: THREE.BufferGeometry[] = [];
  const marble = surface({ base: tone(color, 0.95, 0x4a4c62, 0.25), mottle: tone(color, 0.45), mottleSize: 4, edge: 0.5, footHeight: 0.12, foot: 0x14161f, seed: 3 });
  const metal = brass(5);
  // The plinth: an eight-sided drum on a wide foot, a brass hoop around it, one corner lost.
  const S = 8, T = Math.PI / 8;
  const chip = (y: number, a: number): Vec3[] => level(S, y, a, a, 0, T).map((p, j) => (j === 1 ? [p[0] * 0.8, p[1], p[2] * 0.8] : p) as Vec3);
  parts.push(finish(loft([chip(0, 0.55), chip(0.1, 0.55), chip(0.14, 0.47), level(S, 0.2, 0.36, 0.36, 0, T), level(S, 0.36, 0.33, 0.33, 0, T), level(S, 0.42, 0.42, 0.42, 0, T), level(S, 0.48, 0.42, 0.42, 0, T), [[0, 0.44, 0]]],
    (i) => [0.7, 1.4, 1, 0.55, 0.8, 1.45, 1.25, 0.3][i]), marble, 30));
  parts.push(finish(loft([level(S, 0.22, 0.38, 0.38, 0, T), level(S, 0.24, 0.41, 0.41, 0, T), level(S, 0.31, 0.4, 0.4, 0, T), level(S, 0.33, 0.36, 0.36, 0, T)], (i) => [0.6, 1.4, 1.1, 0.7][i]), metal, 30));

  // Four claws hang above it, touching neither the stone nor the glass.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    const at = (r: number, y: number): Vec3 => [c * r, y, s * r];
    const tall = i === 2 ? 0.86 : i === 0 ? 1.12 : 1.02;
    parts.push(finish(strand([at(0.1, 0.6), at(0.34, 0.6), at(0.47, 0.82), at(0.33, tall + 0.1)], [0.05, 0.075, 0.07, 0.006], { sides: 4, rings: 5, flat: 0.75, up: [0, 1, 0] }), metal, 34));
    // A spur at the bend.
    parts.push(thorn(at(0.42, 0.68), at(0.6, 0.62), 0.04, metal, 4));
  }

  // The lens hangs before the prism: a hooded brass bezel, stepped glass, the lit eye.
  const LENS: Vec3 = [0, 1.46, 0.44];
  const lean = (g: THREE.BufferGeometry) => put(g, LENS, [-0.3, 0, 0]);
  const ring = (r: number, z: number, n = 10): Vec3[] => around(n, (a) => [Math.cos(a) * r, Math.sin(a) * r, z]);
  parts.push(lean(finish(loft([[[0, 0, -0.1]], ring(0.2, -0.07), ring(0.265, -0.02), ring(0.265, 0.03), ring(0.215, 0.05), ring(0.2, 0.01), [[0, 0, 0]]], (i) => [0.4, 0.6, 1.1, 1.5, 1.2, 0.12, 0.08][i]), metal, 30)));
  // The shutter over it, like a brow; a pointer under it.
  parts.push(lean(finish(loft([-0.1, 0.5, 1.05, Math.PI - 1.05, Math.PI - 0.5, Math.PI + 0.1].map((a, i) => {
    const c = Math.cos(a), s = Math.sin(a), w = [0.02, 0.06, 0.11, 0.11, 0.06, 0.02][i];
    return [[c * 0.3, s * 0.3, -0.02], [c * (0.3 + w), s * (0.3 + w), 0.03], [c * 0.31, s * 0.31, 0.15 * (i === 0 || i === 5 ? 0.4 : 1)]] as Vec3[];
  }), (_, j) => [0.6, 1.0, 1.5][j]), metal, 30)));
  parts.push(lean(finish(leaf([0, -0.29, 0], [0, -0.5, -0.02], 0.12, [0, 0, 1], 0, 0.4), metal, 28)));
  const lit = [lean(white(loft([ring(0.135, 0.015, 8), ring(0.1, 0.06, 8), [[0, 0, 0.09]]])))];
  // ---- glass
  const glass: THREE.BufferGeometry[] = [];
  const low = new THREE.Color(0x1c3f78), mid = new THREE.Color(0x4f9fd0), high = new THREE.Color(0xc8f0ff);
  // Six sides of unequal width, cut on the slant; the top has come away and hovers over the cut.
  const HEX = [0.1, 1.25, 2.0, 3.2, 4.4, 5.1];
  const section = (y: number, r: number, slant = 0, dx = 0): Vec3[] => HEX.map((a) => [Math.cos(a) * r + dx, y + slant * Math.cos(a + 0.5), Math.sin(a) * r * 0.92] as Vec3);
  const facet = (i: number, j: number, n: number): THREE.Color => low.clone().lerp(mid, Math.min(1, i / n + (j % 2) * 0.25)).lerp(high, [0.05, 0.75, 0.1, 0.55, 0.0, 0.35][j % 6] * (0.35 + 0.65 * (i / n)));
  glass.push(finish(loft([[[0, 0.62, 0]], section(0.86, 0.2), section(1.2, 0.315), section(1.6, 0.31, 0.13), section(1.6, 0.25, 0.1), [[0, 1.6, 0]]], (i, j) => (i === 4 || i === 5 ? high : facet(i, j, 3))), 0xffffff, 12));
  glass.push(finish(loft([[[0.03, 1.62, 0]], section(1.71, 0.24, 0.1, 0.03), section(1.77, 0.28, 0.12, 0.03), section(1.98, 0.2, 0.04, 0.02), [[-0.04, 2.24, -0.02]]], (i, j) => (i === 0 ? low : facet(i, j + 1, 3))), 0xffffff, 12));
  // Stepped glass in the lens.
  glass.push(lean(finish(loft([ring(0.2, 0.012), ring(0.19, 0.05), ring(0.165, 0.055), ring(0.155, 0.02), ring(0.13, 0.02)], (i) => [mid, high, high, low, low][i]), 0xffffff, 20)));

  // ---- the four panes that orbit it, local to the spin axle (z up): lantern glass, each cut a little differently
  const panes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const h = [0.24, 0.19, 0.26, 0.17][i], w = 0.105;
    const cut = (k: number, z: number): Vec3[] => ([[0, h], [w, h * 0.45], [w * 0.85, -h * 0.4], [0, -h], [-w * 0.85, -h * 0.4], [-w, h * 0.45]] as const).map(([x, y]) => [x * k, y * k, z]);
    const g = finish(loft([[[0, 0, -0.045]], cut(1, -0.012), cut(1, 0.012), cut(0.6, 0.05), [[0, 0, 0.05]]], (k, j) => (k === 2 ? high.clone().multiplyScalar(j < 2 || j === 5 ? 1.05 : 0.8) : k > 2 ? mid.clone().lerp(high, [0.7, 0.45, 0.15, 0, 0.1, 0.35][j] * (1 - i * 0.12)) : low)), 0xffffff, 16);
    panes.push(stand(g, [c * 0.74, s * 0.74, (i % 2) * 0.16 - 0.5], [c * -0.18, s * -0.18, 1], [c, s, 0]));
  }
  return { flesh: join(parts), glass: join(glass), lit: join(lit), panes: join(panes) };
}

/**
 * Prismatic Sentinel: a lighthouse lens standing guard. A tall prism, cut on the slant and come apart at the cut, hangs
 * inside brass claws over a marble plinth; a hooded lens watches from in front of it and four panes keep circling.
 */
export function prismSentinel(color: number, accent: number): ModelRig {
  const g = sculpted(`prismSentinel ${color}`, () => sentinelPieces(color));
  const r = rig(2.2);
  const flesh = hide();
  const crystal = std(0xffffff, { vertexColors: true, flatShading: false, roughness: 0.22, metalness: 0.05, emissive: new THREE.Color(accent), emissiveIntensity: 0.1 });
  const glow = light(accent, 2.2);
  track(r, flesh, crystal, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.glass, crystal), mesh(g.lit, glow));
  // The panes circle the prism: the tilt turns the `halo` spin (about local z) into a turn about up.
  const tilt = new THREE.Group();
  tilt.position.set(0, 1.45, 0);
  tilt.rotation.x = -Math.PI / 2;
  const spin = new THREE.Group();
  spin.add(mesh(g.panes, crystal));
  tilt.add(spin);
  r.body.add(tilt);
  r.parts.halo = spin;
  return r;
}

// ---------------------------------------------------------------- Bibliophage

/** The gape of the cover at rest (radians); the windup opens it by 0.45 more (view: swing part). */
const GAPE = 0.52;

function bibliophagePieces(color: number): Pieces {
  const parts: THREE.BufferGeometry[] = [];
  const metal = brass(7);
  const leather = surface({ base: tone(color, 1.15, WALNUT, 0.4), mottle: WALNUT_DARK, mottleSize: 5, edge: 0.35, seed: 5 });
  const page = new THREE.Color(PAPER), stain = new THREE.Color(PAPER_DARK), burnt = new THREE.Color(0x3a2214);
  const paper: Paint = (p, _n, out) => { out.copy(page).lerp(stain, noise3(p.x * 6 + 9, p.y * 30 + 9, p.z * 6 + 9, 3) * 0.8); };

  /** A cover board, front edge bitten and bowed: half-width by depth, dark leather with a pale worn rim. */
  const board = (y: number, thick: number, bow: number, wide: number, long: number, seed: number): THREE.BufferGeometry => {
    const at = (u: number, v: number): Vec3 => {
      const x = (u * 2 - 1) * wide * (1 - 0.06 * v * v), z = -0.5 + v * long;
      const chew = v > 0.9 ? 0.035 * (noise3(u * 9, 1, 1, seed) - 0.5) * 2 : 0;
      return [x, y + bow * Math.sin(v * Math.PI) * 0.5 - bow * 1.2 * (u * 2 - 1) ** 2, z + chew];
    };
    return sheet(6, 4, (u, v) => at(u, v), [0, thick, 0], (v, j, back) => (back ? 0.45 : j === 0 || j === 6 || v === 1 || v === 0 ? 1.7 : 0.95), leather, 30);
  };
  /** A block of pages, `y0` to `y1`, whose edges ruffle: layered light and dark. `hole` sinks its middle into a throat. */
  const block = (y0: number, y1: number, wide: number, long: number, seed: number, hole: number, up: number): THREE.BufferGeometry => {
    const N = 20, L = 4;
    const rim = (k: number, y: number, ruffle: number): Vec3[] => around(N, (a, j) => {
      const c = Math.cos(a), s = Math.sin(a), q = 1 / Math.max(Math.abs(c), Math.abs(s));
      const r = 1 + ruffle * (noise3(j * 1.7, y * 40, 1, seed) - 0.4);
      return [c * q * wide * k * r, y, -0.03 + s * q * (long / 2) * k * r];
    });
    const loops = Array.from({ length: L + 1 }, (_, i) => rim(i % 2 ? 0.93 : 1, y0 + ((y1 - y0) * i) / L, i === L ? 0.12 : 0.06));
    loops.push(around(N, (a) => { const c = Math.cos(a), s = Math.sin(a); return [c * hole * 1.15, y1 + up * 0.05, 0.08 + s * hole]; }));
    loops.push(around(N / 2, (a) => { const c = Math.cos(a), s = Math.sin(a); return [c * hole * 0.8, y1 - up * 0.07, 0.08 + s * hole * 0.75]; }));
    return finish(loft(loops, (i, j) => (i <= L ? (i % 2 ? 0.45 : 1.1) : i === L + 1 ? (j % 2 ? 1.15 : 0.75) : burnt)), paper, 40);
  };

  // Lower jaw: board, pages with a throat worn through them, brass at the corners.
  parts.push(board(0.4, 0.09, -0.05, 0.56, 1.06, 3));
  parts.push(block(0.42, 0.62, 0.48, 0.92, 4, 0.24, 1));
  const lit = [white(put(loft([around(10, (a) => [Math.cos(a) * 0.19, 0, Math.sin(a) * 0.18] as Vec3), [[0, 0.05, 0]]]), [0, 0.6, 0.1]))];
  // Clasp feet: hinge plates bent into paws, standing a hair off the board.
  for (const s of [-1, 1]) for (const z of [0.36, -0.36]) {
    const f = z > 0 ? 1 : -1;
    parts.push(finish(strand([[0.4 * s, 0.27, z * 0.8], [0.54 * s, 0.2, z * 1.02], [0.5 * s, 0.05, z * 1.06]], [0.075, 0.085, 0.07], { sides: 5, rings: 3, cut: true }), metal, 34));
    for (const o of [-0.045, 0.045]) parts.push(thorn([0.5 * s + o, 0.055, z * 1.06], [0.52 * s + o * 1.7, 0.0, z * 1.06 + f * 0.13], 0.04, metal, 4));
  }
  // Lower teeth: brass corner pieces filed to fangs, and a row between them.
  const row = (y: number, dir: number, z: number, set: ReadonlyArray<readonly [number, number, number]>, out: THREE.BufferGeometry[]) => {
    for (const [x, l, w] of set) out.push(finish(leaf([x, y - dir * 0.03, z], [x * 0.96, y + dir * l, z + 0.03], w, [0, 0.2, 1], 0, 0.45), metal, 28));
  };
  row(0.42, 1, 0.54, [[-0.4, 0.27, 0.13], [-0.2, 0.15, 0.1], [0.02, 0.17, 0.1], [0.22, 0.14, 0.1], [0.41, 0.24, 0.13]], parts);
  // Its spine: a rounded back with raised bands, holding both boards by habit.
  parts.push(finish(loft([-0.56, -0.5, 0.5, 0.56].map((x, i) => around(7, (a) => [x, 0.52 + Math.sin(a) * (i % 3 ? 0.17 : 0.13), -0.56 + Math.cos(a) * (i % 3 ? 0.1 : 0.07)] as Vec3)), (i) => (i % 3 ? 1 : 1.5)), leather, 36));
  for (const x of [-0.36, -0.12, 0.12, 0.36]) parts.push(finish(loft([-0.03, 0.03].map((o) => around(7, (a) => [x + o, 0.52 + Math.sin(a) * 0.2, -0.56 + Math.cos(a) * 0.13] as Vec3))), metal, 36));
  // The tongue: a ribbon that marked somebody's page, forked, over the lip and nearly to the floor.
  const ribbon = new THREE.Color(0xa83244), ribbonLow = new THREE.Color(0x4a1020);
  const tongue: Array<[number, number, number, number]> = [[0.635, 0.1, 0.05, 0.07], [0.66, 0.36, 0.05, 0.1], [0.6, 0.6, 0.07, 0.1], [0.38, 0.7, 0.12, 0.09], [0.2, 0.73, 0.15, 0.1]];
  const tail: Vec3[][] = tongue.map(([y, z, x, w]) => [[x - w, y, z], [x, y + 0.02, z + 0.015], [x + w, y, z], [x, y - 0.015, z - 0.02]]);
  parts.push(finish(loft(tail, (_, j) => (j === 1 ? 1.25 : j === 3 ? 0.4 : 0.85)), (p, _n, out) => { out.copy(ribbonLow).lerp(ribbon, Math.min(1, p.y * 1.7)); }, 40));
  for (const s of [-1, 1]) parts.push(finish(leaf([0.15 + s * 0.05, 0.23, 0.73], [0.16 + s * 0.12, 0.06, 0.75], 0.09, [0, 0.2, 1], 0, 0.3), 0x7a2030, 30));
  // A half-eaten sheet still sticks out of one side.
  parts.push(finish(leaf([0.38, 0.6, 0.02], [0.78, 0.5, 0.16], 0.3, [0, 1, 0.1], 0.14, 0.1), paper, 30), finish(leaf([-0.4, 0.6, -0.16], [-0.72, 0.62, -0.2], 0.24, [0, 1, 0], -0.12, 0.1), paper, 30));

  // ---- the cover, local to its hinge along the spine; x runs across, z forward, baked open by GAPE
  const jaw: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const J = (g: THREE.BufferGeometry) => put(g, [0, 0, 0.5]);
  jaw.push(J(board(0.16, 0.09, 0.09, 0.56, 1.08, 8)));
  // The upper pages: a ridged palate.
  jaw.push(put(block(0, 0.11, 0.47, 0.88, 6, 0.2, 1), [0, 0.09, 0.5], [0, 0, Math.PI]));
  // Fangs of brass at the corners, the seam of a snout, two lidded eyes.
  row(0.1, -1, 1.06, [[-0.45, 0.3, 0.15], [-0.26, 0.15, 0.1], [-0.08, 0.19, 0.11], [0.12, 0.14, 0.1], [0.29, 0.19, 0.11], [0.46, 0.26, 0.15]], jaw);
  for (const s of [-1, 1]) {
    // Corner fitting, folded over the board.
    jaw.push(finish(loft([[[0.3 * s, 0.13, 1.08], [0.57 * s, 0.05, 1.09], [0.57 * s, 0.05, 0.78]], [[0.3 * s, 0.2, 1.06], [0.56 * s, 0.13, 1.06], [0.55 * s, 0.13, 0.78]], [[0.42 * s, 0.215, 0.94]]], (i) => [0.7, 1.4, 1.1][i]), metal, 30));
    const E: Vec3 = [0.24 * s, 0.25, 0.8];
    // Socket, eye, and a heavy lid that slants to the middle.
    jaw.push(stand(finish(loft([around(8, (a) => [Math.cos(a) * 0.15, -0.06, Math.sin(a) * 0.12] as Vec3), around(8, (a) => [Math.cos(a) * 0.145, 0.03, Math.sin(a) * 0.115] as Vec3), around(8, (a) => [Math.cos(a) * 0.11, 0.035, Math.sin(a) * 0.08] as Vec3), [[0, -0.01, 0]]], (i) => [0.7, 1.4, 1.1, 0.08][i]), metal, 30), E, [0, 1, 0.55], [0, -0.3, 1]));
    glow.push(stand(white(loft([around(8, (a) => [Math.cos(a) * 0.1, 0.015, Math.sin(a) * 0.075] as Vec3), [[0, 0.075, 0]]])), E, [0, 1, 0.55], [0, -0.3, 1]));
    jaw.push(finish(strand([[0.07 * s, 0.24, 0.86], [0.2 * s, 0.35, 0.74], [0.4 * s, 0.33, 0.62]], [0.03, 0.062, 0.02], { sides: 4, rings: 3, cut: true }), leather, 34));
  }
  jaw.push(finish(strand([[0, 0.18, 0.1], [0, 0.27, 0.5], [0, 0.24, 0.95]], [0.03, 0.05, 0.06], { sides: 4, rings: 3, cut: true }), metal, 34));
  const open = (g: THREE.BufferGeometry) => put(g, [0, 0, 0], [-GAPE, 0, 0]);
  // From the hinge's own axes: it turns about local z, which the rig points across the spine.
  const local = (g: THREE.BufferGeometry) => put(open(g), [0, 0, 0], [0, -Math.PI / 2, 0]);
  return { flesh: join(parts), lit: join(lit), jaw: local(join(jaw)), eyes: local(join(glow)) };
}

/**
 * Bibliophage: a grimoire that learned to eat other books. A heavy volume on brass clasp feet; its cover is an upper jaw
 * with lidded eyes that gapes on the windup, its pages are worn through to a lit throat, and its ribbon is a tongue.
 */
export function bibliophage(color: number, accent: number): ModelRig {
  const g = sculpted(`bibliophage ${color}`, () => bibliophagePieces(color));
  const r = rig(1.3);
  const flesh = hide();
  const glow = light(accent, 1.8);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  // The hinge lies along the spine, at the back: turned a quarter, so the view's swing about local z lifts the front edge.
  const spine = new THREE.Group();
  spine.rotation.y = Math.PI / 2;
  const jaw = new THREE.Group();
  jaw.position.set(0.5, 0.64, 0);
  jaw.add(mesh(g.jaw, flesh), mesh(g.eyes, glow));
  spine.add(jaw);
  r.body.add(spine);
  r.parts.swing = jaw;
  return r;
}

// ---------------------------------------------------------------- Paper Bird

function paperBirdPieces(color: number): Pieces {
  const pale = tone(color, 1.1, 0xf4dca0, 0.55), fold = tone(color, 0.72, 0xa8844c, 0.5), edge = 0x2a1a14, line = 0x3a2c30;
  // A dart: a keel folded down the middle, a neck bent up and a beak bent down, a split tail.
  const beak: Vec3 = [0, 0.2, 0.56], crown: Vec3 = [0, 0.33, 0.33], nape: Vec3 = [0, 0.18, 0.12], rump: Vec3 = [0, 0.14, -0.2];
  const throat: Vec3 = [0, 0.13, 0.27], keel: Vec3 = [0, -0.04, 0.0], vent: Vec3 = [0, 0.04, -0.26];
  const faces: Array<[Vec3, Vec3, Vec3, number]> = [];
  for (const s of [-1, 1]) {
    const f = (a: Vec3, b: Vec3, c: Vec3, hex: number) => faces.push(s > 0 ? [a, b, c, hex] : [a, c, b, hex]);
    const cheek: Vec3 = [0.05 * s, 0.24, 0.31], side: Vec3 = [0.075 * s, 0.12, 0.08], hip: Vec3 = [0.06 * s, 0.09, -0.18];
    f(beak, cheek, crown, pale); f(beak, throat, cheek, edge); f(crown, cheek, nape, fold); f(cheek, side, nape, pale); f(cheek, throat, side, fold);
    f(throat, keel, side, pale); f(nape, side, rump, pale); f(side, hip, rump, fold); f(side, keel, hip, fold); f(keel, vent, hip, pale); f(hip, vent, rump, edge);
    // Tail: two long torn corners.
    const tip: Vec3 = [0.2 * s, 0.26, -0.56], t2: Vec3 = [0.05 * s, 0.1, -0.5];
    f([0, 0.15, -0.16], hip, tip, pale); f(hip, t2, tip, fold); f([0, 0.15, -0.16], tip, t2, edge); f([0, 0.15, -0.16], t2, hip, fold);
    // The crest: a dog-eared corner.
    if (s > 0) { f(crown, [0.012, 0.27, 0.24], [0.05, 0.46, 0.16], pale); faces.push([crown, [0.05, 0.46, 0.16], [-0.012, 0.27, 0.24], edge], [[0.012, 0.27, 0.24], [-0.012, 0.27, 0.24], [0.05, 0.46, 0.16], fold]); }
  }
  const lit = [-1, 1].map((s) => white(leaf([0.03 * s, 0.27, 0.4], [0.046 * s, 0.28, 0.315], 0.05, [s, 0.5, 0.2], 0, 0.5)));

  /** A wing, local to its shoulder: three panels creased along the arm, a burnt edge, lines of writing. */
  const wing = (s: number): THREE.BufferGeometry => {
    const w: Array<[Vec3, Vec3, Vec3, number]> = [];
    const f = (a: Vec3, b: Vec3, c: Vec3, hex: number) => w.push(s > 0 ? [a, c, b, hex] : [a, b, c, hex]);
    const P = (x: number, y: number, z: number): Vec3 => [x * s, y, z];
    const lead = [P(0.02, 0.0, 0.2), P(0.26, 0.09, 0.27), P(0.51, 0.03, -0.02)];
    const arm = [P(0.0, 0.0, 0.0), P(0.25, 0.055, 0.03), P(0.44, 0.02, -0.12)];
    const trail = [P(0.03, -0.01, -0.2), P(0.13, 0.02, -0.3), P(0.2, 0.0, -0.2), P(0.31, 0.02, -0.34), P(0.36, 0.0, -0.22), P(0.48, 0.0, -0.3)];
    f(lead[0], arm[0], arm[1], fold); f(lead[0], arm[1], lead[1], fold); f(lead[1], arm[1], arm[2], pale); f(lead[1], arm[2], lead[2], pale);
    f(arm[0], trail[0], trail[1], pale); f(arm[0], trail[1], arm[1], pale); f(arm[1], trail[1], trail[2], pale); f(arm[1], trail[2], trail[3], fold); f(arm[1], trail[3], trail[4], fold); f(arm[1], trail[4], arm[2], fold);
    f(arm[2], trail[4], trail[5], pale); f(lead[2], arm[2], trail[5], pale);
    // Burnt edges: a dark lip all the way around, just outside the sheet.
    const c = P(0.24, 0.03, -0.02);
    const rim = [...lead, ...trail.slice().reverse()];
    const out = (p: Vec3): Vec3 => { const q = mix(c, p, 1.13); return [q[0], q[1] - 0.004, q[2]]; };
    for (let i = 0; i < rim.length - 1; i++) { const a = rim[i], b = rim[i + 1]; f(out(b), out(a), a, edge); f(out(b), a, b, edge); }
    // Writing: broken lines that follow the crease.
    const ink = (a: Vec3, b: Vec3, h: number) => {
      const up = (p: Vec3, dz: number): Vec3 => [p[0], p[1] + 0.014, p[2] + dz];
      f(up(a, h), up(a, -h), up(b, -h), line); f(up(a, h), up(b, -h), up(b, h), line);
    };
    for (const [t, from, to] of [[0.3, 0.12, 0.42], [0.3, 0.54, 0.86], [0.62, 0.1, 0.7]] as const) ink(mix(mix(lead[0], arm[0], t), mix(lead[1], arm[1], t), from), mix(mix(lead[0], arm[0], t), mix(lead[1], arm[1], t), to), 0.014);
    for (const [t, from, to] of [[0.25, 0.15, 0.95], [0.55, 0.2, 0.75]] as const) ink(mix(mix(arm[0], trail[0], t), mix(arm[1], trail[1], t), from), mix(mix(arm[0], trail[0], t), mix(arm[1], trail[1], t), to), 0.014);
    for (const [t, from, to] of [[0.35, 0.15, 0.8], [0.7, 0.2, 0.7]] as const) ink(mix(mix(lead[1], arm[1], t), mix(lead[2], arm[2], t), from), mix(mix(lead[1], arm[1], t), mix(lead[2], arm[2], t), to), 0.014);
    return facets(w);
  };
  return { body: facets(faces), lit: join(lit), wingL: wing(-1), wingR: wing(1) };
}

/** Paper Bird: a torn page, folded once in anger. A sharp dart with two broad creased wings, written on and burnt at the edges. */
export function paperBird(color: number, accent: number): ModelRig {
  const g = sculpted(`paperBird ${color}`, () => paperBirdPieces(color));
  const r = rig(1.6);
  // On the wing, at the height of a chest.
  r.body.position.y = 1.1;
  // A wing is one sheet: both faces show, and its burnt edge does the work of an outline. The folded body has an inside.
  const paper = std(0xffffff, { vertexColors: true, flatShading: false, roughness: 0.92, side: THREE.DoubleSide });
  const glow = light(accent, 2.0);
  const folded = hide();
  track(r, paper, folded, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.body, folded), mesh(g.lit, glow));
  hinge(r, 'wingL', [-0.04, 0.14, 0], g.wingL, paper);
  hinge(r, 'wingR', [0.04, 0.14, 0], g.wingR, paper);
  return r;
}

// ---------------------------------------------------------------- Faceless Scribe

function scribePieces(color: number): Pieces {
  const parts: THREE.BufferGeometry[] = [];
  const blue = new THREE.Color(tone(color, 1.35, 0x26305c, 0.45)), deep = new THREE.Color(tone(color, 0.55, INK, 0.4));
  const page = new THREE.Color(PAPER), aged = new THREE.Color(0xa88a5c), dark = new THREE.Color(VOID);
  const grain: Paint = (p, _n, out) => { out.setScalar(0.8 + 0.4 * noise3(p.x * 8 + 9, p.y * 8 + 9, p.z * 8 + 9, 4)); };
  /** Colors straight from a loft's points, with the grain of paper over them. */
  const dyed = (g: THREE.BufferGeometry, crease = 34): THREE.BufferGeometry => {
    const shade = g.userData.shade as THREE.Color[], index = Array.from(g.index!.array);
    const out = finish(Object.assign(g, { userData: {} }), grain, crease), col = out.getAttribute('color') as THREE.BufferAttribute;
    index.forEach((v, i) => { const k = col.getX(i), c = shade[v]; col.setXYZ(i, c.r * k, c.g * k, c.b * k); });
    return out;
  };

  // The body bends like a reader's: hips back, shoulders over the page.
  const spine = (y: number): number => -0.05 + 0.1 * Math.max(0, y - 0.7) ** 1.3;
  parts.push(finish(loft([level(8, 0.05, 0.34, 0.32, -0.05), level(8, 0.7, 0.22, 0.2, -0.05), level(8, 1.25, 0.15, 0.13, spine(1.25)), level(8, 1.5, 0.19, 0.15, spine(1.5))]), (_p, _n, out) => out.copy(deep), 40));
  // The robe: pages dyed in ink and laid like slates, four courses, each with its parchment edge left bare.
  const courses: Array<{ n: number; top: number; low: number; r0: number; r1: number; w: number; turn: number }> = [
    { n: 9, top: 0.72, low: 0.07, r0: 0.2, r1: 0.44, w: 0.34, turn: 0.2 },
    { n: 8, top: 1.02, low: 0.46, r0: 0.16, r1: 0.355, w: 0.29, turn: 0.55 },
    { n: 7, top: 1.3, low: 0.82, r0: 0.14, r1: 0.285, w: 0.26, turn: 0.1 },
    { n: 7, top: 1.56, low: 1.12, r0: 0.17, r1: 0.265, w: 0.25, turn: 0.55 },
  ];
  courses.forEach((c, k) => {
    for (let i = 0; i < c.n; i++) {
      const a = c.turn + (i / c.n) * Math.PI * 2 + (noise3(i * 2.3, k, 1, 5) - 0.5) * 0.16;
      const slip = k === 0 ? Math.max(0, noise3(i * 1.9, k, 7, 6) - 0.45) * 0.25 : (noise3(i * 1.9, k, 7, 6) - 0.5) * 0.14;
      const low = k === 0 && i === 0 ? 0.004 : Math.max(0.006, c.low + slip);
      const out: Vec3 = [Math.cos(a), 0, Math.sin(a)], across: Vec3 = [-out[2], 0, out[0]];
      const at = (v: number, side: number, lift: number): Vec3 => {
        const y = c.top + (low - c.top) * v, r = c.r0 + (c.r1 - c.r0) * v ** 1.25 + lift;
        const w = c.w * (0.62 + 0.38 * v) * 0.5 * side;
        return [out[0] * r + across[0] * w, y, out[2] * r * 0.94 + across[2] * w + spine(y)];
      };
      const skew = (noise3(i, k * 3, 2, 8) - 0.5) * 0.16;
      // Rows: root, where the dye ends (twice), and the bare edge, cut on a slant.
      const rows: Array<[number, number, number, THREE.Color]> = [[0, 0, 0, deep], [0.76, 0, 0.02, blue], [0.77, 0, 0.021, aged], [1, skew, 0.035, page]];
      parts.push(dyed(loft(rows.map(([v, sk, lift]) => [at(v + sk, 1, lift - 0.02), at(v, 0, lift + 0.025), at(v - sk, -1, lift - 0.02), at(v, 0, lift - 0.02)]), (q, j) => (j === 3 ? deep : rows[q][3].clone().multiplyScalar(j === 1 ? 1.15 : 0.92)))));
    }
  });

  // The collar: a wide dark funnel with a brass lip, open in front and hollow all the way down.
  const N = 14;
  const flare = (r: number, y: number, up: number): Vec3[] => around(N, (a, j) => {
    const front = bump(a, Math.PI / 2, 1.0), back = bump(a, -Math.PI / 2, 1.7);
    const q = r * (1 + 0.12 * (j % 2) * (up > 0 ? 1 : 0)) * (1 - 0.18 * front);
    return [Math.cos(a) * q * 1.08, y + up * (0.05 + 0.14 * back - 0.13 * front), spine(1.5) + Math.sin(a) * q * 0.86];
  });
  const lip = new THREE.Color(BRASS), lipLow = new THREE.Color(BRASS_DARK);
  parts.push(dyed(loft([flare(0.17, 1.46, 0), flare(0.29, 1.54, 0.35), flare(0.4, 1.6, 1), flare(0.41, 1.63, 1), flare(0.36, 1.61, 1), flare(0.2, 1.5, 0.2), [[0, 1.42, spine(1.5)]]], (i, j) => [deep, blue, lipLow, j % 2 ? lip.clone().multiplyScalar(1.25) : lip, lipLow, dark, dark][i])));

  // The hood: one page folded to a tall cone, open down the front, held up by nothing. Its point falls back.
  const hood = (y: number, r: number, z: number, open: number): Vec3[] => {
    const from = Math.PI / 2 + open, to = Math.PI * 2.5 - open, out: Vec3[] = [];
    for (let j = 0; j <= 8; j++) { const a = from + ((to - from) * j) / 8; out.push([Math.cos(a) * r, y, z + Math.sin(a) * r * 1.05]); }
    for (let j = 6; j >= 0; j -= 2) { const a = from + ((to - from) * (j + 1)) / 8; out.push([Math.cos(a) * r * 0.82, y, z + Math.sin(a) * r * 0.86]); }
    return out;
  };
  parts.push(dyed(loft([hood(1.66, 0.22, 0.0, 0.95), hood(1.84, 0.27, -0.01, 1.0), hood(2.0, 0.215, -0.04, 0.95), hood(2.1, 0.11, -0.1, 0.6), [[0.03, 2.16, -0.3]]], (i, j) => (j > 8 ? dark : i === 4 ? deep : j === 0 || j === 8 ? page : j % 2 ? blue.clone().multiplyScalar(1.4) : deep.clone().lerp(blue, 0.4)))));

  // The face: a blank porcelain oval that floats in the hood, chin forward.
  const face = (k: number, z: number): Vec3[] => around(10, (a) => { const s = Math.sin(a); return [Math.cos(a) * 0.15 * k * (1 + 0.14 * s), s * 0.2 * k, z]; });
  const tip = (g: THREE.BufferGeometry) => put(g, [0, 1.82, 0.23], [-0.5, 0, 0.07]);
  parts.push(tip(finish(loft([[[0, 0, -0.06]], face(0.94, -0.03), face(1, 0), face(0.72, 0.05), [[0, 0.01, 0.055]]], (i) => [0.4, 0.5, 0.85, 1.05, 1.1][i]), 0xe4e0e2, 60)));
  // One line of writing where the eyes should be, in a groove of ink; it has run at one end.
  parts.push(tip(put(finish(stroke([[-0.14, 0.02], [-0.05, 0.035], [0.05, 0.03], [0.14, 0.045]], [0.012, 0.042, 0.045, 0.012], 0.006, true), INK, 30), [0, 0, 0.054])));
  parts.push(tip(put(finish(stroke([[0.055, 0.02], [0.057, -0.06], [0.055, -0.16]], [0.035, 0.034, 0], 0.006, true), INK, 30), [0, 0, 0.05])));
  const lit = [
    tip(put(white(stroke([[-0.125, 0.02], [-0.05, 0.035], [0.05, 0.03], [0.125, 0.045]], [0, 0.017, 0.019, 0], 0.014, false)), [0, 0, 0.062])),
    tip(put(white(stroke([[0.055, 0.02], [0.057, -0.06], [0.055, -0.13]], [0.01, 0.012, 0], 0.012, false)), [0, 0, 0.06])),
  ];

  /** An empty sleeve, local to its shoulder: it starts a hand's breadth away from the robe and widens to a dark mouth. */
  const sleeve = (s: number, to: Vec3): THREE.BufferGeometry => {
    const from: Vec3 = [0.12 * s, -0.17, 0.02], n = 7;
    const path = [from, mix(from, to, 0.5), to].map((p, i) => (i === 1 ? [p[0] + 0.05 * s, p[1] - 0.05, p[2] - 0.05] : p) as Vec3);
    const r = [0.05, 0.09, 0.15];
    const loops = path.map((p, i) => around(n, (a, j) => [p[0] + Math.cos(a) * r[i] * 0.85, p[1] + Math.sin(a) * r[i] * (i === 2 && j === 5 ? 1.5 : 1) * 0.9, p[2] + (i === 2 ? Math.sin(a) * 0.1 : Math.sin(a) * r[i] * 0.4)] as Vec3));
    const inner = loops[2].map((p) => mix(to, p, 0.78));
    return dyed(loft([[mix(from, to, -0.12)], ...loops, inner, [mix(from, to, 0.6)]], (i, j) => [deep, blue, j % 2 ? deep : blue, page, dark, dark][i]));
  };
  // ---- left: the ledger, open, floating off the end of the sleeve
  const left: THREE.BufferGeometry[] = [sleeve(-1, [-0.14, -0.52, 0.22])];
  const ledger: THREE.BufferGeometry[] = [];
  const cover = surface({ base: WALNUT, mottle: WALNUT_DARK, mottleSize: 6, edge: 0.4 });
  for (const s of [-1, 1]) {
    ledger.push(sheet(1, 1, (u, v) => [s * (0.005 + 0.25 * (s > 0 ? u : 1 - u)), 0.09 * (s > 0 ? u : 1 - u), -0.17 + 0.34 * v] as Vec3, [0, 0.03, 0], (_v, _j, back) => (back ? 0.7 : 1.4), cover, 30));
    // Its lines are already filled in.
    ledger.push(sheet(2, 6, (u, v) => { const q = s > 0 ? u : 1 - u; return [s * (0.005 + 0.22 * q), 0.03 + 0.06 * Math.sin(q * 2.4) + 0.05 * q, -0.145 + 0.29 * v] as Vec3; }, [0, 0.03, 0], (v, j, back) => (back ? 0.4 : j === 1 && Math.round(v * 6) % 2 ? 0.25 : 1), PAPER, 40));
  }
  left.push(put(join(ledger), [-0.1, -0.5, 0.5], [0.42, 0.25, 0]));

  // ---- right: the quill, as long as an arm, its plume standing over the shoulder
  const right: THREE.BufferGeometry[] = [sleeve(1, [0.16, -0.5, 0.2])];
  const NIB: Vec3 = [0.1, -0.72, 0.62], TOP: Vec3 = [0.34, 0.42, 0.02];
  const along = new THREE.Vector3(TOP[0] - NIB[0], TOP[1] - NIB[1], TOP[2] - NIB[2]);
  const length = along.length();
  const quill = (g: THREE.BufferGeometry) => stand(g, NIB, along.toArray() as unknown as Vec3, [0.35, 0.5, 1]);
  const vane = new THREE.Color(0xf0e8d8), barb = new THREE.Color(0x3c4a80);
  for (const s of [-1, 1]) {
    // Torn once, so it is a feather and not a blade.
    const w = s > 0 ? [0.02, 0.12, 0.17, 0.07, 0.17, 0.13, 0.0] : [0.02, 0.09, 0.13, 0.14, 0.12, 0.08, 0.0];
    const rows = [0.34, 0.44, 0.58, 0.64, 0.7, 0.86, 1.02];
    right.push(quill(dyed(loft(rows.map((v, i) => { const y = v * length, z = -0.1 * (v - 0.3) ** 2; return [[0, y, z + 0.018], [s * w[i], y - w[i] * 0.55, z], [0, y, z - 0.018]] as Vec3[]; }), (i, j) => (i > 4 ? barb : j === 1 ? vane : vane.clone().multiplyScalar(0.7))), 30)));
  }
  right.push(quill(finish(strand([[0, 0.1, 0], [0, length * 0.5, 0], [0, length * 0.97, -0.04]], [0.03, 0.024, 0.01], { sides: 4, rings: 3 }), brass(2), 40)));
  const nib = quill(white(loft([[[0, -0.03, 0]], [[0.042, 0.1, 0], [0, 0.1, 0.03], [-0.042, 0.1, 0], [0, 0.1, -0.03]], [[0, 0.17, 0]]])));
  return { flesh: join(parts), lit: join(lit), armL: join(left), armR: join(right), nib };
}

/**
 * Faceless Scribe: a robe that takes dictation. Ink-dyed pages laid like slates around nothing, a hollow collar, a blank
 * porcelain oval afloat in a folded hood; two empty sleeves direct a ledger and a quill that no hand is holding.
 */
export function scribe(color: number, accent: number): ModelRig {
  const g = sculpted(`scribe ${color}`, () => scribePieces(color));
  const r = rig(2.1);
  const flesh = hide();
  const glow = light(accent, 2.2);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  hinge(r, 'armL', [-0.24, 1.72, 0], g.armL, flesh);
  hinge(r, 'armR', [0.24, 1.72, 0], g.armR, flesh);
  // The nib draws the glyphs.
  r.parts.armR.add(mesh(g.nib, glow));
  return r;
}
