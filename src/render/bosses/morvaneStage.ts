import * as THREE from 'three';
import { BOSS_RULES } from '../../data/balance';
import { getEnemy } from '../../data/enemies';
import { inRingGap } from '../../sim/arena';
import type { AIState } from '../../sim/types';
import type { World } from '../../sim/world';
import { hide } from '../creatures/anatomy';
import { BELL, chain, morvaneParts } from '../creatures/catacombBosses';
import type { CreatureMotion } from '../creatureMotion';
import { disposeTree } from '../dispose';
import type { ModelRig } from '../models';
import { join, noise3, type Vec3 } from '../sculpt';
import type { BossStage, StageTools } from './bossStage';

/**
 * Morvane's bell away from its back, and the water that stands up when the room resonates (docs/enemy-boss-overhaul/
 * MORVANE.md §5). The waves themselves are drawn by render/waves.ts. Everything lies where the hit test struck.
 */
const ID = 'enemy.morvane', CHAIN = BOSS_RULES.morvane.chain, R = BOSS_RULES.morvane.resonance;
const DROP = 0x9fd8e6, PALE = 0xe2f7ff;

/** The bell's flight out and back (s), its size against the one on the back, and how many links the chain is made of. */
export const FLIGHT = { out: 0.1, back: 0.17, scale: 0.78, links: 5 } as const;
/** How high the drawn chain holds the bell (m): in Morvane's keeping it never touches the ground (docs/chronicles, chapter 2). */
const HELD = 1.3;
/** Seconds a ridge of water takes to stand up, stands, and falls. */
export const RIDGE = { rise: 0.07, stand: 0.12, fall: 0.34, cap: 16, tall: 1.7 } as const;

/** How far along its chain the bell is, `t` s after it was let go: 1 at the far end, 0 back in its yoke, below 0 once it is home. */
export function bellAt(t: number): number {
  if (t < FLIGHT.out) return 1 - (1 - t / FLIGHT.out) ** 2;
  const left = CHAIN.back + FLIGHT.back * 0.5 - t;
  return left >= FLIGHT.back ? 1 : left <= 0 ? -1 : 1 - (1 - left / FLIGHT.back) ** 2;
}

/** How high a ridge stands, `t` s after its beat. */
export function ridgeRise(t: number): number {
  if (t <= 0) return 0;
  if (t < RIDGE.rise) { const k = 1 - t / RIDGE.rise; return 1 - k * k; }
  const k = (t - RIDGE.rise - RIDGE.stand) / RIDGE.fall;
  return k <= 0 ? 1 : k >= 1 ? 0 : (1 - k) ** 2;
}

/** The bell leaves the yoke while it is thrown (the clapper stays, bare), and is held still through the hush. */
export function poseMorvane(rig: ModelRig, walk: CreatureMotion | null | undefined, alive: boolean, ai: AIState | null | undefined): void {
  const atk = alive ? ai?.attack : null;
  const away = atk?.kind === 'bellThrow' && ai!.state === 'active' && atk.active - ai!.timer < CHAIN.back + FLIGHT.back * 0.5;
  for (const o of rig.parts.swing.children) if (o !== rig.parts.core) o.visible = !away;
  if (walk) walk.steady = atk?.kind === 'hush' && ai!.state === 'windup';
}

/** A band's worth of standing water, along x from 0 to 1 and 1 wide: one torn swell, dark at its foot, foam where it breaks. */
function ridge(): THREE.BufferGeometry {
  const nx = 110, nz = 10, g = new THREE.PlaneGeometry(1, 1, nx, nz).rotateX(-Math.PI / 2).translate(0.5, 0, 0);
  const at = g.getAttribute('position') as THREE.BufferAttribute, colors = new Float32Array(at.count * 3), c = new THREE.Color();
  const deep = new THREE.Color(0x0f3340), mid = new THREE.Color(0x4fa9b8), foam = new THREE.Color(0xf0fcff);
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i) * 22, z = at.getZ(i) * 2;
    // Spouts stand side by side along the crest, each its own height, and the crest wanders inside the band.
    const spout = 0.5 + 0.5 * Math.sin(x * 4.1 + 1.3 * Math.sin(x * 0.9)), swell = 0.55 + 0.45 * noise3(x * 0.8, 3, 1, 5), off = 0.22 * Math.sin(x * 1.3) + 0.14 * Math.sin(x * 3.1 + 1);
    const body = Math.max(0, 1 - Math.abs(z)) ** 0.5 * Math.exp(-(((z - off) / 0.42) ** 2)), torn = noise3(x * 2.2, z * 2.2, 7, 9);
    const h = body * swell * (0.45 + 0.75 * spout ** 1.6) * (0.75 + 0.5 * torn);
    at.setY(i, h * RIDGE.tall);
    c.copy(deep).lerp(mid, Math.min(1, h * 1.7 + 0.25 * torn)).lerp(foam, Math.min(1, Math.max(0, h * 1.5 - 0.62 + (torn - 0.5) * 0.9)));
    c.toArray(colors, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class MorvaneStage implements BossStage {
  readonly group = new THREE.Group();
  private readonly bell = new THREE.Group();
  private readonly chain: THREE.Mesh;
  private readonly ridges: THREE.InstancedMesh;
  /** Per ridge: x, y, angle, length, seconds since its beat. */
  private readonly live = new Float32Array(RIDGE.cap * 5).fill(1e3);
  private next = 0;
  /** Bands that hum before they stand: x, y, angle, length, seconds left. */
  private readonly humming: Array<{ x: number; y: number; angle: number; length: number; left: number }> = [];
  private readonly throwing = { actor: 0, on: false, t: 0, x: 0, y: 0, angle: 0, length: 1, landed: false };
  private hush = 0;
  private spray = 0;
  private readonly subs: Array<() => void> = [];

  constructor(private readonly tools: StageTools) {
    const def = getEnemy(ID), g = morvaneParts(def.color, def.accent), mat = hide();
    const metal = new THREE.Mesh(g.bell, mat);
    metal.castShadow = true;
    // On its side, mouth first.
    metal.rotation.z = Math.PI / 2;
    this.bell.add(metal);
    this.bell.scale.setScalar(FLIGHT.scale);
    // One length of chain along +x, a meter long; stretched links read as drawn tight.
    this.chain = new THREE.Mesh(join(chain([[0, 0, 0], [0.5, 0, 0], [1, 0, 0]] as Vec3[], 0.138, 0x5a5f68)), mat);
    this.ridges = new THREE.InstancedMesh(ridge(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.86, side: THREE.DoubleSide, depthWrite: false }), RIDGE.cap);
    this.ridges.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ridges.frustumCulled = false;
    this.ridges.count = 0;
    this.bell.visible = this.chain.visible = false;
    this.group.add(this.bell, this.chain, this.ridges);
    const ev = tools.world.events;
    this.subs.push(
      ev.on('bellThrow', (e) => Object.assign(this.throwing, { actor: e.actorId, on: true, t: 0, x: e.x, y: e.y, angle: e.angle, length: e.length, landed: false })),
      ev.on('telegraph', (e) => { if (e.kind === 'line' && e.width === R.band && !e.actorId) this.humming.push({ x: e.x, y: e.y, angle: e.angle, length: e.radius, left: e.duration }); }),
      ev.on('lineStrike', (e) => {
        if (e.by !== ID || e.width !== R.band) return;
        this.live.set([e.x, e.y, e.angle, e.length, 0], this.next * 5);
        this.next = (this.next + 1) % RIDGE.cap;
      }),
      ev.on('hush', (e) => {
        if (e.state === 'still') { this.hush = e.seconds; this.hang(e.x, e.y); }
        else { this.hush = 0; tools.particles.ring(e.x, e.y, 0.6, 1.6, PALE, 40, { out: 7, up: 2.4, life: 0.7, size: 0.16, gravity: 7, drag: 0.8 }, 1.4); }
      }),
      ev.on('bossPhase', () => { this.humming.length = 0; }),
      ev.on('kill', (e) => { if (e.enemyId === ID) this.letGo(e.x, e.y); }),
    );
  }

  /** The hush: the drops in the air stop where they are. */
  private hang(x: number, y: number): void {
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, q = 1.5 + Math.sqrt(Math.random()) * 9;
      this.tools.particles.emit(x + Math.cos(a) * q, y + Math.sin(a) * q, 0.3 + Math.random() * 2.2, 0, 0, 0.5, DROP, this.hush * (0.9 + Math.random() * 0.25), 0.1, 0.07, 0, 3, 1.2);
    }
  }

  /** Its end: the water that held it up comes down as rain, and pale lights go up through it. */
  private letGo(x: number, y: number): void {
    this.humming.length = 0;
    this.hush = 0;
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * Math.PI * 2, q = Math.sqrt(Math.random()) * 4.2, up = i % 4 === 0;
      this.tools.particles.emit(x + Math.cos(a) * q, y + Math.sin(a) * q, up ? 0.3 : 2.5 + Math.random() * 3, 0, 0, up ? 0.8 + Math.random() : -0.5, up ? PALE : DROP, up ? 2.6 : 1.3 + Math.random() * 0.6, up ? 0.18 : 0.12, 0.02, up ? -0.2 : 4.5, up ? 0.3 : 0.1, 1.5);
    }
  }

  update(dt: number, world: World): void {
    let n = 0;
    for (let i = 0; i < RIDGE.cap; i++) {
      const o = i * 5;
      if (this.live[o + 4] > 100) continue;
      const t = (this.live[o + 4] += dt), k = ridgeRise(t);
      if (t > RIDGE.rise + RIDGE.stand + RIDGE.fall) { this.live[o + 4] = 1e3; continue; }
      M.compose(P.set(this.live[o], 0, this.live[o + 1]), Q.setFromAxisAngle(UP, -this.live[o + 2]), S.set(this.live[o + 3], Math.max(0.02, k), R.band));
      this.ridges.setMatrixAt(n++, M);
    }
    this.ridges.count = n;
    if (n) this.ridges.instanceMatrix.needsUpdate = true;
    this.throwBell(dt, world);
    this.water(dt, world);
  }

  /** Drops jump where a band hums, and where a heavy wave passes. */
  private water(dt: number, world: World): void {
    for (let i = this.humming.length - 1; i >= 0; i--) if ((this.humming[i].left -= dt) <= 0) this.humming.splice(i, 1);
    this.spray += dt * 90;
    for (; this.spray >= 1; this.spray--) {
      const pick = Math.random();
      if (this.humming.length) {
        const h = this.humming[Math.floor(pick * this.humming.length)], d = Math.random() * h.length, off = (Math.random() - 0.5) * R.band * 0.85, c = Math.cos(h.angle), s = Math.sin(h.angle);
        this.tools.particles.emit(h.x + c * d - s * off, h.y + s * d + c * off, 0.06, 0, 0, 1.1 + Math.random() * 1.2, DROP, 0.32, 0.09, 0.03, 7, 0.2, 1.2);
      } else if (world.waves.length) {
        const w = world.waves[Math.floor(pick * world.waves.length)], a = Math.random() * Math.PI * 2;
        if (!w.voice || w.voice === 'high' || inRingGap(w, a) || w.radius > w.maxRadius * 0.8) continue;
        const c = Math.cos(a), s = Math.sin(a), r = w.radius + w.width * 0.3;
        this.tools.particles.emit(w.x + c * r, w.y + s * r, 0.1, c * w.speed * 0.6, s * w.speed * 0.6, 1.8 + Math.random() * 1.8, DROP, 0.42, 0.12, 0.03, 8, 0.6, 1.2);
      }
    }
  }

  private throwBell(dt: number, world: World): void {
    const f = this.throwing;
    if (!f.on) return;
    f.t += dt;
    const a = world.actorById(f.actor), k = bellAt(f.t);
    // Home again, or struck down before it was.
    if (k < 0 || !a?.alive || a.ai?.attack?.kind !== 'bellThrow') { f.on = this.bell.visible = this.chain.visible = false; return; }
    const c = Math.cos(f.angle), s = Math.sin(f.angle), far = f.length - 0.7, high = a.def ? BELL[1] * 0.82 : 3;
    const d = far * k, h = HELD + (high - HELD) * (1 - k) ** 1.5;
    if (!f.landed && f.t >= FLIGHT.out) {
      f.landed = true;
      for (let q = 2; q < f.length; q += 1.7) this.tools.threats.scatter('bronze', f.x + c * q, f.y + s * q, 0.26);
      this.tools.particles.burst(f.x + c * far, f.y + s * far, 0.4, DROP, { count: 26, speed: 4, life: 0.5, size: 0.16, gravity: 8, up: 2.5 }, 1.4);
      this.tools.trauma(0.2);
    }
    // The chain stops it before it can touch the floor: it swings there, still sounding, until it is hauled in.
    const rest = Math.max(0, f.t - FLIGHT.out), rock = Math.exp(-rest * 2.2) * Math.sin(rest * 15) * 0.34;
    this.bell.visible = this.chain.visible = true;
    this.bell.position.set(f.x + c * d, h, f.y + s * d);
    this.bell.rotation.set(rock, -f.angle, rock * 0.5, 'YXZ');
    const reach = Math.max(0.2, Math.hypot(d, high - h));
    this.chain.position.set(f.x, high, f.y);
    this.chain.rotation.set(0, -f.angle, -Math.atan2(high - h, d), 'YXZ');
    this.chain.scale.set(reach, 1, 1);
  }

  prewarm(on: boolean): void {
    this.bell.visible = this.chain.visible = on;
    this.ridges.count = on ? 1 : 0;
  }

  dispose(): void {
    for (const u of this.subs) u();
    this.ridges.dispose();
    disposeTree(this.group);
  }
}
