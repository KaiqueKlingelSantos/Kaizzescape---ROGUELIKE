/**
 * Uniform grid spatial hash for circle queries. Rebuilt every tick (cheap for hundreds of actors),
 * allocation-free after warm-up: buckets are reused arrays.
 */
export interface SpatialItem {
  id: number;
  x: number;
  y: number;
  radius: number;
}

export class SpatialHash<T extends SpatialItem> {
  private readonly buckets = new Map<number, T[]>();
  private readonly used: T[][] = [];

  constructor(private readonly cellSize = 2) {}

  private key(cx: number, cy: number): number {
    return (cx + 32768) * 65536 + (cy + 32768);
  }

  clear(): void {
    for (const b of this.used) b.length = 0;
    this.used.length = 0;
  }

  insert(item: T): void {
    const cs = this.cellSize;
    const minX = Math.floor((item.x - item.radius) / cs);
    const maxX = Math.floor((item.x + item.radius) / cs);
    const minY = Math.floor((item.y - item.radius) / cs);
    const maxY = Math.floor((item.y + item.radius) / cs);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const k = this.key(cx, cy);
        let bucket = this.buckets.get(k);
        if (!bucket) {
          bucket = [];
          this.buckets.set(k, bucket);
        }
        if (bucket.length === 0) this.used.push(bucket);
        bucket.push(item);
      }
    }
  }

  /**
   * Calls `visit` once per item whose circle overlaps the query circle.
   * `stamp` de-duplicates items spanning multiple cells.
   */
  query(x: number, y: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const cs = this.cellSize;
    const minX = Math.floor((x - radius) / cs);
    const maxX = Math.floor((x + radius) / cs);
    const minY = Math.floor((y - radius) / cs);
    const maxY = Math.floor((y + radius) / cs);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const bucket = this.buckets.get(this.key(cx, cy));
        if (!bucket) continue;
        for (const item of bucket) {
          const r = radius + item.radius;
          const dx = item.x - x;
          const dy = item.y - y;
          if (dx * dx + dy * dy <= r * r && !out.includes(item)) out.push(item);
        }
      }
    }
    return out;
  }
}
