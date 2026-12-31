import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { biomeLook, ENVIRONMENT, pulse, ROLE_COLORS, type BiomeLook } from '../data/artDirection';
import type { BiomeDef } from '../data/biomes';
import type { RoomShapeId } from '../data/roomShapes';
import { sceneSpot, type Floor } from '../world/dungeon';
import { cellsAxis } from '../world/roomShapes';
import { hiddenGround, trailSpots, type HiddenGround } from '../world/hidden';
import { buildTrail } from './secretTrails';
import { doorLook } from '../data/doors';
import { doorPose, DoorSet, type DoorPose } from './doors';
import { applyLoose, Gusts } from './gusts';
import { Tile, type TileMap } from '../world/tilemap';
import { getScene, SCENE_LIGHTS, SECRET_RULES, type ScenePiece } from '../data/secrets';
import { buildScenePiece } from './secretScenes';
import { CalmGround } from './calmGround';
import { GROUND_ANSWERS } from '../data/ground';
import type { Ground } from '../sim/ground';
import { SealView } from './secretSeal';
import { BOUNDARY, boundaryKit, type BiomeBoundary } from '../data/boundary';
import type { QualityPreset } from '../data/quality';
import { planBoundary, type BoundaryPlan } from './boundary';
import { buildBoundaryMeshes } from './boundaryView';
import { planComposition, type CompositionPlan } from './composition';
import { ChunkCuller, type CullStats } from './chunkCuller';
import { applyWind, buildDecalAtlas, decalMaterial, setWindTime } from './envShaders';
import { ISO } from './isoCamera';
import { HEARTH_PROPS } from '../data/hearth';
import { HEARTH_GROUND_LIGHT, SURFACE_LOOK, type SurfaceLook } from '../data/surfaces';
import { bakeGroundMap, type GroundLight } from './groundMap';
import { LEVEL_KITS, type LevelKit } from './kits';
import { PIECES } from './kits/shelves';
import { landmarkPoint, planLandmarks, underLandmark, type Landmark } from './landmarks';
import { buildShafts } from './lightShafts';
import { applyDrift, hazardPool, skyBelow, type Pool } from './blackWater';
import { brambleMaterial } from './bramble';
import { planHearts } from './roomHearts';
import { applyAbyss, applySurface, surfaceShared, type SurfaceShared } from './surfaceShader';

/** Sculpted ring pieces are bigger, so only this share of the ring's cells carry one; and their height at scale 1 (m). */
const RING_TREE_SHARE = 0.4;
const RING_TREE_HEIGHT = 3.9;

/** What a sculpted biome adds to the level: its kit, its surface shader inputs and the floor's focal pieces. */
interface Sculpted {
  kit: LevelKit;
  look: SurfaceLook;
  shared: SurfaceShared;
  /** Painted pieces share one material. */
  solid: THREE.MeshStandardMaterial;
  fine: boolean;
}

/** Arena-warning overlay base opacity; it pulses slowly around this value (PULSES.arenaWarning). */
const WARN_OPACITY = 0.42;
/** Forest Rootwall (raised kit 'roots'): seconds for a root column to burst up and to sink back when it withers. */
const ROOT_RISE = 0.28;
const ROOT_SINK = 0.45;
/** Seconds a root gate takes to go: fed roots let go and sink, burnt ones glow, shrink and fall. */
const GATE_FALL = 1.2;

/**
 * Builds the floor's static geometry from the tile map with instanced meshes (a handful of draw calls
 * for thousands of tiles): floor slabs, cutaway walls (low on the camera side so the room stays readable),
 * obstacles, thornbramble hazards, sealed-door weave barriers, cracked secret walls and forest decor.
 * Dynamic parts (doors, secrets, hazards, arena warnings) rebuild on simulation events.
 */
const WALL_HIGH = 1.5;
const WALL_LOW = 0.45;

function hash2(x: number, y: number, salt = 0): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + salt * 2147483647, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ease-out with a small overshoot (a root bursting up), 0 → 1 over k ∈ [0, 1]. */
function riseCurve(k: number): number {
  const c = 1.6;
  const t = k - 1;
  return 1 + (c + 1) * t * t * t + c * t * t;
}

/** Unit vector from the ground toward the isometric camera. Its yaw and pitch never change (the shake only rolls). */
const TO_CAMERA = (() => {
  const yaw = THREE.MathUtils.degToRad(ISO.yawDeg);
  const pitch = THREE.MathUtils.degToRad(ISO.pitchDeg);
  return new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
})();

/**
 * Only the triangles of `src` that face the isometric camera (W3a). For pieces placed without rotation and casting no
 * shadow (the shadow pass draws back faces): the camera never turns, so the faces pointing away from it are always
 * culled after costing their vertex work. A floor slab or cliff box keeps 6 of its 12 triangles; no pixel changes.
 * Non-indexed; keeps every attribute. Disposes `src`.
 */
function cameraFacing(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  const pos = g.getAttribute('position');
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const keep: number[] = [];
  for (let t = 0; t < pos.count / 3; t++) {
    a.fromBufferAttribute(pos, t * 3);
    b.fromBufferAttribute(pos, t * 3 + 1);
    c.fromBufferAttribute(pos, t * 3 + 2);
    b.sub(a);
    c.sub(a);
    if (b.cross(c).normalize().dot(TO_CAMERA) > 0.05) keep.push(t);
  }
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(g.attributes)) {
    const attr = g.attributes[name];
    const per = attr.itemSize * 3;
    const arr = new Float32Array(keep.length * per);
    keep.forEach((t, j) => { for (let k = 0; k < per; k++) arr[j * per + k] = attr.array[t * per + k]; });
    out.setAttribute(name, new THREE.BufferAttribute(arr, attr.itemSize));
  }
  if (g !== src) g.dispose();
  src.dispose();
  return out;
}

/** How far (tiles) from the ground the pieces of the ring around the rooms stand. */
const RING_REACH = 3;

/** Per tile, the steps (diagonals count one) to the nearest ground or breakable wall; `reach + 1` when farther than `reach`. */
export function groundDistance(map: TileMap, reach: number): Uint8Array {
  const { width, height, tiles } = map;
  const out = new Uint8Array(tiles.length).fill(reach + 1);
  const ground = (x: number, y: number) => map.inBounds(x, y) && tiles[y * width + x] !== Tile.Wall;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!ground(x, y)) continue;
    out[y * width + x] = 0;
    // Ground with ground all round it reaches nothing its neighbors do not reach.
    if (ground(x - 1, y) && ground(x + 1, y) && ground(x, y - 1) && ground(x, y + 1) && ground(x - 1, y - 1) && ground(x + 1, y - 1) && ground(x - 1, y + 1) && ground(x + 1, y + 1)) continue;
    for (let ty = Math.max(0, y - reach); ty <= Math.min(height - 1, y + reach); ty++) for (let tx = Math.max(0, x - reach); tx <= Math.min(width - 1, x + reach); tx++) {
      const d = Math.max(Math.abs(tx - x), Math.abs(ty - y));
      if (d < out[ty * width + tx]) out[ty * width + tx] = d;
    }
  }
  return out;
}

function isWalkable(t: number): boolean {
  return t === Tile.Floor || t === Tile.DoorOpen || t === Tile.Hazard || t === Tile.DoorClosed || t === Tile.Obstacle || t === Tile.Wax || t === Tile.Rift || t === Tile.Gate;
}

function colorBoxGeometry(w: number, h: number, d: number, top: THREE.Color, side: THREE.Color, bottomShade = 0.55): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    if (nrm.getY(i) > 0.5) c.copy(top);
    else {
      const t = (pos.getY(i) + h / 2) / h; // 0 bottom → 1 top
      c.copy(side).multiplyScalar(bottomShade + (1 - bottomShade) * t);
    }
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * Rune frame for a sealed door tile: four corner posts, a top ring and a mid band, merged into one
 * geometry (one instanced draw call for all doors). Origin at floor level.
 */
function doorFrameGeometry(height: number, w: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const e = 0.5 - w / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const post = new THREE.BoxGeometry(w, height, w);
    post.translate(sx * e, height / 2, sz * e);
    parts.push(post);
  }
  for (const y of [height - w / 2, height * 0.55]) {
    for (const [sx, sz, rot] of [[0, -1, 0], [0, 1, 0], [-1, 0, 1], [1, 0, 1]] as const) {
      const bar = new THREE.BoxGeometry(1, w * (y < height - w ? 0.6 : 1), w);
      if (rot) bar.rotateY(Math.PI / 2);
      bar.translate(sx * e, y, sz * e);
      parts.push(bar);
    }
  }
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * A box without the faces whose outward normal points along any of `drop` (faces hidden against another piece or
 * the floor cost triangles for nothing). Non-indexed, with position, normal and uv, so pieces built with it merge.
 */
function trimmedBox(w: number, h: number, d: number, drop: ReadonlyArray<readonly [number, number, number]>): THREE.BufferGeometry {
  const src = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  const names = ['position', 'normal', 'uv'] as const;
  const out: Record<string, number[]> = { position: [], normal: [], uv: [] };
  const nor = src.attributes.normal;
  for (let v = 0; v < nor.count; v += 3) {
    const nx = nor.getX(v);
    const ny = nor.getY(v);
    const nz = nor.getZ(v);
    if (drop.some(([x, y, z]) => x * nx + y * ny + z * nz > 0.9)) continue;
    for (const name of names) {
      const a = src.attributes[name];
      for (let k = 0; k < 3; k++) for (let c = 0; c < a.itemSize; c++) out[name].push(a.array[(v + k) * a.itemSize + c]);
    }
  }
  src.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  return g;
}

export class LevelView {
  readonly group = new THREE.Group();
  private readonly map: TileMap;
  private readonly floorIndex: Int32Array;
  private floorMesh!: THREE.InstancedMesh;
  private readonly floorBase: Float32Array;
  private doorMesh: THREE.InstancedMesh | null = null;
  private doorFrameMesh: THREE.InstancedMesh | null = null;
  private readonly doors: DoorSet;
  private readonly doorAt: DoorPose = { x: 0, y: 0, sx: 1, sy: 1, lean: 0 };
  /** Blasts and steps, as the loose things on the floor feel them. */
  readonly gusts = new Gusts();
  private hazardEdgeMesh: THREE.InstancedMesh | null = null;
  private readonly doorFrameMat: THREE.MeshStandardMaterial;
  private readonly hazardEdgeMat: THREE.MeshStandardMaterial;
  private readonly look: BiomeLook;
  /** "Reduce flashing": every pulse becomes steady (art bible §11). */
  reduceFlashing = false;
  /** What lies behind the secret wall, that wall, and how far the wave past it has come (docs/world-interaction). */
  private readonly hiding: HiddenGround | null;
  private readonly seal: SealView | null = null;
  private wave = 0;
  private revealing = -1;
  /** Hidden ground from the wall inward, and how much of it the wave has passed (`waveEdge`). */
  private readonly edge: number[] = [];
  private edgeAt = 0;
  private gateMesh: THREE.InstancedMesh | null = null;
  private gateCells: Array<{ idx: number; turn: number }> = [];
  private gateFall: { from: number; burnt: boolean } | null = null;
  private spikeMesh: THREE.InstancedMesh | null = null;
  /** Which instance of the bramble stands on a tile. */
  private readonly spikeAt = new Map<number, number>();
  /** What covers the hazard tiles that magic has calmed. */
  private readonly calmed: CalmGround | null = null;
  /** A biome that draws its holes whole (`LevelKit.rift`): opening and rim of each kind. */
  private readonly holes: Record<'hazard' | 'chasm', THREE.Mesh[]> = { hazard: [], chasm: [] };
  private readonly holeCells = { hazard: '', chasm: '' };
  private holeRimMat: THREE.MeshStandardMaterial | null = null;
  /** Built once per floor and reused by every arena change (was re-created and leaked per change). */
  private readonly spikeGeo: THREE.BufferGeometry;
  private readonly spikeMat: THREE.MeshStandardMaterial;
  private warnMesh: THREE.InstancedMesh | null = null;
  private warnings: { tiles: number[]; until: number }[] = [];
  private waxMesh: THREE.InstancedMesh | null = null;
  private waxGeo: THREE.BufferGeometry | null = null;
  private waxMat: THREE.MeshStandardMaterial | null = null;
  /** Roots kit only: render time each raised tile rose at, the tiles still sinking, and whether a frame must animate. */
  private readonly waxRose = new Map<number, number>();
  private waxSinking: { idx: number; t: number }[] = [];
  private waxCells: number[] = [];
  private waxAnimating = false;
  /** The Unraveler's chasm (Tile.Rift): an unlit lightless cover per tile plus pale thread strips on its rims. */
  private riftMesh: THREE.InstancedMesh | null = null;
  private riftEdgeMesh: THREE.InstancedMesh | null = null;
  private riftCoverMat: THREE.MeshBasicMaterial | null = null;
  private riftEdgeMat: THREE.MeshStandardMaterial | null = null;
  private readonly doorMat: THREE.MeshStandardMaterial;
  private readonly warnMat: THREE.MeshBasicMaterial;
  private readonly mushroomMat: THREE.MeshStandardMaterial;
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private time = 0;
  /** Paths, plazas, wall-base pebbles and decor rules for this floor (art bible §6.4). */
  private readonly plan: CompositionPlan;
  /** Draws only the chunks of the static meshes near the camera (W3a); the floor's colors are written through it. */
  private readonly culler = new ChunkCuller({ ...ENVIRONMENT.culling, sealed: (x, z) => this.stepsAt(x, z) });
  /** The world boundary of this floor (docs/world/WORLD_BOUNDARY_SYSTEM.md): distance field and pieces. */
  readonly boundary: BoundaryPlan;
  private readonly boundaryKit: BiomeBoundary;
  /** Set for biomes with a sculpted kit (docs/visual-overhaul); null keeps the older pieces. */
  private readonly sculpted: Sculpted | null;
  readonly landmarks: readonly Landmark[];
  private water: Pool | null = null;

  /** `quality`: the render preset at floor load; it sets the boundary's density (a preset change applies next floor). */
  constructor(readonly floor: Floor, readonly biome: BiomeDef, quality: QualityPreset = 'medium', private readonly pieces: LevelKit | null = PIECES.kit(biome.id)) {
    this.map = floor.map;
    this.plan = planComposition(floor);
    this.hiding = hiddenGround(floor);
    this.doors = new DoorSet(floor.map.width);
    this.floorIndex = new Int32Array(this.map.width * this.map.height).fill(-1);
    this.floorBase = new Float32Array(this.map.width * this.map.height * 3);
    this.look = biomeLook(biome.id);
    const mats = this.look.materials;
    // Door barriers sit below the player in value (art bible §3, audit R3): a dark translucent body
    // with a faint inner glow, and the rune glow only on a thin frame.
    const door = ENVIRONMENT.door;
    this.doorMat = new THREE.MeshStandardMaterial({ color: mats.doorBody, emissive: new THREE.Color(mats.doorGlow), emissiveIntensity: door.bodyEmissive, transparent: true, opacity: door.bodyOpacity, roughness: 0.4 });
    this.doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(mats.doorGlow), emissiveIntensity: mats.doorGlowIntensity, roughness: 0.5 });
    this.hazardEdgeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(mats.hazardEdge), emissiveIntensity: ENVIRONMENT.hazardEdge.intensity, roughness: 0.6 });
    if (this.look.kit.hazard === 'spikes') {
      const sculpted = floor.kind === 'hub' ? undefined : this.pieces;
      this.spikeGeo = sculpted ? sculpted.hazard(quality === 'high' || quality === 'ultra') : new THREE.ConeGeometry(0.09, 0.55, 4).translate(0, 0.27, 0);
      this.spikeMat = sculpted ? brambleMaterial(this.look) : new THREE.MeshStandardMaterial({ color: mats.hazardSpike, emissive: new THREE.Color(mats.hazardEdge), emissiveIntensity: 0.35, roughness: 0.7, flatShading: true });
    } else {
      const poured = this.look.kit.hazard === 'pool' || !!this.pieces;
      this.spikeGeo = new THREE.PlaneGeometry(poured ? 1 : 0.98, poured ? 1 : 0.98).rotateX(-Math.PI / 2);
      if (poured && floor.kind !== 'hub' && LEVEL_KITS[biome.id]) this.water = hazardPool(biome.id, this.look, quality === 'low');
      this.spikeMat = this.water?.material ?? new THREE.MeshStandardMaterial({ color: mats.hazardTile, emissive: new THREE.Color(mats.hazardEdge), emissiveIntensity: 0.06, roughness: 0.12, metalness: 0.25 });
    }
    const warn = ROLE_COLORS.arenaWarning;
    this.warnMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(warn[0], warn[1], warn[2]), transparent: true, opacity: WARN_OPACITY, depthWrite: false, toneMapped: false });
    this.mushroomMat = new THREE.MeshStandardMaterial({ color: 0x1b3b37, emissive: new THREE.Color(mats.decorGlow), emissiveIntensity: mats.decorGlowIntensity, roughness: 0.6 });
    this.boundaryKit = boundaryKit(biome.id);
    this.boundary = planBoundary(floor, this.boundaryKit, { preset: quality, pitchDeg: ISO.pitchDeg, groundY: this.look.terrain.groundY });
    this.landmarks = planLandmarks(floor, ISO.pitchDeg);
    this.sculpted = this.prepareSculpted(quality);
    this.buildFloor();
    this.buildTerrain();
    this.buildWalls();
    this.buildObstacles();
    this.buildDecor();
    this.buildComposition();
    if (this.sculpted) this.buildLandmarks(this.sculpted);
    else this.buildDecals();
    // Low draws the light geometry (MOBILE_BOUNDARY_OPTIMIZATION.md §3): same pieces, fewer faces.
    for (const m of buildBoundaryMeshes(this.boundary, this.boundaryKit, quality === 'low' ? 1 : 0, this.sculpted?.kit.boundary, this.sculpted?.look.air)) this.group.add(m);
    this.registerStatic();
    if (this.hiding && this.sculpted) {
      this.seal = new SealView(biome.id, this.hiding.door, this.sculpted.solid, this.sculpted.fine, !!floor.rift);
      this.group.add(this.seal.mesh);
    }
    this.buildGates();
    this.refreshDynamic();
    const answer = GROUND_ANSWERS[biome.id];
    if (answer && this.sculpted) {
      this.calmed = new CalmGround(this.map, answer.look, this.sculpted.solid, this.bendSpikes);
      this.group.add(this.calmed.mesh);
    }
  }

  /** The painted pieces' material, lit by the floor's ground map (null in a biome without the sculpted look). */
  get surface(): THREE.Material | null { return this.sculpted?.solid ?? null; }

  private prepareSculpted(quality: QualityPreset): Sculpted | null {
    const look = SURFACE_LOOK[this.biome.id];
    const kit = this.pieces;
    if (!look || !kit) return null;
    const lights: GroundLight[] = this.glowCells().map(([x, y]) => ({ ...this.glowSpot(x, y), radius: look.decorLight.radius, strength: look.decorLight.strength, warm: false }));
    for (const m of this.landmarks) for (const l of m.spec.lights) lights.push({ ...landmarkPoint(m, l.x, l.z), radius: l.radius * m.s, strength: l.strength, warm: l.warm });
    if (this.floor.kind === 'hub') {
      for (const p of HEARTH_PROPS) if (p.kind in HEARTH_GROUND_LIGHT) lights.push({ x: p.x + p.w / 2, y: p.y + p.h / 2, ...HEARTH_GROUND_LIGHT[p.kind as keyof typeof HEARTH_GROUND_LIGHT] });
    }
    const staged = this.floor.rooms.find((r) => r.scene);
    if (staged) for (const c of staged.scene!.cells) {
      const light = SCENE_LIGHTS[getScene(staged.scene!.id).pieces[c.piece].kind];
      if (light) lights.push({ x: (c.tile % this.map.width) + 0.5, y: ((c.tile / this.map.width) | 0) + 0.5, ...light });
    }
    const boss = this.floor.rooms[this.floor.bossRoom];
    // Where the simulation puts a boss room's middle (sim/arena.ts): the center of its center tile.
    const middle = boss && { x: boss.cx + 0.5, y: boss.cy + 0.5 };
    const hearts = look.heart ? planHearts(this.floor) : [];
    const shared = surfaceShared(bakeGroundMap(this.floor, this.plan, look, lights, this.landmarks, hearts), this.map.width, this.map.height, look, middle, hearts);
    const solid = applySurface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), shared, look, 'solid');
    return { kit, look, shared, solid, fine: quality !== 'low' };
  }

  /** Keeps what stands in the secret room out of sight until the wave behind its wall gets there. */
  private conceal(o: THREE.Object3D, room: number): void {
    if (this.hiding?.room !== room) return;
    const r = this.floor.rooms[room];
    o.userData.behind = this.stepsAt(r.cx, r.cy);
    o.visible = false;
  }

  /** Focal pieces behind the rooms, one draw each and only when in view, and the light that falls on them. */
  private buildLandmarks(sc: Sculpted): void {
    for (const m of this.landmarks) {
      const build = sc.kit.landmarks[m.spec.id];
      if (!build) continue;
      const mesh = new THREE.Mesh(build(), sc.solid);
      mesh.name = `level.landmark.${m.spec.id}`;
      mesh.position.set(m.x, 0, m.y);
      mesh.rotation.y = m.rot;
      mesh.scale.setScalar(m.s);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.conceal(mesh, m.room);
      this.group.add(mesh);
    }
    if (!sc.fine) return;
    const secret = this.hiding?.room ?? -1;
    for (const some of [this.landmarks.filter((m) => m.room !== secret), this.landmarks.filter((m) => m.room === secret)]) {
      const shafts = buildShafts(some, sc.look.shaft.color, sc.look.shaft.opacity);
      if (!shafts) continue;
      this.conceal(shafts, some[0].room);
      this.group.add(shafts);
    }
  }

  /** What stands in a staged secret room (data/secrets.ts), one draw per kind of piece. */
  private placeScene(solid: THREE.Material): void {
    const room = this.floor.rooms.find((r) => r.scene?.cells.length);
    if (!room) return;
    const scene = getScene(room.scene!.id), { width } = this.map, ahead = sceneSpot(room, [0, 1]);
    const kinds = new Map<ScenePiece, Array<[number, number]>>();
    for (const c of room.scene!.cells) {
      const { kind } = scene.pieces[c.piece];
      if (!kinds.has(kind)) kinds.set(kind, []);
      kinds.get(kind)!.push([c.tile % width, (c.tile / width) | 0]);
    }
    for (const [kind, cells] of kinds) this.placeKit(`level.secret.${kind}`, buildScenePiece(kind), solid, cells, true, (x, y) => {
      // Toward the middle, straight across the aisle, or to the camera (+x, +y).
      let dx = room.cx - x, dy = room.cy - y;
      if (scene.face === 'aisle') { if (ahead.x === room.cx) dy = 0; else dx = 0; }
      this.dummy.rotation.y = scene.face === 'camera' ? Math.PI / 4 : Math.atan2(dx, dy);
    });
  }

  /** What was left along the hidden way to it: one draw for each of the world's two things. */
  private placeTrail(solid: THREE.Material): void {
    if (!this.hiding) return;
    const spots = trailSpots(this.floor, this.hiding);
    buildTrail(this.floor.biomeId).forEach((geo, kind, all) => {
      const mine = spots.filter((_, i) => i % all.length === kind);
      if (!mine.length) { geo.dispose(); return; }
      this.placeKit(`level.trail.${kind}`, geo, solid, mine.map((s) => [s.x, s.y] as const), true, (_x, _y, i) => { this.dummy.rotation.y = mine[i].turn; });
    });
  }

  /** One instanced draw of a kit piece. `write` sets `dummy` for each cell; `tone` may tint it. */
  private placeKit(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, cells: ReadonlyArray<readonly [number, number, ...unknown[]]>, shadow: boolean, write: (x: number, y: number, i: number) => void, tone?: (x: number, y: number) => number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, cells.length));
    mesh.name = name;
    mesh.count = cells.length;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    cells.forEach(([x, y], i) => {
      this.dummy.position.set(x + 0.5, 0, y + 0.5);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      write(x, y, i);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      if (tone) mesh.setColorAt(i, this.tmpColor.setScalar(tone(x, y)));
    });
    this.group.add(mesh);
    return mesh;
  }

  /**
   * Hands every large static mesh built so far to the chunk culler (W3a). Dynamic pieces (doors, secrets, hazards,
   * wax, rifts, warnings) are built later by refreshDynamic, are small, and stay culled by three.js as before.
   */
  private registerStatic(): void {
    const min = ENVIRONMENT.culling.minInstances;
    for (const o of this.group.children) {
      if (!o.name) o.name = `level.ring.${this.look.kit.ring}`;
      const im = o as THREE.InstancedMesh;
      if (im.isInstancedMesh) {
        if (im === this.floorMesh) {
          const rank = this.culler.addInstanced(im);
          for (let i = 0; i < this.floorIndex.length; i++) if (this.floorIndex[i] >= 0) this.floorIndex[i] = rank[this.floorIndex[i]];
        } else if (im.count >= min || this.hidesPartOf(im)) this.culler.addInstanced(im);
      } else if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.index) this.culler.addIndexed(o as THREE.Mesh);
    }
  }

  private hidesPartOf(mesh: THREE.InstancedMesh): boolean {
    const a = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i++) if (this.stepsAt(a[i * 16 + 12], a[i * 16 + 14]) > 0) return true;
    return false;
  }

  // ------------------------------------------------------------------ the secret wall
  /** Steps behind the secret wall (0 for whatever is seen from the start). */
  private stepsAt(x: number, y: number): number {
    const tx = Math.floor(x), ty = Math.floor(y);
    return this.hiding && this.map.inBounds(tx, ty) ? this.hiding.steps[ty * this.map.width + tx] : 0;
  }

  /** Whether the ground at (x, y) is drawn: false behind a wall that still stands. */
  shown(x: number, y: number): boolean { return this.stepsAt(x, y) <= this.wave; }

  /** The secret wall was broken: its pieces leave and the ground behind it comes up, step by step. */
  openSecret(): void {
    if (!this.hiding || this.revealing >= 0 || this.wave > 0) return;
    this.revealing = 0;
    const { steps } = this.hiding;
    for (let i = 0; i < steps.length; i++) if (steps[i] > 0 && isWalkable(this.map.tiles[i])) this.edge.push(i);
    this.edge.sort((a, b) => steps[a] - steps[b]);
    this.seal?.open();
  }

  /** A blow the wall withstood. */
  knockSecret(): void { this.seal?.knock(); }

  /** The hero's place: ground they already stand on is never dark, however they came there. */
  standAt(x: number, y: number): void { if (!this.shown(x, y) && this.revealing < 0) this.showTo(this.hiding!.last); }

  /** Some ground the wave behind the wall is just reaching, for the dust on its edge; −1 when it is not running. */
  waveEdge(): number {
    if (this.revealing < 0 || this.wave === 0) return -1;
    const { edge } = this;
    while (this.edgeAt < edge.length - 1 && this.hiding!.steps[edge[this.edgeAt]] < this.wave) this.edgeAt++;
    return edge[Math.max(0, this.edgeAt - ((Math.random() * 10) | 0))];
  }

  private showTo(step: number): void {
    if (step <= this.wave) return;
    this.wave = step;
    this.culler.openTo(step);
    for (const o of this.group.children) if (!o.visible && o.userData.behind <= step) o.visible = true;
  }

  private spreadSecret(dt: number): void {
    this.revealing += dt;
    const { last } = this.hiding!;
    this.showTo(Math.min(last, Math.floor((this.revealing - SECRET_RULES.waveDelay) / SECRET_RULES.waveStep) + 1));
    if (this.wave >= last) this.revealing = -1;
  }

  /** Per frame, before rendering: limits the static meshes to the chunks this camera can see. */
  cull(camera: THREE.Camera): void {
    this.culler.update(camera);
  }

  /** Static triangles in total and drawn after the last cull (tests and the world measurement). */
  cullStats(): CullStats {
    return this.culler.stats();
  }

  /**
   * Flagstones (paths + focal plaza) and wall-base pebbles from the composition plan: two instanced
   * draws. Stones stay flush with the floor (top at y = 0.012), under every gameplay overlay
   * (blob shadows 0.02, player ring 0.03, telegraphs 0.045).
   */
  private buildComposition(): void {
    const { stones, pebbles } = this.plan;
    // A sculpted floor draws its paving in the surface shader (groundMap.ts reads the same plan).
    const sc = this.sculpted;
    const stoneGeo = new THREE.BoxGeometry(1, 0.03, 1);
    stoneGeo.translate(0, -0.003, 0);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const stoneMesh = new THREE.InstancedMesh(stoneGeo, stoneMat, Math.max(1, stones.length));
    stoneMesh.name = 'level.flagstones';
    stoneMesh.count = stones.length;
    stoneMesh.receiveShadow = true;
    const base = new THREE.Color(this.look.materials.paving);
    stones.forEach((st, i) => {
      this.dummy.position.set(st.x, 0, st.y);
      this.dummy.rotation.set(0, st.rot, 0);
      this.dummy.scale.set(st.size, 1, st.size * (0.85 + hash2(i, 7, 200) * 0.3));
      this.dummy.updateMatrix();
      stoneMesh.setMatrixAt(i, this.dummy.matrix);
      stoneMesh.setColorAt(i, this.tmpColor.copy(base).multiplyScalar(0.9 + hash2(i, 3, 201) * 0.14));
    });
    const pebbleGeo = new THREE.DodecahedronGeometry(1, 0);
    pebbleGeo.scale(1, 0.6, 1);
    const pebbleMat = new THREE.MeshStandardMaterial({ color: this.look.materials.rock, roughness: 0.95, flatShading: true });
    const pebbleMesh = new THREE.InstancedMesh(pebbleGeo, pebbleMat, Math.max(1, pebbles.length));
    pebbleMesh.name = 'level.pebbles';
    pebbleMesh.count = pebbles.length;
    pebbles.forEach((p, i) => {
      this.dummy.position.set(p.x, p.size * 0.35, p.y);
      this.dummy.rotation.set(0, hash2(i, 5, 202) * Math.PI * 2, 0);
      this.dummy.scale.setScalar(p.size);
      this.dummy.updateMatrix();
      pebbleMesh.setMatrixAt(i, this.dummy.matrix);
    });
    if (sc) { stoneGeo.dispose(); stoneMat.dispose(); stoneMesh.dispose(); this.group.add(pebbleMesh); } else this.group.add(stoneMesh, pebbleMesh);
  }

  private paletteColor(hex: number): THREE.Color {
    return new THREE.Color(hex);
  }

  private wallNeighborCount(x: number, y: number): number {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && !isWalkable(this.map.get(x + dx, y + dy)) && this.map.get(x + dx, y + dy) !== Tile.SecretWall) n++;
    return n;
  }

  private buildFloor(): void {
    const { map } = this;
    const tiles: number[] = [];
    for (let i = 0; i < map.tiles.length; i++) {
      const t = map.tiles[i];
      if (isWalkable(t) || t === Tile.SecretWall) tiles.push(i);
    }
    // Slab top and its two camera-side edges (the tiny height jitter shows as ledges); the hidden faces are not built.
    const geo = cameraFacing(new THREE.BoxGeometry(1, 0.3, 1));
    const sc = this.sculpted;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
    if (sc) applySurface(mat, sc.shared, sc.look, 'ground', sc.fine);
    const mesh = new THREE.InstancedMesh(geo, mat, tiles.length);
    mesh.name = 'level.floor';
    mesh.receiveShadow = true;
    const a = this.paletteColor(this.biome.palette.floorA);
    const b = this.paletteColor(this.biome.palette.floorB);
    tiles.forEach((idx, i) => {
      const x = idx % map.width;
      const y = (idx / map.width) | 0;
      this.floorIndex[idx] = i;
      this.dummy.position.set(x + 0.5, -0.15 - (sc ? 0 : hash2(x, y, 3) * 0.04), y + 0.5);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      const n = hash2(x >> 1, y >> 1, 1) * 0.6 + hash2(x, y, 2) * 0.4;
      this.tmpColor.copy(a).lerp(b, n).multiplyScalar(1 - this.wallNeighborCount(x, y) * this.look.terrain.wallOcclusion);
      // One continuous ground: the shader makes the color, white marks a plain tile.
      if (sc) this.tmpColor.setRGB(1, 1, 1);
      this.floorBase.set([this.tmpColor.r, this.tmpColor.g, this.tmpColor.b], idx * 3);
      mesh.setColorAt(i, this.tmpColor);
    });
    this.floorMesh = mesh;
    this.group.add(mesh);
  }

  /** Wall tiles touching walkable space. Camera-side walls (+x / +y neighbors of floor) are low. */
  private buildWalls(): void {
    const { map } = this;
    const high: Array<[number, number]> = [];
    const low: Array<[number, number]> = [];
    const trees: Array<[number, number]> = [];
    const ringDensity = this.look.kit.ringDensity ?? 0.5;
    const ground = groundDistance(map, RING_REACH);
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (map.get(x, y) !== Tile.Wall) continue;
        const away = ground[y * map.width + x];
        if (away === 1) {
          // Beside a secret way a wall stands as if there were none: a gap in its height would give it away.
          const own = this.stepsAt(x, y) > 0;
          const open = (tx: number, ty: number) => isWalkable(map.get(tx, ty)) && this.stepsAt(tx, ty) > 0 === own;
          const cameraSide = open(x - 1, y) || open(x, y - 1) || open(x - 1, y - 1);
          (cameraSide ? low : high).push([x, y]);
        } else if (away <= RING_REACH && hash2(x, y, 9) < ringDensity) trees.push([x, y]);
      }
    }
    if (this.sculpted) { this.buildSculptedWalls(this.sculpted, high, low, trees); return; }
    const top = this.paletteColor(this.biome.palette.wallTop);
    const side = this.paletteColor(this.biome.palette.wall);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const mk = (cells: Array<[number, number]>, h: number) => {
      const mesh = new THREE.InstancedMesh(colorBoxGeometry(1, h, 1, top, side), mat, Math.max(1, cells.length));
      mesh.name = h === WALL_HIGH ? 'level.wallsHigh' : 'level.wallsLow';
      mesh.count = cells.length;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      cells.forEach(([x, y], i) => {
        this.dummy.position.set(x + 0.5, h / 2, y + 0.5);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1 + (hash2(x, y, 4) - 0.5) * 0.12, 1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
        mesh.setColorAt(i, this.tmpColor.setScalar(0.9 + hash2(x, y, 5) * 0.2));
      });
      this.group.add(mesh);
    };
    mk(high, WALL_HIGH);
    mk(low, WALL_LOW);
    this.buildCliffs([...high, ...low]);
    if (this.look.kit.ring === 'spires') this.buildSpires(trees);
    else if (this.look.kit.ring === 'shelves') this.buildShelves(trees);
    else if (this.look.kit.ring === 'shards') this.buildShards(trees);
    else if (this.look.kit.ring === 'spools') this.buildSpools(trees);
    else this.buildPillars(trees);
  }

  private buildSculptedWalls(sc: Sculpted, high: Array<[number, number]>, low: Array<[number, number]>, ring: Array<[number, number]>): void {
    const { kit, solid, fine } = sc;
    const turn = (x: number, y: number) => { if (!kit.square) this.dummy.rotation.y = Math.floor(hash2(x, y, 14) * 4) * (Math.PI / 2); };
    const tone = (x: number, y: number) => 0.88 + hash2(x, y, 5) * 0.2;
    const standing = high.filter(([x, y]) => !this.landmarks.some((m) => m.spec.opens && underLandmark(m, x, y, 0)));
    const broken = standing.filter(([x, y]) => hash2(x, y, 17) < 0.3);
    const whole = standing.filter(([x, y]) => hash2(x, y, 17) >= 0.3);
    this.placeKit('level.wallsHigh', kit.wallHigh(false, fine), solid, whole, true, (x, y) => { turn(x, y); this.dummy.scale.y = 0.95 + hash2(x, y, 4) * 0.1; }, tone);
    this.placeKit('level.wallsBroken', kit.wallHigh(true, fine), solid, broken, true, turn, tone);
    this.placeKit('level.wallsLow', kit.wallLow(fine), solid, low, true, (x, y) => { turn(x, y); this.dummy.scale.y = 0.85 + hash2(x, y, 4) * 0.35; }, tone);
    const T = this.look.terrain;
    // Only the skirts the camera can see: those with nothing in front of them.
    const front = [...high, ...low].filter(([x, y]) => !isWalkable(this.map.get(x + 1, y)) || !isWalkable(this.map.get(x, y + 1)));
    this.placeKit('level.cliffs', cameraFacing(kit.cliff(-T.groundY, fine)), solid, front, false, () => {}, tone);
    const wind = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    if (this.look.kit.ring === 'trees') applyWind(wind, ENVIRONMENT.wind.canopyAmplitude, 3.6);
    applySurface(wind, sc.shared, sc.look, 'solid');
    // Old trees stand apart (their crowns are wide), and one in front of a floor stays low enough not to hide it.
    const free: Array<[number, number, number]> = [];
    for (const [x, y] of ring) {
      if (hash2(x, y, 9) > RING_TREE_SHARE * (this.look.kit.ringDensity ?? 0.5) || this.landmarks.some((m) => underLandmark(m, x, y, 2.4))) continue;
      const s = Math.min((0.7 + hash2(x, y, 6) * 0.55) * T.treeScale, (this.clearHeight(x, y) - T.groundY) / RING_TREE_HEIGHT);
      if (s >= 0.45) free.push([x, y, s]);
    }
    const kinds = [0, 1].map((kind) => free.filter(([x, y]) => (hash2(x >> 1, y >> 1, 11) < 0.55 ? 0 : 1) === kind));
    for (const kind of [0, 1] as const) {
      this.placeKit(`level.ring.${kind}`, kit.ring(kind, fine), wind, kinds[kind], false, (x, y, i) => {
        this.dummy.position.set(x + 0.3 + hash2(x, y, 7) * 0.4, T.groundY, y + 0.3 + hash2(x, y, 8) * 0.4);
        this.dummy.rotation.y = hash2(x, y, 10) * Math.PI * 2;
        this.dummy.scale.setScalar(kinds[kind][i][2]);
      }, (x, y) => 0.8 + hash2(x, y, 12) * 0.4);
    }
  }

  /** How tall (above the floor) scenery on a tile may be before it hides walkable ground from the camera. */
  private clearHeight(x: number, y: number): number {
    const perTile = Math.SQRT2 * Math.tan((ISO.pitchDeg * Math.PI) / 180);
    for (let k = 1; k <= 5; k++) {
      for (let side = -1; side <= 1; side++) if (isWalkable(this.map.get(x - k + side, y - k - side))) return perTile * (k - 0.8);
    }
    return Infinity;
  }

  /**
   * The ground below and around the plateaus (art bible §4; ENVIRONMENT_TRANSITIONS.md §2): one subdivided plane at
   * `terrain.groundY` reaching `BOUNDARY.margin` past the map, so no camera position shows the bare background.
   * Vertex colors: seeded brightness noise, darker at the plateau's foot, lifted further out where the mist thickens;
   * a little relief away from the cliffs. Height fog blends it into the mist.
   */
  private buildTerrain(): void {
    const t = this.look.terrain;
    const g = this.boundaryKit.ground;
    const b = this.boundary;
    const margin = BOUNDARY.margin;
    const w = this.map.width + margin * 2;
    const h = this.map.height + margin * 2;
    const seg = 2; // one vertex every 2 tiles: enough for soft patches
    const geo = new THREE.PlaneGeometry(w, h, Math.ceil(w / seg), Math.ceil(h / seg));
    geo.rotateX(-Math.PI / 2);
    geo.translate(this.map.width / 2, t.groundY, this.map.height / 2);
    const pos = geo.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const base = new THREE.Color(t.ground);
    const smooth = (e0: number, e1: number, v: number) => { const k = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
    for (let i = 0; i < pos.count; i++) {
      const x = Math.floor(pos.getX(i));
      const z = Math.floor(pos.getZ(i));
      const gx = Math.min(b.w - 1, Math.max(0, x - b.ox));
      const gz = Math.min(b.h - 1, Math.max(0, z - b.oy));
      const d = b.dist[gz * b.w + gx];
      const n = hash2(x >> 2, z >> 2, 90) * 0.65 + hash2(x, z, 91) * 0.35;
      const reach = g.nearShade + (1 - g.nearShade) * smooth(1, 5, d) + (g.farLift - 1) * smooth(5, g.liftAt, d);
      this.tmpColor.copy(base).multiplyScalar((1 + (n - 0.5) * 2 * t.groundVariation) * reach);
      colors.set([this.tmpColor.r, this.tmpColor.g, this.tmpColor.b], i * 3);
      if (g.relief > 0) pos.setY(i, t.groundY + (hash2(x >> 1, z >> 1, 92) - 0.5) * 2 * g.relief * smooth(2, 5, d));
    }
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    if (this.sculpted) applySurface(mat, this.sculpted.shared, this.sculpted.look, 'solid');
    const abyss = this.sculpted?.look.abyss;
    if (abyss) applyAbyss(mat, abyss);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'level.terrain';
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  /** Cliff skirts from the ground plane up to the floor under every edge wall: rooms read as plateaus. */
  private buildCliffs(cells: Array<[number, number]>): void {
    const t = this.look.terrain;
    const depth = -t.groundY;
    const side = this.paletteColor(this.biome.palette.wall);
    // Camera-side faces only (W3a): the skirts cast no shadow and are never rotated.
    const geo = cameraFacing(colorBoxGeometry(1, depth, 1, side, side, t.cliffShade));
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), Math.max(1, cells.length));
    mesh.name = 'level.cliffs';
    mesh.count = cells.length;
    cells.forEach(([x, y], i) => {
      this.dummy.position.set(x + 0.5, -depth / 2, y + 0.5);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.group.add(mesh);
  }

  /**
   * Catacomb pillars on the ring around the rooms: whole columns with a capital and broken stumps, rising
   * from the abyss floor like the forest's trees. Color per instance from the `canopy` tokens.
   */
  private buildPillars(cells: Array<[number, number]>): void {
    const whole = mergeGeometries([
      new THREE.CylinderGeometry(0.3, 0.36, 3.4, 8).translate(0, 1.7, 0),
      new THREE.BoxGeometry(0.86, 0.26, 0.86).translate(0, 3.5, 0),
      new THREE.BoxGeometry(0.8, 0.2, 0.8).translate(0, 0.1, 0),
    ]);
    // DodecahedronGeometry is non-indexed: every part is converted so the merge has matching attributes.
    const broken = mergeGeometries([
      new THREE.CylinderGeometry(0.3, 0.36, 2.1, 8).translate(0, 1.05, 0),
      new THREE.BoxGeometry(0.8, 0.2, 0.8).translate(0, 0.1, 0),
      new THREE.DodecahedronGeometry(0.3, 0).translate(0.2, 2.1, 0.05),
    ].map((g) => g.index ? g.toNonIndexed() : g));
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true });
    const terrain = this.look.terrain;
    const c = this.look.materials.canopy;
    const sets: Array<Array<[number, number]>> = [[], []];
    for (const cell of cells) sets[hash2(cell[0], cell[1], 17) < 0.6 ? 0 : 1].push(cell);
    [whole, broken].forEach((geo, k) => {
      const list = sets[k];
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      mesh.count = list.length;
      list.forEach(([x, y], i) => {
        this.dummy.position.set(x + 0.3 + hash2(x, y, 7) * 0.4, terrain.groundY, y + 0.3 + hash2(x, y, 8) * 0.4);
        this.dummy.rotation.set(0, hash2(x, y, 10) * Math.PI * 2, 0);
        this.dummy.scale.setScalar((0.8 + hash2(x, y, 6) * 0.4) * terrain.treeScale);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
        mesh.setColorAt(i, this.tmpColor.setHSL(c.hue[0] + hash2(x, y, 11) * (c.hue[1] - c.hue[0]), c.sat, c.light[0] + hash2(x, y, 12) * (c.light[1] - c.light[0])));
      });
      this.group.add(mesh);
    });
  }

  /**
   * Citadel towers on the ring around the rooms: square keeps with merlons rising from the black ground, some
   * of them hung with a crimson banner (scheme `support`). Tower color per instance from the `canopy` tokens.
   */
  private buildSpires(cells: Array<[number, number]>): void {
    const parts: THREE.BufferGeometry[] = [
      new THREE.BoxGeometry(0.78, 3.6, 0.78).translate(0, 1.8, 0),
      new THREE.BoxGeometry(0.92, 0.18, 0.92).translate(0, 3.65, 0),
    ];
    for (const [mx, mz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(new THREE.BoxGeometry(0.22, 0.26, 0.22).translate(mx * 0.33, 3.87, mz * 0.33));
    const tower = mergeGeometries(parts);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
    const terrain = this.look.terrain;
    const c = this.look.materials.canopy;
    const mesh = new THREE.InstancedMesh(tower, mat, Math.max(1, cells.length));
    mesh.count = cells.length;
    const banners: THREE.Matrix4[] = [];
    cells.forEach(([x, y], i) => {
      const turn = Math.floor(hash2(x, y, 10) * 4) * (Math.PI / 2);
      this.dummy.position.set(x + 0.5, terrain.groundY, y + 0.5);
      this.dummy.rotation.set(0, turn, 0);
      this.dummy.scale.set(1, (0.85 + hash2(x, y, 6) * 0.3) * terrain.treeScale, 1);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      mesh.setColorAt(i, this.tmpColor.setHSL(c.hue[0] + hash2(x, y, 11) * (c.hue[1] - c.hue[0]), c.sat, c.light[0] + hash2(x, y, 12) * (c.light[1] - c.light[0])));
      if (hash2(x, y, 17) < 0.35) banners.push(this.dummy.matrix.clone());
    });
    this.group.add(mesh);
    if (banners.length === 0) return;
    // A banner hangs on the tower face, just below the merlons (plane in the tower's local space).
    const bannerGeo = new THREE.PlaneGeometry(0.5, 1.5).translate(0, 2.7, 0.4);
    const bannerMat = new THREE.MeshStandardMaterial({ color: this.look.scheme.support, roughness: 0.85, side: THREE.DoubleSide });
    const bannerMesh = new THREE.InstancedMesh(bannerGeo, bannerMat, banners.length);
    banners.forEach((m, i) => bannerMesh.setMatrixAt(i, m));
    this.group.add(bannerMesh);
  }

  /**
   * Void wall ring: leaning obsidian shards standing on the ground plane, each with a fragment hanging above it,
   * tinted from the canopy band (dark and unsaturated: the floor and the magic carry the value). About a third carry
   * a pale thread seam in the decor glow material.
   */
  private buildShards(cells: Array<[number, number]>): void {
    const shard = mergeGeometries([
      new THREE.OctahedronGeometry(0.45, 0).scale(1, 4.2, 0.8).translate(0, 1.6, 0),
      new THREE.OctahedronGeometry(0.28, 0).scale(1, 2.6, 1).rotateZ(0.35).translate(0.32, 0.8, 0.18),
      new THREE.OctahedronGeometry(0.2, 0).scale(1, 1.6, 1).rotateX(0.6).translate(-0.1, 4.0, 0.05),
    ]);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.2, flatShading: true });
    const terrain = this.look.terrain;
    const c = this.look.materials.canopy;
    const mesh = new THREE.InstancedMesh(shard, mat, Math.max(1, cells.length));
    mesh.count = cells.length;
    const seams: THREE.Matrix4[] = [];
    cells.forEach(([x, y], i) => {
      this.dummy.position.set(x + 0.5, terrain.groundY, y + 0.5);
      this.dummy.rotation.set((hash2(x, y, 7) - 0.5) * 0.3, hash2(x, y, 10) * Math.PI * 2, (hash2(x, y, 8) - 0.5) * 0.3);
      this.dummy.scale.set(1, (0.8 + hash2(x, y, 6) * 0.4) * terrain.treeScale, 1);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      mesh.setColorAt(i, this.tmpColor.setHSL(c.hue[0] + hash2(x, y, 11) * (c.hue[1] - c.hue[0]), c.sat, c.light[0] + hash2(x, y, 12) * (c.light[1] - c.light[0])));
      if (hash2(x, y, 17) < 0.33) seams.push(this.dummy.matrix.clone());
    });
    this.group.add(mesh);
    if (seams.length === 0) return;
    // The seam runs up the shard's front face (in the shard's local space).
    const seamGeo = new THREE.BoxGeometry(0.035, 2.4, 0.035).translate(0, 1.7, 0.27);
    const seamMesh = new THREE.InstancedMesh(seamGeo, this.mushroomMat, seams.length);
    seams.forEach((m, i) => seamMesh.setMatrixAt(i, m));
    this.group.add(seamMesh);
  }

  /**
   * Prison's Heart wall ring: giant upright spools (two flanges on a spindle, tinted from the canopy band) wound
   * with dull thread in a second instanced mesh; one in three trails a loose glowing strand down its front. About
   * 74 triangles per cell, so the ~1000-cell ring stays far below the shelves' old per-book cost (§7.9).
   */
  private buildSpools(cells: Array<[number, number]>): void {
    const frame = mergeGeometries([
      new THREE.CylinderGeometry(0.5, 0.5, 0.18, 6).translate(0, 0.09, 0),
      new THREE.CylinderGeometry(0.16, 0.16, 3.2, 6, 1, true).translate(0, 1.7, 0),
      new THREE.CylinderGeometry(0.5, 0.46, 0.18, 6).translate(0, 3.39, 0),
    ]);
    const threadGeo = new THREE.CylinderGeometry(0.4, 0.42, 2.5, 7, 1, true).translate(0, 1.7, 0);
    const terrain = this.look.terrain;
    const c = this.look.materials.canopy;
    const frameMesh = new THREE.InstancedMesh(frame, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, flatShading: true }), Math.max(1, cells.length));
    const threadMesh = new THREE.InstancedMesh(threadGeo, new THREE.MeshStandardMaterial({ color: this.look.scheme.support, roughness: 0.95, flatShading: true }), Math.max(1, cells.length));
    frameMesh.count = threadMesh.count = cells.length;
    const strands: THREE.Matrix4[] = [];
    cells.forEach(([x, y], i) => {
      this.dummy.position.set(x + 0.5, terrain.groundY, y + 0.5);
      this.dummy.rotation.set((hash2(x, y, 7) - 0.5) * 0.12, hash2(x, y, 10) * Math.PI * 2, (hash2(x, y, 8) - 0.5) * 0.12);
      this.dummy.scale.set(1, (0.85 + hash2(x, y, 6) * 0.3) * terrain.treeScale, 1);
      this.dummy.updateMatrix();
      frameMesh.setMatrixAt(i, this.dummy.matrix);
      threadMesh.setMatrixAt(i, this.dummy.matrix);
      frameMesh.setColorAt(i, this.tmpColor.setHSL(c.hue[0] + hash2(x, y, 11) * (c.hue[1] - c.hue[0]), c.sat, c.light[0] + hash2(x, y, 12) * (c.light[1] - c.light[0])));
      threadMesh.setColorAt(i, this.tmpColor.setScalar(0.85 + hash2(x, y, 13) * 0.3));
      if (hash2(x, y, 17) < 0.33) strands.push(this.dummy.matrix.clone());
    });
    this.group.add(frameMesh, threadMesh);
    if (strands.length === 0) return;
    // The loose strand leaves the winding and hangs past the lower flange (in the spool's local space).
    const strandGeo = new THREE.BoxGeometry(0.03, 2.6, 0.03).translate(0, 1.2, 0.44);
    const strandMesh = new THREE.InstancedMesh(strandGeo, this.mushroomMat, strands.length);
    strands.forEach((m, i) => strandMesh.setMatrixAt(i, m));
    this.group.add(strandMesh);
  }

  /**
   * Arcane Ruins wall ring: tall bookcases standing on the ground plane (frame tinted from the canopy band) with rows
   * of book spines on both faces in a second instanced mesh, so they read from any quarter turn.
   */
  private buildShelves(cells: Array<[number, number]>): void {
    const frame = mergeGeometries([
      new THREE.BoxGeometry(0.9, 3.5, 0.62).translate(0, 1.75, 0),
      new THREE.BoxGeometry(1.0, 0.14, 0.7).translate(0, 3.55, 0),
    ]);
    // One strip of books per shelf row and face, without its back (against the frame) and bottom faces: the ring
    // has ~1000 cells, so per-book boxes cost ~366k triangles (PERFORMANCE_REPORT §7.9); strips cost 64 per cell.
    const books: THREE.BufferGeometry[] = [];
    for (let row = 0; row < 4; row++) {
      for (const face of [1, -1]) {
        const h = 0.3 + ((row + (face > 0 ? 0 : 2)) % 3) * 0.04;
        books.push(trimmedBox(0.74, h, 0.09, [[0, 0, -face], [0, -1, 0]]).translate(0, 1.9 + row * 0.5 - (0.42 - h) / 2, face * 0.3));
      }
    }
    const bookGeo = mergeGeometries(books);
    const terrain = this.look.terrain;
    const c = this.look.materials.canopy;
    const frameMesh = new THREE.InstancedMesh(frame, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), Math.max(1, cells.length));
    const bookMesh = new THREE.InstancedMesh(bookGeo, new THREE.MeshStandardMaterial({ color: this.look.scheme.support, roughness: 0.85, flatShading: true }), Math.max(1, cells.length));
    frameMesh.count = bookMesh.count = cells.length;
    cells.forEach(([x, y], i) => {
      this.dummy.position.set(x + 0.5, terrain.groundY, y + 0.5);
      this.dummy.rotation.set(0, Math.floor(hash2(x, y, 10) * 4) * (Math.PI / 2), 0);
      this.dummy.scale.set(1, (0.85 + hash2(x, y, 6) * 0.3) * terrain.treeScale, 1);
      this.dummy.updateMatrix();
      frameMesh.setMatrixAt(i, this.dummy.matrix);
      bookMesh.setMatrixAt(i, this.dummy.matrix);
      frameMesh.setColorAt(i, this.tmpColor.setHSL(c.hue[0] + hash2(x, y, 11) * (c.hue[1] - c.hue[0]), c.sat, c.light[0] + hash2(x, y, 12) * (c.light[1] - c.light[0])));
      bookMesh.setColorAt(i, this.tmpColor.setScalar(0.75 + hash2(x, y, 18) * 0.4));
    });
    this.group.add(frameMesh, bookMesh);
  }

  private buildObstacles(): void {
    // The Hearth's obstacle tiles are its props and NPCs, dressed by render/hearthView.ts (spec H3b).
    if (this.floor.kind === 'hub') return;
    const { map } = this;
    const rocks: Array<[number, number]> = [];
    const stumps: Array<[number, number]> = [];
    // Obstacles a room shape placed get their own dressing: standing columns (grove trunks, nave columns) and runs
    // (ridge roots, tomb walls and altars).
    const pillars: Array<[number, number]> = [];
    /** x, y, turn about the vertical, and the shape it belongs to. */
    const roots: Array<[number, number, number, RoomShapeId]> = [];
    const shaped = new Map<number, { pillar: boolean; turn: number; shape: RoomShapeId }>();
    for (const room of this.floor.rooms) {
      if (!room.shape || !room.shapeCells?.length) continue;
      // Roots lie along the ridge, which can run along the room's short side: the axis comes from the cells.
      const axis = cellsAxis(room.shapeCells, map.width);
      const horizontal = axis ? axis === 'x' : room.w >= room.h;
      const columns = new Set(room.shapePillars);
      const cells = new Set(room.shapeCells);
      for (const i of cells) {
        // A ridge is one thick line; other runs are single file, so each piece follows its own neighbors.
        const own = room.shape === 'ridge' ? horizontal : cells.has(i - 1) || cells.has(i + 1);
        // The rotunda's benches follow their ring; every other run keeps to the grid.
        const turn = room.shape === 'rotunda' ? Math.atan2(i % map.width - room.cx, ((i / map.width) | 0) - room.cy) : own ? 0 : Math.PI / 2;
        shaped.set(i, { pillar: columns.has(i), turn, shape: room.shape });
      }
    }
    for (const i of this.floor.columns ?? []) pillars.push([i % map.width, (i / map.width) | 0]);
    // Stand with their own pieces: a staged room's, and the mechanism's (render/mechanismView.ts).
    const staged = new Set([...this.floor.rooms.flatMap((r) => r.scene?.cells.map((c) => c.tile) ?? []), ...(this.floor.mechanism?.tiles ?? []), ...(this.floor.columns ?? [])]);
    for (let i = 0; i < map.tiles.length; i++) {
      if (map.tiles[i] !== Tile.Obstacle || (this.sculpted && staged.has(i))) continue;
      const own = shaped.get(i);
      if (own) {
        const x = i % map.width;
        const y = (i / map.width) | 0;
        if (own.pillar) pillars.push([x, y]);
        else roots.push([x, y, own.turn, own.shape]);
        continue;
      }
      const x = i % map.width;
      const y = (i / map.width) | 0;
      (hash2(x, y, 13) < 0.6 ? rocks : stumps).push([x, y]);
    }
    if (this.sculpted) {
      const { kit, solid, fine } = this.sculpted;
      const quarter = (x: number, y: number, salt: number) => Math.floor(hash2(x, y, salt) * 4) * (Math.PI / 2);
      const free = (x: number, y: number) => { this.dummy.rotation.y = hash2(x, y, 14) * Math.PI * 2; this.dummy.scale.setScalar(0.88 + hash2(x, y, 15) * 0.24); };
      this.placeScene(solid);
      this.placeTrail(solid);
      this.placeKit('level.obstacles.a', kit.obstacle(0, fine), solid, rocks, true, free);
      this.placeKit('level.obstacles.b', kit.obstacle(1, fine), solid, stumps, true, kit.square ? (x, y) => { this.dummy.rotation.y = quarter(x, y, 14); } : free);
      if (pillars.length) this.placeKit(kit.square ? 'level.cryptColumns' : 'level.shapePillars', kit.pillar(fine), solid, pillars, true, (x, y) => { this.dummy.rotation.y = kit.square ? quarter(x, y, 31) : hash2(x, y, 31) * Math.PI * 2; this.dummy.scale.set(1, 0.9 + hash2(x, y, 33) * 0.2, 1); });
      const runs = new Map<(fine: boolean) => THREE.BufferGeometry, typeof roots>();
      for (const r of roots) { const make = kit.runs?.[r[3]] ?? kit.run; if (!runs.get(make)?.push(r)) runs.set(make, [r]); }
      for (const [make, cells] of runs) this.placeKit(kit.square ? 'level.tombWalls' : 'level.shapeRoots', make(fine), solid, cells, true, (x, y, i) => {
        this.dummy.rotation.y = cells[i][2] + (hash2(x, y, 35) < 0.5 ? Math.PI : 0);
        if (kit.square) return;
        this.dummy.rotation.y += (hash2(x, y, 38) - 0.5) * ENVIRONMENT.shapeProps.root.yawJitter;
        this.dummy.scale.set(1, 0.9 + hash2(x, y, 36) * 0.3, 0.95 + hash2(x, y, 37) * 0.2);
      });
      return;
    }
    const crystal = this.look.kit.obstacle === 'crystal';
    // In the Ruins every obstacle is a crystal (the prism beam reflects off them): a cluster instead of a rock.
    const rockGeo = crystal
      ? mergeGeometries([
        new THREE.OctahedronGeometry(0.34, 0).scale(1, 2.2, 1).translate(0, 0.72, 0),
        new THREE.OctahedronGeometry(0.22, 0).scale(1, 2, 1).rotateZ(0.45).translate(0.3, 0.42, 0.1),
        new THREE.OctahedronGeometry(0.2, 0).scale(1, 1.8, 1).rotateX(-0.5).translate(-0.18, 0.36, -0.26),
      ])
      : new THREE.DodecahedronGeometry(0.62, 0).scale(1, 0.85, 1).translate(0, 0.42, 0);
    const stumpGeo = this.obstacleGeometry();
    const place = (cells: Array<[number, number]>, geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, cells.length));
      mesh.name = geo === stumpGeo ? 'level.obstacles.b' : 'level.obstacles.a';
      mesh.count = cells.length;
      mesh.castShadow = true;
      // Coffins and blocks keep to the grid (quarter turns); rocks and stumps turn freely.
      const gridded = geo === stumpGeo && this.look.kit.obstacle !== 'stump';
      cells.forEach(([x, y], i) => {
        this.dummy.position.set(x + 0.5, 0, y + 0.5);
        this.dummy.rotation.set(0, gridded ? Math.floor(hash2(x, y, 14) * 4) * (Math.PI / 2) : hash2(x, y, 14) * Math.PI * 2, 0);
        this.dummy.scale.setScalar(0.85 + hash2(x, y, 15) * 0.3);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      });
      this.group.add(mesh);
    };
    const glow = new THREE.Color(this.look.scheme.accent);
    place(rocks, rockGeo, crystal
      ? new THREE.MeshStandardMaterial({ color: this.look.materials.rock, roughness: 0.25, metalness: 0.1, emissive: glow, emissiveIntensity: 0.16, flatShading: true })
      : new THREE.MeshStandardMaterial({ color: this.look.materials.rock, roughness: 0.95, flatShading: true }));
    place(stumps, stumpGeo, crystal
      ? new THREE.MeshStandardMaterial({ color: this.look.materials.stump, roughness: 0.25, metalness: 0.1, emissive: glow, emissiveIntensity: 0.16, flatShading: true })
      : new THREE.MeshStandardMaterial({ color: this.look.materials.stump, roughness: 1, flatShading: true }));
  }

  /** Second obstacle of the kit: tree stump, stone coffin or masonry block (origin at floor level). */
  private obstacleGeometry(): THREE.BufferGeometry {
    switch (this.look.kit.obstacle) {
      case 'coffin':
        return mergeGeometries([
          new THREE.BoxGeometry(0.6, 0.46, 0.96).translate(0, 0.23, 0),
          new THREE.BoxGeometry(0.68, 0.1, 1.04).translate(0, 0.5, 0),
          new THREE.BoxGeometry(0.16, 0.04, 0.5).translate(0, 0.57, 0),
        ]);
      case 'block':
        return new THREE.BoxGeometry(0.84, 0.8, 0.84).translate(0, 0.4, 0);
      case 'crystal':
        // A hexagonal crystal pylon on a slate plinth.
        return mergeGeometries([
          new THREE.CylinderGeometry(0.4, 0.44, 0.16, 6).translate(0, 0.08, 0),
          new THREE.CylinderGeometry(0.22, 0.3, 1.1, 6).translate(0, 0.71, 0),
          new THREE.ConeGeometry(0.22, 0.4, 6).translate(0, 1.46, 0),
        ].map((g) => g.toNonIndexed()));
      default: {
        const g = new THREE.CylinderGeometry(0.42, 0.52, 0.9, 8);
        g.translate(0, 0.45, 0);
        return g;
      }
    }
  }

  /** Floor tiles along the walls that carry a glowing plant or candle. */
  private glowCells(): Array<[number, number]> {
    const { map } = this;
    const out: Array<[number, number]> = [];
    for (let i = 0; i < map.tiles.length; i++) {
      if (map.tiles[i] !== Tile.Floor || this.plan.decorKeepout[i]) continue;
      const x = i % map.width;
      const y = (i / map.width) | 0;
      if (hash2(x, y, 16) < 0.12 && this.wallNeighborCount(x, y) > 0) out.push([x, y]);
    }
    return out;
  }

  /** Where the glowing decor of a tile stands. */
  private glowSpot(x: number, y: number): { x: number; y: number } {
    return { x: x + 0.25 + hash2(x, y, 70) * 0.5, y: y + 0.25 + hash2(x, y, 71) * 0.5 };
  }

  private buildDecor(): void {
    const { map } = this;
    const grass: Array<[number, number]> = [];
    const shrooms = this.glowCells();
    for (let i = 0; i < map.tiles.length; i++) {
      if (map.tiles[i] !== Tile.Floor) continue;
      const x = i % map.width;
      const y = (i / map.width) | 0;
      // Composition rules: no decor in door approaches; grass thins toward the fight area.
      if (this.plan.decorKeepout[i]) continue;
      const r = hash2(x, y, 16);
      if (r < 0.12 && this.wallNeighborCount(x, y) > 0) continue;
      if (r < 0.16 * this.plan.grassScale[i]) grass.push([x, y]);
    }
    if (this.sculpted) { this.buildSculptedDecor(this.sculpted, grass, shrooms); return; }
    const kit = this.look.kit;
    // Floor scatter: wind-bent grass in the forest, bones in the catacombs, rubble elsewhere.
    let grassGeo: THREE.BufferGeometry;
    // Open-ended blade (W3a): its underside sits on the floor, facing down.
    if (kit.scatter === 'grass') grassGeo = new THREE.ConeGeometry(0.07, 0.34, 4, 1, true).translate(0, 0.17, 0);
    else if (kit.scatter === 'bones') {
      grassGeo = mergeGeometries([
        new THREE.CylinderGeometry(0.022, 0.022, 0.3, 4).rotateZ(Math.PI / 2),
        new THREE.SphereGeometry(0.036, 4, 3).translate(0.15, 0, 0),
        new THREE.SphereGeometry(0.036, 4, 3).translate(-0.15, 0, 0),
      ].map((g) => g.toNonIndexed())).translate(0, 0.03, 0);
    } else if (kit.scatter === 'pages') {
      // Loose pages: a thin sheet with one curled corner.
      grassGeo = mergeGeometries([
        new THREE.BoxGeometry(0.2, 0.008, 0.26).translate(0, 0.006, 0),
        new THREE.BoxGeometry(0.08, 0.008, 0.08).rotateX(0.5).translate(0.07, 0.025, 0.11),
      ]);
    } else grassGeo = new THREE.DodecahedronGeometry(0.08, 0).translate(0, 0.05, 0);
    const grassMat = new THREE.MeshStandardMaterial({ color: this.look.materials.grass, roughness: 1, flatShading: kit.scatter !== 'grass' });
    if (kit.scatter === 'grass') applyWind(grassMat, ENVIRONMENT.wind.grassAmplitude, 0.34);
    const lying = kit.scatter !== 'grass';
    const perCell = lying ? 2 : 3;
    const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, Math.max(1, grass.length * perCell));
    grassMesh.name = 'level.scatter';
    let n = 0;
    for (const [x, y] of grass) {
      for (let k = 0; k < perCell; k++) {
        this.dummy.position.set(x + 0.2 + hash2(x, y, 20 + k) * 0.6, 0, y + 0.2 + hash2(x, y, 30 + k) * 0.6);
        if (lying) this.dummy.rotation.set(0, hash2(x, y, 40 + k) * Math.PI * 2, 0);
        else this.dummy.rotation.set((hash2(x, y, 40 + k) - 0.5) * 0.5, 0, (hash2(x, y, 50 + k) - 0.5) * 0.5);
        this.dummy.scale.setScalar(0.7 + hash2(x, y, 60 + k) * 0.8);
        this.dummy.updateMatrix();
        grassMesh.setMatrixAt(n++, this.dummy.matrix);
      }
    }
    grassMesh.count = n;
    this.group.add(grassMesh);
    // Glowing decor along walls: mushroom caps, candles or braziers whose flames carry the glow.
    const glowGeo = kit.glow === 'candles'
      ? new THREE.ConeGeometry(0.045, 0.12, 5).translate(0, 0.36, 0)
      : kit.glow === 'braziers'
        ? new THREE.ConeGeometry(0.13, 0.26, 6).translate(0, 0.66, 0)
        : kit.glow === 'crystals'
          ? new THREE.OctahedronGeometry(0.1, 0).scale(0.7, 1.6, 0.7).translate(0, 0.16, 0)
          : new THREE.SphereGeometry(0.11, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.14, 0);
    const shroomMesh = new THREE.InstancedMesh(glowGeo, this.mushroomMat, Math.max(1, shrooms.length));
    const baseGeo = kit.glow === 'candles'
      ? new THREE.CylinderGeometry(0.05, 0.06, 0.3, 6).translate(0, 0.15, 0)
      : kit.glow === 'braziers'
        // Iron brazier: a shallow bowl on three splayed legs.
        ? mergeGeometries([
          new THREE.CylinderGeometry(0.2, 0.12, 0.14, 8).translate(0, 0.52, 0),
          ...[0, 1, 2].map((k) => new THREE.CylinderGeometry(0.02, 0.025, 0.5, 4).rotateZ(0.22).translate(0.09, 0.24, 0).rotateY((k / 3) * Math.PI * 2)),
        ])
        : null;
    const candleMesh = baseGeo
      ? new THREE.InstancedMesh(baseGeo, new THREE.MeshStandardMaterial(kit.glow === 'braziers' ? { color: 0x2a2628, roughness: 0.5, metalness: 0.5 } : { color: 0x8c8474, roughness: 0.6 }), Math.max(1, shrooms.length))
      : null;
    shroomMesh.name = 'level.glowDecor';
    if (candleMesh) candleMesh.name = 'level.glowBase';
    shroomMesh.count = shrooms.length;
    if (candleMesh) candleMesh.count = shrooms.length;
    shrooms.forEach(([x, y], i) => {
      this.dummy.position.set(x + 0.25 + hash2(x, y, 70) * 0.5, 0, y + 0.25 + hash2(x, y, 71) * 0.5);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(0.8 + hash2(x, y, 72) * 0.9);
      this.dummy.updateMatrix();
      shroomMesh.setMatrixAt(i, this.dummy.matrix);
      candleMesh?.setMatrixAt(i, this.dummy.matrix);
    });
    this.group.add(shroomMesh);
    if (candleMesh) this.group.add(candleMesh);
  }

  private buildSculptedDecor(sc: Sculpted, grass: Array<[number, number]>, glow: Array<[number, number]>): void {
    const { kit, fine } = sc;
    const blades = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
    const lying = this.look.kit.scatter !== 'grass';
    if (!lying) applyWind(blades, ENVIRONMENT.wind.grassAmplitude, 0.42);
    if (kit.loose) applyLoose(blades, kit.loose, this.gusts);
    applySurface(blades, sc.shared, sc.look, 'solid');
    // Grass gathers at the foot of the walls and thins out to nothing where the fight is.
    const tufts: Array<[number, number, number]> = [];
    for (const [x, y] of grass) if (hash2(x, y, 19) < 0.4) for (let k = 0; k < 2; k++) tufts.push([x, y, k]);
    for (let i = 0; i < this.map.tiles.length; i++) {
      if (this.map.tiles[i] !== Tile.Floor || this.plan.decorKeepout[i]) continue;
      const x = i % this.map.width;
      const y = (i / this.map.width) | 0;
      if (hash2(x, y, 18) < 0.55 && this.wallNeighborCount(x, y) > 0) for (let k = 0; k < (lying ? 1 : 3); k++) tufts.push([x, y, 3 + k]);
    }
    this.placeKit('level.scatter', kit.scatter(fine), blades, tufts, false, (x, y, i) => {
      const k = tufts[i][2];
      this.dummy.position.set(x + 0.1 + hash2(x, y, 20 + k) * 0.8, 0, y + 0.1 + hash2(x, y, 30 + k) * 0.8);
      if (lying) this.dummy.rotation.y = hash2(x, y, 40 + k) * Math.PI * 2;
      this.dummy.scale.setScalar(0.75 + hash2(x, y, 60 + k) * 0.75);
    }, (x, y) => 0.85 + hash2(x, y, 61) * 0.3);
    this.placeKit('level.glowDecor', kit.glowDecor(fine), sc.solid, glow, false, (x, y) => {
      const p = this.glowSpot(x, y);
      this.dummy.position.set(p.x, 0, p.y);
      this.dummy.rotation.y = hash2(x, y, 73) * Math.PI * 2;
      this.dummy.scale.setScalar(0.8 + hash2(x, y, 72) * 0.8);
    });
  }

  /**
   * Procedural floor decals (moss, dirt, leaf litter, cracks) from a code-generated atlas: one
   * instanced draw call, seeded by tile position so a floor always looks the same.
   */
  private buildDecals(): void {
    const { map } = this;
    const D = ENVIRONMENT.decals;
    const m = this.look.materials;
    const tints = [m.moss, m.dirt, m.leafLitter, m.dirt];
    const cells: Array<[number, number, number]> = [];
    for (let i = 0; i < map.tiles.length; i++) {
      if (map.tiles[i] !== Tile.Floor) continue;
      const x = i % map.width;
      const y = (i / map.width) | 0;
      const nearWall = this.wallNeighborCount(x, y) > 0;
      const r = hash2(x, y, 140);
      if (r > D.density * (nearWall ? 1.6 : 1)) continue;
      // Moss gathers along walls; cracks and leaves elsewhere.
      const pick = hash2(x, y, 141);
      const kind = nearWall ? (pick < 0.6 ? 0 : pick < 0.85 ? 2 : 1) : (pick < 0.35 ? 1 : pick < 0.6 ? 2 : pick < 0.8 ? 3 : 0);
      cells.push([x, y, kind]);
    }
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const atlasAttr = new Float32Array(Math.max(1, cells.length) * 2);
    const mesh = new THREE.InstancedMesh(geo, decalMaterial(buildDecalAtlas(D.atlasSize), D.opacity), Math.max(1, cells.length));
    mesh.name = 'level.decals';
    mesh.count = cells.length;
    mesh.receiveShadow = true;
    cells.forEach(([x, y, kind], i) => {
      const size = D.sizeMin + hash2(x, y, 142) * (D.sizeMax - D.sizeMin);
      this.dummy.position.set(x + 0.5 + (hash2(x, y, 143) - 0.5) * 0.4, 0.004, y + 0.5 + (hash2(x, y, 144) - 0.5) * 0.4);
      this.dummy.rotation.set(0, hash2(x, y, 145) * Math.PI * 2, 0);
      this.dummy.scale.set(size, 1, size);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      mesh.setColorAt(i, this.tmpColor.setHex(tints[kind]));
      atlasAttr[i * 2] = (kind % 2) * 0.5;
      atlasAttr[i * 2 + 1] = kind >= 2 ? 0.5 : 0;
    });
    geo.setAttribute('aKzsAtlas', new THREE.InstancedBufferAttribute(atlasAttr, 2));
    this.group.add(mesh);
  }

  /** Sculpted pieces of the tiles that change during play: made once per floor, because doors shut mid-fight. */
  private readonly changingPieces = new Map<string, THREE.BufferGeometry>();
  private changing(name: string, cells: readonly number[], make: (fine: boolean) => THREE.BufferGeometry): THREE.BufferGeometry {
    if (!cells.length) return new THREE.PlaneGeometry(0, 0);
    let kept = this.changingPieces.get(name);
    if (!kept) this.changingPieces.set(name, (kept = make(this.sculpted!.fine)));
    return kept.clone();
  }

  // ------------------------------------------------------------------ root gates
  /** Stands a gate piece on every Gate tile of the floor. Gates only ever open, so the pieces are placed once. */
  private buildGates(): void {
    const { map, sculpted } = this;
    if (!sculpted?.kit.gate) return;
    for (let i = 0; i < map.tiles.length; i++) {
      if (map.tiles[i] !== Tile.Gate) continue;
      this.gateCells.push({ idx: i, turn: map.tiles[i - map.width] === Tile.Gate || map.tiles[i + map.width] === Tile.Gate ? Math.PI / 2 : 0 });
    }
    if (!this.gateCells.length) return;
    this.gateMesh = new THREE.InstancedMesh(sculpted.kit.gate(sculpted.fine), sculpted.solid, this.gateCells.length);
    this.gateMesh.name = 'level.gates';
    this.gateMesh.castShadow = true;
    this.gateCells.forEach((_, i) => this.placeGate(i, 1, 0));
    this.group.add(this.gateMesh);
  }

  /** A gate was paid (roots sink back) or burnt: its tiles are open already, only the picture still falls. */
  openGate(burnt: boolean): void {
    this.gateFall = { from: this.time, burnt };
  }

  /** One gate tile: `stand` 1 closed to 0 gone, `ember` 0 to 1 how hot it glows. */
  private placeGate(i: number, stand: number, ember: number): void {
    const { idx, turn } = this.gateCells[i];
    const h = Math.max(0.0001, stand);
    this.dummy.position.set((idx % this.map.width) + 0.5, 0, ((idx / this.map.width) | 0) + 0.5);
    this.dummy.rotation.set(0, turn, 0);
    this.dummy.scale.set(1, h, 0.5 + 0.5 * h);
    this.dummy.updateMatrix();
    this.gateMesh!.setMatrixAt(i, this.dummy.matrix);
    this.gateMesh!.setColorAt(i, this.tmpColor.setRGB(1 + ember * 5, 1 + ember * 0.6, 1 - ember * 0.6));
  }

  /** Runs per frame only while a gate falls. */
  private fallGates(): void {
    const fall = this.gateFall!;
    const k = Math.min(1, (this.time - fall.from) / GATE_FALL);
    for (let i = 0; i < this.gateCells.length; i++) {
      if (this.map.tiles[this.gateCells[i].idx] === Tile.Gate) continue;
      // Burnt roots hold for a moment while they redden, then fall at once; fed ones let go evenly.
      const drop = fall.burnt ? Math.max(0, (k - 0.35) / 0.65) : k;
      this.placeGate(i, 1 - drop * drop, fall.burnt ? Math.sin(Math.min(1, k * 1.4) * Math.PI) : 0);
    }
    this.gateMesh!.instanceMatrix.needsUpdate = true;
    this.gateMesh!.instanceColor!.needsUpdate = true;
    if (k >= 1) this.gateFall = null;
  }

  /** Rebuilds doors and hazards from the current tile state. */
  refreshDynamic(): void {
    const { map } = this;
    const doors: number[] = [];
    const hazards: number[] = [];
    for (let i = 0; i < map.tiles.length; i++) {
      const t = map.tiles[i];
      if (t === Tile.DoorClosed) doors.push(i);
      else if (t === Tile.Hazard) hazards.push(i);
    }
    if (this.doors.sync(doors, this.time) || !this.doorMesh) this.standDoors();
    // Hazard floor tint + thorn spikes.
    const hazardTint = new THREE.Color(this.look.materials.hazardTile);
    for (let i = 0; i < map.tiles.length; i++) {
      const fi = this.floorIndex[i];
      if (fi < 0) continue;
      this.culler.setInstanceColor(this.floorMesh, fi, map.tiles[i] === Tile.Hazard && !this.sculpted?.kit.rift ? hazardTint : this.tmpColor.fromArray(this.floorBase, i * 3));
    }
    this.culler.flush();
    if (this.sculpted?.kit.rift) this.buildHole(this.sculpted, 'hazard', hazards, this.look.materials.hazardEdge, this.spikeMat);
    else this.buildHazardTiles(hazards);
    this.buildWax();
    this.buildRifts();
  }

  /** The gates in sight, shut or on their way: a piece across the opening, held by taut threads. */
  private standDoors(): void {
    const cells = this.doors.cells.map((c) => c.idx), sc = this.sculpted, D = ENVIRONMENT.door;
    this.doorMesh = sc
      ? this.replace(this.doorMesh, cells, this.changing('door', cells, sc.kit.door), sc.solid, 0)
      : this.replace(this.doorMesh, cells, new THREE.BoxGeometry(1, D.height, 1).translate(0, D.height / 2, 0), this.doorMat, 0);
    this.doorFrameMesh = sc
      ? this.replace(this.doorFrameMesh, cells, this.changing('threads', cells, sc.kit.doorThreads), this.doorFrameMat, 0)
      : this.replace(this.doorFrameMesh, cells, doorFrameGeometry(D.height, D.frameWidth), this.doorFrameMat, 0);
    this.doorMesh.name = 'level.doors';
    // They come up from under the floor and down from above it: the box they were measured in is not theirs.
    this.doorMesh.frustumCulled = this.doorFrameMesh.frustumCulled = false;
    this.moveDoors();
  }

  private moveDoors(): void {
    const { move } = doorLook(this.biome.id), { width, tiles } = this.map, p = this.doorAt, { cells } = this.doors;
    const door = (i: number) => tiles[i] === Tile.DoorClosed || tiles[i] === Tile.DoorOpen;
    for (let i = 0; i < cells.length; i++) {
      const { idx, closing } = cells[i], along = door(idx - width) || door(idx + width);
      doorPose(move, this.doors.stand(i, this.time), closing, p);
      this.dummy.position.set((idx % width) + 0.5 + (along ? 0 : p.x), p.y, ((idx / width) | 0) + 0.5 - (along ? p.x : 0));
      this.dummy.rotation.set(0, along ? Math.PI / 2 : 0, p.lean * (idx % 2 ? 1 : -1));
      this.dummy.scale.set(Math.max(0.001, p.sx), Math.max(0.001, p.sy), 1);
      this.dummy.updateMatrix();
      this.doorMesh!.setMatrixAt(i, this.dummy.matrix);
      this.doorFrameMesh!.setMatrixAt(i, this.dummy.matrix);
    }
    this.doorMesh!.instanceMatrix.needsUpdate = this.doorFrameMesh!.instanceMatrix.needsUpdate = true;
  }

  /** Thorns, or one surface of liquid per hazard tile, and the lit strips round them. */
  private buildHazardTiles(hazards: number[]): void {
    const { map } = this;
    if (this.spikeMesh) { this.group.remove(this.spikeMesh); this.spikeMesh.dispose(); }
    const spikes = this.look.kit.hazard === 'spikes';
    const bramble = spikes && !!this.sculpted;
    const perTile = spikes && !bramble ? 3 : 1;
    this.spikeMesh = new THREE.InstancedMesh(this.spikeGeo, this.spikeMat, Math.max(1, hazards.length * perTile));
    let n = 0;
    this.spikeAt.clear();
    for (const idx of hazards) {
      const x = idx % map.width;
      const y = (idx / map.width) | 0;
      if (bramble) this.spikeAt.set(idx, n);
      for (let k = 0; k < perTile; k++) {
        if (bramble) {
          // Quarter turns keep the canes meeting at the tile borders.
          this.dummy.position.set(x + 0.5, 0, y + 0.5);
          this.dummy.rotation.set(0, Math.floor(hash2(x, y, 130) * 4) * (Math.PI / 2), 0);
          this.dummy.scale.set(1, 0.85 + hash2(x, y, 120) * 0.45, 1);
        } else if (spikes) {
          this.dummy.position.set(x + 0.2 + hash2(x, y, 80 + k) * 0.6, 0, y + 0.2 + hash2(x, y, 90 + k) * 0.6);
          this.dummy.rotation.set((hash2(x, y, 100 + k) - 0.5) * 0.8, 0, (hash2(x, y, 110 + k) - 0.5) * 0.8);
          this.dummy.scale.setScalar(0.7 + hash2(x, y, 120 + k) * 0.7);
        } else {
          // Pools: one flat, glossy surface per tile, just above the slab (catches the key light).
          this.dummy.position.set(x + 0.5, 0.006, y + 0.5);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(1, 1, 1);
        }
        this.dummy.updateMatrix();
        this.spikeMesh.setMatrixAt(n++, this.dummy.matrix);
      }
    }
    this.spikeMesh.count = n;
    this.group.add(this.spikeMesh);
    this.buildHazardEdges(hazards);
  }

  /**
   * All hazard tiles, or all of a chasm's, as one hole broken through the floor (Void): the opening in `into`'s
   * material, and a rim of broken stone, light and drifting shards. Rebuilt when its cells change.
   */
  private buildHole(sc: Sculpted, kind: 'hazard' | 'chasm', cells: number[], edge: number, into: THREE.Material): void {
    const { map } = this;
    // Most arena changes touch the other kind only.
    // An edge can also change when a wall beside it opens.
    const open = (i: number) => [1, -1, map.width, -map.width].map((d) => +isWalkable(map.tiles[i + d])).join('');
    const now = cells.map((i) => `${i}:${open(i)}`).join();
    if (now === this.holeCells[kind]) return;
    this.holeCells[kind] = now;
    for (const m of this.holes[kind]) { this.group.remove(m); m.geometry.dispose(); }
    this.holes[kind] = [];
    if (!cells.length) return;
    const { hole, rim } = sc.kit.rift!(kind, new Set(cells), map.width, (x, y) => isWalkable(map.get(x, y)), edge, sc.fine);
    const put = (part: string, g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.name = `level.${kind}.${part}`;
      this.group.add(mesh);
      this.holes[kind].push(mesh);
      return mesh;
    };
    put('hole', hole, into);
    if (!rim) return;
    this.holeRimMat ??= applySurface(applyDrift(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), this.water!.time), sc.shared, sc.look, 'solid');
    put('rim', rim, this.holeRimMat).receiveShadow = true;
  }

  /**
   * The chasm (Tile.Rift: the Void's rooms, the Unraveler's cuts): an unlit dark cover, the sky beneath in the Void, over each tile reads as a hole at any
   * light level, and thin pale thread strips mark every rim against standing floor (a value step for colorblind
   * players, and a different hue and value from the reddish damage-hazard edge). Rebuilt on every arena change.
   */
  private buildRifts(): void {
    const { map } = this;
    const cells: number[] = [];
    for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === Tile.Rift) cells.push(i);
    for (const old of [this.riftMesh, this.riftEdgeMesh]) if (old) { this.group.remove(old); old.geometry.dispose(); old.dispose(); }
    this.riftMesh = this.riftEdgeMesh = null;
    const R = ENVIRONMENT.rift;
    this.riftCoverMat ??= this.sculpted?.kit.rift && this.water ? skyBelow(R.cover, this.water.time) : new THREE.MeshBasicMaterial({ color: R.cover });
    if (this.sculpted?.kit.rift) { this.buildHole(this.sculpted, 'chasm', cells, R.edge, this.riftCoverMat); return; }
    if (cells.length === 0) return;
    this.riftEdgeMat ??= new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(R.edge), emissiveIntensity: R.edgeIntensity, roughness: 0.6 });
    this.riftMesh = this.replace(null, cells, new THREE.PlaneGeometry(1.0, 1.0).rotateX(-Math.PI / 2), this.riftCoverMat, R.coverY);
    const edges: Array<[number, number, number]> = [];
    const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const idx of cells) {
      const x = idx % map.width;
      const y = (idx / map.width) | 0;
      for (let d = 0; d < 4; d++) {
        const t = map.get(x + dirs[d][0], y + dirs[d][1]);
        if (t !== Tile.Rift && isWalkable(t)) edges.push([x, y, d]);
      }
    }
    this.riftEdgeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, R.edgeHeight, R.edgeWidth), this.riftEdgeMat, Math.max(1, edges.length));
    this.riftEdgeMesh.count = edges.length;
    edges.forEach(([x, y, d], i) => {
      const [dx, dy] = dirs[d];
      this.dummy.position.set(x + 0.5 + dx * (0.5 - R.edgeWidth / 2), R.edgeHeight / 2, y + 0.5 + dy * (0.5 - R.edgeWidth / 2));
      this.dummy.rotation.set(0, dx !== 0 ? Math.PI / 2 : 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.riftEdgeMesh!.setMatrixAt(i, this.dummy.matrix);
    });
    this.group.add(this.riftEdgeMesh);
  }

  /** Temporary wax walls (boss attack): pale wax pillars on Tile.Wax, rebuilt on every arena change. */
  private buildWax(): void {
    const { map } = this;
    const cells: number[] = [];
    for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === Tile.Wax) cells.push(i);
    if (this.waxMesh) { this.group.remove(this.waxMesh); this.waxMesh.dispose(); this.waxMesh = null; }
    const roots = this.look.kit.raised === 'roots' && !!this.sculpted;
    // Roots rise and sink (spec C8): remember when each tile rose; tiles that went away keep sinking for a moment.
    if (roots) this.trackRoots(cells);
    this.waxCells = cells;
    const total = cells.length + this.waxSinking.length;
    if (total === 0) { this.waxAnimating = false; return; }
    const blood = this.look.kit.raised === 'blood';
    const shelf = this.look.kit.raised === 'shelf';
    const threads = this.look.kit.raised === 'threads';
    // Wax, clotted blood, shelves and the closing hand come from the biome's kit when it has one.
    const poured = (blood || shelf || threads || !this.look.kit.raised) && !!this.sculpted;
    // Wax: pale pillars with a drip. Blood (Hemora's maze): glossy coagulated blocks with a crusted lip. They are
    // dark like the room walls (a clear value step below the granite floor, also for colorblind players) and only
    // faintly crimson, so telegraphs and hostile projectiles stay the strongest reds on screen (C5 capture review).
    this.waxGeo ??= roots || poured
      // Thornveil's Rootwall: a gnarled column of three twisted roots with a knotted crown and a few thorns, as dark
      // as the room walls (bark) so a closed line reads as wall; 1.5 m tall like the room walls so the camera sees it.
      ? this.sculpted!.kit.raised()
      : threads
      // The Sovereign's closing hand: woven blocks bound by three bands of thread with a knot on top, dark like the
      // room walls so the shrinking ring reads as wall, not as hazard.
      // Tall enough (1.9 m) that the camera sees their sides and shadows: at 1.3 m a closed ring read as a darker
      // floor, not as wall (C7b capture review).
      ? mergeGeometries([
        new THREE.BoxGeometry(0.9, 1.9, 0.9).translate(0, 0.95, 0),
        ...[0.35, 0.95, 1.55].map((y) => new THREE.BoxGeometry(0.98, 0.1, 0.98).translate(0, y, 0)),
        new THREE.DodecahedronGeometry(0.15, 0).translate(-0.2, 1.97, 0.16),
      ].map((g) => (g.index ? g.toNonIndexed() : g)))
      : shelf
      // The Archivist's walking shelves: squat bookcases (books on both faces), dark like the room walls.
      ? mergeGeometries([
        new THREE.BoxGeometry(0.96, 1.4, 0.96).translate(0, 0.7, 0),
        new THREE.BoxGeometry(1.0, 0.1, 1.0).translate(0, 1.45, 0),
        ...[0.38, 0.86].flatMap((y) => [0.49, -0.49].map((z) => new THREE.BoxGeometry(0.8, 0.3, 0.04).translate(0, y, z))),
      ])
      : blood
      ? mergeGeometries([
        new THREE.BoxGeometry(0.94, 1.15, 0.94).translate(0, 0.575, 0),
        new THREE.BoxGeometry(1.0, 0.12, 1.0).translate(0, 1.18, 0),
        new THREE.DodecahedronGeometry(0.16, 0).translate(0.22, 1.28, -0.18),
      ].map((g) => (g.index ? g.toNonIndexed() : g)))
      : mergeGeometries([
        new THREE.CylinderGeometry(0.42, 0.48, 1.1, 8).translate(0, 0.55, 0),
        new THREE.CylinderGeometry(0.12, 0.09, 0.4, 5).translate(0.3, 0.9, 0.2),
      ].map((g) => g.toNonIndexed()));
    this.waxMat ??= roots
      // Painted bark with a breath of the forest's accent, so the wall reads as Thornveil's.
      ? applySurface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, emissive: new THREE.Color(this.look.scheme.accent), emissiveIntensity: 0.02 }), this.sculpted!.shared, this.sculpted!.look, 'solid')
      : poured
      ? applySurface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: blood ? 0.3 : shelf || threads ? 0.9 : 0.5 }), this.sculpted!.shared, this.sculpted!.look, 'solid')
      : threads
      ? new THREE.MeshStandardMaterial({ color: 0x2e2030, roughness: 0.9, emissive: new THREE.Color(this.look.scheme.accent), emissiveIntensity: 0.012, flatShading: true })
      : shelf
      ? new THREE.MeshStandardMaterial({ color: 0x2a2434, roughness: 0.85, emissive: new THREE.Color(this.look.scheme.accent), emissiveIntensity: 0.025, flatShading: true })
      : blood
      ? new THREE.MeshStandardMaterial({ color: 0x3a1018, roughness: 0.28, metalness: 0.15, emissive: new THREE.Color(0xff4a5a), emissiveIntensity: 0.03, flatShading: true })
      : new THREE.MeshStandardMaterial({ color: 0xb8a882, roughness: 0.45, emissive: new THREE.Color(0xff9a4a), emissiveIntensity: 0.08 });
    this.waxMesh = new THREE.InstancedMesh(this.waxGeo, this.waxMat, total);
    this.waxMesh.castShadow = true;
    if (roots) this.waxMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.writeWax();
    this.group.add(this.waxMesh);
  }

  /** Roots kit: stamps the rise time of new tiles and starts the sink of tiles that went back to floor. */
  private trackRoots(cells: number[]): void {
    const now = this.time;
    const present = new Set(cells);
    for (const [idx] of this.waxRose) {
      if (present.has(idx)) continue;
      this.waxRose.delete(idx);
      this.waxSinking.push({ idx, t: now });
    }
    for (const idx of cells) if (!this.waxRose.has(idx)) this.waxRose.set(idx, now);
    this.waxSinking = this.waxSinking.filter((s) => now - s.t < ROOT_SINK && !present.has(s.idx));
  }

  /**
   * Writes every wall block's matrix. Roots grow from the floor (eased, a small overshoot) and sink back; other kits
   * appear at once. Allocation-free, so it can run per frame while a root animation plays.
   */
  private writeWax(): void {
    const mesh = this.waxMesh;
    if (!mesh) return;
    const roots = this.look.kit.raised === 'roots';
    // Square blocks (shelves, woven blocks) stay grid-aligned so a closed ring reads as one wall.
    const square = this.look.kit.raised === 'shelf' || this.look.kit.raised === 'threads';
    // Clotted blood runs on from tile to tile as well, at uneven heights; its drips face the camera.
    const aligned = square || (this.look.kit.raised === 'blood' && !!this.sculpted);
    let animating = false;
    let n = 0;
    for (const idx of this.waxCells) {
      let grow = 1;
      if (roots) {
        const k = (this.time - (this.waxRose.get(idx) ?? -1e9)) / ROOT_RISE;
        if (k < 1) { animating = true; grow = riseCurve(Math.max(0, k)); }
      }
      this.placeWax(mesh, n++, idx, grow, square, aligned);
    }
    for (const s of this.waxSinking) {
      const k = (this.time - s.t) / ROOT_SINK;
      if (k < 1) animating = true;
      const left = Math.max(0, 1 - k);
      this.placeWax(mesh, n++, s.idx, left * left, square, aligned);
    }
    mesh.instanceMatrix.needsUpdate = true;
    this.waxAnimating = animating;
  }

  /** One wall block: grown (0..1, may overshoot) from the floor; footprint narrows a little while small. */
  private placeWax(mesh: THREE.InstancedMesh, i: number, idx: number, grow: number, square: boolean, aligned: boolean): void {
    const x = idx % this.map.width;
    const y = (idx / this.map.width) | 0;
    this.dummy.position.set(x + 0.5, 0, y + 0.5);
    this.dummy.rotation.set(0, aligned ? 0 : hash2(x, y, 150) * Math.PI * 2, 0);
    const h = square ? 1 : 0.85 + hash2(x, y, 151) * 0.3;
    const g = Math.max(0.0001, grow);
    const w = 0.6 + 0.4 * Math.min(1, g);
    this.dummy.scale.set(w, h * g, w);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(i, this.dummy.matrix);
  }

  /** Thin emissive strips where hazards meet safe floor (audit R6: a value step, not only a hue). */
  private buildHazardEdges(hazards: number[]): void {
    const { map } = this;
    if (this.hazardEdgeMesh) { this.group.remove(this.hazardEdgeMesh); this.hazardEdgeMesh.geometry.dispose(); this.hazardEdgeMesh.dispose(); }
    const E = ENVIRONMENT.hazardEdge;
    const edges: Array<[number, number, number]> = [];
    const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const idx of hazards) {
      const x = idx % map.width;
      const y = (idx / map.width) | 0;
      for (let d = 0; d < 4; d++) {
        const t = map.get(x + dirs[d][0], y + dirs[d][1]);
        if (t !== Tile.Hazard && isWalkable(t)) edges.push([x, y, d]);
      }
    }
    const geo = new THREE.BoxGeometry(1, E.height, E.width);
    this.hazardEdgeMesh = new THREE.InstancedMesh(geo, this.hazardEdgeMat, Math.max(1, edges.length));
    this.hazardEdgeMesh.count = edges.length;
    edges.forEach(([x, y, d], i) => {
      const [dx, dy] = dirs[d];
      // Strip sits just inside the hazard tile, along the shared edge.
      this.dummy.position.set(x + 0.5 + dx * (0.5 - E.width / 2), E.height / 2, y + 0.5 + dy * (0.5 - E.width / 2));
      this.dummy.rotation.set(0, dx !== 0 ? Math.PI / 2 : 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.hazardEdgeMesh!.setMatrixAt(i, this.dummy.matrix);
    });
    this.group.add(this.hazardEdgeMesh);
  }

  /** Once per frame: the hazard tiles the hero's magic keeps calm (sim/ground.ts). */
  updateCalm(ground: Ground, time: number, dt: number): void { this.calmed?.update(ground.calm, ground.until, time, dt); }

  /** The bramble of a calm tile, `k` of its height. */
  private readonly bendSpikes = (tile: number, k: number): void => {
    const at = this.spikeAt.get(tile);
    if (at === undefined || !this.spikeMesh) return;
    const x = tile % this.map.width, y = (tile / this.map.width) | 0, h = Math.max(0.001, k);
    this.dummy.position.set(x + 0.5, 0, y + 0.5);
    this.dummy.rotation.set(0, Math.floor(hash2(x, y, 130) * 4) * (Math.PI / 2), 0);
    this.dummy.scale.set(Math.max(0.001, Math.min(1, k * 1.6)), h * (0.85 + hash2(x, y, 120) * 0.45), Math.max(0.001, Math.min(1, k * 1.6)));
    this.dummy.updateMatrix();
    this.spikeMesh.setMatrixAt(at, this.dummy.matrix);
    this.spikeMesh.instanceMatrix.needsUpdate = true;
  };

  private replace(old: THREE.InstancedMesh | null, cells: number[], geo: THREE.BufferGeometry, mat: THREE.Material, y: number, turn?: (idx: number) => number): THREE.InstancedMesh {
    if (old) { this.group.remove(old); old.geometry.dispose(); old.dispose(); }
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, cells.length));
    mesh.count = cells.length;
    cells.forEach((idx, i) => {
      this.dummy.position.set((idx % this.map.width) + 0.5, y, ((idx / this.map.width) | 0) + 0.5);
      this.dummy.rotation.set(0, turn ? turn(idx) : 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.group.add(mesh);
    return mesh;
  }

  /**
   * Pulsing overlay on tiles about to become hazards (boss arena changes), until sim time `until`. Warnings add up and
   * each one lasts its own duration: another arena change (wax rising elsewhere) must not hide a threat still coming.
   */
  addWarning(tiles: number[], until: number): void {
    this.warnings.push({ tiles, until });
    this.rebuildWarnings();
  }

  /** Drops the warnings whose time has come (call once per frame with the simulation time). */
  expireWarnings(now: number): void {
    if (this.warnings.length === 0 || this.warnings.every((w) => w.until > now)) return;
    this.warnings = this.warnings.filter((w) => w.until > now);
    this.rebuildWarnings();
  }

  /** Tiles under a warning right now. */
  get warnedTiles(): number[] {
    return [...new Set(this.warnings.flatMap((w) => w.tiles))];
  }

  private rebuildWarnings(): void {
    if (this.warnMesh) {
      this.group.remove(this.warnMesh);
      this.warnMesh.geometry.dispose();
      this.warnMesh.dispose();
      this.warnMesh = null;
    }
    const tiles = this.warnedTiles;
    if (tiles.length === 0) return;
    const geo = new THREE.PlaneGeometry(0.94, 0.94);
    geo.rotateX(-Math.PI / 2);
    this.warnMesh = new THREE.InstancedMesh(geo, this.warnMat, tiles.length);
    tiles.forEach((idx, i) => {
      this.dummy.position.set((idx % this.map.width) + 0.5, 0.02, ((idx / this.map.width) | 0) + 0.5);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.warnMesh!.setMatrixAt(i, this.dummy.matrix);
    });
    this.group.add(this.warnMesh);
  }

  update(dt: number): void {
    this.time += dt;
    const m = this.look.materials;
    const rf = this.reduceFlashing;
    this.doorFrameMat.emissiveIntensity = m.doorGlowIntensity * (1 + pulse(this.time, 'doorRune', rf));
    setWindTime(this.time);
    this.warnMat.opacity = WARN_OPACITY * (1 + pulse(this.time, 'arenaWarning', rf));
    this.mushroomMat.emissiveIntensity = m.decorGlowIntensity * (1 + pulse(this.time, 'decorGlow', rf));
    if (this.sculpted) this.sculpted.shared.kzsPulse.value = 1 + pulse(this.time, 'decorGlow', rf);
    if (this.water) this.water.time.value = this.time;
    if (this.waxAnimating) this.writeWax();
    if (this.gateFall && this.gateMesh) this.fallGates();
    if (this.doors.moving(this.time)) this.moveDoors();
    else if (this.doors.sweep(this.time)) this.standDoors();
    if (this.revealing >= 0) this.spreadSecret(dt);
    this.seal?.update(dt);
  }

  /** Frees every geometry, material and texture of the floor (materials and the decal atlas leaked before). */
  dispose(): void {
    const mats = new Set<THREE.Material>();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mm = m.material;
      if (mm) for (const x of Array.isArray(mm) ? mm : [mm]) mats.add(x);
    });
    for (const m of mats) {
      (m as THREE.MeshStandardMaterial).map?.dispose();
      m.dispose();
    }
    this.calmed?.dispose();
    if (this.sculpted) { this.sculpted.shared.kzsGround.value.dispose(); this.sculpted.solid.dispose(); }
    this.spikeGeo.dispose();
    this.spikeMat.dispose();
    this.waxGeo?.dispose();
    this.waxMat?.dispose();
    this.riftCoverMat?.dispose();
    this.riftEdgeMat?.dispose();
    this.holeRimMat?.dispose();
    this.culler.dispose();
  }
}
