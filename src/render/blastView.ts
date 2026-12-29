import * as THREE from 'three';
import { hdrFor } from '../data/artDirection';
import { BLAST, BLAST_VFX, vestigeOf, type BlastVfx, type Debris } from '../data/blastVfx';
import { lookOf, PALETTE, type Look } from '../data/harmony';
import { ELEMENTS, type ElementId } from '../data/elements';
import { shelteredReach } from '../sim/motion';
import type { World } from '../sim/world';
import { disposeTree } from './dispose';
import { CROWN_FRAG, CROWN_VERT, FLOOR_FRAG, FLOOR_VERT, WEAVES } from './blastShapes';
import { SHAPE, type ParticleSystem } from './particles';

/**
 * The player's explosions (docs/combat-overhaul/COMBAT_ART_DIRECTION.md). Two meshes per blast: the floor (torn front, then
 * the mark it leaves) and the crown (threads or tongues of fire that stand up behind the front). Both write premultiplied
 * color, so a shape can darken what is behind it before it glows. The front ends where the damage ends: at the radius the
 * simulation used, or at the wall that stopped it. Pooled; nothing is allocated per blast after the pool has grown.
 */
const REACH_DIRS = 64;
const SEGMENTS = 72;
const ROWS = 6;

/** The front's place (share of the radius) after `t` seconds: most of the way at once, the rest slowly. */
export function frontAt(t: number, front: number): number {
  const k = Math.min(1, Math.max(0, t / front));
  return 0.22 + 0.78 * (1 - (1 - k) ** 3);
}

/** The crown's height, 0 to 1: up within a tenth of its life, then sinking as it is torn. */
export function crownAt(t: number, life: number): number {
  const k = t / life;
  if (k <= 0 || k >= 1) return k <= 0 ? 0.35 : 0;
  return k < 0.16 ? 0.35 + 0.65 * Math.sin((k / 0.16) * (Math.PI / 2)) : 1 - 0.45 * ((k - 0.16) / 0.84) ** 1.6;
}

function crownGeometry(): THREE.BufferGeometry {
  const position: number[] = [];
  const ring: number[] = [];
  const index: number[] = [];
  for (let which = 0; which < 2; which++) {
    const segments = which === 0 ? SEGMENTS : 20;
    const start = ring.length;
    for (let s = 0; s <= segments; s++) for (let r = 0; r <= ROWS; r++) {
      const a = (s / segments) * Math.PI * 2;
      position.push(Math.cos(a), r / ROWS, Math.sin(a));
      ring.push(which);
    }
    for (let s = 0; s < segments; s++) for (let r = 0; r < ROWS; r++) {
      const i = start + s * (ROWS + 1) + r;
      index.push(i, i + 1, i + ROWS + 1, i + 1, i + ROWS + 2, i + ROWS + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aRing', new THREE.Float32BufferAttribute(ring, 1));
  g.setIndex(index);
  return g;
}

/** Premultiplied: `rgb` is added, `a` is how much of the picture behind is covered. */
const PREMULTIPLIED = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

interface Blast {
  floor: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  crown: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  shared: Record<string, THREE.IUniform>;
  vfx: BlastVfx<string> | null;
  /** The colors of the cast, where they are not simply those of the material. */
  look: Look | null;
  t: number;
  radius: number;
}

/** The programs a view draws with, and the names its `uWeave` counts. */
export interface BlastShapes { names: readonly string[]; floorFrag: string; crownVert: string; crownFrag: string }
const OF_SPELLS: BlastShapes = { names: WEAVES, floorFrag: FLOOR_FRAG, crownVert: CROWN_VERT, crownFrag: CROWN_FRAG };

const DARK = new THREE.Color();
const TRACED = new Float32Array(REACH_DIRS);

export class BlastView {
  readonly group = new THREE.Group();
  private readonly pool: Blast[] = [];
  private readonly sheet = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private readonly tongues = crownGeometry();
  /** The preparation of the next blast, drawn where it will land. */
  private readonly sketch: Blast;
  private sketchShown = 0;
  reduceFlashing = false;

  constructor(private readonly particles: ParticleSystem, private readonly shapes: BlastShapes = OF_SPELLS) {
    this.sketch = this.make();
    this.sketch.shared.uReach.value.fill(1);
  }

  /** Blasts still on screen. */
  get live(): number {
    return this.pool.reduce((n, b) => n + (b.vfx ? 1 : 0), 0);
  }

  private make(): Blast {
    const shared: Record<string, THREE.IUniform> = {
      uFront: { value: 0 }, uSeed: { value: 0 }, uTime: { value: 0 }, uReach: { value: new Float32Array(REACH_DIRS) }, uWeave: { value: 0 },
      uHot: { value: new THREE.Color() }, uBody: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() },
      uKin: { value: 0 }, uKinColor: { value: new THREE.Color() }, uBond: { value: new THREE.Color() },
    };
    const floor = new THREE.Mesh(this.sheet, new THREE.ShaderMaterial({ vertexShader: FLOOR_VERT, fragmentShader: this.shapes.floorFrag, uniforms: { ...shared, uMark: { value: 0 }, uPush: { value: 0 }, uSketch: { value: 0 } }, ...PREMULTIPLIED }));
    const crown = new THREE.Mesh(this.tongues, new THREE.ShaderMaterial({ vertexShader: this.shapes.crownVert, fragmentShader: this.shapes.crownFrag, uniforms: { ...shared, uHeight: { value: 0 }, uLean: { value: 0 }, uTorn: { value: 0 } }, ...PREMULTIPLIED }));
    floor.visible = crown.visible = false;
    floor.frustumCulled = crown.frustumCulled = false;
    // The mark lies under everything else that glows; the crown stands before it, and both stay under the telegraphs.
    floor.renderOrder = -1;
    crown.renderOrder = 1;
    this.group.add(floor, crown);
    return { floor, crown, shared, vfx: null, look: null, t: 0, radius: 1 };
  }

  private dress(b: Blast, vfx: BlastVfx<string>, hot: number): void {
    const c = b.look ?? vfx, body = Math.max(1, hot * 0.75), s = b.shared;
    (s.uHot.value as THREE.Color).setHex(c.hot).multiplyScalar(hdrFor(c.hot, hot));
    (s.uBody.value as THREE.Color).setHex(c.body).multiplyScalar(body);
    (s.uEdge.value as THREE.Color).setHex(c.edge);
    s.uKin.value = b.look?.union ? this.shapes.names.indexOf(BLAST_VFX[b.look.second!].weave) : 0;
    if (b.look?.union) {
      (s.uKinColor.value as THREE.Color).setHex(b.look.kin!).multiplyScalar(body);
      (s.uBond.value as THREE.Color).setHex(b.look.bond!).multiplyScalar(hdrFor(b.look.bond!, hot));
    }
    b.shared.uWeave.value = this.shapes.names.indexOf(vfx.weave);
  }

  /** Bursts at (x, y); `second` lives inside `element` (data/harmony.ts). False when it is small or too many are alive. */
  burst(world: World, x: number, y: number, radius: number, element: ElementId | null, second: ElementId | null = null): boolean {
    return radius >= BLAST.minRadius && this.burstOf(world, x, y, radius, BLAST_VFX[element ?? 'raw'], lookOf(element, second));
  }

  /** The same for a look given outright. False when too many are alive. */
  burstOf(world: World, x: number, y: number, radius: number, vfx: BlastVfx<string>, look: Look | null = null): boolean {
    let b = this.pool.find((p) => !p.vfx);
    if (!b) {
      if (this.pool.length >= BLAST.cap) return false;
      this.pool.push((b = this.make()));
    }
    b.vfx = vfx;
    b.look = look;
    b.t = 0;
    b.radius = radius;
    b.shared.uSeed.value = Math.random() * 40;
    shelteredReach(world.map, x, y, radius, TRACED);
    (b.shared.uReach.value as Float32Array).set(TRACED);
    b.floor.position.set(x, 0.05, y);
    b.crown.position.set(x, 0.03, y);
    b.floor.scale.set(radius, 1, radius);
    b.crown.scale.setScalar(radius);
    b.floor.visible = b.crown.visible = true;
    this.pose(b);
    this.throwDebris(vfx.debris, x, y, radius);
    if (look?.union) this.scatter(vestigeOf(look.union), x, y, radius);
    return true;
  }

  /** The pieces alone, thrown as far as the last burst could reach (or all the way: `open`). */
  throwDebris(debris: readonly Debris[], x: number, y: number, radius: number, open = false): void {
    if (open) TRACED.fill(1);
    for (const d of debris) this.scatter(d, x, y, radius);
  }

  private scatter(d: Debris, x: number, y: number, radius: number): void {
    const P = this.particles;
    const between = (r: readonly [number, number]): number => r[0] + (r[1] - r[0]) * Math.random();
    // A bigger blast throws farther, not only more.
    const reach = Math.sqrt(radius / 2.2);
    const n = Math.max(1, Math.round(d.count * P.density * Math.min(1.5, radius / 2.2)));
    DARK.setHex(d.color);
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random()) / n) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const dir = Math.min(REACH_DIRS - 1, Math.floor((a / (Math.PI * 2)) * REACH_DIRS));
      const from = between(d.from) * radius * TRACED[dir];
      const speed = between(d.speed) * reach * TRACED[dir], turn = speed * (d.spin ?? 0);
      const size = between(d.size);
      P.emit(x + c * from, y + s * from, 0.15 + Math.random() * 0.3, c * speed - s * turn, s * speed + c * turn, between(d.up), DARK, between(d.life), size, size * d.grow, d.gravity, d.drag,
        d.shape === 'smoke' ? d.hdr : hdrFor(d.color, d.hdr), SHAPE[d.shape]);
    }
  }

  /** The next blast, being prepared: `ready` 0 to 1. Call every frame; `null` lets it fade. */
  prepare(at: { x: number; y: number; radius: number; element: ElementId | null; second?: ElementId | null; ready: number } | null, dt: number): void {
    const vfx = at ? BLAST_VFX[at.element ?? 'raw'] : undefined;
    this.sketchShown += ((at && vfx ? 1 : 0) - this.sketchShown) * Math.min(1, dt * 14);
    const s = this.sketch;
    s.floor.visible = this.sketchShown > 0.03;
    if (!at || !vfx) {
      s.floor.material.uniforms.uSketch.value = Math.max(0.001, s.floor.material.uniforms.uSketch.value * (1 - Math.min(1, dt * 14)));
      return;
    }
    s.look = lookOf(at.element, at.second);
    this.dress(s, vfx, 1);
    s.shared.uTime.value += dt;
    s.floor.position.set(at.x, 0.055, at.y);
    const size = at.radius * BLAST.sketch;
    s.floor.scale.set(size, 1, size);
    s.floor.material.uniforms.uSketch.value = Math.max(0.001, at.ready * this.sketchShown);
  }

  private pose(b: Blast): void {
    const v = b.vfx!;
    const t = b.t;
    const k = Math.min(1, t / v.crown);
    const first = this.reduceFlashing ? 0 : Math.max(0, 1 - t / 0.07);
    const hot = (v.hdr[1] + (v.hdr[0] - v.hdr[1]) * first) * (this.reduceFlashing ? BLAST.reducedHdr : 1);
    this.dress(b, v, hot);
    b.shared.uFront.value = frontAt(t, v.front);
    b.shared.uTime.value = t;
    const f = b.floor.material.uniforms;
    f.uPush.value = Math.max(0, 1 - t / (v.front * 1.7));
    f.uMark.value = Math.max(0, 1 - t / v.mark);
    const c = b.crown.material.uniforms;
    // In shares of the radius: a wide blast stands higher, but not in proportion, or it would hide the fight.
    c.uHeight.value = (v.height * Math.sqrt(b.radius) * crownAt(t, v.crown)) / b.radius;
    c.uLean.value = v.lean;
    c.uTorn.value = k < 0.2 ? 0 : (k - 0.2) / 0.8;
    b.crown.visible = k < 1;
  }

  update(dt: number): void {
    for (const b of this.pool) {
      if (!b.vfx) continue;
      b.t += dt;
      if (b.t >= Math.max(b.vfx.mark, b.vfx.crown)) {
        b.vfx = null;
        b.floor.visible = b.crown.visible = false;
      } else this.pose(b);
    }
  }

  /** One of each mesh for the shader prewarm: a first explosion must not compile anything. */
  beginPrewarm(): void {
    this.sketch.floor.visible = this.sketch.crown.visible = true;
  }

  endPrewarm(): void {
    this.sketch.floor.visible = this.sketch.crown.visible = false;
  }

  clear(): void {
    for (const b of this.pool) { b.vfx = null; b.floor.visible = b.crown.visible = false; }
    this.sketch.floor.visible = false;
    this.sketchShown = 0;
  }

  dispose(): void {
    this.clear();
    disposeTree(this.group);
  }
}

/** The color an element's blow leaves on the body it strikes. */
export const blowColor = (element: ElementId | null): number => (element ? ELEMENTS[element].color : PALETTE.raw.light);
