import type { TileMap } from '../world/tilemap';
import { length } from '../core/math';

const UNREACHED = 0x7fffffff;
const NEIGHBORS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * BFS distance field toward the player over walkable tiles. Recomputed only when the player
 * changes tile; ground enemies descend it, which routes them around obstacles and through doors.
 */
export class FlowField {
  readonly dist: Int32Array;
  private readonly queue: Int32Array;
  private lastTx = -1;
  private lastTy = -1;

  constructor(private readonly map: TileMap) {
    this.dist = new Int32Array(map.width * map.height).fill(UNREACHED);
    this.queue = new Int32Array(map.width * map.height);
  }

  /** Forces recomputation (doors opened/closed, arena changed). */
  invalidate(): void {
    this.lastTx = -1;
  }

  update(px: number, py: number): void {
    const tx = Math.floor(px);
    const ty = Math.floor(py);
    if (tx === this.lastTx && ty === this.lastTy) return;
    this.lastTx = tx;
    this.lastTy = ty;
    const { map, dist, queue } = this;
    const w = map.width;
    dist.fill(UNREACHED);
    if (!map.inBounds(tx, ty)) return;
    let head = 0;
    let tail = 0;
    const start = ty * w + tx;
    dist[start] = 0;
    queue[tail++] = start;
    while (head < tail) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx / w) | 0;
      const nd = dist[idx] + 1;
      for (let k = 0; k < 4; k++) {
        const nx = x + NEIGHBORS[k][0];
        const ny = y + NEIGHBORS[k][1];
        if (!map.inBounds(nx, ny)) continue;
        const ni = ny * w + nx;
        if (dist[ni] !== UNREACHED || !map.isWalkableTile(map.tiles[ni])) continue;
        dist[ni] = nd;
        queue[tail++] = ni;
      }
    }
  }

  /** `directionOf` for a bare point. */
  direction(x: number, y: number, out: { x: number; y: number }): boolean {
    return this.directionOf({ x, y }, out);
  }

  /** Writes the best step direction from where a body stands into out; returns false if unreachable. */
  directionOf(a: { readonly x: number; readonly y: number }, out: { x: number; y: number }): boolean {
    const { x, y } = a;
    const { map, dist } = this;
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    const w = map.width;
    if (!map.inBounds(tx, ty)) return false;
    let best = dist[ty * w + tx];
    let bx = 0;
    let by = 0;
    for (let k = 0; k < NEIGHBORS.length; k++) {
      const dx = NEIGHBORS[k][0];
      const dy = NEIGHBORS[k][1];
      const nx = tx + dx;
      const ny = ty + dy;
      if (!map.inBounds(nx, ny)) continue;
      if (dx !== 0 && dy !== 0) {
        // No corner cutting: both orthogonal neighbors must be walkable.
        if (!map.isWalkableTile(map.get(tx + dx, ty)) || !map.isWalkableTile(map.get(tx, ty + dy))) continue;
      }
      const d = dist[ny * w + nx];
      if (d < best) {
        best = d;
        bx = nx + 0.5 - x;
        by = ny + 0.5 - y;
      }
    }
    if (best === UNREACHED || (bx === 0 && by === 0)) return false;
    const len = length(bx, by) || 1;
    out.x = bx / len;
    out.y = by / len;
    return true;
  }
}
