import type { Rng } from '../core/rng';
import { SHAPE_RULES, type ArenaShapeId, type QuietRoomType, type QuietShapeId, type RoomShapeId } from '../data/roomShapes';
import type { Room } from './dungeon';
import { Tile, type TileType } from './tilemap';

/**
 * Room shape masks (World Evolution W3b, docs/world/PROCEDURAL_GENERATION.md §4). A mask turns floor into walls
 * (notches, stepped walls, an apse), obstacles (pillars, ridges, tombs) or
 * the biome's hazard (flooded crypts) or chasm (the Void), never in a door's approach (`SHAPE_RULES.doorApproach`)
 * or within `centerClear` of the room center. Doors can sit on any side, so a shape with a direction (grove, ridge, hollow)
 * tries each orientation and side and keeps the placement where the safety rules erase least of its main feature;
 * `keptShare` reports how much survived. The stage that applies a plan, checks it and lays the room out again is
 * `shapeRooms` in dungeon.ts.
 */
export interface ShapeCell {
  x: number;
  y: number;
  tile: TileType;
  /** The obstacle stands alone as a column (grove trunk, nave column), rather than being part of a run. */
  pillar?: boolean;
}

export interface ShapePlan {
  cells: ShapeCell[];
  /** Share of the shape's main feature (not its corner notches) the safety rules left in place, 0..1. */
  keptShare: number;
  /** Cells of the main feature that were kept. */
  keptCore: number;
}

/** Inward normal of a door, by the wall it sits on. */
const INWARD: Readonly<Record<Room['doors'][number]['dir'], readonly [number, number]>> = { n: [0, 1], s: [0, -1], e: [-1, 0], w: [1, 0] };

/** True if (x, y) is in a door's approach: the strip straight in from the door, or near one of its tiles. */
function inApproach(door: Room['doors'][number], x: number, y: number): boolean {
  const A = SHAPE_RULES.doorApproach;
  const mid = door.tiles[1];
  const [nx, ny] = INWARD[door.dir];
  const depth = (x - mid.x) * nx + (y - mid.y) * ny;
  const lateral = Math.abs(nx !== 0 ? y - mid.y : x - mid.x);
  if (depth >= 1 && depth <= A.depth && lateral <= A.halfWidth) return true;
  return door.tiles.some((t) => Math.hypot(t.x - x, t.y - y) < A.radius);
}

/** True where a mask may change a tile: inside the room, off its center, outside every door's approach. */
function maskable(room: Room, x: number, y: number): boolean {
  if (x < room.x || y < room.y || x >= room.x + room.w || y >= room.y + room.h) return false;
  if (Math.hypot(x - room.cx, y - room.cy) < SHAPE_RULES.centerClear) return false;
  return !room.doors.some((d) => inApproach(d, x, y));
}

/** Collects mask cells once each, dropping any the safety rules forbid, and counts how much of the core survived. */
class MaskBuilder {
  readonly cells: ShapeCell[] = [];
  private readonly seen = new Set<number>();
  private readonly wantedCore = new Set<number>();
  keptCore = 0;
  constructor(private readonly room: Room) {}

  get keptShare(): number {
    return this.wantedCore.size ? this.keptCore / this.wantedCore.size : 0;
  }

  /** `core`: part of the shape's main feature (lines, ridge, stepped wall, glade notch), counted in `keptShare`. */
  add(x: number, y: number, tile: TileType, core = true, pillar = false): void {
    const key = (y << 16) | x;
    const firstWish = core && !this.wantedCore.has(key);
    if (firstWish) this.wantedCore.add(key);
    if (this.seen.has(key) || !maskable(this.room, x, y)) return;
    this.seen.add(key);
    this.cells.push(pillar ? { x, y, tile, pillar } : { x, y, tile });
    if (firstWish) this.keptCore++;
  }

  /** Walls inside a quarter disc of radius `r` around each room corner (radii per corner: TL, TR, BL, BR). */
  notches(radii: readonly number[], core: boolean): void {
    const { x, y, w, h } = this.room;
    const corners: Array<[number, number]> = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];
    corners.forEach(([vx, vy], i) => {
      const r = radii[i];
      for (let ty = Math.floor(vy - r); ty <= Math.ceil(vy + r); ty++) {
        for (let tx = Math.floor(vx - r); tx <= Math.ceil(vx + r); tx++) {
          if (tx < x || ty < y || tx >= x + w || ty >= y + h) continue; // the disc's quarter inside the room only
          if (Math.hypot(tx + 0.5 - vx, ty + 0.5 - vy) < r) this.add(tx, ty, Tile.Wall, core);
        }
      }
    });
  }
}

/** One way to lay a directional shape in a room: `along` runs parallel to the feature, `across` crosses it. */
interface Frame {
  horizontal: boolean;
  alongStart: number;
  alongLength: number;
  acrossStart: number;
  acrossLength: number;
  center: number;
}

function frame(room: Room, horizontal: boolean): Frame {
  return {
    horizontal,
    alongStart: horizontal ? room.x : room.y,
    alongLength: horizontal ? room.w : room.h,
    acrossStart: horizontal ? room.y : room.x,
    acrossLength: horizontal ? room.h : room.w,
    center: horizontal ? room.cy : room.cx,
  };
}

/** Both frames, the long-axis one first (the preferred placement on a tie). */
function frames(room: Room): Frame[] {
  const long = room.w >= room.h;
  return [frame(room, long), frame(room, !long)];
}

const put = (m: MaskBuilder, f: Frame, along: number, across: number, tile: TileType, core = true, pillar = false) => (f.horizontal ? m.add(along, across, tile, core, pillar) : m.add(across, along, tile, core, pillar));

/**
 * Builds every candidate placement, keeps those within 0.05 of the best surviving share and draws one of them.
 * Candidates are evaluated in a fixed order, so the draw is deterministic for a given stream.
 */
function bestOf<T>(room: Room, candidates: readonly T[], build: (m: MaskBuilder, c: T) => void, rng: Rng): T {
  const shares = candidates.map((c) => {
    const m = new MaskBuilder(room);
    build(m, c);
    return m.keptShare;
  });
  const top = Math.max(...shares);
  const near = candidates.filter((_, i) => shares[i] >= top - 0.05);
  return near[rng.int(0, near.length)];
}

function gladePlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.glade;
  const base = Math.min(R.max, Math.max(R.min, R.radiusPerSize * Math.sqrt(room.w * room.h)));
  const radii = [0, 1, 2, 3].map(() => Math.min(R.max, Math.max(R.min, base + rng.range(-R.jitter, R.jitter))));
  m.notches(radii, true);
}

function grovePlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.grove;
  type C = { f: Frame; o1: number; o2: number; phase: number };
  const candidates: C[] = [];
  for (const f of frames(room)) {
    for (let o1 = R.offset[0]; o1 <= R.offset[1]; o1++) {
      for (let o2 = R.offset[0]; o2 <= R.offset[1]; o2++) for (let phase = 0; phase < R.spacing; phase++) candidates.push({ f, o1, o2, phase });
    }
  }
  const lines = (b: MaskBuilder, c: C) => {
    for (const line of [c.f.center - c.o1, c.f.center + c.o2]) {
      if (line < c.f.acrossStart + 1 || line > c.f.acrossStart + c.f.acrossLength - 2) continue;
      for (let p = c.f.alongStart + 1 + c.phase; p <= c.f.alongStart + c.f.alongLength - 2; p += R.spacing) put(b, c.f, p, line, Tile.Obstacle, true, true);
    }
  };
  lines(m, bestOf(room, candidates, lines, rng));
  m.notches([R.notch, R.notch, R.notch, R.notch], false);
}

function ridgePlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.ridge;
  // Gap positions as fractions of each half of the ridge, drawn once so every candidate is judged with them.
  const gapA = rng.next();
  const gapB = rng.next();
  type C = { f: Frame; side: number; offset: number };
  const candidates: C[] = [];
  for (const f of frames(room)) {
    for (const side of [-1, 1]) {
      // Rows between the center line and the far wall on that side; keep two free rows behind the ridge.
      const space = side < 0 ? f.center - f.acrossStart : f.acrossStart + f.acrossLength - 1 - f.center;
      const maxOffset = Math.max(R.offset[0], Math.min(R.offset[1], space - R.thickness - 1));
      for (let offset = R.offset[0]; offset <= maxOffset; offset++) candidates.push({ f, side, offset });
    }
  }
  const ridge = (b: MaskBuilder, c: C) => {
    const start = c.f.alongStart;
    const end = c.f.alongStart + c.f.alongLength - 1;
    const mid = Math.floor((start + end) / 2);
    const g1 = start + 1 + Math.floor(gapA * Math.max(1, mid - start - R.gapWidth));
    const g2 = mid + 1 + Math.floor(gapB * Math.max(1, end - mid - R.gapWidth));
    for (let p = start; p <= end; p++) {
      if ((p >= g1 && p < g1 + R.gapWidth) || (p >= g2 && p < g2 + R.gapWidth)) continue;
      for (let k = 0; k < R.thickness; k++) put(b, c.f, p, c.f.center + c.side * (c.offset + k), Tile.Obstacle);
    }
  };
  ridge(m, bestOf(room, candidates, ridge, rng));
  m.notches([R.notch, R.notch, R.notch, R.notch], false);
}

function hollowPlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.hollow;
  // Alcoves (side, position fraction, width), drawn once and placed along whichever pair of walls is stepped.
  const n = rng.int(R.alcoves[0], R.alcoves[1] + 1);
  const alcoves = Array.from({ length: n }, (_, i) => ({ side: i % 2, at: rng.next(), width: rng.int(R.alcoveWidth[0], R.alcoveWidth[1] + 1) }));
  const stepped = (b: MaskBuilder, f: Frame) => {
    const open = new Set<number>(); // (side << 16) | along
    for (const a of alcoves) {
      const at = f.alongStart + 1 + Math.floor(a.at * Math.max(1, f.alongLength - a.width - 1));
      for (let p = at; p < at + a.width; p++) open.add((a.side << 16) | p);
    }
    for (let side = 0; side < 2; side++) {
      for (let k = 0; k < R.depth; k++) {
        const across = side === 0 ? f.acrossStart + k : f.acrossStart + f.acrossLength - 1 - k;
        for (let p = f.alongStart; p < f.alongStart + f.alongLength; p++) if (!open.has((side << 16) | p)) put(b, f, p, across, Tile.Wall);
      }
    }
  };
  stepped(m, bestOf(room, frames(room), stepped, rng));
}

/** Catacombs: two mirrored rows of columns along the room, with low tomb walls filling some of the spans. */
function navePlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.nave;
  type C = { f: Frame; offset: number; phase: number };
  const candidates: C[] = [];
  for (const f of frames(room)) {
    for (let offset = R.offset[0]; offset <= R.offset[1]; offset++) {
      if (f.center - offset < f.acrossStart + 1 || f.center + offset > f.acrossStart + f.acrossLength - 2) continue;
      for (let phase = 0; phase < R.spacing; phase++) candidates.push({ f, offset, phase });
    }
  }
  if (!candidates.length) return;
  const columns = (b: MaskBuilder, { f, offset, phase }: C) => {
    for (const line of [f.center - offset, f.center + offset]) {
      for (let p = f.alongStart + 1 + phase; p <= f.alongStart + f.alongLength - 2; p += R.spacing) put(b, f, p, line, Tile.Obstacle, true, true);
    }
  };
  const best = bestOf(room, candidates, columns, rng);
  columns(m, best);
  const { f, offset, phase } = best;
  const standing = (p: number, line: number) => (f.horizontal ? maskable(room, p, line) : maskable(room, line, p));
  for (const line of [f.center - offset, f.center + offset]) {
    let walled = false;
    for (let p = f.alongStart + 1 + phase; p + R.spacing <= f.alongStart + f.alongLength - 2; p += R.spacing) {
      walled = !walled && rng.chance(R.wallChance) && Array.from({ length: R.spacing + 1 }, (_, k) => p + k).every((q) => standing(q, line));
      if (walled) for (let k = 1; k < R.spacing; k++) put(m, f, p + k, line, Tile.Obstacle, false);
    }
  }
}

/** Catacombs: one end of the room rounded into a chapel apse (walls), with an altar tomb standing in it. */
function apsePlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.apse;
  type C = { f: Frame; far: boolean };
  const candidates: C[] = frames(room).flatMap((f) => [{ f, far: false }, { f, far: true }]);
  const at = ({ f, far }: C, fromEnd: number) => (far ? f.alongStart + f.alongLength - 1 - fromEnd : f.alongStart + fromEnd);
  const round = (b: MaskBuilder, c: C) => {
    const half = c.f.acrossLength / 2;
    const depth = Math.min(half, c.f.alongLength * R.maxDepthShare);
    for (let d = 0; d < depth; d++) {
      const allowed = half * Math.sqrt(Math.max(0, 1 - ((depth - d - 0.5) / depth) ** 2));
      for (let a = 0; a < c.f.acrossLength; a++) if (Math.abs(a + 0.5 - half) > allowed) put(b, c.f, at(c, d), c.f.acrossStart + a, Tile.Wall);
    }
  };
  // The altar stands whole or not at all, so an end where it fits (no door behind it) is preferred.
  const altar = (c: C): Array<[number, number]> => Array.from({ length: R.altarHalf * 2 + 1 }, (_, i) => [at(c, R.altarInset), c.f.center + i - R.altarHalf]);
  const fits = (c: C) => altar(c).every(([p, q]) => (c.f.horizontal ? maskable(room, p, q) : maskable(room, q, p)));
  const roomy = candidates.filter(fits);
  const best = bestOf(room, roomy.length ? roomy : candidates, round, rng);
  round(m, best);
  if (fits(best)) for (const [p, q] of altar(best)) put(m, best.f, p, q, Tile.Obstacle, false);
}

/** Catacombs: one side of the room under Black Water. Doors on that side keep a dry causeway to the center line. */
function floodedPlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.flooded;
  const phase = rng.int(0, R.columnSpacing);
  const ragged = Array.from({ length: Math.max(room.w, room.h) }, () => rng.chance(R.ragged));
  type C = { f: Frame; side: number };
  const candidates: C[] = frames(room).flatMap((f) => [{ f, side: -1 }, { f, side: 1 }]);
  const water = (b: MaskBuilder, { f, side }: C, columns: boolean) => {
    const last = side < 0 ? f.center - f.acrossStart : f.acrossStart + f.acrossLength - 1 - f.center;
    const shore = Math.max(R.start, last - R.maxDepth + 1);
    // Dry strips from the center line to each door on the flooded side, as far out as the door: straight in for a door
    // on the flooded wall, along the end wall for a door on that wall. Doors on the dry side need none.
    const dry: Array<{ p: number; upTo: number }> = [];
    for (const d of room.doors) {
      const [along, across] = f.horizontal ? [d.tiles[1].x, d.tiles[1].y] : [d.tiles[1].y, d.tiles[1].x];
      const row = (across - f.center) * side;
      if (row <= 0) continue;
      dry.push({ p: Math.min(Math.max(along, f.alongStart + R.causeway), f.alongStart + f.alongLength - 1 - R.causeway), upTo: row });
    }
    for (let i = 0; i < f.alongLength; i++) {
      const p = f.alongStart + i;
      for (let k = shore + (ragged[i] ? 1 : 0); k <= last; k++) {
        if (dry.some((a) => k <= a.upTo && Math.abs(p - a.p) <= R.causeway)) continue;
        const column = k === shore + R.columnRow && i % R.columnSpacing === phase && i > 0 && i < f.alongLength - 1;
        if (column) { if (columns) put(b, f, p, f.center + side * k, Tile.Obstacle, false, true); } else put(b, f, p, f.center + side * k, Tile.Hazard);
      }
    }
  };
  water(m, bestOf(room, candidates, (b, c) => water(b, c, false), rng), true);
}

/** Citadel: a block of the fortress in each corner; what is left is a cross. */
function crosshallPlan(room: Room, m: MaskBuilder): void {
  const R = SHAPE_RULES.crosshall;
  const side = (n: number) => Math.min(R.max, Math.max(R.min, Math.round(n * R.share)));
  const w = side(room.w), h = side(room.h);
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
    for (const x of [room.x + dx, room.x + room.w - 1 - dx]) for (const y of [room.y + dy, room.y + room.h - 1 - dy]) m.add(x, y, Tile.Wall);
  }
}

/** Citadel: posts around an open court, measured from both ends of each side so the corners always have one. */
function cloisterPlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.cloister;
  const x0 = room.x + R.inset, x1 = room.x + room.w - 1 - R.inset, y0 = room.y + R.inset, y1 = room.y + room.h - 1 - R.inset;
  const stops = (a: number, b: number) => {
    const spans = Math.max(1, Math.round((b - a) / R.spacing));
    return Array.from({ length: spans + 1 }, (_, i) => Math.round(a + ((b - a) * i) / spans));
  };
  const xs = stops(x0, x1), ys = stops(y0, y1);
  for (const y of [y0, y1]) for (const x of xs) m.add(x, y, Tile.Obstacle, true, true);
  for (const x of [x0, x1]) for (const y of ys) m.add(x, y, Tile.Obstacle, true, true);
  const close = (at: number[], put: (p: number) => void, free: (p: number) => boolean) => {
    let walled = false;
    for (let i = 0; i + 1 < at.length; i++) {
      const span = Array.from({ length: at[i + 1] - at[i] + 1 }, (_, k) => at[i] + k);
      walled = !walled && rng.chance(R.wallChance) && span.every(free);
      if (walled) for (const p of span.slice(1, -1)) put(p);
    }
  };
  for (const y of [y0, y1]) close(xs, (x) => m.add(x, y, Tile.Obstacle, false), (x) => maskable(room, x, y));
  for (const x of [x0, x1]) close(ys, (y) => m.add(x, y, Tile.Obstacle, false), (y) => maskable(room, x, y));
}

/** Citadel: a breastwork from one wall on one side of the center, another from the opposite wall on the other. */
function siegePlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.siege;
  type C = { f: Frame; o: number; flip: boolean };
  const candidates: C[] = [];
  for (const f of frames(room)) for (let o = R.offset[0]; o <= R.offset[1]; o++) for (const flip of [false, true]) candidates.push({ f, o, flip });
  const lines = (b: MaskBuilder, { f, o, flip }: C) => {
    const n = Math.round(f.alongLength * R.reach);
    for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
      const p = (side < 0) === flip ? f.alongStart + i : f.alongStart + f.alongLength - 1 - i;
      put(b, f, p, f.center + side * o, Tile.Obstacle, true, i === n - 1); // a post ends it
    }
  };
  lines(m, bestOf(room, candidates, lines, rng));
}

/** Ruins: rows of shelves on both sides of the center line, broken by aisles that line up from row to row. */
function stacksPlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.stacks, period = R.length + R.aisle;
  type C = { f: Frame; phase: number };
  const candidates: C[] = [];
  for (const f of frames(room)) for (let phase = 0; phase < period; phase++) candidates.push({ f, phase });
  const shelves = (b: MaskBuilder, { f, phase }: C) => {
    for (const o of R.offsets) for (const side of [-1, 1]) {
      const row = f.center + side * o;
      if (row < f.acrossStart + 2 || row > f.acrossStart + f.acrossLength - 3) continue; // room to pass behind it
      for (let p = f.alongStart + 1; p <= f.alongStart + f.alongLength - 2; p++) if ((p - f.alongStart + phase) % period < R.length) put(b, f, p, row, Tile.Obstacle);
    }
  };
  shelves(m, bestOf(room, candidates, shelves, rng));
}

/** Ruins: corners cut on the slant and four arcs of benches around the center. */
function rotundaPlan(room: Room, m: MaskBuilder): void {
  const R = SHAPE_RULES.rotunda, short = Math.min(room.w, room.h);
  const cut = Math.round(short * R.cut);
  for (let dy = 0; dy < cut; dy++) for (let dx = 0; dx + dy < cut; dx++) {
    for (const x of [room.x + dx, room.x + room.w - 1 - dx]) for (const y of [room.y + dy, room.y + room.h - 1 - dy]) m.add(x, y, Tile.Wall);
  }
  const radius = Math.min(R.max, Math.max(R.min, short * R.ring)), far = Math.ceil(radius);
  for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) {
    if (Math.abs(dx) <= R.way || Math.abs(dy) <= R.way || Math.abs(Math.hypot(dx, dy) - radius) > 0.5) continue;
    m.add(room.cx + dx, room.cy + dy, Tile.Obstacle);
  }
}

/** Ruins: partitions out from two facing walls, a cell between each pair. */
function carrelsPlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.carrels;
  type C = { f: Frame; phase: number };
  const candidates: C[] = [];
  for (const f of frames(room)) for (let phase = 0; phase < R.spacing; phase++) candidates.push({ f, phase });
  const cells = (b: MaskBuilder, { f, phase }: C) => {
    for (let p = f.alongStart + 2 + phase; p <= f.alongStart + f.alongLength - 3; p += R.spacing) {
      for (let k = 0; k < R.depth; k++) for (const across of [f.acrossStart + k, f.acrossStart + f.acrossLength - 1 - k]) put(b, f, p, across, Tile.Obstacle);
    }
  };
  cells(m, bestOf(room, candidates, cells, rng));
}

/** Void: a ragged channel on each side of the center, from wall to wall but for its bridges. */
function islandsPlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.islands;
  const longest = Math.max(room.w, room.h);
  // Drawn once so every candidate is judged with the same channels.
  const channel = [0, 1].map(() => ({
    aside: Array.from({ length: longest }, () => rng.chance(R.ragged)),
    bridges: Array.from({ length: R.bridges }, (_, i) => (i + rng.next()) / R.bridges),
  }));
  type C = { f: Frame; o1: number; o2: number };
  const candidates: C[] = [];
  for (const f of frames(room)) for (let o1 = R.offset[0]; o1 <= R.offset[1]; o1++) for (let o2 = R.offset[0]; o2 <= R.offset[1]; o2++) candidates.push({ f, o1, o2 });
  const cut = (b: MaskBuilder, { f, o1, o2 }: C) => {
    [o1, o2].forEach((o, k) => {
      const side = k ? 1 : -1, { aside, bridges } = channel[k];
      const at = bridges.map((t) => Math.floor(t * (f.alongLength - R.bridgeWidth)));
      for (let i = 0; i < f.alongLength; i++) {
        if (at.some((a) => i >= a && i < a + R.bridgeWidth)) continue;
        for (let d = 0; d < R.thickness; d++) {
          const across = f.center + side * (o + d + (aside[i] ? 1 : 0));
          // Ground to stand on stays between the channel and the wall.
          if (across > f.acrossStart && across < f.acrossStart + f.acrossLength - 1) put(b, f, f.alongStart + i, across, Tile.Rift);
        }
      }
    });
  };
  cut(m, bestOf(room, candidates, cut, rng));
}

/** Void: a moat around the center with bridges turned toward the ways in. */
function brokenringPlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.brokenring, far = Math.ceil(R.inner + R.width);
  const turn = rng.next() * Math.PI;
  const bridges = Array.from({ length: R.bridges }, (_, i) => turn + (i * Math.PI * 2) / R.bridges);
  for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) {
    const d = Math.hypot(dx, dy);
    if (d < R.inner || d > R.inner + R.width) continue;
    if (bridges.some((a) => dx * Math.cos(a) + dy * Math.sin(a) > 0 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) <= R.bridgeHalf)) continue;
    m.add(room.cx + dx, room.cy + dy, Tile.Rift);
  }
}

/** Void: bites out of the edge, their depth wandering along it; corners lose the most. */
function tornPlan(room: Room, rng: Rng, m: MaskBuilder): void {
  const R = SHAPE_RULES.torn;
  const bites = (length: number) => {
    const knots = Array.from({ length: Math.ceil(length / R.step) + 2 }, () => rng.range(R.depth[0], R.depth[1]));
    return (i: number) => { const t = i / R.step, k = Math.floor(t); return knots[k] + (knots[k + 1] - knots[k]) * (t - k); };
  };
  const north = bites(room.w), south = bites(room.w), west = bites(room.h), east = bites(room.h);
  for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) {
    if (y < north(x) - 0.5 || room.h - 1 - y < south(x) - 0.5 || x < west(y) - 0.5 || room.w - 1 - x < east(y) - 0.5) m.add(room.x + x, room.y + y, Tile.Rift);
  }
}

/** Whether an arena takes the tile `dx`, `dy` in from a corner, `far` from the middle. */
const CORNERS: Record<ArenaShapeId, (dx: number, dy: number, far: number, size: number, rng: Rng) => boolean> = {
  rootring: (_x, _y, far, size) => far > size,
  belfry: (dx, dy, _far, size) => (dx < size && dy < size / 2) || (dx < size / 2 && dy < size),
  throneward: (dx, dy, _far, size) => dx < size && dy < size,
  observatory: (dx, dy, _far, size) => dx + dy < size,
  unmoored: (_x, _y, far, size, rng) => far > size + rng.range(-0.5, 0.5),
};

/** A boss's arena: its corners, never inside the fighting circle, and its cover. */
function arenaPlan(shape: ArenaShapeId, room: Room, rng: Rng, m: MaskBuilder): void {
  const A = SHAPE_RULES.arena, { corner, cover, posts } = A[shape];
  const mx = room.x + room.w / 2, my = room.y + room.h / 2;
  for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) {
    const far = Math.hypot(x + 0.5 - mx, y + 0.5 - my);
    const dx = Math.min(x - room.x, room.x + room.w - 1 - x), dy = Math.min(y - room.y, room.y + room.h - 1 - y);
    if (far > A.clear && CORNERS[shape](dx, dy, far, corner, rng)) m.add(x, y, shape === 'unmoored' ? Tile.Rift : Tile.Wall);
  }
  cover.forEach(([cx, cy], i) => {
    for (const x of [mx + cx, mx - cx - 1]) for (const y of [my + cy, my - cy - 1]) m.add(x, y, Tile.Obstacle, true, i >= cover.length - posts);
  });
}

/** Whether a quiet room's corner takes a tile, by how far in it lies along each wall (0 at the corner, 1 at its end). */
const OUTLINES: Record<QuietShapeId, (u: number, v: number, rng: Rng) => boolean> = {
  glen: (u, v) => Math.hypot(u, v) < 1,
  chapel: (u, v) => Math.min(u, v) <= 0.5 && Math.max(u, v) < 1,
  guardroom: () => true,
  cabinet: (u, v) => u + v <= 1.01,
  flotsam: (u, v, rng) => Math.hypot(u, v) < rng.range(0.8, 1.2),
};
const isArena = (shape: RoomShapeId): shape is ArenaShapeId => shape in CORNERS;

/** A room without a fight: the world's outline, as deep as the room's kind asks, and the columns around an altar. */
function quietPlan(shape: QuietShapeId, room: Room, rng: Rng, m: MaskBuilder): void {
  const Q = SHAPE_RULES.quiet, { corner, posts } = Q[room.type as QuietRoomType];
  // The far walls (top and left) hold the landmark: a corner takes less of those.
  const deep = [Math.min(corner, Math.floor((room.w - Q.wall) / 2)), Math.min(corner, Math.floor((room.h - Q.wall) / 2))] as const;
  for (const right of [false, true]) for (const low of [false, true]) {
    const across = low ? corner : deep[0], down = right ? corner : deep[1];
    for (let dy = 0; dy < down; dy++) for (let dx = 0; dx < across; dx++) {
      if (!OUTLINES[shape]((dx + 0.5) / across, (dy + 0.5) / down, rng)) continue;
      m.add(right ? room.x + room.w - 1 - dx : room.x + dx, low ? room.y + room.h - 1 - dy : room.y + dy, shape === 'flotsam' ? Tile.Rift : Tile.Wall);
    }
  }
  if (posts) for (const x of [-posts, posts]) for (const y of [-posts, posts]) m.add(room.cx + x, room.cy + y, Tile.Obstacle, true, true);
}

/** The plan of a shape in `room`, drawn from `rng`. Pure: it reads the room's rectangle and doors only. */
export function planShape(shape: RoomShapeId, room: Room, rng: Rng): ShapePlan {
  const m = new MaskBuilder(room);
  switch (shape) {
    case 'glade': gladePlan(room, rng, m); break;
    case 'grove': grovePlan(room, rng, m); break;
    case 'ridge': ridgePlan(room, rng, m); break;
    case 'hollow': hollowPlan(room, rng, m); break;
    case 'nave': navePlan(room, rng, m); break;
    case 'apse': apsePlan(room, rng, m); break;
    case 'flooded': floodedPlan(room, rng, m); break;
    case 'crosshall': crosshallPlan(room, m); break;
    case 'cloister': cloisterPlan(room, rng, m); break;
    case 'siege': siegePlan(room, rng, m); break;
    case 'stacks': stacksPlan(room, rng, m); break;
    case 'rotunda': rotundaPlan(room, m); break;
    case 'carrels': carrelsPlan(room, rng, m); break;
    case 'islands': islandsPlan(room, rng, m); break;
    case 'brokenring': brokenringPlan(room, rng, m); break;
    case 'torn': tornPlan(room, rng, m); break;
    default: if (isArena(shape)) arenaPlan(shape, room, rng, m); else quietPlan(shape, room, rng, m);
  }
  return { cells: m.cells, keptShare: m.keptShare, keptCore: m.keptCore };
}

/** The tiles a shape changes in `room` (the cells of `planShape`). */
export function shapeMask(shape: RoomShapeId, room: Room, rng: Rng): ShapeCell[] {
  return planShape(shape, room, rng).cells;
}

/**
 * The direction a set of tile indices runs in: the longer side of its bounding box ('x' or 'y'), null when the box
 * is square or empty. Presentation lays ridge roots along it, so a ridge on the room's short side reads as one line.
 */
export function cellsAxis(cells: Iterable<number>, width: number): 'x' | 'y' | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of cells) {
    const x = c % width;
    const y = Math.floor(c / width);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  if (!(spanX >= 0) || spanX === spanY) return null;
  return spanX > spanY ? 'x' : 'y';
}
