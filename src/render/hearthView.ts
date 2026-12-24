import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ANIMATION, HEARTH_LOOK, pulse, SEAM_GATES, SEAM_WINDOW } from '../data/artDirection';
import { HEARTH_PROPS, HEARTH_STATION_BY_ID, type HearthPropDef, type HearthPropKind } from '../data/hearth';
import type { Floor } from '../world/dungeon';
import { applyActorShader, createActorUniforms } from './actorShader';
import { disposeTree } from './dispose';
import { GATE_STRETCH, gatePieces, windowPane, type GateId } from './kits/hearthGates';
import { anvil, armillary, cabin, crates, festoon, fireWheel, flames, forge, hall, hearthFire, lectern, stall, starTable } from './kits/hearthStations';
import { breath, hammerCycle } from './procAnim';
import { hubInlay } from './hubInlay';
import { join } from './sculpt';
import { loadSeamArt, seamLights, threadInlay, threadMaterial, windowMaterial } from './seamWindow';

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
export interface PlacedVeil { station: string; x: number; z: number; yaw: number; color: number; cell: number; target: GateId }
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

/** A seam's answer when its chronicle opens. */
const SURGE = { seconds: 2.4, gain: 1.6 } as const;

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

export class HearthView {
  readonly group = new THREE.Group();
  readonly placed: PlacedProp[] = [];
  readonly veils: PlacedVeil[] = [];
  readonly npcs: NpcView[] = [];
  /** Unlit glow materials (vertex colors carry each piece's color and intensity); their color is the shared pulse. */
  readonly fireMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  readonly glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  readonly lights = seamLights();
  readonly veilMaterial = windowMaterial(this.lights);
  readonly threadMaterial = threadMaterial(this.lights);
  reduceFlashing = false;

  private readonly npcMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true });
  private readonly solid: THREE.BufferGeometry[] = [];
  private readonly panes: THREE.BufferGeometry[] = [];
  /** Primitives built once and copied into batches; released when the view is built. */
  private readonly temp: THREE.BufferGeometry[] = [];
  private flames: THREE.Mesh | null = null;
  private wheel: THREE.Mesh | null = null;
  private rings: THREE.Mesh | null = null;
  private readonly fine: boolean;
  private time = 0;
  private surging: { cell: number; left: number } | null = null;
  /** The middle of the stations (sim tiles): the center of the menu backdrop's camera loop. */
  private readonly plaza = { x: 0, y: 0 };

  /** `surface`: the floor's painted-piece material (LevelView.surface), so the furniture takes the plaza's light. */
  constructor(private readonly floor: Floor, opts: { surface?: THREE.Material | null; fine?: boolean } = {}) {
    this.group.name = 'hearth';
    this.fine = opts.fine ?? true;
    const surface = opts.surface ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
    applyActorShader(this.npcMaterial, createActorUniforms(L.npcRim.color, L.npcRim.strength));
    for (const p of HEARTH_PROPS) this.placeProp(p);
    this.lanterns();
    this.mesh(this.solid, surface, 'hearth.furniture', true);
    this.solid.length = 0;
    this.mesh(this.panes, this.veilMaterial, 'hearth.windows', false);
    this.panes.length = 0;
    const threads = new THREE.Mesh(this.inlay(), this.threadMaterial);
    threads.name = 'hearth.threads';
    threads.renderOrder = 1;
    this.group.add(threads);
    const fire = this.placed.find((p) => p.kind === 'hearthFire')!;
    this.flames = this.mesh(flames(this.fine), this.fireMaterial, 'hearth.flames', false);
    this.flames.position.set(fire.x, 0.5, fire.z);
    this.wheel = this.mesh(fireWheel(this.fine), surface, 'hearth.wheel', true);
    this.wheel.position.set(fire.x, 2.5, fire.z);
    const table = this.placed.find((p) => p.kind === 'starTable')!;
    this.rings = this.mesh(armillary(), surface, 'hearth.armillary', true);
    this.rings.position.set(table.x, 1.98, table.z);
    for (const g of this.temp) g.dispose();
    this.temp.length = 0;
    const stations = floor.stations ?? [];
    for (const s of stations) { this.plaza.x += s.x + 0.5; this.plaza.y += s.y + 0.5; }
    if (stations.length) { this.plaza.x /= stations.length; this.plaza.y /= stations.length; }
    void loadSeamArt();
  }

  /** Which seams are open: a sealed one is woven shut, its thread in the plaza dark. All are open until told. */
  showSeams(open: (target: string) => boolean): void {
    for (const v of this.veils) this.lights.open.value[v.cell] = open(v.target) ? 1 : 0;
  }

  /** One swell of light in a seam's window and thread as its chronicle opens. Steady with "Reduce flashing". */
  surge(target: string): void {
    const v = this.veils.find((x) => x.target === target);
    if (!v || this.reduceFlashing) return;
    this.surging = { cell: v.cell, left: SURGE.seconds };
  }

  private updateSurge(dt: number): void {
    const s = this.surging;
    if (!s) return;
    s.left = Math.max(0, s.left - dt);
    const k = 1 - s.left / SURGE.seconds;
    // Rises in the first third and settles over the rest: one swell, never a flicker.
    const lift = k < 0.33 ? k / 0.33 : 1 - (k - 0.33) / 0.67;
    const veil = this.veils.find((v) => v.cell === s.cell)!;
    this.lights.color.value[s.cell].setHex(veil.color).multiplyScalar(1 + SURGE.gain * lift * lift * (3 - 2 * lift));
    if (s.left === 0) this.surging = null;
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
    this.lights.time.value = t;
    this.updateSurge(dt);
    if (!rf) this.lights.flow.value = t * SEAM_WINDOW.flow;
    // The flames lick upward (shape, not brightness): two slow sines under 1.5 Hz.
    if (this.flames) {
      this.flames.scale.y = 1 + 0.08 * Math.sin(t * 5.3) + 0.05 * Math.sin(t * 8.1 + 1.3);
      this.flames.rotation.y = 0.35 * Math.sin(t * 0.9);
    }
    if (this.wheel) this.wheel.rotation.y = t * A.wheelTurn;
    if (this.rings) { this.rings.rotation.y = t * A.armillaryTurn; this.rings.rotation.x = 0.35 + 0.12 * Math.sin(t * 0.23); }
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
    this.flames = this.wheel = this.rings = null;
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
      case 'gateFoot':
        return 0;
      case 'crate':
        return 0.35;
      case 'lectern':
        return yawToward(-0.35, 1); // toward its reader, with the open pages still in the camera's view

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
    switch (p.kind) {
      case 'seamVeil': return this.gate(p, x, z, yaw);
      case 'forge': return this.place(forge(this.fine), x, z, yaw);
      case 'anvil': return this.place(anvil(), x, z, yaw);
      case 'cabin': return this.place(cabin(this.fine), x, z, yaw);
      case 'stall': return this.place(stall(this.fine), x, z, yaw);
      case 'crate': return this.place(crates(), x, z, yaw);
      case 'hallFacade': return this.place(hall(this.fine), x, z, yaw);
      case 'starTable': return this.place(starTable(this.fine), x, z, yaw);
      case 'lectern': return this.place(lectern(), x, z, yaw);
      case 'hearthFire': return this.place(hearthFire(this.fine), x, z, yaw);
      case 'threadsmith': return this.garrow(x, z, yaw);
      case 'peddler': return this.sel(x, z, yaw);
      case 'gateFoot': return; // Its gate stands on it.
    }
  }

  // ------------------------------------------------------------------ props

  /** A seam's gate, its window, the pool of light at its foot and its thread from the fire. */
  private gate(p: HearthPropDef, x: number, z: number, yaw: number): void {
    const id = HEARTH_STATION_BY_ID.get(p.station!)!.target! as GateId;
    const { color, cell } = SEAM_GATES[id];
    this.veils.push({ station: p.station!, x, z, yaw, color, cell, target: id });
    this.place(gatePieces(id, this.fine), x, z, yaw);
    this.panes.push(windowPane(id).rotateY(yaw).translate(x, 0, z));
  }

  /** Moves finished pieces from their own frame to the floor and keeps them for the shared mesh. */
  private place(pieces: THREE.BufferGeometry[], x: number, z: number, yaw: number): void {
    for (const g of pieces) this.solid.push(g.rotateY(yaw).translate(x, 0, z));
  }

  private mesh(parts: THREE.BufferGeometry[], material: THREE.Material, name: string, shadow: boolean): THREE.Mesh {
    const m = new THREE.Mesh(join(parts), material);
    m.name = name;
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    this.group.add(m);
    return m;
  }

  /** The plaza's inlay, with a pool of each gate's light at its foot. */
  private inlay(): THREE.BufferGeometry {
    const { center, radius, threads } = hubInlay(this.floor)!;
    return threadInlay(center, radius, threads, this.veils.map((v) => ({ cell: v.cell, x: v.x + Math.sin(v.yaw) * 1.2, z: v.z + Math.cos(v.yaw) * 1.2, r: 2.6 })));
  }

  /** Lantern lines from gate to gate, over the wall. */
  private lanterns(): void {
    // Cells follow the arc, from the Forest's gate to the Traversal's.
    const line = [...this.veils].sort((a, b) => a.cell - b.cell);
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]];
      this.place(festoon([a.x, SEAM_GATES[a.target].top * GATE_STRETCH, a.z], [b.x, SEAM_GATES[b.target].top * GATE_STRETCH, b.z], [a.color, b.color]), 0, 0, 0);
    }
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
