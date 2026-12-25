import * as THREE from 'three';
import { hdrFor } from '../data/artDirection';
import { BLAST } from '../data/blastVfx';
import { MATTERS, matterOf, THREAT_VFX, type Matter } from '../data/threatVfx';
import { shelteredReach } from '../sim/motion';
import type { SimEvents } from '../sim/types';
import type { World } from '../sim/world';
import { BlastView } from './blastView';
import { disposeTree } from './dispose';
import { STROKE_FRAG, STROKE_VERT, THREAT_SHAPES } from './threatShapes';
import type { ParticleSystem } from './particles';

/**
 * The enemies' blows (docs/combat-overhaul/COMBAT_ART_DIRECTION.md, "O golpe inimigo é matéria"): slams and blasts, swipes,
 * lunges and beams, each in the matter of whoever strikes. Drawn with the numbers of the hit test, after the warning is over,
 * under every warning still on the floor.
 */
export const STROKE = {
  /** Seconds a swipe takes across its arc, and until its last scrap is gone. */
  sweep: 0.09, life: 0.32,
  /** A lunge's tear in the air stays this long after the body has arrived. */
  after: 0.22,
  /** A beam is sent again every other tick; each piece outlives that by a hair, so the sweep never blinks. */
  beam: 0.05,
  /** Strip width per meter of the beam's half width, and the share of the strip its matter fills. */
  beamWide: 2.4, beamFill: 0.84,
  /** Strokes alive at once; past that the oldest gives way, a blow is never left out. */
  cap: 24,
  /** Meters of reach at which a swipe's strokes have their drawn share; a shorter swipe has thicker ones, or it is lost on screen. */
  full: 3.2,
  steps: 26,
} as const;

/** How much of its arc a swipe has crossed after `t` seconds: it is already on its way in the first frame. */
export const sweepAt = (t: number): number => Math.min(1, 0.3 + 0.7 * Math.sin(Math.min(1, t / STROKE.sweep) * (Math.PI / 2)));

const REACH_DIRS = 64;
const TRACED = new Float32Array(REACH_DIRS);
const enum Kind { Slash, Dash, Beam }

interface Live {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  kind: Kind;
  t: number;
  /** Seconds it takes to run its whole way, and until it is gone. */
  run: number;
  life: number;
  on: boolean;
}

function strip(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, STROKE.steps, 3).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  return g;
}

export class ThreatView {
  readonly group = new THREE.Group();
  readonly bursts: BlastView;
  private readonly pool: Live[] = [];
  private readonly shape = strip();
  private readonly pre = { on: false };
  reduceFlashing = false;

  constructor(particles: ParticleSystem) {
    this.bursts = new BlastView(particles, THREAT_SHAPES);
    this.group.add(this.bursts.group);
  }

  get live(): number {
    return this.pool.reduce((n, l) => n + (l.on ? 1 : 0), 0);
  }

  private take(kind: Kind, matter: Matter, tint?: number): Live {
    let l = this.pool.find((p) => !p.on);
    if (!l && this.pool.length < STROKE.cap) {
      const mesh = new THREE.Mesh(this.shape, new THREE.ShaderMaterial({
        vertexShader: STROKE_VERT, fragmentShader: STROKE_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: {
          uKind: { value: 0 }, uWeave: { value: 0 }, uArc: { value: 1 }, uLength: { value: 1 }, uWide: { value: 1 }, uFan: { value: 0 }, uSweep: { value: 0 }, uTorn: { value: 0 },
          uStroke: { value: new THREE.Vector2(1, 0.1) }, uFront: { value: 1 }, uSeed: { value: 0 }, uTime: { value: 0 }, uReach: { value: new Float32Array(REACH_DIRS).fill(1) },
          uHot: { value: new THREE.Color() }, uBody: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() },
        },
      }));
      mesh.frustumCulled = false;
      // Over bodies and the player's magic, under the warnings (telegraphs 20, ring waves 19).
      mesh.renderOrder = 12;
      this.group.add(mesh);
      this.pool.push((l = { mesh, kind, t: 0, run: 0, life: 0, on: false }));
    }
    if (!l) l = this.pool.reduce((a, b) => (b.life - b.t < a.life - a.t ? b : a));
    const u = l.mesh.material.uniforms, vfx = THREAT_VFX[matter];
    const hot = vfx.burst.hdr[0] * (this.reduceFlashing ? BLAST.reducedHdr : 1);
    const wire = tint ?? vfx.burst.hot;
    (u.uHot.value as THREE.Color).setHex(wire).multiplyScalar(hdrFor(wire, hot));
    (u.uBody.value as THREE.Color).setHex(vfx.burst.body);
    (u.uEdge.value as THREE.Color).setHex(vfx.burst.edge);
    (u.uStroke.value as THREE.Vector2).set(vfx.stroke.count, vfx.stroke.width);
    u.uKind.value = kind;
    u.uWeave.value = MATTERS.indexOf(matter);
    l.kind = kind;
    l.t = 0;
    l.on = l.mesh.visible = true;
    return l;
  }

  private lay(l: Live, x: number, y: number, angle: number, length: number, wide: number): void {
    const u = l.mesh.material.uniforms;
    l.mesh.position.set(x, 0, y);
    l.mesh.rotation.y = -angle;
    u.uLength.value = length;
    u.uWide.value = wide;
    u.uFan.value = 0;
  }

  /** A swipe: `radius` and `arcDeg` as in the hit test, cut where a wall stood in its way. */
  slash(world: World, x: number, y: number, angle: number, radius: number, arcDeg: number, matter: Matter): void {
    const l = this.take(Kind.Slash, matter);
    this.lay(l, x, y, angle, radius, 0);
    const u = l.mesh.material.uniforms;
    u.uArc.value = (arcDeg * Math.PI) / 360;
    const stroke = u.uStroke.value as THREE.Vector2;
    stroke.y = Math.min(0.5 / stroke.x, stroke.y * Math.max(1, STROKE.full / radius));
    u.uSeed.value = Math.random() * 40;
    shelteredReach(world.map, x, y, radius, TRACED, angle);
    (u.uReach.value as Float32Array).set(TRACED);
    l.run = STROKE.sweep;
    l.life = STROKE.life;
    this.pose(l);
    // Scraps thrown off the end of the stroke.
    const end = angle + u.uArc.value * 0.8;
    this.scatter(matter, x + Math.cos(end) * radius * 0.7, y + Math.sin(end) * radius * 0.7, 0.3);
  }

  /** A body that throws itself forward `length` meters in `seconds`, `wide` across. */
  dash(x: number, y: number, angle: number, length: number, wide: number, seconds: number, matter: Matter): void {
    const l = this.take(Kind.Dash, matter);
    this.lay(l, x, y, angle, Math.max(0.5, length), wide);
    l.mesh.material.uniforms.uSeed.value = Math.random() * 40;
    l.run = Math.max(0.05, seconds);
    l.life = l.run + STROKE.after;
    this.pose(l);
    this.scatter(matter, x, y, 0.4);
  }

  /** One piece of a beam; `rim` recolors its wire (Your Echo's copies). */
  beam(e: SimEvents['enemyBeam'], time: number): void {
    const dx = e.x1 - e.x0, dy = e.y1 - e.y0, length = Math.hypot(dx, dy);
    if (length < 0.05) return;
    const l = this.take(Kind.Beam, matterOf(e.by), e.tint ? e.color : undefined);
    this.lay(l, e.x0, e.y0, Math.atan2(dy, dx), length, e.width * STROKE.beamWide);
    const u = l.mesh.material.uniforms;
    // As wide as it hits, all along: the matter fills `beamFill` of the strip.
    u.uFan.value = (2 * Math.tan(e.spread ?? 0)) / STROKE.beamFill;
    u.uSeed.value = 3;
    u.uTime.value = time;
    l.run = 0;
    l.life = STROKE.beam;
    this.pose(l);
  }

  /** A slam or a blast of `radius` meters. */
  burst(world: World, x: number, y: number, radius: number, matter: Matter): boolean {
    return this.bursts.burstOf(world, x, y, radius, THREAT_VFX[matter].burst);
  }

  /** The matter alone: a shot that breaks, the foot of a leap. `share` of a full burst's pieces. */
  scatter(matter: Matter, x: number, y: number, share: number): void {
    this.bursts.throwDebris(THREAT_VFX[matter].burst.debris, x, y, 2.2 * share, true);
  }

  private pose(l: Live): void {
    const u = l.mesh.material.uniforms;
    if (l.kind === Kind.Beam) { u.uSweep.value = 1; u.uTorn.value = 0; return; }
    u.uTime.value = l.t;
    u.uSweep.value = l.kind === Kind.Slash ? sweepAt(l.t) : Math.min(1, 0.1 + 0.9 * (l.t / l.run));
    u.uTorn.value = Math.max(0, (l.t - l.run) / (l.life - l.run));
  }

  update(dt: number): void {
    this.bursts.update(dt);
    for (const l of this.pool) {
      if (!l.on) continue;
      l.t += dt;
      if (l.t >= l.life) l.on = l.mesh.visible = false;
      else this.pose(l);
    }
  }

  /** One of each program for the shader prewarm. */
  beginPrewarm(): void {
    this.bursts.beginPrewarm();
    if (!this.live) { this.take(Kind.Dash, 'root'); this.pre.on = true; }
  }

  endPrewarm(): void {
    this.bursts.endPrewarm();
    if (this.pre.on) for (const l of this.pool) l.on = l.mesh.visible = false;
    this.pre.on = false;
  }

  clear(): void {
    this.bursts.clear();
    for (const l of this.pool) l.on = l.mesh.visible = false;
  }

  dispose(): void {
    this.clear();
    this.bursts.dispose();
    disposeTree(this.group);
  }
}
