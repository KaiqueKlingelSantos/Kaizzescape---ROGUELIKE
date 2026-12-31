# KAIZZESCAPE — Procedural Generation (world view)

> World Evolution: how floors are generated today, and how the world work may change generation.
> Code: `src/world/dungeon.ts`, `src/world/roomShapes.ts`, `src/data/roomShapes.ts`, `src/world/tilemap.ts`, `src/render/composition.ts`. Tests: `tests/dungeon.test.ts`, `tests/room-shapes.test.ts`, the per-biome tests and `tests/composition.test.ts`.
> **Rule from the master prompt:** generation is not changed without tests. Every change below adds a stage or a seed stream and keeps every existing invariant.

## 1. Pipeline today

| Stage | Seed stream | What it decides |
|---|---|---|
| 1. Graph | `graph` | Critical path (4–6 combat rooms), then branches: shop, treasure, elite, event (required where possible), an optional combat room, a 50 % second treasure, an 85 % secret room (always on a rift floor) |
| 2. Embedding | `graph` | One room per 26-tile cell (no overlap possible); rectangle size per type; L-shaped corridors 3 tiles wide; the secret door becomes a `SecretWall` on the parent's side |
| 3. Population | `layout`, `encounters`, `rewards`, each from `seed + attempt × 7919` | Obstacle clusters and a hazard patch (fight rooms), spawn points (≥ 2.5 m apart, ≥ 5 m from doors), waves from the encounter budget, room rewards |
| 4. Validation | — | All rooms reachable; secret rooms only through the secret wall; ≥ 6 spawn points in fight rooms; spawns on floor; room centers free; one boss entrance; type counts; rift and Heart rules |
| 5. Room shapes | `shape.<room index>`, from the validated attempt's seed | On a floor that already passed validation, fight rooms, quiet rooms and arenas take a shape of their world (`ROOM_SHAPES`); obstacles, the hazard patch and spawn points are placed again, and waves keep their enemies (§4) |
| 6. Ways | `ways` | Each world's manner of walking between rooms (`WAY_STYLES`, `world/ways.ts`, §4.3) |
| Presentation plan | hash of floor seed and tile | Flagstone paths and plaza, pebbles, decor keepout at doors, grass thinning toward the center (`composition.ts`) |

Measured (`QA_WORLD_REPORT.md` §3.1): 4–5.5 ms average, p99 13–22 ms and max 38 ms per floor on the shared CPU, with 2.06 attempts on average.

**Structural finding** (W-P1-1): biomes do not enter stages 1–2, so worlds share the same graph for a seed. Since 2026-12-31 every world has its own rooms, arena and ways on top of that graph (stages 5 and 6).

## 2. Invariants (kept by every change)

1. The same seed and options give the same floor (`hashFloor` test).
2. Every room is reachable. The secret room is reachable only by breaking its wall, and no other room depends on a secret wall.
3. The boss room has exactly one entrance.
4. Fight rooms have ≥ 6 spawn points, every spawn is on walkable floor, and room centers are free.
5. Obstacles never split a room (flood check from the entry door, revert otherwise).
6. The Heart is an antechamber and an arena only. A rift floor has exactly one secret room, and it holds the rift boss.
7. Generation stays under 50 ms at p99 (skill budget), with a bounded number of attempts and a clear error after 40.

## 3. What the world work needs from generation

| Need | Kind of change | Phase |
|---|---|---|
| Room shapes per biome (W-P1-1, W-P1-2) | New stage 5 after validation, one stream per room, data table per biome (built, §4) | 3b (Forest only), **Done** |
| Sub-zone and landmark per room | Presentation plan only (seeded hash, no sim stream) | 3c |
| Thread caches and the Lantern Circle (sim entities) | New stream `poi` in population; new interactable kinds | 5 |
| Guiding Thread, lit exits, secret hints | Presentation only, from floor data and room state | 5–6 |
| Chunk ids for render culling | Presentation only: tiles grouped by grid cell | 3a |

## 4. Stage 5: room shapes (Phase 3b, built 2026-12-16)

**As built.**
- **Where:** after a floor attempt passes validation (stage 4), as a fifth stage. Stages 1–4 run exactly as before, and `{ shapes: false }` returns the floor at that point. Only rooms whose biome and type have an entry in `ROOM_SHAPES` (`src/data/roomShapes.ts`) are touched: Forest combat and elite rooms. Every other biome, room type and the Thornveil arena keep their rectangles.
- **Seed:** each room draws from its own stream, `streamFor(attemptSeed, 'shape.<room index>')`. No other stream is read or advanced, so the graph, rooms, doors, rewards, wave enemies and elite flags are those of the unshaped floor.
- **Shapes** (masks in `src/world/roomShapes.ts`, numbers in `SHAPE_RULES`):
  - **glade:** the four corners notched as quarter discs (radius 0.2 × room size, jittered, 2–4.6 tiles), as `Wall`;
  - **grove:** two lines of 1×1 trunk pillars (`Obstacle`), 3 tiles apart, set 3–4 tiles in from the walls, plus small corner notches;
  - **ridge:** a 2-tile-thick root ridge (`Obstacle`) across the room with two 3-tile gaps, set 3–5 tiles from one wall, plus small corner notches;
  - **hollow:** the walls stepped in by 2 tiles (`Wall`) except at 2–4 alcoves, 3–4 tiles wide, alternating sides.
- **Placement:** every shape is planned over its possible frames (long axis first, or both axes), offsets and phases. `planShape` keeps the candidates that preserve most of the shape's main feature after the safety rules (within 5 points of the best) and picks one with the room's stream. A ridge can therefore run along the room's short side.
- **Safety rules** (a tile the rules forbid is simply left out of the mask):
  - the rectangle only; never within 2.5 tiles of the center;
  - never in a door's approach: the strip 1–5 tiles inward from the door, 2 tiles to each side of its middle tile, or within 2.5 tiles of a door tile.
- **Order and fallback:** the four shapes are tried once each in a weighted random order, then again in that order (6 tries). A try is skipped when the rules erased too much of the shape (`minKept` 60 % of the mask, `minCore` main-feature tiles: glade 8, grove 5, ridge 8, hollow 10), when a door no longer reaches every walkable tile, or when the room then has fewer than 6 spawn points or a blocked center. After the mask, obstacles and the hazard patch (same chance, `GEN.hazardChance`) and spawn points are placed again with the room's stream, and the saved waves are reassigned to the new spawn points with their enemies and elite flags unchanged. If no try is kept, the room is restored exactly (tiles, spawn points, waves).
- **Data for presentation:** `room.shape` and `room.shapeCells` (the obstacle tiles the shape placed). The renderer dresses grove pillars as old trunk stubs and ridge tiles as roots laid along the ridge (`cellsAxis`), so they read differently from the ordinary rocks and stumps.

**Changes from the design, and why.**
- *Stage 2b before population* became *stage 5 after validation*. In a first version before population, the `layout` and `encounters` streams diverged, and attempts failed differently because of a pre-existing rejection (a hazard patch over a room center): Forest floors changed their attempt count and therefore their rooms. Running after validation keeps stages 1–4 byte-identical.
- *One `shape` stream* became one stream per room, so shaping one room cannot move another room's draws.
- *A 1-tile ridge* became 2 tiles thick: a 1-tile ridge with door cuts degenerated to a few scattered tiles in four-door rooms.
- *Masks never touch the door's 5-tile approach* is implemented as the strip above (not a 5-tile disc, which erased most shapes in small rooms).

**Tests** (`tests/room-shapes.test.ts`, 12; written before the code):
1. The table shapes only Forest combat and elite rooms, with every shape weighted.
2. Batch (`npm test` 1,000 seeds; `KZS_SHAPE_SEEDS=10000` for the full batch): every invariant holds, ≥ 6 spawn points, p99 < 50 ms, ≥ 95 % of fight rooms shaped, every shape ≥ 15 % of shaped rooms, mean open share of each shape and of all fight rooms in 0.80–0.92.
3. Stream isolation over 200 seeds: attempts, rooms, rectangles, depths, rewards, doors, wave enemy ids and elite flags equal the unshaped floor; unshaped rooms are identical tile for tile.
4. Golden digests (500 seeds each): Catacombs, Citadel, Ruins, Void, Void with rift, the Heart, and the Forest with shapes off generate exactly the floors of before the stage.
5. Every door of a shaped room reaches every walkable tile of that room (300 seeds).
6. Determinism.
7. Masks stay inside the room, keep clear of the center and of every door approach.
8. A shaped room keeps its main feature (grove ≥ 5 pillars, ridge ≥ 8 root tiles), and all four shapes appear.
9. A plan reports how much of its feature survived, and `planShape` and `shapeMask` agree.
10. `cellsAxis` gives the ridge's direction; every ridge is exactly 2 tiles thick across it, and some run along the room's short side.
11. The hazard patch mechanic is kept: the share of fight rooms with a patch is within 5 points of the unshaped floors, and patches keep ≥ 80 % of their size (shown to fail when the stage does not place the patch again).
12. Non-fight rooms are never shaped.

**Measured (10,000 Forest seeds, `KZS_SHAPE_SEEDS=10000`, 69,770 fight rooms).**

| | Share of fight rooms | Mean open share | Open share range | Obstacle tiles | Spawn points |
|---|---|---|---|---|---|
| glade | 26.5 % | 85.4 % | 75.9–92.3 % | 5.2 | 11.0 |
| grove | 22.9 % | 89.0 % | 81.3–92.8 % | 13.2 (9.0 pillars) | 10.4 |
| ridge | 24.7 % | 86.8 % | 79.7–91.0 % | 23.0 (18.5 root tiles) | 11.3 |
| hollow | 24.9 % | 82.8 % | 67.6–92.9 % | 5.4 | 11.1 |
| left a rectangle | 1.0 % | 98.8 % | 94.3–100 % | 2.3 | 6.6 |
| all fight rooms | 99.0 % shaped | 86.0 % | — | — | — |
| before the stage | — | 98.0 % | — | 5.4 | 13.3 |

- Generation per Forest floor: avg 6.48 ms, p99 17.53 ms, max 40.96 ms with shapes; 3.78 / 14.19 / 23.96 ms without (same run). The batch test passed 10/10 in 90 s.
- Hazard patches (1,000 seeds): 41.8 % of plain fight rooms and 42.3 % of shaped ones have one, 7.8 and 7.6 tiles per patch.
- Some hollow rooms fall to 67.6 % open (deep steps in a small room). The criterion is the mean per shape; the minimum is recorded for the playtest.

### 4.1 Catacomb shapes (built 2026-12-23)

Same stage, seed streams, safety rules and fallback as the Forest, with three masks of their own (`tests/catacomb-shapes.test.ts`, 8 tests, written before the code). Capture: `captures/catacomb-shapes/rooms.jpg`.

| Shape | Mask | What it changes in a fight |
|---|---|---|
| **nave** | Two mirrored rows of columns, 3 tiles apart, 3–4 from the center line. Low tomb walls fill some spans, never two in a row | Three aisles: columns break sight lines, tomb walls block a lane |
| **apse** | One end rounded like a chapel (walls), with a 3-tile altar in it | A funnel at one end, open ground at the other |
| **flooded** | Black Water from one wall toward the center, at most 6 rows, with drowned columns | Less dry ground: crossing the water is a choice |

- **The flooded crypt never forces damage.** Dry causeways lead to every door on the flooded side, a try is discarded unless every door reaches the center over dry floor, and nobody spawns in the water. It gets no second hazard patch.
- **Altar:** placed whole or not at all, and the shape prefers an end where it fits.
- **Presentation:** `room.shapePillars` separates standing columns from runs, so the renderer no longer guesses from the shape's name. Before this, any biome other than the Forest would have drawn its shapes as roots.
- **Other floors:** 400 Forest floors are identical before and after. Catacomb floors with `shapes: false` keep their golden digest.

**Measured** (3,000 seeds, 20,948 fight rooms): 99.1 % shaped; nave 32.8 %, apse 33.5 %, flooded 32.8 %; walkable share 93.6, 88.5 and 97.5 %; water covers 28.1 % of a flooded crypt; generation p99 13.5 ms. 72 % of apses hold their altar (200 seeds).

**Effect on play** (24 floors with the bot, with and without shapes): 24 of 24 floors completed both ways, 141 s and 142 s on average. Without invincibility the bot won 5.21 fights per floor both ways. The bot does not avoid water, so how the flooded crypt feels needs a person.

### 4.2 Every world (built 2026-12-31)

Design, tables and acceptance: `docs/world-map-overhaul/PROJETO.md`. Same stage, streams, safety rules and fallback. Citadel: `crosshall`, `cloister`, `siege`. Ruins: `stacks`, `rotunda`, `carrels`. Void: `islands`, `brokenring`, `torn`, cut with `Tile.Rift`: walkers stop at it, flyers, shots and sight pass, and a dash crosses it. Quiet rooms take their world's outline and their kind's composition; each boss has its own arena corners and cover. Tests: `tests/world-shapes.test.ts`.

### 4.3 Ways between rooms (built 2026-12-31)

Forest `trail` (uneven sides), Catacombs `niches`, Citadel `post` (a square halfway), Ruins `gallery` (an aisle behind crystals), Void `bridge` (sides bitten by the chasm). Always two tiles abreast, nothing within two tiles of a door, walls to other rooms and ways kept, the hidden way untouched; an invalid floor goes back to what it was. `{ ways: false }` returns the floor without them. Tests: `tests/world-ways.test.ts`.

Whole generation on this shared CPU: 11–12 ms average, p99 20–26 ms (`tests/perf.bench.test.ts`, 100 seeds per world, limit 50 ms).

## 5. Population additions (design, Phase 5)

- A `poi` stream places thread caches (0–2) in the decor band of non-boss, non-start rooms, and swaps at most one optional combat branch for the Lantern Circle (≤ 1 per floor).
- New invariants:
  - no point of interest on door approaches or the fight center;
  - caches are walkable-adjacent and reachable;
  - the Lantern Circle room is never on the critical path;
  - no point of interest inside the boss room.
- Rewards roll on a separate cache table (economy check in `LEVEL_DESIGN.md` §3).
