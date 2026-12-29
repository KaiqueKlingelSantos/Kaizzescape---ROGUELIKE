import * as THREE from 'three';
import { hdrFor } from '../data/artDirection';
import { BLAST_VFX } from '../data/blastVfx';
import { FIELD, MOTES } from '../data/boltVfx';
import type { ElementId } from '../data/elements';
import { lookOf } from '../data/harmony';
import type { World } from '../sim/world';
import { FIELD_FRAG, FIELD_VERT, TRAP_FRAG } from './fieldShapes';
import { SHAPE, type ParticleSystem } from './particles';
import { WEAVES } from './blastShapes';

/**
 * Areas and traps of the player (docs/combat-overhaul/COMBAT_ART_DIRECTION.md): one sheet on the floor each, at the radius
 * the simulation uses. Pooled; nothing is allocated per frame once the pools have grown.
 */
const DIRS = 64;
const PROBE = 0.2;

/** For each direction, the share of the radius at which the last tile one can stand on ends (a pillar on the way does not count). */
export function floorReach(map: { solidAt(x: number, y: number): boolean }, x: number, y: number, radius: number, out: Float32Array): void {
  for (let i = 0; i < out.length; i++) {
    const a = (i / out.length) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let r = radius;
    while (r > PROBE && map.solidAt(x + c * r, y + s * r)) r -= PROBE;
    out[i] = r === radius ? 1 : r / radius;
  }
}

type Sheet = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> & { userData: { id: number; armTime: number; tickTimer: number; beat: number; x: number; y: number; radius: number } };

export class FieldView {
  readonly group = new THREE.Group();
  private readonly areas: Sheet[] = [];
  private readonly traps: Sheet[] = [];
  private readonly plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private time = 0;
  reduceFlashing = false;

  constructor(private readonly particles: ParticleSystem) {}

  private make(trap: boolean): Sheet {
    const color = (): THREE.IUniform => ({ value: new THREE.Color() });
    const own: Record<string, THREE.IUniform> = trap ? { uArmed: { value: 0 }, uNet: { value: 0 } } : { uBeat: { value: 1 }, uPull: { value: 0 }, uReach: { value: new Float32Array(DIRS) } };
    const m = new THREE.Mesh(this.plane, new THREE.ShaderMaterial({
      vertexShader: FIELD_VERT, fragmentShader: trap ? TRAP_FRAG : FIELD_FRAG,
      uniforms: { uWeave: { value: 0 }, uSeed: { value: 0 }, uTime: { value: 0 }, uRadius: { value: 1 }, uOpen: { value: 0 }, uLeft: { value: 1 }, uHot: color(), uBody: color(), uEdge: color(), uKin: { value: 0 }, uKinColor: color(), uBond: color(), ...own },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    })) as unknown as Sheet;
    // Floor: under every warning and every blow.
    m.renderOrder = -2;
    m.userData = { id: 0, armTime: 0, tickTimer: 0, beat: 1, x: NaN, y: NaN, radius: 0 };
    return m;
  }

  /** One of each, for the shader prewarm: the caller compiles them with the floor. */
  samples(): THREE.Object3D[] {
    return [this.make(false), this.make(true)];
  }

  private sheet(pool: Sheet[], i: number, trap: boolean, id: number, els: readonly ElementId[]): Sheet {
    let m = pool[i];
    if (!m) { m = pool[i] = this.make(trap); this.group.add(m); }
    m.visible = true;
    const u = m.material.uniforms;
    if (m.userData.id !== id) {
      m.userData = { id, armTime: 0, tickTimer: 0, beat: 1, x: NaN, y: NaN, radius: 0 };
      u.uSeed.value = (id * 7.31) % 40;
      const v = lookOf(els[els.length - 1], els[0]), hot = this.reduceFlashing ? FIELD.hdr.reduced : FIELD.hdr.hot;
      u.uWeave.value = WEAVES.indexOf(BLAST_VFX[v.weave].weave);
      (u.uHot.value as THREE.Color).setHex(v.hot).multiplyScalar(hdrFor(v.hot, hot));
      (u.uBody.value as THREE.Color).setHex(v.body);
      (u.uEdge.value as THREE.Color).setHex(v.edge);
      u.uKin.value = v.second ? WEAVES.indexOf(BLAST_VFX[v.second].weave) : 0;
      if (v.second) {
        (u.uKinColor.value as THREE.Color).setHex(v.kin!);
        (u.uBond.value as THREE.Color).setHex(v.bond!).multiplyScalar(hdrFor(v.bond!, hot));
      }
    }
    u.uTime.value = this.time;
    return m;
  }

  update(dt: number, world: World): void {
    this.time += dt;
    for (let i = 0; i < world.areas.length; i++) {
      const a = world.areas[i], el = a.elements[a.elements.length - 1], m = this.sheet(this.areas, i, false, a.id, a.elements), s = m.userData, u = m.material.uniforms;
      m.position.set(a.x, 0.035 + i * 0.0015, a.y);
      m.scale.set(a.radius, 1, a.radius);
      if (!(Math.abs(a.x - s.x) < 0.1 && Math.abs(a.y - s.y) < 0.1 && Math.abs(a.radius - s.radius) < 0.1)) {
        s.x = a.x; s.y = a.y; s.radius = a.radius;
        floorReach(world.map, a.x, a.y, a.radius, u.uReach.value as Float32Array);
      }
      // The timer jumps back up when the area hits.
      if (a.tickTimer > s.tickTimer) s.beat = 0;
      s.tickTimer = a.tickTimer;
      s.beat = Math.min(1, s.beat + dt / FIELD.beat);
      u.uBeat.value = s.beat;
      u.uRadius.value = a.radius;
      u.uPull.value = a.pull ? 1 : 0;
      const k = Math.min(1, (a.maxLife - a.life) / FIELD.open);
      u.uOpen.value = 1 - (1 - k) ** 3;
      u.uLeft.value = Math.min(1, Math.max(0, a.life / FIELD.fade));
      this.rise(a.x, a.y, a.radius, el, dt, u.uReach.value as Float32Array);
    }
    for (let i = world.areas.length; i < this.areas.length; i++) this.areas[i].visible = false;
    for (let i = 0; i < world.traps.length; i++) {
      const t = world.traps[i], m = this.sheet(this.traps, i, true, t.id, t.packet.elements), s = m.userData, u = m.material.uniforms;
      if (!s.armTime) s.armTime = Math.max(0.001, t.armTime);
      m.position.set(t.x, 0.03 + i * 0.0005, t.y);
      m.scale.set(t.triggerRadius, 1, t.triggerRadius);
      u.uRadius.value = t.triggerRadius;
      u.uNet.value = t.rootOnBlast ? 1 : 0;
      u.uArmed.value = t.armTime <= 0 ? 1 : 1 - t.armTime / s.armTime;
      u.uOpen.value = Math.min(1, u.uArmed.value * 4 + 0.4);
      u.uLeft.value = Math.min(1, Math.max(0, t.life * 2));
    }
    for (let i = world.traps.length; i < this.traps.length; i++) this.traps[i].visible = false;
  }

  /** What rises from the ground: few pieces, each of the area's own matter. */
  private rise(x: number, y: number, radius: number, element: ElementId | undefined, dt: number, reach: Float32Array): void {
    const v = MOTES[element ?? 'raw'];
    if (Math.random() > v.rate * Math.PI * radius * radius * dt) return;
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius * 0.92 * reach[Math.floor((a / (Math.PI * 2)) * DIRS) % DIRS];
    this.particles.emit(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.1, 0, 0, v.up * (0.7 + Math.random() * 0.6), v.color, v.life * (0.7 + Math.random() * 0.6), v.size, v.size * v.grow, v.gravity, 1, v.hdr, SHAPE[v.shape]);
  }

  dispose(): void {
    this.plane.dispose();
    for (const m of [...this.areas, ...this.traps]) m.material.dispose();
  }
}
