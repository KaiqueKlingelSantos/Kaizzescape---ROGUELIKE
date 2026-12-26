import * as THREE from 'three';
import { GROUND_RULES, type CalmLook } from '../data/ground';
import { Tile, type TileMap } from '../world/tilemap';
import { iron, stone as wall } from './kits/citadelKit';
import { glowing } from './kits/forestKit';
import { COOL, hoop, LAMP, marble } from './kits/ruinsKit';
import { ash as grit, prismOf, VIOLET } from './kits/voidKit';
import { block, Hand, join, limb, paint, put, surface, turned } from './sculpt';

/**
 * What covers a hazard tile while the hero's magic keeps it calm (docs/world-interaction/MAGICAL_INTERACTIONS.md §3):
 * one instanced draw per floor, nothing drawn while nothing is calm. A cover is told by its shape, not its color. Its
 * face lies above the lit border of the hazard (0.03) and below the ground signs of attacks (0.045), which it never hides.
 */
type Geo = THREE.BufferGeometry;
const FACE = 0.036;
/** What shows in the cracks: already over the hazard's lit border, or a calm tile would still be outlined as a danger. */
const BED = 0.033;
/** A library form as the sculpting kit wants it: positions only. */
const raw = (g: Geo): Geo => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; };
const slab = (w: number, h: number, d: number, cuts = 1): Geo => raw(new THREE.BoxGeometry(w, h, d, cuts, 1, cuts));

/** Irregular flat pieces that fill the tile, `gap` apart: cracks as shape. */
function shards(seed: number, gap: number, h: (k: number) => number, dress: (g: Geo, k: number) => Geo): Geo[] {
  const hand = new Hand(seed), a = hand.off(0.12), b = hand.off(0.12), m: [number, number] = [a, b], E = 0.5;
  const top: [number, number] = [hand.off(0.2), E], right: [number, number] = [E, hand.off(0.2)], low: [number, number] = [hand.off(0.2), -E], left: [number, number] = [-E, hand.off(0.2)];
  const faces: [number, number][][] = [
    [m, right, [E, E], top], [m, top, [-E, E], left], [m, left, [-E, -E], low], [m, low, [E, -E], right],
  ];
  return faces.map((f, k) => {
    // Pulled toward its own middle, which opens the cracks but leaves the tile's border nearly closed.
    const cx = f.reduce((s, p) => s + p[0], 0) / 4, cy = f.reduce((s, p) => s + p[1], 0) / 4;
    const inset = f.map(([x, y]) => [x + (cx - x) * gap, y + (cy - y) * gap] as const);
    const y = h(k);
    return dress(prismOf(inset, y).rotateX(-Math.PI / 2).translate(0, y, 0), k);
  });
}
const strip = (x: number, z: number, len: number, w: number, turn: number, color: number, strength: number): Geo =>
  paint(slab(len, 0.006, w).rotateY(turn).translate(x, FACE + 0.001, z), glowing(color, strength));
const bed = (how: Parameters<typeof paint>[1], y = FACE): Geo => paint(slab(1, y, 1, 4).translate(0, y / 2, 0), how);

const COVER: Readonly<Record<CalmLook, () => Geo>> = {
  // Burnt to stubs that still smolder at the tip.
  ash: () => {
    const char = surface({ base: 0x24201d, mottle: 0x57504a, mottleSize: 7, edge: 0.3, seed: 11 });
    const stub = (x: number, z: number, h: number, lean: number, seed: number): Geo[] => [
      paint(limb([[x, 0, z], [x + lean * 0.4, h * 0.6, z + lean * 0.2], [x + lean, h, z]], [0.05, 0.035, 0.02], { sides: 5, rings: 3 }), surface({ base: 0x15110f, mottle: 0x2c2521, mottleSize: 9, seed })),
      paint(raw(new THREE.OctahedronGeometry(0.024, 0)).translate(x + lean, h, z), glowing(0xff7a2a, 0.9)),
    ];
    return join([bed(char), ...stub(-0.26, 0.2, 0.15, 0.05, 1), ...stub(0.22, -0.24, 0.2, -0.07, 2), ...stub(0.06, 0.3, 0.1, 0.04, 3), ...stub(-0.12, -0.12, 0.12, -0.03, 4),
      strip(0.24, 0.12, 0.16, 0.014, 0.5, 0xff6a1e, 0.55), strip(0.31, 0.07, 0.1, 0.012, -0.7, 0xff6a1e, 0.5), strip(-0.3, -0.3, 0.14, 0.014, 1.1, 0xff6a1e, 0.45)]);
  },
  // A plate that cracked as it set, with frost standing along the cracks.
  ice: () => {
    const cold = (k: number) => surface({ base: [0x9ec7da, 0xb4d6e4, 0x8fbacf, 0xa8cfe0][k], mottle: 0x5f8ba1, mottleSize: 2.4, edge: 0.45, seed: 20 + k });
    const spur = (x: number, z: number, h: number, lean: number, turn: number): Geo => paint(put(turned([[0.045, 0], [0.035, h * 0.6], [0, h]], 5), [x, 0.02, z], [lean, turn, 0]), surface({ base: 0xd6eef8, mottle: 0x8fc2dc, mottleSize: 5, seed: 25 }));
    return join([bed(0x24414f, BED), ...shards(21, 0.07, () => FACE, (g, k) => paint(g, cold(k))),
      spur(0.05, 0.02, 0.17, 0.3, 0.4), spur(-0.05, 0.06, 0.12, 0.5, 2.6), spur(0.3, 0.1, 0.1, 0.4, 4.4)]);
  },
  // Dried to a crust: thick plates curling away from each other.
  clot: () => {
    const crust = (k: number) => surface({ base: [0x4b2f28, 0x5a3a30, 0x3f2722, 0x523229][k], mottle: 0x26110f, mottleSize: 5, edge: 0.7, seed: 30 + k });
    return join([bed(0x1a0d0b, BED), ...shards(31, 0.13, (k) => FACE + [0, 0.006, 0.003, 0.008][k], (g, k) => paint(g, crust(k))),
      wall(put(block(0.13, 0.05, 0.1, { chamfer: 0.02, wear: 0.02, seed: 35 }), [-0.24, 0.03, 0.26], [0.1, 0.6, 0.08]), 35, { tone: 0.5 }), iron(put(block(0.2, 0.02, 0.03, { chamfer: 0.005 }), [0.22, 0.05, -0.26], [0, 0.8, 0.1]), 36)]);
  },
  // The letter finished: one whole sign, inlaid and still.
  script: () => {
    const lay = (g: Geo) => paint(g.rotateX(-Math.PI / 2).translate(0, FACE, 0), glowing(LAMP, 0.7));
    const bar = (x: number, z: number, len: number, turn: number) => strip(x, z, len, 0.03, turn, LAMP, 0.7);
    return join([marble(slab(1, FACE, 1, 3).translate(0, FACE / 2, 0), 41, { tone: 0.72 }),
      lay(hoop(0.39, 0.03, 0.008, 26)), lay(hoop(0.17, 0.026, 0.008, 16)),
      bar(0, 0, 0.74, Math.PI / 2), bar(0.1, 0.2, 0.3, 0.5), bar(-0.12, -0.18, 0.26, 0.5), strip(0, 0, 0.09, 0.09, Math.PI / 4, COOL, 0.8)]);
  },
  // The floor drawn back together, still not quite touching.
  stones: () => join([
    paint(slab(0.98, BED, 0.98).translate(0, BED / 2, 0), glowing(VIOLET, 0.5)),
    ...shards(51, 0.09, (k) => FACE + [0.004, 0, 0.007, 0.002][k], (g, k) => grit(g, 51 + k, { tone: 0.92 + k * 0.05 })),
    grit(put(block(0.12, 0.05, 0.1, { chamfer: 0.02, wear: 0.02, seed: 55 }), [0.3, 0.03, 0.28], [0, 0.7, 0]), 55), grit(put(block(0.09, 0.04, 0.09, { chamfer: 0.015, wear: 0.015, seed: 56 }), [-0.32, 0.03, -0.1], [0, 0.2, 0]), 56),
  ]),
};

export const buildCover = (look: CalmLook): Geo => COVER[look]();

/** Seconds a cover takes to form, and to go once it no longer holds. */
const FORM = 0.26, GO = 0.18;
/** For this long before it hurts again, what the cover replaced pushes back up through it. */
const REGROW = 0.55;
const smooth = (k: number): number => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

export class CalmGround {
  readonly mesh: THREE.InstancedMesh;
  /** Tiles covered now, since when, and how long ago their time ran out (−1 while they hold). */
  private readonly tiles: number[] = [];
  private readonly born: number[] = [];
  private readonly gone: number[] = [];
  private readonly dummy = new THREE.Object3D();

  /** `under(tile, k)`: how much (0–1) of what the cover replaces stands there. */
  constructor(private readonly map: TileMap, private readonly look: CalmLook, material: THREE.Material, private readonly under: (tile: number, k: number) => void) {
    let most = 1;
    for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === Tile.Hazard) most++;
    this.mesh = new THREE.InstancedMesh(buildCover(look), material, most);
    this.mesh.name = 'level.calm';
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  get count(): number { return this.tiles.length; }

  /** Runs only while something is calm. `until` and `time` are the simulation's (sim/ground.ts). */
  update(calm: readonly number[], until: Float32Array, time: number, dt: number): void {
    if (!calm.length && !this.tiles.length) return;
    for (const t of calm) if (!this.tiles.includes(t) && this.tiles.length < this.mesh.instanceMatrix.count) { this.tiles.push(t); this.born.push(time); this.gone.push(-1); }
    const { width } = this.map, d = this.dummy;
    for (let i = this.tiles.length - 1; i >= 0; i--) {
      const tile = this.tiles[i], left = until[tile] - time;
      if (left > 0) this.gone[i] = -1; else this.gone[i] = Math.max(0, this.gone[i]) + dt;
      if (this.gone[i] >= GO) {
        this.under(tile, 1);
        this.tiles.splice(i, 1); this.born.splice(i, 1); this.gone.splice(i, 1);
      }
    }
    for (let i = 0; i < this.tiles.length; i++) {
      const tile = this.tiles[i], left = until[tile] - time, x = tile % width, y = (tile / width) | 0;
      const form = smooth((time - this.born[i]) / FORM), go = this.gone[i] < 0 ? 0 : this.gone[i] / GO;
      // Giving way: it shrinks from its neighbors, shivers and settles, so the hurt shows between the pieces first.
      const give = left > 0 ? smooth(1 - left / GROUND_RULES.warn) : 1;
      const shiver = give > 0 ? Math.sin(time * 31 + tile * 1.7) * 0.05 * give : 0;
      const wide = (0.35 + 0.65 * form) * (1 - 0.2 * give) * (1 - 0.6 * go);
      const rise = this.look === 'stones' ? (form - 1) * 0.45 : 0;
      d.position.set(x + 0.5, rise - 0.022 * give - 0.05 * go, y + 0.5);
      d.rotation.set(shiver * 0.5, (((x * 7 + y * 13) & 3) * Math.PI) / 2 + shiver, shiver * 0.4);
      d.scale.set(wide, Math.max(0.05, form), wide);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
      this.under(tile, Math.max(1 - form, left > 0 ? 0.7 * smooth(1 - left / REGROW) : 0.7 + 0.3 * go));
    }
    this.mesh.count = this.tiles.length;
    this.mesh.visible = this.tiles.length > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
