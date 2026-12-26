import * as THREE from 'three';
import { SECRETS, type SealForm } from '../data/secrets';
import * as crypt from './kits/catacombKit';
import * as citadel from './kits/citadelKit';
import { glowing, stone as moss, wood } from './kits/forestKit';
import * as ruins from './kits/ruinsKit';
import { kernel, obsidian } from './kits/voidKit';
import { block, Hand, join, paint, put, turned, type Vec3 } from './sculpt';

/**
 * The wall that hides a secret room (docs/world-interaction/SECRET_DISCOVERY_DESIGN.md §4–§5): three tiles of the
 * biome's own masonry with something off about them. A blow shakes it, light shows in the joints, and each world's wall
 * comes apart in its own way. One mesh in the world's own material; its pieces only move while it opens.
 *
 * Built along x, from −1.5 to 1.5, facing the room at +z; the way in lies toward −z. Of the low walls the camera sees the
 * top and the back, so what gives those away lies on top or a step into the room.
 */
type Geo = THREE.BufferGeometry;

interface Piece {
  geo: Geo[];
  pivot: Vec3;
  /** Seconds after the crack until it leaves, and how long it takes. */
  at: number;
  time: number;
  move: Vec3;
  /** Turn about x, y and z when it has gone. */
  turn: Vec3;
  size?: number;
  /** Drawn down by its weight instead of sliding. */
  falls?: boolean;
}

/** Height of the walls on the camera's side, which never hide a fight. */
export const SEAL_LOW = 0.44;
const HIGH = 1.5;
/** Seconds the pieces shake loose before the first one leaves. */
const CRACK = 0.16;
/** Seconds a wall trembles when a blow does not open it. */
const KNOCK = 0.22;
/** How far the joints open while it cracks, and how far it trembles. */
const GAPE = 0.045, TREMBLE = 0.022;

const flat = (g: Geo, color: number, strength: number) => paint(g, glowing(color, strength));
const box = (w: number, h: number, d: number) => block(w, h, d, { chamfer: 0 });
/** The light behind the joints: seen only once the pieces move apart, and gone with the first of them. Low walls show their back, so they have none. */
const behind = (h: number, color: number): Piece[] => (h < 1 ? [] : [{ geo: [flat(box(2.7, h * 0.86, 0.3), color, 0.8).translate(0, 0.04, -0.05)], pivot: [0, 0, -0.05], at: 0, time: 0.22, move: [0, -0.1, 0], turn: [0, 0, 0], size: 0.001 }]);

/** Dry stones gripped by dead roots: the only ones in the Forest without moss. They topple to both sides. */
function rootbound(low: boolean): Piece[] {
  const hand = new Hand(61), out: Piece[] = behind(low ? SEAL_LOW : HIGH, 0xbfe8c8);
  const courses = low ? [0.42] : [0.56, 0.5, 0.44];
  let y = -0.02;
  courses.forEach((h, i) => {
    const cuts = i % 2 ? [-1.5, -0.62, 0.2, 0.86, 1.5] : [-1.5, -0.86, 0.04, 0.72, 1.5];
    for (let k = 0; k < 4; k++) {
      const w = cuts[k + 1] - cuts[k], x = (cuts[k] + cuts[k + 1]) / 2, side = x < 0 ? -1 : 1;
      const g = moss(block(w - 0.015, h + hand.off(0.02), 1 + hand.off(0.06), { chamfer: 0.055, wear: 0.035, seed: 200 + i * 9 + k }), 200 + i * 9 + k, { moss: 0, tone: hand.range(0.94, 1.14), foot: i ? 0 : 0.2 });
      const lane = side * hand.range(1.52, 1.78);
      out.push({
        geo: [g.translate(x, y, 0)], pivot: [x, y + h / 2, 0], at: (courses.length - 1 - i) * 0.07 + hand.range(0, 0.06), time: hand.range(0.3, 0.4), falls: true,
        move: [lane - x, -y - h / 2 + hand.range(0.02, 0.12) + (i === 2 ? 0.2 : 0), -hand.range(0.1, 0.5) - i * 0.45], turn: [hand.off(0.9), hand.off(0.7), -side * hand.range(0.4, 1.3)], size: 0.62,
      });
    }
    y += h;
  });
  const top = low ? 0.44 : 1.5;
  const root = (x: number, lean: number, r: number, seed: number): Piece => ({
    geo: [wood([[x - lean * 0.5, -0.04, 0.72], [x - lean * 0.2, top * 0.42, 0.6], [x + lean * 0.35, top * 0.8, 0.58], [x + lean * 0.8, top + 0.07, 0.24], [x + lean * 1.1, top + 0.05, -0.3]], [r, r * 0.92, r * 0.8, r * 0.62, r * 0.25], seed, { pale: 0.85, moss: 0, sides: 6, rings: 9 })],
    pivot: [x - lean * 0.5, 0, 0.7], at: 0, time: 0.3, move: [Math.sign(x) * (1.66 - Math.abs(x)), -0.1, 0.1], turn: [0.5, 0, -Math.sign(x) * 1.2], size: 0.34,
  });
  out.push(root(-1.02, 0.5, 0.11, 211), root(0.94, -0.62, 0.12, 212), root(-0.24, 0.42, 0.085, 213));
  return out;
}

/** Three grave slabs sealed with fresh wax, and a candle someone still tends. They fall back flat and become floor. */
function waxed(low: boolean): Piece[] {
  const h = low ? 0.4 : 1.3, out: Piece[] = behind(h, 0xbcd0ff);
  for (let i = 0; i < 3; i++) {
    const x = i - 1;
    const slab = [
      crypt.stone(block(0.985, h, 0.2, { chamfer: 0.045, wear: 0.02, seed: 230 + i }), 230 + i, { tone: 1.2, dust: 0.05 }).translate(x, 0, 0.36),
      ...(low ? [] : [crypt.stone(block(0.62, 0.8, 0.05, { chamfer: 0.02, seed: 236 + i }), 236 + i, { tone: 1.02, dust: 0 }).translate(x, 0.26, 0.47)]),
    ];
    out.push({ geo: slab, pivot: [x, 0, 0.26], at: 0.04 + [0.1, 0, 0.18][i], time: 0.36, falls: true, move: [0, -0.16, -0.3], turn: [-Math.PI / 2, 0, 0] });
  }
  // What stands behind the slabs, and the coping over them, falls in at the sides.
  for (const s of [-1, 1]) {
    out.push({ geo: [crypt.stone(block(1.46, low ? 0.36 : 1.24, 0.6, { chamfer: 0.05, wear: 0.03, seed: 240 + s }), 240 + s, { tone: 0.8 }).translate(s * 0.74, 0, -0.12)], pivot: [s * 0.74, 0, -0.12], at: 0, time: 0.4, move: [s * 0.95, -0.08, -0.2], turn: [0, s * 0.3, 0], size: 0.45 });
    if (!low) out.push({ geo: [crypt.stone(block(1.49, 0.22, 1.12, { chamfer: 0.05, wear: 0.03, seed: 243 + s }), 243 + s, { tone: 1.05, dust: 0.3 }).translate(s * 0.75, 1.28, 0)], pivot: [s * 0.75, 1.39, 0], at: 0.02, time: 0.42, falls: true, move: [s * 0.95, -1.28, -0.5], turn: [0.2, s * 0.4, -s * 1.1], size: 0.5 });
  }
  const lip = low ? 0.42 : 1.3;
  for (const [x, w, n, k] of [[-0.5, 0.42, 4, 251], [0.52, 0.5, 5, 252], [1.36, 0.22, 2, 253], [-1.38, 0.2, 2, 254]] as const) {
    out.push({ geo: crypt.run(x, lip, 0.5, w, low ? 0.3 : 0.95, n, k), pivot: [x, 0, 0.5], at: 0, time: 0.3, move: [(x < 0 ? -1 : 1) * (1.62 - Math.abs(x)), -0.05, 0.05], turn: [0, 0, 0], size: 0.2 });
  }
  if (low) out.push({ geo: [[-0.62, 0.02, 0.24], [0.5, 0.1, 0.3], [1.22, -0.06, 0.16]].map(([x, z, r], i) => crypt.wax(turned([[0, 0], [r, 0], [r * 0.86, 0.04], [0, 0.06]], 9, { wobble: 0.4, seed: 258 + i }), 258 + i, 0).translate(x, 0.37, z)), pivot: [0, 0.4, 0], at: 0, time: 0.24, move: [0, -0.5, 0], turn: [0, 0, 0], size: 0.4 });
  const near = low ? 1.18 : 0.8;
  out.push({ geo: [...crypt.candle(1.3, 0, near + 0.02, 0.075, 0.28, 256), ...crypt.candle(1.46, 0, near - 0.1, 0.06, 0.16, 257)], pivot: [1.36, 0, near], at: 0, time: 0.1, move: [0, 0, 0], turn: [0, 0, 0] });
  return out;
}

/** A false gate in the rampart: no merlons, and one straight joint down the middle. Two leaves swing in. */
function postern(low: boolean): Piece[] {
  const h = low ? 0.4 : 1.42, out: Piece[] = behind(h, 0xffb060);
  const rows = low ? 1 : 3, rh = h / rows;
  for (const s of [-1, 1]) {
    const leaf: Geo[] = [citadel.stone(box(1.46, h - 0.04, low ? 0.94 : 0.4), 260, { tone: low ? 0.8 : 0.6 }).translate(s * 0.75, 0, low ? 0 : 0.06)];
    for (let r = 0; r < rows; r++) {
      const cut = [0.62, 0.86, 0.5][r];
      for (const [a, b] of [[0.012, cut], [cut, 1.5]]) {
        const w = b - a;
        leaf.push(citadel.stone(block(w - 0.012, rh - 0.012, 0.36, { chamfer: 0.03, wear: 0.012, seed: 262 + r * 4 + (a > 0.1 ? 1 : 0) }), 262 + r * 4 + s, { tone: 0.94 + 0.08 * ((r + (a > 0.1 ? 1 : 0)) % 2), foot: r ? 0 : 0.25 }).translate(s * (a + w / 2), r * rh, 0.3));
      }
      // Worn iron where a hand would push.
      if (!low && r === 1) leaf.push(put(citadel.iron(block(0.3, 0.07, 0.05, { chamfer: 0.01 }), 270), [s * 0.24, 0.72, 0.49]));
    }
    leaf.push(citadel.stone(block(1.5, 0.1, low ? 1 : 0.72, { chamfer: 0.03, wear: 0.015, seed: 275 }), 275, { tone: 1.02, ash: 0.35 }).translate(s * 0.755, h - 0.02, low ? 0 : 0.12));
    out.push({ geo: leaf, pivot: [s * 1.5, 0, 0.1], at: 0, time: 0.62, move: [s * 0.2, 0, -0.1], turn: [0, s * -1.52, 0] });
  }
  // Seen from above, an iron cramp across the one joint.
  if (low) out.push({ geo: [citadel.iron(block(0.62, 0.05, 0.12, { chamfer: 0.01 }), 271).translate(0, h + 0.07, 0.12)], pivot: [0, h, 0.12], at: 0, time: 0.2, move: [0.9, -h, 0.2], turn: [0, 1, 0], size: 0.3 });
  return out;
}

/** A bookcase on a rail, one book half out. Its three parts sink into the floor, the middle one first. */
function shelf(low: boolean, fine: boolean): Piece[] {
  const h = low ? 0.5 : 1.56, out: Piece[] = behind(low ? 0.4 : 1.3, ruins.LAMP);
  for (let i = 0; i < 3; i++) {
    const x = i - 1;
    const part = (low ? ruins.wallLow(fine) : ruins.wallHigh(false, fine)).translate(x, 0, 0);
    const geo = [part];
    if (i === 1 && !low) geo.push(...ruins.tome([x + 0.1, 0.94, 0.66], 0.34, 0.24, 0.09, 0.12, 0x8c3b3b), flat(box(0.05, 0.02, 0.16), ruins.LAMP, 1.5).translate(x + 0.1, 1.04, 0.74));
    if (i === 1 && low) geo.push(...ruins.tome([x, 0.5, 0.1], 0.36, 0.26, 0.1, 0.5, 0x8c3b3b), flat(box(0.05, 0.02, 0.2), ruins.LAMP, 1.5).translate(x + 0.02, 0.61, 0.14));
    out.push({ geo, pivot: [x, 0, 0], at: i === 1 ? 0 : i === 0 ? 0.12 : 0.2, time: 0.46, move: [0, -h - (low ? 0.16 : 0), 0], turn: [0, 0, 0] });
  }
  // The rail stays: it told what this was.
  const rail = (low ? [0.96, 1.06] : [0.62, 0.72]).map((z) => ruins.brass(box(3, 0.03, 0.035), 281).translate(0, 0, z));
  out.push({ geo: rail, pivot: [0, 0, 0.67], at: 0, time: 0.1, move: [0, 0, 0], turn: [0, 0, 0] });
  return out;
}

/** Stones that forgot to touch: violet between them. They drift apart and stay up there. */
function adrift(low: boolean, _fine: boolean, rift: boolean): Piece[] {
  const hand = new Hand(83), out: Piece[] = [];
  const rows = low ? [0.36] : [0.44, 0.42, 0.4];
  let y = 0.02;
  rows.forEach((h, i) => {
    const cuts = i % 2 ? [-1.5, -0.5, 0.42, 1.5] : [-1.5, -0.78, 0.1, 0.8, 1.5];
    for (let k = 0; k + 1 < cuts.length; k++) {
      const w = cuts[k + 1] - cuts[k], x = (cuts[k] + cuts[k + 1]) / 2, side = x < 0 ? -1 : 1, seed = 290 + i * 7 + k;
      const g = put(obsidian(block(w - 0.09, h - 0.03, 0.92, { chamfer: 0.06, wear: 0.02, taper: i === rows.length - 1 ? 0.16 : 0, seed }), seed, { tone: 1.16, h: 3 }), [x, y, hand.off(0.09)], [hand.off(0.05), hand.off(0.09), hand.off(0.05)]);
      out.push({
        geo: [g], pivot: [x, y + h / 2, 0], at: hand.range(0, 0.14), time: hand.range(0.55, 0.75),
        move: [side * hand.range(1.5, 1.9) - x, hand.range(1.75, 2.5) - y, -hand.range(0.1, 1.3)], turn: [hand.off(1), hand.off(1.6), hand.off(1)], size: hand.range(0.34, 0.5),
      });
    }
    y += h + 0.07;
  });
  for (const [x, at, r] of [[-0.64, 0.3, 0.09], [0.3, 0.52, 0.11], [0.95, 0.24, 0.08]] as const) {
    out.push({ geo: [kernel(r, low ? 0.3 : 0.9, 0.9).translate(x, low ? 0.24 : at + 0.4, 0.42)], pivot: [x, 0.5, 0.42], at: 0, time: 0.3, move: [0, -0.5, -0.3], turn: [0, 1.5, 0], size: 0.001 });
  }
  if (rift && !low) {
    // The tear that leads to Your Echo.
    const seam = [[0, 0.25], [0.12, 0.75], [-0.07, 1.2]].map(([x, at], i) => flat(put(box(0.08, 0.58, 0.04), [x, at - 0.29, 0.52], [0, 0, i % 2 ? 0.14 : -0.12]), 0xc8b0ff, 1.5));
    out.push({ geo: seam, pivot: [0, 0.7, 0.5], at: 0, time: 0.25, move: [0, -0.7, 0], turn: [0, 0, 0], size: 0.001 });
  } else if (rift) out.push({ geo: [flat(box(0.08, 0.02, 0.9), 0xc8b0ff, 1.5).translate(0, 0.42, 0)], pivot: [0, 0.42, 0], at: 0, time: 0.25, move: [0, -0.42, 0], turn: [0, 0, 0], size: 0.001 });
  return out;
}

const FORMS: Readonly<Record<SealForm, (low: boolean, fine: boolean, rift: boolean) => Piece[]>> = { rootbound, waxed, postern, shelf, adrift };

export class SealView {
  readonly mesh: THREE.Mesh;
  private readonly pieces: ReadonlyArray<Omit<Piece, 'geo'> & { from: number; to: number; jolt: THREE.Vector3 }>;
  private readonly rest: { pos: Float32Array; nor: Float32Array };
  private readonly end: number;
  /** Seconds since it was opened, or since the last blow it withstood; −1 while it rests. */
  private opening = -1;
  private knocked = -1;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(biome: string, door: { x: number; y: number; dir: 'n' | 'e' | 's' | 'w' }, material: THREE.Material, fine: boolean, rift: boolean) {
    const low = door.dir === 's' || door.dir === 'e';
    const pieces = FORMS[SECRETS[biome].seal](low, fine, rift);
    const hand = new Hand(7);
    let n = 0;
    const joined = pieces.map((p) => join(p.geo));
    this.pieces = pieces.map(({ geo: _, ...p }, i) => {
      const from = n;
      n += joined[i].getAttribute('position').count;
      return { ...p, from, to: n, jolt: new THREE.Vector3(hand.off(1), hand.off(0.6), hand.off(1)) };
    });
    this.end = CRACK + Math.max(...pieces.map((p) => p.at + p.time));
    const geo = join(joined);
    this.rest = { pos: (geo.getAttribute('position').array as Float32Array).slice(), nor: (geo.getAttribute('normal').array as Float32Array).slice() };
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.name = 'level.seal';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.position.set(door.x + 0.5, 0, door.y + 0.5);
    this.mesh.rotation.y = { n: 0, w: Math.PI / 2, s: Math.PI, e: -Math.PI / 2 }[door.dir];
  }

  get moving(): boolean { return this.opening >= 0 || this.knocked >= 0; }

  open(): void {
    this.opening = 0;
    this.knocked = -1;
    // Pieces fly past the bounds of the wall at rest.
    this.mesh.frustumCulled = false;
  }

  /** A blow it withstood. */
  knock(): void { if (this.opening < 0) this.knocked = 0; }

  /** Runs only while something moves. */
  update(dt: number): void {
    if (this.opening >= 0) {
      this.opening += dt;
      this.pose();
      if (this.opening < this.end) return;
      this.opening = -1;
      this.mesh.geometry.computeBoundingSphere();
      this.mesh.frustumCulled = true;
    } else if (this.knocked >= 0) {
      this.knocked += dt;
      if (this.knocked >= KNOCK) this.knocked = -1;
      this.pose();
    }
  }

  private pose(): void {
    const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, nor = this.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
    const P = pos.array as Float32Array, N = nor.array as Float32Array, { rest, m, q, e, v, s } = this;
    const t = this.opening, crack = t < 0 ? 0 : Math.min(1, t / CRACK);
    const shake = t >= 0 ? (t < CRACK ? TREMBLE * Math.sin(t * 95) : 0) : this.knocked >= 0 ? TREMBLE * Math.sin(this.knocked * 110) * (1 - this.knocked / KNOCK) : 0;
    for (const p of this.pieces) {
      const raw = t < 0 ? 0 : Math.min(1, Math.max(0, (t - CRACK - p.at) / p.time));
      const k = p.falls ? raw * raw : raw * raw * (3 - 2 * raw);
      const loose = GAPE * crack * (1 - raw), size = 1 + ((p.size ?? 1) - 1) * k;
      v.set(p.pivot[0] + p.move[0] * k + p.jolt.x * loose + shake, p.pivot[1] + p.move[1] * k + Math.abs(p.jolt.y) * loose, p.pivot[2] + p.move[2] * k + p.jolt.z * loose);
      m.compose(v, q.setFromEuler(e.set(p.turn[0] * k, p.turn[1] * k, p.turn[2] * k)), s.setScalar(size));
      const a = m.elements;
      for (let i = p.from * 3; i < p.to * 3; i += 3) {
        const x = rest.pos[i] - p.pivot[0], y = rest.pos[i + 1] - p.pivot[1], z = rest.pos[i + 2] - p.pivot[2];
        P[i] = a[0] * x + a[4] * y + a[8] * z + a[12];
        P[i + 1] = a[1] * x + a[5] * y + a[9] * z + a[13];
        P[i + 2] = a[2] * x + a[6] * y + a[10] * z + a[14];
        const nx = rest.nor[i], ny = rest.nor[i + 1], nz = rest.nor[i + 2];
        N[i] = (a[0] * nx + a[4] * ny + a[8] * nz) / size;
        N[i + 1] = (a[1] * nx + a[5] * ny + a[9] * nz) / size;
        N[i + 2] = (a[2] * nx + a[6] * ny + a[10] * nz) / size;
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }

  dispose(): void { this.mesh.geometry.dispose(); }
}
