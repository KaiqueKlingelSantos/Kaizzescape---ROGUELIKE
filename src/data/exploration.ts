/**
 * Biome exploration (docs/biome-exploration/ARCHITECTURE.md): which biomes get forks in their path, root gates and
 * events, and with what weights. A biome without a row is generated exactly as before.
 */
export interface ForkRules {
  /** Forks a floor may have: `short` when the path holds fewer than `longPath` fights, `long` from there on. */
  max: { short: number; long: number };
  longPath: number;
  /** Attempts during which a floor without a fork is drawn again; later attempts accept it. */
  requiredUntilAttempt: number;
  /** Least side of the room beside the path, so two doors and a focal piece fit. */
  minRoomSide: number;
  /** Fights the shortest way to the boss always holds. */
  minFights: number;
}

export interface ExploreTable {
  forks: ForkRules;
  /** What waits in an event room, weighted. */
  events: ReadonlyArray<{ id: string; weight: number }>;
  /** The event of a closed gate. */
  gate: string;
}

/**
 * The switch. While false, the game generates the shipped floors; `?debug=1&explore=1` turns exploration on for one
 * session, and a build made with `VITE_EXPLORE=1` has it on (docs/biome-exploration/HOW_TO_PLAY.md).
 */
export const EXPLORE_DEFAULT: boolean = import.meta.env?.VITE_EXPLORE === '1';

export const EXPLORE: Readonly<Record<string, ExploreTable>> = {
  'biome.forgotten_forest': {
    forks: { max: { short: 1, long: 2 }, longPath: 5, requiredUntilAttempt: 24, minRoomSide: 13, minFights: 3 },
    events: [
      { id: 'event.shrine', weight: 28 },
      { id: 'event.forest.lamp', weight: 24 },
      { id: 'event.forest.voice', weight: 24 },
      { id: 'event.forest.stone', weight: 24 },
    ],
    gate: 'event.gate.forest',
  },
};
