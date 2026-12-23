import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ANIMATION, HEARTH_LOOK, pulse, seamVeilColor } from '../data/artDirection';
import { HEARTH_PROPS, HEARTH_STATION_BY_ID, type HearthPropDef, type HearthPropKind } from '../data/hearth';
import type { Floor } from '../world/dungeon';
import { applyActorShader, createActorUniforms } from './actorShader';
import { disposeTree } from './dispose';
import { breath, hammerCycle } from './procAnim';

/**
 * The Weavers' Hearth set pieces (spec HUB_AND_PROGRESSION H3, step H3b): the cabin, forge, anvil, stall, crates,
 * Star Table, the Hall of Weavers' arch, the seams' veils and the hearth fire on the layout's prop tiles
 * (`HEARTH_PROPS`), and the two NPCs, Garrow Vane the Threadsmith and Sel Marrow the Echo Peddler, with idle loops.
 *
 * Procedural low-poly pieces built from primitives (no external asset). Each piece carries its color in a vertex
 * color, so every static prop shares one mesh and one material (one draw), the glows share three unlit meshes
 * (fire, veils, small glows) and each NPC is a few meshes: the whole Hearth adds a handful of draws
 * (`HEARTH_LOOK.maxDraws`). `update` writes transforms and three material colors and allocates nothing.
 */

const L = HEARTH_LOOK;
const P = L.props;
const A = ANIMATION.hearth;

/** One placed prop: its kind, the footprint center (three.js x, z) and the yaw its front (+z) was turned to. */
export interface PlacedProp { kind: HearthPropKind; x: number; z: number; yaw: number }
export interface PlacedVeil { station: string; x: number; z: number; yaw: number; color: number }
export interface NpcView {
  kind: 'threadsmith' | 'peddler';
  root: THREE.Group;
  body: THREE.Group;
  parts: Record<string, THREE.Object3D>;
}

/** Colored primitives merged into one mesh: each piece's color (times an intensity, for glows) rides in a vertex color. */
class Batch {
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly color = new THREE.Color();

  add(geo: THREE.BufferGeometry, hex: number, matrix: THREE.Matrix4, intensity = 1): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    this.color.setHex(hex).multiplyScalar(intensity);
    const n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      colors[i * 3] = this.color.r;
      colors[i * 3 + 1] = this.color.g;
      colors[i * 3 + 2] = this.color.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geos.push(g);
  }

  /** The merged mesh, added to `parent`; null when nothing was added. */
  build(parent: THREE.Object3D, material: THREE.Material, name: string, castShadow: boolean): THREE.Mesh | null {
    if (this.geos.length === 0) return null;
    const merged = mergeGeometries(this.geos, false);
    for (const g of this.geos) g.dispose();
    this.geos.length = 0;
    if (!merged) throw new Error(`HearthView: the ${name} pieces could not be merged`);
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = castShadow;
    parent.add(mesh);
    return mesh;
  }
}

/** Places pieces in a local frame: origin on the floor, +z the front, turned by `yaw` about y. */
class Frame {
  private readonly base = new THREE.Matrix4();
  private readonly local = new THREE.Object3D();
  private readonly m = new THREE.Matrix4();

  at(x: number, z: number, yaw: number): this {
    this.base.makeRotationY(yaw).setPosition(x, 0, z);
    return this;
  }

  put(batch: Batch, geo: THREE.BufferGeometry, hex: number, x: number, y: number, z: number, o: PieceOpts = {}): void {
    const l = this.local;
    l.position.set(x, y, z);
    l.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    l.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    l.updateMatrix();
    this.m.multiplyMatrices(this.base, l.matrix);
    batch.add(geo, hex, this.m, o.glow ?? 1);
  }
}

interface PieceOpts { rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; glow?: number }

const yawToward = (dx: number, dz: number) => Math.atan2(dx, dz);

/** A lens (a cut in the Weave): `w` half-width, `h` half-height, tapering to points at the top and the bottom. */
function lens(target: THREE.Path, w: number, h: number, steps = 14): THREE.Path {
  for (let i = 0; i <= steps; i++) {
    const t = -1 + (2 * i) / steps;
    const x = w * Math.pow(1 - t * t, 0.7);
    if (i === 0) target.moveTo(x, h * t);
    else target.lineTo(x, h * t);
  }
  for (let i = steps - 1; i > 0; i--) {
    const t = -1 + (2 * i) / steps;
    target.lineTo(-w * Math.pow(1 - t * t, 0.7), h * t);
  }
  return target;
}

export class HearthView {
  readonly group = new THREE.Group();
  readonly placed: PlacedProp[] = [];
  readonly veils: PlacedVeil[] = [];
  readonly npcs: NpcView[] = [];
  /** Unlit glow materials (vertex colors carry each piece's color and intensity); their color is the shared pulse. */
  readonly fireMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  readonly veilMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  readonly glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  reduceFlashing = false;

  private readonly propMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  private readonly npcMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true });
  private readonly props = new Batch();
  private readonly glows = new Batch();
  private readonly fire = new Batch();
  private readonly flameBatch = new Batch();
  private readonly veilBatch = new Batch();
  private readonly frame = new Frame();
  /** Primitives built once and copied into batches; released when the view is built. */
  private readonly temp: THREE.BufferGeometry[] = [];
  private flames: THREE.Mesh | null = null;
  private time = 0;
  /** The middle of the stations (sim tiles): the center of the menu backdrop's camera loop. */
  private readonly plaza = { x: 0, y: 0 };

  constructor(private readonly floor: Floor) {
    this.group.name = 'hearth';
    applyActorShader(this.npcMaterial, createActorUniforms(L.npcRim.color, L.npcRim.strength));
    for (const p of HEARTH_PROPS) this.placeProp(p);
    this.props.build(this.group, this.propMaterial, 'hearth.props', true);
    this.glows.build(this.group, this.glowMaterial, 'hearth.glows', false);
    this.fire.build(this.group, this.fireMaterial, 'hearth.embers', false);
    this.flames = this.flameBatch.build(this.group, this.fireMaterial, 'hearth.flames', false);
    if (this.flames) {
      // The flames scale about the fire's center: their mesh is built around the origin and moved there.
      const fire = this.placed.find((p) => p.kind === 'hearthFire')!;
      this.flames.position.set(fire.x, 0, fire.z);
    }
    this.veilBatch.build(this.group, this.veilMaterial, 'hearth.veils', false);
    for (const g of this.temp) g.dispose();
    this.temp.length = 0;
    const stations = floor.stations ?? [];
    for (const s of stations) { this.plaza.x += s.x + 0.5; this.plaza.y += s.y + 0.5; }
    if (stations.length) { this.plaza.x /= stations.length; this.plaza.y /= stations.length; }
  }

  /**
   * The menu backdrop's camera offset from the hero (`px`, `py`) at time `t` (sim tiles), written into `out`: a loop
   * of `HEARTH_LOOK.backdrop.radius` around the middle of the stations (spec D14). Allocates nothing; pass a fixed
   * `t` to hold the view still.
   */
  backdropOffset(t: number, px: number, py: number, out: { x: number; y: number }): void {
    const B = L.backdrop;
    const a = B.startAngle + (t / B.period) * Math.PI * 2;
    out.x = this.plaza.x + Math.cos(a) * B.radius - px;
    out.y = this.plaza.y + Math.sin(a) * B.radius - py;
  }

  /** Draws this view adds to a frame (visible meshes; shadow passes not counted). */
  drawCount(): number {
    let n = 0;
    this.group.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) n++; });
    return n;
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    const rf = this.reduceFlashing;
    this.fireMaterial.color.setScalar(1 + pulse(t, 'hearthFire', rf));
    this.veilMaterial.color.setScalar(1 + pulse(t, 'seamVeil', rf));
    this.glowMaterial.color.setScalar(1 + pulse(t, 'decorGlow', rf));
    // The flames lick upward (shape, not brightness): two slow sines under 1.5 Hz.
    if (this.flames) this.flames.scale.y = 1 + 0.08 * Math.sin(t * 5.3) + 0.05 * Math.sin(t * 8.1 + 1.3);
    for (const n of this.npcs) {
      if (n.kind === 'threadsmith') {
        n.parts.hammerArm.rotation.x = A.armRest + (A.armRaised - A.armRest) * hammerCycle(t);
        n.body.scale.y = 1 + breath(t, 0.1);
      } else {
        const sway = Math.sin(t * A.swayHz * Math.PI * 2);
        n.body.rotation.z = sway * A.swayAngle;
        n.body.scale.y = 1 + breath(t, 0.55);
        n.parts.hat.rotation.z = Math.sin(t * A.swayHz * Math.PI * 2 + 0.6) * A.swayAngle * 0.6;
        n.parts.jars.rotation.z = Math.sin(t * A.jarHz * Math.PI * 2) * A.jarAngle;
        n.parts.jars.rotation.x = Math.sin(t * A.jarHz * 0.8 * Math.PI * 2 + 1) * A.jarAngle * 0.5;
        const g = Math.max(0, Math.sin(t * A.gestureHz * Math.PI * 2));
        n.parts.armL.rotation.x = -A.gestureAngle * g * g;
      }
    }
  }

  dispose(): void {
    disposeTree(this.group);
    this.group.clear();
    this.npcs.length = 0;
    this.flames = null;
  }

  // ------------------------------------------------------------------ placement

  private g<T extends THREE.BufferGeometry>(geo: T): T {
    this.temp.push(geo);
    return geo;
  }

  private stationCenter(id: string): { x: number; z: number } {
    const s = this.floor.stations?.find((x) => x.id === id);
    if (!s) throw new Error(`HearthView: the floor has no station ${id}`);
    return { x: s.x + 0.5, z: s.y + 0.5 };
  }

  private propCenter(kind: HearthPropKind): { x: number; z: number } {
    const p = HEARTH_PROPS.find((x) => x.kind === kind)!;
    return { x: p.x + p.w / 2, z: p.y + p.h / 2 };
  }

  private yawFor(p: HearthPropDef, x: number, z: number): number {
    switch (p.kind) {
      case 'threadsmith': {
        const a = this.propCenter('anvil');
        return yawToward(a.x - x, a.z - z);
      }
      case 'peddler': {
        // Half toward her customers, half toward the camera (screen-down is +x +z), so her face is seen.
        const s = this.stationCenter(p.station!);
        const d = Math.hypot(s.x - x, s.z - z);
        return yawToward((s.x - x) / d + Math.SQRT1_2, (s.z - z) / d + Math.SQRT1_2);
      }
      case 'cabin':
      case 'starTable':
      case 'hearthFire':
        return 0;
      case 'crate':
        return 0.35;
      default: {
        const s = this.stationCenter(p.station!);
        return yawToward(s.x - x, s.z - z);
      }
    }
  }

  private placeProp(p: HearthPropDef): void {
    const x = p.x + p.w / 2;
    const z = p.y + p.h / 2;
    const yaw = this.yawFor(p, x, z);
    this.placed.push({ kind: p.kind, x, z, yaw });
    const f = this.frame.at(x, z, yaw);
    switch (p.kind) {
      case 'seamVeil': return this.veil(f, p, x, z, yaw);
      case 'forge': return this.forge(f);
      case 'anvil': return this.anvil(f);
      case 'cabin': return this.cabin(f);
      case 'stall': return this.stall(f);
      case 'crate': return this.crates(f);
      case 'hallFacade': return this.hall(f);
      case 'starTable': return this.starTable(f);
      case 'hearthFire': return this.hearthFire(f);
      case 'threadsmith': return this.garrow(x, z, yaw);
      case 'peddler': return this.sel(x, z, yaw);
    }
  }

  // ------------------------------------------------------------------ props

  /** A seam: a cut in the air between two thread-wrapped posts, lit from within by the layer it opens. */
  private veil(f: Frame, p: HearthPropDef, x: number, z: number, yaw: number): void {
    const color = seamVeilColor(HEARTH_STATION_BY_ID.get(p.station!)!.target!);
    this.veils.push({ station: p.station!, x, z, yaw, color });
    const edge = new THREE.Shape();
    lens(edge, 0.4, 1.1);
    edge.holes.push(lens(new THREE.Path(), 0.27, 0.98));
    f.put(this.veilBatch, this.g(new THREE.ShapeGeometry(edge)), color, 0, 1.32, 0, { glow: L.veil.edgeIntensity });
    // Light wells up toward the cut and dies in its dark heart; both faces, a hair apart so they never fight.
    L.veil.wells.forEach(([w, h, k], i) => {
      const well = this.g(new THREE.ShapeGeometry(lens(new THREE.Shape(), w, h) as THREE.Shape));
      for (const face of [-1, 1]) f.put(this.veilBatch, well, k > 0 ? color : L.veil.core, 0, 1.32, face * i * 0.004, { glow: k || 1 });
    });
    // The Weave's cut threads still hang in it.
    for (const [tx, len] of L.veil.threads) for (const face of [-1, 1]) f.put(this.veilBatch, this.g(new THREE.PlaneGeometry(0.014, len)), color, tx, 1.32 + 0.9 * (1 - Math.abs(tx) * 2.4) - len / 2, face * 0.02, { glow: L.veil.edgeIntensity });
    f.put(this.props, this.g(new THREE.BoxGeometry(1.0, 0.14, 0.5)), P.stone, 0, 0.07, 0);
    for (const s of [-1, 1]) {
      f.put(this.props, this.g(new THREE.CylinderGeometry(0.055, 0.07, 2.6, 6)), P.woodDark, 0.47 * s, 1.37, 0);
      for (const y of [0.55, 1.25, 1.95]) f.put(this.props, this.g(new THREE.TorusGeometry(0.075, 0.025, 4, 8)), P.cloth, 0.47 * s, y, 0, { rx: Math.PI / 2 });
      f.put(this.props, this.g(new THREE.ConeGeometry(0.08, 0.16, 6)), P.brass, 0.47 * s, 2.74, 0);
    }
    // A slack thread between the post tops.
    f.put(this.props, this.g(new THREE.CylinderGeometry(0.018, 0.018, 0.94, 4)), P.cloth, 0, 2.5, 0, { rz: Math.PI / 2 });
  }

  /** The forge: a stone hearth with glowing coals in its mouth, a tapering chimney and a bellows. */
  private forge(f: Frame): void {
    f.put(this.props, this.g(new THREE.BoxGeometry(0.95, 0.95, 0.9)), P.stone, 0, 0.475, -0.02);
    f.put(this.props, this.g(new THREE.BoxGeometry(1.02, 0.1, 0.96)), P.iron, 0, 0.98, -0.02);
    f.put(this.props, this.g(new THREE.BoxGeometry(0.55, 0.36, 0.1)), P.iron, 0, 0.55, 0.42);
    f.put(this.fire, this.g(new THREE.DodecahedronGeometry(0.13, 0)), L.fire.ember, -0.12, 0.47, 0.4, { sy: 0.6, glow: L.fire.emberIntensity });
    f.put(this.fire, this.g(new THREE.DodecahedronGeometry(0.11, 0)), L.fire.ember, 0.12, 0.46, 0.4, { sy: 0.6, glow: L.fire.emberIntensity });
    f.put(this.props, this.g(new THREE.CylinderGeometry(0.2, 0.32, 1.5, 4)), P.stone, 0, 1.75, -0.18, { ry: Math.PI / 4 });
    f.put(this.props, this.g(new THREE.BoxGeometry(0.42, 0.1, 0.42)), P.iron, 0, 2.52, -0.18);
    // Bellows on the side, pointing at the coals.
    f.put(this.props, this.g(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 3)), P.canvas, 0.62, 0.62, 0.12, { rz: Math.PI / 2, sy: 1.6 });
    f.put(this.props, this.g(new THREE.BoxGeometry(0.06, 0.06, 0.4)), P.wood, 0.62, 0.62, 0.42);
  }

  /** The anvil on a stump, a coil of prison thread glowing on its face, a quench bucket beside it. */
  private anvil(f: Frame): void {
    f.put(this.props, this.g(new THREE.CylinderGeometry(0.3, 0.34, 0.45, 8)), P.woodDark, 0, 0.225, 0);
    f.put(this.props, this.g(new THREE.BoxGeometry(0.22, 0.16, 0.2)), P.iron, 0, 0.53, 0);
    f.put(this.props, this.g(new THREE.BoxGeometry(0.56, 0.12, 0.26)), P.iron, 0, 0.66, 0);
    f.put(this.props, this.g(new THREE.ConeGeometry(0.1, 0.32, 6)), P.iron, 0.42, 0.67, 0, { rz: -Math.PI / 2 });
    f.put(this.glows, this.g(new THREE.TorusGeometry(0.09, 0.022, 4, 12)), L.garrow.thread, -0.06, 0.735, 0, { rx: Math.PI / 2, glow: L.garrow.threadIntensity });
    f.put(this.glows, this.g(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4)), L.garrow.thread, 0.12, 0.74, 0.04, { rz: Math.PI / 2, ry: 0.4, glow: L.garrow.threadIntensity });
    f.put(this.props, this.g(new THREE.CylinderGeometry(0.17, 0.14, 0.34, 8)), P.wood, 0.36, 0.17, 0.32);
  }

  /** Garrow Vane's cabin: plank walls, a gabled roof, a stone chimney, a door and a warm window toward the camera. */
  private cabin(f: Frame): void {
    f.put(this.props, this.g(new THREE.BoxGeometry(2.6, 1.8, 2.5)), P.wood, 0, 0.9, -0.05);
    for (const y of [0.45, 0.9, 1.35]) {
      f.put(this.props, this.g(new THREE.BoxGeometry(2.64, 0.06, 0.04)), P.woodDark, 0, y, 1.22);
      f.put(this.props, this.g(new THREE.BoxGeometry(0.04, 0.06, 2.54)), P.woodDark, 1.32, y, -0.05);
    }
    for (const s of [-1, 1]) {
      f.put(this.props, this.g(new THREE.BoxGeometry(1.62, 0.1, 2.9)), P.woodDark, 0.68 * s, 2.25, -0.05, { rz: -0.62 * s });
    }
    f.put(this.props, this.g(new THREE.BoxGeometry(0.4, 1.3, 0.4)), P.stone, -0.75, 2.45, -0.75);
    f.put(this.props, this.g(new THREE.BoxGeometry(0.66, 1.3, 0.06)), P.woodDark, 0.45, 0.65, 1.22);
    f.put(this.props, this.g(new THREE.SphereGeometry(0.035, 4, 3)), P.brass, 0.68, 0.66, 1.26);
    f.put(this.fire, this.g(new THREE.BoxGeometry(0.04, 0.4, 0.5)), L.fire.flame, 1.31, 1.05, 0.1, { glow: L.fire.emberIntensity });
    f.put(this.props, this.g(new THREE.BoxGeometry(0.06, 0.5, 0.62)), P.woodDark, 1.33, 1.05, 0.1);
    f.put(this.props, this.g(new THREE.BoxGeometry(0.9, 0.12, 0.5)), P.stone, 0.45, 0.06, 1.48);
  }

  /** Sel Marrow's stall: a counter under a striped awning, jars of echoes and bundles for sale, a brass scale. */
  private stall(f: Frame): void {
    f.put(this.props, this.g(new THREE.BoxGeometry(1.8, 0.85, 0.6)), P.wood, 0, 0.425, 0.05);
    f.put(this.props, this.g(new THREE.BoxGeometry(1.9, 0.06, 0.7)), P.woodDark, 0, 0.88, 0.05);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) f.put(this.props, this.g(new THREE.CylinderGeometry(0.04, 0.05, 2.1, 5)), P.woodDark, 0.88 * sx, 1.05, 0.3 * sz - 0.05);
    }
    for (let i = 0; i < 5; i++) {
      f.put(this.props, this.g(new THREE.BoxGeometry(0.38, 0.04, 1.1)), i % 2 ? P.canvas : P.cloth, -0.76 + i * 0.38, 2.12, 0.15, { rx: 0.32 });
    }
    for (const [jx, h] of [[-0.6, 0.16], [-0.42, 0.12], [-0.26, 0.18], [0.5, 0.13]] as const) {
      f.put(this.glows, this.g(new THREE.CylinderGeometry(0.05, 0.05, h, 6)), L.sel.jar, jx, 0.91 + h / 2, 0.12, { glow: L.sel.jarIntensity });
    }
    f.put(this.props, this.g(new THREE.BoxGeometry(0.3, 0.16, 0.22)), P.canvas, 0.1, 0.99, 0.05, { ry: 0.3 });
    f.put(this.props, this.g(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 4)), P.brass, 0.72, 1.1, 0.0);
    f.put(this.props, this.g(new THREE.BoxGeometry(0.34, 0.02, 0.02)), P.brass, 0.72, 1.3, 0.0);
    for (const s of [-1, 1]) f.put(this.props, this.g(new THREE.CylinderGeometry(0.07, 0.05, 0.03, 8)), P.brass, 0.72 + 0.16 * s, 1.16, 0.0);
  }

  /** Two stacked crates and a sack. */
  private crates(f: Frame): void {
    f.put(this.props, this.g(new THREE.BoxGeometry(0.7, 0.6, 0.7)), P.wood, 0, 0.3, 0);
    f.put(this.props, this.g(new THREE.BoxGeometry(0.72, 0.08, 0.08)), P.woodDark, 0, 0.3, 0.33);
    f.put(this.props, this.g(new THREE.BoxGeometry(0.5, 0.45, 0.5)), P.wood, 0.05, 0.83, -0.02, { ry: 0.4 });
    f.put(this.props, this.g(new THREE.SphereGeometry(0.26, 7, 5)), P.canvas, 0.45, 0.22, 0.3, { sy: 0.85 });
  }

  /** The Hall of Weavers: a tall stone arch with a woven banner and a lilac sigil, on two steps. */
  private hall(f: Frame): void {
    for (let i = 0; i < 2; i++) f.put(this.props, this.g(new THREE.BoxGeometry(2.9 - i * 0.4, 0.14, 1.6 - i * 0.4)), P.stone, 0, 0.07 + i * 0.14, 0);
    for (const s of [-1, 1]) {
      f.put(this.props, this.g(new THREE.BoxGeometry(0.55, 3.6, 0.6)), P.stone, 1.1 * s, 2.08, 0);
      f.put(this.props, this.g(new THREE.BoxGeometry(0.7, 0.2, 0.74)), P.iron, 1.1 * s, 0.38, 0);
      f.put(this.props, this.g(new THREE.BoxGeometry(0.7, 0.2, 0.74)), P.iron, 1.1 * s, 3.82, 0);
    }
    f.put(this.props, this.g(new THREE.BoxGeometry(3.0, 0.5, 0.8)), P.stone, 0, 4.15, 0);
    f.put(this.props, this.g(new THREE.CylinderGeometry(0.95, 0.95, 0.7, 3)), P.stone, 0, 4.62, 0, { rz: Math.PI / 2, ry: Math.PI / 2, sx: 0.55, sz: 1.5 });
    // The banner hangs in the arch; both faces read (the camera sees the arch from behind its plaza side).
    f.put(this.props, this.g(new THREE.BoxGeometry(1.3, 2.7, 0.05)), P.cloth, 0, 2.5, 0);
    f.put(this.props, this.g(new THREE.BoxGeometry(1.36, 0.08, 0.1)), P.brass, 0, 3.86, 0);
    for (const s of [-1, 1]) {
      f.put(this.glows, this.g(new THREE.OctahedronGeometry(0.2, 0)), L.garrow.thread, 0, 2.7, 0.06 * s, { sz: 0.15, glow: L.garrow.threadIntensity });
      f.put(this.glows, this.g(new THREE.TorusGeometry(0.34, 0.025, 4, 18)), L.garrow.thread, 0, 2.7, 0.05 * s, { glow: L.garrow.threadIntensity });
    }
  }

  /** The Star Table: a round stone table inlaid with a star map, under a brass ring. */
  private starTable(f: Frame): void {
    f.put(this.props, this.g(new THREE.CylinderGeometry(0.28, 0.42, 0.8, 8)), P.stone, 0, 0.4, 0);
    f.put(this.props, this.g(new THREE.CylinderGeometry(0.88, 0.82, 0.14, 12)), P.stone, 0, 0.87, 0);
    f.put(this.props, this.g(new THREE.CylinderGeometry(0.74, 0.74, 0.02, 12)), P.iron, 0, 0.95, 0);
    const stars: Array<[number, number]> = [[-0.42, -0.2], [-0.2, -0.38], [0.05, -0.22], [0.3, -0.35], [0.46, -0.05], [0.22, 0.12], [-0.05, 0.3], [-0.35, 0.22], [0.12, 0.48], [-0.52, 0.02]];
    stars.forEach(([sx, sz], i) => {
      f.put(this.glows, this.g(new THREE.OctahedronGeometry(i % 3 === 0 ? 0.05 : 0.032, 0)), L.sel.jar, sx, 0.98, sz, { sy: 0.5, glow: L.sel.jarIntensity });
    });
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [6, 7], [6, 8]] as const) {
      const [ax, az] = stars[a];
      const [bx, bz] = stars[b];
      const len = Math.hypot(bx - ax, bz - az);
      f.put(this.glows, this.g(new THREE.BoxGeometry(0.008, 0.004, len)), L.sel.jar, (ax + bx) / 2, 0.966, (az + bz) / 2, { ry: Math.atan2(bx - ax, bz - az), glow: L.sel.jarIntensity * 0.6 });
    }
    f.put(this.props, this.g(new THREE.TorusGeometry(0.62, 0.022, 4, 28)), P.brass, 0, 1.45, 0, { rx: 1.15, rz: 0.3 });
    for (const s of [-1, 1]) f.put(this.props, this.g(new THREE.CylinderGeometry(0.018, 0.018, 0.55, 4)), P.brass, 0.55 * s, 1.2, 0.1, { rz: -0.35 * s });
  }

  /** The hearth fire at the plaza's heart: a stone ring, crossed logs, an ember bed, flames and a pot on a tripod. */
  private hearthFire(f: Frame): void {
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      f.put(this.props, this.g(new THREE.DodecahedronGeometry(0.2, 0)), L.fire.stone, Math.sin(a) * 0.82, 0.12, Math.cos(a) * 0.82, { ry: a, sy: 0.7 });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI + 0.4;
      f.put(this.props, this.g(new THREE.CylinderGeometry(0.07, 0.08, 1.0, 6)), P.woodDark, 0, 0.16, 0, { rz: Math.PI / 2 - 0.18, ry: a });
    }
    f.put(this.fire, this.g(new THREE.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2)), L.fire.ember, 0, 0.02, 0, { sy: 0.24, glow: L.fire.emberIntensity });
    // Flame tongues, built around the origin: the flames mesh is moved to the fire and scaled by `update`.
    const flame = new Frame().at(0, 0, 0);
    const tongues: Array<[number, number, number, number]> = [[0, 0, 0.26, 0.95], [0.18, 0.08, 0.16, 0.62], [-0.16, 0.1, 0.17, 0.7], [0.05, -0.18, 0.15, 0.58], [-0.08, -0.12, 0.12, 0.5]];
    for (const [tx, tz, r, h] of tongues) {
      flame.put(this.flameBatch, this.g(new THREE.ConeGeometry(r, h, 6)), L.fire.flame, tx, 0.1 + h / 2, tz, { glow: L.fire.flameIntensity });
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      f.put(this.props, this.g(new THREE.CylinderGeometry(0.025, 0.03, 1.9, 4)), P.iron, Math.sin(a) * 0.5, 0.88, Math.cos(a) * 0.5, { rx: Math.cos(a) * -0.26, rz: Math.sin(a) * 0.26 });
    }
    f.put(this.props, this.g(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 3)), P.iron, 0, 1.55, 0);
    f.put(this.props, this.g(new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), P.iron, 0, 1.42, 0);
  }

  // ------------------------------------------------------------------ NPCs

  private npc(kind: NpcView['kind'], x: number, z: number, yaw: number): NpcView {
    const root = new THREE.Group();
    root.name = `hearth.npc.${kind}`;
    root.position.set(x, 0, z);
    root.rotation.y = yaw;
    const body = new THREE.Group();
    root.add(body);
    this.group.add(root);
    const view: NpcView = { kind, root, body, parts: {} };
    this.npcs.push(view);
    return view;
  }

  /** A group under `parent` at a pivot, registered as an animated part. */
  private part(view: NpcView, name: string, parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    view.parts[name] = g;
    return g;
  }

  /**
   * Garrow Vane, the Threadsmith: broad and hunched over his anvil in a leather apron, a full beard under a soot cap,
   * tongs in the left hand and the hammer arm (the animated part) lifting and striking.
   */
  private garrow(x: number, z: number, yaw: number): void {
    const C = L.garrow;
    const v = this.npc('threadsmith', x, z, yaw);
    const f = new Frame().at(0, 0, 0);
    const b = new Batch();
    for (const s of [-1, 1]) {
      f.put(b, this.g(new THREE.BoxGeometry(0.2, 0.16, 0.3)), C.hair, 0.16 * s, 0.08, 0.04);
      f.put(b, this.g(new THREE.CylinderGeometry(0.11, 0.13, 0.62, 6)), C.apron, 0.15 * s, 0.46, 0);
      f.put(b, this.g(new THREE.SphereGeometry(0.21, 7, 5)), C.shirt, 0.38 * s, 1.36, 0.02);
    }
    f.put(b, this.g(new THREE.CylinderGeometry(0.4, 0.32, 0.78, 8)), C.shirt, 0, 1.08, 0, { rx: 0.18, sz: 0.82 });
    f.put(b, this.g(new THREE.BoxGeometry(0.56, 0.92, 0.06)), C.apron, 0, 0.86, 0.29, { rx: 0.1 });
    f.put(b, this.g(new THREE.TorusGeometry(0.34, 0.035, 4, 12)), C.hammer, 0, 0.84, 0.02, { rx: Math.PI / 2, sz: 0.82 });
    f.put(b, this.g(new THREE.SphereGeometry(0.17, 8, 6)), C.skin, 0, 1.6, 0.12);
    f.put(b, this.g(new THREE.ConeGeometry(0.15, 0.36, 7)), C.hair, 0, 1.42, 0.2, { rx: Math.PI + 0.25 });
    f.put(b, this.g(new THREE.SphereGeometry(0.18, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2)), C.hair, 0, 1.66, 0.1, { rx: -0.2 });
    f.put(b, this.g(new THREE.SphereGeometry(0.04, 4, 3)), C.skin, 0, 1.58, 0.29);
    // Left arm forward, the tongs reaching for the anvil.
    f.put(b, this.g(new THREE.CylinderGeometry(0.09, 0.085, 0.62, 6)), C.shirt, -0.44, 1.12, 0.16, { rx: -0.7, rz: -0.1 });
    f.put(b, this.g(new THREE.SphereGeometry(0.09, 6, 4)), C.skin, -0.42, 0.9, 0.42);
    for (const s of [-1, 1]) f.put(b, this.g(new THREE.BoxGeometry(0.025, 0.025, 0.55)), C.hammer, -0.38 + 0.03 * s, 0.84, 0.68, { rx: 0.25 });
    b.build(v.body, this.npcMaterial, 'hearth.npc.threadsmith.body', true);
    // The hammer arm: shoulder pivot; at rest the hammer head lies on the anvil, raised it is overhead.
    const arm = this.part(v, 'hammerArm', v.body, 0.4, 1.38, 0.04);
    const a = new Batch();
    f.put(a, this.g(new THREE.CylinderGeometry(0.1, 0.09, 0.46, 6)), C.shirt, 0, -0.22, 0);
    f.put(a, this.g(new THREE.CylinderGeometry(0.09, 0.08, 0.36, 6)), C.skin, 0, -0.58, 0);
    f.put(a, this.g(new THREE.SphereGeometry(0.09, 6, 4)), C.skin, 0, -0.78, 0);
    // Handle along (0, -0.75, 0.66) in the arm's frame: forward and slightly down at rest.
    const phi = Math.atan2(0.66, -0.75);
    f.put(a, this.g(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 5)), C.apron, 0, -0.78 - 0.75 * 0.275, 0.66 * 0.275, { rx: phi });
    f.put(a, this.g(new THREE.BoxGeometry(0.13, 0.13, 0.28)), C.hammer, 0, -0.78 - 0.75 * 0.55, 0.66 * 0.55, { rx: phi });
    a.build(arm, this.npcMaterial, 'hearth.npc.threadsmith.arm', true);
    arm.rotation.x = A.armRest;
  }

  /**
   * Sel Marrow, the Echo Peddler: tall and thin in layered plum robes, a crook staff with a hanging jar-lantern, and a
   * wide hat hung with small jars of echoes that swing as she sways; her free arm offers a jar now and then.
   */
  private sel(x: number, z: number, yaw: number): void {
    const C = L.sel;
    const v = this.npc('peddler', x, z, yaw);
    const f = new Frame().at(0, 0, 0);
    const b = new Batch();
    const glow = new Batch();
    f.put(b, this.g(new THREE.CylinderGeometry(0.2, 0.46, 1.36, 9)), C.robe, 0, 0.68, 0);
    f.put(b, this.g(new THREE.BoxGeometry(0.2, 1.12, 0.04)), C.robeInner, 0, 0.62, 0.33, { rx: -0.19 });
    f.put(b, this.g(new THREE.CylinderGeometry(0.2, 0.38, 0.34, 9)), C.robeInner, 0, 1.44, 0);
    f.put(b, this.g(new THREE.CylinderGeometry(0.1, 0.13, 0.2, 6)), C.robe, 0, 1.66, 0);
    f.put(b, this.g(new THREE.SphereGeometry(0.15, 8, 6)), C.skin, 0, 1.8, 0.03);
    f.put(b, this.g(new THREE.ConeGeometry(0.035, 0.08, 4)), C.skin, 0, 1.79, 0.18, { rx: Math.PI / 2 });
    // Right arm down to the staff; the crook carries a jar-lantern.
    f.put(b, this.g(new THREE.CylinderGeometry(0.07, 0.06, 0.66, 6)), C.robe, 0.3, 1.22, 0.06, { rz: 0.32 });
    f.put(b, this.g(new THREE.SphereGeometry(0.065, 6, 4)), C.skin, 0.42, 0.96, 0.12);
    f.put(b, this.g(new THREE.CylinderGeometry(0.028, 0.03, 2.3, 5)), P.woodDark, 0.44, 1.12, 0.12);
    f.put(b, this.g(new THREE.TorusGeometry(0.13, 0.026, 4, 10, Math.PI)), P.woodDark, 0.57, 2.27, 0.12);
    f.put(b, this.g(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 3)), P.brass, 0.7, 2.16, 0.12);
    f.put(glow, this.g(new THREE.CylinderGeometry(0.06, 0.06, 0.13, 6)), C.jar, 0.7, 2.0, 0.12, { glow: C.jarIntensity });
    b.build(v.body, this.npcMaterial, 'hearth.npc.peddler.body', true);
    glow.build(v.body, this.glowMaterial, 'hearth.npc.peddler.lantern', false);
    // The hat (sways with the head) and the jars hanging from its brim (swing under it).
    const hat = this.part(v, 'hat', v.body, 0, 1.9, 0.02);
    const h = new Batch();
    f.put(h, this.g(new THREE.CylinderGeometry(0.58, 0.58, 0.035, 14)), C.hat, 0, 0, 0);
    f.put(h, this.g(new THREE.CylinderGeometry(0.1, 0.22, 0.38, 9)), C.hat, 0, 0.2, -0.02, { rx: -0.12 });
    f.put(h, this.g(new THREE.ConeGeometry(0.1, 0.28, 7)), C.hat, 0, 0.48, -0.1, { rx: -0.6 });
    f.put(h, this.g(new THREE.CylinderGeometry(0.225, 0.225, 0.06, 9)), C.robeInner, 0, 0.05, 0);
    h.build(hat, this.npcMaterial, 'hearth.npc.peddler.hat', true);
    const jars = this.part(v, 'jars', hat, 0, 0, 0);
    const cords = new Batch();
    const lights = new Batch();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const len = 0.16 + (i % 3) * 0.07;
      const jx = Math.sin(a) * 0.5;
      const jz = Math.cos(a) * 0.5;
      f.put(cords, this.g(new THREE.CylinderGeometry(0.006, 0.006, len, 3)), P.brass, jx, -len / 2, jz);
      f.put(lights, this.g(new THREE.CylinderGeometry(0.04, 0.045, 0.09, 6)), C.jar, jx, -len - 0.045, jz, { glow: C.jarIntensity });
    }
    cords.build(jars, this.npcMaterial, 'hearth.npc.peddler.cords', false);
    lights.build(jars, this.glowMaterial, 'hearth.npc.peddler.jars', false);
    // The free (left) arm: shoulder pivot, raised now and then to offer a jar.
    const armL = this.part(v, 'armL', v.body, -0.3, 1.5, 0.04);
    const l = new Batch();
    f.put(l, this.g(new THREE.CylinderGeometry(0.07, 0.06, 0.62, 6)), C.robe, -0.04, -0.3, 0.06, { rx: -0.35 });
    f.put(l, this.g(new THREE.SphereGeometry(0.06, 6, 4)), C.skin, -0.05, -0.56, 0.2);
    f.put(l, this.g(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 6)), C.robeInner, -0.05, -0.5, 0.27);
    l.build(armL, this.npcMaterial, 'hearth.npc.peddler.arm', true);
  }
}
