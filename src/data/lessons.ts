import type { Action } from '../input/input';

/** What the game teaches by playing (docs/specs/ONBOARDING.md), most urgent first: only one shows at a time. */
export type LessonId = 'move' | 'seam' | 'cast' | 'dash' | 'strike' | 'reaction' | 'loom' | 'map';

export interface LessonDef {
  id: LessonId;
  /** Keys its sentence names, in order; 'move' stands for the four movement keys or the left stick. */
  keys: ReadonlyArray<Action | 'move'>;
  /** The sentence differs with a gamepad in hand (i18n `lesson.<id>.pad`). */
  pad?: boolean;
}

export const LESSONS: readonly LessonDef[] = [
  { id: 'move', keys: ['move'] },
  { id: 'cast', keys: ['cast'], pad: true },
  { id: 'dash', keys: ['dash'] },
  { id: 'strike', keys: ['strike'] },
  { id: 'reaction', keys: [] },
  { id: 'loom', keys: ['loom'] },
  { id: 'map', keys: ['map'] },
  { id: 'seam', keys: ['interact'] },
];
export const LESSON_IDS: readonly LessonId[] = LESSONS.map((l) => l.id);

export const COACH = {
  /** Metres walked that show the player has the movement keys. */
  walk: 3,
  /** m/s above which a movement is a dash or a teleport, not a walk. */
  fastest: 12,
  casts: 3,
  /** A foe this close is one to strike (m); an announced attack this close is one to dash from. */
  strikeRange: 4.5,
  threatRange: 6,
  /** Seconds an announced attack keeps its lesson up. */
  threatTime: 1.6,
  /** Seconds the reaction's explanation stays. */
  read: 7,
  /** Pause between two lessons (s). */
  gap: 0.8,
} as const;
