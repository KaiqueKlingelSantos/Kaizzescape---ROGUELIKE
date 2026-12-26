import * as THREE from 'three';

/**
 * Chunk culling for the floor's static geometry (World Evolution W3a, docs/world/MOBILE_WORLD_OPTIMIZATION.md §4).
 *
 * The level draws each kind of static prop (floor slabs, walls, trees, pebbles, the misty ground plane...) as ONE
 * mesh spanning the whole floor, so three.js frustum culling never removes any of it: about 160k–210k triangles were
 * drawn every frame while the camera shows a fifth of the floor (QA_WORLD_REPORT W-P1-3). Splitting each kind into one
 * mesh per region would let three.js cull, but adds a draw call per visible region and kind.
 *
 * This culler keeps one mesh (one draw call) per kind. At registration it sorts the mesh's units (instances, or
 * triangles of an indexed mesh) by ground chunk and keeps the sorted data aside; each frame it tests every chunk's
 * bounds against the camera frustum and, only when the set of visible chunks changed, packs the visible chunks to the
 * front of the GPU buffers and draws that many units. Chunk bounds are widened on the ground by `margin` so a wall
 * just outside the view still casts its shadow into it (the shadow pass draws the same packed set).
 *
 * Allocation-free per frame. A mesh registered here must not be written to directly afterwards: instance colors go
 * through `setInstanceColor` (with the index `addInstanced` returned).
 */
export interface ChunkCullerOptions {
  /** Chunk edge on the ground plane, in tiles (world units). */
  chunkSize: number;
  /** Ground-plane widening of every chunk's bounds (the longest shadow a static piece throws), in tiles. */
  margin: number;
  /** Steps behind a secret wall of a point on the ground (0: seen from the start). Such units wait for `openTo`. */
  sealed?: (x: number, z: number) => number;
}

export interface CullStats {
  meshes: number;
  chunks: number;
  visibleChunks: number;
  triangles: number;
  drawnTriangles: number;
}

/** One per-unit buffer of a registered mesh (instance matrices, colors, per-instance attributes, or the index). */
interface Slot {
  attr: THREE.BufferAttribute;
  /** Every unit's data, sorted by chunk. */
  source: THREE.TypedArray;
  /** Values per unit. */
  size: number;
  /** The upload range handed to three.js on each pack (reused: `addUpdateRange` would allocate one per call). */
  range: { start: number; count: number };
}

interface Entry {
  mesh: THREE.Mesh;
  instanced: boolean;
  slots: Slot[];
  /** Chunk k holds the sorted units [starts[k], starts[k + 1]). */
  starts: Int32Array;
  /** Per chunk, the widened bounds of everything it holds. */
  boxes: THREE.Box3[];
  visible: Uint8Array;
  /** Per chunk: drawn only once the secret wave reached this step (0: always). */
  sealed: Int16Array;
  total: number;
  drawn: number;
  dirty: boolean;
  trianglesPerUnit: number;
}

/** Keeps the units of one step behind the secret wall in chunks of their own. */
const SEAL_KEY = 1e9;

function triangleCount(g: THREE.BufferGeometry): number {
  return (g.index ? g.index.count : g.getAttribute('position').count) / 3;
}

export class ChunkCuller {
  private entries: Entry[] = [];
  private readonly byMesh = new Map<THREE.Mesh, Entry>();
  private readonly sharedInstanceGeometries = new Set<THREE.BufferGeometry>();
  private readonly frustum = new THREE.Frustum();
  private readonly viewProj = new THREE.Matrix4();
  private readonly lastViewProj = new Float32Array(16).fill(Number.NaN);

  /** How far the wave behind the secret wall has come. */
  private opened = 0;

  constructor(private readonly options: ChunkCullerOptions) {}

  /** Lets everything up to `step` behind the secret wall be drawn. */
  openTo(step: number): void {
    if (step <= this.opened) return;
    this.opened = step;
    this.lastViewProj.fill(Number.NaN);
  }

  /**
   * Takes over an instanced mesh: its instances are reordered by chunk (all still drawn until the first `update`).
   * Returns, for each original instance index, its index for `setInstanceColor`.
   */
  addInstanced(mesh: THREE.InstancedMesh): Int32Array {
    const total = mesh.count;
    const rank = new Int32Array(total);
    if (total === 0 || this.byMesh.has(mesh)) return rank.fill(-1);
    const geo = mesh.geometry;
    const attrs: THREE.BufferAttribute[] = [mesh.instanceMatrix];
    if (mesh.instanceColor) attrs.push(mesh.instanceColor);
    const perInstance = Object.values(geo.attributes).filter((a) => (a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) as THREE.BufferAttribute[];
    if (perInstance.length > 0) {
      // Per-instance data stored on the geometry would be reordered under every mesh that shares it.
      if (this.sharedInstanceGeometries.has(geo)) throw new Error('ChunkCuller: a geometry with per-instance attributes is shared by two meshes');
      this.sharedInstanceGeometries.add(geo);
      attrs.push(...perInstance);
    }
    const m = mesh.instanceMatrix.array;
    const xs = new Float64Array(total);
    const zs = new Float64Array(total);
    for (let i = 0; i < total; i++) { xs[i] = m[i * 16 + 12]; zs[i] = m[i * 16 + 14]; }
    geo.computeBoundingBox();
    const local = geo.boundingBox!;
    const box = new THREE.Box3();
    const mat = new THREE.Matrix4();
    const entry = this.build(mesh, true, attrs, xs, zs, rank, (i, out) => {
      mat.fromArray(m, i * 16);
      out.union(box.copy(local).applyMatrix4(mat));
    });
    entry.trianglesPerUnit = triangleCount(geo);
    mesh.frustumCulled = false;
    return rank;
  }

  /** Takes over an indexed mesh (one unit per triangle), drawn through its draw range. */
  addIndexed(mesh: THREE.Mesh): void {
    const geo = mesh.geometry;
    const index = geo.index;
    if (!index || this.byMesh.has(mesh)) return;
    const total = index.count / 3;
    const pos = geo.getAttribute('position');
    const xs = new Float64Array(total);
    const zs = new Float64Array(total);
    for (let t = 0; t < total; t++) {
      let x = 0;
      let z = 0;
      for (let k = 0; k < 3; k++) { const v = index.getX(t * 3 + k); x += pos.getX(v); z += pos.getZ(v); }
      xs[t] = x / 3;
      zs[t] = z / 3;
    }
    const p = new THREE.Vector3();
    const entry = this.build(mesh, false, [index], xs, zs, new Int32Array(total), (t, out) => {
      for (let k = 0; k < 3; k++) out.expandByPoint(p.fromBufferAttribute(pos, index.getX(t * 3 + k)));
    });
    entry.trianglesPerUnit = 1;
    geo.setDrawRange(0, total * 3);
    mesh.frustumCulled = false;
  }

  /** Writes one instance's color (by the index `addInstanced` returned); it reaches the GPU on the next update or flush. */
  setInstanceColor(mesh: THREE.InstancedMesh, index: number, color: THREE.Color): void {
    const e = this.byMesh.get(mesh);
    const slot = e?.slots.find((s) => s.attr === mesh.instanceColor);
    if (!e || !slot || index < 0) return;
    slot.source[index * 3] = color.r;
    slot.source[index * 3 + 1] = color.g;
    slot.source[index * 3 + 2] = color.b;
    e.dirty = true;
  }

  /** Packs the meshes whose data changed since the last pack (after a batch of `setInstanceColor`). */
  flush(): void {
    for (let i = 0; i < this.entries.length; i++) if (this.entries[i].dirty) this.pack(this.entries[i]);
  }

  /** Per frame, before rendering: draws only the chunks the camera can see. Allocation-free. */
  update(camera: THREE.Camera): void {
    camera.updateMatrixWorld();
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const vp = this.viewProj.elements;
    let moved = false;
    for (let i = 0; i < 16; i++) if (vp[i] !== this.lastViewProj[i]) { moved = true; this.lastViewProj[i] = vp[i]; }
    if (moved) this.frustum.setFromProjectionMatrix(this.viewProj);
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      let changed = e.dirty;
      if (moved) {
        for (let k = 0; k < e.boxes.length; k++) {
          const v = e.sealed[k] <= this.opened && this.frustum.intersectsBox(e.boxes[k]) ? 1 : 0;
          if (v !== e.visible[k]) { e.visible[k] = v; changed = true; }
        }
      }
      if (changed) this.pack(e);
    }
  }

  stats(): CullStats {
    const s: CullStats = { meshes: this.entries.length, chunks: 0, visibleChunks: 0, triangles: 0, drawnTriangles: 0 };
    for (const e of this.entries) {
      s.chunks += e.boxes.length;
      for (let k = 0; k < e.visible.length; k++) s.visibleChunks += e.visible[k];
      s.triangles += e.total * e.trianglesPerUnit;
      s.drawnTriangles += e.drawn * e.trianglesPerUnit;
    }
    return s;
  }

  /** Forgets every mesh (their GPU resources belong to the caller). */
  dispose(): void {
    this.entries = [];
    this.byMesh.clear();
    this.sharedInstanceGeometries.clear();
  }

  /**
   * Sorts a mesh's units by chunk, keeps the sorted data as the source of every pack, and writes it back in full
   * (everything drawn until the first update). `grow` widens a chunk's bounds by one unit.
   */
  private build(
    mesh: THREE.Mesh, instanced: boolean, attrs: THREE.BufferAttribute[], xs: Float64Array, zs: Float64Array,
    rank: Int32Array, grow: (unit: number, out: THREE.Box3) => void,
  ): Entry {
    const total = xs.length;
    const size = this.options.chunkSize;
    const keys = new Float64Array(total);
    const { sealed } = this.options;
    for (let i = 0; i < total; i++) keys[i] = Math.floor(zs[i] / size) * 1e6 + Math.floor(xs[i] / size) + (sealed && instanced ? sealed(xs[i], zs[i]) * SEAL_KEY : 0);
    const distinct = Array.from(new Set(keys)).sort((a, b) => a - b);
    const chunkOf = new Map<number, number>();
    distinct.forEach((k, j) => chunkOf.set(k, j));
    const starts = new Int32Array(distinct.length + 1);
    for (let i = 0; i < total; i++) starts[chunkOf.get(keys[i])! + 1]++;
    for (let k = 0; k < distinct.length; k++) starts[k + 1] += starts[k];
    const fill = starts.slice(0, distinct.length);
    const order = new Int32Array(total);
    for (let i = 0; i < total; i++) {
      const r = fill[chunkOf.get(keys[i])!]++;
      order[r] = i;
      rank[i] = r;
    }
    // Bounds first: `grow` reads the units in their original order, which the copy below replaces.
    const margin = this.options.margin;
    const boxes = distinct.map((_, k) => {
      const b = new THREE.Box3();
      for (let r = starts[k]; r < starts[k + 1]; r++) grow(order[r], b);
      b.min.x -= margin;
      b.min.z -= margin;
      b.max.x += margin;
      b.max.z += margin;
      return b;
    });
    const slots: Slot[] = attrs.map((attr) => {
      const per = instanced ? attr.itemSize : 3;
      const src = attr.array as THREE.TypedArray;
      const source = new (src.constructor as new (n: number) => THREE.TypedArray)(total * per);
      for (let r = 0; r < total; r++) {
        const from = order[r] * per;
        for (let c = 0; c < per; c++) source[r * per + c] = src[from + c];
      }
      for (let j = 0; j < total * per; j++) src[j] = source[j];
      attr.setUsage(THREE.DynamicDrawUsage);
      attr.needsUpdate = true;
      return { attr, source, size: per, range: { start: 0, count: 0 } };
    });
    const steps = Int16Array.from(distinct, (_, k) => (sealed && instanced ? sealed(xs[order[starts[k]]], zs[order[starts[k]]]) : 0));
    const entry: Entry = {
      mesh, instanced, slots, starts, boxes, visible: Uint8Array.from(steps, (n) => (n > this.opened ? 0 : 1)), sealed: steps,
      total, drawn: total, dirty: steps.some((n) => n > this.opened), trianglesPerUnit: 0,
    };
    this.entries.push(entry);
    this.byMesh.set(mesh, entry);
    return entry;
  }

  /** Copies the visible chunks' units to the front of the GPU buffers and draws that many. */
  private pack(e: Entry): void {
    let n = 0;
    for (let k = 0; k < e.visible.length; k++) {
      if (!e.visible[k]) continue;
      const a = e.starts[k];
      const b = e.starts[k + 1];
      for (let s = 0; s < e.slots.length; s++) {
        const slot = e.slots[s];
        const dst = slot.attr.array as THREE.TypedArray;
        const src = slot.source;
        const per = slot.size;
        const end = b * per;
        let o = n * per;
        for (let j = a * per; j < end; j++) dst[o++] = src[j];
      }
      n += b - a;
    }
    e.drawn = n;
    e.dirty = false;
    for (let s = 0; s < e.slots.length; s++) {
      const slot = e.slots[s];
      const attr = slot.attr;
      attr.clearUpdateRanges();
      if (n === 0) continue;
      // three.js uploads the listed ranges and then empties the list, so one range object per slot can be reused.
      slot.range.count = n * slot.size;
      attr.updateRanges.push(slot.range);
      attr.needsUpdate = true;
    }
    if (e.instanced) {
      const im = e.mesh as THREE.InstancedMesh;
      im.count = n;
      im.boundingSphere = null;
      im.boundingBox = null;
    } else {
      e.mesh.geometry.setDrawRange(0, n * 3);
    }
  }
}
