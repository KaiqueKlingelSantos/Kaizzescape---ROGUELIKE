import type { ElementId } from './elements';

/**
 * How a common body comes undone, by the element of the blow that ended it (docs/combat-overhaul/COMBAT_ART_DIRECTION.md,
 * "Mortes por elemento"). Looks only. Bosses have endings of their own.
 */
export interface Undoing {
  /** Where it starts to go: 1 at the feet, -1 at the head, 0 everywhere at once. */
  way: number;
  /** Goes in blocks, this many a meter (0: a torn weave). */
  cells: number;
  /** Share of the time it stays whole first. */
  hold: number;
  /** Below 1 it goes fast and then lingers; above 1, late. */
  pace: number;
  /** At the end: width and height (shares of its own), how far it has risen (m) and turned (rad). */
  wide: number;
  tall: number;
  lift: number;
  turn: number;
  /** Trembles this far (m). */
  shake: number;
  /** What it leaves in the air. `share` of the sparks a death has always thrown; the rest as in `BurstOptions`. */
  dust: { share: number; shape: 'dot' | 'needle' | 'shard' | 'smoke'; speed: number; up: number; gravity: number; drag: number; life: number; size: number; inward?: number; spread: number };
}

export const UNDOING: Readonly<Record<ElementId | 'raw', Undoing>> = {
  raw: { way: 0, cells: 0, hold: 0, pace: 1, wide: 1, tall: 1, lift: 0, turn: 0, shake: 0,
    dust: { share: 0.6, shape: 'needle', speed: 2.6, up: 1.6, gravity: 5, drag: 2, life: 0.6, size: 0.3, spread: 0.3 } },
  fire: { way: 0.7, cells: 0, hold: 0, pace: 1, wide: 0.94, tall: 0.9, lift: 0, turn: 0, shake: 0,
    dust: { share: 0.7, shape: 'dot', speed: 0.9, up: 2.2, gravity: -2.5, drag: 1.6, life: 0.9, size: 0.17, spread: 0.45 } },
  ice: { way: 0, cells: 4.5, hold: 0.36, pace: 0.7, wide: 1, tall: 1, lift: 0, turn: 0, shake: 0,
    dust: { share: 0.7, shape: 'shard', speed: 2.4, up: 1.2, gravity: 11, drag: 0.8, life: 0.55, size: 0.3, spread: 0.45 } },
  lightning: { way: 0, cells: 0, hold: 0, pace: 0.45, wide: 0.9, tall: 1.06, lift: 0, turn: 0, shake: 0.07,
    dust: { share: 0.7, shape: 'needle', speed: 6, up: 0.6, gravity: 0, drag: 5, life: 0.28, size: 0.32, spread: 0.3 } },
  poison: { way: -0.75, cells: 0, hold: 0, pace: 1, wide: 1.32, tall: 0.22, lift: 0, turn: 0, shake: 0,
    dust: { share: 0.5, shape: 'dot', speed: 1, up: 1.1, gravity: 6, drag: 1, life: 0.7, size: 0.2, spread: 0.4 } },
  arcane: { way: 0.35, cells: 7, hold: 0, pace: 1, wide: 1.06, tall: 1.1, lift: 0.3, turn: 0, shake: 0,
    dust: { share: 0.6, shape: 'shard', speed: 0.7, up: 1.6, gravity: -1, drag: 1.5, life: 0.8, size: 0.2, spread: 0.45 } },
  shadow: { way: -0.5, cells: 0, hold: 0, pace: 1.2, wide: 0.55, tall: 0.12, lift: 0, turn: 0, shake: 0,
    dust: { share: 0.45, shape: 'smoke', speed: 0.6, up: 0.2, gravity: 0, drag: 1.5, life: 0.7, size: 0.5, inward: -2, spread: 0.9 } },
  light: { way: 0.5, cells: 0, hold: 0, pace: 1, wide: 0.35, tall: 1.4, lift: 0.4, turn: 0, shake: 0,
    dust: { share: 0.5, shape: 'needle', speed: 0.3, up: 3.4, gravity: 0, drag: 2, life: 0.7, size: 0.34, spread: 0.35 } },
  gravity: { way: 0, cells: 0, hold: 0, pace: 1.6, wide: 0.12, tall: 0.12, lift: 0.7, turn: 3.6, shake: 0,
    dust: { share: 0.7, shape: 'dot', speed: 0.4, up: 0, gravity: 0, drag: 0.5, life: 0.45, size: 0.18, inward: -4, spread: 1.2 } },
  blood: { way: -0.75, cells: 0, hold: 0, pace: 1, wide: 0.92, tall: 0.7, lift: 0, turn: 0, shake: 0,
    dust: { share: 0.7, shape: 'dot', speed: 2.8, up: 2.6, gravity: 12, drag: 0.4, life: 0.6, size: 0.2, spread: 0.25 } },
  nature: { way: 0.7, cells: 0, hold: 0, pace: 1.1, wide: 1.1, tall: 0.6, lift: -0.35, turn: 0, shake: 0,
    dust: { share: 0.55, shape: 'shard', speed: 0.8, up: 1.3, gravity: -0.3, drag: 1.4, life: 1.1, size: 0.18, spread: 0.55 } },
};

export const undoingOf = (el: ElementId | null): Undoing => UNDOING[el ?? 'raw'];
