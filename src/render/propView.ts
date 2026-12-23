import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PropKindId, PropMaterial } from '../data/props';
import type { Prop } from '../sim/props';
import type { World } from '../sim/world';
import { disposeTree } from './dispose';
import { piece, warp } from './interactables';
import type { ParticleSystem } from './particles';
import { blob, Hand, limb, noise3, plate, put, surface, turned, type Paint, type SurfacePaint, type Vec3 } from './sculpt';

/** Seconds of the wobble after a hit that did not break the object. */
const WOBBLE = 0.32;
/** Seconds for a broken object to collapse into its husk. */
const COLLAPSE = 0.16;
/** Height and width of the husk left on the floor, as shares of the standing model, and how dark it gets. */
const HUSK = { height: 0.1, width: 1.12, shade: 0.34 } as const;
/** Solid chips thrown by a break: how many per object, the pool, and how long they live. */
const CHIPS = { perBreak: 9, max: 54, life: 0.75, gravity: 11 } as const;

const CHIP_COLORS: Readonly<Record<PropMaterial, readonly number[]>> = {
  silk: [0xb9ad8c, 0x8f8468, 0x5a4430],
  sap: [0x2f5a34, 0x3f7a42, 0x7fd99a],
  spore: [0x7a2f3c, 0xb79c78, 0xffb35c],
  clay: [0xb87f66, 0x8f5f4c, 0xd8b06a],
  wax: [0xe6d8b4, 0xb9a47c, 0x5b5674],
  bronze: [0x6fb0a2, 0xc09a52, 0x8a6c58],
};

// ---------------------------------------------------------------- models

/** `geo` as a part of one flat color; `glow` (0–1) is the share of that color it gives off as light. */
function part(geo: THREE.BufferGeometry, hex: number, glow = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const n = g.getAttribute('position').count;
  const c = new THREE.Color(hex);
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1));
  return g;
}

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return out;
}

const around = (n: number, f: (a: number, i: number) => THREE.BufferGeometry) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));

/** Where a Forest object faces: the camera's side when it stands unturned (it is turned at random in a room). */
const FRONT = Math.PI / 4;
/** `r` meters out from the axis toward `a` (0 is the front), at height `y`. */
const polar = (a: number, r: number, y: number): Vec3 => [Math.cos(FRONT + a) * r, y, Math.sin(FRONT + a) * r];
/** Turns a piece modelled toward +z so that it points toward `a`. */
const toward = (a: number) => Math.PI / 2 - FRONT - a;
const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const tone = (hex: number) => new THREE.Color(hex);

const BARK: SurfacePaint = { base: 0x6b4c34, mottle: 0x3a281b, mottleSize: 5, foot: 0x231a14, footHeight: 0.12, moss: 0x5f7a3a, mossCover: 0.42 };

/**
 * A traveler's pack swallowed by the forest: silk wound in slack, crossing bands, split down one side, with a brass
 * clasp and a boot still inside. One root hooks over its crown, three more hold its foot.
 */
function cocoonGeometry(): THREE.BufferGeometry {
  // The bands lie at a slant; the same slant tells the paint where a band is.
  const slant = (a: number) => 0.075 * Math.sin(a + 0.6) + 0.03 * Math.sin(a * 2 + 1);
  const lean = (y: number) => 0.1 * y * y;
  const ROWS: ReadonlyArray<readonly [number, number]> = [
    [0.12, 0.05], [0.27, 0.15], [0.28, 0.25], [0.38, 0.35], [0.35, 0.46], [0.41, 0.57], [0.345, 0.68], [0.34, 0.79], [0.225, 0.89], [0.21, 0.98], [0.02, 1.08],
  ];
  const split = (a: number, y: number) => {
    const off = Math.atan2(Math.sin(a - Math.PI / 5), Math.cos(a - Math.PI / 5)) - 0.25 * (y - 0.6);
    return { off: Math.abs(off), deep: smooth((y - 0.24) / 0.18) * smooth((1.0 - y) / 0.22) };
  };
  const body = warp(turned(ROWS, 10, { wobble: 0.06, seed: 5 }), (p) => {
    const a = Math.atan2(p.z, p.x);
    const { off, deep } = split(a, p.y);
    // One column of the side falls in; the two beside it curl over it as torn lips.
    const k = off < 0.3 ? 1 - 0.8 * deep : off < 0.8 ? 1 + 0.12 * deep : 1;
    const turn = off > 0.3 && off < 0.8 ? (Math.sin(a - Math.PI / 5) > 0 ? -0.2 : 0.2) * deep : 0;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    p.set((p.x * c - p.z * s) * k - lean(p.y), p.y + slant(a), (p.x * s + p.z * c) * k * 0.94);
  });
  const [pale, groove, damp, dark, ember] = [tone(0xcdc1a0), tone(0x54452f), tone(0x483d2e), tone(0x0b0604), tone(0x9a4a12)];
  const silk: Paint = (p, n, out) => {
    const x = p.x + lean(p.y);
    const a = Math.atan2(p.z, x);
    const y = p.y - slant(a);
    // Ridge or groove: the nearest row of the profile.
    let row = 0;
    for (let i = 1; i < ROWS.length; i++) if (Math.abs(ROWS[i][1] - y) < Math.abs(ROWS[row][1] - y)) row = i;
    out.copy(groove).lerp(pale, (row % 2 ? 0.7 : 0.1) + 0.3 * noise3(p.x * 6, p.y * 6, p.z * 6, 3));
    out.lerp(damp, 0.8 * (1 - smooth(p.y / 0.4)));
    const { off, deep } = split(a, y);
    // The inner side of the torn lips is in the dark.
    if (off < 0.85 && deep > 0.3 && (n.x * x + n.z * p.z) / Math.hypot(x, p.z) < 0.6) out.lerp(dark, 0.72);
    if (Math.hypot(x, p.z) < ROWS[row][0] * 0.6 && deep > 0.15) out.copy(dark).lerp(ember, 0.5 * smooth((0.55 - y) / 0.25));
  };
  const grip = (a: number, r: number, h: number, bend: number, seed: number) => piece(limb(
    [polar(a, 0.27, h), polar(a + bend * 0.4, 0.4, h * 0.66), polar(a + bend, 0.47, 0.07), polar(a + bend * 1.6, r, 0)],
    [0.03, 0.07, 0.075, 0.012], { sides: 4, rings: 5, knots: 0.25, seed }), surface({ ...BARK, seed }), 0, 50);
  /** A thread wound across the bands, following the swell of the body. */
  const wrap = (from: number, turn: number, y0: number, y1: number, rings: number) => piece(limb(Array.from({ length: 8 }, (_, i) => {
    const t = i / 7;
    const a = from + turn * t;
    const y = y0 + (y1 - y0) * t;
    let k = 0;
    while (k < ROWS.length - 2 && ROWS[k + 1][1] < y) k++;
    const r = Math.max(ROWS[k][0], ROWS[k + 1][0]) - 0.005;
    return [Math.cos(a) * r - lean(y), y + slant(a), Math.sin(a) * r * 0.94];
  }), [0.01, 0.032, 0.03, 0.032, 0.008], { sides: 3, rings }), (p, _n, out) => out.copy(pale).lerp(damp, 0.7 * (1 - smooth(p.y / 0.5))), 0, 80);
  return merged([
    piece(body, silk, 0, 48),
    piece(limb([polar(2.9, 0.55, -0.02), polar(3, 0.45, 0.3), polar(3.3, 0.43, 0.78), polar(3.2, 0.24, 1.16), polar(0.4, 0.02, 1.2), polar(0.5, 0.15, 1.0)], [0.14, 0.095, 0.08, 0.065, 0.045, 0.012],
      { sides: 5, rings: 8, knots: 0.22, seed: 7 }), surface({ ...BARK, mossCover: 0.6, seed: 7 }), 0, 45),
    grip(1.3, 0.66, 0.44, 0.35, 11), grip(-1.25, 0.61, 0.36, -0.3, 12), grip(-2.35, 0.64, 0.5, 0.3, 13),
    wrap(1.5, 4.2, 0.28, 0.9, 12), wrap(5.6, -4.3, 0.36, 0.72, 11),
    // What the forest kept: a brass clasp, and the toe of a boot.
    piece(put(turned([[0.07, 0], [0.085, 0.025], [0.05, 0.03], [0, 0.055]], 6), polar(0.03, 0.2, 0.62), [Math.PI / 2 - 0.35, 0, 0]), (p, _n, out) => out.set(0xf0b04a).multiplyScalar(0.6 + 0.4 * smooth((p.y - 0.55) * 8)), 0.55, 20),
    piece(put(limb([[0, 0, 0], [0, 0.02, 0.12], [0, -0.01, 0.2]], [0.06, 0.075, 0.035], { sides: 4, rings: 2 }), polar(-0.05, 0.22, 0.34), [0.55, toward(-0.05), 0]), surface({ base: 0x6a3f22, mottle: 0x3d2413 }), 0, 60),
  ]);
}

/** A bud split by its own sap: five thick petals about a glowing drop, one of them already fallen open and dripping. */
function sapBloomGeometry(): THREE.BufferGeometry {
  const [deep, skin, rib, tip, shine] = [tone(0x173824), tone(0x3b7043), tone(0x9cc274), tone(0xe6eeb0), tone(0x4fb562)];
  const petalAt = (a: number, h: number, w: number, tilt: number, belly: number, flick: number) => {
    const form = warp(plate(h, [0.07, w * 0.9, w, w * 0.6, 0.012], 0.075, { bow: 0.12, cols: 2 }), (p) => { const v = p.y / h; p.z += belly * Math.sin(Math.PI * Math.min(1, v * 1.25)) + flick * smooth((v - 0.6) / 0.4); });
    return piece(form, (p, n, out) => {
      const v = Math.min(1, p.y / h);
      out.copy(deep).lerp(skin, smooth(v * 1.7) * (0.65 + 0.35 * noise3(p.x * 9, p.y * 5, 2, 4)));
      if (Math.abs(p.x) < 0.02 && n.z > 0) out.lerp(rib, 0.6);
      // The side turned to the sap is lit by it.
      if (n.z < -0.2) out.lerp(shine, 0.7);
      out.lerp(tip, 0.9 * smooth((v - 0.7) / 0.3));
    }, (p, n) => (n.z < -0.2 ? 0.18 * (1 - p.y / h) : 0), 60).rotateX(tilt).translate(0, 0.16, 0.1).rotateY(toward(a));
  };
  const leaf = (a: number, len: number, lift: number) => piece(plate(len, [0.05, 0.13, 0.1, 0.01], 0.035, { bow: -0.05, curl: -0.14, cols: 2 }),
    (p, _n, out) => out.copy(deep).lerp(skin, 0.2 + 0.7 * smooth(p.y / len)).lerp(rib, Math.abs(p.x) < 0.02 ? 0.35 : 0), 0, 60)
    .rotateX(Math.PI / 2 - lift).translate(0, 0.05, 0.1).rotateY(toward(a));
  const [hot, sap, low] = [tone(0xb4ff9c), tone(0x2fd668), tone(0x0a6a34)];
  const drop = warp(blob([0.2, 0.27, 0.2], { detail: 1, lump: 0.12, seed: 6 }), (p) => { if (p.y > 0) { const k = 1 - 0.45 * (p.y / 0.27) ** 2; p.x *= k; p.z *= k; p.y *= 1.2; } });
  return merged([
    piece(drop, (p, _n, out) => out.copy(low).lerp(sap, smooth(p.y / 0.3 + 0.75)).lerp(hot, 0.7 * smooth(p.y / 0.3 - 0.2)), 0.7, 70).translate(0.01, 0.52, 0.01),
    piece(limb([[0, 0, 0], [0.02, 0.14, 0], [0, 0.3, 0]], [0.2, 0.12, 0.17], { sides: 6, rings: 3, ridge: 0.14, ridges: 3 }), surface({ base: 0x4a5a34, mottle: 0x2a3420, foot: 0x1c1a12, footHeight: 0.12 })),
    // The fallen petal, and the sap that follows it down.
    petalAt(0.15, 0.55, 0.19, 1.25, 0.05, -0.1),
    piece(limb([polar(0.1, 0.13, 0.42), polar(0.12, 0.3, 0.36), polar(0.16, 0.5, 0.27), polar(0.16, 0.6, 0.06)], [0.08, 0.05, 0.03, 0.05], { sides: 4, rings: 4 }), (p, _n, out) => out.copy(sap).lerp(low, 0.4 - p.y), 0.8, 70),
    petalAt(1.5, 0.72, 0.18, 0.34, 0.12, 0.12), petalAt(2.7, 0.9, 0.2, 0.2, 0.13, 0.05), petalAt(-2.25, 0.74, 0.18, 0.34, 0.12, 0.14), petalAt(-1.05, 0.6, 0.17, 0.5, 0.1, 0.12),
    leaf(0.85, 0.46, 0.2), leaf(2.1, 0.52, 0.12), leaf(-2.9, 0.44, 0.3), leaf(-0.45, 0.5, 0.18),
  ]);
}

/** A fungus about to give: a lopsided cap blistered with light, its crown already burst into a ragged burning mouth. */
function sporeswellGeometry(): THREE.BufferGeometry {
  const COLS = 11;
  const crown: Vec3 = [0.05, 0, 0.03];
  /** Lopsided: it leans and one flank hangs lower. */
  const sag = (p: THREE.Vector3) => {
    const k = 1 + 0.16 * (noise3(p.x * 3 + 4, p.y * 3, p.z * 3 + 4, 8) - 0.5) * 2;
    const y = p.y - 0.5;
    p.set(p.x * k + crown[0] * y * 2, p.y - 0.07 * (p.x - p.z), p.z * k + crown[2] * y * 2);
  };
  const cap = warp(turned([[0.12, 0.4], [0.36, 0.4], [0.45, 0.48], [0.46, 0.61], [0.39, 0.77], [0.29, 0.88], [0.23, 0.98], [0.15, 0.9], [0, 0.8]], COLS), (p) => {
    const j = Math.round((Math.atan2(p.z, p.x) / (Math.PI * 2)) * COLS);
    // Torn flaps: every other column of the lip stands up and out.
    if (p.y > 0.95) { const up = ((j + COLS) % 3) - 0.8; p.y += 0.09 * up; p.x *= 1 + 0.16 * up; p.z *= 1 + 0.16 * up; }
    sag(p);
  });
  const [flesh, bruise, rim, fire, white] = [tone(0x8c2b36), tone(0x3f1220), tone(0xd9a27c), tone(0xff6a14), tone(0xffc266)];
  const skin: Paint = (p, n, out) => {
    const r = Math.hypot(p.x - 0.03, p.z);
    if (n.y < -0.5) { out.copy(fire).lerp(bruise, smooth((r - 0.2) / 0.2)); return; }
    out.copy(flesh).lerp(bruise, 0.85 * noise3(p.x * 5, p.y * 5, p.z * 5, 3)).lerp(bruise, 0.7 * (1 - smooth((p.y - 0.4) / 0.25)));
    if (r < 0.3 && p.y > 0.7) out.lerp(rim, smooth((p.y - 0.84) / 0.08));
    if (r < 0.2 && p.y < 0.96) out.copy(fire).lerp(white, smooth((0.12 - r) / 0.1));
  };
  const heat = (p: THREE.Vector3, n: THREE.Vector3) => (Math.hypot(p.x - 0.03, p.z) < 0.2 && p.y > 0.7 && p.y < 0.96 ? 0.85 : n.y < -0.5 ? 0.6 : 0);
  /** A point on the cap: `a` around, `t` from the lip (0) to the rim (1). */
  const on = (a: number, t: number, lift = 0): Vec3 => {
    const [r, y] = t < 0.5 ? [0.27 + 0.13 * (t * 2), 0.92 - 0.16 * (t * 2)] : [0.4 + 0.06 * (t * 2 - 1), 0.76 - 0.18 * (t * 2 - 1)];
    const p = new THREE.Vector3(...polar(a, r + lift - 0.01, y + lift * 0.6 - 0.008));
    sag(p);
    return [p.x, p.y, p.z];
  };
  const crack = (a: number, seed: number) => {
    const h = new Hand(seed);
    return piece(limb([on(a, -0.1), on(a + h.off(0.16), 0.3), on(a + h.off(0.22), 0.6), on(a + h.off(0.2), 0.95)], [0.034, 0.026, 0.02, 0.004], { sides: 3, rings: 4 }), (p, _n, c) => c.copy(fire).lerp(white, 0.55 * smooth((p.y - 0.6) * 3)), 0.85);
  };
  const blister = (a: number, t: number, r: number) => {
    const [x, y, z] = on(a, t, -0.02);
    const out = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, (y - 0.5) * 1.1, z).normalize());
    return piece(turned([[r * 1.25, 0], [r * 0.95, r * 0.35], [r * 0.6, r * 0.8], [0, r]], 6), (p, _n, c) => { if (p.y < r * 0.2) c.copy(bruise); else c.copy(fire).lerp(white, 0.8 * smooth(p.y / r - 0.3)); }, (p) => (p.y < r * 0.2 ? 0 : 0.8), 80)
      .applyQuaternion(out).translate(x, y, z);
  };
  const stalk: SurfacePaint = { base: 0xb39a7c, mottle: 0x7a5f4c, mottleSize: 6, foot: 0x3a2a20, footHeight: 0.16 };
  const bud = (a: number, r: number, s: number, tilt: number) => [
    piece(limb([[0, 0, 0], [tilt * 0.05, 0.18 * s, 0]], [0.075 * s, 0.05 * s], { sides: 4, rings: 1 }), surface(stalk)).translate(...polar(a, r, 0)),
    piece(turned([[0.04 * s, 0.13 * s], [0.17 * s, 0.12 * s], [0.12 * s, 0.25 * s], [0, 0.4 * s]], 6, { wobble: 0.25, seed: 3 }), (p, n, c) => c.copy(n.y < -0.5 ? fire : flesh).lerp(bruise, n.y < -0.5 ? 0 : 0.75 - p.y * 2.2).lerp(rim, n.y < -0.5 ? 0 : smooth((p.y / s - 0.27) * 7) * 0.8), (_p, n) => (n.y < -0.5 ? 0.6 : 0), 70).rotateZ(-tilt * 0.3).translate(...polar(a, r, 0)),
  ];
  return merged([
    piece(cap, skin, heat, 42),
    piece(limb([[0.02, -0.02, 0], [0.05, 0.16, 0.02], [0, 0.44, 0]], [0.27, 0.17, 0.2], { sides: 7, rings: 3, ridge: 0.1, ridges: 3, twist: 0.12, knots: 0.1 }), surface(stalk)),
    crack(0.25, 3), crack(1.75, 4), crack(-1.35, 9), crack(3.0, 6),
    blister(0.8, 0.5, 0.085), blister(-0.55, 0.4, 0.115), blister(2.35, 0.5, 0.12), blister(-2.3, 0.55, 0.1), blister(-0.25, 0.95, 0.06),
    ...bud(-0.35, 0.45, 1, 1), ...bud(1.9, 0.44, 0.72, -1),
  ]);
}

/** `profile` ([radius, height] from the bottom up, so its faces look outward) turned around the vertical axis. */
function lathe(profile: ReadonlyArray<readonly [number, number]>, segments: number): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segments);
}

/** A tall lidded clay jar with two handles, its glazed bands still faintly lit by what was wished into it. */
function votiveJarGeometry(): THREE.BufferGeometry {
  const band = (y: number, r: number, hex: number, glow = 0) => part(new THREE.TorusGeometry(r, 0.03, 4, 14).rotateX(Math.PI / 2).translate(0, y, 0), hex, glow);
  const handle = (side: number) => part(new THREE.TorusGeometry(0.14, 0.036, 4, 8, Math.PI).rotateZ((-Math.PI / 2) * side).translate(0.18 * side, 0.92, 0), 0x8f5f4c);
  return merged([
    part(lathe([[0.001, 0], [0.2, 0], [0.17, 0.08], [0.29, 0.34], [0.36, 0.62], [0.32, 0.78], [0.15, 0.92], [0.13, 1.04], [0.2, 1.1], [0.001, 1.11]], 11), 0xb87f66),
    band(0.52, 0.345, 0x9fc4ff, 0.6), band(0.7, 0.35, 0x9fc4ff, 0.6), band(0.98, 0.15, 0xd8b06a, 0.15),
    ...around(6, (a) => part(new THREE.OctahedronGeometry(0.055).scale(1, 1.3, 0.5).translate(0, 0.61, 0.365).rotateY(a), 0xcfe2ff, 0.8)),
    part(new THREE.ConeGeometry(0.19, 0.12, 9).translate(0, 1.16, 0), 0x8f5f4c),
    part(new THREE.SphereGeometry(0.055, 6, 4).translate(0, 1.24, 0), 0xd8b06a, 0.2),
    handle(1), handle(-1),
  ]);
}

/** A stepped stone altar buried in melted wax, with a crown of lit candles at different heights. */
function candleShrineGeometry(): THREE.BufferGeometry {
  const candle = (x: number, z: number, base: number, h: number, r = 0.055) => [
    part(new THREE.CylinderGeometry(r, r * 1.25, h, 6).translate(x, base + h / 2, z), 0xf0cf96, 0.3),
    part(new THREE.SphereGeometry(0.05, 5, 4).scale(1, 2, 1).translate(x, base + h + 0.1, z), 0xffc46a, 1),
  ];
  return merged([
    part(new THREE.CylinderGeometry(0.4, 0.44, 0.16, 8).translate(0, 0.08, 0), 0x77709a),
    part(new THREE.CylinderGeometry(0.25, 0.32, 0.26, 8).translate(0, 0.29, 0), 0x8f88b2),
    part(new THREE.CylinderGeometry(0.3, 0.2, 0.09, 9).translate(0, 0.46, 0), 0xe0bd86, 0.18),
    ...around(5, (a, i) => part(new THREE.ConeGeometry(0.05, 0.16 + (i % 3) * 0.05, 4).rotateX(Math.PI).translate(0.26, 0.38 - (i % 3) * 0.02, 0).rotateY(-a), 0xe0bd86, 0.18)),
    ...candle(0, 0, 0.5, 0.42, 0.075), ...candle(0.17, 0.06, 0.5, 0.24), ...candle(-0.13, 0.13, 0.5, 0.17), ...candle(-0.08, -0.17, 0.5, 0.29),
    ...candle(0.34, -0.14, 0.16, 0.18), ...candle(-0.33, -0.1, 0.16, 0.13), ...candle(0.1, 0.36, 0.16, 0.12),
  ]);
}

/** A verdigris bell in a squat timber frame; light leaks through the crack that runs up its side. */
function crackedBellGeometry(): THREE.BufferGeometry {
  const post = (side: number) => part(new THREE.BoxGeometry(0.09, 1.08, 0.11).rotateZ(0.1 * side).translate(0.45 * side, 0.54, 0), 0x8a6c58);
  const crack = (y: number, r: number, turn: number, h: number) => part(new THREE.BoxGeometry(0.035, h, 0.05).rotateZ(turn).translate(0, y, r).rotateY(0.75), 0x9ffff0, 1);
  return merged([
    part(lathe([[0.001, 0.3], [0.31, 0.25], [0.36, 0.26], [0.3, 0.36], [0.25, 0.54], [0.22, 0.76], [0.15, 0.88], [0.001, 0.91]], 12), 0x6fb0a2),
    part(new THREE.TorusGeometry(0.35, 0.035, 4, 14).rotateX(Math.PI / 2).translate(0, 0.27, 0), 0xc09a52),
    part(new THREE.TorusGeometry(0.235, 0.026, 4, 12).rotateX(Math.PI / 2).translate(0, 0.68, 0), 0xc09a52),
    crack(0.34, 0.31, 0.25, 0.15), crack(0.46, 0.275, -0.35, 0.16), crack(0.58, 0.245, 0.3, 0.14),
    part(new THREE.SphereGeometry(0.075, 6, 5).translate(0, 0.21, 0), 0x35302c),
    part(new THREE.BoxGeometry(1.02, 0.1, 0.13).translate(0, 1.06, 0), 0xa07f66),
    part(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 5).translate(0, 0.93, 0), 0x8a7446),
    post(1), post(-1),
    ...[1, -1].map((side) => part(new THREE.BoxGeometry(0.12, 0.09, 0.5).translate(0.5 * side, 0.045, 0), 0x8a6c58)),
  ]);
}

const MODELS: Readonly<Record<PropKindId, () => THREE.BufferGeometry>> = {
  'prop.forest.cocoon': cocoonGeometry,
  'prop.forest.sap_bloom': sapBloomGeometry,
  'prop.forest.sporeswell': sporeswellGeometry,
  'prop.catacombs.votive_jar': votiveJarGeometry,
  'prop.catacombs.candle_shrine': candleShrineGeometry,
  'prop.catacombs.cracked_bell': crackedBellGeometry,
};

/** One object on its own, for the model gallery (tools/gallery.ts). */
export function propModel(kind: PropKindId): THREE.Mesh {
  return new THREE.Mesh(MODELS[kind](), propMaterial());
}

/** Standard shading plus the per-vertex glow; the instance color dims both, the glow much faster, so a husk goes dark. */
function propMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vKzsGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKzsGlow = aGlow;\n#ifdef USE_INSTANCING_COLOR\nvKzsGlow *= min(1.0, instanceColor.r * instanceColor.r * instanceColor.r);\n#endif');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vKzsGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vKzsGlow;');
  };
  m.customProgramCacheKey = () => 'kzs-prop';
  return m;
}

// ---------------------------------------------------------------- view

interface KindMesh { mesh: THREE.InstancedMesh; props: Prop[] }
interface Chip { life: number; x: number; y: number; h: number; vx: number; vy: number; vh: number; spin: number; size: number }

/**
 * Draws the floor's destructible objects (sim/props.ts): one instanced mesh per kind present plus one for the chips of
 * a break, no shadow pass. Instances are rewritten only while one of them moves. A broken object leaves a dark husk,
 * so an explored room shows what was already taken. Reads the simulation only.
 */
export class PropView {
  readonly group = new THREE.Group();
  private readonly kinds: KindMesh[] = [];
  /** Per object index: seconds left of the hit wobble, and seconds since it broke (−1 while standing). */
  private readonly wobble: number[];
  private readonly collapse: number[];
  private readonly chips: THREE.InstancedMesh | null = null;
  private readonly chipState: Chip[] = [];
  private nextChip = 0;
  private moving = false;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor(private readonly world: World, private readonly particles: ParticleSystem) {
    const props = world.props;
    this.wobble = props.map(() => 0);
    this.collapse = props.map(() => -1);
    if (props.length === 0) return;
    const material = propMaterial();
    for (const kind of new Set(props.map((p) => p.kind))) {
      const mine = props.filter((p) => p.kind === kind);
      const mesh = new THREE.InstancedMesh(MODELS[kind](), material, mine.length);
      mesh.name = `props.${kind}`;
      mesh.receiveShadow = true;
      const entry = { mesh, props: mine };
      mine.forEach((_, i) => this.write(entry, i));
      mesh.computeBoundingSphere();
      this.kinds.push(entry);
      this.group.add(mesh);
    }
    this.chips = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.1), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), CHIPS.max);
    this.chips.name = 'props.chips';
    this.chips.frustumCulled = false;
    this.chips.count = 0;
    this.chips.setColorAt(0, this.color.set(0xffffff));
    for (let i = 0; i < CHIPS.max; i++) this.chipState.push({ life: 0, x: 0, y: 0, h: 0, vx: 0, vy: 0, vh: 0, spin: 0, size: 1 });
    this.group.add(this.chips);
  }

  onHit(index: number): void {
    this.wobble[index] = WOBBLE;
    this.moving = true;
    const p = this.world.props[index];
    this.particles.burst(p.x, p.y, 0.6, p.def.accent, { count: 5, speed: 2, life: 0.3, size: 0.13, drag: 3 }, 1.2);
  }

  onFuse(): void {
    this.moving = true;
  }

  onBreak(index: number): void {
    const p = this.world.props[index];
    this.collapse[index] = 0;
    this.moving = true;
    this.particles.burst(p.x, p.y, 0.6, p.def.accent, { count: p.def.material === 'sap' ? 26 : 16, speed: 3, life: 0.55, size: 0.17, up: 1.6, gravity: 5, drag: 2.2 }, p.def.material === 'silk' ? 1 : 1.8);
    if (!this.chips) return;
    const colors = CHIP_COLORS[p.def.material];
    for (let i = 0; i < CHIPS.perBreak; i++) {
      const slot = this.nextChip++ % CHIPS.max;
      const c = this.chipState[slot];
      const a = (i / CHIPS.perBreak) * Math.PI * 2 + Math.random();
      const s = 1.4 + Math.random() * 2.2;
      c.life = CHIPS.life * (0.75 + Math.random() * 0.25);
      c.x = p.x; c.y = p.y; c.h = 0.3 + Math.random() * 0.5;
      c.vx = Math.cos(a) * s; c.vy = Math.sin(a) * s; c.vh = 2 + Math.random() * 2.4;
      c.spin = Math.random() * 6; c.size = 0.7 + Math.random() * 0.9;
      this.chips.setColorAt(slot, this.color.set(colors[i % colors.length]));
    }
    this.chips.count = CHIPS.max;
    this.chips.instanceColor!.needsUpdate = true;
  }

  update(dt: number): void {
    if (!this.moving) return;
    this.moving = this.updateChips(dt);
    const props = this.world.props;
    for (let i = 0; i < props.length; i++) {
      if (this.wobble[i] > 0) this.wobble[i] = Math.max(0, this.wobble[i] - dt);
      const c = this.collapse[i];
      if (c >= 0 && c < COLLAPSE) this.collapse[i] = Math.min(COLLAPSE, c + dt);
      if (this.wobble[i] > 0 || props[i].fuse >= 0 || (c >= 0 && this.collapse[i] < COLLAPSE)) this.moving = true;
    }
    for (const k of this.kinds) {
      for (let i = 0; i < k.props.length; i++) this.write(k, i);
      k.mesh.instanceMatrix.needsUpdate = true;
      k.mesh.instanceColor!.needsUpdate = true;
    }
  }

  private write(k: KindMesh, i: number): void {
    const p = k.props[i];
    const d = this.dummy;
    const w = this.wobble[p.index] / WOBBLE;
    const sway = w > 0 ? Math.sin(w * 16) * 0.2 * w : 0;
    let height = 1;
    let width = 1;
    let shade = 1 + 0.9 * w * w;
    let swing = 0;
    if (p.fuse >= 0 && p.def.material === 'bronze') {
      // Metal does not swell: it rocks harder and harder, brightening, until it rings.
      const f = 1 - p.fuse / p.def.blast!.fuse;
      swing = Math.sin(f * 14) * 0.24 * f;
      shade = 1 + 0.9 * f;
    } else if (p.fuse >= 0) {
      // Swelling, not blinking: it grows and brightens steadily until it gives.
      const f = 1 - p.fuse / p.def.blast!.fuse;
      width = 1 + 0.32 * f * f;
      height = 1 + 0.22 * f * f;
      shade = 1 + 1.3 * f;
    } else if (p.broken) {
      const f = Math.min(1, Math.max(0, this.collapse[p.index]) / COLLAPSE);
      height = 1 + (HUSK.height - 1) * f;
      width = 1 + (HUSK.width - 1) * f;
      shade = 1 + (HUSK.shade - 1) * f;
    }
    d.position.set(p.x, 0, p.y);
    d.rotation.set(sway + swing, p.angle, sway * 0.6);
    d.scale.set(width, height, width);
    d.updateMatrix();
    k.mesh.setMatrixAt(i, d.matrix);
    k.mesh.setColorAt(i, this.color.setScalar(shade));
  }

  /** Returns true while a chip is in the air. */
  private updateChips(dt: number): boolean {
    const mesh = this.chips;
    if (!mesh || mesh.count === 0) return false;
    const d = this.dummy;
    let alive = false;
    for (let i = 0; i < CHIPS.max; i++) {
      const c = this.chipState[i];
      if (c.life > 0) {
        c.life -= dt;
        c.vh -= CHIPS.gravity * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.h = Math.max(0.05, c.h + c.vh * dt);
        if (c.h <= 0.05) { c.vx *= 0.8; c.vy *= 0.8; }
        alive = true;
      }
      d.position.set(c.x, c.h, c.y);
      d.rotation.set(c.spin + c.life * 9, c.spin * 2, c.life * 7);
      d.scale.setScalar(c.life > 0 ? c.size * Math.min(1, c.life * 4) : 0);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (!alive) mesh.count = 0;
    return alive;
  }

  dispose(): void {
    disposeTree(this.group);
  }
}
