import * as THREE from 'three';
import { ELEMENTS } from '../data/elements';
import type { SimEvents } from '../sim/types';
import type { World } from '../sim/world';
import type { FxView } from './fx';
import type { ParticleSystem } from './particles';

const MAX_THREADS = 16;
const MAX_LINKS = 3;
const MAX_STARS = 3;
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);

/**
 * Presentation of the hero traits (sim/traits.ts): threads lying on the floor (Kaizz), chain links between
 * bound foes (Brann) and the aligned stars over Orin's head are drawn from sim state every frame with three
 * small instanced meshes (3 draw calls at most, allocation-free). One-off moments (pulls, binds, spent stars,
 * turned projectiles, the hybrid weave, Vessa's blood price) are particle bursts on the trait event.
 * Nothing pulses faster than the art bible's 3 Hz limit.
 */
export class TraitView {
  readonly group = new THREE.Group();
  private readonly threads: THREE.InstancedMesh;
  private readonly links: THREE.InstancedMesh;
  private readonly stars: THREE.InstancedMesh;
  private readonly accent: number;
  private time = 0;

  constructor(private readonly world: World, private readonly particles: ParticleSystem, private readonly fx: FxView) {
    const ch = world.run.character;
    this.accent = ch.accent;
    const glow = (hdr: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(ch.accent).multiplyScalar(hdr), transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });
    this.threads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.025, 0.05), glow(2.2), MAX_THREADS);
    // Chain link: a thin bar along +x, scaled to the distance between two bound foes.
    this.links = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.05, 0.05), glow(2.4), MAX_LINKS);
    this.stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.09), glow(3), MAX_STARS);
    for (const m of [this.threads, this.links, this.stars]) {
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(m);
    }
  }

  /**
   * Per render frame: mirror the trait state. Empty meshes are hidden (an instanced mesh with no instances
   * still costs a draw call); they start visible so the floor's shader prewarm compiles their program.
   */
  update(dt: number): void {
    this.time += dt;
    const s = this.world.traits;
    const p = this.world.player;
    // Threads: flat glowing strands that shrink over their last second.
    let n = 0;
    for (const th of s.threads) {
      if (n >= MAX_THREADS) break;
      const k = Math.min(1, th.life);
      tmpQ.setFromAxisAngle(UP, th.angle);
      tmpS.set(k, 1, 1);
      tmpP.set(th.x, 0.04, th.y);
      this.threads.setMatrixAt(n++, tmpM.compose(tmpP, tmpQ, tmpS));
    }
    this.threads.count = n;
    this.threads.visible = n > 0;
    if (n > 0) this.threads.instanceMatrix.needsUpdate = true;
    // Chain links between consecutive bound foes (and closing the triangle when three are bound).
    n = 0;
    const b = s.bound;
    const pairs = b.length < 2 ? 0 : b.length === 2 ? 1 : 3;
    for (let i = 0; i < pairs; i++) {
      const a = this.world.actorById(b[i]);
      const c = this.world.actorById(b[(i + 1) % b.length]);
      if (!a || !c) continue;
      const dx = c.x - a.x;
      const dz = c.y - a.y;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      tmpQ.setFromUnitVectors(X_AXIS, tmpP.set(dx / len, 0, dz / len));
      tmpS.set(len, 1, 1);
      tmpP.set((a.x + c.x) / 2, 0.9, (a.y + c.y) / 2);
      this.links.setMatrixAt(n++, tmpM.compose(tmpP, tmpQ, tmpS));
    }
    this.links.count = n;
    this.links.visible = n > 0;
    if (n > 0) this.links.instanceMatrix.needsUpdate = true;
    // Stars: a slow crown over the player's head (0.25 Hz orbit).
    n = 0;
    if (p.alive) {
      for (let i = 0; i < s.stars && i < MAX_STARS; i++) {
        const a = this.time * 1.6 + (i * Math.PI * 2) / MAX_STARS;
        tmpQ.setFromAxisAngle(UP, a * 2);
        tmpS.set(1, 1, 1);
        tmpP.set(p.x + Math.cos(a) * 0.45, 2.35, p.y + Math.sin(a) * 0.45);
        this.stars.setMatrixAt(n++, tmpM.compose(tmpP, tmpQ, tmpS));
      }
    }
    this.stars.count = n;
    this.stars.visible = n > 0;
    if (n > 0) this.stars.instanceMatrix.needsUpdate = true;
  }

  /** One-off feedback for a trait event. */
  onTrait(e: SimEvents['trait']): void {
    const w = this.world;
    const p = w.player;
    const accent = this.accent;
    switch (e.kind) {
      case 'threadDrop':
        this.particles.burst(e.x, e.y, 0.15, accent, { count: 5, speed: 1.2, life: 0.35, size: 0.14, drag: 3, flat: 1 }, 2);
        break;
      case 'threadPull': {
        // A streak from the thread to the player.
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        for (let i = 0; i < 6; i++) this.particles.emit(e.x, e.y, 0.3 + i * 0.1, dx * 2.4, dy * 2.4, 0.4, accent, 0.4, 0.18, 0.04, 0, 1, 2.4);
        break;
      }
      case 'threadRecharge':
        this.fx.shockwave(p.x, p.y, 1.2, accent, false, false, false);
        break;
      case 'chainBind':
        this.particles.burst(e.x, e.y, 0.9, accent, { count: 10, speed: 2.2, life: 0.4, size: 0.18, drag: 3 }, 2.2);
        break;
      case 'chainShare':
        for (const id of w.traits.bound) {
          const a = w.actorById(id);
          if (a) this.particles.burst(a.x, a.y, 0.9, accent, { count: 4, speed: 1.5, life: 0.25, size: 0.15, drag: 3 }, 2);
        }
        break;
      case 'bloodPrice':
        this.particles.burst(p.x, p.y, 1.1, 0xe0123f, { count: 12, speed: 1.6, life: 0.5, size: 0.2, gravity: 4, drag: 2, up: 1.5 }, 2);
        break;
      case 'bloodHeal':
        this.particles.burst(p.x, p.y, 0.8, 0xff4d6d, { count: 10, speed: 1, life: 0.7, size: 0.2, gravity: -3, drag: 1.5, spread: 0.8 }, 2);
        break;
      case 'starAligned':
        this.particles.star(p.x, p.y, 2.35, 0xfff1c1, 5, 1.2, 0.35, 0.16, 3, 2.4, this.time);
        break;
      case 'starsSpent':
        this.particles.burst(p.x, p.y, 2.1, 0xfff1c1, { count: 8 * e.value, speed: 3.5, life: 0.45, size: 0.2, drag: 2.5 }, 2.6);
        break;
      case 'gravityTurn': {
        const gravity = ELEMENTS.gravity.color;
        this.fx.shockwave(p.x, p.y, 2.5, gravity, false, true);
        this.particles.ring(p.x, p.y, 0.8, 2.5, gravity, 24, { out: -6, up: 0.3, life: 0.35, size: 0.2, drag: 2 }, 2.2);
        break;
      }
      case 'fusionReady': // four hands close: motes fall inward, the opposite of the fusion's burst
        this.particles.ring(p.x, p.y, 1.2, 1.5, accent, 16, { out: -3.2, up: 0.4, life: 0.45, size: 0.18, drag: 1.5 }, 2.2);
        break;
      case 'hybridWeave':
        this.fx.shockwave(p.x, p.y, 1.6, accent, false, true);
        this.particles.burst(p.x, p.y, 1.2, accent, { count: 22, speed: 3, life: 0.5, size: 0.22, drag: 2.5, up: 1 }, 2.6);
        break;
    }
  }

  dispose(): void {
    for (const m of [this.threads, this.links, this.stars]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }
}
