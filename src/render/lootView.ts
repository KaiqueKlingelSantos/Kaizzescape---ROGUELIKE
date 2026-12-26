import * as THREE from 'three';
import { PICKUPS } from '../data/balance';
import { hdrFor, ROLE_COLORS } from '../data/artDirection';
import { getRelic } from '../data/relics';
import { getSigil, RARITIES, type Rarity } from '../data/sigils';
import { wantsPickup } from '../sim/pickups';
import type { Pickup, PickupKind } from '../sim/types';
import type { World } from '../sim/world';
import { chestPose, OPENING, RESIN } from './chest';
import { disposeTree } from './dispose';
import { healItem, magicMat, paintedMat, pedestalSet, piece, smooth } from './interactables';
import type { ParticleSystem } from './particles';
import { blob, join, limb, put, sculpted, turned, type Pieces, type Vec3 } from './sculpt';

/**
 * What the player earns, from the moment it falls to the moment it is theirs (docs/loot-overhaul/PILOTO.md §3–5):
 * the things on the floor, the prize that comes out of a chest, and the light it comes out in. The simulation is
 * flat; heights, tumbling and light live here. Reads the simulation only.
 */

const KINDS: readonly PickupKind[] = ['gold', 'heal', 'mana', 'boon'];
/** Height a drop comes from, height it rests at, and the size of its patch of floor. */
const FROM = 0.55;
const REST: Record<PickupKind, number> = { gold: 0.05, heal: 0.42, mana: 0.5, boon: 0.52 };
const REACH: Record<PickupKind, number> = { gold: 0.2, heal: 0.2, mana: 0.17, boon: 0.24 };
/** Coins worth this much each lie in a small pile. */
const PILE = 6;
const CAP = 64;

/** Height of a thing thrown up from `h0` that first lands after `land` s and bounces twice. */
function bounces(t: number, h0: number, rest: number, land: number, g: number, keep: number): number {
  let v = (g * land * land * 0.5 - (h0 - rest)) / land, h = h0, T = land;
  for (let b = 0; b < 3; b++) {
    if (t < T) return Math.max(rest, h + v * t - g * t * t * 0.5);
    t -= T;
    v = (g * T - v) * keep;
    h = rest;
    T = (2 * v) / g;
  }
  return rest;
}

/** Height of a drop `age` seconds old: coins fall and bounce, a flask lands softly and rises, light things never land. */
export function dropHeight(kind: PickupKind, age: number): number {
  if (kind === 'gold') return bounces(age, FROM, REST.gold, PICKUPS.land.gold, 26, 0.45);
  if (kind === 'heal') {
    const low = bounces(age, FROM, 0.22, PICKUPS.land.heal, 16, 0.3);
    return low + (REST.heal - 0.22) * smooth((age - PICKUPS.land.heal) / 0.6);
  }
  const k = Math.min(1, age / 0.7);
  return FROM + (REST[kind] - FROM) * k + Math.sin(k * Math.PI) * (kind === 'mana' ? 0.55 : 0.75);
}

/** How long a prize stays in the air above its chest, by rarity: the hero is never held. */
const HOLD: Record<Rarity, number> = { common: 0.25, uncommon: 0.35, rare: 0.5, epic: 0.7, legendary: 0.95 };
const [RISE, FLY] = [0.32, 0.3];
const SHARDS: Record<Rarity, number> = { common: 0, uncommon: 2, rare: 4, epic: 6, legendary: 9 };
export const revealTime = (rarity: Rarity, chest: boolean): number => (chest ? RISE + HOLD[rarity] : 0) + FLY;

export type Prize = 'sigil' | 'relic' | 'catalyst' | 'echoes';
const PRIZES: readonly Prize[] = ['sigil', 'relic', 'catalyst', 'echoes'];

// ---------------------------------------------------------------- models

const gold = (light: number) => (p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color): void => {
  const r = Math.hypot(p.x, p.z);
  out.set(r > 0.15 ? 0xffd468 : 0xe89a24).multiplyScalar(light * (n.y > 0.6 ? 1 : n.y < -0.5 ? 0.4 : 0.72));
};
/** A thick coin with a raised rim and the slit of a needle's eye. */
const coin = (light = 1): THREE.BufferGeometry[] => [
  piece(turned([[0, -0.028], [0.17, -0.028], [0.195, -0.012], [0.195, 0.018], [0.172, 0.036], [0.146, 0.03], [0.138, 0.016], [0, 0.016]], 14), gold(light), 0.34, 26),
  piece(blob([0.016, 0.008, 0.075], { detail: 1, lump: 0 }).translate(0, 0.02, 0), 0x3a1c06),
];

function lootPieces(): Pieces {
  const shade = (at: (p: THREE.Vector3) => number) => (p: THREE.Vector3, _n: THREE.Vector3, out: THREE.Color): void => { out.setScalar(at(p)); };
  /** The pedestals' items are painted in grey for a tinted light; here they carry their color. */
  const dyed = (g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry => {
    const c = g.getAttribute('color'), to = new THREE.Color(hex);
    for (let i = 0; i < c.count; i++) { const k = c.getX(i) * 2.5; c.setXYZ(i, to.r * k + Math.max(0, k - 0.8) * 0.5, to.g * k + Math.max(0, k - 0.8) * 0.5, to.b * k + Math.max(0, k - 0.8) * 0.5); }
    return g;
  };
  const braid = (turn: number): Vec3[] => Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2, w = a * 4 + turn, r = 0.19 + Math.cos(w) * 0.03;
    return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(w) * 0.03];
  });
  const pile = (at: Vec3, rot: Vec3, light: number) => coin(light).map((g) => put(g, at, rot));
  return {
    gold: join(coin()),
    pile: join([...pile([0, 0, 0], [0, 0, 0], 0.85), ...pile([0.05, 0.062, 0.02], [0, 1, 0], 0.95), ...pile([0.0, 0.124, 0.03], [0.06, 2, 0.05], 1), ...pile([-0.2, 0.05, 0.1], [0.5, 0.4, 0.55], 1)]),
    heal: put(dyed(join(healItem()), 0x4fe07c), [0, 0, 0], [0, 0, 0], 1.05),
    // A splinter of the well with its thread still wound on it.
    mana: join([
      piece(turned([[0, -0.3], [0.1, -0.05], [0.115, 0.06], [0, 0.32]], 6, { wobble: 0.12, seed: 3 }), (p, n, out) => out.set(0x2458e8).lerp(new THREE.Color(0x8cc8ff), 0.15 + 0.6 * Math.max(0, n.x * 0.6 + n.y * 0.5 + n.z * 0.3) + 0.2 * smooth(p.y * 3)), 0.62, 10),
      piece(limb(Array.from({ length: 13 }, (_, i): Vec3 => { const a = i * 0.95, r = 0.07 + Math.sin((i / 12) * Math.PI) * 0.12; return [Math.cos(a) * r, -0.17 + (i / 12) * 0.34, Math.sin(a) * r]; }), [0.004, 0.012, 0.012, 0.004], { sides: 4, rings: 36 }), 0x8fc4f0, 0.8),
    ]),
    boon: join([
      ...[0, Math.PI].map((t, i) => piece(limb(braid(t), [0.026, 0.026], { sides: 5, rings: 40 }), i ? 0xd6a8f4 : 0x7a44c8, 0.5, 60)),
      ...[0, 1, 2].map((i) => piece(blob([0.018, 0.11, 0.018], { detail: 0, lump: 0 }).rotateZ((i * Math.PI) / 3), 0xffe08a, 0.75, 10)),
    ]),
    // Two threads of different make locked through each other around a spark.
    catalyst: join([
      piece(new THREE.TorusGeometry(0.17, 0.034, 6, 18), shade((p) => 0.35 + 0.4 * smooth(p.y * 4)), 1, 60),
      piece(put(new THREE.TorusGeometry(0.17, 0.034, 6, 18), [0.1, 0, 0], [Math.PI / 2, 0.5, 0]), shade((p) => 0.3 + 0.5 * smooth(p.x * 4)), 1, 60),
      piece(blob([0.07, 0.07, 0.07], { detail: 0, lump: 0 }).translate(0.05, 0, 0), shade(() => 1), 1, 10),
    ]),
    // A shell of sound: the same splinter three times, each fainter.
    echoes: join([[0, 1, 1], [0.15, 0.7, 0.6], [-0.15, 0.7, 0.6], [0.27, 0.45, 0.3], [-0.27, 0.45, 0.3]].map(([x, s, l]) =>
      piece(put(blob([0.055, 0.24, 0.05], { detail: 0, lump: 0.06, seed: 2 }), [x, -Math.abs(x) * 0.25, 0], [0, 0, -x * 1.2], s), shade((p) => l * (0.6 + 0.4 * smooth(p.y * 3 + 0.5))), 1, 10))),
  };
}

/** A disc on the floor, a fan of rays or a shaft of light: one basic program, faded by its own vertices. */
function faded(points: Array<[Vec3, number]>, idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(([p]) => p), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(points.flatMap(([, a]) => [1, 1, 1, a]), 4));
  g.setIndex(idx);
  return g;
}
function disc(): THREE.BufferGeometry {
  const n = 18, pts: Array<[Vec3, number]> = [[[0, 0, 0], 1]], idx: number[] = [];
  for (const [r, a] of [[0.4, 0.55], [0.7, 0.16], [1, 0]]) for (let i = 0; i < n; i++) pts.push([[Math.cos((i / n) * Math.PI * 2) * r, 0, Math.sin((i / n) * Math.PI * 2) * r], a]);
  for (let i = 0; i < n; i++) { const [a, b] = [1 + i, 1 + ((i + 1) % n)]; idx.push(0, b, a); for (const k of [0, n]) idx.push(a + k, b + k, a + n + k, b + k, b + n + k, a + n + k); }
  return faded(pts, idx);
}
function rays(): THREE.BufferGeometry {
  const n = 9, pts: Array<[Vec3, number]> = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, l = i % 3 === 0 ? 1 : i % 3 === 1 ? 0.62 : 0.8, w = 0.1;
    pts.push([[0, 0, 0], 0.75], [[Math.cos(a - w) * l, Math.sin(a - w) * l, 0], 0], [[Math.cos(a + w) * l, Math.sin(a + w) * l, 0], 0]);
    idx.push(i * 3, i * 3 + 1, i * 3 + 2);
  }
  return faded(pts, idx);
}
function shaft(): THREE.BufferGeometry {
  const n = 14, pts: Array<[Vec3, number]> = [], idx: number[] = [];
  for (const [h, w, a] of [[0, 0.5, 0.6], [0.45, 0.62, 0.3], [1, 0.8, 0]]) for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    // Uneven: light through a broken lid, not a tube.
    pts.push([[Math.cos(t) * w, h * (0.8 + 0.2 * Math.sin(t * 3)), Math.sin(t) * w * 0.42], a * (0.55 + 0.45 * Math.sin(t * 5 + 1))]);
  }
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  return faded(pts, idx);
}
const soft = (color: number, add: boolean): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });

// ---------------------------------------------------------------- view

interface Reveal { t: number; end: number; x: number; y: number; chest: boolean; rarity: Rarity; color: number; tint: number; item: THREE.Mesh; rays: THREE.Mesh; mat: THREE.MeshStandardMaterial }
interface Opening { t: number; x: number; y: number; color: number; tier: Rarity; shaft: THREE.Mesh }

const TIER_COLOR: Record<Rarity, number> = { common: 0xc9d1d9, uncommon: 0x5cff8a, rare: 0x4aa8ff, epic: 0xc77dff, legendary: 0xffb347 };
const PRIZE_COLOR = { catalyst: 0xd59cff, echoes: 0x9ab8ff } as const;

export class LootView {
  readonly group = new THREE.Group();
  /** Accessibility: no burst of light when a chest opens. */
  reduceFlashing = false;
  private readonly pools: Record<PickupKind | 'pile', THREE.InstancedMesh>;
  private readonly shadows: THREE.InstancedMesh;
  private readonly halos: THREE.InstancedMesh;
  private readonly shards: THREE.InstancedMesh;
  private readonly prizes: Record<Prize, THREE.BufferGeometry>;
  private readonly reveals: Reveal[];
  private readonly openings: Opening[];
  private readonly at = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private readonly face = new THREE.Quaternion();
  private time = 0;

  constructor(private readonly particles: ParticleSystem, private readonly flash: (x: number, y: number, color: number, radius: number) => void = () => {}) {
    const g = sculpted('loot', lootPieces), own = paintedMat();
    own.roughness = 0.45;
    const many = (geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, shadow = false): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(geo, mat, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = shadow;
      m.count = 0;
      m.setColorAt(0, this.tint.set(0xffffff));
      this.group.add(m);
      return m;
    };
    this.pools = { gold: many(g.gold, own, CAP), pile: many(g.pile, own, CAP), heal: many(g.heal, own, 24), mana: many(g.mana, own, 24), boon: many(g.boon, own, 16) };
    const floor = disc();
    this.shadows = many(floor, soft(0x000000, false), CAP * 2);
    this.shadows.renderOrder = 1;
    this.halos = many(floor, soft(0xffffff, true), CAP * 2);
    this.halos.renderOrder = 2;
    this.shards = many(piece(blob([0.028, 0.085, 0.02], { detail: 0, lump: 0.2, seed: 2 }), 0xffffff, 1, 10), own, 32);
    const pedestal = sculpted('pedestal', pedestalSet);
    this.prizes = { sigil: pedestal.sigil, relic: pedestal.relic, catalyst: g.catalyst, echoes: g.echoes };
    const [star, beam] = [rays(), shaft()];
    const single = (geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    this.reveals = PRIZES.slice(0, 3).map((k) => {
      const mat = magicMat(0xffffff, 2.2);
      return { t: -1, end: 0, x: 0, y: 0, chest: false, rarity: 'common', color: 0, tint: 0, mat, item: single(this.prizes[k], mat), rays: single(star, soft(0xffffff, true)) };
    });
    this.openings = [0, 1].map(() => ({ t: -1, x: 0, y: 0, color: 0, tier: 'common', shaft: single(beam, soft(0xffffff, true)) }));
  }

  /** Shows one of each prize while the floor's programs compile: what is hidden is skipped. */
  prewarm(on: boolean): void {
    for (const r of this.reveals) r.item.visible = r.rays.visible = on;
    for (const o of this.openings) o.shaft.visible = on;
  }

  /** A chest was touched; `tier` is how rare its contents are. */
  open(x: number, y: number, tier: Rarity, yaw = 0): void {
    const o = this.openings.reduce((a, b) => (a.t < 0 || (b.t >= 0 && a.t > b.t) ? a : b));
    Object.assign(o, { t: 0, x, y, tier, color: TIER_COLOR[tier] });
    o.shaft.rotation.y = Math.PI / 4 + yaw;
    (o.shaft.material as THREE.MeshBasicMaterial).color.setHex(o.color).multiplyScalar(hdrFor(o.color, 1.5));
    this.particles.burst(x, y, 0.5, RESIN, { count: 6, speed: 1.4, life: 0.35, size: 0.12, up: 0.6, drag: 3 }, 1.4);
  }

  /** Something went into the bag at (x, y): it is shown, then flies to the hero. */
  reveal(kind: Prize, id: string | null, x: number, y: number, chest: boolean): void {
    const rarity: Rarity = kind === 'sigil' && id ? getSigil(id).rarity : kind === 'relic' && id ? getRelic(id).rarity : 'rare';
    const r = this.reveals.reduce((a, b) => (a.t < 0 || (b.t >= 0 && a.end - a.t < b.end - b.t) ? a : b));
    const color = kind === 'relic' && id ? parseInt(getRelic(id).color.slice(1), 16) : kind === 'sigil' || kind === 'relic' ? TIER_COLOR[rarity] : PRIZE_COLOR[kind];
    Object.assign(r, { t: 0, end: revealTime(rarity, chest), x, y, chest, rarity, color, tint: TIER_COLOR[rarity] });
    r.item.geometry = this.prizes[kind];
    r.mat.color.setHex(color).multiplyScalar(0.3);
    r.mat.emissive.setHex(color);
    (r.rays.material as THREE.MeshBasicMaterial).color.setHex(r.tint).multiplyScalar(hdrFor(r.tint, 1.1));
  }

  /** A drop touched the floor. */
  land(kind: PickupKind, x: number, y: number): void {
    if (kind === 'gold') this.particles.burst(x, y, 0.08, ROLE_COLORS.pickupBurst.gold, { count: 2, speed: 0.9, life: 0.22, size: 0.08, up: 0.8, gravity: 5, drag: 3 }, 1.6);
    else this.particles.ring(x, y, 0.08, 0.12, ROLE_COLORS.pickupBurst[kind], 7, { out: 1, up: 0.15, life: 0.3, size: 0.1, drag: 3 }, 1.2);
  }

  /** The hero has it: each kind goes in its own way. */
  absorb(kind: PickupKind, x: number, y: number): void {
    const p = this.particles, c = ROLE_COLORS.pickupBurst[kind];
    if (kind === 'gold') p.burst(x, y, 0.9, c, { count: 4, speed: 1.3, life: 0.26, size: 0.11, up: 1.4, gravity: 4, drag: 2.5 }, 2.2);
    else if (kind === 'heal') { p.ring(x, y, 0.15, 0.55, c, 10, { out: -0.4, up: 2.1, life: 0.75, size: 0.17, gravity: -0.6, tangent: 1.6, drag: 1 }, 1.7); }
    else if (kind === 'mana') { p.ring(x, y, 1, 0.85, c, 14, { out: -2.8, up: 0, life: 0.3, size: 0.15, endSize: 0.03, tangent: 2.6, drag: 0 }, 2); }
    else { p.ring(x, y, 0.1, 1.1, c, 18, { out: -1.5, up: 1.7, life: 0.6, size: 0.16, tangent: 1.2, drag: 0.6 }, 2); p.burst(x, y, 1.1, 0xfff2c8, { count: 8, speed: 2, life: 0.4, size: 0.13, drag: 3 }, 2); }
  }

  update(dt: number, world: World, camera?: THREE.Camera): void {
    this.time += dt;
    if (camera) this.face.copy(camera.quaternion);
    for (const m of [...Object.values(this.pools), this.shadows, this.halos, this.shards]) m.count = 0;
    for (const k of world.pickups) this.draw(k, dt, world);
    for (const o of this.openings) this.animateOpening(o, dt);
    for (const r of this.reveals) this.animateReveal(r, dt, world);
    for (const m of [...Object.values(this.pools), this.shadows, this.halos, this.shards]) if (m.count) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }

  private push(m: THREE.InstancedMesh, color: THREE.Color): void {
    if (m.count >= m.instanceMatrix.count) return;
    this.at.updateMatrix();
    m.setMatrixAt(m.count, this.at.matrix);
    m.setColorAt(m.count++, color);
  }

  private draw(k: Pickup, dt: number, world: World): void {
    const { at, tint, time } = this, p = world.player;
    const wanted = wantsPickup(world, k.kind), d = Math.hypot(p.x - k.x, p.y - k.y);
    const lift = smooth(k.pull / 0.22), settled = smooth((k.age - PICKUPS.settle[k.kind]) / 0.4);
    // It leans toward a hero who can use it.
    const drawn = wanted ? smooth((4.2 - d) / 2.4) * settled * (1 - lift) : 0;
    const sway = k.kind === 'gold' ? 0 : Math.sin(time * 1.9 + k.id * 1.7) * 0.05 * settled;
    const h = dropHeight(k.kind, k.age) * (1 - lift) + 0.85 * lift + sway + drawn * 0.07;
    at.position.set(k.x, h, k.y);
    at.scale.setScalar(k.kind === 'boon' ? smooth(k.age / 0.3) * 1.15 : k.kind === 'mana' ? 1.15 : 1);
    if (k.kind === 'gold') {
      // Tumbles in the air, lies down as it lands, stands up again to fly.
      const air = 1 - smooth(k.age / PICKUPS.settle.gold), spin = k.id * 2.4;
      at.rotation.set(air * 11 + 0.1 * Math.sin(spin) * (1 - lift) + lift * (Math.PI / 2), spin + lift * time * 14, air * 4 + drawn * 0.25);
      if (k.pull === 0 && !this.reduceFlashing && Math.random() < dt * 0.35 * settled) this.particles.emit(k.x, k.y, h + 0.06, 0, 0, 0.15, 0xfff0b8, 0.28, 0.17, 0, 0, 1, 2.4);
    } else if (k.kind === 'heal') at.rotation.set(Math.sin(time * 1.6 + k.id) * 0.12, spinOf(k, time, 0.7) + lift * time * 6, Math.cos(time * 1.3 + k.id) * 0.12);
    else if (k.kind === 'mana') at.rotation.set(0.22, spinOf(k, time, 1.6) + lift * time * 9, Math.sin(time + k.id) * 0.15);
    // The braid turns on its own plane, always shown to the camera: edge on it would be a splinter.
    else at.quaternion.copy(this.face).multiply(TURN.setFromAxisAngle(FORWARD, spinOf(k, time, 0.8) + lift * time * 8));
    if (lift > 0) at.scale.multiplyScalar(1 - 0.3 * smooth(1 - d / 1.2));
    tint.setScalar(wanted ? 1 + drawn * 0.35 + lift * 0.3 : 0.4);
    const pile = k.kind === 'gold' && k.amount >= PILE;
    this.push(this.pools[pile ? 'pile' : k.kind], tint);
    const r = REACH[k.kind] * (pile ? 1.5 : 1);
    at.rotation.set(0, 0, 0);
    at.position.set(k.x, 0.03, k.y);
    at.scale.setScalar(r * (1.35 + h * 0.6));
    this.push(this.shadows, tint.setScalar(1));
    if (wanted) {
      at.position.y = 0.035;
      at.scale.setScalar(r * 2.6);
      tint.setHex(ROLE_COLORS.pickupBurst[k.kind]).multiplyScalar(k.kind === 'gold' ? 0.05 + drawn * 0.06 : 0.12 + drawn * 0.12);
      this.push(this.halos, tint);
    }
    if (lift > 0 && Math.random() < dt * 28) this.particles.emit(k.x, k.y, h, k.vx * 0.12, k.vy * 0.12, 0, ROLE_COLORS.pickupBurst[k.kind], 0.24, 0.13, 0.02, 0, 2, 1.7);
    else if (wanted && k.kind !== 'gold' && k.age > 0.1 && Math.random() < dt * 2.2) this.particles.emit(k.x + (Math.random() - 0.5) * 0.3, k.y + (Math.random() - 0.5) * 0.3, h - 0.1, 0, 0, 0.55, ROLE_COLORS.pickupBurst[k.kind], 0.8, 0.09, 0, -0.2, 0.6, 1.5);
  }

  private animateOpening(o: Opening, dt: number): void {
    if (o.t < 0) return;
    const before = o.t, { x, y, color } = o, rank = RARITIES.indexOf(o.tier);
    o.t += dt;
    if (before < OPENING.lock && o.t >= OPENING.lock) this.particles.burst(x, y, 0.45, RESIN, { count: 16, speed: 3, life: 0.45, size: 0.13, up: 1.8, gravity: 9, drag: 1.5 }, 1.8);
    if (before < OPENING.swing + 0.08 && o.t >= OPENING.swing + 0.08) {
      if (!this.reduceFlashing) this.flash(x, y, color, 0.1 + rank * 0.14);
      this.particles.ring(x, y, 0.7, 0.35, color, 10 + rank * 5, { out: 1.1, up: 2.2 + rank * 0.35, life: 0.8, size: 0.16, gravity: 1.2, drag: 1.4, tangent: 0.8 }, 1.8);
    }
    const light = chestPose(o.t, POSE).light;
    o.shaft.visible = light > 0.2 && o.t < OPENING.ember;
    o.shaft.position.set(x, 0.42, y);
    o.shaft.scale.set(1, (0.75 + rank * 0.3) * smooth(light * 1.2), 1);
    (o.shaft.material as THREE.MeshBasicMaterial).opacity = smooth((light - 0.2) / 0.6) * 0.75;
    if (o.t >= OPENING.ember) o.t = -1;
  }

  private animateReveal(r: Reveal, dt: number, world: World): void {
    if (r.t < 0) return;
    const p = world.player, rank = RARITIES.indexOf(r.rarity), { at, tint, time } = this;
    r.t += dt;
    const top = r.chest ? 2.05 + rank * 0.07 : 1, fly = Math.min(1, Math.max(0, (r.t - r.end + FLY) / FLY));
    const up = r.chest ? Math.min(1, r.t / RISE) : 1;
    // Out of the chest past its place and back, then away, faster and faster.
    const rise = 1 + 2.2 * (up - 1) ** 3 + 1.2 * (up - 1) ** 2, go = fly * fly;
    const h = (0.45 + (top - 0.45) * rise) * (1 - go) + 0.95 * go + Math.sin(fly * Math.PI) * 0.25;
    const [x, y] = [r.x + (p.x - r.x) * go, r.y + (p.y - r.y) * go];
    const big = (r.chest ? 0.5 + 0.9 * up : 1) * (1 - 0.65 * go) * (1 + rank * 0.04);
    r.item.visible = r.rays.visible = r.t < r.end;
    r.item.position.set(x, h, y);
    r.item.rotation.y = Math.PI / 4 + (1 - rise) * 5 + Math.sin(time * 2) * 0.25 + go * 7;
    r.item.scale.setScalar(big);
    r.rays.position.copy(r.item.position);
    r.rays.quaternion.copy(this.face);
    r.rays.rotateZ(time * 0.35);
    r.rays.scale.setScalar((0.35 + rank * 0.2) * up * (1 - fly));
    r.rays.visible &&= r.chest && rank > 0;
    const n = r.chest ? SHARDS[r.rarity] : 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + time * 2.1, w = (0.42 + (i % 2) * 0.1) * up * (1 - go);
      at.position.set(x + Math.cos(a) * w, h + Math.sin(a * 2 + i) * 0.1, y + Math.sin(a) * w);
      at.rotation.set(0.3, -a, 0.35);
      at.scale.setScalar((1 - go) * up);
      this.push(this.shards, tint.setHex(r.tint).multiplyScalar(1.5));
    }
    if (fly > 0 && Math.random() < dt * 60) this.particles.emit(x, y, h, 0, 0, 0, r.color, 0.3, 0.17, 0.02, 0, 1, 1.8);
    if (r.t >= r.end) {
      r.t = -1;
      this.particles.ring(p.x, p.y, 0.95, 0.8, r.tint, 10 + rank * 4, { out: -2.4, up: 0.3, life: 0.32, size: 0.15, tangent: 1.8, drag: 0 }, 1.8);
    }
  }

  dispose(): void {
    for (const g of Object.values(this.prizes)) g.dispose();
    disposeTree(this.group);
  }
}

const POSE = chestPose(0);
const TURN = new THREE.Quaternion();
const FORWARD = new THREE.Vector3(0, 0, 1);
const spinOf = (k: Pickup, time: number, rate: number): number => time * rate + k.id * 1.3;
export { KINDS as DROP_KINDS };
