# Biome exploration: audit of the present state

> Date: 2026-12-24. Phase 1. Read from the working tree, which other engineers are editing: function names are the stable reference, line numbers are those of that day.
> Nothing in this file is a plan. The plan is in `ARCHITECTURE.md`.

## 1. Findings in short

1. **A floor has no route to choose.** The graph is a tree. Every optional room is a dead end one step off the path. No fork rejoins, on any of 500 floors per biome.
2. **The path to the boss is 4 to 6 combat rooms in a row, always.** None can be avoided or swapped.
3. **The player cannot see a choice.** The map draws a neighbouring room as an unlabelled dashed box. The type shows only after entering.
4. **There is one event in the whole game**, the Blood-root Shrine. It stands on every floor of every full biome.
5. **All biomes share one graph.** On the same seed the Citadel and the Ruins have the same tile map, tile for tile (1,000 of 1,000 seeds).
6. **Combat rooms have one rule**: two waves, then a reward. There is no survival, objective, optional wave or mini-boss.
7. **Secrets exist but are hard to see.** 79 % of floors hide one behind a wall that differs from its neighbours only by a faint glow (emissive 0.12).
8. **The base is good to build on**: named seed streams, a validation stage, data tables per biome, a pure simulation, landmarks chosen by room type, a working budget check.

## 2. System table

| System | What works today | To improve | To build | Files |
|---|---|---|---|---|
| Room graph | Path of 4–6 fights, required shop, treasure and elite, optional event, fight, second treasure, secret | Tree only; the same slate in every biome | Forks that rejoin | `src/world/dungeon.ts` `buildGraph` 125–164 |
| Carving | 26-tile cells, L corridors 3 wide, sealed door sides | Fork rooms are small for two doors and a focal piece | A second corridor per fork | `carveRooms` 183, `carveCorridor` 237, `sealRoom` 233 |
| Validation | Reachability, spawn points, one boss door, room counts | Knows nothing about forks | Fork and gate rules | `validateFloor` 468 |
| Room shapes | 4 for the Forest, 3 for the Catacombs | None for Citadel, Ruins, Void | Out of scope here | `shapeRooms` 549, `src/data/roomShapes.ts` |
| Combat rooms | 2 waves (55 % / 45 % of a budget of 6 + 2.4 × depth); reward from sigil, sigil, gold, gold, heal | One rule for all | Special fights | `populate` 410, `encounterBudget` 363 |
| Elite room | One elite (HP × 2.6) with a wave; choice of 3 relics | Same everywhere | Mini-boss variant | `populate` 424–428, `ELITE_AFFIX` in `src/data/enemies.ts` 591 |
| Treasure | A chest: sigil, relic, purse, catalyst or Echo cache, plus 25 gold | No choice, no guard, no curse | Risk room | `RoomDirector.openChest` 487, `CHEST_REWARDS` in `src/data/balance.ts` 114 |
| Shop | 3 sigils, 1 relic, 1 heal, Fusion Loom | No selling, no reroll | Not in the slice | `placeStaticContent` 286–300, `buy` 529 |
| Event | One shrine: 15 % of max HP, paid from current HP, for 1 of 3 relics | See defect D1 | Event system | `acceptShrine` 415, `ShrineScreen` in `src/ui/menus.ts` 530 |
| Secret room | Breakable wall, chest and 2 cursed relics; the Wax Twins in the Catacombs, Your Echo in the open rift | Hint almost invisible | Multi-step secret | `tryRevealSecret` 620, `revealAt` 635, `secretMat` in `src/render/level.ts` 291 |
| Objects | 5 biomes × 3 destructible kinds, up to 32 per floor, seeded | None opens a way or takes part in a goal | Gate, lamp, inscription, hanging shape | `src/world/props.ts`, `src/sim/props.ts`, `src/data/props.ts` |
| Changing arena | Temporary walls that never rise under an actor; hazards with warning | Used by bosses only | Reuse in one mini-boss | `raiseWax` 92, `lowerWax` 121 in `src/sim/arena.ts` |
| Map | Visited, adjacent, hidden; boss always marked | Adjacent rooms carry no information | Signs | `known` and `drawMap` in `src/ui/map.ts` |
| Focal pieces | One or more per room type and biome (11 in each full biome, 4 in the Heart) | A special room cannot ask for its own | Filter by special room | `planLandmarks` in `src/render/landmarks.ts`, `LANDMARKS` in `src/data/surfaces.ts` |
| Run state | Gold, bag, Loom, relics, boons, catalysts | No history of events, no way to lose a relic | Event history | `src/sim/run.ts` |
| Save | Profile only, version 5 in the working tree (4 when the audit began). A run cannot be suspended | Nothing to change for exploration inside a run | Discoveries for the codex | `src/save/save.ts` 14 |
| Test bot | Clears floors on the path, takes choices | Never uses a shop, a shrine or a Loom; breaks no secret | Explorer mode | `src/dev/autopilot.ts` 189–214 |
| Codex | Prototype, added after the audit began and not committed: the Forest's and Orin's chapters. Pages open from bosses, creatures, wall secrets, relics and hero runs | No fact says which room or event was found | Facts for its pages | `src/narrative/progress.ts`, `docs/chronicles/CHRONICLES_SPEC.md` |
| Playtest recorder | Built and tested, not wired into the game. Records rooms by type, offers and damage | Knows no fork, event option or special room | Those three facts | `src/playtest/worldProbe.ts`, `docs/playtest/INTEGRATION.md` |

## 3. Measurements

**Method.** Temporary Vitest probes, deleted afterwards. They called the real `generateFloor`. 500 seeds per biome, seed *i* = *i* × 2654435761 (the formula of `tests/room-shapes.test.ts`). Shapes on. Node, one worker, 4 shared cores: times are indicative, counts are exact.

### 3.1 The floor

| Measure | Five full biomes | Prison Heart |
|---|---|---|
| Rooms per floor | 13.2 on average, 11 to 15 | 2 |
| Rooms on the path, start and boss included | 7.0 (6 on 169 floors, 7 on 161, 8 on 170) | 2 |
| Rooms that must be crossed | 7.0, the whole path | 2 |
| Share of rooms that can be skipped | 47 %, all of them dead ends | 0 % |
| Forks that rejoin | **0 on 500 floors** | 0 |
| Dead-end rooms, secret included | 6.2 | 0 |
| Path rooms with a visible side door | 4.0 | 0 |
| Longest streak of plain combat on the path | 5.0 on average; 4, 5 or 6, equal to the path length | 0 |
| Events per floor | exactly 1 on every floor | 0 |
| Different events a run can show | **1** | 0 |
| Floors with a secret room | 79.4 % (100 % with the Void rift open) | 0 % |
| Different room slates (sorted list of types) | 12 | 1 |
| Generation attempts | 1.9 on average, 12 at most | 1 |

Four more facts from the same run:

- Of the fight rooms on the path, 20 % have no side door, 51 % have one, 29 % have two (secrets not counted).
- The five full biomes gave identical counts in every row, because biomes do not enter the graph stage.
- Secret walls stand on all four sides. In the Forest 45 % are on the south or east side, where the camera sees the low cut-away wall rather than the tall far one.
- Generation in the Forest took 12.2 ms on average, 41.2 ms at p99, on the loaded machine.

### 3.2 Room mix

| Type | Per floor | Share | Share without start and boss | Owner's hypothesis |
|---|---|---|---|---|
| Combat | 6.00 | 45.4 % | 53.5 % | 40–50 % |
| Elite | 1.00 | 7.6 % | 8.9 % | counted with combat or challenges |
| Challenge, exploration | 0 | 0 % | 0 % | 15–20 % |
| Event | 1.00 | 7.6 % | 8.9 % | 10–15 % with narrative |
| Narrative | 0 | 0 % | 0 % | |
| Treasure and shop | 2.41 | 18.3 % | 21.5 % | 10–15 % with sanctuary |
| Secret | 0.79 | 6.0 % | 7.1 % | 5–10 % |
| Start, boss | 2.00 | 15.1 % | | |

### 3.3 What a direct run sees

16 Forest expeditions, bot in god mode, critical path only. **A bot is not a player**: use this only for proportions.

| Measure | Average |
|---|---|
| Rooms visited | 6.8 of 13.2 |
| Time in room fights | 32 s |
| Time in the boss fight | 52 s |
| All other time | 20 s |
| Gold at the end | 264 |
| Relics held | 0.06 |

The bot reaches the boss after four to six near-identical rooms and finds almost no relics. Everything that makes a build is in the side rooms, and the map does not say so.

### 3.4 Can forks be built on this grid?

A prototype of the design in `ARCHITECTURE.md` §4 was run on a patched copy of the generator outside the project. With the new stage off, the copy gave the shipped floors (100 of 100 seeds).

| Measure (1,000 Forest seeds) | Shipped graph | With the fork stage |
|---|---|---|
| Floors with at least one fork | 0 % | **100 %** (896 with one, 104 with two) |
| Rooms that must be crossed | 7.0 | 6.0 |
| Share of rooms that can be skipped | 47 % | 55 % |
| Fewest fights before the boss | 4 to 6 | 3 (21 %), 4 (35 %), 5 (34 %), 6 (10 %) |
| Rooms per floor | 13.2 | 13.3 |
| Generation attempts, average and maximum | 1.9 and 12 (500 seeds) | 3.2 and 17 |
| Generation time, average and p99 | 12.2 and 41.2 ms | 10.5 and 30.9 ms |
| Floors that broke a validation rule | 0 | 0 |

The two time columns come from different moments on a busy machine. They show that the stage stays under the 50 ms limit, not that it is faster.

**One problem found.** Small fork rooms often have no wall left for a focal piece: only 69 % of treasures, 81 % of events and 82 % of shops got one. With fork rooms at least 13 × 13 every type reached 100 % except events (79 %), because the Forest's event pieces are wide and have no small fallback.

## 4. Defects seen on the way

| # | Finding | Where | Severity |
|---|---|---|---|
| D1 | The shrine's price is not honest at low health. It takes `max(1, hp − cost)`, so at 1 HP the relic is free, while the screen still says "Offer 15 health" | `acceptShrine` 420 | Medium: rewards playing at death's door |
| D2 | The map legend lists elite, treasure, shop and event, but shows them only after the visit | `src/ui/map.ts` | Medium |
| D3 | The secret wall's hint is one emissive value. No sound or particle marks it | `src/render/level.ts` 291 | Medium |

No fix was made: this phase changes no code.

## 5. What documents claim and the code does not do

| Document | Claim | Code |
|---|---|---|
| `GDD.md` 15 | "path choices" as a pillar | One path; side rooms are dead ends without a label |
| `GDD.md` 140 | The event is a branch among "probabilistic" ones | Optional in code, yet present on 500 of 500 floors |
| `GDD.md` 146 | "trade 15% max HP for a relic" | Costs 15 % *of* max HP from current HP. Max HP never changes |
| `world/LEVEL_DESIGN.md` 13 | The shrine gives a *sigil* choice | Three relics |
| `world/LEVEL_DESIGN.md` §3 | Thread caches, Lantern Circle, Guiding Thread, fallen-warden piece | Proposals. None is in code |
| `world/BIOME_IDENTITY.md` §2 | A rare element per biome | Marked as proposal there; not in code |
| `BIOME_IDENTITY.md` §1 | "Things to interact with inside a room: none" | Out of date: five biomes now have objects |
| `data/biomes.ts` lore | The Sovereign waits in the Void | He is in the Prison Heart. The text is on no screen |
| `studio/QUALITY_GATES.md` §3 | Triangle limits 60k / 90k / 140k | `src/data/quality.ts` enforces 220k / 340k / 500k |
| `GDD.md` §3 | The Hearth loop is "planned" | It is built |

## 6. Mobile and performance limits

| Limit | Value | Source |
|---|---|---|
| Draw calls per frame | Low 180, Medium 195, High 280 | `src/data/quality.ts` `DRAW_BUDGET` |
| Triangles per frame | Low 220k, Medium 340k, High 500k | same file, `TRIANGLE_BUDGET` |
| Floor generation | p99 under 50 ms | `tests/room-shapes.test.ts` |
| Garbage in combat | none per tick | project gate |

Headroom, from `docs/visual-overhaul/RENDER_BUDGET.md` (not measured again here):

| Scene | Low | Medium | High |
|---|---|---|---|
| Forest, 10 enemies | 85 draws, 140k | 103 draws, 277k | 147 draws, 412k |
| Forest boss, phase 3 | | | 101 draws, **494k of 500k** |
| Void, 10 enemies | 152 draws of 180 | 167 of 195 | |

What follows from it:

- **Nothing may be added to the Forest boss arena.**
- A special room in the Forest may add about 60k triangles on Medium and High and stay under the limit. The plan asks for far less.
- The Void has 28 draws left on Low. Its special rooms must reuse instanced pieces.
- **The game has no touch input** (`docs/world/MOBILE_WORLD_OPTIMIZATION.md`). A phone cannot play it today. "Works on mobile" here means screens and draw cost, not controls. Touch controls are a separate project.
- No frame time on a real GPU, Steam Deck or phone has ever been measured.

## 7. Tests that lock the present behaviour

| Test | What it locks |
|---|---|
| `tests/room-shapes.test.ts` `GOLDEN` (69) | A digest of 500 floors for each biome, the Forest with shapes off |
| `tests/catacomb-shapes.test.ts` | 400 Forest floors, and the Catacombs with shapes off |
| `tests/dungeon.test.ts` | Invariants on 500 seeds; rooms open only at doors |
| `tests/props.test.ts` and the biome prop tests | Gold and heals from objects per floor |
| `tests/landmarks.test.ts`, `tests/composition.test.ts` | Focal pieces and paths on the floor |
| `tests/simulation.test.ts`, `tests/floor-flow.test.ts` | The bot reaches the boss; same seed, same result |

Run on this date, unchanged code: `dungeon`, `room-shapes`, `landmarks`, `rooms` and `catacomb-shapes`: 5 files, 71 tests passed. The rest of the suite, the build and the e2e scripts were **not** run for this audit.

## 8. Not verified

- No person played the game for this audit. Statements about feeling are deductions from structure.
- The visibility of the secret wall was read from code, not judged from a capture.
- Gold and object budgets are quoted from `docs/world/REWARD_TABLES.md` and the probe of 16 bot runs; no full-exploration run was measured.
