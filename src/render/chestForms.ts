import * as THREE from 'three';
import { CHESTS, TIE, type ChestForm, type ChestLook } from '../data/chests';
import { chestPose, forestChest, OPEN, OPENING, type ChestPose } from './chest';
import { buildProp, magicMat, metalMat, paintedMat, piece, smooth, tone, warp } from './interactables';
import { mesh, rig, track, type ModelRig } from './models';
import { blob, block, Hand, join, limb, noise3, put, sculpted, surface, turned, type Paint, type Pieces, type SurfacePaint, type Vec3 } from './sculpt';

/**
 * The other worlds' chests (docs/loot-overhaul/EXPANSAO.md): each is another object that opens another way, all on the
 * one clock of `chestPose`. `buildChest` makes one, `moveChest` puts it where the clock says.
 */
const look = (form: ChestForm): ChestLook => Object.values(CHESTS).find((l) => l.form === form)!;
const LAG = chestPose(0);

/** What was kept: old coin on something dark, lit by itself. `w` × `d` is the room it has. */
function hoard(w: number, d: number, y: number, seed: number): THREE.BufferGeometry[] {
  const hand = new Hand(seed);
  return [
    piece(warp(blob([w * 0.48, 0.11, d * 0.46], { detail: 2, lump: 0.3, grain: 2.6, seed }), (p) => { p.y = Math.max(p.y, -0.04); }), (p, _n, out) => out.set(0x3a1e06).lerp(tone(0xa06a18), smooth(p.y * 9)), 0.7, 20).translate(0, y, 0),
    ...Array.from({ length: 11 }, (_, i) => piece(put(turned([[0.066, 0], [0.066, 0.02], [0, 0.024]], 7), [(-0.4 + (i % 6) * 0.16) * w + hand.off(0.03), y + 0.09 + hand.off(0.02), (i < 6 ? 0.18 : -0.14) * d + hand.off(0.03)], [hand.off(0.7), 0, hand.off(0.7)]),
      (_p, n, out) => out.set(0xffb040).multiplyScalar(n.y > 0.5 ? 1 : 0.5), 0.7, 30)),
  ];
}
const box = (w: number, h: number, d: number, at: Vec3, how: SurfacePaint | number, seed = 1, glow = 0): THREE.BufferGeometry =>
  piece(block(w, h, d, { chamfer: Math.min(w, h, d) * 0.18, wear: Math.min(w, h, d) * 0.08, seed }), typeof how === 'number' ? how : surface({ ...how, seed }), glow).translate(...at);
const gem = (r: number, long: number): THREE.BufferGeometry => piece(turned([[0, -long], [r, -long * 0.2], [r * 0.9, long * 0.3], [0, long]], 6), (p, n, out) => out.setScalar(0.35 + 0.35 * smooth(0.5 + p.y * 5) + 0.3 * Math.max(0, n.z)), 1, 10);

// ---------------------------------------------------------------- the Catacombs: an ossuary, shut by a slab

const TOMB: SurfacePaint = { base: 0xc2bfb2, mottle: 0x7d8086, mottleSize: 5, moss: 0x5d9088, mossCover: 0.34, foot: 0x23222e, footHeight: 0.16, edge: 0.45 };
const BRONZE: SurfacePaint = { base: 0xa9884c, mottle: 0x4c8076, mottleSize: 7, edge: 0.6 };
const BONE: SurfacePaint = { base: 0xe2d6b8, mottle: 0x9a8762, mottleSize: 8 };
const RIM = 0.62;

function ossuaryPieces(): Pieces {
  const candle = (x: number, z: number, h: number) => [
    piece(turned([[0.075, 0], [0.05, 0.02], [0.042, h * 0.7], [0.05, h], [0.03, h - 0.012], [0, h - 0.02]], 7, { wobble: 0.16, seed: h * 40 }), (p, _n, out) => out.set(0xe8dcc0).multiplyScalar(0.65 + 0.35 * smooth(p.y / h)), (p) => 0.35 * smooth((p.y / h - 0.5) * 2)).translate(x, 0.1, z),
    piece(turned([[0, 0], [0.022, 0.03], [0.014, 0.07], [0, 0.11]], 5), (p, _n, out) => out.set(0xffb45a).lerp(tone(0xfff0c8), smooth(p.y * 12)), 1, 70).translate(x, 0.1 + h, z),
  ];
  const skull = warp(blob([0.115, 0.125, 0.07], { detail: 2, lump: 0.04, seed: 4 }), (p) => { if (p.y < -0.03) p.x *= 1 + (p.y + 0.03) * 4; });
  const bone = (tilt: number) => piece(put(limb([[-0.24, 0, 0], [-0.2, 0, 0], [0.2, 0, 0], [0.24, 0, 0]], [0.042, 0.024, 0.024, 0.042], { sides: 5, rings: 5 }), [0, 0.26, 0.375], [0, 0, tilt]), surface(BONE));
  const wall = [
    box(1.34, 0.11, 0.92, [0, 0, 0], { ...TOMB, moss: 0x4d7a74 }, 2),
    box(1.16, RIM - 0.1, 0.11, [0, 0.1, 0.315], TOMB, 3), box(1.16, RIM - 0.1, 0.11, [0, 0.1, -0.315], TOMB, 4),
    box(0.11, RIM - 0.1, 0.6, [-0.525, 0.1, 0], TOMB, 5), box(0.11, RIM - 0.1, 0.6, [0.525, 0.1, 0], TOMB, 6),
    piece(new THREE.BoxGeometry(1.0, 0.03, 0.56).translate(0, 0.14, 0), 0x0c0b12),
    ...hoard(0.95, 0.52, 0.32, 5),
    // Its face: a skull over crossed bones, between two blind arches.
    bone(0.5), bone(-0.5),
    piece(skull, surface(BONE), 0, 60).translate(0, 0.4, 0.37),
    ...[-0.042, 0.042].map((x) => piece(blob([0.028, 0.032, 0.02], { detail: 0, lump: 0 }).translate(x, 0.395, 0.432), 0x120e14)),
    piece(turned([[0, -0.018], [0.014, -0.012], [0, 0.02]], 3).rotateX(Math.PI / 2).translate(0, 0.35, 0.436), 0x120e14),
    ...[-0.37, 0.37].flatMap((x) => [
      piece(new THREE.BoxGeometry(0.15, 0.22, 0.02).translate(x, 0.29, 0.366), 0x2b2a36), piece(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 9).rotateX(Math.PI / 2).translate(x, 0.4, 0.366), 0x2b2a36),
      ...[-1, 1].map((s) => box(0.045, 0.38, 0.05, [x + s * 0.105, 0.13, 0.37], TOMB, 9)),
    ]),
    ...candle(-0.57, 0.4, 0.17), ...candle(-0.44, 0.42, 0.1), ...candle(0.6, 0.38, 0.13),
  ];
  // The slab, its foot at the origin: two courses and a ridge.
  const slab = [
    box(1.3, 0.1, 0.86, [0, 0, 0], TOMB, 12), box(1.06, 0.08, 0.6, [0, 0.09, 0], TOMB, 13), box(0.86, 0.055, 0.2, [0, 0.16, 0], TOMB, 14),
    ...[-0.36, 0.36].map((x, i) => piece(put(new THREE.TorusGeometry(0.09, 0.02, 4, 10), [x, 0.18, 0.17], [-Math.PI / 2, 0, 0]), surface({ ...BRONZE, seed: i + 2 }), 0, 60)),
  ];
  // The band, hinged at its foot on the front: up the face and over the slab's edge.
  const band = [box(0.17, 0.52, 0.03, [0, 0, 0.02], BRONZE, 20), box(0.17, 0.03, 0.3, [0, 0.51, -0.11], BRONZE, 21), ...[0.06, 0.44].map((y) => piece(put(turned([[0.026, 0], [0.018, 0.016], [0, 0.02]], 6), [0, y, 0.035], [Math.PI / 2, 0, 0]), 0xd8bc7c))];
  const seal = piece(put(turned([[0.1, 0], [0.105, 0.02], [0.075, 0.035], [0.06, 0.026], [0, 0.03]], 9, { wobble: 0.16, seed: 5 }), [0, 0, 0], [Math.PI / 2, 0, 0]), (p, _n, out) => out.setScalar(Math.hypot(p.x, p.y) < 0.065 ? 0.8 : 0.4), 1, 30);
  return { base: join(wall), slab: join(slab), band: join(band), seal };
}
function ossuary(r: ModelRig, glow: THREE.MeshStandardMaterial): void {
  const g = sculpted('chest.ossuary', ossuaryPieces), stone = paintedMat();
  track(r, stone);
  Object.assign(r.parts, { slab: mesh(g.slab, stone, 0, RIM, 0), band: mesh(g.band, stone, 0, 0.24, 0.43), lock: mesh(g.seal, glow, 0, 0.6, 0.48) });
  r.body.add(mesh(g.base, stone));
}
/** Slides off until its middle has passed the edge, then tips over it, and knocks once against the floor. */
function moveSlab(o: THREE.Object3D, open: number, breath: number): void {
  const EDGE = 0.58, TIP = -0.87, k = Math.min(1, open), off = Math.min(1, k / 0.62), over = Math.max(0, open - 1);
  const q = smooth((k - 0.62) / 0.38) - over * 1.2, s = 0.08 + 0.03 * q;
  if (k <= 0.62) o.position.set(Math.max(0, off) * (EDGE + 0.08) + breath * 0.012, RIM, 0);
  else o.position.set(EDGE + Math.cos(TIP * q) * s, RIM + Math.sin(TIP * q) * s, 0);
  o.rotation.z = k <= 0.62 ? 0 : TIP * q;
}

// ---------------------------------------------------------------- the Citadel: a strongbox with a gabled roof

const STEEL: SurfacePaint = { base: 0x9c94a0, mottle: 0x5c5462, mottleSize: 8, edge: 0.8 };
const GILT: SurfacePaint = { base: 0xdaa850, mottle: 0x7c5426, mottleSize: 8, edge: 0.6 };
const ENAMEL: SurfacePaint = { base: 0x8c1f2e, mottle: 0x4a0f1a, mottleSize: 4, edge: 0.5 };
const [HALF, EAVE, DEEP] = [0.57, 0.62, 0.36];

function strongboxPieces(): Pieces {
  const claw = (x: number, z: number) => [
    piece(limb([[x * 0.88, 0.22, z * 0.88], [x * 1.06, 0.13, z * 1.08], [x * 1.0, 0.045, z * 1.02]], [0.07, 0.06, 0.05], { sides: 6, rings: 4 }), surface(GILT)),
    piece(blob([0.062, 0.05, 0.062], { detail: 1, lump: 0.05 }).translate(x * 1.0, 0.045, z * 1.02), surface(GILT), 0, 60),
  ];
  const side = (s: number) => [
    box(0.07, EAVE - 0.16, DEEP * 2, [s * (HALF - 0.035), 0.16, 0], STEEL, 4 + s), box(0.03, 0.27, DEEP * 1.4, [s * (HALF + 0.005), 0.24, 0], ENAMEL, 7),
    ...[-1, 1].map((z) => box(0.1, EAVE - 0.14, 0.1, [s * (HALF - 0.02), 0.15, z * (DEEP - 0.02)], GILT, 11 + z)),
  ];
  const base = [
    ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].flatMap(([x, z]) => claw(x * HALF * 0.95, z * DEEP * 0.95)),
    box(HALF * 2 + 0.06, 0.06, DEEP * 2 + 0.06, [0, 0.13, 0], GILT, 2), box(HALF * 2, EAVE - 0.16, 0.07, [0, 0.16, -DEEP + 0.035], STEEL, 3),
    ...side(1), ...side(-1),
    piece(new THREE.BoxGeometry(HALF * 1.8, 0.03, DEEP * 1.8).translate(0, 0.2, 0), 0x14080c),
    ...hoard(0.95, 0.55, 0.36, 8),
  ];
  // The right leaf, its hinge at the origin (the eave), reaching to the middle at -x: half the roof and half the front.
  const slope = Math.atan2(0.2, HALF), run = Math.hypot(0.2, HALF);
  const roof = (g: THREE.BufferGeometry) => g.rotateZ(-slope);
  const leaf = [
    roof(box(run, 0.055, DEEP * 2 + 0.05, [-run / 2, 0, 0], STEEL, 21)), roof(box(run * 0.62, 0.03, DEEP * 1.35, [-run * 0.5, 0.045, 0], ENAMEL, 22)),
    roof(box(0.06, 0.085, DEEP * 2 + 0.09, [-run + 0.03, 0, 0], GILT, 23)), roof(box(0.07, 0.07, DEEP * 2 + 0.09, [-0.03, -0.01, 0], GILT, 24)),
    // The lining, seen when it stands open.
    roof(piece(new THREE.BoxGeometry(run * 0.86, 0.012, DEEP * 1.7).translate(-run / 2, -0.006, 0), 0xb02c40, 0.1)),
    // Half a crown along the ridge.
    ...[[-0.3, 0.17], [0, 0.23], [0.3, 0.17]].map(([z, h]) => piece(turned([[0.045, 0], [0.03, h * 0.5], [0.045, h * 0.62], [0, h]], 6), surface(GILT), 0, 20).translate(-HALF + 0.05, 0.2, z)),
    box(HALF - 0.02, 0.42, 0.055, [-HALF / 2, -0.44, DEEP + 0.005], STEEL, 25), box(HALF - 0.16, 0.26, 0.03, [-HALF / 2 - 0.01, -0.36, DEEP + 0.035], ENAMEL, 26),
    piece(new THREE.BoxGeometry(HALF - 0.08, 0.36, 0.01).translate(-HALF / 2, -0.23, DEEP - 0.028), 0xb02c40, 0.1),
    ...[-0.46, -0.05].map((y) => box(HALF - 0.01, 0.045, 0.07, [-HALF / 2, y, DEEP + 0.012], GILT, 27)),
    // The gable that closes the front, a triangle of steel.
    piece(warp(new THREE.BoxGeometry(HALF, 0.2, 0.05, 3, 1, 1).translate(-HALF / 2, 0.1, DEEP - 0.01), (p) => { if (p.y > 0.1) p.y = 0.2 * (-p.x / HALF); }), surface(STEEL), 0, 20),
  ];
  const mirrored = (g: THREE.BufferGeometry) => {
    const m = g.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
    // The mirror turned every triangle inside out.
    const at = m.index ? null : m;
    if (m.index) { const a = m.index.array; for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]; }
    if (at) for (const n of Object.keys(m.attributes)) {
      const v = m.getAttribute(n), k = v.itemSize, a = v.array;
      for (let i = 0; i < v.count; i += 3) for (let j = 0; j < k; j++) [a[i * k + j], a[(i + 1) * k + j]] = [a[(i + 1) * k + j], a[i * k + j]];
    }
    return m;
  };
  const right = join(leaf);
  const bolt = join([piece(turned([[0.026, -0.13], [0.026, 0.1], [0.036, 0.1], [0.036, 0.13], [0, 0.135]], 6).rotateZ(Math.PI / 2), surface({ ...GILT, base: 0xf0c878 }), 0, 30), piece(blob([0.03, 0.055, 0.03], { detail: 0, lump: 0 }).translate(-0.12, 0, 0.02), surface(GILT))]);
  return { base: join(base), right, left: mirrored(right), bolt, gem: gem(0.062, 0.085) };
}
const BOLTS: ReadonlyArray<readonly [number, number]> = [[-0.41, 1], [-0.32, -1], [-0.17, 1], [-0.08, -1]];
function strongbox(r: ModelRig, glow: THREE.MeshStandardMaterial): void {
  const g = sculpted('chest.strongbox', strongboxPieces), iron = metalMat(0.3);
  track(r, iron);
  const [leafR, leafL] = [mesh(g.right, iron, HALF, EAVE, 0), mesh(g.left, iron, -HALF, EAVE, 0)];
  Object.assign(r.parts, { leafR, leafL, lock: mesh(g.gem, glow, 0, 0.38, DEEP + 0.075) });
  BOLTS.forEach(([y, s], i) => {
    const b = mesh(g.bolt, iron, 0, y, DEEP + 0.055);
    b.castShadow = false;
    b.rotation.y = s > 0 ? Math.PI : 0;
    b.userData.home = -s * HALF;
    b.position.x = b.userData.home as number;
    (s > 0 ? leafR : leafL).add(b);
    r.parts[`bolt${i}`] = b;
  });
  r.body.add(mesh(g.base, iron));
}

// ---------------------------------------------------------------- the Ruins: a cube held shut by two rings

const PALE: SurfacePaint = { base: 0xb4b6c8, mottle: 0x6c7090, mottleSize: 5, edge: 0.5 };
const [CUBE, MIDDLE] = [0.27, 0.58];
const RUNES: ReadonlyArray<ReadonlyArray<readonly [number, number, number, number]>> = [
  [[0, 0, 0.02, 0.15], [0.035, 0.045, 0.07, 0.02], [-0.03, -0.03, 0.06, 0.02]], [[-0.035, 0, 0.02, 0.13], [0.035, 0, 0.02, 0.13], [0, 0.0, 0.07, 0.02]],
];

function dialPieces(): Pieces {
  const base = [
    piece(turned([[0.66, 0], [0.68, 0.05], [0.6, 0.1], [0.56, 0.17], [0.42, 0.18], [0.38, 0.13], [0, 0.12]], 8, { wobble: 0.03, seed: 3 }), surface({ ...PALE, foot: 0x34364a, footHeight: 0.1 }), 0, 24),
    piece(new THREE.TorusGeometry(0.49, 0.022, 3, 16).rotateX(Math.PI / 2).translate(0, 0.185, 0), surface(GILT), 0, 50),
    ...Array.from({ length: 8 }, (_, i) => piece(new THREE.BoxGeometry(0.1, 0.012, 0.03).translate(0, 0.115, 0.605).rotateY((i / 8) * Math.PI * 2 + Math.PI / 8), 0xffe0a0, 0.55)),
    ...hoard(0.6, 0.6, 0.17, 11),
  ];
  // One corner of the cube, its own corner of the middle at the origin; the other three are it, turned.
  const c = CUBE, mid = c / 2;
  const inner: Paint = (p, _n, out) => out.set(0xffcf78).lerp(tone(0x8a4c14), 0.6 * noise3(p.x * 14, p.y * 14, p.z * 14, 4));
  const corner = [
    box(c - 0.012, c * 2, c - 0.012, [mid + 0.004, -c, mid + 0.004], PALE, 31),
    // The faces that were hidden: brass circuits, lit.
    ...[0, 1].map((i) => piece(new THREE.BoxGeometry(c * 0.8, c * 1.7, 0.012).translate(mid, 0, 0.006), inner, 0.55).rotateY(i ? -Math.PI / 2 : 0).translate(i * 0.012, 0, 0)),
    ...[-1, 1].map((s) => box(c + 0.02, 0.05, c + 0.02, [mid + 0.008, s * (c - 0.02) - 0.025, mid + 0.008], GILT, 33 + s)),
    box(c * 0.78, 0.03, c * 0.78, [mid - 0.004, c + 0.0, mid - 0.004], PALE, 36),
    ...[0, 1].flatMap((f) => RUNES[f].map(([x, y, w, h]) => {
      const g = piece(new THREE.BoxGeometry(w, h, 0.012), 0xffe0a0, 0.85).translate(mid + 0.01 + x, y, c + 0.008);
      return f ? g.rotateY(Math.PI / 2).translate(0, 0, c + 0.02) : g;
    })),
  ];
  const ring = (radius: number, n: number) => [
    piece(new THREE.TorusGeometry(radius, 0.024, 4, 26).rotateX(Math.PI / 2).scale(1, 1.9, 1), surface(GILT), 0, 50),
    ...Array.from({ length: n }, (_, i) => put(piece(block(0.09, 0.12, 0.07, { chamfer: 0.016, seed: i + 1 }).translate(0, -0.06, 0), i % 2 ? 0xffe0a0 : surface(PALE), i % 2 ? 0.7 : 0), [Math.sin((i / n) * Math.PI * 2) * radius, 0, Math.cos((i / n) * Math.PI * 2) * radius], [0, (i / n) * Math.PI * 2, 0])),
  ];
  return { base: join(base), corner: join(corner), ringA: join(ring(0.6, 6)), ringB: join(ring(0.72, 8)), gem: gem(0.07, 0.1) };
}
const CORNERS = ['c0', 'c1', 'c2', 'c3'] as const;
function dial(r: ModelRig, glow: THREE.MeshStandardMaterial): void {
  const g = sculpted('chest.dial', dialPieces), stone = paintedMat();
  track(r, stone);
  for (const [i, k] of CORNERS.entries()) {
    const m = mesh(g.corner, stone, 0, MIDDLE, 0);
    m.rotation.order = 'YXZ';
    m.rotation.y = (i * Math.PI) / 2;
    r.parts[k] = m;
  }
  Object.assign(r.parts, { ringA: mesh(g.ringA, stone, 0, MIDDLE, 0), ringB: mesh(g.ringB, stone, 0, MIDDLE, 0), lock: mesh(g.gem, glow, 0, MIDDLE, CUBE + 0.03) });
  r.body.add(mesh(g.base, stone));
}
function moveDial(parts: ModelRig['parts'], c: ChestPose, open: number, breath: number, time: number): void {
  const flat = smooth((c.t - 0.02) / 0.34), float = Math.sin(time * 1.4) * 0.02;
  for (const [i, k] of CORNERS.entries()) {
    const a = (i * Math.PI) / 2 + Math.PI / 4, away = Math.max(0, open) * 0.24 + breath * 0.012;
    parts[k].position.set(Math.sin(a) * away, MIDDLE + float + Math.max(0, open) * (0.05 + 0.03 * Math.sin(time * 1.7 + i * 2)), Math.cos(a) * away);
    parts[k].rotation.set(Math.max(0, open) * 0.16, (i * Math.PI) / 2, Math.max(0, open) * -0.16);
  }
  // Tilted across each other while it is shut; they turn faster, fall level and stop holding it.
  parts.ringA.rotation.set(0.46 * (1 - flat), time * 0.5 + flat * 3.2, 0);
  parts.ringB.rotation.set(-0.34 * (1 - flat), -time * 0.4 - flat * 2.6, 0.3 * (1 - flat));
  parts.ringA.position.y = MIDDLE + float - flat * 0.2;
  parts.ringB.position.y = MIDDLE + float - flat * 0.3;
}

// ---------------------------------------------------------------- the Void: a box folded through another

const GLASS: SurfacePaint = { base: 0x4a4078, mottle: 0x1e1838, mottleSize: 5, edge: 0.9 };
const [SIDE, FLOOR] = [0.34, 0.12];

function foldedPieces(): Pieces {
  const star: Paint = (p, _n, out) => out.set(noise3(p.x * 34, p.y * 34, p.z * 34, 7) > 0.8 ? 0xe8dcff : 0x140c2c);
  const base = [
    piece(turned([[0.5, 0.0], [0.56, 0.03], [0.5, 0.07], [0.42, 0.085], [0, 0.085]], 4).rotateY(Math.PI / 4).scale(1.02, 1, 1.02), surface({ ...GLASS, foot: 0x0c0818, footHeight: 0.05 }), 0, 20),
    piece(new THREE.BoxGeometry(SIDE * 1.8, 0.012, SIDE * 1.8).translate(0, 0.095, 0), star, 0.8),
    // It did not all fall: some of it hangs where it was.
    ...Array.from({ length: 9 }, (_, i) => piece(put(turned([[0.062, 0], [0.062, 0.018], [0, 0.022]], 7), [Math.sin(i * 2.4) * 0.22 * Math.sqrt(i / 9 + 0.1), 0.15 + (i % 4) * 0.06, Math.cos(i * 2.4) * 0.22 * Math.sqrt(i / 9 + 0.1)], [i * 0.9, i, i * 0.5]), 0xffb040, 0.6, 30)),
  ];
  const seam = 0x9a6cff, H = SIDE * 2;
  // One side and its quarter of the top, folded in at a right angle; the hinge, at its foot, is the origin.
  const flap = new THREE.BufferGeometry();
  const [t, y0, y1] = [0.022, H, H + 0.03];
  flap.setAttribute('position', new THREE.Float32BufferAttribute([-SIDE, y0, t, SIDE, y0, t, 0, y0, -SIDE + 0.004, -SIDE, y1, t, SIDE, y1, t, 0, y1, -SIDE + 0.004], 3));
  flap.setIndex([0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 2, 0, 3, 2, 3, 5]);
  const panel = [
    box(SIDE * 2 - 0.01, H, 0.04, [0, 0, 0], GLASS, 41), piece(flap, surface({ ...GLASS, seed: 42 }), 0, 10),
    piece(new THREE.BoxGeometry(SIDE * 1.75, H * 0.88, 0.008).translate(0, H / 2, -0.024), star, 0.75),
    ...[-1, 1].map((s) => piece(new THREE.BoxGeometry(0.018, H * 0.98, 0.05).translate(s * (SIDE - 0.012), H / 2, 0.002), seam, 0.8)),
    piece(new THREE.BoxGeometry(SIDE * 2, 0.018, 0.05).translate(0, H + 0.006, 0.006), seam, 0.8),
    ...[-1, 1].map((s) => piece(limb([[s * SIDE, y1, t], [0, y1 + 0.002, -SIDE + 0.01]], [0.011, 0.011], { sides: 3, rings: 2 }), seam, 0.8)),
  ];
  // The other box: only its edges, longer than the room it is in.
  const E = 0.335, edges: THREE.BufferGeometry[] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const bar = () => piece(new THREE.BoxGeometry(0.042, E * 2 + 0.042, 0.042), (_p, n, out) => out.set(0x8f78d8).multiplyScalar(0.7 + 0.4 * n.y), 0.45);
    edges.push(bar().translate(a * E, 0, b * E), bar().rotateZ(Math.PI / 2).translate(0, a * E, b * E), bar().rotateX(Math.PI / 2).translate(a * E, b * E, 0));
  }
  return { base: join(base), panel: join(panel), frame: join(edges), gem: gem(0.075, 0.12) };
}
const SIDES = ['s0', 's1', 's2', 's3'] as const;
function folded(r: ModelRig, glow: THREE.MeshStandardMaterial): void {
  const g = sculpted('chest.folded', foldedPieces), glass = paintedMat();
  glass.roughness = 0.4;
  track(r, glass);
  for (const [i, k] of SIDES.entries()) {
    const a = (i * Math.PI) / 2, m = mesh(g.panel, glass, Math.sin(a) * SIDE, FLOOR, Math.cos(a) * SIDE);
    m.rotation.order = 'YXZ';
    m.rotation.y = a;
    r.parts[k] = m;
  }
  const frame = mesh(g.frame, glass, 0, FLOOR + SIDE, 0);
  frame.rotation.y = Math.PI / 4;
  Object.assign(r.parts, { frame, lock: mesh(g.gem, glow, 0, FLOOR + SIDE * 2 + 0.1, 0) });
  r.body.add(mesh(g.base, glass));
}
function moveFolded(parts: ModelRig['parts'], c: ChestPose, open: number, breath: number, time: number): void {
  // One side after the other, not all at once: it is being unfolded.
  for (const [i, k] of SIDES.entries()) parts[k].rotation.x = Math.max(-0.02, chestPose(c.t - i * 0.045, LAG).lid / OPEN) * 1.45 + breath * 0.03;
  const k = smooth((c.t - OPENING.swing) / 0.5);
  parts.frame.position.y = FLOOR + SIDE + k * (0.42 + Math.sin(time * 1.2) * 0.03);
  parts.frame.scale.setScalar(1 + k * 0.22 + breath * 0.03);
  parts.frame.rotation.set(k * 0.62, Math.PI / 4 + Math.sin(time * 0.6) * 0.09 * (1 - k) + k * time * 0.35, k * 0.6);
  parts.lock.position.y = FLOOR + SIDE * 2 + 0.12 + Math.sin(time * 2) * 0.02 * (1 - Math.min(1, open));
}

// ---------------------------------------------------------------- the thread that ties a hidden one shut

/** Half-width, height and half-depth the thread goes round. */
const GIRTH: Record<ChestForm, Vec3> = { log: [0.66, 1.0, 0.62], ossuary: [0.6, 0.86, 0.5], strongbox: [0.6, 0.98, 0.45], dial: [0.74, 0.92, 0.74], folded: [0.5, 0.86, 0.42], coffer: [0.52, 0.86, 0.42] };
/** Where the thread meets the floor on either side of the middle: it falls about this line. */
const footOf = (form: ChestForm): number => GIRTH[form][0] * 0.42 + 0.16;
function threadPieces(form: ChestForm): () => Pieces {
  const [w, h, d] = GIRTH[form], x = w * 0.42, foot = footOf(form);
  const cord: Paint = (p, _n, out) => out.set(TIE).multiplyScalar(0.5 + 0.4 * Math.sin((p.y + p.z) * 60));
  // Two loops over the chest and what crosses between them, in the space of the right foot.
  const side = (s: number) => (): THREE.BufferGeometry => {
    const at = (path: Vec3[], r: number) => piece(limb(path, path.map(() => r), { sides: 4, rings: path.length * 2 }), cord, 0.55, 50).translate(-s * foot, 0, 0);
    return join([
      ...[0, 0.075].map((o) => at([[s * (x + o + 0.08), 0.01, d + 0.06], [s * (x + o), h * 0.5, d + 0.03], [s * (x + o - 0.03), h * 0.92, d * 0.72], [s * (x - o), h + 0.03, 0], [s * (x + o - 0.03), h * 0.92, -d * 0.72], [s * (x + o), h * 0.5, -d - 0.03], [s * (x + o + 0.08), 0.01, -d - 0.06]], 0.021)),
      at([[s * x, h * 0.3, d + 0.04], [s * 0.05, h * 0.5, d + 0.07]], 0.019), at([[s * x, h * 0.74, d + 0.0], [s * 0.05, h * 0.55, d + 0.07]], 0.019),
      at([[s * x, h * 0.98, d * 0.4], [s * 0.05, h * 0.6, d + 0.06]], 0.017),
    ]);
  };
  return () => ({
    right: side(1)(),
    left: side(-1)(),
    // The needle that was used, left through the loops.
    needle: piece(limb([[-0.5, 0, 0], [0.06, 0, 0], [0.38, 0, 0], [0.48, 0, 0]], [0.004, 0.021, 0.027, 0.023], { sides: 5, rings: 5 }), surface(BONE), 0.12, 40),
    knot: piece(new THREE.TorusKnotGeometry(0.07, 0.022, 30, 4, 2, 3), (_p, n, out) => out.setScalar(0.45 + 0.4 * n.z), 1, 70),
  });
}
function tie(form: ChestForm, r: ModelRig): void {
  const g = sculpted(`chest.tie.${form}`, threadPieces(form)), [, h, d] = GIRTH[form], x = footOf(form), cord = paintedMat(), glow = magicMat(TIE, 1.7);
  track(r, cord, glow);
  const [threadL, threadR, needle, knot] = [mesh(g.left, cord, -x, 0, 0), mesh(g.right, cord, x, 0, 0), mesh(g.needle, cord), mesh(g.knot, glow, 0, h * 0.54, d + 0.1)];
  threadL.castShadow = threadR.castShadow = knot.castShadow = false;
  Object.assign(r.parts, { threadL, threadR, needle, knot });
  r.body.add(threadL, threadR, needle, knot);
}

// ---------------------------------------------------------------- one door to all of them

/** Nothing a hero wants should be smaller than the hero's stride. */
const SCALE = { ossuary: 1.05, strongbox: 1.05, dial: 1.12, folded: 1.16 } as const;
const BUILD = { ossuary, strongbox, dial, folded } as const;

/** A chest of `form`; `tied`: the hidden one, wound in thread. */
export function buildChest(form: ChestForm, tied: boolean): ModelRig {
  let r: ModelRig;
  if (form === 'log') r = forestChest();
  else if (form === 'coffer') r = buildProp('chest', look(form).lock);
  else {
    r = rig(1.1);
    const glow = magicMat(look(form).lock, 1.6);
    track(r, glow);
    r.glow.push(glow);
    BUILD[form](r, glow);
    r.parts.lock.castShadow = false;
    for (const o of Object.values(r.parts)) if (!o.parent) r.body.add(o);
    r.body.rotation.y = look(form).yaw;
    r.body.scale.setScalar(SCALE[form]);
  }
  if (tied) tie(form, r);
  return r;
}

/** Puts every part where `c` says; `breath` (0–1) stirs it when the hero is near, `time` keeps what hovers moving. */
export function moveChest(form: ChestForm, r: ModelRig, c: ChestPose, breath: number, time: number): void {
  const { parts } = r, open = c.lid / OPEN;
  if (parts.lock) { parts.lock.scale.setScalar(c.lock * (1 + breath * 0.07) || 1e-3); parts.lock.visible = c.lock > 0; }
  if (parts.knot) {
    const cut = smooth((c.t - OPENING.lock * 0.5) / 0.42), fall = cut * cut * (Math.PI / 2 - 0.06);
    parts.knot.visible = c.t < OPENING.lock * 0.5;
    parts.threadL.rotation.z = fall;
    parts.threadR.rotation.z = -fall;
    const [, h, d] = GIRTH[form], x = footOf(form), drop = cut * cut;
    // Slack once it is cut: it lies flat.
    parts.threadL.scale.x = parts.threadR.scale.x = 1 - 0.7 * cut;
    parts.threadL.position.x = -x - cut * 0.16;
    parts.threadR.position.x = x + cut * 0.16;
    parts.needle.position.set(-0.1 - cut * 0.3, h * 0.72 * (1 - drop) + 0.03, d + 0.1 + cut * 0.16);
    parts.needle.rotation.z = 0.72 * (1 - drop);
  }
  switch (form) {
    case 'log':
      parts.clasps.rotation.x = c.free * 1.25 - Math.sin(c.free * Math.PI) * 0.12;
      parts.lid.rotation.x = -(c.lid + breath * 0.045);
      break;
    case 'coffer': parts.lid.rotation.x = -(c.lid + breath * 0.045); break;
    case 'ossuary':
      parts.band.rotation.x = c.free * 1.62 - Math.sin(c.free * Math.PI) * 0.1;
      moveSlab(parts.slab, open, breath);
      break;
    case 'strongbox':
      parts.leafR.rotation.z = -(Math.max(0, open) * 1.95 + breath * 0.03);
      parts.leafL.rotation.z = Math.max(0, open) * 1.95 + breath * 0.03;
      BOLTS.forEach(([, s], i) => { const b = parts[`bolt${i}`]; b.position.x = (b.userData.home as number) + s * 0.17 * smooth((c.t - 0.02 - i * 0.045) / 0.08); });
      break;
    case 'dial': moveDial(parts, c, open, breath, time); break;
    case 'folded': moveFolded(parts, c, open, breath, time);
  }
}
