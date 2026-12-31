import * as THREE from 'three';
import { ISO } from '../isoCamera';
import { block, Hand, join, paint, put, surface } from '../sculpt';
import { lit } from './ruinsKit';

/**
 * The Null Rift's shape (docs/visual-overhaul/BIOME_REDESIGN.md §9): a hole broken through the shattered floor. The
 * hazard is still its tiles; the drawn edge wanders at most `WANDER` meters from theirs, so what looks safe is safe.
 * Rebuilt whenever the arena changes, so everything here is flat geometry worked out from the tiles alone.
 */
export const WANDER = 0.3;

export interface RimPoint {
  x: number;
  y: number;
  /** Unit direction out of the hole. */
  nx: number;
  ny: number;
  /** The edge that starts here meets floor one can stand on. */
  open: boolean;
}

type Cells = ReadonlySet<number>;

/** What tells one hole from another. The hazard is torn and burns; the chasm the Unraveler cuts is cleaner, deep and pale. */
export interface RiftStyle {
  /** Light of the edge. */
  edge: number;
  edgeStrength: number;
  /** 0 to 1: how far the edge wanders from the tiles, as a share of `WANDER`. */
  jag: number;
  /** The floor's broken thickness, top to bottom. */
  section: readonly [number, number, number];
  /** Share of the edge's points with a crack, a chip, and of the tiles with a shard adrift. */
  cracks: number;
  chips: number;
  drift: number;
}

export const NULL_RIFT: Omit<RiftStyle, 'edge'> = { edgeStrength: 1, jag: 1, section: [0x837ea6, 0x4a3f78, 0x130c26], cracks: 0.26, chips: 0.38, drift: 0.75 };
export const CHASM: Omit<RiftStyle, 'edge'> = { edgeStrength: 0.55, jag: 0.55, section: [0x716c94, 0x2c2646, 0x04030a], cracks: 0.12, chips: 0.2, drift: 0.22 };
const hash = (x: number, y: number, salt: number): number => { const s = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453; return s - Math.floor(s); };

/** Outlines of the hazard tiles, the hole always on the left, broken into uneven shards about half a tile long. */
export function riftContour(cells: Cells, width: number, walkable: (x: number, y: number) => boolean, jag = 1): RimPoint[][] {
  interface Edge { x: number; y: number; dx: number; dy: number; open: boolean; used: boolean }
  const from = new Map<number, Edge[]>();
  const edges: Edge[] = [];
  const key = (x: number, y: number) => y * (width + 1) + x;
  const add = (x: number, y: number, dx: number, dy: number, tx: number, ty: number) => {
    if (cells.has(ty * width + tx)) return;
    const e: Edge = { x, y, dx, dy, open: walkable(tx, ty), used: false };
    edges.push(e);
    from.set(key(x, y), [...(from.get(key(x, y)) ?? []), e]);
  };
  for (const i of cells) {
    const x = i % width, y = Math.floor(i / width);
    add(x, y, 1, 0, x, y - 1);
    add(x + 1, y, 0, 1, x + 1, y);
    add(x + 1, y + 1, -1, 0, x, y + 1);
    add(x, y + 1, 0, -1, x - 1, y);
  }
  const loops: RimPoint[][] = [];
  for (const first of edges) {
    if (first.used) continue;
    const loop: Edge[] = [];
    for (let e: Edge | undefined = first; e && !e.used;) {
      const at: Edge = e;
      at.used = true;
      loop.push(at);
      const next: Edge[] = (from.get(key(at.x + at.dx, at.y + at.dy)) ?? []).filter((o) => !o.used);
      // Where two tiles touch by a corner, stay with the same tile.
      e = next.find((o) => o.dx === -at.dy && o.dy === at.dx) ?? next[0];
    }
    loops.push(loop.flatMap((e, i) => {
      const p = loop[(i + loop.length - 1) % loop.length];
      const nx = e.dy, ny = -e.dx, px = p.dy, py = -p.dx;
      const turn = p.dx * e.dy - p.dy * e.dx;
      const free = e.open && p.open;
      // Corners of the staircase go: the ones that stick out are cut back, the ones that bite in are filled.
      const h = hash(e.x, e.y, 1);
      const move = jag * (!free ? 0 : turn > 0 ? -(0.03 + 0.08 * h) : turn < 0 ? 0.12 + 0.12 * h : -0.05 + 0.2 * h);
      const l = turn === 0 ? 1 : Math.SQRT1_2;
      const cx = turn === 0 ? nx : (nx + px) * l, cy = turn === 0 ? ny : (ny + py) * l;
      const t = 0.34 + 0.32 * hash(e.x + e.dx, e.y + e.dy, 2), out = e.open ? jag * (-0.06 + 0.26 * hash(e.x * 2 + e.dx, e.y * 2 + e.dy, 3)) : 0;
      return [
        { x: e.x + cx * move, y: e.y + cy * move, nx: cx, ny: cy, open: e.open },
        { x: e.x + e.dx * t + nx * out, y: e.y + e.dy * t + ny * out, nx, ny, open: e.open },
      ];
    }));
  }
  return loops;
}

const area = (l: readonly RimPoint[]) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2;

/** Whether the point is over the hole: islands left standing inside one are not. */
export function inRift(loops: readonly RimPoint[][], x: number, y: number): boolean {
  let inside = false;
  for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    const a = l[i], b = l[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** `inRift` for many points of one hole: each looks only at the edges that cross its row of tiles. */
export function overRift(loops: readonly RimPoint[][]): (x: number, y: number) => boolean {
  const rows = new Map<number, Array<[RimPoint, RimPoint]>>();
  for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    for (let r = Math.floor(Math.min(l[i].y, l[j].y)); r <= Math.floor(Math.max(l[i].y, l[j].y)); r++) {
      if (!rows.has(r)) rows.set(r, []);
      rows.get(r)!.push([l[i], l[j]]);
    }
  }
  return (x, y) => {
    let inside = false;
    for (const [a, b] of rows.get(Math.floor(y)) ?? []) if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    return inside;
  };
}

/** The opening itself, for the hazard's material. */
export function riftHole(loops: readonly RimPoint[][]): THREE.BufferGeometry {
  const pos: number[] = [];
  const islands = loops.filter((l) => area(l) < 0);
  for (const l of loops) {
    if (area(l) <= 0) continue;
    const holes = islands.filter((o) => inRift([l], o[0].x, o[0].y));
    const at = [l, ...holes].map((o) => o.map((p) => new THREE.Vector2(p.x, p.y)));
    const all = at.flat();
    for (const f of THREE.ShapeUtils.triangulateShape(at[0], at.slice(1))) {
      const [a, b, c] = f.map((i) => all[i]);
      // Seen from above: x and z swap handedness.
      const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0 ? [a, c, b] : [a, b, c];
      for (const v of up) pos.push(v.x, 0.008, v.y);
    }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

/** How far a depth of one meter shifts on the floor's plane, toward the camera, along x and along z. */
const SINK = Math.SQRT1_2 / Math.tan(THREE.MathUtils.degToRad(ISO.pitchDeg));

/** `float`: 0 for what stands still, else the phase of its drift (render/level.ts moves it). */
function still(g: THREE.BufferGeometry, float = 0): THREE.BufferGeometry {
  g.setAttribute('aFloat', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(float), 1));
  return g;
}

type Corner = readonly [number, number, number, THREE.Color?];

/** Flat faces on the floor, wound to be seen from above whichever way they were listed. */
function flat(tris: readonly Corner[]): THREE.BufferGeometry {
  const pos: number[] = [], tint: number[] = [];
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
    const up = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]) > 0;
    for (const v of up ? [a, c, b] : [a, b, c]) {
      pos.push(v[0], v[1], v[2]);
      if (v[3]) tint.push(v[3].r, v[3].g, v[3].b);
    }
  }
  // All of it faces up: worked out here, not by `paint`, because a chasm opens in the middle of a fight.
  const up = new Float32Array(pos.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    .setAttribute('normal', new THREE.BufferAttribute(up, 3))
    .setAttribute('color', tint.length ? new THREE.Float32BufferAttribute(tint, 3) : new THREE.BufferAttribute(new Float32Array(pos.length).fill(1), 3));
}

let chips: THREE.BufferGeometry[] | null = null;
/** One of a few finished shards of the floor, to be sized and placed. */
function chip(roll: number, size: number, thick: number): THREE.BufferGeometry {
  if (!chips) {
    const stone = surface({ base: 0x8f8bb0, mottle: 0x5c577a, mottleSize: 5, edge: 0.5, seed: 12 });
    chips = Array.from({ length: 8 }, (_, i) => paint(block(0.26, 0.055, 0.2, { chamfer: 0.012, wear: 0.028, seed: 40 + i }), stone, 24));
  }
  return chips[Math.min(7, Math.floor(roll * 8))].clone().scale(size * 4.8, thick, size * 4.8);
}

/**
 * What the break left: the broken thickness of the floor going down into the dark (drawn on the floor's own plane where
 * the fixed camera would see it), a burning crack along every edge one can cross, smaller cracks running out from it,
 * chips tipping in and shards adrift over the hole.
 */
export function riftRim(loops: readonly RimPoint[][], cells: Cells, width: number, style: RiftStyle, fine: boolean): THREE.BufferGeometry | null {
  if (!loops.length) return null;
  const parts: THREE.BufferGeometry[] = [];
  const wall: Corner[] = [], edge: Corner[] = [], cracks: Corner[] = [];
  const few = fine ? 1 : 0.45;
  const rows = style.section.map((c) => new THREE.Color(c));
  const over = overRift(loops);
  const ember = new THREE.Color(style.edge);
  const hand = new Hand(31);
  for (const l of loops) {
    // How deep the floor's section shows below each point, cut where the near side of the hole would hide it.
    const deep = l.map((p, i) => {
      const want = 0.55 + 0.5 * hash(p.x * 3, p.y * 3, 5 + (i % 2));
      for (const k of [1, 0.75, 0.5, 0.25]) if (over(p.x + want * k * SINK + 0.02, p.y + want * k * SINK + 0.02)) return want * k;
      return 0;
    });
    l.forEach((p, i) => {
      const j = (i + 1) % l.length, q = l[j];
      const nx = q.y - p.y, ny = p.x - q.x;
      if (nx + ny < 0) {
        const down = (o: RimPoint, d: number, k: number) => [o.x + d * k * SINK, 0.012 + 0.001 * k, o.y + d * k * SINK] as const;
        const shade = 0.8 + 0.35 * hash(p.x, p.y, 7) + (nx < ny ? 0.12 : -0.08);
        for (const [k0, k1, r] of [[0, 0.32, 0], [0.32, 1, 1]] as const) {
          // The burning edge lights the first hand's width of the break.
          const [top, foot] = [r, r + 1].map((n) => { const c = rows[n].clone().multiplyScalar(shade); return n === 1 ? c.lerp(ember, 0.24 * style.edgeStrength) : c; });
          const a: Corner = [...down(p, deep[i], k0), top], b: Corner = [...down(q, deep[j], k0), top], c: Corner = [...down(p, deep[i], k1), foot], d: Corner = [...down(q, deep[j], k1), foot];
          wall.push(a, b, c, b, d, c);
        }
      }
      if (!p.open) return;
      const w = (o: RimPoint, n: number) => 0.02 + 0.075 * hash(o.x * 5, o.y * 5, n);
      const side = (o: RimPoint, k: number) => [o.x + o.nx * k, 0.02, o.y + o.ny * k] as const;
      edge.push(side(p, w(p, 9)), side(q, w(q, 9)), side(p, -0.02), side(q, w(q, 9)), side(q, -0.02), side(p, -0.02));
      const roll = hash(p.x * 7, p.y * 7, 11);
      if (roll < style.cracks) {
        // A crack runs out, bends once and dies.
        const long = 0.4 + 0.4 * hash(p.x, p.y, 12), bend = (hash(p.x, p.y, 13) > 0.5 ? 1 : -1) * (0.5 + 0.5 * hash(p.x, p.y, 16));
        const mx = p.x + p.nx * long * 0.5, my = p.y + p.ny * long * 0.5;
        const ex = mx + (p.nx - p.ny * bend) * long * 0.5, ey = my + (p.ny + p.nx * bend) * long * 0.5;
        const s = 0.06;
        cracks.push(
          [p.x - p.ny * s, 0.018, p.y + p.nx * s], [p.x + p.ny * s, 0.018, p.y - p.nx * s], [mx + p.ny * s * 0.42, 0.018, my - p.nx * s * 0.42],
          [p.x - p.ny * s, 0.018, p.y + p.nx * s], [mx + p.ny * s * 0.42, 0.018, my - p.nx * s * 0.42], [mx - p.ny * s * 0.42, 0.018, my + p.nx * s * 0.42],
          [mx - p.ny * s * 0.42, 0.018, my + p.nx * s * 0.42], [mx + p.ny * s * 0.42, 0.018, my - p.nx * s * 0.42], [ex, 0.018, ey],
        );
      } else if (roll > 1 - style.chips * few) {
        // A chip of the floor tipping in.
        const size = 0.12 + 0.26 * hash(p.x, p.y, 14) ** 2;
        const fallen = put(chip(hash(p.x, p.y, 17), size, 1), [p.x - p.nx * size * 0.25, 0.0, p.y - p.ny * size * 0.25], [0.2 * hand.off(1), hash(p.x, p.y, 15) * 6.28, 0.2 * hand.off(1)]);
        parts.push(still(fallen));
      }
    });
  }
  if (wall.length) parts.push(still(flat(wall)));
  if (edge.length) parts.push(still(lit(flat(edge), style.edge, style.edgeStrength)));
  if (cracks.length) parts.push(still(lit(flat(cracks), style.edge, 0.55 * style.edgeStrength)));
  for (const i of cells) {
    const x = (i % width) + 0.5, y = Math.floor(i / width) + 0.5;
    if (hash(x, y, 20) > style.drift * few) continue;
    const px = x + (hash(x, y, 21) - 0.5) * 0.7, py = y + (hash(x, y, 22) - 0.5) * 0.7, size = 0.12 + 0.3 * hash(x, y, 23) ** 2;
    if (!over(px, py)) continue;
    const g = put(chip(hash(x, y, 30), size, 0.9 + 0.7 * hash(x, y, 24)), [px, 0.07 + 0.12 * hash(x, y, 25), py], [(hash(x, y, 26) - 0.5) * 0.9, hash(x, y, 27) * 6.28, (hash(x, y, 28) - 0.5) * 0.9]);
    parts.push(still(g, 0.05 + 0.95 * hash(x, y, 29)));
  }
  return parts.length ? join(parts) : null;
}
