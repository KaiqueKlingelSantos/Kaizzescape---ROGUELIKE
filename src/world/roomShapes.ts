import type { Rng } from '../core/rng';
import { SHAPE_RULES, type RoomShapeId } from '../data/roomShapes';
import type { Room } from './dungeon';
import { Tile, type TileType } from './tilemap';

/**
 * Room shape masks (World Evolution W3b, docs/world/PROCEDURAL_GENERATION.md §4). A mask turns floor into walls
 * (notches, stepped walls) or obstacles (pillars, ridges), never in a door's approach (`SHAPE_RULES.doorApproach`)
 * or within `centerClear` of the room center. Doors can sit on any side, so a shape with a direction (grove, ridge, hollow)
 * tries each orientation and side and keeps the placement where the safety rules erase least of its main feature;
 * `keptShare` reports how much survived. The stage that applies a plan, checks it and lays the room out again is
 * `shapeRooms` in dungeon.ts.
 */
export interface ShapeCell {
  x: number;
  y: number;
  tile: TileType;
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
  add(x: number, y: number, tile: TileType, core = true): void {
    const key = (y << 16) | x;
    const firstWish = core && !this.wantedCore.has(key);
    if (firstWish) this.wantedCore.add(key);
    if (this.seen.has(key) || !maskable(this.room, x, y)) return;
    this.seen.add(key);
    this.cells.push({ x, y, tile });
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

const put = (m: MaskBuilder, f: Frame, along: number, across: number, tile: TileType) => (f.horizontal ? m.add(along, across, tile) : m.add(across, along, tile));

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
      for (let p = c.f.alongStart + 1 + c.phase; p <= c.f.alongStart + c.f.alongLength - 2; p += R.spacing) put(b, c.f, p, line, Tile.Obstacle);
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

/** The plan of a shape in `room`, drawn from `rng`. Pure: it reads the room's rectangle and doors only. */
export function planShape(shape: RoomShapeId, room: Room, rng: Rng): ShapePlan {
  const m = new MaskBuilder(room);
  switch (shape) {
    case 'glade': gladePlan(room, rng, m); break;
    case 'grove': grovePlan(room, rng, m); break;
    case 'ridge': ridgePlan(room, rng, m); break;
    case 'hollow': hollowPlan(room, rng, m); break;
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
