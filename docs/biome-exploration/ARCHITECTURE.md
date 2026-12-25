# Biome exploration: architecture

> Phase 2. A design, not a description of the game: **only what `VERTICAL_SLICE_PLAN.md` §7 lists as built exists**, behind a switch that is off. Facts about today are in `AUDIT.md`. The Forest's content is in `CONTENT_MATRIX.md`, the build order in `VERTICAL_SLICE_PLAN.md`.
> Line numbers are of 2026-12-24.

## 1. The idea

Three mechanisms, made to combine:

1. **Forks that rejoin.** The path splits round one fight and closes again. The player picks the fight or the room beside it.
2. **Special rooms with consent.** A risk or a challenge shows its price and prize first. It starts when the hero says so.
3. **One event engine.** An event is data: options, costs, effects. The shrine becomes its first entry.

They meet in one rule: **a way round a fight always costs something.** If the other room holds a fight that seals on entry, that fight is the cost. If it does not, roots close its far door, and roots ask for blood, or for fire and what the smoke brings.

What this gives the player: before each fork, a question with a different answer each time. Is the elite worth it? Can I spare 10 health to skip this room? Or do I burn the roots and meet a longer fight later?

## 2. What stays

| Kept as is | Why |
|---|---|
| `RoomType`, its 8 values | Map, focal pieces, objects, tests and the playtest probe read it. A special room is a type plus an id |
| Stages 1 to 6 and their streams | Biomes without a table must give the same floors as today |
| `RoomDirector` states: idle, armed, active, cleared | Special rooms use the same four |
| `lootRng` for every reward | One loot stream per run, as today |
| Attack kinds, `raiseWax`, `assignSpawns`, `rollWave` | Reused by the mini-boss and the special fights |
| Save version and contents | See §9 |

## 3. Data and types

New file `src/data/exploration.ts`:

```ts
/** Rooms that own a rule or a story. The id starts with the biome: no special room is shared. */
export type SpecialId = 'forest.kept' | 'forest.vigil' | 'forest.unfinished_wall' | 'forest.register';

/** Which optional room of the graph a special may replace. Path fights are never replaced. */
export type SlotId = 'sideFight' | 'secondTreasure' | 'elite';

export interface SpecialDef {
  id: SpecialId;
  /** The room's type once dressed: decides its map sign, objects and default behaviour. */
  type: 'combat' | 'elite' | 'event';
  /** 'entry': the doors seal as in any fight. 'consent': only when the hero uses the room's feature. 'none': no fight. */
  start: 'entry' | 'consent' | 'none';
  /** Tiles kept free of obstacles around the center. */
  clearRadius: number;
  maxPerFloor: number;
}

export interface SlotEntry { special: SpecialId | null; weight: number }

export interface ForkRules {
  /** Forks a floor may have: `short` when the path holds 4 fights, `long` when it holds more. */
  max: { short: number; long: number };
  /** Attempts during which a floor without a fork is drawn again; later attempts accept it. */
  requiredUntilAttempt: number;
  /** Least side of the room beside the path, so two doors and a focal piece fit. */
  minRoomSide: number;
}

export interface ExploreTable {
  forks: ForkRules;
  slots: Readonly<Record<SlotId, readonly SlotEntry[]>>;
  events: ReadonlyArray<{ id: string; weight: number }>;
}

/** Biomes with exploration content. A biome without a row is generated exactly as before. */
export type ExploreTables = Readonly<Record<string, ExploreTable>>;

/** Tuning of the special fights: starting values, tested by a probe before they are final. */
export interface KeptRules { waves: readonly number[] }
export interface VigilRules {
  duration: number; lamps: number; light: number; refillPerSecond: number; refillRadius: number;
  pulseEvery: number; pulseBudget: number; maxAlive: number;
}
```

New file `src/data/events.ts`:

```ts
import type { ElementId } from './elements';
import type { Rarity } from './sigils';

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
  /** `aboveGiven`: at least one rarity above the sigil paid as `bagSigil`, epic at most. */
  | { op: 'sigilChoice'; count: number; min?: Rarity; aboveGiven?: boolean }
  /** Every room of the floor shows its sign, and the wall of the secret room is marked. */
  | { op: 'readTheFloor' }
  /** Harder next fight: the next room that seals, never the boss. */
  | { op: 'nextFight'; add: 'wave' | 'elite' }
  /** The gate this option stands on turns into an open door. */
  | { op: 'openGate' };

export interface EventOption {
  id: string;
  /** Closed unless the Loom holds a sigil of this element. */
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
  /** Floors with a lower difficulty index never draw it. */
  minTier?: number;
}
```

Names and texts live in `src/data/eventText.ts`, one record per language, with the same keys. A test compares the keys.

**Why closed unions and not free functions.** The screen, the simulation, the bot and the tests all read the same list. A cost that is not in the union cannot exist, so it cannot be hidden from the player.

Additions to existing types, all optional or appended:

```ts
// src/world/dungeon.ts
interface Room { /* … */ special?: SpecialId; eventId?: string }
interface Floor { /* … */ forks?: ForkLink[] }
interface ForkLink { from: number; via: number; to: number; skips: number; gated: boolean }
interface FloorOptions { /* … */ explore?: false | { seenEvents: readonly string[] } }

// src/world/tilemap.ts, appended so no stored value moves
Tile.Gate = 9; // blocks walking, flying, projectiles and sight until it is opened

// src/sim/types.ts
type InteractableKind = /* … */ | 'feature'; // `itemId` says which: 'kept', 'vigilLamp', 'gate', 'coldLamp', 'inscription', 'event'
```

One new interactable kind, not six: `RoomDirector.interact`, the prompt and the model factory each gain one case and look at `itemId`.

## 4. Forks

### 4.1 Why one shape is enough

Rooms sit on a square grid. When the path turns a corner, rooms *i*, *i+1*, *i+2* fill three cells of a 2 × 2 square. A room in the fourth cell touches both *i* and *i+2*. Joining it to both makes a fork that skips exactly one fight.

This is the only fork used. It cannot create a dead end or a long shortcut, and its effect is always the same: one room traded for another.

### 4.2 The stage

New pure function `weaveForks(nodes, rng, rules)` in `src/world/explore.ts`. It runs between `buildGraph` (`dungeon.ts` 520) and `carveRooms` (522).

1. List the corners of the path from room 1 on. The first room and the boss are never part of a fork.
2. Shuffle them. Skip a corner that shares a room with a fork already made.
3. Look at the fourth cell:
   - an optional room other than the secret: attach it to *i* and link it to *i+2*;
   - free: move one optional room there. Never the shop or the secret;
   - the path or the secret: skip the corner.
4. Stop at `max` forks: 1 when the path has 4 fights, 2 when it has 5 or 6. **A run always meets at least 3 fights before the boss.**
5. No fork at all: draw the graph again, up to attempt 24. Measured: 1,000 of 1,000 seeds got a fork, in 17 attempts at most.

`carveRooms` then takes the links and calls the existing `carveCorridor` once more per fork, before `sealRoom`. Fork rooms are at least 13 × 13. `roomSize` still draws the same numbers.

**No room is added.** An optional room moves, so the floor does not get longer.

### 4.3 The gate

A fork is `gated` when its side room does not seal on entry: shop, chest, event, and special rooms with consent. The side room's door toward *i+2* gets `Tile.Gate`.

The hero opens it by walking up and choosing on the event screen. It is an entry of the event table like any other:

| Key | Cost | Closed when |
|---|---|---|
| Blood | 10 % of max health, from current health | Health is not above the cost |
| Fire | The next fight has one more wave: the smoke is seen | No fire sigil in the Loom, or no fight left but the boss |

**Why fire is not free.** Kaizz and Ilunë start with the Ember Sigil in the Loom (`src/data/characters.ts` 63 and 133). A free key would make every fork free for the hero most people play first.

**Why it is a choice on a screen and not a spell hitting a wall.** A stray fire bolt would otherwise bring a harder fight nobody asked for.

The gate cannot be used during a sealed fight, the same rule as `revealAt` (`rooms.ts` 641).

**Why it can never block a run.** Only the added link of a fork is ever gated. Take every gate away and the original tree is left, which stage 4 has already proved whole. A validator checks both sentences.

### 4.4 New validation rules

Added to `validateFloor` when `floor.forks` exists:

- the floor is whole with every gate shut;
- each fork skips exactly one path fight and touches neither the start nor the boss;
- at least 3 fights lie on the shortest way to the boss;
- a fork has a gate exactly when its side room does not seal on entry.

## 5. Special rooms

New function `dressRooms(floor, table, rng, seenEvents)` in `src/world/explore.ts`. It runs in `generateFloor` after validation (529) and before `shapeRooms` (530).

1. For each slot, a weighted draw from the table. `maxPerFloor` and "no two equal specials on neighbouring rooms" remove entries before the draw.
2. A special room is cleared to plain floor, gets its fixed layout, then `findSpawnPoints` and new waves from `rollWave`.
3. The same guards as the shape stage: every door reaches every tile, 6 spawn points, a free center. A failure restores the room as it was, and it stays ordinary.
4. `shapeRooms` skips rooms with `special`.
5. Each event room draws `eventId`. The weight is 0 if the event was seen in this run and does not repeat.

At play time, new file `src/sim/explore.ts` holds an `ExploreDirector`, owned by `RoomDirector`:

| Hook in `src/sim/rooms.ts` | Change |
|---|---|
| `placeStaticContent` 256 | If `room.special` or `room.eventId`, place its features and return |
| `updateRoom` 95 | A `consent` room that has not started does nothing when armed. A running special updates itself instead of counting waves |
| `seal` 129 | Called by the feature, not by the entry, for `consent` rooms |
| `spawnWave` 155 | Unchanged. `nextFight` adds to `room.waves` before the room seals |
| `clear` 177, `grantClearReward` 191 | A special grants its own reward, then calls `clear` once, so room counts and Echoes do not change |
| `interact` 368 | One case: `feature` |
| `tryRevealSecret` 620 | Unchanged. Special features are used, never hit, so no price is ever paid by accident |

**The mini-boss is data only.** It is a new row in `src/data/enemies.ts` made of attack kinds that already work for any enemy: `slam`, `summon` and `wall` (`enemyAI.ts` 336 and 448). `wall` raises 7 tiles across the hero's position for 6 s, after a line warning. In the Forest those tiles are already drawn as roots, because the kit's raised piece is `rootWall`. It spawns through the elite flag, so its Echoes, gold multiplier and `elitesKilled` count work unchanged.

## 6. Events at play time

`ExploreDirector.resolve(interactableId, optionId, pick?)`:

1. Find the option. Check every cost. If one fails, change nothing and return the reason.
2. Pay all costs, then apply all effects, in list order.
3. Mark the feature used, add the id to `run.eventsSeen`, emit `eventResolved`.

`quote(option)` returns the same costs and effects as numbers. The screen shows only what `quote` returns, so the text on screen cannot differ from the rule.

| New event in `SimEvents` | For |
|---|---|
| `featureChanged { room, id, state }` | Models: a lamp dims, a shape falls, a gate burns |
| `challenge { room, phase, timeLeft, score }` | HUD and sound. Sent on start, on each change of score, on end. Never per tick |
| `eventResolved { eventId, optionId }` | Run tracker, codex, playtest |
| `gateOpened { room, by }` | Sound, map, bot navigation |

**The shrine.** In a biome with a table it is `event.shrine` with the same price and prize. In other biomes the old code path stays until their phase. One difference: the option closes when health is not above the cost (defect D1).

## 7. Seeds and randomness

| Stream | From | Used by |
|---|---|---|
| `explore.graph` (new) | `attemptSeed` | `weaveForks` |
| `explore.rooms` (new) | `attemptSeed` | `dressRooms`: slots, layout, waves, event ids |
| `explore.play` (new) | floor seed | At play time: enemies added by `nextFight`, challenge pulses |
| `graph`, `layout`, `encounters`, `rewards`, `shape.*`, `props`, `props.rewards`, `loot`, `combat`, `ai` | as today | unchanged |

**Which seeds change, plainly:**

| Case | Result |
|---|---|
| Forest, every seed | **Changes**: rooms move, doors and rooms are new, some seeds validate on another attempt |
| Catacombs, Citadel, Ruins, Void, Void with the rift, Prison Heart, Hearth | Byte for byte the same floors |
| Forest with `explore: false` | Byte for byte the shipped floor. This keeps the present golden digest as proof |
| Later floors of a Traversal | Same layouts. **Loot rolls differ**, because the run has one loot stream and the Forest now draws from it differently |

The same seed, options and choices still give the same run. Seeds in a player's history still open; the Forest behind an old seed is a new one.

`seenEvents` is an input, like the rift flag: it comes from `RunState` in `generateRunFloor` (`floorFlow.ts` 12), so the generator stays pure. On an expedition it is always empty, so two players with one seed see one floor.

## 8. What the player sees

### 8.1 Map signs

`known()` in `src/ui/map.ts` stays. What an adjacent room draws changes:

| Sign | Rooms | Told | Not told |
|---|---|---|---|
| Danger | elite, mini-boss | The doors will seal on something strong | Which |
| Trade | shop | A shop | Its stock |
| Find | chest | A chest | Its content |
| Unknown | event, special with consent, narrative | Something waits | What |
| none | ordinary fight | A fight | Its waves |

A gated link shows a small root across it, once either end was visited. A secret never shows. After *A Lamp for the Road* its wall is marked, not the room.

Signs help every biome and touch no generation, so they ship for all six.

### 8.2 In the room

- A special room is known by its focal piece, not by an icon. `LandmarkSpec` gains `special?: SpecialId`. `planLandmarks` (`landmarks.ts` 65) uses the pieces of that id first and the pieces of the room type otherwise.
- `forest.waystone` gains `event` among its rooms, as the small fallback the audit found missing.
- The prompt names the action. Where a price or a fight follows, the screen states it before anything is paid.
- One screen, `EventScreen` in `src/ui/events.ts`, shows title, two or three sentences, and options. Each option lists costs in red and effects below. A closed option stays visible with its reason. *Walk away* is always there and focused first, as in `ShrineScreen`.
- Opening it pauses the simulation, as every screen does today (`main.ts` 917).

## 9. State and save

**No mid-run save is added, and none is needed.** A run lives in memory, as today. The present state of exploration is `RunState.eventsSeen`, room states and interactables, and it ends with the run.

One thing outlives the run: what was discovered, for the codex.

- `RunFacts` gains `discoveries?: readonly string[]`, optional like `creaturesMet`: `special.forest.register`, `event.forest.voice`, `secret.forest.lamp`. The mini-boss needs no id: the tracker already notes every creature met.
- `RunTracker` fills it from `eventResolved` and `featureChanged`. It re-attaches per floor already.
- `profile.chronicles` (save version 5, in the working tree and not committed, `src/save/save.ts` 14 and 86) gains `discoveries: string[]`. Its present lists hold bosses, creatures, wall secrets by biome and hero runs, so none of them can say which room was found.
- **There must be one migration, not two.** If version 5 has not shipped, the field joins it. If it has, version 6 adds the field as an empty list. `sanitizeChronicles` drops unknown ids on load, as it does for the other lists.

The codex keeps its rule R7: profile in, pages out. A new `Unlock` kind, `discovery`, lets `unlockMet` in `src/narrative/progress.ts` read `discoveries`. The simulation never imports the codex.

## 10. The bot

| Room | Default bot (all present tests) | Explorer bot (new option `explore: true`) |
|---|---|---|
| Fork | Walks the path. May cross an open fork room of equal length; if it seals, it fights as anywhere | Alternates path and side room |
| Gate | Not walkable, so it goes round | Pays with health above 60 % |
| Consent room | Never starts it. `feature` is not on its reward list (`autopilot.ts` 197) | Starts it above 50 % health |
| Event | Ignored | First option it can pay |
| Secret | Ignored | Strikes the wall once it is marked |

The default bot must finish every floor it finishes today. The explorer exists for soak tests and for the economy probe, which today only knows the direct run.

## 11. Performance plan

| Rule | Limit |
|---|---|
| Generation | p99 under 50 ms on 1,000 Forest seeds. The prototype gave 30.9 ms for the fork stage alone |
| Draws added in the worst special room | 12 on Low, 20 on High |
| Triangles added in the worst special room | 15k on Low, 40k on High with shadows |
| Boss arena | Nothing added |
| Memory | Special focal pieces are built only for floors that hold them, by the present landmark code |
| Garbage | No allocation per tick in a challenge: fixed arrays for lamps, simulation events only on change |
| Quality presets | Change geometry and particles, never a rule, a timer or a count |

Lamps, gate tiles and hanging shapes are instanced. The gate reuses `rootWall()`, already drawn in the Forest. `renderstats.mjs --check` gets a scene per special room.

## 12. Economy rule

The slice must not raise power. It moves rewards from rooms to choices.

| Offered per Forest floor (average) | Today | Planned, everything done perfectly |
|---|---|---|
| Choices of standard relics, chests counted by their odds | 2.26 | 2.24 |
| Choices of sigils from rooms | 2.44 | 2.69 |
| Gold compared with a full floor of about 407 | | about +4 %, at most +9 % |

How it was computed: today, elite 1.00 + shrine 1.00 + chests 1.41 × 10/94 + secret chests 0.81 × 10/74. Planned: elite or mini-boss 1.00 + shrine 0.26 + The Kept 0.37 + The Long Watch 0.38 + chests 1.14 × 10/94 + secret chests 0.81 × 10/74. Gold planned: what the replaced rooms paid (about −24) against The Kept's purse (+26), the mini-boss (+13) and slightly larger waves (+3); the lamp event's offerings can add 17 more. Room frequencies come from 1,000 prototype floors with the weights of `CONTENT_MATRIX.md`. It is arithmetic, not a played result: step 15 of the slice measures it.

The project's tolerance is ±10 % gold and no extra relics without the owner's approval. A test enforces both. Gold is close to its limit, so the purse of The Kept is the first number to lower.

## 13. Files

| New | Content |
|---|---|
| `src/data/exploration.ts`, `events.ts`, `eventText.ts` | Tables and texts |
| `src/world/explore.ts` | `weaveForks`, `dressRooms`, layouts |
| `src/sim/explore.ts` | `ExploreDirector`: features, gates, challenges, events |
| `src/ui/events.ts` | `EventScreen` |
| `src/render/features.ts` | Models of the features |
| `src/render/kits/forestSpecials.ts` | Four focal pieces |

| Changed | How much |
|---|---|
| `src/world/dungeon.ts` | Two calls, optional fields, validation rules |
| `src/world/tilemap.ts` | One tile |
| `src/sim/rooms.ts`, `run.ts`, `floorFlow.ts`, `types.ts` | The hooks of §5 |
| `src/render/level.ts` `refreshDynamic` 1134, `landmarks.ts`, `interactables.ts`, `src/data/surfaces.ts` | Gate, filter, one model case, four specs |
| `src/data/enemies.ts`, `contentText.ts` | One mini-boss and its Portuguese name |
| `src/ui/map.ts`, `hud.ts`, `i18n.ts` | Signs, prompt, challenge bar, strings |
| `src/app/main.ts` `onInteract` 539, `src/app/runTracker.ts`, `src/meta/progression.ts`, `src/save/save.ts`, `src/narrative/*`, `src/playtest/*` | **Shared with the codex and playtest work.** Small and last |

## 14. Compatibility and migration

1. The table is the switch. Remove the Forest row and the shipped game returns.
2. `explore: false` stays as a tested option, as `shapes: false` is today.
3. Existing golden digests keep their numbers. The Forest tests that compare with the old floor add `explore: false`. A new digest locks the new Forest, with date and reason.
4. Achievements keep their facts: `secretsFound`, `shrinesAccepted` (from `eventResolved` of the shrine), `flawlessRooms`.
5. The playtest probe reads `it.kind === 'shrine'` (`src/playtest/worldProbe.ts` 107). It needs `eventResolved` as a second source, or it will miss Forest shrines.
6. Another biome joins by adding a row, its focal pieces and its texts. No generator change.

## 15. Cut, and why

| Cut | Why |
|---|---|
| Curse removal | No way to lose a relic exists, and only 6 cursed relics do. Worth its own spec with a sanctuary |
| Selling to the merchant, rare merchants | Changes the economy of all biomes. Not needed to make routes matter |
| Costs in *max* health | Needs a lasting penalty, its display and its balance. Current health already asks the question |
| Keys and locked chests | A key is a gate with an errand. The gate and the cold lamps do that job |
| Gates and shapes opened by hitting them | A price must never be paid by accident |
| Pushable blocks, obstacle courses | Need physics and a new camera reading. High risk on small screens |
| No-damage rooms | `flawlessRooms` already rewards it as an achievement. As a room it punishes a single slip |
| Shortcuts over two fights | Possible on 14 % of prototype floors. Skips too much of the build |
| Loops between two side rooms | Possible on 85 % of floors, but they skip nothing, so they offer no decision |
| Memory between runs ("you saw this event last time") | One seed would give two players two floors |
| Events for one hero | After every biome has its own events |

## 16. Risks

| Risk | Answer |
|---|---|
| Players always take the way without a fight | The gate has a price, and the skipped fight had a reward. Measured in playtest: share of forks taken each way |
| A fork is taken, then the fight too, for both rewards | Allowed. It is the full exploration of today, and the budget above assumes it |
| The Long Watch is too hard on a gamepad | Tuned by probe and people. Losing it costs nothing |
| Other engineers edit the same files | Shared files come last, one step each |
| A special room looks like an ordinary one with a prop | Its focal piece is a condition to finish its step, with captures |
