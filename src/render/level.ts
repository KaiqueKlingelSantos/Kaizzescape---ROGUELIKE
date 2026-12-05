import * as THREE from 'three';
import { biomeLook, pulse, ROLE_COLORS, type BiomeLook } from '../data/artDirection';
import type { BiomeDef } from '../data/biomes';
import type { Floor } from '../world/dungeon';
import { Tile, type TileMap } from '../world/tilemap';

/** Arena-warning overlay base opacity; it pulses slowly around this value (PULSES.arenaWarning). */
const WARN_OPACITY = 0.42;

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

function isWalkable(t: number): boolean {
  return t === Tile.Floor || t === Tile.DoorOpen || t === Tile.Hazard || t === Tile.DoorClosed || t === Tile.Obstacle;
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

export class LevelView {
  readonly group = new THREE.Group();
  private readonly map: TileMap;
  private readonly floorIndex: Int32Array;
  private floorMesh!: THREE.InstancedMesh;
  private readonly floorBase: Float32Array;
  private doorMesh: THREE.InstancedMesh | null = null;
  private readonly look: BiomeLook;
  /** "Reduce flashing": every pulse becomes steady (art bible §11). */
  reduceFlashing = false;
  private secretMesh: THREE.InstancedMesh | null = null;
  private spikeMesh: THREE.InstancedMesh | null = null;
  private warnMesh: THREE.InstancedMesh | null = null;
  private readonly doorMat: THREE.MeshStandardMaterial;
  private readonly warnMat: THREE.MeshBasicMaterial;
  private readonly secretMat: THREE.MeshStandardMaterial;
  private readonly mushroomMat: THREE.MeshStandardMaterial;
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private time = 0;

  constructor(readonly floor: Floor, readonly biome: BiomeDef) {
    this.map = floor.map;
    this.floorIndex = new Int32Array(this.map.width * this.map.height).fill(-1);
    this.floorBase = new Float32Array(this.map.width * this.map.height * 3);
    this.look = biomeLook(biome.id);
    const mats = this.look.materials;
    const accent = new THREE.Color(biome.palette.accent);
    // Door barriers sit below the player in value (art bible §3): dark translucent body, dim rune glow.
    this.doorMat = new THREE.MeshStandardMaterial({ color: mats.doorBody, emissive: new THREE.Color(mats.doorGlow), emissiveIntensity: mats.doorGlowIntensity, transparent: true, opacity: 0.82, roughness: 0.4 });
    const warn = ROLE_COLORS.arenaWarning;
    this.warnMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(warn[0], warn[1], warn[2]), transparent: true, opacity: WARN_OPACITY, depthWrite: false, toneMapped: false });
    this.secretMat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: accent, emissiveIntensity: 0.12, roughness: 0.95 });
    this.mushroomMat = new THREE.MeshStandardMaterial({ color: 0x1b3b37, emissive: new THREE.Color(mats.decorGlow), emissiveIntensity: mats.decorGlowIntensity, roughness: 0.6 });
    this.buildFloor();
    this.buildTerrain();
    this.buildWalls();
    this.buildObstacles();
    this.buildDecor();
    this.refreshDynamic();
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
    const geo = new THREE.BoxGeometry(1, 0.3, 1);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
    const mesh = new THREE.InstancedMesh(geo, mat, tiles.length);
    mesh.receiveShadow = true;
    const a = this.paletteColor(this.biome.palette.floorA);
    const b = this.paletteColor(this.biome.palette.floorB);
    tiles.forEach((idx, i) => {
      const x = idx % map.width;
      const y = (idx / map.width) | 0;
      this.floorIndex[idx] = i;
      this.dummy.position.set(x + 0.5, -0.15 - hash2(x, y, 3) * 0.04, y + 0.5);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      const n = hash2(x >> 1, y >> 1, 1) * 0.6 + hash2(x, y, 2) * 0.4;
      this.tmpColor.copy(a).lerp(b, n).multiplyScalar(1 - this.wallNeighborCount(x, y) * this.look.terrain.wallOcclusion);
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
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (map.get(x, y) !== Tile.Wall) continue;
        let near = false;
        let ring = false;
        for (let dy = -3; dy <= 3 && !near; dy++) {
          for (let dx = -3; dx <= 3; dx++) {
            if (!isWalkable(map.get(x + dx, y + dy)) && map.get(x + dx, y + dy) !== Tile.SecretWall) continue;
            if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) { near = true; break; }
            ring = true;
          }
        }
        if (near) {
          const cameraSide = isWalkable(map.get(x - 1, y)) || isWalkable(map.get(x, y - 1)) || isWalkable(map.get(x - 1, y - 1));
          (cameraSide ? low : high).push([x, y]);
        } else if (ring && hash2(x, y, 9) < 0.5) trees.push([x, y]);
      }
    }
    const top = this.paletteColor(this.biome.palette.wallTop);
    const side = this.paletteColor(this.biome.palette.wall);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const mk = (cells: Array<[number, number]>, h: number) => {
      const mesh = new THREE.InstancedMesh(colorBoxGeometry(1, h, 1, top, side), mat, Math.max(1, cells.length));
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
    this.buildTrees(trees);
  }

  /**
   * The misty forest floor below the rooms (art bible §4): one subdivided plane at `terrain.groundY`
   * with seeded brightness noise in its vertex colors. Height fog blends it into the mist.
   */
  private buildTerrain(): void {
    const t = this.look.terrain;
    const margin = 24;
    const w = this.map.width + margin * 2;
    const h = this.map.height + margin * 2;
    const seg = 2; // one vertex every 2 tiles: enough for soft patches
    const geo = new THREE.PlaneGeometry(w, h, Math.ceil(w / seg), Math.ceil(h / seg));
    geo.rotateX(-Math.PI / 2);
    geo.translate(this.map.width / 2, t.groundY, this.map.height / 2);
    const pos = geo.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const base = new THREE.Color(t.ground);
    for (let i = 0; i < pos.count; i++) {
      const x = Math.floor(pos.getX(i));
      const z = Math.floor(pos.getZ(i));
      const n = hash2(x >> 2, z >> 2, 90) * 0.65 + hash2(x, z, 91) * 0.35;
      this.tmpColor.copy(base).multiplyScalar(1 + (n - 0.5) * 2 * t.groundVariation);
      colors.set([this.tmpColor.r, this.tmpColor.g, this.tmpColor.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  /** Cliff skirts from the ground plane up to the floor under every edge wall: rooms read as plateaus. */
  private buildCliffs(cells: Array<[number, number]>): void {
    const t = this.look.terrain;
    const depth = -t.groundY;
    const side = this.paletteColor(this.biome.palette.wall);
    const geo = colorBoxGeometry(1, depth, 1, side, side, t.cliffShade);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), Math.max(1, cells.length));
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

  private buildTrees(cells: Array<[number, number]>): void {
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.2, 1.2, 6);
    trunkGeo.translate(0, 0.6, 0);
    const canopyGeo = new THREE.ConeGeometry(0.85, 1.9, 7);
    canopyGeo.translate(0, 2.0, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: this.look.materials.trunk, roughness: 1 }), Math.max(1, cells.length));
    const canopies = new THREE.InstancedMesh(canopyGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), Math.max(1, cells.length));
    trunks.count = canopies.count = cells.length;
    const terrain = this.look.terrain;
    cells.forEach(([x, y], i) => {
      const s = (0.7 + hash2(x, y, 6) * 0.6) * terrain.treeScale;
      // Trees grow from the forest floor below the plateau, so their trunks sink into the mist.
      this.dummy.position.set(x + 0.2 + hash2(x, y, 7) * 0.6, terrain.groundY, y + 0.2 + hash2(x, y, 8) * 0.6);
      this.dummy.rotation.set(0, hash2(x, y, 10) * Math.PI * 2, 0);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      trunks.setMatrixAt(i, this.dummy.matrix);
      canopies.setMatrixAt(i, this.dummy.matrix);
      // Canopy albedo comes straight from the biome tokens (the material base color is white).
      const c = this.look.materials.canopy;
      canopies.setColorAt(i, this.tmpColor.setHSL(c.hue[0] + hash2(x, y, 11) * (c.hue[1] - c.hue[0]), c.sat, c.light[0] + hash2(x, y, 12) * (c.light[1] - c.light[0])));
    });
    this.group.add(trunks, canopies);
  }

  private buildObstacles(): void {
    const { map } = this;
    const rocks: Array<[number, number]> = [];
    const stumps: Array<[number, number]> = [];
    for (let i = 0; i < map.tiles.length; i++) {
      if (map.tiles[i] !== Tile.Obstacle) continue;
      const x = i % map.width;
      const y = (i / map.width) | 0;
      (hash2(x, y, 13) < 0.6 ? rocks : stumps).push([x, y]);
    }
    const rockGeo = new THREE.DodecahedronGeometry(0.62, 0);
    rockGeo.scale(1, 0.85, 1);
    rockGeo.translate(0, 0.42, 0);
    const stumpGeo = new THREE.CylinderGeometry(0.42, 0.52, 0.9, 8);
    stumpGeo.translate(0, 0.45, 0);
    const place = (cells: Array<[number, number]>, geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, cells.length));
      mesh.count = cells.length;
      mesh.castShadow = true;
      cells.forEach(([x, y], i) => {
        this.dummy.position.set(x + 0.5, 0, y + 0.5);
        this.dummy.rotation.set(0, hash2(x, y, 14) * Math.PI * 2, 0);
        this.dummy.scale.setScalar(0.85 + hash2(x, y, 15) * 0.3);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      });
      this.group.add(mesh);
    };
    place(rocks, rockGeo, new THREE.MeshStandardMaterial({ color: this.look.materials.rock, roughness: 0.95, flatShading: true }));
    place(stumps, stumpGeo, new THREE.MeshStandardMaterial({ color: this.look.materials.stump, roughness: 1, flatShading: true }));
  }

  private buildDecor(): void {
    const { map } = this;
    const grass: Array<[number, number]> = [];
    const shrooms: Array<[number, number]> = [];
    for (let i = 0; i < map.tiles.length; i++) {
      if (map.tiles[i] !== Tile.Floor) continue;
      const x = i % map.width;
      const y = (i / map.width) | 0;
      const r = hash2(x, y, 16);
      const walls = this.wallNeighborCount(x, y);
      if (walls > 0 && r < 0.12) shrooms.push([x, y]);
      else if (r < 0.16) grass.push([x, y]);
    }
    const grassGeo = new THREE.ConeGeometry(0.07, 0.34, 4);
    grassGeo.translate(0, 0.17, 0);
    const grassMesh = new THREE.InstancedMesh(grassGeo, new THREE.MeshStandardMaterial({ color: this.look.materials.grass, roughness: 1 }), Math.max(1, grass.length * 3));
    let n = 0;
    for (const [x, y] of grass) {
      for (let k = 0; k < 3; k++) {
        this.dummy.position.set(x + 0.2 + hash2(x, y, 20 + k) * 0.6, 0, y + 0.2 + hash2(x, y, 30 + k) * 0.6);
        this.dummy.rotation.set((hash2(x, y, 40 + k) - 0.5) * 0.5, 0, (hash2(x, y, 50 + k) - 0.5) * 0.5);
        this.dummy.scale.setScalar(0.7 + hash2(x, y, 60 + k) * 0.8);
        this.dummy.updateMatrix();
        grassMesh.setMatrixAt(n++, this.dummy.matrix);
      }
    }
    grassMesh.count = n;
    const capGeo = new THREE.SphereGeometry(0.11, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    capGeo.translate(0, 0.14, 0);
    const shroomMesh = new THREE.InstancedMesh(capGeo, this.mushroomMat, Math.max(1, shrooms.length));
    shroomMesh.count = shrooms.length;
    shrooms.forEach(([x, y], i) => {
      this.dummy.position.set(x + 0.25 + hash2(x, y, 70) * 0.5, 0, y + 0.25 + hash2(x, y, 71) * 0.5);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(0.8 + hash2(x, y, 72) * 0.9);
      this.dummy.updateMatrix();
      shroomMesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.group.add(grassMesh, shroomMesh);
  }

  /** Rebuilds doors, secret walls and hazards from the current tile state. */
  refreshDynamic(): void {
    const { map } = this;
    const doors: number[] = [];
    const secrets: number[] = [];
    const hazards: number[] = [];
    for (let i = 0; i < map.tiles.length; i++) {
      const t = map.tiles[i];
      if (t === Tile.DoorClosed) doors.push(i);
      else if (t === Tile.SecretWall) secrets.push(i);
      else if (t === Tile.Hazard) hazards.push(i);
    }
    this.doorMesh = this.replace(this.doorMesh, doors, new THREE.BoxGeometry(1, 1.7, 1), this.doorMat, 0.85);
    const top = this.paletteColor(this.biome.palette.wallTop).multiplyScalar(1.15);
    const side = this.paletteColor(this.biome.palette.wall).multiplyScalar(1.2);
    this.secretMesh = this.replace(this.secretMesh, secrets, colorBoxGeometry(1, WALL_HIGH, 1, top, side, 0.7), this.secretMat, WALL_HIGH / 2);
    // Hazard floor tint + thorn spikes.
    const hazardTint = new THREE.Color(this.look.materials.hazardTile);
    for (let i = 0; i < map.tiles.length; i++) {
      const fi = this.floorIndex[i];
      if (fi < 0) continue;
      if (map.tiles[i] === Tile.Hazard) this.floorMesh.setColorAt(fi, hazardTint);
      else this.floorMesh.setColorAt(fi, this.tmpColor.fromArray(this.floorBase, i * 3));
    }
    if (this.floorMesh.instanceColor) this.floorMesh.instanceColor.needsUpdate = true;
    if (this.spikeMesh) { this.group.remove(this.spikeMesh); this.spikeMesh.dispose(); }
    const spikeGeo = new THREE.ConeGeometry(0.09, 0.55, 4);
    spikeGeo.translate(0, 0.27, 0);
    const spikeMat = new THREE.MeshStandardMaterial({ color: this.look.materials.hazardSpike, emissive: new THREE.Color(this.look.materials.hazardEdge), emissiveIntensity: 0.35, roughness: 0.7, flatShading: true });
    this.spikeMesh = new THREE.InstancedMesh(spikeGeo, spikeMat, Math.max(1, hazards.length * 3));
    let n = 0;
    for (const idx of hazards) {
      const x = idx % map.width;
      const y = (idx / map.width) | 0;
      for (let k = 0; k < 3; k++) {
        this.dummy.position.set(x + 0.2 + hash2(x, y, 80 + k) * 0.6, 0, y + 0.2 + hash2(x, y, 90 + k) * 0.6);
        this.dummy.rotation.set((hash2(x, y, 100 + k) - 0.5) * 0.8, 0, (hash2(x, y, 110 + k) - 0.5) * 0.8);
        this.dummy.scale.setScalar(0.7 + hash2(x, y, 120 + k) * 0.7);
        this.dummy.updateMatrix();
        this.spikeMesh.setMatrixAt(n++, this.dummy.matrix);
      }
    }
    this.spikeMesh.count = n;
    this.group.add(this.spikeMesh);
  }

  private replace(old: THREE.InstancedMesh | null, cells: number[], geo: THREE.BufferGeometry, mat: THREE.Material, y: number): THREE.InstancedMesh {
    if (old) { this.group.remove(old); old.geometry.dispose(); old.dispose(); }
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, cells.length));
    mesh.count = cells.length;
    cells.forEach((idx, i) => {
      this.dummy.position.set((idx % this.map.width) + 0.5, y, ((idx / this.map.width) | 0) + 0.5);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.group.add(mesh);
    return mesh;
  }

  /** Pulsing overlay on tiles about to become hazards (boss arena changes). */
  showWarning(tiles: number[]): void {
    this.clearWarning();
    const geo = new THREE.PlaneGeometry(0.94, 0.94);
    geo.rotateX(-Math.PI / 2);
    this.warnMesh = new THREE.InstancedMesh(geo, this.warnMat, Math.max(1, tiles.length));
    this.warnMesh.count = tiles.length;
    tiles.forEach((idx, i) => {
      this.dummy.position.set((idx % this.map.width) + 0.5, 0.02, ((idx / this.map.width) | 0) + 0.5);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.warnMesh!.setMatrixAt(i, this.dummy.matrix);
    });
    this.group.add(this.warnMesh);
  }

  clearWarning(): void {
    if (!this.warnMesh) return;
    this.group.remove(this.warnMesh);
    this.warnMesh.geometry.dispose();
    this.warnMesh.dispose();
    this.warnMesh = null;
  }

  update(dt: number): void {
    this.time += dt;
    const m = this.look.materials;
    const rf = this.reduceFlashing;
    this.doorMat.emissiveIntensity = m.doorGlowIntensity * (1 + pulse(this.time, 'doorRune', rf));
    this.warnMat.opacity = WARN_OPACITY * (1 + pulse(this.time, 'arenaWarning', rf));
    this.mushroomMat.emissiveIntensity = m.decorGlowIntensity * (1 + pulse(this.time, 'decorGlow', rf));
  }

  dispose(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
  }
}
