import * as THREE from 'three';
import { MECHANISM_RULES as R, type MechanismVoice } from '../data/mechanisms';
import type { MechanismState } from '../sim/mechanisms';
import type { SimEvents } from '../sim/types';
import { Tile, type TileMap } from '../world/tilemap';
import { bell, chain, stone as tomb } from './kits/catacombKit';
import { iron, oak, stone as wall } from './kits/citadelKit';
import { glowing, stone as moss, wood } from './kits/forestKit';
import { COOL, hoop, LAMP, marble } from './kits/ruinsKit';
import { ash, VIOLET } from './kits/voidKit';
import { block, join, limb, paint, put, turned } from './sculpt';

/**
 * What a mechanism looks like and how it answers (docs/world-interaction/ENVIRONMENTAL_MECHANISMS.md). Its state is told
 * by what moves: a flame that shrinks, a bell that swings, a weight that climbs, a plate that sinks, stones that gather.
 * At most three instanced draws, in the world's own material. Reads the simulation, never writes it.
 */
type Geo = THREE.BufferGeometry;
type Pose = (d: THREE.Object3D, i: number, v: MechanismView) => void;
interface Layer { name: string; geo: () => Geo; count: (s: MechanismState) => number; pose: Pose; still?: boolean }

const TAU = Math.PI * 2;
const each = (s: MechanismState): number => s.parts.length;
const ease = (k: number): number => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
const lay = (g: Geo): Geo => g.rotateX(-Math.PI / 2);
const box = (w: number, h: number, d: number, chamfer = 0.03, seed = 1): Geo => block(w, h, d, { chamfer, wear: chamfer * 0.4, seed });
const stand: Pose = (d, i, v) => { const p = v.state.parts[i]; d.position.set(p.x, 0, p.y); d.rotation.set(0, v.facing[i], 0); };

/** Height the bell hangs from, and the size of each: the smallest sings highest. */
const HANG = 1.6, BELLS = [0.46, 0.38, 0.3];
/** The lamps stand this much larger than their sculpted size, so that a dark one is seen from across the room. */
const LAMP_SIZE = 1.4;
/** Where the plates and the ring lie while the room is fought over, below the ground signs of attacks (0.045). */
const FLUSH = 0.036, RAISED = 0.13;
const STONES = 7;
/** How deep the ring's stones lie in the floor until the room is won: only their tops show, below the ground signs. */
const SUNK = 0.222;
const WINCH_SIZE = 1.25;

// ---------------------------------------------------------------- the five

const lampPost = (): Geo => join([
  moss(turned([[0, 0], [0.4, 0], [0.42, 0.12], [0.3, 0.2], [0.26, 0.5], [0.34, 0.6], [0.36, 0.7], [0, 0.7]], 9, { wobble: 0.06, seed: 3 }), 3, { foot: 0.4, moss: 0.35 }),
  // Osmery's iron: an open cage, so the dark wick shows.
  ...[0, 1, 2, 3].map((k) => iron(put(limb([[0.15, 0, 0], [0.24, 0.26, 0], [0.2, 0.5, 0], [0.03, 0.66, 0]], [0.024, 0.024, 0.022, 0.03], { sides: 5, rings: 6 }), [0, 0.7, 0], [0, (k / 4) * TAU + 0.4, 0]), k)),
  iron(turned([[0, 0.7], [0.22, 0.7], [0.24, 0.76], [0.12, 0.8], [0, 0.8]], 8), 5),
  iron(put(turned([[0.02, 0], [0.06, 0.03], [0.05, 0.09], [0, 0.11]], 6), [0, 1.34, 0]), 6),
  paint(turned([[0.045, 0.78], [0.035, 0.92], [0, 0.94]], 5), 0x15110d),
  wood([[-0.36, 0, 0.2], [-0.3, 0.3, 0.26], [-0.12, 0.52, 0.3], [0.14, 0.62, 0.3]], [0.07, 0.055, 0.04, 0.015], 8, { moss: 0.3 }),
]);
const flame = (): Geo => join([
  paint(turned([[0, 0], [0.12, 0.08], [0.1, 0.2], [0.035, 0.36], [0, 0.46]], 7, { wobble: 0.12, seed: 2 }), glowing(0xff8a2a, 1.25)),
  paint(turned([[0, 0.02], [0.13, 0.08], [0.06, 0.2], [0, 0.26]], 6, { wobble: 0.1, seed: 4 }).rotateY(0.5).scale(1.06, 1, 1.06), glowing(0xffc766, 1.3)),
]);

const gallows = (): Geo => join([
  ...[-0.68, 0.68].flatMap((x) => [
    tomb(put(box(0.24, 0.16, 0.3, 0.04, 3), [x, 0, 0]), 3, { tone: 1.15 }),
    tomb(put(box(0.14, HANG + 0.12, 0.16, 0.025, 4), [x, 0.1, 0]), 4, { tone: 1.35, foot: 0.3 }),
  ]),
  tomb(put(box(1.66, 0.17, 0.2, 0.035, 5), [0, HANG + 0.12, 0]), 5, { tone: 1.45, dust: 0.6 }),
  tomb(put(box(0.5, 0.12, 0.24, 0.03, 6), [0, HANG + 0.28, 0]), 6, { tone: 1.3, dust: 0.6 }),
]);
const hung = (): Geo => join(bell([0, -1.99, 0], 1, [0, 0, 0], 7));

const winch = (): Geo => join([
  wall(put(box(1.0, 0.14, 0.9, 0.04, 2), [0, 0, 0]), 2, { tone: 0.8 }),
  ...[-0.4, 0.4].flatMap((x) => [
    oak(put(box(0.14, 1.75, 0.16, 0.025, 3), [x, 0.1, -0.16]), 3, 1.7),
    oak(put(box(0.12, 0.8, 0.12, 0.02, 4), [x, 0.12, 0.28], [-0.55, 0, 0]), 4, 1.5),
    iron(put(box(0.18, 0.09, 0.2, 0.01), [x, 0.72, -0.16]), 4),
  ]),
  oak(put(box(1.04, 0.15, 0.18, 0.03, 5), [0, 1.8, -0.16]), 5, 1.8),
  iron(turned([[0, -0.05], [0.13, -0.05], [0.09, 0], [0.13, 0.05], [0, 0.05]], 9).rotateZ(Math.PI / 2).translate(0, 1.72, -0.16), 6),
]);
/** The drum with its two cranks, about its own axle. */
const drum = (): Geo => join([
  oak(turned([[0, -0.3], [0.17, -0.3], [0.17, 0.3], [0, 0.3]], 9).rotateZ(Math.PI / 2), 7, 1.6),
  ...[-0.17, 0, 0.17].map((x) => iron(turned([[0.17, -0.035], [0.2, 0], [0.17, 0.035]], 9).rotateZ(Math.PI / 2).translate(x, 0, 0), 8)),
  ...[-1, 1].flatMap((s) => [
    iron(put(box(0.05, 0.74, 0.07, 0.01), [s * 0.53, -0.37, 0]), 9, 1.2),
    oak(put(turned([[0, 0], [0.045, 0.02], [0.05, 0.12], [0.04, 0.24], [0, 0.25]], 6).rotateZ(s * -Math.PI / 2), [s * 0.54, s * 0.33, 0]), 10, 1.3),
  ]),
]);
/** The counterweight, hung from its top. */
const weight = (): Geo => join([
  ...chain([0, 0.02, 0], [0, 0.42, 0], 0.045),
  iron(turned([[0, -0.44], [0.14, -0.42], [0.2, -0.32], [0.2, -0.12], [0.1, 0], [0, 0.02]], 8), 12, 1.7),
  paint(turned([[0.205, -0.28], [0.216, -0.22], [0.205, -0.16]], 8), glowing(0xff7a3a, 1.2)),
]);

/** A plate in its frame: top face at y = 0. */
const plate = (): Geo => join([
  marble(put(box(1.16, 0.2, 1.16, 0.035, 2), [0, -0.2, 0]), 2, { tone: 1.02, dust: 0.2 }),
  marble(lay(hoop(0.5, 0.05, 0.02, 24)).translate(0, 0.002, 0), 3, { tone: 0.6 }),
]);
/** One stroke of a plate's number: shows whether lit or not. */
const mark = (): Geo => join([paint(put(box(0.07, 0.012, 0.36, 0.01), [0, 0, 0]), 0x1b1d33)]);
/** The sign that opens on a plate that is down. */
const opened = (): Geo => join([
  paint(lay(hoop(0.46, 0.045, 0.01, 26)), glowing(LAMP, 1.25)),
  ...[0, 1, 2, 3].map((k) => paint(put(box(0.035, 0.01, 0.17, 0.004), [Math.cos((k / 4) * TAU) * 0.33, -0.005, Math.sin((k / 4) * TAU) * 0.33], [0, -(k / 4) * TAU + Math.PI / 2, 0]), glowing(COOL, 1))),
]);

/** The groove the stones belong in: an unfinished circle, flat on the floor. */
const groove = (): Geo => join(Array.from({ length: STONES }, (_, k) => {
  const a = (k / STONES) * TAU;
  return paint(put(box(0.62, 0.02, 0.1, 0.008), [Math.cos(a) * R.ring, FLUSH - 0.02, Math.sin(a) * R.ring], [0, -a + Math.PI / 2, 0]), k % 3 === 1 ? glowing(VIOLET, 0.9) : 0x1a1430);
}));
/** One seventh of the ring, its middle at the origin and the ring's own middle toward +z. */
const segment = (): Geo => join([-1, 0, 1].flatMap((k) => {
  const f = (k * TAU) / (STONES * 3.15), at = (r: number, y: number): [number, number, number] => [Math.sin(f) * r, y, R.ring - Math.cos(f) * r];
  return [
    ash(put(box(0.335 + (k ? 0 : 0.02), 0.24 - Math.abs(k) * 0.03, 0.2, 0.045, 7 + k), at(R.ring, 0), [0, -f, 0]), 7 + k, { tone: 1.5 }),
    paint(put(box(0.3, 0.035, 0.05, 0.008), at(R.ring, 0.225 - Math.abs(k) * 0.03), [0, -f, 0]), glowing(VIOLET, 1.15)),
  ];
}));

const LAYERS: Readonly<Record<MechanismVoice, Layer[]>> = {
  flame: [
    { name: 'post', geo: lampPost, count: each, pose: (d, i, v) => { stand(d, i, v); d.scale.setScalar(LAMP_SIZE); }, still: true },
    { name: 'flame', geo: flame, count: each, pose: (d, i, v) => {
      const p = v.state.parts[i], left = v.state.done ? 1 : (p.until - v.time) / v.state.def.amount, on = ease(v.held[i] * 1.2);
      // The last seconds gutter, which is the warning.
      const size = on * LAMP_SIZE * (0.5 + 0.75 * Math.max(0, left)) * (left < 0.3 ? 0.86 + 0.14 * Math.sin(v.time * 19 + i) : 1);
      d.position.set(p.x, 0.86 * LAMP_SIZE, p.y);
      d.rotation.set(0, v.time * 1.3 + i * 2, Math.sin(v.time * 5.3 + i * 1.9) * 0.07);
      d.scale.set(size, size * (1.05 + Math.sin(v.time * 8 + i * 2.4) * 0.09), size);
    } },
  ],
  bell: [
    { name: 'frame', geo: gallows, count: each, pose: stand, still: true },
    { name: 'bell', geo: hung, count: each, pose: (d, i, v) => {
      const t = v.since[i], swing = t < 2.2 ? Math.sin(t * 7.5) * Math.exp(-t * 1.7) * (v.wrong[i] ? 0.16 : 0.62) : 0;
      stand(d, i, v);
      d.position.y = HANG + 0.12;
      d.rotation.order = 'YXZ';
      // A rung one stays leaning until the song is right or lost.
      d.rotation.x = swing + (v.state.done ? 0 : ease(v.held[i]) * 0.14);
      d.scale.setScalar(BELLS[v.pitch[i]]);
    } },
  ],
  winch: [
    { name: 'frame', geo: winch, count: each, pose: (d, i, v) => { stand(d, i, v); d.scale.setScalar(WINCH_SIZE); }, still: true },
    { name: 'drum', geo: drum, count: each, pose: (d, i, v) => { stand(d, i, v); d.scale.setScalar(WINCH_SIZE); d.position.y = 0.74 * WINCH_SIZE; v.local(d, i, 0, -0.16 * WINCH_SIZE); d.rotation.order = 'YXZ'; d.rotation.x = v.shown * TAU * 0.62; } },
    { name: 'weight', geo: weight, count: each, pose: (d, i, v) => { stand(d, i, v); d.scale.setScalar(WINCH_SIZE); d.position.y = (0.62 + (v.shown / v.state.def.amount) * 0.68) * WINCH_SIZE; v.local(d, i, 0, -0.16 * WINCH_SIZE); d.rotation.z = Math.sin(v.time * 3) * 0.05 * (v.shown > 0.05 && !v.state.done ? 1 : 0); } },
  ],
  rune: [
    { name: 'plate', geo: plate, count: each, pose: (d, i, v) => { const p = v.state.parts[i]; d.position.set(p.x, v.height(i), p.y); d.rotation.set(0, 0, 0); } },
    { name: 'marks', geo: mark, count: () => 6, pose: (d, k, v) => {
      const n = k < 1 ? 1 : k < 3 ? 2 : 3, at = k < 1 ? 0 : k < 3 ? k - 1.5 : k - 4, i = v.state.order[n - 1], p = v.state.parts[i];
      // Read from the camera: strokes stand upright on the screen.
      d.position.set(p.x + at * 0.18 * Math.SQRT1_2, v.height(i) + 0.004, p.y - at * 0.18 * Math.SQRT1_2);
      d.rotation.set(0, Math.PI / 4, 0);
    } },
    { name: 'sign', geo: opened, count: each, pose: (d, i, v) => {
      const p = v.state.parts[i], k = ease(v.held[i]);
      d.position.set(p.x, v.height(i) + 0.012, p.y);
      d.rotation.set(0, Math.PI / 4 + (1 - k) * 1.6, 0);
      d.scale.set(k, 1, k);
    } },
  ],
  glass: [
    { name: 'groove', geo: groove, count: each, pose: (d, i, v) => { const p = v.state.parts[i]; d.position.set(p.x, 0, p.y); d.rotation.set(0, 0, 0); }, still: true },
    { name: 'stones', geo: segment, count: () => STONES, pose: (d, k, v) => {
      const p = v.state.parts[0], near = ease(v.shown), up = ease(v.awake), seat = (k / STONES) * TAU;
      // Strewn at rest; each has its own way in, and all reach their seat together.
      const a = seat + (1 - near) * (0.5 + ((k * 7) % 5) * 0.17), r = R.ring + (1 - near) * (0.35 + ((k * 3) % 4) * 0.14);
      const bob = Math.sin(v.time * 1.7 + k * 1.9) * 0.045 * up * (1 - near);
      d.position.set(p.x + Math.cos(a) * r, -SUNK + up * (SUNK + 0.18 + near * 0.14) + bob, p.y + Math.sin(a) * r);
      d.rotation.order = 'YXZ';
      d.rotation.set((1 - near) * up * 0.48 * (k % 2 ? 1 : -1), -a - Math.PI / 2 + (1 - near) * (((k * 5) % 7) - 3) * 0.3, (1 - near) * up * (((k * 3) % 5) - 2) * 0.12);
    } },
  ],
};

export class MechanismView {
  readonly group = new THREE.Group();
  /** Turn of each part toward the room. */
  readonly facing: number[];
  /** 0–1: lit, rung or down; grows and fades with the simulation. */
  readonly held: number[];
  /** Seconds since each was last touched or sung, and whether that was a mistake. */
  readonly since: number[];
  readonly wrong: boolean[];
  /** Bells: 0 the largest. By place in the song they would give it away, so by place in the room. */
  readonly pitch: number[];
  shown = 0;
  awake = 0;
  time = 0;
  private readonly layers: { mesh: THREE.InstancedMesh; pose: Pose; still: boolean }[];
  private readonly dummy = new THREE.Object3D();

  constructor(readonly state: MechanismState, map: TileMap, material: THREE.Material) {
    const n = state.parts.length;
    this.facing = state.parts.map((p) => {
      const x = Math.floor(p.x), y = Math.floor(p.y);
      return map.get(x, y - 1) === Tile.Wall ? 0 : map.get(x, y + 1) === Tile.Wall ? Math.PI : map.get(x - 1, y) === Tile.Wall ? Math.PI / 2 : -Math.PI / 2;
    });
    this.held = new Array<number>(n).fill(0);
    this.since = new Array<number>(n).fill(99);
    this.wrong = new Array<boolean>(n).fill(false);
    this.pitch = state.parts.map((_, i) => i % BELLS.length);
    const cx = state.parts.reduce((s, p) => s + p.x, 0) / n, cy = state.parts.reduce((s, p) => s + p.y, 0) / n;
    const reach = Math.max(...state.parts.map((p) => Math.hypot(p.x - cx, p.y - cy))) + 2.6;
    this.layers = LAYERS[state.def.voice].map((l) => {
      const count = l.count(state), mesh = new THREE.InstancedMesh(l.geo(), material, count);
      mesh.name = `level.mechanism.${l.name}`;
      mesh.castShadow = state.def.part === 'post' || l.name === 'stones';
      mesh.receiveShadow = true;
      // Set by hand: the pieces move, and measuring them every frame would cost more than drawing them.
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 0.8, cy), reach);
      this.group.add(mesh);
      const layer = { mesh, pose: l.pose, still: !!l.still };
      this.write(layer);
      return layer;
    });
  }

  /** Top of a plate: flush during a fight, raised once it answers, pressed down when it is right. */
  height(i: number): number { return FLUSH + (RAISED - FLUSH) * ease(this.awake) * (1 - ease(this.held[i])); }

  /** Moves a piece `x` across and `z` out from its part, by the way that part faces. */
  local(d: THREE.Object3D, i: number, x: number, z: number): void {
    const a = this.facing[i], c = Math.cos(a), s = Math.sin(a);
    d.position.x += x * c + z * s;
    d.position.z += z * c - x * s;
  }

  on(e: SimEvents['mechanism']): void {
    if (e.act === 'tune' || e.act === 'part' || e.act === 'wrong') { this.since[e.part] = 0; this.wrong[e.part] = false; }
    if (e.act === 'wrong') for (let i = 0; i < this.since.length; i++) { this.since[i] = 0; this.wrong[i] = true; }
    if (e.act === 'solved') for (let i = 0; i < this.since.length; i++) if (i !== e.part) this.since[i] = 0;
  }

  update(dt: number, time: number): void {
    const s = this.state, toward = (from: number, to: number, speed: number) => from + Math.max(-speed * dt, Math.min(speed * dt, to - from));
    this.time = time;
    const goal = s.def.rule === 'together' || s.def.rule === 'echo' || s.def.rule === 'sequence' ? 0 : s.progress;
    this.shown = s.def.rule === 'haul' ? toward(this.shown, goal, goal > this.shown ? 5 : 2.4) : goal;
    this.awake = toward(this.awake, s.awake ? 1 : 0, 1.8);
    for (let i = 0; i < s.parts.length; i++) {
      this.since[i] += dt;
      this.held[i] = toward(this.held[i], s.parts[i].on ? 1 : 0, 5);
    }
    for (const l of this.layers) if (!l.still) this.write(l);
  }

  private write({ mesh, pose }: { mesh: THREE.InstancedMesh; pose: Pose }): void {
    const d = this.dummy;
    for (let i = 0; i < mesh.count; i++) {
      d.rotation.order = 'XYZ';
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(1);
      pose(d, i, this);
      if (d.scale.x < 0.001) d.scale.setScalar(0.001);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void { for (const { mesh } of this.layers) { mesh.geometry.dispose(); mesh.dispose(); } }
}
