/** Tile grid for one floor. 1 tile = 1 meter. Pure data, shared by simulation and rendering. */
export const Tile = {
  Wall: 0,
  Floor: 1,
  Obstacle: 2,
  DoorOpen: 3,
  DoorClosed: 4,
  SecretWall: 5,
  Hazard: 6,
  /** Temporary wax wall raised by a boss on a floor tile: blocks walking and projectiles, then melts back. */
  Wax: 7,
  /**
   * Unraveled floor (the Unraveler's chasm, docs/specs/CONTENT_EXPANSION.md C7a): ground actors cannot walk onto it,
   * flyers hover over it, projectiles and line of sight pass over it, and the player's dash crosses it.
   */
  Rift: 8,
  /**
   * A root gate on a fork's side room (world/explore.ts): shut to everything, shots and sight included, until the hero
   * opens it (sim/explore.ts). Fights and spells never change it.
   */
  Gate: 9,
} as const;
export type TileType = (typeof Tile)[keyof typeof Tile];

export class TileMap {
  readonly tiles: Uint8Array;
  /** Room index owning each tile, -1 for corridors / walls. */
  readonly roomOf: Int16Array;

  constructor(readonly width: number, readonly height: number) {
    this.tiles = new Uint8Array(width * height); // all walls
    this.roomOf = new Int16Array(width * height).fill(-1);
  }

  inBounds(tx: number, ty: number): boolean {
    return tx >= 0 && ty >= 0 && tx < this.width && ty < this.height;
  }

  get(tx: number, ty: number): TileType {
    if (!this.inBounds(tx, ty)) return Tile.Wall;
    return this.tiles[ty * this.width + tx] as TileType;
  }

  set(tx: number, ty: number, t: TileType): void {
    if (this.inBounds(tx, ty)) this.tiles[ty * this.width + tx] = t;
  }

  roomAt(x: number, y: number): number {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (!this.inBounds(tx, ty)) return -1;
    return this.roomOf[ty * this.width + tx];
  }

  /** Pre-bound passability predicates for circleFree: built once, so movement never allocates closures. */
  readonly walkablePredicate = (t: number): boolean => this.isWalkableTile(t);
  readonly flyablePredicate = (t: number): boolean => this.isFlyableTile(t);
  /** The player's dash: walkable ground plus the chasm (a dash never ends over it, see sim/player.ts). */
  readonly dashablePredicate = (t: number): boolean => this.isWalkableTile(t) || t === Tile.Rift;

  /** Walkable for ground actors. */
  isWalkableTile(t: number): boolean {
    return t === Tile.Floor || t === Tile.DoorOpen || t === Tile.Hazard;
  }

  /** Passable for flyers (they hover over obstacles and hazards, never through walls/doors). */
  isFlyableTile(t: number): boolean {
    return t === Tile.Floor || t === Tile.DoorOpen || t === Tile.Hazard || t === Tile.Obstacle || t === Tile.Wax || t === Tile.Rift;
  }

  /** Blocks projectiles and beams. */
  isSolidTile(t: number): boolean {
    return t === Tile.Wall || t === Tile.Obstacle || t === Tile.DoorClosed || t === Tile.SecretWall || t === Tile.Wax || t === Tile.Gate;
  }

  walkableAt(x: number, y: number): boolean {
    return this.isWalkableTile(this.get(Math.floor(x), Math.floor(y)));
  }

  solidAt(x: number, y: number): boolean {
    return this.isSolidTile(this.get(Math.floor(x), Math.floor(y)));
  }

  /** True if a circle at (x, y) overlaps no blocking tile for the given passability test. */
  circleFree(x: number, y: number, r: number, passable: (t: number) => boolean): boolean {
    const minX = Math.floor(x - r);
    const maxX = Math.floor(x + r);
    const minY = Math.floor(y - r);
    const maxY = Math.floor(y + r);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (passable(this.get(tx, ty))) continue;
        // Closest point of the tile square to the circle center.
        const cx = Math.max(tx, Math.min(x, tx + 1));
        const cy = Math.max(ty, Math.min(y, ty + 1));
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy < r * r) return false;
      }
    }
    return true;
  }

  /** `circleFree` for a body where it stands, asked at every step of everything that moves: no number is handed over. */
  bodyFree(a: { readonly x: number; readonly y: number; readonly radius: number }, passable: (t: number) => boolean): boolean {
    const { x, y, radius: r } = a;
    const minX = Math.floor(x - r), maxX = Math.floor(x + r), minY = Math.floor(y - r), maxY = Math.floor(y + r);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (passable(this.get(tx, ty))) continue;
        const dx = x - Math.max(tx, Math.min(x, tx + 1));
        const dy = y - Math.max(ty, Math.min(y, ty + 1));
        if (dx * dx + dy * dy < r * r) return false;
      }
    }
    return true;
  }
}
