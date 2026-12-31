import * as THREE from 'three';
import { DUST } from '../data/blastVfx';
import { BOLT, BOLT_BUILD, type BoltBuild } from '../data/boltVfx';
import { COMBAT } from '../data/balance';
import { TEAM_ENEMY, type Projectile } from '../sim/types';
import type { World } from '../sim/world';
import { BOLT_FRAG, BOLT_VERT } from './boltShapes';
import { dressLooks, kinNumber, leadNumber, lookTexture } from './lookTexture';
import { SHAPE, type ParticleSystem } from './particles';

/**
 * The player's shots and orbiting blades (docs/combat-overhaul/COMBAT_ART_DIRECTION.md): one instanced draw for the bodies,
 * their tails, the light on the floor and the way each one ends. The simulation is only read. Nothing is allocated per frame.
 */
const HEIGHT = 0.95;
/** A familiar floats over the hero's shoulder: how high (m) and how big. */
const FAMILIAR = { height: 1.5, radius: 0.2, bob: 0.15 } as const;
const COLUMNS = 7;
const CAP = COMBAT.globalProjectileCap + COMBAT.orbitalCap + BOLT.end.cap + 16;

/** A strip along the flight (x from 0 to 1, y from −1 to 1) and, marked by z = 1, the sheet of light on the floor. */
function sheetGeometry(): THREE.InstancedBufferGeometry {
  const at: number[] = [], index: number[] = [];
  for (const y of [-1, 1]) for (const x of [0, 1]) at.push(x, y, 1);
  index.push(0, 1, 2, 1, 3, 2);
  for (let c = 0; c <= COLUMNS; c++) at.push(c / COLUMNS, -1, 0, c / COLUMNS, 1, 0);
  for (let c = 0; c < COLUMNS; c++) { const i = 4 + c * 2; index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}

/** What was last seen in one slot of the simulation's pool: enough to draw its end after the slot is empty or reused. */
interface Seen { id: number; x: number; y: number; angle: number; velocity: number; bend: number; life: number; run: number; dust: number; radius: number; matter: number; kin: number; returning: boolean }
interface Ending { t: number; x: number; y: number; angle: number; size: number; matter: number; kin: number; seed: number }

const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const seedOf = (id: number): number => (id * 7.31) % 40;

export class BoltView {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly at = new Float32Array(CAP * 3);
  private readonly flight = new Float32Array(CAP * 4);
  private readonly look = new Float32Array(CAP * 4);
  private readonly state = new Float32Array(CAP * 4);
  private readonly parts: THREE.InstancedBufferAttribute[];
  private readonly seen: Seen[] = [];
  private readonly ends: Ending[] = Array.from({ length: BOLT.end.cap }, () => ({ t: 1, x: 0, y: 0, angle: 0, size: 0, matter: 0, kin: 0, seed: 0 }));
  private readonly looks = lookTexture();
  private readonly drift: Array<{ id: number; x: number; y: number; angle: number; way: number }> = [];
  private n = 0;
  private calm = false;

  constructor(private readonly particles: ParticleSystem) {
    const g = sheetGeometry();
    this.parts = ([['aAt', this.at, 3], ['aFlight', this.flight, 4], ['aLook', this.look, 4], ['aState', this.state, 4]] as const).map(([name, array, size]) => {
      const a = new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: BOLT_VERT, fragmentShader: BOLT_FRAG, uniforms: { uTime: { value: 0 }, uJump: { value: 12 }, uLooks: { value: this.looks } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.group.add(this.mesh);
    this.dress();
  }

  /** Calmer light and slower sparks: the shapes stay. */
  set reduceFlashing(on: boolean) {
    if (on === this.calm) return;
    this.calm = on;
    this.dress();
  }

  /** Ends still on screen. */
  get ending(): number {
    let n = 0;
    for (const e of this.ends) if (e.t < 1) n++;
    return n;
  }

  private dress(): void {
    dressLooks(this.looks, this.calm ? BOLT.hdr.reduced : BOLT.hdr.hot, this.calm ? 0.9 : 1.1);
    this.mesh.material.uniforms.uJump.value = this.calm ? 3 : 12;
  }

  private push(x: number, y: number, angle: number, bend: number, tail: number, build: number, matter: number, kin: number, seed: number, radius: number, run: number, end: number, fade: number, height = HEIGHT): void {
    if (this.n >= CAP) return;
    const i3 = this.n * 3, i4 = this.n++ * 4;
    this.at[i3] = x; this.at[i3 + 1] = height; this.at[i3 + 2] = y;
    this.flight[i4] = Math.cos(angle); this.flight[i4 + 1] = Math.sin(angle); this.flight[i4 + 2] = bend; this.flight[i4 + 3] = tail;
    this.look[i4] = build; this.look[i4 + 1] = matter; this.look[i4 + 2] = kin; this.look[i4 + 3] = seed;
    this.state[i4] = radius; this.state[i4 + 1] = run; this.state[i4 + 2] = end; this.state[i4 + 3] = fade;
  }

  /** The end of a shot at (x, y), flying toward `angle`; `k` shrinks it. The oldest gives way when all are in use. */
  private finish(x: number, y: number, angle: number, radius: number, matter: number, kin: number, k: number): void {
    let e = this.ends[0];
    for (const o of this.ends) if (o.t > e.t) e = o;
    e.t = 0; e.x = x; e.y = y; e.angle = angle; e.matter = matter; e.kin = kin; e.seed = Math.random() * 40;
    e.size = (BOLT.end.base + radius * BOLT.end.perRadius) * k;
  }

  private gone(s: Seen, world: World): void {
    // A blade that came back to the hand is caught, not broken.
    const caught = s.returning && Math.hypot(world.player.x - s.x, world.player.y - s.y) < 1.2;
    if (!caught) this.finish(s.x, s.y, s.angle, s.radius, s.matter, s.kin, s.life <= 0.035 ? BOLT.end.spent : 1);
    s.id = 0;
  }

  private shot(p: Projectile, s: Seen, dt: number): void {
    const heavy = p.shape === 'heavyOrb', velocity = Math.atan2(p.vy, p.vx);
    if (s.id !== p.id) {
      s.id = p.id; s.x = p.x; s.y = p.y; s.angle = s.velocity = velocity; s.bend = 0; s.life = p.life; s.run = 0; s.dust = 0; s.radius = p.radius;
      s.matter = leadNumber(p.packet.elements); s.kin = kinNumber(p.packet.elements);
    }
    s.returning = p.boomerang && p.returning;
    const dx = p.x - s.x, dy = p.y - s.y, way = Math.hypot(dx, dy);
    if (way > 1e-4) {
      if (Math.abs(wrap(velocity - s.velocity)) > BOLT.ricochet) {
        // It turned on a wall (or in the air, a blade): the old tail is not dragged around the corner.
        // A blade turns by itself at half its life; before that, it met a wall.
        if (!p.boomerang || s.life > p.maxLife * 0.5 + 0.02) this.finish(s.x, s.y, s.angle, s.radius, s.matter, s.kin, 0.6);
        s.angle = velocity; s.bend = 0; s.run = 0;
      } else {
        const heading = Math.atan2(dy, dx), curl = wrap(heading - s.angle) / (2 * way);
        s.bend += (Math.max(-BOLT.bend.max, Math.min(BOLT.bend.max, curl)) - s.bend) * Math.min(1, dt * BOLT.bend.follow);
        s.angle = heading;
        s.run += way;
      }
      if (heavy && (s.dust += way) > BOLT.dust) {
        s.dust = 0;
        this.particles.emit(p.x - (dx / way) * p.radius * 2.4, p.y - (dy / way) * p.radius * 2.4, 0.12, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, 0.35, DUST.color, 0.6, 0.4, 0.85, -0.2, 3, DUST.hdr, SHAPE.smoke);
      }
    }
    s.velocity = velocity; s.x = p.x; s.y = p.y; s.life = p.life;
    const tail = Math.min(BOLT.tail.max, p.speed * BOLT.tail.seconds, s.run) * (heavy ? BOLT.tail.heavy : 1);
    const build: BoltBuild = heavy ? 'heavy' : p.boomerang ? 'blade' : p.shape === 'shard' ? 'orbit' : 'bolt';
    this.push(p.x, p.y, s.angle, s.bend, tail, BOLT_BUILD[build], s.matter, s.kin, seedOf(p.id), p.radius, s.run / p.radius, 0, 1);
  }

  update(dt: number, world: World): void {
    this.n = 0;
    this.mesh.material.uniforms.uTime.value += dt;
    for (const e of this.ends) {
      if (e.t >= 1) continue;
      e.t += dt / BOLT.end.life;
    }
    for (let i = 0; i < world.projectiles.length; i++) {
      const p = world.projectiles[i], live = p.active && p.team !== TEAM_ENEMY;
      const s = (this.seen[i] ??= { id: 0, x: 0, y: 0, angle: 0, velocity: 0, bend: 0, life: 0, run: 0, dust: 0, radius: 0, matter: 0, kin: 0, returning: false });
      if (s.id && (!live || s.id !== p.id)) this.gone(s, world);
      if (live) this.shot(p, s, dt);
    }
    for (const o of world.orbitals) {
      const els = o.packet.elements, spin = Math.sign(o.angularSpeed) || 1;
      this.push(o.x, o.y, o.angle + (Math.PI / 2) * spin, Math.max(-BOLT.bend.max, Math.min(BOLT.bend.max, spin / (2 * o.orbitRadius))), Math.min(BOLT.tail.max, Math.abs(o.angularSpeed) * o.orbitRadius * BOLT.tail.seconds),
        BOLT_BUILD.orbit, leadNumber(els), kinNumber(els), seedOf(o.id), o.radius, (o.angle * o.orbitRadius) / o.radius, 0, Math.min(1, o.life * 3));
    }
    // A rune on its way down gains speed. The sheet lies flat, so its tail points up the screen (the camera's yaw is fixed).
    for (let i = 0; i < world.falls.length; i++) {
      const f = world.falls[i], els = f.packet.elements, k = 1 - f.timer / f.time, left = 1 - k * k, back = left * BOLT.fall.back * Math.SQRT1_2;
      this.push(f.x - back, f.y - back, Math.PI / 4, 0, BOLT.fall.tail * (0.4 + 0.6 * k), BOLT_BUILD.heavy, leadNumber(els), kinNumber(els), seedOf(f.id), BOLT.fall.radius, k * BOLT.fall.from, 0, Math.min(1, k * 6), HEIGHT + left * BOLT.fall.from);
    }
    for (let i = 0; i < world.summons.length; i++) {
      // It faces the way it drifts, its tail swept back by the same drift.
      const f = world.summons[i], last = (this.drift[i] ??= { id: 0, x: 0, y: 0, angle: 0, way: 0 });
      if (last.id !== f.id) { last.id = f.id; last.x = f.x; last.y = f.y; last.way = 0; }
      const dx = f.x - last.x, dy = f.y - last.y, way = Math.hypot(dx, dy) / Math.max(dt, 1e-3);
      if (way > 0.3) last.angle += wrap(Math.atan2(dy, dx) - last.angle) * Math.min(1, dt * 8);
      last.way += (Math.min(6, way) - last.way) * Math.min(1, dt * 6);
      last.x = f.x; last.y = f.y;
      const t = this.mesh.material.uniforms.uTime.value as number;
      this.push(f.x, f.y, last.angle, 0, 0.5 + last.way * 0.1, 0, leadNumber(f.packet.elements), kinNumber(f.packet.elements), seedOf(f.id), FAMILIAR.radius, t * 4, 0, Math.min(1, f.life * 2), FAMILIAR.height + Math.sin(t * 4 + f.index) * FAMILIAR.bob);
    }
    for (const e of this.ends) if (e.t < 1) this.push(e.x, e.y, e.angle, 0, 0, 0, e.matter, e.kin, e.seed, e.size, 0, Math.max(0.001, e.t), 1);
    this.mesh.geometry.instanceCount = this.n;
    // Draw objects with no instances are skipped, so an empty frame costs nothing.
    this.mesh.visible = this.n > 0;
    for (const a of this.parts) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = this.n > 0;
    }
  }

  /** Shows the empty mesh while the scene's programs compile: it stays in its group (a sample would be taken out of it). */
  beginPrewarm(): void {
    this.mesh.visible = true;
  }

  endPrewarm(): void {
    this.mesh.visible = this.n > 0;
  }

  clear(): void {
    for (const e of this.ends) e.t = 1;
    for (const s of this.seen) s.id = 0;
    this.n = this.mesh.geometry.instanceCount = 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.looks.dispose();
  }
}
