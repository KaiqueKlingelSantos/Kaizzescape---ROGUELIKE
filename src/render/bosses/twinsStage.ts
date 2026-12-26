import * as THREE from 'three';
import { BOSS_RULES } from '../../data/balance';
import type { Actor } from '../../sim/types';
import type { World } from '../../sim/world';
import { finish, strand } from '../creatures/anatomy';
import { ISO } from '../isoCamera';
import { disposeTree } from '../dispose';
import { join } from '../sculpt';
import type { BossStage, StageTools } from './bossStage';

/**
 * The Wax Twins around their bodies (docs/enemy-boss-overhaul/GEMEAS_DE_CERA.md §4): the row of candle flames along a lit
 * wall, the five that count a sister's return, the pool Tallow becomes while she slides, and their two flames going out as one.
 */
const EMBER = 'enemy.wax_ember', TALLOW = 'enemy.wax_tallow', T = BOSS_RULES.waxTwins;
const FIRE = 0xffa24a, GOLD = 0xffe2a0, WAX = 0xe8d6ae, SMOKE = 0x5a5058;

/** Flames that can stand at once, one on each tile of a lit wall, and how tall they stand (m) when lit and as it bursts. */
export const FLAMES = { cap: 96, low: 0.45, tall: 1.5, top: 1.05 } as const;
/** The counting lights stand in a row above the twin that is out, square to the camera: her sister is often in front of her. */
const COUNT = { high: 2.5, apart: 0.44, tall: 0.62, unlit: 0.14 } as const;
const CAMERA_YAW = THREE.MathUtils.degToRad(ISO.yawDeg);
/** Seconds Tallow takes to sink before she slides, and to rise again. */
const SINK = 0.25;

/** Counting lights lit `left` s before a twin that is out comes back: none at first, all of them as it returns. */
export const lightsLit = (left: number): number => Math.min(T.snuffWindow, Math.max(0, Math.floor(T.snuffWindow - left)));

/** One candle flame, 1 m tall, its foot at 0: a drop drawn to a point, a little bent. */
const flame = (): THREE.BufferGeometry => finish(strand([[0, 0, 0], [0.02, 0.22, 0], [-0.02, 0.55, 0.01], [0.05, 1, 0]], [0.06, 0.16, 0.1, 0.004], { sides: 6, rings: 7 }), 0xffffff, 40);
/** Tallow as a pool: a low swell with a thick lip and three folds still sliding over each other. */
const pool = (): THREE.BufferGeometry => {
  const g = new THREE.SphereGeometry(1, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2), at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z), k = 1 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7);
    at.setXYZ(i, x * k, at.getY(i) * (0.34 + 0.1 * Math.sin(r * 11 + a * 2)), z * k);
  }
  return join([finish(g, WAX, 40)]);
};

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

interface Row { tiles: readonly number[]; seconds: number; t: number }

export class TwinsStage implements BossStage {
  readonly group = new THREE.Group();
  private readonly flames: THREE.InstancedMesh;
  private readonly puddle: THREE.Mesh;
  private readonly rows: Row[] = [];
  private readonly out: Actor[] = [];
  private tallow: Actor | null = null;
  private sunk = 0;
  private clock = 0;
  private readonly end = { t: -1, x: 0, y: 0 };
  private last: { x: number; y: number } | null = null;
  private readonly subs: Array<() => void> = [];

  constructor(private readonly tools: StageTools) {
    const { world, particles } = tools, { events } = world;
    this.flames = new THREE.InstancedMesh(flame(), new THREE.MeshBasicMaterial({ color: new THREE.Color(FIRE).multiplyScalar(1.7) }), FLAMES.cap);
    this.flames.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.flames.frustumCulled = false;
    this.flames.count = 0;
    this.puddle = new THREE.Mesh(pool(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }));
    this.puddle.visible = false;
    this.group.add(this.flames, this.puddle);
    this.subs.push(
      events.on('waxLit', (e) => { this.rows.push({ tiles: e.tiles, seconds: e.seconds, t: 0 }); }),
      events.on('lineStrike', (e) => {
        if (e.by !== EMBER) return;
        for (let d = 0.3; d < e.length; d += 0.6) {
          const x = e.x + Math.cos(e.angle) * d, y = e.y + Math.sin(e.angle) * d;
          particles.burst(x, y, 0.7, d % 1.2 < 0.6 ? FIRE : WAX, { count: 5, speed: 3.4, life: 0.5, size: 0.17, gravity: 8, up: 2.4 }, 1.6);
        }
      }),
      events.on('enemyAttack', (e) => { const a = world.actorById(e.actorId); if (a?.def?.id === TALLOW) this.tallow = a; }),
      events.on('twinFlame', (e) => {
        const a = world.actorById(e.actorId), i = a ? this.out.indexOf(a) : -1;
        if (e.relit) { if (i >= 0) this.out.splice(i, 1); } else if (a && i < 0) this.out.push(a);
      }),
      events.on('kill', (e) => {
        if (e.enemyId !== EMBER && e.enemyId !== TALLOW) return;
        this.out.length = 0;
        // The second one: both flames leave from between the two of them.
        if (this.last) Object.assign(this.end, { t: 0, x: (this.last.x + e.x) / 2, y: (this.last.y + e.y) / 2 });
        else this.last = { x: e.x, y: e.y };
      }),
    );
  }

  private stand(n: number, x: number, high: number, y: number, tall: number, seed: number): number {
    if (n >= FLAMES.cap || tall <= 0.02) return n;
    // A candle's own unrest: slow, small, never a blink.
    const sway = Math.sin(this.clock * 5.1 + seed * 2.3);
    M.compose(P.set(x, high, y), Q.setFromAxisAngle(UP, seed * 1.7 + sway * 0.4), S.set(0.8 + tall * 0.35, tall * (1 + 0.08 * sway), 0.8 + tall * 0.35));
    this.flames.setMatrixAt(n, M);
    return n + 1;
  }

  update(dt: number, world: World): void {
    this.clock += dt;
    let n = 0;
    for (let i = this.rows.length - 1; i >= 0; i--) {
      const r = this.rows[i];
      if ((r.t += dt) >= r.seconds) { this.rows.splice(i, 1); continue; }
      const k = r.t / r.seconds, tall = Math.min(1, r.t / 0.12) * (FLAMES.low + (FLAMES.tall - FLAMES.low) * k * k);
      for (const i of r.tiles) n = this.stand(n, (i % world.map.width) + 0.5, FLAMES.top, Math.floor(i / world.map.width) + 0.5, tall * (0.8 + 0.2 * Math.sin(i * 2.1)), i);
    }
    for (const a of this.out) {
      if (!a.alive || a.ai?.state !== 'dormant') continue;
      const lit = lightsLit(a.ai.timer);
      for (let i = 0; i < T.snuffWindow; i++) {
        const side = (i - (T.snuffWindow - 1) / 2) * COUNT.apart;
        n = this.stand(n, a.x + Math.cos(CAMERA_YAW) * side, COUNT.high, a.y - Math.sin(CAMERA_YAW) * side, i < lit ? COUNT.tall : COUNT.unlit, i);
      }
    }
    this.flames.count = n;
    if (n) this.flames.instanceMatrix.needsUpdate = true;
    this.slide(dt);
    this.goOut(dt);
  }

  private slide(dt: number): void {
    const a = this.tallow, ai = a?.ai, surge = a?.alive && ai?.attack?.kind === 'surge';
    const down = !!surge && (ai!.state === 'active' || (ai!.state === 'windup' && ai!.timer < SINK));
    this.sunk = Math.min(1, Math.max(0, this.sunk + (down ? dt : -dt) / SINK));
    this.puddle.visible = this.sunk > 0.02 && !!a;
    if (!this.puddle.visible) return;
    const fast = ai?.state === 'active' ? 1 : 0, k = this.sunk;
    this.puddle.position.set(a!.x, 0.02, a!.y);
    this.puddle.rotation.y = -a!.facing;
    this.puddle.scale.set(k * (1.25 + 0.45 * fast), 0.4 + 0.6 * k, k * (1.25 - 0.15 * fast));
    if (fast) this.tools.particles.emit(a!.x + (Math.random() - 0.5) * 1.4, a!.y + (Math.random() - 0.5) * 1.4, 0.12, 0, 0, 0.6, WAX, 0.55, 0.24, 0.05, 3, 0.5, 0.9);
  }

  /** They swore not to go out one before the other: two flames wind upward about each other and end at the same height. */
  private goOut(dt: number): void {
    const e = this.end;
    if (e.t < 0) return;
    const before = e.t;
    e.t += dt;
    const steps = Math.max(1, Math.round(dt * 90));
    for (let i = 0; i < steps; i++) {
      const t = before + (dt * (i + 1)) / steps;
      if (t > 1.7) break;
      const k = t / 1.7, r = 0.95 * (1 - k) ** 0.7, ang = t * 6.4;
      for (const s of [0, Math.PI]) this.tools.particles.emit(e.x + Math.cos(ang + s) * r, e.y + Math.sin(ang + s) * r, 0.7 + 2.9 * k, 0, 0, 0.25, s ? GOLD : FIRE, 0.6, 0.24 - 0.1 * k, 0.03, -0.2, 0.3, 2);
    }
    if (before < 1.7 && e.t >= 1.7) {
      this.tools.particles.burst(e.x, e.y, 3.6, GOLD, { count: 16, speed: 1.3, life: 0.7, size: 0.13, drag: 2 }, 1.8);
      for (let i = 0; i < 14; i++) this.tools.particles.emit(e.x + (Math.random() - 0.5) * 0.3, e.y + (Math.random() - 0.5) * 0.3, 3.6, 0, 0, 0.5 + Math.random() * 0.7, SMOKE, 1.8, 0.26, 0.5, -0.2, 0.4, 0.6);
      e.t = -1;
    }
  }

  prewarm(on: boolean): void {
    this.flames.count = on ? 1 : 0;
    this.puddle.visible = on;
  }

  dispose(): void {
    for (const u of this.subs) u();
    this.flames.dispose();
    disposeTree(this.group);
  }
}
