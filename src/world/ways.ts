import type { Rng } from '../core/rng';
import { WAY_RULES as R, type WayStyle } from '../data/roomShapes';
import type { Floor } from './dungeon';
import { hiddenGround } from './hidden';
import { Tile } from './tilemap';

/** One tile along the side of a way: the wall tile beyond it, and which way that lies. */
interface Side { x: number; y: number; dx: number; dy: number }

/**
 * Gives the ways between rooms the manner of their world (docs/world-map-overhaul/PROJETO.md §7). Runs after the rooms
 * are shaped, from a stream of its own. It opens walls beside a way, never into a room, another way or the hidden
 * ground; the Void takes ground away instead, never leaving less than two tiles abreast.
 */
export function shapeWays(floor: Floor, style: WayStyle, rng: Rng, valid: (floor: Floor) => boolean): void {
  const { map } = floor, W = map.width, hidden = hiddenGround(floor)?.steps;
  const at = (x: number, y: number) => y * W + x;
  // Marked once: these are asked for every tile, many times.
  const rooms = new Uint8Array(map.tiles.length), doors = new Uint8Array(map.tiles.length);
  const mark = (to: Uint8Array, x0: number, y0: number, x1: number, y1: number) => {
    for (let y = Math.max(0, y0); y < Math.min(map.height, y1); y++) to.fill(1, at(Math.max(0, x0), y), at(Math.min(W, x1), y));
  };
  for (const r of floor.rooms) {
    mark(rooms, r.x, r.y, r.x + r.w, r.y + r.h);
    for (const d of r.doors) for (const t of d.tiles) mark(doors, t.x - R.door + 1, t.y - R.door + 1, t.x + R.door, t.y + R.door);
  }
  const inRoom = (x: number, y: number) => rooms[at(x, y)] === 1;
  const byDoor = (x: number, y: number) => doors[at(x, y)] === 1;
  const before = map.tiles.slice(), columns: number[] = [];

  const seen = new Uint8Array(map.tiles.length);
  for (let i = 0; i < seen.length; i++) {
    if (seen[i] || map.tiles[i] !== Tile.Floor || inRoom(i % W, (i / W) | 0)) continue;
    const way = new Set([i]), todo = [i];
    seen[i] = 1;
    while (todo.length) {
      const c = todo.pop()!;
      for (const n of [c + 1, c - 1, c + W, c - W]) if (!seen[n] && map.tiles[n] === Tile.Floor && !inRoom(n % W, (n / W) | 0)) { seen[n] = 1; way.add(n); todo.push(n); }
    }
    /** A wall tile that may become part of this way: only this way and other walls round it. */
    const open = (x: number, y: number) => {
      if (x < 2 || y < 2 || x >= W - 2 || y >= map.height - 2 || map.get(x, y) !== Tile.Wall || inRoom(x, y) || byDoor(x, y)) return false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const n = at(x + dx, y + dy);
        if (hidden?.[n] || (map.tiles[n] !== Tile.Wall && !way.has(n)) || inRoom(x + dx, y + dy)) return false;
      }
      return true;
    };
    const carve = (x: number, y: number) => { map.set(x, y, Tile.Floor); way.add(at(x, y)); seen[at(x, y)] = 1; };
    const runs = sidesOf(way, W, (x, y) => map.get(x, y) === Tile.Wall);

    if (style === 'trail') for (const run of runs) {
      for (let k = rng.int(0, 2); k < run.length; k += rng.int(R.trail.narrow[0], R.trail.narrow[1] + 1)) {
        for (let n = rng.int(R.trail.wide[0], R.trail.wide[1] + 1); n > 0 && k < run.length; n--, k++) if (open(run[k].x, run[k].y)) carve(run[k].x, run[k].y);
      }
    } else if (style === 'niches') {
      for (const run of runs) for (const s of run) if ((s.dx ? s.y : s.x) % R.niches === 1 && open(s.x, s.y)) carve(s.x, s.y);
    } else if (style === 'post') {
      const cells = [...way], mx = mean(cells.map((c) => c % W)), my = mean(cells.map((c) => (c / W) | 0));
      const mid = cells.reduce((a, b) => (Math.hypot((b % W) - mx, ((b / W) | 0) - my) < Math.hypot((a % W) - mx, ((a / W) | 0) - my) ? b : a));
      const cx = mid % W, cy = (mid / W) | 0;
      // From the middle outward, so every tile opened touches the way.
      for (let r = 1; r <= R.post; r++) for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => way.has(at(x + dx, y + dy))) && open(x, y)) carve(x, y);
      }
    } else if (style === 'gallery') {
      // The longest side with room for an aisle behind columns.
      const deep = (s: Side) => open(s.x, s.y) && open(s.x + s.dx, s.y + s.dy);
      let best: Side[] = [];
      for (const run of runs) {
        let part: Side[] = [];
        for (const s of [...run, null]) {
          if (s && deep(s)) part.push(s);
          else { if (part.length > best.length) best = part; part = []; }
        }
      }
      if (best.length >= R.gallery.length) {
        for (let k = 0; k < R.gallery.deep; k++) for (const s of best) carve(s.x + s.dx * k, s.y + s.dy * k);
        best.forEach((s, k) => {
          if (k % R.gallery.column !== 1) return;
          map.set(s.x, s.y, Tile.Obstacle);
          columns.push(at(s.x, s.y));
        });
      }
    } else {
      const bitten = new Set<number>();
      for (const run of runs) {
        for (let k = rng.int(0, 3); k < run.length; k += rng.int(R.bridge.whole[0], R.bridge.whole[1] + 1)) {
          for (let n = rng.int(R.bridge.bite[0], R.bridge.bite[1] + 1); n > 0 && k < run.length; n--, k++) {
            const { x, y, dx, dy } = run[k], ex = x - dx, ey = y - dy;
            if (byDoor(ex, ey) || hidden?.[at(ex, ey)]) continue;
            // Whole ground two tiles deep behind the bite, and one more tile along it either way.
            let whole = true;
            for (let a = -2; a <= 2; a++) for (let b = 1; b <= 2; b++) if (map.get(ex - dx * b + dy * a, ey - dy * b + dx * a) !== Tile.Floor) whole = false;
            if (whole) bitten.add(at(ex, ey));
          }
        }
        // Side by side, so the next one sees what this one took.
        for (const c of bitten) map.tiles[c] = Tile.Rift;
      }
    }
  }
  if (!valid(floor)) { map.tiles.set(before); return; }
  if (columns.length) floor.columns = columns;
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

/** The walls beside a way, as straight stretches in order. */
function sidesOf(way: ReadonlySet<number>, W: number, wall: (x: number, y: number) => boolean): Side[][] {
  const cells = [...way].sort((a, b) => a - b), runs: Side[][] = [];
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
    const sides: Side[] = [];
    for (const c of cells) { const x = (c % W) + dx, y = ((c / W) | 0) + dy; if (!way.has(y * W + x) && wall(x, y)) sides.push({ x, y, dx, dy }); }
    if (dx) sides.sort((a, b) => a.x - b.x || a.y - b.y);
    let run: Side[] = [];
    for (const s of sides) {
      const last = run[run.length - 1];
      if (last && (dx ? s.x === last.x && s.y === last.y + 1 : s.y === last.y && s.x === last.x + 1)) run.push(s);
      else { if (run.length) runs.push(run); run = [s]; }
    }
    if (run.length) runs.push(run);
  }
  return runs;
}
