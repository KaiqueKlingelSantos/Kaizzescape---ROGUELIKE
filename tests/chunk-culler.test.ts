import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { biomeLook } from '../src/data/artDirection';
import { ChunkCuller } from '../src/render/chunkCuller';
import { IsoCamera } from '../src/render/isoCamera';
import { LevelView } from '../src/render/level';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';

/** The game camera at 1920×1080, centred on (x, y) of the sim plane. */
function isoAt(x: number, y: number, zoom = 1): THREE.OrthographicCamera {
  const iso = new IsoCamera();
  iso.resize(1920, 1080);
  if (zoom !== 1) iso.setZoom(zoom);
  iso.snap(x, y);
  return iso.camera;
}

/** A camera that sees the whole test area (and far beyond). */
function allSeeing(): THREE.OrthographicCamera {
  const c = new THREE.OrthographicCamera(-2000, 2000, 2000, -2000, 0.1, 5000);
  c.position.set(50, 1000, 50);
  c.lookAt(50, 0, 50);
  c.updateMatrixWorld();
  return c;
}

/** Instances (translation + colour) currently drawn by an instanced mesh, as sortable keys. */
function drawnKeys(mesh: THREE.InstancedMesh): string[] {
  const m = mesh.instanceMatrix.array;
  const keys: string[] = [];
  for (let i = 0; i < mesh.count; i++) {
    const c = mesh.instanceColor ? Array.from(mesh.instanceColor.array.slice(i * 3, i * 3 + 3)).map((v) => v.toFixed(4)).join(',') : '';
    keys.push(`${m[i * 16 + 12].toFixed(3)},${m[i * 16 + 13].toFixed(3)},${m[i * 16 + 14].toFixed(3)}|${c}`);
  }
  return keys.sort();
}

/** 4,000 scattered instances over a 100×100 area, each with its own colour. */
function scatter(): THREE.InstancedMesh {
  const n = 4000;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 1.2, 0.4).translate(0, 0.6, 0), new THREE.MeshStandardMaterial(), n);
  const d = new THREE.Object3D();
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = ((i * 7919) % 1000) / 10;
    const z = ((i * 104729) % 997) / 9.97;
    d.position.set(x, (i % 5) * 0.1, z);
    d.rotation.set(0, i * 0.37, 0);
    d.scale.setScalar(0.6 + (i % 7) * 0.1);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
    mesh.setColorAt(i, c.setRGB((i % 11) / 11, (i % 13) / 13, (i % 17) / 17));
  }
  return mesh;
}

/** Every instance of `source` whose world box touches the camera frustum (the ground truth for culling). */
function trulyVisible(source: THREE.InstancedMesh, camera: THREE.Camera): string[] {
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  source.geometry.computeBoundingBox();
  const box = new THREE.Box3();
  const m = new THREE.Matrix4();
  const probe = new THREE.InstancedMesh(source.geometry, source.material, source.count);
  let n = 0;
  for (let i = 0; i < source.count; i++) {
    source.getMatrixAt(i, m);
    box.copy(source.geometry.boundingBox!).applyMatrix4(m);
    if (!frustum.intersectsBox(box)) continue;
    probe.setMatrixAt(n, m);
    if (source.instanceColor) probe.setColorAt(n, new THREE.Color().fromArray(source.instanceColor.array, i * 3));
    n++;
  }
  probe.count = n;
  return drawnKeys(probe);
}

function triangles(g: THREE.BufferGeometry): number {
  return (g.index ? g.index.count : g.getAttribute('position').count) / 3;
}

describe('ChunkCuller (W3a): only the chunks near the camera are drawn, with no draw call added', () => {
  it('keeps every instance, matrix and colour when the camera sees everything', () => {
    const mesh = scatter();
    const original = drawnKeys(mesh);
    const culler = new ChunkCuller({ chunkSize: 8, margin: 2 });
    culler.addInstanced(mesh);
    culler.update(allSeeing());
    expect(mesh.count).toBe(4000);
    expect(drawnKeys(mesh)).toEqual(original);
  });

  it('draws every instance the iso camera can see (no false negatives) and far fewer than all', () => {
    const source = scatter();
    const mesh = scatter();
    const culler = new ChunkCuller({ chunkSize: 8, margin: 2 });
    culler.addInstanced(mesh);
    for (const [x, y] of [[50, 50], [10, 90], [95, 5], [0, 0]]) {
      const cam = isoAt(x, y);
      culler.update(cam);
      const drawn = new Set(drawnKeys(mesh));
      const truth = trulyVisible(source, cam);
      expect(truth.length).toBeGreaterThan(0);
      for (const k of truth) expect(drawn.has(k), `instance ${k} visible from (${x}, ${y})`).toBe(true);
      expect(mesh.count, `drawn from (${x}, ${y})`).toBeLessThan(source.count * 0.5);
    }
    // Back to an all-seeing view: everything returns.
    culler.update(allSeeing());
    expect(drawnKeys(mesh)).toEqual(drawnKeys(source));
  });

  it('does not repack when the visible chunks do not change', () => {
    const mesh = scatter();
    const culler = new ChunkCuller({ chunkSize: 8, margin: 2 });
    culler.addInstanced(mesh);
    culler.update(isoAt(50, 50));
    const v = mesh.instanceMatrix.version;
    culler.update(isoAt(50, 50));
    expect(mesh.instanceMatrix.version).toBe(v);
    culler.update(isoAt(20, 50));
    expect(mesh.instanceMatrix.version).toBeGreaterThan(v);
  });

  it('a colour written through the culler lands on the same instance, drawn or not', () => {
    const mesh = scatter();
    const culler = new ChunkCuller({ chunkSize: 8, margin: 2 });
    const rank = culler.addInstanced(mesh);
    const m = new THREE.Matrix4();
    // Instance 123 of the original order: find where it is drawn after a far-away view and a return.
    const target = new THREE.Vector3();
    scatter().getMatrixAt(123, m);
    target.setFromMatrixPosition(m);
    culler.update(isoAt(target.x > 50 ? 5 : 95, target.z > 50 ? 5 : 95));
    culler.setInstanceColor(mesh, rank[123], new THREE.Color(1, 0, 1));
    culler.update(isoAt(target.x, target.z));
    let found = -1;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      if (Math.abs(m.elements[12] - target.x) < 1e-4 && Math.abs(m.elements[14] - target.z) < 1e-4 && Math.abs(m.elements[13] - target.y) < 1e-4) found = i;
    }
    expect(found).toBeGreaterThanOrEqual(0);
    expect(Array.from(mesh.instanceColor!.array.slice(found * 3, found * 3 + 3))).toEqual([1, 0, 1]);
  });

  it('per-instance attributes of the geometry (decal atlas cells) move with their instances', () => {
    const mesh = scatter();
    const cells = new Float32Array(mesh.count * 2);
    for (let i = 0; i < mesh.count; i++) { cells[i * 2] = i; cells[i * 2 + 1] = -i; }
    mesh.geometry.setAttribute('aKzsAtlas', new THREE.InstancedBufferAttribute(cells, 2));
    const culler = new ChunkCuller({ chunkSize: 8, margin: 2 });
    const rank = culler.addInstanced(mesh);
    culler.update(isoAt(30, 60));
    const src = scatter();
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const where = new Map<string, number>();
    for (let i = 0; i < src.count; i++) { src.getMatrixAt(i, m); p.setFromMatrixPosition(m); where.set(`${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`, i); }
    const atlas = mesh.geometry.getAttribute('aKzsAtlas') as THREE.InstancedBufferAttribute;
    expect(mesh.count).toBeGreaterThan(0);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      const orig = where.get(`${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`)!;
      expect(atlas.getX(i)).toBe(orig);
      expect(atlas.getY(i)).toBe(-orig);
    }
    expect(rank.length).toBe(4000);
  });

  it('an indexed mesh (the misty ground plane) draws only the triangles near the camera', () => {
    const geo = new THREE.PlaneGeometry(120, 120, 60, 60).rotateX(-Math.PI / 2).translate(50, -1.6, 50);
    const all = triangles(geo);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
    const culler = new ChunkCuller({ chunkSize: 8, margin: 2 });
    culler.addIndexed(mesh);
    culler.update(allSeeing());
    expect(geo.drawRange.count).toBe(all * 3);
    const cam = isoAt(50, 50);
    culler.update(cam);
    expect(geo.drawRange.count / 3).toBeLessThan(all * 0.5);
    // No triangle inside the view is dropped.
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const pos = geo.getAttribute('position');
    const drawn = new Set<string>();
    const idx = geo.index!;
    const tri = (a: number, b: number, c: number) => [a, b, c].sort((u, v) => u - v).join(',');
    for (let i = 0; i < geo.drawRange.count; i += 3) drawn.add(tri(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)));
    const ref = new THREE.PlaneGeometry(120, 120, 60, 60).rotateX(-Math.PI / 2).translate(50, -1.6, 50);
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    let inView = 0;
    for (let i = 0; i < ref.index!.count; i += 3) {
      box.makeEmpty();
      for (let k = 0; k < 3; k++) box.expandByPoint(v.fromBufferAttribute(pos, ref.index!.getX(i + k)));
      if (!frustum.intersectsBox(box)) continue;
      inView++;
      expect(drawn.has(tri(ref.index!.getX(i), ref.index!.getX(i + 1), ref.index!.getX(i + 2)))).toBe(true);
    }
    expect(inView).toBeGreaterThan(0);
  });
});

describe('LevelView with chunk culling (W3a)', () => {
  const forest = BIOMES.find((b) => b.id === 'biome.forgotten_forest')!;

  it('a hazard tile far from the camera is recoloured, and shows its tint when the camera reaches it', () => {
    const floor = generateFloor(8919, forest);
    const view = new LevelView(floor, forest);
    const start = floor.rooms[floor.startRoom];
    // The farthest room from the start: the camera starts at the start room, the tile is out of view.
    const far = floor.rooms.reduce((a, b) => (Math.hypot(b.cx - start.cx, b.cy - start.cy) > Math.hypot(a.cx - start.cx, a.cy - start.cy) ? b : a));
    const w = floor.map.width;
    const idx = far.cy * w + far.cx;
    expect(floor.map.tiles[idx]).toBe(Tile.Floor);
    view.cull(isoAt(start.cx + 0.5, start.cy + 0.5));
    floor.map.tiles[idx] = Tile.Hazard;
    view.refreshDynamic();
    view.cull(isoAt(far.cx + 0.5, far.cy + 0.5));
    const floorMesh = (view as unknown as { floorMesh: THREE.InstancedMesh }).floorMesh;
    const m = new THREE.Matrix4();
    let found = -1;
    for (let i = 0; i < floorMesh.count; i++) {
      floorMesh.getMatrixAt(i, m);
      if (Math.abs(m.elements[12] - (far.cx + 0.5)) < 1e-6 && Math.abs(m.elements[14] - (far.cy + 0.5)) < 1e-6) found = i;
    }
    expect(found).toBeGreaterThanOrEqual(0);
    const tint = new THREE.Color(biomeLook(forest.id).materials.hazardTile);
    const got = Array.from(floorMesh.instanceColor!.array.slice(found * 3, found * 3 + 3));
    expect(got[0]).toBeCloseTo(tint.r, 5);
    expect(got[1]).toBeCloseTo(tint.g, 5);
    expect(got[2]).toBeCloseTo(tint.b, 5);
    view.dispose();
  });

  it('a camera on a combat room draws under half of the static level triangles, with no draw call added', () => {
    const floor = generateFloor(8919, forest);
    const view = new LevelView(floor, forest);
    const meshesBefore = countMeshes(view.group);
    const room = floor.rooms.find((r) => r.type === 'combat')!;
    view.cull(isoAt(room.cx + 0.5, room.cy + 0.5));
    const s = view.cullStats();
    expect(s.drawnTriangles).toBeLessThan(s.triangles * 0.5);
    expect(countMeshes(view.group)).toBe(meshesBefore);
    view.dispose();
  });
});

function countMeshes(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; });
  return n;
}
