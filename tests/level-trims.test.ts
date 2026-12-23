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
  const build = (id: string) => { const b = BIOMES.find((x) => x.id === id)!; return new LevelView(generateFloor(8919, b), b); };
  const forest = build('biome.forgotten_forest');
  // A biome that still has box skirts: the Prison Heart keeps them; every biome before it is sculpted.
  const prison = build('biome.prison_heart');
  const voids = build('biome.void_dimension');
  const citadel = build('biome.crimson_citadel');
  const catacombs = build('biome.abyssal_catacombs');

  it('floor slabs and box cliff skirts keep only their camera-facing faces (top, +x, +z): 6 triangles, not 12', () => {
    for (const [view, name] of [[forest, 'level.floor'], [catacombs, 'level.floor'], [prison, 'level.cliffs']] as const) {
      const normals = faceNormals(named(view, name).geometry);
      expect(normals.length, name).toBe(6);
      for (const n of normals) expect(n.dot(toCamera), `${name} face ${n.toArray()}`).toBeGreaterThan(0.3);
    }
  });

  it('sculpted cliff skirts (visual overhaul) keep no face that points away from the camera or down', () => {
    for (const view of [forest, catacombs, citadel, voids]) {
      const normals = faceNormals(named(view, 'level.cliffs').geometry);
      expect(normals.length).toBeLessThanOrEqual(100);
      for (const n of normals) expect(n.dot(toCamera)).toBeGreaterThan(-0.01);
    }
  });

  it('the camera really never sees those faces: its yaw and pitch are fixed and it looks down', () => {
    expect(ISO.yawDeg).toBe(45);
    expect(ISO.pitchDeg).toBeGreaterThan(30);
    expect(toCamera.y).toBeGreaterThan(0.5);
  });
});
