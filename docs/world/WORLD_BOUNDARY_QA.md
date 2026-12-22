# KAIZZESCAPE — World Boundary QA

Status: measured 2026-12-17 (images, renderer counts, soak) and 2026-12-22 (CPU times, final code) on the production bundle in this container (headless Chromium, software WebGL).
What this covers: the acceptance criteria A1–A9 of `WORLD_BOUNDARY_SYSTEM.md` §4, before and after, on the six run
floors and the Weavers' Hearth. Every number below was measured; estimates and judgments are marked as such.
Nothing was measured on a phone, the Steam Deck or any real GPU.

## 1. Method

**Boundary probe (`node e2e/boundary-probe.mjs`, committed).** Serves a build with `vite preview`, opens each floor
with seed 8919 and the authored Kaizz, freezes the simulation, hides the HUD, and captures 6 positions per floor:

- the start room, centred;
- the room nearest each map edge (W, N, E, S), with the hero 1.5 tiles inside its outer wall. When that point is a
  wall tile (shaped rooms, and the Hearth's plaza inside its larger room box), the probe walks it toward the room
  centre onto the nearest reachable tile and one tile further in, so every capture is a place the player can stand;
- the boss room's far corner (run floors only; the Hearth has no boss room).

Aspects: 16:9 (1280×720), 16:10 (1280×800), 21:9 (1680×720), device scale 1. Presets: Medium on all three aspects,
Low at 16:9 (`--preset`). Metrics, computed on the final image:

| Metric | Definition | Criterion |
|---|---|---|
| Near-black share | pixels whose 8-bit max channel is ≤ 20 | A1: mean over the 6 positions ≤ 15 % per floor and aspect |
| Largest near-black region | the largest 4-connected blob of 16 px cells that are ≥ 90 % pixels at max channel ≤ 32 | A1: ≤ 10 % of the screen in every capture |
| Floor / boundary (A8) | median relative luminance (5×5 px mean, linear) of points projected from room-floor tiles (h = 0) ÷ the same for wall tiles 4+ tiles from walkable space (projected at h = −2, the ground's depth) | ≥ 1.5 in every capture |

`--check` exits 1 if any floor and aspect misses A1 or A8. Results go to `e2e/artifacts/boundary/<label>/`
(captures and `results.json`, not committed); the before/after sheets are in `docs/world/captures/wb/`.

**Baseline.** The same positions, seed and metrics on commit `85d2015` (before this work), captured with the first
version of the probe; that build has no `wallDepth` hook, so A8 could not be measured there. The Hearth was not in
the baseline run.

**Performance.** `node e2e/renderstats.mjs --check` (draw calls, triangles, programs, geometries, textures per
scene and preset, against `DRAW_BUDGET`), before (a worktree at `85d2015`) and after; `node e2e/worldtour.mjs` (every
room type of every run floor, quiet, Medium and Low), before and after; `npm run world:baseline` (Node: `LevelView`
build time, static triangles in the camera's view), before and after; `npm run bench`; `node e2e/soak.mjs --hearth`.
A scratch Node measurement (not committed) timed `planBoundary` and `buildBoundaryMeshes` per preset.

## 2. What changed

| Area | Files |
|---|---|
| Boundary data (kits, margin, density, preset rule) | `src/data/boundary.ts` (new) |
| Planner (distance field, lattice, occlusion rule, shading) | `src/render/boundary.ts` (new) |
| View (one instanced draw per kind, LOD 1 on Low) | `src/render/boundaryView.ts` (new) |
| Ground plane reach and shading, wiring, quality | `src/render/level.ts`, `src/render/worldView.ts` |
| Grade order (lift after contrast) | `src/render/finalPass.ts` |
| Atmosphere tokens and the boundary value band (replaces the void band) | `src/data/artDirection.ts` |
| Probe hooks (debug only) | `src/render/renderer.ts` (`toScreen`), `src/app/main.ts`, `src/dev/stage.ts` (`wallDepth`) |
| Tests | `tests/boundary.test.ts` (new, 16), `tests/lighting.test.ts`, `tests/art-direction.test.ts` |
| QA tool | `e2e/boundary-probe.mjs` (new) |

Not changed: anything under `src/sim` or `src/world` (simulation, collision, navigation, generation). The golden floor
digests in `npm test` are unchanged.

## 3. Baseline (before, Medium, seed 8919)

| Floor | 16:9 mean / max | 16:10 mean / max | 21:9 mean / max | Largest region (16:9 / 16:10 / 21:9) |
|---|---|---|---|---|
| Forgotten Forest | 34.5 / 46.9 % | 32.4 / 44.3 % | 38.5 / 52.2 % | 61.3 / 58.1 / 69.5 % |
| Abyssal Catacombs | 51.7 / 66.8 % | 49.2 / 64.0 % | 57.7 / 74.1 % | 59.2 / 55.9 / 68.1 % |
| Crimson Citadel | 50.5 / 66.1 % | 47.9 / 63.3 % | 56.7 / 73.6 % | 62.9 / 60.5 / 71.2 % |
| Arcane Ruins | 12.7 / 17.6 % | 12.6 / 17.5 % | 13.3 / 17.9 % | 55.9 / 53.2 / 63.2 % |
| Void Dimension | 62.5 / 76.0 % | 60.5 / 73.6 % | 66.6 / 81.4 % | 71.2 / 67.8 / 77.8 % |
| Prison Heart | 53.3 / 67.6 % | 51.3 / 65.8 % | 57.8 / 71.6 % | 60.3 / 58.3 / 65.8 % |

Every floor failed A1 (largest region 53–78 % against ≤ 10 %). The Ruins passed the mean only because its navy void
sits just above the threshold of 20; its dark regions at ≤ 32 still cover more than half the screen.

## 4. Results (after)

### 4.1 Medium, three aspects (`--label final-medium --preset medium --check`: passed, 0 page errors)

| Floor | Mean near-black 16:9 / 16:10 / 21:9 | Max | Largest region (max) | Floor / boundary (min) |
|---|---|---|---|---|
| Forgotten Forest | 14.4 / 14.1 / 14.7 % | 17.6 % | 2.2 % | 1.71 |
| Abyssal Catacombs | 7.3 / 7.3 / 7.1 % | 8.9 % | 0.9 % | 1.58 |
| Crimson Citadel | 13.4 / 13.4 / 14.5 % | 17.5 % | 1.8 % | 1.63 |
| Arcane Ruins | 5.1 / 5.3 / 4.6 % | 7.6 % | 0.6 % | 1.75 |
| Void Dimension | 6.8 / 7.2 / 6.0 % | 8.6 % | 1.7 % | 1.93 |
| Prison Heart | 14.9 / 14.8 / 15.0 % | 18.4 % | 3.7 % | 1.80 |
| Weavers' Hearth | 12.7 / 11.9 / 14.4 % | 16.7 % | 9.2 % | 1.72 |

The near-black that remains is the dark side of the plateau walls, the shadow strips under the cliffs and the
vignette corners: designed values, not void. Single captures reach 16–18 %; the criterion is the mean, and no single
dark region is larger than 9.2 % of the screen (the Hearth's west edge, where the night clearing is widest).

### 4.2 Low, 16:9 (`--label final-low --preset low --check`: 2 failures, 0 page errors)

| Floor | Mean / max near-black | Largest region | Floor / boundary (min) |
|---|---|---|---|
| Forgotten Forest | 12.3 / 15.3 % | 1.6 % | 1.62 |
| Abyssal Catacombs | 5.9 / 7.5 % | 0.7 % | **1.07** (boss corner) |
| Crimson Citadel | 11.0 / 14.0 % | 1.2 % | **1.08** (boss corner) |
| Arcane Ruins | 4.7 / 6.2 % | 0.3 % | 1.60 |
| Void Dimension | 6.4 / 8.2 % | 1.8 % | 1.93 |
| Prison Heart | 12.8 / 16.6 % | 4.0 % | 1.66 |
| Weavers' Hearth | 10.9 / 12.5 % | 7.6 % | 1.76 |

**The two A8 misses on Low.** In both boss corners the room floor measures the same as on Medium (Catacombs
0.0153 vs 0.0158), but the boundary points read brighter (0.0144 vs 0.0099). Those points fall among the dense ring
pillars that existed before this work (`buildWalls`), whose pale tops are lit on Low without the shadows that darken
the ground between them on Medium (seen in the Low sheet, last two images). The boundary kit itself is darker
than those tops. Not fixed here, because the fix belongs to the ring props (W-P2-2: the ring is one prop kind on half
the wall tiles), not to the boundary: options are darker ring tops on Low or the ring's own density on Low. Tracked
in §6.

### 4.3 Validation table

| Map | Biome | Problem origin | Solution | Visual result (measured, Medium / Low) | Performance result (measured) | Tests |
|---|---|---|---|---|---|---|
| Run floor 1 | Forgotten Forest (pilot) | Ground plane in the void band, near-black fog, lift cancelled by contrast, ring only 2–3 tiles out, ground 24 m past the map | Grade order; lifted fog, mist and ground tokens under the new boundary band; ground to 32 m, shaded and uneven; kit of 7 kinds (pines, broad crowns, snags, boulders, bushes, logs, glowcaps) | Near-black 34.5 → 14.4 % (16:9); largest region 61.3 → 1.7 %; floor/boundary ≥ 1.71; Low 12.3 %, ≥ 1.62 | Draws +4 Low, +7 Medium/High (10 enemies: 108 of 195 on Medium); triangles there 37k → 62k; floor build 91.8 → 125.4 ms | boundary (16), lighting, art-direction; probe A1/A8 |
| Run floor 2 | Abyssal Catacombs | Same causes; the darkest fog (near-black navy) | Same fixes; kit of 5 (rock walls, stalagmites, scree, fissures, crystals) | 51.7 → 7.3 %; 59.2 → 0.9 %; ≥ 1.58; Low 5.9 %, **1.07** (§4.2) | +3 / +5 draws (139 of 195); 46k → 62k; build 79.1 → 96.4 ms | same |
| Run floor 3 | Crimson Citadel | Same causes; near-black red-brown fog | Same fixes; kit of 5 (ramparts, towers, rubble, stairs, embers); tone 1.6 | 50.5 → 13.4 %; 62.9 → 1.5 %; ≥ 1.63; Low 11.0 %, **1.08** (§4.2) | +3 / +5 draws (137 of 195); 46k → 56k; build 79.4 → 96.7 ms | same |
| Run floor 4 | Arcane Ruins | Navy void just above the threshold; large dark regions | Same fixes; kit of 6 (columns, arches, statues, blocks, ivy, crystals) | 12.7 → 5.1 %; 55.9 → 0.3 %; ≥ 1.75; Low 4.7 %, ≥ 1.60 | +3 / +6 draws (153 of 195, the busiest scene); 46k → 57k; build 78.4 → 97.2 ms | same |
| Run floor 5 | Void Dimension | The darkest floor (62.5 %) | Same fixes; kit of 4 (floating islands, monoliths, debris, motes) | 62.5 → 6.8 %; 71.2 → 1.7 %; ≥ 1.93; Low 6.4 %, ≥ 1.93 | +4 draws (147 of 195); 41k → 53k; build 78.6 → 103.6 ms | same |
| Run floor 6 | Prison Heart | Same causes | Same fixes; kit of 5 (loom frames, chain pillars, cages, tangles, wisps); tone 1.45 | 53.3 → 14.9 %; 60.3 → 3.7 %; ≥ 1.80; Low 12.8 %, ≥ 1.66 | +3 / +5 draws (81 of 195); 60k → 75k (boss); build 18.7 → 25.0 ms | same |
| Hub | Weavers' Hearth | Same terrain path as the run floors (not in the baseline run) | Same fixes; kit of 5 (elms, cypresses, standing stones, hedges, fireflies) | 12.7 % (16:9), 14.4 % (21:9); largest region ≤ 9.2 %; ≥ 1.72; Low 10.9 %, ≥ 1.76 | +3 / +5 draws (51 of 195); 25–30k → 67–74k | same; Hearth flow in `npm run e2e` |

### 4.4 Acceptance criteria

| # | Criterion | Result |
|---|---|---|
| A1 | No accidental black (Medium, 3 aspects) | **Met** on all 7 floors (§4.1) |
| A2 | Coverage past the camera footprint at 21:9 with look-ahead and shake | **Met** (unit test from `ISO`: the ground and the boundary reach 32 m, the footprint needs 28 m at 21:9) |
| A3 | Gameplay: no piece at d < 2, nothing hides walkable space, sim and generation untouched | **Met** (unit tests per floor; golden digests unchanged; no file under `src/sim` or `src/world` changed) |
| A4 | Determinism; lower presets place a subset | **Met** (unit tests) |
| A5 | Identity: each floor its own kit (≥ 3 kinds, unique ids, a silhouette and a transition kind) | **Met** by test; the owner's judgment is A9 |
| A6 | Performance: draws within budget, triangles and build time measured, soak | **Met**: every scene inside `DRAW_BUDGET`; soak OK; one-time build cost +6 to +34 ms per floor, measured (§5.2). The device frame time is not measured |
| A7 | Low meets A1 at 16:9 | **Met** (§4.2) |
| A8 | Floor ≥ 1.5 × boundary | **Met on Medium** (all floors, 3 aspects); **missed on Low** in two boss corners, caused by the existing ring pillars (§4.2) |
| A9 | Owner review of the before/after sheets | **Pending (owner)**: `docs/world/captures/wb/` |

## 5. Performance (before → after)

All budgets hold: draws ≤ 180 on Low, 195 on Medium, 280 on High and Ultra.

### 5.1 Renderer counts (`renderstats.mjs --check`: RENDER CHECK OK on every floor)

Each cell is draws, then whole-frame triangles, before → after.

| Floor, scene | Low | Medium | High |
|---|---|---|---|
| Forest, empty | 23 → 27, 27k → 36k | 36 → 43, 27k → 54k | 48 → 55, 38k → 69k |
| Forest, 10 enemies + multishot | 88 → 92, 37k → 45k | 101 → 108, 37k → 62k | 148 → 155, 51k → 80k |
| Forest, boss phase 3 | 55 → 59, 39k → 46k | 68 → 75, 39k → 59k | 85 → 92, 49k → 75k |
| Catacombs, 10 enemies | 121 → 124, 46k → 53k | 134 → 139, 46k → 62k | 189 → 194, 59k → 82k |
| Citadel, 10 enemies | 119 → 122, 46k → 52k | 132 → 137, 46k → 56k | 187 → 192, 57k → 69k |
| Ruins, 10 enemies (busiest) | 134 → 137, 46k → 50k | 147 → 153, 46k → 57k | 205 → 211, 57k → 71k |
| Void, 10 enemies | 130 → 134, 41k → 48k | 143 → 147, 41k → 53k | 197 → 201, 53k → 67k |
| Prison Heart, boss phase 3 | 63 → 66, 60k → 69k | 76 → 81, 60k → 75k | 105 → 110, 95k → 115k |
| Hearth, stations | 24–33 → 27–36, 25–29k → 35–38k | 37–46 → 42–51, 25–30k → 67–74k | 48–57 → 53–62, 37–41k → 87–94k |

Programs +0 or +1, textures +0, geometries +3 to +7. The level triangle budgets (Low 60k, Medium 90k, High 140k) hold;
the one whole-frame number above a level budget is the Prison Heart boss on Low (69k), which includes the boss (60k before).

### 5.2 CPU (Node, same machine and session, before → after)

| Floor | `LevelView` build avg (max), 12 seeds | Added |
|---|---|---|
| Forest | 91.8 (174.5) → 125.4 (237.3) ms | +33.6 ms |
| Catacombs | 79.1 (102.4) → 96.4 (121.4) ms | +17.3 ms |
| Citadel | 79.4 (100.0) → 96.7 (137.6) ms | +17.3 ms |
| Ruins | 78.4 (99.2) → 97.2 (121.7) ms | +18.8 ms |
| Void | 78.6 (109.0) → 103.6 (127.8) ms | +25.0 ms |
| Prison Heart | 18.7 (21.3) → 25.0 (31.2) ms | +6.3 ms |

This is the main cost of the work. It is paid once per floor, inside the transition. The first version cost more; the
occlusion check now skips rows that the distance field proves clear, which cut planning by up to about 4 times on the
run floors with byte-identical plans (SHA-256 over every biome, Low / Medium / High, 12 seeds each).

Per frame, only the shared chunk cull grows: 0.032–0.034 → 0.063–0.064 ms avg, p99 0.083–0.096 → 0.121–0.132 ms (Forest,
three isolated runs each on 2026-12-17; bench limit 0.3 ms avg, 1 ms p99). No new allocation (same GC count).

### 5.3 Load and memory

- Run start in the browser (one sample per floor, software rendering): Medium +17 to +62 ms, Low +21 to +50 ms, taken
  before the planner speed-up.
- `soak.mjs --hearth`: SOAK OK, 3 runs, 21 floor visits, no growth in geometries or textures, heap within 8 MB.
- FPS, GPU time and GPU memory: **not measured** (software rendering only).

## 6. Open items

| Item | Why open | Next step |
|---|---|---|
| A8 on Low, Catacombs and Citadel boss corners (1.07, 1.08) | Pale tops of the existing ring pillars, unshadowed on Low (§4.2) | Ring props pass (W-P2-2): darker tops on Low or a thinner ring on Low, then re-probe |
| A9 owner review | Needs the owner | Sheets in `docs/world/captures/wb/` |
| Device measurements | No device in this environment | Steam Deck and a laptop iGPU first (`MOBILE_BOUNDARY_OPTIMIZATION.md` §6) |
| The owner's reference images | None reached the session (`WORLD_BOUNDARY_SYSTEM.md`) | Compare when provided |
| Judgment, not measured | Read from the sheets: the Ruins' boundary is the busiest (many block pieces); the Citadel's ground reads redder than its floor's walls | Owner review (A9) decides whether to thin them |
