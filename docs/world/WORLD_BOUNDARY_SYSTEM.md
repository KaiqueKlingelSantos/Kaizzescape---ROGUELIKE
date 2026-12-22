# KAIZZESCAPE — World Boundary System

Status: investigation done (WB1, 2026-12-17); system designed (WB2); Forest pilot and rollout tracked in §6.
Related: `BIOME_BOUNDARY_DESIGN.md`, `ENVIRONMENT_TRANSITIONS.md`, `PROCEDURAL_BOUNDARY_GENERATION.md`,
`MOBILE_BOUNDARY_OPTIMIZATION.md`, `WORLD_BOUNDARY_QA.md`. Earlier audit finding: `QA_WORLD_REPORT.md` W-P2-1
("beyond the walls is flat darkness") and W-P2-2 ("the prop ring reads as a fence").

The owner's request mentions reference captures. No image reached this session, so every finding below comes from
captures of the real build, made the same way for every biome (`WORLD_BOUNDARY_QA.md` §1).

## 1. Investigation: where the black comes from

### 1.1 How a floor is drawn today

| Layer | Where | What it draws |
|---|---|---|
| Clear color / background | `GameRenderer.setBiomeLook` (`src/render/renderer.ts`) | `scene.background` = the biome's fog color: 0x050409–0x0d0507, near black. |
| Distance fog | same, `BIOME_LOOK[*].fog` (`src/data/artDirection.ts`) | Linear fog to the same near-black color, near 46–50, far 92–96 (view depth). |
| Height fog | `src/render/heightFog.ts` | Below y = 0 only: blends toward `fog.height` (0x1a1420–0x2a1418, dark) by up to 55–70 %. |
| Ground plane | `LevelView.buildTerrain` (`src/render/level.ts`) | One plane at `terrain.groundY` (−1.6 to −2.6 m), 24 tiles beyond the map, albedo 0x07060c–0x120a0c (about 1–3 % linear). |
| Plateaus | `buildFloor`, `buildWalls`, `buildCliffs` | Room and corridor slabs at y = 0, walls on the tiles touching them, cliff skirts down to the ground plane. |
| Ring props | `buildWalls` → `buildTrees` / `Pillars` / `Spires` / `Shelves` / `Shards` / `Spools` | One prop kind per biome on wall tiles 2–3 tiles from walkable space, about half of them (per-tile hash). |
| Final pass | `src/render/finalPass.ts` | Tone map, then lift → gamma → **contrast** → saturation → vignette (0.30–0.40 at the corners). |

The map (`TileMap`) is all `Wall` outside rooms and corridors, about 124 × 150 tiles for a run floor. Only wall tiles
within 3 tiles of walkable space get anything drawn on them.

### 1.2 Measured (baseline, `WORLD_BOUNDARY_QA.md` §3)

Share of the screen that is near black (8-bit max channel ≤ 20 after the final pass), and the largest connected
near-black region, over 6 positions per biome (start room, the room nearest each map edge with the hero at its outer
wall, the boss room's corner), Medium, seed 8919:

| Biome | 16:9 mean / max | 21:9 mean / max | Largest region (max) |
|---|---|---|---|
| Forgotten Forest | 34 % / 47 % | 38 % / 52 % | 70 % |
| Abyssal Catacombs | 52 % / 67 % | 58 % / 74 % | 68 % |
| Crimson Citadel | 50 % / 66 % | 57 % / 74 % | 71 % |
| Arcane Ruins | 13 % / 18 % (navy, just above the threshold) | 13 % / 18 % | 63 % (≤ 32) |
| Void Dimension | 62 % / 76 % | 67 % / 81 % | 78 % |
| Prison Heart | 53 % / 68 % | 58 % / 72 % | 66 % |

### 1.3 Causes, by the seven candidates of the request

| Candidate | Verdict | Evidence |
|---|---|---|
| 1. Intentional outer space | **Yes — the main cause.** The void around the plateaus is designed as a dark abyss: a ground plane in the lowest value band, fogged toward near black. | `BIOME_LOOK[*].terrain.ground`, `fog.color`, `fog.height`; the dark regions are textured (per-pixel spread 3.5–7.2 levels), so they are the ground plane, not the flat background. |
| 2. Missing terrain / dressing | **Yes.** Nothing is drawn on wall tiles more than 3 tiles from walkable space, and the ring covers only about half of the tiles 2–3 out. Between rooms the deep wall mass shows the same pit. | `buildWalls` (ring at `dx, dy ≤ 3`, `ringDensity` 0.5). |
| 3. Procedural generation failure | **No.** Floors generate as designed; every run floor is the same 124 × 150 tile frame with 14 rooms. | generation tests and golden digests; `PROCEDURAL_GENERATION.md` §2. |
| 4. Geometry not loaded | **No.** The whole floor is built at load (`LevelView` constructor); nothing streams in. | `src/render/level.ts`. |
| 5. Rendering problem | **Yes, contributing.** The grade applies `lift` before `contrast`; contrast 1.06–1.10 around a 0.5 pivot pushes every display value below about 0.045 to exactly 0, so the lift meant to raise the blacks is cancelled (measured mean of the dark pixels: R = 0, G = 0 in the Catacombs). The vignette then darkens the screen corners, where the boundary is, by up to 40 %. | `finalPass.ts` shader; `meanRGB20` in the baseline results. |
| 6. Culling problem | **No.** Chunk bounds are full 3D boxes widened by 2 m, and the ground plane is culled per triangle with its real bounds; no capture shows a cut edge. | `ChunkCuller.addInstanced` / `addIndexed`; `tests/chunk-culler*.test.ts`. |
| 7. Camera configuration | **Partly, at wide screens.** The camera is orthographic, 18 m tall; at 21:9 its ground footprint reaches about 23 m from the focus along a grid axis, 28 m with look-ahead (3.2 m) and shake. The ground plane stops 24 m past the map, so a room at the map's edge can show the flat background at the corners at 21:9 and wider. Not seen in the 108 baseline captures, but not excluded. | `ISO` in `src/render/isoCamera.ts`; §2.5. |

### 1.4 Files and systems involved

`src/render/level.ts` (ground plane, walls, ring props, culling registration), `src/render/renderer.ts`
(background and fog), `src/render/heightFog.ts`, `src/render/finalPass.ts` (grade), `src/render/isoCamera.ts`
(footprint), `src/data/artDirection.ts` (`BIOME_LOOK` fog, terrain and grade tokens), `src/render/chunkCuller.ts`
(checked, not a cause), `src/world/dungeon.ts` and `src/world/tilemap.ts` (map frame; unchanged).

## 2. Architecture

### 2.1 Principles

1. **Presentation only.** The boundary is drawn on `Wall` tiles and beyond the map. The simulation, collision,
   navigation and generation are not touched: no file under `src/sim` or `src/world` changes, and the floor
   digests stay byte-identical.
2. **One system, per-biome data.** A pure planner (`src/render/boundary.ts`) reads the tile map and a biome kit
   (`src/data/boundary.ts`) and returns where every boundary piece goes. A view (`src/render/boundaryView.ts`)
   turns the plan into one instanced draw per piece kind. A new biome is a new kit, not new code.
3. **Fix the technical causes first** (§2.4), then dress.
4. **Follow the real shape of the map.** Every rule is a function of the distance to the nearest walkable tile,
   so the boundary follows rooms, corridors and room shapes; nothing is rectangular.

### 2.2 Layers

Distance `d` = Chebyshev distance in tiles from the nearest walkable, door or secret-wall tile.

| Plane | Band | Content |
|---|---|---|
| Edge (unchanged) | d = 1 | Walls (low on the camera side) and cliff skirts. |
| Foreground / transition | d = 2–3 | The existing ring kit, plus low transition pieces (rocks, debris, bushes) that never cover the play area. |
| Midground | d = 3–12 | The biome's large masses (trees, rock walls, ruins, islands…), clustered into groves and clearings. |
| Background | d ≥ 10, to 32 m past the map | Lower-density tall silhouettes and the outer ground under lifted height mist. |
| Ground (all bands) | everywhere outside the plateaus | The ground plane: biome-tinted, value-lifted, distance-shaded, slightly uneven, 32 m past the map. |

### 2.3 Rules that protect gameplay

- No boundary piece on a tile with d < 2 (walkable, door, secret wall and the wall ring stay as they are).
- **Occlusion rule.** The camera looks down at 52° toward −x/−y. A piece whose top is `h` m above the floor at
  ground position `p` covers the ground from `p` up to `h / tan 52°` m further along (−1, −1)/√2. The planner caps
  each piece's scale so that strip, widened by the piece's radius, touches no walkable tile; pieces that cannot fit
  at their minimum scale are not placed. Tested independently of the planner (`tests/boundary.test.ts`).
- Pieces cast no shadows and have no collision; they are static and chunk-culled.

### 2.4 Technical fixes (before any dressing)

| Fix | Change | Check |
|---|---|---|
| Crushed blacks | `finalPass`: lift after contrast (on a value clamped at 0), so the lift sets the real black level as its comment says. | Above the crushed range the two orders differ by the constant `0.5 × lift × (contrast − 1)`, at most 0.0015 of the display range with the current tokens (computed); the order is pinned by `tests/boundary.test.ts`; near-black share measured (`WORLD_BOUNDARY_QA.md`). |
| Ground coverage at wide screens | Ground plane and boundary reach `BOUNDARY.margin` = 32 m past the map; a test derives the needed reach from `ISO` at 21:9 with look-ahead and shake. | `tests/boundary.test.ts` (footprint). |
| Black void color | The biome look tokens (`BIOME_LOOK[*].fog.color`, `fog.height`, `terrain.ground`) are lifted to a dark but colored atmosphere, under a new value rule `VALUE_BANDS.environment.boundary` that replaces the old void band (ground ≤ 0.012). | `tests/lighting.test.ts`, `tests/art-direction.test.ts`; near-black share and floor-to-boundary ratio measured (A1, A8). |

### 2.5 Camera footprint (why 32 m)

Orthographic, view height 18 m, pitch 52°, yaw 45°. Half extents on the ground: 9 / sin 52° = 11.4 m (screen up) and
9 × aspect m (screen right). Along a grid axis the corner reaches (9·aspect + 11.4) / √2: 18.2 m at 16:10,
19.4 m at 16:9, 22.9 m at 21:9. Adding the ground plane's depth (up to 2.6 m below the floor, about 1.4 m along an
axis), look-ahead 3.2 m and shake 0.55 m gives 28 m at 21:9. 32 m leaves room for 24:9 and the menu backdrop's
framing shift.

## 3. Quality presets

Same layers on every preset; only density and the smallest piece kinds change (`MOBILE_BOUNDARY_OPTIMIZATION.md`).
Low keeps the ground, the atmosphere and the large silhouettes, so it never falls back to black.

## 4. Acceptance criteria

| # | Criterion | How |
|---|---|---|
| A1 | No accidental black: in every capture of the boundary probe (7 floors × 16:9, 16:10, 21:9 × 6 positions, Medium) the largest near-black region is ≤ 10 % of the screen, and per biome and aspect the mean near-black share is ≤ 15 %. | `e2e/boundary-probe.mjs` |
| A2 | Coverage: boundary and ground reach the camera footprint at 21:9 plus look-ahead and shake from any walkable tile. | unit test |
| A3 | Gameplay: no piece at d < 2; no piece covers a walkable tile in the view (occlusion rule); simulation and generation untouched (floor digests unchanged). | unit tests, golden digests |
| A4 | Determinism: same floor ⇒ identical plan; lower presets place a subset of the higher ones. | unit tests |
| A5 | Identity: each biome has its own kit (≥ 3 kinds, ids unique, none shared), with at least one silhouette kind and one transition kind. | unit test; owner review |
| A6 | Performance: draws within `DRAW_BUDGET` on every preset (`renderstats --check`); drawn triangles and level build time measured before and after; soak passes (no geometry, texture or program growth across floors). | renderstats, soak, Node measure |
| A7 | Low preset meets A1 at 16:9. | probe at Low |
| A8 | Hierarchy: the room floor stays brighter than the boundary around it (measured ratio ≥ 1.5×) and the hero, threats and pickups stay readable. | probe; owner review |
| A9 | Owner review of the before/after sheets. | pending until the owner looks |

## 5. Out of scope

New biomes (there is no volcanic biome in the game; `BIOME_DESIGN.md` §2 lists proposals that need approval),
changes to generation, collision or camera, and external assets (everything is procedural code, §`ASSET_LICENSES.md`).

## 6. Status

| Step | Status |
|---|---|
| WB1 investigation | Done (this document §1, baseline in `WORLD_BOUNDARY_QA.md`) |
| WB2 architecture and docs | Done |
| WB3 Forest pilot | Done (`WORLD_BOUNDARY_QA.md` §4) |
| WB4 other biomes and the Hearth | Partial: built and measured everywhere; A8 is missed on Low in two boss corners and the owner review (A9) is pending |
