import * as THREE from 'three';
import { BOSS_RULES } from '../../data/balance';
import type { Actor } from '../../sim/types';
import type { World } from '../../sim/world';
import { join } from '../sculpt';
import { finish, strand } from '../creatures/anatomy';
import { ISO } from '../isoCamera';
import { disposeTree } from '../dispose';
import type { BossStage, StageTools } from './bossStage';

/**
 * Lady Hemora's duel around her body (docs/enemy-boss-overhaul/HEMORA.md §4): rain that falls only where it hurts, nine
 * lit blades behind her that go out one by one, the pale blade she holds upright in guard, and the flash of a parried blow.
 */
const ID = 'enemy.hemora', WATCHES = BOSS_RULES.hemora.watches.score.length;
const STEEL = 0xe6ecff, BLOOD = 0xb0162c, ROSE = 0xff9db0, ASH = 0xf0c8cc;

/** Streaks in the air at once, how high they start (m) and how fast they fall (m/s). */
export const RAIN = { drops: 220, top: 5, speed: 17 } as const;
/** The fan of blades: its spread (rad), how high and how far behind her it stands (m), and seconds for one to stand up or go out. */
export const FAN = { spread: 2.5, high: 2.3, behind: 0.55, out: 0.95, time: 0.22 } as const;

/** Where blade `i` of the fan lies: 0 is straight up, the ends lie nearly flat. They go out from the ends inward, the middle one last. */
export const bladeAngle = (i: number): number => (i / (WATCHES - 1) - 0.5) * FAN.spread;
/** The order they go out in: `left` blows to go keeps the `left` blades nearest the middle. */
export const bladeRank = (i: number): number => { const d = i - (WATCHES - 1) / 2; return Math.abs(d) * 2 - (d > 0 ? 1 : 0); };

/** One slim blade, 1.5 m, point up, with its small guard. */
const blade = (): THREE.BufferGeometry => join([
  finish(strand([[0, 0.16, 0], [0, 0.8, 0], [0, 1.5, 0]], [0.055, 0.045, 0.004], { sides: 4, rings: 2, flat: 0.4 }), 0xffffff, 20),
  finish(strand([[-0.17, 0.14, 0], [0, 0.17, 0], [0.17, 0.14, 0]], [0.012, 0.03, 0.012], { sides: 4, rings: 2 }), 0xffffff, 40),
  finish(strand([[0, -0.08, 0], [0, 0.15, 0]], [0.03, 0.022], { sides: 4, rings: 1 }), 0xffffff, 40),
]);

const CAMERA_YAW = THREE.MathUtils.degToRad(ISO.yawDeg);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), LEAN = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, 1);

export class HemoraStage implements BossStage {
  readonly group = new THREE.Group();
  private readonly blades: THREE.InstancedMesh;
  private readonly streaks: THREE.InstancedMesh;
  /** Per streak: x, y, how high. */
  private readonly drops = new Float32Array(RAIN.drops * 3);
  private readonly lit = new Float32Array(WATCHES);
  private held = 0;
  private boss: Actor | null = null;
  private left = 0;
  private falling = 0;
  /** Seconds since she fell, and how many of her nine lights have gone up. */
  private readonly end = { t: -1, x: 0, y: 0, risen: 0 };
  private readonly subs: Array<() => void> = [];

  constructor(private readonly tools: StageTools) {
    const { events } = tools.world;
    this.blades = new THREE.InstancedMesh(blade(), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.15, 1.3) }), WATCHES + 1);
    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 1.5, 0.055), new THREE.MeshBasicMaterial({ color: 0xe0284a, transparent: true, opacity: 0.85, depthWrite: false }), RAIN.drops);
    for (const m of [this.blades, this.streaks]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
    }
    this.subs.push(
      events.on('enemyAttack', (e) => { const a = tools.world.actorById(e.actorId); if (a?.def?.id === ID) { this.boss = a; if (e.kind === 'watches') this.left = WATCHES; } }),
      events.on('watch', (e) => { this.left = e.left; }),
      events.on('stagger', (e) => { if (e.actorId === this.boss?.id) this.left = 0; }),
      events.on('bloodRain', (e) => {
        const begins = e.seconds > 0 && !this.falling;
        this.falling = e.seconds;
        if (begins) for (let i = 0; i < RAIN.drops; i++) this.place(i, Math.random() * RAIN.top);
      }),
      events.on('parried', (e) => {
        const c = Math.cos(e.angle), s = Math.sin(e.angle);
        // Struck steel: a cold spray across the blade, and a line of light along it.
        for (let i = 0; i < 22; i++) {
          const side = (Math.random() - 0.5) * 9, out = 1.5 + Math.random() * 4;
          tools.particles.emit(e.x, e.y, 1.7, c * out - s * side, s * out + c * side, 1 + Math.random() * 3, i % 3 ? STEEL : ROSE, 0.28 + Math.random() * 0.18, 0.13, 0, 9, 2.4, 2.2);
        }
        for (let i = 0; i < 9; i++) tools.particles.emit(e.x, e.y, 0.9 + i * 0.24, 0, 0, 0, STEEL, 0.2, 0.2, 0.02, 0, 0, 2);
        tools.trauma(0.14);
      }),
      events.on('kill', (e) => { if (e.enemyId === ID) { this.left = 0; Object.assign(this.end, { t: 0, x: e.x, y: e.y, risen: 0 }); } }),
    );
  }

  /** A streak falls somewhere in the room outside the dry circle. */
  private place(i: number, high: number): void {
    const r = this.tools.world.rain, [x0, y0, x1, y1] = r.within, dry = BOSS_RULES.hemora.rain.radius + 0.1;
    let x = 0, y = 0;
    for (let tries = 0; tries < 12; tries++) {
      x = x0 + 0.3 + Math.random() * (x1 - x0 - 0.6);
      y = y0 + 0.3 + Math.random() * (y1 - y0 - 0.6);
      if (Math.hypot(x - r.x, y - r.y) > dry) break;
    }
    this.drops.set([x, y, high], i * 3);
  }

  update(dt: number, world: World): void {
    this.rain(dt, world);
    this.fan(dt);
    this.relieved(dt);
  }

  private rain(dt: number, world: World): void {
    if (this.falling > 0) this.falling = world.rain.left > 0 ? this.falling : 0;
    let n = 0;
    if (this.falling > 0) for (let i = 0; i < RAIN.drops; i++) {
      const o = i * 3, high = (this.drops[o + 2] -= RAIN.speed * dt);
      if (high <= 0.1) {
        if (i % 2 === 0) for (let k = 0; k < 2; k++) this.tools.particles.emit(this.drops[o], this.drops[o + 1], 0.08, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 1.2 + Math.random(), BLOOD, 0.24, 0.09, 0.02, 9, 0.5, 1.3);
        this.place(i, RAIN.top * (0.75 + Math.random() * 0.25));
        continue;
      }
      M.makeTranslation(this.drops[o], high, this.drops[o + 1]);
      this.streaks.setMatrixAt(n++, M);
    }
    this.streaks.count = n;
    if (n) this.streaks.instanceMatrix.needsUpdate = true;
  }

  /** They stand up from the middle outward while she opens her arms, and go out from the ends inward. */
  private fan(dt: number): void {
    const a = this.boss;
    if (a && !a.alive) this.left = 0;
    let n = 0;
    if (a) {
      // Open toward the camera whichever way she turns: these are for counting.
      const c = Math.sin(CAMERA_YAW), s = Math.cos(CAMERA_YAW), warning = a.ai?.attack?.kind === 'watches' && a.ai.state === 'windup' ? 1 - a.ai.timer / a.ai.attack.telegraph : 1;
      Q.setFromAxisAngle(UP, CAMERA_YAW);
      for (let i = 0; i < WATCHES; i++) {
        const rank = bladeRank(i), on = rank < this.left && rank < warning * 1.25 * WATCHES, was = this.lit[i];
        const k = (this.lit[i] = Math.min(1, Math.max(0, was + (on ? dt : -dt) / FAN.time)));
        if (k <= 0) continue;
        const ang = bladeAngle(i), side = Math.sin(ang) * FAN.out, high = FAN.high + Math.cos(ang) * FAN.out * 0.8;
        P.set(a.x - c * FAN.behind + s * side, high, a.y - s * FAN.behind - c * side);
        if (!on && was >= 1) this.tools.particles.burst(P.x, P.z, high + 0.6, STEEL, { count: 7, speed: 2.4, life: 0.4, size: 0.12, gravity: 5, up: 1 }, 1.8);
        LEAN.setFromAxisAngle(AHEAD, -ang).premultiply(Q);
        M.compose(P, LEAN, S.set(k, k * k * (3 - 2 * k), k));
        this.blades.setMatrixAt(n++, M);
      }
    }
    // The one she holds: upright before her for as long as she would turn a blow aside.
    const up = a?.alive && a.ai?.attack?.kind === 'guard' && (a.ai.state === 'active' || (a.ai.state === 'windup' && a.ai.timer < 0.2));
    this.held = Math.min(1, Math.max(0, this.held + (up ? dt : -dt) / 0.12));
    if (a && this.held > 0) {
      P.set(a.x + Math.cos(a.facing) * 1.25, 1, a.y + Math.sin(a.facing) * 1.25);
      M.compose(P, Q.setFromAxisAngle(UP, Math.PI / 2 - a.facing), S.set(1.8, 1.9 * this.held, 1.8));
      this.blades.setMatrixAt(n++, M);
    }
    this.blades.count = n;
    if (n) this.blades.instanceMatrix.needsUpdate = true;
  }

  /** Her end: the nine watches go up from her one after another, like lamps being relieved. */
  private relieved(dt: number): void {
    const e = this.end;
    if (e.t < 0) return;
    e.t += dt;
    while (e.risen < WATCHES && e.t > 0.35 + e.risen * 0.11) {
      const ang = (e.risen / WATCHES) * Math.PI * 2;
      for (let i = 0; i < 7; i++) this.tools.particles.emit(e.x + Math.cos(ang) * 1.7, e.y + Math.sin(ang) * 1.7, 0.3 + i * 0.13, 0, 0, 1.5 + i * 0.13, i < 5 ? ASH : STEEL, 1.7, 0.12 + i * 0.03, 0.02, -0.3, 0.2, 1.7);
      e.risen++;
    }
    if (e.risen >= WATCHES) e.t = -1;
  }

  prewarm(on: boolean): void {
    this.blades.count = this.streaks.count = on ? 1 : 0;
  }

  dispose(): void {
    for (const u of this.subs) u();
    this.blades.dispose();
    this.streaks.dispose();
    disposeTree(this.group);
  }
}
