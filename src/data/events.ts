import { CHEST_REWARDS, ECONOMY, ROOMS } from './balance';
import type { ElementId } from './elements';
import type { Rarity } from './sigils';

/**
 * Events: a place with options, each with its costs and effects (docs/biome-exploration/ARCHITECTURE.md §3, §6).
 * The simulation, the screen, the bot and the tests read this one list, so no cost can exist without being shown.
 * Names and sentences are in data/eventText.ts.
 */
export type EventCost =
  | { op: 'gold'; amount: number }
  /** A share of max health, taken from current health. The option is closed unless health is above the cost. */
  | { op: 'hpShare'; share: number }
  /** One sigil from the bag, picked by the player. */
  | { op: 'bagSigil' };

export type EventEffect =
  | { op: 'gold'; amount: number }
  | { op: 'healShare'; share: number }
  | { op: 'catalyst'; count: number }
  | { op: 'relicChoice'; count: number }
  /** `aboveGiven`: at least one rarity above the sigil paid as `bagSigil`. */
  | { op: 'sigilChoice'; count: number; min?: Rarity; aboveGiven?: boolean }
  /** Every room of the floor shows its sign on the map, and the wall of the secret room is marked. */
  | { op: 'readTheFloor' }
  /** The next fight is harder: the next room that seals, never the boss. */
  | { op: 'nextFight'; add: 'wave' | 'elite' }
  /** The gate this option stands at opens. */
  | { op: 'openGate' };

export interface EventOption {
  id: string;
  /** Closed unless the Loom holds something of this element. */
  needsElement?: ElementId;
  costs: readonly EventCost[];
  /** Applied at once. A consequence that comes later is an effect too, and the screen lists it. */
  effects: readonly EventEffect[];
}

export interface EventDef {
  id: string;
  /** Biomes that may draw it; empty for any. */
  biomes: readonly string[];
  /** Which model stands in the room. */
  presentation: 'shrine' | 'lampPost' | 'callingStone' | 'openWall' | 'gate';
  options: readonly EventOption[];
  /** 'run': at most once per run. 'free': may repeat on another floor. */
  repeat: 'run' | 'free';
}

const FOREST = 'biome.forgotten_forest';
/** Health paid to a root gate, as a share of max health. */
const GATE_BLOOD = 0.1;

export const EVENTS: readonly EventDef[] = [
  {
    id: 'event.shrine', biomes: [], presentation: 'shrine', repeat: 'free',
    options: [{ id: 'offer', costs: [{ op: 'hpShare', share: ROOMS.shrineHpCost }], effects: [{ op: 'relicChoice', count: 3 }] }],
  },
  {
    id: 'event.forest.lamp', biomes: [FOREST], presentation: 'lampPost', repeat: 'run',
    options: [
      { id: 'hang', costs: [{ op: 'gold', amount: ECONOMY.sigilPrice.common }], effects: [{ op: 'readTheFloor' }] },
      { id: 'coins', costs: [], effects: [{ op: 'gold', amount: CHEST_REWARDS.purseGold }, { op: 'nextFight', add: 'wave' }] },
    ],
  },
  {
    id: 'event.forest.voice', biomes: [FOREST], presentation: 'callingStone', repeat: 'run',
    options: [
      { id: 'answer', costs: [], effects: [{ op: 'sigilChoice', count: 3, min: 'rare' }, { op: 'nextFight', add: 'elite' }] },
      { id: 'give', costs: [{ op: 'hpShare', share: ROOMS.shrineHpCost }], effects: [{ op: 'catalyst', count: 1 }] },
    ],
  },
  {
    id: 'event.forest.stone', biomes: [FOREST], presentation: 'openWall', repeat: 'run',
    options: [
      { id: 'leave', costs: [{ op: 'bagSigil' }], effects: [{ op: 'sigilChoice', count: 3, aboveGiven: true }] },
      { id: 'rest', costs: [{ op: 'gold', amount: ECONOMY.healPrice }], effects: [{ op: 'healShare', share: ECONOMY.healFraction }] },
    ],
  },
  {
    id: 'event.gate.forest', biomes: [FOREST], presentation: 'gate', repeat: 'free',
    options: [
      { id: 'blood', costs: [{ op: 'hpShare', share: GATE_BLOOD }], effects: [{ op: 'openGate' }] },
      { id: 'fire', needsElement: 'fire', costs: [], effects: [{ op: 'openGate' }, { op: 'nextFight', add: 'wave' }] },
    ],
  },
];

const BY_ID = new Map(EVENTS.map((e) => [e.id, e]));

export function getEvent(id: string): EventDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`Unknown event ${id}`);
  return def;
}
