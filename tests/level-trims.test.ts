import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { ISO } from '../src/render/isoCamera';
import { LevelView } from '../src/render/level';
import { generateFloor } from '../src/world/dungeon';

/**
 * W3a geometry trims: faces the fixed isometric camera can never see are not built (docs/world/MOBILE_WORLD_OPTIMIZATION.md
 * §4). The camera never turns (yaw and pitch are constants; the shake only rolls about the view axis), so a face of an
 * unrotated piece whose normal points away from the camera is always back-facing, and a downward face of a piece on the
 * ground is never seen from above. Removing them changes no pixel.
 */
const yaw = THREE.MathUtils.degToRad(ISO.yawDeg);
const pitch = THREE.MathUtils.degToRad(ISO.pitchDeg);
const toCamera = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

/** Face normals (from the triangle winding) of every triangle of a geometry. */
function faceNormals(g: THREE.BufferGeometry): THREE.Vector3[] {
  const pos = g.getAttribute('position');
  const idx = g.index;
  const n = idx ? idx.count : pos.count;
  const out: THREE.Vector3[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    const at = (k: number) => (idx ? idx.getX(i + k) : i + k);
    a.fromBufferAttribute(pos, at(0));
    b.fromBufferAttribute(pos, at(1));
    c.fromBufferAttribute(pos, at(2));
    out.push(new THREE.Vector3().subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize());
  }
  return out;
}

function named(view: LevelView, name: string): THREE.Mesh {
  const m = view.group.getObjectByName(name) as THREE.Mesh | undefined;
  expect(m, `mesh ${name}`).toBeDefined();
  return m!;
}

describe('Level geometry trims (W3a): no face the iso camera can never see', () => {
  const forest = BIOMES.find((b) => b.id === 'biome.forgotten_forest')!;
  const floor = generateFloor(8919, forest);
  const view = new LevelView(floor, forest);

  it('floor slabs and cliff skirts keep only their camera-facing faces (top, +x, +z): 6 triangles, not 12', () => {
    for (const name of ['level.floor', 'level.cliffs']) {
      const normals = faceNormals(named(view, name).geometry);
      expect(normals.length, name).toBe(6);
      for (const n of normals) expect(n.dot(toCamera), `${name} face ${n.toArray()}`).toBeGreaterThan(0.3);
    }
  });

  it('tree trunks are open tubes (both caps are hidden: in the ground and inside the canopy)', () => {
    const normals = faceNormals(named(view, 'level.trunks').geometry);
    expect(normals.length).toBe(12);
    for (const n of normals) expect(Math.abs(n.y)).toBeLessThan(0.9);
  });

  it('canopy and grass cones have no underside (never seen from above)', () => {
    for (const name of ['level.canopies', 'level.scatter']) {
      const normals = faceNormals(named(view, name).geometry);
      for (const n of normals) expect(n.y, name).toBeGreaterThan(-0.9);
    }
    expect(faceNormals(named(view, 'level.canopies').geometry).length).toBe(7);
    expect(faceNormals(named(view, 'level.scatter').geometry).length).toBe(4);
  });

  it('the camera really never sees those faces: its yaw and pitch are fixed and it looks down', () => {
    expect(ISO.yawDeg).toBe(45);
    expect(ISO.pitchDeg).toBeGreaterThan(30);
    expect(toCamera.y).toBeGreaterThan(0.5);
  });
});
