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

/**
 * Fixed-capacity result buffer filled by spatial queries. `items` keeps its backing store between
 * queries (V8 drops an array's storage on `length = 0`, which would re-allocate on every push).
 */
export class QueryBuffer<T> {
  readonly items: T[] = [];
  count = 0;

  reset(): void {
    this.count = 0;
  }

  push(item: T): void {
    if (this.count < this.items.length) this.items[this.count] = item;
    else this.items.push(item);
    this.count++;
  }

  includes(item: T): boolean {
    for (let i = 0; i < this.count; i++) if (this.items[i] === item) return true;
    return false;
  }

  /** Copies the live items into a new array (for event-driven callers that keep the result). */
  toArray(): T[] {
    return this.items.slice(0, this.count);
  }
}

export class SpatialHash<T extends SpatialItem> {
  private readonly buckets = new Map<number, QueryBuffer<T>>();
  private readonly used: QueryBuffer<T>[] = [];
  private usedCount = 0;
  private readonly at = { x: 0.5, y: 0.5 };

  constructor(private readonly cellSize = 2) {}

  /**
   * Cell key kept inside V8's small-integer range (< 2^30) so hashing never boxes a HeapNumber.
   * Supports cell coordinates in [-4096, 4095] (±8 km at 2 m cells): far beyond any floor size.
   */
  private key(cx: number, cy: number): number {
    return (cx + 4096) * 8192 + (cy + 4096);
  }

  clear(): void {
    for (let i = 0; i < this.usedCount; i++) this.used[i].reset();
    this.usedCount = 0;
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
          bucket = new QueryBuffer<T>();
          this.buckets.set(k, bucket);
        }
        if (bucket.count === 0) {
          if (this.usedCount < this.used.length) this.used[this.usedCount] = bucket;
          else this.used.push(bucket);
          this.usedCount++;
        }
        bucket.push(item);
      }
    }
  }

  /** Fills `out` with every item whose circle overlaps the query circle (each item once). */
  query(x: number, y: number, radius: number, out: QueryBuffer<T>): QueryBuffer<T> {
    this.at.x = x;
    this.at.y = y;
    return this.near(this.at, radius, out);
  }

  /** `query` around where something stands. */
  near(at: { readonly x: number; readonly y: number }, radius: number, out: QueryBuffer<T>): QueryBuffer<T> {
    const { x, y } = at;
    out.reset();
    const cs = this.cellSize;
    const minX = Math.floor((x - radius) / cs);
    const maxX = Math.floor((x + radius) / cs);
    const minY = Math.floor((y - radius) / cs);
    const maxY = Math.floor((y + radius) / cs);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const bucket = this.buckets.get(this.key(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.count; i++) {
          const item = bucket.items[i];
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
