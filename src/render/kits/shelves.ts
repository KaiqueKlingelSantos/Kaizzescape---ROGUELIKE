import type * as THREE from 'three';
import { biomeLook } from '../../data/artDirection';
import { LEVEL_KITS, type LevelKit } from './index';

/**
 * The sculpted pieces of the world in play and of the one before or after it. A kit carves a new geometry on every call,
 * and carving a world takes longer than all the rest of building a floor (docs/quality-audit/TECNICA.md), so a floor
 * takes its pieces from here and the next world's are carved ahead, a few per frame, while a portal's screen is open.
 *
 * Pieces are shared by every floor that stands on them: they are read, never written. A view may `dispose` them: that
 * lets go of the video memory only, and three.js uploads them again for the next view.
 */
const WORLDS_KEPT = 2;

type Carve = (...args: never[]) => THREE.BufferGeometry;

class Shelf {
  readonly pieces = new Map<string, THREE.BufferGeometry>();
  readonly kit: LevelKit;
  /** By the kit's own function: one that stands under two names stays one, and so do its draws. */
  private readonly kept = new Map<Carve, Carve>();

  constructor(own: LevelKit) {
    const all = (group: Record<string, Carve | undefined>) => Object.fromEntries(Object.entries(group).map(([id, f]) => [id, f && this.keep(f)]));
    const kit = { ...own } as Record<string, unknown>;
    for (const [name, part] of Object.entries(own)) if (typeof part === 'function' && name !== 'rift') kit[name] = this.keep(part as Carve);
    if (own.runs) kit.runs = all(own.runs);
    kit.boundary = all(own.boundary);
    kit.landmarks = all(own.landmarks);
    this.kit = kit as unknown as LevelKit;
  }

  private keep(carve: Carve): Carve {
    let kept = this.kept.get(carve);
    if (!kept) {
      const id = this.kept.size;
      kept = (...args) => {
        const key = `${id}|${args.join()}`;
        let piece = this.pieces.get(key);
        if (!piece) this.pieces.set(key, (piece = carve(...args)));
        return piece;
      };
      this.kept.set(carve, kept);
    }
    return kept;
  }
}

export class PieceShelves {
  /** Oldest first. */
  private readonly shelves = new Map<string, Shelf>();
  private jobs: Array<() => unknown> = [];

  /** Pieces still to be carved ahead. */
  get waiting(): number { return this.jobs.length; }

  /** The kit of a world, with its pieces kept. Null for a world without one. */
  kit(biomeId: string): LevelKit | null {
    const own = LEVEL_KITS[biomeId];
    if (!own) return null;
    const shelf = this.shelves.get(biomeId) ?? new Shelf(own);
    this.shelves.delete(biomeId);
    this.shelves.set(biomeId, shelf);
    if (this.shelves.size > WORLDS_KEPT) this.shelves.delete(this.shelves.keys().next().value!);
    return shelf.kit;
  }

  pieces(biomeId: string): THREE.BufferGeometry[] { return [...(this.shelves.get(biomeId)?.pieces.values() ?? [])]; }

  /** The player is about to go there: lists what its floors will need. Only the last world asked for is worked on. */
  expect(biomeId: string, fine: boolean): void {
    this.jobs = [];
    const kit = biomeId === 'biome.hearth' ? null : this.kit(biomeId);
    if (!kit) return;
    const { pieces } = this.shelves.get(biomeId)!;
    const depth = -biomeLook(biomeId).terrain.groundY;
    const list: Array<() => unknown> = [
      () => kit.wallHigh(false, fine), () => kit.wallHigh(true, fine), () => kit.wallLow(fine), () => kit.cliff(depth, fine),
      () => kit.ring(0, fine), () => kit.ring(1, fine), () => kit.obstacle(0, fine), () => kit.obstacle(1, fine), () => kit.pillar(fine), () => kit.run(fine),
      () => kit.glowDecor(fine), () => kit.scatter(fine), () => kit.door(fine), () => kit.doorThreads(fine), () => kit.raised(),
      ...Object.values(kit.boundary).map((f) => () => f(fine)),
      ...Object.values(kit.landmarks).map((f) => () => f!()),
    ];
    // Everything there already (a second look at the same portal): nothing to do.
    if (pieces.size < list.length) this.jobs = list.reverse();
  }

  /** The floor is about to be built and takes what it needs itself. */
  rest(): void { this.jobs = []; }

  /** Carves what waits until `budget` ms are spent; at least one piece per call. */
  work(budget: number, now: () => number = () => performance.now()): void {
    const start = now();
    while (this.jobs.length) {
      this.jobs.pop()!();
      if (now() - start >= budget) return;
    }
  }
}

export const PIECES = new PieceShelves();
