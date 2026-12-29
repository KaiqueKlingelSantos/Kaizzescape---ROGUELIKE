import * as THREE from 'three';
import { BOLT, STRAND } from '../data/boltVfx';
import type { ElementId } from '../data/elements';
import type { BeamSegment } from '../sim/types';
import { dressLooks, kinNumber, leadNumber, lookTexture } from './lookTexture';
import { STRAND_FRAG, STRAND_VERT } from './strandShapes';

/**
 * The player's lances and chains (docs/combat-overhaul/COMBAT_ART_DIRECTION.md): one instanced draw for all of them, each in
 * the matter of its elements. A lance is as wide as it hits. Pooled in fixed arrays: nothing is allocated per cast.
 */
const CAP = STRAND.cap;

function sheets(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  // The light on the floor first (z = 1), then the sheet itself.
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 1, 1, -1, 1, 0, 1, 1, 1, 1, 1, 0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6]);
  return g;
}

export class StrandView {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly way = new Float32Array(CAP * 4);
  private readonly look = new Float32Array(CAP * 4);
  private readonly state = new Float32Array(CAP * 4);
  private readonly parts: THREE.InstancedBufferAttribute[];
  private readonly looks = lookTexture();
  private n = 0;
  private calm = false;

  constructor() {
    const g = sheets();
    this.parts = ([['aWay', this.way], ['aLook', this.look], ['aState', this.state]] as const).map(([name, array]) => {
      const a = new THREE.InstancedBufferAttribute(array, 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: STRAND_VERT, fragmentShader: STRAND_FRAG, uniforms: { uTime: { value: 0 }, uJump: { value: 14 }, uLooks: { value: this.looks } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.group.add(this.mesh);
    this.dress();
  }

  set reduceFlashing(on: boolean) {
    if (on === this.calm) return;
    this.calm = on;
    this.dress();
  }

  /** Pieces still on screen. */
  get live(): number { return this.n; }

  private dress(): void {
    dressLooks(this.looks, this.calm ? BOLT.hdr.reduced : BOLT.hdr.hot, this.calm ? 0.9 : 1.1);
    this.mesh.material.uniforms.uJump.value = this.calm ? 3 : 14;
  }

  private push(x0: number, y0: number, x1: number, y1: number, half: number, before: number, gain: number, els: readonly ElementId[], seed: number, chain: boolean): void {
    // Full: the oldest gives way.
    if (this.n >= CAP) this.drop(0);
    const i = this.n++ * 4;
    this.way[i] = x0; this.way[i + 1] = y0; this.way[i + 2] = x1; this.way[i + 3] = y1;
    this.look[i] = leadNumber(els); this.look[i + 1] = kinNumber(els); this.look[i + 2] = seed; this.look[i + 3] = chain ? 1 : 0;
    this.state[i] = half; this.state[i + 1] = 1; this.state[i + 2] = before; this.state[i + 3] = gain;
  }

  private drop(i: number): void {
    this.n--;
    for (const a of [this.way, this.look, this.state]) a.copyWithin(i * 4, (i + 1) * 4, (this.n + 1) * 4);
  }

  lance(segments: readonly BeamSegment[], halfWidth: number, els: readonly ElementId[], gain = 1): void {
    const seed = Math.random() * 40;
    for (const s of segments) if (Math.hypot(s.x1 - s.x0, s.y1 - s.y0) > 0.05) this.push(s.x0, s.y0, s.x1, s.y1, halfWidth, 0, gain, els, seed, false);
  }

  chain(points: ReadonlyArray<{ x: number; y: number }>, els: readonly ElementId[]): void {
    for (let i = 1; i < points.length; i++) this.push(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y, STRAND.chain, 0, 1, els, Math.random() * 40, true);
  }

  update(dt: number): void {
    this.mesh.material.uniforms.uTime.value += dt;
    for (let i = this.n - 1; i >= 0; i--) if ((this.state[i * 4 + 1] -= dt / STRAND.life) <= 0) this.drop(i);
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const a of this.parts) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = this.n > 0;
    }
  }

  beginPrewarm(): void { this.mesh.visible = true; }
  endPrewarm(): void { this.mesh.visible = this.n > 0; }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.looks.dispose();
  }
}
