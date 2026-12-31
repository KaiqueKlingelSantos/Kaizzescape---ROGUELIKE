import * as THREE from 'three';
import { ELEMENTS, type ElementId } from '../../data/elements';
import type { Actor } from '../../sim/types';
import type { World } from '../../sim/world';
import { ISO } from '../isoCamera';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { disposeTree } from '../dispose';
import type { BossStage, StageTools } from './bossStage';

/**
 * What Your Echo keeps of the player (docs/enemy-boss-overhaul/SEU_ECO.md §4): the prints of the way they came, lit one by
 * one before it runs them; a shade of them wherever they threw from; and, at the end, a door of light it walks out by.
 */
const ID = 'enemy.echo', PALE = 0xc8b0ff;
const PRINTS = { cap: 96, stride: 0.62, apart: 0.15, long: 0.17, wide: 0.075 } as const;
const SHADES = 16;
/** What it leaves behind while it runs or dashes: one of itself every so many meters, for so long. */
const GHOST = { every: 0.9, life: 0.34, alpha: 0.55 } as const;
/** Seconds a shade takes to stand up, to go after it has thrown, and to come apart. */
const RISE = 0.28, SPENT = 0.4;
/** The door: how far off, its size, how wide it swings (rad), and when it stands, is open, is reached, has shut and is gone (s). */
const DOOR = { off: 3.4, width: 1.1, height: 2.2, post: 0.16, swing: 1.9, stands: 0.35, open: 0.75, reach: 2.2, shut: 2.75, gone: 3.2 } as const;

const ease = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** One foot: a sole and a heel, lying flat, toes along x. */
const print = (): THREE.BufferGeometry => {
  const at: number[] = [], add = (cx: number, rx: number, rz: number): void => {
    for (let i = 0; i < 10; i++) for (const a of [null, ((i + 1) / 10) * Math.PI * 2, (i / 10) * Math.PI * 2]) at.push(cx + (a === null ? 0 : Math.cos(a) * rx), 0, a === null ? 0 : Math.sin(a) * rz);
  };
  add(PRINTS.long * 0.35, PRINTS.long * 0.62, PRINTS.wide);
  add(-PRINTS.long * 0.72, PRINTS.long * 0.3, PRINTS.wide * 0.8);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  return g;
};

/** Dark within, its edge in the color it threw; `aShow`: how much of it is there, from the feet up, and how bright the edge. */
const SHADE = new THREE.ShaderMaterial({
  transparent: true,
  vertexShader: `attribute vec3 aShow;
varying vec3 vN; varying vec3 vV; varying vec3 vC; varying vec3 vShow; varying float vH;
void main() {
  vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal);
  vV = normalize(-p.xyz);
  vC = instanceColor;
  vShow = aShow;
  vH = position.y;
  gl_Position = projectionMatrix * p;
}`,
  fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vC; varying vec3 vShow; varying float vH;
void main() {
  float line = vShow.x * 2.6 + 0.06 * sin(vH * 31.0);
  if (vH > line) discard;
  float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.7);
  float lip = smoothstep(0.16, 0.0, line - vH) * step(vShow.x, 0.99);
  vec3 c = mix(vec3(0.035, 0.028, 0.075), vC * (0.75 + vShow.y), edge) + vC * lip * 1.4;
  gl_FragColor = vec4(c, (0.62 + 0.38 * max(edge, lip)) * vShow.z);
}`,
});

/** The frame and, apart, the leaf hung on its left post: both stand on the ground and face +z. */
const doorFrame = (): THREE.BufferGeometry => {
  const { width: w, height: h, post: t } = DOOR, box = (sx: number, sy: number, x: number, y: number): THREE.BufferGeometry => new THREE.BoxGeometry(sx, sy, t).translate(x, y, 0);
  return mergeGeometries([box(t, h, -(w + t) / 2, h / 2), box(t, h, (w + t) / 2, h / 2), box(w + t * 3, t, 0, h + t / 2), box(w + t * 2, 0.06, 0, 0.03)]);
};
const doorLeaf = (): THREE.BufferGeometry => {
  const { width: w, height: h } = DOOR, panel = (y: number, sy: number): THREE.BufferGeometry => new THREE.BoxGeometry(w * 0.66, sy, 0.13).translate(w / 2, y, 0);
  return mergeGeometries([new THREE.BoxGeometry(w, h, 0.08).translate(w / 2, h / 2, 0), panel(h * 0.27, h * 0.36), panel(h * 0.73, h * 0.36)]);
};
/** The light behind it: standing in the frame, and lying on the ground before it. */
const doorLight = (): THREE.BufferGeometry => {
  const { width: w, height: h } = DOOR, floor = new THREE.PlaneGeometry(w, 2.6, 1, 1), at = floor.getAttribute('position');
  for (let i = 0; i < at.count; i++) if (at.getY(i) < 0) at.setX(i, at.getX(i) * 2.1);
  return mergeGeometries([new THREE.PlaneGeometry(w, h).translate(0, h / 2, -0.04), floor.rotateX(-Math.PI / 2).translate(0, 0.06, 1.3)]);
};
const LIGHT = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uOpen: { value: 0 } },
  vertexShader: 'varying vec2 vUv; varying float vLies; void main() { vUv = uv; vLies = normal.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vUv; varying float vLies; uniform float uOpen;
void main() {
  float side = 1.0 - pow(abs(vUv.x - 0.5) * 2.0, 3.0);
  float stands = 0.34 + 0.34 * (1.0 - vUv.y), lies = pow(vUv.y, 1.6) * side * 0.5;
  // It comes in from the side the leaf leaves free.
  float free = smoothstep(1.0 - uOpen - 0.08, 1.0 - uOpen + 0.08, vUv.x);
  gl_FragColor = vec4(vec3(1.0, 0.76, 0.42), mix(stands, lies, step(0.5, vLies)) * free * min(1.0, uOpen * 3.0));
}`,
});

/** Shared by every visit: a shader let go with its floor comes back as a new program, and programs are kept for good. */
const KEPT: ReadonlySet<THREE.Material> = new Set([SHADE, LIGHT]);

interface Shade { x: number; y: number; turn: number; color: THREE.Color; t: number; aim: number; gone: number; fades: number }
interface Foot { x: number; y: number; yaw: number; d: number }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();

/** Feet either side of a way of corners (x, y), one every stride. */
export function feetAlong(path: readonly number[], first = 0): Foot[] {
  const out: Foot[] = [];
  let walked = 0, next = PRINTS.stride * 0.5, side = 1;
  for (let i = 2; i < path.length; i += 2) {
    const x = path[i - 2], y = path[i - 1], dx = path[i] - x, dy = path[i + 1] - y, len = Math.hypot(dx, dy);
    if (len < 1e-4) continue;
    for (; next <= walked + len && out.length < PRINTS.cap; next += PRINTS.stride, side = -side) {
      const k = (next - walked) / len;
      out.push({ x: x + dx * k - (dy / len) * PRINTS.apart * side, y: y + dy * k + (dx / len) * PRINTS.apart * side, yaw: -Math.atan2(dy, dx), d: first + next });
    }
    walked += len;
  }
  return out;
}

export class EchoStage implements BossStage {
  readonly group = new THREE.Group();
  private readonly prints: THREE.InstancedMesh;
  private shades: THREE.InstancedMesh | null = null;
  private show: THREE.InstancedBufferAttribute | null = null;
  private readonly door = new THREE.Group();
  private readonly leaf: THREE.Mesh;
  private readonly light: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly ghosts: Array<{ x: number; y: number; turn: number; t: number }> = Array.from({ length: SHADES - 6 }, () => ({ x: 0, y: 0, turn: 0, t: GHOST.life }));
  private nextGhost = 0;
  private readonly lastGhost = { x: 0, y: 0 };
  private readonly raised: Array<Shade | null> = [];
  private feet: Foot[] = [];
  /** Seconds since the way was shown, the seconds it warns, and since the run ended (-1: not yet). */
  private walk = { t: 0, warn: 1, over: -1 };
  private boss: Actor | null = null;
  private end = -1;
  private readonly subs: Array<() => void> = [];

  constructor(private readonly tools: StageTools) {
    const { events } = tools.world;
    this.prints = new THREE.InstancedMesh(print(), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), PRINTS.cap);
    this.prints.setColorAt(0, C.setHex(PALE));
    this.prints.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.prints.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.prints.count = 0;
    this.prints.frustumCulled = false;
    const wood = new THREE.MeshStandardMaterial({ color: 0x3a3054, roughness: 0.75, emissive: PALE, emissiveIntensity: 0.05 });
    this.leaf = new THREE.Mesh(doorLeaf(), wood);
    this.leaf.position.x = -DOOR.width / 2;
    this.light = new THREE.Mesh(doorLight(), LIGHT);
    this.door.add(new THREE.Mesh(doorFrame(), wood), this.leaf, this.light);
    this.door.visible = false;
    this.group.add(this.prints, this.door);
    this.subs.push(
      events.on('steps', (e) => {
        if (e.state === 'gone') { this.feet = feetAlong(e.path); this.walk = { t: 0, warn: e.seconds, over: -1 }; }
        else if (e.state === 'end' || e.state === 'stopped') this.walk.over = 0;
        tools.particles.burst(e.x, e.y, 0.8, PALE, { count: 14, speed: 1.8, life: 0.4, size: 0.18, drag: 3, spread: 0.6 }, 1.3);
      }),
      events.on('hands', (e) => {
        if (e.state === 'raised') this.raised[e.index] = { x: e.x, y: e.y, turn: e.angle, color: tint(e.element), t: 0, aim: 0, gone: -1, fades: SPENT };
        const s = this.raised[e.index];
        if (!s || e.state === 'raised') return;
        if (e.state === 'aims') { s.turn = e.angle; s.aim = 1e-3; return; }
        s.gone = 0;
        s.fades = e.state === 'broken' ? 0.14 : SPENT;
        if (e.state === 'broken') tools.particles.burst(e.x, e.y, 1, s.color.getHex(), { count: 26, speed: 3.4, life: 0.5, size: 0.16, drag: 3, up: 1.5, spread: 0.8 }, 1.5);
      }),
      events.on('kill', (e) => { if (e.enemyId === ID) this.leave(e.x, e.y); }),
    );
  }

  /** The door stands on the far side of it from the player, the prints going there. */
  private leave(x: number, y: number): void {
    const { player: p, map } = this.tools.world;
    let ang = Math.atan2(y - p.y, x - p.x);
    for (let k = 0; k < 8 && !map.circleFree(x + Math.cos(ang) * DOOR.off, y + Math.sin(ang) * DOOR.off, 0.6, map.walkablePredicate); k++) ang += (k % 2 ? -1 : 1) * (k + 1) * (Math.PI / 4);
    const tx = x + Math.cos(ang) * DOOR.off, ty = y + Math.sin(ang) * DOOR.off;
    this.feet = feetAlong([x, y, tx, ty]);
    this.door.position.set(tx, 0, ty);
    // It faces the player's eyes, wherever it stands.
    this.door.rotation.y = THREE.MathUtils.degToRad(ISO.yawDeg - 18);
    this.end = 0;
  }

  update(dt: number, world: World): void {
    if (!this.boss?.alive) this.boss = world.actors.find((a) => a.alive && a.def?.id === ID) ?? null;
    this.walks(dt);
    this.trail(dt);
    this.stand(dt);
    this.goes(dt);
  }

  /** Prints light up in the order they were made; the ones it has run over go out. */
  private walks(dt: number): void {
    let n = 0;
    const w = this.walk, last = this.feet.length ? this.feet[this.feet.length - 1].d : 0;
    if (this.feet.length) {
      w.t += dt;
      if (w.over >= 0) w.over += dt;
      const ending = this.end >= 0, run = ending ? 0 : (this.boss?.rule?.echo?.steps?.run ?? -1), lit = ending ? ((this.end - DOOR.open) / (DOOR.reach - DOOR.open)) * last : (w.t / (w.warn * 0.8)) * last;
      const left = ending ? 1 - ease((this.end - DOOR.reach) / 0.7) : w.over >= 0 ? 1 - w.over / 0.5 : 1;
      if (left <= 0) this.feet = [];
      for (const f of this.feet) {
        if (f.d > lit) break;
        const fresh = Math.max(0, 1 - (lit - f.d) / 1.4), behind = run > f.d ? Math.max(0, 1 - (run - f.d) / 3) : 1, k = left * behind;
        if (k <= 0.02) continue;
        this.prints.setMatrixAt(n, M.compose(P.set(f.x, 0.05, f.y), Q.setFromAxisAngle(UP, f.yaw), S.set(1 + 0.25 * fresh, 1, 1 + 0.25 * fresh)));
        this.prints.setColorAt(n++, C.setHex(PALE).multiplyScalar((0.75 + 1.3 * fresh) * k));
      }
    }
    this.prints.count = n;
    if (n) this.prints.instanceMatrix.needsUpdate = this.prints.instanceColor!.needsUpdate = true;
  }

  /** Running, lunging or dashing, it leaves itself behind for a moment. */
  private trail(dt: number): void {
    for (const g of this.ghosts) g.t += dt;
    const a = this.boss, e = a?.rule?.echo;
    if (!a?.alive || !(a.ai?.state === 'dash' || e?.lunge || (e?.steps?.run ?? -1) > 0)) return;
    const l = this.lastGhost, far = Math.hypot(a.x - l.x, a.y - l.y);
    if (far < GHOST.every) return;
    l.x = a.x; l.y = a.y;
    const g = this.ghosts[this.nextGhost++ % this.ghosts.length];
    g.x = a.x; g.y = a.y; g.turn = a.facing; g.t = 0;
  }

  private stand(dt: number): void {
    const m = this.shades;
    if (!m) return;
    let n = 0;
    for (let i = 0; i < this.raised.length; i++) {
      const s = this.raised[i];
      if (!s) continue;
      s.t += dt;
      if (s.aim > 0) s.aim += dt;
      if (s.gone >= 0 && (s.gone += dt) >= s.fades) { this.raised[i] = null; continue; }
      const there = s.gone >= 0 ? 1 - s.gone / s.fades : ease(s.t / RISE);
      m.setMatrixAt(n, M.compose(P.set(s.x, 0, s.y), Q.setFromAxisAngle(UP, Math.PI / 2 - s.turn), S.setScalar(1)));
      m.setColorAt(n, s.color);
      this.show!.setXYZ(n++, there, s.gone >= 0 ? 1.6 * (1 - s.gone / s.fades) : s.aim > 0 ? 0.5 + 1.1 * Math.min(1, s.aim / 0.4) : 0.2, 1);
    }
    for (const g of this.ghosts) {
      if (g.t >= GHOST.life) continue;
      const left = 1 - g.t / GHOST.life;
      m.setMatrixAt(n, M.compose(P.set(g.x, 0, g.y), Q.setFromAxisAngle(UP, Math.PI / 2 - g.turn), S.setScalar(1)));
      m.setColorAt(n, C.setHex(PALE));
      this.show!.setXYZ(n++, 1, 0.4 * left, GHOST.alpha * left);
    }
    m.count = n;
    if (n) m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = this.show!.needsUpdate = true;
  }

  private goes(dt: number): void {
    if (this.end < 0) return;
    this.end += dt;
    const t = this.end, stands = ease(t / DOOR.stands) * (1 - ease((t - DOOR.shut) / (DOOR.gone - DOOR.shut)));
    const ajar = ease((t - DOOR.stands) / (DOOR.open - DOOR.stands)) * (1 - ease((t - DOOR.reach) / (DOOR.shut - DOOR.reach)));
    this.door.visible = stands > 0.004;
    this.door.scale.y = Math.max(0.01, stands);
    this.leaf.rotation.y = -DOOR.swing * ajar;
    this.light.material.uniforms.uOpen.value = ajar;
    if (t >= DOOR.gone) { this.end = -1; this.door.visible = false; }
  }

  prewarm(on: boolean): void {
    // The hero's file is loaded by now: the shade is cast from it once, behind the loading screen.
    if (on && !this.shades) {
      const g = this.tools.shade();
      this.show = new THREE.InstancedBufferAttribute(new Float32Array(SHADES * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      g.setAttribute('aShow', this.show);
      this.shades = new THREE.InstancedMesh(g, SHADE, SHADES);
      this.shades.setColorAt(0, C.setHex(PALE));
      this.shades.frustumCulled = false;
      this.group.add(this.shades);
    }
    this.prints.count = on ? 1 : 0;
    if (this.shades) this.shades.count = on ? 1 : 0;
    this.door.visible = on;
  }

  dispose(): void {
    for (const u of this.subs) u();
    this.prints.dispose();
    this.shades?.dispose();
    disposeTree(this.group, KEPT);
  }
}

const tint = (element: ElementId | null): THREE.Color => new THREE.Color(element ? ELEMENTS[element].color : PALE);
