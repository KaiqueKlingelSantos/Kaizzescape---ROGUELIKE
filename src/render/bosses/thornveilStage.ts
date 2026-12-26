import * as THREE from 'three';
import type { World } from '../../sim/world';
import { fade, finish, hide, strand, tone } from '../creatures/anatomy';
import { disposeTree } from '../dispose';
import { Hand, join, surface, type Vec3 } from '../sculpt';
import type { BossStage, StageTools } from './bossStage';

/**
 * Thornveil's roots above the floor (docs/enemy-boss-overhaul/THORNVEIL.md §5): thickets that burst up where his ground
 * strikes land, and the bough that rears behind him and falls. Everything stands where the hit test struck.
 */
const WOOD = tone(0x3b2a1c, 6.4, 0xcfc39a, 0.45), DARK = 0x6a6748, TIP = 0xfff0c4;

/** Seconds a thicket takes to burst up, stands, and sinks back. */
export const THICKET = { rise: 0.09, stand: 0.32, sink: 0.42, cap: 120, apart: 1.05, wave: 0.012 } as const;
/** The bough: its share of length while it rears, the share of the warning it takes to stand up, its fall and its way back (s). */
export const BOUGH = { reared: 0.82, stand: 0.6, back: 1.75, fall: 0.075, sink: 0.45, length: 9 } as const;

/** How far out of the floor a thicket is, `t` s after it broke through: up past its height, then steady, then gone. */
export function thicketRise(t: number): number {
  if (t <= 0) return 0;
  if (t < THICKET.rise) { const k = 1 - t / THICKET.rise; return 1.12 * (1 - k * k); }
  const held = t - THICKET.rise;
  if (held < THICKET.stand) return 1 + 0.12 * Math.max(0, 1 - held / 0.1);
  const k = (held - THICKET.stand) / THICKET.sink;
  return k >= 1 ? 0 : 1 - k * k;
}

/** One thicket, 1 m in radius: hooked spikes thrown out from a bare center, tallest inside. */
function thicket(): THREE.BufferGeometry {
  const hand = new Hand(77), parts: THREE.BufferGeometry[] = [];
  for (const [n, q, h, lean] of [[3, 0.22, 1.55, 0.2], [6, 0.72, 1.05, 0.42]] as const) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hand.off(0.3) + q, tall = h * hand.range(0.8, 1.15), c = Math.cos(a), s = Math.sin(a), w = 0.1 + h * 0.035;
    const at = (r: number, y: number): Vec3 => [c * r, y, s * r];
    parts.push(finish(strand([at(q * 0.7, -0.35), at(q, tall * 0.3), at(q + lean * 0.8, tall * 0.72), at(q + lean * 0.6, tall)], [w, w * 1.05, w * 0.6, 0.005], { sides: 5, rings: 4, flute: 0.2, twist: 0.4, seed: i + 1 }),
      fade(WOOD, TIP, (p) => (p.y / tall - 0.35) * 1.3, i + 1), 40));
  }
  return join(parts);
}

/** The bough lies along +x, `BOUGH.length` m long: a forked root as thick as he is, its thorns spread as wide as it strikes. */
function bough(): THREE.BufferGeometry {
  const hand = new Hand(31), parts: THREE.BufferGeometry[] = [], L = BOUGH.length;
  const bark = surface({ base: WOOD, mottle: DARK, mottleSize: 2.2, seed: 5 });
  const path: Vec3[] = [[0, 0.1, 0], [L * 0.22, 0.42, 0.12], [L * 0.45, 0.3, -0.14], [L * 0.7, 0.36, 0.1], [L * 0.99, 0.16, 0]];
  parts.push(finish(strand(path, [0.5, 0.46, 0.36, 0.26, 0.03], { sides: 10, rings: 16, flute: 0.24, twist: 0.9, knots: 0.16, seed: 4 }), bark, 32));
  for (let i = 0; i < 13; i++) {
    const x = 1.5 + i * 0.57, side = i % 2 ? 1 : -1, out = hand.range(0.62, 0.86), up = hand.range(0.35, 0.95);
    parts.push(finish(strand([[x, 0.3, 0], [x + 0.25, 0.3 + up * 0.5, side * out * 0.6], [x + 0.6, 0.2 + up, side * out]], [0.13, 0.08, 0.005], { sides: 4, rings: 3, seed: i }), fade(WOOD, TIP, (p) => Math.abs(p.z) - 0.1, i + 3), 40));
  }
  return join(parts);
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class ThornveilStage implements BossStage {
  readonly group = new THREE.Group();
  private readonly thickets: THREE.InstancedMesh;
  private readonly bough: THREE.Mesh;
  /** Per thicket: x, y, radius, turn, seconds since it broke through (negative: still to come). */
  private readonly live = new Float32Array(THICKET.cap * 5).fill(1e3);
  private next = 0;
  private readonly fall = { actor: 0, on: false, t: 0, warning: 1, landed: -1, angle: 0, reach: BOUGH.length };
  private readonly subs: Array<() => void> = [];

  constructor(private readonly tools: StageTools) {
    const mat = hide();
    this.thickets = new THREE.InstancedMesh(thicket(), mat, THICKET.cap);
    this.thickets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.thickets.frustumCulled = false;
    this.thickets.receiveShadow = true;
    this.thickets.count = 0;
    this.bough = new THREE.Mesh(bough(), mat);
    this.bough.castShadow = this.bough.receiveShadow = true;
    this.bough.rotation.order = 'YZX';
    this.bough.visible = false;
    this.group.add(this.thickets, this.bough);
    const ev = tools.world.events;
    this.subs.push(
      ev.on('explosion', (e) => { if (e.enemy && e.by === 'enemy.warden') this.erupt(e.x, e.y, e.radius * 0.72, 0); }),
      ev.on('lineStrike', (e) => {
        if (e.by !== 'enemy.warden') return;
        if (this.fall.on && this.fall.landed < 0) { this.land(e.x, e.y, e.angle, e.length); return; }
        // A spoke bursts up from him outward.
        for (let d = 1.9; d < e.length; d += THICKET.apart) this.erupt(e.x + Math.cos(e.angle) * d, e.y + Math.sin(e.angle) * d, e.width * 0.5, -d * THICKET.wave);
      }),
      ev.on('enemyAttack', (e) => {
        if (e.kind !== 'bough') return;
        const a = tools.world.actorById(e.actorId);
        if (!a?.ai) return;
        Object.assign(this.fall, { actor: a.id, on: true, t: 0, warning: a.ai.timer, landed: -1, angle: Math.atan2(a.ai.dirY, a.ai.dirX), reach: a.ai.reach });
        this.bough.position.set(a.x, 0, a.y);
      }),
      ev.on('kill', (e) => { if (e.enemyId === 'enemy.warden') this.letGo(e.x, e.y); }),
    );
  }

  private erupt(x: number, y: number, radius: number, delay: number): void {
    this.live.set([x, y, radius, Math.random() * Math.PI * 2, delay], this.next * 5);
    this.next = (this.next + 1) % THICKET.cap;
  }

  private land(x: number, y: number, angle: number, length: number): void {
    this.fall.landed = 0;
    // Bark and dust thrown up all along it.
    for (let d = 1.6; d < length; d += 1.5) this.tools.threats.scatter('root', x + Math.cos(angle) * d, y + Math.sin(angle) * d, 0.28);
  }

  /** His end: every root goes back down, and the lights of those he kept rise out of him. */
  private letGo(x: number, y: number): void {
    for (let i = 0; i < THICKET.cap; i++) {
      const t = this.live[i * 5 + 4];
      if (t < THICKET.rise + THICKET.stand) this.live[i * 5 + 4] = t < 0 ? 1e3 : THICKET.rise + THICKET.stand;
    }
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2, q = Math.sqrt(Math.random()) * 3.4;
      this.tools.particles.emit(x + Math.cos(a) * q, y + Math.sin(a) * q, 0.2 + Math.random() * 2.4, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.7 + Math.random() * 1.1, i % 3 ? 0xc9ff9a : 0xffd98a,
        2.4 + Math.random() * 1.8, 0.17, 0.03, -0.25, 0.25, 1.7);
    }
  }

  update(dt: number, world: World): void {
    let n = 0;
    for (let i = 0; i < THICKET.cap; i++) {
      const o = i * 5;
      if (this.live[o + 4] > 100) continue;
      const t = (this.live[o + 4] += dt), k = thicketRise(t);
      if (t > THICKET.rise + THICKET.stand + THICKET.sink) { this.live[o + 4] = 1e3; continue; }
      if (k <= 0.01) continue;
      const r = this.live[o + 2];
      M.compose(P.set(this.live[o], (k - 1) * 0.5 * r, this.live[o + 1]), Q.setFromAxisAngle(UP, this.live[o + 3]), S.set(r, Math.max(0.05, k) * Math.max(0.8, r), r));
      this.thickets.setMatrixAt(n++, M);
    }
    this.thickets.count = n;
    if (n) this.thickets.instanceMatrix.needsUpdate = true;
    this.pose(dt, world);
  }

  private pose(dt: number, world: World): void {
    const f = this.fall, b = this.bough;
    b.visible = f.on;
    if (!f.on) return;
    f.t += dt;
    const a = world.actorById(f.actor), kind = a?.ai?.attack?.kind, state = a?.ai?.state;
    let tilt: number, long: number, sunk = 0;
    if (f.landed < 0) {
      // Broken off before it fell: it goes back where it came from.
      if (kind !== 'bough' || state !== 'windup') { f.landed = 10; }
      const k = Math.min(1, f.t / (f.warning * BOUGH.stand)), rise = 1 - (1 - k) ** 3, pull = Math.max(0, f.t / f.warning - BOUGH.stand) / (1 - BOUGH.stand);
      tilt = 1.35 + (BOUGH.back - 1.35) * pull * pull;
      long = BOUGH.reared * rise;
      sunk = 1 - rise;
    } else {
      f.landed += dt;
      const k = Math.min(1, f.landed / BOUGH.fall), rest = f.landed - BOUGH.fall;
      tilt = BOUGH.back * (1 - k * k) + (rest > 0 ? 0.05 * Math.exp(-rest * 9) * Math.abs(Math.sin(rest * 22)) : 0);
      long = BOUGH.reared + (1 - BOUGH.reared) * k;
      const back = state === 'recover' && kind === 'bough' ? Math.max(0, BOUGH.sink - a!.ai!.timer) / BOUGH.sink : rest > 0.2 ? 1 : 0;
      sunk = back;
      if (back >= 1) f.on = b.visible = false;
    }
    b.rotation.set(0, -f.angle, tilt);
    b.scale.set(Math.max(0.05, long) * (f.reach / BOUGH.length), 1, 1);
    b.position.y = -1.3 * sunk;
  }

  prewarm(on: boolean): void {
    this.thickets.count = on ? 1 : 0;
    this.bough.visible = on;
  }

  dispose(): void {
    for (const u of this.subs) u();
    this.thickets.dispose();
    disposeTree(this.group);
  }
}
