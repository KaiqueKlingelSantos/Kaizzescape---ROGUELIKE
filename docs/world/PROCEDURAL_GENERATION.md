# KAIZZESCAPE — Procedural Generation (world view)

> World Evolution: how floors are generated today, and how the world work may change generation.
> Code: `src/world/dungeon.ts`, `src/world/tilemap.ts`, `src/render/composition.ts`. Tests: `tests/dungeon.test.ts`, the per-biome tests and `tests/composition.test.ts`.
> **Rule from the master prompt:** generation is not changed without tests. Every change below adds a stage or a seed stream and keeps every existing invariant.

## 1. Pipeline today

| Stage | Seed stream | What it decides |
|---|---|---|
| 1. Graph | `graph` | Critical path (4–6 combat rooms), then branches: shop, treasure, elite, event (required where possible), an optional combat room, a 50 % second treasure, an 85 % secret room (always on a rift floor) |
| 2. Embedding | `graph` | One room per 26-tile cell (no overlap possible); rectangle size per type; L-shaped corridors 3 tiles wide; the secret door becomes a `SecretWall` on the parent's side |
| 3. Population | `layout`, `encounters`, `rewards`, each from `seed + attempt × 7919` | Obstacle clusters and a hazard patch (fight rooms), spawn points (≥ 2.5 m apart, ≥ 5 m from doors), waves from the encounter budget, room rewards |
| 4. Validation | — | All rooms reachable; secret rooms only through the secret wall; ≥ 6 spawn points in fight rooms; spawns on floor; room centers free; one boss entrance; type counts; rift and Heart rules |
| Presentation plan | hash of floor seed and tile | Flagstone paths and plaza, pebbles, decor keepout at doors, grass thinning toward the center (`composition.ts`) |

Measured (`QA_WORLD_REPORT.md` §3.1): 4–5.5 ms average, p99 13–22 ms and max 38 ms per floor on the shared CPU, with 2.06 attempts on average.

**Structural finding** (W-P1-1): biomes do not enter stages 1–2. Forest, Citadel, Ruins and Void produce the same layout for a seed; only the Catacombs differ, through the size of their secret arena.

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
| Room shapes per biome (W-P1-1, W-P1-2) | New stage 2b, new stream `shape`, data table per biome | 3b (Forest only) |
| Sub-zone and landmark per room | Presentation plan only (seeded hash, no sim stream) | 3c |
| Thread caches and the Lantern Circle (sim entities) | New stream `poi` in population; new interactable kinds | 5 |
| Guiding Thread, lit exits, secret hints | Presentation only, from floor data and room state | 5–6 |
| Chunk ids for render culling | Presentation only: tiles grouped by grid cell | 3a |

## 4. Stage 2b: room shapes (design, Phase 3b)

- **Where:** after rooms and corridors are carved, before population. Only rooms whose type has an entry in the biome's shape table are touched. The pilot table holds Forest combat and elite rooms, so every other biome and room type is untouched.
- **Data:** `ROOM_SHAPES[biomeId][roomType]` holds weighted shapes. Each shape is a mask function of (w, h, rng) that returns tiles to turn into `Wall` (alcoves, notched corners) or `Obstacle` (pillars, ridges). Pilot shapes:
  - **glade:** notched corners, 2–3 tiles per corner;
  - **grove:** two lines of 1×1 trunk pillars, 3 tiles apart, kept 3 tiles from the center;
  - **ridge:** a 1-tile root ridge across the room with two 3-tile gaps;
  - **hollow:** 2–4 alcoves, 2 tiles deep, in the long walls.
- **Seed:** `streamFor(seed + attempt × 7919, 'shape')`. Because it is its own stream, `graph`, `encounters` and `rewards` draw the same numbers as before. `layout` then works on the shaped room, so obstacles and spawn points in shaped rooms change by design.
- **Safety rules:**
  - masks never touch the 3 door tiles, their 5-tile approach or a 2.5-tile radius around the center;
  - after the mask, a flood fill from each door must reach every walkable tile of the room, or the mask is reverted to the rectangle (like obstacles today);
  - spawn points are found after shaping, so invariant 4 is checked on the final room.
- **Combat impact:** pillars and ridges are cover (obstacles block projectiles and walking, `tilemap.ts`). Encounter budgets are unchanged. Spawn rules already keep enemies off the doors. Thornveil's arena (boss room) is not shaped.

**Tests to add before the stage ships** (test first, `superpowers:test-driven-development`):
1. A 10,000-seed Forest batch: every invariant holds; p99 < 50 ms; every shape drawn ≥ 15 % of shaped rooms; open share of fight rooms between 0.80 and 0.92.
2. Stream isolation: for a fixed seed, the room graph, room rectangles, waves (enemy ids) and rewards are identical with and without the shape stage.
3. Other biomes: for 500 seeds, the floor hash of Catacombs, Citadel, Ruins, Void and the Heart is unchanged by the stage.
4. Every door reaches every walkable tile of its shaped room (flood from each door).
5. Determinism: the same seed gives the same shaped floor.

## 5. Population additions (design, Phase 5)

- A `poi` stream places thread caches (0–2) in the decor band of non-boss, non-start rooms, and swaps at most one optional combat branch for the Lantern Circle (≤ 1 per floor).
- New invariants:
  - no point of interest on door approaches or the fight center;
  - caches are walkable-adjacent and reachable;
  - the Lantern Circle room is never on the critical path;
  - no point of interest inside the boss room.
- Rewards roll on a separate cache table (economy check in `LEVEL_DESIGN.md` §3).
