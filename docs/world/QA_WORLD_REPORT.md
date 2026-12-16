# KAIZZESCAPE — World QA Report

> World Evolution master prompt (2026-12-16).
> - §1–§6: Phase 1, the audit of the current world, done before any change to it.
> - §7: the measured comparison, filled in as each later phase lands (§7.1: Phase 3a).
>
> Build 0.1.0 at commit `af4ed72`. All numbers come from this container:
> - CPU numbers come from a shared cloud CPU.
> - GPU numbers come from SwiftShader, a software rasterizer. It gives correct draw and triangle counts but no meaningful frame times.
>
> Nothing here was measured on a Steam Deck, a phone or a real GPU.

## 1. Method

| What | How | Reproduce |
|---|---|---|
| Generation and floor shape | 300 seeds per implemented biome with `generateFloor`, timed one by one | `npm run world:baseline` → `e2e/artifacts/world/baseline.json` |
| Static level geometry | The real `LevelView` (`src/render/level.ts`), built in Node on 12 seeds per biome without a GPU: CPU build time, meshes, instances, triangles, shadow casters | same command |
| In-game view | The production bundle on seed 8919 at Medium. Every room type of every biome is visited with no wave spawned and the HUD hidden. The renderer's stats are read in each view | `npm run build && node e2e/worldtour.mjs --label w1` → `docs/world/captures/w1/sheet-tour.jpg` |
| Code | Read: `src/world/dungeon.ts`, `tilemap.ts`, `src/render/level.ts`, `composition.ts`, `worldView.ts`, `fx.ts`, `particles.ts`, `renderer.ts`, `src/data/artDirection.ts`, `biomes.ts`, `quality.ts`, `src/audio/audio.ts`, `src/sim/rooms.ts` | — |
| Earlier evidence | `docs/VISUAL_AUDIT.md` (the Phase 0 baseline of the visual mastering pass), `docs/ART_BIBLE.md`, `docs/PERFORMANCE_REPORT.md` §7.16–7.19 | — |

## 2. Initial state: how the world is built

**Engine and rendering**
- There is no game engine: the stack is TypeScript, three.js 0.187 on WebGL 2, and Vite. Rendering is forward.
- Each floor has one hemisphere light, a key directional light (shadows on High and Ultra only) and a rim directional light.
- A pool of four point lights serves short FX flashes.
- Post-processing: height fog, a bloom pass (Medium and up), a final grade with per-room "moods" (explore, combat, cleared, boss, boss phase 3) and a vignette.

**Map structure**
- 1 tile = 1 m. A floor is a `TileMap` of tile types: wall, floor, obstacle, door, secret wall, hazard, wax, rift.
- Rooms sit one per cell of a 26-tile grid, so they cannot overlap.
- Corridors are 3 tiles wide and L-shaped.

**Procedural generation** (`src/world/dungeon.ts`), in four stages:
1. A room graph: a critical path of 4–6 combat rooms from the start to the boss, plus branches for the shop, treasure, elite, event, an optional combat room and an optional second treasure. A secret room appears on 85% of draws.
2. Rectangle rooms and corridors are carved.
3. Population: 1×1, 2×2, 1×3 and 3×1 obstacle clusters; a rectangular hazard patch in 45% of fight rooms; spawn points; budgeted waves; rewards.
4. Validation: reachability, secrecy, a single boss entrance, spawn counts. Up to 40 attempts.

Generation draws from named seed streams (`graph`, `layout`, `encounters`, `rewards`) and is covered by tests, including a 500-seed batch.

**Level presentation** (`src/render/level.ts`)
- All static geometry is instanced, so there are only a handful of draw calls:
  - floor slabs and a terrain plane below the rooms;
  - cliffs under the edges;
  - walls that are low on the camera side so rooms stay readable;
  - a "ring" of biome props on the wall tiles 2–3 tiles out;
  - obstacles, hazard tiles and their edges;
  - scatter (grass, bones, rubble or pages);
  - glow decor along walls (mushrooms, candles, braziers or crystals);
  - floor decals from a code-generated atlas;
  - flagstone paths and a plaza from `composition.ts`.
- Each biome picks its kit from `BIOME_LOOK.kit` in `src/data/artDirection.ts`.

**Living elements today**
- Wind sways the forest canopy and grass (a vertex shader).
- Glow decor pulses gently.
- Ambient motes spawn near the camera, one every 0.12–0.16 s with a 3.5 s life.
- Motes sink into Void chasms.
- A burst of motes and door puffs plays when a room is cleared.

**Interaction**
- Spells and strikes break the cracked secret wall (`rooms.tryRevealSecret`).
- Rooms hold interactables: chests, shrines, shop pedestals, the Fusion Loom, the exit portal.
- Bosses add arena changes (wax walls, roots, blood, shelves, threads). Hazard tiles hurt and slow.
- Nothing else in the environment reacts to the player or to spells.

**Audio**
- Everything is synthesized with Web Audio: a generative score per biome (root note and tempo) plus SFX.
- There is no per-biome ambience bed: no wind, water, fire or distant creatures.

**Assets**
- The environment uses no texture files or audio files. Geometry, the decal atlas and the sound are generated in code (see `ENVIRONMENTAL_ASSETS.md`).
- The only binary art assets are the two authored hero models and their portraits.

**Quality**
- Presets are Low, Medium, High and Ultra (`src/data/quality.ts`), with a draw-call ceiling per preset that `e2e/renderstats.mjs --check` enforces.
- The default is Medium for every device. There is no hardware detection, no adaptive resolution and no touch input.

## 3. Baseline measurements (measured)

### 3.1 Generation (Node, 300 seeds per biome; two runs on the shared CPU)

| Biome | avg ms | p50 | p99 | max | attempts avg |
|---|---|---|---|---|---|
| Forgotten Forest | 4.3–5.5 | 3.4–4.3 | 19.1–22.4 | 37.8–38.4 | 2.06 |
| Abyssal Catacombs | 4.1–4.2 | 3.4–3.6 | 13.4–13.7 | 18.3 | 2.06 |
| Crimson Citadel | 4.8–5.1 | 3.6–4.2 | 16.4–16.6 | 24.8–25.5 | 2.06 |
| Arcane Ruins | 4.1–4.3 | 3.4 | 13.2–16.1 | 18.9–25.9 | 2.06 |
| Void Dimension | 4.4–4.9 | 3.7–3.8 | 14.2–15.5 | 20.1–25.4 | 2.06 |
| Prison Heart | 0.4–0.5 | 0.4–0.5 | 1.1 | 1.6–2.1 | 1 |

All values are inside the procedural skill's 50 ms ceiling. The spread between the two runs comes from the shared CPU.

### 3.2 Floor shape (300 seeds, averages; identical for Forest, Citadel, Ruins and Void)

| Measure | Value |
|---|---|
| Map area | 14,844 tiles |
| Walkable tiles | 3,293 (22% of the map): 2,794 in rooms, 498 in corridors |
| Rooms per floor | 13.2: start 1, combat 6.0, elite 1, shop 1, treasure 1.42, event 1, secret 0.81, boss 1 |
| Rewards per floor | gold 2.5, sigil 2.3, chest 2.2, heal 1.2, relic 1, shop 1, shrine 1 |
| Fight rooms (combat + elite) | 5.5 obstacle tiles on average; a hazard patch in 42%; 97% of the room's tiles open floor |
| Floors with a secret room | 81% |

The Catacombs differ only slightly (3,433 walkable tiles), because their secret boss needs a 16×16 secret room. **With the same seed, Forest, Citadel, Ruins and Void produce exactly the same rooms, corridors, obstacles and hazards.**

### 3.3 Static level geometry (real `LevelView`, Node, 12 seeds per biome)

| Biome | CPU build ms (avg / max) | Meshes | Instances | Triangles | Shadow casters |
|---|---|---|---|---|---|
| Forest | 83–117 / 149–190 | 16.8 | 10,006 | 160,372 | 4 |
| Catacombs | 72–96 / 100–128 | 17.8 | 9,062 | 212,894 | 4 |
| Citadel | 75–102 / 94–143 | 17.8 | 9,069 | 209,865 | 4 |
| Ruins | 71–77 / 95–103 | 16.8 | 9,603 | 208,379 | 4 |
| Void | 83–98 / 107–135 | 16.8 | 8,954 | 159,299 | 4 |
| Heart | 19–21 / 23–26 | 15 | 1,702 | 36,999 | 4 |

Forest seed 1, where the triangles go:
- floor slabs: 3,238 boxes, 38,856 triangles;
- ring trees: 962 trunks and 962 canopies, 36,556 triangles;
- grass: 1,083 cones, 8,664 triangles;
- pebbles: 543, 19,548 triangles;
- terrain plane: 13,860 triangles;
- walls and cliffs: 23,208 triangles.

### 3.4 In-game view (production bundle, SwiftShader, Medium, seed 8919, quiet rooms)

| Biome | Draw calls (start / combat / treasure / event / shop / boss) | Triangles | Programs | Textures |
|---|---|---|---|---|
| Forest | 35 / 35 / 39 / 38 / 65 / 35 | 179,474–181,710 | 39 | 17 |
| Catacombs | 36 / 36 / 40 / 39 / 66 / 36 | 230,210–232,582 | 38 | 17 |
| Citadel | 36 / 36 / 40 / 39 / 66 / 36 | 234,148–235,808 | 39 | 17 |
| Ruins | 35 / 35 / 40 / 38 / 65 / 35 | 232,036–234,036 | 38 | 17 |
| Void | 35 / 35 / 40 / 38 / 65 / 35 | 180,532–182,532 | 38 | 17 |
| Heart (start / boss) | 37 / 37 | 39,306 | 38 | 17 |

- **The triangle count is the same in every room of a biome.** The whole floor is drawn every frame wherever the camera is. Each instanced mesh spans the whole floor, so frustum culling never rejects it.
- Draw calls are low (35–40; 65 in the shop, whose pedestals are separate meshes), far under the Low ceiling of 180.
- Run start (`stage.start`, hero file already loaded, SwiftShader): 360–477 ms. A new floor builds synchronously when the portal is taken.
- Particles: an empty combat room holds 110 (Low) to 255 (Ultra) live particles (`renderstats`, §7.19 of the performance report).

### 3.5 Build size

| Part | Bytes |
|---|---|
| `dist/` total | 4.9 MB |
| Main JS chunk | 1,275,965 |
| glTF parser chunk | 45,324 |
| Hero models (Kaizz, Brann) | 2,426,880 |
| Portraits | 336,295 |
| Environment textures and audio files | 0: all generated in code at load |

### 3.6 Not measured

- **Frame time and FPS** on any real device. SwiftShader runs at 1–3 FPS, which says nothing about real hardware.
- **GPU and JS memory.** WebGL exposes no GPU memory figure, and the per-floor soak only shows that geometry and texture counts do not grow (`PERFORMANCE_REPORT` §7.8, §7.18).
- **Floor load on weak hardware:** the CPU build above plus GPU upload and shader prewarm, on a phone or a Deck.
- **Audio CPU.**

## 4. Findings

Order of judgment: playability and performance, then experience, then art and ambience, then refinement. "Captures" means the W1 tour sheet, `docs/world/captures/w1/sheet-tour.jpg`.

### P0 — critical

| ID | Finding | Evidence |
|---|---|---|
| — | **No P0 in the world as shipped.** Every floor validates, generation stays under its budget and no leak is known. Combat, collision and the procedural invariants are covered by tests. | §3.1, `npm test` 531 passed |
| W-P0-scope | **Only if phones become a target:** the game has no touch input, so it cannot be played on a phone at all. This is a scope decision, not a bug. The approved low-power target is the Steam Deck (decision Q2). | `src/input/` has keyboard, mouse and gamepad only |

### P1 — important (experience or performance)

| ID | Finding | Evidence | Direction (detail in `WORLD_ART_DIRECTION.md`) |
|---|---|---|---|
| W-P1-1 | **Biome identity stops at the surface.** With the same seed, four of the five floor biomes produce identical layouts, rooms and obstacles. Only the palette, the prop kit and the hazard look change. | §3.2 | Per-biome room-shape and obstacle tables (data) |
| W-P1-2 | **Every room is a rectangle, and fights happen on 97% open floor** with 5.5 obstacle tiles on average. There are no pillars lines, alcoves, notched corners or cover shapes, so rooms are hard to tell apart and offer little tactical terrain. | §3.2, captures | Shape masks per room with connectivity and spawn validation |
| W-P1-3 | **The whole floor is drawn every frame:** 160–236k triangles whatever the camera shows. It costs nothing in draw calls but is the main geometry cost on weak GPUs. | §3.4 | Chunk instanced meshes by room or region so culling works |
| W-P1-4 | **Wasted triangles in the floor:** 3,238 full boxes (12 triangles each) where one top face shows. Pebbles use 36-triangle dodecahedra, and trees use 6- and 7-sided cylinders and cones on 962 instances. | §3.3 | Top-face floor, lighter props, triangle budget per kit |
| W-P1-5 | **Little to discover.** A floor holds 1.4 treasure rooms, 0.8 secret rooms and exactly one kind of event (the shrine). There are no hidden caches, optional challenges or side areas, and nothing to find inside a room. | §3.2, `dungeon.ts` populate | Points of interest catalog (`LEVEL_DESIGN.md`) |
| W-P1-6 | **Wayfinding relies on the map screen.** Open doorways are plain gaps with no light. The critical path, unvisited exits and the boss approach look the same as dead ends, and the secret wall's only hint is a faint crack (emissive 0.12). | captures | Lit exits, the Guiding Thread, secret hints (visual and audio) |
| W-P1-7 | **No adaptive quality.** Every device starts on Medium, with no hardware probe, no dynamic resolution and no low-power profile beyond the manual Low. | `save.ts` default `quality: 'medium'` | Startup probe plus frame-time governor (`MOBILE_WORLD_OPTIMIZATION.md`) |

### P2 — art and ambience

| ID | Finding | Evidence |
|---|---|---|
| W-P2-1 | **No depth layers.** Beyond the walls is flat darkness (the forest has only a dim ground plane). There is no midground silhouette, background landmark or foreground framing. | captures |
| W-P2-2 | **The prop ring reads as a fence:** one prop kind per biome, on about half of the wall tiles 2–3 out (a per-tile hash, no clustering). There are no landmarks and no silhouette changes along a floor. | captures, `buildWalls` |
| W-P2-3 | **Flat floors.** The tile grid shows, the floor stays in one value band, and the only large-scale variation is the flagstone path and plaza at room centers. | captures |
| W-P2-4 | **Treasure, event and shop rooms are dressed exactly like combat rooms.** Only the centerpiece differs (the chest, the shrine stone, the shop pedestals); the rooms around them carry nothing of their own, so a small room reads the same in every biome. | `docs/world/captures/w1/sheet-tour.jpg` (treasure, event and shop views) |
| W-P2-5 | **No local light.** Rooms are lit by the same key, rim and hemisphere lights; braziers, candles and mushrooms glow but light nothing around them. | `renderer.ts`, `level.ts` |
| W-P2-6 | **Living ambience is minimal:** motes and wind only. No falling leaves, water, flame flicker, creatures, or anything that reacts to the player's approach. | `worldView.ts` |
| W-P2-7 | **No ambience bed per biome:** no wind, water, fire, structures or distant creatures; only the generative music. | `audio.ts` |

### P3 — refinement

| ID | Finding |
|---|---|
| W-P3-1 | Hazard patches are rectangles with clipped corners; their shapes repeat across biomes. |
| W-P3-2 | The decal atlas has four motifs (moss, dirt, leaf litter, cracks), tinted per biome; the same shapes show in every biome. |
| W-P3-3 | Ring props and scatter use flat shading with no silhouette variation within a kind (one tree, one pillar, one shelf). |
| W-P3-4 | Cliffs under the edges are plain boxes, so the plateau edges read as cut cardboard from the camera. |

## 5. Scores of the initial state (0–10, judgment, not measurement)

| Area | Score | Basis |
|---|---|---|
| Visual quality | 5 | Clean, readable, coherent palettes and grade; simple low-poly props and flat floors |
| Biome identity | 4 | Palettes and kits differ; layouts, room shapes and room dressing are identical |
| Environmental depth | 2 | No background or midground layers beyond the forest ground plane |
| Exploration | 3 | One or two chests, one secret wall, one event kind; nothing to find inside rooms |
| Variety | 3 | Rectangle rooms, four obstacle shapes, the same structure in every biome |
| Lighting | 5 | Good key, rim, fog and moods; no local light, no light that guides |
| VFX (environment) | 3 | Motes and wind only. Combat VFX are mature (visual mastering phases 5–6) and are not scored here |
| Mobile / low-power performance | not scored | Unmeasured on any device. Draw calls are low, but 160–236k triangles are always drawn and nothing adapts |
| Technical quality | 8 | Deterministic, validated, tested, data-driven, render budgets gated |

## 6. Keep (do not rebuild)

- **Generation:** the four-stage generator, its seed streams, invariants and validation tests. Changes extend it (new stages or streams), never replace it.
- **Rendering:** instancing and the low draw-call counts; `BIOME_LOOK` as the single data source per biome; the composition planner's door keepout.
- **Readability:** the value bands and reserved threat hues (art bible §3, §5), and the reduced-flashing rule (§11).
- **Gates:** the render budget gate (`renderstats --check`), the soak, the pooled lights and particles.

## 7. Comparison after each phase (measured)

Every row is measured with the same tools and seed as §3 before a target is called met. Phases not listed here are not started.

### 7.1 Phase 3a — pay first (chunk culling and hidden faces), 2026-12-16

**What changed.**
- `src/render/chunkCuller.ts` (new): every large static mesh of the floor keeps **one** draw call, but its instances (or the ground plane's triangles) are sorted by 8×8-tile ground chunk. Each frame the chunks are tested against the camera frustum, and only when the visible set changes are the visible chunks packed to the front of the GPU buffers. The chunk bounds are widened by 2 tiles so walls just off screen still cast their shadows in. Token: `ENVIRONMENT.culling`.
- `src/render/level.ts`: faces the fixed camera can never see are no longer built (floor slabs and cliff skirts keep their top, +x and +z faces; trunks are open tubes; canopy and grass cones have no underside). The static meshes are registered with the culler; hazard tinting of the floor goes through it.
- `src/render/worldView.ts`: one `level.cull(camera)` per frame, after the last camera change.
- Not changed: generation, collisions, walls (they cast shadows from their back faces), pebbles and ring props other than trees (they are culled, not reshaped), every gameplay layer.

**In-game view (production bundle, SwiftShader, Medium, seed 8919, quiet rooms; `node e2e/worldtour.mjs --label w3a`).** Triangles are the whole frame (hero, HUD-free scene, effects), as in §3.4.

| Biome | Draw calls W1 → W3a (start / combat / treasure / event / shop / boss) | Triangles W1 | Triangles W3a | Change |
|---|---|---|---|---|
| Forest | unchanged: 35 / 35 / 39 / 38 / 65 / 35 | 179,474–181,710 | 12,062–27,881 (combat 27,881) | −85% to −93% |
| Catacombs | unchanged: 36 / 36 / 40 / 39 / 66 / 36 | 230,210–232,582 | 16,942–41,204 | −82% to −93% |
| Citadel | unchanged: 36 / 36 / 40 / 39 / 66 / 36 | 234,148–235,808 | 17,352–41,324 | −82% to −93% |
| Ruins | unchanged: 35 / 35 / 40 / 38 / 65 / 35 | 232,036–234,036 | 19,016–41,698 | −82% to −92% |
| Void | unchanged: 35 / 35 / 40 / 38 / 65 / 35 | 180,532–182,532 | 14,412–32,326 | −82% to −92% |
| Heart (start / boss) | unchanged: 37 / 37 | 39,306 | 21,098 / 28,002 | −46% / −29% |

**Static level, Node (`WORLD_LABEL=w3a npm run world:baseline`, 12 seeds per biome).**

| Biome | Level triangles W1 → W3a (whole floor, no culling) | Static triangles in the camera's view, W3a (avg; combat room) |
|---|---|---|
| Forest | 160,372 → 112,210 (−30%) | 19,945 |
| Catacombs | 212,894 → 186,008 (−13%) | 33,327 |
| Citadel | 209,865 → 184,107 (−12%) | 33,856 |
| Ruins | 208,379 → 182,620 (−12%) | 33,286 |
| Void | 159,299 → 133,540 (−16%) | 24,611 |
| Heart | 36,999 → 32,234 (−13%) | — (boss room 22,294) |

**Acceptance criteria of Phase 3a (`WORLD_ART_DIRECTION.md`):**

| Criterion | Result | Evidence |
|---|---|---|
| Forest combat room ≤ 50% of 181,654 triangles at Medium (≤ 90,827) | **Met: 27,881 (15%)** | Tour, seed 8919 |
| Draw calls ≤ 75% of each preset ceiling | **Met: unchanged** (35–66 against Low 180 / Medium 195) | Tour; `renderstats --check` (below) |
| Image unchanged except culled geometry | **Met within capture noise** | Pixel diff W1 vs W3a below |
| LevelView build ≤ baseline + 10% | **Met** | A/B below |
| Soak shows no growth | **Met**: same geometries and textures per floor on every run, heap within the soak's limit | `node e2e/soak.mjs`, `PERFORMANCE_REPORT.md` §7.20 |

**Run scenes with enemies (`node e2e/renderstats.mjs --check`, Forest, authored Kaizz).** RENDER CHECK OK. Draw calls are identical to §7.18 in all 12 scenes. Triangles fall by 77–85%: Medium empty room 181,654 → 27,175, 10 enemies with multishot 191,334 → 36,560, boss phase 3 192,204 → 34,075. Full table: `PERFORMANCE_REPORT.md` §7.20.

**Image check.** The 32 tour captures of W1 and W3a were compared pixel by pixel. A second W3a tour of the same build gives the noise of the capture itself:
- Start, combat and event rooms: 9–138 pixels differ out of 921,600, the same as between two runs of the same build (11–121). These are drifting ambient motes.
- Shop and treasure rooms: a wide, faint radial pattern around the hero, the chest or the pedestals (most pixels differ by 1–8 levels). Two runs of the same build differ the same way (22k–142k pixels): it comes from light pulses that follow the wall clock.
- Boss rooms: the same faint radial pattern centered on the hero's wisp (2.5k–60k pixels, mostly 1–8 levels). It did not appear between the two W3a runs, which had nearly the same timing. In the amplified diff images, no wall, tree, column, floor edge or prop outline moved or vanished.
- Across all 32 views, at most 261 pixels (0.03%) differ by more than 32 levels.

**Build time (A/B in the same session; median of 48 builds per biome, two alternating rounds).** Forest: 79.8 ms (W1) and 77.0 ms (W3a). All six biomes summed: 406.8 ms and 398.7 ms. The run-to-run spread is about ±15%, so the change is within noise and the criterion holds.

**Per-frame cost of the cull (`npm run bench`, Node).** Over 6,000 frames with the camera walking room to room at 6 tiles/s, the cull averages 0.046–0.053 ms (p99 0.157–0.178 ms). In a separate run of 20,000 frames, GC counts were equal with and without the cull, so it adds no measurable allocation. The max sample (≈ 2 ms) coincides with GC pauses that also occur without the cull.

**Run start (SwiftShader).** W1: 340–390 ms. W3a: 296–415 ms on a quiet CPU; 402–478 ms in a run that shared the CPU with the unit tests. This is within run-to-run noise.

**Findings.**
- W-P1-3 (whole floor drawn every frame): **resolved**. The triangle count now follows the view.
- W-P1-4 (wasted triangles): **partially resolved**. Hidden faces are gone from the floor, cliffs, trunks, canopies and grass. Pebbles and the other biomes' ring props keep their shapes and are only culled.
- Nothing was measured on a real GPU or device, so frame times are still "not measured".
