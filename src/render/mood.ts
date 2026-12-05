import type { RoomMood } from '../data/artDirection';

export interface MoodInputs {
  /** Type of the room the player is in, or null between rooms. */
  roomType: string | null;
  roomPhase: 'idle' | 'armed' | 'active' | 'cleared' | null;
  /** Phase of the living boss (0 when none). */
  bossPhase: number;
  /** Seconds left of the relief beat after a clear. */
  clearedTimer: number;
}

/** Room mood for the grade (art bible §2): boss > combat > relief after a clear > explore. */
export function roomMood(m: MoodInputs): RoomMood {
  if (m.roomType === null || m.roomPhase === null) return 'explore';
  if (m.roomType === 'boss' && m.roomPhase !== 'cleared') return m.bossPhase >= 3 ? 'bossPhase3' : 'boss';
  if (m.roomPhase === 'active') return 'combat';
  return m.clearedTimer > 0 ? 'cleared' : 'explore';
}
