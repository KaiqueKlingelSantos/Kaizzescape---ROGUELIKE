import * as THREE from 'three';
import { BOSS_RULES } from '../data/balance';
import type { BiomeLook } from '../data/artDirection';
import type { World } from '../sim/world';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Seconds for a patch's thorns to burst up, and the last seconds of its life over which they sink back. */
const RISE = 0.16;
const SINK = 0.5;
/** Geometry is authored for this radius and scaled to the patch's real radius (the hazard's exact extent). */
const BASE_RADIUS = 0.7;
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Ease-out with a small overshoot, 0 → 1 over k ∈ [0, 1]. */
function burst(k: number): number {
  const c = 1.7;
  const t = k - 1;
  return 1 + (c + 1) * t * t * t + c * t * t;
}

/**
 * A cluster of thorns filling a disc of BASE_RADIUS: a ring of outward-leaning thorns at the edge (so the hazard's
 * border is drawn by the thorns themselves) and a few taller ones inside. Flat-shaded, non-indexed, one draw.
 */
function thornClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const ring = 7;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2;
    const h = 0.32 + ((i * 37) % 5) * 0.04;
    parts.push(new THREE.ConeGeometry(0.06, h, 4).translate(0, h / 2, 0).rotateZ(-0.45).rotateY(-a).translate(Math.cos(a) * 0.52, 0, Math.sin(a) * 0.52));
  }
  for (const [x, z, h] of [[0.12, 0.08, 0.55], [-0.2, -0.1, 0.46], [0.05, -0.28, 0.4], [-0.08, 0.3, 0.44]] as const) {
    parts.push(new THREE.ConeGeometry(0.075, h, 4).translate(x, h / 2, z));
  }
  // Low root humps tying the thorns together.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    parts.push(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 5).rotateZ(Math.PI / 2).rotateY(-a).translate(Math.cos(a) * 0.15, 0.04, Math.sin(a) * 0.15));
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

/**
 * Thornveil's phase-3 trail (sim/arena.ts root patches): thorn clusters that burst up where the uprooted boss walked
 * and sink over their last half second, over a dark disc with the hazard's edge color, both exactly the patch radius
 * (the hurt area). Drawn from `world.rootPatches` every frame with two instanced meshes, allocation-free; hidden when
 * empty (they start visible so the floor's shader prewarm compiles their programs).
 */
export class RootPatchView {
  readonly group = new THREE.Group();
  private readonly thorns: THREE.InstancedMesh;
  private readonly discs: THREE.InstancedMesh;

  constructor(look: BiomeLook) {
    const max = BOSS_RULES.warden.trail.max;
    const m = look.materials;
    // Same dressing as the biome's hazard spikes: the patch hurts like a hazard tile, so it reads like one.
    const thornMat = new THREE.MeshStandardMaterial({ color: m.hazardSpike, emissive: new THREE.Color(m.hazardEdge), emissiveIntensity: 0.35, roughness: 0.7, flatShading: true });
    this.thorns = new THREE.InstancedMesh(thornClusterGeometry(), thornMat, max);
    this.thorns.castShadow = true;
    const discMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(m.hazardSpike).multiplyScalar(0.55), transparent: true, opacity: 0.6, depthWrite: false });
    this.discs = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), discMat, max);
    this.discs.renderOrder = 1;
    for (const mesh of [this.thorns, this.discs]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
    }
  }

  update(world: World): void {
    const life = BOSS_RULES.warden.trail.life;
    let n = 0;
    for (const r of world.rootPatches) {
      if (r.life <= 0) continue;
      const age = life - r.life;
      const grow = age < RISE ? burst(age / RISE) : r.life < SINK ? r.life / SINK : 1;
      const scale = r.radius / BASE_RADIUS;
      // A fixed turn per patch (from its id) so neighbouring clusters do not look stamped.
      tmpQ.setFromAxisAngle(UP, (r.id * 2.399) % (Math.PI * 2));
      tmpS.set(scale, scale * Math.max(0.0001, grow), scale);
      tmpP.set(r.x, 0, r.y);
      this.thorns.setMatrixAt(n, tmpM.compose(tmpP, tmpQ, tmpS));
      const d = r.radius * Math.min(1, Math.max(0.0001, grow));
      tmpS.set(d, 1, d);
      tmpP.set(r.x, 0.026, r.y);
      this.discs.setMatrixAt(n, tmpM.compose(tmpP, tmpQ, tmpS));
      n++;
    }
    this.thorns.count = n;
    this.discs.count = n;
    this.thorns.visible = n > 0;
    this.discs.visible = n > 0;
    if (n > 0) {
      this.thorns.instanceMatrix.needsUpdate = true;
      this.discs.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of [this.thorns, this.discs]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
